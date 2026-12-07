'use strict';
const summitCircles=['全部','山野闲谈','高山徒步','轻量装备','路线交通'];
const summitTints=['杉绿','岩橙','湖蓝','暮紫'];
const feedView={circle:'全部',kind:'全部',sort:'最新',page:0};
let accountSection='行囊';
function renderSummitNav(page){
  const nav=el('nav');
  if(!nav.childElementCount){
    nav.setAttribute('aria-label','主导航');
    const short={packs:'行囊',catalog:'装备',field:'记录',team:'组队',club:'社区',messages:'消息',center:'我的'};
    nav.innerHTML=tabs.map(([key,label,ic])=>'<a class="nav" href="#'+key+'" aria-label="'+label+'" title="'+label+'">'+icon(ic)+'<span>'+short[key]+'</span></a>').join('');
  }
  for(const link of nav.children){
    const active=link.hash==='#'+page;
    link.classList.toggle('active',active);
    if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
}
function summitAvatar(id,name,tint){
  const index=Math.max(0,summitTints.indexOf(tint));
  return '<button class="summit-avatar tone-'+index+'" type="button" data-act="summit-member" data-key="'+Number(id)+'" aria-label="查看'+esc(name)+'的主页">'+esc(Array.from(name||'山')[0])+'</button>';
}
function stamp(v){
  const date=new Date(String(v).replace(' ','T')+'Z');
  return Number.isNaN(+date)?'':date.toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
}
function socialButton(label,action,key,on=false){
  return '<button type="button" class="summit-chip" data-act="'+action+'" data-key="'+esc(key)+'" aria-pressed="'+on+'">'+esc(label)+'</button>';
}
function statusBlock(text){return '<p class="summit-status" role="status">'+esc(text)+'</p>';}
function loadFailure(target,error,retry){
  if(target.isConnected)target.innerHTML=statusBlock(error.message)+retry;
}
function topicCard(t){
  return '<article class="summit-card"><div class="summit-author">'+summitAvatar(t.uid,t.name,t.tint)+'<div><b>'+esc(t.name)+'</b><small>'+esc(stamp(t.created))+'</small></div><span class="summit-kind">'+esc(t.kind)+'</span></div>'+
    '<button class="summit-excerpt" data-act="summit-topic" data-key="'+t.id+'"><strong>'+esc(t.title)+'</strong><span>'+esc(t.body)+'</span>'+
    (t.hasPhoto?'<img loading="lazy" alt="山友随帖照片" src="/api/social/photo?id='+t.id+'">':'')+'</button>'+
    '<footer><span>'+esc(t.circle)+'</span><div>'+button('赞 '+t.likes,'summit-like',JSON.stringify([t.id,!t.liked]),t.liked?'bare liked':'bare')+button('回复 '+t.replies,'summit-topic',t.id,'bare','message')+'</div></footer></article>';
}
function drawClub(){
  app.innerHTML='<section class="summit-hero club-hero"><div><h1>山友社区</h1><p>路线、装备和路上的见闻</p></div>'+button('发话题','summit-compose','','summit-hero-button','plus')+'</section>'+
    '<div class="circle-strip" aria-label="社区频道">'+summitCircles.map((v,i)=>'<button class="channel" data-act="summit-circle" data-key="'+v+'" aria-pressed="'+(v===feedView.circle)+'"><span class="channel-art channel-'+i+'">'+icon(['people','message','trail','pack','pin'][i])+'</span>'+v+'</button>').join('')+'</div>'+
    '<div class="summit-filters"><div>'+['最新','热门'].map(x=>socialButton(x,'summit-sort',x,x===feedView.sort)).join('')+'</div><div>'+['全部','提问','讨论'].map(x=>socialButton(x,'summit-kind',x,x===feedView.kind)).join('')+'</div></div><div id="club-feed">'+statusBlock('正在读取话题…')+'</div>';
  loadClub();
}
async function loadClub(){
  const target=el('club-feed');if(!target)return;
  const {circle,kind,sort,page}=feedView;
  try{
    const topics=await api('social/feed?scope='+encodeURIComponent([circle,kind,sort].join('|'))+'&id='+page);
    if(!target.isConnected)return;
    target.innerHTML=(topics.length?'<div class="summit-feed">'+topics.slice(0,20).map(topicCard).join('')+'</div>':empty('tent','还没有话题','分享一段行程或向山友提问。',button('发话题','summit-compose','','btn primary')))+
      '<div class="summit-pager">'+(page?button('上一页','summit-page',page-1):'')+(topics.length>20?button('下一页','summit-page',page+1):'')+'</div>';
  }catch(e){loadFailure(target,e,button('重试','summit-reload'));}
}
for(const [key,property] of [['summit-circle','circle'],['summit-sort','sort'],['summit-kind','kind']]){
  actions[key]=value=>{feedView[property]=value;feedView.page=0;drawClub();};
}
actions['summit-page']=value=>{feedView.page=Number(value);drawClub();window.scrollTo(0,0);};
actions['summit-reload']=loadClub;
actions['summit-compose']=()=>signed(()=>pop('发社区话题',form(
  '<div class="pair">'+field('频道',sel('circle',feedView.circle==='全部'?'山野闲谈':feedView.circle,summitCircles.slice(1)))+field('类型',sel('kind',feedView.kind==='提问'?'提问':'讨论',['讨论','提问']))+'</div>'+
  field('标题',inp('title','',80))+field('正文',area('body','',1600,1))+field('随帖照片（可选）','<input type="file" name="photo" accept="image/jpeg,image/png,image/webp">'),'发布话题'),async d=>{
    const r=await api('social/topic',{...d,photo:await compressedPhoto(d.photo)});
    feedView.circle=d.circle;feedView.kind='全部';feedView.sort='最新';feedView.page=0;drawClub();await openTopic(r.id);
  }));
actions['summit-like']=key=>signed(async()=>{
  const [id,on]=JSON.parse(key);await api('social/like',{id,on});
  if(dialog.open&&el('topic-replies'))await openTopic(id);
  if(state.page==='club')await loadClub();if(state.page==='center')drawAccountCenter();
});
const noticeLoading=()=>statusBlock('正在读取…');
function replyLine(r){
  return '<div class="summit-reply">'+summitAvatar(r.uid,r.name,r.tint)+'<div><b>'+esc(r.name)+'</b> <small>'+esc(stamp(r.created))+'</small><p>'+esc(r.body)+'</p></div></div>';
}
async function openTopic(id){
  pop('社区话题','<div id="topic-loading">'+noticeLoading()+'</div>');
  const pending=el('topic-loading');
  try{
    const detail=await api('social/topic?id='+Number(id));if(!pending.isConnected||!dialog.open)return;
    const t=detail.topic;
    pop(t.title,'<div class="summit-author">'+summitAvatar(t.uid,t.name,t.tint)+'<div><b>'+esc(t.name)+'</b><small>'+esc(t.circle+' · '+stamp(t.created))+'</small></div></div><p class="summit-body">'+esc(t.body)+'</p>'+
      (t.hasPhoto?'<img class="summit-photo" alt="随帖照片" src="/api/social/photo?id='+t.id+'">':'')+
      button('赞 '+t.likes,'summit-like',JSON.stringify([t.id,!t.liked]),t.liked?'btn small liked':'btn small')+
      '<h3 id="reply-count">回复 · '+t.replies+'</h3><div id="topic-replies" data-topic="'+t.id+'" data-last="'+(detail.rows.at(-1)?.id||0)+'">'+(detail.more?button('更早的回复','summit-earlier-replies',JSON.stringify([t.id,detail.rows[0].id])):'')+(detail.rows.map(replyLine).join('')||statusBlock('还没有回复'))+'</div>'+
      (state.me?form(field('写回复',area('body','',600,1)),'发送回复'):button('登录后回复','summit-login-reply',id,'btn primary')),async d=>{
        await api('social/reply',{id:t.id,body:d.body});await openTopic(t.id);if(state.page==='club')loadClub();
      });
  }catch(e){loadFailure(pending,e,button('重试','summit-topic',id));}
}
actions['summit-topic']=openTopic;
let checkingReplies=false;
setInterval(async()=>{
  const list=el('topic-replies');
  if(!list||!dialog.open||document.hidden||checkingReplies)return;
  checkingReplies=true;
  try{
    const d=await api('social/topic?id='+list.dataset.topic);
    if(!list.isConnected||!dialog.open)return;
    const last=Number(list.dataset.last),added=d.rows.filter(r=>r.id>last);
    if(!added.length)return;
    if(d.more&&d.rows[0].id>last){
      list.innerHTML=button('更早的回复','summit-earlier-replies',JSON.stringify([d.topic.id,d.rows[0].id]));
    }else list.querySelector('.summit-status')?.remove();
    list.insertAdjacentHTML('beforeend',added.map(replyLine).join(''));
    list.dataset.last=added.at(-1).id;el('reply-count').textContent='回复 · '+d.topic.replies;
  }catch{/* Keep the draft and retry when the connection recovers. */}finally{checkingReplies=false;}
},6000);
actions['summit-earlier-replies']=async(key,b)=>{
  const [id,before]=JSON.parse(key);b.disabled=true;
  try{const d=await api('social/topic?id='+id+'&scope='+before);if(b.isConnected)b.outerHTML=(d.more?button('更早的回复','summit-earlier-replies',JSON.stringify([id,d.rows[0].id])):'')+d.rows.map(replyLine).join('');}
  finally{b.disabled=false;}
};
actions['summit-login-reply']=id=>signed(()=>openTopic(id));
function profileHero(p,self){
  return '<section class="summit-hero profile-hero"><div class="profile-id">'+summitAvatar(p.id,p.name,p.tint)+'<div><h1>'+esc(p.name)+'</h1><small>山友 ID · '+p.id+'</small></div></div></section>'+
    '<section class="summit-profile-info"><p>'+esc(p.bio||'这位山友还没有填写简介。')+'</p><div class="summit-stats">'+[[p.following,'关注'],[p.fans,'粉丝'],[p.likes,'获赞']].map(([n,l])=>'<span><b>'+n+'</b>'+l+'</span>').join('')+'</div>'+
    '<div class="wrap">'+(self?button('编辑主页','summit-edit','','btn small','edit'):
      button('与其聊天','summit-chat',p.id,'btn primary','message')+button(p.followed?'已关注':'关注山友','summit-follow',JSON.stringify([p.id,!p.followed]),'btn small'))+'</div></section>';
}
function reportRows(reports){
  return reports.length?reports.map(r=>button(r.title+' · '+r.region,'summit-report',r.id,'summit-list-link')).join(''):statusBlock('暂无公开山野记录');
}
actions['summit-report']=id=>openLinkedPost(id);
async function openMember(id){
  pop('山友主页','<div id="member-loading">'+noticeLoading()+'</div>');
  const pending=el('member-loading');
  try{
    const d=await api('social/member?id='+Number(id));if(!pending.isConnected||!dialog.open)return;
    const p=d.user,self=p.id===state.me?.id;
    pop('山友主页',profileHero(p,self)+'<h3>近期社区话题 · '+p.topics+'</h3>'+memberTopics(d.topics)+'<h3>公开山野记录 · '+p.reports+'</h3>'+reportRows(d.reports));
  }catch(e){loadFailure(pending,e,button('重试','summit-member',id));}
}
function memberTopics(rows){return rows.length?rows.map(t=>button(t.title,'summit-topic',t.id,'summit-list-link')).join(''):statusBlock('暂无社区话题');}
actions['summit-member']=openMember;
actions['summit-follow']=key=>signed(async()=>{const [id,on]=JSON.parse(key);await api('social/follow',{id,on});await openMember(id);});
actions['summit-edit']=()=>signed(async()=>{
  const {user:p}=await api('social/member?id='+state.me.id);
  pop('编辑个人主页',form(field('个人简介',area('bio',p.bio,160))+field('头像颜色',sel('tint',p.tint,summitTints)),'保存主页'),async d=>{
    await api('social/member',d);close();if(state.page==='center')drawAccountCenter();else await openMember(p.id);
  });
});
function drawAccountCenter(){
  drawCenter();
  if(!state.me)return;
  const tool=app.querySelector('.center-tools'),plans=el('center-plans'),server=app.querySelector('.server-card'),game=app.querySelector('a[href="/wilderness.html"]').closest('section');
  const oldTitle=app.querySelector('.titlebar');oldTitle.remove();
  const header=document.createElement('div');app.prepend(header);
  const section=document.createElement('section');section.className='summit-account-section';
  header.after(section);section.append(tool,plans);
  if(accountSection!=='行囊')section.innerHTML=noticeLoading();
  const id=state.me.id;
  header.innerHTML=noticeLoading();
  api('social/member?id='+id).then(d=>{
    if(!header.isConnected||state.me?.id!==id)return;
    header.innerHTML=profileHero(d.user,true)+'<div class="summit-profile-tabs">'+['行囊','社区','投稿','履历'].map(x=>socialButton(x,'summit-account-tab',x,x===accountSection)).join('')+'</div>';
    if(accountSection==='社区')section.innerHTML=memberTopics(d.topics);
    if(accountSection==='投稿')section.innerHTML=state.mine.length?state.mine.map(postCard).join(''):statusBlock('还没有提交过山野记录');
    if(accountSection==='履历')section.innerHTML=reportRows(d.trips)+button('查看组队登记','summit-registrations','','btn small');
  }).catch(e=>loadFailure(header,e,button('重新读取主页','summit-account-tab',accountSection)));
  app.append(server,game);
}
actions['summit-account-tab']=key=>{accountSection=key;drawAccountCenter();};
actions['summit-registrations']=()=>{close();state.teamTab='people';go('team');};

