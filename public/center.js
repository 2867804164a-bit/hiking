'use strict';
let planQuery = '',
  remotePlans = [],
  remoteOwner = 0,
  remoteError = '',
  centerRequest = 0;
function showPlanLists() {
  const target = el('center-plans');
  if (!target) return;
  const query = planQuery.trim().toLowerCase();
  const matches = (p) =>
    [p.name, p.region, p.tag]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query);
  const local = book.plans.filter(matches),
    remote = remotePlans.filter(matches);
  const summary = (name, info, buttons) =>
    '<div class="row center-plan"><div class="grow"><strong>' +
    esc(name) +
    '</strong><small>' +
    esc(info) +
    '</small></div><div class="actions">' +
    buttons +
    '</div></div>';
  target.innerHTML =
    '<section class="panel pad"><h2>本机方案</h2>' +
    local
      .map((p) =>
        summary(
          p.name,
          [
            p.region,
            p.tag,
            p.items.length + ' 项装备',
            p.id === book.active ? '当前使用' : '',
          ]
            .filter(Boolean)
            .join(' · '),
          button('打开', 'center-open', p.id, 'btn small') +
            button('保存到账号', 'center-save', p.id, 'btn small'),
        ),
      )
      .join('') +
    (!local.length ? '<p>没有匹配的本机方案。</p>' : '') +
    '</section><section class="panel pad"><h2>账号方案</h2>' +
    (!state.me
      ? '<p>登录后，可在使用同一服务器的设备上查看已保存的方案。</p>' +
        button('登录账号', 'account')
      : remoteError
        ? '<p>' + esc(remoteError) + '</p>' + button('重新读取', 'center-retry')
        : remoteOwner !== state.me.id
          ? '<p>正在读取…</p>'
          : remote
              .map((p) =>
                summary(
                  p.name,
                  p.count +
                    ' 件 · ' +
                    new Date(p.updated).toLocaleString('zh-CN'),
                  button('取到本机', 'center-load', p.id, 'btn small'),
                ),
              )
              .join('') || '<p>没有匹配的账号方案。</p>') +
    '</section>';
}
async function fetchCenterPlans() {
  const n = ++centerRequest,
    user = state.me?.id;
  if (!user) {
    remoteOwner = 0;
    remotePlans = [];
    remoteError = '';
    showPlanLists();
    return;
  }
  try {
    const list = await api('plans');
    if (n !== centerRequest || user !== state.me?.id) return;
    remotePlans = list;
    remoteOwner = user;
    remoteError = '';
  } catch (e) {
    if (n !== centerRequest || user !== state.me?.id) return;
    remotePlans = [];
    remoteOwner = 0;
    remoteError = e.message;
  }
  showPlanLists();
}
function drawCenter() {
  if (remoteOwner !== state.me?.id) {
    remotePlans = [];
    remoteError = '';
  }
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
      state.me ? esc(state.me.name) : '我的山序',
    ) +
    '<section class="panel pad server-card"><div><small>当前连接的服务器</small><strong>' +
    esc(location.host) +
    '</strong><span>' +
    esc(location.origin) +
    '</span></div>' +
    button('复制地址', 'center-address', '', 'btn small', 'copy') +
    '</section>' +
    '<div class="center-tools"><label class="searchlabel">' +
    icon('search') +
    '<input id="plan-query" aria-label="查找已保存的方案" placeholder="搜索方案名、目的地或标签" value="' +
    esc(planQuery) +
    '"></label>' +
    button('备份与恢复', 'backup', '', 'btn small') +
    '</div><div id="center-plans" class="center-plans"></div>';
  showPlanLists();
  fetchCenterPlans();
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
actions['center-open'] = (id) => {
  if (!book.plans.some((p) => p.id === id)) return;
  change(() => (book.active = id));
  state.packFilter = '全部';
  go('packs');
};
actions['center-save'] = async (id) => {
  if (!state.me) return auth('login', () => go('center'));
  if (state.me.id !== remoteOwner) await fetchCenterPlans();
  if (!state.me || remoteOwner !== state.me.id)
    throw Error('请先连接服务器再保存');
  const p = book.plans.find((x) => x.id === id);
  if (!p) return;
  await api('plan', {
    plan: p,
    revision: remotePlans.find((x) => x.id === id)?.revision || 0,
  });
  await fetchCenterPlans();
  toast('方案已保存到账号');
};
actions['center-retry'] = fetchCenterPlans;
actions['center-load'] = async (id) => {
  const plan = await api('plan?id=' + encodeURIComponent(id));
  change(() => {
    const local = book.plans.find((p) => p.id === id);
    if (local) {
      plan.id = uid();
      plan.name = plan.name.slice(0, 58) + ' · 账号副本';
    }
    book.plans.push(plan);
    book.active = plan.id;
  });
  state.packFilter = '全部';
  go('packs');
};
