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

/* ===== selftest.js ===== */
/* Real end-to-end automated verification: cryptography, barracks placement,
   A* doorway pathfinding, live 3-client KA relay sync, and zero-host failover. */
(function(root){
 'use strict';
 const I=root.Ilmpire,{CONFIG}=I;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 async function waitFor(fn,timeoutMs,label){
  const deadline=Date.now()+timeoutMs;
  while(Date.now()<deadline){if(fn())return;await sleep(45);}
  throw Error('Timed out waiting for: '+label);
 }
 I.runSelfTests=async function(log=()=>{}){
  let passed=0,total=0;
  const check=(cond,msg)=>{total++;if(!cond)throw Error('FAIL: '+msg);passed++;log('✓ '+msg);};

  // 1. Base64url & ECDSA P-256 verification (covering all 256 byte values incl. '-' and '_').
  const sample=new Uint8Array(256);for(let i=0;i<256;i++)sample[i]=i;
  const encoded=I.NET_UTILS.toB64(sample),decoded=I.NET_UTILS.fromB64(encoded);
  check(encoded.includes('-')&&encoded.includes('_'),'Base64url encoding emits - and _ safely');
  check(decoded.length===256&&decoded.every((v,i)=>v===i),'Base64url decoding round-trips all 256 byte values');
  const kp=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const jwk=await crypto.subtle.exportKey('jwk',kp.privateKey);
  const keyStr=['v1',jwk.x,jwk.y,jwk.d].join('.');
  check(I.NET_UTILS.validKey(keyStr),'ECDSA P-256 account key format is valid');

  // 2. Compact shared world has resource-rich groves and safe spawn areas.
  const shared=new I.World({shared:true});
  check(shared.nodes.length===645,'Five biomes seed 645 mineable deposits spread across 25 districts');
  check(I.GROVE_CENTERS.every(([x,y])=>I.RESOURCE_TYPES.slice(0,4).every(type=>
    shared.nodes.some(n=>n.type===type&&Math.hypot(n.x-x,n.y-y)<400))),
    'All 25 groves have the four common materials nearby');
  check(Math.max(...shared.nodes.map(n=>n.x))>4500&&Math.min(...shared.nodes.map(n=>n.x))< -4500&&
    Math.max(...shared.nodes.map(n=>n.y))>4500&&Math.min(...shared.nodes.map(n=>n.y))< -4500,
    'Deposits cover the west, east, north and south reaches of the map');
  const sampleClient=new I.OnlineClient({ephemeral:true});
  const sampleIds=['alpha-account','bravo-account'];
  const spawns=sampleIds.map(id=>sampleClient.spawnForOwner(id));
  check(spawns.every(sp=>I.GROVE_CENTERS.some(([x,y])=>sp.x===x&&sp.y===y)),
    'New accounts spawn close to their own resource-rich grove');
  const collisionClient=new I.OnlineClient({ephemeral:true});
  collisionClient.ownerId='zzzzzzzzzzzzzzzz';collisionClient.connected=true;collisionClient.freshSpawn=true;
  const collisionSpawn=collisionClient.spawnForOwner(collisionClient.ownerId);
  collisionClient.world=new I.World({shared:true});
  collisionClient.world.spawn=collisionSpawn;Object.assign(collisionClient.world.hero,collisionSpawn);
  const other={id:'aaaaaaaaaaaaaaaa',active:true,hero:{...collisionSpawn}};
  collisionClient.peers.set(other.id,other);
  collisionClient.separateOverlappingSpawn(other);
  check(Math.hypot(collisionClient.world.hero.x-other.hero.x,collisionClient.world.hero.y-other.hero.y)>1100,
    'Two accounts that hash to the same grove are re-spawned far apart');
  // Late joiners still learn about all depleted deposits, even past 40 changes.
  const syncClient=new I.OnlineClient({ephemeral:true});syncClient.connected=true;
  syncClient.world.nodes.forEach(node=>{node.amount=0;node.regrow=30;});
  const packets=[];syncClient.sendRelay=packet=>{packets.push(packet);return true;};
  syncClient.broadcastNodes();
  check(packets.length===Math.ceil(syncClient.world.nodes.length/25)&&
        packets.every(p=>p.t==='nd'&&p.d.length<=25&&JSON.stringify(p).length<2048)&&
        packets.reduce((n,p)=>n+p.d.length,0)===syncClient.world.nodes.length,
        'All 645 depleted nodes sync to late joiners in safely-sized packets');
  const placed=[];
  for(let i=0;i<6;i++){
    // Scatter settlements across six districts, preserving buildable pads.
    const here={x:I.GROVE_CENTERS[[12,7,17,6,18,13][i]][0],y:I.GROVE_CENTERS[[12,7,17,6,18,13][i]][1]};
    shared.hero.x=here.x;shared.hero.y=here.y;
    const site=shared.suggestedBarracksSite();
    check(!!site&&shared.checkBarracksPlacement(site).ok,`Barracks site #${i+1} fits cleanly near (${here.x},${here.y}) → (${site?.x},${site?.y})`);
    const b={...shared.makeBarracks(site),id:'b-'+i};
    placed.push(b);shared.extraBarracks=placed.slice();
  }
  const anyOverlap=placed.some((a,i)=>placed.some((b,j)=>j>i&&Math.abs(a.x-b.x)<a.w+35&&Math.abs(a.y-b.y)<a.h+35));
  check(!anyOverlap,'All six barracks footprints are pairwise non-overlapping with 35px clearance');
  check(placed.every(b=>shared.nodes.every(n=>{const cx=Math.max(b.x-b.w/2,Math.min(b.x+b.w/2,n.x)),cy=Math.max(b.y-b.h/2,Math.min(b.y+b.h/2,n.y));return Math.hypot(n.x-cx,n.y-cy)>=n.radius+35;})),'No barracks footprint touches any shared deposits');
  shared.hero.x=0;shared.hero.y=0;

  // 2b. Temporary local playtest cheat. It must not mint permanent inventory.
  const cheat=new I.World({ownerId:'cheat'});
  const originalInventory=JSON.stringify(cheat.resources);
  check(cheat.toggleTestMaterials()&&cheat.canAfford({wood:999999,metal:999999}),
    'H test mode unlocks unlimited resources without adding inventory');
  const cheatSite=cheat.suggestedBarracksSite();
  check(cheat.tryBuildBarracks(cheatSite).ok&&JSON.stringify(cheat.resources)===originalInventory,
    'Barracks construction does not spend resources in test mode');
  check(cheat.cancelConstruction().ok&&JSON.stringify(cheat.resources)===originalInventory,
    'Canceling a test-funded barracks cannot generate a refund exploit');
  cheat.barracks=cheat.makeBarracks(cheatSite);
  check(cheat.tryTrain().ok&&JSON.stringify(cheat.resources)===originalInventory,
    'Soldier recruitment does not spend resources in test mode');
  check(cheat.cancelTraining().ok&&JSON.stringify(cheat.resources)===originalInventory,
    'Canceling test-funded training cannot mint resources');
  check(!cheat.toggleTestMaterials()&&!cheat.canAfford({wood:999999}),
    'Pressing H again restores the normal economy');
  const runner=new I.World();runner.hero.x=0;runner.hero.y=0;
  const startX=runner.hero.x;
  for(let i=0;i<4;i++)runner.step(0.05,{dx:1,dy:0,punch:false,aimMode:'movement'});
  check(runner.hero.x-startX>110,'Fast playtest speed moves the hero over 110 units in 0.2s');
  check(new Set(I.REGIONS.map(r=>r.name)).size===5,'Five GDD and story-inspired biomes are represented');

  // 3. Full gathering, barracks build, soldier training & A* pathfinding out the east doorway.
  const sim=new I.World({ownerId:'sim'});
  const woodNode=sim.nodes.find(n=>n.type==='wood'),stoneNode=sim.nodes.find(n=>n.type==='stone');
  sim.hero.x=woodNode.x;sim.hero.y=woodNode.y+woodNode.radius+CONFIG.heroRadius+8;
  sim.hero.angle=Math.atan2(woodNode.y-sim.hero.y,woodNode.x-sim.hero.x);
  for(let i=0;i<300&&sim.resources.wood<25;i++)sim.step(0.05,{dx:0,dy:0,punch:true});
  sim.hero.x=stoneNode.x;sim.hero.y=stoneNode.y+stoneNode.radius+CONFIG.heroRadius+8;
  sim.hero.angle=Math.atan2(stoneNode.y-sim.hero.y,stoneNode.x-sim.hero.x);
  for(let i=0;i<300&&sim.resources.stone<12;i++)sim.step(0.05,{dx:0,dy:0,punch:true});
  check(sim.resources.wood>=20&&sim.resources.stone>=10,'Hero punches and gathers wood + stone from deposits');
  sim.hero.x=0;sim.hero.y=0;sim.resources.scrap=20;sim.resources.wood=45;
  const site=sim.suggestedBarracksSite();
  check(sim.tryBuildBarracks(site).ok,'Hero starts barracks construction');
  for(let i=0;i<50;i++)sim.step(0.05,{dx:0,dy:0,punch:false});
  check(!!sim.barracks&&!sim.construction,'Barracks construction completes in 2s');
  for(let s=0;s<2;s++){
    check(sim.tryTrain().ok,`Barracks starts training soldier #${s+1}`);
    for(let i=0;i<21;i++)sim.step(0.05,{dx:0,dy:0,punch:false});
  }
  check(sim.soldiers.length===2&&sim.soldiers.every(u=>sim.insideBarracks(u)),'Trained soldiers spawn stationed inside barracks');
  sim.selectAll();
  const westGoal={x:sim.barracks.x-sim.barracks.w/2-220,y:sim.barracks.y};
  check(sim.issueMove(westGoal).ok,'Move order plans A* route around cots, out east doorway, and around walls');
  let wallCollision=false;
  for(let i=0;i<900;i++){
    sim.step(0.05,{dx:0,dy:0,punch:false});
    if(sim.soldiers.some(u=>sim.blocked(u.x,u.y,CONFIG.soldierRadius-.5)))wallCollision=true;
    if(sim.soldiers.every(u=>Math.hypot(u.x-westGoal.x,u.y-westGoal.y)<95))break;
  }
  check(!wallCollision,'Soldiers never clip barracks walls or cots');
  check(sim.soldiers.every(u=>!sim.insideBarracks(u)&&Math.hypot(u.x-westGoal.x,u.y-westGoal.y)<95),'Soldiers exit east doorway and arrive west of barracks');

  // 3b. GDD Frontier resources, territory capture and elite recruitment.
  check(['aquite','lavite','solargold','cryo'].every(k=>I.RESOURCE_TYPES.includes(k)&&shared.nodes.some(n=>n.type===k)),
    'Aquite, Lavite, Solar-Gold and Cryo-Crystals appear in their biomes');
  check(I.REGIONS.filter(r=>r.rare).every(r=>shared.nodes.some(n=>n.type===r.rare&&Math.hypot(n.x-r.x,n.y-r.y)<500)),
    'Each elemental biome contains its corresponding rare resource');
  const founder=new I.World({shared:true,ownerId:'founder'});founder.ownerName='Founder';
  founder.hero.x=0;founder.hero.y=0;
  for(let i=0;i<110;i++)founder.step(.05,{dx:0,dy:0,punch:false});
  const center=founder.currentRegion();
  check(founder.territories[center.index].ownerId==='founder'&&founder.xp>=70,
    'Holding a neutral territory pedestal for five seconds claims it and awards XP');
  check(!founder.applyTerritoryClaim(center.index,'intruder','Intruder',Date.now()+5000),
    'A later conflicting claim cannot steal an existing territory');
  founder.barracks=founder.makeBarracks({x:-1000,y:0});founder.toggleTestMaterials();
  founder.initV6();founder.structures.push({id:'test-archery',type:'archery',x:550,y:500,hp:250,maxHp:250,cooldown:0,production:0});
  for(const v of Object.keys(I.TROOP_TYPES)){
    check(founder.tryTrain(v).ok,`${I.TROOP_TYPES[v].label} can enter the training queue in test mode`);
    check(founder.cancelTraining().ok,`${I.TROOP_TYPES[v].label} refunds safely`);
  }
  check(founder.resources.aquite===0&&founder.resources.solargold===0,
    'Unlimited test mode never fabricates rare materials in saved inventory');
  // 4. Live 3-client KA relay test: two players build barracks + zero-host failover.
  log('Connecting ephemeral test clients to live KA relay…');
  const testRoom='ilmpire-test-'+Math.random().toString(36).slice(2,10);
  const clientA=new I.OnlineClient({room:testRoom,ephemeral:true});
  const clientB=new I.OnlineClient({room:testRoom,ephemeral:true});
  let clientC=null,ticker=null;
  try{
    await clientA.connect('Alpha');
    await waitFor(()=>clientA.connected,6000,'Alpha connects first to relay room');
    await clientB.connect('Bravo');
    ticker=setInterval(()=>{
      const now=performance.now();
      clientA.step(0.05,{dx:0,dy:0,punch:false},now);
      clientB.step(0.05,{dx:0,dy:0,punch:false},now);
      if(clientC)clientC.step(0.05,{dx:0,dy:0,punch:false},now);
    },45);
    await waitFor(()=>clientA.connected&&clientB.connected&&clientA.onlinePlayerCount()===2&&clientB.onlinePlayerCount()===2,9000,'Alpha and Bravo join shared relay room');
    await waitFor(()=>Math.hypot(clientA.world.hero.x-clientB.world.hero.x,clientA.world.hero.y-clientB.world.hero.y)>1100,5000,'Alpha and Bravo have distinct, well-separated spawns');
    check(true,'Live KA relay connected Alpha + Bravo into one shared room');
    check(true,'Two players start in different areas of the map');
    const firstClaim=clientA.world.currentRegion();
    const claimedAt=Date.now();
    check(clientA.world.applyTerritoryClaim(firstClaim.index,clientA.ownerId,'Alpha',claimedAt),
      'Alpha captures a territory in the shared room');
    clientA.broadcastTerritories();
    await waitFor(()=>clientB.world.territories[firstClaim.index].ownerId===clientA.ownerId,5000,
      'Bravo receives Alpha territory ownership');
    check(true,'Claimed territory synchronizes to the second player');

    // Alpha builds a barracks at (-1000, 0).
    clientA.world.hero.x=0;clientA.world.hero.y=-60;
    clientA.world.resources={wood:40,stone:20,scrap:20,metal:0};
    check(clientA.execute('build',{x:-1000,y:0}).ok,'Alpha starts building barracks at (-1000,0)');
    for(let i=0;i<50;i++)clientA.step(0.05,{dx:0,dy:0,punch:false},performance.now());
    check(!!clientA.world.barracks,'Alpha barracks construction completed');
    await waitFor(()=>clientB.world.extraBarracks.some(b=>b.x===-1000&&b.ownerName==='Alpha'),5000,'Bravo receives Alpha barracks');
    clientB.world.hero.x=0;clientB.world.hero.y=60;
    check(!clientB.world.checkBarracksPlacement({x:-1000,y:0}).ok,'Bravo cannot overlap Alpha barracks');

    // Bravo builds independently on a different resource-rich district.
    clientB.world.hero.x=I.GROVE_CENTERS[18][0];clientB.world.hero.y=I.GROVE_CENTERS[18][1];
    const bravoSite=clientB.world.suggestedBarracksSite();
    clientB.world.resources={wood:50,stone:20,scrap:25,metal:0};
    check(!!bravoSite&&clientB.execute('build',bravoSite).ok,'Bravo starts a barracks on a separate district');
    for(let i=0;i<50;i++)clientB.step(0.05,{dx:0,dy:0,punch:false},performance.now());
    check(!!clientB.world.barracks,'Bravo barracks construction completed');
    clientB.world.toggleTestMaterials();
    check(clientB.execute('train',{variant:'aqua'}).ok,'Bravo trains an Aqua Guard with unlimited test materials');
    for(let i=0;i<50;i++)clientB.step(0.05,{dx:0,dy:0,punch:false},performance.now());
    check(clientB.world.soldiers.length===1&&clientB.world.soldiers[0].variant==='aqua','Bravo Aqua Guard spawned inside the barracks');
    await waitFor(()=>clientA.world.extraBarracks.some(b=>b.x===bravoSite.x&&b.y===bravoSite.y&&b.ownerName==='Bravo')&&
      clientA.world.remotePlayers.some(p=>p.name==='Bravo'&&(p.soldiers||[]).length===1),5000,'Alpha receives Bravo barracks and soldier');
    check(clientA.world.remotePlayers.some(p=>p.name==='Bravo'&&(p.soldiers||[]).some(s=>s.variant==='aqua')),'Aqua Guard type synchronizes to Alpha');
    check(true,'Both players simultaneously own separate barracks & troops in the shared room');

    // Shared deposit depletion sync.
    const targetIdx=0,nA=clientA.world.nodes[targetIdx];
    clientA.world.hero.x=nA.x;clientA.world.hero.y=nA.y+nA.radius+CONFIG.heroRadius+6;
    clientA.world.hero.angle=Math.atan2(nA.y-clientA.world.hero.y,nA.x-clientA.world.hero.x);
    for(let i=0;i<15&&nA.amount===CONFIG.nodeCapacity;i++)clientA.step(0.05,{dx:0,dy:0,punch:true},performance.now());
    await waitFor(()=>clientB.world.nodes[targetIdx].amount<CONFIG.nodeCapacity,5000,'Shared deposit punch syncs to Bravo');
    await waitFor(()=>clientB.world.nodes[targetIdx].amount===nA.amount,5000,'Shared deposit amounts converge');
    check(clientB.world.nodes[targetIdx].amount===nA.amount,'Shared deposit amount matches across players');

    // Zero-host failover: disconnect Alpha (first player) and connect Charlie!
    clientA.disconnect();
    await sleep(650);
    check(clientB.connected,'Bravo stays connected uninterrupted when Alpha leaves');
    clientC=new I.OnlineClient({room:testRoom,ephemeral:true});
    await clientC.connect('Charlie');
    await waitFor(()=>clientC.connected&&clientC.world.extraBarracks.some(b=>b.x===bravoSite.x&&b.y===bravoSite.y&&b.ownerName==='Bravo'),7000,'Charlie joins room after Alpha left and receives Bravo barracks');
    check(true,'Zero-host failover verified: Charlie joined seamlessly after first player left');
  }finally{
    if(ticker)clearInterval(ticker);
    clientA.disconnect();clientB.disconnect();if(clientC)clientC.disconnect();
  }
  return {ok:passed===total,passed,total};
 };
 root.__ilmpireRunTests=I.runSelfTests;
})(globalThis);


