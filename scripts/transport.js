/* ===== v18: fault-tolerant transport: WebSocket first, HTTPS polling fallback. ===== */
(function(root){
 'use strict';
 const I=root.Ilmpire;
 const NATIVE_WS=root.WebSocket;
 // Dedicated Worker Custom Domain. Secondary address is kept for DNS propagation or local filtering.
 const ORIGINS=['https://ilmpire.acceleratedlogicai.com','https://ilmpire-sync-v7.acceleratedlogicai.workers.dev'];
 class TransportSocket {
  constructor(relay,room){
   this.room=encodeURIComponent(room);
   this.origins=ORIGINS;
   this.url=relay+'/ws/'+this.room;
   this.endpointIndex=0;
   this.api=this.origins[0]+'/api/'+this.room;
   this.lastTransportError='';
   this.sid=(()=>{const a=crypto.getRandomValues(new Uint8Array(16));a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const h=[...a].map(n=>n.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);})();
   this.mode='connecting';this.readyState=0;this.bufferedAmount=0;
   this.onopen=null;this.onmessage=null;this.onerror=null;this.onclose=null;
   this.listeners=new Map();this.pending=[];this.native=null;
   this.closed=false;this.confirmed=false;this.nativeTimedOut=false;
   this.pollTimer=null;this.nativeTimer=null;this.controller=null;
   this.failures=0;this.polling=false;this.httpConnected=false;
   this.openNative();
  }
  addEventListener(type,callback){
   if(typeof callback!=='function')return;
   if(!this.listeners.has(type))this.listeners.set(type,new Set());
   this.listeners.get(type).add(callback);
  }
  removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
  emit(type,event={}){
   if(this.closed&&type!=='close')return;
   event.target=this;
   const handler=this['on'+type];
   if(typeof handler==='function')try{handler.call(this,event);}catch(e){console.error('Ilmpire transport handler',e);}
   for(const cb of this.listeners.get(type)||[])try{cb.call(this,event);}catch(e){console.error('Ilmpire transport listener',e);}
  }
  openNative(){
   if(!NATIVE_WS){this.useHTTP('WebSocket unavailable');return;}
   let ws;
   try{ws=new NATIVE_WS(this.url);}catch(e){this.useHTTP(String(e));return;}
   this.native=ws;
   this.nativeTimer=setTimeout(()=>this.useHTTP('WebSocket handshake timeout'),5200);
   ws.onopen=()=>{
    if(this.closed||this.mode==='https')return;
    this.mode='websocket';this.readyState=1;
    // Distinguish socket handshake from Ilmpire's application handshake.
    this.emit('open');
   };
   ws.onmessage=event=>{
    if(this.closed||this.mode==='https')return;
    if(typeof event.data==='string'&&event.data.includes('"type":"relay_event"')&&
       (/"peerEvent":"room_created"|"peerEvent":"connected"/.test(event.data))){
      this.confirmed=true;clearTimeout(this.nativeTimer);
    }
    this.emit('message',{data:event.data});
   };
   ws.onerror=()=>{if(!this.closed&&!this.confirmed)this.useHTTP('WebSocket connection failed');};
   ws.onclose=event=>{
    if(this.closed||this.mode==='https')return;
    if(!this.confirmed)this.useHTTP('WebSocket closed before joining');
    else{this.readyState=3;this.emit('close',{code:event.code,reason:event.reason});}
   };
  }
  useHTTP(reason){
   if(this.closed||this.mode==='https')return;
   this.mode='https';this.nativeTimedOut=true;
   clearTimeout(this.nativeTimer);
   try{this.native?.close();}catch{}
   this.native=null;
   this.readyState=0;
   this.pending.length=0; // the join handshake is retried after opening HTTPS
   this.httpConnected=false;
   this.failures=0;
   this.lastTransportError=String(reason);
   console.info('Ilmpire: switching to HTTPS relay transport:',reason,'→',this.api);
   this.pollHTTP();
  }
  send(text){
   if(this.readyState!==1)throw Error('Transport is not open');
   const data=String(text);
   if(this.mode==='websocket'&&this.native?.readyState===NATIVE_WS.OPEN){this.native.send(data);return;}
   if(this.mode==='https'){
    if(this.pending.length>=180){
      const i=this.pending.findIndex(x=>/"type":"v8_move"|"type":"v7_personal"/.test(x));
      if(i>=0)this.pending.splice(i,1);else this.pending.shift();
    }
    // Keep the newest movement/heartbeat frame to prevent backlog during HTTPS polling.
    const latestOnly=/^\{"type":"(?:v8_move|v8_ping|v7_personal)"/.test(data);
    if(latestOnly){const kind=JSON.parse(data).type;this.pending=this.pending.filter(x=>!x.startsWith('{"type":"'+kind+'"'));}
    this.pending.push(data);
    this.bufferedAmount=this.pending.reduce((n,x)=>n+x.length,0);
    if(this.httpConnected&&!this.polling){clearTimeout(this.pollTimer);this.pollTimer=setTimeout(()=>this.pollHTTP(),12);}
    return;
   }
   throw Error('Transport is not ready');
  }
  async pollHTTP(){
   if(this.closed||this.mode!=='https'||this.polling)return;
   this.polling=true;
   const batch=this.pending.splice(0,65);
   this.bufferedAmount=this.pending.reduce((n,x)=>n+x.length,0);
   const controller=new AbortController();this.controller=controller;
   const abort=setTimeout(()=>controller.abort(),9500);
   try{
    const r=await fetch(this.api,{method:'POST',mode:'cors',cache:'no-store',
      // text/plain is intentionally a CORS-simple request. A file:// origin can otherwise
      // trigger a preflight that is blocked before the Worker can answer.
      headers:{'Content-Type':'text/plain'},signal:controller.signal,
      body:JSON.stringify({sid:this.sid,messages:batch})});
    if(!r.ok)throw Error('Relay HTTP '+r.status);
    const packet=await r.json();
    if(!packet?.ok||!Array.isArray(packet.messages))throw Error('Invalid relay HTTP response');
    this.failures=0;
    if(this.httpConnected&&packet.newSession){
      this.readyState=3;this.emit('close',{code:1006,reason:'Server session restarted'});this.close();return;
    }
    if(!this.httpConnected){
      this.httpConnected=true;this.readyState=1;this.emit('open');
    }
    for(const data of packet.messages){
     if(typeof data!=='string')continue;
     if(data.includes('"type":"relay_event"')&&/"peerEvent":"room_created"|"peerEvent":"connected"/.test(data))this.confirmed=true;
     this.emit('message',{data});
    }
   }catch(e){
    this.pending.unshift(...batch);
    this.lastTransportError=String(e);
    // The second endpoint is on a different hostname, but shares the exact
    // Worker, Durable Object room and account. Never split world identities.
    if(this.endpointIndex+1<this.origins.length){
      this.endpointIndex++;
      this.api=this.origins[this.endpointIndex]+'/api/'+this.room;
      this.failures=0;
      console.warn('Ilmpire: switching HTTPS to backup endpoint:',this.api,'reason:',this.lastTransportError);
    }else{
      this.failures++;
      if(this.failures>=3){
        const reason='Relay unreachable on both hostnames ('+this.origins.map(o=>new URL(o).hostname).join(', ')+'). '
          +this.lastTransportError+'. Check the public relay health link in the Online menu.';
        console.warn('Ilmpire:',reason);
        this.emit('error',{message:reason});
        this.readyState=3;this.emit('close',{code:1006,reason:'All relay endpoints unavailable'});
        this.close();return;
      }
    }
   }finally{
    clearTimeout(abort);
    if(this.controller===controller)this.controller=null;
    this.polling=false;
    if(!this.closed&&this.mode==='https'){
      this.pollTimer=setTimeout(()=>this.pollHTTP(),this.failures?Math.min(3000,300*this.failures):this.pending.length?30:300);
    }
   }
  }
  close(){
   if(this.closed)return;
   this.closed=true;this.readyState=3;
   clearTimeout(this.nativeTimer);clearTimeout(this.pollTimer);
   this.controller?.abort();
   try{this.native?.close();}catch{}
   this.pending.length=0;
  }
 }
 I.TransportSocket=TransportSocket;
})(globalThis);

