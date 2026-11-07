<script id="ilmpire-v30-sentinel-integration">
/* V30: The user-provided Voxel Sentinel is the playable hero model.
   Hero physics, hitboxes, inventory, equipment stats and network actions are unchanged.
   The original renderer continues driving all game actors and animations. */
(()=>{'use strict';
const root=globalThis, THREE=root.THREE, app=root.__ilmpireTest;
if(!THREE||!app?.renderer)return;
const r=app.renderer;
function makeSentinel(){
function material(color, roughness=.8, metalness=0, options={}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading:true, ...options });
}
const M = {
  skin: material('#dca77b', .86), skinLight: material('#e6bc92', .86),
  blue: material('#416f96', .77, .14), blueLight: material('#5b8eae', .75, .12),
  blueDark: material('#294f70', .88, .05), cloth: material('#325a80', .94),
  cape: material('#294f7c', .94), cape2: material('#315e86', .93),
  gold: material('#d6aa48', .38, .58), goldLight: material('#f0ca68', .34, .52),
  steel: material('#b8c8cc', .30, .69), steelLight: material('#e0edef', .26, .55),
  darkSteel: material('#617783', .46, .51),
  leather: material('#61432f', .95), leatherLight: material('#896042', .92),
  hair: material('#533b2e', .96), eyes: material('#162d34', .6),
  eyeWhite: material('#f2e9d9', .95), mouth: material('#825546', .95),
  gem: material('#64d9df', .20, .15, {emissive:'#4ccfe2', emissiveIntensity:.65})
};

// All pieces use the same parent/material/size/position function signature.
function cube(parent, mat, size, position, rotation=[0,0,0]) {
  const piece = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  piece.position.set(...position);
  piece.rotation.set(...rotation);
  piece.castShadow = true;
  piece.receiveShadow = true;
  parent.add(piece);
  return piece;
}

const hero = new THREE.Group();

const body = new THREE.Group();
hero.add(body);

// Voxel cape: overlapping strips, a scalloped hem, and a gold clasp.
const cape = new THREE.Group();
cape.position.set(0, 1.36, -.235);
body.add(cape);
for (let col=-3; col<=3; col++) {
  const color = col % 2 ? M.cape : M.cape2;
  for (let row=0; row<8; row++) {
    const taper = row > 5 ? Math.abs(col) * .011 : 0;
    cube(cape, color, [.145, .115, .063], [col*.133, -.11-row*.105 + taper, -.01 - row*.015], [0, 0, col*.01]);
  }
}
cube(cape, M.gold, [.42,.075,.08], [0,.01,.06]);

// Boots, legs, shin guards, and articulated knee plates.
const legs = [];
for (const side of [-1, 1]) {
  const leg = new THREE.Group();
  leg.position.set(side*.195, .76, 0);
  body.add(leg);
  cube(leg, M.blueDark, [.27,.39,.29], [0,-.17,0]);
  cube(leg, M.steel, [.27,.14,.30], [0,-.39,.035]);
  cube(leg, M.gold, [.255,.055,.31], [0,-.35,.055]);
  cube(leg, M.blue, [.25,.29,.28], [0,-.54,.015]);
  cube(leg, M.leather, [.295,.17,.36], [0,-.70,.062]);
  cube(leg, M.darkSteel, [.30,.055,.38], [0,-.765,.075]);
  cube(leg, M.gold, [.245,.045,.29], [0,-.62,.035]);
  legs.push(leg);
}

// Torso, breastplate, side panels, belt, and layered insignia.
cube(body, M.blueDark, [.65,.70,.37], [0,1.13,0]);
cube(body, M.blue, [.56,.56,.43], [0,1.15,.025]);
cube(body, M.blueLight, [.14,.47,.045], [0,1.18,.255]);
for (const side of [-1,1]) {
  cube(body, M.blueDark, [.17,.43,.055], [side*.20,1.15,.245]);
  cube(body, M.gold, [.072,.28,.043], [side*.275,1.15,.26]);
}
cube(body, M.gold, [.67,.072,.46], [0,1.46,.025]);
cube(body, M.gold, [.64,.07,.46], [0,.89,.025]);
cube(body, M.leather, [.66,.13,.48], [0,.81,.02]);
cube(body, M.gold, [.16,.15,.05], [0,.81,.268]);
cube(body, M.blueDark, [.072,.07,.056], [0,.81,.307]);
cube(body, M.goldLight, [.16,.16,.055], [0,1.20,.263]);
cube(body, M.gem, [.085,.085,.069], [0,1.20,.307]);
for(let i=0;i<3;i++){
  cube(body,M.steel,[.035,.035,.03],[-.13+i*.13,.975,.263]);
}

// Neck, face, eyebrows, and a separate helmet that can turn gently.
const head = new THREE.Group();
head.position.set(0, 1.76, 0);
body.add(head);
cube(head, M.skin, [.23,.19,.23], [0,-.25,0]);
cube(head, M.skinLight, [.43,.42,.41], [0,-.03,0]);
cube(head, M.hair, [.445,.13,.43], [0,.19,-.014]);
for (const side of [-1,1]) {
  cube(head, M.hair, [.075,.22,.38], [side*.232,-.04,-.009]);
  cube(head, M.eyeWhite, [.112,.073,.024], [side*.106,.025,.221]);
  cube(head, M.eyes, [.046,.060,.028], [side*.112,.018,.241]);
  cube(head, M.hair, [.12,.029,.03], [side*.108,.100,.231]);
  cube(head, M.steel, [.075,.28,.39], [side*.235,.04,-.02]);
}
cube(head, M.skin, [.08,.085,.052], [0,-.064,.234]);
cube(head, M.mouth, [.13,.025,.025], [0,-.14,.224]);
cube(head, M.darkSteel, [.51,.20,.49], [0,.22,0]);
cube(head, M.steel, [.52,.09,.50], [0,.28,0]);
cube(head, M.gold, [.53,.075,.51], [0,.145,0]);
cube(head, M.goldLight, [.10,.15,.10], [0,.37,0]);
for (const x of [-.17,.17]) cube(head, M.gold, [.085,.11,.085], [x,.365,0]);
cube(head, M.gold, [.075,.20,.064], [0,.07,.264]);

// Shoulder-to-hand groups pivot naturally as the hero idles.
const arms = [];
for (const side of [-1,1]) {
  const arm = new THREE.Group();
  arm.position.set(side*.44,1.40,0);
  body.add(arm);
  cube(arm, M.blueDark, [.29,.31,.31], [side*.04,-.14,0]);
  cube(arm, M.steel, [.35,.14,.35], [side*.04,.01,.01]);
  cube(arm, M.gold, [.36,.065,.355], [side*.04,-.066,.016]);
  cube(arm, M.blue, [.235,.27,.255], [side*.055,-.38,0]);
  cube(arm, M.steel, [.25,.13,.268], [side*.055,-.54,.015]);
  cube(arm, M.gold, [.26,.052,.28], [side*.055,-.58,.02]);
  cube(arm, M.skin, [.21,.19,.22], [side*.055,-.67,.035]);
  for(let f=-1;f<=1;f++) cube(arm,M.skin,[.060,.095,.07],[side*.055+f*.065,-.763,.08]);
  arms.push(arm);
}

// Raised rim, central face and metal boss on the left forearm.
const shield = new THREE.Group();
shield.position.set(-.20,-.48,.23);
shield.rotation.y = -.20;
arms[0].add(shield);
cube(shield, M.gold, [.49,.64,.07], [0,0,0]);
cube(shield, M.blueDark, [.42,.57,.081], [0,0,.034]);
cube(shield, M.blue, [.33,.47,.09], [0,.018,.078]);
cube(shield, M.gold, [.12,.37,.10], [0,.018,.125]);
cube(shield, M.steelLight, [.165,.17,.11], [0,.035,.15]);
for (const x of [-.17,.17]) for(const y of [-.22,.23])
  cube(shield, M.goldLight,[.045,.045,.04],[x,y,.097]);

// A separate multi-piece sword hangs from the right hand.
const sword = new THREE.Group();
sword.position.set(.055,-.67,.08);
sword.rotation.z = -1.10;
arms[1].add(sword);
cube(sword, M.leather, [.09,.32,.09], [0,.02,0]);
cube(sword, M.gold, [.31,.075,.115], [0,.18,0]);
cube(sword, M.steel, [.14,.84,.073], [0,.645,0]);
cube(sword, M.steelLight, [.033,.78,.03], [0,.66,.051]);
cube(sword, M.steelLight, [.10,.15,.077], [0,1.12,0], [0,0,Math.PI/4]);
cube(sword, M.gold, [.12,.105,.12], [0,-.19,0]);


 // The grip is a real location in the right hand's local coordinates.
 const grip=new THREE.Group();grip.position.set(.055,-.67,.08);arms[1].add(grip);
 const localHilt=new THREE.Vector3(0,.02,0);
 return {hero,body,head,legs,arms,cape,shield,sword,grip,localHilt};
}
const previousActorModel=r.actorModel.bind(r);
r.actorModel=function(kind,team,variant,name){
 const m=previousActorModel(kind,team,variant,name);
 if(team!=='hero'||kind!=='hero')return m;
 const sent=makeSentinel();
 // Model unit conversion: Sentinel height ~2.2 units -> existing hero ~160 units.
 sent.hero.scale.setScalar(73);
 m.body.add(sent.hero);
 // Keep the game's joints and hitboxes alive, but hide their old block meshes.
 m.body.traverse(o=>{if(o.isMesh && o.material===m.mat)o.visible=false;});
 if(m.v29Art)m.v29Art.visible=false;
 if(m.v29Extra)for(const g of m.v29Extra)g.visible=false;
 m.v30Sentinel=sent;
 return m;
};
const previousActor=r.actor.bind(r);
r.actor=function(key,u,team,kind,name,variant){
 const m=previousActor(key,u,team,kind,name,variant);
 const sent=m?.v30Sentinel;
 if(!sent)return m;
 // Original two-hand bones still update internally but never overlay the Sentinel.
 for(const a of m.twoHand.armParts)for(const piece of Object.values(a))piece.visible=false;
 const move=!!u?.walking||Math.hypot((u?.x??0)-(m.v30LastX??(u?.x??0)),(u?.y??0)-(m.v30LastZ??(u?.y??0)))>1.0;
 m.v30LastX=u?.x??0;m.v30LastZ=u?.y??0;
 const t=r.clock,phase=m.movePhase||0,step=move?Math.sin(phase)*.32:0;
 const attack=Math.min(1,Math.max(0,Number(u?.punchRemaining||0)/.25,m.swingT||0));
 sent.legs[0].rotation.x=step;sent.legs[1].rotation.x=-step;
 sent.arms[0].rotation.x=-step*.32+.02;
 sent.arms[1].rotation.x=step*.16-.04-attack*.45;
 sent.arms[1].rotation.z=-.07-attack*.17;
 sent.head.rotation.y=Math.sin(t*.55)*.028;
 sent.head.rotation.x=Math.sin(t*1.35)*.010;
 sent.cape.rotation.x=-.04+Math.sin(t*1.7)*.025+(move?Math.sin(phase)*.03:0);
 sent.sword.rotation.z=-1.10-attack*.64;
 sent.sword.rotation.x=.04+attack*.12;
 const weapon=m.weaponType||'hammer';
 const useDetailedSword=weapon==='sword';
 sent.sword.visible=useDetailedSword;
 sent.shield.visible=['sword','hammer','dagger'].includes(weapon);
 // Reparent the game-owned weapon mount to the actual Sentinel hand.
 // The game still controls which weapon is equipped and applies all gameplay rules.
 if(m.weapon.parent!==sent.arms[1]){m.weapon.removeFromParent();sent.arms[1].add(m.weapon);}
 m.weapon.position.set(sent.grip.position.x,sent.grip.position.y,sent.grip.position.z);
 m.weapon.rotation.set(0,0,weapon==='bow'?-1.25:-1.10);
 m.weapon.scale.setScalar(1/73);
 m.weapon.visible=!useDetailedSword;
 // Contact / hit-tests can query the precise sword hilt to hand alignment.
 sent.hero.updateWorldMatrix(true,true);
 sent.handGripDistance=sent.grip.getWorldPosition(new THREE.Vector3()).distanceTo(
   sent.sword.localToWorld(sent.localHilt.clone()));
 return m;
};
// All modifications are cosmetic. Expose a small test surface for visual regression.
root.__ilmpireV30={version:'30.1',get hero(){return r.entities.get('hero:local')?.model?.v30Sentinel||null;},
 get status(){const h=r.entities.get('hero:local')?.model;return {present:!!h?.v30Sentinel,
 weapon:h?.weaponType||null,gripDistance:h?.v30Sentinel?.handGripDistance??null,
 rendererError:root.__ilmpireV29?.stats?.error||null};}};
})();
</script>