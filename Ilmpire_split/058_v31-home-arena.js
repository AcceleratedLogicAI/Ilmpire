<script id="v31-home-arena">/* Ilmpire V31 | world-select home and isolated Arena matchmaking UI.
   The three persistent realms are separate Cloudflare Durable Object rooms.
   Arena scoring/damage is validated by the staging server's V31 arena protocol. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const app=globalThis.__ilmpireTest;
const home=$('v31Home'), arena=$('v31ArenaHud'), modeHud=$('v31ModeHud'), message=$('v31ConnectMessage');
const modeStatus=$('v31ModeText'), playerCount=$('v31ArenaPlayers'), timer=$('v31ArenaTimer'), scoreboard=$('v31ArenaScores');
const rounds=$('v31ArenaRounds'), hitMarker=$('v31ArenaHitMarker');
const ROOMS={
 frontier:'ilmpire-world-v15-scatters',
 crystal:'ilmpire-world-v31-crystal',
 ember:'ilmpire-world-v31-ember',
 arena:'ilmpire-arena-v31-quickplay'
};
let mode='home', destination='frontier', latest=null, lastAttack=0, lastReturnFocus=null, overlayOpen=true;
let arenaConnected=false, localArenaHp=100, roundTimer=null;
/* A separate, purely visual stadium placed over the existing world terrain.
   Collision and network positions remain authoritative in the game/server. */
function createArenaStage(){
 const THREE=globalThis.THREE,r=app?.renderer;
 if(!THREE||!r?.scene||typeof r.groundHeight!=='function')return null;
 const group=new THREE.Group();group.name='Ilmpire V31 Arena Stadium';group.visible=false;
 const stone=new THREE.MeshStandardMaterial({color:'#4a5458',roughness:.88,metalness:.08,flatShading:true});
 const dark=new THREE.MeshStandardMaterial({color:'#252c3c',roughness:.76,metalness:.14,flatShading:true});
 const steel=new THREE.MeshStandardMaterial({color:'#9fa8b7',roughness:.42,metalness:.55,flatShading:true});
 const gold=new THREE.MeshStandardMaterial({color:'#d1a85a',roughness:.41,metalness:.46,emissive:'#4c3019',emissiveIntensity:.12,flatShading:true});
 const red=new THREE.MeshStandardMaterial({color:'#a94753',roughness:.92,side:THREE.DoubleSide,flatShading:true});
 const torch=new THREE.MeshBasicMaterial({color:'#ff9d52',toneMapped:false});
 const boxGeo=new THREE.BoxGeometry(1,1,1),prism=new THREE.ConeGeometry(1,1,4);
 const add=(parent,mat,geo,x,y,z,sx,sy,sz)=>{const m=new THREE.Mesh(geo,mat);m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;};
 const ground=(x,z)=>r.groundHeight(x,z);
 const ringVerts=[],ringIndices=[];
 for(let i=0;i<=96;i++){
  const angle=i*Math.PI*2/96;
  for(const radius of [748,764]){const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;ringVerts.push(x,ground(x,z)+3.2,z);}
  if(i<96){const a=i*2;ringIndices.push(a,a+1,a+2,a+1,a+3,a+2);}
 }
 const ringGeometry=new THREE.BufferGeometry();ringGeometry.setAttribute('position',new THREE.Float32BufferAttribute(ringVerts,3));ringGeometry.setIndex(ringIndices);ringGeometry.computeVertexNormals();
 const floorBand=new THREE.Mesh(ringGeometry,gold);floorBand.receiveShadow=true;floorBand.material.side=THREE.DoubleSide;group.add(floorBand);
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8,x=Math.cos(a)*770,z=Math.sin(a)*770,h=ground(x,z);
  const tower=new THREE.Group();tower.position.set(x,h,z);tower.rotation.y=-a;group.add(tower);
  add(tower,stone,boxGeo,0,14,0,27,28,27);
  add(tower,dark,boxGeo,0,38,0,34,19,34);
  add(tower,steel,boxGeo,0,52,0,19,15,19);
  add(tower,gold,prism,0,66,0,19,24,19).rotation.y=Math.PI/4;
  if(i%2===0){
   add(tower,steel,boxGeo,0,104,0,4,60,4);
   const flag=add(tower,red,boxGeo,23,118,1,42,27,2);flag.rotation.z=.04;
   add(tower,torch,prism,0,80,0,9,15,9).rotation.y=Math.PI/4;
  }
 }
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4+Math.PI/8,x=Math.cos(a)*450,z=Math.sin(a)*450,h=ground(x,z);
  const tile=add(group,dark,boxGeo,x,h+1,z,34,2,34);tile.rotation.y=-a;
  const gem=add(group,gold,prism,x,h+17,z,9,31,9);gem.rotation.y=a;
 }
 const center=ground(0,0);
 const centerPiece=add(group,dark,boxGeo,0,center+2,0,64,3,64);centerPiece.rotation.y=Math.PI/4;
 const centerSigil=add(group,gold,boxGeo,0,center+4,0,36,2,36);centerSigil.rotation.y=Math.PI/4;
 r.scene.add(group);
 return group;
}
const arenaStage=createArenaStage();

