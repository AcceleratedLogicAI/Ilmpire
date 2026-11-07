<script id="ilmpire-v23-controls">
/* v23 Teleport requests: user-confirmed target permission, no uninvited displacement. */
(function(){'use strict';
 const i=window.__ilmpireTest;if(!i)return;
 const $=id=>document.getElementById(id);
 const panel=document.createElement('section');panel.id='v23Tp';panel.hidden=true;panel.className='overlay';panel.innerHTML=`<div class="modal-card glass" style="width:min(520px,95vw)" role="dialog" aria-label="Player teleport"><div class="modal-head"><div><p class="eyebrow">FRONTIER TRAVEL</p><h1>Teleport to a player</h1></div><button class="close" id="v23TpClose">✕</button></div><p class="modal-copy">Teleport requests require the other player's approval. Type <code>/tp PLAYER</code> or select someone online. Requests expire after 30 seconds and have a cooldown.</p><div id="v23TpPlayers" class="v23-tp-list"></div><div class="online-actions"><input id="v23TpInput" class="social-field" autocomplete="off" maxlength="80" placeholder="/tp PlayerName or /tp accept" aria-label="Teleport command"><button id="v23TpSubmit" class="secondary-button" style="width:auto">Send</button></div><div id="v23TpNotice" class="connection-status" aria-live="polite">Connect online to request a teleport.</div><div id="v23TpRequest" hidden><div class="divider"></div><p id="v23TpPending" class="modal-copy"></p><div class="online-actions"><button class="secondary-button" id="v23TpAccept">Accept</button><button class="secondary-button" id="v23TpDecline">Decline</button></div></div></div>`;
 $('stage').appendChild(panel);
 const teleport=document.createElement('button');teleport.className='v22-menu-entry';teleport.type='button';teleport.textContent='⌁ TELEPORT';
 $('v22MenuItems')?.appendChild(teleport);
 const onlinePeers=new Map();let pending='';
 const say=msg=>{$('v23TpNotice').textContent=String(msg||'').slice(0,250);};
 const send=m=>{const n=i.network;if(!n.connected||!n.ownerId){say('Connect online first.');return false;}return !!n.sendV7?.(m);};
 const show=()=>{panel.hidden=false;$('v22Menu').hidden=true;render();$('v23TpInput').focus();};
 const hide=()=>{panel.hidden=true;};
 teleport.addEventListener('click',show);$('v23TpClose').onclick=hide;
 panel.addEventListener('click',e=>{if(e.target===panel)hide();});
 function render(){const container=$('v23TpPlayers');container.replaceChildren();const ids=[...onlinePeers.values()].filter(p=>p.owner!==i.network.ownerId);
  if(!ids.length){container.textContent='No other players connected in this realm.';return;}
  for(const p of ids){const r=document.createElement('div');r.className='v23-tp-person';const label=document.createElement('span');label.textContent=p.name||'Unknown player';const b=document.createElement('button');b.className='secondary-button';b.textContent='Request teleport';b.onclick=()=>send({type:'v23_tp_request',target:p.owner});r.append(label,b);container.append(r);}
 }
 function command(v){const text=String(v||'').trim();if(!text)return;
  const args=text.replace(/^\/tp\s*/i,'').trim();
  if(/^accept$/i.test(args)){if(!pending)return say('There is no pending request.');send({type:'v23_tp_accept',id:pending});return;}
  if(/^deny$|^decline$/i.test(args)){if(!pending)return say('There is no pending request.');send({type:'v23_tp_decline',id:pending});pending='';$('v23TpRequest').hidden=true;return;}
  if(/^list$/i.test(args)){render();return say('Select a player from the list.');}
  if(!args)return say('Use /tp PlayerName, /tp accept, or /tp deny.');
  send({type:'v23_tp_request',target:args});
 }
 $('v23TpSubmit').onclick=()=>{command($('v23TpInput').value);$('v23TpInput').value='';};
 $('v23TpInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('v23TpSubmit').click();}});
 $('v23TpAccept').onclick=()=>command('/tp accept');$('v23TpDecline').onclick=()=>command('/tp deny');
 window.addEventListener('keydown',e=>{if(e.code==='Slash'&&!e.repeat&&!i.ui.isModalOpen()&&panel.hidden){e.preventDefault();e.stopImmediatePropagation();show();$('v23TpInput').value='/tp ';}else if(e.code==='Escape'&&!panel.hidden){e.preventDefault();e.stopImmediatePropagation();hide();}},true);
 // Existing socket handlers still receive these, but this adds only v23 handling.
 const original=i.network.openSocket;
 i.network.openSocket=async function(...a){const result=await original.apply(this,a);const ws=this.ws;if(!ws?.addEventListener)return result;
  ws.addEventListener('message',e=>{if(ws!==this.ws||typeof e.data!=='string')return;let m;try{m=JSON.parse(e.data);}catch{return;}
   if(m.type==='v23_players'){onlinePeers.clear();for(const p of m.players||[])if(p?.owner)onlinePeers.set(p.owner,p);if(!panel.hidden)render();}
   else if(m.type==='v23_tp_requested'){pending=m.id;$('v23TpRequest').hidden=false;$('v23TpPending').textContent=(m.name||'A player')+' wants to teleport to your position. Accept?';say('Incoming teleport request.');show();}
   else if(m.type==='v23_tp_result')say(m.message||'Teleport status updated.');
   else if(m.type==='v23_tp_arrival'){
    if(m.owner===this.ownerId&&Number.isFinite(m.x)&&Number.isFinite(m.y)){
      this.world.hero.x=m.x;this.world.hero.y=m.y;this.world.hero.jumpHeight=0;
      this.world.say('Teleport approved. Arrived safely near '+(m.name||'another player')+'.');
      this.broadcastV7Personal?.(true);
    }
   }
   else if(m.type==='v23_tp_cleared'){pending='';$('v23TpRequest').hidden=true;say(m.message||'Teleport request closed.');}
  });return result;};
 const enter=i.network.enterConnected;
 i.network.enterConnected=function(...a){const res=enter.apply(this,a);setTimeout(()=>{if(this.connected)this.sendV7?.({type:'v23_tp_list'});},500);return res;};
 window.__ilmpireV23={command,open:show,get onlinePlayers(){return [...onlinePeers.values()]},get pending(){return pending}};
})();
</script>