/* ===== v13: persistence-backed empires, diplomacy and world chat ===== */
(function(root){
'use strict';
const I=root.Ilmpire,N=I.OnlineClient.prototype,U=I.Interface.prototype;
const $=id=>document.getElementById(id);
const basePrepare=N.prepareWorld,baseEnter=N.enterConnected,baseHandle=N.handleV7,baseDisconnect=N.disconnect;
let selectedTab='chat',channel='world';
const esc=txt=>String(txt??'').slice(0,200);
const ownEmpire=net=>Object.values(net.v13Empires||{}).find(e=>e.members?.includes(net.ownerId));
const alive=()=>root.__ilmpireTest?.network;
function send(obj){const n=alive();return !!(n?.connected&&n.sendV7(obj));}
function status(msg){$('socialStatus').textContent=msg;}
function options(parent,buttons){parent.replaceChildren();for(const [label,fn] of buttons){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);parent.appendChild(b);}}
function render(){const n=alive();if(!n)return;const connected=!!n.connected,e=ownEmpire(n);
 status(connected?('Online · '+(e?'Member of '+e.name:'Independent commander')+' · '+Object.keys(n.v13Empires||{}).length+' empires'):'Offline · Connect to use live chat and diplomacy');
 document.querySelectorAll('[data-social]').forEach(b=>b.classList.toggle('active',b.dataset.social===selectedTab));
 $('socialChatPane').hidden=selectedTab!=='chat';$('socialEmpirePane').hidden=selectedTab!=='empire';$('socialDiplomacyPane').hidden=selectedTab!=='diplomacy';
 if(selectedTab==='chat'){
  const feed=$('socialFeed'),nearBottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<55;feed.replaceChildren();
  const rows=(n.v13Messages||[]).filter(m=>m.channel==='world'||(m.empire&&e&&m.empire===e.id));
  for(const m of rows.slice(-75)){const p=document.createElement('p'),time=document.createElement('span'),who=document.createElement('strong'),txt=document.createElement('span');
   time.className='chat-time';time.textContent=new Date(m.at||Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
   who.textContent=(m.channel==='empire'?'[EMPIRE] ':'')+esc(m.name||'Hero')+': ';txt.textContent=esc(m.text);p.append(time,who,txt);feed.appendChild(p);
  }
  if(!rows.length){const p=document.createElement('p');p.textContent='No messages yet. Start a conversation.';feed.appendChild(p);}
  if(nearBottom)feed.scrollTop=feed.scrollHeight;
  $('socialInput').placeholder=channel==='empire'?'Message your empire...':'Message the world...';$('socialSend').disabled=!connected||channel==='empire'&&!e;
 } else if(selectedTab==='empire'){
  const actions=$('socialEmpireActions'),roster=$('socialRoster');roster.replaceChildren();
  const invites=(n.v13Invites||[]);$('socialEmpireDescription').textContent=e?e.name+' · '+e.members.length+' members · Leader: '+(n.v7Owners?.get(e.leader)?.name||e.leader):'Establish an empire, or accept an invitation to another faction.';
  const buttons=[];
  if(!e){buttons.push(['Found empire',()=>{const name=prompt('Name your empire (3–30 characters)');if(name?.trim())send({type:'v10_empire',action:'found',name:name.trim().slice(0,30)});}]);}
  else {buttons.push(['World chat',()=>{selectedTab='chat';channel='world';render();}]);buttons.push(['Empire chat',()=>{selectedTab='chat';channel='empire';render();}]);buttons.push(['Leave empire',()=>{if(confirm('Leave this empire?'))send({type:'v10_empire',action:'leave'});}]);}
  options(actions,buttons);
  for(const invite of invites){const line=document.createElement('div');line.className='social-entry';const t=document.createElement('span');t.textContent='Invitation to '+invite.name;const b=document.createElement('button');b.textContent='JOIN';b.onclick=()=>send({type:'v10_empire',action:'accept',empire:invite.empire});line.append(t,b);roster.appendChild(line);}
  if(e){const ids=new Set(e.members);for(const id of e.members){const line=document.createElement('div');line.className='social-entry';const t=document.createElement('span');t.textContent=(n.v7Owners?.get(id)?.name||id)+(id===e.leader?' · LEADER':'');line.appendChild(t);roster.appendChild(line);}
   if(e.leader===n.ownerId){const peers=[...(n.v7Owners?.entries()||[])].filter(([id])=>id!==n.ownerId&&!ids.has(id)).slice(0,50);for(const [id,p] of peers){const line=document.createElement('div');line.className='social-entry';const t=document.createElement('span');t.textContent=(p.name||id)+' · '+id.slice(0,7);const b=document.createElement('button');b.textContent='INVITE';b.onclick=()=>send({type:'v10_empire',action:'invite',target:id});line.append(t,b);roster.appendChild(line);}}
  }
 } else {
   const list=$('socialAlliances');list.replaceChildren();const all=Object.values(n.v13Empires||{});for(const other of all){if(e&&other.id===e.id)continue;const linked=!!n.v13Alliances?.some(a=>a.includes(other.id)&&e&&a.includes(e.id));const received=n.v13Offers?.some(o=>o.to===e?.id&&o.from===other.id);const div=document.createElement('div');div.className='social-entry';const label=document.createElement('span');label.textContent=other.name+' · '+other.members.length+' members'+(linked?' · ALLIED':received?' · OFFER RECEIVED':'');div.appendChild(label);
    if(e?.leader===n.ownerId){const b=document.createElement('button');b.textContent=linked?'END ALLIANCE':received?'ACCEPT':'PROPOSE';b.onclick=()=>send({type:'v10_alliance',action:linked?'break':received?'accept':'propose',target:other.id});div.appendChild(b);}list.appendChild(div);}
   if(!all.length){const note=document.createElement('p');note.textContent='No empires have been founded yet.';list.appendChild(note);}
  }
 }
N.prepareWorld=function(...a){const r=basePrepare.apply(this,a);this.v13Empires={};this.v13Invites=[];this.v13Offers=[];this.v13Alliances=[];this.v13Messages=[];return r;};
N.enterConnected=function(...a){const was=this.connected,r=baseEnter.apply(this,a);
 if(!was)this.sendV7({type:'v10_ready'});return r;};
N.disconnect=function(...a){const r=baseDisconnect.apply(this,a);render();return r;};
N.handleV7=function(m){if(m?.type==='v10_snapshot'||m?.type==='v10_update'){
  if(m.empires)this.v13Empires=m.empires;if(m.invites)this.v13Invites=m.invites;if(m.offers)this.v13Offers=m.offers;if(m.alliances)this.v13Alliances=m.alliances;if(m.messages)this.v13Messages=m.messages;
  if(!$('socialModal').hidden)render();return;
 }if(m?.type==='v10_chat'){
  if(m.message&&typeof m.message.text==='string'){this.v13Messages.push(m.message);this.v13Messages=this.v13Messages.slice(-80);}if(!$('socialModal').hidden)render();return;
 }if(m?.type==='v10_error'){this.world.say(esc(m.message||'Social action failed'));if(!$('socialModal').hidden)status(esc(m.message));return;}
 return baseHandle.call(this,m);
};
const baseCloseAll=U.closeAll,baseModal=U.isModalOpen,baseShortcut=U.shortcut;
U.closeAll=function(...args){$('socialModal').hidden=true;return baseCloseAll.apply(this,args);};
U.isModalOpen=function(){return !$('socialModal').hidden||baseModal.call(this);};
U.shortcut=function(code,event){if(code==='KeyT'&&!event?.repeat&&!event?.ctrlKey&&!event?.metaKey&&!event?.altKey){toggleSocial();return true;}if(code==='Escape'&&!$('socialModal').hidden){toggleSocial(false);return true;}return baseShortcut.call(this,code,event);};
function toggleSocial(open){const el=$('socialModal'),ui=root.__ilmpireTest?.ui,show=open===undefined?el.hidden:!!open;if(show){ui?.closeAll();ui?.controls?.stop();el.hidden=false;selectedTab='chat';render();$('socialInput').focus();}else{el.hidden=true;ui?.controls?.canvas?.focus({preventScroll:true});}}
$('openSocial').addEventListener('click',()=>toggleSocial());$('closeSocial').addEventListener('click',()=>toggleSocial(false));
$('socialModal').addEventListener('pointerdown',ev=>{if(ev.target===$('socialModal'))toggleSocial(false);});
document.querySelectorAll('[data-social]').forEach(b=>b.addEventListener('click',()=>{selectedTab=b.dataset.social;render();}));
$('socialForm').addEventListener('submit',ev=>{ev.preventDefault();const input=$('socialInput'),text=input.value.trim();if(!text)return;if(send({type:'v10_chat',text:text.slice(0,180),channel})){input.value='';}else status('Connect to the shared world to send chat.');});
root.__ilmpireSocial={render,toggleSocial,ownEmpire:()=>ownEmpire(alive())};
})(globalThis);


