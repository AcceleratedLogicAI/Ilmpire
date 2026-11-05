/* ===== v14: multiplayer stability + visual polish diagnostics ===== */
(function(root){
'use strict';
const I=root.Ilmpire,N=I.OnlineClient.prototype,R=I.Renderer.prototype;
const oldOpen=N.openSocket,oldHandle=N.handleV7,oldEnter=N.enterConnected;
// Prevent obsolete socket event handlers or duplicate packets from modifying a new session.
N.openSocket=async function(...args){
 const generation=this.generation;
 await oldOpen.apply(this,args);
 const socket=this.ws;
 if(!socket)return;
 socket.addEventListener('message',event=>{
   if(generation!==this.generation||socket!==this.ws||typeof event.data!=='string')return;
   // The join snapshot may contain more than 200 KB when multiple bases are present.
   if(event.data.length>1000000){this.world?.say('World snapshot exceeded safe size; reconnecting.');this.retry('World snapshot too large',socket);}
 });
};
// Prevent massive world snapshots from being silently discarded by the v7 listener.
// The previous protocol listener used a 200-KB maximum before JSON parsing.
// Its messages are handled via the following v14 fallback only if larger than that limit.
N.openSocket=(function(base){return async function(...args){
 await base.apply(this,args);
 const socket=this.ws,gen=this.generation;
 if(!socket)return;
 socket.addEventListener('message',event=>{
  if(socket!==this.ws||gen!==this.generation||typeof event.data!=='string')return;
  const str=event.data;
  if(str.length<=200000||str.length>1000000||!str.startsWith('{"type":"v7_snapshot"'))return;
  try{this.handleV7(JSON.parse(str));}catch(error){console.warn('Ilmpire: unable to apply large world snapshot',error);}
 });
};})(N.openSocket);
// Recover from a re-entrant handshake without duplicating social listeners.
N.enterConnected=function(...args){
 const was=this.connected;
 const answer=oldEnter.apply(this,args);
 if(!was&&this.connected){
   this.v14EnteredAt=Date.now();
   // Incoming avatars and NPCs start fresh; do not carry interpolation over from prior rooms.
   this._v8EnemyById=null;
 }
 return answer;
};
N.handleV7=function(msg){
 if(msg?.type==='v7_snapshot'&&msg.world&&typeof msg.world==='object'){
   // Validate high-cardinality player fields before feeding them to rendering systems.
   if(!msg.world.players||typeof msg.world.players!=='object')msg.world.players={};
   if(Object.keys(msg.world.players).length>300){console.warn('Ilmpire: too many snapshot owners');return;}
 }
 return oldHandle.call(this,msg);
};
R.hero=function(base){return base;}(R.hero);
})(globalThis);


