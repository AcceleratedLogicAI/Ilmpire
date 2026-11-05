/* ===== main.js ===== */
(function(root){
 'use strict';
 const I=root.Ilmpire,canvas=document.getElementById('game'),offlineWorld=new I.World(),onlineWorld=new I.World({shared:true});
 let world=offlineWorld;
 let renderer;
 try { renderer=new I.Renderer(canvas,world); } catch(error) {
  console.error('Ilmpire 3D renderer could not start.',error);
  const note=document.createElement('div');note.className='glass';note.style.cssText='position:absolute;inset:auto 20px 20px;padding:18px;border-radius:12px;text-align:center;z-index:50;color:#fff';
  note.textContent='Ilmpire 3D needs WebGL. Use a current browser and enable hardware acceleration.';document.querySelector('.game-shell')?.appendChild(note);return;
 }
 document.body.classList.add('ilmpire-3d');
 const controls=new I.Controls(canvas,renderer,world),net=new I.OnlineClient({world:onlineWorld});
 const map=new I.WorldMap(document.getElementById('mapCanvas'),world),placement=new I.FieldPlacement(canvas,renderer,world);
 renderer.placement=placement;
 const ui=new I.Interface(world,controls,net,map,placement);
 function switchWorld(next){
  if(world===next)return;controls.stop();if(placement.active)placement.stop();world=next;
  renderer.world=next;controls.world=next;map.world=next;map.lastTarget=null;placement.world=next;ui.world=next;ui.pendingTrain=0;ui.pendingBuild=0;ui.update();
 }
 net.onEnter=()=>switchWorld(onlineWorld);
 net.onLeave=()=>switchWorld(offlineWorld);
 net.onChange=()=>ui.update();
 // Playtest hook for browser regression tests.
 root.__ilmpireTest={get world(){return world;},offlineWorld,onlineWorld,renderer,controls,network:net,map,placement,ui,runSelfTests:I.runSelfTests};
 let previous=0,lastUI=0,lastQuality=0,frameAverage=16.7;
 function frame(timestamp){
  const elapsed=previous?Math.max(0,timestamp-previous):16.7;
  const dt=Math.min(.05,elapsed/1000);previous=timestamp;
  if(!document.hidden){
    frameAverage=frameAverage*.965+Math.min(100,elapsed)*.035;
    if(timestamp-lastQuality>3000){
      // Favor responsiveness on slow/high-DPR devices; restore resolution
      // gradually only after a sustained period of headroom.
      const limit=frameAverage>32?1:frameAverage>23?1.35:2;
      if(limit!==renderer.maxDpr){renderer.maxDpr=limit;renderer.resize();}
      lastQuality=timestamp;
    }
  }
  if(!net.active)world.step(dt,controls.snapshot());
  else if(!document.hidden)net.step(dt,controls.snapshot(),timestamp);
  if(!document.hidden)renderer.draw();
  if(timestamp-lastUI>=120){ui.update();lastUI=timestamp;}
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
})(globalThis);
