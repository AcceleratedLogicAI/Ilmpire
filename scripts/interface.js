/* ===== ui.js ===== */
/* Configurable HUD, modal menus and player-owned commands. */
(function(root){
 'use strict';
 const Ilmpire=root.Ilmpire,{CONFIG}=Ilmpire,$=id=>document.getElementById(id),PREF_KEY='ilmpire_hud_prefs_v1';
 const defaults={resources:true,orders:true,hints:true,location:true,opacity:78};
 function preferences(){try{const p=JSON.parse(localStorage.getItem(PREF_KEY)||'{}');return {...defaults,...p,opacity:Math.max(40,Math.min(95,Number(p.opacity)||78))};}catch{return {...defaults};}}
 class Interface {
  constructor(world,controls,network,map,placement){
    this.world=world;this.controls=controls;this.net=network;this.map=map;this.placement=placement;this.prefs=preferences();this.pendingTrain=0;this.pendingBuild=0;
    this.bind();this.applyPrefs();this.update();
  }
  isModalOpen(){return ['mapModal','barracksModal','settingsModal','onlineModal'].some(id=>!$(id).hidden);}
  open(id){
    if(this.placement.active)this.finishPlacement();
    if(id!=='onlineModal'){ $('exportAccount').hidden=true;$('exportKey').value='';$('restoreKey').value=''; }
    for(const name of ['mapModal','barracksModal','settingsModal','onlineModal'])$(name).hidden=name!==id;
    this.controls.stop();this.controls.orderMode=false;$(id).hidden=false;this.update();
    if(id==='mapModal')requestAnimationFrame(()=>this.map.draw());
  }
  close(id){$(id).hidden=true;if(id==='onlineModal'){ $('exportAccount').hidden=true;$('exportKey').value='';$('restoreKey').value=''; }this.controls.stop();if(!this.isModalOpen())this.controls.canvas.focus({preventScroll:true});this.update();}
  closeAll(){for(const id of ['mapModal','barracksModal','settingsModal','onlineModal'])$(id).hidden=true;$('exportAccount').hidden=true;$('exportKey').value='';$('restoreKey').value='';this.controls.stop();this.controls.canvas.focus({preventScroll:true});}
  startPlacement(){
    this.closeAll();this.controls.orderMode=false;this.controls.stop();this.placement.start();this.update();
  }
  finishPlacement(){this.placement.stop();this.controls.stop();this.controls.canvas.focus({preventScroll:true});this.update();}
  confirmPlacement(){
    if(!this.placement.active||$('confirmBuild').disabled)return;
    const point=this.placement.candidate,valid=this.world.checkBarracksPlacement(point);
    if(!valid.ok){this.result(valid);return;}
    const result=this.result(this.command('build',point));if(result.ok)this.finishPlacement();
  }
  shortcut(code,event){
    if(code==='KeyH'&&!event?.repeat&&!event?.ctrlKey&&!event?.metaKey&&!event?.altKey){this.world.toggleTestMaterials();this.update();return true;}
    if(this.placement.active){
      if(code==='Escape'){this.finishPlacement();return true;}
      const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
      if(arrows[code]){this.placement.nudge(...arrows[code]);return true;}
      if(code==='Enter'&&!(event?.target instanceof HTMLButtonElement)){
        if(!event?.repeat){if(!this.placement.selected)this.placement.select();else this.confirmPlacement();}return true;
      }
      if(code==='KeyM'||code==='KeyB')return true;
      return false;
    }
    if(event?.repeat&&['Escape','KeyM','KeyB','KeyH'].includes(code))return true;
    if(code==='Escape'){
      const open=['mapModal','barracksModal','settingsModal','onlineModal'].find(id=>!$(id).hidden);
      if(open)this.close(open);else{this.controls.orderMode=false;this.world.clearSelection();this.world.say('Selection cleared.');this.update();}
      return true;
    }
    if(code==='KeyM'){if(!$('mapModal').hidden)this.close('mapModal');else this.open('mapModal');return true;}
    if(code==='KeyB'){if(!$('barracksModal').hidden)this.close('barracksModal');else this.open('barracksModal');return true;}
    return false;
  }
  savePrefs(){try{localStorage.setItem(PREF_KEY,JSON.stringify(this.prefs));}catch{}}
  applyPrefs(){
    $('showResources').checked=!!this.prefs.resources;$('showOrders').checked=!!this.prefs.orders;
    $('showHints').checked=!!this.prefs.hints;$('showLocation').checked=!!this.prefs.location;
    $('hudOpacity').value=String(this.prefs.opacity);$('opacityValue').textContent=`${this.prefs.opacity}%`;
    document.documentElement.style.setProperty('--hud-alpha',String(this.prefs.opacity/100));
    $('resourceHud').hidden=!this.prefs.resources;$('hintsHud').hidden=!this.prefs.hints;$('locationHud').hidden=!this.prefs.location;
    this.update();
  }
  command(type,extra={}){
    const w=this.world;
    if(this.net.active)return this.net.execute(type,extra);
    if(type==='build')return w.tryBuildBarracks({x:extra.x,y:extra.y});if(type==='cancelbuild')return w.cancelConstruction();
    if(type==='train')return w.tryTrain(extra.variant||'standard');if(type==='cancel')return w.cancelTraining();
    if(type==='move')return w.issueMove({x:extra.x,y:extra.y});
    if(type==='follow')return w.issueFollow();if(type==='hold')return w.issueHold();
    return {ok:false,reason:'Unknown command.'};
  }
  result(result){if(result&&!result.ok&&result.reason)this.world.say(result.reason);this.update();return result;}
  order(action){
    const w=this.world;
    if(action==='selectAll'){
      const n=w.selectAll();this.controls.orderMode=false;w.say(n?`${n} soldier${n===1?'':'s'} selected.`:'No soldiers to select.');this.update();return;
    }
    if(action==='deselect'){
      w.clearSelection();this.controls.orderMode=false;w.say('Selection cleared.');this.update();return;
    }
    if(action==='move'){
      if(!w.selected.size){w.say('Select your soldiers first.');this.update();return;}
      this.closeAll();this.controls.orderMode=true;w.say('Click or tap a destination, or open the map.');this.update();return;
    }
    if(action==='follow'||action==='hold'){
      this.controls.orderMode=false;this.result(this.command(action));return;
    }
  }
  bind(){
    $('openMap').addEventListener('click',()=>this.open('mapModal'));
    $('openBarracks').addEventListener('click',()=>this.open('barracksModal'));
    $('openSettings').addEventListener('click',()=>this.open('settingsModal'));
    $('openOnline').addEventListener('click',()=>this.open('onlineModal'));
    $('mapFromBarracks').addEventListener('click',()=>this.open('mapModal'));
    document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>this.close(button.dataset.close)));
    document.querySelectorAll('.overlay').forEach(el=>el.addEventListener('pointerdown',event=>{if(event.target===el)this.close(el.id);}));
    document.querySelectorAll('[data-order]').forEach(button=>button.addEventListener('click',()=>this.order(button.dataset.order)));
    $('train').addEventListener('click',()=>this.result(this.command('train',{variant:$('troopType').value})));
    $('troopType').addEventListener('change',()=>this.update());
    $('cancelTrain').addEventListener('click',()=>this.result(this.command('cancel')));
    $('placeBuild').addEventListener('click',()=>this.startPlacement());
    $('cancelBuild').addEventListener('click',()=>this.result(this.command('cancelbuild')));
    $('cancelPlacement').addEventListener('click',()=>this.finishPlacement());
    $('confirmBuild').addEventListener('click',()=>this.confirmPlacement());
    $('placementHud').querySelectorAll('[data-pan]').forEach(button=>button.addEventListener('click',()=>{
      const directions={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};this.placement.pan(...directions[button.dataset.pan]);
    }));
    this.placement.onChange=()=>this.update();
    for(const [id,key] of [['showResources','resources'],['showOrders','orders'],['showHints','hints'],['showLocation','location']]){
      $(id).addEventListener('change',()=>{this.prefs[key]=$(id).checked;this.savePrefs();this.applyPrefs();});
    }
    $('hudOpacity').addEventListener('input',()=>{this.prefs.opacity=Number($('hudOpacity').value);this.savePrefs();this.applyPrefs();});
    $('toggleDebugMaterials').addEventListener('click',()=>{this.world.toggleTestMaterials();this.update();});
    $('reset').addEventListener('click',()=>{if(this.net.active)return;this.controls.stop();this.world.resetPosition();this.close('settingsModal');});
    $('runSelfTest').addEventListener('click',async()=>{
      const btn=$('runSelfTest'),out=$('selfTestOutput');
      if(btn.disabled)return;
      btn.disabled=true;out.hidden=false;out.textContent='Running self-tests…\n';
      try{
        const res=await Ilmpire.runSelfTests(line=>{out.textContent+=line+'\n';out.scrollTop=out.scrollHeight;});
        out.textContent+=res.ok?'\nALL TESTS PASSED ('+res.passed+'/'+res.total+')':'\nFAILED ('+res.passed+'/'+res.total+' passed)';
      }catch(err){
        out.textContent+='\nERROR: '+String(err?.message||err);
      }finally{btn.disabled=false;out.scrollTop=out.scrollHeight;}
    });
    $('connectOnline').addEventListener('click',()=>{this.controls.stop();this.net.connect($('onlineName').value);this.update();});
    $('disconnectOnline').addEventListener('click',()=>{this.controls.stop();this.net.disconnect();this.update();});
    $('showAccountKey').addEventListener('click',()=>{
      if(!this.net.token)return;$('exportAccount').hidden=false;$('exportKey').value=this.net.token;
      $('recoveryStatus').textContent='Keep this key private, like a password.';
    });
    $('copyAccountKey').addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(this.net.token);$('recoveryStatus').textContent='Key copied. Store it somewhere private.';}
      catch{$('exportKey').select();$('recoveryStatus').textContent='Select and copy the key manually.';}
    });
    $('restoreAccount').addEventListener('click',()=>{
      const key=$('restoreKey').value.trim();
      if(this.net.active){$('recoveryStatus').textContent='Return to offline practice first.';return;}
      if(this.net.token&&this.net.token!==key&&!window.confirm('This replaces the account key in this browser. Back up the current key first or its progress may be inaccessible. Continue?'))return;
      const result=this.net.useToken(key);
      $('recoveryStatus').textContent=result.ok?(result.saved?'Key saved. Connect to enter the shared world with this account.':'Key accepted for this tab, but browser storage is blocked. Keep a backup.'):result.reason;
      if(result.ok){$('restoreKey').value='';$('exportAccount').hidden=true;$('exportKey').value='';this.net.setStatus('Account key ready. Connect to enter the shared world.');}this.update();
    });
    $('forgetAccount').addEventListener('click',()=>{
      if(this.net.active)return;
      if(window.confirm('Forget the saved account key in this browser? Without a backup, its progress cannot be recovered here.')){
        this.net.forget();$('exportAccount').hidden=true;$('exportKey').value='';$('restoreKey').value='';$('recoveryStatus').textContent='';
        this.net.setStatus('Saved key removed from this browser.');this.update();
      }
    });
    this.controls.onShortcut=(code,event)=>this.shortcut(code,event);
    this.controls.onChange=()=>this.update();
    this.controls.onMove=point=>this.command('move',point);
    this.controls.onPunch=()=>{if(this.net.active&&this.net.connected)this.net.notifyPunch();};
    this.controls.canAct=()=>!this.placement.active&&!this.isModalOpen()&&(!this.net.active||this.net.connected);
    this.map.onDestination=point=>{
      if(!this.world.selected.size){$('mapSelection').textContent='Select troops before choosing a destination';return {ok:false};}
      return this.result(this.command('move',point));
    };
    this.net.onStatus=()=>{if(this.net.active&&!this.net.connected)this.controls.stop();this.update();};
  }
  update(){
    const w=this.world,p=w.hero,t=w.training,n=w.nearNode(),inside=w.insideBarracks(p),connected=this.net.connected;
    for(const type of Ilmpire.RESOURCE_TYPES)$('res-'+type).textContent=w.debugUnlimitedMaterials?'∞':String(w.resources[type]);
    $('testModeChip').hidden=!w.debugUnlimitedMaterials;
    $('toggleDebugMaterials').textContent=w.debugUnlimitedMaterials?'Disable unlimited materials (H)':'Enable unlimited materials (H)';
    const building=w.allBarracks().find(b=>w.insideBarracks(p,b));
    const region=Ilmpire.REGIONS.find(r=>Math.abs(p.x-r.x)<Ilmpire.GROVE_PITCH/2&&Math.abs(p.y-r.y)<Ilmpire.GROVE_PITCH/2);
    $('levelHud').textContent=`LV ${w.level} · ${w.xp%120}/120 XP · ${w.territories.filter(t=>t.ownerId===(w.ownerId||'offline-hero')).length}/25 TERRITORIES`;
    const cr=w.currentRegion(),claim=cr&&w.territories[cr.index];
    $('captureHud').hidden=!cr||!!claim?.ownerId||w.captureProgress<=0;
    if(!$('captureHud').hidden){$('captureText').textContent=`CLAIMING ${cr.name.toUpperCase()} · ${Math.min(5,w.captureProgress).toFixed(1)} / 5s`; $('captureFill').style.width=`${Math.min(100,w.captureProgress/5*100)}%`;}
    $('locationHud').textContent=building?(building===w.barracks?'YOUR BARRACKS':`${String(building.ownerName||'PLAYER').toUpperCase().slice(0,14)}’S BARRACKS`):`${Ilmpire.biomeAt(p.x,p.y).toUpperCase()} · ${this.net.active?'SHARED':'PRACTICE'}`;
    const badge=$('netBadge');badge.classList.toggle('online',connected);badge.classList.toggle('connecting',this.net.active&&!connected);
    const count=connected?this.net.onlinePlayerCount():0;
    badge.innerHTML=`<i></i> ${connected?`ONLINE · ${count}`:this.net.active?'CONNECTING':'OFFLINE'}`;
    $('onlineStatus').textContent=this.net.status;
    $('connectOnline').hidden=this.net.active;$('disconnectOnline').hidden=!this.net.active;$('forgetAccount').disabled=this.net.active;
    $('onlineName').disabled=this.net.active;
    $('showAccountKey').disabled=!this.net.token;$('restoreAccount').disabled=this.net.active;$('restoreKey').disabled=this.net.active;
    $('reset').disabled=this.net.active;
    $('selectedCount').textContent=`${w.selected.size} SELECTED`;
    $('ordersHud').hidden=!this.prefs.orders||w.selected.size===0;
    const site=w.construction,placing=this.placement.active;
    const buildAffordable=w.canAfford(CONFIG.barracksCost);
    $('placementHud').hidden=!placing;document.querySelector('.game-shell').classList.toggle('is-placing',placing);
    $('mapInstruction').textContent='Select your soldiers first, then click or tap a destination to send them there. They travel there physically.';
    $('mapSelection').textContent=w.selected.size?`${w.selected.size} selected · choose a destination`:'Select troops before choosing a destination';
    if(placing){
      const valid=w.checkBarracksPlacement(this.placement.candidate),waiting=this.net.active&&(!connected||Date.now()<this.pendingBuild);
      let message=!valid.ok?valid.reason:!buildAffordable?'Clear site; gather enough materials.':waiting?'Waiting for the shared world.':
        !this.placement.selected?'Clear site · click or tap to select it.':'Clear site · ready to build.';
      message+=`  Cost: ${w.debugUnlimitedMaterials?'FREE (TEST)':'20 wood + 10 stone'} · ${CONFIG.barracksSeconds} seconds.`;
      const status=$('placementStatus');if(status.textContent!==message)status.textContent=message;
      status.classList.toggle('good',valid.ok&&buildAffordable&&!waiting);status.classList.toggle('bad',!valid.ok);
      $('confirmBuild').disabled=!this.placement.selected||!valid.ok||!buildAffordable||waiting;
    }
    $('unitCount').textContent=`${w.soldiers.length} / ${CONFIG.soldierLimit}`;
    $('insideCount').textContent=`${w.soldiers.filter(u=>w.insideBarracks(u)).length} INSIDE`;
    $('barracksNote').textContent=!w.barracks?(site?'Your site is reserved while construction is in progress.':'Gather materials and choose a clear site near your Hero. A barracks is required to train soldiers.'):inside?'You are inside your barracks. New soldiers wait here until ordered.':p.x<w.barracksBounds().right?'Your entrance is on the east (right) side of your barracks.':'Walk left through your barracks doorway. Soldiers wait inside until ordered.';
    $('buildPanel').hidden=!!w.barracks;$('trainingPanel').hidden=!w.barracks;
    $('placeBuild').hidden=!!site;$('placeBuild').disabled=this.net.active&&!connected;
    $('cancelBuild').hidden=!site;$('cancelBuild').disabled=this.net.active&&!connected;$('buildTrack').hidden=!site;
    if(site){this.pendingBuild=0;$('buildStatus').textContent=`Building… ${Math.max(0,site.remaining).toFixed(1)} seconds`;
      $('buildProgress').style.width=`${(1-site.remaining/site.total)*100}%`;
    }else if(w.barracks)this.pendingBuild=0;
    else if(this.net.active&&!connected)$('buildStatus').textContent='Waiting for the shared world connection.';
    else if(Date.now()<this.pendingBuild)$('buildStatus').textContent='Waiting for the server…';
    else $('buildStatus').textContent=buildAffordable?'Materials ready. Choose a clear site.':'Punch deposits to gather 20 wood and 10 stone.';
    const selectedTroop=Ilmpire.TROOP_TYPES[$('troopType').value]||Ilmpire.TROOP_TYPES.standard;
    const affordable=w.canAfford(selectedTroop.cost);
    $('troopCost').textContent=Object.entries(selectedTroop.cost).map(([k,v])=>`${v} ${k.toUpperCase()}`).join('  ·  ')+(w.debugUnlimitedMaterials?' · FREE (H)':'');
    $('troopDescription').textContent=selectedTroop.description;
    $('train').firstChild.textContent=`Train ${selectedTroop.label} `;
    if(t)this.pendingTrain=0;
    $('train').disabled=!w.barracks||!!t||!affordable||w.soldiers.length>=CONFIG.soldierLimit||(this.net.active&&(!connected||Date.now()<this.pendingTrain));
    for(const button of document.querySelectorAll('[data-order]')){
      const action=button.dataset.order;
      button.disabled=action==='selectAll'?w.soldiers.length===0:action==='deselect'?w.selected.size===0:w.selected.size===0||(this.net.active&&!connected);
      button.classList.toggle('active',action==='move'&&this.controls.orderMode);
    }
    $('trainingTrack').hidden=!t;$('cancelTrain').hidden=!t;
    if(t){
      $('trainStatus').textContent=t.blocked?(t.blockedReason==='missing'?'Barracks unavailable — cancel for a refund.':'Waiting for a clear position inside.'):`Training… ${Math.max(0,t.remaining).toFixed(1)} seconds`;
      $('trainingProgress').style.width=`${(1-t.remaining/t.total)*100}%`;
    }else if(!w.barracks)$('trainStatus').textContent='A barracks is required to train troops.';
    else if(this.net.active&&!connected)$('trainStatus').textContent='Waiting for the shared world connection.';
    else if(this.net.active&&Date.now()<this.pendingTrain)$('trainStatus').textContent='Waiting for the server…';
    else if(w.soldiers.length>=CONFIG.soldierLimit)$('trainStatus').textContent='Playtest limit reached.';
    else if(!affordable)$('trainStatus').textContent='Gather the selected unit’s materials or press H for testing.';
    else $('trainStatus').textContent='Ready to train';
    $('notice').hidden=!w.notice;if($('notice').textContent!==w.notice)$('notice').textContent=w.notice;
    const door=w.nearBarracksDoor(p);$('interaction').hidden=!n&&!door;
    if(n){
      $('interactionTitle').textContent=`${Ilmpire.RARE_RESOURCE_INFO[n.type]?.name||n.type.toUpperCase()}  ·  ${n.amount}/${n.capacity}`;
      $('interactionSub').textContent=n.amount<=0?`Depleted · regrows in ${Math.ceil(n.regrow)}s`:
        Math.hypot(n.x-p.x,n.y-p.y)>CONFIG.heroRadius+n.radius+CONFIG.punchReach?'Move closer, aim and punch':'Aim at it and punch to gather';
    }else if(door){$('interactionTitle').textContent='BARRACKS DOORWAY';$('interactionSub').textContent=inside?'Walk right to go outside':'Walk left through the opening';}
    if(!$('mapModal').hidden)this.map.draw();
  }
 }
 Ilmpire.Interface=Interface;
})(globalThis);


