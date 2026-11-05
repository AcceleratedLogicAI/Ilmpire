/* ===== render.js ===== */
/* Canvas-only renderer: all positions and interactions come from model.js. */
(function (root) {
  'use strict';
  const Ilmpire = root.Ilmpire;
  const {CONFIG} = Ilmpire;
  const TAU=Math.PI*2;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  class Renderer {
    constructor(canvas,world) {
      this.canvas=canvas;this.world=world;this.ctx=canvas.getContext('2d');
      this.width=1;this.height=1;this.dpr=1;this.landCache=new Map();
      this.resize();
      window.addEventListener('resize',()=>this.resize());
      if ('ResizeObserver' in window) new ResizeObserver(()=>this.resize()).observe(canvas);
    }
    resize() {
      const rect=this.canvas.getBoundingClientRect();
      this.width=Math.max(1,rect.width);this.height=Math.max(1,rect.height);
      this.dpr=Math.min(window.devicePixelRatio||1,this.maxDpr||2);
      const w=Math.round(this.width*this.dpr),h=Math.round(this.height*this.dpr);
      if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
    }
    view(){return this.placement?.active&&this.placement.camera?this.placement.camera:{x:this.world.hero.x,y:this.world.hero.y,scale:1};}
    screenToWorld(clientX,clientY) {
      const rect=this.canvas.getBoundingClientRect(),v=this.view();
      return {x:v.x+(clientX-rect.left-rect.width/2)/v.scale,y:v.y+(clientY-rect.top-rect.height/2)/v.scale};
    }
    worldToScreen(point){
      const rect=this.canvas.getBoundingClientRect(),v=this.view();
      return {x:rect.left+rect.width/2+(point.x-v.x)*v.scale,y:rect.top+rect.height/2+(point.y-v.y)*v.scale};
    }
    ellipse(x,y,rx,ry,fill,stroke,lineWidth=1) {
      const c=this.ctx;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
      if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke();}
    }
    roundRect(x,y,w,h,r,fill,stroke,lineWidth=1) {
      const c=this.ctx;r=Math.max(0,Math.min(r,w/2,h/2));c.beginPath();
      c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.quadraticCurveTo(x+w,y,x+w,y+r);
      c.lineTo(x+w,y+h-r);c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
      c.lineTo(x+r,y+h);c.quadraticCurveTo(x,y+h,x,y+h-r);
      c.lineTo(x,y+r);c.quadraticCurveTo(x,y,x+r,y);c.closePath();
      if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke();}
    }
    polygon(points,fill,stroke,width=1) {
      const c=this.ctx;c.beginPath();c.moveTo(points[0][0],points[0][1]);
      for(let i=1;i<points.length;i++)c.lineTo(points[i][0],points[i][1]);c.closePath();
      if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
    }
    line(x1,y1,x2,y2,color,width=1) {
      const c=this.ctx;c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
    }
    blob(x,y,r,lobes,fill,stroke=null,width=1,phase=0) {
      const c=this.ctx;c.beginPath();
      for(let i=0;i<=96;i++){
        const a=i*TAU/96,rr=r*(1+.075*Math.cos(lobes*a+phase));
        const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;
        if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
      }
      c.closePath();if(fill){c.fillStyle=fill;c.fill();}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
    }
    makeLandTile(tx,ty,size){
      const res=56,canvas=document.createElement('canvas');canvas.width=res;canvas.height=res;
      const ctx=canvas.getContext('2d'),img=ctx.createImageData(res,res),d=img.data;
      for(let py=0;py<res;py++)for(let px=0;px<res;px++){
        const x=tx*size+(px+.5)*size/res,y=ty*size+(py+.5)*size/res;
        const w=Ilmpire.landscapeWeights(x,y),noise=5*Math.sin(x/169+y/199)+3*Math.sin(x/71-y/83);
        const colors=[[72,121,76],[133,79,70],[172,143,96],[119,153,162],[120,153,102]];
        const j=(py*res+px)*4;
        for(let ch=0;ch<3;ch++)d[j+ch]=Math.round(w.reduce((sum,f,i)=>sum+f*colors[i][ch],noise));
        d[j+3]=255;
      }
      ctx.putImageData(img,0,0);return canvas;
    }
    districtRoads(left,right,top,bottom){
      const c=this.ctx,I=Ilmpire;
      c.save();c.lineJoin='round';c.lineCap='round';
      for(const road of I.DISTRICT_ROADS){
        const a=I.REGIONS[road.a],b=I.REGIONS[road.b];
        if(Math.max(a.x,b.x)+300<left||Math.min(a.x,b.x)-300>right||
           Math.max(a.y,b.y)+300<top||Math.min(a.y,b.y)-300>bottom)continue;
        c.beginPath();for(let i=0;i<=36;i++){const p=I.roadPoint(road,i/36);if(i===0)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);}
        c.strokeStyle='#26392745';c.lineWidth=165;c.stroke();
        c.strokeStyle='#c6ad7991';c.lineWidth=127;c.stroke();
        c.strokeStyle='#e9d1a16e';c.lineWidth=100;c.stroke();
        c.setLineDash([18,63]);c.lineDashOffset=-(road.a*31);
        c.strokeStyle='#fbf0ce47';c.lineWidth=3;c.stroke();c.setLineDash([]);
      }
      c.restore();
    }
    ground(){
      const c=this.ctx,w=this.width,h=this.height,v=this.view(),half=Ilmpire.GROVE_PITCH/2;
      const left=v.x-w/(2*v.scale)-240,right=v.x+w/(2*v.scale)+240,
            top=v.y-h/(2*v.scale)-240,bottom=v.y+h/(2*v.scale)+240;
      c.fillStyle='#5f8954';c.fillRect(0,0,w,h);
      c.save();c.translate(w/2,h/2);c.scale(v.scale,v.scale);c.translate(-v.x,-v.y);
      // Biome colors are sampled in world coordinates and cached in tiles.
      // No visible region-square edges; the road and water overlays use the
      // same world coordinates as movement and the strategic map.
      const chunk=640;
      for(let tx=Math.floor(left/chunk);tx<=Math.floor(right/chunk);tx++)
       for(let ty=Math.floor(top/chunk);ty<=Math.floor(bottom/chunk);ty++){
        const key=tx+','+ty;let tile=this.landCache.get(key);
        if(!tile){tile=this.makeLandTile(tx,ty,chunk);this.landCache.set(key,tile);
          if(this.landCache.size>90)this.landCache.delete(this.landCache.keys().next().value);}
        c.drawImage(tile,tx*chunk,ty*chunk,chunk,chunk);
      }
      this.districtRoads(left,right,top,bottom);
      // Field vegetation and small stones are cheap seeded geometry (no sprite downloads).
      const cell=135;
      for(let gx=Math.floor(left/cell);gx<=Math.ceil(right/cell);gx++)for(let gy=Math.floor(top/cell);gy<=Math.ceil(bottom/cell);gy++){
        const seed=(Math.imul(gx,374761393)^Math.imul(gy,668265263))>>>0;
        const jitter=(seed%1000)/1000,x=gx*cell+20+(seed%87),y=gy*cell+19+((seed>>>9)%91);
        if(!['land','trail'].includes(Ilmpire.terrainAt(x,y).kind))continue;
        const biome=Ilmpire.biomeAt(x,y);
        if(biome==='Desert'){
          if(jitter<.56)this.ellipse(x,y,12+seed%15,3,'#e8c78b16');
          else this.line(x-6,y,x+9,y-3,'#705f4544',1.5);
        }else if(biome==='Frost'){
          if(jitter<.55)this.ellipse(x,y,11+seed%10,6,'#e8f7ef1c');
          else this.line(x-6,y+2,x+6,y-2,'#d6f5f134',1.5);
        }else if(biome==='Lava'){
          this.ellipse(x,y,5+seed%8,3,'#242e2b38');
          if(jitter>.82)this.line(x-3,y,x+7,y-2,'#e4a37c88',1);
        }else{
          if(jitter<.75){this.line(x-4,y+4,x-1,y-5,'#d8eec035',1.7);this.line(x-1,y+3,x+5,y-3,'#284f3041',1.5);}
          else this.ellipse(x,y,8,4,'#1b412a25');
        }
      }
      this.waterways(left,right,top,bottom);
      c.restore();
    }
    waterways(left,right,top,bottom){
      const I=Ilmpire,c=this.ctx,intersects=(x,y,rx,ry)=>x+rx>=left&&x-rx<=right&&y+ry>=top&&y-ry<=bottom;
      // Two softly differentiated banks make the water part of the ground, not a flat blue overlay.
      const river=(width,fill)=>{
        c.strokeStyle=fill;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.beginPath();
        let first=true;for(let y=top-170;y<=bottom+170;y+=26){const x=I.RIVER_X(y);if(first){c.moveTo(x,y);first=false;}else c.lineTo(x,y);}c.stroke();
      };
      if(right>800&&left<2170){
        river(370,'#2b544a94');river(338,'#9bcaa15e');river(324,'#326f85');river(180,'#286479');
      }
      // Each terrain body is rendered using exactly the geometry queried by terrainAt().
      for(const lake of I.WATER_LAKES){if(!intersects(lake.x,lake.y,lake.rx+40,lake.ry+40))continue;
        const fill=lake.kind==='ice'?'#aacdd4':lake.kind==='oasis'?'#327b8c':'#417b91';
        this.ellipse(lake.x,lake.y,lake.rx+19,lake.ry+19,'#b7d5ae7b');
        this.ellipse(lake.x,lake.y,lake.rx+8,lake.ry+8,'#2d5b699c');
        this.ellipse(lake.x,lake.y,lake.rx,lake.ry,fill,'#b6dcca',4);
        this.ellipse(lake.x+25,lake.y-16,lake.rx*.62,lake.ry*.55,
          lake.kind==='ice'?'#d9f8f251':'#2c5e7975');
        if(lake.kind==='ice'){
          this.line(lake.x-120,lake.y+20,lake.x+35,lake.y-35,'#eefaff7a',2.3);
          this.line(lake.x+8,lake.y-48,lake.x+86,lake.y-105,'#eefaff7a',1.4);
        }else{
          this.ellipse(lake.x-70,lake.y-36,27,6,null,'#b0e4e061',2);
          this.ellipse(lake.x+65,lake.y+53,38,5,null,'#b0e4e055',2);
        }
      }
      for(const sourceY of [-4800,-2400]){
        const center=sourceY-490,xMin=-6000,xMax=I.RIVER_X(center)+35;
        if(xMax<left||xMin>right||center-205>bottom||center+205<top)continue;
        for(const [thick,tint] of [[201,'#2c655064'],[166,'#98c4a37a'],[144,'#3b8297'],[76,'#286477']]){
          c.strokeStyle=tint;c.lineWidth=thick;c.lineCap='round';c.beginPath();
          let first=true;for(let x=xMin;x<=xMax;x+=22){const y=I.CREEK_Y({y:sourceY},x);if(first){c.moveTo(x,y);first=false;}else c.lineTo(x,y);}c.stroke();
        }
        for(let j=0;j<26;j++){
          const x=-5880+j*270,y=I.CREEK_Y({y:sourceY},x)+((j%2)?112:-112);
          if(!intersects(x,y,20,20))continue;
          for(let k=0;k<3;k++)this.line(x+k*5,y+6,x+k*6-4,y-14,'#285d3cad',2);
        }
      }
      for(const r of I.REGIONS){if(r.name!=='Lava'||!intersects(r.x+570,r.y+530,280,205))continue;
        this.ellipse(r.x+570,r.y+530,275,194,'#302b3066','#9f665a',5);
        this.ellipse(r.x+570,r.y+530,258,176,'#c05e42','#ffae6b',4);
        this.ellipse(r.x+570,r.y+530,192,108,'#f18e52aa');
        this.ellipse(r.x+500,r.y+481,42,12,'#ffd07875');
      }
      // Wooden bridges span whole rivers and are land for physics purposes.
      for(const bridge of I.WATER_BRIDGES){if(!intersects(bridge.x,bridge.y,210,210))continue;
        c.save();c.translate(bridge.x,bridge.y);
        if(bridge.axis==='y')c.rotate(Math.PI/2);
        this.roundRect(-202,-96,404,192,9,'#64472f','#e7c58c',7);
        this.roundRect(-196,-89,392,178,5,'#ad8253');
        for(let x=-186;x<199;x+=23)this.line(x,-88,x,88,'#6e553ca6',3);
        this.line(-195,-93,195,-93,'#e5bc76',9);
        this.line(-195,93,195,93,'#e5bc76',9);
        for(const d of [-160,-70,70,160]){this.ellipse(d,-87,4,4,'#e2be7a');this.ellipse(d,87,4,4,'#e2be7a');}
        c.restore();
      }
      // Small current ripples are purely decorative, anchored to world coordinates.
      for(let y=Math.floor(top/170)*170;y<bottom+170;y+=170){
        const x=I.RIVER_X(y)+35*Math.sin(y*.042);if(!intersects(x,y,28,20))continue;
        this.ellipse(x,y,26,7,null,'#c7e5dd57',2);
      }
    }
    worldLabel(text,x,y,fill='#243d32e8',color='#eff5df') {
      const c=this.ctx;c.save();c.font='800 9px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';
      const width=Math.ceil(c.measureText(text).width)+14;
      this.roundRect(x-width/2,y-8,width,16,4,fill,'#e7f2d035',1);
      c.fillStyle=color;c.fillText(text,x,y+.5);c.restore();
    }
    barracks(b) {
      if(!b)return;
      const c=this.ctx,q=this.world.barracksBounds(b);
      const {left:L,right:R,top:T,bottom:B,wall:t,doorTop:dt,doorBottom:db}=q;
      const innerW=b.w-2*t,innerH=b.h-2*t;
      c.save();c.lineJoin='round';
      // The roof is cut away so the interior is the same continuous world.
      this.roundRect(L+12,T+15,b.w,b.h,8,'#29402c55',null);
      this.roundRect(R-t-8,dt+1,t+95,db-dt-2,8,'#c9b88d','#a39068',2);
      this.roundRect(L+t,T+t,innerW,innerH,3,'#caa575','#8c7050',3);
      c.save();c.beginPath();c.rect(L+t,T+t,innerW,innerH);c.clip();
      // Long planks and staggered seams are floor markings, not obstacles.
      for(let x=L+t+58;x<R-t;x+=58)this.line(x,T+t,x,B-t,'#89694a58',2);
      for(let x=L+t;x<R-t;x+=58){
        const offset=((Math.round((x-L-t)/58)%2)*79);
        for(let y=T+t+offset+36;y<B-t;y+=158){
          this.line(x+3,y,x+55,y,'#8a694b49',1.3);
          this.ellipse(x+8,y+8,1.4,1.4,'#94755090');this.ellipse(x+50,y+8,1.4,1.4,'#94755090');
        }
      }
      // A large central floor insignia makes the hall readable while walking.
      this.ellipse(b.x,b.y,102,102,'#8ca99a99','#607c72aa',4);
      this.ellipse(b.x,b.y,78,78,null,'#d8e1c399',3);
      this.line(b.x-37,b.y,b.x+37,b.y,'#e3ead0aa',8);
      this.line(b.x,b.y-37,b.x,b.y+37,'#e3ead0aa',8);
      // Floor circles mark the first waiting positions; they do not block movement.
      for(let col=0;col<9;col++)this.ellipse(R-t-80-col*60,b.y-150,24,24,null,'#e8deb594',2);
      c.restore();
      // Cots are fixed, solid furniture; they use the same bounds as the model.
      for(const cot of this.world.barracksFurniture(b))this.cot(cot);
      // Walls use the exact same five rectangles as physical collision.
      for(const wall of this.world.barracksWalls(b)){
        this.roundRect(wall.x,wall.y,wall.w,wall.h,3,'#604b3b','#343d32',3);
        if(wall.w>wall.h)this.line(wall.x+6,wall.y+7,wall.x+wall.w-6,wall.y+7,'#d9b583',3);
        else this.line(wall.x+7,wall.y+6,wall.x+7,wall.y+wall.h-6,'#d9b583',3);
      }
      // Two solid jambs leave a genuinely open passage between them.
      this.roundRect(R-t-3,dt-8,t+6,15,4,'#d2b37b','#493d31',2);
      this.roundRect(R-t-3,db-7,t+6,15,4,'#d2b37b','#493d31',2);
      this.line(R+10,dt+22,R+10,db-22,'#f1dfb077',2);
      this.worldLabel(b.preview?'BARRACKS PREVIEW':b===this.world.barracks?'YOUR BARRACKS':`${String(b.ownerName||'PLAYER').toUpperCase().slice(0,14)} BARRACKS`,R-78,dt-25,'#263d32e8','#edf6da');
      this.worldLabel('TROOP QUARTERS',R-205,b.y-205,'#475c4be8','#f5f2de');
      c.restore();
    }
    construction(site){
      const c=this.ctx,q=this.world.barracksBounds(site);if(!q)return;
      c.save();c.fillStyle='#d7bc8175';c.fillRect(q.left,q.top,site.w,site.h);
      c.strokeStyle='#f5dcaa';c.lineWidth=7;c.setLineDash([22,13]);c.strokeRect(q.left+4,q.top+4,site.w-8,site.h-8);c.setLineDash([]);
      c.beginPath();c.rect(q.left,q.top,site.w,site.h);c.clip();
      for(let x=q.left-site.h;x<q.right;x+=100)this.line(x,q.bottom,x+site.h,q.top,'#8b785b55',5);
      c.restore();
      const who=site===this.world.construction?'YOUR BARRACKS':`${String(site.ownerName||'PLAYER').toUpperCase().slice(0,14)} BARRACKS`;
      this.worldLabel(`${who} · BUILDING ${Math.ceil(Math.max(0,site.remaining))}s`,q.right-130,site.y-90,'#4b4a30ed','#fff0c9');
    }
    placementPreview(){
      const placement=this.placement;if(!placement?.active||!placement.building)return;
      const c=this.ctx,b=placement.building,q=this.world.barracksBounds(b),valid=this.world.checkBarracksPlacement(placement.candidate).ok;
      c.save();c.globalAlpha=.5;this.barracks(b);c.restore();
      c.save();c.fillStyle=valid?'#b8f48a55':'#f178705f';c.fillRect(q.left,q.top,b.w,b.h);
      const z=this.view().scale;c.strokeStyle=valid?'#e1ffad':'#ffb9a8';c.lineWidth=3/z;c.setLineDash([9/z,6/z]);
      c.strokeRect(q.left,q.top,b.w,b.h);c.setLineDash([]);c.restore();
    }
    cot(cot) {
      const {x,y,w,h}=cot;
      this.roundRect(x+5,y+7,w,h,6,'#26392b44',null);
      this.roundRect(x,y,w,h,7,'#775740','#3c4035',3);
      this.roundRect(x+5,y+5,w-10,h-10,5,'#e6dbba','#ad9b79',1.5);
      this.roundRect(x+10,y+12,23,h-24,4,'#f1ead7','#c6b79a',1.5);
      this.roundRect(x+38,y+7,w-44,h-14,5,'#7c9d84','#516c59',2);
      this.line(x+44,y+15,x+w-12,y+15,'#b6c8a79c',2);
      this.line(x+44,y+h-15,x+w-12,y+h-15,'#516c5980',1.5);
    }
    node(n) {
      const c=this.ctx;c.save();c.translate(n.x,n.y);c.lineJoin='round';
      this.ellipse(5,11,n.radius*1.3,n.radius*.8,'#263b2938');
      if(n.amount<=0)c.globalAlpha=.42;
      if(n.flash>0)this.ellipse(0,0,n.radius+8,n.radius+8,null,'#d8c262',3);
      if(n.type==='wood') {
        const r=n.radius*.86;
        this.blob(0,0,r,8,'#19563e','#27342d',5,.3);
        this.blob(0,0,r*.81,8,'#297c4e',null,1,.3);
        this.blob(0,0,r*.62,7,'#53a45c',null,1,.2);
        this.blob(0,0,r*.43,6,'#80b86a',null,1,.4);
        this.ellipse(-8,-7,3,2.2,'#5b9f59');this.ellipse(9,5,3,2.2,'#5b9f59');
        this.ellipse(-3,10,2.5,1.8,'#63a55a');
      } else if(n.type==='stone') {
        const r=n.radius*.87;
        this.blob(0,0,r,6,'#617586','#2d3330',5,.15);
        this.blob(0,0,r*.83,6,'#8392a1',null,1,.2);
        this.ellipse(-10,-11,4,3,'#728495');this.ellipse(10,-4,3,4,'#728495');
        this.ellipse(-3,12,5,3,'#728495');this.ellipse(14,12,2,2,'#728495');
      } else if(n.type==='scrap') {
        this.roundRect(-29,-19,58,42,5,'#9b7555','#4d5040',4);
        this.polygon([[-29,-19],[-9,-30],[24,-26],[29,-19]],'#c49c70','#4d5040',3);
        this.line(-19,-10,16,-10,'#ddc599',3);this.line(-19,-3,9,-3,'#ddc599',3);
        this.ellipse(12,12,12,12,'#758d92','#465b5b',3);this.ellipse(12,12,4,4,'#c3d3c8','#465b5b',2);
        this.line(-18,10,-9,16,'#e0b07a',3);this.line(-14,6,-14,20,'#e0b07a',3);
      } else if(Ilmpire.RARE_RESOURCE_INFO[n.type]){
        const palette=Ilmpire.RARE_RESOURCE_INFO[n.type];
        this.ellipse(0,2,35,31,palette.color+'2a',palette.color+'9a',2);
        this.polygon([[0,-34],[19,-11],[23,14],[0,31],[-24,12],[-18,-12]],palette.color,'#e8f2dc',3);
        this.polygon([[0,-30],[0,26],[-18,10],[-14,-10]],'#ffffff48',null,1);
        this.ellipse(-5,-7,5,9,'#ffffff95');
      } else {
        this.polygon([[-28,15],[-27,-7],[-13,-29],[6,-32],[27,-19],[29,8],[13,25],[-11,27]],'#697f8b','#3a4e51',4);
        this.polygon([[-17,-13],[-8,-26],[3,-25],[12,-16],[2,-9]],'#b8ced1',null);
        this.polygon([[7,2],[16,-4],[22,2],[15,12],[5,12]],'#b7cfcc','#5d747d',1.5);
        this.line(-18,10,-9,16,'#9eb4b4',2);
      }
      c.restore();
      this.worldLabel(n.type.toUpperCase(),n.x,n.y-n.radius-22, n.amount>0?'#263d32e8':'#535d4be8', n.amount>0?'#eef5df':'#d0d8c6');
    }
    soldier(u,owned=true) {
      const c=this.ctx,selected=owned&&this.world.selected.has(u.id),variant=u.variant||'standard';
      const tint={standard:'#628b89',scout:'#d1ac69',shield:'#7888a1',aqua:'#4bb9cc',lava:'#c47759',sun:'#e5c16c',frost:'#a3cadd',archer:'#8bb178',firearcher:'#e59164',frostarcher:'#a6d5e9'}[variant]||'#628b89';
      c.save();c.translate(u.x,u.y+(u.walking?Math.sin(u.walk*10)*1:0));
      this.ellipse(3,8,29,24,'#2035273b');
      if(selected){this.ellipse(0,3,33,30,null,'#f6e6a2',3);this.ellipse(0,3,36,33,null,'#50663c7a',1);}
      c.rotate(u.angle);const swing=u.walking?Math.sin(u.walk*10)*1.5:0;
      this.ellipse(17,-18+swing,9.5,9.5,'#efc185','#2c3932',3.3);
      this.ellipse(17,18-swing,9.5,9.5,'#efc185','#2c3932',3.3);
      this.ellipse(0,0,25,25,owned?tint:'#9b7974','#2c3932',3.8);
      this.ellipse(-5,-9,18,12,'#93ad9e');
      this.polygon([[-21,-2],[-13,-7],[6,-7],[20,-2],[17,8],[-19,8]],'#486b6d',null);
      this.line(-13,1,14,1,'#b1c7b2',2);
      c.restore();
      if(selected){c.save();c.fillStyle='#fcf3cf';c.font='bold 9px system-ui';c.textAlign='center';c.fillText((Ilmpire.TROOP_TYPES[variant]?.label||'SOLDIER').toUpperCase(),u.x,u.y-42);c.restore();}
    }
    heldWeapon(type,active=false){
      const c=this.ctx;
      const which=['sword','bow','hammer','sniper','rocket','grenade'].includes(type)?type:'hammer';
      c.save();c.translate(30,-11);
      // Recoil/slash is visible for both local and remote Heroes.
      // The full arm/weapon rig animates in hero(), so the hands stay attached.
      const rod=(x,y,x2,y2,color,width)=>this.line(x,y,x2,y2,color,width);
      if(which==='sword'){
        this.polygon([[6,-5],[65,-9],[91,0],[65,8],[6,6]],'#c7d8df','#314753',2.5);
        this.polygon([[15,-3],[65,-6],[82,0],[20,0]],'#f4fafc');
        rod(-2,-15,-2,15,'#e6bc75',7);rod(-23,0,5,0,'#4e3d35',8);
        this.ellipse(-23,0,5,5,'#e6bc75','#694d37',2);
      }else if(which==='hammer'){
        rod(-13,0,63,0,'#604531',10);rod(-9,-3,64,-3,'#c69a61',3);
        this.roundRect(42,-27,24,54,6,'#7e9ba5','#263a45',4);
        this.roundRect(45,-20,18,40,3,'#bac8ca');
        this.line(47,-17,60,-17,'#e9f6f3',3);
      }else if(which==='bow'){
        c.beginPath();c.moveTo(22,-29);c.quadraticCurveTo(71,-12,71,0);c.quadraticCurveTo(71,14,22,31);
        c.strokeStyle='#9b6e42';c.lineWidth=7;c.stroke();
        rod(22,-29,22,31,'#f1e4cc',2);
        rod(3,0,91,0,'#5d6b52',4);this.polygon([[92,0],[79,-6],[80,6]],'#dfe6cd','#49624b',1);
        for(const x of [13,35])this.polygon([[x,-1],[x-8,-5],[x-8,5]],'#bdcfbb');
      }else if(which==='sniper'){
        this.roundRect(-10,-10,72,20,5,'#344c54','#172b30',3);
        rod(51,0,105,0,'#202e33',10);rod(60,-3,105,-3,'#819ba0',3);
        this.roundRect(10,-17,37,9,4,'#8aa1a2','#253c42',2);
        this.ellipse(25,-14,6,4,'#bfd6d7','#3d5963',2);
        this.polygon([[-14,-7],[2,-8],[9,12],[-7,13]],'#8d6d51','#3b4d4c',2);
        this.line(65,-8,65,9,'#a7bbb8',3);
      }else if(which==='rocket'){
        this.roundRect(-13,-16,89,32,12,'#728b70','#2d4336',4);
        this.roundRect(2,-12,60,24,7,'#9aa28a');
        for(let i=0;i<3;i++)this.line(17+i*10,-11,7+i*10,11,'#dabc63',4);
        this.ellipse(75,0,11,15,'#203c3c','#b7b9a2',3);
        this.ellipse(75,0,6,9,'#141f24');
        rod(-12,4,-24,18,'#4a4f40',8);
      }else{
        this.ellipse(25,0,20,20,'#657e59','#2d443b',4);
        this.ellipse(18,-6,9,8,'#a0b48a');
        this.roundRect(22,-25,9,9,2,'#c6bca1','#3f5344',2);
        this.ellipse(34,-24,5,5,null,'#f5e3a9',2);
        rod(10,-8,33,12,'#3c5b46',3);
      }
      // Grip contact is rendered by the Hero's existing front hand — never create a third hand here.
      c.restore();
    }
    hero(p,remoteName='') {
      const c=this.ctx,bob=p.walking?Math.sin(p.walk*11)*1.3:0;
      const active=p.punchRemaining>0;
      const sway=p.walking?Math.sin(p.walk*10)*2:0;
      c.save();c.translate(p.x,p.y+bob);
      this.ellipse(4,9,35,29,'rgba(26,48,27,.23)');
      c.rotate(p.angle||0);c.lineJoin='round';c.lineCap='round';
      // Arms pivot WITH the weapon, not as a separate extra grip. From above,
      // the two forearms meet the middle of the shaft and stay in contact.
      this.ellipse(0,0,30,30,remoteName?'#c9a3b1':'#f5c785','#2c3932',4.2);
      this.ellipse(-8,-8,12,12,'#ffdfaf50');
      const kind=p.weapon||'hammer',melee=kind==='sword'||kind==='hammer';
      const phase=active?Math.max(0,Math.min(1,1-p.punchRemaining/CONFIG.punchSeconds)):0;
      // The damaging frame occurs at punchHitDelay: the weapon is then aimed
      // exactly along punchAngle, matching the physics hitbox rather than
      // a visually offset blade that appears to hit through empty space.
      const strikePhase=CONFIG.punchHitDelay/CONFIG.punchSeconds;
      const swing=active?(melee?.95*Math.sin(Math.PI*(phase-strikePhase))*Math.sin(Math.PI*phase):.18*Math.sin(phase*Math.PI)):0;
      c.save();c.translate(4,0);c.rotate(swing);c.translate(-4,0);
      // No arms or forearms are drawn: two circular hands grip the middle
      // of the weapon shaft, and the whole rig rotates during attacks.
      this.heldWeapon(kind,active);
      const grips=kind==='sword'?[11,29]:kind==='hammer'?[28,48]:
        kind==='bow'?[37,53]:kind==='sniper'?[41,58]:
        kind==='rocket'?[37,59]:[24,44];
      this.ellipse(grips[0],-11,9,9,'#efbc86','#503d34',2.3);
      this.ellipse(grips[1],-11,9,9,'#efbc86','#503d34',2.3);
      c.restore();
      c.restore();
      if(remoteName)this.worldLabel(String(remoteName).slice(0,18),p.x,p.y-54,'#493b49e8','#fff2f2');
    }
    territoryMarkers(v,halfW,halfH){
      const c=this.ctx,w=this.world;
      for(const r of Ilmpire.REGIONS){
        if(Math.abs(r.x-v.x)>halfW+140||Math.abs(r.y-v.y)>halfH+140)continue;
        const t=w.territories?.[r.index],mine=t?.ownerId===(w.ownerId||'offline-hero');
        c.save();c.globalAlpha=.85;
        this.ellipse(r.x,r.y,104,104,t?.ownerId?'#dfcb7450':'#e7f3bf19',
          t?.ownerId?(mine?'#c2f69b':'#f8cfa4'):'#edf7c588',5);
        this.polygon([[r.x,r.y-46],[r.x+29,r.y],[r.x,r.y+46],[r.x-29,r.y]],
          t?.ownerId?(mine?'#bce58a':'#e0ac88'):'#f3edba','#3a5447',4);
        c.restore();
        this.worldLabel(t?.ownerId?(mine?'YOUR TERRITORY':String(t.name||'CLAIMED').toUpperCase().slice(0,15)):'UNCLAIMED · HOLD 5s',r.x,r.y+91,'#1c382dc9','#f1f5db');
      }
    }
    routes() {
      const c=this.ctx;
      for(const u of this.world.selectedUnits()) {
        if(u.order!=='move'||!u.path.length) continue;
        c.save();c.setLineDash([5,6]);c.lineWidth=2;c.strokeStyle='#f9edbbc0';c.beginPath();c.moveTo(u.x,u.y);
        for(const p of u.path)c.lineTo(p.x,p.y);c.stroke();c.setLineDash([]);
        const t=u.path[u.path.length-1];this.ellipse(t.x,t.y,8,8,'#fcf4c075','#fdf3c9',2);
        this.line(t.x-11,t.y,t.x+11,t.y,'#fdf3c9',1.3);this.line(t.x,t.y-11,t.x,t.y+11,'#fdf3c9',1.3);c.restore();
      }
    }
    effects() {
      const c=this.ctx;
      for(const e of this.world.effects) {
        const alpha=clamp(e.life/e.maxLife,0,1);
        if(e.dust){this.ellipse(e.x,e.y,5,3,`rgba(225,225,185,${alpha*.38})`);continue;}
        c.save();c.globalAlpha=alpha;c.font='800 12px system-ui,sans-serif';c.textAlign='center';c.lineWidth=3;c.strokeStyle='#304936';c.strokeText(e.text,e.x,e.y-(1-alpha)*28);
        c.fillStyle='#f6f2d1';c.fillText(e.text,e.x,e.y-(1-alpha)*28);c.restore();
      }
    }
    draw() {
      const c=this.ctx,p=this.world.hero,v=this.view(),halfW=this.width/(2*v.scale),halfH=this.height/(2*v.scale);
      c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,this.width,this.height);this.ground();
      c.save();c.translate(this.width/2,this.height/2);c.scale(v.scale,v.scale);c.translate(-v.x,-v.y);
      for(const b of this.world.allBarracks()) {
        const q=this.world.barracksBounds(b);
        if(q.right>=v.x-halfW-30&&q.left<=v.x+halfW+30&&q.bottom>=v.y-halfH-30&&q.top<=v.y+halfH+30)this.barracks(b);
      }
      for(const site of this.world.allConstructions()){
        const q=this.world.barracksBounds(site);
        if(q.right>=v.x-halfW-30&&q.left<=v.x+halfW+30&&q.bottom>=v.y-halfH-30&&q.top<=v.y+halfH+30)this.construction(site);
      }
      this.placementPreview();this.routes();
      this.territoryMarkers(v,halfW,halfH);
      // The compact world has biome-aligned nodes; do not render offscreen groves every frame.
      const items=[...this.world.nodes.filter(n=>
          n.x>=v.x-halfW-95&&n.x<=v.x+halfW+95&&
          n.y>=v.y-halfH-95&&n.y<=v.y+halfH+95
        ).map(n=>({y:n.y,fn:()=>this.node(n)})),
        ...this.world.soldiers.map(u=>({y:u.y,fn:()=>this.soldier(u)})),{y:p.y,fn:()=>this.hero(p)}];
      for(const other of this.world.remotePlayers||[]) {
        if(other.hero)items.push({y:other.hero.y,fn:()=>this.hero(other.hero,`${other.name||'PLAYER'}${other.kind==='ai'?' [AI]':''}`)});
        for(const u of other.soldiers||[])items.push({y:u.y,fn:()=>this.soldier(u,false)});
      }
      items.sort((a,b)=>a.y-b.y);for(const item of items)item.fn();
      this.effects();c.restore();
    }
  }
  Ilmpire.Renderer=Renderer;
})(globalThis);


