'use strict';
const keyStore='trailpack.packs.v1';
let book;
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
const current=()=>book.plans.find(x=>x.id===book.active)||book.plans[0];
const cleanItem=x=>({...x,id:uid(),mode:'基础',qty:1,checked:false});
function fresh(){
  const ids=['3f-tutor-m','blackdeer-nova-1','ms-eagle-199','naturehike-cw400','firemaple-300t','firemaple-petrel-g3','3f-shell-m','nitecore-nu20-classic'];
  const items=ids.map(id=>state.catalog.find(x=>x.id===id)).filter(Boolean).map(x=>cleanItem({...x,catalogId:x.id}));
  items.push({...cleanItem({name:'饮用水',brand:'自备',category:'补给',grams:1000}),mode:'消耗'},
  {...cleanItem({name:'徒步上衣',brand:'自备 · 示例称重',category:'服装',grams:180}),mode:'穿戴'});
  const plan={id:uid(),name:'周末山脊过夜',sample:true,region:'武功山',tag:'两天一夜',items};
  return {version:1,active:plan.id,plans:[plan]};
}
function validateBook(data){
 if(data?.version!==1||!Array.isArray(data.plans)||!data.plans.length||data.plans.length>150)throw Error('无法识别这份行囊备份');
 const seen=new Set();
 for(const p of data.plans){
   if(!p||typeof p.id!=='string'||seen.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>65||typeof p.region!=='string'||typeof p.tag!=='string'||!Array.isArray(p.items)||p.items.length>1500)throw Error('方案格式有误');
   seen.add(p.id); const ids=new Set();
   for(const i of p.items){
    if(!i||typeof i.id!=='string'||ids.has(i.id)||typeof i.name!=='string'||!i.name.trim()||typeof i.brand!=='string'||!cats.includes(i.category)||!modes.includes(i.mode)||!Number.isFinite(i.grams)||i.grams<0||i.grams>100000||!Number.isInteger(i.qty)||i.qty<1||i.qty>999||typeof i.checked!=='boolean')throw Error('装备数据有误');
    ids.add(i.id);
   }
 }
 if(!seen.has(data.active))throw Error('未找到当前方案');
 return data;
}
let bookRevision=0,bookOwner=0,bookBusy=false,bookGeneration=0;
function initPacks(){book=fresh();}
function receiveBook(owner,remote){
 if(book&&bookOwner===owner&&bookRevision===(remote?.revision||0))return;
 bookOwner=owner;bookRevision=remote?.revision||0;book=remote?.book?validateBook(remote.book):fresh();
}
async function change(fn){
 if(bookBusy)throw Error('正在保存上一项修改');
 if(!state.online||!state.me||state.me.id!==bookOwner)throw Error('请先登录并连接服务器');
 const old=typeof structuredClone==='function'?structuredClone(book):JSON.parse(JSON.stringify(book));const freshAccount=bookRevision===0;
 bookBusy=true;++bookGeneration;
 try{
  fn();validateBook(book);
  const changed=book.plans.filter(p=>freshAccount||JSON.stringify(p)!==JSON.stringify(old.plans.find(o=>o.id===p.id)));
  const res=await api('book',{owner:bookOwner,active:book.active,revision:bookRevision,changed});bookRevision=res.revision;
 }catch(e){book=old;throw e;}
 finally{bookBusy=false;++bookGeneration;}
}
const sum=(a,fn)=>a.reduce((n,x)=>n+fn(x),0);
const mass=i=>i.qty*i.grams;
const weight=g=>`${num(g)} g`;
function drawPacks(){
 const p=current(),items=p.items,tot=modes.map(m=>sum(items.filter(i=>i.mode===m),mass)),allW=sum(tot,x=>x),carried=tot[0]+tot[2];
 const count=sum(items,i=>i.qty),packed=sum(items.filter(i=>i.checked),i=>i.qty);
 const catWeights=cats.map(c=>[c,sum(items.filter(i=>i.category===c&&i.mode==='基础'),mass)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
 const shown=items.filter(i=>state.packFilter==='全部'||i.mode===state.packFilter);
 const controls=button('新建方案','plan-new','','btn primary','plus');
 const hero=`<section class="hero"><button class="btn switch small" data-act="plan-switch">${icon('swap')}切换方案</button><div><div class="over">${p.sample?'示例方案':'当前方案'} · PACK LIST</div><h2>${esc(p.name)}</h2><div class="meta"><span class="metaitem">${icon('pin')}${esc(p.region||'未设目的地')}</span><span class="metaitem">${icon('calendar')}${esc(p.tag||'未设标签')}</span></div></div></section>`;
 const summary=`<section class="panel summary"><div class="summary-head"><h2>基础重量</h2>${icon('scale')}</div><div class="weightbig">${kg(tot[0])}<small>kg</small></div><div class="over">BASE WEIGHT</div><div class="stack">${tot.map((n,i)=>`<i style="width:${allW?100*n/allW:0}%;background:${colors[i]}"></i>`).join('')}</div><div class="legend">${modes.map((m,i)=>`<div><i class="dot" style="background:${colors[i]}"></i>${m}<b>${kg(tot[i])} kg</b></div>`).join('')}</div></section>`;
 const rows=shown.map(i=>`<div class="row"><input type="checkbox" data-check="${esc(i.id)}" aria-label="已打包 ${esc(i.name)}" ${i.checked?'checked':''}><span class="catmark c${cats.indexOf(i.category)%4}">${icon(catIcon[cats.indexOf(i.category)])}</span><div class="grow"><strong>${esc(i.name)}</strong><small>${esc(i.brand)} · ${esc(i.category)} · ${i.mode}${i.qty>1?' · ×'+i.qty:''}</small></div><span class="mass">${weight(mass(i))}</span>${ib('编辑 '+i.name,'item-edit',i.id,'edit')}</div>`).join('');
 app.innerHTML=title('PACK PLANNER','我的行囊',controls)+packRidge(false)+`<div class="layout">${hero}${summary}</div><div class="layout content"><section class="panel pad"><div class="sectionhead"><h2>装备清单</h2>${button('添加装备','add-menu','','btn primary small','plus')}</div><div class="chips">${['全部',...modes].map(m=>button(m+(m==='全部'?' '+items.length:''),'pack-filter',m,'chip '+(state.packFilter===m?'on':''))).join('')}</div><div class="list">${rows||empty('pack','清单里还没有这类装备','从公共装备库选一件，或录入自己的实测重量。')}</div></section><aside class="side"><section class="panel pad"><div class="sectionhead"><h2>${icon('check')}打包进度</h2></div><div class="progressnum">${packed} <small>/ ${count} 件</small></div><div class="bar"><i style="width:${count?100*packed/count:0}%"></i></div><div class="between spaced"><small>出发背包重量</small><b>${kg(carried)} kg</b></div><small>基础装备与消耗品合计</small></section><section class="panel pad"><div class="sectionhead"><h2>${icon('chart')}基础重量分布</h2></div>${catWeights.map(([c,n])=>`<div class="breakrow"><div class="between"><span>${c}</span><b>${weight(n)}</b></div><div class="bar"><i style="width:${100*n/tot[0]}%"></i></div></div>`).join('')||'<small>添加基础装备后显示分类。</small>'}</section><section class="panel pad"><h2>方案管理</h2><div class="wrap management">${button('编辑','plan-edit','','btn small','edit')}${button('复制','plan-copy','','btn small','copy')}${button('备份与恢复','backup','','btn small')}</div><small class="spaced" style="display:block">修改会自动保存到当前账号</small></section></aside></div>`;
 app.querySelectorAll('[data-check]').forEach(box=>box.onchange=async()=>{
  const oldRidge=app.querySelector('.pack-ridge');
  const from=oldRidge?.style.getPropertyValue('--packed');
  try{await change(()=>p.items.find(i=>i.id===box.dataset.check).checked=box.checked);}catch(e){toast(e.message);}
  if(state.page!=='packs'||!oldRidge?.isConnected)return;
  drawPacks();
  const ridge=app.querySelector('.pack-ridge');
  if(!ridge||!from||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const to=ridge.style.getPropertyValue('--packed');
  ridge.style.setProperty('--packed',from);
  ridge.getBoundingClientRect();
  ridge.style.setProperty('--packed',to);
 });
}
actions['pack-filter']=m=>{state.packFilter=m;drawPacks();};
actions['plan-switch']=()=>pop('切换方案',book.plans.map(p=>`<div class="row"><div class="grow"><strong>${esc(p.name)}</strong><small>${esc(p.region)} · ${p.items.length} 项</small></div>${button(p.id===book.active?'使用中':'选用','use-plan',p.id,'btn small')}</div>`).join(''));
actions['use-plan']=async id=>{await change(()=>book.active=id);state.packFilter='全部';close();drawPacks();};
function planEditor(mode){
 const old=current(),p=mode==='new'?{name:'',region:'',tag:''}:old;
 pop({new:'新建方案',edit:'编辑方案',copy:'复制方案'}[mode],form(field('方案名称',inp('name',p.name+(mode==='copy'?' · 副本':'')))+field('目的地',inp('region',p.region,50,false))+field('行程标签',inp('tag',p.tag,50,false)),mode==='edit'?'保存修改':'创建方案'),async d=>{
  const name=d.name.trim();if(!name)throw Error('请填写方案名称');
  await change(()=>{let plan=old;if(mode!=='edit'){plan={id:uid(),items:mode==='copy'?old.items.map(i=>({...i,id:uid(),checked:false})):[]};book.plans.push(plan);book.active=plan.id;}Object.assign(plan,{name,sample:false,region:d.region.trim(),tag:d.tag.trim()});});
  state.packFilter='全部';close();drawPacks();toast('方案已保存');});
}
for(const mode of ['new','edit','copy'])actions['plan-'+mode]=()=>planEditor(mode);
actions['add-menu']=()=>pop('添加到「'+current().name+'」',`<div class="form">${button('从公共装备库挑选','goto-catalog','','btn primary','library')}${button('手动录入装备','item-new','','btn','plus')}</div>`);
actions['goto-catalog']=()=>{close();go('catalog');};
function itemEditor(i,existing){
 const x=i||{name:'',brand:'',category:'配件',grams:'',qty:1,mode:'基础'};
 const body=field('装备名称',inp('name',x.name))+field('品牌或来源',inp('brand',x.brand,65,false))+`<div class="pair">${field('装备分类',sel('category',x.category,cats))}${field('重量归属',sel('mode',x.mode||'基础',modes))}</div><div class="pair">${field('单件重量（克）',`<input name="grams" type="number" min="0" max="100000" step="0.01" value="${esc(x.grams)}" required>`)}${field('数量',`<input name="qty" type="number" min="1" max="999" value="${esc(x.qty||1)}" required>`)}</div>`+(x.spec?`<small>参考规格 · ${esc(x.spec)}</small>`:'');
 pop(existing?'编辑装备':'添加装备',form(body,existing?'保存修改':'加入当前方案')+(existing?`<div class="between spaced">${button('从方案移除','delete-item',x.id,'bare')}${button('投稿到公共库','share-item',x.id,'bare')}</div>`:''),async d=>{
 const next={...x,id:existing?x.id:uid(),name:d.name.trim(),brand:d.brand.trim(),category:d.category,grams:Number(d.grams),qty:Number(d.qty),mode:d.mode,checked:existing?x.checked:false};
 await change(()=>{const arr=current().items;if(existing)arr[arr.findIndex(a=>a.id===x.id)]=next;else arr.push(next);});
 close();if(state.page==='packs')drawPacks();toast('已保存到「'+current().name+'」');});
}
actions['item-new']=()=>itemEditor();actions['item-edit']=id=>itemEditor(current().items.find(i=>i.id===id),true);
actions['delete-item']=id=>pop('移除此件装备？',`<p>将从「${esc(current().name)}」的清单移除。</p>${button('确认移除','confirm-del',id,'btn danger')}`);
actions['confirm-del']=async id=>{await change(()=>current().items=current().items.filter(i=>i.id!==id));close();drawPacks();};
actions['share-item']=id=>{const x=current().items.find(i=>i.id===id);signed(()=>submission('装备',{title:x.name,region:x.brand,gear:{grams:x.grams,category:x.category,spec:x.spec||''}}));};
actions.backup=()=>pop('备份与恢复',`<div class="form"><p>导出当前账号的所有方案和勾选状态。导入后会作为新方案加入。</p>${button('下载方案备份','export','','btn primary')}<label class="field">导入Ridgefold JSON 备份<input id="restore" type="file" accept=".json,application/json"></label>${button('导入方案','restore')}</div>`);
actions.export=()=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(book,null,2)],{type:'application/json'}));a.href=url;a.download='Ridgefold行囊-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);};
actions.restore=async()=>{const f=el('restore').files[0];if(!f||f.size>4e6)throw Error('请选择 4 MB 以内的备份');const b=validateBook(JSON.parse(await readLocalText(f)));await change(()=>{for(const p of b.plans)book.plans.push({...p,id:uid(),name:(p.name.slice(0,58)+' · 导入')});book.active=book.plans[book.plans.length-1].id;});close();drawPacks();toast('已导入 '+b.plans.length+' 个方案');};
function allGear(){return state.catalog.concat(state.posts.filter(p=>p.kind==='装备').map(p=>({id:'post-'+p.id,brand:p.region,name:p.title,...p.gear,postId:p.id})));}
const gearPageSize=36;
let gearPage=1;
let newLightGearOnly=false;
const featuredGearBrands=['迪卡侬','凯乐石','始祖鸟','Montbell','拓路者','探路者'];
actions['featured-brand']=brand=>{state.gearBrand=state.gearBrand===brand?'':brand;gearPage=1;drawCatalog();};
actions['gear-photo']=id=>{const p=allGear().find(x=>x.id===id);if(!p?.photo)return;pop(p.name,'<img class="photo-zoom" src="/'+esc(p.photo)+'" alt="'+esc(p.name)+'"><p>'+esc(p.brand)+' · '+esc(p.spec)+'</p>');};
actions['gear-page']=offset=>{gearPage+=Number(offset);catalogCards();revealContent(el('catalog-cards'));el('catalog-controls').scrollIntoView({block:'start'});};
function catalogCards(){
 const records=allGear().filter(x=>(!newLightGearOnly || x.collection==='轻量化增补')&&(!state.gearBrand||state.gearBrand===x.brand)&&(state.libraryCat==='全部'||x.category===state.libraryCat)&&[x.name,x.brand,x.category,x.spec,x.collection,x.sourceType || (x.source ? "品牌资料" : "山友投稿")].join(' ').toLowerCase().includes(state.search.toLowerCase()));
 el('gear-count').textContent=records.length+' 件装备';
 const pages=Math.max(1,Math.ceil(records.length/gearPageSize));gearPage=Math.max(1,Math.min(gearPage,pages));
 const start=(gearPage-1)*gearPageSize,end=Math.min(start+gearPageSize,records.length);
 const controls=pages>1?`<div class="gear-pager">${gearPage>1?button('上一页','gear-page','-1','btn small'):''}<span>${gearPage} / ${pages} 页</span>${gearPage<pages?button('下一页','gear-page','1','btn small'):''}</div>`:'';
 el('gear-pager-top').innerHTML=el('gear-pager-bottom').innerHTML=controls;
 el('catalog-cards').innerHTML=records.slice(start,end).map(x=>`<article class="panel card">${x.photo?'<button class="photo-button" data-act="gear-photo" data-key="'+esc(x.id)+'" aria-label="查看 '+esc(x.name)+' 的大图"><img class="product-photo" loading="lazy" decoding="async" alt="'+esc(x.brand+' '+x.name)+'" src="/'+esc(x.photo)+'"></button>':''}<div class="between"><span class="catmark c${cats.indexOf(x.category)%4}">${icon(catIcon[cats.indexOf(x.category)])}</span>${tag(x.category)}</div><small>${esc(x.brand)}</small><h3>${esc(x.name)}</h3><div class="amt">${x.grams==null?'<small>克重待实测</small>':num(x.grams)+' <small>g</small>'}</div><p class="muted">${esc(x.spec)}</p><div class="between cardfoot actions">${x.source?`<a href="${esc(x.source)}" target="_blank" rel="noopener noreferrer">${esc(x.sourceType||'品牌资料')}</a>`:button('山友分享','post-open',x.postId,'bare')}${button('加入方案','catalog-add',x.id,'btn small','plus')}</div></article>`).join('')||empty('search','没有找到装备','更换关键词，或手动录入这件装备。',button('手动录入','item-new'));
}
function drawCatalog(){
 app.innerHTML=title('GEAR LIBRARY','公共装备库',button('投稿装备','submit','装备','btn primary','plus'),`当前方案 · ${esc(current().name)}`)+`<section id="catalog-controls" class="panel pad"><div class="filters"><label class="searchlabel">${icon('search')}<input id="search" aria-label="搜索装备" placeholder="搜索品牌、型号或装备" value="${esc(state.search)}"></label><select id="gear-brand" aria-label="筛选品牌"><option value="">全部品牌</option>${pick(state.gearBrand,[...new Set(allGear().map(x=>x.brand))].sort((a,b)=>a.localeCompare(b,'zh-CN')))}</select><label class="collection-option"><input id="new-light-gear" type="checkbox" ${newLightGearOnly?'checked':''}>本次轻量化增补</label><small id="gear-count" aria-live="polite"></small></div><div class="chips featured-brands">${featuredGearBrands.map(b=>button(b,'featured-brand',b,'chip '+(state.gearBrand===b?'on':''))).join('')}</div><div class="chips">${['全部',...cats].map(c=>button(c,'lib-cat',c,'chip '+(c===state.libraryCat?'on':''))).join('')}</div></section><div id="gear-pager-top"></div><div class="cards spaced" id="catalog-cards"></div><div id="gear-pager-bottom"></div>`;
 catalogCards();el('new-light-gear').onchange=e=>{newLightGearOnly=e.target.checked;gearPage=1;catalogCards();revealContent(el('catalog-cards'));};el('gear-brand').onchange=e=>{state.gearBrand=e.target.value;gearPage=1;catalogCards();};el('search').oninput=e=>{state.search=e.target.value.trim();gearPage=1;catalogCards();};
}
actions['lib-cat']=c=>{state.libraryCat=c;gearPage=1;drawCatalog();};
actions['catalog-add']=id=>signed(()=>{const x=allGear().find(i=>i.id===id);itemEditor({...x,catalogId:x.id,mode:x.category==='补给'?'消耗':'基础',qty:1});});