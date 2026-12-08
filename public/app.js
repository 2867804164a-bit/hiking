'use strict';
document.body.classList.add('multiplayer');
if(window.visualViewport){
 const fitSheet=()=>{
  const viewport=window.visualViewport, style=document.documentElement.style;
  style.setProperty('--sheet-space',Math.floor(viewport.height*.94)+'px');
  style.setProperty('--sheet-bottom',Math.max(0,window.innerHeight-viewport.offsetTop-viewport.height)+'px');
 };
 window.visualViewport.addEventListener('resize',fitSheet);
 window.visualViewport.addEventListener('scroll',fitSheet);
 fitSheet();
}
state.multiplayer=true;
state.teamTab='map';
if(location.protocol==='https:'){
 const share=document.createElement('button');share.type='button';share.className='share-entry';
 share.dataset.act='share-entry';share.textContent='分享入口';el('account').before(share);
}
actions['share-entry']=async()=>{
 const address=new URL('/',location.origin);
 if(state.page==='team'&&chosenRouteId)address.searchParams.set('route',chosenRouteId);
 address.hash=state.page;
 if(navigator.share){
  try{await navigator.share({title:'山径行囊 Ridgefold · 徒步同行',url:address.href});return;}
  catch(e){if(e.name==='AbortError')return;}
 }
 try{await navigator.clipboard.writeText(address.href);toast('已复制手机访问链接');}
 catch{pop('分享手机访问链接',field('长按复制链接','<input readonly value="'+esc(address.href)+'">'));}
};
tabs.push(['home','首页','home'],['tracks','徒步轨迹','trail'],['club','山友社区','tent'],['messages','消息','message'],['center','个人中心','user']);
let sequence=0,builtinRoutes=[],appliedLink=false;state.online=false;
const renderers={home:drawHome,tracks:drawTracks,packs:drawPacks,catalog:drawCatalog,field:drawField,team:drawTeam,club:drawClub,messages:drawMessages,center:drawAccountCenter};
function render(){
 const page=state.page;enterPage(page);renderSummitNav(page);
 const acct=el('account');acct.innerHTML=(state.me?'<span class="member-initial">'+avatarFace(state.me.id,state.me.name,state.me.avatarKey)+'</span>':icon('user'))+'<span class="member-name">'+esc(state.me?.name||'登录')+'</span>';acct.dataset.act='account';
 document.title=tabs.find(t=>t[0]===page)[1]+' · 山径行囊 Ridgefold';
 document.body.classList.toggle('team-page',page==='team');
 if(page!=='team')stopGlobe();
 if(!state.online){app.innerHTML='<section class="panel pad"><h2>正在连接山径行囊服务器</h2><p>网络恢复后会自动重连。</p>'+button('重新连接','refresh','','btn primary')+'</section>';return;}
 if(page==='packs'&&!state.me){app.innerHTML=title('PACK PLANNER','我的行囊')+'<section class="panel pad"><h2>登录查看行囊</h2><p>在手机和电脑上使用同一账号，即可继续整理装备。</p>'+button('登录或注册','account','','btn primary')+'</section>';return;}
 renderers[page]();
}
async function reload(){
 const n=++sequence,generation=bookGeneration;
 try{
  const me=await api('me');
  const [extra,remote,posts,team,mine,invites]=await Promise.all([api('routes'),me?api('book'):null,api('posts'),api('people'),...(me?[api('posts?scope=mine'),api('invites')]:[[],[]])]);
  if(n!==sequence)return;
  if(!bookBusy&&generation===bookGeneration)receiveBook(me?.id||0,remote);
  loadRoutes([...builtinRoutes,...extra],!appliedLink);
  if(!appliedLink&&chosenRouteId)state.teamTab='people';appliedLink=true;
  Object.assign(state,{me,posts,team,mine,invites,online:true});
 }catch{if(n!==sequence)return;if(!bookBusy)receiveBook(0,null);Object.assign(state,{me:null,posts:[],team:[],mine:[],openPost:null,invites:[],online:false});}
 render();
}
async function go(page){
 if(!Object.hasOwn(renderers,page))page='home';
 if(location.hash!=='#'+page)history.pushState(null,'','#'+page);
 state.page=page;render();window.scrollTo(0,0);await reload();
}
function hashPage(){const p=location.hash.slice(1);return Object.hasOwn(renderers,p)?p:'home';}
window.addEventListener('hashchange',()=>go(hashPage()));
window.addEventListener('online',reload);
window.addEventListener('offline',reload);
setInterval(()=>{if(!document.hidden&&!bookBusy&&!dialog.open&&(!state.online||(state.page==='team'&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))))reload();},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dialog.open&&!bookBusy)reload();});
actions.refresh=reload;
(async()=>{
 try{
 const [gear,routes]=await Promise.all(['/catalog.json','/routes.json'].map(async path=>{const r=await fetch(path);if(!r.ok)throw Error('资料库未能载入');return r.json();}));state.catalog=gear;builtinRoutes=routes;
 initPacks();state.page=hashPage();render();await reload();
 const query=new URLSearchParams(location.search);
 if(/^\d+$/.test(query.get('post')||'')) openLinkedPost(query.get('post'));
 else if(state.page==='team'&&query.get('view')==='inbox'){state.teamTab='inbox';drawTeam();}
 else if(state.page==='team'&&query.get('view')==='profile') actions.profile();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
 }catch(e){app.textContent='资料暂时无法载入，正在重试。';setTimeout(()=>location.reload(),10000);}
})();
