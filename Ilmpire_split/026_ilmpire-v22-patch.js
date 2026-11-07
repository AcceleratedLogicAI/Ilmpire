<script>
/* ILMPIRE v22 FRONTIER PATCH.  Local gameplay enhancements + authenticated staging relay events.
   Online economy/combat beyond existing v7 actions is a staged prototype, not an audited competitive release. */
(function(root){
'use strict';
const I=root.Ilmpire, THREE=root.THREE, test=root.__ilmpireTest;
if(!I||!test)return;
const W=I.World.prototype, N=I.OnlineClient.prototype, R=I.Renderer.prototype, U=I.Interface.prototype;
const $=id=>document.getElementById(id), cl=(x,a,b)=>Math.max(a,Math.min(b,x)), distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const CONFIG={dayLengthMs:600000,nightAt:390000,crateEveryMs:300000,crateLifeMs:600000};
const NIGHT=()=>Date.now()%CONFIG.dayLengthMs>=CONFIG.nightAt;
const phase=()=>Date.now()%CONFIG.dayLengthMs;
const activeCamp=e=>Number((String(e.id).split('-')[1]||0))%4===0;
const idOf=o=>`${Math.floor(o.x/60)}:${Math.floor((o.z??o.y)/60)}`;
const safe=(v)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const world of [test.offlineWorld,test.onlineWorld]){
  world.v22Crates=[];world.v22Mines=[];world.v22RemoteShots=[];world.v22Falling=[];
  world.felledTrees=new Set();world.v22Cycle=0;
}
// One persistent browser identity. No second-window guest account is created.
N.prototypeAccountPatch=true;
const oldConnect=N.connect;
N.connect=async function(name){
  // Existing connect had a 220ms BroadcastChannel probe which silently generated a guest account.
  // Disable only the guest-selection probe while retaining the local saved private key.
  const existing=this.accountChannel;this.accountChannel=null;
  try{return await oldConnect.call(this,name);}finally{this.accountChannel=existing;}
};
// Restore/remove locally persisted world extras without changing existing format.
const save=N.saveAccount,prepare=N.prepareWorld;
N.prepareWorld=function(...args){prepare.apply(this,args);const w=this.world;
  w.v22Crates=[];w.v22Mines=[];w.v22RemoteShots=[];w.v22Falling=[];
  w.felledTrees=new Set();
  if(this.ownerId)try{const extra=JSON.parse(localStorage.getItem('ilmpire_v22:'+(this.room==='ilmpire-world-v15-scatters'?'':this.room+':')+this.ownerId)||'{}');
    for(const key of (extra.felled||[]).slice(-2000))if(/^[-\d]+:[-\d]+$/.test(key))w.felledTrees.add(key);
    for(const m of (extra.mines||[]).slice(-20))if(Number.isFinite(m.x)&&Number.isFinite(m.y))w.v22Mines.push(m);
  }catch{}
  buryNodes(w);
};
N.saveAccount=function(...args){const v=save.apply(this,args);
  if(this.ownerId&&!this.ephemeral)try{localStorage.setItem('ilmpire_v22:'+(this.room==='ilmpire-world-v15-scatters'?'':this.room+':')+this.ownerId,JSON.stringify({felled:[...this.world.felledTrees].slice(-2000),mines:this.world.v22Mines.filter(m=>m.owner===this.ownerId).slice(-20)}));}catch{}
  return v;
};
function buryNodes(w){
  if(!w?.nodes)return;
  const bs=[...(w.allBarracks?.()||[]),...(w.allConstructions?.()||[])];
  for(const n of w.nodes){
    const covered=bs.some(b=>Math.abs(n.x-b.x)<b.w/2+n.radius*.25&&Math.abs(n.y-b.y)<b.h/2+n.radius*.25);
    n.hiddenByBuilding=covered;
    if(covered){n.amount=0;n.regrow=1e7;}
  }
}
const buildCheck=W.checkBarracksPlacement;
W.checkBarracksPlacement=function(point){
  return buildCheck.call(this,point); // resource footprint rejection removed at source; retain terrain + player protections
};
const doBuild=W.tryBuildBarracks;
W.tryBuildBarracks=function(point){const result=doBuild.call(this,point);if(result.ok){buryNodes(this);I.Terrain?.sync?.(this);this.say('Barracks foundations cleared all resources underneath.');}return result;};
const oldCancel=W.cancelConstruction;
W.cancelConstruction=function(...a){const res=oldCancel.apply(this,a);if(res.ok){buryNodes(this);I.Terrain?.sync?.(this);}return res;};
// Shared daylight and camp-only spawning (7 districts / 14 enemies rather than everywhere).
const updateV6=W.updateV6;
W.updateV6=function(dt){
  this.initV6();
  const night=NIGHT(),online=!!this.onlineAuthoritative;
  if(online){
    // Never run a local enemy respawn/damage simulation against remote authoritative frames.
    // Missing or distant snapshots stay hidden, rather than blinking between local/server states.
    for(const e of this.enemies||[]){
      const fresh=(Date.now()-(e._serverEnemyFrame||0))<3500;
      e.alive=night&&activeCamp(e)&&fresh&&!!e._serverAlive;
      if(fresh)e.hp=e._serverHp;
      else e.hp=0;
    }
  }else{
    for(const e of this.enemies||[]){
      if(!night||!activeCamp(e)){e.alive=false;e._dayHidden=true;e.respawn=2;}
      else if(e._dayHidden){e.hp=e.maxHp;e.alive=true;e.respawn=0;e._dayHidden=false;}
    }
  }
  updateV6.call(this,dt);
  if(online)for(const e of this.enemies||[]){
    const fresh=(Date.now()-(e._serverEnemyFrame||0))<3500;
    e.alive=night&&activeCamp(e)&&fresh&&!!e._serverAlive;
    if(fresh)e.hp=e._serverHp;
  }
  else if(!night)for(const e of this.enemies||[])e.alive=false;
  buryNodes(this);
  this.hero.bowDraw=this._v22BowStart?cl((performance.now()-this._v22BowStart)/1200,0,1):0;
  this.hero.jumpHeight=Math.max(0,Number(this.hero.jumpHeight)||0);
  if(this.hero.jumpHeight>0||this._v22JumpVelocity>0){
    this._v22JumpVelocity=(this._v22JumpVelocity||0)-850*dt;
    this.hero.jumpHeight=Math.max(0,this.hero.jumpHeight+this._v22JumpVelocity*dt);
    if(this.hero.jumpHeight===0)this._v22JumpVelocity=0;
  }
  for(const fall of this.v22Falling||[])fall.age+=dt;
  this.v22Falling=(this.v22Falling||[]).filter(f=>f.age<1.4);
  for(const shot of this.v22RemoteShots||[]){shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;shot.life-=dt;}
  this.v22RemoteShots=(this.v22RemoteShots||[]).filter(s=>s.life>0);
  for(const m of this.v22Mines||[]){
    if(m.expiresAt&&m.expiresAt<Date.now()){m.expired=true;continue;}
    const targets=[...this.enemies.filter(e=>e.alive),...(this.onlineAuthoritative?(this.remotePlayers||[]).map(p=>({...p.hero,owner:p.id})).filter(x=>Number.isFinite(x.x)):[])];
    if(!this.onlineAuthoritative&&m.owner===(this.ownerId||'offline-hero')&&targets.some(e=>distance(e,m)<62)){
      m.expired=true;this.addEffect(m.x,m.y-35,'MINE!');
      if(!this.onlineAuthoritative){for(const e of this.enemies)if(e.alive&&distance(e,m)<135)this.hitEnemy(e,58,'mine');}
    }
  }
  this.v22Mines=this.v22Mines.filter(m=>!m.expired);
  // Offline crate scheduling uses the same 5-minute UTC epochs; online crate times come from the server.
  if(!this.onlineAuthoritative){
    const epoch=Math.floor(Date.now()/CONFIG.crateEveryMs);
    if(!this.v22Epoch)this.v22Epoch=epoch;
    if(epoch!==this.v22Epoch){this.v22Epoch=epoch;this.v22Crates.push(makeCrate(this,Date.now(),`offline-${epoch}`));this.say('A rare supply crate has landed! Check your map.',5);}
    this.v22Crates=this.v22Crates.filter(c=>c.expiresAt>Date.now()&&!c.opened);
  }
};
W.jumpV22=function(){if(this.hero.hp<=0||this.hero.jumpHeight>1)return false;this._v22JumpVelocity=350;this.hero.jumpHeight=1;return true;};
function makeCrate(w,at,id){const h=w.hero,a=(at%371)/371*Math.PI*2,r=cl(480+(at%680),480,1160);
  const x=cl(Math.round(h.x+Math.cos(a)*r),-I.CONFIG.worldLimit+300,I.CONFIG.worldLimit-300);
  const y=cl(Math.round(h.y+Math.sin(a)*r),-I.CONFIG.worldLimit+300,I.CONFIG.worldLimit-300);
  const safe=root.__ilmpireV26?.relocate(x,y,60,at)||{x,y};
  return {id,x:safe.x,y:safe.y,expiresAt:at+CONFIG.crateLifeMs};}
W.openCrateV22=function(c){if(!c||distance(this.hero,c)>130)return {ok:false,reason:'Move closer to the supply crate.'};
  if(this.onlineAuthoritative){sendV22({type:'v22_crate_open',id:c.id});return {ok:true};}
  if(c.opened)return {ok:false,reason:'Already claimed.'};c.opened=true;
  const loot={wood:45,stone:35,scrap:45,metal:26,quartz:12,relic:3};
  for(const[k,n]of Object.entries(loot))this.resources[k]=(this.resources[k]||0)+n;
  this.say('LEGENDARY SUPPLY CRATE: '+Object.keys(loot).join(', '),5);return {ok:true};
};
W.placeMineV22=function(){this.initV6();if((this.loadout.mines||0)<1)return {ok:false,reason:'Craft a mine at a crafting table first.'};
  if(!this.onlineAuthoritative)this.loadout.mines--;
  else if(this._v22MinePending)return {ok:false,reason:'Mine placement pending on server.'};
  else this._v22MinePending=true;
  const a=this.hero.angle,x=Math.round(this.hero.x+Math.cos(a)*75),y=Math.round(this.hero.y+Math.sin(a)*75);
  const mine={id:`mine-${Date.now()}-${Math.floor(Math.random()*10000)}`,owner:this.ownerId||'offline-hero',x,y,expiresAt:Date.now()+3600000};
  if(this.onlineAuthoritative)sendV22({type:'v22_mine_place',id:mine.id,x,y});
  else this.v22Mines.push(mine);
  this.say(this.onlineAuthoritative?'Placing mine… awaiting server':'Mine planted · slightly visible on the ground.');return {ok:true};
};
I.RECIPES.mine={name:'Pressure Mine',icon:'◉',description:'Craft one low-profile proximity mine; press P to place',cost:{scrap:8,metal:3},make:'mines'};
I.BUILDINGS.crafting_table={name:'Crafting Table',icon:'▦',description:'Build within reach to unlock the 3×3 crafting grid',cost:{wood:8,stone:4},color:'#b69b6a'};
const craft=W.craftV6;
W.craftV6=function(id){
  if(!this.structures.some(s=>s.type==='crafting_table'&&distance(s,this.hero)<270))return {ok:false,reason:'Build a Crafting Table and stand near it to craft.'};
  return craft.call(this,id);
};
// Harvest real procedural trees from the same terrain grid used for collision and 3D drawing.
W.chopTreeV22=function(){
  if(this.hero.weapon!=='axe')return false;
  I.Terrain?.sync?.(this);
  const a=this.hero.angle, x=this.hero.x+Math.cos(a)*95,y=this.hero.y+Math.sin(a)*95;
  let chosen=null,best=1e6;
  for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){
    const bx=Math.floor(x/60)+k,bz=Math.floor(y/60)+j;
    const o=I.Terrain?.flora?.(bx,bz);if(!o)continue;
    const tree=['oak','pine','cactus','spire','boulder'].includes(o.type);
    const d=distance(this.hero,{x:o.x,y:o.z});
    if(tree&&d<165&&d<best){best=d;chosen={o,bx,bz};}
  }
  if(!chosen)return false;
  const key=`${chosen.bx}:${chosen.bz}`;
  this.felledTrees.add(key);
  const {o}=chosen;
  this.v22Falling.push({x:o.x,y:o.z,age:0,type:o.type,height:o.type==='pine'?160:115});
  this.resources[o.type==='boulder'||o.type==='spire'?'stone':'wood']+=o.type==='boulder'?12:15;
  this.addEffect(o.x,o.z-50,'TREE FALLING +15');
  I.Terrain.state.floraCache?.delete?.(chosen.bx*100003+chosen.bz);
  I.Terrain.state.dirty?.push({x0:o.x-725,x1:o.x+725,z0:o.z-725,z1:o.z+725});
  if(this.onlineAuthoritative)sendV22({type:'v22_tree_felled',key});
  return true;
};
const resolve=W.resolvePunch;
W.resolvePunch=function(...args){
  const before=this.projectiles?.length||0;
  const ret=resolve.apply(this,args);
  const h=this.hero;
  if(h.weapon==='axe')this.chopTreeV22();
  if(['axe','hammer','sword'].includes(h.weapon))for(const st of this.structures||[]){
    if(distance(st,h)>145)continue;const angle=Math.atan2(st.y-h.y,st.x-h.x);if(Math.cos(angle-h.angle)<.35)continue;
    st.hp=Math.max(0,(st.hp||200)-(h.weapon==='axe'?32:22));
    this.addEffect(st.x,st.y-40,'-'+(h.weapon==='axe'?32:22));
  }
  this.structures=this.structures?.filter(st=>st.hp>0)||[];
  const charge=Number(this._v22LastBowCharge)||0;
  if(h.weapon==='bow'&&this.projectiles?.length>before){
    const p=this.projectiles[this.projectiles.length-1];
    const factor=0.5+1.1*cl(charge,0,1);
    p.damage=Math.round(p.damage*factor);p.vx*=.55+.85*charge;p.vy*=.55+.85*charge;
    p.range*=.6+.7*charge;this._v22LastBowCharge=0;
  }
  const spawned=this.projectiles?.slice(before)||[];
  if(this.onlineAuthoritative){
    for(const p of spawned)sendV22({type:'v22_effect',kind:p.kind,x:p.x,y:p.y,vx:p.vx,vy:p.vy,color:p.color,id:String(p.id)});
    if(['sword','axe','hammer'].includes(h.weapon))for(const other of this.remotePlayers||[]){
      if(!other.hero||distance(h,other.hero)>145)continue;
      const a=Math.atan2(other.hero.y-h.y,other.hero.x-h.x);
      if(Math.cos(a-h.angle)>.55)sendV22({type:'v22_pvp_shot',target:other.id,weapon:h.weapon});
    }
  }
  return ret;
};
const baseUpdate=W.updateV6;
// Shoot remote players using visible projectiles and server-validated damage (client predicts impact only).
W.updateV6=function(dt){const result=baseUpdate.call(this,dt);
  if(this.onlineAuthoritative){
    for(const bolt of this.v11Bolts||[])if(!bolt._v22Sent){bolt._v22Sent=true;
      const dx=bolt.toX-bolt.x,dy=bolt.toY-bolt.y;sendV22({type:'v22_effect',kind:'bolt',x:bolt.x,y:bolt.y,vx:dx*5,vy:dy*5,color:bolt.color||'#ffe9b2'});}
    for(const p of this.projectiles||[]){
      const other=(this.remotePlayers||[]).find(u=>u.hero&&distance(u.hero,p)<55+(p.radius||0));
      if(other&&!p._pvpSent){p._pvpSent=true;p.expired=true;sendV22({type:'v22_pvp_shot',target:other.id,weapon:p.kind});}
    }
    this.projectiles=this.projectiles.filter(p=>!p.expired);
  }
  return result;
};
// Bow draws on press and releases a scaled projectile. Space jumps for non-bow weapons.
const controls=test.controls;
const pressBow=()=>{const w=test.world;if(w?.hero.weapon!=='bow')return false;w._v22BowStart=performance.now();w.hero.bowDraw=0;return true;};
const releaseBow=()=>{const w=test.world;if(!w?._v22BowStart)return false;w._v22LastBowCharge=cl((performance.now()-w._v22BowStart)/1200,0,1);w._v22BowStart=0;w.hero.bowDraw=0;controls.punch();return true;};
window.addEventListener('keydown',e=>{if(controls.canAct()&&e.code==='Space'&&!e.repeat){
    if(test.ui.isModalOpen())return;e.preventDefault();e.stopImmediatePropagation();
    if(!pressBow())test.world.jumpV22();
  }},true);
