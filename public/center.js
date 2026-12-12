'use strict';
let planQuery='';
function showPlanLists(){
 const target=el('center-plans');if(!target)return;
 if(!state.me){target.innerHTML=button('登录查看账号方案','account','','btn primary');return;}
 const list=book.plans.filter(p=>(p.name+' '+p.region+' '+p.tag).toLowerCase().includes(planQuery.trim().toLowerCase()));
 target.innerHTML='<section class="panel pad"><h2>账号行囊</h2>'+list.map(p=>'<div class="row"><div class="grow"><strong>'+esc(p.name)+'</strong><small>'+esc([p.region,p.tag,p.items.length+' 项装备',p.id===book.active?'当前使用':''].filter(Boolean).join(' · '))+'</small></div>'+button('打开','center-open',p.id,'btn small')+'</div>').join('')+(list.length?'':'<p>没有匹配的方案。</p>')+'</section>';
}
function drawCenter() {
  app.innerHTML =
    title(
      'PERSONAL CENTER',
      '个人中心',
      button(
        state.me ? '账号管理' : '登录账号',
        'account',
        '',
        'btn primary',
        'user',
      ),
      state.me ? esc(state.me.name) : '我的 Ridgefold',
    ) +
    '<section class="panel pad server-card"><div><small>当前连接的服务器</small><strong>' +
    esc(location.host) +
    '</strong><span>' +
    esc(location.origin) +
    (mobileClient.label ? '</span><span class="client-version">'+esc(mobileClient.label) : '') +
    '</span></div>' +
    button('复制地址', 'center-address', '', 'btn small', 'copy') +
    '</section>' +
    '<section class="panel pad"><small>徒步文字游戏</small><h2>雾线来信</h2><p>带上你的行囊，走完一条失落的山间邮路。</p><a class="btn primary" href="/wilderness.html">进入游戏</a></section>' +
    '<div class="center-tools"><label class="searchlabel">' +
    icon('search') +
    '<input id="plan-query" aria-label="查找已保存的方案" placeholder="搜索方案名、目的地或标签" value="' +
    esc(planQuery) +
    '"></label>' +
    (state.me?button('备份与恢复', 'backup', '', 'btn small'):'') +
    '</div><div id="center-plans" class="center-plans"></div>';
  showPlanLists();

  el('plan-query').oninput = (e) => {
    planQuery = e.target.value;
    showPlanLists();
  };
}
actions['center-address'] = async () => {
  try {
    await navigator.clipboard.writeText(location.origin);
    toast('已复制服务器地址');
  } catch {
    pop(
      '服务器地址',
      field(
        '选择并复制地址',
        '<input readonly value="' + esc(location.origin) + '">',
      ),
    );
  }
};
actions['center-open'] = async (id) => {
  if (!book.plans.some((p) => p.id === id)) return;
  await change(() => (book.active = id));
  state.packFilter = '全部';
  go('packs');
};
