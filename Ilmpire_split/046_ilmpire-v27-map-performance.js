<script id="ilmpire-v27-map-performance">
(function(root){'use strict';
const app=root.__ilmpireTest,I=root.Ilmpire;
if(!app||!I)return;
const map=app.map,canvas=map.canvas,frame=canvas.parentElement,modal=document.getElementById('mapModal');
if(!frame||!modal)return;
map.layers={objectives:true,resources:true,players:true,crates:true};
const toolbar=document.createElement('div');toolbar.className='v27-map-toolbar';
toolbar.innerHTML='<button type="button" title="Zoom in" aria-label="Map zoom in" data-map-action="in">+</button><button type="button" title="Zoom out" aria-label="Map zoom out" data-map-action="out">−</button><button type="button" title="Center on my character" aria-label="Center map on player" data-map-action="me">⌖</button><button type="button" title="Fit entire map" aria-label="Fit entire map" data-map-action="fit">▣</button>';
frame.append(toolbar);
const title=document.createElement('div');title.className='v27-map-title';title.textContent='ILMPIRE · WORLD ATLAS';frame.append(title);
const readout=document.createElement('div');readout.className='v27-map-readout';readout.id='v27MapReadout';frame.append(readout);
const focus=(factor)=>{const b=canvas.getBoundingClientRect();map.zoomAt(b.left+b.width/2,b.top+b.height/2,factor);};
toolbar.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;switch(b.dataset.mapAction){case'in':focus(1.65);break;case'out':focus(1/1.65);break;case'me':map.centerOn(app.world.hero.x,app.world.hero.y);break;case'fit':map.centerOn(0,0,true);break;}updateReadout();});
const layers=document.createElement('div');layers.className='v27-map-layers';
for(const [key,emoji,label]of [['objectives','◇','Crystals'],['resources','✦','Resources'],['players','●','Players & troops'],['crates','▣','Supply crates']]){
 const item=document.createElement('label');const input=document.createElement('input');input.type='checkbox';input.checked=true;input.setAttribute('aria-label','Show '+label);
 item.append(input,document.createTextNode(emoji+' '+label));input.addEventListener('change',()=>{map.layers[key]=input.checked;map._mapDirty=true;map.draw(true);});layers.append(item);
}
const footer=modal.querySelector('.map-footer');if(footer)footer.after(layers);else frame.after(layers);
const hint=document.createElement('p');hint.className='v27-map-hint';hint.textContent='Scroll to zoom toward your cursor · Drag to pan · Pinch on touchscreens · Click a destination to order selected troops · Home centers on your hero.';layers.after(hint);
function updateReadout(worldPoint){
 readout.textContent='ZOOM '+map.zoom.toFixed(map.zoom<10?1:0)+'×  ·  '+(worldPoint?Math.round(worldPoint.x)+', '+Math.round(worldPoint.y):'scroll / pinch / drag');
}
const oldDraw=map.draw.bind(map);map.draw=function(...args){const r=oldDraw(...args);updateReadout();return r;};
let spatialKey='',spatial=null;
function rebuildHitIndex(){
 const w=app.world,key=w.nodes.length+':'+I.REGIONS.length;
 if(spatial&&spatialKey===key)return;
 spatialKey=key;spatial=new Map();const cellSize=650;
 const insert=(entry)=>{const col=Math.floor(entry.x/cellSize),row=Math.floor(entry.y/cellSize),k=col+':'+row;let list=spatial.get(k);if(!list){list=[];spatial.set(k,list);}list.push(entry);};
 for(const r of I.REGIONS)insert({x:r.x,y:r.y,type:'objectives',symbol:'◇',label:(r.name||'Territory')+' · Capture crystal',radius:12});
 for(const n of w.nodes)insert({x:n.x,y:n.y,type:'resources',symbol:'✦',ref:n,label:()=>n.type.toUpperCase()+' · '+n.amount+'/'+n.capacity+' available',radius:10,isRare:['aquite','lavite','solargold','cryo','relic','quartz'].includes(n.type)});
}
function hover(event){
 const t=map.transform,tip=document.getElementById('v22MapTip');if(!t||!tip||map._pointers.size){if(tip)tip.hidden=true;return;}
 const b=canvas.getBoundingClientRect(),localX=event.clientX-b.left,localY=event.clientY-b.top;
 const world=map.screenToMap(event.clientX,event.clientY);
 updateReadout(world);rebuildHitIndex();
 let best=null,bestDist=15;
 const consider=o=>{if(map.layers[o.type]===false||o.ref?.hiddenByBuilding)return;
  if(o.type==='resources'&&!o.isRare&&map.zoom<3.5)return;
  const d=Math.hypot((o.x-world.x)*t.scale,(o.y-world.y)*t.scale);
  if(d<bestDist){best=o;bestDist=d;}};
 const cellSize=650,reach=Math.ceil(15/(t.scale*cellSize))+1,cx=Math.floor(world.x/cellSize),cy=Math.floor(world.y/cellSize);
 for(let yy=cy-reach;yy<=cy+reach;yy++)for(let xx=cx-reach;xx<=cx+reach;xx++)for(const o of spatial.get(xx+':'+yy)||[])consider(o);
 if(map.layers.crates!==false)for(const c of app.world.v22Crates||[])consider({x:c.x,y:c.y,type:'crates',symbol:'▣',label:'Supply crate · '+Math.max(0,Math.round((c.expiresAt-Date.now())/1000))+'s left'});
 if(map.layers.players!==false){consider({x:app.world.hero.x,y:app.world.hero.y,type:'players',symbol:'●',label:'You · current position'});for(const p of app.world.remotePlayers||[])if(p.hero)consider({x:p.hero.x,y:p.hero.y,type:'players',symbol:'●',label:(p.name||'Other player')+' · player'});}
 tip.hidden=!best;
 if(best){tip.textContent=best.symbol+' '+(typeof best.label==='function'?best.label():best.label);tip.style.left=Math.max(5,Math.min(b.width-215,localX+14))+'px';tip.style.top=Math.max(5,Math.min(b.height-50,localY+14))+'px';}
}
root.__ilmpireMapV27={hover,get zoom(){return map.zoom;},zoomAt:(x,y,v)=>map.zoomAt(x,y,v),get layers(){return {...map.layers};},status:()=>({zoom:map.zoom,panX:map.panX,panY:map.panY,transform:map.transform,spatialBuckets:spatial?.size||0})};
canvas.addEventListener('pointerleave',()=>{const tip=document.getElementById('v22MapTip');if(tip)tip.hidden=true;});
// Renderer-quality controls: preserve gameplay telegraphs, reduce cosmetic particle load on Low.
const render=app.renderer,graphicsInfo=document.getElementById('v26GraphicsInfo');
const qualityFactors={low:.46,medium:.72,high:1,ultra:1.18};
const oldBurst=render.burst.bind(render);
render.burst=function(x,y,z,colors,count,opts){const n=Math.max(3,Math.min(48,Math.round(count*(qualityFactors[render.qualityPreset]||.46))));return oldBurst(x,y,z,colors,n,opts);};
const cfg=document.createElement('section');cfg.className='v27-performance-config';cfg.setAttribute('aria-label','Performance and graphics controls');
cfg.innerHTML='<strong>Performance & clarity</strong><label>Frame rate limit <select id="v27FpsCap"><option value="30">30 FPS · battery saver</option><option value="45">45 FPS · balanced</option><option value="60" selected>60 FPS · smooth</option><option value="0">Unlimited</option></select></label><label>Dynamic visual lights <input id="v27Lights" type="checkbox" checked></label><small>Low automatically reduces cosmetic particles. Dynamic lights can be disabled without hiding weapon impacts. Rendering settings do not affect multiplayer tick rate.</small>';
const choose=document.getElementById('v26GraphicsPreset');if(choose)choose.closest('.v26-graphics-control')?.insertAdjacentElement('afterend',cfg);
else modal.append(cfg);
const cap=cfg.querySelector('#v27FpsCap'),lights=cfg.querySelector('#v27Lights');
const $=v=>{try{return localStorage.getItem('ilmpire:v27:'+v);}catch{return null;}};
let desired=$('framecap')||'60';if(!['0','30','45','60'].includes(desired))desired='60';cap.value=desired;
cap.addEventListener('change',()=>{try{localStorage.setItem('ilmpire:v27:framecap',cap.value);}catch{}});
lights.checked=$('lights')!=='false';lights.addEventListener('change',()=>{try{localStorage.setItem('ilmpire:v27:lights',String(lights.checked));}catch{}});
const originalRender=render.draw.bind(render);let lastRendered=0;
render.draw=function(){
 const frame=performance.now(),max=Number(cap.value);
 if(max>0&&frame-lastRendered<1000/max-1.5)return;
 lastRendered=frame;
 const enableLight=lights.checked&&render.qualityPreset!=='low';
 for(const b of render.brazierLights||[])b.visible=enableLight;
 for(const l of render.lavaLights||[])l.light.visible=enableLight;
 if(render.clouds){for(const c of render.clouds)c.g.visible=render.qualityPreset!=='low';}
 return originalRender();
};
// When Low quality is selected, lower cosmetic effects but keep hit/readability indicators.
if(graphicsInfo)graphicsInfo.title='Low saves GPU work with 72% maximum render scale, no dynamic shadows and fewer cosmetic particles.';
const fps=document.getElementById('v26FPS');if(fps){setInterval(()=>{if(!fps.hidden){const info=render.renderer.info?.render;if(info)fps.title='Draw calls: '+info.calls+' · Triangles: '+info.triangles.toLocaleString();}},1200);}
root.__ilmpireV27={map:root.__ilmpireMapV27,visuals:()=>({cap:Number(cap.value),dynamicLights:lights.checked,preset:render.qualityPreset,particleFactor:qualityFactors[render.qualityPreset]||.46,sharedEffectGeometry:!!render.v27SharedBox})};
updateReadout();
})(globalThis);
</script>