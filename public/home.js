'use strict';

icons.home='M3 10.5 12 3l9 7.5 M5 9.5V21h5v-7h4v7h5V9.5';
icons.track='M6 5h10a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h10 M5 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4 M19 17a2 2 0 1 0 0 4 2 2 0 1 0 0-4';
let trackScope='public';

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