/* ===== v14: multiplayer stability + visual polish diagnostics ===== */
(function(root){
'use strict';
const I=root.Ilmpire,N=I.OnlineClient.prototype,R=I.Renderer.prototype;
const oldOpen=N.openSocket,oldHandle=N.handleV7,oldEnter=N.enterConnected;
// Prevent obsolete socket event handlers or duplicate packets from modifying a new session.
N.openSocket=async function(...args){
 const generation=this.generation;
 await oldOpen.apply(this,args);
 const socket=this.ws;
 if(!socket)return;
 socket.addEventListener('message',event=>{
   if(generation!==this.generation||socket!==this.ws||typeof event.data!=='string')return;
   // The join snapshot may contain more than 200 KB when multiple bases are present.
   if(event.data.length>1000000){this.world?.say('World snapshot exceeded safe size; reconnecting.');this.retry('World snapshot too large',socket);}
 });
};
// Prevent massive world snapshots from being silently discarded by the v7 listener.
// The previous protocol listener used a 200-KB maximum before JSON parsing.
// Its messages are handled via the following v14 fallback only if larger than that limit.
N.openSocket=(function(base){return async function(...args){
 await base.apply(this,args);
 const socket=this.ws,gen=this.generation;
 if(!socket)return;
 socket.addEventListener('message',event=>{
  if(socket!==this.ws||gen!==this.generation||typeof event.data!=='string')return;
  const str=event.data;
  if(str.length<=200000||str.length>1000000||!str.startsWith('{"type":"v7_snapshot"'))return;
  try{this.handleV7(JSON.parse(str));}catch(error){console.warn('Ilmpire: unable to apply large world snapshot',error);}
 });
};})(N.openSocket);
// Recover from a re-entrant handshake without duplicating social listeners.
N.enterConnected=function(...args){
 const was=this.connected;
 const answer=oldEnter.apply(this,args);
 if(!was&&this.connected){
   this.v14EnteredAt=Date.now();
   // Incoming avatars and NPCs start fresh; do not carry interpolation over from prior rooms.
   this._v8EnemyById=null;
 }
 return answer;
};
N.handleV7=function(msg){
 if(msg?.type==='v7_snapshot'&&msg.world&&typeof msg.world==='object'){
   // Validate high-cardinality player fields before feeding them to rendering systems.
   if(!msg.world.players||typeof msg.world.players!=='object')msg.world.players={};
   if(Object.keys(msg.world.players).length>300){console.warn('Ilmpire: too many snapshot owners');return;}
 }
 return oldHandle.call(this,msg);
};
R.hero=function(base){return base;}(R.hero);
})(globalThis);


