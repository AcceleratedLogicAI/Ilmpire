<script id="ilmpire-v28-cinematic">(function(root){'use strict';
const THREE=root.THREE,app=root.__ilmpireTest,I=root.Ilmpire;
if(!THREE||!app||!app.renderer)return;
const r=app.renderer,gl=r.renderer;
// 3D art overhaul: restrained materials, clear silhouettes and storybook colour.
function shaderTerrain(material,kind){
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>\nvarying vec3 vV28World;`);
  shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>\n#ifdef USE_INSTANCING\n vV28World=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;\n#else\n vV28World=(modelMatrix*vec4(transformed,1.0)).xyz;\n#endif`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vV28World;\nfloat v28Noise(vec2 p){return fract(sin(dot(p,vec2(127.17,311.71)))*43758.5453);}`);
  const cap=kind==='cap';
  const effect=cap?`vec2 world=vV28World.xz;
  vec2 cob=floor(world/23.0);float random=v28Noise(cob);
  vec2 brick=fract(world/23.0+vec2(mod(cob.y,2.0)*.48,0.0));
  float border=smoothstep(.012,.088,min(min(brick.x,1.0-brick.x),min(brick.y,1.0-brick.y)));
  float richness=.89+.18*v28Noise(floor(world/11.0));
  float natural=step(diffuseColor.r*1.03,diffuseColor.g) * step(diffuseColor.b*1.03,diffuseColor.g);
  float masonry=1.0-natural;
  float fine=v28Noise(floor(world/6.0));
  float stones=mix(.82,1.0,border) * (.95+.07*random);
  float flower=step(.985,fine)*natural;
  diffuseColor.rgb*=mix(stones,richness,natural);
  diffuseColor.rgb+=flower*vec3(.035,.027,.014);
  // Directional face-lighting creates depth without destroying the voxel silhouette.
  diffuseColor.rgb *= (0.96+0.04*smoothstep(0.0,1.0,fract(world.x/60.0)));`:
  `float cracks=v28Noise(floor(vV28World.xz/25.0+vV28World.y*0.018));
   diffuseColor.rgb*=.91+.13*cracks;`;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\n${effect}`);
 };
 material.customProgramCacheKey=()=>`ilmpire-v28-voxel-${kind}`;
 material.needsUpdate=true;
}
shaderTerrain(r.capMat,'cap');shaderTerrain(r.bodyMat,'side');
for(const m of [r.leafMat,r.rockMat,r.trunkMat]){m.roughness=.94;m.metalness=0;m.needsUpdate=true;}
if(r.hemi){r.hemi.intensity=1.45;r.hemi.color.set('#f1f5f9');r.hemi.groundColor.set('#64775b');}
r.sun.color.set('#ffe2b6');r.fill.color.set('#a6ddfc');
r.sun.shadow.normalBias=.045;r.sun.shadow.bias=-.00015;r.sun.shadow.intensity=.66;r.sun.shadow.radius=2.1;
for(const m of [r.vcMat,r.vcNoCutMat]){m.roughness=.8;m.metalness=.035;m.needsUpdate=true;}
// Screen-space ray marching is optional and is NOT hardware path tracing.
// Uses depth-buffer rays to estimate crevice shadows, and a lightweight highlight halo.
const sceneTarget=new THREE.WebGLRenderTarget(32,32,{depthBuffer:true,stencilBuffer:false});
sceneTarget.texture.colorSpace=THREE.SRGBColorSpace;
sceneTarget.depthTexture=new THREE.DepthTexture(32,32,THREE.UnsignedIntType);
sceneTarget.depthTexture.format=THREE.DepthFormat;
const postScene=new THREE.Scene(),postCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const uniforms={tScene:{value:sceneTarget.texture},tDepth:{value:sceneTarget.depthTexture},invSize:{value:new THREE.Vector2(1/32,1/32)},rayStrength:{value:0},bloomStrength:{value:0},bloomQuality:{value:1},rayDir:{value:new THREE.Vector2(.71,.41)}};
const postMat=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:`varying vec2 uvScreen;void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`precision highp float;
varying vec2 uvScreen;uniform sampler2D tScene,tDepth;uniform vec2 invSize,rayDir;uniform float rayStrength,bloomStrength,bloomQuality;
float brightness(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
 vec2 uv=uvScreen;vec3 scene=texture2D(tScene,uv).rgb;vec3 color=scene;
 // Bilateral screen-space ray test: marches along the light's projected direction.
 if(rayStrength>.01){float dep=texture2D(tDepth,uv).r;float shade=0.;
 for(int i=1;i<=8;i++){float f=float(i);vec2 at=uv+rayDir*invSize*(f*3.1);
  float d=texture2D(tDepth,at).r;
  float test=step(.0002,dep-d)*step(.13,dep)*step(dep,.999);
  shade+=test*(1.-f*.075);
 }
 shade=clamp(shade/7.2,0.,.8);
 color*=1.-shade*rayStrength*.4;
 }
 if(bloomStrength>.01){vec3 glow=vec3(0.);float energy=0.;
 for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){
  if(bloomQuality<1.5&&(abs(x)>1||abs(y)>1))continue;
  vec2 off=vec2(float(x),float(y))*invSize*4.;vec3 light=texture2D(tScene,uv+off).rgb;
  float lum=brightness(light),w=exp(-float(x*x+y*y)/4.);
  glow+=max(light-vec3(.52),vec3(0.))*w;energy+=w;
 }
 color+=glow/max(energy,.01)*bloomStrength*.6;
 }
 // Subtle vignette, soft contrast, filmic presentation without hiding vital UI.
 float d=length((uv-vec2(.5)) * vec2(1.24,.9));
 color*=1.-.08*smoothstep(.32,.84,d);
 gl_FragColor=vec4(pow(max(color,vec3(0.0)),vec3(1.0/2.2)),1.);
}`});
const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),postMat);postScene.add(quad);
let postSize={x:0,y:0};
const nativeRender=gl.render.bind(gl),nativeDispose=gl.dispose.bind(gl);
const state={enabled:false,bloom:false,ray:false,raySupported:!!gl.capabilities.isWebGL2,frames:0,postFrames:0,resizeCount:0,lastError:''};
function sync(){let q=r.qualityPreset||'low';state.enabled=q==='high'||q==='ultra';
 state.bloom=state.enabled&&bloomInput.checked;state.ray=q==='ultra'&&state.raySupported&&rayInput.checked;
 uniforms.rayStrength.value=state.ray?.75:0;
 uniforms.bloomStrength.value=state.bloom?.72:0;uniforms.bloomQuality.value=q==='ultra'?2:1;
 const test=state.ray?'Screen-space ray shadows active':(rayInput.checked?'Ray effect requires Ultra + WebGL2':'Off');
 const label=`${q.toUpperCase()} · ${test} · ${state.bloom?'glow on':'glow off'}`;if(readout.textContent!==label)readout.textContent=label;
}
function ensureSize(){const dpr=gl.getPixelRatio(),w=Math.max(1,Math.floor(r.width*dpr)),h=Math.max(1,Math.floor(r.height*dpr));
 if(w!==postSize.x||h!==postSize.y){sceneTarget.setSize(w,h);postSize={x:w,y:h};uniforms.invSize.value.set(1/w,1/h);state.resizeCount++;}}
gl.render=function(scene,camera){
 if(scene!==r.scene||!state.enabled||(!state.bloom&&!state.ray))return nativeRender(scene,camera);
 try{ensureSize();gl.setRenderTarget(sceneTarget);nativeRender(scene,camera);state.worldCalls=gl.info.render.calls;state.worldTriangles=gl.info.render.triangles;gl.setRenderTarget(null);nativeRender(postScene,postCamera);state.postFrames++;}
 catch(err){gl.setRenderTarget(null);state.lastError=String(err).slice(0,160);state.enabled=false;nativeRender(scene,camera);}state.frames++;
};
// Actual rendering preset callback retains existing Low default.
const choose=document.getElementById('v26GraphicsPreset'),setting=document.getElementById('settingsModal');
const settingsSlot=choose?.closest('.v26-graphics-control')?.parentElement||document.getElementById('mapModal')||document.body;
const ctl=document.createElement('section');ctl.className='v28-cinematic-settings';
ctl.innerHTML=`<div class="v28-setting-head"><span class="v28-glow">✦</span><strong>VOXEL REALMS · CINEMATIC RENDERER</strong></div>
 <label>Soft highlight glow <input id="v28Bloom" type="checkbox" checked></label>
 <label>Screen-space ray shadows <input id="v28Rays" type="checkbox"></label>
 <small>Low is default. High enables optional glow; Ultra + WebGL2 enables experimental depth-buffer ray marching. Not hardware ray tracing or path tracing. Screen-space effects cannot see off-camera objects.</small>
 <div id="v28RayStatus" role="status"></div>`;
const performanceBlock=document.querySelector('.v27-performance-config');if(performanceBlock?.parentElement)performanceBlock.insertAdjacentElement('afterend',ctl);else settingsSlot.append(ctl);
const bloomInput=ctl.querySelector('#v28Bloom'),rayInput=ctl.querySelector('#v28Rays'),readout=ctl.querySelector('#v28RayStatus');
try{bloomInput.checked=localStorage.getItem('ilmpire:v28:bloom')!=='false';rayInput.checked=localStorage.getItem('ilmpire:v28:ray')==='true';}catch{}
for(const input of [bloomInput,rayInput])input.addEventListener('change',()=>{try{localStorage.setItem('ilmpire:v28:'+(input===bloomInput?'bloom':'ray'),String(input.checked));}catch{}sync();});
choose?.addEventListener('change',()=>{for(const c of r.chunks.values())r.queueRebuild(c.cx,c.cz);requestAnimationFrame(sync);});
const oldApply=root.__ilmpireV26?.apply;
if(oldApply){root.__ilmpireV26.apply=(name)=>{oldApply(name);sync();};}
sync();
const beforeDispose=r.dispose.bind(r);r.dispose=function(){sceneTarget.dispose();postMat.dispose();quad.geometry.dispose();this.voxelShadowMap?.dispose();this.voxelShadowMat?.dispose();beforeDispose();};
// Emissive and shadow direction update in lockstep with the existing day-night cycle.
const oldDraw=r.draw.bind(r);r.draw=function(){
 sync();const night=!!this.world?.isNight?.();
 if(this.hemi)this.hemi.intensity=night?.82:1.42;
 if(this.bounceLight)this.bounceLight.intensity=night?.06:.18;
 uniforms.rayDir.value.set(.68,.43);
 oldDraw();
};
root.__ilmpireV28={get info(){return {...state,preset:r.qualityPreset,resolution:{...postSize},sceneCalls:gl.info.render.calls,triangles:gl.info.render.triangles};},setRay(v){rayInput.checked=!!v;sync();},setBloom(v){bloomInput.checked=!!v;sync();},sync};
})(globalThis);</script>