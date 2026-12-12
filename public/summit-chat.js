'use strict';
function drawMessages(){
  app.innerHTML=title('CHATS','消息',state.me?button('组队邀请','inbox','','btn small','people'):'')+
    (state.me?'<div class="activity-menu">'+[['收到的赞','check'],['新增关注','people'],['话题回复','message']].map(([name,ic])=>button(name,'summit-activity',name,'activity-tile',ic)).join('')+'</div>':'')+
    '<section class="summit-inbox"><h2>私聊会话</h2><div id="summit-threads">'+(state.me?noticeLoading():empty('message','登录后查看聊天','用Ridgefold 账号与其他山友联系。',button('登录或注册','account','','btn primary')))+'</div></section>';
  if(state.me)loadInbox();
}
let inboxLoad=0;
async function loadInbox(){
  const target=el('summit-threads'),owner=state.me?.id,seq=++inboxLoad;if(!target||!owner)return;
  try{
    const threads=await api('social/inbox');
    if(seq!==inboxLoad||!target.isConnected||state.me?.id!==owner)return;
    let recent=el('recent-chats');
    if(!recent){recent=document.createElement('div');recent.id='recent-chats';app.querySelector('.activity-menu')?.before(recent);}
    recent.innerHTML=threads.slice(0,10).map(p=>'<div>'+summitAvatar(p.id,p.name,p.tint,p.avatarKey)+button(p.name,'summit-chat',p.id,'bare')+'</div>').join('');
    target.innerHTML=threads.length?threads.map(p=>'<div class="summit-thread-row">'+summitAvatar(p.id,p.name,p.tint,p.avatarKey)+'<button class="summit-thread-link" data-act="summit-chat" data-key="'+p.id+'"><span><b>'+esc(p.name)+'</b><small>'+esc(p.body)+'</small></span><span><time>'+esc(stamp(p.created))+'</time>'+(p.unread?'<i aria-label="'+p.unread+'条未读">'+p.unread+'</i>':'')+'</span></button></div>').join(''):empty('message','还没有私聊','在广场或 PARTNERS 页点山友头像，再选「与其聊天」。',button('去广场','summit-explore','','btn primary'));
  }catch(e){loadFailure(target,e,button('重试','summit-inbox'));}
}
actions['summit-inbox']=loadInbox;
actions['summit-activity']=kind=>signed(async()=>{
  pop(kind,'<div id="summit-activity">'+noticeLoading()+'</div>');
  const target=el('summit-activity');
  try{
    const rows=await api('social/activity?scope='+encodeURIComponent(kind));
    if(!target.isConnected)return;
    target.innerHTML=rows.length?rows.map(r=>'<div class="summit-thread-row">'+summitAvatar(r.uid,r.name,r.tint,r.avatarKey)+'<div><b>'+esc(r.name)+'</b>'+(r.pid?button(r.title,'summit-topic',r.pid,'summit-list-link'):'')+(r.body?'<p class="summit-body">'+esc(r.body)+'</p>':'')+'</div></div>').join(''):statusBlock('暂无'+kind);
  }catch(e){loadFailure(target,e,button('重试','summit-activity',kind));}
});
actions['summit-explore']=()=>go('club');
let activeThread=null;
function chatRow(r,owner){
  return '<div class="chat-line '+(r.sender===owner?'sent':'received')+'"><p>'+esc(r.body)+'</p><small>'+esc(stamp(r.created))+'</small></div>';
}
function currentThread(t){
  return activeThread===t&&dialog.open&&t.box.isConnected&&state.me?.id===t.owner;
}
async function refreshThread(t){
  if(!currentThread(t)||t.loading)return;
  t.loading=true;
  try{
    const data=await api('social/thread?id='+t.id);
    if(!currentThread(t))return;
    const nearEnd=t.box.scrollHeight-t.box.scrollTop-t.box.clientHeight<65;
    const last=t.last||0;
    const added=data.rows.filter(r=>r.id>last);
    if(!last||added.length){
      if(!last){t.box.innerHTML='';t.more.hidden=!data.more;t.first=data.rows[0]?.id||0;}
      else if(data.more&&data.rows[0].id>last&&!data.rows.some(r=>r.id===last)){
        // After a long absence the newest window may be disjoint. Older messages remain reachable.
        t.box.innerHTML='';t.first=data.rows[0].id;t.more.hidden=false;
      }
      if(added.length){t.box.insertAdjacentHTML('beforeend',added.map(r=>chatRow(r,t.owner)).join(''));t.last=added[added.length-1].id;}
      if(nearEnd||!last)t.box.scrollTop=t.box.scrollHeight;
    }
    t.status.textContent=data.rows.length?'':'发一条消息，开始聊聊。';
    t.status.hidden=!!data.rows.length;
    const unreadTo=data.rows.filter(r=>r.sender===t.id).pop()?.id||0;
    if(unreadTo>t.read&&!document.hidden){await api('social/read',{id:t.id,through:unreadTo});t.read=unreadTo;if(state.page==='messages')loadInbox();}
  }catch(e){if(currentThread(t)){t.status.hidden=false;t.status.textContent=e.message;}}
  finally{t.loading=false;}
}
actions['summit-chat']=id=>signed(async()=>{
  const peer=Number(id),owner=state.me.id;
  if(peer===owner)return openMember(owner);
  pop('私聊','<div id="chat-loading">'+noticeLoading()+'</div>');
  const pending=el('chat-loading');
  try{
    const {user:p}=await api('social/member?id='+peer);
    if(!pending.isConnected||!dialog.open||state.me?.id!==owner)return;
    pop('与'+p.name+'聊天','<div class="summit-author">'+summitAvatar(p.id,p.name,p.tint,p.avatarKey)+'<b>'+esc(p.name)+'</b></div>'+
      '<button type="button" id="chat-earlier" class="bare" hidden>查看更早消息</button><div id="chat-lines" class="chat-lines" role="log" aria-label="私聊消息" aria-live="polite"></div><small id="chat-status" role="status">正在读取…</small>'+
      form(field('消息',area('body','',1200,1)),'发送消息'),async(d,f)=>{
        if(!currentThread(t))return;
        if(t.draft!==d.body){t.key=crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);t.draft=d.body;}
        await api('social/send',{id:peer,body:d.body,key:t.key});
        if(!currentThread(t))return;
        if(f.elements.body.value===d.body)f.elements.body.value='';
        t.draft=null;await refreshThread(t);t.box.scrollTop=t.box.scrollHeight;if(state.page==='messages')loadInbox();
      });
    const t={id:peer,owner,box:el('chat-lines'),status:el('chat-status'),more:el('chat-earlier'),first:0,last:0,read:0,draft:null};
    activeThread=t;
    t.more.onclick=async()=>{
      t.more.disabled=true;
      try{
        const d=await api('social/thread?id='+peer+'&scope='+t.first);if(!currentThread(t))return;
        const height=t.box.scrollHeight;
        t.box.insertAdjacentHTML('afterbegin',d.rows.map(r=>chatRow(r,owner)).join(''));
        t.first=d.rows[0]?.id||t.first;t.more.hidden=!d.more;t.box.scrollTop+=t.box.scrollHeight-height;
      }catch(e){toast(e.message);}finally{t.more.disabled=false;}
    };
    await refreshThread(t);
  }catch(e){loadFailure(pending,e,button('重试','summit-chat',peer));}
});
dialog.addEventListener('close',()=>{if(!dialog.open)activeThread=null;});
setInterval(()=>{
  if(document.hidden)return;
  if(activeThread&&currentThread(activeThread))refreshThread(activeThread);
  else if(!dialog.open&&state.page==='messages'&&state.me)loadInbox();
},3500);
