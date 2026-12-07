'use strict';
const Expedition = (() => {
  const routes = [
    {id:'moss',name:'苔原旧邮道',label:'入门',photo:'season-summer.jpg',goal:10,
     brief:'信封里夹着一枚压扁的蕨叶。你答应在溪谷涨水以前，把它送回山那边的木屋。',
     stops:['杉木坡','倒木溪','蕨叶邮所'],scenes:['起点的木牌歪向林子。一排新脚印通往高处，溪边的长路上还能看见旧邮标。','一棵倒木横在溪上。树皮上刻着半枚邮戳，另一半像是被谁带走了。','树林尽头冒出一截红烟囱。屋檐下的风铃已经锈住，信箱却刚刚刷过漆。'],
     clues:['木牌背面的寄件人缩写','藏在树洞里的半枚邮戳','蕨叶邮所的旧门牌'],letter:'收信人把蕨叶摊在旧地图上。那是他母亲标过的最后一条路。'},
    {id:'mist',name:'白雾观测线',label:'进阶',photo:'season-autumn.jpg',goal:14,
     brief:'一个停用的观测站，昨晚又亮起了一盏灯。你的行囊里是一封迟了七年的值班交接信。',
     stops:['雾杉哨','石海','白塔'],scenes:['雾杉哨的钟停在四点。低处传来水声，高一些的踏石上留着粉笔号。','碎石上躺着一只百叶箱，里面的记录纸仍被石块压着。云底正在降下来。','白塔时隐时现，塔门前排着一圈空玻璃瓶。最高的瓶子里插着一根松枝。'],
     clues:['雾杉哨的值班表','最后一页云量记录','写在瓶底的回信地址'],letter:'守塔人读到最后一行，把灯转向山谷。许多年没有交接的那一班，终于结束了。'},
    {id:'snow',name:'雪隘末班邮',label:'挑战',photo:'season-winter.jpg',goal:18,
     brief:'末班邮车没有越过雪隘。你在车站签下名字，替司机走完最后一程。',
     stops:['白桦站','风口石墙','蓝窗客栈'],scenes:['白桦站外只剩一对窄窄的车辙。站长把邮袋递出来，雪又盖住了回程的脚印。','风口的石墙背面贴着褪色的班次表。有一行字是今天才写上去的。','雪坡下，蓝色窗框在暮光里亮得出奇。有人用手掌擦开一扇结霜的窗。'],
     clues:['邮车的铜号码牌','风口遗失的车票','蓝窗上的童年刻痕'],letter:'客栈主人认出了司机的字。她把门旁那盏等车的灯，第一次提进了屋里。'}
  ];
const terrains=[
    {season:'初夏',surface:'林地与土径',heights:[860,940,1050,980,1100,990,930],base:18,winter:false,rough:1,sunrise:340,sunset:1150},
    {season:'深秋',surface:'山脊与碎石坡',heights:[1450,1600,1780,1710,1900,2030,1830],base:10,winter:false,rough:1.16,sunrise:395,sunset:1060},
    {season:'隆冬',surface:'积雪与风口',heights:[1850,1990,2130,2230,2390,2290,2040],base:-4,winter:true,rough:1.4,sunrise:435,sunset:1010}
  ];
  routes.forEach((r,i)=>Object.assign(r,terrains[i]));
  const CAP=16000,mail=240,containers=210;
  const estimates={'背负':850,'庇护':1200,'睡眠':750,'炊事':350,'服装':320,'配件':160,'补给':400};
  const effects={'背负':'背包自重计入负重','庇护':'有遮蔽时休息更充分','睡眠':'保温装备影响露营恢复','炊事':'炉具配燃料可热餐','服装':'防雨或保温取决于品类','配件':'照明装备支持夜行','补给':'食物与饮水会逐步消耗'};
  const actions={walk:'按邮标行进',push:'加快步速',search:'停步查访',camp:'休息半小时',sleep:'宿营至清晨',gear:'使用现场装备',home:'转入返程',stop:'结束委托'};
  const routeOf=s=>routes.find(r=>r.id===s.route);
  const stage=s=>Math.min(2,Math.floor(s.km*3/routeOf(s).goal));
  const weight=kit=>kit.reduce((a,x)=>a+x.grams*x.qty,0);
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function item(raw){
    const estimated=raw.estimated===true||!Number.isFinite(raw.grams);
    return {name:raw.name,brand:raw.brand||'',category:raw.category,grams:Number.isFinite(raw.grams)?raw.grams:(estimates[raw.category]||250),estimated,qty:raw.qty??1,mode:raw.mode||'基础'};
  }
  const tools={
    lamp:/头灯|手电|headlamp|headlight|NU20|NU25/i,
    stove:/炉头|气炉|炉具|stove|burner|300t/i,
    shelter:/帐篷|天幕|\btent\b|\btarp\b/i,
    bag:/睡袋|sleeping bag|quilt/i,
    shell:/雨衣|雨披|冲锋衣|防水外套|rain jacket|hardshell|poncho/i,
    warm:/羽绒服|抓绒|保暖内衣|down jacket|fleece|thermal base/i
  };
  function tool(kit,k){return kit.find(x=>tools[k].test(x.name));}
  function packing(kit,water=2500,food=750){
    if(!Number.isInteger(water)||water<500||water>5000||water%250||!Number.isInteger(food)||food<250||food>2000||food%50)throw Error('配发饮水须为 0.5–5 L，干粮须为 250–2000 g，并使用面板给出的刻度');
    let dry=0,worn=0;
    for(const x of kit){
      if(!Number.isFinite(x.grams)||x.grams<0||!Number.isSafeInteger(x.qty)||x.qty<1)throw Error('装备重量或数量有误');
      const g=x.grams*x.qty;
      if(x.mode==='穿戴')worn+=g;
      else if(x.mode==='消耗'&&/^(饮用水|水|清水|瓶装水)$/.test(x.name))water+=Math.round(g);
      else if(x.mode==='消耗'&&/干粮|能量棒|坚果|饼干|冻干餐/.test(x.name))food+=Math.round(g);
      else dry+=g;
    }
    const fuel=tool(kit,'stove')?60:0;
    const base=mail+containers+(fuel?90:0)+(kit.some(x=>x.category==='背负')?0:650);
    return {dry,worn,base,water,food,fuel,total:dry+base+water+food+fuel};
  }
  const load=s=>s.dry+s.base+s.water+s.food+s.fuel;
  function elevation(r,km){
    const pos=clamp(km/r.goal,0,1)*(r.heights.length-1),i=Math.floor(pos);
    return Math.round(r.heights[i]+((r.heights[i+1]??r.heights[i])-r.heights[i])*(pos-i));
  }
  function slopes(r,from,to){
    let up=0,down=0,last=elevation(r,from);
    const mid=r.heights.map((_,i)=>i*r.goal/(r.heights.length-1)).filter(k=>k>Math.min(from,to)&&k<Math.max(from,to));
    if(to<from)mid.reverse();
    for(const k of [...mid,to]){const h=elevation(r,k);up+=Math.max(0,h-last);down+=Math.max(0,last-h);last=h;}
    return {up,down};
  }
  function conditions(s){
    const r=routeOf(s),clock=s.minutes%1440,night=clock<r.sunrise||clock>=r.sunset;
    const front=(1+Math.sin(s.seed*1.7+s.minutes/230))/2;
    const temp=Math.round(r.base+4*Math.cos((clock-860)*Math.PI/720)-(elevation(r,s.km)-r.heights[0])*0.006-3*front);
    const wind=Math.round(4+front*12+(r.rough-1)*18+Math.abs(Math.sin(s.minutes/110))*3);
    const wet=front>.68;const sky=wet?(temp<=0?'降雪':temp<=2?'雨夹雪':'小雨'):front>.38?'多云':'晴';
    return {temp,wind,night,wet,sky,clock};
  }
  function start(route,kit,seed,supplies={}){
    if(!routes.some(r=>r.id===route)||!kit.length)throw Error('请选择邮路和装备');
    const p=packing(kit,supplies.water,supplies.food);
    if(p.total>CAP)throw Error('超过本次邮务限重 '+(CAP/1000)+' kg，请减少装备或补给');
    return {version:2,route,kit,seed,turn:0,minutes:450,km:0,energy:100,dry:p.dry,base:p.base,worn:p.worn,water:p.water,food:p.food,fuel:p.fuel,marks:[],used:[],returning:false,status:'active',log:['07:30 从起点交接邮袋。']};
  }
  function upgrade(old){
    if(!old||old.version===2)return old;
    const p=packing(old.kit);
    return {...old,version:2,dry:p.dry,worn:p.worn,base:p.base,water:p.water,food:Math.max(0,old.food)*75,fuel:p.fuel,minutes:450+old.turn*45,energy:clamp(Math.round(old.energy*100/24),0,100),returning:false,log:old.log.concat('旧行程已换算至新规则；补录饮水，按原里程继续。')};
  }
  const events=[
    {label:'照读路牌',hint:'旧牌内侧的刻线埋在阴影里。',tool:'头灯或手电',type:'lamp'},
    {label:'开炉做热餐',hint:'中转点有一处挡风的炊事台。',tool:'炉具及余气',type:'stove'},
    {label:'支起遮蔽休整',hint:'平整的营地旁有天然风障。',tool:'帐篷或天幕',type:'shelter'}
  ];
  function encounter(s){const i=(stage(s)+routes.indexOf(routeOf(s)))%3,e=events[i];return {...e,index:i,item:tool(s.kit,e.type),used:(s.used||[]).includes(i)};}
  function timeLabel(minutes){const t=minutes%1440;return 'D'+(1+Math.floor(minutes/1440))+' '+String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');}
  function cost(s,a){
    const r=routeOf(s),c=conditions(s),e=encounter(s);
    const d={km:0,mins:0,energy:0,water:0,food:0,fuel:0,up:0,down:0,reason:''};
    const walking=a==='walk'||a==='push';
    const heavy=(load(s)+s.worn*.5)/1000,protection=tool(s.kit,'shell');
    const windExposure=Math.max(0,c.wind-10)*(protection ? 0.15 : 0.35);
    const cold=Math.max(0,6-c.temp+windExposure)*(tool(s.kit,'warm') ? 0.4 : 1);
    if(walking){
      const distance=Math.min(2,s.returning?s.km:r.goal-s.km);d.km=s.returning?-distance:distance;
      Object.assign(d,slopes(r,s.km,s.km+d.km));
      const effort=distance/4.4+d.up/620+d.down/1500;
      d.mins=Math.max(1,Math.ceil(60*effort*r.rough*(1+heavy*.022)*(c.wet?1.13:1)*(c.night?1.3:1)/(a==='push'?1.18:1)));
      d.energy=-Math.ceil((distance*2.5+d.up*.031+d.down*.009)*(1+heavy*.026)*(1+cold*.021+(c.wet&&!protection ? 0.12 : 0))*(a==='push'?1.33:1));
      if((c.night||(c.clock<r.sunset&&c.clock+d.mins>r.sunset))&&!tool(s.kit,'lamp'))d.reason='这段会在夜间行走，需要照明';
    }else if(a==='camp'||a==='sleep'){
      d.mins=a==='camp'?30:1440+r.sunrise-c.clock;
      if(a==='sleep'&&c.clock<r.sunrise)d.mins=r.sunrise-c.clock;
      if(a==='sleep'&&(!c.night&&c.clock<r.sunset-90))d.reason='临近日落后可以过夜';
      if(a==='sleep'&&(!tool(s.kit,'shelter')||!tool(s.kit,'bag')))d.reason='露营过夜需要遮蔽和睡袋';
      const gain=Math.max(1,9-(c.wet&&!tool(s.kit,'shelter')?3:0)-Math.floor(cold/4));
      d.energy=Math.min(100-s.energy,a==='sleep'?Math.min(48,Math.round(d.mins/60*gain)):gain);
      if(a==='camp'&&s.energy===100)d.reason='体力已满';
    }else if(a==='search'){
      d.mins=22;d.energy=-2;if(s.marks.includes(stage(s)))d.reason='此处线索已记录';
    }else if(a==='gear'){
      d.mins=e.type==='lamp'?12:e.type==='stove'?30:45;d.energy=e.type==='lamp'?-1:Math.min(100-s.energy,e.type==='stove'?10:12);
      if(!e.item||e.used)d.reason=e.used?'此处已使用过':'需要'+e.tool;
      if(e.type==='stove'){d.fuel=8;if(s.fuel<8)d.reason='炉具燃料不足';}
    }else if(a==='home'){if(s.returning)d.reason='正在返程';return d;}
    else if(a==='stop')return d;
    else throw Error('未知行动');
    d.water=Math.ceil(d.mins*(walking?3.7+(a==='push'?1.2:0)+Math.max(0,c.temp-12)*.12:a==='sleep'?.55:1.6));
    d.food=Math.ceil(d.mins*(walking?.85:a==='sleep'?.24:.45))+(a==='gear'&&e.type==='stove'?55:0);
    if(d.water>s.water)d.reason='余水不足以完成这段行动';
    if(d.food>s.food)d.reason='余粮不足以完成这段行动';
    return d;
  }
  function step(old,a){
    const s=upgrade(old);if(s.status!=='active')throw Error('行程已结束');
    const d=cost(s,a);if(d.reason)throw Error(d.reason);
    const n={...s,marks:s.marks.slice(),used:(s.used||[]).slice(),log:s.log.slice()};const event=encounter(s),r=routeOf(s);
    if(a==='search')n.marks.push(stage(s));
    if(a==='gear'){n.used.push(event.index);if(event.type==='lamp'&&!n.marks.includes(stage(s)))n.marks.push(stage(s));}
    n.turn++;n.minutes+=d.mins;n.km=Number((n.km+d.km).toFixed(3));n.energy=clamp(n.energy+d.energy,0,100);n.water-=d.water;n.food-=d.food;n.fuel-=d.fuel;
    if(a==='home')n.returning=true;
    if(a==='stop')n.status='stopped';
    else if(n.returning&&n.km===0)n.status='returned';
    else if(!n.returning&&n.km===r.goal)n.status='delivered';
    else if(n.energy===0)n.status='exhausted';
    const detail=a==='search'?'记下「'+r.clues[stage(s)]+'」':a==='gear'?event.label+' · '+event.item.name:a==='home'?'调转方向，沿原路返回':actions[a];
    n.log.push(timeLabel(n.minutes)+'　'+detail+(d.km?' · '+Math.abs(d.km)+' km':''));
    return n;
  }
  return {routes,effects,actions,item,start,step,cost,weight,stage,routeOf,encounter,packing,load,conditions,timeLabel,elevation,slopes,CAP,upgrade};
})();
