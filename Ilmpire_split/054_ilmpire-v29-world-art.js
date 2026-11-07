<script id="ilmpire-v29-world-art">
(()=>{'use strict';
const root=globalThis,THREE=root.THREE,I=root.Ilmpire,app=root.__ilmpireTest;
if(!THREE||!I||!app?.renderer)return;
const r=app.renderer,gl=r.renderer;
const KEY='ilmpire:v29:world-art';
let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{}
const state={detail:saved.detail!==false,weather:saved.weather!==false,water:saved.water!==false,ambience:saved.ambience!==false,opaque:!!saved.opaque,reduceMotion:!!saved.reduceMotion};
const high=()=>r.qualityPreset==='high'||r.qualityPreset==='ultra';
const ultra=()=>r.qualityPreset==='ultra';
const active=()=>state.detail&&r.qualityPreset!=='low';
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(state));}catch{}};
const boxGeometry=new THREE.BoxGeometry(1,1,1);
const rockGeometry=new THREE.IcosahedronGeometry(1,0);
const crystalGeometry=new THREE.OctahedronGeometry(1,0);
const capeGeometry=new THREE.BufferGeometry();
capeGeometry.setAttribute('position',new THREE.Float32BufferAttribute([-23,91,-26,23,91,-26,-29,15,-37,29,15,-37],3));
capeGeometry.setIndex([0,2,1,1,2,3]);capeGeometry.computeVertexNormals();
const palette={metal:r.material('#bdcbd0',{roughness:.28,metalness:.70}),bronze:r.material('#bb9657',{roughness:.43,metalness:.48}),wood:r.material('#604632',{roughness:.88}),leather:r.material('#513c2f',{roughness:.98}),stone:r.material('#828982',{roughness:.97}),moss:r.material('#6d9b61',{roughness:.99}),ivory:r.material('#f3e7c4',{roughness:.81}),dark:r.material('#273b3b',{roughness:.81,metalness:.16})};
const colorMat=(c,rough=.87,metal=0)=>r.material(c,{roughness:rough,metalness:metal});
function cube(group,mat,x,y,z,w,h,d,rotation=0){const m=new THREE.Mesh(boxGeometry,typeof mat==='string'?colorMat(mat):mat);m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.y=rotation;m.castShadow=true;m.receiveShadow=true;group.add(m);return m;}
function poly(group,geo,mat,x,y,z,sx,sy,sz,rz=0){const m=new THREE.Mesh(geo,typeof mat==='string'?colorMat(mat):mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.z=rz;m.castShadow=true;m.receiveShadow=true;group.add(m);return m;}
const shCanvas=document.createElement('canvas');shCanvas.width=64;shCanvas.height=64;
const ctx=shCanvas.getContext('2d');const radial=ctx.createRadialGradient(32,32,3,32,32,31);radial.addColorStop(0,'rgba(12,27,29,.48)');radial.addColorStop(.40,'rgba(12,28,29,.24)');radial.addColorStop(1,'rgba(12,28,29,0)');ctx.fillStyle=radial;ctx.fillRect(0,0,64,64);
const shadowTexture=new THREE.CanvasTexture(shCanvas),shadowGeo=new THREE.PlaneGeometry(1,1);
const shadowMat=new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,side:THREE.DoubleSide,toneMapped:false});
function contact(parent,w=95,d=85){const m=new THREE.Mesh(shadowGeo,shadowMat);m.rotation.x=-Math.PI/2;m.position.y=2.25;m.scale.set(w,d,1);m.renderOrder=1;parent.add(m);return m;}
// Detach all V29 visual-only meshes before the legacy ownership cleanup runs.
const removed=new WeakSet();
function own(rootGroup,node){(rootGroup.userData.v29Owned ||= []).push(node);return node;}
const oldRemove=r.removeRecord.bind(r);r.removeRecord=function(rec){const rootGroup=rec?.model?.root||rec?.model;if(rootGroup?.userData?.v29Owned){for(const x of rootGroup.userData.v29Owned)x.removeFromParent();rootGroup.userData.v29Owned.length=0;}return oldRemove(rec);};
const oldNodeModel=r.nodeModel.bind(r);
function adornNode(model,node){if(model.userData.v29Decor)return;const group=new THREE.Group();model.userData.detail.add(group);own(model,group);model.userData.v29Decor=group;
 const type=node.type;const color=({'aquite':'#6ef1ff','lavite':'#ff7e42','solargold':'#ffe08c','cryo':'#c4efff','quartz':'#e5cbff','obsidian':'#9c78bd','relic':'#ffcc81'})[type];
 if(type==='wood'){
  for(const [x,z] of [[-13,-13],[13,12],[15,-9]])cube(group,palette.wood,x,12,z,9,24,7);
  for(const [x,y,z,s] of [[-30,90,18,25],[28,118,-13,24],[-9,154,-8,29]])poly(group,rockGeometry,'#71ba64',x,y,z,s,s*.72,s);
  for(const x of [-8,8])cube(group,colorMat('#b68d5a'),x,7,13,3,14,2);
 }else if(type==='stone'){
  for(const [x,y,z,s] of [[-28,29,10,22],[21,40,-19,26],[13,13,25,14]])poly(group,rockGeometry,palette.stone,x,y,z,s,s*.7,s*.8);
  for(const [x,y,z] of [[0,50,20],[-22,31,14]])cube(group,colorMat('#525d61'),x,y,z,4,17,2,.35);
 }else if(type==='metal'||type==='scrap'){
  const hard=type==='metal';const m=hard?palette.metal:palette.bronze;
  for(const [x,y,z] of [[-25,38,24],[25,30,22],[6,60,13]])cube(group,m,x,y,z,hard?8:13,hard?22:8,5);
  for(const x of [-20,20])poly(group,rockGeometry,hard?palette.metal:palette.stone,x,49,-9,10,12,11);
  cube(group,palette.dark,0,20,28,30,5,6);
 }else if(type==='herbs'){
  for(let j=0;j<6;j++){const a=j*Math.PI/3;const x=Math.cos(a)*20,z=Math.sin(a)*20;const leaf=cube(group,j%2?'#8bc179':'#5a9d65',x,23+(j%3)*3,z,8,35,6,a);leaf.rotation.z=(j%2?-.32:.32);}
  for(const [x,z,c] of [[-11,-7,'#f1d27a'],[13,2,'#e6a9bc'],[0,16,'#f6f0b5']])poly(group,rockGeometry,c,x,46,z,7,5,7);
 }else if(type==='relic'){
  for(const x of [-27,27])cube(group,palette.bronze,x,27,0,7,28,44);
  cube(group,palette.bronze,0,36,0,54,5,45);cube(group,palette.dark,0,23,24,15,11,3);
  poly(group,crystalGeometry,'#ffdd91',0,52,0,10,13,10);
 }else if(color){
  const crystal=colorMat(color,.16,.18);const baseSize=Math.max(16,node.radius*.36);
  for(const [x,z,h,rot] of [[-18,-18,43,-.18],[23,-8,57,.24],[2,21,34,-.12]])poly(group,crystalGeometry,crystal,x,h*.56,z,baseSize*.55,h,baseSize*.48,rot);
  for(const [x,z] of [[-25,17],[20,24]])poly(group,rockGeometry,palette.stone,x,9,z,16,11,16);
 }
 group.visible=active();
 own(model,contact(model,Math.max(95,node.radius*2.4),Math.max(90,node.radius*2.2)));
}
r.nodeModel=function(node){const m=oldNodeModel(node);adornNode(m,node);return m;};
// Character details attach to moving limbs and head; existing skeleton and hitboxes are unchanged.
const oldActorModel=r.actorModel.bind(r);
function adornActor(m){if(m.v29Art||m.team==='hero')return;const rootGroup=m.root,main=new THREE.Group();m.body.add(main);own(rootGroup,main);
 const hero=m.team==='hero',enemy=m.team==='enemy';
 const teamColor=hero?'#f1ce88':enemy?'#b87260':'#a9c9a6';
 const trim=colorMat(teamColor,.39,.35);
 // Layered armor, belt and boots instead of plain colored blocks.
 cube(main,palette.leather,0,46,0,58,10,40);
 cube(main,trim,0,48,21,16,8,4);
 for(const side of [-1,1]){
  cube(main,palette.metal,side*28,91,0,9,12,38);
  cube(main,trim,side*30,66,20,6,24,5);
  cube(main,palette.leather,side*16,49,-22,11,16,6);
  const leg=side<0?m.legL:m.legR,lg=new THREE.Group();leg.add(lg);own(rootGroup,lg);
  cube(lg,palette.leather,0,-31,1,24,10,25);cube(lg,trim,0,-27,12,17,3,3);
  const arm=side<0?m.armL:m.armR,ag=new THREE.Group();arm.add(ag);own(rootGroup,ag);
  cube(ag,trim,0,-4,0,25,12,26);cube(ag,palette.leather,0,-39,4,21,10,23);
 }
 cube(main,palette.bronze,-25,54,20,5,7,3);cube(main,palette.bronze,25,54,20,5,7,3);
 const collar=cube(main,palette.leather,0,99,0,56,10,39);collar.position.y=99;
 const headDecor=new THREE.Group();m.head.add(headDecor);own(rootGroup,headDecor);
 cube(headDecor,trim,0,37,-1,49,5,46);cube(headDecor,palette.dark,0,13,23,22,5,3);
 for(const side of [-1,1])cube(headDecor,trim,side*22,27,0,6,15,42);
 const cape=new THREE.Mesh(capeGeometry,new THREE.MeshStandardMaterial({color:teamColor,roughness:.98,metalness:0,side:THREE.DoubleSide,transparent:false}));cape.castShadow=true;cape.receiveShadow=true;main.add(cape);m.v29Cape=cape;
 const buckle=poly(main,crystalGeometry,trim,0,61,23,6,7,3);buckle.castShadow=false;
 own(rootGroup,contact(rootGroup,74*m.baseScale,68*m.baseScale));
 m.v29Art=main;main.visible=active();headDecor.visible=active();m.v29Extra=[headDecor];
}
r.actorModel=function(...args){const m=oldActorModel(...args);adornActor(m);return m;};
// Cosmetic weapon detail follows the existing weapon mount; attack poses remain untouched.
const oldWeapon=r.setWeapon.bind(r);
r.setWeapon=function(m,type,tint=''){
 if(m?.weaponMesh?.userData?.v29Art){m.weaponMesh.userData.v29Art.removeFromParent();}
 const previous=m.weaponMesh;oldWeapon(m,type,tint);
 const weapon=m.weaponMesh;if(!weapon||weapon===previous)return;
 const decoration=new THREE.Group();weapon.add(decoration);weapon.userData.v29Art=decoration;
 const silver=palette.metal,gold=palette.bronze,ink=palette.dark;
 if(['sword','scimitar','dagger','greatsword'].includes(type)){
  const f=type==='greatsword'?1.5:type==='dagger'?.62:1;
  cube(decoration,silver,0,66*f,8,4,62*f,2);
  cube(decoration,gold,0,20*f,0,34*f,4,12);
  poly(decoration,crystalGeometry,tint?colorMat(tint,.2,.35):gold,0,23*f,9,5,8,5);
 }else if(type==='bow'){
  for(const side of [-1,1]){const limb=cube(decoration,palette.wood,side*9,40,0,5,72,8);limb.rotation.z=side*.17;}
  cube(decoration,palette.ivory,0,40,9,2,94,2);
 }else if(['sniper','rocket'].includes(type)){
  cube(decoration,ink,0,24,14,11,48,5);cube(decoration,silver,0,54,0,6,36,6);cube(decoration,gold,0,39,14,16,6,9);
 }else if(['axe','hammer','mace'].includes(type)){
  cube(decoration,silver,0,75,16,36,11,7);cube(decoration,gold,0,42,0,12,6,12);
 }else if(['trident','spear','shard'].includes(type)){
  poly(decoration,crystalGeometry,tint?colorMat(tint,.25,.18):silver,0,96,0,8,19,8);
 }
 decoration.visible=active();
};
// Existing scene buildings keep every original foundation and door opening.
const oldBuilding=r.buildingModel.bind(r),oldBarracks=r.barracksModel.bind(r);
function adornBuilding(group,type){if(group.userData.v29Art)return group;
 const detail=new THREE.Group();detail.visible=active();group.add(detail);group.userData.v29Art=detail;own(group,detail);
 const stone=palette.stone,timber=palette.wood;
 for(const side of [-1,1]){
  cube(detail,stone,side*62,12,61,13,18,9);
  cube(detail,timber,side*43,45,-56,12,78,10);
 }
 if(type==='tower'||type==='watchpost'){
  cube(detail,palette.bronze,0,162,59,60,7,7);
  const banner=cube(detail,colorMat('#9b4e48'),0,155,63,39,37,3);banner.castShadow=false;
 }else if(type==='forge'){
  cube(detail,palette.metal,-35,52,58,33,14,18);
  for(const x of [-22,0,22])cube(detail,stone,x,68,-52,18,12,12);
 }else if(type==='hospital'){
  for(const x of [-38,38])cube(detail,palette.bronze,x,43,52,7,20,6);
 }else{
  for(const x of [-35,35])cube(detail,palette.bronze,x,85,47,11,16,8);
 }
 own(group,contact(group,186,172));return group;
}
r.buildingModel=function(b,p){const g=oldBuilding(b,p);return adornBuilding(g,b.type);};
r.barracksModel=function(b,p){const g=oldBarracks(b,p);if(g.userData.v29Art)return g;
 const trim=new THREE.Group();trim.visible=active();g.add(trim);g.userData.v29Art=trim;own(g,trim);
 for(let side of [-1,1]){
  const x=side*(b.w/2-95),z=-b.h/2+100;
  cube(trim,palette.wood,x,145,z,13,92,13);cube(trim,palette.bronze,x,194,z,20,10,20);
  const banner=cube(trim,colorMat(side<0?'#6da6ab':'#b37b56'),x+side*19,167,z,31,59,4);banner.castShadow=false;
 }
 return g;};
