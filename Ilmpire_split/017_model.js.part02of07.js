      // Field vegetation and small stones are cheap seeded geometry (no sprite downloads).
      const cell=135;
      for(let gx=Math.floor(left/cell);gx<=Math.ceil(right/cell);gx++)for(let gy=Math.floor(top/cell);gy<=Math.ceil(bottom/cell);gy++){
        const seed=(Math.imul(gx,374761393)^Math.imul(gy,668265263))>>>0;
        const jitter=(seed%1000)/1000,x=gx*cell+20+(seed%87),y=gy*cell+19+((seed>>>9)%91);
        if(Ilmpire.terrainAt(x,y).kind!=='land')continue;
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


/* ===== input.js ===== */
/* Translate desktop and touch input to the same simulation commands. */
(function(root){
 'use strict';
 class Controls {
  constructor(canvas,renderer,world){
    this.canvas=canvas;this.renderer=renderer;this.world=world;this.keys=new Set();
    this.joystick=document.getElementById('joystick');this.stick=document.getElementById('stick');this.punchButton=document.getElementById('punch');
    this.jx=0;this.jy=0;this.joyPointer=null;this.fieldPointer=null;this.punchPointer=null;
    this.mousePunch=false;this.touchPunch=false;this.aimMode='movement';this.aimAngle=world.hero.angle||0;this.lastAimPointer=null;this.orderMode=false;
    this.onChange=()=>{};this.onPunch=()=>{};this.onMove=point=>this.world.issueMove(point);
    this.onShortcut=()=>false;this.canAct=()=>true;this.bind();
  }
  snapshot(){
    // Recast the pointer every frame: the ground position under a stationary
    // cursor changes when the camera tracks the moving hero.
    if(this.aimMode==='mouse'&&this.lastAimPointer&&this.canAct()){
      this.aim(this.lastAimPointer);
    }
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
    if(event.pointerType==='mouse')this.lastAimPointer={clientX:event.clientX,clientY:event.clientY,pointerType:'mouse'};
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


/* ===== map.js ===== */
/* The map is a view of the same continuous world; choosing a point issues an
   ordinary troop move order and never moves or teleports the Hero. */
(function(root){
 'use strict';
 class WorldMap {
  constructor(canvas,world){
    this.canvas=canvas;this.world=world;this.ctx=canvas.getContext('2d');this.onDestination=()=>{};
    this.transform=null;this.lastTarget=null;this.zoom=1;this.panX=0;this.panY=0;
    this._pointers=new Map();this._gesture=null;this._lastMapPaint=0;this._mapDirty=true;
    const redraw=()=>{this._mapDirty=true;this.draw(true);};
    const local=e=>{const b=canvas.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top};};
    canvas.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse'&&e.button!==0)return;
      e.preventDefault();
      const q=local(e);this._pointers.set(e.pointerId,q);
      try{canvas.setPointerCapture(e.pointerId);}catch{}
      if(this._pointers.size===1){this._gesture={id:e.pointerId,sx:q.x,sy:q.y,panX:this.panX,panY:this.panY,dragged:false};}
      else if(this._pointers.size>=2){const [a,b]=[...this._pointers.values()].slice(0,2);this._gesture={pinch:true,dist:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),midX:(a.x+b.x)/2,midY:(a.y+b.y)/2,dragged:true};}
    });
    canvas.addEventListener('pointermove',e=>{
      if(!this._pointers.has(e.pointerId)||!this.transform)return;
      const q=local(e);this._pointers.set(e.pointerId,q);const g=this._gesture;
      if(this._pointers.size>=2){
        const [a,b]=[...this._pointers.values()].slice(0,2);
        const d=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
        if(!g?.pinch){this._gesture={pinch:true,dist:d,midX:mx,midY:my,dragged:true};return;}
        this.panX-=(mx-g.midX)/(this.transform.scale||1);this.panY-=(my-g.midY)/(this.transform.scale||1);
        this.zoomAt(canvas.getBoundingClientRect().left+mx,canvas.getBoundingClientRect().top+my,d/g.dist);
        this._gesture={pinch:true,dist:d,midX:mx,midY:my,dragged:true};
        redraw();return;
      }
      if(!g||g.pinch)return;
      const dx=q.x-g.sx,dy=q.y-g.sy;
      if(Math.hypot(dx,dy)>6)g.dragged=true;
      if(g.dragged){this.panX=g.panX-dx/this.transform.scale;this.panY=g.panY-dy/this.transform.scale;redraw();}
    });
    const finish=e=>{
      if(!this._pointers.has(e.pointerId))return;
      const g=this._gesture,q=local(e),tap=this._pointers.size===1&&g&&!g.pinch&&!g.dragged&&Math.hypot(q.x-g.sx,q.y-g.sy)<8;
      this._pointers.delete(e.pointerId);
      try{canvas.releasePointerCapture(e.pointerId);}catch{}
      if(!this._pointers.size){this._gesture=null;
        if(tap&&this.transform){const point=this.screenToMap(e.clientX,e.clientY),result=this.onDestination(point);if(result?.ok){this.lastTarget=point;redraw();}}
      }else if(this._pointers.size===1){const [id,p]=this._pointers.entries().next().value;this._gesture={id,sx:p.x,sy:p.y,panX:this.panX,panY:this.panY,dragged:true};}
    };
    canvas.addEventListener('pointerup',finish);canvas.addEventListener('pointercancel',finish);
    canvas.addEventListener('wheel',e=>{if(!this.transform)return;e.preventDefault();this.zoomAt(e.clientX,e.clientY,Math.exp(-Math.max(-400,Math.min(400,e.deltaY))*.0015));},{passive:false});
    canvas.addEventListener('dblclick',e=>{e.preventDefault();this.zoomAt(e.clientX,e.clientY,1.7);});
    canvas.addEventListener('keydown',e=>{
      const b=canvas.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2;
      if(e.key==='+'||e.key==='='){this.zoomAt(cx,cy,1.35);e.preventDefault();}
      else if(e.key==='-'){this.zoomAt(cx,cy,1/1.35);e.preventDefault();}
      else if(e.key==='Home'||e.key==='0'){this.centerOn(this.world.hero.x,this.world.hero.y,true);e.preventDefault();}
      else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){const delta=340/Math.max(1,this.zoom);this.panX+=(e.key==='ArrowRight'?delta:e.key==='ArrowLeft'?-delta:0);this.panY+=(e.key==='ArrowDown'?delta:e.key==='ArrowUp'?-delta:0);redraw();e.preventDefault();}
    });
  }
  screenToMap(clientX,clientY){const b=this.canvas.getBoundingClientRect(),t=this.transform;return{x:(clientX-b.left-t.ox)/t.scale+t.minX,y:(clientY-b.top-t.oy)/t.scale+t.minY};}
  zoomAt(clientX,clientY,factor){
    const t=this.transform;if(!t)return;
    const next=Math.max(1,Math.min(28,this.zoom*Math.max(.1,Math.min(10,factor))));
    if(Math.abs(next-this.zoom)<.00001)return;
    const b=this.canvas.getBoundingClientRect(),at=this.screenToMap(clientX,clientY);
    const newScale=t.baseScale*next;
    this.panX=at.x-(clientX-b.left-b.width/2)/newScale-t.baseCenterX;
    this.panY=at.y-(clientY-b.top-b.height/2)/newScale-t.baseCenterY;
    this.zoom=next;this._mapDirty=true;this.draw(true);
  }
  centerOn(x,y,fit=false){
    if(fit){this.zoom=1;this.panX=0;this.panY=0;}
    else{const edge=root.Ilmpire.CONFIG.worldLimit;this.panX=x;this.panY=y;}
    this._mapDirty=true;this.draw(true);
  }
  bounds(){const edge=root.Ilmpire.CONFIG.worldLimit+250;return {minX:-edge,maxX:edge,minY:-edge,maxY:edge};}
  draw(force=false){
    if(this.canvas.closest('.overlay')?.hidden)return;
    const now=performance.now();if(!force&&!this._mapDirty&&now-this._lastMapPaint<145)return;this._lastMapPaint=now;this._mapDirty=false;
    const c=this.ctx,box=this.canvas.getBoundingClientRect(),w=Math.max(1,box.width),h=Math.max(1,box.height),dpr=Math.min(window.devicePixelRatio||1,1.5);
    const cw=Math.round(w*dpr),ch=Math.round(h*dpr);if(this.canvas.width!==cw||this.canvas.height!==ch){this.canvas.width=cw;this.canvas.height=ch;}
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);c.fillStyle='#71964a';c.fillRect(0,0,w,h);
    const b=this.bounds(),baseScale=Math.min((w-30)/(b.maxX-b.minX),(h-30)/(b.maxY-b.minY));
    const baseCenterX=(b.minX+b.maxX)/2,baseCenterY=(b.minY+b.maxY)/2;
    const scale=baseScale*this.zoom,ox=w/2-(baseCenterX+this.panX-b.minX)*scale,oy=h/2-(baseCenterY+this.panY-b.minY)*scale;
    this.transform={minX:b.minX,minY:b.minY,scale,ox,oy,baseScale,baseCenterX,baseCenterY,zoom:this.zoom,width:w,height:h};
    const X=x=>ox+(x-b.minX)*scale,Y=y=>oy+(y-b.minY)*scale;
    // Strategic map uses the SAME organic biome field as the game camera.
    if(!this.landBackdrop){
      const tex=document.createElement('canvas'),n=340;tex.width=n;tex.height=n;
      const q=tex.getContext('2d'),img=q.createImageData(n,n);
      for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){
        const edge=root.Ilmpire.CONFIG.worldLimit;
        const color=root.Ilmpire.landscapeWeights(-edge+(ix+.5)*edge*2/n,-edge+(iy+.5)*edge*2/n);
        const base=[[72,121,76],[133,79,70],[172,143,96],[119,153,162],[120,153,102]],pos=(iy*n+ix)*4;
        for(let channel=0;channel<3;channel++)img.data[pos+channel]=Math.round(color.reduce((sum,amount,i)=>sum+base[i][channel]*amount,0));
        img.data[pos+3]=255;
      }
      q.putImageData(img,0,0);this.landBackdrop=tex;
    }
    {const edge=root.Ilmpire.CONFIG.worldLimit;c.drawImage(this.landBackdrop,X(-edge),Y(-edge),2*edge*scale,2*edge*scale);}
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
    for(let k=-16800;k<=16800;k+=2400){const edge=k+1200;
      c.beginPath();c.moveTo(X(edge),Y(-18000));c.lineTo(X(edge),Y(18000));c.stroke();
      c.beginPath();c.moveTo(X(-18000),Y(edge));c.lineTo(X(18000),Y(edge));c.stroke();
    }c.restore();
    for(const r of root.Ilmpire.REGIONS){
      if(this.layers?.objectives===false)continue;const sx=X(r.x),sy=Y(r.y);if(sx<-12||sy<-12||sx>w+12||sy>h+12)continue;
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
    if(this.layers?.resources!==false&&this.zoom>=3.5)for(const n of this.world.nodes){if(n.hiddenByBuilding)continue;const sx=X(n.x),sy=Y(n.y);if(sx<-7||sy<-7||sx>w+7||sy>h+7)continue;c.fillStyle=n.amount>0?colors[n.type]:'#798c70';c.beginPath();c.arc(sx,sy,this.zoom>=9?4:2.5,0,Math.PI*2);c.fill();}
    if(this.layers?.players!==false)for(const other of this.world.remotePlayers||[]){
      c.fillStyle='#e5a5b0';for(const u of other.soldiers||[]){c.beginPath();c.arc(X(u.x),Y(u.y),3,0,Math.PI*2);c.fill();}
      if(other.hero){c.beginPath();c.arc(X(other.hero.x),Y(other.hero.y),6,0,Math.PI*2);c.fill();c.fillStyle='#3d2633';c.font='bold 10px system-ui';c.textAlign='center';c.fillText(`${String(other.name||'PLAYER').slice(0,14)}${other.kind==='ai'?' [AI]':''}`,X(other.hero.x),Y(other.hero.y)-10);}
    }
    if(this.layers?.players!==false)for(const u of this.world.soldiers){c.fillStyle=this.world.selected.has(u.id)?'#fff6c7':'#77b8a4';c.beginPath();c.arc(X(u.x),Y(u.y),this.world.selected.has(u.id)?5:3.5,0,Math.PI*2);c.fill();}
    c.fillStyle='#ffe89d';c.strokeStyle='#344b37';c.lineWidth=2;c.beginPath();c.arc(X(this.world.hero.x),Y(this.world.hero.y),7,0,Math.PI*2);c.fill();c.stroke();
    if(this.lastTarget){c.strokeStyle='#fff7d4';c.lineWidth=2;c.beginPath();c.arc(X(this.lastTarget.x),Y(this.lastTarget.y),6,0,Math.PI*2);c.stroke();c.beginPath();c.moveTo(X(this.lastTarget.x)-9,Y(this.lastTarget.y));c.lineTo(X(this.lastTarget.x)+9,Y(this.lastTarget.y));c.moveTo(X(this.lastTarget.x),Y(this.lastTarget.y)-9);c.lineTo(X(this.lastTarget.x),Y(this.lastTarget.y)+9);c.stroke();}
  }
 }
 root.Ilmpire.WorldMap=WorldMap;
})(globalThis);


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


