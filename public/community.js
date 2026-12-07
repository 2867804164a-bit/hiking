'use strict';
const kinds=['经历','路线','交通','装备'];
const labelStatus={peer:'山友审核中',staff:'待工作人员复核',back:'待补充材料',live:'已发布',archived:'已被新版替代'};
const steps={经历:'上传 GPX 与现场照片，经两位山友核对后，进入你的经历档案。',路线:'上传 GPX 与现场照片，说明路段和实地日期。山友初审后由工作人员复核。',交通:'写明实地日期、站点、换乘方式与信息来源。山友初审后由工作人员复核。',装备:'上传规格或称重照片，注明重量包含的部件。两位山友通过后加入公共装备库。'};
const findPost=id=>[...state.posts,...state.mine,state.openPost].find(x=>x?.id===Number(id));
function postCard(p){
 return `<article class="panel card"><div class="between">${tag(p.kind)}<small>${esc(labelStatus[p.status])}</small></div><h3>${esc(p.title)}</h3><small>${icon('pin')} ${esc(p.region)} · ${esc(p.day)}</small><p>${esc(p.body.slice(0,95))}${p.body.length>95?'…':''}</p><div class="wrap">${p.track?tag((p.track.meters/1000).toFixed(1)+' km'):''}${p.hasPhoto?tag('有现场图'):''}${p.previous?tag('修订稿'):''}</div><div class="between cardfoot actions"><small>${summitAvatar(p.uid,p.author,p.tint,p.avatarKey)} ${esc(p.author)} · ${p.approvals}/2 初审</small>${button(p.status==='live'?'查看记录':'查看材料','post-open',p.id,'btn small')}</div></article>`;
}
function drawField(){
 const records=state.posts.filter(p=>p.kind!=='装备'&&(state.fieldFilter==='全部'||p.kind===state.fieldFilter));
 app.innerHTML=title('FIELD RECORDS','山野记录',button('写记录','submit-menu','','btn primary','plus'),'按实地日期查阅山友提交的经历、路线与交通攻略。')+`<div class="tabs">${['全部','经历','路线','交通'].map(k=>button(k,'field-filter',k,'tab '+(state.fieldFilter===k?'on':''))).join('')}</div>`+(records.length?`<div class="cards">${records.map(postCard).join('')}</div>`:`<section class="panel">${empty('trail','还没有已发布的'+(state.fieldFilter==='全部'?'记录':state.fieldFilter),'投稿通过审核后会出现在这里。',button('提交第一条','submit',state.fieldFilter==='全部'?'经历':state.fieldFilter,'btn primary'))}</section>`);
}
actions['field-filter']=v=>{state.fieldFilter=v;drawField();};
actions['submit-menu']=()=>signed(()=>pop('选择投稿类型','<div class="submit-choices">'+kinds.map((k,i)=>button(k+'投稿','submit',k,'submit-choice',['trail','pin','swap','pack'][i])).join('')+'</div>'));
actions.submit=k=>signed(()=>submission(k));
async function compressedPhoto(file){
 if(!file||!file.size)return null;
 if(file.size>12*1024*1024)throw Error('请选择 12 MB 以内的现场图片');
 const url=URL.createObjectURL(file),img=new Image();
 try{img.src=url;await img.decode();const scale=Math.min(1,1200/Math.max(img.width,img.height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.8);
 }catch{throw Error('图片读取失败，请使用 JPG、PNG 或 WebP');}finally{URL.revokeObjectURL(url);}
}
function submission(kind,p={}){
 const gear=kind==='装备',needsTrack=['经历','路线'].includes(kind),own=p.uid===state.me?.id, keep=own&&p.id;
 const hint={经历:'写下实际走过的路段、用时和遇到的情况。',路线:'写明起终点、关键路口、路况和实地核对依据。',交通:'写明出发站、下车点、换乘方式以及班次信息的来源。',装备:'说明称量方式、附件和数据来源。'}[kind];
 const file=(name,accept,required)=>`<input class="evidence-file" name="${name}" type="file" accept="${accept}" ${required?'required':''}>`;
 const trackBox=needsTrack?field('GPX 轨迹'+(keep&&p.track?'（留空沿用）':''),file('gpx','.gpx,application/gpx+xml',!(keep&&p.track))+'<small>3 MB 以内。作者和当前审核人可下载含坐标与时间的核查文件。公开页面展示里程与相对轮廓。</small>'):'';
 const gearBox=gear?`<div class="pair">${field('装备分类',sel('category',p.gear?.category||'配件',cats))}${field('单件重量（克）',`<input type="number" min=".01" max="50000" step=".01" name="grams" value="${esc(p.gear?.grams??'')}" required>`)}</div>${field('称量规格',inp('spec',p.gear?.spec||'',120))}`:'';
 pop((p.id?'修订':'提交')+kind,form(`<div class="notice">${steps[kind]}</div>${field(gear?'装备型号':'标题',inp('title',p.title||''))}<div class="pair">${field(gear?'品牌':'地区 / 山域',inp('region',p.region||'',50))}${field(gear?'核对日期':'实地日期',datebox('day',p.day||today()))}</div>${gearBox}${field('说明',area('body',p.body||'',2400,6)+`<small>${hint}</small>`)}${trackBox}${field((gear?'称重或规格照片':'现场照片')+(keep&&p.hasPhoto?'（留空沿用）':kind==='交通'?'（可选）':''),file('photo','image/jpeg,image/png,image/webp',(needsTrack||gear)&&!(keep&&p.hasPhoto)))}<label class="check"><input name="consent" type="checkbox" required><span>同意山友审核这些材料，并在通过后公开照片、说明和轨迹摘要。</span></label>`,p.id?'提交修订':'提交审核'),async d=>{
 let gpx=null;if(d.gpx?.size){if(d.gpx.size>3*1024*1024)throw Error('GPX 超过 3 MB');gpx=await d.gpx.text();}
 await api('post',{kind,title:d.title,region:d.region,day:d.day,body:d.body,gpx,photo:await compressedPhoto(d.photo),consent:!!d.consent,previous:p.id||null,gear:gear?{grams:Number(d.grams),spec:d.spec,category:d.category}:null});
 close();await go('field');actions['my-posts']();toast('已提交，可从材料详情分享核对链接');});
 modal.querySelector('[name=day]').max=today();
}
function chart(t){return `<figure style="margin:10px 0"><svg class="track" viewBox="0 0 300 120" aria-label="相对轨迹轮廓" role="img">${t.lines.map(s=>`<polyline points="${s.map(([x,y])=>`${Number(x)},${Number(y)}`).join(' ')}" fill="none" stroke="#416b4b" stroke-width="2.8" stroke-linejoin="round"/>`).join('')}</svg><figcaption><small>相对轨迹 · ${num(t.count)} 个记录点 · ${(t.meters/1000).toFixed(2)} km</small></figcaption></figure>`;}
function postDetail(p){
 if(!p)return toast('记录状态已更新，请刷新');
 const u=state.me, own=p.uid===u?.id,reviewable=u&&!own&&(p.status==='peer'||(p.status==='staff'&&u.staff))&&!p.votes.some(v=>v.stage===p.status&&v.reviewerId===u.id);
 const editable=(own&&p.status==='back')||(p.status==='live'&&(own||['路线','交通'].includes(p.kind)));
 let html=`<div class="wrap">${tag(p.kind)}${tag(labelStatus[p.status])}${p.previous?tag('修订 #'+p.previous):''}</div><p class="muted">${esc(p.author)} · ${esc(p.region)} · ${esc(p.day)}</p><p class="entrybody">${esc(p.body)}</p>`;
 if(p.gear)html+=`<p>${tag(p.gear.category)} <b>${weight(p.gear.grams)}</b> · ${esc(p.gear.spec)}</p>`;
 if(p.track)html+=chart(p.track);
 if(p.hasEvidence && u && (own || p.status==='peer' || (u.staff && p.status==='staff')))html+='<p><a href="/api/track?id='+p.id+'" download>下载 GPX 核对位置与记录时间</a></p>';
 if(p.hasPhoto)html+=`<img class="evidencephoto" src="/api/photo?id=${p.id}" alt="投稿人提供的现场或称重照片">`;
 html+=`<hr><strong>审核记录</strong><div class="muted">${p.approvals}/2 位山友通过${['路线','交通'].includes(p.kind)?' · 另需工作人员复核':''}</div>`+p.votes.map(v=>`<div class="note"><b>${esc(v.reviewer)}</b> · ${v.stage==='staff'?'工作人员':'山友'} · ${v.decision==='yes'?'通过':'请补充'}<br>${esc(v.note)}</div>`).join('');
 if(reviewable)html+='<hr>'+form(field('审核意见',area('note','',240,2))+field('结论',sel('decision','通过',['通过','退回补充'])),'确认审核');
 if(own&&['peer','staff'].includes(p.status)){
   const url=new URL(location.pathname,location.origin);url.searchParams.set('post',p.id);url.hash='field';
   html+='<hr>'+field(p.status==='staff'?'将链接发给工作人员复核':'将链接发给其他山友核对','<input aria-label="材料核对链接" readonly value="'+esc(url.href)+'">')+'<small>复制当前地址发给山友；对方登录同一个山序服务后即可核对。</small>';
 }
 if(editable)html+=`<div class="spaced">${button('提交修订','revise',p.id)}</div>`;
 pop(p.title,html,reviewable?async d=>{await api('review',{id:p.id,decision:d.decision==='通过'?'yes':'back',note:d.note});close();await reload();toast('审核意见已记录');}:null);
}
actions['post-open']=id=>postDetail(findPost(id));
actions.revise=id=>signed(()=>{const p=findPost(id);submission(p.kind,p);});
actions['my-posts']=()=>pop('我的投稿',state.mine.length?state.mine.map(postCard).join(''):empty('trail','还没有投稿','提交后可在这里查看每条材料的进度。',button('写记录','submit-menu')));
async function openLinkedPost(id){
 const open=async()=>{try{state.openPost=await api('post?id='+encodeURIComponent(id));postDetail(state.openPost);}catch(e){toast(e.message);}};
 if(state.posts.some(p=>p.id===Number(id))||state.me)await open();else auth('login',open);
}
function editProfile(editing){
 const rows=state.me.registrations||[];
 const p=editing||rows.find(p=>chosenRouteId?p.routeId===chosenRouteId:state.teamRegion&&!p.routeId&&p.region===state.teamRegion)||{};
 const routeId=editing?p.routeId:(chosenRouteId||p.routeId||''),destination=routeById.get(routeId)?.place||(editing?p.region:(state.teamRegion||p.region||''));
 pop('我的组队意向',form(`${field('同行路线',`<select name="routeId">${routeOptions(routeId,'自定目的地，不指定路线')}</select>`)}${field('目的地 / 山域',inp('region',destination,50))}<div class="pair">${field('可出发日期',datebox('start',p.start||today()))}${field('最晚同行日期',datebox('end',p.end||today()))}</div>${field('偏好节奏',sel('pace',p.pace||'匀速',['休闲','匀速','快走']))}${field('同行说明',area('bio',p.bio||'',220))}<div class="notice">开启后，其他山友可以看到你的出行意向、已审经历并发送邀请。</div>`,'开放组队')+(p.region?`<div class="spaced">${button('取消这条登记','profile-off',JSON.stringify([p.key,p.revision]),'btn')}</div>`:''),async d=>{await api('profile',{...d,enabled:true,editKey:p.key,revision:p.revision||0});close();await reload();toast('组队意向已发布');});
 const routeSelect=modal.querySelector('[name=routeId]'),region=modal.querySelector('[name=region]');
 const sync=()=>{const r=routeById.get(routeSelect.value);region.readOnly=!!r;if(r)region.value=r.place;};routeSelect.onchange=sync;sync();
}
actions.profile=()=>signed(editProfile);
actions['profile-off']=async raw=>{const [key,revision]=JSON.parse(raw);await api('profile',{enabled:false,editKey:key,revision});close();await reload();toast('组队展示已关闭');};
function personCard(p){
 const profile=p.profile,trips=p.trips;
 return `<article class="panel card member-card"><div class="wrap">${summitAvatar(p.id,p.name,p.tint,p.avatarKey)}<div><h3>${esc(p.name)}</h3><small>${esc(profile.region)} · ${esc(profile.pace)}${profile.routeId?' · '+esc(routeById.get(profile.routeId)?.name||''):''}</small></div></div><p>${esc(profile.bio||'愿意一起走这段路。')}</p><small>${icon('calendar')} ${esc(profile.start)} 至 ${esc(profile.end)}</small><div class="between cardfoot actions">${button(trips.length+' 条已审经历','person',p.id,'bare')}${button('邀请同行','invite',JSON.stringify([p.id,p.profile.routeId||p.profile.region]),'btn small')}</div></article>`;
}
function peopleList(){
 const my=state.useMyIntent && state.me?.profile;
 const matches=state.team.filter(p=>!chosenRouteId||p.profile.routeId===chosenRouteId).filter(p=>!my||((my.routeId?p.profile.routeId===my.routeId:(p.profile.region.includes(my.region)||my.region.includes(p.profile.region)))&&p.profile.start<=my.end&&p.profile.end>=my.start&&p.profile.pace===my.pace)).filter(p=>p.profile.region.includes(state.teamRegion)&&(!state.teamPace||p.profile.pace===state.teamPace)&&(!state.teamDate||(p.profile.start<=state.teamDate&&p.profile.end>=state.teamDate)));
 el('people-list').innerHTML=matches.length?`<div class="cards">${matches.map(personCard).join('')}</div>`:`<section class="panel">${empty('people','暂时没有符合条件的山友','调整筛选条件，或发布自己的目的地和可出发日期。',button('填写组队意向','profile','','btn primary'))}</section>`;
}
function inviteCard(i){
 const incoming=i.recipient===state.me.id, peer=incoming?i.sender:i.recipient, name=incoming?i.senderName:i.recipientName;
 return `<article class="panel card invitation-card"><div class="between"><div class="invite-peer">${summitAvatar(peer,name,i.tint,i.avatarKey)}<h3>${incoming?"来自":"发给"} ${esc(name)}</h3></div>${tag(i.state)}</div><p>${esc(i.note)}</p>${button('查看对方的已审经历','person',incoming?i.sender:i.recipient,'bare')}${i.reply?`<small>回复 · ${esc(i.reply)}</small>`:''}${incoming&&i.state==='待回复'?button('回复邀请','reply',i.id,'btn small'):''}</article>`;
}
function teamNavigation(){
 const buttons=[['map','路线地图','pin'],['people','同行山友','people'],['inbox','我的邀请','message']];
 return '<nav class="team-navigation" aria-label="组队功能">'+buttons.map(([key,label,ic])=>{
  const current=state.teamTab===key;
  return '<button type="button" data-act="team-tab" data-key="'+key+'" aria-pressed="'+current+'">'+icon(ic)+label+'</button>';
 }).join('')+'</nav>';
}
function myRouteCard(){
 const entries=state.me?.registrations||[];
 return entries.map(p=>{
 const label=routeById.get(p.routeId)?.name||p.region;
 return '<section class="panel pad"><div class="between"><div><small>我登记的行程 · '+(p.end<today()?'已到期':'开放组队')+'</small><h3>'+esc(label)+'</h3><small>'+esc(p.region+' · '+p.start+' 至 '+p.end)+'</small></div>'+button('修改登记','profile-edit-mine',p.key,'btn small')+'</div></section>';}).join('');
}
actions['profile-edit-mine']=key=>{const row=state.me?.registrations.find(p=>p.key===key);if(row)editProfile(row);};
actions['intent-region']=region=>{chosenRouteId='';state.teamRegion=region;state.teamDate='';state.teamPace='';state.useMyIntent=false;state.teamTab='people';drawTeam();};
function registeredPlaces(){
 const people=[...state.team,...(state.me?.registrations||[]).filter(p=>p.end>=today()).map(profile=>({profile}))];
 const groups=new Map();
 for(const {profile:p} of people){const key=p.routeId||p.region;const g=groups.get(key)||{profile:p,n:0};g.n++;groups.set(key,g);}
 if(!groups.size)return '';
 return '<section class="panel pad"><h2>有人登记的行程</h2><div class="chips">'+[...groups.values()].map(({profile:p,n})=>button((routeById.get(p.routeId)?.name||p.region)+' · '+n+' 人',routeById.has(p.routeId)?'route-people':'intent-region',routeById.has(p.routeId)?p.routeId:p.region,'chip')).join('')+'</div></section>';
}
function drawTeam(){
 const people=state.teamTab==='people';
 const heading=teamHeader(false)+teamNavigation()+myRouteCard()+(state.teamTab==='inbox'?'':registeredPlaces());
 if(state.teamTab==='map'){
  app.innerHTML=heading+atlasLayout();
  startAtlas();return;
 }
 stopGlobe();
 app.innerHTML=heading+`<section class="team-match panel pad"><div class="atlas-sectionhead"><h2>${people?'匹配山友':'我的邀请'}</h2>${button('刷新','refresh','','btn small','swap')}</div>`+(people?`<div class="panel pad filters intent-filters">${selectedSummary()}${chosenRouteId?button('登记这条路线','profile','','btn primary'):''}${field('同行路线',`<select id="tr-route">${routeOptions(chosenRouteId,'全部路线')}</select>`)}${state.me?.profile?button(state.useMyIntent?'已按我的意向匹配 · 取消':'按我的意向匹配','match-mine','','btn '+(state.useMyIntent?'primary':'')):''}${field('目的地',`<input id="tr-region" placeholder="输入山域或地区" value="${esc(state.teamRegion)}">`)}${field('同行日期',`<input type="date" id="tr-date" value="${esc(state.teamDate)}">`)}${field('节奏',`<select id="tr-pace">${pick(state.teamPace||'全部',['全部','休闲','匀速','快走'])}</select>`)}</div><div id="people-list"></div>`:!state.me?`<section class="panel">${empty('message','登录后查看邀请','邀请和回复仅对双方可见。',button('登录或注册','account','','btn primary'))}</section>`:state.invites.length?`<div class="cards">${state.invites.map(inviteCard).join('')}</div>`:`<section class="panel">${empty('message','还没有组队邀请','从匹配山友的资料卡发出第一份邀请。')}</section>`)+'</section>';
 if(people){peopleList();el('tr-route').onchange=e=>{const r=routeById.get(e.target.value);if(r)actions['route-people'](r.id);else actions['clear-route']();};el('tr-region').oninput=e=>{state.teamRegion=e.target.value;peopleList();};el('tr-date').onchange=e=>{state.teamDate=e.target.value;peopleList();};el('tr-pace').onchange=e=>{state.teamPace=e.target.value==='全部'?'':e.target.value;peopleList();};}
}
actions['match-mine']=()=>{state.useMyIntent=!state.useMyIntent;if(state.useMyIntent){chosenRouteId=state.me?.profile?.routeId||'';if(chosenRouteId)chosenPlaceId=routeById.get(chosenRouteId)?.placeId||chosenPlaceId;state.teamDate='';state.teamRegion='';state.teamPace='';}drawTeam();};
actions['team-tab']=v=>{
 if(state.teamTab===v)return;
 const indices=['map','people','inbox'],previous=indices.indexOf(state.teamTab),next=indices.indexOf(v);
 state.teamTab=v;drawTeam();
 const bar=app.querySelector('.team-navigation');
 if(!motionPreference.matches && previous>=0 && next>=0){
  bar.style.setProperty('--tab-from','translateX(calc('+previous*100+'% + '+previous*4+'px))');
  bar.classList.add('tab-travel');
 }
 const tab=app.querySelector('.team-navigation [aria-pressed="true"]');tab.focus({preventScroll:true});
 revealContent(app.querySelector('.earth-layout,.team-match'));
};
actions.inbox=()=>{close();state.teamTab='inbox';go('team');};
actions.person=id=>{const member=state.team.find(x=>x.id===Number(id)),invite=state.invites.find(i=>i.sender===Number(id)||i.recipient===Number(id));
 const name=member?.name||(invite?.sender===Number(id)?invite?.senderName:invite?.recipientName);
 if(!name)return toast('未找到此山友');
 const p=member||{name,trips:state.posts.filter(t=>t.kind==='经历'&&t.uid===Number(id)).sort((a,b)=>b.day.localeCompare(a.day)).map(t=>({...t,meters:t.track.meters}))};
 pop(p.name+'的经历档案',`<p class="muted">按实地日期排列 · 仅统计已通过材料审核的经历。</p>${p.trips.map(t=>`<div class="row"><div class="grow"><strong>${esc(t.title)}</strong><small>${esc(t.region)} · ${esc(t.day)} · ${(t.meters/1000).toFixed(2)} km</small></div>${button('查看证据','post-open',t.id,'btn small')}</div>`).join('')||'<p>此山友尚无通过审核的经历。</p>'}${member?button('邀请同行','invite',JSON.stringify([member.id,member.profile.routeId||member.profile.region]),'btn primary'):''}`);};
actions.invite=key=>signed(()=>{const [id,route]=JSON.parse(key);const p=state.team.find(x=>x.id===id&&(x.profile.routeId||x.profile.region)===route);if(!p)return toast('组队意向已更新');pop('邀请 '+p.name,form(field('同行计划与留言',area('note',p.profile.routeId?'想一起走「'+(routeById.get(p.profile.routeId)?.name||p.profile.region)+'」。':'',240,2))+`<small>仅对方可见。可在「我的邀请」中查看回复。</small>`,'发送邀请'),async d=>{await api('invite',{to:p.id,note:d.note});close();state.teamTab='inbox';await reload();toast('邀请已发送');});});
actions.reply=id=>pop('回复组队邀请',form(field('答复',sel('state','已接受',['已接受','已婉拒']))+field('给对方的留言',area('reply')),'发送回复'),async d=>{await api('reply',{id:Number(id),...d});close();await reload();toast('回复已发送');});