// More natural debris, wildflower color and dimensional rock scatter with instancing.
const oldFoliage=r.buildFoliage.bind(r);
const instanceMatrix=new THREE.Matrix4(),instPos=new THREE.Vector3(),instScale=new THREE.Vector3(),instQuat=new THREE.Quaternion(),instColor=new THREE.Color();
function seed(a,b){let n=Math.sin(a*127.1+b*311.7)*43758.5453123;return n-Math.floor(n);}
r.buildFoliage=function(cx,cz){const group=oldFoliage(cx,cz);if(!state.detail||r.qualityPreset==='low')return group;
 const rock=new THREE.InstancedMesh(rockGeometry,palette.stone,52),flower=new THREE.InstancedMesh(crystalGeometry,colorMat('#ffffff'),80);
 const span=720,tile=60;let rocks=0,flowers=0;
 for(let j=0;j<12;j++)for(let k=0;k<12;k++){
  const xx=cx*span+(k+.5)*tile,zz=cz*span+(j+.5)*tile;
  if(I.terrainAt(xx,zz).kind!=='land'||this.T.siteCleared(xx,zz)||I.nearestTrail(xx,zz)<90)continue;
  const s=seed(xx*.19,zz*.17),ss=seed(xx*.41,zz*.27),biome=I.biomeAt(xx,zz),h=this.T.heightAtBlock(cx*12+k,cz*12+j);
  if(s>.73&&rocks<52){const size=8+ss*9;instPos.set(xx-cx*span,h+size*.43,zz-cz*span);instScale.set(size,size*.65,size*.84);instanceMatrix.compose(instPos,instQuat,instScale);rock.setMatrixAt(rocks,instanceMatrix);rock.setColorAt(rocks,instColor.set(biome==='Frost'?'#cfdae1':biome==='Desert'?'#b5a17e':biome==='Lava'?'#5f4f4e':'#898c7d'));rocks++;}
  if(biome!=='Lava'&&biome!=='Desert'&&s>.57&&flowers<80){const size=4+ss*5;instPos.set(xx-cx*span,h+7,zz-cz*span);instScale.set(size,8+ss*8,size);instanceMatrix.compose(instPos,instQuat,instScale);flower.setMatrixAt(flowers,instanceMatrix);flower.setColorAt(flowers,instColor.set(biome==='Frost'?'#f0f9ff':['#f5d883','#f8acc7','#d7b2fb','#f1f3e2'][Math.floor(ss*4)]));flowers++;}
 }
 rock.count=rocks;flower.count=flowers;
 for(const mesh of [rock,flower]){mesh.castShadow=false;mesh.receiveShadow=true;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);}
 return group;};
