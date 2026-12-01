'use strict';
const $=s=>document.querySelector(s);
const el=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const icons={pack:'M6 9a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v11H6z M10 5V3h4v2 M8 13h8v5H8z',library:'M3 5h5v15H3z M10 5h4v15h-4z M15 6l3-1 4 14-3 1z',trail:'M3 19l6-10 4 6 3-5 5 9z M15 5h5l-2 3h-3z M15 5v5',people:'M15 20v-2a5 5 0 0 0-10 0v2 M6.5 7a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0 M16 5a3 3 0 0 1 0 6 M18 14q3 1 3 5',review:'M5 5h3l1-2h6l1 2h3v16H5z M8 13l3 3 5-6',user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21a8 8 0 0 1 16 0',plus:'M12 5v14 M5 12h14',close:'M6 6l12 12 M18 6 6 18',copy:'M8 8h12v13H8z M5 16H3V3h12v2',edit:'M4 20l5-1L20 8l-4-4L5 15z M14 6l4 4',pin:'M12 21s7-7 7-12A7 7 0 1 0 5 9c0 5 7 12 7 12z M12 11a2 2 0 1 0 0-4 2 2 0 1 0 0 4',calendar:'M3 6h18v15H3z M7 3v6 M17 3v6 M3 11h18',swap:'M4 8h14l-3-3 M20 16H6l3 3',scale:'M5 6h14l2 14H3z M8 9q4-3 8 0l-4 5z',list:'M8 6h13 M8 12h13 M8 18h13 M3 6h1 M3 12h1 M3 18h1',tent:'M2 20 12 4l10 16z M8 20l4-7 4 7',sleep:'M5 8h14a3 3 0 0 1 3 3v6H2v-7a3 3 0 0 1 3-2z M2 17v3 M22 17v3 M6 8v6',cook:'M4 10h15v4a6 6 0 0 1-6 6H9a5 5 0 0 1-5-5z M19 11h3v4h-3 M7 6v-3 M12 6V3',shirt:'M7 3l3 2h4l3-2 5 5-4 3-2-2v12H8V9l-2 2-4-3z',gear:'M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10',drop:'M12 2s7 9 7 13a7 7 0 0 1-14 0c0-4 7-13 7-13z',search:'M10 17a7 7 0 1 0 0-14 7 7 0 1 0 0 14 M15 15l6 6',message:'M3 4h18v13H9l-6 4z',check:'M4 12l5 5L20 6',chart:'M4 20h17 M6 17v-5 M12 17V7 M18 17V3',clock:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20 M12 6v6l4 2'};
const icon=(k)=>`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]||icons.gear}"/></svg>`;
const tabs=[['packs','我的行囊','pack'],['catalog','装备库','library'],['field','山野记录','trail'],['team','找队友','people']];
const cats=['背负','庇护','睡眠','炊事','服装','配件','补给'];
const catIcon=['pack','tent','sleep','cook','shirt','gear','drop'];
const modes=['基础','穿戴','消耗'];
const colors=['#72bfa9','#aeb3e1','#e6b581'];
const state={page:'packs',me:null,catalog:[],posts:[],team:[],mine:[],openPost:null,invites:[],libraryCat:'全部',search:'',packFilter:'全部',fieldFilter:'全部',teamTab:'people',teamRegion:'',teamPace:'',teamDate:'',online:true};
const actions={};
const app=el('app'),dialog=el('dialog'),modal=el('modal');
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
function revealContent(node){
 if(node && !motionPreference.matches && node.animate){
  const from=node===app?'translateY(10px)':'translateX(9px)';
  node.animate([{opacity:.5,transform:from},{opacity:1,transform:'none'}],{duration:300,easing:'cubic-bezier(.16,1,.3,1)'});
 }
}
function enterPage(page){
 if(document.body.dataset.page!==page){
  document.body.dataset.page=page;
  revealContent(app);
 }
}
const num=v=>Number(v).toLocaleString('zh-CN',{maximumFractionDigits:2});
const kg=g=>(g/1000).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:5,useGrouping:false});
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
const pick=(value,values)=>values.map(x=>`<option${x===value?' selected':''} value="${esc(x)}">${esc(x)}</option>`).join('');
const button=(label,act,key='',cls='btn',ico='')=>`<button type="button" class="${cls}" data-act="${act}" data-key="${esc(key)}">${ico?icon(ico):''}${esc(label)}</button>`;
const ib=(label,act,key,ico)=>`<button type="button" class="iconbtn" title="${esc(label)}" aria-label="${esc(label)}" data-act="${act}" data-key="${esc(key)}">${icon(ico)}</button>`;
const tag=s=>`<span class="tag">${esc(s)}</span>`;
const title=(en,name,action='',sub='')=>`<div class="titlebar"><svg class="summit-trace" viewBox="0 0 260 78" aria-hidden="true" focusable="false"><path pathLength="1" d="M2 72 31 59 43 63 65 43 79 49 105 27 119 38 150 14 164 28 182 22 199 34 223 7 258 25"/></svg><div><div class="over">${en}</div><h1>${name}</h1>${sub?`<p class="sub">${sub}</p>`:''}</div>${action}</div>`;
const empty=(ico,h,p,b='')=>`<div class="empty">${icon(ico)}<h3>${h}</h3><p>${p}</p>${b}</div>`;
const field=(label,html)=>`<label class="field"><span>${label}</span>${html}</label>`;
const inp=(name,value='',max=65,required=true)=>`<input name="${name}" value="${esc(value)}" maxlength="${max}" ${required?'required':''}>`;
const sel=(name,value,opts)=>`<select name="${name}">${pick(value,opts)}</select>`;
const datebox=(name,value= today())=>`<input type="date" name="${name}" value="${esc(value)}" required>`;
const area=(name,value='',max=240,min=0)=>`<textarea name="${name}" maxlength="${max}" minlength="${min}" ${min?'required':''}>${esc(value)}</textarea>`;
const form=(inside,label)=>`<form class="form">${inside}<p class="error" role="alert"></p><button class="btn primary" type="submit">${label}</button></form>`;
function pop(name,html,submit){
  modal.innerHTML=`<div class="between modalhead"><h2>${esc(name)}</h2>${ib('关闭','close','','close')}</div>${html}`;
  dialog.setAttribute('aria-label',name);
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  const f=modal.querySelector('form');
  if(f&&submit) f.onsubmit=async e=>{e.preventDefault();const btn=f.querySelector('[type=submit]');btn.disabled=true;
    try{await submit(Object.fromEntries(new FormData(f)),f);}catch(err){f.querySelector('.error').textContent=err.message;}finally{btn.disabled=false;}};
}
let toastTimer;
function toast(msg){const t=el('toast');t.textContent=msg;t.className='show';clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className='',2900);}
async function api(route,body){
 let r;try {r=await fetch('/api/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'}:{cache:'no-store'});}catch{throw Error('服务暂时不可用，请连接山序服务后重试');}
 const data=await r.json();if(!r.ok)throw Error(data.error||'请求失败');return data;
}
const close=()=>dialog.close();
actions.close=close;
document.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;const fn=actions[b.dataset.act];if(fn)try{await fn(b.dataset.key,b);}catch(err){toast(err.message);}});
dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
function auth(mode='login',next){
 const reg=mode==='register';
 pop(reg?'注册山序账号':'登录山序',form(`${field('昵称','<input name="name" minlength="2" maxlength="24" required autocomplete="username">')}${field('密码','<input name="password" type="password" minlength="8" maxlength="128" required autocomplete="'+(reg?'new-password':'current-password')+'">')}<small>账号用于此山序服务内的投稿、审核与组队。</small>`,reg?'注册并登录':'登录')+`<div class="spaced">${button(reg?'已有账号，去登录':'创建新账号','auth-toggle','','bare')}</div>`,async d=>{
 await api(mode,d);close();await reload();if(next)await next();else toast(reg?'账号已创建':'已登录');});
 actions['auth-toggle']=()=>auth(reg?'login':'register',next);
}
function signed(fn){if(state.me)return fn();auth('login',fn);}
actions.account=()=>{if(!state.me)return auth();pop(state.me.name,`<p class="member-role">${state.me.staff?'工作人员账号':'山友账号'}</p><div class="member-actions">${button('我的投稿','my-posts','','member-action','trail')}${button('组队邀请','inbox','','member-action','message')}</div>${button('退出登录','logout','','btn danger member-logout')}`);};
actions.logout=async()=>{await api('logout',{});close();await reload();toast('已退出账号');};