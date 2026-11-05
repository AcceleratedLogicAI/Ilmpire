/* ===== SOVEREIGN FRONTIER v11: military tactics & meaningful structures =====
   Dedicated ranges train actual archers; soldier orders change pathfinding and
   engagement; supply depots and watchposts contribute to the world loop.
   Client-simulated tactics are owner-driven; their soldier positions and variants
   replicate through the existing authenticated legacy state stream.
*/
(function(root){
'use strict';
const I=root.Ilmpire,W=I.World.prototype,R=I.Renderer.prototype,U=I.Interface.prototype,N=I.OnlineClient.prototype;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const archers=new Set(['archer','firearcher','frostarcher']);
const colorFor=kind=>({archer:'#d7eaa0',firearcher:'#ff9b53',frostarcher:'#a4e2fa'}[kind]||'#e5dfba');
const oldTryTrain=W.tryTrain,oldSoldiers=W.updateSoldiers,oldStep=W.step,oldHit=W.hitEnemy;
const oldSupport=W.tryBuildSupport,oldDraw=R.draw,oldSoldierDraw=R.soldier,oldMapDraw=I.WorldMap.prototype.draw;
const oldUiOrder=U.order,oldUiCommand=U.command,oldUiShortcut=U.shortcut,oldUiRender=U.renderFrontier,oldUiBind=U.bind,oldUiUpdate=U.update;
const oldNetExecute=N.execute,oldNetPrepare=N.prepareWorld;
W.supplyDamageV11=function(unit,damage){
 const depot=this.structures?.find(s=>s.type==='depot'&&s.hp>0&&dist(s,unit)<390);
 return depot?Math.min(100,Math.round(damage*1.2)):damage;
};
W.tryTrain=function(variant='standard'){
 if(archers.has(variant)&&!this.structures?.some(s=>s.type==='archery'&&s.hp>0))
   return {ok:false,reason:'Build an Archery Range before training archers.'};
 return oldTryTrain.call(this,variant);
};
W.issueDefendCrystal=function(){
 const units=this.selectedUnits();if(!units.length)return {ok:false,reason:'Select soldiers to defend a crystal.'};
 const claims=this.territories.filter(t=>t.ownerId===(this.ownerId||'offline-hero'));
 if(!claims.length)return {ok:false,reason:'Capture a territory crystal first.'};
 let target=null,best=Infinity;
 for(const t of claims){const reg=I.REGIONS[t.index],d=dist(reg,this.hero);if(d<best){best=d;target=reg;}}
 let n=0;
 for(const [i,u] of units.entries()){
   const angle=2*Math.PI*i/units.length,goal={x:target.x+Math.cos(angle)*155,y:target.y+Math.sin(angle)*155};
   const path=this.planRoute(u,goal);
   if(!path?.length)continue;
   u.order='defend';u.homeDefend={x:goal.x,y:goal.y,region:target.index};u.goal=path.at(-1);u.path=path;
   u.stationed=false;u.replan=.8;n++;
 }
 this.say(n?`${n} soldiers defending Territory ${target.index+1}.`:'No safe route to the crystal.');
 return n?{ok:true,count:n}:{ok:false,reason:'The crystal cannot be reached.'};
};
W.issuePatrol=function(point){
 if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return {ok:false,reason:'Select a patrol destination.'};
 const before=this.selectedUnits().map(u=>({u,x:u.x,y:u.y}));
 const o=this.issueMove(point);if(!o.ok)return o;
 for(const {u,x,y} of before){if(!u.path?.length)continue;
   u.order='patrol';u.patrolA={x,y};u.patrolB={x:u.goal.x,y:u.goal.y};u.patrolLeg=1;
 }
 this.say(`${o.count} units patrolling between two points.`);return o;
};
W.issueAttackMove=function(point){
 const o=this.issueMove(point);if(!o.ok)return o;
 for(const u of this.selectedUnits())if(u.path?.length){u.order='attackMove';u.attackDestination={x:u.goal.x,y:u.goal.y};}
 this.say('Attack-move: units engage hostiles on the way.');return o;
};
W.issueRetreat=function(){
 const base=this.structures?.find(s=>s.type==='hq')||this.barracks;
 if(!base)return {ok:false,reason:'Build a barracks or Command Center to retreat to.'};
 const units=this.selectedUnits();if(!units.length)return {ok:false,reason:'Select soldiers first.'};
 let count=0;
 for(const [i,u] of units.entries()){
   const pt={x:base.x+155+(i%4)*52,y:base.y-130+Math.floor(i/4)*54};
   const path=this.planRoute(u,pt);
   if(path?.length){u.order='retreat';u.goal=path.at(-1);u.path=path;u.stationed=false;count++;}
 }
 if(count)this.say(`${count} soldiers withdrawing to friendly lines.`);
 return count?{ok:true,count}:{ok:false,reason:'Cannot find a safe retreat route.'};
};
W.updateSoldiers=function(dt){
 // Attack-move pauses rather than running through threats; patrol preserves
 // the two endpoints and automatically reverses; guards return to post.
 for(const u of this.soldiers){
   if(u.order==='attackMove'){
     const range=archers.has(u.variant)?400:['aqua','frost','sun'].includes(u.variant)?200:82;
     const threatened=this.enemies?.some(e=>e.alive&&dist(u,e)<range);
     if(threatened){if(!u.pauseAttackPath){u.pauseAttackPath=u.path;u.path=[];}}
     else if(u.pauseAttackPath){u.path=u.pauseAttackPath;u.pauseAttackPath=null;}
   }
   if(u.order==='patrol'&&!u.path?.length&&u.patrolA&&u.patrolB){
     const dest=u.patrolLeg?u.patrolA:u.patrolB,path=this.planRoute(u,dest);
     if(path?.length){u.path=path;u.goal=path.at(-1);u.patrolLeg=u.patrolLeg?0:1;}
   }
   if(u.order==='defend'&&u.homeDefend&&!u.path?.length&&dist(u,u.homeDefend)>45&&u.replan<=0){
     const path=this.planRoute(u,u.homeDefend);if(path?.length){u.path=path;u.goal=path.at(-1);u.replan=1.1;}
   }
 }
 oldSoldiers.call(this,dt);
};
W.hitEnemy=function(enemy,amount,source='hero',effect=''){
 const r=oldHit.call(this,enemy,amount,source,effect);
 if(source==='soldier'&&enemy){
   // Draw a bolt from the actual attacking archer, not an unrelated nearby unit.
   const archer=this.v11AttackSource;
   this.v11AttackSource=null;
   if(archer&&archers.has(archer.variant)){this.v11Bolts??=[];this.v11Bolts.push({x:archer.x,y:archer.y,toX:enemy.x,toY:enemy.y,life:.24,color:colorFor(archer.variant)});}
 }
 return r;
};
W.step=function(dt,input,regenerate){
 const out=oldStep.call(this,dt,input,regenerate);
 if(this.v11Bolts){for(const b of this.v11Bolts)b.life-=dt;this.v11Bolts=this.v11Bolts.filter(b=>b.life>0);}
 // Raid warning is based on shared NPC positions, so each client sees the
 // same threat near their own owned crystal, not a fabricated local spawn.
 const now=this.worldTime||0;
 if(now-(this.v11LastThreatCheck||-10)>.7){
   this.v11LastThreatCheck=now;this.v11Threats=[];
   for(const t of this.territories||[]){if(t.ownerId!==(this.ownerId||'offline-hero'))continue;
     const c=I.REGIONS[t.index];const threat=this.enemies?.find(e=>e.alive&&dist(e,c)<480);
     if(threat)this.v11Threats.push({x:threat.x,y:threat.y,region:t.index,name:threat.name});
   }
   for(const s of this.structures||[]){if(s.type!=='watchpost')continue;
     const threat=this.enemies?.find(e=>e.alive&&dist(e,s)<750);
     if(threat&&!this.v11Threats.some(p=>p.name===threat.name&&dist(p,threat)<30))
       this.v11Threats.push({x:threat.x,y:threat.y,region:-1,name:threat.name});
   }
   if(this.v11Threats.length&&now-(this.v11LastAlert||-20)>14){
     this.v11LastAlert=now;this.say('⚠ RAID WARNING: hostile forces near your territory!',4);
     this.logV6('RED PING · '+this.v11Threats[0].name+' detected near an outpost');
   }
 }
 return out;
};
// A supply depot adds a damage bonus only when troops fight near it.
// Online combat uses the existing per-owner v7_enemy_hit stream and server caps.
// The depot damage bonus uses the same capped soldier-hit protocol as before.
R.soldier=function(u,owned=true){
 oldSoldierDraw.call(this,u,owned);
 if(!archers.has(u.variant))return;
 const c=this.ctx;c.save();c.translate(u.x,u.y);c.rotate(u.angle||0);
 c.strokeStyle=colorFor(u.variant);c.lineWidth=4;c.beginPath();
 c.moveTo(18,-22);c.quadraticCurveTo(58,0,18,22);c.stroke();
 c.lineWidth=1.5;c.strokeStyle='#f8eee0';c.beginPath();c.moveTo(18,-22);c.lineTo(18,22);c.stroke();
 c.lineWidth=3;c.strokeStyle='#f8efc4';c.beginPath();c.moveTo(5,0);c.lineTo(59,0);c.stroke();
 c.fillStyle=colorFor(u.variant);c.beginPath();c.moveTo(62,0);c.lineTo(50,-6);c.lineTo(50,6);c.closePath();c.fill();c.restore();
};
R.draw=function(){oldDraw.call(this);const w=this.world,v=this.view(),c=this.ctx;
 if(w.v11Bolts?.length&&c&&typeof c.save==='function'){c.save();c.translate(this.width/2,this.height/2);c.scale(v.scale,v.scale);c.translate(-v.x,-v.y);
   for(const b of w.v11Bolts){c.globalAlpha=Math.min(1,b.life/.17);this.line(b.x,b.y,b.toX,b.toY,b.color,3);}
   c.restore();}
};
I.WorldMap.prototype.draw=function(){oldMapDraw.call(this);const w=this.world,t=this.transform;
 if(!t)return;const c=this.ctx,now=performance.now()/1000;
 const seen=new Set();const targets=[];
 // All known hostile NPCs get a red map ping, even before territory is claimed.
 // Active raids get a larger pulsing ring, so they never disappear under dots.
 for(const e of w.enemies||[])if(e.alive){targets.push({x:e.x,y:e.y,raid:false,name:e.name});seen.add(e.id);}
 for(const e of w.v11Threats||[])targets.push({...e,raid:true});
 c.save();for(const p of targets){const x=t.ox+(p.x-t.minX)*t.scale,y=t.oy+(p.y-t.minY)*t.scale;
   const radius=p.raid?8+Math.sin(now*5)*2:Math.max(3.5,4.2+Math.sin(now*2.8)*.8);
   c.fillStyle=p.raid?'#ff333b':'#ed404b';c.strokeStyle=p.raid?'#ffffff':'#ffccb8';c.lineWidth=p.raid?2:1.2;
   c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill();c.stroke();
   if(p.raid){c.strokeStyle='#ff4545ad';c.lineWidth=2;c.beginPath();c.arc(x,y,radius+8+Math.sin(now*4)*3,0,Math.PI*2);c.stroke();}
 }c.restore();
};
// Route the four new orders through the existing world-map and click-to-move
// controls in both offline and online modes.
const executeTactic=(world,kind,point)=>({patrol:()=>world.issuePatrol(point),attackMove:()=>world.issueAttackMove(point),
 defend:()=>world.issueDefendCrystal(),retreat:()=>world.issueRetreat()})[kind]?.()||{ok:false,reason:'Unknown tactic.'};
N.execute=function(type,extra={}){
 if(!['patrol','attackMove','defend','retreat'].includes(type))return oldNetExecute.call(this,type,extra);
 if(!this.connected)return {ok:false,reason:'Waiting for the shared world connection.'};
 const out=executeTactic(this.world,type,extra);
 if(out.ok){this.saveAccount(true);this.broadcastState(true);}return out;
};
U.command=function(type,extra={}){
 if(!['patrol','attackMove','defend','retreat'].includes(type)){
   if(type==='move'&&this.v11PendingOrder){const action=this.v11PendingOrder;this.v11PendingOrder=null;
     return this.command(action,extra);}
   return oldUiCommand.call(this,type,extra);
 }
 if(this.net.active)return this.net.execute(type,extra);
 return executeTactic(this.world,type,extra);
};
U.order=function(action){
 if(action==='patrol'||action==='attackMove'){
   if(!this.world.selected.size){this.world.say('Select soldiers first.');this.update();return;}
   this.v11PendingOrder=action;this.closeAll();this.controls.orderMode=true;
   this.world.say(action==='patrol'?'Select patrol destination (map or battlefield).':'Select attack-move destination.');this.update();return;
 }
 if(action==='defend'||action==='retreat'){
   this.v11PendingOrder=null;this.controls.orderMode=false;this.result(this.command(action));return;
 }
 this.v11PendingOrder=null;return oldUiOrder.call(this,action);
};
U.renderFrontier=function(){
 if((this.frontierTab||'build')!=='tactics')return oldUiRender.call(this);
 document.querySelectorAll('[data-frontier-tab]').forEach(x=>x.classList.toggle('active',x.dataset.frontierTab==='tactics'));
 const w=this.world;
 const opts=[['defend','🛡','Defend Crystal','Move selected troops to the nearest claimed crystal and hold the line.'],
 ['patrol','↝','Patrol Route','Choose a destination; soldiers will repeatedly patrol between their current position and that point.'],
 ['attackMove','⚔','Attack-Move','Advance toward a point but pause to engage enemy NPCs.'],
 ['retreat','↩','Retreat','Withdraw toward the nearest friendly Command Center or barracks.'],
 ['follow','⇢','Follow Hero','Follow your Hero; suitable for exploration parties.'],
 ['hold','◆','Hold Position','Remain in position and attack enemies that enter range.']];
 const panel=document.getElementById('frontierContent');
 panel.innerHTML=`<div class="f6-invstats"><strong>FIELD COMMAND · ${w.selected.size} TROOPS SELECTED</strong><span>Train archers at a built Archery Range. Capture territory before ordering crystal defense. Red pings highlight enemies approaching your land or watchposts.</span></div>`+
 opts.map(([type,icon,name,desc])=>`<div class="f6-item"><div class="f6-main"><span class="f6-emblem">${icon}</span><div><strong>${name}</strong><small>${desc}</small></div></div><button data-v11-order="${type}" ${w.selected.size?'':'disabled'}>Order</button></div>`).join('')+
 `<div class="f6-invstats"><strong>SUPPORT BUILDINGS</strong><span>Supply Depot produces 5 wood + 3 stone every 12 seconds. Signal Watchpost detects nearby raiders. Archery Range unlocks advanced troops.</span></div>`;
 panel.querySelectorAll('[data-v11-order]').forEach(el=>el.addEventListener('click',()=>{const action=el.dataset.v11Order;
   this.close('frontierModal');this.order(action);this.update();}));
};
U.bind=function(){oldUiBind.call(this);
 // Legacy buttons are already wired by the base UI; the new buttons use the
 // same [data-order] listener, and the tactics tab uses delegated handler above.
};
U.update=function(){oldUiUpdate.call(this);const count=this.world.v11Threats?.length||0;
 const stat=document.getElementById('v11RaidHud');if(stat){stat.hidden=count===0;stat.textContent=count?`⚠ ${count} RED PING${count===1?'':'S'} · Territory danger`:'';}
};
})(globalThis);