window.addEventListener('keyup',e=>{if(e.code==='Space'){if(releaseBow())e.stopImmediatePropagation();}},true);
$('game').addEventListener('pointerdown',e=>{if(e.button===0&&e.pointerType==='mouse'&&test.world.hero.weapon==='bow'&&controls.canAct()&&!test.ui.isModalOpen()){
    e.preventDefault();e.stopImmediatePropagation();controls.aim(e);pressBow();
  }},true);
window.addEventListener('pointerup',e=>{if(e.button===0)releaseBow();},true);
$('punch')?.addEventListener('pointerdown',e=>{if(test.world.hero.weapon==='bow'&&controls.canAct()){e.preventDefault();e.stopImmediatePropagation();pressBow();}},true);
$('punch')?.addEventListener('pointerup',()=>{releaseBow();},true);
window.addEventListener('blur',()=>{test.world._v22BowStart=0;});
// Authoritative crate, mine, PvP and signed account deletion events through the staging relay.
const sendV22=msg=>{const n=test.network;return !!(n?.connected&&n.sendV7?.(msg));};
const oldSocket=N.openSocket;
N.openSocket=async function(...args){await oldSocket.apply(this,args);const ws=this.ws;if(!ws?.addEventListener)return;
  ws.addEventListener('message',evt=>{if(this.ws!==ws||typeof evt.data!=='string')return;
    let m;try{m=JSON.parse(evt.data)}catch{return;}
    const w=this.world;if(!m?.type?.startsWith('v22_'))return;
    if(m.type==='v22_world'){
      w.v22Crates=Array.isArray(m.crates)?m.crates:[];
      w.v22Mines=Array.isArray(m.mines)?m.mines:[];
      if(Array.isArray(m.felled)){w.felledTrees=new Set(m.felled.slice(-2000));I.Terrain.state.floraCache?.clear?.();I.Terrain.state.dirty?.push({all:true});}
    }else if(m.type==='v22_crates'){w.v22Crates=Array.isArray(m.crates)?m.crates:[];}
    else if(m.type==='v22_crate_opened'){
      w.v22Crates=w.v22Crates.filter(c=>c.id!==m.id);
      if(m.owner===this.ownerId&&m.loot){for(const[k,v]of Object.entries(m.loot))if(k in w.resources&&Number.isInteger(v))w.resources[k]+=v;
        w.say('SUPPLY CRATE OPENED · rare resources acquired!',5);this.broadcastV7Personal(true);}
    }else if(m.type==='v22_mines'){
      w.v22Mines=Array.isArray(m.mines)?m.mines:[];
      if(w._v22MinePending){w._v22MinePending=false;w.loadout.mines=Math.max(0,(w.loadout.mines||1)-1);this.broadcastV7Personal(true);}
    }
    else if(m.type==='v22_felled'){
      if(typeof m.key==='string'){w.felledTrees.add(m.key);I.Terrain.state.floraCache?.clear?.();I.Terrain.state.dirty?.push({all:true});}
    }else if(m.type==='v22_effect'){
      if(m.owner===this.ownerId)return;
      w.v22RemoteShots.push({x:m.x,y:m.y,vx:m.vx||0,vy:m.vy||0,color:m.color||'#ffdaa0',life:cl((m.range||700)/(Math.hypot(m.vx||0,m.vy||0)||1000),.12,1.3)});
    }else if(m.type==='v22_pvp_hit'){
      if(m.target===this.ownerId){w.takeDamageV6(m.damage);this.broadcastV7Personal(true);w.say(`Hit by ${m.attackerName||'a hostile player'} (-${m.damage} HP)`,2);}
      else if(m.attacker===this.ownerId)w.addEffect(w.hero.x,w.hero.y-50,'PvP HIT');
    }else if(m.type==='v22_hostility_ok')w.say('Hostility declared. PvP is now enabled against that player.');
    else if(m.type==='v22_account_deleted'){
      if(m.owner!==this.ownerId)return;
      for(const k of Object.keys(localStorage))if(k.includes(this.ownerId)||k==='ilmpire_relay_account_v2')localStorage.removeItem(k);
      this.disconnect('Account deleted from staging. Create a new account to play again.');this.token='';this.ownerId='';w.say('Account deleted from the staging realm.');
    }else if(m.type==='v22_account_revoked') {
      const id=this.ownerId;this.disconnect('This account expired after inactivity or was deleted. Create a new account.');
      for(const k of Object.keys(localStorage))if(k.includes(id)||k==='ilmpire_relay_account_v2')localStorage.removeItem(k);
      this.token='';this.ownerId='';
    }else if(m.type==='v22_hostility_notice')w.say('PvP alert: '+String(m.name||'A player')+' declared hostility against you.',6);
    else if(m.type==='v22_error'){w._v22MinePending=false;w.say('Server: '+String(m.message).slice(0,110));}
  });
};
const ready=N.enterConnected;
N.enterConnected=function(...args){const was=this.connected;const result=ready.apply(this,args);if(!was){setTimeout(()=>{if(this.connected)sendV22({type:'v22_ready'});},250);}return result;};
// Add six-way menu, compact HUD and coherent crafting table UI.
const stage=$('stage'),menuButton=document.createElement('button');menuButton.id='v22MenuButton';menuButton.type='button';menuButton.className='glass quick-button';menuButton.innerHTML='☰ <b>GAME MENU</b> <kbd>ESC</kbd>';
const quick=document.querySelector('.quick-actions');const menu=document.createElement('section');menu.id='v22Menu';menu.className='overlay';menu.hidden=true;
menu.innerHTML=`<div class="modal-card frontier-modal-card glass" role="dialog" aria-label="Game menu" style="width:min(700px,95vw)"><div class="modal-head"><div><p class="eyebrow">ILMPIRE · FRONTIER</p><h1>Game Menu</h1></div><button class="close" id="v22MenuClose">✕</button></div><p class="modal-copy">Build barracks, manage troops, craft with a 3×3 table, and coordinate PvP from one menu.</p><div id="v22MenuItems" class="v22-menu-grid"></div><div class="divider"></div><p class="tiny">WASD move · Space jump (hold Space or click with bow to draw) · Click attack · E interact · P plant mine · 7 equip axe · M map</p></div>`;
stage.append(menu);const menuItems=$('v22MenuItems');
for(const id of ['openMap','openBarracks','openSocial','frontierBuild','frontierCraft','frontierQuests','frontierInventory','openOnline','openSettings']){
  const el=$(id);if(el){el.classList.remove('quick-button');el.classList.add('v22-menu-entry');menuItems.append(el);}
}
quick.replaceChildren(menuButton);
const originalCanAct=controls.canAct;controls.canAct=()=>menu.hidden&&originalCanAct();
menuButton.onclick=()=>{menu.hidden=!menu.hidden;controls.stop();};
window.addEventListener('keydown',e=>{if(e.code==='Escape'&&menu.hidden&&!test.ui.isModalOpen()&&!e.repeat){menu.hidden=false;controls.stop();e.stopImmediatePropagation();}},true);
$('v22MenuClose').onclick=()=>{menu.hidden=true;};
menu.addEventListener('click',e=>{if(e.target===menu)menu.hidden=true;else if(e.target.closest('.v22-menu-entry'))menu.hidden=true;});
window.addEventListener('keydown',e=>{if(e.code==='Escape'&&!menu.hidden){e.preventDefault();e.stopImmediatePropagation();menu.hidden=true;}else if(e.code==='KeyM'&&!menu.hidden)menu.hidden=true;},true);
const weaponBar=document.querySelector('.weapon-bar');const axe=document.createElement('button');axe.dataset.f6Weapon='axe';axe.title='7 — Forester Axe';axe.innerHTML='🪓<small>7 AXE</small>';weaponBar?.insertBefore(axe,weaponBar.querySelector('.utility'));
axe.addEventListener('click',()=>{const w=test.world;w.hero.weapon='axe';w.say('Equipped Forester Axe · chop trees to get wood.');test.ui.update();});
window.addEventListener('keydown',e=>{if(e.code==='Digit7'&&!test.ui.isModalOpen()&&menu.hidden){test.world.hero.weapon='axe';test.world.say('Equipped Forester Axe');}},true);
// HUD buttons on touch include an explicit jump button.
const touch=document.querySelector('.touch-controls');const jumpButton=document.createElement('button');jumpButton.type='button';jumpButton.textContent='JUMP';jumpButton.className='punch-button';jumpButton.style.cssText='width:58px;height:58px;background:#9ed4c7;box-shadow:0 5px 0 #3b6e60';touch?.append(jumpButton);jumpButton.addEventListener('pointerdown',e=>{e.preventDefault();test.world.jumpV22();});
// V24: icon inventory and accessible, tactile 3×3 drag-and-drop crafting. No select/dropdown fields.
const materialIcons={
  wood:'🪵',stone:'🪨',scrap:'⚙️',metal:'🔩',aquite:'💧',lavite:'🔥',solargold:'☀️',cryo:'❄️',herbs:'🌿',quartz:'💎',obsidian:'⬟',relic:'✨'
};
const craftResourceOrder=['wood','stone','scrap','metal','aquite','lavite','solargold','cryo','herbs','quartz','obsidian','relic'];
const craftState={slots:Array(9).fill(null),picked:null,drag:null,touch:null};
const renderFrontier=U.renderFrontier;
U.renderFrontier=function(){
  renderFrontier.call(this);
  if(this.frontierTab!=='craft')return;
  const panel=$('frontierContent'),w=this.world;
  const near=w.structures.some(s=>s.type==='crafting_table'&&distance(s,w.hero)<270);
  // The old word-heavy recipe list is now an icon recipe book.
  panel.querySelectorAll('.f6-item').forEach(node=>node.remove());
  const box=document.createElement('section');box.className='v24-crafting';
  box.setAttribute('aria-label','Crafting table and inventory');
  box.innerHTML=`<div class="v24-craft-heading"><div><h2>⚒ CRAFTING TABLE</h2><p>${near?'✓ Table in range':'Build a crafting table and stand near it to craft.'}</p></div><span class="v24-craft-tip">Drag icons into the grid · Tap to place</span></div>
   <div class="v24-craft-layout">
    <section class="v24-resource-side" aria-label="Materials inventory"><h3>BACKPACK <span aria-hidden="true">▦</span></h3><div class="v24-resource-tray"></div><div class="v24-drop-return" tabindex="0" role="button" aria-label="Drag an ingredient here to return it to the backpack">↶ <span>Return ingredient</span></div></section>
    <section class="v24-craft-side" aria-label="Three by three crafting grid"><h3>CRAFTING GRID</h3><div class="v24-craft-table"><div class="v24-grid" role="group" aria-label="Three by three crafting slots"></div><span class="v24-arrow" aria-hidden="true">➜</span><div class="v24-result-pane"><div class="v24-result-icon" aria-label="Crafting result">?</div><button class="v24-make" type="button" disabled>CRAFT</button></div></div><p class="v24-result-detail" aria-live="polite">Add materials or choose a recipe below.</p><button class="v24-clear" type="button">Clear grid ↺</button></section>
   </div><div class="v24-recipe-header"><h3>RECIPE BOOK</h3><span>Tap an icon to fill the grid</span></div><div class="v24-recipe-book" aria-label="Recipes"></div>`;
  panel.prepend(box);
  const tray=box.querySelector('.v24-resource-tray'),grid=box.querySelector('.v24-grid'),book=box.querySelector('.v24-recipe-book');
  const resultIcon=box.querySelector('.v24-result-icon'),resultDetail=box.querySelector('.v24-result-detail'),craftButton=box.querySelector('.v24-make');
  const allRecipes=I.RECIPES;
  const stock=(k)=>w.debugUnlimitedMaterials?Infinity:Math.max(0,Number(w.resources[k])||0);
  const named=(k)=>k==='solargold'?'Solar Gold':k.charAt(0).toUpperCase()+k.slice(1);
  const icon=(k)=>materialIcons[k]||'◆';
  let matched=null;
  function checkRecipe(){
    const present=craftState.slots.filter(Boolean),unique=new Set(present);
    if(present.length!==unique.size)return null;
    return Object.entries(allRecipes).find(([,recipe])=>{
      const keys=Object.keys(recipe.cost);
      return keys.length===present.length&&keys.every(k=>unique.has(k));
    })||null;
  }
  function status(){
    matched=checkRecipe();
    const r=matched?.[1];
    const canCraft=!!r&&near&&w.canAfford(r.cost)&&(!['boots','armor','charm','banner'].includes(r.make)||!w.loadout[r.make]);
    resultIcon.textContent=r?(r.icon||'◆'):'?';
    resultIcon.classList.toggle('ready',!!canCraft);
    resultIcon.title=r?r.name:'Place material stacks';
    const required=r?Object.entries(r.cost).map(([k,n])=>`<span class="v24-cost-icon" title="${named(k)}: ${n}" aria-label="${n} ${named(k)}">${icon(k)}<b>${n}</b></span>`).join(''):'';
    resultDetail.replaceChildren();
    if(r){const name=document.createElement('strong');name.textContent=r.name;resultDetail.append(name);
      const pill=document.createElement('span');pill.className='v24-costs';pill.innerHTML=required;resultDetail.append(pill);
      if(!w.canAfford(r.cost)){const msg=document.createElement('small');msg.textContent='Not enough materials in backpack';resultDetail.append(msg);}}
    else resultDetail.textContent='Match a recipe with the icon stacks.';
    craftButton.disabled=!canCraft;
    box.querySelectorAll('.v24-recipe').forEach(b=>b.classList.toggle('matched',!!matched&&b.dataset.recipe===matched[0]));
  }
  function makeTile(k,slot=-1){
    const button=document.createElement('button');button.type='button';button.className=slot>=0?'v24-slot':'v24-material';
    const n=slot>=0?slot+1:null;
    if(slot>=0){button.dataset.slot=slot;button.setAttribute('aria-label',`Crafting slot ${n}: ${k?named(k):'empty'}`);}
    else {button.dataset.material=k;button.setAttribute('aria-label',`${named(k)}, ${stock(k)===Infinity?'unlimited':stock(k)} owned`);}
    button.title=k?(slot>=0?`${named(k)} · drag to another slot, tap to remove`:`${named(k)} · drag to grid or tap to select`):`Empty slot ${n} · drop an ingredient here`;
    if(k){button.dataset.kind=k;button.draggable=true;
      const graphic=document.createElement('span');graphic.className='v24-material-icon';graphic.textContent=icon(k);graphic.setAttribute('aria-hidden','true');button.append(graphic);
      if(slot<0){const amt=document.createElement('span');amt.className='v24-stack-count';amt.textContent=stock(k)===Infinity?'∞':String(stock(k));button.append(amt);if(stock(k)===0)button.classList.add('empty-stock');}
      else {button.classList.add('filled');}
    }else {button.classList.add('empty');const mark=document.createElement('span');mark.className='v24-empty-mark';mark.textContent='+';mark.setAttribute('aria-hidden','true');button.append(mark);}
    if(slot<0&&craftState.picked===k)button.classList.add('picked');
    return button;
  }
  function repaint(){
    tray.replaceChildren(...craftResourceOrder.map(k=>makeTile(k)));
    grid.replaceChildren(...craftState.slots.map((k,i)=>makeTile(k,i)));
    status();
  }
  function place(kind,index,sourceIndex=-1){
    if(!Number.isInteger(index)||index<0||index>=9)return;
    if(!kind&&sourceIndex<0){craftState.slots[index]=null;craftState.picked=null;repaint();return;}
    if(sourceIndex>=0){const hold=craftState.slots[index];craftState.slots[index]=craftState.slots[sourceIndex];craftState.slots[sourceIndex]=hold;}
    else craftState.slots[index]=kind;
    craftState.picked=null;repaint();
  }
  tray.addEventListener('click',e=>{const el=e.target.closest('[data-material]');if(!el)return;
    craftState.picked=craftState.picked===el.dataset.material?null:el.dataset.material;repaint();});
  grid.addEventListener('click',e=>{const slot=e.target.closest('[data-slot]');if(!slot)return;
    const i=Number(slot.dataset.slot);place(craftState.picked,i);});
  grid.addEventListener('contextmenu',e=>{const s=e.target.closest('[data-slot]');if(!s)return;e.preventDefault();place(null,Number(s.dataset.slot));});
  function decodeDrag(e){
    if(craftState.drag)return craftState.drag;
    try{const d=JSON.parse(e.dataTransfer.getData('text/plain'));return d&&craftResourceOrder.includes(d.kind)?d:null;}catch{return null;}
  }
  box.addEventListener('dragstart',e=>{
    const tile=e.target.closest('[data-kind]');if(!tile)return;
    const sourceIndex=tile.dataset.slot===undefined?-1:Number(tile.dataset.slot);
    craftState.drag={kind:tile.dataset.kind,from:sourceIndex};
    e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',JSON.stringify(craftState.drag));tile.classList.add('dragging');
  });
  box.addEventListener('dragover',e=>{
    const dest=e.target.closest('[data-slot],.v24-drop-return');if(!dest)return;
    e.preventDefault();e.dataTransfer.dropEffect='move';
  });
  box.addEventListener('drop',e=>{
    const dest=e.target.closest('[data-slot],.v24-drop-return'),d=decodeDrag(e);
    if(!dest||!d)return;e.preventDefault();
    if(dest.classList.contains('v24-drop-return')){if(d.from>=0)place(null,d.from);}
    else place(d.kind,Number(dest.dataset.slot),d.from);
    craftState.drag=null;
  });
  box.addEventListener('dragend',()=>{craftState.drag=null;box.querySelectorAll('.dragging').forEach(x=>x.classList.remove('dragging'));});
  // Native HTML5 drag-and-drop covers mouse; touch screens additionally support moving the icon.
  box.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse')return;const tile=e.target.closest('[data-kind]');if(!tile)return;
    craftState.touch={kind:tile.dataset.kind,from:tile.dataset.slot===undefined?-1:Number(tile.dataset.slot),x:e.clientX,y:e.clientY,active:false,ghost:null};
  });
  const moveTouch=e=>{const d=craftState.touch;if(!d)return;
    if(!d.active&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>12){d.active=true;d.ghost=document.createElement('span');d.ghost.className='v24-ghost';d.ghost.textContent=icon(d.kind);document.body.append(d.ghost);}
    if(d.ghost){d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';e.preventDefault();}
  };
  const endTouch=e=>{const d=craftState.touch;if(!d)return;
    craftState.touch=null;if(d.ghost)d.ghost.remove();if(!d.active)return;
    const point=document.elementFromPoint(e.clientX,e.clientY),drop=point?.closest('[data-slot],.v24-drop-return');
    if(drop?.dataset.slot!==undefined)place(d.kind,Number(drop.dataset.slot),d.from);
    else if(drop?.classList.contains('v24-drop-return')&&d.from>=0)place(null,d.from);
    // Stop the subsequent synthetic click from modifying a second slot after a touch drop.
    box.addEventListener('click',event=>event.stopImmediatePropagation(),{capture:true,once:true});
  };
  // Listeners are tied to the panel lifetime: avoid leaking global listeners every modal refresh.
  box.addEventListener('pointermove',moveTouch,{passive:false});
  box.addEventListener('pointerup',endTouch);
  box.addEventListener('pointercancel',()=>{craftState.touch?.ghost?.remove();craftState.touch=null;});
  for(const [id,r] of Object.entries(allRecipes)){
    const button=document.createElement('button');button.type='button';button.className='v24-recipe';button.dataset.recipe=id;
    button.title=`${r.name} · ${Object.entries(r.cost).map(([k,n])=>`${n} ${named(k)}`).join(', ')}`;
    button.setAttribute('aria-label',`Show recipe for ${r.name}`);
    const image=document.createElement('span');image.textContent=r.icon||'◆';image.className='v24-recipe-icon';button.append(image);
    const count=document.createElement('span');count.className='v24-recipe-ingredients';count.textContent=Object.keys(r.cost).length+'◆';button.append(count);
    button.onclick=()=>{craftState.slots.fill(null);Object.keys(r.cost).forEach((k,j)=>{craftState.slots[j]=k;});repaint();};
    book.append(button);
  }
  box.querySelector('.v24-clear').onclick=()=>{craftState.slots.fill(null);craftState.picked=null;repaint();};
  box.querySelector('.v24-drop-return').addEventListener('click',()=>{craftState.picked=null;repaint();});
  craftButton.onclick=()=>{
    const chosen=checkRecipe();if(!chosen)return;
    const result=w.craftV6(chosen[0]);
    if(!result.ok){w.say(result.reason);repaint();return;}
    // The grid is only a recipe pattern: resources are spent atomically by craftV6.
    craftState.slots.fill(null);craftState.picked=null;
    this.renderFrontier();this.update();
  };
  repaint();
};
// Make crafted item recipes reachable through table without consuming a slot per individual unit:
// choose material type in grid, recipe card handles resource counts.
const oldUiUpdate=U.update;
U.update=function(...args){const v=oldUiUpdate.apply(this,args);const h=this.world.hero;
  const time=$('v22Time');if(time){const remaining=NIGHT()?CONFIG.dayLengthMs-phase():CONFIG.nightAt-phase();
    time.textContent=(NIGHT()?'☾ NIGHT · RAID CAMPS ACTIVE':'☀ DAY · CAMPS QUIET')+' · '+Math.ceil(remaining/1000)+'s';}
  if(this.world.hero.weapon==='axe')axe.classList.add('active');else axe.classList.remove('active');
  const bx=$('v22CrateHUD');if(bx){const crates=this.world.v22Crates||[];
    bx.textContent=crates.length?`📦 ${crates.length} SUPPLY CRATE${crates.length===1?'':'S'} · E TO OPEN`:`📦 NEXT DROP IN ${Math.ceil((CONFIG.crateEveryMs-Date.now()%CONFIG.crateEveryMs)/1000)}s`;
  }
  return v;
};
const htime=document.createElement('div');htime.id='v22Time';htime.className='glass';htime.style.cssText='position:absolute;top:125px;left:16px;padding:6px 9px;font:800 10px system-ui;border-radius:8px;pointer-events:none;z-index:5';stage.append(htime);
const cratehud=document.createElement('div');cratehud.id='v22CrateHUD';cratehud.className='glass';cratehud.style.cssText='position:absolute;left:16px;bottom:64px;padding:6px 9px;font:800 10px system-ui;border-radius:8px;pointer-events:none;z-index:5';stage.append(cratehud);
window.addEventListener('keydown',e=>{if(e.repeat||test.ui.isModalOpen()||!menu.hidden)return;
 if(e.code==='KeyE'){const w=test.world,c=(w.v22Crates||[]).find(c=>distance(c,w.hero)<135);
  if(c){w.openCrateV22(c);e.preventDefault();} }
 if(e.code==='KeyP'){const r=test.world.placeMineV22();if(!r.ok)test.world.say(r.reason);e.preventDefault();}
},true);
// Nearby map legend with highlighted crystals, crates and rare nodes, mouse hover labels.
const map=$('mapCanvas'),frame=map?.parentElement;
const tooltip=document.createElement('div');tooltip.id='v22MapTip';tooltip.className='glass';tooltip.style.cssText='position:absolute;z-index:6;pointer-events:none;padding:6px 10px;border-radius:7px;font-size:11px;max-width:220px';tooltip.hidden=true;
if(frame){frame.style.position='relative';frame.append(tooltip);}
map?.addEventListener('mousemove',e=>{root.__ilmpireMapV27?.hover(e);});
map?.addEventListener('mouseleave',()=>{tooltip.hidden=true;});
const mapDraw=I.WorldMap.prototype.draw;
I.WorldMap.prototype.draw=function(...a){const ret=mapDraw.apply(this,a),t=this.transform,c=this.ctx;if(!t)return ret;
  const x=v=>t.ox+(v-t.minX)*t.scale,y=v=>t.oy+(v-t.minY)*t.scale;
  const visible=(px,py)=>px>=-14&&py>=-14&&px<=t.width+14&&py<=t.height+14;
  if(this.layers?.objectives!==false)for(const region of I.REGIONS){const px=x(region.x),py=y(region.y);if(!visible(px,py))continue;
    c.save();c.translate(px,py);c.fillStyle='#d3f7aa';c.strokeStyle='#203e2e';c.lineWidth=2;
    c.beginPath();c.moveTo(0,-8);c.lineTo(6,0);c.lineTo(0,8);c.lineTo(-6,0);c.closePath();c.fill();c.stroke();
    c.fillStyle='#477761';c.fillRect(-1,-4,2,7);c.restore();
  }
  if(this.layers?.resources!==false)for(const n of this.world.nodes){
    if(n.hiddenByBuilding||!['aquite','lavite','solargold','cryo','relic','quartz'].includes(n.type))continue;
    const px=x(n.x),py=y(n.y);if(!visible(px,py))continue;
    const color=I.RARE_RESOURCE_INFO[n.type]?.color||'#e3d1fa';
    c.save();c.translate(px,py);c.strokeStyle='#182f29';c.lineWidth=1.6;c.fillStyle=color;
    c.beginPath();c.moveTo(0,-5.5);c.lineTo(4.8,0);c.lineTo(0,5.5);c.lineTo(-4.8,0);c.closePath();c.fill();c.stroke();c.restore();
  }
  if(this.layers?.crates!==false)for(const crate of this.world.v22Crates||[]){const px=x(crate.x),py=y(crate.y);if(!visible(px,py))continue;
    c.save();c.translate(px,py);c.lineWidth=2;c.fillStyle='#edbb57';c.strokeStyle='#55391d';c.fillRect(-7,-5,14,11);c.strokeRect(-7,-5,14,11);c.fillStyle='#ffefa5';c.fillRect(-1,-5,2,11);c.fillRect(-7,-1,14,2);c.restore();
  }
  return ret;
};
// Simple, performant 3D world props for shared crates/mines/projectiles/falling trees.
const draw=R.draw;
R.draw=function(...a){
  const w=this.world,night=NIGHT();
  const frac=phase()/CONFIG.dayLengthMs;
  this.sun.intensity=night?.28:1.4+Math.sin(Math.PI*cl(frac/(CONFIG.nightAt/CONFIG.dayLengthMs),0,1))*0.55;
  this.fill.intensity=night?.75:.46;
  this.sky.material.uniforms.top.value.set(night?'#111d48':'#5d9cd6');
  this.sky.material.uniforms.mid.value.set(night?'#263957':'#a9cfe0');
  this.scene.fog.color.set(night?'#394c66':'#b9cfcc');
  if(!this.v22Group){this.v22Group=new THREE.Group();this.scene.add(this.v22Group);this.v22Objects=new Map();}
  const targets=[],hx=w.hero.x,hz=w.hero.y,near=(x,z)=>Math.abs(x-hx)<2900&&Math.abs(z-hz)<2900;
  for(const crate of (w.v22Crates||[]).filter(t=>near(t.x,t.y)))targets.push({key:'crate:'+crate.id,x:crate.x,z:crate.y,h:35,color:'#f6d48b',sx:76,sy:58,sz:76,kind:'crate'});
  for(const mine of (w.v22Mines||[]).filter(t=>near(t.x,t.y)))targets.push({key:'mine:'+mine.id,x:mine.x,z:mine.y,h:6,color:'#53665b',sx:36,sy:12,sz:36,kind:'mine'});
  for(const shot of (w.v22RemoteShots||[]).filter(t=>near(t.x,t.y)))targets.push({key:'shot:'+((shot._id ||=Math.random().toString(36).slice(2))),x:shot.x,z:shot.y,h:75,color:shot.color,sx:10,sy:10,sz:38,kind:'shot'});
  for(const f of (w.v22Falling||[]).filter(t=>near(t.x,t.y)))targets.push({key:'fall:'+((f._id ||=Math.random().toString(36).slice(2))),x:f.x,z:f.y,h:f.height/2,color:'#846440',sx:22,sy:f.height,sz:22,kind:'fall',angle:cl(f.age/1.2,0,1)*Math.PI*.52});
  const present=new Set();
  for(const t of targets){present.add(t.key);let m=this.v22Objects.get(t.key);
    if(!m){this.v27SharedBox||=new THREE.BoxGeometry(1,1,1);this.v27SharedMaterials||=new Map();const key=t.kind+':'+t.color;let material=this.v27SharedMaterials.get(key);if(!material){material=new THREE.MeshStandardMaterial({color:t.color,roughness:.65,emissive:t.kind==='crate'?'#9c7820':'#000000',emissiveIntensity:t.kind==='crate'?.25:0});this.v27SharedMaterials.set(key,material);}m=new THREE.Mesh(this.v27SharedBox,material);this.v22Objects.set(t.key,m);this.v22Group.add(m);m.castShadow=true;}
    const ground=this.groundHeight(t.x,t.z);m.position.set(t.x,ground+t.h,t.z);m.scale.set(t.sx,t.sy,t.sz);
    if(t.kind==='fall')m.rotation.z=t.angle;
    if(t.kind==='crate')m.rotation.y=Math.sin(Date.now()/700)*.06;
  }
  for(const [key,m]of this.v22Objects)if(!present.has(key)){this.v22Group.remove(m);this.v22Objects.delete(key);}
  return draw.apply(this,a);
};
// Staging account deletion (server reply is required before forgetting the browser key).
const del=document.createElement('button');del.type='button';del.className='secondary-button';del.style.cssText='margin-top:12px;width:100%;border-color:#c77b73;color:#ffcec1';del.textContent='Delete my account permanently';
$('forgetAccount')?.insertAdjacentElement('afterend',del);
del.onclick=()=>{const net=test.network;
 if(!net.connected){alert('Connect your account to the staging server before deleting it.');return;}
 if(confirm('Permanently delete your account and saved world progress on the staging server? This cannot be undone.'))sendV22({type:'v22_delete_account'});
};
// Declare unilateral hostility in-world. Server validates each damage event.
const hostility=document.createElement('div');hostility.className='f6-invstats';hostility.innerHTML='<strong>PvP · Declare hostility</strong><small>Enter a nearby player’s account ID. Hostility is visible to the target and enables PvP damage.</small><div style="display:flex;gap:6px"><input type="text" placeholder="Player account ID" id="v22PvpTarget" style="flex:1;min-width:0;background:#10281e;color:white;border:1px solid #587c65;padding:8px"><button class="secondary-button" id="v22Hostile">DECLARE</button></div>';
const social=$('socialModal');if(social){social.querySelector('.modal-card')?.append(hostility);}
$('v22Hostile')?.addEventListener('click',()=>{const target=$('v22PvpTarget').value.trim();if(target)sendV22({type:'v22_hostility',target});});
const pvpNearby=document.createElement('div');pvpNearby.id='v22PvpNearby';pvpNearby.className='v22-nearby';hostility.append(pvpNearby);
const refreshPvP=()=>{if(!pvpNearby.isConnected)return;
 const peers=[...test.network.peers.values()].filter(p=>p.active&&p.id&&p.hero);
 pvpNearby.replaceChildren();if(!peers.length){pvpNearby.textContent='No other players are currently nearby in your session.';return;}
 const label=document.createElement('small');label.textContent='ONLINE PLAYERS — SELECT TO DECLARE HOSTILITY';pvpNearby.append(label);
 for(const p of peers.slice(0,15)){const b=document.createElement('button');b.type='button';b.className='secondary-button';b.textContent=(p.name||'Hero')+'  ·  ⚔ PvP';
 b.onclick=()=>{$('v22PvpTarget').value=p.id;sendV22({type:'v22_hostility',target:p.id});};pvpNearby.append(b);}
};
const originalSocialOpen=test.ui.open;
test.ui.open=function(id,...more){const r=originalSocialOpen.call(this,id,...more);if(id==='socialModal')refreshPvP();return r;};
// Request crate snapshot shortly after server finishes legacy player auth.
const v7Handle=N.handleV7;
N.handleV7=function(msg){const result=v7Handle.call(this,msg);if(msg?.type==='v7_snapshot')sendV22({type:'v22_ready'});return result;};
// Make test hooks visible to browser smoke tests.
root.__ilmpireV22={night:NIGHT,phase,activeCamp,config:CONFIG,openCrate:w=>w.openCrateV22,send:sendV22};
})(globalThis);
</script>