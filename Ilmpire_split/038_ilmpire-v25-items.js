<script id="ilmpire-v25-items">
/* ILMPIRE V25 — stack-safe item inventory, craftable weapons and item-based grenades.
 * Client facade. In online mode all item grants, moves and consumptions are confirmed by the realm.
 */
(function(root){
'use strict';
const I=root.Ilmpire,app=root.__ilmpireTest;
if(!I||!app)return;
const W=I.World.prototype,N=I.OnlineClient.prototype,U=I.Interface.prototype;
const $=id=>document.getElementById(id);
const STACK_MAX=99, BAG_SIZE=36;
const DEF=I.ITEMS_V25={
 hammer:{name:'Hammer',icon:'🔨',weapon:'hammer',durability:260},
 sword:{name:'Iron Sword',icon:'⚔️',weapon:'sword',durability:220},
 axe:{name:'Forester Axe',icon:'🪓',weapon:'axe',durability:280},
 bow:{name:'Bow',icon:'🏹',weapon:'bow',durability:220},
 sniper:{name:'Sniper Rifle',icon:'🎯',weapon:'sniper',durability:160},
 rocket:{name:'Rocket Launcher',icon:'🚀',weapon:'rocket',durability:120},
 grenade_frag:{name:'Fragmentation Grenade',icon:'💣',weapon:'grenade',stack:99,damage:56,color:'#ecc1a0'},
 grenade_aqua:{name:'Aqua Grenade',icon:'🧊',weapon:'grenade',stack:99,damage:39,effect:'freeze',color:'#9fdefe'},
 grenade_lava:{name:'Lava Grenade',icon:'🔥',weapon:'grenade',stack:99,damage:44,effect:'burn',color:'#ff9b67'},
 grenade_flash:{name:'Flash Grenade',icon:'✨',weapon:'grenade',stack:99,damage:12,effect:'freeze',color:'#ffffba'},
 mine:{name:'Pressure Mine',icon:'🧨',stack:99}
};
const craftDefs={
 hammer:{name:'Hammer',icon:'🔨',cost:{wood:13,stone:9,scrap:6},item:'hammer',count:1,description:'Heavy harvesting and melee tool · separate durable item'},
 sword:{name:'Iron Sword',icon:'⚔️',cost:{metal:12,wood:5},item:'sword',count:1,description:'Fast two-handed sword · own and equip multiple copies'},
 axe:{name:'Forester Axe',icon:'🪓',cost:{wood:10,scrap:6,metal:3},item:'axe',count:1,description:'Fells trees and structures · separate inventory item'},
 bow:{name:'Hunting Bow',icon:'🏹',cost:{wood:12,herbs:5,scrap:4},item:'bow',count:1,description:'Hold and release to draw the string'},
 sniper:{name:'Sniper Rifle',icon:'🎯',cost:{metal:28,quartz:10,obsidian:5},item:'sniper',count:1,description:'Long range precision rifle'},
 rocket:{name:'Rocket Launcher',icon:'🚀',cost:{metal:18,quartz:10,scrap:20},item:'rocket',count:1,description:'Area-damage launcher'},
 frag:{name:'Fragmentation Grenades ×4',icon:'💣',cost:{scrap:6,metal:3},item:'grenade_frag',count:4,description:'Four physical grenades · stacks up to 99'},
 aqua:{name:'Aqua Grenades ×3',icon:'🧊',cost:{aquite:9,metal:5},item:'grenade_aqua',count:3,description:'Three freezing grenades · independent stack'},
 lava:{name:'Lava Grenades ×3',icon:'🔥',cost:{lavite:9,scrap:5},item:'grenade_lava',count:3,description:'Three burning grenades · independent stack'},
 flash:{name:'Flash Grenades ×2',icon:'✨',cost:{quartz:5,scrap:4},item:'grenade_flash',count:2,description:'Two light-damage stunning grenades · independent stack'},
 mine:{name:'Pressure Mines ×2',icon:'🧨',cost:{scrap:8,metal:3,stone:2},item:'mine',count:2,description:'Low-profile mine · stackable to 99'}
};
const itemCraft=I.ITEM_RECIPES_V25=craftDefs;
for(const [key,r] of Object.entries(craftDefs))I.RECIPES[key]={...r,make:r.item};
const make=(key,n=1)=>({id:root.crypto?.randomUUID?.()||'i'+Date.now()+Math.random(),key,qty:n,...(!DEF[key]?.stack?{durability:DEF[key]?.durability||100}:{})});
function validate(raw){if(!Array.isArray(raw))return null;return Array.from({length:BAG_SIZE},(_,i)=>{const t=raw[i];if(!t||!DEF[t.key])return null;
 const cap=DEF[t.key].stack||1,qty=Math.floor(Number(t.qty));if(!Number.isFinite(qty)||qty<1||qty>cap)return null;
 return {id:String(t.id||'').slice(0,60)||'legacy_'+i,key:t.key,qty,...(!DEF[t.key].stack?{durability:Math.max(0,Math.min(DEF[t.key].durability,Number(t.durability)||DEF[t.key].durability))}:{})};});}
function createBag(){const bag=Array(BAG_SIZE).fill(null);bag[0]=make('hammer');bag[1]=make('axe');return bag;}
function slotCap(item){return DEF[item?.key]?.stack||1;}
function addToBag(bag,key,num,commit=true){let remaining=num;const target=bag.map(x=>x&&{...x});const cap=DEF[key]?.stack||1;
 if(!DEF[key]||!Number.isSafeInteger(num)||num<=0)return false;
 if(cap>1)for(const entry of target){if(!entry||entry.key!==key||entry.qty>=cap)continue;const take=Math.min(cap-entry.qty,remaining);entry.qty+=take;remaining-=take;if(!remaining)break;}
 for(let j=0;j<target.length&&remaining>0;j++){if(target[j])continue;const n=Math.min(cap,remaining);target[j]=make(key,n);remaining-=n;}
 if(remaining)return false;
 if(commit)for(let j=0;j<BAG_SIZE;j++)bag[j]=target[j];
 return true;
}
function moveInBag(bag,from,to,half=false){if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=BAG_SIZE||to>=BAG_SIZE||from===to||!bag[from])return false;
 const a=bag[from],b=bag[to],cap=slotCap(a);
 if(half&&cap>1&&a.qty>1){const take=Math.ceil(a.qty/2);
  if(b&&b.key===a.key&&b.qty<cap){const moved=Math.min(take,cap-b.qty);b.qty+=moved;a.qty-=moved;return true;}
  if(!b){bag[to]=make(a.key,take);a.qty-=take;return true;}
  return false;
 }
 if(b&&cap>1&&b.key===a.key&&b.qty<cap){const n=Math.min(a.qty,cap-b.qty);b.qty+=n;a.qty-=n;if(!a.qty)bag[from]=null;return true;}
 bag[from]=b||null;bag[to]=a;return true;
}
function ownerKey(world){return world===app.offlineWorld?'offline':app.network.room==='ilmpire-world-v15-scatters'?(app.network.ownerId||'guest'):(app.network.room||'realm')+':'+(app.network.ownerId||'guest');}
function initialize(world,restore=true){if(!world)return;world.v25Bag=createBag();world.v25Selected=0;world.v25Rev=0;world.v25Awaiting=false;world.v25ItemCooldown=0;
 if(restore){try{const saved=JSON.parse(localStorage.getItem('ilmpire_items_v25:'+ownerKey(world))||'null');const bag=validate(saved?.slots);if(bag){world.v25Bag=bag;world.v25Selected=Math.max(0,Math.min(8,saved.selected|0));}}
 catch(e){console.warn('Ilmpire inventory restore ignored',e);}}
 // Convert legacy elemental loadout counts exactly once in the local prototype.
 if(!world.v25LegacyMigrated){for(const [legacy,key] of [['aquaBombs','grenade_aqua'],['lavaBombs','grenade_lava']]){
   const n=Math.max(0,Math.min(900,Math.floor(Number(world.loadout?.[legacy])||0)));
   if(n&&addToBag(world.v25Bag,key,n))world.loadout[legacy]=0;
 }
 world.v25LegacyMigrated=true;}
 equip(world,world.v25Selected,false);
}
function persist(world){if(!world?.v25Bag)return;try{localStorage.setItem('ilmpire_items_v25:'+ownerKey(world),JSON.stringify({slots:world.v25Bag,selected:world.v25Selected}));}catch{}}
function equip(w,index,notify=true){if(!w.v25Bag)return;w.v25Selected=Math.max(0,Math.min(8,index|0));const item=w.v25Bag[w.v25Selected];w.hero.weapon=DEF[item?.key]?.weapon||'hammer';
 if(notify&&item)w.say('Equipped '+DEF[item.key].name+(item.qty>1?' ×'+item.qty:''),1.2);
 persist(w);}
for(const w of [app.offlineWorld,app.onlineWorld])initialize(w,true);
const oldPrepare=N.prepareWorld;N.prepareWorld=function(...args){const r=oldPrepare.apply(this,args);initialize(this.world,true);return r;};
const oldSave=N.saveAccount;N.saveAccount=function(...a){const r=oldSave.apply(this,a);persist(this.world);return r;};
const oldCraft=W.craftV6;
W.craftV6=function(id){if(!itemCraft[id])return oldCraft.call(this,id);
 this.initV6();const recipe=itemCraft[id];
 if(!this.structures.some(s=>s.type==='crafting_table'&&Math.hypot(s.x-this.hero.x,s.y-this.hero.y)<270))return {ok:false,reason:'Stand near your crafting table.'};
 if(!this.canAfford(recipe.cost))return {ok:false,reason:'Not enough crafting resources.'};
 if(!this.v25Bag)initialize(this,false);
 if(!addToBag(this.v25Bag,recipe.item,recipe.count,false))return {ok:false,reason:'Inventory full (36 slots).'};
 if(this.onlineAuthoritative){const net=app.network;if(!net.connected||!net.v7Ready)return {ok:false,reason:'Inventory server is offline.'};
  if(this.v25Awaiting)return {ok:false,reason:'Waiting for server confirmation.'};
  const sent=net.sendV7({type:'v25_craft',recipe:id});if(!sent)return {ok:false,reason:'Could not send craft request.'};
  this.v25Awaiting=true;this.say('Crafting '+recipe.name+'…');return {ok:true,pending:true};}
 if(!this.debugUnlimitedMaterials)for(const [k,n]of Object.entries(recipe.cost))this.resources[k]-=n;
 addToBag(this.v25Bag,recipe.item,recipe.count);this.recordV6('crafted');this.say('CRAFTED: '+recipe.name);persist(this);return {ok:true};
};
const oldPunch=W.beginPunch;
W.beginPunch=function(...args){if(!this.v25Bag)initialize(this,false);const item=this.v25Bag[this.v25Selected];
 if(!item||!DEF[item.key]?.weapon){this.say('Select a crafted weapon or grenade in the hotbar.',1);return false;}
 if(item.durability!==undefined&&item.durability<=0){this.say('That weapon is worn out. Craft another.',1);return false;}
 if(this.v25ItemCooldown>performance.now())return false;
 this.hero.weapon=DEF[item.key].weapon;
 return oldPunch.apply(this,args);
};
function spawnThrown(w,key){const t=DEF[key],h=w.hero;if(!t||t.weapon!=='grenade')return;
 const a=h.angle,position={x:h.x+Math.cos(a)*45,y:h.y+Math.sin(a)*45};
 const p={id:w.nextProjectile++,kind:'grenade',item:key,x:position.x,y:position.y,vx:Math.cos(a)*610,vy:Math.sin(a)*610,
  travelled:0,range:600,damage:t.damage,aoe:115,effect:t.effect||'',color:t.color,radius:9,fuse:1.65,bounces:0};
 w.projectiles.push(p);w.addEffect(position.x,position.y,'✦');
 // Online effects are sent by the authoritative realm when the stack debit commits.
}
const oldResolve=W.resolvePunch;
W.resolvePunch=function(...a){const item=this.v25Bag?.[this.v25Selected];
 if(item&&DEF[item.key]?.weapon==='grenade'){
  if(this.onlineAuthoritative){if(this.v25ItemCooldown>performance.now())return false;
   if(!app.network.sendV7({type:'v25_use',action:'throw',slot:this.v25Selected,id:item.id,angle:this.hero.angle}))return false;
   this.v25ItemCooldown=performance.now()+650;return true;}
  const key=item.key;item.qty--;if(!item.qty){this.v25Bag[this.v25Selected]=null;}
  spawnThrown(this,key);persist(this);this.v25ItemCooldown=performance.now()+550;return true;
 }
 const ret=oldResolve.apply(this,a);
 if(item&&item.durability!==undefined&&ret!==false){
  if(this.onlineAuthoritative){app.network.sendV7({type:'v25_wear',slot:this.v25Selected,id:item.id});}
  else{item.durability=Math.max(0,item.durability-1);persist(this);}
 }
 return ret;
};
const oldMine=W.placeMineV22;
W.placeMineV22=function(){if(!this.v25Bag)initialize(this,false);
 const ax=this.hero.x+Math.cos(this.hero.angle)*75,ay=this.hero.y+Math.sin(this.hero.angle)*75;
 if(root.__ilmpireV26&&!root.__ilmpireV26.safeHere(ax,ay,40))return {ok:false,reason:'Cannot place mines on paths.'};
 const index=this.v25Bag.findIndex(t=>t?.key==='mine'&&t.qty>0);
 if(index<0)return {ok:false,reason:'Craft a pressure mine and keep it in your inventory.'};
 const a=this.hero.angle,x=Math.round(this.hero.x+Math.cos(a)*75),y=Math.round(this.hero.y+Math.sin(a)*75);
 if(this.onlineAuthoritative){if(this.v25Awaiting)return {ok:false,reason:'Waiting for server confirmation.'};
   const ok=app.network.sendV7({type:'v25_use',action:'mine',slot:index,id:this.v25Bag[index].id,x,y});
   if(!ok)return {ok:false,reason:'Mine relay offline.'};this.v25Awaiting=true;return {ok:true,pending:true};}
 const t=this.v25Bag[index];t.qty--;if(!t.qty)this.v25Bag[index]=null;
 this.v22Mines.push({id:'local-mine-'+Date.now(),owner:'offline',x,y,expiresAt:Date.now()+3600000});
 this.say('Pressure mine placed');persist(this);return {ok:true};
};
// A Minecraft-like 3x9 backpack plus 9 quick slots, native drag/drop and touch-accessible tap-to-move.
const selection={from:null,half:false},bar=document.querySelector('.weapon-bar');
if(bar){bar.replaceChildren();bar.classList.add('v25-bar');for(let i=0;i<9;i++){
 const b=document.createElement('button');b.type='button';b.className='v25-bar-slot';b.dataset.v25Hotbar=i;b.title='Quick slot '+(i+1);
 b.onclick=()=>{equip(app.world||app.offlineWorld,i);app.ui.update();};bar.append(b);
}}
function shortName(item){return item?DEF[item.key]?.name||item.key:'Empty';}
function tileHTML(item){if(!item)return '<span class="v25-empty">·</span>';
 const spec=DEF[item.key],dur=Number(item.durability),pct=spec.durability?Math.max(0,Math.min(100,dur/spec.durability*100)):null;
 return '<span class="v25-item-art" aria-hidden="true">'+spec.icon+'</span>'+
 (spec.stack?'<span class="v25-item-count">'+item.qty+'</span>':'')+
 (pct!==null?'<span class="v25-durability"><span style="width:'+pct+'%"></span></span>':'');}
function updateBar(){const w=app.world||app.offlineWorld;if(!w.v25Bag)return;for(let j=0;j<9;j++){
  const b=bar?.children[j];if(!b)break;const item=w.v25Bag[j];b.innerHTML=tileHTML(item)+'<span class="v25-hotkey">'+(j+1)+'</span>';
  b.classList.toggle('active',w.v25Selected===j);b.title='Slot '+(j+1)+' · '+shortName(item)+(item?.qty>1?' ×'+item.qty:'');
 }}
const oldShortcut=U.shortcut;
U.shortcut=function(code,event){const idx=/^Digit[1-9]$/.test(code)?Number(code.slice(-1))-1:-1;
 if(idx>=0&&!this.isModalOpen()&&!event?.repeat){equip(this.world,idx);this.update();return true;}
 return oldShortcut.call(this,code,event);
};
// Replace stale fixed-weapon shortcuts (including the former '7 = free axe').
root.addEventListener('keydown',e=>{
 if(!/^Digit[1-9]$/.test(e.code)||e.repeat||app.ui.isModalOpen()||!$('v22Menu')?.hidden)return;
 const i=Number(e.code.slice(-1))-1;equip(app.world||app.offlineWorld,i);app.ui.update();e.preventDefault();e.stopImmediatePropagation();
},true);
function swapAction(w,from,to,half=false){if(!w.v25Bag||!w.v25Bag[from])return;
 if(w.onlineAuthoritative){const ok=app.network.sendV7({type:'v25_move',from,to,half,revision:w.v25Rev});
  if(!ok)w.say('Inventory is not connected.');return;}
 if(moveInBag(w.v25Bag,from,to,half)){equip(w,w.v25Selected,false);persist(w);app.ui.renderFrontier();app.ui.update();}
}
function paintInventory(ui){const w=ui.world;const content=$('frontierContent');if(!w.v25Bag)initialize(w,true);content.replaceChildren();
 const root=document.createElement('section');root.className='v25-inventory';root.innerHTML='<div class="v25-inv-header"><div><strong>🎒 BACKPACK · 36 SLOTS</strong><p>Drag to move · drag onto same type to combine stacks · right click then click to split · tap two slots to swap</p></div><span id="v25InvStatus">Stack limit 99</span></div><h3>BACKPACK</h3><div class="v25-inv-grid" data-part="bag"></div><h3>HOTBAR · 1–9</h3><div class="v25-inv-grid" data-part="hotbar"></div><div class="v25-stats">Unique weapons do not stack. Grenades and mines stack up to 99 each. The hotbar is the bottom row of your inventory.</div>';
 content.append(root);
 const makeSlot=j=>{const t=w.v25Bag[j],b=document.createElement('button');b.type='button';b.className='v25-inv-slot'+(selection.from===j?' picked':'');b.dataset.slot=j;b.draggable=!!t;b.title='Slot '+(j+1)+' · '+shortName(t)+(t?' · '+(t.qty>1?'×'+t.qty:'Durability '+t.durability):'');
 b.setAttribute('aria-label',b.title);b.innerHTML=tileHTML(t);return b;};
 root.querySelector('[data-part="bag"]').replaceChildren(...Array.from({length:27},(_,j)=>makeSlot(j+9)));
 root.querySelector('[data-part="hotbar"]').replaceChildren(...Array.from({length:9},(_,j)=>makeSlot(j)));
 root.addEventListener('click',e=>{const t=e.target.closest('[data-slot]');if(!t)return;const to=Number(t.dataset.slot);
 if(selection.from===null){if(!w.v25Bag[to])return;selection.from=to;selection.half=false;ui.renderFrontier();}
 else{const from=selection.from,half=selection.half;selection.from=null;selection.half=false;if(from===to){ui.renderFrontier();return;}swapAction(w,from,to,half);ui.renderFrontier();}});
 root.addEventListener('contextmenu',e=>{const t=e.target.closest('[data-slot]');if(!t)return;e.preventDefault();const from=Number(t.dataset.slot);
 if(w.v25Bag[from]?.qty>1){selection.from=from;selection.half=true;ui.renderFrontier();w.say('Select another slot to place half the stack.',1.5);}});
 root.addEventListener('dragstart',e=>{const t=e.target.closest('[data-slot]');if(!t||!w.v25Bag[Number(t.dataset.slot)])return;
 const from=Number(t.dataset.slot);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','v25:'+from);selection.from=from;});
 root.addEventListener('dragover',e=>{if(e.target.closest('[data-slot]'))e.preventDefault();});
 root.addEventListener('drop',e=>{const t=e.target.closest('[data-slot]');if(!t)return;const s=e.dataTransfer.getData('text/plain');if(!/^v25:\d+$/.test(s))return;
 e.preventDefault();const from=Number(s.slice(4)),to=Number(t.dataset.slot);selection.from=null;selection.half=false;swapAction(w,from,to,false);});
 root.addEventListener('dragend',()=>{selection.from=null;});
}
const oldRender=U.renderFrontier;
U.renderFrontier=function(){if(this.frontierTab==='inventory'){paintInventory(this);return;}return oldRender.call(this);};
const oldUpdate=U.update;
U.update=function(...a){if(this.frontierTab==='inventory')this._f6lastUpdate=performance.now();const r=oldUpdate.apply(this,a);updateBar();
 return r;};
// The server owns online item counts; never allow the old loadout counters to auto-modify grenades.
const oldEnter=N.enterConnected;
N.enterConnected=function(...a){const was=this.connected,r=oldEnter.apply(this,a);if(!was){
 setTimeout(()=>{if(this.connected)this.sendV7({type:'v25_ready'});},500);
 }return r;};
const oldSocket=N.openSocket;
N.openSocket=async function(...a){const r=await oldSocket.apply(this,a),ws=this.ws;if(!ws?.addEventListener)return r;
 ws.addEventListener('message',e=>{if(ws!==this.ws||typeof e.data!=='string'||e.data.length>100000)return;
 let m;try{m=JSON.parse(e.data);}catch{return;}
 if(!/^v25_/.test(m?.type||''))return;
 const w=this.world;
 if(m.type==='v25_inventory'){
  const bag=validate(m.slots);if(!bag)return;
  w.v25Bag=bag;w.v25Rev=Number(m.revision)||0;w.v25Awaiting=false;
  if(m.resources&&typeof m.resources==='object')for(const [k,n]of Object.entries(m.resources))if(k in w.resources&&Number.isSafeInteger(n)&&n>=0)w.resources[k]=n;
  // Ensure legacy 'next grenade' powerups cannot bypass stack accounting.
  if(w.loadout){w.loadout.aquaBombs=0;w.loadout.lavaBombs=0;w.loadout.mines=0;}
  equip(w,w.v25Selected,false);persist(w);
  if(!$('frontierModal')?.hidden){this.ui?.renderFrontier?.();}
  app.ui?.update?.();
 }else if(m.type==='v25_used'){
  if(m.action==='throw'){spawnThrown(w,m.key);w.v25ItemCooldown=performance.now()+500;}
  else if(m.action==='mine')w.say('Pressure mine placed on the server.');
 }else if(m.type==='v25_error'){
  w.v25Awaiting=false;w.v25ItemCooldown=0;w.say('Inventory: '+String(m.error||'Rejected').slice(0,130),3);
  // Any optimistic reordering is replaced by the authoritative snapshot.
  this.sendV7({type:'v25_ready'});
 }
 });return r;};
// Testing surface: pure inventory semantics, no debug item grants or privileged effects in the game.
root.__ilmpireInventoryV25={defs:DEF,recipes:itemCraft,addToBag,moveInBag,validate,createBag,select:i=>{equip(app.world||app.offlineWorld,i);app.ui.update();},get slots(){return (app.world||app.offlineWorld).v25Bag;}};
updateBar();
})(globalThis);

</script>