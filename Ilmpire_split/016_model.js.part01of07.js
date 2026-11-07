<script>/* ===== model.js ===== */
/* Ilmpire's offline playtest rules. No canvas, DOM, storage or network code here.
   Values in CONFIG are deliberately provisional; see NOTES.md. */
(function (root) {
  'use strict';
  const Ilmpire = root.Ilmpire = root.Ilmpire || {};
  const CONFIG = Object.freeze({
    // Short-session test balance: 4.6x hero speed, quicker unit orders and construction.
    heroSpeed: 960, heroRadius: 30, punchSeconds: 0.22,
    soldierSpeed: 290, soldierRadius: 23, soldierLimit: 12,
    recruitSeconds: 0.8, soldierCost: Object.freeze({wood: 10, scrap: 7}),
    barracksCost: Object.freeze({wood:20,stone:10}),barracksSeconds:2,
    barracksWidth:840,barracksHeight:650,barracksWall:26,barracksDoor:210,buildRange:2000,worldLimit:21504,
    punchHitDelay: 0.08, punchReach: 53, punchYield: 5,
    nodeCapacity: 30, nodeRegrowSeconds: 20, gatherGap: 34, gridSize: 30
  });
  const RESOURCE_TYPES = Object.freeze(['wood','stone','scrap','metal','aquite','lavite','solargold','cryo','herbs','quartz','obsidian','relic']);
  const RARE_RESOURCE_INFO = Object.freeze({
    aquite:{name:'Aquite',color:'#58d7f5',zone:'River',desc:'River crystals used to train amphibious Aqua Guards'},
    lavite:{name:'Lavite',color:'#ff775e',zone:'Lava',desc:'Volcanic cores used to train heavy Lava Guards'},
    solargold:{name:'Solar-Gold',color:'#f7c965',zone:'Desert',desc:'Desert catalysts used to train fast Sun Scouts'},
    cryo:{name:'Cryo-Crystal',color:'#b6dbff',zone:'Frost',desc:'Glacial crystals used to train Frost Guards'},
    herbs:{name:'Wild Herbs',color:'#7fee9b',zone:'Forest and Plains',desc:'Medicinal plants for crafting health packs'},
    quartz:{name:'Quartz',color:'#e4c5fd',zone:'Desert and Frost',desc:'Resonant stone for workshops and advanced tools'},
    obsidian:{name:'Obsidian',color:'#b98eb3',zone:'Lava',desc:'Volcanic glass for strongholds and war banners'},
    relic:{name:'Ancient Relic',color:'#ffe099',zone:'Plains',desc:'Scavenged ancient technology for legendary gear'}
  });
  const TROOP_TYPES=Object.freeze({
    standard:Object.freeze({label:'Standard Soldier',cost:{wood:10,scrap:7},speed:1,description:'Balanced basic infantry'}),
    scout:Object.freeze({label:'Speed Scout',cost:{wood:7,scrap:10},speed:1.55,description:'Very fast scouting unit'}),
    shield:Object.freeze({label:'Shield Soldier',cost:{wood:14,stone:10,metal:4},speed:.78,description:'Heavy defensive melee infantry'}),
    aqua:Object.freeze({label:'Aqua Guard',cost:{wood:8,metal:5,aquite:12},speed:1.22,description:'Amphibious frost guard, faster through rivers'}),
    lava:Object.freeze({label:'Lava Guard',cost:{stone:8,metal:8,lavite:12},speed:.95,description:'Heavy infantry inflicting burning attacks'}),
    sun:Object.freeze({label:'Sun Scout',cost:{metal:8,scrap:8,solargold:10},speed:1.75,description:'Fast Solar-Gold ranged scout'}),
    frost:Object.freeze({label:'Frost Guard',cost:{metal:6,stone:8,cryo:12},speed:1.10,description:'Cryo-powered elite infantry'}),
    archer:Object.freeze({label:'Archer',cost:{wood:13,scrap:9},speed:1.02,description:'Bow specialist: attacks NPCs from up to 420 units'}),
    firearcher:Object.freeze({label:'Fire Archer',cost:{wood:12,metal:6,lavite:8},speed:.94,description:'Long-range flaming arrows inflict burning damage'}),
    frostarcher:Object.freeze({label:'Frost Archer',cost:{wood:12,metal:6,cryo:8},speed:.96,description:'Long-range freezing arrows slow enemies'})
  });
  const INITIAL_NODES = Object.freeze([
    Object.freeze({id:'wood-1', type:'wood', x:-135, y:-145, radius:33}),
    Object.freeze({id:'stone-1', type:'stone', x:125, y:-145, radius:30}),
    Object.freeze({id:'scrap-1', type:'scrap', x:152, y:118, radius:29}),
    Object.freeze({id:'metal-1', type:'metal', x:-115, y:158, radius:28})
  ]);
  // Compact 13,600 x 13,600 test world: 25 evenly spaced resource groves.
  // Deposit order must be identical for every multiplayer client in this v4 room.
  const GROVE_PITCH=2400;
  // 10.001x original playable land area: (2*21504)^2 / (2*6800)^2.
  // Legacy central grove indices 0..24 stay identical, so existing saves and claims survive.
  const legacyGroves=Array.from({length:25},(_,i)=>Object.freeze([((i%5)-2)*GROVE_PITCH,(Math.floor(i/5)-2)*GROVE_PITCH]));
  const frontierGroves=[];
  for(let gy=-7;gy<=7;gy++)for(let gx=-7;gx<=7;gx++){
    if(Math.abs(gx)<=2&&Math.abs(gy)<=2)continue;
    frontierGroves.push(Object.freeze([gx*GROVE_PITCH,gy*GROVE_PITCH]));
  }
  const GROVE_CENTERS=Object.freeze([...legacyGroves,...frontierGroves]);
  // Five themed frontier regions. Specialist nodes follow their terrain;
  // wood/stone/scrap/metal remain available in every region for approachability.
  const BIOMES=Object.freeze([
    Object.freeze({name:'Forest',fill:'#4f8055',rare:'aquite'}),
    Object.freeze({name:'Lava',fill:'#88524c',rare:'lavite'}),
    Object.freeze({name:'Desert',fill:'#a88e60',rare:'solargold'}),
    Object.freeze({name:'Frost',fill:'#7f9ea6',rare:'cryo'}),
    Object.freeze({name:'Plains',fill:'#79996b',rare:null})
  ]);
  // Adjacent territories form coherent landscapes, rather than checkerboards.
  // Central Plains provide a crossroads between Forest, Lava, Desert and Frost.
  const REGIONS=Object.freeze(GROVE_CENTERS.map(([x,y],i)=>{
    const col=x/GROVE_PITCH,row=y/GROVE_PITCH,plains=col===0||row===0;
    const biome=plains?BIOMES[4]:BIOMES[row<0?(col<0?0:1):(col<0?2:3)];
    // Original rare sites retain their index and materials; outer territories add new deposits.
    const borderRare={7:'aquite',11:'solargold',13:'lavite',17:'cryo'}[i];
    return Object.freeze({index:i,x,y,...biome,...(borderRare?{rare:borderRare}:{})});
  }));
  /* The capturable DISTRICT GRID is square, but the land is not. Each biome is
     a smoothly warped, interconnected region crossing district boundaries. This
     is deterministic on every browser and uses no RNG or network messages. */
  const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
  const landscapeWeights=(x,y)=>{
    const wx=x+510*Math.sin(y/1200+.42)+195*Math.sin((x+y)/655);
    const wy=y+490*Math.sin(x/1320-.45)-160*Math.sin((x-y)/560);
    const xp=smooth(-760,760,wx),yp=smooth(-760,760,wy);
    // Central green corridors bend through neighboring districts, rather than
    // creating a plus-shaped block with straight borders.
    const dist=Math.min(Math.abs(wx),Math.abs(wy));
    const outer=smooth(550,1380,dist);
    return [(1-xp)*(1-yp)*outer,xp*(1-yp)*outer,(1-xp)*yp*outer,xp*yp*outer,1-outer];
  };
  const BIOME_RGB=Object.freeze([[72,121,76],[133,79,70],[172,143,96],[119,153,162],[120,153,102]]);
  const biomeColorAt=(x,y)=>{
    const w=landscapeWeights(x,y),noise=5*Math.sin(x/169+y/199)+3*Math.sin(x/71-y/83);
    const rgb=[0,1,2].map(ch=>Math.max(0,Math.min(255,Math.round(w.reduce((acc,weight,i)=>acc+weight*BIOME_RGB[i][ch],0)+noise))));
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  };
  const biomeAt=(x,y)=>{
    const weights=landscapeWeights(x,y);let index=0;
    for(let i=1;i<weights.length;i++)if(weights[i]>weights[index])index=i;
    return BIOMES[index].name;
  };
  // Winding compacted-earth trade routes connect EVERY orthogonally adjacent
  // district: 20 east/west + 20 north/south. Roads are independent of biome
  // and form a real connected network instead of stopping at square borders.
  const regionByGrid=new Map(REGIONS.map(r=>[r.x/GROVE_PITCH+','+r.y/GROVE_PITCH,r]));
  const DISTRICT_ROADS=Object.freeze(REGIONS.flatMap(r=>{
    const ix=r.x/GROVE_PITCH,iy=r.y/GROVE_PITCH,out=[];
    const east=regionByGrid.get((ix+1)+','+iy),south=regionByGrid.get(ix+','+(iy+1));
    if(east)out.push(Object.freeze({a:r.index,b:east.index,vertical:false,seed:r.index+1}));
    if(south)out.push(Object.freeze({a:r.index,b:south.index,vertical:true,seed:r.index+45}));
    return out;
  }));
  const roadPoint=(road,t)=>{
    const a=REGIONS[road.a],b=REGIONS[road.b],seed=road.seed;
    const bend=Math.sin(Math.PI*t)*(205*Math.sin(2*Math.PI*t+seed*.73)+74*Math.sin(4*Math.PI*t-seed*.41));
    return {x:a.x+(b.x-a.x)*t+(road.vertical?bend:0),
            y:a.y+(b.y-a.y)*t+(road.vertical?0:bend)};
  };
  // Spatial index: terrain queries occur for every moving unit each tick.
  // Precompute exactly the same 14-segment road geometry and only test
  // segments within 100 world units of the queried position.
  const TRAIL_CELL=320,TRAIL_BUCKETS=new Map();
  for(const road of DISTRICT_ROADS){
    let prev=roadPoint(road,0);
    for(let k=1;k<=14;k++){
      const next=roadPoint(road,k/14),dx=next.x-prev.x,dy=next.y-prev.y;
      const seg={x:prev.x,y:prev.y,dx,dy,mag:dx*dx+dy*dy};
      const ax=Math.floor((Math.min(prev.x,next.x)-270)/TRAIL_CELL),bx=Math.floor((Math.max(prev.x,next.x)+270)/TRAIL_CELL);
      const ay=Math.floor((Math.min(prev.y,next.y)-270)/TRAIL_CELL),by=Math.floor((Math.max(prev.y,next.y)+270)/TRAIL_CELL);
      for(let gx=ax;gx<=bx;gx++)for(let gy=ay;gy<=by;gy++){
        const key=gx+','+gy;let bucket=TRAIL_BUCKETS.get(key);
        if(!bucket){bucket=[];TRAIL_BUCKETS.set(key,bucket);}bucket.push(seg);
      }
      prev=next;
    }
  }
  const nearestTrail=(x,y)=>{
    const candidates=TRAIL_BUCKETS.get(Math.floor(x/TRAIL_CELL)+','+Math.floor(y/TRAIL_CELL));
    if(!candidates)return Infinity;
    let nearest=Infinity;
    for(const seg of candidates){
      const t=Math.max(0,Math.min(1,((x-seg.x)*seg.dx+(y-seg.y)*seg.dy)/seg.mag));
      const d=Math.hypot(x-seg.x-seg.dx*t,y-seg.y-seg.dy*t);
      if(d<nearest)nearest=d;
    }
    return nearest;
  };
  // Spawn in one of the nine central regions: enough separation without
  // making the first multiplayer encounter a cross-map expedition.
  const SPAWN_GROVES=Object.freeze([6,7,8,11,12,13,16,17,18]);
  /* ── Living terrain: identical on every browser, independent of server ticks. ──
     World-scale river, connected forest tributaries, lakes, geothermal pools and
     plank bridges share this one collision/speed query with the renderer/map.
     NO random() calls: the water edge never shifts between online clients. */
  const RIVER_BRIDGE_Y=Object.freeze([-5650,-4800,-3550,-2400,-1150,0,1200,2400,3620,4800,5620]);
  const riverX=y=>1510+235*Math.sin(y/1060)+135*Math.sin(y/365+.9);
  const creekY=(r,x)=>r.y-490+76*Math.sin(x/560+.3);
  const WATER_LAKES=Object.freeze(REGIONS.filter(r=>(r.index<25||r.index%13===0)&&['Forest','Plains','Desert','Frost'].includes(r.name)).map(r=>Object.freeze({
    x:r.x+555,y:r.y+530,rx:r.name==='Plains'?290:230,ry:r.name==='Plains'?225:176,
    kind:r.name==='Frost'?'ice':r.name==='Desert'?'oasis':'lake',region:r.index
  })));
  const CREEK_BRIDGES=Object.freeze(REGIONS.filter(r=>r.index<25&&r.name==='Forest').flatMap(r=>[r.x+305,r.x].map(x=>Object.freeze({x,y:creekY(r,x),axis:'y'}))));
  const MAIN_BRIDGES=Object.freeze(RIVER_BRIDGE_Y.map(y=>Object.freeze({x:riverX(y),y,axis:'x'})));
  const WATER_BRIDGES=Object.freeze([...MAIN_BRIDGES,...CREEK_BRIDGES]);
  const nearbyRegion=(x,y)=>regionByGrid.get(Math.round(x/GROVE_PITCH)+','+Math.round(y/GROVE_PITCH))||null;
  function terrainAt(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y))return {kind:'land',depth:0};
    // The whole bridge deck is dry, fast ground; its geometry is also drawn.
    for(const b of WATER_BRIDGES)if(Math.abs(x-b.x)<(b.axis==='x'?198:92)&&Math.abs(y-b.y)<(b.axis==='y'?108:90))return {kind:'bridge',depth:0};
    const riverDist=Math.abs(x-riverX(y));
    if(riverDist<166)return {kind:'river',depth:riverDist<71?2:1};
    const r=nearbyRegion(x,y);
    // Two tributaries start in the forest and drain into the main river.
    for(const sourceY of [-4800,-2400]){
      if(x< -5990||x>riverX(sourceY-490)+20||Math.abs(y-(sourceY-490))>165)continue;
      const d=Math.abs(y-creekY({y:sourceY},x)),width=75;
      if(d<width)return {kind:'creek',depth:d<width*.52?2:1};
    }
    if(r&&r.name==='Lava'){
      const q=((x-r.x-570)/258)**2+((y-r.y-530)/176)**2;
      if(q<1)return {kind:'lava',depth:q<.55?2:1};
    }
    for(const lake of WATER_LAKES){
      if(Math.abs(x-lake.x)>lake.rx||Math.abs(y-lake.y)>lake.ry)continue;
      const q=((x-lake.x)/lake.rx)**2+((y-lake.y)/lake.ry)**2;
      if(q<1)return {kind:lake.kind,depth:q<.58?2:1};
    }
    if(nearestTrail(x,y)<75)return {kind:'trail',depth:0};
    return {kind:'land',depth:0};
  }
  const terrainSpeed=(x,y,variant='hero')=>{
    const t=terrainAt(x,y);
    if(t.kind==='bridge')return 1.13;
    if(t.kind==='land')return 1;
    if(t.kind==='trail')return 1.11;
    if(t.kind==='ice')return variant==='frost'?.98:.86;
    if(t.kind==='lava')return variant==='lava'?.95:.55;
    if(variant==='aqua')return 1.17;
    if(t.kind==='oasis')return t.depth===2?.58:.78;
    return t.depth===2?.45:.72;
  };
  const terrainName=(x,y)=>{
    const t=terrainAt(x,y),name={bridge:'TIMBER BRIDGE · FAST CROSSING',river:'RIVER · SWIMMING',creek:'FOREST CREEK · WADING',
      lake:'LAKE · SWIMMING',oasis:'DESERT OASIS',ice:'FROZEN LAKE · SLIPPERY',lava:'LAVA POOL · DANGER',trail:'DISTRICT TRAIL · FAST ROUTE',land:''}[t.kind];
    if(name)return name;
    return biomeAt(x,y).toUpperCase()+' · DRY LAND';
  };
  // A real distributed wilderness: each 2400-unit district contains starter
  // deposits AND twenty walkable wilderness deposits. Stable ordering is the
  // multiplayer protocol: index i always describes the same resource for all
  // v15 clients and the server. No random() or client-specific placement.
  const COMMON_PER_REGION=24;
  // Consistent deterministic path clearance: base 75-unit trail, object radius,
  // and at least 40 additional units for players and collision margins.
  const clearFromTrail=(x,y,r=20)=>terrainAt(x,y).kind==='land'&&nearestTrail(x,y)>=115+Math.max(0,r);
  function nodePosition(x,y,r,seed){
    if(clearFromTrail(x,y,r))return {x,y};
    const turn=2.399963229728653;
    for(let n=0;n<150;n++){
      const a=turn*n+seed*0.51,rad=145+Math.floor(n/8)*83;
      const xx=Math.round(x+Math.cos(a)*rad),yy=Math.round(y+Math.sin(a)*rad);
      if(Math.max(Math.abs(xx),Math.abs(yy))<CONFIG.worldLimit-160&&clearFromTrail(xx,yy,r))return {x:xx,y:yy};
    }
    throw Error('Unable to find safe resource spawn outside path');
  }
  const SHARED_NODES=Object.freeze(REGIONS.flatMap(region=>{
    const base=[];
    const nearRegions=REGIONS.filter(r=>Math.abs(r.x-region.x)<=GROVE_PITCH&&Math.abs(r.y-region.y)<=GROVE_PITCH);
    for(let ti=0;ti<INITIAL_NODES.length;ti++){
      const starter=INITIAL_NODES[ti];
      const initial=nodePosition(region.x+starter.x,region.y+starter.y,starter.radius,region.index*11+ti);
      base.push(Object.freeze({id:`g${region.index}-${starter.type}-0`,type:starter.type,
        x:initial.x,y:initial.y,radius:starter.radius}));
      for(let n=1;n<=5;n++){
        const k=(n-1)*4+ti;
        const a=k*2.399963229728653+region.index*.47;
        const radius=520+(k%5)*125+(region.index%3)*17;
        // Rotate gently away from waterways and roads without moving indexes.
        let x=0,y=0;
        for(let retry=0;retry<60;retry++){
          const t=a+retry*.47,r=radius+(retry%4)*19;
          x=region.x+Math.round(Math.cos(t)*r);
          y=region.y+Math.round(Math.sin(t)*r);
          const kind=terrainAt(x,y).kind;
          const clearPad=nearRegions.some(r=>{const k=r.index%4,px=r.x+[-1000,1000,0,0][k],py=r.y+[0,0,-1100,1100][k];return Math.abs(x-px)<865&&Math.abs(y-py)<655;});
          if(kind==='land'&&clearFromTrail(x,y,starter.radius)&&!clearPad)break;
        }
        const safe=nodePosition(x,y,starter.radius,region.index*29+k);
        base.push(Object.freeze({id:`g${region.index}-${starter.type}-${n}`,
          type:starter.type,x:safe.x,y:safe.y,radius:starter.radius}));
      }
    }
    if(region.rare){const rare=nodePosition(region.x,region.y-335,29,region.index*71);
      base.push(Object.freeze({id:`g${region.index}-${region.rare}`,
      type:region.rare,x:rare.x,y:rare.y,radius:29}));}
    const bonus={Forest:'herbs',Lava:'obsidian',Desert:'quartz',Frost:'quartz',Plains:'relic'}[region.name];
    const bonusPlace=nodePosition(region.x+905,region.y-920,24,region.index*53);
    base.push(Object.freeze({id:`g${region.index}-${bonus}`,type:bonus,
      x:bonusPlace.x,y:bonusPlace.y,radius:24}));
    return base;
  }));
  // The expanded node count is deterministic; old indices 0..644 remain stable.
  const NODE_COUNT=SHARED_NODES.length;
  if(NODE_COUNT<5600||NODE_COUNT>6000)throw Error('Unexpected expanded node topology');
  const EPSILON = 1e-6;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y);
  const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const finitePoint = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x)<1e7 && Math.abs(p.y)<1e7;

  class World {
    constructor(options={}) {
      const ox=Number.isFinite(options.x)?options.x:0,oy=Number.isFinite(options.y)?options.y:0;
      const owner=typeof options.ownerId==='string'?options.ownerId:'';
      this.spawn={x:ox,y:oy};this.ownerId=owner;
      this.hero = {x:ox,y:oy,angle:0,walking:false,walk:0,punchRemaining:0,punchArm:1,punchCount:0,
                   punchHitDone:true};
      this.resources = {wood:10,stone:0,scrap:7,metal:0,aquite:0,lavite:0,solargold:0,cryo:0,herbs:0,quartz:0,obsidian:0,relic:0};
      this.xp=0;this.level=1;this.captureProgress=0;this.captureRegion=-1;
      this.territories=REGIONS.map(r=>({index:r.index,ownerId:'',name:'',at:0}));
      this.onTerritoryClaim=null;
      this.debugUnlimitedMaterials=false;
      const seedNodes=SHARED_NODES; // All biomes explorable offline as well as online.
      this.nodes = seedNodes.map(n => ({...n,id:!options.shared&&owner?`${owner}-${n.id}`:n.id,x:n.x+ox,y:n.y+oy,
        amount:CONFIG.nodeCapacity,capacity:CONFIG.nodeCapacity,regrow:0,flash:0}));
      this.onNodeHit=null;
      // New players start with no building. A prebuilt hall is only useful for
      // legacy saves and isolated regression fixtures, never the normal start.
      this.ownerName='';this.barracks=options.prebuilt?this.makeBarracks({x:ox-960,y:oy}):null;
      this.construction=null;this.extraBarracks=[];this.extraConstructions=[];this.remotePlayers=[];
      this.soldiers = [];
      this.selected = new Set();
      this.training = null;
      this.nextSoldierId = 1;
      this.effects = [];
      this.notice = '';
      this.noticeTime = 0;
      this.time = 0;
      this.stepTimer = 0;
    }

    say(text, seconds=2.7) { this.notice = text; this.noticeTime = seconds; }
    addEffect(x,y,text) { this.effects.push({x,y,text,life:1.05,maxLife:1.05}); }
    toggleTestMaterials(){
      // Playtest-only local flag. Never saved or sent over the relay.
      // Underlying inventory stays unchanged; no enormous persistent balances.
      this.debugUnlimitedMaterials=!this.debugUnlimitedMaterials;
      this.say(this.debugUnlimitedMaterials?'TEST MODE: Unlimited materials ON (H to disable).':'TEST MODE: Unlimited materials OFF.');
      return this.debugUnlimitedMaterials;
    }
    canAfford(cost){return this.debugUnlimitedMaterials || Object.entries(cost).every(([k,v])=>(this.resources[k]||0)>=v);}
    gainXP(n){
      this.xp=Math.max(0,this.xp+(Number.isFinite(n)?n:0));
      const newLevel=1+Math.floor(this.xp/120);
      if(newLevel>this.level){this.level=newLevel;this.say(`LEVEL UP! Hero Level ${newLevel}`);this.addEffect(this.hero.x,this.hero.y-55,`LEVEL ${newLevel}`);}
    }
    currentRegion(){return REGIONS.find(r=>Math.abs(this.hero.x-r.x)<GROVE_PITCH/2&&Math.abs(this.hero.y-r.y)<GROVE_PITCH/2)||null;}
    applyTerritoryClaim(i,id,name,at){
      if(!Number.isInteger(i)||i<0||i>=this.territories.length||typeof id!=='string'||!id)return false;
      const old=this.territories[i];at=Number.isFinite(at)?at:Date.now();
      if(old.ownerId&&(old.at<at||(old.at===at&&old.ownerId<=id)))return false;
      this.territories[i]={index:i,ownerId:id,name:String(name||'Empire').slice(0,20),at};return true;
    }
    updateCapture(dt){
      const r=this.currentRegion(),me=this.ownerId||'offline-hero';
      if(!r||Math.hypot(this.hero.x-r.x,this.hero.y-r.y)>115||this.territories[r.index].ownerId){
        this.captureProgress=0;this.captureRegion=-1;return;
      }
      if(this.captureRegion!==r.index){this.captureRegion=r.index;this.captureProgress=0;}
      this.captureProgress+=dt;
      if(this.captureProgress>=5){
        const at=Date.now();
        if(this.applyTerritoryClaim(r.index,me,this.ownerName||'Your Empire',at)){
          this.gainXP(70);this.say(`${r.name.toUpperCase()} claimed! Territory ${r.index+1}/25`,4.5);
          this.addEffect(r.x,r.y-130,'TERRITORY CLAIMED');
          this.onTerritoryClaim?.(r.index,at);
        }
        this.captureProgress=0;this.captureRegion=-1;
      }
    }
    nearNode(includeEmpty=true) {
      const p=this.hero;
      let best=null, bestGap=Infinity;
      for (const n of this.nodes) {
        if (!includeEmpty && n.amount<=0) continue;
        const gap=distance(p,n) - CONFIG.heroRadius - n.radius;
        if (gap <= CONFIG.gatherGap && gap < bestGap) { best=n; bestGap=gap; }
      }
      return best;
    }
    makeBarracks(point){
      const owner=this.ownerId;
      return {id:owner?`${owner}-barracks`:'starter-barracks',ownerId:owner,ownerName:this.ownerName||'',
        x:point.x,y:point.y,w:CONFIG.barracksWidth,h:CONFIG.barracksHeight,
        wall:CONFIG.barracksWall,doorWidth:CONFIG.barracksDoor};
    }
    allConstructions(){return [this.construction,...this.extraConstructions].filter(Boolean);}
    checkBarracksPlacement(point){
      if(this.barracks)return {ok:false,reason:'You already have a barracks.'};
      if(this.construction)return {ok:false,reason:'Your barracks is already being built.'};
      if(!finitePoint(point))return {ok:false,reason:'Choose a valid building site.'};
      const b=this.makeBarracks(point),q=this.barracksBounds(b),margin=35;
      if(Math.max(Math.abs(q.left),Math.abs(q.right),Math.abs(q.top),Math.abs(q.bottom))>CONFIG.worldLimit)
        return {ok:false,reason:'That site is outside the playtest world.'};
      if(distance(this.hero,point)>CONFIG.buildRange)return {ok:false,reason:'Move closer to the building site.'};
      const intersectsCircle=(p,r)=>{
        if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
        const x=clamp(p.x,q.left,q.right),y=clamp(p.y,q.top,q.bottom);
        return Math.hypot(p.x-x,p.y-y)<r+margin;
      };
      // Barracks level and clear overlapping resource nodes at the point construction commits.
      const overlapsRect=other=>{
        const a=this.barracksBounds(other);return q.left<a.right+margin&&q.right>a.left-margin&&q.top<a.bottom+margin&&q.bottom>a.top-margin;
      };
      if(this.allBarracks().some(overlapsRect)||this.allConstructions().some(overlapsRect))
        return {ok:false,reason:'The footprint overlaps another building or site.'};
      if(intersectsCircle(this.hero,CONFIG.heroRadius)||this.soldiers.some(u=>intersectsCircle(u,CONFIG.soldierRadius)))
        return {ok:false,reason:'A player or soldier is inside the footprint.'};
      for(const p of this.remotePlayers||[]){
        if(intersectsCircle(p.hero,CONFIG.heroRadius)||(p.soldiers||[]).some(u=>intersectsCircle(u,CONFIG.soldierRadius)))
          return {ok:false,reason:'A player or soldier is inside the footprint.'};
      }
      return {ok:true};
    }
    suggestedBarracksSite(){
      // Prefer diagonal meadow clearings between the roads; sampled placement
      // checks ensure the complete barracks footprint avoids protected paths.
      for(const [dx,dy] of [[-900,-900],[900,900],[900,-900],[-900,900],[-1100,-1100],[1100,1100],[1100,-1100],[-1100,1100],[-1300,-1300],[1300,1300],[1300,-1300],[-1300,1300],[-1550,-1550],[1550,1550],[1550,-1550],[-1550,1550],[-1000,0],[1000,0],[0,-1100],[0,1100]]){
        const p={x:Math.round((this.hero.x+dx)/50)*50,y:Math.round((this.hero.y+dy)/50)*50};
        if(this.checkBarracksPlacement(p).ok)return p;
      }
      return null;
    }
    tryBuildBarracks(point){
      const result=this.checkBarracksPlacement(point);if(!result.ok)return result;
      if(!this.canAfford(CONFIG.barracksCost))return {ok:false,reason:'Need 20 wood and 10 stone to build a barracks.'};
      const debugFunded=this.debugUnlimitedMaterials;
      if(!debugFunded)for(const [kind,cost] of Object.entries(CONFIG.barracksCost))this.resources[kind]-=cost;
      this.construction={...this.makeBarracks(point),builtAt:Date.now(),remaining:CONFIG.barracksSeconds,total:CONFIG.barracksSeconds,debugFunded};
      this.say('Barracks construction started.');return {ok:true};
    }
    cancelConstruction(){
      if(!this.construction)return {ok:false,reason:'No barracks is under construction.'};
      if(!this.construction.debugFunded)for(const [kind,cost] of Object.entries(CONFIG.barracksCost))this.resources[kind]+=cost;
      this.construction=null;this.say('Construction canceled. Materials returned.');return {ok:true};
    }
    barracksGeometry(b=this.barracks) {
      if(!b)return null;
      if(!this._geometryCache)this._geometryCache=new WeakMap();
      const cached=this._geometryCache.get(b);
      if(cached&&cached.owner===b&&cached.x===b.x&&cached.y===b.y&&cached.w===b.w&&
         cached.h===b.h&&cached.wall===b.wall&&cached.doorWidth===b.doorWidth)return cached;
      const left=b.x-b.w/2,right=b.x+b.w/2,top=b.y-b.h/2,bottom=b.y+b.h/2,t=b.wall;
      const dt=b.y-b.doorWidth/2,db=b.y+b.doorWidth/2;
      const bounds={left,right,top,bottom,wall:t,doorTop:dt,doorBottom:db};
      const walls=[
        {x:left,y:top,w:t,h:bottom-top},{x:left,y:top,w:right-left,h:t},
        {x:left,y:bottom-t,w:right-left,h:t},{x:right-t,y:top,w:t,h:dt-top},
        {x:right-t,y:db,w:t,h:bottom-db}
      ];
      const furniture=[];
      for(const dy of [-270,270])for(const dx of [-450,-150,150,450]) {
        furniture.push({id:`cot-${dx}-${dy}`,type:'cot',x:b.x+dx-56,y:b.y+dy-37,w:112,h:74});
      }
      const result={owner:b,x:b.x,y:b.y,w:b.w,h:b.h,wall:t,doorWidth:b.doorWidth,
                    bounds,walls,furniture,solids:[...walls,...furniture]};
      this._geometryCache.set(b,result);return result;
    }
    barracksBounds(b=this.barracks) { return this.barracksGeometry(b)?.bounds||null; }
    barracksWalls(b=this.barracks) { return this.barracksGeometry(b)?.walls||[]; }
    barracksFurniture(b=this.barracks) { return this.barracksGeometry(b)?.furniture||[]; }
    allBarracks() {return [this.barracks,...this.extraBarracks].filter(Boolean);}
    insideBarracks(point,b=this.barracks) {
      const q=this.barracksBounds(b);
      return !!q && point.x>q.left+q.wall && point.x<q.right-q.wall &&
        point.y>q.top+q.wall && point.y<q.bottom-q.wall;
    }
    nearBarracksDoor(point,range=185) {
      const q=this.barracksBounds(),b=this.barracks;
      return !!q && Math.hypot(point.x-q.right,point.y-b.y)<range;
    }
    nearbySolidNodes(x,y,r){
      const cell=225;
      if(this._nodeBucketSource!==this.nodes){
        this._nodeBucketSource=this.nodes;this._nodeBuckets=new Map();
        for(const n of this.nodes){const key=Math.floor(n.x/cell)+','+Math.floor(n.y/cell);
          let arr=this._nodeBuckets.get(key);if(!arr)this._nodeBuckets.set(key,arr=[]);arr.push(n);}
      }
      const out=[],reach=Math.ceil((r+44)/cell),cx=Math.floor(x/cell),cy=Math.floor(y/cell);
      for(let gx=cx-reach;gx<=cx+reach;gx++)for(let gy=cy-reach;gy<=cy+reach;gy++){
        const list=this._nodeBuckets.get(gx+','+gy);if(list)out.push(...list);
      }
      return out;
    }
    blocked(x,y,r) {
      if (![x,y,r].every(Number.isFinite) || Math.abs(x)+r>CONFIG.worldLimit || Math.abs(y)+r>CONFIG.worldLimit) return true;
      for (const n of this.nearbySolidNodes(x,y,r)) {
        if (!n.hiddenByBuilding && Math.hypot(x-n.x,y-n.y) < r+n.radius-EPSILON) return true;
      }
      // A site is a solid, visibly reserved footprint until it becomes a hall.
      for(const site of this.allConstructions()){
        const q=this.barracksBounds(site),nx=clamp(x,q.left,q.right),ny=clamp(y,q.top,q.bottom);
        if(Math.hypot(x-nx,y-ny)<r-EPSILON)return true;
      }
      // Furniture and walls share the same physical obstacle test.
      for(const building of this.allBarracks()) {
        const geometry=this.barracksGeometry(building);
        for(const solid of geometry.solids) {
          const nx=clamp(x,solid.x,solid.x+solid.w),ny=clamp(y,solid.y,solid.y+solid.h);
          if(Math.hypot(x-nx,y-ny)<r-EPSILON)return true;
        }
      }
      return false;
    }
    bodyBlocked(body,x,y,r,allowEscape=true) {
      // Characters are solid circles as well as walls/nodes. Check the actual
      // substep, not only the final position, so a moving Hero cannot squeeze
      // through a soldier pinned against an immovable obstacle.
      const overlaps=(other,otherRadius)=>{
        if(!other||other===body||!Number.isFinite(other.x)||!Number.isFinite(other.y))return false;
        const limit=r+otherRadius,after=Math.hypot(x-other.x,y-other.y);
        if(after>=limit-EPSILON)return false;
        // Old saves or network corrections can contain a pre-existing overlap.
        // Let that body move out, but never deeper into the overlap.
        if(allowEscape&&body){
          const before=Math.hypot(body.x-other.x,body.y-other.y);
          if(before<limit-EPSILON&&after>=before-EPSILON)return false;
        }
        return true;
      };
      if(overlaps(this.hero,CONFIG.heroRadius))return true;
      for(const u of this.soldiers)if(overlaps(u,CONFIG.soldierRadius))return true;
      for(const p of this.remotePlayers||[]){
        if(overlaps(p.hero,CONFIG.heroRadius))return true;
        for(const u of p.soldiers||[])if(overlaps(u,CONFIG.soldierRadius))return true;
      }
      return false;
    }
    moveBody(body,dx,dy,r) {
      const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/7));
      const sx=dx/steps, sy=dy/steps, ox=body.x, oy=body.y;
      const free=(x,y)=>!this.blocked(x,y,r)&&!this.bodyBlocked(body,x,y,r);
      for (let i=0;i<steps;i++) {
        if (free(body.x+sx,body.y+sy)) { body.x+=sx; body.y+=sy; }
        else {
          if (free(body.x+sx,body.y)) body.x+=sx;
          if (free(body.x,body.y+sy)) body.y+=sy;
        }
      }
      return Math.hypot(body.x-ox,body.y-oy);
    }
    lineClear(a,b,r,body=null,dynamic=false) {
      if (!finitePoint(a)||!finitePoint(b)) return false;
      const d=distance(a,b), steps=Math.max(1,Math.ceil(d/10));
      for (let i=1;i<=steps;i++) {
        const f=i/steps,x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
        if (this.blocked(x,y,r)||(dynamic&&this.bodyBlocked(body,x,y,r))) return false;
      }
      return true;
    }
    nearestOpen(point,r,body=null,dynamic=false) {
      if (!finitePoint(point)) return null;
      const free=p=>!this.blocked(p.x,p.y,r)&&(!dynamic||!this.bodyBlocked(body,p.x,p.y,r,false));
      if (free(point)) return {x:point.x,y:point.y};
      for (let ring=12;ring<=210;ring+=12) {
        for (let i=0;i<24;i++) {
          const a=i*Math.PI/12, p={x:point.x+Math.cos(a)*ring,y:point.y+Math.sin(a)*ring};
          if (free(p)) return p;
        }
      }
      return null;
    }
    gridAnchor(point,r,body=null,dynamic=false) {
      const g=CONFIG.gridSize, gx=Math.round(point.x/g), gy=Math.round(point.y/g);
      let best=null, cost=Infinity;
      for (let rad=0;rad<=4;rad++) {
        for (let x=gx-rad;x<=gx+rad;x++) for (let y=gy-rad;y<=gy+rad;y++) {
          if (rad && Math.max(Math.abs(x-gx),Math.abs(y-gy))!==rad) continue;
          const q={x:x*g,y:y*g}, d=distance(point,q);
          if (d<cost && !this.blocked(q.x,q.y,r) && (!dynamic||!this.bodyBlocked(body,q.x,q.y,r)) &&
              this.lineClear(point,q,r,body,dynamic)) {best={x,y};cost=d;}
        }
        if (best) return best;
      }
      return null;
    }
    /* An 8-neighbour local A* is used only when a straight path hits a static
       obstacle. It never moves an entity: a route is followed continuously. */
    planRoute(start,destination,r=CONFIG.soldierRadius,body=null,dynamic=false) {
      if (!finitePoint(start)||this.blocked(start.x,start.y,r)) return null;
      const goal=this.nearestOpen(destination,r,body,dynamic);
      if (!goal) return null;
      if (this.lineClear(start,goal,r,body,dynamic)) return [{x:goal.x,y:goal.y}];
      const begin=this.gridAnchor(start,r,body,dynamic), end=this.gridAnchor(goal,r,body,dynamic);
      if (!begin||!end) return null;
      const g=CONFIG.gridSize, key=(x,y)=>x+','+y;
      // Include the whole hall in the search area: a route may have to reach
      // the single doorway or go around a building larger than the viewport.
      let minX=Math.min(begin.x,end.x)-15,maxX=Math.max(begin.x,end.x)+15;
      let minY=Math.min(begin.y,end.y)-15,maxY=Math.max(begin.y,end.y)+15;
      for(const building of [...this.allBarracks(),...this.allConstructions()]) {
        const q=this.barracksBounds(building);
        minX=Math.min(minX,Math.floor(q.left/g)-6);maxX=Math.max(maxX,Math.ceil(q.right/g)+6);
        minY=Math.min(minY,Math.floor(q.top/g)-6);maxY=Math.max(maxY,Math.ceil(q.bottom/g)+6);
      }
      const heap=[], records=new Map(), closed=new Set();
      const heuristic=(x,y)=>Math.hypot(end.x-x,end.y-y);
      const push=(node)=>{let i=heap.length;heap.push(node);while(i>0){const p=(i-1)>>1;if(heap[p].f<=node.f)break;heap[i]=heap[p];i=p;}heap[i]=node;};
      const pop=()=>{const first=heap[0], last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;if(last.f<=heap[c].f)break;heap[i]=heap[c];i=c;}heap[i]=last;}return first;};
      const first={x:begin.x,y:begin.y,g:0,f:heuristic(begin.x,begin.y),parent:null};
      records.set(key(first.x,first.y),first);push(first);
      const occupied=(px,py)=>this.blocked(px,py,r)||(dynamic&&this.bodyBlocked(body,px,py,r));
      let found=null, iterations=0;
      while (heap.length && iterations++<20000) {
        const node=pop(), id=key(node.x,node.y);
        if (closed.has(id)||records.get(id)!==node) continue;
        closed.add(id);
        if (node.x===end.x && node.y===end.y) {found=node;break;}
        for (let dx=-1;dx<=1;dx++) for (let dy=-1;dy<=1;dy++) {
          if (!dx&&!dy) continue;
          const x=node.x+dx,y=node.y+dy,k=key(x,y);
          if (x<minX||x>maxX||y<minY||y>maxY||closed.has(k)||occupied(x*g,y*g)) continue;
          if (dx&&dy&&(occupied((node.x+dx)*g,node.y*g)||occupied(node.x*g,(node.y+dy)*g))) continue;
          const from={x:node.x*g,y:node.y*g}, to={x:x*g,y:y*g};
          if (!this.lineClear(from,to,r,body,dynamic)) continue;
          const cost=node.g+(dx&&dy?Math.SQRT2:1), previous=records.get(k);
          if (previous&&previous.g<=cost) continue;
          const next={x,y,g:cost,f:cost+heuristic(x,y),parent:node};
          records.set(k,next);push(next);
        }
      }
      if (!found) return null;
      const reverse=[];
      for (let at=found;at;at=at.parent) reverse.push({x:at.x*g,y:at.y*g});
      reverse.reverse();
      reverse.push(goal);
      // Collapse unnecessary corners without cutting through obstacles.
      const smooth=[], points=[{x:start.x,y:start.y},...reverse];
      let at=0;
      while(at<points.length-1) {
        let far=points.length-1;
        while(far>at+1 && !this.lineClear(points[at],points[far],r,body,dynamic)) far--;
        if (!this.lineClear(points[at],points[far],r,body,dynamic)) return null;
        smooth.push(points[far]); at=far;
      }
      return smooth;
    }
    beginPunch() {
      const p=this.hero;
      if (p.punchRemaining>0) return false;
      p.punchRemaining=CONFIG.punchSeconds;p.punchHitDone=false;p.punchAngle=p.angle;
      p.punchArm=p.punchArm===1?-1:1;p.punchCount++;
      return true;
    }
    resolvePunch() {
      const p=this.hero;let hit=null,best=Infinity;
      for(const n of this.nodes) {
        if(n.amount<=0)continue;
        const dx=n.x-p.x,dy=n.y-p.y,d=Math.hypot(dx,dy);
        if(d>CONFIG.heroRadius+n.radius+CONFIG.punchReach||d<EPSILON)continue;
        const angle=Number.isFinite(p.punchAngle)?p.punchAngle:p.angle;
        if((dx*Math.cos(angle)+dy*Math.sin(angle))/d<Math.cos(Math.PI*5/12))continue;
        const edge={x:n.x-dx/d*(n.radius+1),y:n.y-dy/d*(n.radius+1)};
        if(!this.lineClear(p,edge,.5))continue;
        if(d<best){hit=n;best=d;}
      }
      if(!hit)return false;
      const amount=Math.min(CONFIG.punchYield,hit.amount);hit.amount-=amount;this.resources[hit.type]+=amount;this.gainXP(amount*(RARE_RESOURCE_INFO[hit.type]?3:1));
      hit.flash=.18;this.addEffect(hit.x,hit.y-hit.radius-40,`+${amount} ${title(hit.type)}`);
      if(hit.amount===0){hit.regrow=CONFIG.nodeRegrowSeconds;this.say(`${title(hit.type)} deposit depleted; it will regrow.`);}
      if(typeof this.onNodeHit==='function')this.onNodeHit(hit,amount);
      return true;
    }
    resetPosition() {
      // The offline test reset must not place the Hero inside a soldier.
      const target=this.nearestOpen(this.spawn,CONFIG.heroRadius,this.hero,true);
      if(!target){this.say('The practice-field start is occupied.');return false;}
      this.hero.x=target.x;this.hero.y=target.y;this.hero.angle=0;this.hero.walk=0;
      this.hero.punchRemaining=0;this.hero.punchHitDone=true;
      this.say('Returned to the practice-field start.');return true;
    }
    tryTrain(variant='standard') {
      if(!Object.prototype.hasOwnProperty.call(TROOP_TYPES,variant))return {ok:false,reason:'Unknown troop type.'};
      const recipe=TROOP_TYPES[variant];
      if (!this.barracks) return {ok:false,reason:'You need a barracks before training troops.'};
      if (this.training) return {ok:false,reason:'The barracks is already training a soldier.'};
      if (this.soldiers.length>=CONFIG.soldierLimit) return {ok:false,reason:'The playtest soldier limit is reached.'};
      if(!this.canAfford(recipe.cost))return {ok:false,reason:'Need '+Object.entries(recipe.cost).map(([k,v])=>`${v} ${k}`).join(', ')+'.'};
      const debugFunded=this.debugUnlimitedMaterials;
      if(!debugFunded)for (const [type,cost] of Object.entries(recipe.cost)) this.resources[type]-=cost;
      this.training={remaining:CONFIG.recruitSeconds,total:CONFIG.recruitSeconds,blocked:false,debugFunded,variant};
      this.say(`Training ${recipe.label} at the barracks.`);
      return {ok:true};
    }
    cancelTraining() {
      if (!this.training) return {ok:false,reason:'Nothing is being trained.'};
      if(!this.training.debugFunded)for (const [type,cost] of Object.entries(TROOP_TYPES[this.training.variant||'standard'].cost)) this.resources[type]+=cost;
      this.training=null;this.say('Training canceled. Resources returned.');
      return {ok:true};
    }
    findSpawn() {
      const b=this.barracks,q=this.barracksBounds(),r=CONFIG.soldierRadius;
      if(!b||!q)return null;
      // Real positions inside the hall, alongside (not in) the doorway lane.
      // Extra candidate positions prevent the hero occupying one spot from
      // blocking training even when much of the barracks is empty.
      for(let row=0;row<6;row++)for(let col=0;col<9;col++) {
        const x=q.right-q.wall-80-col*60,y=b.y-150-row*60,p={x,y};
        if(!this.insideBarracks(p)||this.blocked(x,y,r)||this.bodyBlocked(null,x,y,r+3,false))continue;
        return p;
      }
      return null;
    }
    completeTraining() {
      const spot=this.findSpawn();
      if(!spot){this.training.blocked=true;this.training.blockedReason=this.barracks?'space':'missing';return false;}
      const variant=this.training.variant||'standard';
      const unit={id:(this.ownerId?this.ownerId+'-':'')+'soldier-'+this.nextSoldierId++,type:'soldier',variant,x:spot.x,y:spot.y,angle:0,
                  order:'hold',stationed:true,homeBarracksId:this.barracks.id,
                  goal:null,path:[],replan:0,walk:0,walking:false,stuck:0};
      this.soldiers.push(unit);this.training=null;
      this.addEffect(unit.x,unit.y-35,`${TROOP_TYPES[variant].label} ready`);
      this.say('Soldier stationed inside. Select them when ready.');
      return true;
    }
    selectAt(point,add=false) {
      if (!finitePoint(point)) return false;
      let hit=null,best=CONFIG.soldierRadius+9;
      for (const u of this.soldiers) {const d=distance(point,u);if(d<best){best=d;hit=u;}}
      if (!hit) return false;
      if (!add) {
        const onlySelected=this.selected.size===1&&this.selected.has(hit.id);
        this.selected.clear();if(!onlySelected)this.selected.add(hit.id);
      }
      else if (this.selected.has(hit.id)) this.selected.delete(hit.id);
      else this.selected.add(hit.id);
      return true;
    }
    selectAll() {this.selected=new Set(this.soldiers.map(u=>u.id));return this.selected.size;}
    clearSelection() {this.selected.clear();}
    selectedUnits() {return this.soldiers.filter(u=>this.selected.has(u.id));}
    issueMove(point) {
      if (!finitePoint(point)) return {ok:false,reason:'Choose a valid destination.'};
      const units=this.selectedUnits();
      if (!units.length) return {ok:false,reason:'Select at least one soldier first.'};
      let sent=0;
      const cols=Math.ceil(Math.sqrt(units.length));
      for (let i=0;i<units.length;i++) {
        const col=i%cols,row=Math.floor(i/cols),rows=Math.ceil(units.length/cols);
        const goal={x:point.x+(col-(cols-1)/2)*53,y:point.y+(row-(rows-1)/2)*53};
        const route=this.planRoute(units[i],goal);
        if (!route||!route.length) continue;
        units[i].order='move';units[i].stationed=false;units[i].goal=route[route.length-1];units[i].path=route;
        units[i].replan=.7;units[i].stuck=0;sent++;
      }
      if (!sent) return {ok:false,reason:'No clear route to that destination.'};
      this.say(`Move order: ${sent} soldier${sent===1?'':'s'}.`);
      return {ok:true,count:sent};
    }
    issueFollow() {
      const units=this.selectedUnits(); if(!units.length)return {ok:false,reason:'Select at least one soldier first.'};
      for (const u of units) {u.order='follow';u.stationed=false;u.goal=null;u.path=[];u.replan=0;}
      this.say(`Following the Hero: ${units.length} soldier${units.length===1?'':'s'}.`);return {ok:true,count:units.length};
    }
    issueHold() {
      const units=this.selectedUnits(); if(!units.length)return {ok:false,reason:'Select at least one soldier first.'};
      for (const u of units) {u.order='hold';u.goal=null;u.path=[];u.walking=false;}
      this.say(`Holding position: ${units.length} soldier${units.length===1?'':'s'}.`);return {ok:true,count:units.length};
    }
    updateHero(dt,input) {
      const p=this.hero;
      if(p.punchRemaining>0){
        p.punchRemaining=Math.max(0,p.punchRemaining-dt);
        if(!p.punchHitDone&&p.punchRemaining<=CONFIG.punchSeconds-CONFIG.punchHitDelay){p.punchHitDone=true;this.resolvePunch();}
      }
      if(input.punch&&p.punchRemaining<=0)this.beginPunch();
      let dx=Number.isFinite(input.dx)?input.dx:0,dy=Number.isFinite(input.dy)?input.dy:0;
      const len=Math.hypot(dx,dy);if(len>1){dx/=len;dy/=len;}
      const wantsMove=Math.hypot(dx,dy)>.02;
      if (wantsMove && input.aimMode==='movement') p.angle=Math.atan2(dy,dx);
      const moved=wantsMove?this.moveBody(p,dx*CONFIG.heroSpeed*terrainSpeed(p.x,p.y,'hero')*dt,dy*CONFIG.heroSpeed*terrainSpeed(p.x,p.y,'hero')*dt,CONFIG.heroRadius):0;
      p.walking=moved>.01;
      if (p.walking) {
        p.walk+=dt;this.stepTimer-=dt;
        if(this.stepTimer<=0){this.effects.push({x:p.x-dx*22,y:p.y-dy*22,life:.38,maxLife:.38,dust:true});this.stepTimer=.16;}
      } else this.stepTimer=0;
    }
    followPoint(unit,index) {
      const angle=Math.PI + (index%5-2)*.58;
      const radius=83+Math.floor(index/5)*52;
      return {x:this.hero.x+Math.cos(angle)*radius,y:this.hero.y+Math.sin(angle)*radius};
    }
    updateSoldiers(dt) {
      for (let i=0;i<this.soldiers.length;i++) {
        const u=this.soldiers[i];u.replan-=dt;u.walking=false;
        if(u.order==='follow'&&u.replan<=0) {
          const goal=this.followPoint(u,i);
          if (!u.goal||distance(goal,u.goal)>24||(!u.path.length&&distance(u,goal)>18)) {
            const route=this.planRoute(u,goal);
            if(route){u.path=route;u.goal=route[route.length-1];}
          }
          u.replan=.55;
        }
        let remaining=CONFIG.soldierSpeed*(TROOP_TYPES[u.variant||'standard']?.speed||1)*terrainSpeed(u.x,u.y,u.variant||'standard')*dt, moved=0;
        while(remaining>0 && u.path.length) {
          const next=u.path[0], dx=next.x-u.x,dy=next.y-u.y,d=Math.hypot(dx,dy);
          if(d<1){u.path.shift();continue;}
          const step=Math.min(remaining,d), before={x:u.x,y:u.y};
          const actual=this.moveBody(u,dx/d*step,dy/d*step,CONFIG.soldierRadius);
          if(actual>.01){u.angle=Math.atan2(u.y-before.y,u.x-before.x);u.walking=true;u.walk+=dt;moved+=actual;}
          remaining-=step;
          const after=Math.hypot(next.x-u.x,next.y-u.y),progress=d-after;
          if(progress<step*.12)u.stuck+=dt;else u.stuck=0;
          if(after<1)u.path.shift();
          if(actual<step*.2)break;
        }
        if(u.stuck>.45&&u.goal){
          // A stationary player or another soldier may occupy a previously
          // clear route. Replan around current bodies rather than walking
          // through them or remaining pinned forever.
          const route=this.planRoute(u,u.goal,CONFIG.soldierRadius,u,true);
          if(route&&route.length){u.path=route;u.goal=route[route.length-1];}
          u.stuck=0;
        }
        if(u.order==='move'&&!u.path.length&&u.goal&&distance(u,u.goal)<2){u.order='hold';u.goal=null;}
      }
      // Gentle separation prevents piles, without teleporting or pushing the Hero.
      for(let i=0;i<this.soldiers.length;i++) {
        const u=this.soldiers[i];
        const others=[this.hero,...this.soldiers.slice(0,i)];
        for(const other of others) {
          let dx=u.x-other.x,dy=u.y-other.y,d=Math.hypot(dx,dy);
          const required=CONFIG.soldierRadius+(other===this.hero?CONFIG.heroRadius:CONFIG.soldierRadius)+1;
          if(d>=required) continue;
          if(d<EPSILON){dx=1;dy=0;d=1;}
          const push=Math.min(3,required-d),next={x:u.x+dx/d*push,y:u.y+dy/d*push};
          // A new, unordered soldier cannot be nudged out of its barracks.
          if(push>0&&!this.blocked(next.x,next.y,CONFIG.soldierRadius)&&
             !this.bodyBlocked(u,next.x,next.y,CONFIG.soldierRadius)&&
             (!u.stationed||!this.barracks||this.insideBarracks(next))){u.x=next.x;u.y=next.y;}
        }
      }
    }
    step(dt,input={},regenerateNodes=true) {
      dt=clamp(Number.isFinite(dt)?dt:0,0,.05);this.time+=dt;
      if(this.noticeTime>0){this.noticeTime=Math.max(0,this.noticeTime-dt);if(!this.noticeTime)this.notice='';}
      for(const e of this.effects)e.life-=dt;
      this.effects=this.effects.filter(e=>e.life>0);
      if(regenerateNodes)for(const n of this.nodes) {
        if(n.flash>0)n.flash=Math.max(0,n.flash-dt);
        if(n.amount<=0&&n.regrow>0){n.regrow=Math.max(0,n.regrow-dt);
          if(n.regrow<=0){n.amount=n.capacity;this.addEffect(n.x,n.y-n.radius-40,`${title(n.type)} regrew`);}}
      }
      this.updateHero(dt,input);
      this.updateCapture(dt);
      if(this.construction){
        const site=this.construction;site.remaining=Math.max(0,site.remaining-dt);
        if(site.remaining<=0){
          this.barracks={...this.makeBarracks(site),builtAt:site.builtAt||Date.now()};this.construction=null;
          this.say('Barracks complete. You can train soldiers now.');
        }
      }
      if(this.training) {
        this.training.remaining=Math.max(0,this.training.remaining-dt);
        if(this.training.remaining<=0)this.completeTraining();
      }
      this.updateSoldiers(dt);
    }
  }
  Ilmpire.CONFIG=CONFIG;Ilmpire.RESOURCE_TYPES=RESOURCE_TYPES;Ilmpire.GROVE_CENTERS=GROVE_CENTERS;Ilmpire.SHARED_NODES=SHARED_NODES;Ilmpire.GROVE_PITCH=GROVE_PITCH;Ilmpire.REGIONS=REGIONS;Ilmpire.SPAWN_GROVES=SPAWN_GROVES;Ilmpire.RARE_RESOURCE_INFO=RARE_RESOURCE_INFO;Ilmpire.TROOP_TYPES=TROOP_TYPES;Ilmpire.landscapeWeights=landscapeWeights;Ilmpire.biomeAt=biomeAt;Ilmpire.biomeColorAt=biomeColorAt;Ilmpire.DISTRICT_ROADS=DISTRICT_ROADS;Ilmpire.roadPoint=roadPoint;Ilmpire.nearestTrail=nearestTrail;Ilmpire.clearFromTrail=clearFromTrail;Ilmpire.terrainAt=terrainAt;Ilmpire.terrainSpeed=terrainSpeed;Ilmpire.terrainName=terrainName;Ilmpire.RIVER_X=riverX;Ilmpire.CREEK_Y=creekY;Ilmpire.WATER_LAKES=WATER_LAKES;Ilmpire.WATER_BRIDGES=WATER_BRIDGES;Ilmpire.MAIN_BRIDGES=MAIN_BRIDGES;Ilmpire.CREEK_BRIDGES=CREEK_BRIDGES;Ilmpire.World=World;
})(globalThis);