// Two-dimensional caustic movement is visual-only: water mesh positions and collision are unchanged.
const waterTime={value:0};
function animateWaterMaterial(mat){if(!mat||mat.userData.v29Water)return;mat.userData.v29Water=true;
 const original=mat.onBeforeCompile;
 mat.onBeforeCompile=function(sh){original?.(sh);
  sh.uniforms.v29Time=waterTime;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 v29WaterWorld;');
  sh.vertexShader=sh.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nv29WaterWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 v29WaterWorld; uniform float v29Time;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float v29w1=sin(v29WaterWorld.x*.028 + v29Time*.95 + sin(v29WaterWorld.z*.016));
    float v29w2=sin(v29WaterWorld.z*.034 - v29Time*.64 + cos(v29WaterWorld.x*.021));
    float v29foam=pow(max(0.0,v29w1*v29w2),7.0);
    diffuseColor.rgb*=.965 + .07*v29w1*v29w2;
    diffuseColor.rgb+=vec3(.21,.34,.36)*v29foam*.25;
    `);
 };
 mat.customProgramCacheKey=()=> 'ilmpire-v29-water';mat.needsUpdate=true;}
const oldFeatures=r.buildFeatures.bind(r);
r.buildFeatures=function(x,z){const result=oldFeatures(x,z);for(const mesh of this.waterMeshes)animateWaterMaterial(mesh.material);
 // Thin pale shoreline catches the light; it is not a collidable surface.
 for(const lake of I.WATER_LAKES){if(Math.hypot(lake.x-x,lake.y-z)>3000+Math.max(lake.rx,lake.ry)||lake.kind==='ice')continue;
  const ring=new THREE.Mesh(new THREE.RingGeometry(.965,1.02,72),new THREE.MeshBasicMaterial({color:'#d4eee1',transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.scale.set(lake.rx,lake.ry,1);ring.position.set(lake.x,-10.5,lake.y);this.featureGroup.add(ring);
 }
 return result;};
// Atmospheric particles use a single point cloud rather than many draw calls.
const fleckCanvas=document.createElement('canvas');fleckCanvas.width=32;fleckCanvas.height=32;
const fc=fleckCanvas.getContext('2d');const rg=fc.createRadialGradient(16,16,1,16,16,15);rg.addColorStop(0,'rgba(255,255,255,1)');rg.addColorStop(.5,'rgba(255,255,255,.5)');rg.addColorStop(1,'rgba(255,255,255,0)');fc.fillStyle=rg;fc.fillRect(0,0,32,32);
const fleckTex=new THREE.CanvasTexture(fleckCanvas),fleckPositions=new Float32Array(180*3),fleckData=[];
for(let j=0;j<180;j++){const x=seed(j+1,2)*1700-850,y=seed(j+2,3)*560-50,z=seed(j+3,7)*1700-850;fleckPositions.set([x,y,z],j*3);fleckData.push({x,y,z,s:seed(j,21)});}
const fleckGeo=new THREE.BufferGeometry();fleckGeo.setAttribute('position',new THREE.BufferAttribute(fleckPositions,3));fleckGeo.setDrawRange(0,0);
const fleckMaterial=new THREE.PointsMaterial({color:'#dcebbf',size:10,map:fleckTex,transparent:true,opacity:.48,depthWrite:false,blending:THREE.NormalBlending,sizeAttenuation:true,fog:true});
const flecks=new THREE.Points(fleckGeo,fleckMaterial);flecks.frustumCulled=false;r.scene.add(flecks);
const weatherStyles={Forest:['#d8edb0',.39,8],Meadow:['#ecf1ad',.32,7],Desert:['#e6c48d',.33,11],Frost:['#effaff',.65,13],Lava:['#ffae75',.43,12]};
let weatherMark=0;
function updateWeather(biome){const q=r.qualityPreset,num=state.weather&&!state.reduceMotion?q==='ultra'?160:q==='high'?110:q==='medium'?55:0:0;
 flecks.visible=num>0;if(!num)return;
 fleckGeo.setDrawRange(0,num);
 const cfg=weatherStyles[biome]||['#e4edc1',.30,8];fleckMaterial.color.set(cfg[0]);fleckMaterial.opacity=cfg[1];fleckMaterial.size=cfg[2];
 const gY=r.groundHeight(r.smoothTarget.x,r.smoothTarget.z);flecks.position.set(r.smoothTarget.x,gY+80,r.smoothTarget.z);
 if(r.clock-weatherMark<.055)return;const dt=Math.min(.10,r.clock-weatherMark);weatherMark=r.clock;
 for(let j=0;j<num;j++){const d=fleckData[j],v=(d.s-.5)*2;
  d.x+=dt*(biome==='Desert'?35:7+v*12);d.z+=dt*(biome==='Lava'?28:4+v*8);d.y+=dt*(biome==='Frost'?-21:biome==='Desert'?2:4);
  if(d.x>850)d.x=-850;if(d.x< -850)d.x=850;if(d.z>850)d.z=-850;if(d.z< -850)d.z=850;
  if(d.y>520)d.y=-50;if(d.y< -50)d.y=520;
  const i=j*3;fleckPositions[i]=d.x;fleckPositions[i+1]=d.y;fleckPositions[i+2]=d.z;
 }
 fleckGeo.attributes.position.needsUpdate=true;
}
// Add layered fog and a biome-colored horizon to the already existing clock cycle.
const envColors={Forest:{fog:'#a4c2b4',top:'#6d9fca',mid:'#b1d5c8',bot:'#d2e4b7'},Desert:{fog:'#e1c6a5',top:'#6c9ec8',mid:'#e1c59e',bot:'#f7d7a8'},Frost:{fog:'#c8e0ed',top:'#6b95c9',mid:'#bedbed',bot:'#e9f4fc'},Lava:{fog:'#b39b90',top:'#646076',mid:'#b28276',bot:'#d9a08b'},Meadow:{fog:'#b9d3c6',top:'#78a9d8',mid:'#b6d7de',bot:'#d7e6c0'}};
const cFog=new THREE.Color(),cTop=new THREE.Color(),cMid=new THREE.Color(),cBot=new THREE.Color();
const sunrise=new THREE.Color('#efb881'),sunset=new THREE.Color('#e7a38b'),nightTop=new THREE.Color('#111a34'),nightMid=new THREE.Color('#253b56'),nightBot=new THREE.Color('#5a5a72');
let frame=0,lastBiome='';
function renderAtmosphere(){const biome=I.biomeAt(r.smoothTarget.x,r.smoothTarget.z)||'Meadow',palette=envColors[biome]||envColors.Meadow;
 const clock=Date.now()%600000,night=clock>=390000,daylight=Math.min(1,clock/68000,Math.max(0,(390000-clock)/55000));
 const dusk=clock<100000?Math.max(0,1-clock/100000):clock>320000&&clock<390000?Math.min(1,(clock-320000)/70000):0;
 const warm=night?0:Math.max(0,Math.min(1,dusk));
 const desiredTop=cTop.set(palette.top);const desiredMid=cMid.set(palette.mid),desiredBot=cBot.set(palette.bot),desiredFog=cFog.set(palette.fog);
 if(night){desiredTop.lerp(nightTop,.92);desiredMid.lerp(nightMid,.82);desiredBot.lerp(nightBot,.65);desiredFog.lerp(nightMid,.62);}
 else {desiredMid.lerp(sunrise,warm*.45);desiredBot.lerp(sunset,warm*.72);desiredFog.lerp(sunrise,warm*.28);}
 const blend=state.ambience?.045:.03;
 if(state.ambience){r.scene.fog.color.lerp(desiredFog,blend);r.sky.material.uniforms.top.value.lerp(desiredTop,blend);r.sky.material.uniforms.mid.value.lerp(desiredMid,blend);r.sky.material.uniforms.bot.value.lerp(desiredBot,blend);
  r.sun.color.lerp(new THREE.Color(night?'#a9b9f3':warm>.22?'#ffc48f':'#ffe5c5'),.045);
  r.fill.color.lerp(new THREE.Color(night?'#779dc2':biome==='Lava'?'#e0a38c':'#b9d5ef'),.045);
  r.hemi.groundColor.lerp(new THREE.Color(biome==='Frost'?'#7f9caa':biome==='Desert'?'#94805e':biome==='Lava'?'#5f4645':'#5e7652'),.035);
  // Biome haze shifts near/far planes without impacting physics, AI or view distance for targeting.
  const far={Forest:6100,Desert:6850,Frost:5600,Lava:5300,Meadow:6500}[biome];
  const presetFar={low:.79,medium:.91,high:1,ultra:1.11}[r.qualityPreset]||.85;
  r.scene.fog.far+=(far*presetFar-r.scene.fog.far)*.025;
  r.scene.fog.near+=(Math.max(1650,far*.38)-r.scene.fog.near)*.025;
 }
 waterTime.value=state.water&&!state.reduceMotion?r.clock:0;
 updateWeather(biome);
 const enabled=active();
 if(++frame%15===0){for(const rec of r.entities.values()){
  const m=rec.model;
  if(rec.type==='actor'&&m?.v29Art){m.v29Art.visible=enabled;for(const x of m.v29Extra||[])x.visible=enabled;
    const moving=m.movePhase||0;
    if(m.v29Cape)m.v29Cape.rotation.z=state.reduceMotion?0:Math.sin(r.clock*1.9+m.born)*.055+Math.sin(moving)*.025;
  }else if(rec.type==='node'&&m?.userData?.v29Decor)m.userData.v29Decor.visible=enabled;
  else if((rec.type==='building'||rec.type==='barracks')&&m?.userData?.v29Art)m.userData.v29Art.visible=enabled;
  if(m?.weaponMesh?.userData?.v29Art)m.weaponMesh.userData.v29Art.visible=enabled;
 }}
}
const previousRender=gl.render.bind(gl);
gl.render=function(scene,camera){if(scene===r.scene&&!r.contextLost){try{renderAtmosphere();}catch(e){if(!state.lastError)state.lastError=String(e);}}return previousRender(scene,camera);};
// Optional user-facing art and accessibility settings.
const settingsHost=document.querySelector('.v28-cinematic-settings')||document.querySelector('.v27-performance-config')||document.querySelector('#settingsModal .modal-card');
const controls=document.createElement('section');controls.className='v29-settings';controls.setAttribute('aria-label','World art and accessibility');
controls.innerHTML='<h3>✧ WORLD ART & ATMOSPHERE</h3><label>Detailed character and resource models <input type="checkbox" data-v29="detail"></label><label>Biome weather and floating particles <input type="checkbox" data-v29="weather"></label><label>Animated water highlights <input type="checkbox" data-v29="water"></label><label>Biome skies, haze and color <input type="checkbox" data-v29="ambience"></label><label>Solid HUD backgrounds <input type="checkbox" data-v29="opaque"></label><label>Reduce environment motion <input type="checkbox" data-v29="reduceMotion"></label><small>Cosmetic visuals only. Lower presets reduce extra scenery automatically. High and Ultra also offer the existing optional cinematic glow and screen-space effects.</small><div class="v29-status" role="status" aria-live="polite"></div>';
if(settingsHost?.classList.contains('modal-card'))settingsHost.append(controls);else settingsHost?.insertAdjacentElement('afterend',controls);
const controlsMap={};for(const el of controls.querySelectorAll('input')){const key=el.dataset.v29;controlsMap[key]=el;el.checked=state[key];el.addEventListener('change',()=>{state[key]=el.checked;persist();syncUI();});}
const mediaReduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');if(mediaReduced?.matches&&!Object.prototype.hasOwnProperty.call(saved,'reduceMotion')){state.reduceMotion=true;controlsMap.reduceMotion.checked=true;}
function syncUI(){document.body.classList.toggle('v29-low-transparency',state.opaque);const text=r.qualityPreset==='low'?'Low · streamlined visual details':r.qualityPreset==='medium'?'Medium · subtle art and weather':'High/Ultra · full atmospheric detail';controls.querySelector('.v29-status').textContent=text;
 if(!state.detail)for(const rec of r.entities.values()){const g=rec.model?.userData?.v29Decor||rec.model?.v29Art;if(g)g.visible=false;}
}
const qualitySelect=document.getElementById('v26GraphicsPreset');qualitySelect?.addEventListener('change',()=>{syncUI();r.featureKey='';});
const oldQuality=root.__ilmpireV26?.apply;if(oldQuality)root.__ilmpireV26.apply=function(q){const out=oldQuality(q);syncUI();r.featureKey='';return out;};
const oldDispose=r.dispose.bind(r);r.dispose=function(){r.scene.remove(flecks);boxGeometry.dispose();rockGeometry.dispose();crystalGeometry.dispose();capeGeometry.dispose();shadowGeo.dispose();shadowMat.dispose();shadowTexture.dispose();fleckGeo.dispose();fleckMaterial.dispose();fleckTex.dispose();return oldDispose();};
syncUI();root.__ilmpireV29={get settings(){return {...state};},get stats(){return {biome:I.biomeAt(r.smoothTarget.x,r.smoothTarget.z),decorated:r.entities.size,weatherParticles:fleckGeo.drawRange.count,preset:r.qualityPreset,error:state.lastError||null};},set(key,value){if(!(key in controlsMap))return false;controlsMap[key].checked=!!value;controlsMap[key].dispatchEvent(new Event('change'));return true;}};
})();
</script>