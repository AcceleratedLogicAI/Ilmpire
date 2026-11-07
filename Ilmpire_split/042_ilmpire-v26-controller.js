<script id="ilmpire-v26-controller">
(function(root){'use strict';
const app=root.__ilmpireTest,I=root.Ilmpire;
if(!app||!I)return;
const world=app.offlineWorld,online=app.onlineWorld,R=I.Renderer.prototype,clear=(x,y,r=0)=>I.clearFromTrail(x,y,r),safeHere=(x,y,r=0)=>clear(x,y,r)&&I.terrainAt(x,y).kind==='land';
// Shared deterministic path protection for NPC camps, objects and local crates.
function relocate(x,y,r=35,seed=1){if(safeHere(x,y,r))return {x,y};
 const turn=2.399963229728653;
 for(let n=0;n<140;n++){const radius=160+Math.floor(n/9)*75,a=turn*n+seed*.73;
  const nx=Math.round(x+Math.cos(a)*radius),ny=Math.round(y+Math.sin(a)*radius);
  if(Math.max(Math.abs(nx),Math.abs(ny))<I.CONFIG.worldLimit-100&&safeHere(nx,ny,r))return {x:nx,y:ny};}
 return null;}
for(const w of [world,online]){
 w.initV6();
 for(const e of w.enemies||[]){const p=relocate(e.spawnX,e.spawnY,65,Number(String(e.id).split('-')[1])||0);if(p){
   if(Math.abs(e.x-e.spawnX)+Math.abs(e.y-e.spawnY)<1){e.x=p.x;e.y=p.y;}
   e.spawnX=p.x;e.spawnY=p.y;
 }}
}
const oldSpawn=I.World.prototype.spawnV22Crate;
if(oldSpawn)I.World.prototype.spawnV22Crate=function(...args){
 const before=this.v22Crates?.length||0,res=oldSpawn.apply(this,args);
 for(const c of (this.v22Crates||[]).slice(before)){const p=relocate(c.x,c.y,60,c.createdAt||1);if(p){c.x=p.x;c.y=p.y;}else c.opened=true;}
 return res;
};
// Do not permit mine placements on reserved paths. The server enforces the same rule.
// Building foundations must not block travel corridors. This samples the *entire*
// barracks footprint rather than checking only its center; unrelated resource nodes
// can still be removed by the existing foundation-clearing construction logic.
const barracksBaseCheck=I.World.prototype.checkBarracksPlacement;
I.World.prototype.checkBarracksPlacement=function(point){
 const result=barracksBaseCheck.call(this,point);
 if(!result?.ok)return result;
 const b=this.makeBarracks(point),q=this.barracksBounds(b);
 const dx=q.right-q.left,dy=q.bottom-q.top;
 for(let ix=0;ix<=8;ix++)for(let iy=0;iy<=6;iy++){
  const x=q.left+dx*ix/8,y=q.top+dy*iy/6;
  if(!clear(x,y,26))return {ok:false,reason:'Barracks cannot cover any road, trail, river or hazard. Select an open clearing.'};
 }
 return result;
};
const oldMine=I.World.prototype.placeV22Mine;
if(oldMine)I.World.prototype.placeV22Mine=function(...args){
 const x=this.hero.x+Math.cos(this.hero.angle)*75,y=this.hero.y+Math.sin(this.hero.angle)*75;
 if(!safeHere(x,y,40)){this.say('Cannot place mines on a road or path.');return {ok:false,reason:'Protected path'};}
 return oldMine.apply(this,args);
};
// Explicit quality presets; default Low even on fast machines, persist only user choice.
const tiers={
 low:{dpr:.72,shadow:0,exposure:1.14,fog:4800,label:'Low · 72% max resolution, shadows off'},
 medium:{dpr:1,shadow:768,exposure:1.1,fog:5500,label:'Medium · 100% resolution, 768px soft shadows'},
 high:{dpr:1.25,shadow:1536,exposure:1.06,fog:6200,label:'High · 125% resolution, 1536px soft shadows'},
 ultra:{dpr:1.6,shadow:2048,exposure:1.04,fog:7200,label:'Ultra · 160% resolution, 2048px soft shadows'}
};
const $=id=>document.getElementById(id),r=app.renderer,choose=$('v26GraphicsPreset');
function apply(name){const q=tiers[name]||tiers.low;
 r.qualityCap=q.dpr;r.maxDpr=q.dpr;r.appliedDpr=0;r.resize();
 r.renderer.shadowMap.enabled=q.shadow>0;
 r.sun.castShadow=q.shadow>0;
 if(q.shadow){r.sun.shadow.mapSize.set(q.shadow,q.shadow);r.sun.shadow.map?.dispose?.();r.sun.shadow.map=null;}
 r.renderer.shadowMap.needsUpdate=true;r.shadowDirty=true;
 r.renderer.toneMappingExposure=q.exposure;
 r.scene.fog.near=name==='low'?1800:2400;r.scene.fog.far=q.fog;
 r.fill.intensity=name==='ultra'?.72:.5;
 if(choose&&choose.value!==name)choose.value=name;
 if($('v26GraphicsInfo'))$('v26GraphicsInfo').textContent=q.label+' · Restart not required.';
 r.qualityPreset=name;
}
let selected='low';try{selected=localStorage.getItem('ilmpire:v26:quality')||'low';}catch{}
if(!tiers[selected])selected='low';apply(selected);
choose?.addEventListener('change',()=>{apply(choose.value);try{localStorage.setItem('ilmpire:v26:quality',choose.value);}catch{}});
const fps=document.createElement('div');fps.id='v26FPS';fps.hidden=true;fps.textContent='FPS: --';document.querySelector('.game-shell')?.append(fps);
const showFps=$('v26ShowFps');showFps?.addEventListener('change',()=>fps.hidden=!showFps.checked);
let frames=0,last=performance.now();function count(now){frames++;if(now-last>=1000){fps.textContent='FPS: '+Math.round(frames*1000/(now-last))+' · '+r.qualityPreset.toUpperCase();frames=0;last=now;}requestAnimationFrame(count);}requestAnimationFrame(count);
// v26 testing contract: these are local deterministic checks, NOT a fake live relay test.
I.runSelfTests=async function(log=()=>{}){
 let passed=0,total=0;
 const check=(ok,name)=>{total++;if(!ok)throw Error('FAIL: '+name);passed++;log('✓ '+name);};
 const spawn=new I.World({shared:true});spawn.initV6();
 check(I.REGIONS.length===225,'Expanded world contains 225 districts');
 check(spawn.nodes.length===5825,'World contains 5,825 deterministic resource nodes');
 check(spawn.nodes.every(n=>I.clearFromTrail(n.x,n.y,n.radius)),'No resource intersects a protected path');
 check([world,online].every(w=>w.enemies.every(e=>safeHere(e.spawnX,e.spawnY,65))),'Active worlds relocate all camp spawn points away from paths');
 check(['low','medium','high','ultra'].every(k=>!!tiers[k]),'Graphics presets are available');
 check(tiers.low.dpr<tiers.high.dpr&&tiers.ultra.shadow>tiers.high.shadow,'Quality tiers scale resolution and shadow cost');
 const h=spawn.hero;h.x=100;h.y=100;h.angle=1.25;
 spawn.updateHero(0,{dx:1,dy:0,aimMode:'mouse'});
 check(Math.abs(h.angle-1.25)<.001,'WASD cannot override mouse aim');
 const inventory=root.__ilmpireInventoryV25;
 if(inventory){const bag=inventory.createBag();
  check(bag.length===36,'36-slot backpack');
  check(inventory.addToBag(bag,'grenade_frag',104),'Crafted stack can be added to inventory');
  check(bag.filter(e=>e?.key==='grenade_frag').map(e=>e.qty).sort((a,b)=>b-a).join(',')==='99,5','Grenades split at 99 without loss');
  const before=JSON.stringify(bag);
  check(!inventory.addToBag(bag,'grenade_frag',1000000)&&JSON.stringify(bag)===before,'Overflow cannot partially write or duplicate items');
  const first=bag.findIndex(e=>e?.key==='grenade_frag');const last=bag.findIndex((e,i)=>i>first&&e?.key==='grenade_frag');
  check(inventory.moveInBag(bag,first,last),'Stacks merge through inventory move');
 }
 if(crypto?.subtle){
 const kp=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const msg=new TextEncoder().encode('ilmpire-v26-auth-test');const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},kp.privateKey,msg);
 check(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},kp.publicKey,sig,msg),'P-256 signatures verify correctly');
 }else log('! P-256 cryptographic test skipped: browser test page is not a secure context.');
 log('! Scope: LOCAL only. These checks do not certify live multiplayer, persistence, or anti-cheat.');
 return {ok:true,passed,total,scope:'local'};
};
root.__ilmpireV26={relocate,safeHere,tiers,apply,quality:()=>r.qualityPreset};
})(globalThis);
</script>