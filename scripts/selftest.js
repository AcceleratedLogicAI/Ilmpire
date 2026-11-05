/* ===== selftest.js ===== */
/* Real end-to-end automated verification: cryptography, barracks placement,
   A* doorway pathfinding, live 3-client KA relay sync, and zero-host failover. */
(function(root){
 'use strict';
 const I=root.Ilmpire,{CONFIG}=I;
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 async function waitFor(fn,timeoutMs,label){
  const deadline=Date.now()+timeoutMs;
  while(Date.now()<deadline){if(fn())return;await sleep(45);}
  throw Error('Timed out waiting for: '+label);
 }
 I.runSelfTests=async function(log=()=>{}){
  let passed=0,total=0;
  const check=(cond,msg)=>{total++;if(!cond)throw Error('FAIL: '+msg);passed++;log('✓ '+msg);};

  // 1. Base64url & ECDSA P-256 verification (covering all 256 byte values incl. '-' and '_').
  const sample=new Uint8Array(256);for(let i=0;i<256;i++)sample[i]=i;
  const encoded=I.NET_UTILS.toB64(sample),decoded=I.NET_UTILS.fromB64(encoded);
  check(encoded.includes('-')&&encoded.includes('_'),'Base64url encoding emits - and _ safely');
  check(decoded.length===256&&decoded.every((v,i)=>v===i),'Base64url decoding round-trips all 256 byte values');
  const kp=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const jwk=await crypto.subtle.exportKey('jwk',kp.privateKey);
  const keyStr=['v1',jwk.x,jwk.y,jwk.d].join('.');
  check(I.NET_UTILS.validKey(keyStr),'ECDSA P-256 account key format is valid');

  // 2. Compact shared world has resource-rich groves and safe spawn areas.
  const shared=new I.World({shared:true});
  check(shared.nodes.length===645,'Five biomes seed 645 mineable deposits spread across 25 districts');
  check(I.GROVE_CENTERS.every(([x,y])=>I.RESOURCE_TYPES.slice(0,4).every(type=>
    shared.nodes.some(n=>n.type===type&&Math.hypot(n.x-x,n.y-y)<400))),
    'All 25 groves have the four common materials nearby');
  check(Math.max(...shared.nodes.map(n=>n.x))>4500&&Math.min(...shared.nodes.map(n=>n.x))< -4500&&
    Math.max(...shared.nodes.map(n=>n.y))>4500&&Math.min(...shared.nodes.map(n=>n.y))< -4500,
    'Deposits cover the west, east, north and south reaches of the map');
  const sampleClient=new I.OnlineClient({ephemeral:true});
  const sampleIds=['alpha-account','bravo-account'];
  const spawns=sampleIds.map(id=>sampleClient.spawnForOwner(id));
  check(spawns.every(sp=>I.GROVE_CENTERS.some(([x,y])=>sp.x===x&&sp.y===y)),
    'New accounts spawn close to their own resource-rich grove');
  const collisionClient=new I.OnlineClient({ephemeral:true});
  collisionClient.ownerId='zzzzzzzzzzzzzzzz';collisionClient.connected=true;collisionClient.freshSpawn=true;
  const collisionSpawn=collisionClient.spawnForOwner(collisionClient.ownerId);
  collisionClient.world=new I.World({shared:true});
  collisionClient.world.spawn=collisionSpawn;Object.assign(collisionClient.world.hero,collisionSpawn);
  const other={id:'aaaaaaaaaaaaaaaa',active:true,hero:{...collisionSpawn}};
  collisionClient.peers.set(other.id,other);
  collisionClient.separateOverlappingSpawn(other);
  check(Math.hypot(collisionClient.world.hero.x-other.hero.x,collisionClient.world.hero.y-other.hero.y)>1100,
    'Two accounts that hash to the same grove are re-spawned far apart');
  // Late joiners still learn about all depleted deposits, even past 40 changes.
  const syncClient=new I.OnlineClient({ephemeral:true});syncClient.connected=true;
  syncClient.world.nodes.forEach(node=>{node.amount=0;node.regrow=30;});
  const packets=[];syncClient.sendRelay=packet=>{packets.push(packet);return true;};
  syncClient.broadcastNodes();
  check(packets.length===Math.ceil(syncClient.world.nodes.length/25)&&
        packets.every(p=>p.t==='nd'&&p.d.length<=25&&JSON.stringify(p).length<2048)&&
        packets.reduce((n,p)=>n+p.d.length,0)===syncClient.world.nodes.length,
        'All 645 depleted nodes sync to late joiners in safely-sized packets');
  const placed=[];
  for(let i=0;i<6;i++){
    // Scatter settlements across six districts, preserving buildable pads.
    const here={x:I.GROVE_CENTERS[[12,7,17,6,18,13][i]][0],y:I.GROVE_CENTERS[[12,7,17,6,18,13][i]][1]};
    shared.hero.x=here.x;shared.hero.y=here.y;
    const site=shared.suggestedBarracksSite();
    check(!!site&&shared.checkBarracksPlacement(site).ok,`Barracks site #${i+1} fits cleanly near (${here.x},${here.y}) → (${site?.x},${site?.y})`);
    const b={...shared.makeBarracks(site),id:'b-'+i};
    placed.push(b);shared.extraBarracks=placed.slice();
  }
  const anyOverlap=placed.some((a,i)=>placed.some((b,j)=>j>i&&Math.abs(a.x-b.x)<a.w+35&&Math.abs(a.y-b.y)<a.h+35));
  check(!anyOverlap,'All six barracks footprints are pairwise non-overlapping with 35px clearance');
  check(placed.every(b=>shared.nodes.every(n=>{const cx=Math.max(b.x-b.w/2,Math.min(b.x+b.w/2,n.x)),cy=Math.max(b.y-b.h/2,Math.min(b.y+b.h/2,n.y));return Math.hypot(n.x-cx,n.y-cy)>=n.radius+35;})),'No barracks footprint touches any shared deposits');
  shared.hero.x=0;shared.hero.y=0;

  // 2b. Temporary local playtest cheat. It must not mint permanent inventory.
  const cheat=new I.World({ownerId:'cheat'});
  const originalInventory=JSON.stringify(cheat.resources);
  check(cheat.toggleTestMaterials()&&cheat.canAfford({wood:999999,metal:999999}),
    'H test mode unlocks unlimited resources without adding inventory');
  const cheatSite=cheat.suggestedBarracksSite();
  check(cheat.tryBuildBarracks(cheatSite).ok&&JSON.stringify(cheat.resources)===originalInventory,
    'Barracks construction does not spend resources in test mode');
  check(cheat.cancelConstruction().ok&&JSON.stringify(cheat.resources)===originalInventory,
    'Canceling a test-funded barracks cannot generate a refund exploit');
  cheat.barracks=cheat.makeBarracks(cheatSite);
  check(cheat.tryTrain().ok&&JSON.stringify(cheat.resources)===originalInventory,
    'Soldier recruitment does not spend resources in test mode');
  check(cheat.cancelTraining().ok&&JSON.stringify(cheat.resources)===originalInventory,
    'Canceling test-funded training cannot mint resources');
  check(!cheat.toggleTestMaterials()&&!cheat.canAfford({wood:999999}),
    'Pressing H again restores the normal economy');
  const runner=new I.World();runner.hero.x=0;runner.hero.y=0;
  const startX=runner.hero.x;
  for(let i=0;i<4;i++)runner.step(0.05,{dx:1,dy:0,punch:false,aimMode:'movement'});
  check(runner.hero.x-startX>110,'Fast playtest speed moves the hero over 110 units in 0.2s');
  check(new Set(I.REGIONS.map(r=>r.name)).size===5,'Five GDD and story-inspired biomes are represented');

  // 3. Full gathering, barracks build, soldier training & A* pathfinding out the east doorway.
  const sim=new I.World({ownerId:'sim'});
  const woodNode=sim.nodes.find(n=>n.type==='wood'),stoneNode=sim.nodes.find(n=>n.type==='stone');
  sim.hero.x=woodNode.x;sim.hero.y=woodNode.y+woodNode.radius+CONFIG.heroRadius+8;
  sim.hero.angle=Math.atan2(woodNode.y-sim.hero.y,woodNode.x-sim.hero.x);
  for(let i=0;i<300&&sim.resources.wood<25;i++)sim.step(0.05,{dx:0,dy:0,punch:true});
  sim.hero.x=stoneNode.x;sim.hero.y=stoneNode.y+stoneNode.radius+CONFIG.heroRadius+8;
  sim.hero.angle=Math.atan2(stoneNode.y-sim.hero.y,stoneNode.x-sim.hero.x);
  for(let i=0;i<300&&sim.resources.stone<12;i++)sim.step(0.05,{dx:0,dy:0,punch:true});
  check(sim.resources.wood>=20&&sim.resources.stone>=10,'Hero punches and gathers wood + stone from deposits');
  sim.hero.x=0;sim.hero.y=0;sim.resources.scrap=20;sim.resources.wood=45;
  const site=sim.suggestedBarracksSite();
  check(sim.tryBuildBarracks(site).ok,'Hero starts barracks construction');
  for(let i=0;i<50;i++)sim.step(0.05,{dx:0,dy:0,punch:false});
  check(!!sim.barracks&&!sim.construction,'Barracks construction completes in 2s');
  for(let s=0;s<2;s++){
    check(sim.tryTrain().ok,`Barracks starts training soldier #${s+1}`);
    for(let i=0;i<21;i++)sim.step(0.05,{dx:0,dy:0,punch:false});
  }
  check(sim.soldiers.length===2&&sim.soldiers.every(u=>sim.insideBarracks(u)),'Trained soldiers spawn stationed inside barracks');
  sim.selectAll();
  const westGoal={x:sim.barracks.x-sim.barracks.w/2-220,y:sim.barracks.y};
  check(sim.issueMove(westGoal).ok,'Move order plans A* route around cots, out east doorway, and around walls');
  let wallCollision=false;
  for(let i=0;i<900;i++){
    sim.step(0.05,{dx:0,dy:0,punch:false});
    if(sim.soldiers.some(u=>sim.blocked(u.x,u.y,CONFIG.soldierRadius-.5)))wallCollision=true;
    if(sim.soldiers.every(u=>Math.hypot(u.x-westGoal.x,u.y-westGoal.y)<95))break;
  }
  check(!wallCollision,'Soldiers never clip barracks walls or cots');
  check(sim.soldiers.every(u=>!sim.insideBarracks(u)&&Math.hypot(u.x-westGoal.x,u.y-westGoal.y)<95),'Soldiers exit east doorway and arrive west of barracks');

  // 3b. GDD Frontier resources, territory capture and elite recruitment.
  check(['aquite','lavite','solargold','cryo'].every(k=>I.RESOURCE_TYPES.includes(k)&&shared.nodes.some(n=>n.type===k)),
    'Aquite, Lavite, Solar-Gold and Cryo-Crystals appear in their biomes');
  check(I.REGIONS.filter(r=>r.rare).every(r=>shared.nodes.some(n=>n.type===r.rare&&Math.hypot(n.x-r.x,n.y-r.y)<500)),
    'Each elemental biome contains its corresponding rare resource');
  const founder=new I.World({shared:true,ownerId:'founder'});founder.ownerName='Founder';
  founder.hero.x=0;founder.hero.y=0;
  for(let i=0;i<110;i++)founder.step(.05,{dx:0,dy:0,punch:false});
  const center=founder.currentRegion();
  check(founder.territories[center.index].ownerId==='founder'&&founder.xp>=70,
    'Holding a neutral territory pedestal for five seconds claims it and awards XP');
  check(!founder.applyTerritoryClaim(center.index,'intruder','Intruder',Date.now()+5000),
    'A later conflicting claim cannot steal an existing territory');
  founder.barracks=founder.makeBarracks({x:-1000,y:0});founder.toggleTestMaterials();
  founder.initV6();founder.structures.push({id:'test-archery',type:'archery',x:550,y:500,hp:250,maxHp:250,cooldown:0,production:0});
  for(const v of Object.keys(I.TROOP_TYPES)){
    check(founder.tryTrain(v).ok,`${I.TROOP_TYPES[v].label} can enter the training queue in test mode`);
    check(founder.cancelTraining().ok,`${I.TROOP_TYPES[v].label} refunds safely`);
  }
  check(founder.resources.aquite===0&&founder.resources.solargold===0,
    'Unlimited test mode never fabricates rare materials in saved inventory');
  // 4. Live 3-client KA relay test: two players build barracks + zero-host failover.
  log('Connecting ephemeral test clients to live KA relay…');
  const testRoom='ilmpire-test-'+Math.random().toString(36).slice(2,10);
  const clientA=new I.OnlineClient({room:testRoom,ephemeral:true});
  const clientB=new I.OnlineClient({room:testRoom,ephemeral:true});
  let clientC=null,ticker=null;
  try{
    await clientA.connect('Alpha');
    await waitFor(()=>clientA.connected,6000,'Alpha connects first to relay room');
    await clientB.connect('Bravo');
    ticker=setInterval(()=>{
      const now=performance.now();
      clientA.step(0.05,{dx:0,dy:0,punch:false},now);
      clientB.step(0.05,{dx:0,dy:0,punch:false},now);
      if(clientC)clientC.step(0.05,{dx:0,dy:0,punch:false},now);
    },45);
    await waitFor(()=>clientA.connected&&clientB.connected&&clientA.onlinePlayerCount()===2&&clientB.onlinePlayerCount()===2,9000,'Alpha and Bravo join shared relay room');
    await waitFor(()=>Math.hypot(clientA.world.hero.x-clientB.world.hero.x,clientA.world.hero.y-clientB.world.hero.y)>1100,5000,'Alpha and Bravo have distinct, well-separated spawns');
    check(true,'Live KA relay connected Alpha + Bravo into one shared room');
    check(true,'Two players start in different areas of the map');
    const firstClaim=clientA.world.currentRegion();
    const claimedAt=Date.now();
    check(clientA.world.applyTerritoryClaim(firstClaim.index,clientA.ownerId,'Alpha',claimedAt),
      'Alpha captures a territory in the shared room');
    clientA.broadcastTerritories();
    await waitFor(()=>clientB.world.territories[firstClaim.index].ownerId===clientA.ownerId,5000,
      'Bravo receives Alpha territory ownership');
    check(true,'Claimed territory synchronizes to the second player');

    // Alpha builds a barracks at (-1000, 0).
    clientA.world.hero.x=0;clientA.world.hero.y=-60;
    clientA.world.resources={wood:40,stone:20,scrap:20,metal:0};
    check(clientA.execute('build',{x:-1000,y:0}).ok,'Alpha starts building barracks at (-1000,0)');
    for(let i=0;i<50;i++)clientA.step(0.05,{dx:0,dy:0,punch:false},performance.now());
    check(!!clientA.world.barracks,'Alpha barracks construction completed');
    await waitFor(()=>clientB.world.extraBarracks.some(b=>b.x===-1000&&b.ownerName==='Alpha'),5000,'Bravo receives Alpha barracks');
    clientB.world.hero.x=0;clientB.world.hero.y=60;
    check(!clientB.world.checkBarracksPlacement({x:-1000,y:0}).ok,'Bravo cannot overlap Alpha barracks');

    // Bravo builds independently on a different resource-rich district.
    clientB.world.hero.x=I.GROVE_CENTERS[18][0];clientB.world.hero.y=I.GROVE_CENTERS[18][1];
    const bravoSite=clientB.world.suggestedBarracksSite();
    clientB.world.resources={wood:50,stone:20,scrap:25,metal:0};
    check(!!bravoSite&&clientB.execute('build',bravoSite).ok,'Bravo starts a barracks on a separate district');
    for(let i=0;i<50;i++)clientB.step(0.05,{dx:0,dy:0,punch:false},performance.now());
    check(!!clientB.world.barracks,'Bravo barracks construction completed');
    clientB.world.toggleTestMaterials();
    check(clientB.execute('train',{variant:'aqua'}).ok,'Bravo trains an Aqua Guard with unlimited test materials');
    for(let i=0;i<50;i++)clientB.step(0.05,{dx:0,dy:0,punch:false},performance.now());
    check(clientB.world.soldiers.length===1&&clientB.world.soldiers[0].variant==='aqua','Bravo Aqua Guard spawned inside the barracks');
    await waitFor(()=>clientA.world.extraBarracks.some(b=>b.x===bravoSite.x&&b.y===bravoSite.y&&b.ownerName==='Bravo')&&
      clientA.world.remotePlayers.some(p=>p.name==='Bravo'&&(p.soldiers||[]).length===1),5000,'Alpha receives Bravo barracks and soldier');
    check(clientA.world.remotePlayers.some(p=>p.name==='Bravo'&&(p.soldiers||[]).some(s=>s.variant==='aqua')),'Aqua Guard type synchronizes to Alpha');
    check(true,'Both players simultaneously own separate barracks & troops in the shared room');

    // Shared deposit depletion sync.
    const targetIdx=0,nA=clientA.world.nodes[targetIdx];
    clientA.world.hero.x=nA.x;clientA.world.hero.y=nA.y+nA.radius+CONFIG.heroRadius+6;
    clientA.world.hero.angle=Math.atan2(nA.y-clientA.world.hero.y,nA.x-clientA.world.hero.x);
    for(let i=0;i<15&&nA.amount===CONFIG.nodeCapacity;i++)clientA.step(0.05,{dx:0,dy:0,punch:true},performance.now());
    await waitFor(()=>clientB.world.nodes[targetIdx].amount<CONFIG.nodeCapacity,5000,'Shared deposit punch syncs to Bravo');
    await waitFor(()=>clientB.world.nodes[targetIdx].amount===nA.amount,5000,'Shared deposit amounts converge');
    check(clientB.world.nodes[targetIdx].amount===nA.amount,'Shared deposit amount matches across players');

    // Zero-host failover: disconnect Alpha (first player) and connect Charlie!
    clientA.disconnect();
    await sleep(650);
    check(clientB.connected,'Bravo stays connected uninterrupted when Alpha leaves');
    clientC=new I.OnlineClient({room:testRoom,ephemeral:true});
    await clientC.connect('Charlie');
    await waitFor(()=>clientC.connected&&clientC.world.extraBarracks.some(b=>b.x===bravoSite.x&&b.y===bravoSite.y&&b.ownerName==='Bravo'),7000,'Charlie joins room after Alpha left and receives Bravo barracks');
    check(true,'Zero-host failover verified: Charlie joined seamlessly after first player left');
  }finally{
    if(ticker)clearInterval(ticker);
    clientA.disconnect();clientB.disconnect();if(clientC)clientC.disconnect();
  }
  return {ok:passed===total,passed,total};
 };
 root.__ilmpireRunTests=I.runSelfTests;
})(globalThis);