/* ===== v18: fault-tolerant transport: WebSocket first, HTTPS polling fallback. ===== */
(function(root){
 'use strict';
 const I=root.Ilmpire;
 const NATIVE_WS=root.WebSocket;
 // Dedicated Worker Custom Domain. Secondary address is kept for DNS propagation or local filtering.
 const ORIGINS=['https://ilmpire-v21-staging.acceleratedlogicai.workers.dev'];
 class TransportSocket {
  constructor(relay,room){
   this.room=encodeURIComponent(room);
   this.origins=ORIGINS;
   this.url=relay+'/ws/'+this.room;
   this.endpointIndex=0;
   this.api=this.origins[0]+'/api/'+this.room;
   this.lastTransportError='';
   this.sid=(()=>{const a=crypto.getRandomValues(new Uint8Array(16));a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const h=[...a].map(n=>n.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);})();
   this.mode='connecting';this.readyState=0;this.bufferedAmount=0;
   this.onopen=null;this.onmessage=null;this.onerror=null;this.onclose=null;
   this.listeners=new Map();this.pending=[];this.native=null;
   this.closed=false;this.confirmed=false;this.nativeTimedOut=false;
   this.pollTimer=null;this.nativeTimer=null;this.controller=null;
   this.failures=0;this.polling=false;this.httpConnected=false;
   this.openNative();
  }
  addEventListener(type,callback){
   if(typeof callback!=='function')return;
   if(!this.listeners.has(type))this.listeners.set(type,new Set());
   this.listeners.get(type).add(callback);
  }
  removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
  emit(type,event={}){
   if(this.closed&&type!=='close')return;
   event.target=this;
   const handler=this['on'+type];
   if(typeof handler==='function')try{handler.call(this,event);}catch(e){console.error('Ilmpire transport handler',e);}
   for(const cb of this.listeners.get(type)||[])try{cb.call(this,event);}catch(e){console.error('Ilmpire transport listener',e);}
  }
  openNative(){
   if(!NATIVE_WS){this.useHTTP('WebSocket unavailable');return;}
   let ws;
   try{ws=new NATIVE_WS(this.url);}catch(e){this.useHTTP(String(e));return;}
   this.native=ws;
   this.nativeTimer=setTimeout(()=>this.useHTTP('WebSocket handshake timeout'),5200);
   ws.onopen=()=>{
    if(this.closed||this.mode==='https')return;
    this.mode='websocket';this.readyState=1;
    // Distinguish socket handshake from Ilmpire's application handshake.
    this.emit('open');
   };
   ws.onmessage=event=>{
    if(this.closed||this.mode==='https')return;
    if(typeof event.data==='string'&&event.data.includes('"type":"relay_event"')&&
       (/"peerEvent":"room_created"|"peerEvent":"connected"/.test(event.data))){
      this.confirmed=true;clearTimeout(this.nativeTimer);
    }
    this.emit('message',{data:event.data});
   };
   ws.onerror=()=>{if(!this.closed&&!this.confirmed)this.useHTTP('WebSocket connection failed');};
   ws.onclose=event=>{
    if(this.closed||this.mode==='https')return;
    if(!this.confirmed)this.useHTTP('WebSocket closed before joining');
    else{this.readyState=3;this.emit('close',{code:event.code,reason:event.reason});}
   };
  }
  useHTTP(reason){
   if(this.closed||this.mode==='https')return;
   this.mode='https';this.nativeTimedOut=true;
   clearTimeout(this.nativeTimer);
   try{this.native?.close();}catch{}
   this.native=null;
   this.readyState=0;
   this.pending.length=0; // the join handshake is retried after opening HTTPS
   this.httpConnected=false;
   this.failures=0;
   this.lastTransportError=String(reason);
   console.info('Ilmpire: switching to HTTPS relay transport:',reason,'→',this.api);
   this.pollHTTP();
  }
  send(text){
   if(this.readyState!==1)throw Error('Transport is not open');
   const data=String(text);
   if(this.mode==='websocket'&&this.native?.readyState===NATIVE_WS.OPEN){this.native.send(data);return;}
   if(this.mode==='https'){
    if(this.pending.length>=180){
      const i=this.pending.findIndex(x=>/"type":"v8_move"|"type":"v7_personal"/.test(x));
      if(i>=0)this.pending.splice(i,1);else this.pending.shift();
    }
    // Keep the newest movement/heartbeat frame to prevent backlog during HTTPS polling.
    const latestOnly=/^\{"type":"(?:v8_move|v8_ping|v7_personal)"/.test(data);
    if(latestOnly){const kind=JSON.parse(data).type;this.pending=this.pending.filter(x=>!x.startsWith('{"type":"'+kind+'"'));}
    this.pending.push(data);
    this.bufferedAmount=this.pending.reduce((n,x)=>n+x.length,0);
    if(this.httpConnected&&!this.polling){clearTimeout(this.pollTimer);this.pollTimer=setTimeout(()=>this.pollHTTP(),12);}
    return;
   }
   throw Error('Transport is not ready');
  }
  async pollHTTP(){
   if(this.closed||this.mode!=='https'||this.polling)return;
   this.polling=true;
   const batch=this.pending.splice(0,65);
   this.bufferedAmount=this.pending.reduce((n,x)=>n+x.length,0);
   const controller=new AbortController();this.controller=controller;
   const abort=setTimeout(()=>controller.abort(),9500);
   try{
    const r=await fetch(this.api,{method:'POST',mode:'cors',cache:'no-store',
      // text/plain is intentionally a CORS-simple request. A file:// origin can otherwise
      // trigger a preflight that is blocked before the Worker can answer.
      headers:{'Content-Type':'text/plain'},signal:controller.signal,
      body:JSON.stringify({sid:this.sid,messages:batch})});
    if(!r.ok)throw Error('Relay HTTP '+r.status);
    const packet=await r.json();
    if(!packet?.ok||!Array.isArray(packet.messages))throw Error('Invalid relay HTTP response');
    this.failures=0;
    if(this.httpConnected&&packet.newSession){
      this.readyState=3;this.emit('close',{code:1006,reason:'Server session restarted'});this.close();return;
    }
    if(!this.httpConnected){
      this.httpConnected=true;this.readyState=1;this.emit('open');
    }
    for(const data of packet.messages){
     if(typeof data!=='string')continue;
     if(data.includes('"type":"relay_event"')&&/"peerEvent":"room_created"|"peerEvent":"connected"/.test(data))this.confirmed=true;
     this.emit('message',{data});
    }
   }catch(e){
    this.pending.unshift(...batch);
    this.lastTransportError=String(e);
    // The second endpoint is on a different hostname, but shares the exact
    // Worker, Durable Object room and account. Never split world identities.
    if(this.endpointIndex+1<this.origins.length){
      this.endpointIndex++;
      this.api=this.origins[this.endpointIndex]+'/api/'+this.room;
      this.failures=0;
      console.warn('Ilmpire: switching HTTPS to backup endpoint:',this.api,'reason:',this.lastTransportError);
    }else{
      this.failures++;
      if(this.failures>=3){
        const reason='Relay unreachable on both hostnames ('+this.origins.map(o=>new URL(o).hostname).join(', ')+'). '
          +this.lastTransportError+'. Check the public relay health link in the Online menu.';
        console.warn('Ilmpire:',reason);
        this.emit('error',{message:reason});
        this.readyState=3;this.emit('close',{code:1006,reason:'All relay endpoints unavailable'});
        this.close();return;
      }
    }
   }finally{
    clearTimeout(abort);
    if(this.controller===controller)this.controller=null;
    this.polling=false;
    if(!this.closed&&this.mode==='https'){
      this.pollTimer=setTimeout(()=>this.pollHTTP(),this.failures?Math.min(3000,300*this.failures):this.pending.length?30:300);
    }
   }
  }
  close(){
   if(this.closed)return;
   this.closed=true;this.readyState=3;
   clearTimeout(this.nativeTimer);clearTimeout(this.pollTimer);
   this.controller?.abort();
   try{this.native?.close();}catch{}
   this.pending.length=0;
  }
 }
 I.TransportSocket=TransportSocket;
})(globalThis);

/* ===== network.js ===== */
/* Hostless single-room multiplayer over the KA Cloudflare Durable Object relay.
   Everyone joins one global shared room (no room codes, no player host tab).
   The relay broadcasts signed peer announcements, player/barracks/soldier
   states, and shared deposit hits directly across all connected sockets. */
(function(root){
 'use strict';
 const I=root.Ilmpire,{CONFIG}=I;
 const RELAY='wss://ilmpire-v21-staging.acceleratedlogicai.workers.dev';
 // Separate room from older 36-deposit clients: hit messages identify nodes by index.
 const GLOBAL_ROOM='ilmpire-world-v15-scatters',APP='ilm7';
 const TOKEN_KEY='ilmpire_relay_account_v2',SAVE_PREFIX='ilmpire_online_frontier_v15:';
 const LEGACY_SAVE_PREFIX='ilmpire_online_frontier_v8:';
 const encoder=new TextEncoder();
 const toB64=a=>{let out='';for(const n of new Uint8Array(a))out+=String.fromCharCode(n);return btoa(out).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
 const fromB64=s=>{let q=String(s).replace(/-/g,'+').replace(/_/g,'/');while(q.length%4)q+='=';const bin=atob(q),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a;};
 const randId=len=>toB64(crypto.getRandomValues(new Uint8Array(len)));
 const sha256B64=async text=>toB64(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
 const ownerFromXY=async(x,y)=>(await sha256B64(x+'.'+y)).slice(0,16);
 const validKey=token=>/^v1\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(token);
 const cleanName=s=>String(s||'Hero').replace(/[^\w \-]/g,'').trim().slice(0,20)||'Hero';
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 const lerpAngle=(a,b,t)=>{const d=Math.atan2(Math.sin(b-a),Math.cos(b-a));return a+d*t;};
 const overlapsFootprint=(a,b)=>!!a&&!!b&&Math.abs(a.x-b.x)<(a.w+b.w)/2+35&&Math.abs(a.y-b.y)<(a.h+b.h)/2+35;
 const earlierSite=(a,b,ownerA,ownerB)=>{
   const ta=finite(a?.builtAt)?a.builtAt:Infinity,tb=finite(b?.builtAt)?b.builtAt:Infinity;
   return ta!==tb?ta<tb:String(ownerA)<String(ownerB);
 };
 const tokenStore={
   get(){try{return localStorage.getItem(TOKEN_KEY)||'';}catch{return'';}},
   set(t){try{localStorage.setItem(TOKEN_KEY,t);return true;}catch{return false;}},
   forget(){try{localStorage.removeItem(TOKEN_KEY);}catch{}}
 };

 class OnlineClient {
  constructor(options={}){
    this.world=options.world||new I.World({shared:true});
    this.room=String(options.room||GLOBAL_ROOM);
    this.ephemeral=!!options.ephemeral;
    this.active=false;this.connected=false;this.connecting=false;this.ws=null;
    this.token=this.ephemeral?(options.token||''):tokenStore.get();
    this.tokenSaved=this.ephemeral?true:!!this.token;
    this.name='Hero';this.ownerId='';this.peerId='';this.loginTs=0;this.idSig='';
    this.accountPublic=null;this.accountPrivate=null;
    this.doorHolder='';this.departedDoorHolder='';
    this.peers=new Map();this.senderOwners=new Map();this.pendingStates=new Map();this.timers=new Set();
    this.generation=0;this.retryTimer=null;this.handshakeTimer=null;this.bgTimer=null;this.bgLastAt=0;
    this.seq=0;this.lastSend=0;this.lastSave=0;this.wasActiveMotion=false;this.lastUnknownAnnounce=0;
