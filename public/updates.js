'use strict';
// A deployed web version and a mobile shell can change independently.
// Automatic checks stay on this server. Only a manual check contacts GitHub.
const ridgeUpdates=(()=>{
 const repository='2867804164a-bit/hiking';
 const releases='https://github.com/'+repository+'/releases/latest';
 const latest='https://api.github.com/repos/'+repository+'/releases/latest';
 const valid=v=>typeof v==='string'&&/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(v);
 const currentWeb=document.querySelector('meta[name="ridgefold-version"]')?.content;
 const native=navigator.userAgent.match(/Ridgefold(?:Android|IOS)\/(\d+\.\d+(?:\.\d+)?)\b/)?.[1];
 const shell=native?.split('.').length===2?native+'.0':native;
 const newer=(v,base)=>{
  if(!valid(v)||!valid(base))return false;
  const a=v.split('.').map(Number),b=base.split('.').map(Number);
  const i=a.findIndex((n,i)=>n!==b[i]);
  return i!==-1&&a[i]>b[i];
 };
 let deployed='',published='',checked=false,busy=false,last=0;
 function webChanged(){return valid(currentWeb)&&valid(deployed)&&currentWeb!==deployed;}
 function alertNeeded(){
  return webChanged()||newer(published,currentWeb)||newer(published||deployed,shell);
 }
 async function request(url){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),7500);
  try{
   const res=await fetch(url,{signal:controller.signal,cache:'no-store',credentials:'same-origin',referrerPolicy:'no-referrer'});
   return res.ok?await res.json():null;
  }catch{return null;}finally{clearTimeout(timer);}
 }
 async function check(manual=false){
  if(busy)return;
  busy=true;
  last=Date.now();
  draw();
  try{
   const [site,release]=await Promise.all([request('/version.json'),manual?request(latest):null]);
   deployed=valid(site?.version)?site.version:'';
   if(manual){
    const v=typeof release?.tag_name==='string'?release.tag_name.replace(/^v/,''):'';
    published=release&&!release.prerelease&&!release.draft&&valid(v)?v:'';
    checked=true;
   }
  }finally{
   busy=false;
   document.body.classList.toggle('update-available',alertNeeded());
   draw();
  }
 }
 function draw(){
  const block=el('software-updates');
  if(!block)return;
  const status=block.querySelector('[role=status]');
  const lookup=block.querySelector('[data-act=check-version]');
  const refresh=block.querySelector('[data-act=refresh-version]');
  lookup.disabled=busy;
  refresh.hidden=!webChanged();
  refresh.disabled=busy;
  const lines=[];
  if(busy)lines.push('正在检查版本…');
  else{
   if(!deployed)lines.push('暂时无法读取服务器版本，请检查网络后重试。');
   else if(webChanged())lines.push('服务器已切换到 '+deployed+'。保存正在编辑的内容后，刷新此页即可更新。');
   else lines.push('当前页面与服务器版本一致。');
   if(published){
    lines.push('GitHub 最新稳定版 '+published+'。');
    if(newer(published,deployed))lines.push('此服务器尚未部署该版本，部署后这里将提示刷新。');
   }else if(checked)lines.push('暂时无法查询 GitHub 稳定版，可稍后重试。');
   if(newer(published||deployed,shell)){
    lines.push(mobileClient.native==='android'?'有较新的版本可供核对。请在下载页确认 APK 版本后安装。':'当前 iOS 应用版本较早，网页功能会随服务器更新。');
   }
  }
  status.textContent=lines.join(' ');
 }
 function settings(){
  const android=mobileClient.platform==='android',ios=mobileClient.platform==='ios';
  const external=mobileClient.native?'':' target="_blank" rel="noopener noreferrer"';
  const link=(url,name)=>'<a class="btn" href="'+url+'"'+external+'>'+name+'</a>';
  const download=ios?'':link(releases+'/download/Ridgefold-'+(android?'Android.apk':'Windows-x64.zip'),android?'下载安卓 APK':'下载 Windows x64');
  const note=android?'安装前请同步账号并备份行囊。若签名不同，请勿直接卸载旧版。':
   ios?'iPhone 可用 Safari 添加到主屏幕。模拟器包无法安装到手机。':
   '网页版由服务器更新。自建服务升级前，请先备份用户数据和联网设置。';
  return '<section id="software-updates" aria-label="软件更新"><h3>软件更新</h3>'+
   '<p>网页版本 '+esc(currentWeb||'未知')+(shell?' · 应用版本 '+esc(shell):'')+'</p>'+
   '<p role="status" aria-live="polite"></p><div class="update-controls">'+
   button('刷新并更新','refresh-version','','btn primary')+button('检查更新','check-version')+
   download+link(releases,'查看发布说明')+'</div><small>'+note+'</small></section>';
 }
 actions['check-version']=()=>check(true);
 actions['refresh-version']=()=>{
  if(!webChanged()||busy)return;
  if(bookBusy){toast('请等待行囊同步完成');return;}
  location.reload();
 };
 function poll(){
  if(!document.hidden&&Date.now()-last>=300000)check();
 }
 document.addEventListener('visibilitychange',poll);
 window.addEventListener('online',poll);
 setInterval(poll,300000);
 check();
 return {currentWeb,settings,show(){draw();check();}};
})();
