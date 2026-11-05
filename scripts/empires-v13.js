/* ===== v13: persistence-backed empires, diplomacy and world chat ===== */
(function(root){
'use strict';
const I=root.Ilmpire,N=I.OnlineClient.prototype,U=I.Interface.prototype;
const $=id=>document.getElementById(id);
const basePrepare=N.prepareWorld,baseEnter=N.enterConnected,baseHandle=N.handleV7,baseDisconnect=N.disconnect;
let selectedTab='chat',channel='world';
const esc=txt=>String(txt??'').slice(0,200);
const ownEmpire=net=>Object.values(net.v13Empires||{}).find(e=>e.members?.includes(net.ownerId));
const alive=()=>root.__ilmpireTest?.network;
function send(obj){const n=alive();return !!(n?.connected&&n.sendV7(obj));}
function status(msg){$('socialStatus').textContent=msg;}
function options(parent,buttons){parent.replaceChildren();for(const [label,fn] of buttons){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);parent.appendChild(b);}}
function render(){const n=alive();if(!n)return;const connected=!!n.connected,e=ownEmpire(n);
 status(connected?('Online · '+(e?'Member of '+e.name:'Independent commander')+' · '+Object.keys(n.v13Empires||{}).length+' empires'):'Offline · Connect to use live chat and diplomacy');
 document.querySelectorAll('[data-social]').forEach(b=>b.classList.toggle('active',b.dataset.social===selectedTab));
 $('socialChatPane').hidden=selectedTab!=='chat';$('socialEmpirePane').hidden=selectedTab!=='empire';$('socialDiplomacyPane').hidden=selectedTab!=='diplomacy';
 if(selectedTab==='chat'){
  const feed=$('socialFeed'),nearBottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<55;feed.replaceChildren();
  const rows=(n.v13Messages||[]).filter(m=>m.channel==='world'||(m.empire&&e&&m.empire===e.id));
  for(const m of rows.slice(-75)){const p=document.createElement('p'),time=document.createElement('span'),who=document.createElement('strong'),txt=document.createElement('span');
   time.className='chat-time';time.textContent=new Date(m.at||Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
   who.textContent=(m.channel==='empire'?'[EMPIRE] ':'')+esc(m.name||'Hero')+': ';txt.textContent=esc(m.text);p.append(time,who,txt);feed.appendChild(p);
  }
  if(!rows.length){const p=document.createElement('p');p.textContent='No messages yet. Start a conversation.';feed.appendChild(p);}
  if(nearBottom)feed.scrollTop=feed.scrollHeight;
  $('socialInput').placeholder=channel==='empire'?'Message your empire...':'Message the world...';$('socialSend').disabled=!connected||channel==='empire'&&!e;
 } else if(selectedTab==='empire'){
  const actions=$('socialEmpireActions'),roster=$('socialRoster');roster.replaceChildren();
  const invites=(n.v13Invites||[]);$('socialEmpireDescription').textContent=e?e.name+' · '+e.members.length+' members · Leader: '+(n.v7Owners?.get(e.leader)?.name||e.leader):'Establish an empire, or accept an invitation to another faction.';
  const buttons=[];
  if(!e){buttons.push(['Found empire',()=>{const name=prompt('Name your empire (3–30 characters)');if(name?.trim())send({type:'v10_empire',action:'found',name:name.trim().slice(0,30)});}]);}
  else {buttons.push(['World chat',()=>{selectedTab='chat';channel='world';render();}]);buttons.push(['Empire chat',()=>{selectedTab='chat';channel='empire';render();}]);buttons.push(['Leave empire',()=>{if(confirm('Leave this empire?'))send({type:'v10_empire',action:'leave'});}]);}
  options(actions,buttons);
  for(const invite of invites){const line=document.createElement('div');line.className='social-entry';const t=document.createElement('span');t.textContent='Invitation to '+invite.name;const b=document.createElement('button');b.textContent='JOIN';b.onclick=()=>send({type:'v10_empire',action:'accept',empire:invite.empire});line.append(t,b);roster.appendChild(line);}
  if(e){const ids=new Set(e.members);for(const id of e.members){const line=document.createElement('div');line.className='social-entry';const t=document.createElement('span');t.textContent=(n.v7Owners?.get(id)?.name||id)+(id===e.leader?' · LEADER':'');line.appendChild(t);roster.appendChild(line);}
   if(e.leader===n.ownerId){const peers=[...(n.v7Owners?.entries()||[])].filter(([id])=>id!==n.ownerId&&!ids.has(id)).slice(0,50);for(const [id,p] of peers){const line=document.createElement('div');line.className='social-entry';const t=document.createElement('span');t.textContent=(p.name||id)+' · '+id.slice(0,7);const b=document.createElement('button');b.textContent='INVITE';b.onclick=()=>send({type:'v10_empire',action:'invite',target:id});line.append(t,b);roster.appendChild(line);}}
  }
 } else {
   const list=$('socialAlliances');list.replaceChildren();const all=Object.values(n.v13Empires||{});for(const other of all){if(e&&other.id===e.id)continue;const linked=!!n.v13Alliances?.some(a=>a.includes(other.id)&&e&&a.includes(e.id));const received=n.v13Offers?.some(o=>o.to===e?.id&&o.from===other.id);const div=document.createElement('div');div.className='social-entry';const label=document.createElement('span');label.textContent=other.name+' · '+other.members.length+' members'+(linked?' · ALLIED':received?' · OFFER RECEIVED':'');div.appendChild(label);
    if(e?.leader===n.ownerId){const b=document.createElement('button');b.textContent=linked?'END ALLIANCE':received?'ACCEPT':'PROPOSE';b.onclick=()=>send({type:'v10_alliance',action:linked?'break':received?'accept':'propose',target:other.id});div.appendChild(b);}list.appendChild(div);}
   if(!all.length){const note=document.createElement('p');note.textContent='No empires have been founded yet.';list.appendChild(note);}
  }
 }
N.prepareWorld=function(...a){const r=basePrepare.apply(this,a);this.v13Empires={};this.v13Invites=[];this.v13Offers=[];this.v13Alliances=[];this.v13Messages=[];return r;};
N.enterConnected=function(...a){const was=this.connected,r=baseEnter.apply(this,a);
 if(!was)this.sendV7({type:'v10_ready'});return r;};
N.disconnect=function(...a){const r=baseDisconnect.apply(this,a);render();return r;};
N.handleV7=function(m){if(m?.type==='v10_snapshot'||m?.type==='v10_update'){
  if(m.empires)this.v13Empires=m.empires;if(m.invites)this.v13Invites=m.invites;if(m.offers)this.v13Offers=m.offers;if(m.alliances)this.v13Alliances=m.alliances;if(m.messages)this.v13Messages=m.messages;
  if(!$('socialModal').hidden)render();return;
 }if(m?.type==='v10_chat'){
  if(m.message&&typeof m.message.text==='string'){this.v13Messages.push(m.message);this.v13Messages=this.v13Messages.slice(-80);}if(!$('socialModal').hidden)render();return;
 }if(m?.type==='v10_error'){this.world.say(esc(m.message||'Social action failed'));if(!$('socialModal').hidden)status(esc(m.message));return;}
 return baseHandle.call(this,m);
};
const baseCloseAll=U.closeAll,baseModal=U.isModalOpen,baseShortcut=U.shortcut;
U.closeAll=function(...args){$('socialModal').hidden=true;return baseCloseAll.apply(this,args);};
U.isModalOpen=function(){return !$('socialModal').hidden||baseModal.call(this);};
U.shortcut=function(code,event){if(code==='KeyT'&&!event?.repeat&&!event?.ctrlKey&&!event?.metaKey&&!event?.altKey){toggleSocial();return true;}if(code==='Escape'&&!$('socialModal').hidden){toggleSocial(false);return true;}return baseShortcut.call(this,code,event);};
function toggleSocial(open){const el=$('socialModal'),ui=root.__ilmpireTest?.ui,show=open===undefined?el.hidden:!!open;if(show){ui?.closeAll();ui?.controls?.stop();el.hidden=false;selectedTab='chat';render();$('socialInput').focus();}else{el.hidden=true;ui?.controls?.canvas?.focus({preventScroll:true});}}
$('openSocial').addEventListener('click',()=>toggleSocial());$('closeSocial').addEventListener('click',()=>toggleSocial(false));
$('socialModal').addEventListener('pointerdown',ev=>{if(ev.target===$('socialModal'))toggleSocial(false);});
document.querySelectorAll('[data-social]').forEach(b=>b.addEventListener('click',()=>{selectedTab=b.dataset.social;render();}));
$('socialForm').addEventListener('submit',ev=>{ev.preventDefault();const input=$('socialInput'),text=input.value.trim();if(!text)return;if(send({type:'v10_chat',text:text.slice(0,180),channel})){input.value='';}else status('Connect to the shared world to send chat.');});
root.__ilmpireSocial={render,toggleSocial,ownEmpire:()=>ownEmpire(alive())};
})(globalThis);


