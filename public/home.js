'use strict';

icons.home='M3 10.5 12 3l9 7.5 M5 9.5V21h5v-7h4v7h5V9.5';
icons.track='M6 5h10a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h10 M5 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4 M19 17a2 2 0 1 0 0 4 2 2 0 1 0 0-4';
let trackScope='public';

function homeShortcut(page,label,detail,symbol){
  return '<a class="home-shortcut" href="#'+page+'"><span class="shortcut-icon">'+icon(symbol)+'</span>'+
    '<strong>'+label+'</strong><small>'+esc(detail)+'</small></a>';
}

function drawHome(){
  const hour=new Date().getHours();
  const greeting=hour<6?'夜深了':hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上好';
  const publicTracks=state.posts.filter(p=>p.track);
  const plan=state.me&&current();
  const packSummary=plan&&!plan.sample?plan.name:'打包清单';
  const nearby=['wugong','huangshan'].map(id=>routePlaces.find(p=>p.placeId===id)).filter(Boolean);
  app.innerHTML='<div class="home-page"><h1 class="home-greeting">'+greeting+'，'+esc(state.me?.name||'山友')+'</h1>'+
    '<div class="home-grid"><section class="home-cover"><img class="home-landscape" src="/season-autumn.jpg" alt="四川稻城亚丁，央迈勇雪峰下的高原草甸和溪流" fetchpriority="high">'+
    '<div class="home-cover-copy"><span>'+icon('pin')+'四川 · 稻城亚丁</span><h2>央迈勇</h2>'+
    button('探索这里的路线','home-place','yading','home-cover-link')+'</div>'+
    button('影像署名','atlas-credits','','home-credit')+'</section>'+
    '<nav class="home-tools" aria-label="行前工具">'+
    homeShortcut('catalog','装备库',num(allGear().length)+' 件装备','library')+
    homeShortcut('packs','我的行囊',packSummary,'pack')+
    homeShortcut('tracks','徒步轨迹',publicTracks.length?num(publicTracks.length)+' 条公开轨迹':'浏览与上传 GPX','track')+
    '</nav></div>'+
    '<section class="home-routes"><div class="home-routes-head"><div><h2>路线地图</h2><p>'+num(routePlaces.length)+' 个目的地 · '+num(state.routes.length)+' 条路线</p></div>'+
    button('打开地图','home-map','','home-map-link','pin')+'</div>'+
    (nearby.length?'<div class="home-destinations">'+nearby.map(p=>button(p.place,'home-place',p.placeId,'home-place-link','trail')).join('')+'</div>':'')+
    '</section></div>';
}

actions['home-place']=async id=>{
  state.teamTab='map';
  await go('team');
  if(state.page==='team')showPlace(id,true);
};
actions['home-map']=()=>{state.teamTab='map';return go('team');};

function drawTracks(){
  const mine=!!state.me&&trackScope==='mine';
  const records=(mine?state.mine:state.posts).filter(p=>p.track);
  const upload=button('上传 GPX','submit','经历','btn primary','plus');
  app.innerHTML=title('GPS TRACKS','徒步轨迹',upload)+
    '<div class="tracks-navigation"><div class="summit-profile-tabs">'+
    socialButton('公开轨迹','tracks-scope','public',!mine)+
    socialButton('我的轨迹','tracks-scope','mine',mine)+'</div>'+
    '<a class="btn small" href="#field">全部山野记录</a></div>'+
    (records.length?'<div class="cards">'+records.map(postCard).join('')+'</div>':
      '<section class="panel">'+empty('track',mine?'还没有上传轨迹':'还没有公开轨迹',
        mine?'上传 GPX 轨迹后，可以在这里查看并随时切换是否公开。':'山友公开分享的轨迹会显示在这里。')+'</section>');
}
actions['tracks-scope']=key=>{
  const select=()=>{trackScope=key;drawTracks();};
  if(key==='mine')return signed(select);
  select();
};