function msg(t,kind=''){if(message){message.textContent=t;message.dataset.kind=kind;}}
function stopMovement(){app?.controls?.stop?.();}
function updateUI(){
 document.body.classList.toggle('v31-in-home',mode==='home');
 document.body.classList.toggle('v31-in-arena',mode==='arena');
 home.hidden=mode!=='home';arena.hidden=mode!=='arena';
 modeHud.hidden=mode==='home';
 if(arenaStage){arenaStage.visible=mode==='arena';app.renderer.shadowDirty=true;}
 if(mode==='arena')modeStatus.textContent='⚔ ARENA · QUICK MATCH';
 else modeStatus.textContent=mode==='solo'?'✦ SOLO PRACTICE':({'frontier':'🌿 THE FRONTIER','crystal':'❖ CRYSTAL WILDS','ember':'✹ EMBER DOMINION'}[mode]||'WORLD');
}
function openHome(){
 stopMovement();if(app?.network?.active)app.network.disconnect('Returned to the home screen.');
 mode='home';destination='frontier';latest=null;arenaConnected=false;
 msg('Choose a realm to begin.');updateUI();
 if(lastReturnFocus){lastReturnFocus.focus?.();lastReturnFocus=null;}
}
function leaveArena(){
 if(app?.network?.active)app.network.disconnect('You left Arena.');
 openHome();
}
function playSolo(){
 if(!app){msg('3D game engine unavailable. Enable WebGL to play.','error');return;}
 stopMovement();if(app.network.active)app.network.disconnect();
 if(app.switchWorld)app.switchWorld(app.offlineWorld);
 mode='solo';updateUI();
 msg('Solo frontier loaded.');
 $('game')?.focus();
}
async function join(world){
 if(!app){msg('The 3D renderer could not start on this browser. Enable WebGL.','error');return;}
 if(!(world in ROOMS))return;
 if(app.network.active){app.network.disconnect('Changing realms.');}
 destination=world;mode=world;arenaConnected=false;latest=null;localArenaHp=100;
 stopMovement();app.network.room=ROOMS[world];
 updateUI();
 msg('Connecting to '+(world==='arena'?'Arena matchmaking':'the selected realm')+'…');
 if(world==='arena'){
  modeHud.hidden=false;arena.hidden=false;
  scoreboard.textContent='Waiting for players…';rounds.textContent='Matchmaking · need two players';
  timer.textContent='03:00';playerCount.textContent='0 / 8 PLAYERS';
 }
 const name=$('v31Callsign')?.value?.trim()||$('onlineName')?.value?.trim()||'Hero';
 if($('onlineName'))$('onlineName').value=name;
 try{await app.network.connect(name);}catch(error){msg('Connection failed: '+String(error?.message||error),'error');}
 if(!app.network.active){mode='home';updateUI();msg('Could not connect to this realm. Try again.','error');return;}
 $('game')?.focus();
}
function displayArena(s){
 if(mode!=='arena'||!s)return;latest=s;
 const players=Array.isArray(s.players)?s.players:[];
 const self=app?.network?.ownerId;
 const rank=[...players].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths||a.name.localeCompare(b.name));
 const status=s.phase==='live'?'ROUND LIVE':s.phase==='finished'?'ROUND FINISHED':'WAITING FOR CHALLENGERS';
 const left=Math.max(0,(Number(s.endsAt)||Date.now())-Date.now());
 const min=String(Math.floor(left/60000)).padStart(2,'0'),sec=String(Math.floor(left%60000/1000)).padStart(2,'0');
 timer.textContent=s.phase==='live'?`${min}:${sec}`:'03:00';
 rounds.textContent=status+' · FIRST TO 10 · '+(s.round||1)+' / ∞';
 playerCount.textContent=players.length+' / 8 PLAYERS';
 scoreboard.replaceChildren();
 if(!players.length){scoreboard.textContent='Waiting for players…';return;}
 for(const p of rank){
  const row=document.createElement('div');row.className='v31-score-row'+(p.id===self?' is-you':'');
  const left=document.createElement('span');left.textContent=(p.id===self?'★ ':'')+(p.name||'Hero').slice(0,20);
  const right=document.createElement('strong');right.textContent=(p.kills||0)+' K  ·  '+(p.deaths||0)+' D';
  row.append(left,right);scoreboard.append(row);
 }
 const local=players.find(p=>p.id===self);
 if(local){localArenaHp=Number(local.hp)||0;$('v31ArenaHealthFill').style.width=Math.max(0,Math.min(100,localArenaHp))+'%';$('v31ArenaHealth').textContent=localArenaHp+' HP';}
}
function serverMsg(raw){
 if(mode!=='arena')return;
 let m;try{m=JSON.parse(raw);}catch{return;}
 if(!String(m.type||'').startsWith('v31_'))return;
 if(m.type==='v31_arena_state')displayArena(m);
 if(m.type==='v31_arena_spawn'){
  if(m.owner===app?.network?.ownerId){
   app.onlineWorld.hero.x=m.x;app.onlineWorld.hero.y=m.y;
   app.onlineWorld.hero.punchRemaining=0;
   localArenaHp=100;$('v31ArenaHealthFill').style.width='100%';$('v31ArenaHealth').textContent='100 HP';
   const v=$('v31ArenaBanner');v.textContent=m.reason==='respawn'?'RESPAWNED · FIGHT!':'YOU ENTERED THE ARENA';
   v.classList.add('visible');setTimeout(()=>v.classList.remove('visible'),1800);
  }
 }
 if(m.type==='v31_arena_hit'){
  if(m.attacker===app?.network?.ownerId){hitMarker.classList.remove('flash');void hitMarker.offsetWidth;hitMarker.classList.add('flash');}
  if(m.target===app?.network?.ownerId){
   localArenaHp=m.hp;$('v31ArenaHealthFill').style.width=Math.max(0,m.hp)+'%';$('v31ArenaHealth').textContent=m.hp+' HP';
  }
 }
 if(m.type==='v31_arena_ko'){
  const note=$('v31ArenaBanner'),self=app?.network?.ownerId;
  note.textContent=m.target===self?'KNOCKED OUT · RESPAWNING':m.attacker===self?'ELIMINATION +1':'ELIMINATION';
  note.classList.add('visible');setTimeout(()=>note.classList.remove('visible'),2100);
 }
 if(m.type==='v31_arena_round_end'){
  const note=$('v31ArenaBanner');note.textContent=m.winnerName?('ROUND WINNER · '+m.winnerName):'TIME UP · DRAW';
  note.classList.add('visible');setTimeout(()=>note.classList.remove('visible'),4500);
 }
 if(m.type==='v31_arena_reject'){rounds.textContent='MATCH SERVER · '+String(m.reason||'Action unavailable').slice(0,60);}
}
function pickTarget(){
 const h=app?.onlineWorld?.hero,others=app?.onlineWorld?.remotePlayers||[];
 if(!h)return null;
 const ranges={sword:170,hammer:165,axe:175,bow:850,sniper:1250,rocket:950,grenade:680};
 const weapon=['sword','hammer','axe','bow','sniper','rocket','grenade'].includes(h.weapon)?h.weapon:'sword';
 const range=ranges[weapon]||170;
 const cone=weapon==='sword'||weapon==='hammer'||weapon==='axe'?1.65:.85;
 const candidates=others.filter(p=>p?.id&&p.hero).map(p=>{
  const dx=p.hero.x-h.x,dy=p.hero.y-h.y,d=Math.hypot(dx,dy);
  const diff=Math.atan2(Math.sin(Math.atan2(dy,dx)-h.angle),Math.cos(Math.atan2(dy,dx)-h.angle));
  return {p,d,a:Math.abs(diff)};
 }).filter(v=>v.d<=range&&v.a<=cone);
 candidates.sort((a,b)=>a.a-b.a||a.d-b.d);
 return candidates[0]?.p?.id||null;
}
function attackArena(){
 if(mode!=='arena'||!app?.network?.connected||localArenaHp<=0)return;
 const now=performance.now();if(now-lastAttack<160)return;lastAttack=now;
 const target=pickTarget();
 if(!target)return;
 const weapon=String(app.onlineWorld.hero.weapon||'sword');
 app.network.rawSend(app.network.ws,{type:'v31_arena_attack',target,weapon});
}
// Entire game remains behind this UI; intercept keys to prevent accidental movement while home is open.
window.addEventListener('keydown',e=>{
 if(mode==='home'){
  const focusIsControl=/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName||'');
  if(!['Tab','Shift','Escape'].includes(e.key)){e.stopImmediatePropagation();if(!focusIsControl&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Enter'].includes(e.key))e.preventDefault();}
  return;
 }
 if(mode==='arena'&&e.code==='KeyR'&&!e.repeat){attackArena();e.preventDefault();e.stopImmediatePropagation();}
 if(e.code==='Escape'&&mode==='arena'&&!app?.ui?.isModalOpen?.()){
  // Escape opens the return confirmation instead of accidentally dropping the match.
  if(confirm('Leave this Arena match and return to the home screen?'))leaveArena();
  e.stopImmediatePropagation();e.preventDefault();
 }
},true);
$('game')?.addEventListener('pointerdown',e=>{if(mode==='arena'&&e.button===0)attackArena();},false);
$('punch')?.addEventListener('pointerdown',()=>{if(mode==='arena')attackArena();},false);
home?.querySelectorAll('[data-v31-world]')?.forEach(el=>el.addEventListener('click',()=>{lastReturnFocus=el;join(el.dataset.v31World);}));
$('v31SoloPlay')?.addEventListener('click',playSolo);
$('v31ReturnHome')?.addEventListener('click',openHome);
$('v31ArenaExit')?.addEventListener('click',leaveArena);
$('v31MenuHelp')?.addEventListener('click',()=>{const x=$('v31HelpPanel');x.hidden=!x.hidden;});
// Keep the original Online button usable; returning to the main screen remains available everywhere.
if(app?.network){
 const net=app.network;
 const baseOpen=net.openSocket.bind(net);net.openSocket=async function(...args){
  const result=await baseOpen(...args),socket=this.ws;
  if(socket?.addEventListener)socket.addEventListener('message',event=>{if(typeof event.data==='string')serverMsg(event.data);});
  return result;
 };
 const baseEnter=net.onEnter,baseLeave=net.onLeave,baseStatus=net.onStatus;
 net.onEnter=function(world){baseEnter?.(world);if(mode==='arena'){
  // Starting point is assigned by the server after identity verification.
  world.hero.weapon='sword';world.hero.punchRemaining=0;
 }};
 net.onLeave=function(world){baseLeave?.(world);if(mode==='arena'){
  arenaConnected=false;if(!home.hidden){mode='home';updateUI();}
 }};
 net.onStatus=function(text){baseStatus?.(text);if(mode==='arena'&&text?.startsWith('Connected')){
  arenaConnected=true;$('v31ArenaBanner').textContent='FINDING OPPONENTS';
 }};
}
function timerTick(){if(mode==='arena'){
 const h=app?.onlineWorld?.hero;if(h){const d=Math.hypot(h.x,h.y);if(d>798){h.x=h.x*798/d;h.y=h.y*798/d;}}
 if(latest?.phase==='live')displayArena(latest);}
 roundTimer=requestAnimationFrame(timerTick);}
requestAnimationFrame(timerTick);
window.__ilmpireV31={get mode(){return mode;},get rooms(){return {...ROOMS};},get arena(){return latest;},get connected(){return arenaConnected;},home:openHome,solo:playSolo,join,attack:attackArena};
updateUI();
})();
</script>