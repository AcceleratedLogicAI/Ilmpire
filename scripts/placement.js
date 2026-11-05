/* ===== placement.js ===== */
/* Build in the same top-down world view, never on the tactical map. The
   camera temporarily zooms out so the full-size building ghost and the Hero
   fit onscreen. Coordinates always go through the renderer's world transform. */
(function(root){
 'use strict';
 const {CONFIG}=root.Ilmpire;
 class FieldPlacement {
  constructor(canvas,renderer,world){
   this.canvas=canvas;this.renderer=renderer;this.world=world;this.active=false;this.selected=false;
   this.candidate=null;this.building=null;this.camera=null;this.onChange=()=>{};
   canvas.addEventListener('pointermove',event=>{
    if(!this.active||this.selected||event.pointerType!=='mouse'||event.buttons)return;
    this.choose(this.renderer.screenToWorld(event.clientX,event.clientY),false);
   });
   canvas.addEventListener('pointerdown',event=>{
    if(!this.active||(event.pointerType==='mouse'&&event.button!==0))return;
    event.preventDefault();
    this.choose(this.renderer.screenToWorld(event.clientX,event.clientY),false);
    this.selected=true;this.frame();this.onChange();
   });
   window.addEventListener('resize',()=>{if(this.active)requestAnimationFrame(()=>this.frame());});
  }
  start(){
   this.active=true;this.selected=false;
   const h=this.world.hero,suggested=this.world.suggestedBarracksSite()||{x:h.x-1000,y:h.y};
   this.choose(suggested,false);this.frame();this.onChange();
  }
  stop(){this.active=false;this.selected=false;this.candidate=null;this.building=null;this.camera=null;this.onChange();}
  choose(point,frame=false){
   if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return;
   const x=Math.round(point.x/50)*50,y=Math.round(point.y/50)*50;
   if(this.candidate&&this.candidate.x===x&&this.candidate.y===y){if(frame)this.frame();return;}
   this.candidate={x,y};this.building={...this.world.makeBarracks(this.candidate),preview:true};
   if(frame)this.frame();this.onChange();
  }
  nudge(dx,dy){
   if(!this.active||!this.candidate)return;
   this.selected=true;this.choose({x:this.candidate.x+dx*100,y:this.candidate.y+dy*100},true);
  }
  select(){if(this.active&&!this.selected){this.selected=true;this.frame();this.onChange();}}
  pan(dx,dy){
   if(!this.active||!this.camera)return;
   this.camera.x=Math.max(-CONFIG.worldLimit,Math.min(CONFIG.worldLimit,this.camera.x+dx*450));
   this.camera.y=Math.max(-CONFIG.worldLimit,Math.min(CONFIG.worldLimit,this.camera.y+dy*450));
   this.onChange();
  }
  frame(){
   if(!this.active||!this.building)return;
   const r=this.renderer,h=this.world.hero,b=this.building;
   const left=Math.min(b.x-b.w/2,h.x-45),right=Math.max(b.x+b.w/2,h.x+45);
   const top=Math.min(b.y-b.h/2,h.y-45),bottom=Math.max(b.y+b.h/2,h.y+45);
   const width=Math.max(100,r.width-60),height=Math.max(100,r.height-250);
   const scale=Math.max(.05,Math.min(.8,width/(right-left+160),height/(bottom-top+160)));
   this.camera={x:(left+right)/2,y:(top+bottom)/2+35/scale,scale};
  }
 }
 root.Ilmpire.FieldPlacement=FieldPlacement;
})(globalThis);


