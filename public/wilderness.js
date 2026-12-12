'use strict';
const E=Expedition, $=id=>document.getElementById(id);
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me=null,revision=0,game=null,catalog=[],byId=new Map(),plans=[],planId='',selected=[],routeId='moss',search='',filter='',limit=24,busy=false,preparing=false;
const offlineFile=!!window.fieldGuide;
const itemPhoto=x=>offlineFile?window.fieldGuide.photos[x.photo]:'/'+x.photo;
function elButton(label,action,key='',cls='ghost'){return '<button type="button" class="'+cls+'" data-do="'+action+'" data-key="'+escapeHtml(key)+'">'+escapeHtml(label)+'</button>';}
async function call(endpoint,body){
 const res=await fetch('/api/'+endpoint,{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 const data=await res.json();if(!res.ok)throw Object.assign(Error(data.error||'未能连接驿站'),{code:res.status});return data;
}
function kit(){const plan=plans.find(x=>x.id===planId);return (plan?plan.items:selected.map(id=>byId.get(id))).map(E.item);}
let water=2500,food=750;
const kg=g=>(g/1000).toFixed(2)+' kg';
const liters=ml=>(ml/1000).toFixed(2)+' L';
function hero(r,title,over,sub){
 return '<section class="hero '+r.id+'"><div class="hero-copy"><div class="eyebrow">'+escapeHtml(over)+'</div><h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(sub)+'</p></div><div class="panorama" role="img" aria-label="山地风景"><span>'+r.season+' / '+r.surface+'</span></div></section>';
}
function trails(r,s){return '<div class="profile"><div class="line"><strong>海拔剖面</strong><small>累计爬升 '+E.slopes(r,0,r.goal).up+' m · 全长 '+r.goal+' km</small></div><canvas id="trail" aria-label="路线海拔与当前位置"></canvas><div class="tagline">'+r.stops.map(x=>'<span>'+escapeHtml(x)+'</span>').join('')+'</div></div>';}
function drawTrail(r,s){
 const c=$('trail');if(!c)return;const w=c.clientWidth,h=c.clientHeight,ratio=window.devicePixelRatio||1;c.width=w*ratio;c.height=h*ratio;const g=c.getContext('2d');g.scale(ratio,ratio);
 const lo=Math.min(...r.heights)-45,hi=Math.max(...r.heights)+70;
 const y=km=>h-6-(E.elevation(r,km)-lo)/(hi-lo)*(h-12),x=km=>5+(w-10)*km/r.goal;
 for(let j=1;j<4;j++){g.beginPath();g.strokeStyle='#dce3df';g.moveTo(0,h*j/4);g.lineTo(w,h*j/4);g.stroke();}
 g.beginPath();g.moveTo(x(0),h);for(let k=0;k<r.heights.length;k++){const km=k*r.goal/(r.heights.length-1);g.lineTo(x(km),y(km));}g.lineTo(x(r.goal),h);g.closePath();g.fillStyle='#cedcd4';g.fill();
 g.beginPath();r.heights.forEach((_,i)=>{const km=i*r.goal/(r.heights.length-1);if(i)g.lineTo(x(km),y(km));else g.moveTo(x(km),y(km));});g.lineWidth=2;g.strokeStyle='#436253';g.stroke();
 const pos=s?.km||0;g.beginPath();g.fillStyle='#ba4c26';g.arc(x(pos),y(pos),4,0,Math.PI*2);g.fill();g.font='11px sans-serif';g.fillText(E.elevation(r,pos)+' m',Math.min(w-50,x(pos)+6),Math.max(12,y(pos)-6));
}
function gearList(){
 const target=$('gear-list');if(!target)return;
 const term=search.trim().toLowerCase(),matches=catalog.filter(x=>(!filter||x.category===filter)&&(x.brand+' '+x.name).toLowerCase().includes(term));
 target.innerHTML=matches.slice(0,limit).map(x=>'<button class="gear-item" data-do="gear" data-key="'+escapeHtml(x.id)+'" aria-pressed="'+selected.includes(x.id)+'"><img loading="lazy" src="'+escapeHtml(itemPhoto(x))+'" alt=""><span><b>'+escapeHtml(x.name)+'</b><small>'+escapeHtml(x.brand)+' · '+escapeHtml(x.category)+'</small></span><span class="grams">'+(x.grams==null?'约 '+E.item(x).grams:x.grams)+' g</span><i>'+ (selected.includes(x.id)?'✓':'＋')+'</i></button>').join('')+(matches.length>limit?elButton('加载更多装备','more'):'')||'<p>没有找到匹配的装备。</p>';
}
function gauge(g){
 const delta=E.CAP-g;
 return '<div class="gauge '+(delta<0?'over':'')+'"><div class="line"><span>总背负</span><strong>'+kg(g)+' <small>/ '+kg(E.CAP)+'</small></strong></div><meter aria-label="总背负" value="'+Math.min(g,E.CAP)+'" max="'+E.CAP+'"></meter><b>'+ (delta<0?'超重 '+kg(-delta)+'，请卸下装备或调减补给':'剩余载重 '+kg(delta))+'</b></div>';
}
function breakdown(p){
 return '<div class="breakdown">'+[['包内装备',kg(p.dry)],['邮袋与配发容器¹',kg(p.base)],['饮水',liters(p.water)],['干粮',p.food+' g'],['燃气',p.fuel+' g'],['穿戴另计',kg(p.worn)]].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>';
}
function summary(){
 const items=kit(),p=E.packing(items,water,food);
 return gauge(p.total)+breakdown(p)+'<small>¹ 含邮袋、容器及必要的配发袋具。方案中标明的饮水和干粮计入补给。'+(items.some(i=>i.estimated)?'所选装备含游戏估重。':'')+'</small><div class="picks">'+items.map((x,i)=>planId?'<span class="pick">'+escapeHtml(x.name)+' ×'+x.qty+'</span>':elButton(x.name+' ×','gear',selected[i],'pick')).join('')+'</div>';
}
function updateLoad(){
 $('summary').innerHTML=summary();const items=kit(),over=E.packing(items,water,food).total>E.CAP,b=document.querySelector('[data-do=start]');
 b.disabled=over||!items.length;b.textContent=over?'超重，暂不能出发':items.length?'接下委托，出发':'请先添加装备';
}
function setup(){
 const r=E.routes.find(x=>x.id===routeId);
 $('story').innerHTML=hero(r,'雾线来信','山野邮路 / 出发准备','选定一条山间邮路，称好行囊，把未寄达的信送到终点。')+
 '<div class="grid"><section class="panel"><h2>选择一条邮路</h2><div class="routes">'+E.routes.map(x=>'<button class="route" data-do="route" data-key="'+x.id+'" aria-pressed="'+(r===x)+'"><small>'+x.season+' · '+x.goal+' km</small><b>'+x.name+'</b></button>').join('')+'</div><p class="brief">'+r.brief+'</p>'+trails(r,null)+
 '<h2>出发称重</h2><div class="ration">'+[['water','配发饮水',500,5000,250,water,liters(water)],['food','配发干粮',250,2000,50,food,food+' g']].map(([id,n,min,max,step,v,label])=>'<label><span>'+n+' <b id="'+id+'-value">'+label+'</b></span><input type="range" aria-label="'+n+'" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'"></label>').join('')+'</div><div id="summary" aria-live="polite"></div>'+elButton('接下委托，出发','start','','primary big')+'<small>'+ (me?'行动存入当前账号':'试玩行程保留在当前页面')+' · 16 kg 为邮局本次任务的背负限额。</small></section>'+
 '<aside class="panel inventory"><div class="line"><h2>装备清单</h2><strong class="counter">'+catalog.length+' 件</strong></div>'+(plans.length?'<label>行囊来源 <select id="plan"><option value="">从图鉴自选</option>'+plans.map(p=>'<option value="'+escapeHtml(p.id)+'" '+(planId===p.id?'selected':'')+'>'+escapeHtml(p.name)+'</option>').join('')+'</select></label>':'')+(planId?'<p>已按账号方案装包。可切换方案或改从图鉴自选。</p>':'<div class="filters"><input id="search" aria-label="搜索装备" placeholder="搜索品牌或型号"><select id="cat" aria-label="装备分类"><option value="">所有分类</option>'+Object.keys(E.effects).map(c=>'<option>'+c+'</option>').join('')+'</select></div><div class="scroll" id="gear-list"></div>')+'</aside></div>';
 if($('search')){$('search').value=search;$('cat').value=filter;gearList();}updateLoad();drawTrail(r,null);
}
const endings={delivered:'投递成功',exhausted:'行程中止',empty:'补给耗尽',returned:'带信折返',stopped:'已结束委托'};
function play(){
 const s=game,r=E.routeOf(s),at=E.stage(s),active=s.status==='active',c=E.conditions(s),event=E.encounter(s);
 const metrics=[['邮路位置',s.km+' / '+r.goal+' km'],['当前海拔',E.elevation(r,s.km)+' m'],['余水',liters(s.water)],['干粮',s.food+' g'],['体力',s.energy+' / 100'],['背负',kg(E.load(s))]];
 const choices=Object.entries(E.actions).filter(([a])=>a!=='home'&&a!=='stop').map(([a,label])=>{
 const d=E.cost(s,a);if(a==='gear')label=event.label;
 return '<button class="choice" data-do="turn" data-key="'+a+'" '+(d.reason?'disabled':'')+'><span><b>'+escapeHtml(label)+'</b><small>'+ (d.reason||((d.km?Math.abs(d.km)+' km · ':'原地 · ')+d.mins+' 分钟 · 水 '+d.water+' mL · 粮 '+d.food+' g'+(d.fuel?' · 气 '+d.fuel+' g':'')))+'</small></span><em>'+ (d.reason?'—':(d.energy>0?'+':'')+d.energy+' 体力')+'</em></button>';
 }).join('');
 const title=active?r.stops[at]:endings[s.status];
 const ending=s.status==='delivered'?r.letter+(s.marks.length===3?' 三处线索拼成了完整的邮路记录。':''):s.status==='returned'?'你沿来路回到起点，把邮袋交还驿站。':'本次行程记录到这里，最后的位置已记入邮路簿。';
 $('story').innerHTML=hero(r,r.name,E.timeLabel(s.minutes)+' / '+(s.returning?'返程':'投递途中'),r.season+' · '+c.sky+' · '+c.temp+' °C · 风速 '+c.wind+' km/h · '+(c.night?'夜间':'白昼'))+
 '<div class="metrics">'+metrics.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div><div class="grid"><section class="panel"><div class="line"><h2>'+title+'</h2><small>'+r.surface+'</small></div><p class="brief">'+(active?r.scenes[at]:ending)+'</p>'+trails(r,s)+(active?'<div class="fieldnote">'+escapeHtml(event.hint)+' <b>'+(event.used?'本段装备行动已完成':event.item?'可用 · '+escapeHtml(event.item.name):'需要 · '+event.tool)+'</b></div><h2>下一步行动</h2>'+choices+'<div class="end-actions">'+(s.returning?'':elButton('带信折返','return-confirm'))+elButton('结束本次委托','stop-confirm')+'</div>':elButton('接下一封信','again','','primary big'))+'</section>'+
 '<aside class="panel"><h2>行程记录</h2><ol class="log">'+s.log.slice().reverse().map(x=>'<li>'+escapeHtml(x)+'</li>').join('')+'</ol><h3>已收录线索 · '+s.marks.length+' / 3</h3><p>'+ (s.marks.map(i=>r.clues[i]).join('、')||'尚未查访')+'</p><details><summary>查看背负明细</summary>'+gauge(E.load(s))+breakdown(s)+s.kit.map(x=>'<p>'+escapeHtml(x.name)+' × '+x.qty+'</p>').join('')+'</details></aside></div>';
 drawTrail(r,s);
}

function show(){document.body.classList.toggle('in-game',!!game&&!preparing);if(game&&!preparing)play();else setup();}
async function move(action){
 let next;
 if(me){try{next=await call('expedition',{action,owner:me.id,revision,route:routeId,planId,gear:selected,supplies:{water,food}});}
 catch(e){if(e.code===409){const latest=await call('expedition');game=latest.game;revision=latest.revision;preparing=false;show();}throw e;}game=next.game;revision=next.revision;}
 else if(action==='start')game=E.start(routeId,kit(),Math.floor(Math.random()*5),{water,food});
 else game=E.step(game,action);
 preparing=false;show();
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-do]');if(!b||busy)return;
 const a=b.dataset.do,k=b.dataset.key;$('notice').textContent='';busy=true;
 try{
 if(a==='gear'){if(selected.includes(k))selected=selected.filter(id=>id!==k);else selected.push(k);updateLoad();gearList();}
 if(a==='more'){limit+=24;gearList();}
 if(a==='route'){routeId=k;setup();}
 if(a==='start'||a==='turn'){await move(a==='start'?a:k);if(a==='start'||game.status!=='active')window.scrollTo(0,0);}
 if(a==='return-confirm'){if(confirm('转身沿原路返回？返程也要步行并消耗补给。'))await move('home');}
 if(a==='stop-confirm'&&confirm('在当前位置结束本次投递？'))await move('stop');
 if(a==='again'){preparing=true;show();window.scrollTo(0,0);}
 }catch(err){$('notice').textContent=err.message;$('notice').scrollIntoView({block:'nearest'});}
 finally{busy=false;}
});
document.addEventListener('input',e=>{
 const id=e.target.id;
 if(id==='water'||id==='food'){
   if(id==='water')water=Number(e.target.value);else food=Number(e.target.value);
   $(id+'-value').textContent=id==='water'?liters(water):food+' g';updateLoad();
 }
 if(id==='search'){search=e.target.value;limit=24;gearList();}
});
document.addEventListener('change',e=>{if(e.target.id==='cat'){filter=e.target.value;limit=24;gearList();}if(e.target.id==='plan'){planId=e.target.value;setup();}});
window.render_game_to_text=()=>JSON.stringify(game&&!preparing?{screen:game.status,route:game.route,turn:game.turn,km:game.km,energy:game.energy,food:game.food,stage:E.stage(game),marks:game.marks,weather:E.conditions(game),time:E.timeLabel(game.minutes),load:E.load(game),water:game.water,actions:E.actions,last:game.log[game.log.length-1]}:{screen:'setup',route:routeId,gear:selected,weight:E.packing(kit(),water,food).total,capacity:E.CAP});
window.advanceTime=()=>{}; // Turns advance only when the player chooses an action.
window.addEventListener('resize',()=>{if($('trail'))drawTrail(game&&!preparing?E.routeOf(game):E.routes.find(r=>r.id===routeId),preparing?null:game);});
async function boot(){
 if(offlineFile){catalog=window.fieldGuide.catalog;document.querySelector('header a').remove();}
 else{
 const [data,user]=await Promise.all([fetch('/catalog.json').then(r=>{if(!r.ok)throw Error('装备图鉴载入失败');return r.json();}),call('me')]);catalog=data;me=user;
 if(!me){
   $('account').textContent='尚未登录';
   $('story').innerHTML=hero(E.routes[0],'雾线来信','山径邮务局','使用Ridgefold 账号登录，行囊和邮路进度会保存在同一台服务器。')+'<section class="panel"><h2>登录后接取委托</h2><a class="primary" href="/#center">前往个人中心登录</a></section>';
   return;
 }
 const [save,book]=await Promise.all([call('expedition'),call('book')]);game=save.game;revision=save.revision;plans=book.book?.plans||[];
 }
 byId=new Map(catalog.map(x=>[x.id,x]));
 selected=['3f-tutor-m','naturehike-cw400','firemaple-300t','3f-shell-m','nitecore-nu20-classic'].filter(id=>byId.has(id));if(!selected.length)selected=[catalog[0].id];
 $('account').innerHTML=me?escapeHtml(me.name):offlineFile?'自由试玩':'<a href="/#center">登录 Ridgefold以保存</a>';show();
}
boot().catch(e=>{$('story').textContent='驿站连接失败。'+e.message+'，请刷新重试。';});
