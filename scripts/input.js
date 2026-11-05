/* ===== input.js ===== */
/* Translate desktop and touch input to the same simulation commands. */
(function(root){
 'use strict';
 class Controls {
  constructor(canvas,renderer,world){
    this.canvas=canvas;this.renderer=renderer;this.world=world;this.keys=new Set();
    this.joystick=document.getElementById('joystick');this.stick=document.getElementById('stick');this.punchButton=document.getElementById('punch');
    this.jx=0;this.jy=0;this.joyPointer=null;this.fieldPointer=null;this.punchPointer=null;
    this.mousePunch=false;this.touchPunch=false;this.aimMode='movement';this.aimAngle=world.hero.angle||0;this.orderMode=false;
    this.onChange=()=>{};this.onPunch=()=>{};this.onMove=point=>this.world.issueMove(point);
    this.onShortcut=()=>false;this.canAct=()=>true;this.bind();
  }
  snapshot(){
    let dx=(this.keys.has('KeyD')||this.keys.has('ArrowRight')?1:0)-(this.keys.has('KeyA')||this.keys.has('ArrowLeft')?1:0);
    let dy=(this.keys.has('KeyS')||this.keys.has('ArrowDown')?1:0)-(this.keys.has('KeyW')||this.keys.has('ArrowUp')?1:0);
    dx+=this.jx;dy+=this.jy;
    return {dx,dy,punch:this.keys.has('Space')||this.mousePunch||this.touchPunch,aimMode:this.aimMode};
  }
  stop(){
    this.keys.clear();this.jx=0;this.jy=0;this.joyPointer=this.fieldPointer=this.punchPointer=null;
    this.mousePunch=this.touchPunch=false;this.stick.style.transform='translate(0px,0px)';this.punchButton.classList.remove('pressed');
  }
  aim(event){
    const point=this.renderer.screenToWorld(event.clientX,event.clientY),p=this.world.hero;
    if(Math.hypot(point.x-p.x,point.y-p.y)>3)this.aimAngle=p.angle=Math.atan2(point.y-p.y,point.x-p.x);
  }
  currentAngle(){return this.aimMode==='movement'?this.world.hero.angle:this.aimAngle;}
  punch(){if(!this.canAct())return;this.world.hero.angle=this.currentAngle();if(this.world.beginPunch())this.onPunch(this.currentAngle());}
  applyMove(point){
    const result=this.onMove(point);this.orderMode=false;
    if(result&&!result.ok&&result.reason)this.world.say(result.reason);this.onChange();return result;
  }
  setJoystick(event){
    const rect=this.joystick.getBoundingClientRect(),radius=rect.width*.33;
    let dx=event.clientX-rect.left-rect.width/2,dy=event.clientY-rect.top-rect.height/2;
    const len=Math.hypot(dx,dy);if(len>radius){dx*=radius/len;dy*=radius/len;}
    this.jx=Math.abs(dx)<3?0:dx/radius;this.jy=Math.abs(dy)<3?0:dy/radius;
    this.stick.style.transform=`translate(${dx}px,${dy}px)`;
  }
  bind(){
    window.addEventListener('blur',()=>this.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)this.stop();});
    window.addEventListener('keydown',event=>{
      const textInput=event.target instanceof HTMLElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName);
      if((!textInput||event.code==='Escape')&&this.onShortcut(event.code,event)){event.preventDefault();return;}
      if(textInput||!this.canAct())return;
      const codes=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'];
      if(!codes.includes(event.code))return;
      if(event.code==='Space'&&event.target instanceof HTMLButtonElement&&event.target!==this.punchButton)return;
      event.preventDefault();this.keys.add(event.code);if(event.code==='Space')this.punch();
    });
    window.addEventListener('keyup',event=>this.keys.delete(event.code));
    this.canvas.addEventListener('pointermove',event=>{
      if(!this.canAct())return;
      if(event.pointerType==='mouse'){this.aimMode='mouse';this.aim(event);}
      else if(this.fieldPointer===event.pointerId){this.aimMode='touch';this.aim(event);}
    });
    this.canvas.addEventListener('pointerdown',event=>{
      if(!this.canAct())return;const point=this.renderer.screenToWorld(event.clientX,event.clientY);
      if(event.pointerType==='mouse'&&event.button===2){event.preventDefault();this.applyMove(point);return;}
      if(event.pointerType==='mouse'&&event.button!==0)return;
      event.preventDefault();this.canvas.focus({preventScroll:true});
      if(this.orderMode){this.applyMove(point);return;}
      if(this.world.selectAt(point,event.shiftKey)){
        const count=this.world.selected.size;this.world.say(count?`${count} soldier${count===1?'':'s'} selected.`:'Selection cleared.');this.onChange();return;
      }
      this.aimMode=event.pointerType==='mouse'?'mouse':'touch';this.aim(event);
      this.fieldPointer=event.pointerId;this.canvas.setPointerCapture(event.pointerId);
      if(event.pointerType==='mouse'){this.mousePunch=true;this.punch();}
    });
    const releaseField=event=>{if(this.fieldPointer===event.pointerId){this.fieldPointer=null;this.mousePunch=false;}};
    for(const name of ['pointerup','pointercancel','lostpointercapture'])this.canvas.addEventListener(name,releaseField);
    this.canvas.addEventListener('contextmenu',event=>event.preventDefault());
    this.joystick.addEventListener('pointerdown',event=>{
      event.preventDefault();if(!this.canAct()||this.joyPointer!==null)return;this.joyPointer=event.pointerId;
      this.joystick.setPointerCapture(event.pointerId);this.aimMode='movement';this.setJoystick(event);
    });
    this.joystick.addEventListener('pointermove',event=>{if(event.pointerId===this.joyPointer)this.setJoystick(event);});
    const releaseStick=event=>{if(event.pointerId!==this.joyPointer)return;this.joyPointer=null;this.jx=this.jy=0;this.stick.style.transform='translate(0px,0px)';};
    for(const name of ['pointerup','pointercancel','lostpointercapture'])this.joystick.addEventListener(name,releaseStick);
    this.punchButton.addEventListener('pointerdown',event=>{
      event.preventDefault();if(!this.canAct()||this.punchPointer!==null)return;
      this.punchPointer=event.pointerId;this.touchPunch=true;this.punchButton.setPointerCapture(event.pointerId);
      this.punchButton.classList.add('pressed');this.punch();
    });
    const releasePunch=event=>{if(this.punchPointer===event.pointerId){this.punchPointer=null;this.touchPunch=false;this.punchButton.classList.remove('pressed');}};
    for(const name of ['pointerup','pointercancel','lostpointercapture'])this.punchButton.addEventListener(name,releasePunch);
    this.punchButton.addEventListener('click',event=>{if(event.detail===0)this.punch();});
  }
 }
 root.Ilmpire.Controls=Controls;
})(globalThis);


