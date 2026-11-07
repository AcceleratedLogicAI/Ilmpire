const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),cl=(v,a,b)=>Math.max(a,Math.min(b,v));
const OWN=r=>r.ownerId||'offline-hero';
const WEAPONS=I.WEAPONS={
 sword:{label:'Sword',icon:'⚔',damage:26,range:110,delay:.27,color:'#f0e9bf',description:'Quick melee slash'},
 bow:{label:'Bow',icon:'➶',damage:21,range:780,speed:1150,delay:.34,color:'#c9e7a8',description:'Fast ranged arrows'},
 hammer:{label:'Hammer',icon:'⚒',damage:35,range:105,delay:.34,color:'#f2bf81',description:'Mines resources and hits enemies'},
 sniper:{label:'Sniper',icon:'◎',damage:95,range:1300,speed:2600,delay:1.25,color:'#c2d8ff',description:'Long-range precision'},
 rocket:{label:'Rocket',icon:'✦',damage:78,range:960,speed:720,delay:1.15,aoe:140,color:'#ffae73',description:'Area explosion'},
 grenade:{label:'Grenade',icon:'◉',damage:56,range:600,speed:610,delay:.85,aoe:115,color:'#dcbaff',description:'Area explosion; craft elemental bombs'},
 axe:{label:'Forester Axe',icon:'🪓',damage:30,range:125,delay:.48,color:'#dfba82',description:'Chops down trees and breaks obstacles'}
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
 if(p.weapon==='hammer'||p.weapon==='sword'||p.weapon==='axe'){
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
   const gathered=(p.weapon==='hammer'||p.weapon==='axe')?originalResolve.call(this):false;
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
  if(Math.max(Math.abs(p.x),Math.abs(p.y))>I.CONFIG.worldLimit-90||this.blocked(p.x,p.y,63)||!I.clearFromTrail(p.x,p.y,85))continue;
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
   if(p.kind==='grenade'){
     p.fuse=(p.fuse??1.65)-dt;
     const solid=this.blocked(p.x,p.y,Math.min(6,p.radius));
     if(solid&&p.fuse>0&&(p.bounces||0)<3){
       p.x-=dx;p.y-=dy;const fx=this.blocked(p.x+dx,p.y,Math.min(6,p.radius));
       const fy=this.blocked(p.x,p.y+dy,Math.min(6,p.radius));
       if(fx||!fy)p.vx*=-.64;if(fy||!fx)p.vy*=-.64;
       p.bounces=(p.bounces||0)+1;p.travelled=Math.min(p.travelled,p.range*.8);
     }
   }
   const hit=this.enemies.find(e=>e.alive&&D(e,p)<p.radius+26);
   const boom=p.kind==='grenade'?(p.fuse<=0||p.bounces>=3):
      (hit||p.travelled>=p.range||this.blocked(p.x,p.y,Math.min(6,p.radius))||!this.lineClear({x:p.x-dx,y:p.y-dy},p,Math.min(6,p.radius)));
   if(boom){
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
 if(!modal.hidden&&this.frontierTab!=='craft'&&(!this._f6lastUpdate||performance.now()-this._f6lastUpdate>550)){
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


/* ===== Ilmpire Sync v7 browser client =====
   Shared NPC, drops, territory and resource nodes owned by the Cloudflare Durable Object;
   player structures, equipment, inventories, quests, and projectiles are durable per-owner snapshots.
*/
(function(root){
'use strict';
const I=root.Ilmpire,N=I.OnlineClient.prototype,W=I.World.prototype,R=I.Renderer.prototype;
const valid=n=>typeof n==='number'&&Number.isFinite(n);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const dropTypes=new Set(I.RESOURCE_TYPES);
const protoOpen=N.openSocket,protoEnter=N.enterConnected,protoStep=N.step,protoPrepare=N.prepareWorld,protoDisconnect=N.disconnect;
const baseHit=W.hitEnemy,baseUpdate=W.updateV6,baseDraw=R.draw;
N.sendV7=function(message){if(!this.ws||this.ws.readyState!==WebSocket.OPEN)return false;
 const buffered=this.ws.bufferedAmount||0;
 if(buffered>256000)return false;
 if(buffered>64000&&['v8_move','v8_ping','v7_personal'].includes(message?.type))return false;
 try{this.ws.send(JSON.stringify(message));return true;}catch{return false;}};
N.openSocket=async function(){await protoOpen.call(this);const ws=this.ws;if(!ws||typeof ws.addEventListener!=='function')return;
 ws.addEventListener('message',event=>{
   if(this.ws!==ws||typeof event.data!=='string'||event.data.length>200000)return;
   let data;try{data=JSON.parse(event.data);}catch{return;}
   if(!/^v(?:7|9|10)_/.test(String(data?.type||'')))return;
   this.handleV7(data);
 });
};
N.prepareWorld=function(){protoPrepare.call(this);const w=this.world;w.onlineAuthoritative=false;
 this.v7Ready=false;this.v7Owners=new Map();this.v7LastSend=0;this.v7Received=false;this.v7PickupPending=new Set();
};
N.enterConnected=function(){const was=this.connected;protoEnter.call(this);
 this.world.onlineAuthoritative=true;
 if(!was){this.v7Ready=false;this.sendV7({type:'v7_ready'});}
};
N.disconnect=function(...args){this.world.onlineAuthoritative=false;this.v7Ready=false;return protoDisconnect.apply(this,args);};
N.applyV7World=function(world){if(!world)return;const w=this.world;w.initV6();
 const at=Date.now();
 for(const [idx,claim] of Object.entries(world.claims||{})){
   const i=Number(idx);if(!Number.isInteger(i)||i<0||i>=w.territories.length)continue;
   if(claim?.owner&&typeof claim.owner==='string'){
    const t=w.territories[i];t.ownerId=claim.owner;t.name=String(claim.name||'');t.at=claim.at||at;
   }
 }
 for(const [idx,node] of Object.entries(world.nodes||{})){
   const i=Number(idx);if(!Number.isInteger(i)||i<0||i>=w.nodes.length)continue;
   const n=w.nodes[i];if(!valid(node.amount)||node.amount<0||node.amount>n.capacity)continue;
   n.amount=(node.regrowAt&&node.regrowAt<=at)?n.capacity:node.amount;
   n.regrow=n.amount===0?Math.max(0,(node.regrowAt-at)/1000):0;
 }
 const array=Array.isArray(world.enemies)?world.enemies:[];
 const byId=new Map(w.enemies.map(e=>[e.id,e]));
 for(const row of array){const e=byId.get(Array.isArray(row)?row[0]:row?.id);if(!e)continue;
   if(Array.isArray(row)){const [,x,y,hp,respawnAt,slowUntil,burnUntil]=row;
     if(!valid(x)||!valid(y)||!valid(hp))continue;
     e.x=x;e.y=y;e.hp=hp;e.alive=hp>0;e.respawn=e.alive?0:Math.max(0,(respawnAt-at)/1000);
     e.slow=Math.max(0,(slowUntil-at)/1000);e.burn=Math.max(0,(burnUntil-at)/1000);
   }else if(row&&valid(row.x)&&valid(row.y)&&valid(row.hp)){
     e.x=row.x;e.y=row.y;e.hp=row.hp;e.alive=row.hp>0;
     e.respawn=e.alive?0:Math.max(0,((row.respawnAt||0)-at)/1000);
     e.slow=Math.max(0,((row.slowUntil||0)-at)/1000);
     e.burn=Math.max(0,((row.burnUntil||0)-at)/1000);
   }
 }
 w.pickups=(Array.isArray(world.drops)?world.drops:[]).slice(0,120).filter(d=>d&&valid(d.x)&&valid(d.y)&&dropTypes.has(d.kind)).map(d=>({...d,life:Math.max(.1,((d.until||at+5000)-at)/1000)}));
};
N.applyV7Self=function(p){if(!p)return;const w=this.world;w.initV6();
 // Server's saved owner data is authoritative on reconnect. The H cheat remains local only.
 if(p.resources)for(const k of I.RESOURCE_TYPES)if(Number.isInteger(p.resources[k]))w.resources[k]=p.resources[k];
 if(p.loadout)for(const [k,v] of Object.entries(p.loadout))if(k in w.loadout&&Number.isInteger(v))w.loadout[k]=v;
 if(p.stats)for(const [k,v] of Object.entries(p.stats))if(k in w.stats&&Number.isInteger(v))w.stats[k]=v;
 if(Array.isArray(p.quests))w.completedQuests=p.quests.filter(x=>Number.isInteger(x)&&x>=0&&x<I.QUESTS.length);
 if(Array.isArray(p.structures))w.structures=p.structures.slice(0,24).filter(s=>I.BUILDINGS[s.type]&&valid(s.x)&&valid(s.y)).map(s=>({...s,cooldown:0,production:0}));
 w.nextStructure=1+Math.max(0,...w.structures.map(s=>Number(s.id)||0));
 if(valid(p.xp)){w.xp=p.xp;w.level=1+Math.floor(w.xp/120);}
 if(valid(p.energy))w.forgeEnergy=p.energy;
 if(p.hero){if(valid(p.hero.hp)){w.hero.hp=p.hero.hp;w.hero.maxHp=p.hero.maxHp||100;}if(p.hero.weapon&&I.WEAPONS[p.hero.weapon])w.hero.weapon=p.hero.weapon;}
};
N.handleV7=function(msg){if(!msg||typeof msg!=='object')return;const w=this.world;
 if(msg.type==='v9_enemy'&&Array.isArray(msg.enemy)){
   const row=msg.enemy,e=w.enemies?.find(x=>x.id===row[0]);
   if(e&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&Number.isFinite(row[3])){
     e.v8TargetX=row[1];e.v8TargetY=row[2];e.hp=row[3];e.alive=e.hp>0;
     const at=Date.now();e.respawn=e.alive?0:Math.max(0,((row[4]||0)-at)/1000);
     e.slow=Math.max(0,((row[5]||0)-at)/1000);e.burn=Math.max(0,((row[6]||0)-at)/1000);
   }
   if(Array.isArray(msg.drops))for(const drop of msg.drops){
     if(drop&&typeof drop.id==='string'&&dropTypes.has(drop.kind)&&Number.isFinite(drop.x)&&Number.isFinite(drop.y)&&
        !w.pickups.some(x=>x.id===drop.id))w.pickups.push({...drop,life:Math.max(.1,((drop.until||Date.now()+1000)-Date.now())/1000)});
   }
   return;
 }
 if(msg.type==='v9_drop_remove'&&typeof msg.id==='string'){
   w.pickups=w.pickups.filter(p=>p.id!==msg.id);this.v7PickupPending?.delete(msg.id);return;
 }
 if(msg.type==='v7_snapshot'){
   this.applyV7World(msg.world);
   this.v7Owners=new Map(Object.entries(msg.world?.players||{}));
   if(msg.world?.players?.[this.ownerId])this.applyV7Self(msg.world.players[this.ownerId]);
   this.v7Ready=true;this.v7Received=true;
   this.broadcastV7Personal(true);this.onChange();return;
 }
 if(msg.type==='v7_world'){
   this.applyV7World(msg);this.onChange();return;
 }
 if(msg.type==='v7_node'&&Number.isInteger(msg.i)){
   const n=w.nodes[msg.i];if(n){n.amount=msg.amount;n.regrow=n.amount===0?Math.max(0,(msg.regrowAt-Date.now())/1000):0;}return;
 }
 if(msg.type==='v7_player'&&msg.owner&&msg.owner!==this.ownerId){
   this.v7Owners.set(msg.owner,msg.player);
   const peer=this.peers.get(msg.owner);if(peer?.hero&&I.WEAPONS[msg.player?.hero?.weapon])peer.hero.weapon=msg.player.hero.weapon;
   this.onChange();return;
 }
 if(msg.type==='v7_damage'){
   w.takeDamageV6(Math.min(100,Math.max(0,Number(msg.amount)||0)));this.broadcastV7Personal(true);return;
 }
 if(msg.type==='v7_kill'){
   w.gainXP(Math.max(0,Math.min(300,Number(msg.xp)||0)));w.recordV6('kills');w.logV6('Defeated '+msg.id+' · collect loot on the ground');
   w.addEffect(w.hero.x,w.hero.y-48,'+'+msg.xp+' XP');this.broadcastV7Personal(true);return;
 }
 if(msg.type==='v7_loot'){
   if(dropTypes.has(msg.kind)&&Number.isInteger(msg.amount)){w.resources[msg.kind]+=msg.amount;
      w.addEffect(w.hero.x,w.hero.y-35,'+'+msg.amount+' '+msg.kind);}
   this.v7PickupPending.clear();this.broadcastV7Personal(true);return;
 }
 if(msg.type==='v7_claim_denied'){
   const t=w.territories[msg.index];if(t){t.ownerId=msg.owner;t.name=msg.name;t.at=msg.at;w.say('That territory was claimed by another player first.');}return;
 }
 if(msg.type==='v7_error'){const error=String(msg.message||'Unknown error');w.say('Relay: '+error);if(/signature|account|auth/i.test(error))this.setStatus('Account rejected by relay: '+error);}
};
N.broadcastV7Personal=function(force=false){if(!this.connected||!this.v7Ready)return false;
 const at=performance.now();if(!force&&at-this.v7LastSend<280)return false;this.v7LastSend=at;
 const w=this.world,h=w.hero;
 const p={hero:{x:Math.round(h.x),y:Math.round(h.y),angle:+h.angle.toFixed(2),hp:Math.round(h.hp),maxHp:h.maxHp,weapon:h.weapon},
  resources:w.resources,xp:w.xp,energy:w.forgeEnergy,stats:w.stats,quests:w.completedQuests,loadout:w.loadout,
  structures:w.structures.slice(0,24).map(s=>({id:s.id,type:s.type,x:Math.round(s.x),y:Math.round(s.y),hp:s.hp})),
  projectiles:w.projectiles.slice(0,16).map(p=>({id:p.id,kind:p.kind,x:Math.round(p.x),y:Math.round(p.y),radius:p.radius,color:p.color}))};
 return this.sendV7({type:'v7_personal',player:p});
};
N.step=function(dt,input,now=performance.now()){protoStep.call(this,dt,input,now);
 if(this.connected)this.broadcastV7Personal();};
W.hitEnemy=function(e,damage,source='hero',effect=''){
 if(!this.onlineAuthoritative)return baseHit.call(this,e,damage,source,effect);
 if(!e||!e.alive)return false;
 const net=root.__ilmpireSyncClient;
 if(!net?.connected)return false;
 const kind=source==='tower'?'tower':source==='soldier'?'soldier':this.hero.weapon;
 net.sendV7({type:'v7_enemy_hit',id:e.id,damage:Math.min(100,Math.max(1,Math.round(damage))),weapon:kind,effect});
 return true;
};
// World movement and crafting continue locally, but NPC movement, combat and drops
// are now driven by the relay. Clients only request attacks, pickups and actions.
W.updateV6=function(dt){
 if(!this.onlineAuthoritative)return baseUpdate.call(this,dt);
 const foes=this.enemies,loot=this.pickups;this.enemies=[];this.pickups=[];
 try{baseUpdate.call(this,dt);}finally{this.enemies=foes;this.pickups=loot;}
 for(const u of this.soldiers){u.attackCd=Math.max(0,(u.attackCd||0)-dt);
   if(u.attackCd>0)continue;
   const target=foes.find(e=>e.alive&&distance(u,e)<(['aqua','frost','sun'].includes(u.variant)?235:['archer','firearcher','frostarcher'].includes(u.variant)?420:90));
   if(target&&this.lineClear(u,target,5)){u.angle=Math.atan2(target.y-u.y,target.x-u.x);const damage=({standard:13,scout:9,shield:11,aqua:16,lava:23,sun:19,frost:17,archer:14,firearcher:13,frostarcher:12}[u.variant]||13)+(this.loadout.banner?8:0);
     this.v11AttackSource=u;this.hitEnemy(target,this.supplyDamageV11(u,damage),'soldier',['lava','firearcher'].includes(u.variant)?'burn':['aqua','frost','frostarcher'].includes(u.variant)?'freeze':'');u.attackCd=.85;}
 }
 for(const s of this.structures){if(s.type==='tower'&&s.cooldown<=0){const e=foes.find(e=>e.alive&&distance(s,e)<540);
   if(e){this.hitEnemy(e,20,'tower');s.cooldown=.6;}}
 }
 for(const p of this.projectiles){const e=foes.find(e=>e.alive&&distance(e,p)<p.radius+32);
   if(e){if(p.aoe){for(const other of foes)if(other.alive&&distance(other,p)<=p.aoe)this.hitEnemy(other,p.damage,'hero',p.effect);}
     else this.hitEnemy(e,p.damage,'hero',p.effect);p.expired=true;}
 }
 this.projectiles=this.projectiles.filter(p=>!p.expired);
 const net=root.__ilmpireSyncClient;
 if(net?.connected&&this.hero.hp>0)for(const p of loot){
   if(distance(p,this.hero)<90&&!net.v7PickupPending.has(p.id)){
     if(net.sendV7({type:'v7_pickup',id:p.id}))net.v7PickupPending.add(p.id);
   }
 }
};
R.draw=function(){baseDraw.call(this);const net=root.__ilmpireSyncClient;if(!net?.connected||!net.v7Owners)return;
 const c=this.ctx;if(!c||typeof c.save!=='function')return;const v=this.view(),scale=v.scale;c.save();c.translate(this.width/2,this.height/2);c.scale(scale,scale);c.translate(-v.x,-v.y);
 for(const [owner,p] of net.v7Owners){if(owner===net.ownerId)continue;
   for(const s of p.structures||[]){if(!I.BUILDINGS[s.type]||Math.abs(s.x-v.x)>this.width/scale||Math.abs(s.y-v.y)>this.height/scale)continue;
     const spec=I.BUILDINGS[s.type];this.ellipse(s.x,s.y,45,37,'#23342e',spec.color,3);
     c.font='bold 23px system-ui';c.textAlign='center';c.fillStyle=spec.color;c.fillText(spec.icon,s.x,s.y+8);
     this.worldLabel(spec.name.toUpperCase(),s.x,s.y-58,'#16261de8','#e6d9a3');
   }
   for(const shot of p.projectiles||[]){if(valid(shot.x)&&valid(shot.y))this.ellipse(shot.x,shot.y,7,7,shot.color||'#e7c9aa','#faf5e2',2);}
 }
 c.restore();
};
// Store the connected client reference without exposing any account keys.
const originalConnect=N.connect;
N.connect=async function(...args){root.__ilmpireSyncClient=this;return originalConnect.apply(this,args);};
})(globalThis);


/* ===== LIVING FRONTIER PLAYTEST v8 =====
  20 Hz low-latency hero updates, 8 Hz nearby NPC state, per-frame smoothing.
  Stable resource/building snapshots stay separate from realtime positional traffic.
*/
(function(root){
'use strict';
const I=root.Ilmpire,N=I.OnlineClient.prototype,U=I.Interface.prototype;
const oldOpen=N.openSocket,oldPrepare=N.prepareWorld,oldStep=N.step,oldState=N.broadcastState;
const oldApply=N.applyPeerState,oldInterpolate=N.interpolatePeers,oldPersonal=N.broadcastV7Personal;
const oldUiUpdate=U.update;
const now=()=>performance.now();
N.prepareWorld=function(){oldPrepare.call(this);this.v8Seq=0;this.v8LastMove=0;this.v8WasMoving=false;
  this.v8PingId=0;this.v8Pending=new Map();this.v8LastPing=0;this.v8Rtt=null;this.v8Jitter=0;
  this.v8Messages=0;this.v8LastUi=0;this.v8LastPersonalHash='';this.v8LastPersonalAt=0;
};
N.openSocket=async function(){await oldOpen.call(this);const ws=this.ws;if(!ws||!ws.addEventListener)return;
  ws.addEventListener('message',e=>{if(this.ws!==ws||typeof e.data!=='string'||e.data.length>24000)return;
    let msg;try{msg=JSON.parse(e.data);}catch{return;}
    if(!String(msg?.type||'').startsWith('v8_'))return;
    if(msg.type==='v8_pong'){
      const at=this.v8Pending.get(msg.id);if(at===undefined)return;this.v8Pending.delete(msg.id);
      const rtt=now()-at;if(rtt<0||rtt>5000)return;
      if(this.v8Rtt===null){this.v8Rtt=rtt;this.v8Jitter=0;}
      else{this.v8Jitter=this.v8Jitter*.8+Math.abs(rtt-this.v8Rtt)*.2;this.v8Rtt=this.v8Rtt*.8+rtt*.2;}
    }else if(msg.type==='v8_move'){
      if(msg.owner===this.ownerId||!Array.isArray(msg.h)||msg.h.length<4)return;
      const [x,y,angle,walking,weapon]=msg.h;
      if(![x,y,angle].every(Number.isFinite))return;
      let peer=this.peers.get(msg.owner);
      if(!peer){peer={id:msg.owner,senderId:'',name:this.v7Owners?.get(msg.owner)?.name||'Hero',active:true,
        seq:0,lastSeen:now(),leftAt:0,hero:null,barracks:null,construction:null,soldiers:[],soldierMap:new Map()};
        this.peers.set(msg.owner,peer);}
      if((peer.v8Seq||0)>=msg.q)return;peer.v8Seq=msg.q;
      const at=now();peer.lastSeen=at;peer.active=true;peer.v8Last=at;
      if(!peer.hero||Math.hypot(peer.hero.x-x,peer.hero.y-y)>600){
        peer.hero={x,y,tx:x,ty:y,angle,tangle:angle,walking:!!walking,walk:0,punchRemaining:0,punchArm:1,weapon:I.WEAPONS[weapon]?weapon:(I.WEAPONS[this.v7Owners?.get(msg.owner)?.hero?.weapon]?this.v7Owners.get(msg.owner).hero.weapon:'hammer')};
        peer.v8VelX=0;peer.v8VelY=0;
      }else{
        const dt=peer.v8PrevAt?Math.max(.035,Math.min(.4,(at-peer.v8PrevAt)/1000)):.05;
        const dx=x-(peer.v8PrevX??x),dy=y-(peer.v8PrevY??y);
        // Clamp packet-derived speed to contain jitter and avoid long visual overshoots.
        const speed=Math.hypot(dx,dy)/dt,scale=speed>1600?1600/speed:1;
        peer.v8VelX=dx/dt*scale;peer.v8VelY=dy/dt*scale;
        peer.hero.tx=x;peer.hero.ty=y;peer.hero.tangle=angle;peer.hero.walking=!!walking;
        if(I.WEAPONS[weapon])peer.hero.weapon=weapon;
      }
      peer.v8PrevAt=at;peer.v8PrevX=x;peer.v8PrevY=y;this.v8Messages++;
    }else if(msg.type==='v8_enemies'){
      const w=this.world;if(!w?.enemies||!Array.isArray(msg.enemies))return;
      if(!this._v8EnemyById||this._v8EnemyLength!==w.enemies.length){this._v8EnemyById=new Map(w.enemies.map(e=>[e.id,e]));this._v8EnemyLength=w.enemies.length;}
      for(const row of msg.enemies){if(!Array.isArray(row)||row.length<7)continue;
        const e=this._v8EnemyById.get(row[0]);if(!e||!Number.isFinite(row[1])||!Number.isFinite(row[2]))continue;
        e._serverEnemyFrame=Date.now();e._serverAlive=Number(row[3])>0;e._serverHp=Math.max(0,Number(row[3])||0);
        if(Math.hypot(e.x-row[1],e.y-row[2])>350){e.x=row[1];e.y=row[2];}
        e.v8TargetX=row[1];e.v8TargetY=row[2];e.hp=row[3];e.alive=e.hp>0;
        const at=Date.now();e.respawn=e.alive?0:Math.max(0,(row[4]-at)/1000);
        e.slow=Math.max(0,(row[5]-at)/1000);e.burn=Math.max(0,(row[6]-at)/1000);
      }
      this.v8Messages++;
    }
  });
};
// Avoid duplicate slower legacy hero samples undoing newer 20 Hz packets.
N.applyPeerState=function(peer,msg){
  if(peer?.v8Last&&now()-peer.v8Last<700&&Array.isArray(msg?.h))return oldApply.call(this,peer,{...msg,h:null});
  return oldApply.call(this,peer,msg);
};
N.interpolatePeers=function(dt){oldInterpolate.call(this,dt);const alpha=1-Math.exp(-16*dt);
  for(const peer of this.peers.values()){const h=peer.hero;if(!h||!peer.v8Last||now()-peer.v8Last>350)continue;
    // Predict at most 45 ms ahead, smoothing remote players without teleporting.
    const px=h.tx+(peer.v8VelX||0)*.045,py=h.ty+(peer.v8VelY||0)*.045;
    h.x+=(px-h.x)*alpha;h.y+=(py-h.y)*alpha;
  }
};
// Retain original state for barracks, soldier orders and legacy peers, but send at
// much lower frequency because fast position packets are handled separately.
N.broadcastState=function(force=false){if(!force&&now()-this.lastSend<200)return false;
 return oldState.call(this,force);};
N.broadcastV7Personal=function(force=false){
  const w=this.world;if(!this.connected||!this.v7Ready)return false;
  const at=now(),h=w.hero;
  const fingerprint=JSON.stringify([w.resources,w.structures.map(s=>[s.id,s.type,s.x,s.y,Math.round(s.hp)]),
    w.loadout,w.stats,w.completedQuests,w.xp,Math.round(h.hp),Math.round(w.forgeEnergy)]);
  if(!force){if(fingerprint===this.v8LastPersonalHash&&at-this.v8LastPersonalAt<3500)return false;
    if(at-this.v8LastPersonalAt<210)return false;}
  if(this.ws?.bufferedAmount>100000&&!force)return false;
  const ok=oldPersonal.call(this,true);
  if(ok){this.v8LastPersonalHash=fingerprint;this.v8LastPersonalAt=at;}return ok;
};
N.step=function(dt,input,t=now()){
  oldStep.call(this,dt,input,t);
  if(!this.connected||!this.v7Ready)return;
  const h=this.world.hero,moving=!!h.walking||!!input?.dx||!!input?.dy;
  const selectedWeapon=I.WEAPONS[h.weapon]?h.weapon:'hammer';
  const weaponChanged=this.v10LastWeapon!==selectedWeapon;
  const interval=moving||this.v8WasMoving||weaponChanged?50:680;
  if(t-this.v8LastMove>=interval&&(this.ws?.bufferedAmount||0)<64000){
    if(this.sendV7({type:'v8_move',q:++this.v8Seq,h:[Math.round(h.x),Math.round(h.y),+h.angle.toFixed(2),moving?1:0,selectedWeapon]})){
      this.v8LastMove=t;this.v8WasMoving=moving;this.v10LastWeapon=selectedWeapon;
    }
  }
  if(t-this.v8LastPing>1800){this.v8LastPing=t;const id=++this.v8PingId;
    this.v8Pending.set(id,t);this.sendV7({type:'v8_ping',id});
    for(const [oldid,time] of this.v8Pending)if(t-time>5000)this.v8Pending.delete(oldid);
  }
  if(this.world.enemies)for(const e of this.world.enemies)if(Number.isFinite(e.v8TargetX)){
    const a=1-Math.exp(-22*dt);
    e.x+=(e.v8TargetX-e.x)*a;e.y+=(e.v8TargetY-e.y)*a;
  }
};
// Single compact network diagnostics row. 'RTT' is measured at application layer
// and does not imply WebSocket one-way latency = RTT/2.
U.update=function(){oldUiUpdate.call(this);const net=this.net;
  const stat=document.getElementById('v8NetworkStats');if(!stat||!net)return;
  if(now()-(net.v8LastUi||0)<450)return;net.v8LastUi=now();
  const terrainHud=document.getElementById('terrainHud');if(terrainHud)terrainHud.textContent=I.terrainName(this.world.hero.x,this.world.hero.y);
  if(net.connected&&net.v7Ready){const rtt=net.v8Rtt===null?'measuring':`${Math.round(net.v8Rtt)} ms`;
    const jitter=net.v8Rtt===null?'—':`${Math.round(net.v8Jitter)} ms`;
    stat.textContent=`REALTIME · 20Hz movement · ~8Hz NPCs · RTT ${rtt} · jitter ${jitter}`;
  }else stat.textContent='Realtime diagnostics start after connecting to the shared world.';
};
})(globalThis);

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
