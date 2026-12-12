'use strict';
const summitCircles=['全部','山野闲谈','高山徒步','轻量装备','路线交通'];
const summitTints=['杉绿','岩橙','湖蓝','暮紫'];
const feedView={circle:'全部',kind:'全部',sort:'最新',page:0};
let accountSection='行囊';
function renderSummitNav(page){
  const nav=el('nav');
  if(!nav.childElementCount){
    nav.setAttribute('aria-label','主导航');
    const primary=['home','team','club','messages','center'];
    const short={home:'首页',team:'PARTNERS',club:'广场',messages:'聊天',center:'我的'};
    nav.innerHTML=primary.map(id=>tabs.find(t=>t[0]===id)).map(([key,label,ic])=>'<a class="nav" href="#'+key+'" aria-label="'+label+'" title="'+label+'">'+icon(ic)+'<span>'+short[key]+'</span></a>').join('');
  }
  for(const link of nav.children){
    const active=link.hash==='#'+(['catalog','packs','field','tracks'].includes(page)?'home':page);
    link.classList.toggle('active',active);
    if(active)link.setAttribute('aria-current',link.hash==='#'+page?'page':'location');else link.removeAttribute('aria-current');
  }
}
function avatarFace(id,name,key){
  const initial=esc(Array.from(name||'山')[0]);
  return initial+(key?'<img class="portrait-image" alt="" decoding="async" src="/api/social/avatar?id='+Number(id)+'&amp;scope='+encodeURIComponent(key)+'">':'');
}
document.addEventListener('error',e=>{if(e.target.matches?.('img.portrait-image'))e.target.remove();},true);
function summitAvatar(id,name,tint,key,edit=false){
  const index=Math.max(0,summitTints.indexOf(tint));
  return '<button class="summit-avatar tone-'+index+'" type="button" data-act="'+(edit?'summit-edit':'summit-member')+'" data-key="'+Number(id)+'" aria-label="'+(edit?'更换我的头像':'查看'+esc(name)+'的主页')+'">'+avatarFace(id,name,key)+'</button>';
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
function deleteTopicButton(t){
  return state.me?.id===t.uid ? button('删除帖子','summit-delete',t.id,'bare topic-delete') : '';
}
function topicCard(t){
  return '<article class="summit-card"><div class="summit-author">'+summitAvatar(t.uid,t.name,t.tint,t.avatarKey)+'<div><b>'+esc(t.name)+'</b><small>'+esc(stamp(t.created))+'</small></div><span class="summit-kind">'+esc(t.kind)+'</span></div>'+
    '<button class="summit-excerpt" data-act="summit-topic" data-key="'+t.id+'"><strong>'+esc(t.title)+'</strong><span>'+esc(t.body)+'</span>'+
    (t.hasPhoto?'<img loading="lazy" alt="山友随帖照片" src="/api/social/photo?id='+t.id+'">':'')+'</button>'+
    '<footer><span>'+esc(t.circle)+'</span><div>'+button('赞 '+t.likes,'summit-like',JSON.stringify([t.id,!t.liked]),t.liked?'bare liked':'bare')+button('回复 '+t.replies,'summit-topic',t.id,'bare','message')+deleteTopicButton(t)+'</div></footer></article>';
}
function drawClub(){
  app.innerHTML='<section class="summit-hero club-hero"><div><h1>广场</h1><p>路线、装备和路上的见闻</p></div>'+button('发话题','summit-compose','','summit-hero-button','plus')+'</section>'+
    '<div class="circle-strip" aria-label="广场频道">'+summitCircles.map((v,i)=>'<button class="channel" data-act="summit-circle" data-key="'+v+'" aria-pressed="'+(v===feedView.circle)+'"><span class="channel-art channel-'+i+'">'+icon(['people','message','trail','pack','pin'][i])+'</span>'+v+'</button>').join('')+'</div>'+
    '<div class="summit-filters"><div>'+['最新','热门'].map(x=>socialButton(x,'summit-sort',x,x===feedView.sort)).join('')+'</div><div>'+['全部','提问','讨论'].map(x=>socialButton(x,'summit-kind',x,x===feedView.kind)).join('')+'</div></div><div id="club-feed">'+statusBlock('正在读取话题…')+'</div>';
  loadClub();
}
let clubRequest=0;
async function loadClub(){
  const request=++clubRequest;
  const target=el('club-feed');if(!target)return;
  const {circle,kind,sort,page}=feedView;
  try{
    const topics=await api('social/feed?scope='+encodeURIComponent([circle,kind,sort].join('|'))+'&id='+page);
    if(!target.isConnected||request!==clubRequest)return;
    if(!topics.length&&page>0){feedView.page=page-1;return loadClub();}
    target.innerHTML=(topics.length?'<div class="summit-feed">'+topics.slice(0,20).map(topicCard).join('')+'</div>':empty('tent','还没有话题','分享一段行程或向山友提问。',button('发话题','summit-compose','','btn primary')))+
      '<div class="summit-pager">'+(page?button('上一页','summit-page',page-1):'')+(topics.length>20?button('下一页','summit-page',page+1):'')+'</div>';
  }catch(e){loadFailure(target,e,button('重试','summit-reload'));}
}
for(const [key,property] of [['summit-circle','circle'],['summit-sort','sort'],['summit-kind','kind']]){
  actions[key]=value=>{feedView[property]=value;feedView.page=0;drawClub();};
}
actions['summit-page']=value=>{feedView.page=Number(value);drawClub();window.scrollTo(0,0);};
actions['summit-reload']=loadClub;
actions['summit-compose']=()=>signed(()=>pop('发广场话题',form(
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
  return '<div class="summit-reply">'+summitAvatar(r.uid,r.name,r.tint,r.avatarKey)+'<div><b>'+esc(r.name)+'</b> <small>'+esc(stamp(r.created))+'</small><p>'+esc(r.body)+'</p></div></div>';
}
async function openTopic(id){
  pop('广场话题','<div id="topic-loading">'+noticeLoading()+'</div>');
  const pending=el('topic-loading');
  try{
    const detail=await api('social/topic?id='+Number(id));if(!pending.isConnected||!dialog.open)return;
    const t=detail.topic;
    pop(t.title,'<div class="summit-author">'+summitAvatar(t.uid,t.name,t.tint,t.avatarKey)+'<div><b>'+esc(t.name)+'</b><small>'+esc(t.circle+' · '+stamp(t.created))+'</small></div></div><p class="summit-body">'+esc(t.body)+'</p>'+
      (t.hasPhoto?'<img class="summit-photo" alt="随帖照片" src="/api/social/photo?id='+t.id+'">':'')+
      button('赞 '+t.likes,'summit-like',JSON.stringify([t.id,!t.liked]),t.liked?'btn small liked':'btn small')+deleteTopicButton(t)+
      '<h3 id="reply-count">回复 · '+t.replies+'</h3><div id="topic-replies" data-topic="'+t.id+'" data-last="'+(detail.rows.at(-1)?.id||0)+'">'+(detail.more?button('更早的回复','summit-earlier-replies',JSON.stringify([t.id,detail.rows[0].id])):'')+(detail.rows.map(replyLine).join('')||statusBlock('还没有回复'))+'</div>'+
      (state.me?form(field('写回复',area('body','',600,1)),'发送回复'):button('登录后回复','summit-login-reply',id,'btn primary')),async d=>{
        await api('social/reply',{id:t.id,body:d.body});await openTopic(t.id);if(state.page==='club')loadClub();
      });
  }catch(e){loadFailure(pending,e,button('重试','summit-topic',id));}
}
actions['summit-topic']=openTopic;
actions['summit-delete']=async(id,trigger)=>{
  if(!state.me || !window.confirm('删除这条帖子？随帖照片、回复和赞也会一起删除。'))return;
  trigger.disabled=true;
  try{
    await api('social/delete-topic',{id:Number(id)});
    if(dialog.open && el('topic-replies')?.dataset.topic===String(id))close();
    if(state.page==='club')await loadClub();
    if(state.page==='center')drawAccountCenter();
    toast('帖子已删除');
  }finally{trigger.disabled=false;}
};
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
   }catch(e){
    if(e.status===404 && list.isConnected && dialog.open){
      pop('帖子已删除',statusBlock('这条帖子已由作者删除。'));
      if(state.page==='club')loadClub();
    }
  }finally{checkingReplies=false;}
},6000);
actions['summit-earlier-replies']=async(key,b)=>{
  const [id,before]=JSON.parse(key);b.disabled=true;
  try{const d=await api('social/topic?id='+id+'&scope='+before);if(b.isConnected)b.outerHTML=(d.more?button('更早的回复','summit-earlier-replies',JSON.stringify([id,d.rows[0].id])):'')+d.rows.map(replyLine).join('');}
  finally{b.disabled=false;}
};
actions['summit-login-reply']=id=>signed(()=>openTopic(id));
function profileHero(p,self){
  return '<section class="summit-hero profile-hero"><div class="profile-id">'+summitAvatar(p.id,p.name,p.tint,p.avatarKey,self)+'<div><h1>'+esc(p.name)+'</h1><small>山友 ID · '+p.id+'</small></div></div></section>'+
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
    pop('山友主页',profileHero(p,self)+'<h3>近期广场话题 · '+p.topics+'</h3>'+memberTopics(d.topics)+'<h3>公开山野记录 · '+p.reports+'</h3>'+reportRows(d.reports));
  }catch(e){loadFailure(pending,e,button('重试','summit-member',id));}
}
function memberTopics(rows){return rows.length?rows.map(t=>button(t.title,'summit-topic',t.id,'summit-list-link')).join(''):statusBlock('暂无广场话题');}
actions['summit-member']=openMember;
actions['summit-follow']=key=>signed(async()=>{const [id,on]=JSON.parse(key);await api('social/follow',{id,on});await openMember(id);});
async function preparePortrait(file){
  if(!file.size||file.size>12*1024*1024)throw Error('请选择 12 MB 以内的图片');
  const image=new Image(),url=URL.createObjectURL(file);
  try{
    image.src=url;await image.decode();
    const side=Math.min(image.naturalWidth,image.naturalHeight);
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,256,256);
    ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,256,256);
    return canvas.toDataURL('image/jpeg',0.88);
  }catch{throw Error('这张图片无法读取，请选择 JPG、PNG 或 WebP 图片');}
  finally{URL.revokeObjectURL(url);}
}
actions['summit-edit']=()=>signed(async()=>{
  const {user:p}=await api('social/member?id='+state.me.id);
  let portraitJob;
  const picker='<div class="portrait-editor"><span id="portrait-preview" class="portrait-preview tone-'+Math.max(0,summitTints.indexOf(p.tint))+'">'+avatarFace(p.id,p.name,p.avatarKey)+'</span>'+
    field('上传头像','<input name="portrait" type="file" accept="image/jpeg,image/png,image/webp"><small>JPG、PNG 或 WebP，最多 12 MB，居中裁成方形。</small>')+'</div>'+
    '<button class="bare" type="button" id="portrait-reset" '+(p.avatarKey?'':'hidden')+'>恢复默认头像</button>';
  pop('编辑个人主页',form(picker+field('个人简介',area('bio',p.bio,160))+field('默认头像颜色',sel('tint',p.tint,summitTints)),'保存主页'),async d=>{
    const result=await portraitJob;
    if(result?.error)throw result.error;
    await api('social/member',{bio:d.bio,tint:d.tint,avatar:result?.value});
    close();await reload();if(state.page!=='center')await openMember(p.id);
  });
  const input=modal.querySelector('[name=portrait]'),preview=el('portrait-preview'),reset=el('portrait-reset'),error=modal.querySelector('.error');
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    const job=preparePortrait(file).then(value=>({value}),error=>({error}));portraitJob=job;
    const result=await job;if(job!==portraitJob||!preview.isConnected)return;
    error.textContent=result.error?.message||'';reset.hidden=false;
    if(!result.error){const img=new Image();img.alt='头像预览';img.className='portrait-image';img.src=result.value;preview.replaceChildren(img);}
  };
  reset.onclick=()=>{portraitJob={value:null};input.value='';preview.textContent=Array.from(p.name)[0];error.textContent='';reset.hidden=true;};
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
    header.innerHTML=profileHero(d.user,true)+'<div class="summit-profile-tabs">'+['行囊','广场','记录','履历'].map(x=>socialButton(x,'summit-account-tab',x,x===accountSection)).join('')+'</div>';
    if(accountSection==='广场')section.innerHTML=memberTopics(d.topics);
    if(accountSection==='记录')section.innerHTML=state.mine.length?state.mine.map(postCard).join(''):statusBlock('还没有发布过山野记录');
    if(accountSection==='履历')section.innerHTML=reportRows(d.trips)+button('查看组队登记','summit-registrations','','btn small');
  }).catch(e=>loadFailure(header,e,button('重新读取主页','summit-account-tab',accountSection)));
  app.append(server,game);
}
actions['summit-account-tab']=key=>{accountSection=key;drawAccountCenter();};
actions['summit-registrations']=()=>{close();state.teamTab='people';go('team');};

