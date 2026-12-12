'use strict';
// A fixed orthographic lookup projects each visible screen pixel back to the map.
// Rotation only changes the longitude offset; no WebGL or map service is required.
const globeState={lon:103,lat:26,zoom:1,paused:matchMedia('(prefers-reduced-motion: reduce)').matches};
const maxGlobeZoom=192;
let earthTexturePromise;
let earthDetailPromise,earthTiles;
let currentGlobe;
const rad=Math.PI/180;
function onMotionChange(e){
 if(e.matches){
  globeState.paused=true;currentGlobe?.restart();
  const control=document.querySelector('[data-act="earth-spin"]');
  if(control){control.textContent='开始自转';control.setAttribute('aria-pressed','false');}
 }
}
if(motionPreference.addEventListener)motionPreference.addEventListener('change',onMotionChange);
else motionPreference.addListener(onMotionChange);
function readEarthTexture(){
 if(!earthTexturePromise)earthTexturePromise=(async()=>{
  const img=el('earth-texture');if(!img.complete||!img.naturalWidth)await loadLocalImage(img,img.src);
  const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
  const pixels=ctx.getImageData(0,0,c.width,c.height).data;
  for(let i=0;i<pixels.length;i+=4){
   const land=pixels[i+1]>pixels[i+2],tone=(pixels[i]+pixels[i+1])/510;
   const snow=Math.min(1,Math.max(0,(Math.abs(Math.floor(i/4/c.width)/c.height*2-1)-.72)*5));
   const color=land?[68+62*tone,96+72*tone,44+26*tone]:[34+pixels[i]*.16,52+pixels[i+1]*.18,64+pixels[i+2]*.22];
   for(let j=0;j<3;j++)pixels[i+j]=land?color[j]*(1-snow)+225*snow:color[j];
  }
  return {pixels,w:c.width,h:c.height};
 })();
 return earthTexturePromise;
}
// Natural Earth, split into 10° cells. Project only cells intersecting the view.
// The detail layer is optional; a slow or failed download leaves the globe usable.
function loadEarthDetail(){
 if(!earthDetailPromise)earthDetailPromise=fetch('/earth-detail.json').then(r=>{
  if(!r.ok)throw Error('map');
  return r.json();
 }).then(tiles=>{
  earthTiles=tiles.map(([x,y,...layers])=>({x,y,layers,s:Math.sin(y*rad),c:Math.cos(y*rad)}));
  currentGlobe?.restart();
 }).catch(()=>{earthDetailPromise=null;});
}
function drawEarthDetail(ctx,width,height,radius,phi,lambda){
 const s=Math.sin(phi),c=Math.cos(phi);
 const threshold=Math.cos(Math.asin(Math.hypot(width,height)/(2*radius))+8*rad);
 const visible=earthTiles.filter(t=>s*t.s+c*t.c*Math.cos(t.x*rad-lambda)>threshold);
 ctx.save();
 const sea=ctx.createLinearGradient(0,0,width,height);
 sea.addColorStop(0,'#80b7cd');sea.addColorStop(1,'#5385ab');
 ctx.fillStyle=sea;ctx.fillRect(0,0,width,height);
 const land=ctx.createLinearGradient(0,0,width,height);
 land.addColorStop(0,'#d6e9ce');land.addColorStop(1,'#a5d0b6');
 for(let i=0;i<3;i++){
  ctx.beginPath();
  for(const cell of visible)for(const line of cell.layers[i]){
   for(let j=0;j<line.length;j+=2){
    const lat=(cell.y+line[j+1]/1000)*rad,dl=(cell.x+line[j]/1000)*rad-lambda;
    const x=width/2+radius*Math.cos(lat)*Math.sin(dl);
    const y=height/2-radius*(c*Math.sin(lat)-s*Math.cos(lat)*Math.cos(dl));
    if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y);
   }
   if(i!==2)ctx.closePath();
  }
  if(i===2){ctx.strokeStyle='#589bbcaa';ctx.lineWidth=1.15;ctx.stroke();}
  else{ctx.fillStyle=i===0?land:'#71adca';ctx.fill('evenodd');}
 }
 ctx.restore();
}
function sphereLookup(width,height,rx,ry,lat,texture){
 const count=width*height;
 const baseX=new Int16Array(count),rows=new Int32Array(count),light=new Uint8Array(count),alpha=new Uint8Array(count);
 rows.fill(-1);
 const a=lat*rad,s=Math.sin(a),c=Math.cos(a);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const ix=y*width+x,nx=(x+.5-width/2)/rx,ny=(height/2-y-.5)/ry,depth=1-nx*nx-ny*ny;if(depth<=0)continue;
  const nz=Math.sqrt(depth);
  const v=Math.asin(ny*c+nz*s),u=Math.atan2(nx,nz*c-ny*s);
  baseX[ix]=Math.floor((u/(2*Math.PI)+.5)*texture.w);
  rows[ix]=Math.min(texture.h-1,Math.max(0,Math.floor((.5-v/Math.PI)*texture.h)))*texture.w;
  light[ix]=Math.round(102+148*Math.max(0,-nx*.40+ny*.48+nz*.78)+10*Math.pow(1-nz,3));
  alpha[ix]=Math.min(255,Math.round(depth*rx*190));
 }
 return {baseX,rows,light,alpha};
}
function stopGlobe(){if(currentGlobe)currentGlobe.dispose();currentGlobe=null;}
function mountGlobe(places){
 stopGlobe();
 const stage=el('globe-stage'),surface=el('globe-surface'),overlay=el('globe-lines'),buttons=el('globe-pins');
 if(!stage)return;
 const labels=places.map(p=>{
  const b=document.createElement('button');b.type='button';b.className='globe-pin';b.textContent=p.place;b.dataset.act='globe-place';b.dataset.key=p.placeId;b.setAttribute('aria-label','查看'+p.place+'的路线与队友');buttons.appendChild(b);
  return {p,b,s:Math.sin(p.lat*rad),c:Math.cos(p.lat*rad),r:p.lon*rad};
 });
 const surfaceCtx=surface.getContext('2d'),lineCtx=overlay.getContext('2d');
 let width=0,height=0,radius=0,texture,lookup,frame,raf=0,last=0,lastRender=0,visible=true,disposed=false;
 let lookupKey='',baseRadius=1,hitPoints=[],suppressClick=false;
 const pointers=new Map();
 const zoomOut=el('globe-out'),zoomIn=el('globe-in'),zoomLabel=el('globe-level');
 let cachedGroupKey="",cachedGroups=[];
 function resize(){
  cachedGroupKey="";
  width=stage.clientWidth;height=stage.clientHeight;if(!width||!height)return;
  baseRadius=Math.min(width*.39,height*.456);
  overlay.width=width*(devicePixelRatio>1?2:1);overlay.height=Math.round(height*overlay.width/width);lineCtx.setTransform(overlay.width/width,0,0,overlay.height/height,0,0);
  paint();
 }
 function drawOverview(){
  // Sample only the visible rectangle, even when the globe is much larger than the screen.
  const cw=Math.min(width,radius*2),ch=Math.min(height,radius*2);
  const density=Math.min(1.35,devicePixelRatio||1,540/Math.max(cw,ch));
  const wpx=Math.max(1,Math.round(cw*density)),hpx=Math.max(1,Math.round(ch*density));
  const key=[wpx,hpx,radius,globeState.lat].join('/');
  if(key!==lookupKey){
   if(!frame||surface.width!==wpx||surface.height!==hpx){
    surface.width=wpx;surface.height=hpx;frame=surfaceCtx.createImageData(wpx,hpx);
   }
   surface.style.width=cw+'px';surface.style.height=ch+'px';
   stage.classList.toggle('globe-cropped',cw<2*radius||ch<2*radius);
   lookup=sphereLookup(wpx,hpx,radius*wpx/cw,radius*hpx/ch,globeState.lat,texture);
   lookupKey=key;
  }
  const offset=Math.floor(((globeState.lon%360+360)%360)/360*texture.w);
  const {pixels,w}=texture,{baseX,rows,alpha,light}=lookup,out=frame.data;
  for(let i=0,k=0;i<rows.length;i++,k+=4){
   if(rows[i]<0){out[k+3]=0;continue;}
   const src=(rows[i]+(baseX[i]+offset)%w)*4,shade=light[i];
   out[k]=pixels[src]*shade/238;out[k+1]=pixels[src+1]*shade/238;out[k+2]=Math.min(255,pixels[src+2]*shade/238+4);out[k+3]=alpha[i];
  }
  surfaceCtx.putImageData(frame,0,0);
 }
 function paint(){
  if(disposed||!width||!height)return;
  radius=baseRadius*globeState.zoom;
  const level=Number(globeState.zoom.toFixed(1))+'×';
  if(zoomLabel.textContent!==level)zoomLabel.textContent=level;
  zoomOut.disabled=globeState.zoom<=1;zoomIn.disabled=globeState.zoom>=maxGlobeZoom;
  if(!texture)return;
  if(globeState.zoom>1.2&&!earthTiles)loadEarthDetail();
  lineCtx.clearRect(0,0,width,height);
  const phi=globeState.lat*rad,lambda=globeState.lon*rad;
  const detailed=!!earthTiles&&radius>Math.hypot(width,height)*.61;
  surface.hidden=detailed;
  if(detailed)drawEarthDetail(lineCtx,width,height,radius,phi,lambda);
  else drawOverview();
  const front=[];
  for(const l of labels){
   const cosD=Math.cos(l.r-lambda);
   const z=Math.sin(phi)*l.s+Math.cos(phi)*l.c*cosD;
   if(z<.06)continue;
   l.x=width/2+radius*l.c*Math.sin(l.r-lambda);
   l.y=height/2-radius*(Math.cos(phi)*l.s-Math.sin(phi)*l.c*cosD);
   if(l.x<0||l.x>width||l.y<0||l.y>height)continue;
   front.push(l);
  }
  // Keep densely packed pins selectable on small screens. A cluster opens its own destination list.
  const touchPins=state.multiplayer && matchMedia('(max-width:750px)').matches;
  const pinHalf=touchPins?20:13, edge=pinHalf+3, spacing=touchPins?46:32;
  const capacity=globeState.zoom<1.2?4:Math.max(4,Math.floor((height-2*edge)/spacing+1)*2);
  // Nearby destinations keep the same group as their pins move across the sphere.
  const groupKey=[capacity,chosenPlaceId,Math.floor(globeState.lon/15),Math.floor(globeState.lat/10),front.map(l=>l.p.placeId).join(',')].join(':');
  let clusters;
  if(groupKey!==cachedGroupKey){
   const active=front.find(l=>l.p.placeId===chosenPlaceId),others=front.filter(l=>l!==active);
   const groups=others.length?[others]:[];
   while(groups.length<capacity-(active?1:0)){
    let index=-1,axis='x',spread=-1;
    groups.forEach((g,i)=>{
     if(g.length<2)return;
     for(const k of ['x','y']){
      const values=g.map(l=>l[k]),range=Math.max(...values)-Math.min(...values);
      const score=range*Math.sqrt(g.length);
      if(score>spread){spread=score;index=i;axis=k;}
     }
    });
    if(index<0)break;
    const group=groups[index].sort((a,b)=>a[axis]-b[axis]);
    // Separate remote outliers before dividing a dense area into balanced halves.
    let split=Math.ceil(group.length/2),gap=(group[group.length-1][axis]-group[0][axis])*.32;
    for(let i=1;i<group.length;i++){
     const d=group[i][axis]-group[i-1][axis];
     if(d>gap){split=i;gap=d;}
    }
    groups.splice(index,1,group.slice(0,split),group.slice(split));
   }
   if(active)groups.push([active]);
   cachedGroups=groups;cachedGroupKey=groupKey;
  }
  clusters=cachedGroups.map(members=>({leader:members[0],members,
    x:members.reduce((sum,m)=>sum+m.x,0)/members.length,
    y:members.reduce((sum,m)=>sum+m.y,0)/members.length}));
  hitPoints=clusters;
  const leaders=new Set(clusters.map(c=>c.leader));
  for(const l of labels){
   const hidden=!leaders.has(l);
   if(l.b.hidden!==hidden)l.b.hidden=hidden;
  }
  stage.classList.toggle('globe-empty',!leaders.size&&globeState.zoom>1);
  front.length=0;
  for(const c of clusters){
   const l=c.leader,group=c.members.length>1;
   const key=group?c.members.map(m=>m.p.placeId).join('|'):l.p.placeId;
   if(l.b.dataset.key!==key||l.b.dataset.clusterInit!=='1'){
    l.b.dataset.clusterInit='1';l.b.dataset.key=key;l.b.dataset.act=group?'globe-group':'globe-place';
    l.b.textContent=group?l.p.place.slice(0,4)+'等 '+c.members.length+' 地':l.p.place;
    l.b.setAttribute('aria-label',group?'查看附近 '+c.members.length+' 个目的地':'查看'+l.p.place+'的路线与队友');
   }
   l.w=Math.min(115,Math.max(48,l.b.textContent.length*13+14));l.x=c.x;l.y=c.y;front.push(l);
  }
  front.sort((a,b)=>a.x-b.x);
  const left=front.length>4?Math.ceil(front.length/2):front.filter(l=>l.x<width/2).length;
  for(const [side,group] of [[-1,front.slice(0,left)],[1,front.slice(left)]]){
   group.sort((a,b)=>a.y-b.y);
   const gap=Math.min(spacing,(height-2*edge)/Math.max(1,group.length-1));
   group.forEach((l,i)=>l.ly=Math.max(edge,l.y,i?group[i-1].ly+gap:0));
   for(let i=group.length-1;i>=0;i--)group[i].ly=Math.min(group[i].ly,i===group.length-1?height-edge:group[i+1].ly-gap);
   for(const l of group){
    const active=l.p.placeId===chosenPlaceId;
    const middle=width/2;
    const cx=side<0?Math.max(l.w/2+3,Math.min(l.x-22-l.w/2,middle-l.w/2-4)):Math.min(width-l.w/2-3,Math.max(l.x+22+l.w/2,middle+l.w/2+4));
    l.b.style.width=l.w+'px';l.b.style.transform='translate('+Math.round(cx-l.w/2)+'px,'+Math.round(l.ly-pinHalf)+'px)';l.b.classList.toggle('active',active);
    lineCtx.strokeStyle=active?'#624290':'#4d607c99';lineCtx.lineWidth=active?1.6:1;
    lineCtx.beginPath();lineCtx.moveTo(l.x,l.y);lineCtx.lineTo(cx,l.ly);lineCtx.stroke();
    lineCtx.beginPath();lineCtx.arc(l.x,l.y,active?4:2.7,0,Math.PI*2);lineCtx.fillStyle=active?'#5b397f':'#f7fcf8';lineCtx.fill();lineCtx.stroke();
   }
  }
 }
 function tick(t){
  raf=0;if(disposed||!stage.isConnected||document.hidden||!visible)return;
  const dt=last?Math.min(t-last,80):0;last=t;
  if(!globeState.paused&&!pointers.size)globeState.lon=(globeState.lon+dt*.005/globeState.zoom)%360;
  if(globeState.paused||t-lastRender>=32){paint();lastRender=t;}
  if(!globeState.paused)raf=requestAnimationFrame(tick);
 }
 function restart(){cancelAnimationFrame(raf);raf=0;last=0;paint();if(!disposed&&visible&&!document.hidden&&stage.isConnected)raf=requestAnimationFrame(tick);}
 function pause(){
  if(!globeState.paused){
   globeState.paused=true;
   const button=document.querySelector('[data-act="earth-spin"]');
   button.textContent='开始自转';button.setAttribute('aria-pressed','false');
  }
 }
 function invalidate(){if(!raf&&!disposed)raf=requestAnimationFrame(tick);}
 const clampLat=lat=>Math.max(-88,Math.min(88,lat));
 const wrap=lon=>((lon+540)%360+360)%360-180;
 function localPoint(e){
  const rect=stage.getBoundingClientRect();
  return {x:e.clientX-rect.left,y:e.clientY-rect.top};
 }
 function positionAt(point){
  const r=baseRadius*globeState.zoom,x=(point.x-width/2)/r,y=(height/2-point.y)/r;
  const d=1-x*x-y*y;if(d<=0)return null;
  const z=Math.sqrt(d),a=globeState.lat*rad,c=Math.cos(a),s=Math.sin(a);
  return {lon:globeState.lon+Math.atan2(x,z*c-y*s)/rad,lat:Math.asin(Math.max(-1,Math.min(1,y*c+z*s)))/rad};
 }
 function zoomTo(level,from,to=from){
  const anchor=from&&positionAt(from);
  globeState.zoom=Math.min(maxGlobeZoom,Math.max(1,level));
  // Keep the point under the wheel or between the two fingers in view.
  if(anchor)for(let i=0;i<3;i++){
   const now=positionAt(to);if(!now)break;
   globeState.lon=wrap(globeState.lon+wrap(anchor.lon-now.lon));
   globeState.lat=clampLat(globeState.lat+anchor.lat-now.lat);
  }
  pause();invalidate();
 }
 zoomIn.onclick=()=>zoomTo(globeState.zoom*1.6);
 zoomOut.onclick=()=>zoomTo(globeState.zoom/1.6);
 el('globe-reset').onclick=()=>{globeState.lon=103;globeState.lat=26;zoomTo(1);};
 stage.addEventListener('wheel',e=>{
  if(!e.deltaY)return;
  e.preventDefault();
  const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1);
  zoomTo(globeState.zoom*Math.exp(-Math.max(-400,Math.min(400,dy))*.003),localPoint(e));
 },{passive:false});
 const middle=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 stage.onpointerdown=e=>{
  if(e.button!==0||pointers.size>=2)return;
  const p=localPoint(e);
  if(!pointers.size)suppressClick=false;
  pointers.set(e.pointerId,{...p,start:p});
  const target=pointers.size===2?stage:e.target.closest('button')||stage;
  target.setPointerCapture(e.pointerId);
  if(pointers.size===2){suppressClick=true;pause();}
 };
 stage.onpointermove=e=>{
  const previous=pointers.get(e.pointerId);if(!previous)return;
  const next=localPoint(e);
  if(!suppressClick&&distance(next,previous.start)<4)return;
  suppressClick=true;pause();stage.classList.add('dragging');
  if(!stage.hasPointerCapture(e.pointerId))stage.setPointerCapture(e.pointerId);
  const other=[...pointers].find(([id])=>id!==e.pointerId)?.[1];
  if(other){
   const d=distance(previous,other);
   if(d>1)zoomTo(globeState.zoom*distance(next,other)/d,middle(previous,other),middle(next,other));
  }else{
   const degrees=1/(baseRadius*globeState.zoom*rad);
   globeState.lon=wrap(globeState.lon+(previous.x-next.x)*degrees/Math.max(.18,Math.cos(globeState.lat*rad)));
   globeState.lat=clampLat(globeState.lat+(next.y-previous.y)*degrees);invalidate();
  }
  pointers.set(e.pointerId,{...next,start:previous.start});
 };
 function endPointer(e){
  if(!pointers.delete(e.pointerId))return;
  if(!pointers.size){stage.classList.remove('dragging');invalidate();}
 }
 stage.onpointerup=stage.onpointercancel=endPointer;
 stage.onlostpointercapture=e=>{if(e.target===stage&&!stage.hasPointerCapture(e.pointerId))endPointer(e);};
 stage.addEventListener('click',e=>{
  if(suppressClick&&e.detail){e.stopPropagation();e.preventDefault();return;}
  if(e.target.closest('button'))return;
  const point=localPoint(e);
  const nearest=hitPoints.map(c=>({c,d:distance(point,c)})).filter(h=>h.d<=11).sort((a,b)=>a.d-b.d)[0];
  if(nearest)nearest.c.leader.b.click();
 },true);
 const ro=new ResizeObserver(resize);ro.observe(stage);
 const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;restart();});io.observe(stage);
 document.addEventListener('visibilitychange',restart);
 currentGlobe={restart,interacting:()=>pointers.size>0,zoomGroup(places){
  const lon=Math.atan2(places.reduce((s,p)=>s+Math.sin(p.lon*rad),0),places.reduce((s,p)=>s+Math.cos(p.lon*rad),0))/rad;
  const lat=places.reduce((s,p)=>s+p.lat,0)/places.length;
  const dist=p=>Math.hypot(wrap(p.lon-lon)*Math.cos(lat*rad),p.lat-lat);
  const nearest=places.reduce((a,b)=>dist(a)<dist(b)?a:b);
  globeState.lon=nearest.lon;globeState.lat=clampLat(nearest.lat);
  zoomTo(globeState.zoom*2.5);
 },dispose(){disposed=true;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',restart);}};
 readEarthTexture().then(t=>{if(disposed)return;texture=t;resize();restart();}).catch(()=>{if(!disposed){stage.classList.add('no-globe');buttons.innerHTML='<span>地图暂未载入，可从地点列表选择路线。</span>';}});
}
