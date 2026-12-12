'use strict';
let chosenPlaceId='wugong',chosenRouteId='';
let routePlaces=[],routeById=new Map();
const featured={wugong:'summer',yading:'autumn',huangshan:'winter',yoshino:'spring',paine:'south',limides:'west'};
function loadRoutes(routes,applyLink=true){
 state.routes=routes;routeById=new Map(routes.map(r=>[r.id,r]));
 routePlaces=[...new Map(routes.map(r=>[r.placeId,r])).values()];
 if(!applyLink)return;
 const linked=routeById.get(new URLSearchParams(location.search).get('route'));
 const place=routePlaces.find(p=>p.placeId===new URLSearchParams(location.search).get('place'));
 if(!linked&&place){chosenPlaceId=place.placeId;state.teamRegion=place.place;if(Number.isFinite(place.lon)){globeState.lon=place.lon;globeState.lat=place.lat;}}
 if(linked){chosenRouteId=linked.id;chosenPlaceId=linked.placeId;if(Number.isFinite(linked.lon)){globeState.lon=linked.lon;globeState.lat=linked.lat;}}
}
function routeOptions(selected,any){
 return `<option value="">${esc(any)}</option>`+routePlaces.map(p=>`<optgroup label="${esc(p.place)}">${state.routes.filter(r=>r.placeId===p.placeId).map(r=>`<option value="${esc(r.id)}"${selected===r.id?' selected':''}>${esc(r.place+' · '+r.name)}</option>`).join('')}</optgroup>`).join('');
}
function teamHeader(){return title('路线同行','PARTNERS',button('组队意向','profile','','btn primary','edit'));}
function atlasLayout(){
 return `<section class="earth-layout"><div class="earth-card"><div class="earth-head"><div><span class="atlas-kicker">TRAIL ATLAS</span><h2>徒步地球</h2><small class="earth-count">${state.routes.length} 条路线 · ${routePlaces.length} 个目的地</small></div>${button('地点索引','place-index','','earth-tool','search')}</div><div id="globe-stage" class="globe-stage"><canvas id="globe-surface" aria-label="自转的世界地球"></canvas><canvas id="globe-lines" aria-hidden="true"></canvas><div id="globe-pins"></div></div><div class="earth-zoom" role="group" aria-label="地球缩放"><button type="button" id="globe-out" class="earth-tool" aria-label="缩小地球">−</button><output id="globe-level" aria-label="缩放倍数">1×</output><button type="button" id="globe-in" class="earth-tool" aria-label="放大地球">＋</button><button type="button" id="globe-reset" class="earth-tool">复位</button></div><div class="earth-foot"><span>拖动旋转 · 双指或滚轮缩放 · 点地点查看路线</span><button class="earth-tool" data-act="earth-spin" aria-pressed="${!globeState.paused}">${globeState.paused?'开始自转':'暂停自转'}</button></div></div><div id="destination-panel" class="destination-panel" tabindex="-1"></div></section>`;
}
const seasonalNotes={"wugong":["春草染绿山脊","云影掠过高山草甸","山脊上的草浪转金","草坡褪色，山脊可见雾凇"],"yading":["雪山下的草甸渐绿","溪流绕过高原草甸","金色草甸映着央迈勇","山谷呈现冰雪轮廓"],"huangshan":["云气漫过峰林","雨后云海聚散","秋雾衬出岩峰","雪松与群峰交织"],"yoshino":["山樱沿坡层层开放","新绿覆盖林间步道","枫叶渐渐染红","落叶后的枝条勾出山形"],"paine":["山脚新绿初现","长日映亮冰川湖","南山毛榉换上秋色","雪线沿巨塔下移"],"limides":["融雪汇入山湖","山峰与草地隔湖相望","落叶松映在湖畔","积雪覆盖湖盆"]};
function renderDestination(){
 const p=routePlaces.find(x=>x.placeId===chosenPlaceId);if(!p)return;
 const rows=state.routes.filter(r=>r.placeId===p.placeId),photo=featured[p.placeId];
 const northern=Math.floor(((new Date().getMonth()+10)%12)/3),season=(northern+(p.lat<0?2:0))%4;
 const note=seasonalNotes[p.placeId]?.[season];
 el('destination-panel').innerHTML=`<div class="destination-heading ${photo?'photo-'+photo:'terrain-heading'}"><small>${esc(p.province)}</small><h2>${esc(p.place)}</h2><span>${rows.length} 条路线${note?' · '+['春','夏','秋','冬'][season]+'季印象：'+esc(note):''}</span></div><div class="destination-list">${rows.map(r=>{
 const count=state.team.filter(m=>m.profile.routeId===r.id).length;
 return `<article class="dest-route"><h3>${esc(r.name)}</h3><p>${esc(r.via)}</p><div class="between"><a target="_blank" rel="noopener noreferrer" href="${esc(r.source)}">${esc(r.sourceLabel||(r.source.includes('2bulu.com')?'两步路原文':'目的地资料'))}</a>${button(state.online&&count?'查看队友 · '+count+' 人':'找这条线的队友','route-people',r.id,'btn small')}</div></article>`;
 }).join('')}</div><div class="source-foot"><small>点位仅供参考，开放情况以当地公告为准<br><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap 贡献者</a></small>${button('地图与影像','atlas-credits','','bare credit-btn')}</div>`;
}
function startAtlas(){renderDestination();mountGlobe(routePlaces.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)));}
function showPlace(id,center=false){
 const p=routePlaces.find(p=>p.placeId===id);if(!p)return;
 chosenPlaceId=id;chosenRouteId='';state.teamRegion=p.place;state.useMyIntent=false;state.teamTab='map';
 globeState.paused=true;
 if(center&&Number.isFinite(p.lon)){globeState.lon=p.lon;globeState.lat=p.lat;}
 render();
 if(window.innerWidth<=750){el('destination-panel').focus({preventScroll:true});el('destination-panel').scrollIntoView({block:'nearest'});}
}
actions['globe-place']=id=>showPlace(id,true);
actions['earth-spin']=(_,b)=>{globeState.paused=!globeState.paused;b.textContent=globeState.paused?'开始自转':'暂停自转';b.setAttribute('aria-pressed',String(!globeState.paused));currentGlobe?.restart();};
actions['place-index']=()=>openPlaceIndex(routePlaces);
function openPlaceIndex(places,group=false){
 const canZoom=group&&globeState.zoom<maxGlobeZoom;
 pop('地点与路线',`<div class="form">${canZoom?button('放大这片区域','globe-zoom-group',places.map(p=>p.placeId).join('|'),'btn small'):''}${field('搜索地点或路线','<input id="place-search" type="search" placeholder="例如：武功山、珍珠海">')}<div id="place-results"></div></div>`);
 const fill=()=>{
  const q=el('place-search').value.trim().toLowerCase(),hits=new Map();
  for(const r of state.routes){
   if((r.place+r.province+r.name+r.via).toLowerCase().includes(q)&&!hits.has(r.placeId))hits.set(r.placeId,r.name);
  }
  el('place-results').innerHTML=places.filter(p=>hits.has(p.placeId)).map(p=>`<div class="row"><div class="grow"><strong>${esc(p.place)}</strong><small>${esc(p.province)}${q?' · '+esc(hits.get(p.placeId)):''}</small></div>${button('查看路线','indexed-place',p.placeId,'btn small')}</div>`).join('')||'<p>没有匹配的地点或路线</p>';
 };fill();el('place-search').oninput=fill;
}
actions['globe-group']=ids=>{const keys=new Set(ids.split('|'));openPlaceIndex(routePlaces.filter(p=>keys.has(p.placeId)),true);};
actions['globe-zoom-group']=ids=>{const keys=new Set(ids.split('|')),places=routePlaces.filter(p=>keys.has(p.placeId));close();if(places.length)currentGlobe?.zoomGroup(places);};
actions['indexed-place']=id=>{close();showPlace(id,true);};
function selectedSummary(){
 const r=routeById.get(chosenRouteId);
 if(!r&&state.teamRegion)return `<div class="route-picked"><strong>目的地 · ${esc(state.teamRegion)}</strong>${button('清除地点','clear-route','','bare')}</div>`;
 return r?`<div class="route-picked"><strong>${esc(r.place)} · ${esc(r.name)}</strong>${button('清除路线','clear-route','','bare')}</div>`:'';
}
actions['route-people']=id=>{
 const r=routeById.get(id);if(!r)return;
 chosenRouteId=id;chosenPlaceId=r.placeId;state.teamTab='people';state.teamRegion='';state.teamDate='';state.teamPace='';state.useMyIntent=false;
 render();document.querySelector('.team-match')?.scrollIntoView({block:'start'});
};
actions['clear-route']=()=>{chosenRouteId='';state.teamRegion='';render();document.querySelector('.team-match')?.scrollIntoView({block:'start'});};
actions['atlas-credits']=async()=>{
 const response=await fetch('/season-credits.txt');if(!response.ok)throw Error('影像署名暂时无法读取');const source=await response.text();
 const lines=source.split(/\r?\n/).filter(line=>!/^文件 |^作品 |参考点|登记的拍摄点/.test(line));
 const content=lines.map(line=>esc(line).replace(/https?:\/\/[^\s]+/g,url=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+(url.includes('creativecommons')?'授权条款':'查看原图')+'</a>')).join('\n');
 pop('影像与地图来源','<p>世界陆地与水系来自 <a href="https://www.naturalearthdata.com/downloads/10m-physical-vectors/" target="_blank" rel="noopener noreferrer">Natural Earth</a> 公共领域数据。部分路线经 Waymarked Trails 查询，来自 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap 贡献者</a>，按 ODbL 许可提供。<a href="/routes.json" download>下载路线数据</a>（编号 osm-r 开头为地图路线）。里程为图示路段估算，不作为实时导航。</p><hr><div class="entrybody">'+content+'</div>');
};

