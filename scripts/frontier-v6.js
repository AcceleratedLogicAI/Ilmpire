/* ===== FRONTIER EXPANSION v6 =====
   Local PvE and economic playtest. Player ownership/claims/base rooms continue over the existing relay.
   PvE creatures, projectiles, crafted items and support structures are intentionally NOT server-authoritative.
*/
(function(root){
'use strict';
const I=root.Ilmpire,W=I.World.prototype,R=I.Renderer.prototype,U=I.Interface.prototype,M=I.WorldMap.prototype;
const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),cl=(v,a,b)=>Math.max(a,Math.min(b,v));
const OWN=r=>r.ownerId||'offline-hero';
const WEAPONS=I.WEAPONS={
 sword:{label:'Sword',icon:'⚔',damage:26,range:110,delay:.27,color:'#f0e9bf',description:'Quick melee slash'},
 bow:{label:'Bow',icon:'➶',damage:21,range:780,speed:1150,delay:.34,color:'#c9e7a8',description:'Fast ranged arrows'},
 hammer:{label:'Hammer',icon:'⚒',damage:35,range:105,delay:.34,color:'#f2bf81',description:'Mines resources and hits enemies'},
 sniper:{label:'Sniper',icon:'◎',damage:95,range:1300,speed:2600,delay:1.25,color:'#c2d8ff',description:'Long-range precision'},
 rocket:{label:'Rocket',icon:'✦',damage:78,range:960,speed:720,delay:1.15,aoe:140,color:'#ffae73',description:'Area explosion'},
 grenade:{label:'Grenade',icon:'◉',damage:56,range:600,speed:610,delay:.85,aoe:115,color:'#dcbaff',description:'Area explosion; craft elemental bombs'}
};
const BUILDINGS=I.BUILDINGS={
 hq:{name:'Command Center',icon:'♜',description:'Your frontier headquarters · restores health and improves nearby gathering',cost:{wood:30,stone:20,metal:10},color:'#d7c68c'},
 tower:{name:'Auto Tower',icon:'⌖',description:'Automatically fires at nearby hostile NPCs',cost:{wood:20,stone:20,scrap:12},color:'#eab481'},
 collector:{name:'Scrap Collector',icon:'▤',description:'Produces scrap automatically every 6 seconds',cost:{wood:20,metal:12},color:'#bfa58d'},
 hospital:{name:'Hospital',icon:'✚',description:'Heals Heroes and troops within 300 units',cost:{wood:25,stone:15,herbs:6},color:'#a4dbbb'},
 workshop:{name:'Workshop',icon:'⚙',description:'Produces bonus metal and enables advanced crafting',cost:{wood:25,scrap:25,quartz:6},color:'#9cbac5'},
 forge:{name:'Solar Forge',icon:'☼',description:'Converts Solar-Gold into periodic energy and reinforces your equipment',cost:{metal:20,solargold:12,obsidian:5},color:'#ebcf7c'},
 beacon:{name:'Scout Beacon',icon:'♧',description:'Reveals nearby enemy locations and earns exploration XP',cost:{wood:14,quartz:8},color:'#c1e1b7'},
 shrine:{name:'Territory Shrine',icon:'◇',description:'Empowers nearby crystal captures and heals its defenders',cost:{stone:24,aquite:6,cryo:6},color:'#b6c6f5'},
 archery:{name:'Archery Range',icon:'➶',description:'Unlocks Archer, Fire Archer and Frost Archer recruitment',cost:{wood:25,stone:15,metal:8},color:'#c4d7a0'},
 depot:{name:'Supply Depot',icon:'▦',description:'Produces wood and stone every 12s; nearby soldiers gain 20% attack damage',cost:{wood:22,stone:14,scrap:8},color:'#d6c69a'},
 watchpost:{name:'Signal Watchpost',icon:'⚑',description:'Raises early raid warnings from hostile NPCs within 750 units',cost:{wood:18,quartz:6,metal:4},color:'#d3e7b0'},
 wall:{name:'Defensive Wall',icon:'▥',description:'A sturdy obstacle that slows hostile raiders',cost:{wood:12,stone:10},color:'#b8b2a2'}
};
const RECIPES=I.RECIPES={
 medkit:{name:'Health Pack',icon:'✚',description:'Restores 55 HP (press F)',cost:{herbs:6,wood:3},make:'medkits'},
 aqua:{name:'Aqua Grenade',icon:'❄',description:'Next grenade freezes enemies for 3 seconds',cost:{aquite:9,metal:5},make:'aquaBombs'},
 lava:{name:'Lava Grenade',icon:'♨',description:'Next grenade burns enemies for 4 seconds',cost:{lavite:9,scrap:5},make:'lavaBombs'},
 sunboots:{name:'Sun Boots',icon:'☀',description:'Permanent +25% movement speed',cost:{solargold:12,quartz:7},make:'boots'},
 frostarmor:{name:'Frost Armor',icon:'♜',description:'Permanent +45 maximum HP',cost:{cryo:12,metal:12},make:'armor'},
 shield:{name:'Aegis Charm',icon:'✧',description:'Absorbs 30% of incoming damage',cost:{solargold:10,cryo:10,relic:5},make:'charm'},
 medboost:{name:'Field Medkit Bundle ×3',icon:'✚',description:'Three additional health packs',cost:{herbs:15,quartz:4},make:'medkits',count:3},
 soldierkit:{name:'War Banner',icon:'⚑',description:'Adds +8 damage to each owned troop',cost:{relic:9,obsidian:8,aquite:6},make:'banner'}
};
const QUESTS=I.QUESTS=[
 {name:'First Harvest',desc:'Collect 30 materials from deposits',stat:'gathered',target:30,xp:60,loot:{wood:35,stone:20}},
 {name:'Wilderness Patrol',desc:'Defeat 3 roaming enemies',stat:'kills',target:3,xp:120,loot:{scrap:35,metal:15}},
 {name:'A Place to Call Home',desc:'Build any 2 support structures',stat:'builds',target:2,xp:100,loot:{quartz:12,herbs:12}},
 {name:'A New Frontier',desc:'Capture 2 territories',stat:'claims',target:2,xp:170,loot:{solargold:12,aquite:12}},
 {name:'War Party',desc:'Train 3 troops',stat:'trained',target:3,xp:100,loot:{obsidian:12,cryo:12}},
 {name:'Forged in Fire',desc:'Craft 2 items or upgrades',stat:'crafted',target:2,xp:130,loot:{relic:10,lavite:12}},
 {name:'Bounty Hunter',desc:'Defeat 12 roaming enemies',stat:'kills',target:12,xp:270,loot:{relic:25,solargold:20}},
 {name:'Empire Rising',desc:'Capture 5 territories',stat:'claims',target:5,xp:400,loot:{relic:30,metal:60}}
];
const FOES=I.FOES={
 nomad:{name:'Nomad Scout',color:'#d9a677',hp:72,speed:120,damage:9,xp:38,drop:'scrap'},
 raider:{name:'Desert Raider',color:'#e6a77c',hp:110,speed:155,damage:13,xp:55,drop:'quartz'},
 ember:{name:'Ember Brute',color:'#f27a55',hp:165,speed:100,damage:17,xp:75,drop:'lavite'},
 frost:{name:'Frost Stalker',color:'#b0dff3',hp:135,speed:130,damage:14,xp:68,drop:'cryo'},
 guardian:{name:'Wild Guardian',color:'#aab18c',hp:225,speed:94,damage:20,xp:125,drop:'relic'}
};
const FTYPE=['nomad','ember','raider','frost','guardian'];
const originalStep=W.step,originalBegin=W.beginPunch,originalResolve=W.resolvePunch,
 originalClaim=W.applyTerritoryClaim,originalTrain=W.completeTraining,originalHarvest=W.resolvePunch;
W.initV6=function(reset=false){
 if(this.v6ready&&!reset)return;
 this.v6ready=true;this.hero.maxHp=100;this.hero.hp=100;this.hero.weapon='hammer';this.hero.deadUntil=0;
 this.hero.abilityCooldown=0;this.hero.attackCooldown=0;this.hero.invincible=0;
 this.loadout={medkits:2,aquaBombs:0,lavaBombs:0,boots:0,armor:0,charm:0,banner:0};
 this.stats={gathered:0,kills:0,builds:0,claims:0,trained:0,crafted:0};
 this.completedQuests=[];this.structures=[];this.projectiles=[];this.pickups=[];this.combatLog=[];
 this.nextStructure=1;this.nextProjectile=1;this.forgeEnergy=0;this.worldTime=0;
 this.enemies=I.REGIONS.flatMap((reg,i)=>{
   const type=FTYPE[i%5],d=FOES[type];
   const results=[];
   for(let n=0;n<2;n++){
     const p={x:reg.x+(n?650:-450),y:reg.y+(n?390:460)};
     results.push({id:'npc-'+i+'-'+n,type,name:d.name,x:p.x,y:p.y,spawnX:p.x,spawnY:p.y,
       hp:d.hp,maxHp:d.hp,alive:true,respawn:0,attackCd:0,slow:0,burn:0,burnCd:0,walk:0});
   }
   return results;
 });
};
W.recordV6=function(stat,n=1){this.initV6();this.stats[stat]=(this.stats[stat]||0)+n;this.checkQuests();};
W.logV6=function(message){this.combatLog.unshift({message:String(message).slice(0,130),at:this.worldTime});this.combatLog.length=Math.min(10,this.combatLog.length);};
W.checkQuests=function(){
 for(let i=0;i<QUESTS.length;i++){
  const q=QUESTS[i];if(this.completedQuests.includes(i)||this.stats[q.stat]<q.target)continue;
  this.completedQuests.push(i);this.gainXP(q.xp);
  for(const [k,n] of Object.entries(q.loot))this.resources[k]=(this.resources[k]||0)+n;
  this.say('QUEST COMPLETE: '+q.name+' · +'+q.xp+' XP',5);
  this.logV6('QUEST: '+q.name+' · '+Object.keys(q.loot).join(', ')+' awarded');
 }
};
W.applyTerritoryClaim=function(i,id,name,at){const ok=originalClaim.call(this,i,id,name,at);if(ok&&id===OWN(this))this.recordV6('claims');return ok;};
W.completeTraining=function(){const len=this.soldiers.length,res=originalTrain.call(this);if(this.soldiers.length>len)this.recordV6('trained');return res;};
W.beginPunch=function(){this.initV6();if(this.hero.hp<=0||this.hero.attackCooldown>0)return false;
 const started=originalBegin.call(this);
 if(started){this.hero.attackCooldown=WEAPONS[this.hero.weapon]?.delay||.3;}
 return started;
};
W.resolvePunch=function(){
 this.initV6();const p=this.hero,weapon=WEAPONS[p.weapon]||WEAPONS.hammer;
 if(p.weapon==='hammer'||p.weapon==='sword'){
   let hit=false;
   const angle=Number.isFinite(p.punchAngle)?p.punchAngle:p.angle;
   const reach=weapon.range,origin={x:p.x+Math.cos(angle)*25,y:p.y+Math.sin(angle)*25};
   const end={x:p.x+Math.cos(angle)*reach,y:p.y+Math.sin(angle)*reach};
   const dx=end.x-origin.x,dy=end.y-origin.y,l2=dx*dx+dy*dy;
   for(const e of this.enemies){
     if(!e.alive||D(e,p)>reach+32)continue;
     const dot=(e.x-origin.x)*dx+(e.y-origin.y)*dy,t=Math.max(0,Math.min(1,dot/l2));
     const closest={x:origin.x+dx*t,y:origin.y+dy*t};
     if(D(e,closest)>36+(p.weapon==='hammer'?12:2))continue;
     // Walls and trees actually block a strike. The endpoint can touch a body,
     // but the weapon cannot hit through a completely solid obstacle.
     const target={x:e.x,y:e.y};
     if(!this.lineClear(origin,target,2))continue;
     this.hitEnemy(e,weapon.damage+(this.level-1)*2,'hero');hit=true;
   }
   const before=this.nodes.map(n=>n.amount);
   const gathered=p.weapon==='hammer'?originalResolve.call(this):false;
   if(gathered){const n=this.nodes.find((node,i)=>node.amount<before[i]);if(n)this.recordV6('gathered',before[this.nodes.indexOf(n)]-n.amount);}
   return hit||gathered;
 }
 const a=p.angle,kind=p.weapon,bonus=this.level>1?(this.level-1)*2:0;
 let effect='',color=weapon.color;
 if(kind==='grenade'&&this.loadout.aquaBombs>0){this.loadout.aquaBombs--;effect='freeze';color='#9fdefe';}
 else if(kind==='grenade'&&this.loadout.lavaBombs>0){this.loadout.lavaBombs--;effect='burn';color='#ff9b67';}
 const pos={x:p.x+Math.cos(a)*45,y:p.y+Math.sin(a)*45};
 this.projectiles.push({id:this.nextProjectile++,kind,x:pos.x,y:pos.y,vx:Math.cos(a)*weapon.speed,vy:Math.sin(a)*weapon.speed,
  travelled:0,range:weapon.range,damage:weapon.damage+bonus,aoe:weapon.aoe||0,effect,color,radius:kind==='rocket'?12:kind==='grenade'?9:5});
 this.addEffect(pos.x,pos.y,'✦');return true;
};
W.hitEnemy=function(enemy,amount,source='hero',effect=''){
 if(!enemy.alive)return false;
 enemy.hp=Math.max(0,enemy.hp-amount);
 if(effect==='freeze')enemy.slow=Math.max(enemy.slow,3);
 if(effect==='burn'){enemy.burn=Math.max(enemy.burn,4);enemy.burnCd=.5;}
 if(enemy.hp>0)return false;
 enemy.alive=false;enemy.respawn=28;
 this.addEffect(enemy.x,enemy.y-28,'+'+FOES[enemy.type].xp+' XP');this.gainXP(FOES[enemy.type].xp);
 this.recordV6('kills');this.logV6('Defeated '+enemy.name+' · loot dropped');
 const drop=FOES[enemy.type].drop;
 this.pickups.push({x:enemy.x+16,y:enemy.y,kind:drop,amount:enemy.type==='guardian'?12:7,life:35});
 this.pickups.push({x:enemy.x-22,y:enemy.y-12,kind:'herbs',amount:4,life:35});
 return true;
};
W.takeDamageV6=function(amount){this.initV6();const h=this.hero;if(h.hp<=0||h.invincible>0)return;
 const absorb=this.loadout.charm?.3:0;
 h.hp=Math.max(0,h.hp-Math.max(1,Math.round(amount*(1-absorb))));h.invincible=.35;
 if(h.hp===0){h.deadUntil=4;this.say('Your Hero has fallen · respawning in 4 seconds',4.5);this.logV6('Hero defeated · respawning at safe point');}
};
W.healV6=function(){this.initV6();if(this.loadout.medkits<=0)return {ok:false,reason:'Craft a Health Pack first.'};
 if(this.hero.hp<=0)return {ok:false,reason:'Wait to respawn.'};if(this.hero.hp>=this.hero.maxHp)return {ok:false,reason:'Already at full health.'};
 this.loadout.medkits--;this.hero.hp=Math.min(this.hero.maxHp,this.hero.hp+55);this.addEffect(this.hero.x,this.hero.y-40,'+55 HP');return {ok:true};};
W.dashV6=function(){this.initV6();if(this.hero.hp<=0||this.hero.abilityCooldown>0)return {ok:false,reason:'Dash cooling down.'};
 const h=this.hero,a=h.angle;this.moveBody(h,Math.cos(a)*275,Math.sin(a)*275,I.CONFIG.heroRadius);h.abilityCooldown=4;
 this.addEffect(h.x,h.y-60,'DASH');return {ok:true};};
W.tryBuildSupport=function(type){
 this.initV6();const spec=BUILDINGS[type];if(!spec)return {ok:false,reason:'Unknown building.'};
 if(this.structures.length>=24)return {ok:false,reason:'24 support buildings max in this playtest.'};
 if(!this.canAfford(spec.cost))return {ok:false,reason:'Need '+Object.entries(spec.cost).map(([k,v])=>v+' '+k).join(', ')};
 if(type==='hq'&&this.structures.some(s=>s.type==='hq'))return {ok:false,reason:'You already have a Command Center.'};
 let position=null;const hero=this.hero;
 for(let ring=0;ring<4&&!position;ring++)for(let j=0;j<24;j++){
  const a=j*Math.PI/12+hero.angle,r=150+ring*85,p={x:hero.x+Math.cos(a)*r,y:hero.y+Math.sin(a)*r};
  if(Math.max(Math.abs(p.x),Math.abs(p.y))>I.CONFIG.worldLimit-90||this.blocked(p.x,p.y,63)||!['land','trail'].includes(I.terrainAt(p.x,p.y).kind))continue;
  if(D(p,hero)<95||this.structures.some(s=>D(p,s)<125))continue;
  if(this.allBarracks().some(b=>{const q=this.barracksBounds(b);return p.x>q.left-95&&p.x<q.right+95&&p.y>q.top-95&&p.y<q.bottom+95;}))continue;
  position=p;break;
 }
 if(!position)return {ok:false,reason:'No free ground nearby. Move to a clearing.'};
 if(!this.debugUnlimitedMaterials)for(const [k,v] of Object.entries(spec.cost))this.resources[k]-=v;
 this.structures.push({...position,id:this.nextStructure++,type,hp:type==='wall'?180:250,maxHp:type==='wall'?180:250,cooldown:0,production:0});
 this.recordV6('builds');this.addEffect(position.x,position.y-60,spec.name.toUpperCase());this.say('Constructed '+spec.name,3);
 this.logV6('Built '+spec.name);return {ok:true};
};
W.craftV6=function(id){
 this.initV6();const recipe=RECIPES[id];if(!recipe)return {ok:false,reason:'Unknown recipe.'};
 if(['boots','armor','charm','banner'].includes(recipe.make)&&this.loadout[recipe.make])return {ok:false,reason:'Already crafted.'};
 if(!this.canAfford(recipe.cost))return {ok:false,reason:'Missing '+Object.entries(recipe.cost).filter(([k,v])=>this.resources[k]<v).map(([k,v])=>k).join(', ')};
 if(!this.debugUnlimitedMaterials)for(const [k,v] of Object.entries(recipe.cost))this.resources[k]-=v;
 this.loadout[recipe.make]=(this.loadout[recipe.make]||0)+(recipe.count||1);
 if(recipe.make==='armor'){this.hero.maxHp+=45;this.hero.hp+=45;}
 this.recordV6('crafted');this.say('CRAFTED: '+recipe.name);this.logV6('Crafted '+recipe.name);return {ok:true};
};
W.updateV6=function(dt){
 this.initV6();this.worldTime+=dt;const h=this.hero;
 h.attackCooldown=Math.max(0,(h.attackCooldown||0)-dt);h.invincible=Math.max(0,(h.invincible||0)-dt);
 h.abilityCooldown=Math.max(0,(h.abilityCooldown||0)-dt);
 if(h.hp<=0){h.deadUntil-=dt;if(h.deadUntil<=0){const at=this.nearestOpen(this.barracks?{x:this.barracks.x+this.barracks.w/2+100,y:this.barracks.y}:this.spawn,I.CONFIG.heroRadius,h,true)||this.spawn;
   h.x=at.x;h.y=at.y;h.hp=h.maxHp;h.invincible=2;this.say('Welcome back to the frontier!');}}
 for(const e of this.enemies){
   if(!e.alive){e.respawn-=dt;if(e.respawn<=0){e.alive=true;e.hp=e.maxHp;e.x=e.spawnX;e.y=e.spawnY;e.burn=e.slow=0;}continue;}
   if(e.slow>0)e.slow=Math.max(0,e.slow-dt);
   if(e.burn>0){e.burn-=dt;e.burnCd-=dt;if(e.burnCd<=0){e.burnCd=.6;this.hitEnemy(e,7,'fire');if(!e.alive)continue;}}
   e.attackCd=Math.max(0,e.attackCd-dt);
   const dist=D(e,h),nearHero=h.hp>0&&dist<500;
   let target=nearHero?h:null;
   if(!target){let closest=Infinity;for(const u of this.soldiers){const d=D(e,u);if(d<220&&d<closest){closest=d;target=u;}}}
   if(target){const d=D(e,target);
     if(d>67||!this.lineClear(e,target,10)){const mult=e.slow>0?.46:1,move=FOES[e.type].speed*mult*dt,eX=(target.x-e.x)/Math.max(1,d),eY=(target.y-e.y)/Math.max(1,d);
       const travel=Math.min(move,d>67?d-60:d),nx=e.x+eX*travel,ny=e.y+eY*travel;
       {const wallHit=(px,py)=>this.structures.some(s=>s.type==='wall'&&Math.hypot(s.x-px,s.y-py)<67);const free=(px,py)=>!this.blocked(px,py,20)&&!wallHit(px,py);this._curBody=e;if(free(nx,ny)){e.x=nx;e.y=ny;}else if(free(nx,e.y)){e.x=nx;}else if(free(e.x,ny)){e.y=ny;}else{const m=Math.min(move,60)*.9;for(const sg of [1,-1]){const sx=e.x-eY*m*sg,sy=e.y+eX*m*sg;if(free(sx,sy)){e.x=sx;e.y=sy;break;}}}this._curBody=null;}
     }else if(e.attackCd===0){e.attackCd=1.1;if(target===h)this.takeDamageV6(FOES[e.type].damage);
       else{target.hp=(target.hp||90)-FOES[e.type].damage;if(target.hp<=0){this.selected.delete(target.id);this.soldiers=this.soldiers.filter(s=>s!==target);this.say('A soldier was defeated!');}}
     }
   }else{
     // Idle patrols remain close to their camp.
     const a=this.worldTime*.3+e.x*.01,eD=D(e,{x:e.spawnX,y:e.spawnY});
     if(eD>180){this.moveBody(e,(e.spawnX-e.x)*dt*.8,(e.spawnY-e.y)*dt*.8,20);}
     else if(eD<80){this.moveBody(e,Math.cos(a)*dt*12,Math.sin(a)*dt*12,20);}
   }
 }
 for(const u of this.soldiers){
   u.attackCd=Math.max(0,(u.attackCd||0)-dt);
   if(u.attackCd>0)continue;
   let closest=null,best=225;
   for(const e of this.enemies){if(!e.alive)continue;const dist=D(u,e);if(dist<best){best=dist;closest=e;}}
   if(closest){const kind=u.variant||'standard',ranged=['aqua','frost','sun','archer','firearcher','frostarcher'].includes(kind);
     if(best<=(ranged?(kind.endsWith('archer')?420:225):85)&&this.lineClear(u,closest,ranged?5:12)){u.angle=Math.atan2(closest.y-u.y,closest.x-u.x);
       const bonus=this.loadout.banner?8:0;
       this.hitEnemy(closest,this.supplyDamageV11(u,bonus+({standard:13,scout:9,shield:11,aqua:16,lava:23,sun:19,frost:17,archer:14,firearcher:13,frostarcher:12}[kind]||13)),'soldier',['frost','aqua','frostarcher'].includes(kind)?'freeze':['lava','firearcher'].includes(kind)?'burn':'');
       u.attackCd=kind==='scout'||kind==='sun'?.55:.85;
     }
   }
 }
 for(const p of this.projectiles){
   const dx=p.vx*dt,dy=p.vy*dt;p.x+=dx;p.y+=dy;p.travelled+=Math.hypot(dx,dy);
   const hit=this.enemies.find(e=>e.alive&&D(e,p)<p.radius+26);
   if(hit||p.travelled>=p.range||this.blocked(p.x,p.y,Math.min(6,p.radius))||!this.lineClear({x:p.x-dx,y:p.y-dy},p,Math.min(6,p.radius))){
     const point=hit||p;if(p.aoe){this.addEffect(point.x,point.y-50,p.effect==='freeze'?'FREEZE':p.effect==='burn'?'BURN':'BOOM');
       for(const e of this.enemies)if(e.alive&&D(e,point)<p.aoe)this.hitEnemy(e,p.damage,'hero',p.effect);
     }else if(hit)this.hitEnemy(hit,p.damage,'hero',p.effect);
     p.expired=true;
   }
 }
 this.projectiles=this.projectiles.filter(p=>!p.expired);
 for(const s of this.structures){
   s.cooldown=Math.max(0,(s.cooldown||0)-dt);s.production=(s.production||0)+dt;
   if(s.type==='tower'&&s.cooldown===0){const target=this.enemies.filter(e=>e.alive&&D(e,s)<540&&this.lineClearFrom(s,e,6)).sort((a,b)=>D(a,s)-D(b,s))[0];
     if(target){this.hitEnemy(target,20,'tower');s.cooldown=.55;this.addEffect(target.x,target.y-35,'⌖');}}
   if((s.type==='hospital'||s.type==='hq')&&D(s,h)<(s.type==='hospital'?330:220)&&h.hp>0)h.hp=Math.min(h.maxHp,h.hp+dt*(s.type==='hospital'?13:3));
   if(s.type==='hospital')for(const u of this.soldiers)if(D(s,u)<330)u.hp=Math.min(100,(u.hp||100)+dt*10);
   if(s.type==='depot'&&s.production>=12){this.resources.wood+=5;this.resources.stone+=3;s.production=0;}
   if(s.type==='collector'&&s.production>=6){this.resources.scrap+=4;s.production=0;}
   if(s.type==='workshop'&&s.production>=12){this.resources.metal+=3;s.production=0;}
   if(s.type==='forge'&&s.production>=10){this.forgeEnergy+=1;s.production=0;}
   if(s.type==='beacon'&&s.production>=15){this.gainXP(8);s.production=0;}
 }
 for(const drop of this.pickups){drop.life-=dt;if(h.hp>0&&D(drop,h)<85&&this.lineClear(h,drop,3)){this.resources[drop.kind]=(this.resources[drop.kind]||0)+drop.amount;this.addEffect(drop.x,drop.y-25,'+'+drop.amount+' '+drop.kind);drop.life=0;}}
 this.pickups=this.pickups.filter(p=>p.life>0);
};
W.step=function(dt,input={},regenerateNodes=true){
 this.initV6();const h=this.hero,ox=h.x,oy=h.y;const dead=h.hp<=0;
 if(dead)input={...input,dx:0,dy:0,punch:false};
 originalStep.call(this,dt,input,regenerateNodes);
 if(this.loadout.boots&&h.hp>0&&this.worldTime>=0){
  const dx=h.x-ox,dy=h.y-oy;if(dx||dy)this.moveBody(h,dx*.25,dy*.25,I.CONFIG.heroRadius);
 }
  this.updateV6(Math.min(.05,Math.max(0,dt)));
  if(h.hp>0 && I.terrainAt(h.x,h.y).kind==='lava'){
    this.v9LavaTick=(this.v9LavaTick||0)+dt;
    if(this.v9LavaTick>=.5){this.v9LavaTick-=.5;this.takeDamageV6(5);this.addEffect(h.x,h.y-40,'HOT!');}
  }else this.v9LavaTick=0;
};
const oldDraw=R.draw;
R.draw=function(){this.world.initV6();oldDraw.call(this);const c=this.ctx;if(!c||typeof c.save!=='function')return;const w=this.world,v=this.view(),scale=v.scale;
 c.save();c.translate(this.width/2,this.height/2);c.scale(scale,scale);c.translate(-v.x,-v.y);
 // Draw structures, NPCs, explosions, and loot after the terrain pass.
 for(const s of w.structures){if(Math.abs(s.x-v.x)>this.width/scale/2+110||Math.abs(s.y-v.y)>this.height/scale/2+110)continue;
   const spec=BUILDINGS[s.type];c.save();c.translate(s.x,s.y);
   this.ellipse(0,10,55,39,'#152f2a60');this.roundRect(-45,-42,90,74,11,'#293b38',spec.color,4);
   this.roundRect(-34,-30,68,50,7,spec.color+'aa','#d7e3d089',2);
   c.font='bold 38px system-ui';c.textAlign='center';c.fillStyle='#20392d';c.fillText(spec.icon,0,8);
   this.worldLabel(spec.name.toUpperCase(),0,-65,'#182e29d9',spec.color);c.restore();
 }
 for(const e of w.enemies){if(!e.alive||Math.abs(e.x-v.x)>this.width/scale/2+65||Math.abs(e.y-v.y)>this.height/scale/2+65)continue;
   const f=FOES[e.type],a=Math.min(1,(e.hp/e.maxHp));
   this.ellipse(e.x+4,e.y+11,30,22,'#172b2b55');
   this.ellipse(e.x,e.y,25,25,f.color,'#5e2e2a',4);
   this.ellipse(e.x-7,e.y-5,3.5,4,'#273730');this.ellipse(e.x+7,e.y-5,3.5,4,'#273730');
   if(e.type==='guardian')this.ellipse(e.x,e.y,32,32,null,'#f8dc90',3);
   this.roundRect(e.x-28,e.y-42,56,7,3,'#4b2e2e','#192a26',1);
   this.roundRect(e.x-27,e.y-41,54*a,5,2,'#ed986f');
   this.worldLabel(f.name.toUpperCase(),e.x,e.y-58,'#3f2728dd','#ffdfce');
   if(e.slow>0)this.ellipse(e.x,e.y,33,33,null,'#97dfff',2);
 }
 for(const p of w.projectiles){this.ellipse(p.x,p.y,p.radius+2,p.radius+2,p.color,'#fff4d4',2);}
 for(const p of w.pickups){this.ellipse(p.x,p.y,16,16,'#ebd58f','#263c31',3);c.fillStyle='#304a32';c.font='bold 13px system-ui';c.textAlign='center';c.fillText('+',p.x,p.y+4);}
 c.restore();
};
const oldMap=M.draw;
M.draw=function(){oldMap.call(this);const w=this.world;if(!w.enemies)return;
 const c=this.ctx,t=this.transform;if(!t)return;
 const X=x=>t.ox+(x-t.minX)*t.scale,Y=y=>t.oy+(y-t.minY)*t.scale;
 for(const e of w.enemies){if(!e.alive)continue;c.fillStyle=e.type==='guardian'?'#ffad51':'#b94d4b';c.beginPath();c.arc(X(e.x),Y(e.y),e.type==='guardian'?4:2,0,Math.PI*2);c.fill();}
 for(const s of w.structures){c.fillStyle=BUILDINGS[s.type].color;c.fillRect(X(s.x)-3,Y(s.y)-3,6,6);}
};
const originalUpdate=U.update,originalShortcut=U.shortcut,originalIsModal=U.isModalOpen,originalOpen=U.open,originalClose=U.close,originalCloseAll=U.closeAll;
U.isModalOpen=function(){return originalIsModal.call(this)||!document.getElementById('frontierModal').hidden;};
U.open=function(id){if(id==='frontierModal'){originalCloseAll.call(this);document.getElementById(id).hidden=false;this.controls.stop();this.controls.orderMode=false;this.update();return;}
 document.getElementById('frontierModal').hidden=true;return originalOpen.call(this,id);};
U.close=function(id){if(id==='frontierModal'){document.getElementById(id).hidden=true;this.controls.stop();this.update();return;}
 return originalClose.call(this,id);};
U.closeAll=function(){document.getElementById('frontierModal').hidden=true;return originalCloseAll.call(this);};
U.shortcut=function(code,event){
 const w=this.world;w.initV6();if(code==='Escape'&&!document.getElementById('frontierModal').hidden){this.close('frontierModal');return true;}
 if(this.placement.active)return originalShortcut.call(this,code,event);
 if(!this.isModalOpen()&&!event?.repeat){
   if(/^Digit[1-6]$/.test(code)){w.hero.weapon=['sword','bow','hammer','sniper','rocket','grenade'][Number(code.slice(-1))-1];w.say('Equipped '+WEAPONS[w.hero.weapon].label,1.4);this.update();return true;}
   if(code==='KeyQ'){const o=w.dashV6();if(!o.ok)w.say(o.reason);this.update();return true;}
   if(code==='KeyF'){const o=w.healV6();if(!o.ok)w.say(o.reason);this.update();return true;}
   const modal={KeyN:'build',KeyC:'craft',KeyJ:'quests',KeyI:'inventory'}[code];
   if(modal){this.frontierTab=modal;this.open('frontierModal');return true;}
 }
 return originalShortcut.call(this,code,event);
};
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function costText(cost){return Object.entries(cost).map(([k,v])=>`${v} ${k.toUpperCase()}`).join(' · ');}
U.renderFrontier=function(){
 const w=this.world,wheel=document.getElementById('frontierContent'),tab=this.frontierTab||'build';
 document.querySelectorAll('[data-frontier-tab]').forEach(x=>x.classList.toggle('active',x.dataset.frontierTab===tab));
 const list=tab==='build'?Object.entries(BUILDINGS).map(([id,a])=>`<div class="f6-item"><div class="f6-main"><span class="f6-emblem">${a.icon}</span><div><strong>${a.name}</strong><small>${a.description}</small><em>${costText(a.cost)}</em></div></div><button data-f6-build="${id}" ${w.canAfford(a.cost)?'':'disabled'}>Build</button></div>`).join(''):
 tab==='craft'?Object.entries(RECIPES).map(([id,a])=>`<div class="f6-item"><div class="f6-main"><span class="f6-emblem">${a.icon}</span><div><strong>${a.name}</strong><small>${a.description}</small><em>${costText(a.cost)}</em></div></div><button data-f6-craft="${id}" ${w.canAfford(a.cost)?'':'disabled'}>Craft</button></div>`).join(''):
 tab==='quests'?QUESTS.map((q,i)=>{const done=w.completedQuests.includes(i),current=w.stats[q.stat]||0;return `<div class="f6-item"><div class="f6-main"><span class="f6-emblem">${done?'✓':'◆'}</span><div><strong>${q.name}${done?' · COMPLETE':''}</strong><small>${q.desc}</small><em>${Math.min(current,q.target)} / ${q.target} · ${q.xp} XP + ${costText(q.loot)}</em><div class="f6-progress"><i style="width:${Math.min(100,current/q.target*100)}%"></i></div></div></div></div>`;}).join(''):
 `<div class="f6-invstats"><strong>LV ${w.level} · ${Math.round(w.hero.hp)}/${w.hero.maxHp} HP</strong><span>Enemies defeated: ${w.stats.kills} · Territories: ${w.stats.claims} · Buildings: ${w.structures.length} · Energy: ${w.forgeEnergy}</span><span>Health packs: ${w.loadout.medkits} · Aqua Grenades: ${w.loadout.aquaBombs} · Lava Grenades: ${w.loadout.lavaBombs}</span><span>Sun Boots: ${w.loadout.boots?'✓':'—'} · Frost Armor: ${w.loadout.armor?'✓':'—'} · Aegis Charm: ${w.loadout.charm?'✓':'—'} · War Banner: ${w.loadout.banner?'✓':'—'}</span></div>`+
 I.RESOURCE_TYPES.map(k=>`<div class="f6-inventory-row"><b>${escapeHtml(k.toUpperCase())}</b><strong>${w.debugUnlimitedMaterials?'∞':(w.resources[k]||0)}</strong></div>`).join('')+
 `<h2>Activity</h2><div class="f6-activity">${w.combatLog.map(l=>`<div>${escapeHtml(l.message)}</div>`).join('')||'Start exploring to create your story.'}</div>`;
 wheel.innerHTML=list;
 wheel.querySelectorAll('[data-f6-build]').forEach(b=>b.addEventListener('click',()=>{const o=w.tryBuildSupport(b.dataset.f6Build);if(!o.ok)w.say(o.reason);this.renderFrontier();this.update();}));
 wheel.querySelectorAll('[data-f6-craft]').forEach(b=>b.addEventListener('click',()=>{const o=w.craftV6(b.dataset.f6Craft);if(!o.ok)w.say(o.reason);this.renderFrontier();this.update();}));
};
U.update=function(){this.world.initV6();originalUpdate.call(this);const w=this.world,h=w.hero;
 const health=document.getElementById('frontierHealth');if(!health)return;
 health.textContent=`${Math.ceil(h.hp)}/${h.maxHp} HP`;
 document.getElementById('frontierHealthBar').style.width=cl(h.hp/h.maxHp*100,0,100)+'%';
 document.getElementById('frontierQuest').textContent=`${w.stats.kills} KILLS · ${w.completedQuests.length}/${QUESTS.length} QUESTS · ${w.structures.length} BUILDINGS`;
 document.getElementById('frontierWeapon').textContent=`${WEAPONS[h.weapon]?.icon||'⚒'} ${WEAPONS[h.weapon]?.label||'Hammer'}`;
 document.querySelectorAll('[data-f6-weapon]').forEach(b=>b.classList.toggle('active',b.dataset.f6Weapon===h.weapon));
 const modal=document.getElementById('frontierModal');
 if(!modal.hidden&&(!this._f6lastUpdate||performance.now()-this._f6lastUpdate>550)){
   this.renderFrontier();this._f6lastUpdate=performance.now();
 }
};
// Install standalone extra actions after the original UI is constructed.
const previousBind=U.bind;
U.bind=function(){previousBind.call(this);this.frontierTab='build';
 const $=id=>document.getElementById(id);
 for(const [button,tab] of [['frontierBuild','build'],['frontierCraft','craft'],['frontierQuests','quests'],['frontierInventory','inventory']]){
   $(button).addEventListener('click',()=>{this.frontierTab=tab;this.open('frontierModal');this.renderFrontier();});
 }
 $('closeFrontier').addEventListener('click',()=>this.close('frontierModal'));
 $('frontierModal').addEventListener('pointerdown',e=>{if(e.target===$('frontierModal'))this.close('frontierModal');});
 document.querySelectorAll('[data-frontier-tab]').forEach(b=>b.addEventListener('click',()=>{this.frontierTab=b.dataset.frontierTab;this.renderFrontier();}));
 $('frontierHeal').addEventListener('click',()=>{const o=this.world.healV6();if(!o.ok)this.world.say(o.reason);this.update();});
 $('frontierDash').addEventListener('click',()=>{const o=this.world.dashV6();if(!o.ok)this.world.say(o.reason);this.update();});
 document.querySelectorAll('[data-f6-weapon]').forEach(b=>b.addEventListener('click',()=>{this.world.hero.weapon=b.dataset.f6Weapon;this.update();}));
};
// Isolate protocol and local persistence; keep existing Cloudflare relay endpoint unchanged.
const oldPrepare=I.OnlineClient.prototype.prepareWorld,oldSave=I.OnlineClient.prototype.saveAccount;
I.OnlineClient.prototype.prepareWorld=function(){oldPrepare.call(this);const w=this.world;w.initV6(true);
 if(this.ephemeral||!this.ownerId)return;
 try{
   const key='ilmpire_frontier_v15_extra:'+this.ownerId;
   let own=localStorage.getItem(key);
   if(!own){const legacy=localStorage.getItem('ilmpire_frontier_v8_extra:'+this.ownerId);
     if(legacy){const candidate=JSON.parse(legacy);
       if(candidate&&typeof candidate==='object'&&!Array.isArray(candidate)){
         localStorage.setItem(key,legacy);own=legacy;
       }
     }
   }
   const saved=own?JSON.parse(own):null;
   if(!saved)return;
   w.stats={...w.stats,...saved.stats};w.completedQuests=Array.isArray(saved.completedQuests)?saved.completedQuests.filter(n=>Number.isInteger(n)&&n>=0&&n<QUESTS.length):[];
   w.loadout={...w.loadout,...saved.loadout};w.structures=Array.isArray(saved.structures)?saved.structures.slice(0,24).filter(s=>BUILDINGS[s.type]&&Number.isFinite(s.x)&&Number.isFinite(s.y)).map(s=>({...s,cooldown:0,production:0})):[];
   w.nextStructure=1+Math.max(0,...w.structures.map(s=>s.id||0));
   w.hero.maxHp=100+(w.loadout.armor?45:0);w.hero.hp=w.hero.maxHp;
   w.forgeEnergy=Number.isFinite(saved.forgeEnergy)?saved.forgeEnergy:0;
 }catch{}
};
I.OnlineClient.prototype.saveAccount=function(force=false){oldSave.call(this,force);
 if(this.ephemeral||!this.ownerId)return;const w=this.world;w.initV6();
 try{localStorage.setItem('ilmpire_frontier_v15_extra:'+this.ownerId,JSON.stringify({stats:w.stats,completedQuests:w.completedQuests,loadout:w.loadout,structures:w.structures,forgeEnergy:w.forgeEnergy}));}catch{}
};
})(globalThis);


