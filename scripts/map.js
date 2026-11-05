/* ===== map.js ===== */
/* The map is a view of the same continuous world; choosing a point issues an
   ordinary troop move order and never moves or teleports the Hero. */
(function(root){
 'use strict';
 class WorldMap {
  constructor(canvas,world){this.canvas=canvas;this.world=world;this.ctx=canvas.getContext('2d');this.onDestination=()=>{};
   this.transform=null;this.lastTarget=null;
   canvas.addEventListener('pointerdown',event=>{
     event.preventDefault();if(!this.transform)return;
     const b=canvas.getBoundingClientRect(),t=this.transform;
     const point={x:(event.clientX-b.left-t.ox)/t.scale+t.minX,y:(event.clientY-b.top-t.oy)/t.scale+t.minY};
     const result=this.onDestination(point);
     if(result&&result.ok)this.lastTarget=point;
   });
  }
  bounds(){
    const w=this.world,p=w.hero,points=[{x:p.x,y:p.y}];
    for(const n of w.nodes)points.push({x:n.x,y:n.y});
    for(const b of [...w.allBarracks(),...w.allConstructions()])points.push({x:b.x-b.w/2,y:b.y-b.h/2},{x:b.x+b.w/2,y:b.y+b.h/2});
    for(const u of w.soldiers)points.push({x:u.x,y:u.y});
    for(const player of w.remotePlayers||[]){if(player.hero)points.push(player.hero);for(const u of player.soldiers||[])points.push(u);}
    if(this.lastTarget)points.push(this.lastTarget);
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y),margin=250;
    return {minX:Math.min(...xs)-margin,maxX:Math.max(...xs)+margin,minY:Math.min(...ys)-margin,maxY:Math.max(...ys)+margin};
  }
  draw(){
    const c=this.ctx,box=this.canvas.getBoundingClientRect(),w=Math.max(1,box.width),h=Math.max(1,box.height),dpr=Math.min(window.devicePixelRatio||1,2);
    const cw=Math.round(w*dpr),ch=Math.round(h*dpr);if(this.canvas.width!==cw||this.canvas.height!==ch){this.canvas.width=cw;this.canvas.height=ch;}
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);c.fillStyle='#71964a';c.fillRect(0,0,w,h);
    const b=this.bounds(),scale=Math.min((w-30)/(b.maxX-b.minX),(h-30)/(b.maxY-b.minY));
    const ox=(w-(b.maxX-b.minX)*scale)/2,oy=(h-(b.maxY-b.minY)*scale)/2;
    this.transform={minX:b.minX,minY:b.minY,scale,ox,oy};
    const X=x=>ox+(x-b.minX)*scale,Y=y=>oy+(y-b.minY)*scale;
    // Strategic map uses the SAME organic biome field as the game camera.
    if(!this.landBackdrop){
      const tex=document.createElement('canvas'),n=340;tex.width=n;tex.height=n;
      const q=tex.getContext('2d'),img=q.createImageData(n,n);
      for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){
        const color=root.Ilmpire.landscapeWeights(-12000+(ix+.5)*24000/n,-12000+(iy+.5)*24000/n);
        const base=[[72,121,76],[133,79,70],[172,143,96],[119,153,162],[120,153,102]],pos=(iy*n+ix)*4;
        for(let channel=0;channel<3;channel++)img.data[pos+channel]=Math.round(color.reduce((sum,amount,i)=>sum+base[i][channel]*amount,0));
        img.data[pos+3]=255;
      }
      q.putImageData(img,0,0);this.landBackdrop=tex;
    }
    c.drawImage(this.landBackdrop,X(-12000),Y(-12000),24000*scale,24000*scale);
    // Mapped trails link adjacent districts and bend with the landscape.
    c.save();c.lineCap='round';c.lineJoin='round';
    for(const road of root.Ilmpire.DISTRICT_ROADS){
      c.beginPath();for(let j=0;j<=28;j++){
        const p=root.Ilmpire.roadPoint(road,j/28);
        if(j===0)c.moveTo(X(p.x),Y(p.y));else c.lineTo(X(p.x),Y(p.y));
      }
      c.strokeStyle='#3d403273';c.lineWidth=Math.max(1.2,135*scale);c.stroke();
      c.strokeStyle='#ead7aa';c.lineWidth=Math.max(1.1,80*scale);c.stroke();
    }
    c.restore();
    // Strategic water overlay mirrors the gameplay terrain coordinates.
    c.save();c.lineCap='round';c.lineJoin='round';
    c.strokeStyle='#3a7588';c.lineWidth=Math.max(2,328*scale);c.beginPath();
    for(let y=b.minY;y<=b.maxY+100;y+=70){const x=root.Ilmpire.RIVER_X(y);if(y===b.minY)c.moveTo(X(x),Y(y));else c.lineTo(X(x),Y(y));}c.stroke();
    for(const lake of root.Ilmpire.WATER_LAKES){
      c.fillStyle=lake.kind==='ice'?'#b9dce0':'#44879a';c.beginPath();c.ellipse(X(lake.x),Y(lake.y),lake.rx*scale,lake.ry*scale,0,0,2*Math.PI);c.fill();
    }
    for(const sourceY of [-4800,-2400]){
      c.strokeStyle='#5795a7';c.lineWidth=Math.max(1,144*scale);c.beginPath();
      let first=true;for(let x=-6000;x<=root.Ilmpire.RIVER_X(sourceY-490)+35;x+=45){
        const y=root.Ilmpire.CREEK_Y({y:sourceY},x);
        if(first){c.moveTo(X(x),Y(y));first=false;}else c.lineTo(X(x),Y(y));
      }c.stroke();
    }
    for(const bridge of root.Ilmpire.WATER_BRIDGES){const rx=bridge.axis==='x'?200:95,ry=bridge.axis==='y'?200:95;c.fillStyle='#dfc187';c.fillRect(X(bridge.x)-Math.max(1,rx*scale),Y(bridge.y)-Math.max(1,ry*scale),Math.max(2,2*rx*scale),Math.max(2,2*ry*scale));}
    c.restore();
    // Subtle district administration borders, not biome borders.
    c.save();c.setLineDash([4,6]);c.strokeStyle='#e0e6ce38';c.lineWidth=.8;
    for(let k=-6000;k<=6000;k+=2400){const edge=k+1200;
      c.beginPath();c.moveTo(X(edge),Y(-6000));c.lineTo(X(edge),Y(6000));c.stroke();
      c.beginPath();c.moveTo(X(-6000),Y(edge));c.lineTo(X(6000),Y(edge));c.stroke();
    }c.restore();
    for(const r of root.Ilmpire.REGIONS){
      const claim=this.world.territories?.[r.index];
      c.fillStyle=claim?.ownerId?(claim.ownerId===(this.world.ownerId||'offline-hero')?'#c3f49f':'#f2b48e'):'#f8f4d6';
      c.beginPath();c.moveTo(X(r.x),Y(r.y)-6);c.lineTo(X(r.x)+6,Y(r.y));c.lineTo(X(r.x),Y(r.y)+6);c.lineTo(X(r.x)-6,Y(r.y));c.closePath();c.fill();
    }
    for(const hall of this.world.allBarracks()){
      const q=this.world.barracksBounds(hall),own=hall===this.world.barracks;
      c.fillStyle=own?'#cfaa76':'#be9b90';c.strokeStyle=own?'#4b573d':'#684d4f';c.lineWidth=2;
      c.fillRect(X(q.left),Y(q.top),(q.right-q.left)*scale,(q.bottom-q.top)*scale);
      c.strokeRect(X(q.left),Y(q.top),(q.right-q.left)*scale,(q.bottom-q.top)*scale);
      c.fillStyle='#f5e9c6';c.fillRect(X(q.right)-2,Y(q.doorTop),4,Math.max(3,(q.doorBottom-q.doorTop)*scale));
      c.font='bold 10px system-ui';c.textAlign='center';c.fillStyle='#334a36';
      const label=own?'YOUR BARRACKS':`${String(hall.ownerName||'PLAYER').toUpperCase().slice(0,12)} BARRACKS`;
      c.fillText(label,X(hall.x),Y(hall.y),Math.max(20,(q.right-q.left)*scale-8));
    }
    for(const site of this.world.allConstructions()){
      const q=this.world.barracksBounds(site);c.save();c.fillStyle='#d2bf7a88';c.strokeStyle='#f7dda0';c.lineWidth=2;c.setLineDash([6,4]);
      c.fillRect(X(q.left),Y(q.top),(q.right-q.left)*scale,(q.bottom-q.top)*scale);
      c.strokeRect(X(q.left),Y(q.top),(q.right-q.left)*scale,(q.bottom-q.top)*scale);c.setLineDash([]);
      c.fillStyle='#37462f';c.font='bold 10px system-ui';c.textAlign='center';c.fillText('CONSTRUCTION',X(site.x),Y(site.y));c.restore();
    }
    const colors={wood:'#398450',stone:'#667b78',scrap:'#986a4c',metal:'#657c91',aquite:'#58d7f5',lavite:'#ff775e',solargold:'#f7c965',cryo:'#b6dbff',herbs:'#7fee9b',quartz:'#e4c5fd',obsidian:'#b98eb3',relic:'#ffe099'};
    for(const n of this.world.nodes){c.fillStyle=n.amount>0?colors[n.type]:'#798c70';c.beginPath();c.arc(X(n.x),Y(n.y),4,0,Math.PI*2);c.fill();}
    for(const other of this.world.remotePlayers||[]){
      c.fillStyle='#e5a5b0';for(const u of other.soldiers||[]){c.beginPath();c.arc(X(u.x),Y(u.y),3,0,Math.PI*2);c.fill();}
      if(other.hero){c.beginPath();c.arc(X(other.hero.x),Y(other.hero.y),6,0,Math.PI*2);c.fill();c.fillStyle='#3d2633';c.font='bold 10px system-ui';c.textAlign='center';c.fillText(`${String(other.name||'PLAYER').slice(0,14)}${other.kind==='ai'?' [AI]':''}`,X(other.hero.x),Y(other.hero.y)-10);}
    }
    for(const u of this.world.soldiers){c.fillStyle=this.world.selected.has(u.id)?'#fff6c7':'#77b8a4';c.beginPath();c.arc(X(u.x),Y(u.y),this.world.selected.has(u.id)?5:3.5,0,Math.PI*2);c.fill();}
    c.fillStyle='#ffe89d';c.strokeStyle='#344b37';c.lineWidth=2;c.beginPath();c.arc(X(this.world.hero.x),Y(this.world.hero.y),7,0,Math.PI*2);c.fill();c.stroke();
    if(this.lastTarget){c.strokeStyle='#fff7d4';c.lineWidth=2;c.beginPath();c.arc(X(this.lastTarget.x),Y(this.lastTarget.y),6,0,Math.PI*2);c.stroke();c.beginPath();c.moveTo(X(this.lastTarget.x)-9,Y(this.lastTarget.y));c.lineTo(X(this.lastTarget.x)+9,Y(this.lastTarget.y));c.moveTo(X(this.lastTarget.x),Y(this.lastTarget.y)-9);c.lineTo(X(this.lastTarget.x),Y(this.lastTarget.y)+9);c.stroke();}
  }
 }
 root.Ilmpire.WorldMap=WorldMap;
})(globalThis);


