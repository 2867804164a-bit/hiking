'use strict';
// Both web entries and the native clients share one origin and one account store.
const mobileClient=(()=>{
 const ua=navigator.userAgent;
 const native=/RidgefoldAndroid\//.test(ua)?'android':/RidgefoldIOS\//.test(ua)?'ios':'';
 const requested=new URLSearchParams(location.search).get('platform');
 const detected=/Android/i.test(ua)?'android':/iPhone|iPad|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'ios':'';
 let platform=native||(['ios','android'].includes(requested)?requested:'');
 try{
  if(platform)sessionStorage.setItem('ridgefold.platform',platform);
  else platform=sessionStorage.getItem('ridgefold.platform')||'';
 }catch{}
 if(!['ios','android'].includes(platform))platform=detected;
 if(platform){
  document.documentElement.dataset.platform=platform;
  document.querySelector('link[rel=manifest]').href='/'+platform+'.webmanifest';
 }
 const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 const label=platform?(platform==='ios'?'iOS 端':'安卓端')+' · '+(native?'应用版':installed?'主屏幕网页版':'网页版'):'';
 return {platform,native,label};
})();

// Keep the focused field within the visible area when the software keyboard appears.
(()=>{
 const root=document.documentElement,viewport=window.visualViewport;
 let frame=0;
 function fit(){
  frame=0;
  const h=viewport?viewport.height:innerHeight,top=viewport?viewport.offsetTop:0;
  const bottom=Math.max(0,innerHeight-top-h);
  root.style.setProperty('--sheet-space',Math.floor(h*.94)+'px');
  root.style.setProperty('--sheet-bottom',Math.round(bottom)+'px');
  const input=document.activeElement;
  const editing=input?.matches('input,textarea,select');
  root.classList.toggle('soft-keyboard',!!editing&&bottom>90);
  if(!editing||!dialog.open||!dialog.contains(input)||viewport?.scale>1)return;
  const rect=input.getBoundingClientRect(),head=modal.querySelector('.modalhead')?.getBoundingClientRect();
  const floor=top+h-12,ceiling=Math.max(top,head?.bottom||0)+6;
  if(rect.bottom>floor)dialog.scrollTop+=Math.min(rect.bottom-floor,Math.max(0,rect.top-ceiling));
  else if(rect.top<ceiling)dialog.scrollTop+=rect.top-ceiling;
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(fit);}
 for(const target of [window,viewport])target?.addEventListener('resize',schedule);
 viewport?.addEventListener('scroll',schedule);
 document.addEventListener('focusin',schedule);
 document.addEventListener('focusout',schedule);
 window.addEventListener('pageshow',schedule);
 fit();
})();

// Older embedded browsers expose <dialog> as an ordinary element.
for(const dialog of document.querySelectorAll('dialog'))if(typeof dialog.showModal!=='function'){
 const shade=document.createElement('div');
 shade.className='dialog-shade';shade.hidden=true;dialog.before(shade);
 dialog.classList.add('dialog-fallback');
 dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
 let previous;
 Object.defineProperty(dialog,'open',{get:()=>dialog.hasAttribute('open'),configurable:true});
 dialog.showModal=()=>{
  previous=document.activeElement;
  shade.hidden=false;dialog.setAttribute('open','');
  document.body.classList.add('sheet-open');
  dialog.querySelector('button')?.focus();
 };
 dialog.close=()=>{
  if(!dialog.open)return;
  dialog.removeAttribute('open');shade.hidden=true;
  document.body.classList.remove('sheet-open');
  dialog.dispatchEvent(new Event('close'));
  if(previous?.isConnected)previous.focus();
 };
 shade.onclick=dialog.close;
 document.addEventListener('keydown',e=>{if(dialog.open&&e.key==='Escape')dialog.close();});
}
function readLocalText(file){
 if(typeof file.text==='function')return file.text();
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(Error('无法读取文件，请先保存到手机再选择'));
  reader.readAsText(file,'utf-8');
 });
}
function loadLocalImage(img,src){
 if(typeof img.decode==='function'){img.src=src;return img.decode();}
 return new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=src;});
}
