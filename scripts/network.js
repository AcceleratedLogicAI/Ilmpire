/* ===== network.js ===== */
/* Hostless single-room multiplayer over the KA Cloudflare Durable Object relay.
   Everyone joins one global shared room (no room codes, no player host tab).
   The relay broadcasts signed peer announcements, player/barracks/soldier
   states, and shared deposit hits directly across all connected sockets. */
(function(root){
 'use strict';
 const I=root.Ilmpire,{CONFIG}=I;
 const RELAY='wss://ilmpire.acceleratedlogicai.com';
 // Separate room from older 36-deposit clients: hit messages identify nodes by index.
 const GLOBAL_ROOM='ilmpire-world-v15-scatters',APP='ilm7';
 const TOKEN_KEY='ilmpire_relay_account_v2',SAVE_PREFIX='ilmpire_online_frontier_v15:';
 const LEGACY_SAVE_PREFIX='ilmpire_online_frontier_v8:';
 const encoder=new TextEncoder();
 const toB64=a=>{let out='';for(const n of new Uint8Array(a))out+=String.fromCharCode(n);return btoa(out).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
 const fromB64=s=>{let q=String(s).replace(/-/g,'+').replace(/_/g,'/');while(q.length%4)q+='=';const bin=atob(q),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a;};
 const randId=len=>toB64(crypto.getRandomValues(new Uint8Array(len)));
 const sha256B64=async text=>toB64(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
 const ownerFromXY=async(x,y)=>(await sha256B64(x+'.'+y)).slice(0,16);
 const validKey=token=>/^v1\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(token);
 const cleanName=s=>String(s||'Hero').replace(/[^\w \-]/g,'').trim().slice(0,20)||'Hero';
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 const lerpAngle=(a,b,t)=>{const d=Math.atan2(Math.sin(b-a),Math.cos(b-a));return a+d*t;};
 const overlapsFootprint=(a,b)=>!!a&&!!b&&Math.abs(a.x-b.x)<(a.w+b.w)/2+35&&Math.abs(a.y-b.y)<(a.h+b.h)/2+35;
 const earlierSite=(a,b,ownerA,ownerB)=>{
   const ta=finite(a?.builtAt)?a.builtAt:Infinity,tb=finite(b?.builtAt)?b.builtAt:Infinity;
   return ta!==tb?ta<tb:String(ownerA)<String(ownerB);
 };
 const tokenStore={
   get(){try{return localStorage.getItem(TOKEN_KEY)||'';}catch{return'';}},
   set(t){try{localStorage.setItem(TOKEN_KEY,t);return true;}catch{return false;}},
   forget(){try{localStorage.removeItem(TOKEN_KEY);}catch{}}
 };

 class OnlineClient {
  constructor(options={}){
    this.world=options.world||new I.World({shared:true});
    this.room=String(options.room||GLOBAL_ROOM);
    this.ephemeral=!!options.ephemeral;
    this.active=false;this.connected=false;this.connecting=false;this.ws=null;
    this.token=this.ephemeral?(options.token||''):tokenStore.get();
    this.tokenSaved=this.ephemeral?true:!!this.token;
    this.name='Hero';this.ownerId='';this.peerId='';this.loginTs=0;this.idSig='';
    this.accountPublic=null;this.accountPrivate=null;
    this.doorHolder='';this.departedDoorHolder='';
    this.peers=new Map();this.senderOwners=new Map();this.pendingStates=new Map();this.timers=new Set();
    this.generation=0;this.retryTimer=null;this.handshakeTimer=null;this.bgTimer=null;this.bgLastAt=0;
    this.seq=0;this.lastSend=0;this.lastSave=0;this.wasActiveMotion=false;this.lastUnknownAnnounce=0;
    this.freshSpawn=false;
    this.tabId=randId(10);this.accountIsGuest=false;
    this.accountChannel=null;
    if(!this.ephemeral&&typeof BroadcastChannel!=='undefined')try{
      this.accountChannel=new BroadcastChannel('ilmpire-active-accounts-v17');
      this.accountChannel.addEventListener('message',event=>{
        const m=event.data;
        if(m?.type==='probe'&&m.tabId!==this.tabId&&this.active&&this.ownerId&&m.ownerId===this.ownerId){
          this.accountChannel?.postMessage({type:'present',ownerId:this.ownerId,to:m.tabId,from:this.tabId});
        }
      });
    }catch{}
    this.status='Offline practice. Connect to enter the shared world.';
    this.onStatus=()=>{};this.onEnter=()=>{};this.onLeave=()=>{};this.onChange=()=>{};
    if(!this.ephemeral&&typeof window!=='undefined'){
      window.addEventListener('pagehide',()=>{if(this.active)this.saveAccount(true);});
    }
  }
  setStatus(s){this.status=s;this.onStatus(s);}
  later(fn,ms){
    const id=setTimeout(()=>{this.timers.delete(id);if(this.active)fn();},ms);
    this.timers.add(id);return id;
  }
  clearTimers(){for(const id of this.timers)clearTimeout(id);this.timers.clear();}
  rawSend(ws,message){
    if(!ws||ws!==this.ws||ws.readyState!==WebSocket.OPEN)return false;
    try{ws.send(JSON.stringify(message));return true;}catch{return false;}
  }
  onlinePlayerCount(){
    let n=this.connected?1:0;
    for(const p of this.peers.values())if(p.active)n++;
    return n;
  }
  refreshStatus(){
    if(!this.connected)return;
    const count=this.onlinePlayerCount();
    const note=(this.accountIsGuest?' · separate second-window account':'')+(this.tokenSaved?'':' · browser storage blocked; back up your key');
    this.setStatus(`Connected to shared world · ${count} player${count===1?'':'s'} online · ${this.ws?.mode==='https'?'HTTPS fallback':'WebSocket'}${note}`);
  }
  spawnIndexForOwner(id){
    // A stable account maps to a resource-rich part of the field rather than
    // everybody piling into the central grove. No host or account registry needed.
    let hash=2166136261;for(let i=0;i<id.length;i++){
      hash=Math.imul(hash^id.charCodeAt(i),16777619)>>>0;
    }
    return I.SPAWN_GROVES[hash%I.SPAWN_GROVES.length];
  }
  spawnForOwner(id){
    const [x,y]=I.GROVE_CENTERS[this.spawnIndexForOwner(id)];
    return {x,y};
  }
  separateOverlappingSpawn(peer){
    if(!this.freshSpawn||!peer?.hero||!this.connected)return;
    const w=this.world,h=w.hero;
    if(w.barracks||w.construction||Math.hypot(h.x-w.spawn.x,h.y-w.spawn.y)>250)return;
    if(Math.hypot(h.x-peer.hero.x,h.y-peer.hero.y)>1100)return;
    // Stable tie-break avoids both players racing to the same next grove.
    if(this.ownerId<peer.id)return;
    const groves=I.GROVE_CENTERS,base=I.SPAWN_GROVES.indexOf(this.spawnIndexForOwner(this.ownerId));
    for(let step=1;step<I.SPAWN_GROVES.length;step++){
      const [x,y]=groves[I.SPAWN_GROVES[(base+step)%I.SPAWN_GROVES.length]],site={x,y};
      if([...this.peers.values()].some(p=>p.active&&p.hero&&Math.hypot(p.hero.x-x,p.hero.y-y)<1450))continue;
      if(w.allBarracks().some(b=>Math.hypot(b.x-x,b.y-y)<1250)||w.allConstructions().some(b=>Math.hypot(b.x-x,b.y-y)<1250))continue;
      const open=w.nearestOpen(site,CONFIG.heroRadius,h,true);
      if(!open)continue;
      w.spawn=site;h.x=open.x;h.y=open.y;
      this.saveAccount(true);this.broadcastState(true);this.onChange();
      return;
    }
  }
  prepareWorld(){
    const w=this.world;
    w.ownerId=this.ownerId;w.ownerName=this.name;
    const fresh=new I.World({shared:true,ownerId:this.ownerId});
    w.nodes=fresh.nodes;w.remotePlayers=[];w.extraBarracks=[];w.extraConstructions=[];
    w.selected.clear();w.effects=[];w.notice='';w.noticeTime=0;
    w.territories=fresh.territories;w.captureProgress=0;w.captureRegion=-1;
    let saved=null;
    if(!this.ephemeral){
      try{
        let own=localStorage.getItem(SAVE_PREFIX+this.ownerId);
        if(!own){
          const legacy=localStorage.getItem(LEGACY_SAVE_PREFIX+this.ownerId);
          // Copy, never delete or overwrite the v14 save. It remains a backup.
          if(legacy){
            const candidate=JSON.parse(legacy);
            if(candidate?.v===2&&Number.isFinite(candidate?.hero?.x)&&Number.isFinite(candidate?.hero?.y)){
              localStorage.setItem(SAVE_PREFIX+this.ownerId,legacy);own=legacy;
              this.migratedFromV14=true;
            }
          }
        }
        saved=own?JSON.parse(own):null;
      }catch{saved=null;}
    }
    const validSaved=!!(saved&&saved.v===2&&saved.hero&&finite(saved.hero.x)&&finite(saved.hero.y));
    // Safely migrate idle v2 starters (but preserve their inventory). Keep any
    // established barracks, troops or remote exploration right where they were.
    const legacyStarter=validSaved&&!saved.barracks&&!saved.construction&&
      !(saved.soldiers?.length)&&Math.hypot(saved.hero.x,saved.hero.y)<450&&
      Math.hypot(saved.spawn?.x||0,saved.spawn?.y||0)<300;
    if(legacyStarter){
      const newStart=this.spawnForOwner(this.ownerId);
      saved.spawn=newStart;saved.hero={...saved.hero,x:newStart.x,y:newStart.y};
    }
    this.freshSpawn=!validSaved||legacyStarter;
    if(validSaved){
      w.spawn=saved.spawn&&finite(saved.spawn.x)&&finite(saved.spawn.y)?saved.spawn:this.spawnForOwner(this.ownerId);
      w.hero={x:saved.hero.x,y:saved.hero.y,angle:finite(saved.hero.angle)?saved.hero.angle:0,
        walking:false,walk:0,punchRemaining:0,punchArm:1,punchCount:0,punchHitDone:true};
      w.resources={wood:10,stone:0,scrap:7,metal:0,aquite:0,lavite:0,solargold:0,cryo:0,herbs:0,quartz:0,obsidian:0,relic:0};
      for(const k of I.RESOURCE_TYPES)if(Number.isInteger(saved.resources?.[k])&&saved.resources[k]>=0)w.resources[k]=saved.resources[k];
      w.barracks=saved.barracks&&finite(saved.barracks.x)&&finite(saved.barracks.y)?
        {...w.makeBarracks(saved.barracks),builtAt:finite(saved.barracks.builtAt)?saved.barracks.builtAt:Date.now()}:null;
      w.construction=saved.construction&&finite(saved.construction.x)&&finite(saved.construction.y)?
        {...w.makeBarracks(saved.construction),builtAt:finite(saved.construction.builtAt)?saved.construction.builtAt:Date.now(),
         remaining:Math.max(0.2,Math.min(CONFIG.barracksSeconds,Number(saved.construction.remaining)||CONFIG.barracksSeconds)),
         total:CONFIG.barracksSeconds,debugFunded:saved.construction.debugFunded===true}:null;
      w.training=saved.training&&finite(saved.training.remaining)?
        {remaining:Math.max(0.1,Math.min(CONFIG.recruitSeconds,saved.training.remaining)),total:CONFIG.recruitSeconds,blocked:false,debugFunded:saved.training.debugFunded===true,variant:I.TROOP_TYPES[saved.training.variant]?saved.training.variant:'standard'}:null;
      w.nextSoldierId=Number.isInteger(saved.nextSoldierId)&&saved.nextSoldierId>=1?saved.nextSoldierId:1;
      w.soldiers=Array.isArray(saved.soldiers)?saved.soldiers.slice(0,CONFIG.soldierLimit).filter(u=>u&&finite(u.x)&&finite(u.y)).map((u,idx)=>({
        id:typeof u.id==='string'&&u.id.startsWith(this.ownerId+'-')?u.id:`${this.ownerId}-soldier-${idx+1}`,
        type:'soldier',variant:I.TROOP_TYPES[u.variant]?u.variant:'standard',x:u.x,y:u.y,angle:finite(u.angle)?u.angle:0,
        order:u.order==='follow'?'follow':'hold',stationed:!!u.stationed,
        homeBarracksId:w.barracks?.id||'',goal:null,path:[],replan:0,walk:0,walking:false,stuck:0
      })):[];
    }else{
      const sp=this.spawnForOwner(this.ownerId);
      w.spawn=sp;
      const open=w.nearestOpen(sp,CONFIG.heroRadius,null,false)||sp;
      w.hero={x:open.x,y:open.y,angle:0,walking:false,walk:0,punchRemaining:0,punchArm:1,punchCount:0,punchHitDone:true};
      w.resources={wood:10,stone:0,scrap:7,metal:0,aquite:0,lavite:0,solargold:0,cryo:0,herbs:0,quartz:0,obsidian:0,relic:0};
      w.barracks=null;w.construction=null;w.soldiers=[];w.training=null;w.nextSoldierId=1;
    }
    w.xp=Number.isFinite(saved?.xp)?Math.max(0,Math.min(1e8,saved.xp)):0;
    w.level=1+Math.floor(w.xp/120);
    if(Array.isArray(saved?.ownedTerritories))for(const row of saved.ownedTerritories){
      if(Array.isArray(row))w.applyTerritoryClaim(row[0],this.ownerId,this.name,row[1]);
    }
    w.onTerritoryClaim=(i,at)=>{
      this.sendRelay({a:APP,t:'cl',i,ts:at});this.saveAccount(true);this.broadcastState(true);
    };
    w.onNodeHit=(node)=>{
      const idx=w.nodes.indexOf(node);
      if(idx>=0)this.sendRelay({a:APP,t:'hit',i:idx,m:node.amount,r:Math.round((node.regrow||0)*10)/10});
      this.saveAccount(true);
    };
  }
  saveAccount(force=false){
    if(this.ephemeral||!this.ownerId)return;
    const now=Date.now();if(!force&&now-this.lastSave<2500)return;
    const w=this.world;
    const payload={
      v:2,spawn:w.spawn,hero:{x:Math.round(w.hero.x),y:Math.round(w.hero.y),angle:+w.hero.angle.toFixed(3)},
      resources:w.resources,
      barracks:w.barracks?{x:w.barracks.x,y:w.barracks.y,builtAt:w.barracks.builtAt||now}:null,
      construction:w.construction?{x:w.construction.x,y:w.construction.y,remaining:+w.construction.remaining.toFixed(2),builtAt:w.construction.builtAt||now,debugFunded:!!w.construction.debugFunded}:null,
      training:w.training?{remaining:+w.training.remaining.toFixed(2),debugFunded:!!w.training.debugFunded,variant:w.training.variant||'standard'}:null,
      nextSoldierId:w.nextSoldierId,xp:w.xp,
      ownedTerritories:w.territories.filter(t=>t.ownerId===this.ownerId).map(t=>[t.index,t.at]),
      soldiers:w.soldiers.map(u=>({id:u.id,variant:u.variant||'standard',x:Math.round(u.x),y:Math.round(u.y),angle:+u.angle.toFixed(2),order:u.order==='follow'?'follow':'hold',stationed:!!u.stationed}))
    };
    try{localStorage.setItem(SAVE_PREFIX+this.ownerId,JSON.stringify(payload));this.lastSave=now;}catch{}
  }
  async connect(name){
    if(this.active)return;
    if(!root.crypto?.subtle){this.setStatus('Online play requires HTTPS, localhost, or a secure browser context.');return;}
    this.active=true;this.connecting=true;this.connected=false;
    this.name=cleanName(name||this.name);
    const gen=++this.generation;
    this.setStatus('Connecting to the shared world relay…');
    try{
      let token=this.token;
      // Multiple tabs traditionally reused the exact same account, causing
      // the first tab to disconnect when the second authenticated.
      if(token&&!this.ephemeral&&this.accountChannel&&validKey(token)){
        const [,px,py]=token.split('.'),sameId=await ownerFromXY(px,py);
        const busy=await new Promise(resolve=>{
          let found=false;
          const listener=event=>{const d=event.data;if(d?.type==='present'&&d.to===this.tabId&&d.ownerId===sameId)found=true;};
          this.accountChannel.addEventListener('message',listener);
          this.accountChannel.postMessage({type:'probe',tabId:this.tabId,ownerId:sameId});
          setTimeout(()=>{this.accountChannel?.removeEventListener('message',listener);resolve(found);},220);
        });
        if(!this.active||gen!==this.generation)return;
        if(busy){
          let guest='';try{guest=sessionStorage.getItem(TOKEN_KEY+'_second_window')||'';}catch{}
          if(!validKey(guest)){
            const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
            const key=await crypto.subtle.exportKey('jwk',pair.privateKey);
            guest=['v1',key.x,key.y,key.d].join('.');
            try{sessionStorage.setItem(TOKEN_KEY+'_second_window',guest);}catch{}
          }
          token=guest;this.token=guest;this.accountIsGuest=true;this.tokenSaved=true;
          this.setStatus('Second game window detected · connecting as a separate Hero…');
        }
      }
      if(!token){
        const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
        const jwk=await crypto.subtle.exportKey('jwk',pair.privateKey);
        if(!this.active||gen!==this.generation)return;
        token=['v1',jwk.x,jwk.y,jwk.d].join('.');
        this.token=token;this.tokenSaved=this.ephemeral?true:tokenStore.set(token);
      }
      if(!validKey(token))throw Error('Invalid saved account key. Restore a valid key or forget it.');
      const [,x,y,d]=token.split('.');
      const accountPublic={kty:'EC',crv:'P-256',x,y};
      const accountPrivate=await crypto.subtle.importKey('jwk',{...accountPublic,d},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
      const ownerId=await ownerFromXY(x,y);
      if(!this.active||gen!==this.generation)return;
      this.accountPublic=accountPublic;this.accountPrivate=accountPrivate;this.ownerId=ownerId;
      this.loginTs=Date.now();
      this.prepareWorld();
      this.onEnter(this.world);
      this.startBackgroundLoop();
      await this.openSocket();
    }catch(error){
      if(gen!==this.generation)return;
      this.active=false;this.connecting=false;this.stopBackgroundLoop();
      this.setStatus('Could not start online play: '+String(error.message||error));
    }
  }
  startBackgroundLoop(){
    this.stopBackgroundLoop();this.bgLastAt=performance.now();
    this.bgTimer=setInterval(()=>{
      const now=performance.now(),dt=Math.min(2,Math.max(0,(now-this.bgLastAt)/1000));
      this.bgLastAt=now;
      if(!this.active||!this.connected)return;
      if(typeof document!=='undefined'&&document.hidden){
        // Browsers throttle background timers to ~1Hz; sub-step so construction,
        // training and regrowth keep real-time pace while the tab is hidden.
        let remaining=dt;
        while(remaining>0.0001){const s=Math.min(.05,remaining);this.step(s,{dx:0,dy:0,punch:false,aimMode:'movement'},now);remaining-=s;}
      }
    },250);
  }
  stopBackgroundLoop(){if(this.bgTimer){clearInterval(this.bgTimer);this.bgTimer=null;}}
  async openSocket(){
    if(!this.active)return;
    const gen=this.generation;
    this.connected=false;this.connecting=true;this.clearTimers();
    this.peerId=randId(12);this.doorHolder='';this.departedDoorHolder='';
    this.senderOwners.clear();this.pendingStates.clear();
    const proof=encoder.encode([APP,this.room,this.peerId,this.ownerId,String(this.loginTs)].join('|'));
    this.idSig=toB64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},this.accountPrivate,proof));
    if(!this.active||gen!==this.generation)return;
    let ws;
    try{ws=new I.TransportSocket(RELAY,this.room);}
    catch{this.retry('Could not reach the KA relay. Retrying…');return;}
    this.ws=ws;clearTimeout(this.handshakeTimer);
    this.handshakeTimer=setTimeout(()=>{if(this.ws===ws&&!this.connected)this.retry('Relay handshake timeout on both configured endpoints. Check the relay link in the Online menu.',ws);},35000);
    ws.onopen=()=>{
      if(gen!==this.generation)return;
      const hello={type:'hello',action:'join',peerId:this.peerId};
      this.rawSend(ws,hello);
      // Reliable retry for lost control frames; no new socket and no new identity.
      for(const ms of [1600,4400,8500])this.later(()=>{
        if(this.ws===ws&&!this.connected&&ws.readyState===WebSocket.OPEN)this.rawSend(ws,hello);
      },ms);
    };
    ws.onmessage=event=>{
      if(this.ws!==ws||gen!==this.generation||typeof event.data!=='string'||event.data.length>8192)return;
      let p;try{p=JSON.parse(event.data);}catch{return;}
      if(p?.type!=='relay_event'&&p?.type!=='chat')return;
      if(p.type==='relay_event')this.handleRelayEvent(p,ws);
      else if(p.type==='chat'&&typeof p.text==='string'&&typeof p.senderId==='string')this.handleChat(p.text,p.senderId,gen);
    };
    ws.onerror=event=>this.retry(String(event?.message||'Both relay transports failed. Check whether Cloudflare Workers is reachable.').slice(0,190),ws);
    ws.onclose=event=>this.retry('Relay closed (code '+(event?.code||'unknown')+'). Reconnecting…',ws);
  }
  enterConnected(){
    const first=!this.connected;
    this.connected=true;this.connecting=false;clearTimeout(this.handshakeTimer);
    if(first){
      this.announce(true);
      this.broadcastState(true);
      this.broadcastTerritories();
      this.refreshStatus();
    }
  }
  handleRelayEvent(event,ws){
    if(this.ws!==ws)return;
    const ev=event.peerEvent;
    if(ev==='room_created'){
      this.doorHolder=this.peerId;this.departedDoorHolder='';
      this.enterConnected();return;
    }
    if(ev==='lobby_exists'){
      const holder=String(event.peerId||'');
      if(!this.connected){
        this.doorHolder=holder;
        this.rawSend(ws,{type:'hello',action:'join',peerId:this.peerId});
      }else if(holder&&holder===this.departedDoorHolder){
        // Previous door-holder socket is still finishing close on the DO; retry latching shortly.
        this.later(()=>this.rawSend(ws,{type:'hello',action:'create',peerId:this.peerId}),420);
      }else{
        this.doorHolder=holder;this.departedDoorHolder='';
      }
      return;
    }
    if(ev==='connected'){
      this.doorHolder=String(event.detail||this.doorHolder||'');
      this.enterConnected();return;
    }
    if(ev==='identity_confirmed'&&this.connected){this.refreshStatus();return;}
    if(ev==='user_joined'&&this.connected){
      this.later(()=>{this.announce(false);this.broadcastState(true);this.broadcastNodes();this.broadcastTerritories();},45+Math.floor(Math.random()*130));
      return;
    }
    if(ev==='user_left'){
      this.markSenderLeft(String(event.peerId||''));return;
    }
    if(ev==='host_left'){
      const gone=String(event.peerId||'');
      this.departedDoorHolder=gone;this.markSenderLeft(gone);
      // Hostless relay: a leaving connection cannot terminate the world.
      this.refreshStatus();
      return;
    }
    if(ev==='error'&&!this.connected){
      // e.g. "No host is in this room yet." — the door-holder left between our
      // create/join round-trip; simply claim the door ourselves.
      this.later(()=>this.rawSend(ws,{type:'hello',action:'create',peerId:this.peerId}),160);
    }
  }
  markSenderLeft(senderId){
    if(!senderId)return;
    const ownerId=this.senderOwners.get(senderId);
    this.senderOwners.delete(senderId);this.pendingStates.delete(senderId);
    if(!ownerId)return;
    const peer=this.peers.get(ownerId);
    if(peer&&peer.senderId===senderId){
      peer.active=false;peer.leftAt=Date.now();
      if(!peer.barracks&&!peer.construction&&(!peer.soldiers||!peer.soldiers.length))this.peers.delete(ownerId);
      this.syncWorldPeers();this.refreshStatus();this.onChange();
    }
  }
  sendRelay(packet){
    if(!this.ws||this.ws.readyState!==WebSocket.OPEN)return false;
    const text=JSON.stringify(packet);
    if(text.length>2048)return false;
    if((this.ws.bufferedAmount||0)>128000)return false;
    try{this.ws.send(JSON.stringify({type:'chat_send',text}));return true;}catch{return false;}
  }
  announce(askWorld=false){
    if(!this.connected||!this.accountPublic||!this.idSig)return false;
    return this.sendRelay({
      a:APP,t:'id',u:this.ownerId,n:this.name,
      x:this.accountPublic.x,y:this.accountPublic.y,
      p:this.peerId,ts:this.loginTs,g:this.idSig,k:askWorld?1:0
    });
  }
  broadcastTerritories(){
    if(!this.connected)return;
    for(const t of this.world.territories||[]){
      if(t.ownerId===this.ownerId)this.sendRelay({a:APP,t:'cl',i:t.index,ts:t.at});
    }
  }
  broadcastNodes(){
    if(!this.connected)return;
    const changed=[];
    for(let i=0;i<this.world.nodes.length;i++){
      const n=this.world.nodes[i];
      if(n.amount<n.capacity||n.regrow>0)changed.push([i,n.amount,Math.round((n.regrow||0)*10)/10]);
    }
    // Split updates so the 2KB relay packet limit and 40-item receiver cap
    // cannot silently drop late-join deposit sync after extended play.
    for(let i=0;i<changed.length;i+=25)this.sendRelay({a:APP,t:'nd',d:changed.slice(i,i+25)});
  }
  broadcastState(force=false){
    if(!this.connected)return false;
    const now=performance.now(),w=this.world,h=w.hero;
    if(!force&&now-this.lastSend<85)return false;
    this.lastSend=now;
    const soldiers=w.soldiers.slice(0,CONFIG.soldierLimit).map((u,idx)=>{
      const tail=String(u.id).split('-').pop()||String(idx+1);
      return [tail,Math.round(u.x),Math.round(u.y),+u.angle.toFixed(2),u.walking?1:0,u.variant||'standard'];
    });
    return this.sendRelay({
      a:APP,t:'st',q:++this.seq,n:this.name,
      h:[Math.round(h.x),Math.round(h.y),+h.angle.toFixed(2),h.walking?1:0,+h.punchRemaining.toFixed(2),h.punchArm===1?1:-1],lv:w.level,
      b:w.barracks?[Math.round(w.barracks.x),Math.round(w.barracks.y),w.barracks.builtAt||this.loginTs]:null,
      c:w.construction?[Math.round(w.construction.x),Math.round(w.construction.y),+w.construction.remaining.toFixed(1),w.construction.builtAt||this.loginTs]:null,
      s:soldiers
    });
  }
  async handleChat(text,senderId,gen){
    if(!senderId||senderId===this.peerId||text.length>2048)return;
    let m;try{m=JSON.parse(text);}catch{return;}
    if(!m||m.a!==APP||typeof m.t!=='string'||gen!==this.generation)return;
    if(m.t==='id'){
      if(m.p!==senderId||typeof m.u!=='string'||m.u.length!==16||
         typeof m.x!=='string'||typeof m.y!=='string'||
         !/^[A-Za-z0-9_-]{43}$/.test(m.x)||!/^[A-Za-z0-9_-]{43}$/.test(m.y)||
         !Number.isSafeInteger(m.ts)||typeof m.g!=='string'||m.g.length>120)return;
      try{
        const expected=await ownerFromXY(m.x,m.y);
        if(expected!==m.u||gen!==this.generation)return;
        const pub=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:m.x,y:m.y},{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
        const proof=encoder.encode([APP,this.room,senderId,m.u,String(m.ts)].join('|'));
        const ok=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pub,fromB64(m.g),proof);
        if(!ok||gen!==this.generation||!this.active)return;
      }catch{return;}
      if(m.u===this.ownerId){
        if(m.ts>this.loginTs||(m.ts===this.loginTs&&senderId>this.peerId)){
          this.disconnect('This account connected in another tab or device. Returned to offline practice.');
        }else this.announce(false);
        return;
      }
      this.senderOwners.set(senderId,m.u);
      let peer=this.peers.get(m.u);
      if(!peer){
        peer={id:m.u,senderId,name:cleanName(m.n),active:true,seq:0,lastSeen:performance.now(),leftAt:0,
              hero:null,barracks:null,construction:null,soldiers:[],soldierMap:new Map()};
        this.peers.set(m.u,peer);
      }else{
        peer.senderId=senderId;peer.name=cleanName(m.n);peer.active=true;peer.seq=0;peer.lastSeen=performance.now();peer.leftAt=0;
      }
      const queued=this.pendingStates.get(senderId);
      if(queued){this.pendingStates.delete(senderId);this.applyPeerState(peer,queued);}
      this.syncWorldPeers();this.refreshStatus();this.onChange();
      if(m.k===1){
        this.later(()=>{this.announce(false);this.broadcastState(true);this.broadcastNodes();this.broadcastTerritories();},35+Math.floor(Math.random()*110));
      }
      return;
    }
    const ownerId=this.senderOwners.get(senderId);
    if(!ownerId){
      if(m.t==='st'){
        this.pendingStates.set(senderId,m);
        if(this.pendingStates.size>32)this.pendingStates.clear();
        const now=performance.now();
        if(now-this.lastUnknownAnnounce>1500){this.lastUnknownAnnounce=now;this.announce(true);}
      }
      return;
    }
    const peer=this.peers.get(ownerId);
    if(!peer||peer.senderId!==senderId)return;
    peer.lastSeen=performance.now();peer.active=true;
    if(m.t==='st'){
      this.applyPeerState(peer,m);
    }else if(m.t==='cl'){
      if(Number.isInteger(m.i)&&Number.isSafeInteger(m.ts)&&m.ts>0){
        if(this.world.applyTerritoryClaim(m.i,ownerId,peer.name,m.ts)){
          this.onChange();
        }
      }
    }else if(m.t==='hit'){
      if(this.v7Ready&&this.world.onlineAuthoritative)return;
      if(!Number.isInteger(m.i)||m.i<0||m.i>=this.world.nodes.length||!Number.isInteger(m.m)||m.m<0)return;
      const node=this.world.nodes[m.i];
      if(m.m<node.amount){
        node.amount=Math.max(0,m.m);node.flash=.18;
        if(node.amount===0)node.regrow=finite(m.r)&&m.r>0?Math.min(CONFIG.nodeRegrowSeconds,m.r):CONFIG.nodeRegrowSeconds;
        this.onChange();
      }
    }else if(m.t==='nd'&&Array.isArray(m.d)){
      if(this.v7Ready&&this.world.onlineAuthoritative)return;
      for(const item of m.d.slice(0,40)){
        if(!Array.isArray(item)||!Number.isInteger(item[0])||item[0]<0||item[0]>=this.world.nodes.length)continue;
        const node=this.world.nodes[item[0]],amt=item[1],rg=item[2];
        if(Number.isInteger(amt)&&amt>=0&&amt<node.amount){
          node.amount=amt;
          if(amt===0)node.regrow=finite(rg)&&rg>0?Math.min(CONFIG.nodeRegrowSeconds,rg):CONFIG.nodeRegrowSeconds;
        }
      }
      this.onChange();
    }
  }
  applyPeerState(peer,m){
    if(!Number.isInteger(m.q)||m.q<=peer.seq)return;
    peer.seq=m.q;if(m.n)peer.name=cleanName(m.n);
    if(Number.isInteger(m.lv)&&m.lv>=1&&m.lv<=10000)peer.level=m.lv;
    if(Array.isArray(m.h)&&m.h.length>=6&&finite(m.h[0])&&finite(m.h[1])&&finite(m.h[2])){
      const [hx,hy,ha,hw,hp,harm]=m.h;
      if(!peer.hero||Math.hypot(hx-peer.hero.x,hy-peer.hero.y)>450){
        peer.hero={x:hx,y:hy,tx:hx,ty:hy,angle:ha,tangle:ha,walking:!!hw,walk:0,
                   punchRemaining:Math.max(0,Math.min(CONFIG.punchSeconds,Number(hp)||0)),punchArm:harm===1?1:-1};
      }else{
        peer.hero.tx=hx;peer.hero.ty=hy;peer.hero.tangle=ha;peer.hero.walking=!!hw;
        if((Number(hp)||0)>peer.hero.punchRemaining){
          peer.hero.punchRemaining=Math.min(CONFIG.punchSeconds,Number(hp));
          peer.hero.punchArm=harm===1?1:-1;
        }
      }
    }
    if(Array.isArray(m.b)&&m.b.length>=2&&finite(m.b[0])&&finite(m.b[1])){
      const bx=m.b[0],by=m.b[1],bt=finite(m.b[2])?m.b[2]:0;
      if(!peer.barracks||peer.barracks.x!==bx||peer.barracks.y!==by||peer.barracks.ownerName!==peer.name){
        peer.barracks={id:peer.id+'-barracks',ownerId:peer.id,ownerName:peer.name,x:bx,y:by,
          w:CONFIG.barracksWidth,h:CONFIG.barracksHeight,wall:CONFIG.barracksWall,doorWidth:CONFIG.barracksDoor,builtAt:bt};
      }else peer.barracks.builtAt=bt;
    }else peer.barracks=null;
    if(Array.isArray(m.c)&&m.c.length>=3&&finite(m.c[0])&&finite(m.c[1])&&finite(m.c[2])){
      const cx=m.c[0],cy=m.c[1],cr=Math.max(0,Math.min(CONFIG.barracksSeconds,m.c[2])),ct=finite(m.c[3])?m.c[3]:0;
      if(!peer.construction||peer.construction.x!==cx||peer.construction.y!==cy||peer.construction.ownerName!==peer.name){
        peer.construction={id:peer.id+'-site',ownerId:peer.id,ownerName:peer.name,x:cx,y:cy,
          w:CONFIG.barracksWidth,h:CONFIG.barracksHeight,wall:CONFIG.barracksWall,doorWidth:CONFIG.barracksDoor,
          remaining:cr,total:CONFIG.barracksSeconds,builtAt:ct};
      }else{peer.construction.remaining=cr;peer.construction.builtAt=ct;}
    }else peer.construction=null;
    if(Array.isArray(m.s)){
      const seen=new Set(),list=[];
      for(const item of m.s.slice(0,CONFIG.soldierLimit)){
        if(!Array.isArray(item)||item.length<5||!finite(item[1])||!finite(item[2])||!finite(item[3]))continue;
        const sid=peer.id+'-s-'+String(item[0]).slice(0,12);
        seen.add(sid);
        let u=peer.soldierMap.get(sid);
        if(!u||Math.hypot(item[1]-u.x,item[2]-u.y)>450){
          u={id:sid,variant:I.TROOP_TYPES[item[5]]?item[5]:'standard',x:item[1],y:item[2],tx:item[1],ty:item[2],angle:item[3],tangle:item[3],walking:!!item[4],walk:0};
          peer.soldierMap.set(sid,u);
        }else{
          u.tx=item[1];u.ty=item[2];u.tangle=item[3];u.walking=!!item[4];u.variant=I.TROOP_TYPES[item[5]]?item[5]:'standard';
        }
        list.push(u);
      }
      for(const key of peer.soldierMap.keys())if(!seen.has(key))peer.soldierMap.delete(key);
      peer.soldiers=list;
    }
    this.syncWorldPeers();
    this.separateOverlappingSpawn(peer);
    this.resolveConflicts(peer);
    this.onChange();
  }
  resolveConflicts(peer){
    const w=this.world,theirs=peer.barracks||peer.construction;
    if(!theirs)return;
    if(w.construction&&overlapsFootprint(theirs,w.construction)&&earlierSite(theirs,w.construction,peer.id,this.ownerId)){
      w.cancelConstruction();
      w.say('Another player reserved that site first — materials refunded.');
      this.saveAccount(true);this.broadcastState(true);return;
    }
    if(w.barracks&&overlapsFootprint(theirs,w.barracks)&&earlierSite(theirs,w.barracks,peer.id,this.ownerId)){
      const old=w.barracks;w.barracks=null;
      const site=w.suggestedBarracksSite();
      if(site){
        const dx=site.x-old.x,dy=site.y-old.y;
        for(const u of w.soldiers){
          if(Math.abs(u.x-old.x)<old.w/2&&Math.abs(u.y-old.y)<old.h/2){u.x+=dx;u.y+=dy;}
        }
        w.barracks={...w.makeBarracks(site),builtAt:Date.now()};
        w.say('Your saved barracks shifted to a clear nearby site.');
      }else{
        for(const [k,cost] of Object.entries(CONFIG.barracksCost))w.resources[k]+=cost;
        for(const u of w.soldiers){
          const open=w.nearestOpen(w.hero,CONFIG.soldierRadius,u,true);
          if(open){u.x=open.x;u.y=open.y;u.stationed=false;}
        }
        w.say('Your previous site was occupied — barracks materials refunded.');
      }
      this.saveAccount(true);this.broadcastState(true);
    }
    if(w.blocked(w.hero.x,w.hero.y,CONFIG.heroRadius)||w.bodyBlocked(w.hero,w.hero.x,w.hero.y,CONFIG.heroRadius,false)){
      const free=w.nearestOpen(w.hero,CONFIG.heroRadius,w.hero,true);
      if(free){w.hero.x=free.x;w.hero.y=free.y;}
    }
  }
  syncWorldPeers(){
    const w=this.world,now=Date.now(),perfNow=performance.now();
    const remotes=[],barracks=[],sites=[];
    for(const [id,peer] of this.peers){
      if(peer.active&&perfNow-peer.lastSeen>12000){peer.active=false;peer.leftAt=now;}
      if(!peer.active&&now-(peer.leftAt||now)>90000){this.peers.delete(id);continue;}
      if(peer.barracks)barracks.push(peer.barracks);
      if(peer.active&&peer.construction)sites.push(peer.construction);
      remotes.push({id:peer.id,name:peer.name,kind:'player',hero:peer.active?peer.hero:null,soldiers:peer.soldiers||[]});
    }
    w.remotePlayers=remotes;w.extraBarracks=barracks;w.extraConstructions=sites;
  }
  interpolatePeers(dt){
    const blend=1-Math.exp(-16*dt);
    for(const peer of this.peers.values()){
      const h=peer.hero;
      if(h&&peer.active){
        h.x+=(h.tx-h.x)*blend;h.y+=(h.ty-h.y)*blend;
        h.angle=lerpAngle(h.angle,h.tangle,blend);
        if(h.walking)h.walk+=dt;
        if(h.punchRemaining>0)h.punchRemaining=Math.max(0,h.punchRemaining-dt);
      }
      for(const u of peer.soldiers||[]){
        u.x+=(u.tx-u.x)*blend;u.y+=(u.ty-u.y)*blend;
        u.angle=lerpAngle(u.angle,u.tangle,blend);
        if(u.walking)u.walk+=dt;
      }
      if(peer.active&&peer.construction&&peer.construction.remaining>0){
        peer.construction.remaining=Math.max(0,peer.construction.remaining-dt);
      }
    }
  }
  execute(type,extra={}){
    if(!this.connected)return {ok:false,reason:'Waiting for the shared world connection.'};
    const w=this.world;this.syncWorldPeers();
    let result={ok:false,reason:'Unknown command.'};
    if(type==='build')result=w.tryBuildBarracks({x:extra.x,y:extra.y});
    else if(type==='cancelbuild')result=w.cancelConstruction();
    else if(type==='train')result=w.tryTrain(extra.variant||'standard');
    else if(type==='cancel')result=w.cancelTraining();
    else if(type==='move')result=w.issueMove({x:extra.x,y:extra.y});
    else if(type==='follow')result=w.issueFollow();
    else if(type==='hold')result=w.issueHold();
    if(result.ok){this.saveAccount(true);this.broadcastState(true);}
    return result;
  }
  notifyPunch(){if(this.connected)this.broadcastState(true);}
  step(dt,input,now=performance.now()){
    if(!this.active)return;
    if(this.ws&&this.ws.readyState>=WebSocket.CLOSING){this.retry('Relay connection closed. Reconnecting…',this.ws);return;}
    if(!this.connected)return;
    this.interpolatePeers(dt);
    this.syncWorldPeers();
    const w=this.world;
    const hadBarracks=!!w.barracks,hadSite=!!w.construction,hadTrain=!!w.training,prevSoldiers=w.soldiers.length,prevPunch=w.hero.punchCount,prevXP=w.xp;
    w.step(dt,input,true);
    const stateChanged=(!!w.barracks!==hadBarracks)||(!!w.construction!==hadSite)||(!!w.training!==hadTrain)||(w.soldiers.length!==prevSoldiers);
    if(stateChanged){this.saveAccount(true);this.broadcastState(true);}
    else if(w.xp!==prevXP){this.saveAccount(false);}
    else if(w.hero.punchCount!==prevPunch){this.broadcastState(true);}
    else{
      const moving=w.hero.walking||w.hero.punchRemaining>0||!!w.construction||w.soldiers.some(u=>u.walking);
      const interval=moving||this.wasActiveMotion?100:1150;
      if(now-this.lastSend>=interval){this.broadcastState(true);this.wasActiveMotion=moving;}
      if(w.hero.walking)this.saveAccount(false);
    }
  }
  retry(reason,ws=this.ws){
    if(!this.active||(ws&&this.ws!==ws)||this.retryTimer)return;
    this.saveAccount(true);
    this.connected=false;this.connecting=true;this.generation++;this.clearTimers();
    clearTimeout(this.handshakeTimer);const old=this.ws;this.ws=null;try{old?.close();}catch{}
    this.setStatus(reason||'Reconnecting to the shared world…');
    this.retryTimer=setTimeout(()=>{this.retryTimer=null;if(this.active)this.openSocket();},900+Math.floor(Math.random()*1200));
  }
  disconnect(customMessage=''){
    if(this.active)this.saveAccount(true);
    this.active=false;this.connected=false;this.connecting=false;this.generation++;
    this.stopBackgroundLoop();this.clearTimers();
    clearTimeout(this.retryTimer);clearTimeout(this.handshakeTimer);this.retryTimer=null;
    const ws=this.ws;this.ws=null;try{ws?.close();}catch{}
    this.peers.clear();this.senderOwners.clear();this.pendingStates.clear();
    this.onLeave();
    this.setStatus(customMessage||'Offline practice. Connect to enter the shared world.');
  }
  useToken(value){
    if(this.active)return {ok:false,reason:'Return to offline practice first.'};
    const token=String(value||'').trim();
    if(!validKey(token))return {ok:false,reason:'Use a valid relay account key (v1.…).'};
    this.token=token;this.tokenSaved=this.ephemeral?true:tokenStore.set(token);
    return {ok:true,saved:this.tokenSaved};
  }
  forget(){
    if(this.active)return false;
    if(!this.ephemeral)tokenStore.forget();
    this.token='';this.tokenSaved=false;return true;
  }
 }
 I.NET_UTILS={toB64,fromB64,ownerFromXY,validKey,RELAY,GLOBAL_ROOM,APP};
 I.OnlineClient=OnlineClient;
})(globalThis);



