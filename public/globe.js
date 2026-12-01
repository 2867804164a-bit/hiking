'use strict';
// A fixed orthographic lookup projects each visible screen pixel back to the map.
// Rotation only changes the longitude offset; no WebGL or map service is required.
const globeState={lon:103,lat:26,paused:matchMedia('(prefers-reduced-motion: reduce)').matches};
let earthTexturePromise;
let currentGlobe;
const rad=Math.PI/180;
motionPreference.addEventListener('change',e=>{
 if(e.matches){
  globeState.paused=true;currentGlobe?.restart();
  const control=document.querySelector('[data-act="earth-spin"]');
  if(control){control.textContent='开始自转';control.setAttribute('aria-pressed','false');}
 }
});
function readEarthTexture(){
 if(!earthTexturePromise)earthTexturePromise=(async()=>{
  const img=el('earth-texture');await img.decode();
  const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
  return {pixels:ctx.getImageData(0,0,c.width,c.height).data,w:c.width,h:c.height};
 })();
 return earthTexturePromise;
}
function sphereLookup(size,lat,texture){
 const baseX=new Int16Array(size*size),rows=new Int32Array(size*size),light=new Uint8Array(size*size),alpha=new Uint8Array(size*size);
 rows.fill(-1);
 const a=lat*rad,s=Math.sin(a),c=Math.cos(a);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const ix=y*size+x,nx=(x+.5)*2/size-1,ny=1-(y+.5)*2/size,depth=1-nx*nx-ny*ny;if(depth<=0)continue;
  const nz=Math.sqrt(depth);
  const v=Math.asin(ny*c+nz*s),u=Math.atan2(nx,nz*c-ny*s);
  baseX[ix]=Math.floor((u/(2*Math.PI)+.5)*texture.w);
  rows[ix]=Math.min(texture.h-1,Math.max(0,Math.floor((.5-v/Math.PI)*texture.h)))*texture.w;
  light[ix]=Math.round(158+85*Math.max(0,-nx*.40+ny*.48+nz*.78)+10*Math.pow(1-nz,3));
  alpha[ix]=Math.min(255,Math.round(depth*size*95));
 }
 return {baseX,rows,light,alpha};
}
function stopGlobe(){if(currentGlobe)currentGlobe.dispose();currentGlobe=null;}
function mountGlobe(places){
 stopGlobe();
 const stage=el('globe-stage'),surface=el('globe-surface'),overlay=el('globe-lines'),buttons=el('globe-pins');
 if(!stage)return;
 let labels=places.map(p=>{
  const b=document.createElement('button');b.type='button';b.className='globe-pin';b.textContent=p.place;b.dataset.act='globe-place';b.dataset.key=p.placeId;b.setAttribute('aria-label','查看'+p.place+'的路线与队友');buttons.appendChild(b);
  return {p,b,s:Math.sin(p.lat*rad),c:Math.cos(p.lat*rad),r:p.lon*rad};
 });
 const surfaceCtx=surface.getContext('2d'),lineCtx=overlay.getContext('2d');
 let width=0,height=0,size=0,radius=0,texture,lookup,frame,raf=0,last=0,lastRender=0,visible=true,drag=null,disposed=false;
 let cachedGroupKey="",cachedGroups=[];
 function resize(){
  cachedGroupKey="";
  width=stage.clientWidth;height=stage.clientHeight;if(!width||!height)return;
  radius=Math.min(width*.39,height*.456);
  size=Math.max(64,Math.min(460,Math.round(radius*2*Math.min(1.35,devicePixelRatio||1))));
  surface.width=surface.height=size;surface.style.width=surface.style.height=radius*2+'px';
  overlay.width=width*(devicePixelRatio>1?2:1);overlay.height=Math.round(height*overlay.width/width);lineCtx.setTransform(overlay.width/width,0,0,overlay.height/height,0,0);
  if(texture)lookup=sphereLookup(size,globeState.lat,texture);
  frame=surfaceCtx.createImageData(size,size);
  labels.forEach(l=>{l.w=Math.min(110,Math.max(43,l.p.place.length*13+18));});paint();
 }
 function paint(){
  if(!texture||!lookup||disposed||!size)return;
  const offset=Math.floor(((globeState.lon%360+360)%360)/360*texture.w);
  const {pixels,w}=texture,{baseX,rows,alpha,light}=lookup,out=frame.data;
  for(let i=0,k=0;i<rows.length;i++,k+=4){
   if(rows[i]<0)continue;
   const src=(rows[i]+(baseX[i]+offset)%w)*4,shade=light[i];
   out[k]=pixels[src]*shade/238;out[k+1]=pixels[src+1]*shade/238;out[k+2]=Math.min(255,pixels[src+2]*shade/238+4);out[k+3]=alpha[i];
  }
  surfaceCtx.putImageData(frame,0,0);
  lineCtx.clearRect(0,0,width,height);
  const phi=globeState.lat*rad,lambda=globeState.lon*rad;
  const front=[];
  for(const l of labels){
   const cosD=Math.cos(l.r-lambda);
   const z=Math.sin(phi)*l.s+Math.cos(phi)*l.c*cosD;
   l.b.hidden=z<.06;
   if(l.b.hidden)continue;
   l.x=width/2+radius*l.c*Math.sin(l.r-lambda);
   l.y=height/2-radius*(Math.cos(phi)*l.s-Math.sin(phi)*l.c*cosD);
   front.push(l);
  }
  // Keep densely packed pins selectable on small screens. A cluster opens its own destination list.
  const touchPins=state.multiplayer && matchMedia('(max-width:750px)').matches;
  const pinHalf=touchPins?20:13, edge=pinHalf+3, spacing=touchPins?46:32;
  const capacity=Math.max(4,Math.floor((height-2*edge)/spacing+1)*2);
  // Nearby destinations keep the same group as their pins move across the sphere.
  const groupKey=[capacity,chosenPlaceId,Math.floor(globeState.lon/15),front.map(l=>l.p.placeId).join(',')].join(':');
  let clusters;
  if(groupKey!==cachedGroupKey){
   clusters=front.map(l=>({leader:l,members:[l],x:l.x,y:l.y}));
   while(clusters.length>capacity){
    let nearest=Infinity,ia=-1,ib=-1;
    for(let i=0;i<clusters.length;i++)for(let j=i+1;j<clusters.length;j++){
     const a=clusters[i],b=clusters[j];
     if(a.leader.p.placeId===chosenPlaceId||b.leader.p.placeId===chosenPlaceId)continue;
     const dx=a.x-b.x,dy=a.y-b.y,d=dx*dx+dy*dy;
     if(d<nearest){nearest=d;ia=i;ib=j;}
    }
    if(ia<0)break;
    const a=clusters[ia],b=clusters[ib],total=a.members.length+b.members.length;
    a.x=(a.x*a.members.length+b.x*b.members.length)/total;a.y=(a.y*a.members.length+b.y*b.members.length)/total;
    a.members.push(...b.members);clusters.splice(ib,1);
   }
   cachedGroups=clusters.map(c=>c.members);cachedGroupKey=groupKey;
  }else{
   clusters=cachedGroups.map(members=>({leader:members[0],members,
    x:members.reduce((sum,m)=>sum+m.x,0)/members.length,
    y:members.reduce((sum,m)=>sum+m.y,0)/members.length}));
  }
  front.length=0;
  for(const c of clusters){
   const l=c.leader,group=c.members.length>1;
   for(const member of c.members){member.b.hidden=member!==l;}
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
  if(!globeState.paused&&!drag)globeState.lon=(globeState.lon+dt*.005)%360;
  if(t-lastRender>=32){paint();lastRender=t;}
  if(!globeState.paused||drag)raf=requestAnimationFrame(tick);
 }
 function restart(){cancelAnimationFrame(raf);raf=0;last=0;paint();if(!disposed&&visible&&!document.hidden&&stage.isConnected)raf=requestAnimationFrame(tick);}
 function startDrag(e){if(e.target.closest('button')||e.button!==0)return;drag={x:e.clientX,lon:globeState.lon};stage.setPointerCapture(e.pointerId);stage.classList.add('dragging');}
 function moveDrag(e){if(drag){globeState.lon=drag.lon+(drag.x-e.clientX)*.45;paint();}}
 function endDrag(){drag=null;stage.classList.remove('dragging');restart();}
 stage.onpointerdown=startDrag;stage.onpointermove=moveDrag;stage.onpointerup=stage.onpointercancel=endDrag;stage.onlostpointercapture=()=>{if(drag)endDrag();};
 const ro=new ResizeObserver(resize);ro.observe(stage);
 const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;restart();});io.observe(stage);
 document.addEventListener('visibilitychange',restart);
 currentGlobe={restart,focus(p){globeState.lon=p.lon;globeState.lat=Math.max(-65,Math.min(65,p.lat));resize();restart();},dispose(){disposed=true;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',restart);}};
 readEarthTexture().then(t=>{if(disposed)return;texture=t;resize();restart();}).catch(()=>{if(!disposed){stage.classList.add('no-globe');buttons.innerHTML='<span>地图暂未载入，可从地点列表选择路线。</span>';}});
}
