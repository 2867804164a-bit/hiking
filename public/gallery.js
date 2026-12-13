'use strict';
// Artwork and dock paths from the supplied Ridgefold Gallery prototype (84ad0ae).
const dockArt=["<svg viewBox=\"0 0 24 24\" class=\"nav-ico w-[21px] h-[21px]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 10.5 12 3l9 7.5\"/><path d=\"M5.5 9.8V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.8\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"nav-ico w-[21px] h-[21px]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"w-4 h-4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"><path d=\"M12 5v14M5 12h14\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"nav-ico w-[21px] h-[21px]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><polygon points=\"16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"nav-ico w-[21px] h-[21px]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"8.5\" r=\"4\"/><path d=\"M4.5 20.5a7.5 7.5 0 0 1 15 0\"/></svg>"];
const toolArt=["<svg viewBox=\"0 0 24 24\" class=\"w-[18px] h-[18px]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 9a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v11H6z\"/><path d=\"M10 5V3h4v2\"/><path d=\"M8 13h8v5H8z\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"w-[18px] h-[18px]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"w-[18px] h-[18px]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"6\" cy=\"19\" r=\"3\"/><path d=\"M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15\"/><circle cx=\"18\" cy=\"5\" r=\"3\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"w-[18px] h-[18px]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m22 2-7 20-4-9-9-4Z\"/><path d=\"M22 2 11 13\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"w-5 h-5 text-[#1B2B12]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"3\"/><circle cx=\"8.5\" cy=\"8.5\" r=\"1.5\"/><path d=\"m21 15-5-5L5 21\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"w-5 h-5 text-[#0A0A0A]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\"><circle cx=\"6\" cy=\"19\" r=\"3\"/><path d=\"M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15\"/><circle cx=\"18\" cy=\"5\" r=\"3\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"w-5 h-5 text-[#0A0A0A]\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><polygon points=\"16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76\"/></svg>", "<svg viewBox=\"0 0 24 24\" class=\"w-5 h-5 text-white relative z-10\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\"><path d=\"M6 7h12l2 13H4L6 7z\"/><path d=\"M9 11a3 3 0 0 1 6 0\"/></svg>"];
const sheet=el('gallery-sheet');
let bloom=false;
const baseWeight=()=>kg(sum(current().items.filter(i=>i.mode==='基础'),mass))+' kg';
function renderSummitNav(page){
 const nav=el('nav');
 if(!nav.childElementCount){
  nav.innerHTML=['home','messages','publish','team','center'].map((id,i)=>{
   const label=['首页','消息','发布','匹配','我的'][i];
   return i===2?'<button type="button" aria-label="发布" title="发布" data-act="publish" class="ring-plus">'+dockArt[i]+'</button>':
    '<a href="#'+id+'" aria-label="'+label+'" title="'+label+'">'+dockArt[i]+'</a>';
  }).join('');
  nav.addEventListener('click',e=>{
   const a=e.target.closest('a');if(!a)return;
   if(a.hash==='#team'&&state.page!=='team')state.teamTab='map';
   if(a.hash===location.hash){e.preventDefault();window.scrollTo(0,0);if(state.page==='team'){state.teamTab='map';drawTeam();}}
  });
 }
 const active=['home','messages','team','center'].includes(page)?page:'home';
 nav.querySelectorAll('a').forEach(a=>a.hash==='#'+active?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 const top=el('gallery-head');
 top.innerHTML='<button aria-label="打开菜单" class="menu-key" data-act="drawer"><i></i><i></i><i></i></button>'+
  (page==='home'?button(bloom?'复原双态对比':'全山唤醒青苔','bloom','','soft-pill'):
   page==='center'?'<a class="soft-pill" href="#packs">管理行囊</a>':button(state.me?.name||'登录','account','','soft-pill'));
}
function closeGallery(){
 document.body.classList.remove('is-drawer','is-publish');
 if(sheet.open)sheet.close();
}
sheet.addEventListener('close',()=>{if(!sheet.open)closeGallery();});
sheet.addEventListener('click',e=>{
 if(e.target.closest('button,a')){closeGallery();return;}
 const r=sheet.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeGallery();
});
function showGallery(kind,html){
 sheet.className=kind+'-sheet';
 sheet.innerHTML=html;
 document.body.classList.add('is-'+kind);
 sheet.showModal();
}
actions['close-gallery']=closeGallery;
actions.drawer=()=>{
 const user=state.me;
 const badge=user?(current().sample?'示例 ':'')+baseWeight():'登录';
 const tools=[['packs','我的行囊',badge],['catalog','公共装备库',num(state.catalog.length)],['tracks','徒步轨迹 GPX',''],['wilderness','雾线来信','邮路']];
 showGallery('drawer','<button class="menu-key" data-act="close-gallery" aria-label="关闭菜单"><i></i><i></i><i></i></button>'+
  '<button data-act="account" class="drawer-user"><span><strong id="sheet-name">'+esc(user?.name||'登录 Ridgefold')+'</strong><small>'+(user?'山友 ID · '+user.id:'注册或登录')+'</small></span><span class="summit-avatar">'+(user?avatarFace(user.id,user.name,user.avatarKey):icon('user'))+'</span></button>'+
  '<nav aria-label="更多功能">'+tools.map(([page,label,b],i)=>'<a href="'+(i===3?'/wilderness.html':'#'+page)+'">'+toolArt[i]+label+(b?'<small>'+esc(b)+'</small>':'')+'</a>').join('')+'</nav>'+
  '<div class="drawer-tail">'+button('设置与离线备份','gallery-settings','','bare','pack')+button(user?'切换账号':'登录或注册',user?'switch-account':'account','','bare','user')+'<small>RIDGEFOLD　'+esc(ridgeUpdates.currentWeb||'')+'</small></div>');
};
actions['switch-account']=()=>pop('切换账号','<p>退出当前账号后，可登录另一位山友的账号。</p>'+button('退出并切换','switch-confirm','','btn primary'));
actions['switch-confirm']=async()=>{await actions.logout();auth();};
actions['gallery-settings']=()=>{pop('设置与离线备份','<p>'+esc(mobileClient.label||'网页端')+' · '+esc(location.host)+'</p><div class="form">'+button('账号管理','account','','btn')+button('复制服务器地址','center-address','','btn')+button('备份与恢复行囊','export-settings','','btn')+'</div>'+ridgeUpdates.settings());ridgeUpdates.show();};
actions['export-settings']=()=>{close();signed(actions.backup);};
actions.publish=()=>showGallery('publish','<div class="between"><h2 id="sheet-name">发布与记录</h2>'+ib('关闭','close-gallery','','close')+'</div><div class="publish-grid">'+
 ['发山野动态','上传 GPX 轨迹','发起匹配意向','记录装备重量'].map((label,i)=>'<button data-act="'+['summit-compose','submit','profile','weigh'][i]+'" data-key="'+(i===1?'经历':'')+'">'+toolArt[4+i]+label+'</button>').join('')+'</div>');
actions.weigh=()=>signed(()=>actions['item-new']());

function packRidge(link){
 const plan=current(),total=sum(plan.items,x=>x.qty),packed=sum(plan.items.filter(x=>x.checked),x=>x.qty);
 const pct=total?100*packed/total:0,tag=link?'a':'section';
 return '<'+tag+(link?' href="#packs"':'')+' class="pack-ridge" style="--packed:'+pct+'%"><div><small>'+(plan.sample?'示例方案':'我的行囊')+' · 基础重量</small><b>'+baseWeight()+'</b></div><span>已打包 '+packed+' / '+total+'</span></'+tag+'>';
}
function passportStats(){
 const tracks=state.mine.filter(p=>p.track&&p.status!=='archived');
 const up=tracks.filter(p=>Number.isFinite(p.track.ascent));
 const metrics=[[num(sum(tracks,p=>p.track.meters)/1000)+' km','轨迹里程'],[up.length?num(sum(up,p=>p.track.ascent))+' m':'—','已测爬升'],[tracks.length,'徒步轨迹']];
 return '<div class="passport">'+metrics.map(([v,label])=>'<div><strong>'+v+'</strong><small>'+label+'</small></div>').join('')+'</div>';
}
function updateFeed(){
 if(state.page==='club')return drawClub();
 if(state.page!=='home')return;
 el('home-channels').innerHTML=['全部','高山徒步','路线交通','轻量装备','山野闲谈'].map(c=>socialButton(c==='路线交通'?'路线实测':c,'summit-circle',c,c===feedView.circle)).join('');
 loadClub();
}
function drawHome(){
 const badge=state.me?(current().sample?'示例 ':'')+baseWeight():'我的行囊';
 app.innerHTML='<section class="gallery-hero"><div class="hero-copy"><h1>RIDGEFOLD</h1><p>轻划下方山岩 · 唤醒今日山野青苔</p><div><a href="#team">▲ '+routePlaces.length+' 个目的地</a><a href="#tracks">'+state.posts.filter(p=>p.track).length+' 条公开轨迹</a><a href="#packs">'+esc(badge)+'</a></div></div>'+
  '<div id="ridge-stage"><img src="/gallery-rock.webp" alt="玄武黑岩山脊"><img id="moss-layer" src="/gallery-moss.webp" alt=""></div></section>'+
  '<section class="home-feed"><div class="between"><h2><a href="#club">Ridgefold 广场</a></h2>'+button('+ 发动态','summit-compose','','black-pill')+'</div><div id="home-channels"></div><div id="club-feed"></div><a href="#club" class="soft-pill">查看全部话题与热门讨论 →</a></section>';
 const stage=el('ridge-stage'),moss=el('moss-layer');
 function mask(value){moss.style.webkitMaskImage=value;moss.style.maskImage=value;}
 const split='linear-gradient(108deg,transparent 40%,#000 54%)';
 const reset=()=>mask(bloom?'none':split);
 reset();
 const paint=e=>{
  const rect=stage.getBoundingClientRect(),at=' at '+(e.clientX-rect.left)+'px '+(e.clientY-rect.top)+'px';
  mask(bloom?'radial-gradient(circle 125px'+at+',transparent 45%,#000 88%)':'radial-gradient(circle 135px'+at+',#000 52%,transparent 90%),'+split);
 };
 stage.onpointerdown=stage.onpointermove=paint;
 stage.onpointerleave=stage.onpointercancel=stage.onpointerup=reset;
 actions.bloom=(_,b)=>{bloom=!bloom;reset();b.textContent=bloom?'复原双态对比':'全山唤醒青苔';};
 updateFeed();
}
function elevationChart(t){
 if(!t.profile?.length)return '<p class="muted">此记录未保存可用的海拔数据。</p>';
 const heights=t.profile.map(p=>p[1]),lo=Math.min(...heights),span=Math.max(1,Math.max(...heights)-lo);
 const points=t.profile.map(([d,h])=>Math.round(300*d/t.meters)+','+(72-Math.round(64*(h-lo)/span))).join(' ');
 return '<div class="altitude"><b>累计爬升 '+num(t.ascent)+' m</b><svg viewBox="0 0 300 80"><polyline points="'+points+'" fill="none" stroke="#5b7e32" stroke-width="2"/></svg><input type="range" aria-label="高程剖面" min="0" max="'+(t.profile.length-1)+'" value="0" data-profile="'+esc(JSON.stringify(t.profile))+'"><output>'+profileLabel(t.profile[0])+'</output></div>';
}
function profileLabel([d,h]){return num(d/1000)+' km · 海拔 '+num(h)+' m';}
document.addEventListener('input',e=>{
 if(e.target.dataset.profile)e.target.nextElementSibling.textContent=profileLabel(JSON.parse(e.target.dataset.profile)[e.target.value]);
});