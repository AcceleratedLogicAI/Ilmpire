/* ===== LIVING FRONTIER PLAYTEST v8 =====
  20 Hz low-latency hero updates, 8 Hz nearby NPC state, per-frame smoothing.
  Stable resource/building snapshots stay separate from realtime positional traffic.
*/
(function(root){
'use strict';
const I=root.Ilmpire,N=I.OnlineClient.prototype,U=I.Interface.prototype;
const oldOpen=N.openSocket,oldPrepare=N.prepareWorld,oldStep=N.step,oldState=N.broadcastState;
const oldApply=N.applyPeerState,oldInterpolate=N.interpolatePeers,oldPersonal=N.broadcastV7Personal;
const oldUiUpdate=U.update;
const now=()=>performance.now();
N.prepareWorld=function(){oldPrepare.call(this);this.v8Seq=0;this.v8LastMove=0;this.v8WasMoving=false;
  this.v8PingId=0;this.v8Pending=new Map();this.v8LastPing=0;this.v8Rtt=null;this.v8Jitter=0;
  this.v8Messages=0;this.v8LastUi=0;this.v8LastPersonalHash='';this.v8LastPersonalAt=0;
};
N.openSocket=async function(){await oldOpen.call(this);const ws=this.ws;if(!ws||!ws.addEventListener)return;
  ws.addEventListener('message',e=>{if(this.ws!==ws||typeof e.data!=='string'||e.data.length>24000)return;
    let msg;try{msg=JSON.parse(e.data);}catch{return;}
    if(!String(msg?.type||'').startsWith('v8_'))return;
    if(msg.type==='v8_pong'){
      const at=this.v8Pending.get(msg.id);if(at===undefined)return;this.v8Pending.delete(msg.id);
      const rtt=now()-at;if(rtt<0||rtt>5000)return;
      if(this.v8Rtt===null){this.v8Rtt=rtt;this.v8Jitter=0;}
      else{this.v8Jitter=this.v8Jitter*.8+Math.abs(rtt-this.v8Rtt)*.2;this.v8Rtt=this.v8Rtt*.8+rtt*.2;}
    }else if(msg.type==='v8_move'){
      if(msg.owner===this.ownerId||!Array.isArray(msg.h)||msg.h.length<4)return;
      const [x,y,angle,walking,weapon]=msg.h;
      if(![x,y,angle].every(Number.isFinite))return;
      let peer=this.peers.get(msg.owner);
      if(!peer){peer={id:msg.owner,senderId:'',name:this.v7Owners?.get(msg.owner)?.name||'Hero',active:true,
        seq:0,lastSeen:now(),leftAt:0,hero:null,barracks:null,construction:null,soldiers:[],soldierMap:new Map()};
        this.peers.set(msg.owner,peer);}
      if((peer.v8Seq||0)>=msg.q)return;peer.v8Seq=msg.q;
      const at=now();peer.lastSeen=at;peer.active=true;peer.v8Last=at;
      if(!peer.hero||Math.hypot(peer.hero.x-x,peer.hero.y-y)>600){
        peer.hero={x,y,tx:x,ty:y,angle,tangle:angle,walking:!!walking,walk:0,punchRemaining:0,punchArm:1,weapon:I.WEAPONS[weapon]?weapon:(I.WEAPONS[this.v7Owners?.get(msg.owner)?.hero?.weapon]?this.v7Owners.get(msg.owner).hero.weapon:'hammer')};
        peer.v8VelX=0;peer.v8VelY=0;
      }else{
        const dt=peer.v8PrevAt?Math.max(.035,Math.min(.4,(at-peer.v8PrevAt)/1000)):.05;
        const dx=x-(peer.v8PrevX??x),dy=y-(peer.v8PrevY??y);
        // Clamp packet-derived speed to contain jitter and avoid long visual overshoots.
        const speed=Math.hypot(dx,dy)/dt,scale=speed>1600?1600/speed:1;
        peer.v8VelX=dx/dt*scale;peer.v8VelY=dy/dt*scale;
        peer.hero.tx=x;peer.hero.ty=y;peer.hero.tangle=angle;peer.hero.walking=!!walking;
        if(I.WEAPONS[weapon])peer.hero.weapon=weapon;
      }
      peer.v8PrevAt=at;peer.v8PrevX=x;peer.v8PrevY=y;this.v8Messages++;
    }else if(msg.type==='v8_enemies'){
      const w=this.world;if(!w?.enemies||!Array.isArray(msg.enemies))return;
      if(!this._v8EnemyById||this._v8EnemyLength!==w.enemies.length){this._v8EnemyById=new Map(w.enemies.map(e=>[e.id,e]));this._v8EnemyLength=w.enemies.length;}
      for(const row of msg.enemies){if(!Array.isArray(row)||row.length<7)continue;
        const e=this._v8EnemyById.get(row[0]);if(!e||!Number.isFinite(row[1])||!Number.isFinite(row[2]))continue;
        if(Math.hypot(e.x-row[1],e.y-row[2])>350){e.x=row[1];e.y=row[2];}
        e.v8TargetX=row[1];e.v8TargetY=row[2];e.hp=row[3];e.alive=e.hp>0;
        const at=Date.now();e.respawn=e.alive?0:Math.max(0,(row[4]-at)/1000);
        e.slow=Math.max(0,(row[5]-at)/1000);e.burn=Math.max(0,(row[6]-at)/1000);
      }
      this.v8Messages++;
    }
  });
};
// Avoid duplicate slower legacy hero samples undoing newer 20 Hz packets.
N.applyPeerState=function(peer,msg){
  if(peer?.v8Last&&now()-peer.v8Last<700&&Array.isArray(msg?.h))return oldApply.call(this,peer,{...msg,h:null});
  return oldApply.call(this,peer,msg);
};
N.interpolatePeers=function(dt){oldInterpolate.call(this,dt);const alpha=1-Math.exp(-16*dt);
  for(const peer of this.peers.values()){const h=peer.hero;if(!h||!peer.v8Last||now()-peer.v8Last>350)continue;
    // Predict at most 45 ms ahead, smoothing remote players without teleporting.
    const px=h.tx+(peer.v8VelX||0)*.045,py=h.ty+(peer.v8VelY||0)*.045;
    h.x+=(px-h.x)*alpha;h.y+=(py-h.y)*alpha;
  }
};
// Retain original state for barracks, soldier orders and legacy peers, but send at
// much lower frequency because fast position packets are handled separately.
N.broadcastState=function(force=false){if(!force&&now()-this.lastSend<200)return false;
 return oldState.call(this,force);};
N.broadcastV7Personal=function(force=false){
  const w=this.world;if(!this.connected||!this.v7Ready)return false;
  const at=now(),h=w.hero;
  const fingerprint=JSON.stringify([w.resources,w.structures.map(s=>[s.id,s.type,s.x,s.y,Math.round(s.hp)]),
    w.loadout,w.stats,w.completedQuests,w.xp,Math.round(h.hp),Math.round(w.forgeEnergy)]);
  if(!force){if(fingerprint===this.v8LastPersonalHash&&at-this.v8LastPersonalAt<3500)return false;
    if(at-this.v8LastPersonalAt<210)return false;}
  if(this.ws?.bufferedAmount>100000&&!force)return false;
  const ok=oldPersonal.call(this,true);
  if(ok){this.v8LastPersonalHash=fingerprint;this.v8LastPersonalAt=at;}return ok;
};
N.step=function(dt,input,t=now()){
  oldStep.call(this,dt,input,t);
  if(!this.connected||!this.v7Ready)return;
  const h=this.world.hero,moving=!!h.walking||!!input?.dx||!!input?.dy;
  const selectedWeapon=I.WEAPONS[h.weapon]?h.weapon:'hammer';
  const weaponChanged=this.v10LastWeapon!==selectedWeapon;
  const interval=moving||this.v8WasMoving||weaponChanged?50:680;
  if(t-this.v8LastMove>=interval&&(this.ws?.bufferedAmount||0)<64000){
    if(this.sendV7({type:'v8_move',q:++this.v8Seq,h:[Math.round(h.x),Math.round(h.y),+h.angle.toFixed(2),moving?1:0,selectedWeapon]})){
      this.v8LastMove=t;this.v8WasMoving=moving;this.v10LastWeapon=selectedWeapon;
    }
  }
  if(t-this.v8LastPing>1800){this.v8LastPing=t;const id=++this.v8PingId;
    this.v8Pending.set(id,t);this.sendV7({type:'v8_ping',id});
    for(const [oldid,time] of this.v8Pending)if(t-time>5000)this.v8Pending.delete(oldid);
  }
  if(this.world.enemies)for(const e of this.world.enemies)if(Number.isFinite(e.v8TargetX)){
    const a=1-Math.exp(-22*dt);
    e.x+=(e.v8TargetX-e.x)*a;e.y+=(e.v8TargetY-e.y)*a;
  }
};
// Single compact network diagnostics row. 'RTT' is measured at application layer
// and does not imply WebSocket one-way latency = RTT/2.
U.update=function(){oldUiUpdate.call(this);const net=this.net;
  const stat=document.getElementById('v8NetworkStats');if(!stat||!net)return;
  if(now()-(net.v8LastUi||0)<450)return;net.v8LastUi=now();
  const terrainHud=document.getElementById('terrainHud');if(terrainHud)terrainHud.textContent=I.terrainName(this.world.hero.x,this.world.hero.y);
  if(net.connected&&net.v7Ready){const rtt=net.v8Rtt===null?'measuring':`${Math.round(net.v8Rtt)} ms`;
    const jitter=net.v8Rtt===null?'—':`${Math.round(net.v8Jitter)} ms`;
    stat.textContent=`REALTIME · 20Hz movement · ~8Hz NPCs · RTT ${rtt} · jitter ${jitter}`;
  }else stat.textContent='Realtime diagnostics start after connecting to the shared world.';
};
})(globalThis);

