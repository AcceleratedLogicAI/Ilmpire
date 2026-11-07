<script>
/* ILMPIRE v20: offline master-bible progression prototype.
   Deliberately offline only: multiplayer inventory/currency/authority MUST be implemented on the server.
   No claim of full mechanical fidelity for distinct weapons; each has a playable archetype prototype.
*/
(function(root){
'use strict';
const I=root.Ilmpire;if(!I||!I.World||!I.Interface)return;
const W=I.World.prototype,U=I.Interface.prototype;
const own=Object.prototype.hasOwnProperty;
const definitions=[
// id, label, archetype, damage, interval, reach, recipe, affinity
['sword','Starter Sword','sword',24,.65,115,{wood:15,scrap:10},'physical'],
['hammer','War Hammer','hammer',38,1.25,115,{wood:20,stone:15},'physical'],
['daggers','Dual Daggers','sword',26,.55,85,{scrap:20,metal:5},'physical'],
['battleaxe','Battleaxe','hammer',42,1.15,138,{wood:15,metal:20},'physical'],
['claymore','Aquite Claymore','sword',45,1.4,145,{metal:25,aquite:2,wood:10},'water'],
['greatsword','Lavite Greatsword','hammer',40,1.5,140,{metal:30,lavite:2,obsidian:10},'burn'],
['spear','Cryo Spear','sword',27,.95,195,{wood:20,metal:15,cryo:2},'freeze'],
['scythe','Solar Scythe','sword',31,.9,155,{metal:20,solargold:2,scrap:10},'physical'],
['voidblade','Void Blade','sword',28,.75,120,{metal:25,relic:1,obsidian:10},'energy'],
['shieldcannon','Shield Cannon','bow',18,1.2,250,{scrap:25,metal:15,stone:10},'physical'],
['bow','Recurve Bow','bow',20,.75,780,{wood:20,scrap:10},'physical'],
['crossbow','Heavy Crossbow','bow',45,1.8,910,{wood:25,scrap:15,metal:8},'physical'],
['sniper','Precision Sniper Rifle','sniper',65,2.4,1300,{scrap:25,metal:15},'physical'],
['carbine','Scout Carbine','bow',12,.22,850,{scrap:20,metal:15},'physical'],
['pistols','Dual Scrap Pistols','bow',22,.48,600,{scrap:25,metal:5},'physical'],
['shotgun','Trench Shotgun','bow',48,.95,360,{metal:20,scrap:20},'physical'],
['solarbow','Solar-Gold Longbow','bow',29,1.1,950,{wood:20,solargold:2,metal:10},'energy'],
['pulserifle','Relic Pulse Rifle','bow',9,.18,900,{metal:25,relic:1,scrap:15},'energy'],
['rocket','Rocket Launcher','rocket',95,2.8,960,{scrap:30,metal:20},'physical'],
['mortar','Deployable Mortar','rocket',110,4.5,1050,{metal:35,scrap:25,stone:15},'physical'],
['flamethrower','Flamethrower','bow',18,.25,300,{metal:25,scrap:20,lavite:1},'burn'],
['grenadelauncher','Grenade Launcher','grenade',54,1.1,750,{scrap:20,metal:20,stone:5},'physical'],
['magmamortar','Magma Mortar','rocket',90,5,1050,{metal:30,lavite:3,obsidian:20,relic:1},'burn'],
['blizzard','Blizzard Cannon','rocket',35,2.6,850,{metal:25,cryo:3,scrap:20},'freeze'],
['bunkerbuster','Bunker Buster','sniper',160,12,1300,{metal:50,scrap:35,relic:1},'physical'],
['grenade','Fragmentation Grenade','grenade',45,1,600,{scrap:15,quartz:5},'physical'],
['firebomb','Fire Bomb','grenade',10,1.2,600,{scrap:12,lavite:1,herbs:5},'burn'],
['frostbomb','Frost Bomb','grenade',12,1.2,600,{scrap:10,cryo:1,quartz:5},'freeze'],
['aquagrenade','Aqua Grenade','grenade',6,1.2,600,{scrap:12,aquite:1,herbs:5},'water'],
['flashbang','Flashbang','grenade',0,1.2,600,{scrap:10,solargold:1},'utility'],
['disintegrator','Ancient Disintegrator','sniper',55,.8,900,{metal:45,relic:2,obsidian:15},'energy'],
['javelin','Thunder Javelin','bow',45,2,800,{wood:20,metal:20,relic:1,aquite:1},'energy']
];
const CATALOG=I.MASTER_WEAPONS=Object.freeze(Object.fromEntries(definitions.map(d=>[d[0],Object.freeze({id:d[0],name:d[1],archetype:d[2],damage:d[3],interval:d[4],range:d[5],cost:Object.freeze(d[6]),affinity:d[7]})])));
const catalogIds=Object.keys(CATALOG);
const baseWeapons=I.WEAPONS;
baseWeapons.fists={label:'Fists',icon:'✊',damage:6,range:75,delay:.7,color:'#e9dab8'};
for(const spec of Object.values(CATALOG)){
 if(!own.call(baseWeapons,spec.id))baseWeapons[spec.id]={label:spec.name,icon:'⚔',damage:spec.damage,range:spec.range,delay:spec.interval,speed:1100,color:'#cfe5b3',aoe:spec.archetype==='rocket'?140:spec.archetype==='grenade'?115:0};
}
const hasWorkshop=w=>(w.structures||[]).some(s=>s.type==='workshop'&&s.hp>0);
const offline=w=>!w.onlineAuthoritative;
const oldInit=W.initV6;
W.initV6=function(reset=false){const was=!!this.v6ready;oldInit.call(this,reset);
 if(!this.masterV20||(reset&&!was)){
  this.masterV20={owned:[],slots:[null,null,null,null,null,null],gold:50,lastJob:-100000};
  if(offline(this))this.hero.weapon='fists';
 }
 if(this.resources&&this.resources.gold===undefined)this.resources.gold=this.masterV20.gold;
};
W.masterEarnGold=function(){this.initV6();if(!offline(this))return {ok:false,reason:'Offline-only prototype; multiplayer economy requires server support.'};
 if(this.worldTime-this.masterV20.lastJob<15)return {ok:false,reason:'The next public contract becomes available after 15 seconds.'};
 this.masterV20.lastJob=this.worldTime;this.masterV20.gold+=5;this.resources.gold=this.masterV20.gold;
 this.say('Completed supply contract · +5 Gold');return {ok:true};
};
W.masterSellWood=function(){this.initV6();if(!offline(this))return {ok:false,reason:'Multiplayer trading requires server support.'};
 if((this.resources.wood||0)<10)return {ok:false,reason:'Need 10 Wood to sell.'};
 this.resources.wood-=10;this.masterV20.gold+=2;this.resources.gold=this.masterV20.gold;return {ok:true};
};
W.masterCraftWeapon=function(id){this.initV6();const spec=CATALOG[id];
 if(!spec)return {ok:false,reason:'Invalid weapon ID.'};
 if(!offline(this))return {ok:false,reason:'Online crafting is disabled until the authoritative server supports weapon ownership.'};
 if(!hasWorkshop(this))return {ok:false,reason:'Construct a Workshop before crafting any weapon.'};
 if(this.masterV20.owned.includes(id))return {ok:false,reason:'This weapon is already owned.'};
 if(!this.canAfford(spec.cost))return {ok:false,reason:'Not enough materials.'};
 if(!this.debugUnlimitedMaterials)for(const [key,n] of Object.entries(spec.cost))this.resources[key]-=n;
 this.masterV20.owned.push(id);this.recordV6('crafted');this.say('Crafted '+spec.name);return {ok:true};
};
W.masterEquip=function(id,slot){this.initV6();if(!offline(this))return {ok:false,reason:'Use your current online equipment until server inventories are migrated.'};
 if(!Number.isInteger(slot)||slot<0||slot>=6)return {ok:false,reason:'Invalid hotbar slot.'};
 if(id!==null&&(!CATALOG[id]||!this.masterV20.owned.includes(id)))return {ok:false,reason:'Craft this weapon before equipping.'};
 if(id!==null)for(let i=0;i<6;i++)if(i!==slot&&this.masterV20.slots[i]===id)this.masterV20.slots[i]=null;
 this.masterV20.slots[slot]=id;
 if(id)this.hero.weapon=id;
 else if(!this.masterV20.slots.includes(this.hero.weapon))this.hero.weapon='fists';
 return {ok:true};
};
W.masterSelectSlot=function(slot){this.initV6();if(!offline(this))return {ok:false,reason:'Offline equipment only.'};
 if(!Number.isInteger(slot)||slot<0||slot>=6)return {ok:false,reason:'Invalid slot.'};
 const id=this.masterV20.slots[slot];if(!id)return {ok:false,reason:'Empty slot. Craft a weapon and equip it from ARSENAL.'};
 this.hero.weapon=id;return {ok:true};
};
// The current renderer and network use six familiar projectile/melee archetypes. Extra weapon IDs
// are implemented by mapping to those archetypes; their unique perks remain a future gameplay task.
const originalResolve=W.resolvePunch;
W.resolvePunch=function(){this.initV6();if(!offline(this))return originalResolve.call(this);
 const id=this.hero.weapon;
 if(id==='fists'){
  const hammer=baseWeapons.hammer,oldDamage=hammer.damage,oldRange=hammer.range;
  this.hero.weapon='hammer';hammer.damage=6;hammer.range=75;
  try{return originalResolve.call(this);}finally{hammer.damage=oldDamage;hammer.range=oldRange;this.hero.weapon=id;}
 }
 const spec=CATALOG[id];if(!spec)return originalResolve.call(this);
 const archetype=spec.archetype,weapon=baseWeapons[archetype];
 if(!weapon)return false;
 const before={damage:weapon.damage,range:weapon.range,delay:weapon.delay,aoe:weapon.aoe,color:weapon.color};
 this.hero.weapon=archetype;
 weapon.damage=spec.damage;weapon.range=spec.range;weapon.delay=spec.interval;
 weapon.color=spec.affinity==='burn'?'#ff946b':spec.affinity==='freeze'?'#a1deff':'#d8e8c4';
 if(spec.archetype==='grenade'||spec.archetype==='rocket')weapon.aoe=spec.archetype==='rocket'?140:115;
 let fired=false;
 try{fired=originalResolve.call(this);}finally{Object.assign(weapon,before);this.hero.weapon=id;}
 if(fired&&this.projectiles?.length&&['freeze','burn'].includes(spec.affinity)){
  const p=this.projectiles[this.projectiles.length-1];if(p&&p.kind===archetype)p.effect=spec.affinity;
 }
 return fired;
};
const oldBegin=W.beginPunch;
W.beginPunch=function(){this.initV6();if(offline(this)&&this.hero.weapon!=='fists'&&this.hero.weapon!=='axe'&&!this.masterV20.slots.includes(this.hero.weapon)){
 this.hero.weapon='fists';this.say('Weapon no longer equipped.');
 }
 return oldBegin.call(this);
};
I.BUILDINGS.workshop.cost={wood:40,stone:20,scrap:20,gold:25};
const oldBuild=W.tryBuildSupport;
W.tryBuildSupport=function(type){this.initV6();if(type==='workshop'&&!offline(this))return {ok:false,reason:'Workshop Gold costs require an authoritative multiplayer economy.'};
 if(type==='workshop'){this.resources.gold=this.masterV20.gold;}
 const result=oldBuild.call(this,type);
 if(result.ok&&type==='workshop'){this.masterV20.gold=this.resources.gold;}
 return result;
};
// Do not allow a local test cheat to give players free constructions in a shared world.
const oldTest=W.toggleTestMaterials;
W.toggleTestMaterials=function(){if(this.onlineAuthoritative){this.debugUnlimitedMaterials=false;this.say('Unlimited materials are disabled in online worlds.');return false;}return oldTest.call(this);};
const oldCanAfford=W.canAfford;
W.canAfford=function(cost){if(this.onlineAuthoritative&&this.debugUnlimitedMaterials)this.debugUnlimitedMaterials=false;return oldCanAfford.call(this,cost);};
const oldUpdate=U.update;
U.update=function(){oldUpdate.call(this);const w=this.world;if(!w?.masterV20)return;
 const node=document.getElementById('masterGold');if(node)node.textContent=String(w.masterV20.gold);
 if(offline(w))document.querySelectorAll('[data-f6-weapon]').forEach((b,i)=>{
  const id=w.masterV20.slots[i],sp=CATALOG[id];b.dataset.f6Weapon=id||'';
  b.innerHTML=(sp?'⚔':'·')+'<small>'+(i+1)+' '+(sp?sp.name.slice(0,7).toUpperCase():'EMPTY')+'</small>';
  b.classList.toggle('active',id===w.hero.weapon&&!!id);
 });
};
const oldShortcut=U.shortcut;
U.shortcut=function(code,event){const w=this.world;
 if(/^Digit[1-6]$/.test(code)&&offline(w)&&!this.isModalOpen()){
  const r=w.masterSelectSlot(Number(code.slice(-1))-1);if(!r.ok)w.say(r.reason);this.update();return true;
 }
 return oldShortcut.call(this,code,event);
};
const oldRender=U.renderFrontier;
U.renderFrontier=function(){if(this.frontierTab!=='arsenal')return oldRender.call(this);
 const w=this.world;w.initV6();const panel=document.getElementById('frontierContent');
 const s=document.querySelectorAll('[data-frontier-tab]');s.forEach(b=>b.classList.toggle('active',b.dataset.frontierTab==='arsenal'));
 if(!offline(w)){panel.textContent='Offline arsenal prototype. Multiplayer item ownership requires server enforcement before this can be enabled.';return;}
 const header=document.createElement('div');header.className='f6-invstats';
 header.textContent='Gold: '+w.masterV20.gold+' · '+(hasWorkshop(w)?'Workshop operational':'Workshop required to craft weapons')+' · '+w.masterV20.owned.length+'/32 owned';
 panel.replaceChildren(header);
 const controls=document.createElement('div');controls.className='f6-item';
 for(const [label,cb] of [['NPC supply job (+5 Gold)',()=>w.masterEarnGold()],['Sell 10 Wood (+2 Gold)',()=>w.masterSellWood()]]){
  const b=document.createElement('button');b.textContent=label;b.addEventListener('click',()=>{const r=cb();if(!r.ok)w.say(r.reason);this.renderFrontier();this.update();});controls.appendChild(b);
 }
 panel.appendChild(controls);
 const hint=document.createElement('p');hint.className='tiny';hint.textContent='Offline archetype prototype: damage and cooldown work, but unique weapon mechanics and online synchronization are not yet implemented.';panel.appendChild(hint);
 for(const sp of Object.values(CATALOG)){
  const row=document.createElement('div');row.className='f6-item';
  const info=document.createElement('div');info.style.minWidth='0';
  const name=document.createElement('strong');name.textContent=sp.name;
  const detail=document.createElement('small');detail.textContent=sp.damage+' prototype damage · '+sp.interval+'s cooldown · '+sp.affinity+' · '+Object.entries(sp.cost).map(([k,v])=>v+' '+k).join(' / ');
  info.append(name,detail);row.appendChild(info);
  if(!w.masterV20.owned.includes(sp.id)){
   const b=document.createElement('button');b.textContent='CRAFT';b.disabled=!hasWorkshop(w)||!w.canAfford(sp.cost);
   b.onclick=()=>{const r=w.masterCraftWeapon(sp.id);if(!r.ok)w.say(r.reason);this.renderFrontier();this.update();};row.appendChild(b);
  }else{
   const select=document.createElement('select');select.className='troop-select';select.style.maxWidth='115px';
   const blank=document.createElement('option');blank.value='';blank.textContent='Equip slot…';select.appendChild(blank);
   for(let i=0;i<6;i++){const op=document.createElement('option');op.value=String(i);op.textContent='Slot '+(i+1);select.appendChild(op);}
   select.value='';select.onchange=()=>{if(select.value==='')return;const r=w.masterEquip(sp.id,Number(select.value));if(!r.ok)w.say(r.reason);this.renderFrontier();this.update();};row.appendChild(select);
  }
  panel.appendChild(row);
 }
};
const arsenalTab=document.createElement('button');arsenalTab.type='button';arsenalTab.dataset.frontierTab='arsenal';arsenalTab.textContent='⚔ ARSENAL · 32';
const tabbar=document.querySelector('#frontierModal .f6-tabs');tabbar?.appendChild(arsenalTab);
arsenalTab.addEventListener('click',()=>{if(!root.__ilmpireTest?.ui)return;const ui=root.__ilmpireTest.ui;ui.frontierTab='arsenal';ui.renderFrontier();});
const goldBadge=document.createElement('div');goldBadge.className='glass';goldBadge.style.cssText='position:absolute;top:152px;right:16px;padding:7px 9px;border-radius:8px;font:800 11px system-ui;pointer-events:none;z-index:5';
goldBadge.innerHTML='✦ GOLD <strong id="masterGold">50</strong> · OFFLINE PROTOTYPE';document.getElementById('stage')?.appendChild(goldBadge);
// Capture hotbar clicks before the legacy six-weapon handler grants unowned weapons.
document.querySelectorAll('[data-f6-weapon]').forEach((b,i)=>b.addEventListener('click',event=>{
 const w=root.__ilmpireTest?.world;if(!w||!offline(w))return;
 event.stopImmediatePropagation();event.preventDefault();const r=w.masterSelectSlot(i);
 if(!r.ok)w.say(r.reason);root.__ilmpireTest.ui.update();
},true));
// Offline-only checkpoint. Sanitize restored values and never import into a connected world.
const SAVE_KEY='ilmpire_v20_offline_progress_1';
W.masterSaveOffline=function(){this.initV6();if(!offline(this))return false;
 try{
  const gold=this.masterV20.gold;
  const state={version:1,gold,owned:this.masterV20.owned.slice(),slots:this.masterV20.slots.slice(),
   resources:Object.fromEntries(Object.entries(this.resources).filter(([k,v])=>Number.isFinite(v)&&v>=0&&v<1e9)),
   structures:this.structures.filter(s=>I.BUILDINGS[s.type]).map(s=>({id:s.id,type:s.type,x:s.x,y:s.y,hp:s.hp,maxHp:s.maxHp})),
   xp:this.xp,level:this.level,stats:{...this.stats},completedQuests:this.completedQuests.slice(),
   loadout:{...this.loadout},hero:{x:this.hero.x,y:this.hero.y,hp:this.hero.hp,weapon:this.hero.weapon}};
  localStorage.setItem(SAVE_KEY,JSON.stringify(state));return true;
 }catch{return false;}
};
W.masterLoadOffline=function(){this.initV6();if(!offline(this))return false;
 try{
  const raw=localStorage.getItem(SAVE_KEY);if(!raw)return false;
  if(raw.length>250000)return false;const data=JSON.parse(raw);
  if(data?.version!==1||!Number.isFinite(data.gold))return false;
  const owned=[...new Set(Array.isArray(data.owned)?data.owned.filter(x=>own.call(CATALOG,x)):[])];
  const slots=Array.isArray(data.slots)?data.slots.slice(0,6).map(x=>owned.includes(x)?x:null):[];
  while(slots.length<6)slots.push(null);
  this.masterV20.owned=owned;this.masterV20.slots=slots;this.masterV20.gold=Math.max(0,Math.min(100000000,Math.floor(data.gold)));
  for(const [key,value] of Object.entries(data.resources||{}))if((own.call(this.resources,key)||key==='gold')&&Number.isFinite(value)&&value>=0&&value<=1e8)this.resources[key]=Math.floor(value);
  this.resources.gold=this.masterV20.gold;
  if(Array.isArray(data.structures))this.structures=data.structures.slice(0,24).filter(s=>I.BUILDINGS[s?.type]&&[s.x,s.y,s.hp,s.maxHp].every(Number.isFinite)).map(s=>({id:Number.isInteger(s.id)?s.id:0,type:s.type,x:s.x,y:s.y,hp:Math.max(0,Math.min(s.hp,s.maxHp)),maxHp:s.maxHp,cooldown:0,production:0}));
  this.nextStructure=1+Math.max(0,...this.structures.map(x=>x.id));
  if(Number.isFinite(data.xp)&&data.xp>=0&&data.xp<1e8)this.xp=Math.floor(data.xp);
  if(Number.isFinite(data.level)&&data.level>=1&&data.level<=30)this.level=data.level;
  if(data.stats&&typeof data.stats==='object')for(const k of Object.keys(this.stats))if(Number.isFinite(data.stats[k])&&data.stats[k]>=0)this.stats[k]=Math.floor(data.stats[k]);
  if(Array.isArray(data.completedQuests))this.completedQuests=data.completedQuests.filter(n=>Number.isInteger(n)&&n>=0&&n<I.QUESTS.length);
  if(data.hero&&Number.isFinite(data.hero.x)&&Number.isFinite(data.hero.y)&&Math.max(Math.abs(data.hero.x),Math.abs(data.hero.y))<I.CONFIG.worldLimit){this.hero.x=data.hero.x;this.hero.y=data.hero.y;}
  if(data.hero&&Number.isFinite(data.hero.hp))this.hero.hp=Math.max(1,Math.min(this.hero.maxHp,data.hero.hp));
  const id=data.hero?.weapon;this.hero.weapon=id&&owned.includes(id)&&slots.includes(id)?id:'fists';
  return true;
 }catch{return false;}
};
const mainOffline=root.__ilmpireTest?.offlineWorld;
if(mainOffline){mainOffline.initV6();mainOffline.masterLoadOffline();}
const oldStep=W.step;
W.step=function(dt,input){const result=oldStep.call(this,dt,input);
 if(this===mainOffline&&offline(this)){this._masterSaveElapsed=(this._masterSaveElapsed||0)+(Number.isFinite(dt)?dt:0);
  if(this._masterSaveElapsed>=10){this._masterSaveElapsed=0;this.masterSaveOffline();}}
 return result;
};
root.__ilmpireMasterV20={catalog:CATALOG,hasWorkshop,weaponCount:catalogIds.length};
})(globalThis);

</script>