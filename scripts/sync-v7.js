/* ===== Ilmpire Sync v7 browser client =====
   Shared NPC, drops, territory and resource nodes owned by the Cloudflare Durable Object;
   player structures, equipment, inventories, quests, and projectiles are durable per-owner snapshots.
*/
(function(root){
'use strict';
const I=root.Ilmpire,N=I.OnlineClient.prototype,W=I.World.prototype,R=I.Renderer.prototype;
const valid=n=>typeof n==='number'&&Number.isFinite(n);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const dropTypes=new Set(I.RESOURCE_TYPES);
const protoOpen=N.openSocket,protoEnter=N.enterConnected,protoStep=N.step,protoPrepare=N.prepareWorld,protoDisconnect=N.disconnect;
const baseHit=W.hitEnemy,baseUpdate=W.updateV6,baseDraw=R.draw;
N.sendV7=function(message){if(!this.ws||this.ws.readyState!==WebSocket.OPEN)return false;
 const buffered=this.ws.bufferedAmount||0;
 if(buffered>256000)return false;
 if(buffered>64000&&['v8_move','v8_ping','v7_personal'].includes(message?.type))return false;
 try{this.ws.send(JSON.stringify(message));return true;}catch{return false;}};
N.openSocket=async function(){await protoOpen.call(this);const ws=this.ws;if(!ws||typeof ws.addEventListener!=='function')return;
 ws.addEventListener('message',event=>{
   if(this.ws!==ws||typeof event.data!=='string'||event.data.length>200000)return;
   let data;try{data=JSON.parse(event.data);}catch{return;}
   if(!/^v(?:7|9|10)_/.test(String(data?.type||'')))return;
   this.handleV7(data);
 });
};
N.prepareWorld=function(){protoPrepare.call(this);const w=this.world;w.onlineAuthoritative=false;
 this.v7Ready=false;this.v7Owners=new Map();this.v7LastSend=0;this.v7Received=false;this.v7PickupPending=new Set();
};
N.enterConnected=function(){const was=this.connected;protoEnter.call(this);
 this.world.onlineAuthoritative=true;
 if(!was){this.v7Ready=false;this.sendV7({type:'v7_ready'});}
};
N.disconnect=function(...args){this.world.onlineAuthoritative=false;this.v7Ready=false;return protoDisconnect.apply(this,args);};
N.applyV7World=function(world){if(!world)return;const w=this.world;w.initV6();
 const at=Date.now();
 for(const [idx,claim] of Object.entries(world.claims||{})){
   const i=Number(idx);if(!Number.isInteger(i)||i<0||i>=w.territories.length)continue;
   if(claim?.owner&&typeof claim.owner==='string'){
    const t=w.territories[i];t.ownerId=claim.owner;t.name=String(claim.name||'');t.at=claim.at||at;
   }
 }
 for(const [idx,node] of Object.entries(world.nodes||{})){
   const i=Number(idx);if(!Number.isInteger(i)||i<0||i>=w.nodes.length)continue;
   const n=w.nodes[i];if(!valid(node.amount)||node.amount<0||node.amount>n.capacity)continue;
   n.amount=(node.regrowAt&&node.regrowAt<=at)?n.capacity:node.amount;
   n.regrow=n.amount===0?Math.max(0,(node.regrowAt-at)/1000):0;
 }
 const array=Array.isArray(world.enemies)?world.enemies:[];
 const byId=new Map(w.enemies.map(e=>[e.id,e]));
 for(const row of array){const e=byId.get(Array.isArray(row)?row[0]:row?.id);if(!e)continue;
   if(Array.isArray(row)){const [,x,y,hp,respawnAt,slowUntil,burnUntil]=row;
     if(!valid(x)||!valid(y)||!valid(hp))continue;
     e.x=x;e.y=y;e.hp=hp;e.alive=hp>0;e.respawn=e.alive?0:Math.max(0,(respawnAt-at)/1000);
     e.slow=Math.max(0,(slowUntil-at)/1000);e.burn=Math.max(0,(burnUntil-at)/1000);
   }else if(row&&valid(row.x)&&valid(row.y)&&valid(row.hp)){
     e.x=row.x;e.y=row.y;e.hp=row.hp;e.alive=row.hp>0;
     e.respawn=e.alive?0:Math.max(0,((row.respawnAt||0)-at)/1000);
     e.slow=Math.max(0,((row.slowUntil||0)-at)/1000);
     e.burn=Math.max(0,((row.burnUntil||0)-at)/1000);
   }
 }
 w.pickups=(Array.isArray(world.drops)?world.drops:[]).slice(0,120).filter(d=>d&&valid(d.x)&&valid(d.y)&&dropTypes.has(d.kind)).map(d=>({...d,life:Math.max(.1,((d.until||at+5000)-at)/1000)}));
};
N.applyV7Self=function(p){if(!p)return;const w=this.world;w.initV6();
 // Server's saved owner data is authoritative on reconnect. The H cheat remains local only.
 if(p.resources)for(const k of I.RESOURCE_TYPES)if(Number.isInteger(p.resources[k]))w.resources[k]=p.resources[k];
 if(p.loadout)for(const [k,v] of Object.entries(p.loadout))if(k in w.loadout&&Number.isInteger(v))w.loadout[k]=v;
 if(p.stats)for(const [k,v] of Object.entries(p.stats))if(k in w.stats&&Number.isInteger(v))w.stats[k]=v;
 if(Array.isArray(p.quests))w.completedQuests=p.quests.filter(x=>Number.isInteger(x)&&x>=0&&x<I.QUESTS.length);
 if(Array.isArray(p.structures))w.structures=p.structures.slice(0,24).filter(s=>I.BUILDINGS[s.type]&&valid(s.x)&&valid(s.y)).map(s=>({...s,cooldown:0,production:0}));
 w.nextStructure=1+Math.max(0,...w.structures.map(s=>Number(s.id)||0));
 if(valid(p.xp)){w.xp=p.xp;w.level=1+Math.floor(w.xp/120);}
 if(valid(p.energy))w.forgeEnergy=p.energy;
 if(p.hero){if(valid(p.hero.hp)){w.hero.hp=p.hero.hp;w.hero.maxHp=p.hero.maxHp||100;}if(p.hero.weapon&&I.WEAPONS[p.hero.weapon])w.hero.weapon=p.hero.weapon;}
};
N.handleV7=function(msg){if(!msg||typeof msg!=='object')return;const w=this.world;
 if(msg.type==='v9_enemy'&&Array.isArray(msg.enemy)){
   const row=msg.enemy,e=w.enemies?.find(x=>x.id===row[0]);
   if(e&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&Number.isFinite(row[3])){
     e.v8TargetX=row[1];e.v8TargetY=row[2];e.hp=row[3];e.alive=e.hp>0;
     const at=Date.now();e.respawn=e.alive?0:Math.max(0,((row[4]||0)-at)/1000);
     e.slow=Math.max(0,((row[5]||0)-at)/1000);e.burn=Math.max(0,((row[6]||0)-at)/1000);
   }
   if(Array.isArray(msg.drops))for(const drop of msg.drops){
     if(drop&&typeof drop.id==='string'&&dropTypes.has(drop.kind)&&Number.isFinite(drop.x)&&Number.isFinite(drop.y)&&
        !w.pickups.some(x=>x.id===drop.id))w.pickups.push({...drop,life:Math.max(.1,((drop.until||Date.now()+1000)-Date.now())/1000)});
   }
   return;
 }
 if(msg.type==='v9_drop_remove'&&typeof msg.id==='string'){
   w.pickups=w.pickups.filter(p=>p.id!==msg.id);this.v7PickupPending?.delete(msg.id);return;
 }
 if(msg.type==='v7_snapshot'){
   this.applyV7World(msg.world);
   this.v7Owners=new Map(Object.entries(msg.world?.players||{}));
   if(msg.world?.players?.[this.ownerId])this.applyV7Self(msg.world.players[this.ownerId]);
   this.v7Ready=true;this.v7Received=true;
   this.broadcastV7Personal(true);this.onChange();return;
 }
 if(msg.type==='v7_world'){
   this.applyV7World(msg);this.onChange();return;
 }
 if(msg.type==='v7_node'&&Number.isInteger(msg.i)){
   const n=w.nodes[msg.i];if(n){n.amount=msg.amount;n.regrow=n.amount===0?Math.max(0,(msg.regrowAt-Date.now())/1000):0;}return;
 }
 if(msg.type==='v7_player'&&msg.owner&&msg.owner!==this.ownerId){
   this.v7Owners.set(msg.owner,msg.player);
   const peer=this.peers.get(msg.owner);if(peer?.hero&&I.WEAPONS[msg.player?.hero?.weapon])peer.hero.weapon=msg.player.hero.weapon;
   this.onChange();return;
 }
 if(msg.type==='v7_damage'){
   w.takeDamageV6(Math.min(100,Math.max(0,Number(msg.amount)||0)));this.broadcastV7Personal(true);return;
 }
 if(msg.type==='v7_kill'){
   w.gainXP(Math.max(0,Math.min(300,Number(msg.xp)||0)));w.recordV6('kills');w.logV6('Defeated '+msg.id+' · collect loot on the ground');
   w.addEffect(w.hero.x,w.hero.y-48,'+'+msg.xp+' XP');this.broadcastV7Personal(true);return;
 }
 if(msg.type==='v7_loot'){
   if(dropTypes.has(msg.kind)&&Number.isInteger(msg.amount)){w.resources[msg.kind]+=msg.amount;
      w.addEffect(w.hero.x,w.hero.y-35,'+'+msg.amount+' '+msg.kind);}
   this.v7PickupPending.clear();this.broadcastV7Personal(true);return;
 }
 if(msg.type==='v7_claim_denied'){
   const t=w.territories[msg.index];if(t){t.ownerId=msg.owner;t.name=msg.name;t.at=msg.at;w.say('That territory was claimed by another player first.');}return;
 }
 if(msg.type==='v7_error'){const error=String(msg.message||'Unknown error');w.say('Relay: '+error);if(/signature|account|auth/i.test(error))this.setStatus('Account rejected by relay: '+error);}
};
N.broadcastV7Personal=function(force=false){if(!this.connected||!this.v7Ready)return false;
 const at=performance.now();if(!force&&at-this.v7LastSend<280)return false;this.v7LastSend=at;
 const w=this.world,h=w.hero;
 const p={hero:{x:Math.round(h.x),y:Math.round(h.y),angle:+h.angle.toFixed(2),hp:Math.round(h.hp),maxHp:h.maxHp,weapon:h.weapon},
  resources:w.resources,xp:w.xp,energy:w.forgeEnergy,stats:w.stats,quests:w.completedQuests,loadout:w.loadout,
  structures:w.structures.slice(0,24).map(s=>({id:s.id,type:s.type,x:Math.round(s.x),y:Math.round(s.y),hp:s.hp})),
  projectiles:w.projectiles.slice(0,16).map(p=>({id:p.id,kind:p.kind,x:Math.round(p.x),y:Math.round(p.y),radius:p.radius,color:p.color}))};
 return this.sendV7({type:'v7_personal',player:p});
};
N.step=function(dt,input,now=performance.now()){protoStep.call(this,dt,input,now);
 if(this.connected)this.broadcastV7Personal();};
W.hitEnemy=function(e,damage,source='hero',effect=''){
 if(!this.onlineAuthoritative)return baseHit.call(this,e,damage,source,effect);
 if(!e||!e.alive)return false;
 const net=root.__ilmpireSyncClient;
 if(!net?.connected)return false;
 const kind=source==='tower'?'tower':source==='soldier'?'soldier':this.hero.weapon;
 net.sendV7({type:'v7_enemy_hit',id:e.id,damage:Math.min(100,Math.max(1,Math.round(damage))),weapon:kind,effect});
 return true;
};
// World movement and crafting continue locally, but NPC movement, combat and drops
// are now driven by the relay. Clients only request attacks, pickups and actions.
W.updateV6=function(dt){
 if(!this.onlineAuthoritative)return baseUpdate.call(this,dt);
 const foes=this.enemies,loot=this.pickups;this.enemies=[];this.pickups=[];
 try{baseUpdate.call(this,dt);}finally{this.enemies=foes;this.pickups=loot;}
 for(const u of this.soldiers){u.attackCd=Math.max(0,(u.attackCd||0)-dt);
   if(u.attackCd>0)continue;
   const target=foes.find(e=>e.alive&&distance(u,e)<(['aqua','frost','sun'].includes(u.variant)?235:['archer','firearcher','frostarcher'].includes(u.variant)?420:90));
   if(target&&this.lineClear(u,target,5)){u.angle=Math.atan2(target.y-u.y,target.x-u.x);const damage=({standard:13,scout:9,shield:11,aqua:16,lava:23,sun:19,frost:17,archer:14,firearcher:13,frostarcher:12}[u.variant]||13)+(this.loadout.banner?8:0);
     this.v11AttackSource=u;this.hitEnemy(target,this.supplyDamageV11(u,damage),'soldier',['lava','firearcher'].includes(u.variant)?'burn':['aqua','frost','frostarcher'].includes(u.variant)?'freeze':'');u.attackCd=.85;}
 }
 for(const s of this.structures){if(s.type==='tower'&&s.cooldown<=0){const e=foes.find(e=>e.alive&&distance(s,e)<540);
   if(e){this.hitEnemy(e,20,'tower');s.cooldown=.6;}}
 }
 for(const p of this.projectiles){const e=foes.find(e=>e.alive&&distance(e,p)<p.radius+32);
   if(e){if(p.aoe){for(const other of foes)if(other.alive&&distance(other,p)<=p.aoe)this.hitEnemy(other,p.damage,'hero',p.effect);}
     else this.hitEnemy(e,p.damage,'hero',p.effect);p.expired=true;}
 }
 this.projectiles=this.projectiles.filter(p=>!p.expired);
 const net=root.__ilmpireSyncClient;
 if(net?.connected&&this.hero.hp>0)for(const p of loot){
   if(distance(p,this.hero)<90&&!net.v7PickupPending.has(p.id)){
     if(net.sendV7({type:'v7_pickup',id:p.id}))net.v7PickupPending.add(p.id);
   }
 }
};
R.draw=function(){baseDraw.call(this);const net=root.__ilmpireSyncClient;if(!net?.connected||!net.v7Owners)return;
 const c=this.ctx;if(!c||typeof c.save!=='function')return;const v=this.view(),scale=v.scale;c.save();c.translate(this.width/2,this.height/2);c.scale(scale,scale);c.translate(-v.x,-v.y);
 for(const [owner,p] of net.v7Owners){if(owner===net.ownerId)continue;
   for(const s of p.structures||[]){if(!I.BUILDINGS[s.type]||Math.abs(s.x-v.x)>this.width/scale||Math.abs(s.y-v.y)>this.height/scale)continue;
     const spec=I.BUILDINGS[s.type];this.ellipse(s.x,s.y,45,37,'#23342e',spec.color,3);
     c.font='bold 23px system-ui';c.textAlign='center';c.fillStyle=spec.color;c.fillText(spec.icon,s.x,s.y+8);
     this.worldLabel(spec.name.toUpperCase(),s.x,s.y-58,'#16261de8','#e6d9a3');
   }
   for(const shot of p.projectiles||[]){if(valid(shot.x)&&valid(shot.y))this.ellipse(shot.x,shot.y,7,7,shot.color||'#e7c9aa','#faf5e2',2);}
 }
 c.restore();
};
// Store the connected client reference without exposing any account keys.
const originalConnect=N.connect;
N.connect=async function(...args){root.__ilmpireSyncClient=this;return originalConnect.apply(this,args);};
})(globalThis);


