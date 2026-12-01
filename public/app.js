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
document.querySelector('.brand b').textContent='多人版';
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
  try{await navigator.share({title:'山序 · 徒步同行',url:address.href});return;}
  catch(e){if(e.name==='AbortError')return;}
 }
 try{await navigator.clipboard.writeText(address.href);toast('已复制手机访问链接');}
 catch{pop('分享手机访问链接',field('长按复制链接','<input readonly value="'+esc(address.href)+'">'));}
};
tabs.push(['center','个人中心','user']);
let sequence=0;
const renderers={packs:drawPacks,catalog:drawCatalog,field:drawField,team:drawTeam,center:drawCenter};
function render(){
 const page=state.page;enterPage(page);el('nav').innerHTML=tabs.map(([key,label,ic])=>`<a class="nav ${key===page?'active':''}" href="#${key}" ${key===page?'aria-current="page"':''}>${icon(ic)}${label}</a>`).join('');
 const acct=el('account');acct.innerHTML=(state.me?'<span class="member-initial">'+esc([...state.me.name][0])+'</span>':icon('user'))+'<span class="member-name">'+esc(state.me?.name||'登录')+'</span>';acct.dataset.act='account';
 document.title=tabs.find(t=>t[0]===page)[1]+' · 山序 Trailpack';
 document.body.classList.toggle('team-page',page==='team');
 if(page!=='team')stopGlobe();
 renderers[page]();
 if(!state.online)app.insertAdjacentHTML('afterbegin','<div class="notice spaced">当前为离线模式。行囊和内置装备库可用，联网后可刷新社区内容。</div>');
}
async function reload(){
 const n=++sequence;
 try{
  const me=await api('me');
  const [posts,team,mine,invites]=await Promise.all([api('posts'),api('people'),...(me?[api('posts?scope=mine'),api('invites')]:[[],[]])]);
  if(n!==sequence)return;
  Object.assign(state,{me,posts,team,mine,invites,online:true});
 }catch{if(n!==sequence)return;Object.assign(state,{me:null,posts:[],team:[],mine:[],openPost:null,invites:[],online:false});}
 render();
}
async function go(page){
 if(!renderers[page])page='packs';
 if(location.hash!=='#'+page)history.pushState(null,'','#'+page);
 state.page=page;render();window.scrollTo(0,0);await reload();
}
function hashPage(){const p=location.hash.slice(1);return renderers[p]?p:'packs';}
window.addEventListener('hashchange',()=>go(hashPage()));
window.addEventListener('online',reload);
window.addEventListener('offline',reload);
window.addEventListener('storage',e=>{if(e.key===keyStore&&e.newValue){try{book=validateBook(JSON.parse(e.newValue));render();}catch{toast('方案数据读取失败');}}});
actions.refresh=reload;
(async()=>{
 try{
 const [gear,routes]=await Promise.all(['/catalog.json','/routes.json'].map(async path=>{const r=await fetch(path);if(!r.ok)throw Error('资料库未能载入');return r.json();}));state.catalog=gear;loadRoutes(routes);if(chosenRouteId)state.teamTab='people';
 initPacks();state.page=hashPage();render();await reload();
 const query=new URLSearchParams(location.search);
 if(/^\d+$/.test(query.get('post')||'')) openLinkedPost(query.get('post'));
 else if(state.page==='team'&&query.get('view')==='inbox'){state.teamTab='inbox';drawTeam();}
 else if(state.page==='team'&&query.get('view')==='profile') actions.profile();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
 }catch(e){app.textContent='打开失败。'+e.message;}
})();