/* ===== v15 collision accuracy: sweep fast shots from their previous to new position ===== */
(function(root){
 'use strict';
 const W=root.Ilmpire.World.prototype,original=W.updateV6;
 const toSegment=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy;
   const t=d>0?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/d)):0;
   return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
 W.updateV6=function(dt){
   const before=(this.projectiles||[]).map(p=>({ref:p,x:p.x,y:p.y}));
   original.call(this,dt);
   if(!before.length||!this.enemies?.length)return;
   for(const prev of before){const shot=prev.ref;
     if(shot.expired||!this.projectiles.includes(shot))continue;
     const start={x:prev.x,y:prev.y},end={x:shot.x,y:shot.y};
     // Only process swept collisions missed by the normal endpoint test.
     const target=this.enemies.find(e=>e.alive&&toSegment(e,start,end)<=32+(shot.radius||5));
     if(!target)continue;
     if(shot.aoe){for(const e of this.enemies)if(e.alive&&Math.hypot(e.x-target.x,e.y-target.y)<=shot.aoe+32)
        this.hitEnemy(e,shot.damage,'hero',shot.effect||'');}
     else this.hitEnemy(target,shot.damage,'hero',shot.effect||'');
     shot.expired=true;
   }
   this.projectiles=this.projectiles.filter(p=>!p.expired);
 };
})(globalThis);