/* ===== render.js ===== */
/* Canvas-only renderer: all positions and interactions come from model.js. */
(function (root) {
  'use strict';
  const Ilmpire = root.Ilmpire;
  const {CONFIG} = Ilmpire;
  const TAU=Math.PI*2;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  class Renderer {
    constructor(canvas,world) {
      this.canvas=canvas;this.world=world;this.ctx=canvas.getContext('2d');
      this.width=1;this.height=1;this.dpr=1;this.landCache=new Map();
      this.resize();
      window.addEventListener('resize',()=>this.resize());
      if ('ResizeObserver' in window) new ResizeObserver(()=>this.resize()).observe(canvas);
    }
    resize() {
      const rect=this.canvas.getBoundingClientRect();
      this.width=Math.max(1,rect.width);this.height=Math.max(1,rect.height);
      this.dpr=Math.min(window.devicePixelRatio||1,this.maxDpr||2);
      const w=Math.round(this.width*this.dpr),h=Math.round(this.height*this.dpr);
      if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
    }
    view(){return this.placement?.active&&this.placement.camera?this.placement.camera:{x:this.world.hero.x,y:this.world.hero.y,scale:1};}
    screenToWorld(clientX,clientY) {
      const rect=this.canvas.getBoundingClientRect(),v=this.view();
      return {x:v.x+(clientX-rect.left-rect.width/2)/v.scale,y:v.y+(clientY-rect.top-rect.height/2)/v.scale};
    }
    worldToScreen(point){
      const rect=this.canvas.getBoundingClientRect(),v=this.view();
      return {x:rect.left+rect.width/2+(point.x-v.x)*v.scale,y:rect.top+rect.height/2+(point.y-v.y)*v.scale};
    }
    ellipse(x,y,rx,ry,fill,stroke,lineWidth=1) {
      const c=this.ctx;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
      if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke();}
    }
    roundRect(x,y,w,h,r,fill,stroke,lineWidth=1) {
      const c=this.ctx;r=Math.max(0,Math.min(r,w/2,h/2));c.beginPath();
      c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.quadraticCurveTo(x+w,y,x+w,y+r);
      c.lineTo(x+w,y+h-r);c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
      c.lineTo(x+r,y+h);c.quadraticCurveTo(x,y+h,x,y+h-r);
      c.lineTo(x,y+r);c.quadraticCurveTo(x,y,x+r,y);c.closePath();
      if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke();}
    }
    polygon(points,fill,stroke,width=1) {
      const c=this.ctx;c.beginPath();c.moveTo(points[0][0],points[0][1]);
      for(let i=1;i<points.length;i++)c.lineTo(points[i][0],points[i][1]);c.closePath();
      if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
    }
    line(x1,y1,x2,y2,color,width=1) {
      const c=this.ctx;c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
    }
    blob(x,y,r,lobes,fill,stroke=null,width=1,phase=0) {
      const c=this.ctx;c.beginPath();
      for(let i=0;i<=96;i++){
        const a=i*TAU/96,rr=r*(1+.075*Math.cos(lobes*a+phase));
        const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;
        if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
      }
      c.closePath();if(fill){c.fillStyle=fill;c.fill();}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
    }
    makeLandTile(tx,ty,size){
      const res=56,canvas=document.createElement('canvas');canvas.width=res;canvas.height=res;
      const ctx=canvas.getContext('2d'),img=ctx.createImageData(res,res),d=img.data;
      for(let py=0;py<res;py++)for(let px=0;px<res;px++){
        const x=tx*size+(px+.5)*size/res,y=ty*size+(py+.5)*size/res;
        const w=Ilmpire.landscapeWeights(x,y),noise=5*Math.sin(x/169+y/199)+3*Math.sin(x/71-y/83);
        const colors=[[72,121,76],[133,79,70],[172,143,96],[119,153,162],[120,153,102]];
        const j=(py*res+px)*4;
        for(let ch=0;ch<3;ch++)d[j+ch]=Math.round(w.reduce((sum,f,i)=>sum+f*colors[i][ch],noise));
        d[j+3]=255;
      }
      ctx.putImageData(img,0,0);return canvas;
    }
    districtRoads(left,right,top,bottom){
      const c=this.ctx,I=Ilmpire;
      c.save();c.lineJoin='round';c.lineCap='round';
      for(const road of I.DISTRICT_ROADS){
        const a=I.REGIONS[road.a],b=I.REGIONS[road.b];
        if(Math.max(a.x,b.x)+300<left||Math.min(a.x,b.x)-300>right||
           Math.max(a.y,b.y)+300<top||Math.min(a.y,b.y)-300>bottom)continue;
        c.beginPath();for(let i=0;i<=36;i++){const p=I.roadPoint(road,i/36);if(i===0)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);}
        c.strokeStyle='#26392745';c.lineWidth=165;c.stroke();
        c.strokeStyle='#c6ad7991';c.lineWidth=127;c.stroke();
        c.strokeStyle='#e9d1a16e';c.lineWidth=100;c.stroke();
        c.setLineDash([18,63]);c.lineDashOffset=-(road.a*31);
        c.strokeStyle='#fbf0ce47';c.lineWidth=3;c.stroke();c.setLineDash([]);
      }
      c.restore();
    }
    ground(){
      const c=this.ctx,w=this.width,h=this.height,v=this.view(),half=Ilmpire.GROVE_PITCH/2;
      const left=v.x-w/(2*v.scale)-240,right=v.x+w/(2*v.scale)+240,
            top=v.y-h/(2*v.scale)-240,bottom=v.y+h/(2*v.scale)+240;
      c.fillStyle='#5f8954';c.fillRect(0,0,w,h);
      c.save();c.translate(w/2,h/2);c.scale(v.scale,v.scale);c.translate(-v.x,-v.y);
      // Biome colors are sampled in world coordinates and cached in tiles.
      // No visible region-square edges; the road and water overlays use the
      // same world coordinates as movement and the strategic map.
      const chunk=640;
      for(let tx=Math.floor(left/chunk);tx<=Math.floor(right/chunk);tx++)
       for(let ty=Math.floor(top/chunk);ty<=Math.floor(bottom/chunk);ty++){
        const key=tx+','+ty;let tile=this.landCache.get(key);
        if(!tile){tile=this.makeLandTile(tx,ty,chunk);this.landCache.set(key,tile);
          if(this.landCache.size>90)this.landCache.delete(this.landCache.keys().next().value);}
        c.drawImage(tile,tx*chunk,ty*chunk,chunk,chunk);
      }
      this.districtRoads(left,right,top,bottom);
