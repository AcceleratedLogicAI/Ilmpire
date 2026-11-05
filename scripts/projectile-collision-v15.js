/* ===== v15 collision accuracy: sweep fast shots from their previous to new position ===== */
(function(root){
 'use strict';
 const W=root.Ilmpire.World.prototype,original=W.updateV6;
 const toSegment=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy;
   const t=d>0?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/d)):0;
   return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
 W.updateV6=function(dt){
   const before=(this.projectiles||[]).map(p=>({ref:p,x:p.x,y:p.y}));
   original.call(this,dt);
   if(!before.length||!this.enemies?.length)return;
   for(const prev of before){const shot=prev.ref;
     if(shot.expired||!this.projectiles.includes(shot))continue;
     const start={x:prev.x,y:prev.y},end={x:shot.x,y:shot.y};
     // Only process swept collisions missed by the normal endpoint test.
     const target=this.enemies.find(e=>e.alive&&toSegment(e,start,end)<=32+(shot.radius||5));
     if(!target)continue;
     if(shot.aoe){for(const e of this.enemies)if(e.alive&&Math.hypot(e.x-target.x,e.y-target.y)<=shot.aoe+32)
        this.hitEnemy(e,shot.damage,'hero',shot.effect||'');}
     else this.hitEnemy(target,shot.damage,'hero',shot.effect||'');
     shot.expired=true;
   }
   this.projectiles=this.projectiles.filter(p=>!p.expired);
 };
})(globalThis);