/* @3d-begin */
/* Ilmpire shared terrain, obstacles and collision.
   The 3D renderer and the game rules read the SAME data from here, so what you
   see is what you collide with. Everything is deterministic (no Math.random) so
   every browser, and every multiplayer client, builds the identical world. */
(function (root) {
  'use strict';

  const I = root.Ilmpire;
  if (!I || !I.World) return;

  const BLOCK = 60;
  const STEP = 30;
  const MAX_STEP_HEIGHT = 38;
  const MAX_STEPS = 16;
  const LIMIT = (I.CONFIG && I.CONFIG.worldLimit) || 6800;
  const WATER = new Set(['river', 'creek', 'lake', 'oasis', 'ice']);
  const STRUCTURE_RADII = Object.freeze({
    wall: 42, tower: 40, watchpost: 38, beacon: 34, hq: 58,
    hospital: 52, forge: 52, depot: 52, workshop: 52,
    collector: 48, archery: 48, shrine: 40,
  });
  const STRUCTURE_HALF = Object.freeze({
    wall: [55, 30], tower: [48, 48], watchpost: [43, 43], beacon: [40, 40],
    hq: [66, 56], hospital: [60, 50], forge: [63, 55], depot: [60, 50],
    workshop: [60, 50], collector: [60, 50], archery: [55, 45], shrine: [30, 30],
  });
  // Off the district roads and resource groves: real sheer rock faces to route around.
  const MESAS = Object.freeze([
    { x: -3600, z: -3600, radius: 190, rise: 100 },
    { x: -3500, z: 3500, radius: 190, rise: 100 },
    { x: 3500, z: 3500, radius: 190, rise: 115 },
    { x: 3900, z: -3300, radius: 190, rise: 105 },
    { x: -1200, z: -1200, radius: 155, rise: 80 },
  ]);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const hash = (x, z) => {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const flat = (d, a, b) => 1 - smooth(clamp((d - a) / (b - a), 0, 1));
  const keyOf = (bx, bz) => bx * 100003 + bz;
  const finite = (n) => typeof n === 'number' && Number.isFinite(n);

  const makeState = (world = null) => ({
    world,
    nodesRef: null,
    enemiesRef: null,
    zoneBlocks: new Set(),
    spawnZones: [],
    sites: [],
    siteKeys: null,
    padMemory: new Map(),
    clears: [],
    structs: [],
    braziers: [],
    brazierBuckets: new Map(),
    heightCache: new Map(),
    floraCache: new Map(),
    dirty: [],
    rev: 0,
  });
  const worldStates = new WeakMap();
  let S = makeState();

  // Exact, smooth distance to the nearest road. (The game's own nearestTrail() is only valid within ~100 units and
  // flips to "no trail" along a 320-unit grid, which made cliffs along every grid line near a road.)
  const TRAIL_CELL = 400;
  const TRAIL_REACH = 470;
  const trailBuckets = new Map();
  (function buildTrails() {
    for (const road of I.DISTRICT_ROADS) {
      let prev = I.roadPoint(road, 0);
      for (let k = 1; k <= 28; k += 1) {
        const next = I.roadPoint(road, k / 28);
        const seg = { x: prev.x, y: prev.y, dx: next.x - prev.x, dy: next.y - prev.y };
        seg.len2 = seg.dx * seg.dx + seg.dy * seg.dy || 1;
        const ax = Math.floor((Math.min(prev.x, next.x) - TRAIL_REACH) / TRAIL_CELL);
        const bx = Math.floor((Math.max(prev.x, next.x) + TRAIL_REACH) / TRAIL_CELL);
        const ay = Math.floor((Math.min(prev.y, next.y) - TRAIL_REACH) / TRAIL_CELL);
        const by = Math.floor((Math.max(prev.y, next.y) + TRAIL_REACH) / TRAIL_CELL);
        for (let gx = ax; gx <= bx; gx += 1) {
          for (let gy = ay; gy <= by; gy += 1) {
            const key = `${gx},${gy}`;
            let list = trailBuckets.get(key);
            if (!list) trailBuckets.set(key, (list = []));
            list.push(seg);
          }
        }
        prev = next;
      }
    }
  })();
  function trailDist(x, z) {
    const list = trailBuckets.get(`${Math.floor(x / TRAIL_CELL)},${Math.floor(z / TRAIL_CELL)}`);
    if (!list) return Infinity;
    let best = Infinity;
    for (const seg of list) {
      const t = clamp(((x - seg.x) * seg.dx + (z - seg.y) * seg.dy) / seg.len2, 0, 1);
      const d = Math.hypot(x - seg.x - seg.dx * t, z - seg.y - seg.dy * t);
      if (d < best) best = d;
    }
    return best;
  }

  // Distance (in world units) to the nearest water edge. Negative = inside water.
  function waterDist(x, z) {
    let d = Math.abs(x - I.RIVER_X(z)) - 170;
    for (const lake of I.WATER_LAKES) {
      const q = Math.hypot((x - lake.x) / lake.rx, (z - lake.y) / lake.ry);
      d = Math.min(d, (q - 1) * Math.min(lake.rx, lake.ry));
    }
    for (const sourceY of [-4800, -2400]) {
      const maxX = I.RIVER_X(sourceY - 490) + 30;
      const cx = clamp(x, -6000, maxX);
      d = Math.min(d, Math.hypot(x - cx, z - I.CREEK_Y({ y: sourceY }, cx)) - 75);
    }
    return d;
  }

  // The natural, pad-free height of the ground at a point, in world units.
  // Rolling hills quantised to 30-unit steps. Every flattening zone is wide
  // enough that neighbouring blocks never differ by more than one step.
  function natural(x, z) {
    const t = I.terrainAt(x, z);
    if (WATER.has(t.kind) || t.kind === 'lava') return -STEP;
    if (t.kind === 'bridge') return 0;
    const w = I.landscapeWeights(x, z);
    let raw = 30
      + Math.sin(x * 0.0011 + z * 0.0006) * 34
      + Math.cos(z * 0.0014 - x * 0.0008) * 26
      + Math.sin(x * 0.0037 + z * 0.0029) * 10
      + w[1] * 20 + w[2] * 14 + w[3] * 34;
    // Mountains ring the playable map, but never close to water, so no sheer drops beside rivers.
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge > LIMIT - 700) raw += (edge - (LIMIT - 700)) * 0.2 * smooth(clamp(waterDist(x, z) / 700, 0, 1));
    raw = mix(raw, 18, flat(trailDist(x, z), 70, 520));
    raw = mix(raw, 4, flat(Math.abs(x - I.RIVER_X(z)), 190, 760));
    for (const lake of I.WATER_LAKES) {
      const q = Math.hypot((x - lake.x) / lake.rx, (z - lake.y) / lake.ry);
      if (q < 3.8) raw = mix(raw, 4, flat(q, 1, 3.8));
    }
    for (const sourceY of [-4800, -2400]) {
      // Distance to the creek as a segment with rounded ends, so its banks fade out smoothly at the source.
      const maxX = I.RIVER_X(sourceY - 490) + 30;
      const cx = clamp(x, -6000, maxX);
      const d = Math.hypot(x - cx, z - I.CREEK_Y({ y: sourceY }, cx));
      if (d < 600) raw = mix(raw, 6, flat(d, 110, 600));
    }
    for (const b of I.WATER_BRIDGES) {
      const d = Math.hypot(x - b.x, z - b.y);
      if (d < 520) raw = mix(raw, 6, flat(d, 160, 520));
    }
    for (const r of I.REGIONS) {
      const d = Math.hypot(x - r.x, z - r.y);
      if (d < 700) raw = mix(raw, 18, flat(d, 180, 700));
      if (r.name === 'Lava') {
        const q = Math.hypot((x - r.x - 570) / 258, (z - r.y - 530) / 176);
        if (q < 3.2) raw = mix(raw, 6, flat(q, 1, 3.2));
      }
    }
    for (const mesa of MESAS) {
      const distance = Math.max(Math.abs(x - mesa.x), Math.abs(z - mesa.z));
      if (distance < mesa.radius) {
        raw += mesa.rise * (distance < mesa.radius - 42 ? 1 : smooth((mesa.radius - distance) / 42));
      }
    }
    return clamp(Math.round(raw / STEP), 0, MAX_STEPS) * STEP;
  }

  // Terraforming: buildings get a flat pad, with a ring of blocks easing back to the land.
  function heightAtBlock(bx, bz) {
    const key = keyOf(bx, bz);
    const cached = S.heightCache.get(key);
    if (cached !== undefined) return cached;
    const x = (bx + 0.5) * BLOCK;
    const z = (bz + 0.5) * BLOCK;
    let h = natural(x, z);
    const dry = h >= 0;
    for (const site of S.sites) {
      const dx = Math.max(site.x0 - x, 0, x - site.x1);
      const dz = Math.max(site.z0 - z, 0, z - site.z1);
      const k = Math.ceil(Math.max(dx, dz) / BLOCK);
      // Inside a footprint the ground is always filled level (even a shoreline); only dry land eases back out.
      if (k === 0) { h = site.h; break; }
      if (dry && k <= 3) h = clamp(h, site.h - STEP * k, site.h + STEP * k);
    }
    if (S.heightCache.size > 90000) S.heightCache.clear();
    S.heightCache.set(key, h);
    return h;
  }

  const heightAtWorld = (x, z) => heightAtBlock(Math.floor(x / BLOCK), Math.floor(z / BLOCK));

  function stepAllowed(fromX, fromZ, x, z, radius = 0) {
    const h = heightAtWorld(fromX, fromZ);
    const nextH = heightAtWorld(x, z);
    if (Math.abs(nextH - h) > MAX_STEP_HEIGHT) return false;

    // Crossing two block borders diagonally must not cut the corner of a cliff.
    if (Math.floor(fromX / BLOCK) !== Math.floor(x / BLOCK) &&
        Math.floor(fromZ / BLOCK) !== Math.floor(z / BLOCK) &&
        Math.abs(heightAtWorld(x, fromZ) - h) > MAX_STEP_HEIGHT &&
        Math.abs(heightAtWorld(fromX, z) - h) > MAX_STEP_HEIGHT) return false;

    // Leave a body-width margin at a sheer face. An old save or network update
    // may start already overlapping a cliff; it can move away, never deeper in.
    if (radius <= 0) return true;
    const r2 = radius * radius;
    const ix = Math.floor(x / BLOCK);
    const iz = Math.floor(z / BLOCK);
    for (let bz = iz - 1; bz <= iz + 1; bz += 1) {
      for (let bx = ix - 1; bx <= ix + 1; bx += 1) {
        if (Math.abs(heightAtBlock(bx, bz) - nextH) <= MAX_STEP_HEIGHT) continue;
        const edgeX = clamp(x, bx * BLOCK, (bx + 1) * BLOCK);
        const edgeZ = clamp(z, bz * BLOCK, (bz + 1) * BLOCK);
        const d2 = (x - edgeX) ** 2 + (z - edgeZ) ** 2;
        if (d2 >= r2) continue;
        const oldX = clamp(fromX, bx * BLOCK, (bx + 1) * BLOCK);
        const oldZ = clamp(fromZ, bz * BLOCK, (bz + 1) * BLOCK);
        const oldD2 = (fromX - oldX) ** 2 + (fromZ - oldZ) ** 2;
        if (oldD2 >= r2 || d2 < oldD2 - 0.01) return false;
      }
    }
    return true;
  }

  function siteCleared(x, z) {
    for (const r of S.clears) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return true;
    return false;
  }

  function makeBraziers(world) {
    const out = [];
    const add = (x, z, type, id) => {
      if (!finite(x) || !finite(z) || Math.max(Math.abs(x), Math.abs(z)) > LIMIT - 150) return;
      const terrain = I.terrainAt(x, z).kind;
      if (WATER.has(terrain) || terrain === 'lava') return;
      if (world.nodes?.some((node) => Math.hypot(x - node.x, z - node.y) < node.radius + 46)) return;
      out.push({ x, z, r: 15, type, id });
    };
    for (let i = 0; i < I.WATER_BRIDGES.length; i += 1) {
      const bridge = I.WATER_BRIDGES[i];
      const acrossX = bridge.axis === 'x';
      for (const side of [-1, 1]) {
        const along = side * 245;
        const across = side * 132;
        const x = bridge.x + (acrossX ? along : across);
        const z = bridge.y + (acrossX ? across : along);
        add(x, z, 'bridge', `bridge-${i}-${side}`);
      }
    }
    for (const region of I.REGIONS) {
      for (let side = 0; side < 4; side += 1) {
        const angle = side * Math.PI / 2;
        add(region.x + Math.cos(angle) * 215, region.y + Math.sin(angle) * 215, 'shrine', `shrine-${region.index}-${side}`);
      }
    }
    for (const b of world.allBarracks?.() || []) {
      const q = world.barracksBounds(b);
      if (!q) continue;
      for (const side of [-1, 1]) {
        add(q.right + 70, b.y + side * (b.doorWidth / 2 + 58), 'gate', `gate-${b.id}-${side}`);
      }
    }
    return out;
  }

  function rebuildBraziers(world) {
    S.braziers = makeBraziers(world);
    S.brazierBuckets.clear();
    for (const brazier of S.braziers) {
      const key = `${Math.floor(brazier.x / 180)},${Math.floor(brazier.z / 180)}`;
      if (!S.brazierBuckets.has(key)) S.brazierBuckets.set(key, []);
      S.brazierBuckets.get(key).push(brazier);
    }
  }

  function nearBraziers(x, z) {
    const bx = Math.floor(x / 180);
    const bz = Math.floor(z / 180);
    const found = [];
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const list = S.brazierBuckets.get(`${bx + dx},${bz + dz}`);
        if (list) found.push(...list);
      }
    }
    return found;
  }

  function computeFlora(bx, bz) {
    const x = (bx + 0.5) * BLOCK;
    const z = (bz + 0.5) * BLOCK;
    if (Math.max(Math.abs(x), Math.abs(z)) > LIMIT - 420) return null;
    if (S.zoneBlocks.has(keyOf(bx, bz))) return null;
    if (I.terrainAt(x, z).kind !== 'land') return null;
    if (siteCleared(x, z)) return null;
    if (nearBraziers(x, z).some((b) => Math.hypot(x - b.x, z - b.z) < 72 && !siteCleared(b.x, b.z))) return null;
    for (const zone of S.spawnZones) if (Math.hypot(x - zone.x, z - zone.z) < zone.r) return null;
    const h = heightAtBlock(bx, bz);
    if (h <= STEP && waterDist(x, z) < 175) return null;
    const trail = trailDist(x, z);
    const biome = I.biomeAt(x, z);
    const seed = hash(x * 0.11, z * 0.13);
    const seed2 = hash(x * 0.31 + 7, z * 0.17 + 3);
    const seed3 = hash(x * 0.57 + 1, z * 0.43 + 9);
    const chance = biome === 'Desert' ? 0.03 : biome === 'Lava' ? 0.05 : biome === 'Frost' ? 0.11 : 0.17;
    if (seed < chance && trail > 170) {
      const type = biome === 'Desert' ? 'cactus' : biome === 'Lava' ? 'spire'
        : (biome === 'Frost' ? seed2 > 0.35 : seed2 > 0.62) ? 'pine' : 'oak';
      return { x, z, h, type, r: type === 'cactus' ? 20 : type === 'spire' ? 24 : 22, seed, seed2, seed3, biome };
    }
    if (seed3 > 0.975 && trail > 130) return { x, z, h, type: 'boulder', r: 36, seed, seed2, seed3, biome };
    return null;
  }

  function flora(bx, bz) {
    const key = keyOf(bx, bz);
    if (S.world?.felledTrees?.has(`${bx}:${bz}`)) return null;
    const cached = S.floraCache.get(key);
    if (cached !== undefined) return cached;
    const o = computeFlora(bx, bz);
    if (S.floraCache.size > 60000) S.floraCache.clear();
    S.floraCache.set(key, o);
    return o;
  }

  function collectSites(world) {
    const out = [];
    const barracks = [];
    try { for (const b of world.allBarracks?.() || []) barracks.push(b); } catch { /* ignore */ }
    try { for (const b of world.allConstructions?.() || []) barracks.push(b); } catch { /* ignore */ }
    for (const b of barracks) {
      const q = world.barracksBounds?.(b);
      if (!q) continue;
      const built = b === world.barracks || world.extraBarracks?.includes(b);
      out.push({ key: `b:${built ? 'built' : 'site'}:${Math.round(b.x)}:${Math.round(b.y)}:${b.w}:${b.h}`, x0: q.left - 50, x1: q.right + 50, z0: q.top - 50, z1: q.bottom + 50, cx: b.x, cz: b.y });
    }
    const structs = [];
    const addStruct = (s) => {
      if (!s || !finite(s.x) || !finite(s.y) || !I.BUILDINGS?.[s.type]) return;
      const [hx, hz] = STRUCTURE_HALF[s.type] || [48, 48];
      structs.push({ x: s.x, y: s.y, r: STRUCTURE_RADII[s.type] || 48, hx, hz, type: s.type });
    };
    for (const s of world.structures || []) addStruct(s);
    const net = root.__ilmpireSyncClient;
    if (net?.connected && net.v7Owners) {
      for (const [owner, p] of net.v7Owners) {
        if (owner === net.ownerId) continue;
        for (const s of p?.structures || []) addStruct(s);
      }
    }
    for (const s of structs) {
      out.push({ key: `s:${s.type}:${Math.round(s.x)}:${Math.round(s.y)}`, x0: s.x - 80, x1: s.x + 80, z0: s.y - 80, z1: s.y + 80, cx: s.x, cz: s.y });
    }
    return { sites: out, structs };
  }

  function rebuildZones(world) {
    S.zoneBlocks = new Set();
    for (const node of world.nodes || []) {
      const r = node.radius + 100;
      const x0 = Math.floor((node.x - r) / BLOCK);
      const x1 = Math.floor((node.x + r) / BLOCK);
      const z0 = Math.floor((node.y - r) / BLOCK);
      const z1 = Math.floor((node.y + r) / BLOCK);
      for (let bz = z0; bz <= z1; bz += 1) for (let bx = x0; bx <= x1; bx += 1) S.zoneBlocks.add(keyOf(bx, bz));
    }
    for (const r of I.REGIONS) {
      const bx = Math.floor(r.x / BLOCK);
      const bz = Math.floor(r.y / BLOCK);
      for (let j = -4; j <= 4; j += 1) for (let k = -4; k <= 4; k += 1) S.zoneBlocks.add(keyOf(bx + k, bz + j));
    }
    S.nodesRef = world.nodes;
    S.floraCache.clear();
    S.rev += 1;
    S.dirty.push({ all: true });
  }

  function rebuildSpawnZones(world) {
    S.world = world;
    S.spawnZones = [];
    // A few of the game's enemy spawn points sit partly inside resource deposits; move them to open ground.
    for (const e of world.enemies || []) {
      if (!finite(e.spawnX) || !finite(e.spawnY) || !world.blocked(e.spawnX, e.spawnY, 20)) continue;
      const open = world.nearestOpen({ x: e.spawnX, y: e.spawnY }, 20);
      if (!open) continue;
      const atSpawn = Math.abs(e.x - e.spawnX) < 1 && Math.abs(e.y - e.spawnY) < 1;
      e.spawnX = open.x;
      e.spawnY = open.y;
      if (atSpawn) { e.x = open.x; e.y = open.y; }
    }
    for (const e of world.enemies || []) {
      if (finite(e.spawnX) && finite(e.spawnY)) S.spawnZones.push({ x: e.spawnX, z: e.spawnY, r: 130 });
    }
    S.enemiesRef = world.enemies;
    S.floraCache.clear();
    S.rev += 1;
    S.dirty.push({ all: true });
  }

