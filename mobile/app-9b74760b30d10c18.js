(function(){
  'use strict';
  const app = document.getElementById('app');
  const sheet = document.getElementById('sheet');
  const sheetBody = document.getElementById('sheet-body');
  const message = document.getElementById('message');
  const products = mobileCatalog.products;
  const publicLoader = typeof publicMobileDetails === 'undefined' ? null : publicMobileDetails;
  let detailsReady = false, detailsRequest = null, detailsError = false;
  function fetchDetails(){
    if(detailsRequest)return;
    detailsError=false;
    const script=document.createElement('script');
    detailsRequest=script;
    script.src='details.js?v=20261205-v32';
    script.onload=()=>{
      for(const [key,entry] of bySku)Object.assign(entry.item,mobileDetails[key]||{});
      detailsReady=true;
      if(['detail','compare','entity'].includes(getRoute().page))render();
    };
    script.onerror=()=>{detailsRequest=null;detailsError=true;script.remove();render();};
    document.head.append(script);
  }
  const bySku = new Map(products.flatMap(product => product.items.map(item => [item.id, {product, item}])));
  const tabs = {
    detail: ['营养与配料', '工艺与检测', '品牌与工厂'],
    compare: ['营养指标', '配料', '工艺与检测', '生产'],
    entity: ['基本档案', '关联产品', '公开记录']
  };
  const nutrients={protein:'粗蛋白',fat:'粗脂肪'};
  const advancedMetrics=mobileCatalog.metrics.filter(m=>products.some(p=>p.items.some(v=>v.readings?.[m.key])));
  const metricByKey=new Map(advancedMetrics.map(m=>[m.key,m]));
  const firmLabels={production:'生产方式',origin:'产地属性',factoryId:'生产工厂',brandYear:'品牌创立或推出年份',factoryYear:'工厂成立年份',factoryScale:'工厂规模记录'};
  const firmKeys=Object.keys(firmLabels);
  const quickSortKeys=['price','protein','fat'];
  const sortFields={price:'参考价格',...nutrients,...Object.fromEntries(advancedMetrics.map(m=>[m.key,m.label])),...firmLabels};
  const collator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
  const blankFirm=Object.fromEntries(firmKeys.map(k=>[k,'']));
  const rangeLabels={price:'每斤预算',...nutrients};
  const rangeKeys=Object.keys(rangeLabels).flatMap(key=>[key+'Min',key+'Max']);
  const sortOptions={default:'默认排序','price-asc':'价格从低到高','price-desc':'价格从高到低','protein-desc':'粗蛋白从高到低','protein-asc':'粗蛋白从低到高','fat-desc':'粗脂肪从高到低','fat-asc':'粗脂肪从低到高'};
  const blankFilters=()=>({search:'',brand:'',stage:'',process:'',flavor:'',func:'',metrics:{},...blankFirm,...Object.fromEntries(rangeKeys.map(k=>[k,'']))});
  function restoreFilters(saved={}){
    const next=blankFilters();
    if(saved.metrics&&typeof saved.metrics==='object')next.metrics=Object.fromEntries(Object.entries(saved.metrics).filter(([k,c])=>metricByKey.has(k)&&c&&typeof c==='object'));
    for(const key of Object.keys(next))if(key!=='metrics'&&typeof saved[key]==='string')next[key]=saved[key];
    // The original budget buttons stored a single upper bound.
    if(saved.priceMax===undefined&&typeof saved.budget==='string')next.priceMax=saved.budget;
    return next;
  }
  const FEEDBACK_FORM_URL = 'https://my.feishu.cn/share/base/shrcnA1E6hHUvm6CnvPIwSlv5Fh';
  const snapshotMonth = mobileCatalog.snapshotMonth || '';
  const ageTiers = [
    {key:'kitten_early', label:'离乳幼猫', sub:'4月龄以内', stage:'幼猫', factor:2.5, note:'快速生长期，按 2.5×RER 估算'},
    {key:'kitten_grow', label:'成长幼猫', sub:'4–12月龄', stage:'幼猫', factor:2.0, note:'中后期成长阶段，按 2.0×RER 估算'},
    {key:'adult', label:'成年猫', sub:'1–7岁', stage:'成猫', factorIntact:1.4, factorNeutered:1.2},
    {key:'mature', label:'熟龄猫', sub:'7–10岁', stage:'老年猫', factorIntact:1.3, factorNeutered:1.1},
    {key:'senior', label:'高龄猫', sub:'10岁以上', stage:'老年猫', factorIntact:1.2, factorNeutered:1.15}
  ];
  const ageByKey = Object.fromEntries(ageTiers.map(t=>[t.key,t]));
  const budgetTiers = [
    {key:'0-15', label:'≤15元', sub:'平价', min:0, max:15},
    {key:'15-25', label:'15–25元', sub:'性价比', min:15, max:25},
    {key:'25-40', label:'25–40元', sub:'主流', min:25, max:40},
    {key:'40+', label:'40元+', sub:'高端', min:40, max:null},
    {key:'any', label:'不限', sub:'全价位', min:null, max:null},
    {key:'custom', label:'自定义', sub:'自己填', min:null, max:null}
  ];
  const budgetByKey = Object.fromEntries(budgetTiers.map(t=>[t.key,t]));
  const defaultQuiz = () => ({age:'adult', neutered:true, weight:'4.5', bcs:5, focus:['daily'], budget:'25-40', priceMin:'', priceMax:'', route:'balanced', coreOnly:true, done:false});
  const defaultCalc = () => ({kcal:'390', pricePerJin:'', bagKg:'1.5', wetGrams:'0', wetKcal:'95', transMode:'7', transMeals:'2', transGrams:''});
  let quizState = defaultQuiz();
  let calcState = defaultCalc();
  let sort='default', compareDiffOnly=false, quizLimit=5, quizEditCat=false;
  let filters=blankFilters(),scope='core',limit=12,entityLimit=10,directoryQuery='';
  let picked = [];
  const defaultCat = (cid='cat_1', cname='我家猫') => ({id:cid, name:cname, setup:false, breed:'domestic', sex:'male', ageMode:'age', ageVal:'2', ageUnit:'year', birthMonth:'', age:'adult', neutered:true, weight:'4.5', bcs:5, bagStart:'', bagKg:'1.5', foodSku:'', foodName:'', mbti:null, weights:[], trans:null, daily:{date:'',waterMl:0,treatKcal:0}, care:{}, healthLogs:[]});
  let cats = [defaultCat()];
  let activeCatId = cats[0].id;
  let catProfile = cats[0];
  let tipOffset = 0, sfQuery = '', sfLevel = 'all', sfCat = 'all';
  let mbtiState = {idx:0, answers:[], done:false};
  const catBreedsList = () => (typeof mobileCareData!=='undefined'&&mobileCareData.catBreeds)||[{key:'domestic',label:'中华田园猫',short:'田园猫',male:[3.8,5.5],female:[3.0,4.5]}];
  function getBreed(key){const list=catBreedsList();return list.find(b=>b.key===key)||list[0];}
  function resolveCatAge(cat){
    let months=null;
    if(cat.ageMode==='birth' && /^\d{4}-\d{2}$/.test(cat.birthMonth||'')){
      const [y,m]=cat.birthMonth.split('-').map(Number);
      const now=new Date();
      months=Math.max(1,(now.getFullYear()-y)*12+(now.getMonth()+1-m));
    }else if(cat.ageVal!=='' && Number.isFinite(Number(cat.ageVal)) && Number(cat.ageVal)>0){
      const v=Number(cat.ageVal);
      months=cat.ageUnit==='month'?Math.max(1,Math.round(v)):Math.max(1,Math.round(v*12));
    }else{
      const fb={kitten_early:3,kitten_grow:7,adult:24,mature:96,senior:132};
      months=fb[cat.age]||24;
    }
    const tierKey=months<4?'kitten_early':months<12?'kitten_grow':months<84?'adult':months<120?'mature':'senior';
    const yrs=Math.floor(months/12), rem=months%12;
    const ageText=months<12?`${months} 月龄`:(rem===0||(cat.ageMode!=='birth'&&cat.ageUnit==='year')?`${yrs} 岁`:`${yrs} 岁 ${rem} 个月`);
    return {months, tierKey, ageText, tier:ageByKey[tierKey]||ageByKey.adult};
  }
  const bodyFeelOpts = [
    {bcs:3, label:'偏瘦', hint:'肋骨明显 / 硌手'},
    {bcs:5, label:'匀称', hint:'轻按摸到肋骨'},
    {bcs:7, label:'偏胖', hint:'用力才摸到 / 圆滚滚'},
    {bcs:8, label:'超重', hint:'摸不到肋骨 / 晃肚子'}
  ];
  function bodyFeelLabel(bcs){
    const s=Number(bcs)||5;
    return s<=3?'体型偏瘦':s<=5?'体型匀称':s<=7?'体型偏胖':'明显超重';
  }
  function bodyFeelBucket(bcs){
    const s=Number(bcs)||5;
    return s<=3?3:s<=5?5:s<=7?7:8;
  }
  function assessCatWeight(cat, weightVal, bcsVal){
    const br=getBreed(cat.breed), sex=cat.sex==='female'?'female':'male';
    const [lo,hi]=br[sex]||br.male;
    const ageInfo=resolveCatAge(cat);
    const w=Number(weightVal), bcs=Number(bcsVal)||5;
    const sexWord=sex==='female'?'母':'公';
    if(ageInfo.months<12){
      const m=ageInfo.months;
      const [kLo,kHi]=m<=2?[0.8,1.2]:m===3?[1.2,1.8]:m===4?[1.8,2.5]:m===5?[2.2,3.0]:m===6?[2.5,3.5]:m<=8?[2.8,4.0]:[3.2,4.8];
      return {refText:`${ageInfo.ageText}幼猫常见约 ${kLo}–${kHi} kg（品种骨架差异大）`, shortRef:`${ageInfo.ageText}参考约 ${kLo}–${kHi}kg · 抽条期看涨秤`, tone:'ok', advice:'3–9 月龄正处于长骨架“抽条期”，显瘦很正常。只要每月稳步涨秤、便便成型就别焦虑；主力干粮稳住吃，3–7 月龄肠胃稳时可少量尝鲜罐头/不同肉源防挑食（食物恐新症）。'};
    }
    const refText=`成年${br.short}${sexWord}猫常见参考 ${lo}–${hi} kg`;
    if(!Number.isFinite(w)||w<=0){
      return {refText, shortRef:`常见参考 ${lo}–${hi}kg`, tone:'ok', advice:'填入当前体重并点选摸肋骨手感，即可评估是否合理。'};
    }
    if(bcs>=7){
      const target=Math.max(lo, Number((w/(1+(bcs-5)*0.1)).toFixed(1)));
      return {refText, shortRef:`常见 ${lo}–${hi}kg · 阶段参考 ~${target}kg`, tone:'warn', advice:`当前手感${bodyFeelLabel(bcs)}，建议先以 ~${target} kg 为阶段参考，按每日 DER 称克稳步调整，切忌节食。`};
    }
    if(bcs<=3){
      return {refText, shortRef:`常见 ${lo}–${hi}kg · 偏瘦留意`, tone:'warn', advice:'当前手感偏瘦，建议先排查驱虫、口腔或肠胃吸收问题，再适度提高热量密度。'};
    }
    if(w>hi+0.5){
      return {refText, shortRef:`常见 ${lo}–${hi}kg · 数值偏高`, tone:'caution', advice:'体重略高于同品种常见区间；如果骨架偏大且轻按能摸到肋骨可继续观察，留意腰线变化。'};
    }
    if(w<lo-0.5){
      return {refText, shortRef:`常见 ${lo}–${hi}kg · 数值偏轻`, tone:'caution', advice:'体重略低于同品种常见区间；如果骨架偏小、精神食欲正常可维持观察。'};
    }
    return {refText, shortRef:`常见 ${lo}–${hi}kg · 状态理想`, tone:'ok', advice:'当前体重在同品种常见区间内且手感匀称，按日常建议克数维持即可。'};
  }
  function normalizeCat(raw, idx){
    const base=defaultCat(raw?.id||('cat_'+(idx+1)), raw?.name||'我家猫');
    const c={...base, ...(raw||{})};
    c.breed=getBreed(c.breed).key;
    c.sex=c.sex==='female'?'female':'male';
    c.ageMode=c.ageMode==='birth'?'birth':'age';
    c.ageUnit=c.ageUnit==='month'?'month':'year';
    if(c.ageVal===undefined||c.ageVal===''){
      const fb={kitten_early:['3','month'],kitten_grow:['7','month'],adult:['2','year'],mature:['8','year'],senior:['11','year']}[c.age]||['2','year'];
      c.ageVal=fb[0];c.ageUnit=fb[1];
    }
    c.age=resolveCatAge(c).tierKey;
    c.bcs=Math.max(1,Math.min(9,Number(c.bcs)||5));
    c.neutered=c.neutered!==false;
    c.weights=Array.isArray(c.weights)?c.weights.slice(-24):[];
    if(!c.trans||typeof c.trans!=='object'||!c.trans.active)c.trans=null;
    if(!c.daily||typeof c.daily!=='object')c.daily={date:'',waterMl:0,treatKcal:0};
    if(!c.care||typeof c.care!=='object')c.care={};
    c.healthLogs=Array.isArray(c.healthLogs)?c.healthLogs.slice(-60):[];
    return c;
  }
  function getTodayDaily(cat){
    const d=todayIso();
    if(!cat.daily||cat.daily.date!==d)cat.daily={date:d,waterMl:0,treatKcal:0};
    return cat.daily;
  }
  function syncQuizFromCat(c){
    if(!c)return;
    c.age=resolveCatAge(c).tierKey;
    quizState.age=ageByKey[c.age]?c.age:'adult';
    quizState.neutered=Boolean(c.neutered);
    quizState.weight=String(c.weight||'4.5');
    quizState.bcs=Math.max(1,Math.min(9,Number(c.bcs)||5));
    if(c.bagKg)calcState.bagKg=String(c.bagKg);
  }
  function syncCatFromQuiz(){
    if(!catProfile)return;
    catProfile.age=quizState.age;
    catProfile.neutered=Boolean(quizState.neutered);
    catProfile.weight=String(quizState.weight||'4.5');
    catProfile.bcs=Math.max(1,Math.min(9,Number(quizState.bcs)||5));
  }
  function switchActiveCat(cid){
    syncCatFromQuiz();
    const found=cats.find(x=>x.id===cid);
    if(!found)return;
    activeCatId=found.id;catProfile=found;
    syncQuizFromCat(catProfile);
  }
  const sessionKey = 'cat-food-mini-catalog-v3';
  const localKey = 'cat-food-workbench-profile-v1';
  try {
    const pers=JSON.parse(localStorage.getItem(localKey)||'{}');
    if(pers.quiz && typeof pers.quiz==='object') {
      const q={...defaultQuiz(), ...pers.quiz};
      if(!ageByKey[q.age])q.age='adult';
      if(!budgetByKey[q.budget])q.budget='25-40';
      q.bcs=Math.max(1,Math.min(9,Number(q.bcs)||5));
      q.neutered=Boolean(q.neutered);
      q.coreOnly=q.coreOnly!==false;
      q.focus=Array.isArray(q.focus)&&q.focus.length?q.focus.slice(0,2):['daily'];
      quizState=q;
    }
    if(pers.calc && typeof pers.calc==='object') calcState={...defaultCalc(), ...pers.calc};
    if(Array.isArray(pers.cats) && pers.cats.length){
      cats=pers.cats.slice(0,5).map((c,i)=>normalizeCat(c,i));
      activeCatId=cats.some(c=>c.id===pers.activeCatId)?pers.activeCatId:cats[0].id;
      catProfile=cats.find(c=>c.id===activeCatId)||cats[0];
      syncQuizFromCat(catProfile);
    }else if(pers.cat && typeof pers.cat==='object'){
      catProfile=normalizeCat({...pers.cat, age:quizState.age, neutered:quizState.neutered, weight:quizState.weight, bcs:quizState.bcs},0);
      cats=[catProfile];activeCatId=catProfile.id;
    }
    const saved=JSON.parse(sessionStorage.getItem(sessionKey)||'{}');
    if(saved.scope==='all')scope='all';
    if(saved.sort==='default'||Object.hasOwn(sortFields,String(saved.sort).split('-')[0])&&/-(asc|desc)$/.test(saved.sort))sort=saved.sort;
    filters=restoreFilters(saved.filters);
    if(Array.isArray(saved.picked)) picked=[...new Set(saved.picked.filter(k=>bySku.has(k)))].slice(0,2);
  } catch { /* Private browsing can disable storage. */ }
  function saveView() {
    syncCatFromQuiz();
    try {
      sessionStorage.setItem(sessionKey,JSON.stringify({picked,filters,scope,sort}));
      localStorage.setItem(localKey,JSON.stringify({cats,activeCatId,cat:catProfile,quiz:quizState,calc:calcState}));
    } catch { /* The open view still works. */ }
  }
  let listY = 0;
  let modalAction = null;
  const id = key => document.getElementById(key);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const known = value => value !== null && value !== undefined && value !== '';
  const percent = value => known(value) ? `≥${value}%` : '未收录';
  const price = v => known(v.price) ? `${v.price} 元/斤` : '未收录';
  const name = p => [p.brand,p.series,p.title].filter(Boolean).join(' · ');
  const variant = v => `${v.flavor} · ${v.stage}`;
  const closeSheet = () => { if (sheet.open) sheet.close(); modalAction=null; };
  const notify = text => { message.textContent = text; };
  const action = (type, text, cls='', attrs='') => `<button type="button" class="${cls}" data-action="${type}" ${attrs}>${text}</button>`;
  const skuAttr = v => `data-sku="${safe(v.id)}"`;
  const getRoute = () => {
    const q = new URLSearchParams(location.hash.slice(1));
    const page = q.get('page');
    const sku = q.get('sku');
    const kind=q.get('kind')==='factory'?'factory':'brand', id=q.get('id');
    if(['list','quiz','tools','calc','bcs','transition','care','safefood','mbti'].includes(page))return {page};
    if(page==='intel'||page==='brands')return {page,kind,region:['domestic','overseas'].includes(q.get('region'))?q.get('region'):'all'};
    if(page==='map')return {page,mode:['priceProtein','priceFat'].includes(q.get('mode'))?q.get('mode'):'nutrition',zoom:q.get('zoom')==='100'?'100':'all',scope:q.get('scope')==='all'?'all':'core',point:q.get('point')||''};
    if(page==='entity' && (kind==='factory'?factoryById:brandById).has(id)){
      const fallbackTab=q.get('section')==='news'?2:0;
      return {page,kind,id,tab:q.has('tab')?validTab(q.get('tab'),tabs.entity):fallbackTab};
    }
    if (page === 'detail' && bySku.has(sku)) return {page,sku,tab:validTab(q.get('tab'),tabs.detail)};
    if (page === 'compare') {
      const a=q.get('a'), b=q.get('b');
      if(a&&b&&a!==b&&bySku.has(a)&&bySku.has(b)) picked=[a,b];
      return {page,tab:validTab(q.get('tab'),tabs.compare),...(picked.length===2?{a:picked[0],b:picked[1]}:{})};
    }
    return {page:'home'};
  };
  function validTab(value, options) {
    const index = Number(value);
    return Number.isInteger(index) && index>=0 && index<options.length ? index : 0;
  }
  function snapshot(){return {filters:{...filters},scope,sort,limit,entityLimit,directoryQuery,y:window.scrollY};}
  function restore(s){if(!s)return;filters=restoreFilters(s.filters);scope=s.scope||'core';sort=s.sort||'default';limit=s.limit||12;entityLimit=s.entityLimit||10;directoryQuery=s.directoryQuery||'';}
  function navigate(route, replace=false, setup) {
    if (getRoute().page==='list') listY=window.scrollY;
    if(!replace) history.replaceState({...history.state,view:snapshot()},'');
    if(setup)setup();
    const url = route.page==='home' ? location.pathname+location.search : '#'+new URLSearchParams(route).toString();
    history[replace?'replaceState':'pushState']({mini:replace?Boolean(history.state?.mini):true},'',url);
    closeSheet(); render();
    if(route.section==='news'&&id('entity-news'))id('entity-news').scrollIntoView({block:'start'});
    else window.scrollTo(0,route.page==='list'&&!setup?listY:0);
  }
  function back() {
    closeSheet();
    if(history.state?.mini) history.back();
    else navigate({page:'home'},true);
  }
  const brandById=new Map(mobileCatalog.brands.map(b=>[b.id,b]));
  const factoryById=new Map(mobileCatalog.factories.map(f=>[f.id,f]));
  const allItems=[...bySku.values()];
  const stages=['幼猫','成猫','老年猫','全阶段'];
  const processes=[...new Set(allItems.map(x=>x.item.process).filter(Boolean))].sort();
  const functions=[...new Set(allItems.flatMap(x=>x.item.functions))].sort();
  const fishNames=/鱼|鳕|鲑|鳟|鲣|鲭|鲷|鲽|鲱|鲔|鲨|鳀/;
  const tastes={'鱼类':fishNames,'三文鱼':/三文鱼|鲑鱼/,'鳀鱼':/鳀鱼/,'鳕鱼':/鳕鱼/,'鸡肉':/鸡(?!蛋)|乌鸡/,'鸭肉':/鸭/,'牛肉':/牛肉|牛羊|鸡牛|安格斯牛/,'羊肉':/羊肉|牛羊|草饲羊/,'兔肉':/兔/,'乳鸽':/鸽/,'火鸡':/火鸡/,'虾类':/虾|海米/};
  const filterLabels={stage:'标注阶段',process:'主粮工艺',flavor:'口味',func:'功能分类'};
  function searchesFullCatalog(f){
    return Boolean(f.search.trim()||f.brand||Object.keys(f.metrics||{}).length||
      [...Object.keys(filterLabels),...rangeKeys,...firmKeys].some(k=>k!=='origin'&&f[k]));
  }
  function withinRange(v,f,key){
    const lo=f[key+'Min'],hi=f[key+'Max'];
    if(lo===''&&hi==='')return true;
    return Number.isFinite(v[key])&&(lo===''||v[key]>=Number(lo))&&(hi===''||v[key]<=Number(hi));
  }
  function normalize(str){return String(str||'').normalize('NFKC').toLowerCase().replace(/成年猫|成年期/g,'成猫').replace(/幼年猫|幼年期/g,'幼猫');}
  const dictionary=[...new Set([...mobileCatalog.brands.map(b=>b.short),...stages,...processes,...Object.keys(tastes),...functions,'超能奶盾','奶糕','猫粮'])].filter(Boolean).sort((a,b)=>b.length-a.length);
  const tokenPattern=new RegExp('('+dictionary.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+'|[\\s+·、]+)','gi');
  function searchTerms(q){return normalize(q).split(tokenPattern).filter(t=>t && t!=='猫粮'&&!/^[\s+·、]+$/.test(t));}
  function tasteMatch(v,choice){
    let label=v.filterFlavor.replace(/鱼油|鳀鱼油|三文鱼油|鸡油|羊奶|牛乳|牛奶/g,'');
    if(choice==='鸡肉')label=label.replace(/火鸡/g,'');
    return tastes[choice]?.test(label) ?? false;
  }
  function passesAdvanced(v,f){
    for(const key of firmKeys){
      const wanted=f[key];
      if(!wanted)continue;
      const value=v[key];
      if(wanted==='@missing'?known(value):wanted==='@known'?!known(value):String(value)!==wanted)return false;
    }
    return Object.entries(f.metrics||{}).every(([key,c])=>{
      const m=v.readings?.[key];
      if(c.mode==='missing')return !m;
      if(!m||c.mode==='bounded'&&!m.bounded||c.mode==='comparable'&&!m.comparable)return false;
      return (c.low===''||m.value>=Number(c.low))&&(c.high===''||m.value<=Number(c.high));
    });
  }
  function matches(p,f=filters,terms=searchTerms(f.search)){
    if(f.brand && f.brand!==p.brandId)return [];
    const base=normalize(name(p)+' '+brandById.get(p.brandId).name);
    return p.items.filter(v=>{
      const hay=base+' '+normalize([v.lookup,v.flavor,v.age,v.stage,v.process].join(' '));
      return terms.every(t=>hay.includes(normalize(t))) && (!f.stage||v.stage===f.stage)
        && (!f.process||v.process===f.process) && withinRange(v,f,'price')
        && withinRange(v,f,'protein') && withinRange(v,f,'fat') && passesAdvanced(v,f)
        && (!f.flavor||tasteMatch(v,f.flavor)) && (!f.func||v.functions.includes(f.func));
    });
  }
  function foundProducts(f=filters){
    const terms=searchTerms(f.search),core=!searchesFullCatalog(f)&&scope==='core';
    return products.map(p=>[p,matches(p,f,terms)]).filter(([,rows])=>rows.length&&(!core||rows.some(v=>v.core)));
  }
  function representative(rows){return rows.find(v=>v.core)||(rows.length===1?rows[0]:null);}
  function sortedProducts(found){
    if(sort==='default')return found;
    const [metric,direction]=sort.split('-');
    return found.sort(([,rowsA],[,rowsB])=>{
      const a=orderValue(representative(rowsA),metric),b=orderValue(representative(rowsB),metric);
      if(!known(a)||!known(b))return Number(known(b))-Number(known(a));
      const diff=typeof a==='number'&&typeof b==='number'?a-b:collator.compare(String(a),String(b));
      return direction==='asc'?diff:-diff;
    });
  }
  function orderValue(v,key){
    if(!v)return null;
    if(metricByKey.has(key)){const m=v.readings[key];return m&&!m.boundOnly?m.value:null;}
    if(key==='factoryId')return v.factoryId?v.factory:null;
    return v[key];
  }
  function firmText(key,value){
    if(value==='@missing')return '未明确';
    if(value==='@known')return '有记录';
    if(key==='factoryId')return factoryById.get(value)?.name||'未明确';
    if(key.endsWith('Year'))return value+' 年';
    if(key==='production'&&value==='自有')return '自有工厂';
    return value;
  }
  const functionNote='按品牌对这款配方明确提出的功能主张归类。仅在口味名中出现，或只添加了某种原料，不据此归类。';
  const nutritionNote='营养数据整理自产品包装、品牌商品详情页等公开资料。粗蛋白、粗脂肪按标示保证值展示，检测结果另列。';
  function guideButton(){
    return action('guide','说明','guide-link','aria-label="使用与指标说明"');
  }
  function cover(){
    return '<header class="print-cover"><img class="cover-art" src="directions/blue-print.webp" alt="" fetchpriority="high"><div class="cover-type"><span class="cover-brand"><img src="charles-c.png" alt="">査老师的宠物小灶</span><h1>猫粮<br>智库</h1></div></header>';
  }
  function openFeedback(){
    const items='<ul><li><strong>催更猫粮</strong>：留品牌 + 系列/口味，呼声高的优先补录。</li><li><strong>背标与价格纠错</strong>：遇到改版、换厂或价格偏差，欢迎直接指正。</li><li><strong>工具建议</strong>：哪个指标不好懂，或直播/选粮时还想比什么维度。</li></ul>';
    const cta=FEEDBACK_FORM_URL
      ? '<p style="margin-top:14px"><a class="primary feedback-cta" href="'+safe(FEEDBACK_FORM_URL)+'" target="_blank" rel="noopener noreferrer">填写催更 / 纠错表单 ↗</a></p>'
      : '<p class="hint" style="margin-top:10px">目前可在抖音或小红书搜索「査老师的宠物小灶」私信留言，附上具体产品名即可。</p>';
    show('催更与反馈','<p class="sheet-caption">你的留言会直接决定下一批优先更新哪些产品和维度。</p><div class="feedback-list">'+items+'</div>'+cta,null);
  }
  function resetAllLocalData(){
    try{localStorage.removeItem(localKey);sessionStorage.removeItem(sessionKey);}catch{}
    cats=[defaultCat()];
    activeCatId=cats[0].id;
    catProfile=cats[0];
    quizState=defaultQuiz();
    calcState=defaultCalc();
    mbtiState={idx:0,answers:[],done:false};
    picked=[];
    filters=blankFilters();
    scope='core';
    sort='default';
    compareDiffOnly=false;
    quizLimit=5;
    quizEditCat=false;
    sfQuery='';
    sfLevel='all';
    sfCat='all';
    directoryQuery='';
    tipOffset=0;
    limit=12;
    entityLimit=10;
    listY=0;
    navigate({page:'home'},true);
    notify('已清空本机数据，恢复初始状态');
  }
  function guide(){
    const priceNote='参考价按具体口味折算为元/斤'+(snapshotMonth?'（'+snapshotMonth+' 快照）':'')+'，会随大促与规格浮动，下单请以实际到手价为准。列表默认优先展示各品牌主打款，随时可切到「全部」查看全库产品；搜索或条件筛选时会自动覆盖全库。';
    const sections=[
      ['零主观打分，只摆客观口径','猫粮智库不做「红黑榜」或总分排名，帮你把营养保证值、配料结构、工艺检测和生产背景摊开看清，按自家猫的真实反应选。'],
      ['营养口径与区间参考',nutritionNote+' ≥ 表示最低保证值，≤ 表示最高保证值；未标上限的总磷无法判断实际高低，仅作中老年或特殊需求时的辅助参考。'],
      ['参考价与核心款',priceNote],
      ['工具箱与情报库','「工具」里的五维选粮、BCS 速评和 RER/DER 计算均为健康猫日常参考，不替代兽医诊疗；「情报库」客观收录品牌与工厂公开资料，供背景查证。']
    ];
    const links='<div class="guide-actions">'+action('feedback','催更 / 纠错反馈','primary')+(publicLoader?'<a class="link" href="../?desktop=1">电脑网页版 ›</a>':'')+'</div>';
    const resetBox='<div class="guide-reset-box"><div><strong>演示 / 重新开始</strong><small>清空本机猫咪档案、MBTI、选粮、对比与记录，恢复首次打开状态</small></div>'+action('ask-reset-all','一键初始化','link danger-link')+'</div>';
    show('使用说明',sections.map(([title,body])=>para(title,body)).join('')+links+resetBox,type=>{
      if(type==='feedback'){closeSheet();openFeedback();return;}
      if(type==='ask-reset-all'){
        show('确认一键初始化？','<p class="fulltext">将清空本机保存的所有猫咪档案、MBTI 结果、选粮画像、筛选条件、对比列表与日常记录，恢复到首次打开时的空白状态。\n\n适合直播或给别人演示完重新开始；清空后无法恢复。</p><div class="sheet-foot">'+action('cancel-reset','返回说明','link')+action('confirm-reset-all','确认初始化','primary danger-btn')+'</div>',t=>{
          if(t==='cancel-reset')guide();
          if(t==='confirm-reset-all')resetAllLocalData();
        });
      }
    });
  }
  function bottomNav(page){
    const selected=page==='compare'?'compare':['entity','intel'].includes(page)?'intel':['list','detail','brands','map'].includes(page)?'catalog':'home';
    const links=[['home','首页'],['catalog','选粮'],['compare','对比'],['intel','情报库']].map(([key,label])=>{
      const badge=key==='compare'&&picked.length?`<small class="nav-count">${picked.length}</small>`:'';
      const attrs=key===selected?'aria-current="page"':'';
      return action(key,`<i class="nav-icon nav-${key}" aria-hidden="true"></i>${badge}<span>${label}</span>`,'nav-tab',attrs);
    }).join('');
    return `<footer class="dock"><nav aria-label="主要页面">${links}</nav>${picked.length?clearComparisonButton():''}</footer>`;
  }
  function chip(key,label){return action('clear-filter',safe(label)+' ×','chip',`data-key="${key}" aria-label="清除${safe(label)}"`);}
  function chips(){
    const ranges=Object.entries(rangeLabels).map(([k,label])=>{
      const lo=filters[k+'Min'],hi=filters[k+'Max'];
      if(!lo&&!hi)return '';
      return chip(k,label+(lo&&hi?` ${lo}–${hi}`:lo?` ≥${lo}`:` ≤${hi}`)+(k==='price'?'元/斤':'%'));
    });
    return [filters.brand?chip('brand',brandById.get(filters.brand)?.short||'品牌'):'',...Object.keys(filterLabels).filter(k=>filters[k]).map(k=>chip(k,filters[k])),...ranges,...firmKeys.filter(k=>filters[k]&&!(k==='origin'&&['国产','进口'].includes(filters.origin))).map(k=>chip(k,firmLabels[k]+' · '+firmText(k,filters[k]))),...Object.entries(filters.metrics).map(([k,c])=>chip('metric-'+k,criterionLabel(k,c)))].join('');
  }
  function resetResultWindow(){limit=12;listY=0;}
  function activeFilterCount(){
    return (filters.brand?1:0)+Object.keys(filterLabels).filter(k=>filters[k]).length+rangeKeys.filter(k=>filters[k]).length+firmKeys.filter(k=>k!=='origin'&&filters[k]).length+Object.keys(filters.metrics||{}).length;
  }
  function feedbackButton(){
    return action('feedback','反馈','guide-link','aria-label="催更与纠错反馈"');
  }
  function todayIso(){
    const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }
  function weightSparkline(weights){
    if(!weights||weights.length<2)return '';
    const pts=weights.slice(-8), vals=pts.map(x=>x.kg), lo=Math.min(...vals)-0.15, hi=Math.max(...vals)+0.15;
    const coords=pts.map((x,i)=>`${(4+i*(72/(pts.length-1))).toFixed(1)},${(20-16*(x.kg-lo)/(hi-lo||1)).toFixed(1)}`).join(' ');
    return `<svg class="weight-spark" viewBox="0 0 80 24" aria-hidden="true"><polyline points="${coords}"/></svg>`;
  }
  function transSteps(mode){
    return mode==='10'
      ? [1,2,3,4,5,6,7,8,9,10].map(d=>({lbl:`第 ${d} 天`, pct:d*10}))
      : [{lbl:'第 1–2 天',pct:25},{lbl:'第 3–4 天',pct:50},{lbl:'第 5–6 天',pct:75},{lbl:'第 7 天起',pct:100}];
  }
  function careStatusList(cat){
    const cycles=(typeof mobileCareData!=='undefined'&&mobileCareData.careCycles)||[];
    const today=new Date(todayIso());
    return cycles.map(item=>{
      const last=cat.care?.[item.key]||'';
      if(!last)return {...item, last:'', left:null, overdue:false, dueSoon:false};
      const elapsed=Math.max(0,Math.floor((today-new Date(last))/86400000));
      const left=item.days-elapsed;
      return {...item, last, elapsed, left, overdue:left<0, dueSoon:left>=0&&left<=3};
    });
  }
  function dailyTipCard(){
    const tips=(typeof mobileCareData!=='undefined'&&mobileCareData.dailyTips)||[];
    if(!tips.length)return '';
    const now=new Date(), dayIdx=Math.floor((now-new Date(now.getFullYear(),0,0))/86400000);
    const text=tips[(dayIdx+tipOffset)%tips.length];
    return `<div class="daily-tip-card"><div class="daily-tip-head"><span>査老师每日一条</span>${action('tip-next','换一条 ↻','link')}</div><p>${safe(text)}</p></div>`;
  }
  function catProfileCard(){
    const q=quizState, c=calcState, tier=ageByKey[q.age]||ageByKey.adult, bcs=bcsInfo(q.bcs);
    const energy=computeEnergy(q, Number(c.kcal)||390, null, Number(catProfile.bagKg||c.bagKg)||1.5, c.wetGrams, c.wetKcal);
    if(!catProfile.setup && cats.length===1){
      return `<section class="cat-card cat-empty compact-empty"><div><span class="quiz-kicker">纯本地保存 · 免登录</span><h2>建立我家猫档案</h2><p class="hint">算体重区间、日喂量，生成可保存猫咪档案卡。</p></div>${action('open-cat-edit','10 秒建档','primary')}</section>`;
    }
    const switcher=`<div class="cat-switcher" role="tablist" aria-label="切换猫咪">${cats.map(cat=>action('switch-cat',safe(cat.name||'我家猫'),'cat-pill'+(cat.id===activeCatId?' chosen':''),`data-id="${safe(cat.id)}"`)).join('')}${cats.length<5?action('add-cat','＋ 加一只','cat-pill add'):''}</div>`;
    const ws=catProfile.weights||[];
    let wDelta='';
    if(ws.length>=2){
      const diff=Number((ws[ws.length-1].kg-ws[ws.length-2].kg).toFixed(2));
      wDelta=diff>0?`较上次 +${diff}kg`:diff<0?`较上次 ${diff}kg`:'与上次持平';
    }else if(ws.length===1)wDelta=`最近记录 ${ws[0].date.slice(5)}`;
    const urgentCare=careStatusList(catProfile).filter(x=>x.overdue||x.dueSoon);
    const careStrip=urgentCare.length?`<div class="cat-care-alert"><span>${urgentCare.slice(0,2).map(x=>x.label+(x.overdue?`已超期 ${Math.abs(x.left)} 天`:x.left===0?'今天到期':`还剩 ${x.left} 天`)).join(' · ')}</span>${action('open-care','去打卡 ›','link')}</div>`:'';
    let transHtml='';
    if(catProfile.trans?.active){
      const tr=catProfile.trans, steps=transSteps(tr.mode), cur=steps[Math.min(tr.step||0, steps.length-1)];
      const tg=Number(tr.totalG)||energy.grams||55;
      const newG=Math.round(tg*cur.pct/100), oldG=Math.max(0,tg-newG);
      const holdNote=tr.softHold?`<p class="trans-hold-tip">已记录偏软：建议维持当前比例（新 ${cur.pct}%）稳住 2 天再推进</p>`:'';
      transHtml=`<div class="cat-trans-strip"><div class="cat-trans-top"><span><strong>换粮中 · ${safe(cur.lbl)}</strong>（新粮 ${cur.pct}%）</span>${action('open-transition','看全表 ›','link')}</div><div class="cat-trans-grams">今日干粮：旧 <b>${oldG}g</b> + 新 <b class="new-g">${newG}g</b></div>${holdNote}<div class="cat-trans-btns">${action('trans-stool','✓ 便便成型（推进）','stool-btn ok','data-v="ok"')}${action('trans-stool','⚠ 偏软稳住','stool-btn soft','data-v="soft"')}</div></div>`;
    }
    let bagHtml='';
    if(catProfile.bagStart && energy.bagDays>0){
      const elapsed=Math.max(0,Math.floor((new Date(todayIso())-new Date(catProfile.bagStart))/86400000));
      const left=Math.max(0,energy.bagDays-elapsed);
      const endDate=new Date(new Date(catProfile.bagStart).getTime()+energy.bagDays*86400000);
      const endStr=(endDate.getMonth()+1)+'月'+endDate.getDate()+'日';
      bagHtml=`<div class="cat-bag-strip"><span>${catProfile.foodName?safe(catProfile.foodName)+' · ':''}${safe(catProfile.bagKg||'1.5')}kg 袋已吃 ${elapsed} 天</span><strong>预计还够 ${left} 天（${endStr}）</strong></div>`;
    }else if(catProfile.foodName){
      bagHtml=`<div class="cat-bag-strip"><span>在吃：${safe(catProfile.foodName)}</span>${action('open-bag-modal','记开袋日 ›','link')}</div>`;
    }
    const br=getBreed(catProfile.breed), ageInfo=resolveCatAge(catProfile), sexWord=catProfile.sex==='female'?'母':'公';
    const wAssess=assessCatWeight(catProfile, energy.weight, bcs.score);
    const mbtiBadge=catProfile.mbti?.code?`<span class="mbti-mini-pill">${safe(catProfile.mbti.code)}</span>`:'';
    return `<section class="cat-card">${switcher}<div class="cat-card-head"><div><span class="cat-name">${safe(catProfile.name||'我家猫')}</span>${mbtiBadge}<small style="display:block;margin-top:2px">${safe(br.short+sexWord)} · ${safe(ageInfo.ageText)} · ${q.neutered?'已绝育':'未绝育'} · ${bodyFeelLabel(bcs.score)}</small></div>${action('open-cat-edit','编辑','link')}</div>`
      +`<div class="cat-stats"><div><span>当前体重</span><b>${energy.weight}<small>kg</small></b>${wDelta?`<em>${safe(wDelta)}</em>`:''}</div><div><span>建议日干粮</span><b>${energy.grams}<small>g/天</small></b>${energy.wetG>0?`<em>已扣湿粮 ${energy.wetG}g</em>`:'<em>按 DER 估算</em>'}</div><div class="spark-cell">${weightSparkline(ws)}</div></div>`
      +`<div class="cat-weight-ref tone-${wAssess.tone}"><span>${safe(wAssess.shortRef)}</span></div>`
      +careStrip+transHtml+bagHtml
      +`<div class="cat-quick-row">${action('open-cat-poster','保存档案卡','tool-pill chosen')}${action('open-weight-modal','＋ 记体重','tool-pill')}${action('open-bag-modal','开袋倒计时','tool-pill')}</div></section>`;
  }
  function homePage(){
    const mInfo=catProfile.mbti;
    const heroPair=`<div class="home-hero-pair">`
      +action('open-quiz',`<span class="hero-pair-kicker">${catProfile.setup?'已同步档案 · 10秒':'选粮诊断 · 零打分'}</span><strong>测适合什么粮</strong><small>出五维画像与候选粮</small><span class="hero-pair-cta">去测一测 ›</span>`,'hero-pair-card primary-card')
      +action('open-mbti',`<span class="hero-pair-kicker">${mInfo?.code?'已测猫格 · 可存图':'12题趣味 · 可晒图'}</span><strong>${mInfo?.code?safe(mInfo.code+' · '+mInfo.title):'测猫 MBTI 性格'}</strong><small>${mInfo?.code?'看四维报告与性格卡':'测 16 型猫格与喂养贴士'}</small><span class="hero-pair-cta">${mInfo?.code?'看性格卡 ›':'去测一测 ›'}</span>`,'hero-pair-card mbti-card')
      +`</div>`;
    return `${cover()}<form class="home-search" id="home-search-form"><label class="search"><span class="lens" aria-hidden="true"></span><span class="sr">搜索品牌、产品或口味</span><input type="search" id="home-search-input" placeholder="直接搜品牌、猫粮或口味" value="${safe(filters.search)}"></label>${feedbackButton()}${guideButton()}</form>`
      +`<section class="home-hub">`
      +catProfileCard()
      +heroPair
      +`<div class="home-grid-2">`
      +action('open-safefood','<span class="home-tile-kicker">1 秒避雷速查</span><strong>猫能不能吃？</strong><small>食物 · 水果 · 鲜花绿植速查</small>','home-tile')
      +action('open-care','<span class="home-tile-kicker">每日高频记录</span><strong>日常护理与日记</strong><small>补水零食 · 驱虫周期 · 便便吐毛</small>','home-tile')
      +action('open-calc','<span class="home-tile-kicker">干湿混喂精算</span><strong>算日喂量 / 月费</strong><small>RER/DER 热量与罐头扣除</small>','home-tile')
      +action('open-transition','<span class="home-tile-kicker">换粮防软便</span><strong>7–10 天换粮表</strong><small>新旧粮称重 · 置顶便便打卡</small>','home-tile')
      +`</div>`
      +dailyTipCard()
      +`</section>`;
  }
  function listPage(){
    return `<header class="hero catalog-hero"><div class="mast"><h1 class="dir-heading">深度选粮</h1><div>${feedbackButton()}${guideButton()}</div></div><label class="search"><span class="lens" aria-hidden="true"></span><span class="sr">搜索品牌、产品或口味</span><input type="search" id="search" placeholder="搜品牌、产品或口味" value="${safe(filters.search)}"></label></header><section class="results" id="results">${results()}</section>`;
  }
  function results(){
    const found=sortedProducts(foundProducts()),active=searchesFullCatalog(filters),shown=found.slice(0,limit),fCount=activeFilterCount();
    const filterIcon='<svg class="filter-ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.5h12M4.5 8h7M6.5 12.5h3"/></svg>';
    const filterMain=action('filter',`<span class="filter-bar-left">${filterIcon}<strong>${fCount?'已选 '+fCount+' 项筛选条件':'按条件精准选粮'}</strong><small>${fCount?'点此修改或重置':'蛋白 · 脂肪 · 价位 · 工艺 · 工厂'}</small></span><span class="filter-bar-arrow" aria-hidden="true">›</span>`,'filter-bar-cta'+(fCount?' has-count':''),'aria-label="打开多条件筛选"');
    const scopeSwitch=active?'':`<div class="scope-wrap"><div class="switch scope-switch" role="group" aria-label="展示范围">${action('scope','主打款',scope==='core'?'chosen':'','data-mode="core" aria-pressed="'+(scope==='core')+'"')}${action('scope','全部',scope==='all'?'chosen':'','data-mode="all" aria-pressed="'+(scope==='all')+'"')}</div>${infoBtn('scope')}</div>`;
    const originBtns=['国产','进口'].map(value=>action('origin',value,'scene-pill'+(filters.origin===value?' chosen':''),`data-value="${value}" aria-pressed="${filters.origin===value}"`)).join('');
    const toolbar=`${filterMain}<div class="toolbar-strip" role="toolbar" aria-label="视图与入口">${scopeSwitch}${action('brands','按品牌','tool-pill')}${action('map','分布图 ↗','tool-pill')}</div>`;
    const quickBar=`<div class="quick-scenes" aria-label="常见场景快捷选粮"><span class="quick-label">快捷</span>${originBtns}`
      +action('quick-scene','幼猫粮','scene-pill'+(filters.stage==='幼猫'?' chosen':''),'data-scene="kitten"')
      +action('quick-scene','≤25元','scene-pill'+(filters.priceMax==='25'&&!filters.priceMin?' chosen':''),'data-scene="budget25"')
      +action('quick-scene','烘焙粮','scene-pill'+(filters.process==='烘焙'?' chosen':''),'data-scene="bake"')
      +action('quick-scene','自有工厂','scene-pill'+(filters.production==='自有'?' chosen':''),'data-scene="own"')
      +`</div>`;
    const chipBar=chips()?`<div class="chips">${chips()}</div>`:'';
    const brandLink=filters.brand?`<div class="brand-banner"><span>当前品牌：<strong>${safe(brandById.get(filters.brand)?.short||'')}</strong></span>${entityButton('brand',filters.brand,'看品牌档案')}</div>`:'';
    const [orderKey,dir]=sort.split('-');
    const advancedSort=sort!=='default'&&!quickSortKeys.includes(orderKey);
    const current=advancedSort?'<option value="'+safe(sort)+'" selected>'+safe(sortFields[orderKey])+(dir==='asc'?' ↑':' ↓')+'</option>':'';
    const sorting=`<select aria-label="产品排序" id="order">${Object.entries(sortOptions).map(([key,label])=>`<option value="${key}" ${key===sort?'selected':''}>${label}</option>`).join('')}${current}<option value="more">更多排序指标…</option></select>`;
    const metaBar=`<div class="result-meta-bar">${sorting}<small class="result-count">${found.length} 款${snapshotMonth?' · '+safe(snapshotMonth)+'快照':''}</small></div>`;
    const showKittenTip=filters.stage==='幼猫'||/幼猫|奶糕|离乳/.test(filters.search||'');
    const kittenBanner=showKittenTip?'<div class="kitten-tip-strip"><strong>査老师幼猫选粮提醒</strong><p>3–9 月龄“抽条期”偏瘦正常，看月度涨秤别拿成猫比。主力干粮吃稳 1–2 袋别频繁换；想防长大挑食（食物恐新症），3–7 月龄肠胃稳时少量接触罐头和不同肉源即可。</p></div>':'';
    const cards=shown.length?`<div class="card-list">${shown.map(([p,rows])=>productRow(p,rows)).join('')}</div>`:'';
    return `${toolbar}${quickBar}${chipBar}${brandLink}${kittenBanner}${metaBar}${cards}${!found.length?`<div class="empty">没有匹配的产品${action('reset','清除搜索和筛选','link')}${action('feedback','没收录想看的粮？点此催更','link')}</div>`:''}${found.length>limit?action('more',`再看 ${Math.min(12,found.length-limit)} 款产品`,'more'):''}`;
  }
  const modes={declared:'标示数值',bounded:'明确上限或等值',comparable:'单位与分母明确',missing:'无可筛数值'};
  function criterionLabel(key,c){
    const m=metricByKey.get(key);
    const bounds=c.low!==''&&c.high!==''?c.low+'–'+c.high:c.low!==''?'最低 '+c.low:c.high!==''?'最高 '+c.high:'';
    return [m.label,modes[c.mode],bounds&&bounds+m.unit].filter(Boolean).join(' · ');
  }
  function metricOptions(){
    return advancedMetrics.map(m=>'<option value="'+m.key+'">'+safe(m.label)+'（'+safe(m.unit)+'）</option>').join('');
  }
  function extraReadings(v){
    const key=sort.split('-')[0];
    const keys=new Set([...Object.keys(filters.metrics),...firmKeys.filter(k=>k!=='origin'&&filters[k])]);
    if(key!=='default'&&!quickSortKeys.includes(key))keys.add(key);
    if(!keys.size||!v)return '';
    const values=[...keys].map(k=>{
      const m=v.readings[k],def=metricByKey.get(k);
      const text=def?(m?(m.sign||'')+Number(m.value.toFixed(5))+def.unit+(m.basis?' · '+m.basis:''):'未记录可比值')
        :known(v[k])?firmText(k,v[k]):'未明确';
      return sortFields[k]+' '+text;
    });
    return '<p class="extra-values">'+safe(values.join('　·　'))+'</p>';
  }
  function openSortSheet(){
    const [key,dir]=sort.split('-');
    const firms=firmKeys.map(k=>'<option value="'+k+'">'+firmLabels[k]+'</option>').join('');
    const basics=quickSortKeys.map(k=>'<option value="'+k+'">'+sortFields[k]+'</option>').join('');
    const controls='<label>排序指标<select id="sort-metric"><optgroup label="常用">'+basics+'</optgroup><optgroup label="品牌与工厂">'+firms+'</optgroup><optgroup label="营养与检测">'+metricOptions()+'</optgroup></select></label>'
      +'<label>顺序<select id="sort-direction"><option value="asc">升序（小到大、早到晚）</option><option value="desc">降序（大到小、晚到早）</option></select></label>';
    show('更多排序指标','<div class="advanced-fields">'+controls+'</div>'+action('sort-apply','应用排序','primary'),type=>{
      if(type!=='sort-apply')return;
      sort=id('sort-metric').value+'-'+id('sort-direction').value;
      resetResultWindow();closeSheet();render();window.scrollTo(0,0);
    });
    id('sort-metric').value=Object.hasOwn(sortFields,key)?key:'phosphorus';
    id('sort-direction').value=dir||'asc';
  }
  function filterSheet(){
    const draft=structuredClone(filters);
    const choices={stage:stages,process:processes,flavor:Object.keys(tastes),func:functions};
    const count=()=>foundProducts(draft).length;
    function metricRows(){
      return Object.entries(draft.metrics).map(([k,c])=>{
        const def=metricByKey.get(k);
        const permitted=['declared',...(['phosphorus','chloride'].includes(k)?['bounded']:[]),...(['animalIngredient','animalProtein'].includes(k)?['comparable']:[]),'missing'];
        const mode=permitted.map(m=>'<option value="'+m+'" '+(m===c.mode?'selected':'')+'>'+modes[m]+'</option>').join('');
        const ranges=['low','high'].map((bound,i)=>'<input type="number" inputmode="decimal" step="any" min="0" '+(def.unit==='%'?'max="100" ':'')+'data-bound="'+bound+'" aria-label="'+safe(def.label)+(i?'最高':'最低')+'" placeholder="'+(i?'最高':'最低')+'" value="'+safe(c[bound])+'" '+(c.mode==='missing'?'disabled':'')+'>').join('<span>至</span>');
        return '<div class="metric-condition" data-condition="'+k+'"><div class="metric-heading"><b>'+safe(def.label)+'（'+safe(def.unit)+'）</b>'+action('remove-metric','移除','link','data-key="'+k+'"')+'</div><select aria-label="'+safe(def.label)+'筛选口径" data-mode-select>'+mode+'</select><div class="metric-bounds">'+ranges+'</div></div>';
      }).join('');
    }
    function firmControls(){
      return firmKeys.map(k=>{
        const choices=[...new Set(allItems.map(x=>x.item[k]).filter(known).map(String))].sort((a,b)=>collator.compare(firmText(k,a),firmText(k,b)));
        const options=['','@known','@missing',...choices].map(val=>'<option value="'+safe(val)+'" '+(val===draft[k]?'selected':'')+'>'+safe(val?firmText(k,val):'不限')+'</option>').join('');
        return '<label>'+firmLabels[k]+'<select data-firm="'+k+'">'+options+'</select></label>';
      }).join('');
    }
    const rangePresets={
      protein:[['30','35','30–35% 维稳'],['36','42','36–42% 主流高蛋白'],['42','','≥42% 偏高']],
      fat:[['','10','≤10% 低脂'],['','14','≤14% 控重'],['14','18','14–18% 稳定'],['18','','≥18% 增重']]
    };
    function contents(){
      const groups=Object.entries(filterLabels).map(([key,label])=>{
        const buttons=['',...choices[key]].map(value=>action('draft',safe(value||'不限'),draft[key]===value?'choice chosen':'choice',`data-key="${key}" data-value="${safe(value)}" aria-pressed="${draft[key]===value}"`)).join('');
        return `<fieldset><legend>${label}</legend>${key==='func'?`<p class="hint field-note">${functionNote}</p>`:''}<div class="choices">${buttons}</div></fieldset>`;
      });
      function rangeRow(key,label){
        const isPrice=key==='price',unit=isPrice?'元/斤':'百分比';
        const inputs=['Min','Max'].map((bound,i)=>{
          const end=i?'最高':'最低',field=key+bound;
          return `<label><span class="sr">${rangeLabels[key]}${end}${unit}</span><input data-range="${field}" type="number" min="0" ${isPrice?'':'max="100"'} step="any" inputmode="decimal" placeholder="${end}" value="${safe(draft[field])}"></label>`;
        });
        const presets=(rangePresets[key]||[]).map(([lo,hi,lbl])=>{
          const on=draft[key+'Min']===lo&&draft[key+'Max']===hi;
          return action('range-preset',lbl,'preset-pill'+(on?' chosen':''),`data-key="${key}" data-min="${lo}" data-max="${hi}" aria-pressed="${on}"`);
        }).join('');
        return `<div class="range-row"><b>${label}</b>${inputs.join('<span>至</span>')}</div>${presets?`<div class="preset-row">${presets}</div>`:''}`;
      }
      const budget=`<fieldset class="range-fields"><legend>每斤预算（元/斤）</legend>${rangeRow('price','参考价')}</fieldset>`;
      const ranges=Object.entries(nutrients).map(([key,label])=>rangeRow(key,label)).join('');
      const nutrition=`<fieldset class="range-fields"><legend>粗蛋白 / 粗脂肪（%）</legend>${ranges}<p class="hint">点上方快捷区间一键填入，或直接手填保证值范围。</p></fieldset>`;
      const hasAdv=Boolean(draft.flavor||draft.func||Object.keys(draft.metrics).length||firmKeys.some(k=>k!=='origin'&&draft[k]));
      const more='<details class="advanced-block" '+(Object.keys(draft.metrics).length?'open':'')+'><summary>更多营养指标 · 磷、钙、微量元素</summary><div class="advanced-fields"><select aria-label="添加营养指标" id="add-metric"><option value="">选择要筛选的指标</option>'+metricOptions()+'</select><div id="extra-conditions">'+metricRows()+'</div><p class="hint">查低磷时选「明确上限或等值」。≥ 只表示保证下限。</p></div></details>';
      const firms='<details class="advanced-block" '+(firmKeys.some(k=>draft[k])?'open':'')+'><summary>品牌与工厂 · 自有、代工、年份</summary><div class="advanced-fields">'+firmControls()+'</div></details>';
      const advWrap=`<details class="advanced-block" ${hasAdv?'open':''}><summary>更多专业筛选 · 口味功能、总磷/钙与工厂</summary><div class="advanced-fields">${groups[2]}${groups[3]}${more}${firms}</div></details>`;
      return `<div class="filter-fields">${groups[0]}${budget}${nutrition}${groups[1]}<p id="range-error" role="status"></p>${advWrap}</div><div class="sheet-foot">${action('clear-draft','重置条件','link')}${action('apply',`查看 ${count()} 个产品`,'primary')}</div>`;
    }
    function syncPresetButtons(){
      for(const el of sheetBody.querySelectorAll('[data-action="range-preset"]')){
        const k=el.dataset.key, on=draft[k+'Min']===el.dataset.min&&draft[k+'Max']===el.dataset.max;
        el.classList.toggle('chosen',on);el.setAttribute('aria-pressed',on);
      }
    }
    function update(){
      const inputs=sheetBody.querySelectorAll('[data-range]');
      let issue='';
      for(const input of inputs){
        draft[input.dataset.range]=input.value;
        if(!input.validity.valid)issue=input.dataset.range.startsWith('price')?'预算请输入大于或等于 0 的金额':'营养指标请输入 0 到 100 之间的数值';
      }
      for(const [key,label] of Object.entries(rangeLabels)){
        if(draft[key+'Min']&&draft[key+'Max']&&Number(draft[key+'Min'])>Number(draft[key+'Max']))issue=label+'的最低值超过了最高值';
      }
      for(const el of sheetBody.querySelectorAll('[data-condition]')){
        const k=el.dataset.condition,c=draft.metrics[k];
        for(const input of el.querySelectorAll('[data-bound]')){
          input.disabled=c.mode==='missing';
          if(c.mode==='missing'){input.value='';c[input.dataset.bound]='';continue;}
          c[input.dataset.bound]=input.value;
          if(!input.validity.valid)issue=metricByKey.get(k).label+'的数值超出允许范围';
        }
        if(c.low&&c.high&&Number(c.low)>Number(c.high))issue=metricByKey.get(k).label+'的最低值超过了最高值';
      }
      syncPresetButtons();
      id('range-error').textContent=issue;
      const apply=sheetBody.querySelector('[data-action="apply"]');
      apply.disabled=Boolean(issue);
      apply.textContent=issue?'请调整范围':`查看 ${count()} 个产品`;
    }
    show('多条件筛选',contents(),(type,node)=>{
      if(type==='apply'){filters=draft;resetResultWindow();closeSheet();render();window.scrollTo(0,0);return;}
      if(type==='remove-metric'){delete draft.metrics[node.dataset.key];id('extra-conditions').innerHTML=metricRows();update();return;}
      if(type==='range-preset'){
        const k=node.dataset.key, lo=node.dataset.min, hi=node.dataset.max;
        const same=draft[k+'Min']===lo&&draft[k+'Max']===hi;
        const nextLo=same?'':lo, nextHi=same?'':hi;
        draft[k+'Min']=nextLo;draft[k+'Max']=nextHi;
        const minIn=sheetBody.querySelector(`[data-range="${k}Min"]`), maxIn=sheetBody.querySelector(`[data-range="${k}Max"]`);
        if(minIn)minIn.value=nextLo;
        if(maxIn)maxIn.value=nextHi;
        update();return;
      }
      if(type==='clear-draft'){
        draft.metrics={};id('extra-conditions').innerHTML='';
        for(const sel of sheetBody.querySelectorAll('[data-firm]')){draft[sel.dataset.firm]='';sel.value='';}
        for(const key of Object.keys(filterLabels))draft[key]='';
        for(const input of sheetBody.querySelectorAll('[data-range]'))input.value='';
      }
      else if(type==='draft')draft[node.dataset.key]=node.dataset.value;
      else return;
      for(const el of sheetBody.querySelectorAll('[data-action="draft"]')){
        const on=draft[el.dataset.key]===el.dataset.value;el.classList.toggle('chosen',on);el.setAttribute('aria-pressed',on);
      }
      update();
    });
    const fields=sheetBody.querySelector('.filter-fields');
    fields.addEventListener('input',e=>{if(e.target.matches('[data-range],[data-bound]'))update();});
    fields.addEventListener('change',e=>{
      const el=e.target;
      if(el.id==='add-metric'&&el.value){
        const k=el.value;
        if(!draft.metrics[k])draft.metrics[k]={mode:'declared',low:'',high:''};
        id('extra-conditions').innerHTML=metricRows();el.value='';
        id('extra-conditions').querySelector('[data-condition="'+k+'"] select').focus();
      }else if(el.hasAttribute('data-mode-select'))draft.metrics[el.closest('[data-condition]').dataset.condition].mode=el.value;
      else if(el.dataset.firm)draft[el.dataset.firm]=el.value;
      update();
    });
  }
  function entityButton(kind,key,label,cls='link'){return key?action('entity',safe(label)+' ›',cls,`data-kind="${kind}" data-id="${safe(key)}"`):safe(label||'未收录');}
  function archiveRows(kind,key){return allItems.filter(({product:p,item:v})=>kind==='brand'?p.brandId===key:v.factoryId===key);}
  const directoryRegions={
    brand:{domestic:'国内品牌',overseas:'海外品牌',unknown:'归属未明确'},
    factory:{domestic:'国内工厂',overseas:'海外工厂',unknown:'所在地未明确'}
  };
  function entityNewsCount(kind,id){
    const intel=publicLoader?publicLoader.intel:(typeof mobileIntel!=='undefined'?mobileIntel:null);
    return (kind==='brand'?intel?.brands?.[id]:intel?.factories?.[id])?.items?.length||0;
  }
  function directoryContent(route,kind){
    const list=kind==='factory'?mobileCatalog.factories:mobileCatalog.brands.filter(b=>route.page!=='brands'||archiveRows('brand',b.id).length);
    const needle=normalize(directoryQuery).trim(), labels=directoryRegions[kind];
    const match=list.filter(e=>normalize(e.name).includes(needle)&&(route.region==='all'||e.region===route.region));
    const entryButton=e=>{
      const rows=archiveRows(kind,e.id), nNews=entityNewsCount(kind,e.id);
      if(kind==='factory'){
        const allBrands=[...new Set(rows.map(x=>x.product.brand))];
        const brandList=allBrands.slice(0,4);
        const loc=(e.fields.find(([k])=>k==='所在地')?.[1]||'').split(/[，,；;（(]/)[0];
        const sub=[rows.length+' 款配方',loc,route.page==='intel'&&nNews?'公开记录 '+nNews+' 条':''].filter(Boolean).join(' · ');
        const brandsLine=brandList.length?`<span class="factory-brands">关联品牌：${safe(brandList.join('、'))}${brandList.length<allBrands.length?' 等':''}</span>`:'';
        return action('entity',`<div class="entry-top"><strong>${safe(e.short||e.name)}</strong><span class="entry-arrow">›</span></div><small>${safe(sub)}</small>${brandsLine}`,'entry factory-card',`data-kind="${kind}" data-id="${safe(e.id)}"`);
      }
      const sub=[rows.length+' 款配方',route.page==='intel'&&nNews?'公开记录 '+nNews+' 条':''].filter(Boolean).join(' · ');
      return action(route.page==='brands'?'brand-products':'entity',
        `<div class="entry-top"><strong>${safe(e.short||e.name)}</strong><span class="entry-arrow">›</span></div><small>${safe(sub)}</small>`,
        'entry brand-card',`data-kind="${kind}" data-id="${safe(e.id)}"`);
    };
    const groups=Object.entries(labels).map(([region,label])=>{
      const entries=match.filter(e=>(e.region||'unknown')===region);
      if(!entries.length)return '';
      if(kind==='factory'){
        entries.sort((a,b)=>(archiveRows('factory',b.id).length-archiveRows('factory',a.id).length)||collator.compare(a.name,b.name));
        const active=needle?entries:entries.filter(e=>archiveRows('factory',e.id).length>0);
        const zero=needle?[]:entries.filter(e=>archiveRows('factory',e.id).length===0);
        const activeHtml=active.length?'<div class="dir-list">'+active.map(entryButton).join('')+'</div>':'';
        const zeroHtml=zero.length?'<details class="zero-factories"><summary>暂无关联配方的工厂（'+zero.length+' 家）</summary><div class="dir-list">'+zero.map(entryButton).join('')+'</div></details>':'';
        return `<section class="dir-group" data-region="${region}"><h3>${label} <small>${entries.length}</small></h3>${activeHtml}${zeroHtml}</section>`;
      }
      const buttons=entries.map(entryButton).join('');
      return `<section class="dir-group" data-region="${region}"><h3>${label} <small>${entries.length}</small></h3><div class="brand-grid">${buttons}</div></section>`;
    }).join('');
    return groups||'<p class="empty">没有匹配的档案</p>';
  }
  function directoryPage(route){
    const intel=route.page==='intel',kind=intel?route.kind:'brand',title=intel?'情报库':'按品牌找粮';
    const regionOpts={all:'全部',domestic:directoryRegions[kind].domestic,overseas:directoryRegions[kind].overseas};
    const regionSwitch='<div class="directory-regions" role="group" aria-label="'+(kind==='brand'?'品牌归属':'工厂所在地')+'">'+
      Object.entries(regionOpts).map(([key,label])=>
        action('dir-region',label,route.region===key?'chosen':'',`data-region="${key}" aria-pressed="${route.region===key}"`)).join('')+'</div>';
    const subLine=intel?`<p class="intel-sub">收录 ${mobileCatalog.brands.length} 个品牌与 ${mobileCatalog.factories.length} 家工厂公开档案，按国内 / 海外客观查阅。</p>`:'';
    return (intel?'':nav('找粮','返回'))+`<header class="hero"><div class="mast"><h1 class="dir-heading">${title}</h1>${guideButton()}</div>${subLine}<label class="search"><span class="lens" aria-hidden="true"></span><input aria-label="搜索${kind==='brand'?'品牌':'工厂'}" id="dir-search" type="search" placeholder="搜索${kind==='brand'?'品牌中文名或英文名':'工厂名称'}" value="${safe(directoryQuery)}"></label></header><section class="directory">${intel?`<div class="intel-bar"><div class="switch">${action('dir-kind','品牌档案',kind==='brand'?'chosen':'','data-mode="brand"')}${action('dir-kind','工厂档案',kind==='factory'?'chosen':'','data-mode="factory"')}</div>${regionSwitch}</div>`:regionSwitch}<div id="dir-results">${directoryContent(route,kind)}</div></section>`;
  }
  function sourceList(refs){
    if(!refs?.length)return '';
    return '<ul class="news-sources">'+refs.map(s=>'<li>'+(/^https?:\/\//i.test(s.url)?'<a href="'+safe(s.url)+'" target="_blank" rel="noopener noreferrer">'+safe(s.name)+'</a>':safe(s.name))+'</li>').join('')+'</ul>';
  }
  function classifyRecord(e, isBrand){
    const st=String(e.status||''), tt=String(e.title||''), bd=String(e.body||'');
    const full=st+' '+tt+' '+bd;
    if(/召回|抽检不合格|行政处罚|监管通报|市监通报|FDA|CFIA|责令/i.test(tt+' '+st)&&!/未见监管|未发现异常/.test(st)){
      return {label:'监管 / 召回', cls:'rec-reg', rank:1};
    }
    if(/黑猫|投诉|个案|消费者称|和解|拒赔/.test(full)){
      return {label:'消费者个案', cls:'rec-case', rank:3};
    }
    return {label:isBrand?'媒体 / 动态':'工厂动态', cls:'rec-media', rank:2};
  }
  function renderRecordCard(e, isBrand){
    if(!e.title){
      return `<article class="rec-plain-card">${e.date?`<time class="rec-plain-date">${safe(e.date)}</time>`:''}<p>${safe(e.body||'')}</p>${e.sources?.length?sourceList(e.sources):''}</article>`;
    }
    const cat=classifyRecord(e, isBrand);
    const statusNote=e.status && !/^个案$/.test(e.status.trim()) ? e.status.trim() : '';
    const metaParts=[e.date?`<time>${safe(e.date)}</time>`:'',`<em class="rec-tag ${cat.cls}">${cat.label}</em>`].filter(Boolean).join('');
    const bodyHtml=(statusNote?`<p class="rec-status-line">处理状态：${safe(statusNote)}</p>`:'')
      +(e.body?`<p>${safe(e.body)}</p>`:'')
      +(e.sources?.length?sourceList(e.sources):'');
    return `<details class="rec-card ${cat.cls}"><summary class="rec-summary"><div class="rec-top">${metaParts}<span class="rec-chev">详情</span></div><strong class="rec-title">${safe(e.title)}</strong></summary><div class="rec-body">${bodyHtml||'<p class="hint">暂无更多正文说明</p>'}</div></details>`;
  }
  function newsBlock(kind,key,preview=false){
    const intel=publicLoader ? publicLoader.intel : mobileIntel;
    const brand=kind==='brand',entry=(brand?intel.brands:intel.factories)[key];
    const title=preview?(brand?'品牌公开记录':'工厂动态'):(brand?'公开记录':'工厂动态');
    if(!entry)return preview?'':`<section class="news-block" id="entity-news"><div class="rec-empty">暂未收录相关公开记录</div></section>`;
    const rawItems=entry.items||[];
    const sorted=brand
      ? [...rawItems].map((item,idx)=>({item,idx,rank:classifyRecord(item,true).rank})).sort((a,b)=>a.rank-b.rank || a.idx-b.idx).map(x=>x.item)
      : rawItems;
    const scope=brand
      ?'客观收录公开渠道信息，区分官方监管/召回通报与第三方平台消费者个案；单一消费者个案不代表批次性质量结论。'
      :`客观收录工厂产能、基地扩张、资质与公开动态${entry.asOf?'（资料截至 '+entry.asOf+'）':''}。`;
    const lim=preview?(brand?1:2):sorted.length;
    const feed=sorted.slice(0,lim).map(e=>renderRecordCard(e,brand)).join('');
    const refs=entry.sources?.length?'<details class="news-refs"><summary>工厂动态公开来源（'+entry.sources.length+'）</summary>'+sourceList(entry.sources)+'</details>':'';
    const pool=!preview&&entry.archiveSources?.length?'<details class="news-refs"><summary>'+(brand?'品牌':'工厂')+'档案公开来源（'+entry.archiveSources.length+'）</summary>'+sourceList(entry.archiveSources)+'</details>':'';
    const more=preview&&sorted.length>lim?action('entity','看全部 '+sorted.length+' 条'+(brand?'公开记录':'工厂动态')+' ›','more','data-kind="'+kind+'" data-id="'+safe(key)+'" data-section="news"'):'';
    const head=preview?'<h2>'+title+(sorted.length?' <small>'+sorted.length+' 条</small>':'')+'</h2>':'';
    const emptyText='<div class="rec-empty">暂未收录相关公开记录</div>';
    return '<section class="news-block"'+(preview?'':' id="entity-news"')+'>'+head+(sorted.length?'<p class="rec-disclaimer">'+safe(scope)+'</p>':'')+(feed?`<div class="rec-list">${feed}</div>`:emptyText)+refs+pool+more+'</section>';
  }
  function entityPage(route){
    const isBrand=route.kind==='brand',entity=(isBrand?brandById:factoryById).get(route.id);
    const entries=archiveRows(route.kind,route.id);
    const linked=new Map(), grouped=new Map();
    for(const {product:p,item:v} of entries){
      const counterpart=isBrand?factoryById.get(v.factoryId):brandById.get(p.brandId);
      if(counterpart)linked.set(counterpart.id,counterpart);
      if(!grouped.has(p.id))grouped.set(p.id,{p,rows:[]});
      grouped.get(p.id).rows.push(v);
    }
    const prodGroups=[...grouped.values()].sort((a,b)=>Number(b.rows.some(v=>v.core))-Number(a.rows.some(v=>v.core)) || ((representative(a.rows)?.price??999)-(representative(b.rows)?.price??999)));
    const prices=entries.map(x=>x.item.price).filter(Number.isFinite);
    const priceBand=prices.length?(Math.min(...prices)===Math.max(...prices)?`¥${Math.min(...prices)}`:`¥${Math.min(...prices)}–${Math.max(...prices)}`):'待补';
    const regionLabel=directoryRegions[route.kind][entity.region||'unknown']||(isBrand?'品牌':'工厂');
    const subFieldKey=isBrand?'集团关系':'所在地';
    const subFieldVal=(entity.fields.find(([k])=>k===subFieldKey)?.[1]||'').split(/[，,；;（(]/)[0];
    const newsCount=entityNewsCount(route.kind,route.id);
    const tabLabels=['基本档案',`关联产品 (${prodGroups.length})`,`${isBrand?'公开记录':'工厂动态'} (${newsCount})`];
    const hero=`<header class="entity-hero-card"><div class="entity-hero-top"><span class="entity-badge">${safe(regionLabel)}</span>${entity.date?`<small>核对至 ${safe(entity.date)}</small>`:''}</div><h1>${safe(entity.name)}</h1>${subFieldVal?`<p class="entity-subline">${safe(subFieldKey)}：${safe(subFieldVal)}</p>`:''}<div class="entity-kpis"><div><span>收录配方</span><b>${entries.length}<small>款</small></b></div><div><span>${isBrand?'关联工厂':'关联品牌'}</span><b>${linked.size}<small>${isBrand?'家':'个'}</small></b></div><div><span>参考价位带</span><b>${safe(priceBand)}${prices.length?'<small>/斤</small>':''}</b></div></div></header>`;
    let body='';
    if(route.tab===0){
      const fieldsHtml=entity.fields.length
        ? `<div class="entity-card">${entity.fields.map(([k,v])=>field(k,v)).join('')}</div>`
        : '<p class="hint">暂无公开档案摘要</p>';
      const profiles=[...linked.values()].map(x=>entityButton(isBrand?'factory':'brand',x.id,x.short||x.name,'rel')).join('');
      const relHtml=profiles?`<div class="entity-rel-block"><h2>${isBrand?'关联工厂':'关联品牌'} <small>${linked.size} ${isBrand?'家':'个'}</small></h2><div class="relations">${profiles}</div></div>`:'';
      const prodCta=prodGroups.length?action('tab',`查看全部 ${prodGroups.length} 款关联产品 ›`,'more','data-index="1"'):'';
      body=fieldsHtml+relHtml+prodCta;
    }else if(route.tab===1){
      const shown=prodGroups.slice(0,entityLimit);
      body=shown.length
        ? `<div class="card-list">${shown.map(({p,rows})=>productRow(p,rows)).join('')}</div>${prodGroups.length>entityLimit?action('more-related',`再看 ${Math.min(12,prodGroups.length-entityLimit)} 款产品`,'more'):''}`
        : '<div class="rec-empty">当前库内暂未收录该档案关联的猫粮配方</div>';
    }else{
      body=newsBlock(route.kind,route.id,false);
    }
    return nav(isBrand?'品牌档案':'工厂档案','返回')+hero+tabBar(tabLabels,route.tab)+`<section class="panel entity-panel">${body}</section>`;
  }
  function mapPage(route){
    const core=route.scope!=='all'&&!searchesFullCatalog(filters);
    const entries=foundProducts().flatMap(([,rows])=>core?rows.filter(v=>v.core):rows);
    const graph=phoneAnalysis.distribution(entries,route.mode,route.zoom);
    const selected=graph.points.find(pt=>pt.key===route.point);
    const modes=Object.entries(phoneAnalysis.chartModes).map(([key,mode])=>action('map-mode',mode.label,route.mode===key?'chosen':'','data-mode="'+key+'" aria-pressed="'+(route.mode===key)+'"')).join('');
    const xTitle=graph.x.label+'（'+graph.x.unit+'）',yTitle=graph.y.label+'（'+graph.y.unit+'）';
    const mapX=val=>38+282*(val-graph.x.min)/(graph.x.max-graph.x.min);
    const mapY=val=>190-153*(val-graph.y.min)/(graph.y.max-graph.y.min);
    function axisTicks(axis,vertical){
      const ticks=[];
      for(let n=axis.min;n<=axis.max+axis.step/100;n+=axis.step){
        const pos=vertical?mapY(n):mapX(n);
        ticks.push(vertical?'<line x1="38" x2="320" y1="'+pos+'" y2="'+pos+'"/><text x="31" y="'+(pos+4)+'" text-anchor="end">'+n+'</text>'
          :'<line x1="'+pos+'" x2="'+pos+'" y1="37" y2="190"/><text x="'+pos+'" y="210" text-anchor="middle">'+n+'</text>');
      }
      return ticks.join('');
    }
    const refLines=[];
    let sweetSpot='';
    if(route.mode==='nutrition'){
      const sx0=Math.max(30,graph.x.min), sx1=Math.min(42,graph.x.max), sy0=Math.max(10,graph.y.min), sy1=Math.min(18,graph.y.max);
      if(sx1>sx0&&sy1>sy0){
        const rx=mapX(sx0), rw=mapX(sx1)-rx, ry=mapY(sy1), rh=mapY(sy0)-ry;
        sweetSpot=`<g class="sweet-zone"><rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="4"/>${rw>62&&rh>24?`<text x="${(rx+5).toFixed(1)}" y="${(ry+rh-5).toFixed(1)}">常见均衡区</text>`:''}</g>`;
      }
      if(10>=graph.y.min&&10<=graph.y.max)refLines.push(`<line class="ref-line" x1="38" x2="320" y1="${mapY(10)}" y2="${mapY(10)}"/><text class="ref-lbl" x="318" y="${mapY(10)-3}" text-anchor="end">低脂线 10%</text>`);
      if(14>=graph.y.min&&14<=graph.y.max)refLines.push(`<line class="ref-line" x1="38" x2="320" y1="${mapY(14)}" y2="${mapY(14)}"/><text class="ref-lbl" x="318" y="${mapY(14)-3}" text-anchor="end">控重线 14%</text>`);
      if(18>=graph.y.min&&18<=graph.y.max)refLines.push(`<line class="ref-line" x1="38" x2="320" y1="${mapY(18)}" y2="${mapY(18)}"/><text class="ref-lbl" x="318" y="${mapY(18)-3}" text-anchor="end">增重线 18%</text>`);
      if(35>=graph.x.min&&35<=graph.x.max)refLines.push(`<line class="ref-line" x1="${mapX(35)}" x2="${mapX(35)}" y1="37" y2="190"/><text class="ref-lbl" x="${mapX(35)+3}" y="47">35%高蛋白</text>`);
      if(42>=graph.x.min&&42<=graph.x.max)refLines.push(`<line class="ref-line" x1="${mapX(42)}" x2="${mapX(42)}" y1="37" y2="190"/><text class="ref-lbl" x="${mapX(42)+3}" y="59">42%偏高</text>`);
    }else{
      if(route.zoom==='100'&&15>=graph.x.min&&15<=graph.x.max)refLines.push(`<line class="ref-line" x1="${mapX(15)}" x2="${mapX(15)}" y1="37" y2="190"/><text class="ref-lbl" x="${mapX(15)+3}" y="47">15元</text>`);
      if(25>=graph.x.min&&25<=graph.x.max)refLines.push(`<line class="ref-line" x1="${mapX(25)}" x2="${mapX(25)}" y1="37" y2="190"/><text class="ref-lbl" x="${mapX(25)+3}" y="${route.zoom==='100'?59:47}">25元性价比</text>`);
      if(40>=graph.x.min&&40<=graph.x.max)refLines.push(`<line class="ref-line" x1="${mapX(40)}" x2="${mapX(40)}" y1="37" y2="190"/><text class="ref-lbl" x="${mapX(40)+3}" y="${route.zoom==='100'?71:59}">40元高端</text>`);
      if(route.mode==='priceProtein'){
        if(35>=graph.y.min&&35<=graph.y.max)refLines.push(`<line class="ref-line" x1="38" x2="320" y1="${mapY(35)}" y2="${mapY(35)}"/><text class="ref-lbl" x="318" y="${mapY(35)-3}" text-anchor="end">35%高蛋白</text>`);
        if(42>=graph.y.min&&42<=graph.y.max)refLines.push(`<line class="ref-line" x1="38" x2="320" y1="${mapY(42)}" y2="${mapY(42)}"/><text class="ref-lbl" x="318" y="${mapY(42)-3}" text-anchor="end">42%偏高</text>`);
      }else{
        if(10>=graph.y.min&&10<=graph.y.max)refLines.push(`<line class="ref-line" x1="38" x2="320" y1="${mapY(10)}" y2="${mapY(10)}"/><text class="ref-lbl" x="318" y="${mapY(10)-3}" text-anchor="end">低脂 10%</text>`);
        if(14>=graph.y.min&&14<=graph.y.max)refLines.push(`<line class="ref-line" x1="38" x2="320" y1="${mapY(14)}" y2="${mapY(14)}"/><text class="ref-lbl" x="318" y="${mapY(14)-3}" text-anchor="end">控重 14%</text>`);
        if(18>=graph.y.min&&18<=graph.y.max)refLines.push(`<line class="ref-line" x1="38" x2="320" y1="${mapY(18)}" y2="${mapY(18)}"/><text class="ref-lbl" x="318" y="${mapY(18)-3}" text-anchor="end">增重 18%</text>`);
      }
    }
    let selectionRing='', pickedPins='';
    const orderedPoints=selected?[...graph.points.filter(pt=>pt!==selected),selected]:graph.points;
    const dots=orderedPoints.map(pt=>{
      const cx=mapX(pt.x), cy=mapY(pt.y);
      const r=Math.min(10,3.7+Math.sqrt(pt.items.length-1)*1.4);
      if(selected===pt)selectionRing='<g class="selection-ring"><circle cx="'+cx+'" cy="'+cy+'" r="'+(r+2)+'"/><circle cx="'+cx+'" cy="'+cy+'" r="'+(r+3.5)+'"/></g>';
      return '<circle data-coordinate="'+pt.key+'" cx="'+cx+'" cy="'+cy+'" r="'+r+'" class="'+(selected===pt?'selected-dot':'')+'"/>';
    });
    picked.forEach((sku,idx)=>{
      const rec=bySku.get(sku)?.item;if(!rec)return;
      const xv=route.mode==='nutrition'?rec.protein:rec.price, yv=route.mode==='priceProtein'?rec.protein:rec.fat;
      if(!Number.isFinite(xv)||!Number.isFinite(yv)||xv<graph.x.min||xv>graph.x.max||yv<graph.y.min||yv>graph.y.max)return;
      const px=mapX(xv), py=mapY(yv);
      pickedPins+=`<g class="picked-pin pin-${idx}"><circle cx="${px}" cy="${py}" r="7.5"/><text x="${px}" y="${py+3.2}" text-anchor="middle">${idx?'B':'A'}</text></g>`;
    });
    const plot='<svg id="distribution-chart" role="img" aria-label="'+safe(xTitle+'与'+yTitle+'分布图')+'" viewBox="0 0 344 240">'
      +sweetSpot
      +'<g class="gridlines">'+axisTicks(graph.x,false)+axisTicks(graph.y,true)+'</g>'
      +'<g class="ref-lines">'+refLines.join('')+'</g>'
      +'<text x="13" y="19">'+safe(yTitle)+'</text><text x="320" y="233" text-anchor="end">'+safe(xTitle)+'</text>'
      +'<g class="plot-dots">'+dots.join('')+'</g>'+selectionRing+pickedPins+'</svg>';
    const scopeBtn=searchesFullCatalog(filters)?'':`<div class="switch mini-switch" role="group" aria-label="入图范围">${action('map-scope','主打款',core?'chosen':'','data-scope="core" aria-pressed="'+core+'"')}${action('map-scope','全部',!core?'chosen':'','data-scope="all" aria-pressed="'+(!core)+'"')}</div>`;
    const zoom=route.mode==='nutrition'?'':action('map-zoom',route.zoom==='100'?'显示全部价格':'≤100元/斤','tool-pill'+(route.zoom==='100'?' chosen':''),'aria-pressed="'+(route.zoom==='100')+'"');
    const range=[filters.origin&&firmText('origin',filters.origin),core?'核心款':searchesFullCatalog(filters)?'符合条件的配方':'全部配方'].filter(Boolean).join(' · ');
    const counts=[range+' · '+graph.count+' 款入图',graph.missing?'缺值 '+graph.missing+' 款':'',graph.outside?'超范围 '+graph.outside+' 款':''].filter(Boolean).join('，');
    const choice=graph.points.map(pt=>'<option value="'+pt.key+'" '+(selected===pt?'selected':'')+'>'+pt.x+graph.x.unit+' / '+pt.y+graph.y.unit+' · '+pt.items.length+' 款</option>').join('');
    const cards=selected?'<h2>'+selected.x+graph.x.unit+' / '+selected.y+graph.y.unit+' · '+selected.items.length+' 款配方</h2>'+selected.items.map(v=>{
      const p=bySku.get(v.id).product;
      return '<div class="map-card">'+action('open-related','<strong>'+safe(p.brand+' · '+p.title)+'</strong><small>'+safe(variant(v))+' · '+safe(price(v))+'</small>','entry',skuAttr(v))
        +action('pick',picked.includes(v.id)?'✓ 已加入':'＋ 对比','small-btn',skuAttr(v))+'</div>';
    }).join(''):'';
    const mapHint='点圆查看配方；虚线为査老师个人选粮理念参考线'+(route.mode==='nutrition'?'，浅色区为 30–42% 蛋白 × 10–18% 脂肪常见均衡带':'')+(picked.length?'；已标出对比中的 A/B 配方':'')+'。';
    return nav('配方分布图','返回')+'<div class="map-page"><h1>配方分布图</h1><div class="switch map-modes">'+modes+'</div><div class="map-meta"><span>'+counts+'</span><div class="map-controls">'+scopeBtn+zoom+'</div></div>'
      +(graph.count?plot+'<p class="hint">'+mapHint+'</p><select aria-label="按坐标选择配方" id="coordinates"><option value="">按坐标选择配方</option>'+choice+'</select>'+cards:'<div class="empty">当前范围内没有可绘制的配方</div>')+'</div>';
  }
  function selectPoint(key){
    const route=getRoute();
    history.replaceState(history.state,'','#'+new URLSearchParams({...route,point:key}));
    render();
  }
  function bcsInfo(score){
    const s=Math.max(1,Math.min(9,Math.round(Number(score)||5)));
    if(s<=3)return {score:s, group:'thin', label:'偏瘦', desc:'肋骨容易摸到甚至可见，腰线凹陷明显，建议排查寄生虫/肠胃后适度提能。'};
    if(s<=5)return {score:s, group:'normal', label:'理想体况', desc:'肋骨覆薄脂肪层、轻触可摸到，俯视有柔和腰线，是理想的维稳状态。'};
    if(s<=7)return {score:s, group:'heavy', label:'偏重', desc:'肋骨较难摸到，腰线变模糊，腹部脂肪垫明显，建议称克喂食并控脂。'};
    return {score:s, group:'heavy', label:'肥胖', desc:'肋骨被厚脂肪覆盖、无明显腰线，需严格按目标体重与热量渐进减重，切忌节食。'};
  }
  function budgetBounds(q){
    if(q.budget==='custom'){
      const lo=q.priceMin!==''&&Number.isFinite(Number(q.priceMin))?Number(q.priceMin):null;
      const hi=q.priceMax!==''&&Number.isFinite(Number(q.priceMax))?Number(q.priceMax):null;
      return {min:lo, max:hi};
    }
    const t=budgetByKey[q.budget]||budgetByKey['any'];
    return {min:t.min, max:t.max};
  }
  function budgetLabel(q){
    const {min,max}=budgetBounds(q);
    if(min===null&&max===null)return '不限预算';
    if(min!==null&&max!==null)return `${min}–${max}元/斤`;
    if(min!==null)return `≥${min}元/斤`;
    return `≤${max}元/斤`;
  }
  function computeEnergy(q, kcalPer100g=390, pricePerJin=null, bagKg=1.5, wetGrams=0, wetKcal=95){
    const tier=ageByKey[q.age]||ageByKey.adult;
    const bcs=bcsInfo(q.bcs);
    const rawW=Number(q.weight);
    const weight=Number.isFinite(rawW)&&rawW>=0.3&&rawW<=20?rawW:4.5;
    const isKitten=tier.stage==='幼猫';
    const idealWeight=isKitten||bcs.score===5?weight:Math.max(1.5, Number((weight/(1+(bcs.score-5)*0.1)).toFixed(2)));
    const calcWeight=!isKitten&&bcs.score>=7?idealWeight:weight;
    const rer=Math.round(70*Math.pow(calcWeight,0.75));
    let factor=tier.factor || (q.neutered?tier.factorNeutered:tier.factorIntact);
    let note=tier.note || (q.neutered?`${tier.label}已绝育参考系数 ${factor}×RER`:`${tier.label}未绝育参考系数 ${factor}×RER`);
    if(!isKitten&&bcs.score>=7){factor=0.8;note=`BCS ${bcs.score} 偏重/肥胖：按估算理想体重 ${idealWeight} kg × 0.8 减重起点估算`;}
    else if(!isKitten&&bcs.score<=3){factor=1.4;note=`BCS ${bcs.score} 偏瘦：按当前体重 ${weight} kg × 1.4 温和增重估算`;}
    const der=Math.round(rer*factor);
    const kcal=Number(kcalPer100g)>=250&&Number(kcalPer100g)<=550?Number(kcalPer100g):390;
    const wetG=Math.max(0, Number(wetGrams)||0);
    const wetK=Number(wetKcal)>=40&&Number(wetKcal)<=250?Number(wetKcal):95;
    const wetCal=Math.round(wetG*(wetK/100));
    const dryDer=Math.max(0, der-wetCal);
    const grams=Math.round(dryDer/(kcal/100));
    const gramsLow=Math.round(dryDer/4.1), gramsHigh=Math.round(dryDer/3.75);
    const bagGrams=(Number(bagKg)>0?Number(bagKg):1.5)*1000;
    const bagDays=grams>0?Math.round(bagGrams/grams):0;
    const monthlyCost=grams>0&&Number.isFinite(pricePerJin)&&pricePerJin>0?Math.round((grams*30/500)*pricePerJin):null;
    return {weight, idealWeight, calcWeight, rer, factor, der, wetG, wetK, wetCal, dryDer, note, kcal, grams, gramsLow, gramsHigh, bagDays, monthlyCost, bcs, tier};
  }
  function openBcsModal(onApply){
    let touch={ribs:1, waist:1, belly:1};
    const scoreFromTouch=()=>Math.max(1,Math.min(9, 2 + touch.ribs + touch.waist + touch.belly));
    function bodyHtml(){
      const cur=quizState.bcs, info=bcsInfo(cur);
      const row=(k,title,opts)=>`<div class="bcs-q"><b>${title}</b><div class="quiz-grid cols-3">${opts.map(([v,lbl])=>action('bcs-touch',lbl,'quiz-opt'+(touch[k]===v?' chosen':''),`data-k="${k}" data-v="${v}"`)).join('')}</div></div>`;
      const nums=[1,2,3,4,5,6,7,8,9].map(n=>action('bcs-num',String(n),'bcs-pill'+(n===cur?' chosen':''),`data-v="${n}"`)).join('');
      return `<figure class="bcs-figure"><img src="directions/bcs-cat.webp" alt="猫 BCS 九分制分段示意图" loading="lazy"><figcaption>査老师知识库 · 猫 BCS 九分制分段参考</figcaption></figure>`
        +`<div class="bcs-touch-box"><p class="hint">不确定的话，按下面 3 步摸一摸自动估分：</p>`
        +row('ribs','1. 轻摸肋骨',[[0,'骨感突出'],[1,'轻触可摸到'],[2,'隔层脂肪难摸']])
        +row('waist','2. 俯视腰线',[[0,'明显内凹'],[1,'柔和可见'],[2,'模糊或外鼓']])
        +row('belly','3. 腹部与脂肪垫',[[0,'上收紧绷'],[1,'少量脂肪垫'],[2,'下垂偏厚']])
        +`</div><div class="bcs-direct"><b>直接点选 BCS 分数（当前 ${cur} 分 · ${info.label}）</b><div class="bcs-scale">${nums}</div><p class="hint" id="bcs-live-desc">${safe(info.desc)}</p></div>`
        +`<div class="sheet-foot">${action('close','取消','link')}${action('bcs-confirm',`使用 BCS ${cur} 分`,'primary')}</div>`;
    }
    show('10 秒猫 BCS 体况速评',bodyHtml(),(type,node)=>{
      if(type==='bcs-touch'){
        touch[node.dataset.k]=Number(node.dataset.v);
        quizState.bcs=scoreFromTouch();
        show('10 秒猫 BCS 体况速评',bodyHtml(),modalAction);
        return;
      }
      if(type==='bcs-num'){
        quizState.bcs=Number(node.dataset.v);
        show('10 秒猫 BCS 体况速评',bodyHtml(),modalAction);
        return;
      }
      if(type==='bcs-confirm'){
        saveView();closeSheet();if(onApply)onApply();else render();
      }
    });
  }
  function quizProfile(q){
    const tier=ageByKey[q.age]||ageByKey.adult, bcs=bcsInfo(q.bcs);
    const axes=[{label:'蛋白密度',val:3},{label:'热量控制',val:3},{label:'肠胃温和',val:3},{label:'控磷意识',val:2},{label:'品控稳定',val:3}];
    if(tier.stage==='幼猫'){axes[0].val+=2;axes[1].val-=1;axes[2].val+=1;axes[4].val+=1;}
    if(tier.key==='mature'){axes[1].val+=1;axes[3].val+=1;axes[4].val+=1;}
    if(tier.key==='senior'){axes[1].val+=1;axes[2].val+=1;axes[3].val+=2;axes[4].val+=1;}
    if(q.neutered&&tier.stage!=='幼猫')axes[1].val=Math.min(5,axes[1].val+1);
    if(bcs.group==='thin'){axes[0].val+=1;axes[1].val=Math.max(1,axes[1].val-2);}
    if(bcs.group==='heavy'){axes[1].val=5;axes[0].val=Math.min(5,axes[0].val+1);}
    const has=k=>q.focus.includes(k);
    if(has('gut'))axes[2].val=5;
    if(has('phosphorus'))axes[3].val=5;
    if(has('hairball'))axes[2].val=Math.min(5,axes[2].val+1);
    if(has('coat'))axes[0].val=Math.min(5,axes[0].val+1);
    if(q.route==='research')axes[4].val=5;
    if(q.route==='fresh')axes[0].val=Math.min(5,axes[0].val+1);
    axes.forEach(a=>{a.val=Math.max(1,Math.min(5,a.val));});
    const tips=[];
    if(tier.key==='kitten_early'){
      tips.push('4 月龄内离乳幼猫胃容量小、菌群尚在建立，优先选易消化、便便成型的幼猫配方，少食多餐、忌频繁换主力干粮。');
      tips.push('防长大挑食（食物恐新症）靠「主粮稳住底盘 + 3–7 月龄肠胃稳时少量尝鲜罐头与不同肉源」，一次试一种观察便便。');
    }else if(tier.key==='kitten_grow'){
      tips.push('3–9 月龄“抽条期”显瘦很正常，只要每月稳步涨秤、便便成型就不必焦虑，更不要为了催胖频繁换粮。');
      tips.push('趁 3–7 月龄口味窗口期、肠胃健康时，主力干粮稳住吃 1–2 袋，同时少量接触不同质地（罐头/复水冻干）和肉源，可明显降低成年食物恐新症风险。');
    }
    else if(tier.stage==='老年猫')tips.push('7岁以上熟龄/高龄猫建议定期体检，并同时留意肌肉量（MCS）与总磷标示口径（区分保证下限 ≥ 与明确上限 ≤）。');
    else tips.push('健康成年猫不必盲目追极限高蛋白，先看长期喂养后的便便、体况趋势和饮水表现是否稳定。');
    if(bcs.group==='heavy')tips.push(`当前 BCS ${bcs.score} 分偏重：先管住零食与全天总喂食量（按理想体重估算的 DER 称克）；若要换控重粮，优先看粗脂肪 ≤14% 且蛋白仍稳在 35% 以上的配方，切忌大幅饿瘦。`);
    else if(bcs.group==='thin')tips.push(`当前 BCS ${bcs.score} 分偏瘦：先排查寄生虫、口腔或肠胃吸收问题，再选脂肪与能量密度偏高、适口性稳定的配方。`);
    else if(has('gut'))tips.push('肠胃敏感的猫建议优先看肉源相对单一、工艺稳定的配方，换粮严格走 7–10 天过渡。');
    else if(has('phosphorus'))tips.push('日常控磷意识很好，但「磷≥0.8%」只表示最低保证值，不代表实际低磷；涉及肾脏异常请遵医嘱。');
    if(q.route==='research')tips.push('你偏重「研究与品控稳定」路线：重点看品牌研发历史、自有工厂及喂养研究记录，不必被配料表是否含谷物/肉粉绑架。');
    else if(q.route==='fresh')tips.push('你偏重「高肉原料与性价比」路线：同价位重点比配料前几位肉源清晰度、生产工厂及蛋白/价格匹配度。');
    else tips.push('跨路线对比时（如皇家/冠能 vs 国产鲜肉粮），记住前者卖的是研究与稳定，后者卖的是原料结构与性价比，按自家猫反应选。');
    return {axes,tips:tips.slice(0,3)};
  }
  function radarSvg(axes){
    const cx=140,cy=116,R=72;
    const pt=(i,ratio)=>{const a=-Math.PI/2+i*2*Math.PI/5;return [cx+R*ratio*Math.cos(a),cy+R*ratio*Math.sin(a)];};
    const rings=[0.2,0.4,0.6,0.8,1].map(r=>'<polygon class="radar-ring" points="'+[0,1,2,3,4].map(i=>pt(i,r).map(n=>n.toFixed(1)).join(',')).join(' ')+'"/>').join('');
    const spokes=[0,1,2,3,4].map(i=>{const [x,y]=pt(i,1);return `<line class="radar-spoke" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;}).join('');
    const polyPts=axes.map((a,i)=>pt(i,a.val/5));
    const poly='<polygon class="radar-area" points="'+polyPts.map(p=>p.map(n=>n.toFixed(1)).join(',')).join(' ')+'"/>';
    const dots=polyPts.map(([x,y])=>`<circle class="radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.8"/>`).join('');
    const labels=axes.map((a,i)=>{
      const [x,y]=pt(i,1.27), anchor=Math.abs(x-cx)<8?'middle':x>cx?'start':'end';
      return `<text class="radar-label" x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}" text-anchor="${anchor}">${safe(a.label)}</text>`;
    }).join('');
    return `<svg class="radar-svg" viewBox="0 0 280 232" role="img" aria-label="猫咪五维选粮需求画像">${rings}${spokes}${poly}${dots}${labels}</svg>`;
  }
  function quizCandidates(q){
    const tier=ageByKey[q.age]||ageByKey.adult, bcs=bcsInfo(q.bcs), bounds=budgetBounds(q);
    const researchBrands=/皇家|冠能|希尔思|爱肯拿|渴望|素力高|百利|麦富迪|比乐|网易|福摩/;
    const budgetMatch=v=>(bounds.min===null&&bounds.max===null)||(Number.isFinite(v.price)&&(bounds.min===null||v.price>=bounds.min)&&(bounds.max===null||v.price<=bounds.max));
    const stageMatch=v=>v.stage===tier.stage||v.stage==='全阶段';
    const scored=[];
    for(const p of products){
      let rows=p.items.filter(v=>stageMatch(v)&&budgetMatch(v));
      if(q.coreOnly)rows=rows.filter(v=>v.core);
      if(!rows.length)continue;
      const v=representative(rows)||rows[0];
      let score=v.core?5:0;
      const reasons=[];
      if(v.stage===tier.stage){score+=3;reasons.push(tier.stage+'专用');}else reasons.push('全阶段');
      if(bounds.min!==null||bounds.max!==null)reasons.push('符合预算');
      if(bcs.group==='heavy'&&Number.isFinite(v.fat)&&v.fat<=14){score+=4;reasons.push('脂肪≤14%');}
      if(bcs.group==='thin'&&Number.isFinite(v.fat)&&v.fat>=18){score+=4;reasons.push('高能量密度');}
      if(q.focus.includes('phosphorus')&&v.readings?.phosphorus?.bounded&&v.readings.phosphorus.value<=1.3){score+=5;reasons.push('磷上限≤1.3%');}
      if(q.focus.includes('hairball')&&v.functions.some(fn=>/毛球|排毛/.test(fn))){score+=4;reasons.push('排毛定位');}
      if(q.focus.includes('coat')&&v.functions.some(fn=>/美毛|皮毛/.test(fn))){score+=4;reasons.push('美毛定位');}
      if(q.focus.includes('gut')&&v.functions.some(fn=>/肠胃|消化/.test(fn))){score+=4;reasons.push('肠胃定位');}
      if(q.route==='research'){
        if(v.production==='自有'){score+=3;reasons.push('自有生产');}
        if(researchBrands.test(p.brand)||(Number.isFinite(v.brandYear)&&v.brandYear<=2012)){score+=4;reasons.push('成熟品牌');}
      }else if(q.route==='fresh'){
        if(Number.isFinite(v.protein)&&v.protein>=40){score+=3;reasons.push('蛋白≥40%');}
        if(/烘焙|风干|冻干/.test(v.process)){score+=2;reasons.push(v.process);}
      }else if(v.production==='自有'){score+=2;reasons.push('自有生产');}
      scored.push({p,rows,v,score,reasons:[...new Set(reasons)].slice(0,3)});
    }
    return scored.sort((a,b)=>b.score-a.score||(a.v.price??999)-(b.v.price??999));
  }
  function quizPage(){
    const q=quizState, tier=ageByKey[q.age]||ageByKey.adult, bcs=bcsInfo(q.bcs);
    const opt=(group,val,label,sub='')=>{
      const on=group==='focus'?q.focus.includes(val):group==='neutered'?String(q.neutered)===String(val):q[group]===val;
      return action('quiz-opt',`<strong>${safe(label)}</strong>${sub?`<small>${safe(sub)}</small>`:''}`,'quiz-opt'+(on?' chosen':''),`data-group="${group}" data-value="${safe(val)}" aria-pressed="${on}"`);
    };
    if(!q.done){
      const ageBtns=ageTiers.map(t=>opt('age',t.key,t.label,t.sub)).join('');
      const budgetBtns=budgetTiers.map(t=>opt('budget',t.key,t.label,t.sub)).join('');
      const customRow=q.budget==='custom'?`<div class="custom-price-row"><label><span class="sr">最低每斤预算</span><input id="quiz-price-min" type="number" min="0" step="1" inputmode="decimal" placeholder="最低元/斤" value="${safe(q.priceMin)}"></label><span>至</span><label><span class="sr">最高每斤预算</span><input id="quiz-price-max" type="number" min="0" step="1" inputmode="decimal" placeholder="最高元/斤" value="${safe(q.priceMax)}"></label></div>`:'';
      const reuseProfile=catProfile.setup && !quizEditCat;
      const br=getBreed(catProfile.breed), ageInfo=resolveCatAge(catProfile), sexWord=catProfile.sex==='female'?'母':'公';
      const catSection=reuseProfile
        ? `<div class="quiz-sync-bar"><div><span class="quiz-kicker">已自动同步猫咪档案</span><strong>${safe(catProfile.name||'我家猫')} · ${safe(br.short+sexWord)} · ${safe(ageInfo.ageText)}</strong><small>${q.neutered?'已绝育':'未绝育'} · ${safe(q.weight)}kg · ${bodyFeelLabel(bcs.score)}</small></div>${action('quiz-toggle-cat','调整 ›','link')}</div>`
        : `<div class="quiz-step"><h2>1. 年龄阶段与绝育状态</h2><div class="quiz-grid cols-2">${ageBtns}</div><div class="quiz-grid cols-2" style="margin-top:8px">${opt('neutered','true','已绝育','能量需求偏低，更需控重')}${opt('neutered','false','未绝育','基础代谢略高')}</div></div>`
          +`<div class="quiz-step"><h2>2. 当前体重与体型手感</h2><div class="weight-bcs-row"><label class="inline-num-field"><span>当前体重</span><div class="num-unit"><input id="quiz-weight" type="number" min="0.3" max="20" step="0.1" inputmode="decimal" value="${safe(q.weight)}"><em>kg</em></div></label>${action('open-bcs',`<strong>${bodyFeelLabel(bcs.score)}</strong><small>不确定胖瘦？对照九分制图速评 ›</small>`,'bcs-trigger')}</div><div class="quiz-grid cols-3" style="margin-top:8px">${action('quiz-bcs','<strong>偏瘦</strong><small>肋骨硌手</small>','quiz-opt'+(bcs.group==='thin'?' chosen':''),'data-v="3"')}${action('quiz-bcs','<strong>匀称</strong><small>轻按摸到</small>','quiz-opt'+(bcs.group==='normal'?' chosen':''),'data-v="5"')}${action('quiz-bcs','<strong>偏胖</strong><small>肚子圆滚</small>','quiz-opt'+(bcs.group==='heavy'?' chosen':''),'data-v="7"')}</div></div>`;
      const s1=reuseProfile?'1':'3', s2=reuseProfile?'2':'4', s3=reuseProfile?'3':'5';
      return nav('选粮五维画像','返回')+`<section class="quiz-page"><header class="quiz-head"><span class="quiz-kicker">${reuseProfile?'10 秒快速匹配 · 零主观打分':'30秒精细诊断 · 零主观打分'}</span><h1>测出我家猫的选粮侧重</h1><p class="hint">${reuseProfile?'已复用首页猫咪档案，选一下关注方向和预算即可生成五维需求图与候选粮。':'填写猫咪年龄、绝育、体重与预算，同步生成五维需求图、每日热量参考与核心款候选。'}</p></header>`
        +catSection
        +`<div class="quiz-step"><h2>${s1}. 最关注的喂养方向 <small>最多选 2 项</small></h2><div class="quiz-grid cols-2">${opt('focus','daily','日常维稳','健康长期吃')}${opt('focus','gut','肠胃温和','玻璃胃/易软便')}${opt('focus','hairball','化毛排毛','掉毛/吐毛球')}${opt('focus','phosphorus','控磷意识','中老年日常留意')}${opt('focus','coat','美毛护肤','关注毛发状态')}</div></div>`
        +`<div class="quiz-step"><h2>${s2}. 每斤预算区间</h2><div class="quiz-grid cols-3 compact-opts">${budgetBtns}</div>${customRow}</div>`
        +`<div class="quiz-step"><h2>${s3}. 选粮路线偏好</h2><div class="quiz-grid cols-3 compact-opts">${opt('route','research','研究稳定','皇家/冠能等品控稳')}${opt('route','fresh','高肉性价比','高蛋白/鲜肉烘焙')}${opt('route','balanced','两边都看','两条路线一起比')}</div></div>`
        +`<div class="quiz-submit">${action('quiz-run','生成选粮画像与热量参考','primary')}</div></section>`;
    }
    const {axes,tips}=quizProfile(q);
    const matchesList=quizCandidates(q), top=matchesList.slice(0,quizLimit);
    const pricedTop=top.map(x=>x.v.price).filter(Number.isFinite);
    const avgPrice=pricedTop.length?Math.round(pricedTop.reduce((a,b)=>a+b,0)/pricedTop.length):null;
    const energy=computeEnergy(q, Number(calcState.kcal)||390, avgPrice, Number(calcState.bagKg)||1.5);
    const routeName={research:'研究稳定路线',fresh:'高肉原料路线',balanced:'跨路线综合看'}[q.route];
    const countText=matchesList.length>top.length?`共 ${matchesList.length} 款 · 当前显示前 ${top.length} 款`:`共 ${matchesList.length} 款`;
    const moreBtn=matchesList.length>top.length?action('quiz-more',`再看 ${Math.min(10,matchesList.length-top.length)} 款（还剩 ${matchesList.length-top.length} 款）`,'more'):'';
    const cards=top.length?`<div class="card-list">${top.map(({p,rows,v,reasons})=>productRow(p,rows,reasons)).join('')}</div>${moreBtn}`:`<p class="empty">当前条件下暂无${q.coreOnly?'核心款':'配方'}匹配${q.coreOnly?'，可点右上角切换含全部口味，或放宽预算再试。':'，可放宽预算再试。'}</p>`;
    return nav('选粮五维画像','返回')+`<section class="quiz-page">`
      +`<article class="report-card"><div class="report-top"><span class="quiz-kicker">专属选粮需求画像</span><span class="report-brand">査老师的宠物小灶</span></div>`
      +`<h1>${safe(tier.label)} · ${q.neutered?'已绝育':'未绝育'} · ${safe(energy.weight)}kg</h1>`
      +`<div class="report-tags"><span>BCS ${bcs.score} 分 · ${bcs.label}</span><span>${safe(budgetLabel(q))}</span><span>${safe(routeName)}</span></div>`
      +`<div class="radar-wrap">${radarSvg(axes)}</div>`
      +`<p class="radar-note">五维图反映你家猫当前选粮时的关注侧重，不是猫粮品质打分。</p>`
      +`<div class="report-tips"><h2>査老师看标签要点</h2><ul>${tips.map(t=>`<li>${safe(t)}</li>`).join('')}</ul></div>`
      +`<p class="report-foot">注：本画像为一般营养选粮参考，不构成兽医诊疗建议。可直接截屏保存分享。</p></article>`
      +`<article class="energy-card"><div class="energy-head"><div><span class="quiz-kicker">RER / DER 热量参考</span><h2>每日建议热量与喂食量</h2></div>${action('open-calc','精细微调 ›','link')}</div>`
      +`<div class="energy-metrics"><div><span>基础静息 RER</span><b>${energy.rer}<small>kcal</small></b></div><div><span>建议日需 DER</span><b>${energy.der}<small>kcal</small></b></div><div><span>常规干粮参考</span><b>${energy.gramsLow}–${energy.gramsHigh}<small>g/天</small></b></div></div>`
      +`<p class="hint">${safe(energy.note)}。${energy.monthlyCost?`按当前候选均价约 ¥${avgPrice}/斤估算，纯干粮月粮费约 <strong>¥${energy.monthlyCost}</strong>。`:''}若同时喂罐头/零食，需从总热量中扣除。</p></article>`
      +`<div class="report-candidates"><div class="report-cand-head"><h2>匹配候选猫粮 <small>${q.coreOnly?'核心款优先':'全部口味'} · ${countText}</small></h2><div class="cand-actions">${action('quiz-toggle-core',q.coreOnly?'含全部口味':'只看核心款','tool-pill')}${action('quiz-apply-list','列表看全部 ›','link')}</div></div>${cards}</div>`
      +`<div class="quiz-actions">${action('quiz-edit','调整选项重新测','more')}</div></section>`;
  }
  function toolsPage(){
    const cards=[
      ['open-care','每天打卡 · 复访必备','日常护理与健康日记','记录今日补水与 10% 零食红线、驱虫/滤芯/剪指甲倒计时，以及 30 天便便与吐毛极简日记。','去记录 ›'],
      ['open-safefood','随手应急 · 1秒避雷','猫能不能吃？食物与绿植速查','覆盖 40 类常见人食、水果、零食与花卉绿植，一眼分清绝对禁食、谨慎少量与安全加餐。','去速查 ›'],
      ['open-quiz','30秒 · 选粮诊断','我家猫五维选粮画像','按 5 档年龄、绝育、体重/BCS 与自定义预算，出五维需求图、热量参考与核心款候选。','去测一测 ›'],
      ['open-calc','课程同款 · 干湿混喂','RER / DER 热量与日喂量计算器','3 步极简测算纯干粮或干湿混喂克数，支持展开微调热量密度、每袋天数与月粮费。','去计算 ›'],
      ['open-transition','换粮防软便 · 置顶打卡','7–10 天换粮过渡排期表','联动每日克数生成标准 7 天 / 玻璃胃 10 天称重表，支持置顶首页按便便状态推进。','去生成 ›'],
      ['open-bcs-page','先摸再换 · 体况评估','猫 BCS 九分制体况速评','内嵌査老师九分制分段示意图，3 步摸肋骨、看腰线、摸脂肪垫，反推参考理想体重。','去对照 ›'],
      ['map','全库坐标 · 直观定位',`${allItems.length} 款配方分布图`,'横纵坐标直观对比核心款或全量配方的蛋白、脂肪与单斤参考价分布。','看分布图 ›']
    ];
    return nav('养猫工具箱','返回')+`<section class="tools-page">${cards.map(([act,kicker,title,desc,cta])=>action(act,`<div class="tool-card-copy"><span class="quiz-kicker">${kicker}</span><strong>${title}</strong><p>${desc}</p></div><span class="tool-card-cta">${cta}</span>`,'tool-card')).join('')}</section>`;
  }
  function calcHeroInner(energy, c){
    const dryLabel=energy.wetG>0?'还需干粮克数':'建议干粮克数';
    const wetTag=energy.wetG>0?`<span>湿粮 ${energy.wetG}g 占 <strong>${energy.wetCal} kcal</strong></span>`:'';
    const bagTag=energy.grams>0?`<span>${safe(c.bagKg||'1.5')}kg 袋约吃 <strong>${energy.bagDays} 天</strong></span>`:'<span>湿粮热量已满足今日 DER</span>';
    const costTag=energy.monthlyCost?`<span>预估干粮月费 <strong>¥${energy.monthlyCost}/月</strong></span>`:(energy.grams>0?'<span>填入单斤价可估算月粮费</span>':'');
    return {dryLabel, subHtml:`${wetTag}${bagTag}${costTag}`};
  }
  function calcPage(){
    const q=quizState, c=calcState, bcs=bcsInfo(q.bcs);
    const pVal=c.pricePerJin!==''&&Number.isFinite(Number(c.pricePerJin))?Number(c.pricePerJin):null;
    const energy=computeEnergy(q, Number(c.kcal)||390, pVal, Number(c.bagKg)||1.5, c.wetGrams, c.wetKcal);
    const {dryLabel, subHtml}=calcHeroInner(energy, c);
    const ageOpts=ageTiers.map(t=>`<option value="${t.key}" ${q.age===t.key?'selected':''}>${t.label}（${t.sub}）</option>`).join('');
    const kcalPresets=[['360','低脂 ~360'],['390','常规 ~390'],['420','高能 ~420']].map(([v,lbl])=>action('calc-kcal',lbl,'tool-pill'+(String(c.kcal)===v?' chosen':''),`data-v="${v}"`)).join('');
    const wetPresets=[['0','不吃罐头'],['45','半罐 ~45g'],['85','1 罐 85g'],['170','2 罐 170g']].map(([v,lbl])=>action('calc-wet-preset',lbl,'quiz-opt wet-opt'+(String(Number(c.wetGrams)||0)===v?' chosen':''),`data-v="${v}"`)).join('');
    const advMeta=[`${c.kcal||390} kcal`,`${c.bagKg||1.5}kg袋`,c.pricePerJin?`¥${c.pricePerJin}/斤`:''].filter(Boolean).join(' · ');
    return nav('RER / DER 热量计算器','返回')+`<section class="calc-page">`
      +`<article class="energy-card hero-energy"><div class="energy-head"><div><span class="quiz-kicker">${safe(catProfile.name||'我家猫')} · RER = 70 × 体重^0.75</span><h2>每日建议喂食量</h2></div></div>`
      +`<div class="energy-metrics"><div><span>基础静息 RER</span><b>${energy.rer}<small>kcal</small></b></div><div><span>每日需求 DER</span><b>${energy.der}<small>kcal</small></b></div><div><span>${dryLabel}</span><b>${energy.grams}<small>g/天</small></b></div></div>`
      +`<div class="energy-subrow">${subHtml}</div>`
      +`<p class="hint">${safe(energy.note)}。</p></article>`
      +`<div class="calc-form">`
      +`<div class="calc-row"><label><span>1. 当前体重（kg）</span><input id="calc-weight" type="number" min="0.3" max="20" step="0.1" inputmode="decimal" value="${safe(q.weight)}"></label>`
      +`<label><span>年龄阶段</span><select id="calc-age">${ageOpts}</select></label></div>`
      +`<div class="calc-row"><div class="calc-field"><span>2. 绝育状态</span><div class="switch">${action('calc-neutered','已绝育',q.neutered?'chosen':'','data-v="true"')}${action('calc-neutered','未绝育',!q.neutered?'chosen':'','data-v="false"')}</div></div>`
      +`<div class="calc-field"><span>体况 BCS（${bcs.score} 分 · ${bcs.label}）</span>${action('open-bcs','对照九分制图修改 ›','link')}</div></div>`
      +`<div class="calc-field"><span>3. 每天吃不吃主食罐 / 湿粮？（自动扣热量）</span><div class="quiz-grid cols-4">${wetPresets}</div></div>`
      +`<details class="advanced-block calc-advanced"><summary>高级微调 · ${safe(advMeta)}</summary><div class="advanced-fields">`
      +`<div class="calc-field"><span>干粮热量密度（kcal / 100g）</span><div class="toolbar-strip" style="padding:4px 0 6px">${kcalPresets}</div><input id="calc-kcal" type="number" min="250" max="550" step="5" inputmode="decimal" value="${safe(c.kcal)}"></div>`
      +`<div class="calc-row"><label><span>精确湿粮克数（g/天）</span><input id="calc-wet" type="number" min="0" max="600" step="5" inputmode="decimal" value="${safe(c.wetGrams||'0')}"></label><label><span>湿粮热量（kcal/100g）</span><input id="calc-wet-kcal" type="number" min="40" max="250" step="5" inputmode="decimal" value="${safe(c.wetKcal||'95')}"></label></div>`
      +`<div class="calc-row"><label><span>猫粮单斤价（元/斤）</span><input id="calc-price" type="number" min="0" step="1" inputmode="decimal" placeholder="如 35" value="${safe(c.pricePerJin)}"></label><label><span>单袋规格（kg）</span><input id="calc-bag" type="number" min="0.2" max="20" step="0.1" inputmode="decimal" value="${safe(c.bagKg)}"></label></div>`
      +`</div></details>`
      +`</div>`
      +`<div class="calc-notes"><h3>査老师喂食量提醒</h3><ul><li><strong>克数是结果，热量才是起点</strong>：主食罐水分高（约 85–110 kcal/100g），同样热量下湿粮克数比干粮大很多，别误以为“一碗多就是吃多了”。</li><li><strong>包装建议量是日总量</strong>：一天分 2–3 餐时要拆开称，零食尽量不超过每日 DER 的 10%。</li></ul></div>`
      +`<div class="bcs-page-actions">${action('open-transition',`用 ${energy.grams}g/天 生成 7–10 天换粮过渡表 ›`,'primary')}</div></section>`;
  }
  function transitionPage(){
    const c=calcState, q=quizState;
    const energy=computeEnergy(q, Number(c.kcal)||390, null, Number(c.bagKg)||1.5, c.wetGrams, c.wetKcal);
    const totalG=c.transGrams!==''&&Number(c.transGrams)>0?Number(c.transGrams):(energy.grams||55);
    const mode=c.transMode==='10'?'10':'7';
    const meals=Number(c.transMeals)||2;
    const plan=transSteps(mode);
    const activeTr=catProfile.trans?.active ? catProfile.trans : null;
    const rows=plan.map((st,idx)=>{
      const newG=Math.round(totalG*st.pct/100), oldG=Math.max(0,totalG-newG);
      const perMeal=meals>1?`旧 ${Math.round(oldG/meals)}g + 新 ${Math.round(newG/meals)}g`:'全天分次喂';
      const isCur=activeTr&&activeTr.mode===mode&&(activeTr.step||0)===idx;
      return `<tr class="${isCur?'trans-cur-row':''}"><td>${safe(st.lbl)}${isCur?' <em class="cur-tag">当前</em>':''}</td><td><span class="pct-pill">新 ${st.pct}%</span></td><td><strong>${oldG}g</strong></td><td><strong class="new-g">${newG}g</strong></td>${meals>1?`<td class="meal-col">${perMeal}</td>`:''}</tr>`;
    }).join('');
    const pinBanner=activeTr
      ? `<div class="trans-pin-box"><span>已置顶到首页（${safe(catProfile.name||'我家猫')} · ${safe(transSteps(activeTr.mode)[Math.min(activeTr.step||0,transSteps(activeTr.mode).length-1)].lbl)}）</span>${action('stop-trans','结束打卡','link')}</div>`
      : `<div class="quiz-actions" style="margin-top:12px">${action('start-trans','开启换粮打卡（置顶到首页）','primary',`data-total="${totalG}" data-mode="${mode}" data-meals="${meals}"`)}</div>`;
    const isKittenCat=resolveCatAge(catProfile).months<12;
    const kittenWarn=isKittenCat?'<div class="kitten-tip-strip" style="margin-bottom:12px"><strong>幼猫换粮前先确认</strong><p>幼猫肠道菌群还在定型期，如果现在吃的粮便便成型、体重在稳步涨，其实不用急着换。确需更换建议直接点「玻璃胃 10 天」慢换，过渡期先停掉新零食。</p></div>':'';
    return nav('7–10 天换粮过渡表','返回')+`<section class="calc-page">${kittenWarn}`
      +`<article class="report-card"><div class="report-top"><span class="quiz-kicker">换粮防软便 · 可置顶打卡</span><span class="report-brand">査老师的宠物小灶</span></div>`
      +`<h1>每日总干粮 ${totalG}g · ${mode==='10'?'玻璃胃 10 天':'标准 7 天'}</h1>`
      +`<div class="trans-controls"><label class="inline-num-field"><span>每日总干粮（g）</span><div class="num-unit"><input id="trans-grams" type="number" min="10" max="300" step="1" inputmode="decimal" value="${safe(c.transGrams||totalG)}"><em>g</em></div></label>`
      +`<div class="trans-switches"><div class="switch">${action('trans-mode','标准 7 天',mode==='7'?'chosen':'','data-v="7"')}${action('trans-mode','玻璃胃 10 天',mode==='10'?'chosen':'','data-v="10"')}</div>`
      +`<div class="switch">${action('trans-meals','每天 2 餐',meals===2?'chosen':'','data-v="2"')}${action('trans-meals','每天 3 餐',meals===3?'chosen':'','data-v="3"')}${action('trans-meals','不拆餐',meals===1?'chosen':'','data-v="1"')}</div></div></div>`
      +`<table class="trans-table"><thead><tr><th>阶段</th><th>新粮占比</th><th>旧粮</th><th>新粮</th>${meals>1?`<th>每餐（${meals}餐）</th>`:''}</tr></thead><tbody>${rows}</tbody></table>`
      +pinBanner
      +`<p class="report-foot">换粮口诀：每天观察便便状态；若出现软便，点击「偏软稳住」维持当前比例 2 天再推进，不要硬撑加速。若同时混喂湿粮，本表克数仅指干粮部分。</p></article></section>`;
  }
  function bcsPage(){
    const q=quizState, info=bcsInfo(q.bcs);
    const rawW=Number(q.weight), w=Number.isFinite(rawW)&&rawW>=0.3&&rawW<=20?rawW:4.5;
    const ideal=info.score===5?w:Math.max(1.5,Number((w/(1+(info.score-5)*0.1)).toFixed(2)));
    const nums=[1,2,3,4,5,6,7,8,9].map(n=>action('bcs-page-num',String(n),'bcs-pill'+(n===info.score?' chosen':''),`data-v="${n}"`)).join('');
    return nav('猫 BCS 九分制速评','返回')+`<section class="quiz-page">`
      +`<figure class="bcs-figure"><img src="directions/bcs-cat.webp" alt="猫 BCS 九分制分段示意图"><figcaption>査老师知识库 · 猫 BCS 九分制分段示意图</figcaption></figure>`
      +`<article class="report-card" style="margin-top:12px"><div class="report-top"><span class="quiz-kicker">当前体况选择</span><span class="report-brand">体况比体重数字更重要</span></div>`
      +`<h1>BCS ${info.score} 分 · ${info.label}</h1>`
      +`<div class="bcs-scale" style="margin:10px 0">${nums}</div>`
      +`<p style="font-size:13.5px;line-height:1.65">${safe(info.desc)}</p>`
      +`<div class="bcs-ideal-box"><span>按当前体重 ${w} kg 粗略推算，BCS 5 分参考理想体重约 <strong>${ideal} kg</strong></span><small>注：老年猫或消瘦猫除 BCS 脂肪评分外，还需结合肌肉状况评分（MCS）综合判断。</small></div></article>`
      +`<div class="bcs-page-actions">${action('open-calc','带入 RER / DER 计算器','primary')}</div></section>`;
  }
  function carePage(){
    const q=quizState, c=calcState;
    const energy=computeEnergy(q, Number(c.kcal)||390, null, Number(catProfile.bagKg||c.bagKg)||1.5, c.wetGrams, c.wetKcal);
    const daily=getTodayDaily(catProfile);
    const waterGoal=Math.round(energy.weight*50), treatCap=Math.max(10,Math.round(energy.der*0.1));
    const waterPct=Math.min(100,Math.round((daily.waterMl/waterGoal)*100));
    const treatPct=Math.min(100,Math.round((daily.treatKcal/treatCap)*100));
    const treatOver=daily.treatKcal>treatCap;
    const cycles=careStatusList(catProfile);
    const cycleRows=cycles.map(x=>{
      const status=x.last?(x.overdue?`<em class="care-due over">已超期 ${Math.abs(x.left)} 天</em>`:x.left===0?'<em class="care-due soon">今天到期</em>':x.dueSoon?`<em class="care-due soon">还剩 ${x.left} 天</em>`:`<em class="care-due ok">还剩 ${x.left} 天</em>`):'<em class="care-due">未记录</em>';
      return `<div class="care-row"><div><strong>${safe(x.label)}</strong>${status}<small>${x.last?'上次 '+safe(x.last)+' · 每 '+x.days+' 天':safe(x.note)}</small></div>${action('care-done','今天已完成','peer-btn',`data-k="${x.key}"`)}</div>`;
    }).join('');
    const logMeta={ok:['便便成型','log-ok'],soft:['偏软','log-soft'],diarrhea:['拉稀','log-bad'],hairball:['吐毛球','log-soft'],vomit:['吐粮/吐水','log-bad']};
    const cutoff=new Date(todayIso()).getTime()-30*86400000;
    const recent30=(catProfile.healthLogs||[]).filter(x=>new Date(x.date).getTime()>=cutoff);
    const countOf=t=>recent30.filter(x=>x.type===t).length;
    const summary30=`近 30 天：成型 ${countOf('ok')} · 偏软 ${countOf('soft')} · 拉稀 ${countOf('diarrhea')} · 吐毛 ${countOf('hairball')} · 吐粮 ${countOf('vomit')}`;
    const logList=(catProfile.healthLogs||[]).slice(-10).reverse().map((x,i)=>{
      const [lbl,cls]=logMeta[x.type]||['记录',''];
      const realIdx=(catProfile.healthLogs.length-1)-i;
      return `<li><span>${safe(x.date)}</span><em class="log-badge ${cls}">${lbl}</em>${action('health-del','×','link',`data-idx="${realIdx}" aria-label="删除记录"`)}</li>`;
    }).join('');
    return nav('日常护理与健康日记','返回')+`<section class="calc-page">`
      +`<article class="report-card"><div class="report-top"><span class="quiz-kicker">${safe(catProfile.name||'我家猫')} · 今日打卡</span><span class="report-brand">纯本地保存</span></div>`
      +`<h1>今日补水与 10% 零食红线</h1>`
      +`<div class="daily-panel-bars"><div><div class="bar-lbl"><span>饮水目标（体重 × 50ml）</span><b>${daily.waterMl} / ${waterGoal} ml</b></div><i class="meter-track lg"><em class="meter-fill m-water" style="width:${waterPct}%"></em></i></div>`
      +`<div><div class="bar-lbl"><span>零食热量红线（DER × 10%）</span><b class="${treatOver?'warn':''}">${daily.treatKcal} / ${treatCap} kcal</b></div><i class="meter-track lg"><em class="meter-fill ${treatOver?'m-warn':'m-treat'}" style="width:${treatPct}%"></em></i></div></div>`
      +(treatOver?'<p class="trans-hold-tip" style="margin-top:8px">今天零食热量已超过每日 DER 的 10%，建议暂停投喂零食并适当减少主粮克数。</p>':'')
      +`<div class="daily-quick-grid">${action('daily-add','＋ 喝水 30ml','tool-pill','data-w="30" data-k="0"')}${action('daily-add','＋ 半罐湿粮(+40ml)','tool-pill','data-w="40" data-k="0"')}${action('daily-add','＋ 1 罐湿粮(+70ml)','tool-pill','data-w="70" data-k="0"')}${action('daily-add','＋ 1 条猫条(10kcal)','tool-pill','data-w="10" data-k="10"')}${action('daily-add','＋ 2 颗冻干(12kcal)','tool-pill','data-w="0" data-k="12"')}${action('daily-reset','清零今日','tool-pill')}</div></article>`
      +`<article class="care-block"><h2>驱虫与护理周期提醒</h2><p class="hint">点一次「今天已完成」自动开始下一轮倒计时，临近到期会在首页提醒。</p>${cycleRows}</article>`
      +`<article class="care-block"><h2>便便与吐毛极简日记</h2><p class="hint">${summary30}</p>`
      +`<div class="health-btn-row">${Object.entries(logMeta).map(([k,[lbl]])=>action('health-log','＋ '+lbl,'tool-pill',`data-t="${k}"`)).join('')}</div>`
      +(logList?`<ul class="health-log-list">${logList}</ul>`:'<p class="hint" style="margin-top:8px">暂无记录，换粮观察或猫咪偶尔软便/吐毛时可随手记一笔。</p>')
      +`<p class="report-foot">注：本页仅作日常护理与生活观察记录（方便复盘换粮反应或就诊时提供给兽医），不构成任何医疗诊断建议。</p></article></section>`;
  }
  function safeFoodListHtml(){
    const list=(typeof mobileCareData!=='undefined'&&mobileCareData.safeFoods)||[];
    const q=normalize(sfQuery).trim();
    const matched=list.filter(item=>{
      if(sfLevel!=='all'&&item.level!==sfLevel)return false;
      if(sfCat!=='all'&&item.cat!==sfCat)return false;
      if(!q)return true;
      return normalize(item.name+' '+(item.alias||'')+' '+item.note+' '+item.cat).includes(q);
    });
    const lvlMap={danger:['绝对禁食','sf-danger'],caution:['谨慎少量','sf-caution'],safe:['可少量喂','sf-safe']};
    if(!matched.length)return '<p class="empty">暂未收录该食物，不确定时默认不要给猫喂食。</p>';
    return `<div class="sf-list">${matched.map(item=>{const [lbl,cls]=lvlMap[item.level]||['参考',''];return `<article class="sf-card ${cls}"><div class="sf-head"><strong>${safe(item.name)}</strong><span class="sf-badge ${cls}">${lbl}</span></div><p>${safe(item.note)}</p></article>`;}).join('')}</div>`;
  }
  function safeFoodPage(){
    const lvls=[['all','全部'],['danger','绝对禁食'],['caution','谨慎少量'],['safe','可少量喂']];
    const catsList=['all','肉蛋','蔬果','植物花卉','零食饮品'];
    return nav('猫能不能吃？1 秒速查','返回')+`<section class="calc-page">`
      +`<label class="search"><span class="lens" aria-hidden="true"></span><span class="sr">搜食物水果或植物</span><input type="search" id="sf-search" placeholder="搜西瓜、蛋黄、虾、百合、绿萝…" value="${safe(sfQuery)}"></label>`
      +`<div class="toolbar-strip" style="padding:10px 0 4px">${lvls.map(([k,lbl])=>action('sf-level',lbl,'tool-pill'+(sfLevel===k?' chosen':''),`data-v="${k}"`)).join('')}</div>`
      +`<div class="toolbar-strip" style="padding:2px 0 8px">${catsList.map(k=>action('sf-cat',k==='all'?'全部分类':k,'tool-pill'+(sfCat===k?' chosen':''),`data-v="${k}"`)).join('')}</div>`
      +`<div id="sf-results">${safeFoodListHtml()}</div>`
      +`<p class="report-foot" style="margin-top:14px">提示：本表为常见日常饮食与居家植物安全参考；若猫咪误食百合、洋葱、巧克力或人用药物，请立即联系正规宠物医院，不要自行催吐。</p></section>`;
  }
  function computeMbtiResult(answers){
    const data=typeof mobileCareData!=='undefined'?mobileCareData.catMbti:null;
    if(!data)return null;
    const counts={E:0,I:0,S:0,N:0,T:0,F:0,J:0,P:0};
    answers.forEach(v=>{if(v&&counts[v]!==undefined)counts[v]++;});
    const code=(counts.E>=counts.I?'E':'I')+(counts.S>=counts.N?'S':'N')+(counts.T>=counts.F?'T':'F')+(counts.J>=counts.P?'J':'P');
    const pct=(a,b)=>Math.round((counts[a]/Math.max(1,counts[a]+counts[b]))*100);
    const pcts={E:pct('E','I'),S:pct('S','N'),T:pct('T','F'),J:pct('J','P')};
    const meta=data.types[code]||{title:'神秘小猫',tags:['独特猫格'],desc:'',feedTip:''};
    return {code, title:meta.title, pcts};
  }
  function drawMbtiPoster(cat, res){
    const data=mobileCareData.catMbti;
    const meta=data.types[res.code]||{title:res.title||'神秘小猫',tags:[],desc:'',feedTip:''};
    const br=getBreed(cat.breed), ageInfo=resolveCatAge(cat), sexWord=cat.sex==='female'?'母':'公';
    const cv=document.createElement('canvas');
    const W=720, H=1020; cv.width=W; cv.height=H;
    const g=cv.getContext('2d');
    const rrect=(x,y,w,h,r)=>{g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();};
    const wrapText=(text,x,y,maxW,lh)=>{let line='',cy=y;for(const ch of String(text||'')){if(g.measureText(line+ch).width>maxW&&line){g.fillText(line,x,cy);line=ch;cy+=lh;}else line+=ch;}if(line)g.fillText(line,x,cy);return cy+lh;};
    g.fillStyle='#fffaf1'; g.fillRect(0,0,W,H);
    rrect(18,18,W-36,H-36,28); g.fillStyle='#fffdf8'; g.fill(); g.lineWidth=2; g.strokeStyle='#e4ddd0'; g.stroke();
    const grad=g.createLinearGradient(36,36,W-36,296);
    grad.addColorStop(0,'#182b7d'); grad.addColorStop(1,'#2945b0');
    rrect(36,36,W-72,254,22); g.fillStyle=grad; g.fill();
    g.save(); g.globalAlpha=0.13; g.fillStyle='#fffaf1';
    g.beginPath(); g.arc(W-120,174,62,0,Math.PI*2); g.fill();
    g.beginPath(); g.moveTo(W-170,138); g.lineTo(W-160,82); g.lineTo(W-122,120); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(W-70,138); g.lineTo(W-80,82); g.lineTo(W-118,120); g.closePath(); g.fill();
    g.restore();
    g.fillStyle='#ffd9a0'; g.font='600 20px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText('査老师的宠物小灶 · 猫咪 MBTI 性格卡',64,82);
    g.fillStyle='#fffaf1'; g.font='900 72px Inter,"PingFang SC",sans-serif';
    g.fillText(res.code,64,166);
    const codeW=g.measureText(res.code).width;
    g.fillStyle='#ffd9a0'; g.font='700 30px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(meta.title,64+codeW+20,160);
    g.fillStyle='#dfe5ff'; g.font='500 22px "PingFang SC","Microsoft YaHei",sans-serif';
    const catLine=cat.setup?`${cat.name||'我家猫'} · ${br.short}${sexWord} · ${ageInfo.ageText}`:`${cat.name||'我家猫'}的专属猫格测试报告`;
    g.fillText(catLine,64,210);
    let tx=64;
    g.font='600 18px "PingFang SC","Microsoft YaHei",sans-serif';
    (meta.tags||[]).slice(0,3).forEach(t=>{
      const tw=g.measureText('# '+t).width+26;
      rrect(tx,232,tw,34,17); g.fillStyle='rgba(255,250,241,0.18)'; g.fill();
      g.fillStyle='#fffaf1'; g.fillText('# '+t,tx+13,255);
      tx+=tw+10;
    });
    rrect(36,312,W-72,262,20); g.fillStyle='#ffffff'; g.fill(); g.lineWidth=1.5; g.strokeStyle='#e8e2d6'; g.stroke();
    g.fillStyle='#182b7d'; g.font='700 21px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText('四维性格倾向',64,352);
    data.axes.forEach((ax,i)=>{
      const ay=392+i*46;
      const lp=Number.isFinite(res.pcts?.[ax.left])?res.pcts[ax.left]:50, rp=100-lp;
      const leftWin=lp>=rp;
      g.font='600 18px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillStyle=leftWin?'#182b7d':'#8c8794';
      g.fillText(`${ax.left} ${ax.leftLabel} ${lp}%`,64,ay);
      g.fillStyle=!leftWin?'#a93228':'#8c8794';
      const rTxt=`${rp}% ${ax.rightLabel} ${ax.right}`;
      g.fillText(rTxt,W-64-g.measureText(rTxt).width,ay);
      const bx=64, by=ay+10, bW=W-128, bH=12;
      rrect(bx,by,bW,bH,6); g.fillStyle='#eeeae0'; g.fill();
      if(leftWin){rrect(bx,by,bW*(lp/100),bH,6); g.fillStyle='#243d9c'; g.fill();}
      else{const rw=bW*(rp/100); rrect(bx+bW-rw,by,rw,bH,6); g.fillStyle='#a93228'; g.fill();}
    });
    rrect(36,594,W-72,162,20); g.fillStyle='#f5f4fb'; g.fill(); g.lineWidth=1.5; g.strokeStyle='#dfe2f2'; g.stroke();
    g.fillStyle='#182b7d'; g.font='700 21px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText('猫格画像',64,634);
    g.fillStyle='#222438'; g.font='500 22px "PingFang SC","Microsoft YaHei",sans-serif';
    wrapText(meta.desc,64,672,W-128,34);
    rrect(36,776,W-72,148,20); g.fillStyle='#fff9ec'; g.fill(); g.lineWidth=1.5; g.strokeStyle='#ebe0ca'; g.stroke();
    g.fillStyle='#a93228'; g.font='700 21px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText('査老师专属相处与喂养贴士',64,816);
    g.fillStyle='#222438'; g.font='500 21px "PingFang SC","Microsoft YaHei",sans-serif';
    wrapText(meta.feedTip,64,854,W-128,32);
    g.fillStyle='#8c8794'; g.font='500 18px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(`生成于 ${todayIso()} · 趣味测试，仅供日常养猫参考`,40,968);
    g.fillStyle='#243d9c'; g.font='700 20px "PingFang SC","Microsoft YaHei",sans-serif';
    const footR='査老师的宠物小灶';
    g.fillText(footR,W-40-g.measureText(footR).width,968);
    return cv.toDataURL('image/png');
  }
  function openMbtiPosterModal(){
    const res=catProfile.mbti;
    if(!res?.code)return;
    const dataUrl=drawMbtiPoster(catProfile, res);
    const fname=`猫咪MBTI-${catProfile.name||'我家猫'}-${res.code}.png`;
    const body=`<label class="poster-name-bar"><span>卡片猫名</span><input id="mbti-poster-name" type="text" maxlength="12" placeholder="输入你家猫的名字，实时更新图片" value="${safe(catProfile.name==='我家猫'?'':catProfile.name)}"></label>`
      +`<div class="poster-wrap"><img id="mbti-poster-img" class="poster-img" src="${dataUrl}" alt="${safe(catProfile.name||'我家猫')}的 MBTI 性格卡"></div>`
      +`<p class="hint" style="text-align:center;margin:8px 0 12px">手机端可直接长按上方图片保存，发小红书或朋友圈晒猫格</p>`
      +`<div class="sheet-foot">${action('close','返回报告','link')}<a id="mbti-poster-dl" class="primary feedback-cta poster-dl" href="${dataUrl}" download="${safe(fname)}">保存性格卡（PNG）</a></div>`;
    show(`${catProfile.name||'我家猫'} · ${res.code} 性格卡`,body,null);
    const nameIn=id('mbti-poster-name');
    if(nameIn){
      nameIn.addEventListener('input',()=>{
        catProfile.name=(nameIn.value.trim()||'我家猫');
        saveView();
        const nextUrl=drawMbtiPoster(catProfile, res);
        const img=id('mbti-poster-img'), dl=id('mbti-poster-dl'), st=id('sheet-title');
        if(img)img.src=nextUrl;
        if(dl){dl.href=nextUrl;dl.download=`猫咪MBTI-${catProfile.name}-${res.code}.png`;}
        if(st)st.textContent=`${catProfile.name} · ${res.code} 性格卡`;
      });
    }
  }
  function mbtiPage(){
    const data=typeof mobileCareData!=='undefined'?mobileCareData.catMbti:null;
    if(!data)return nav('猫咪 MBTI 测试','返回')+'<section class="panel"><p class="empty">题库加载中…</p></section>';
    const qs=data.questions;
    if(!mbtiState.done){
      const q=qs[mbtiState.idx]||qs[0], total=qs.length, pct=Math.round(((mbtiState.idx+1)/total)*100);
      const prevAns=mbtiState.answers[mbtiState.idx];
      const prevBtn=mbtiState.idx>0?action('mbti-prev','‹ 上一题','link'):'';
      const savedBtn=catProfile.mbti?.code?action('mbti-show-saved',`看上次结果（${safe(catProfile.mbti.code)}） ›`,'link'):'';
      return nav('猫咪 MBTI 性格测试','返回')+`<section class="quiz-page mbti-page">`
        +`<div class="mbti-prog-head"><span>第 <strong>${mbtiState.idx+1}</strong> / ${total} 题</span><small>${safe(catProfile.name||'我家猫')} · 趣味猫格测试</small></div>`
        +`<i class="meter-track lg"><em class="meter-fill m-pro" style="width:${pct}%"></em></i>`
        +`<article class="mbti-q-card"><span class="quiz-kicker">日常情景题</span><h1>${safe(q.q)}</h1>`
        +`<div class="mbti-opts">`
        +action('mbti-ans',`<b>A</b><span>${safe(q.a.text)}</span>`,'mbti-opt-btn'+(prevAns===q.a.val?' chosen':''),`data-v="${q.a.val}"`) 
        +action('mbti-ans',`<b>B</b><span>${safe(q.b.text)}</span>`,'mbti-opt-btn'+(prevAns===q.b.val?' chosen':''),`data-v="${q.b.val}"`) 
        +`</div></article>`
        +`<div class="mbti-nav-foot">${prevBtn}${savedBtn}</div></section>`;
    }
    const res=catProfile.mbti;
    const meta=data.types[res.code]||{title:res.title||'神秘小猫',tags:[],desc:'',feedTip:''};
    const bars=data.axes.map(ax=>{
      const lp=Number.isFinite(res.pcts?.[ax.left])?res.pcts[ax.left]:50, rp=100-lp, leftWin=lp>=rp;
      return `<div class="mbti-bar-item"><div class="mbti-bar-lbl"><span class="${leftWin?'win-l':''}">${ax.left} ${ax.leftLabel} ${lp}%</span><span class="${!leftWin?'win-r':''}">${rp}% ${ax.rightLabel} ${ax.right}</span></div><div class="mbti-bar-track"><i class="${leftWin?'fill-l':'fill-r'}" style="width:${leftWin?lp:rp}%"></i></div></div>`;
    }).join('');
    const tagsHtml=(meta.tags||[]).map(t=>`<span># ${safe(t)}</span>`).join('');
    return nav('猫咪 MBTI 性格报告','返回')+`<section class="quiz-page mbti-page">`
      +`<article class="mbti-res-card"><div class="mbti-res-hero"><div class="report-top"><span class="quiz-kicker">${safe(catProfile.name||'我家猫')} · 专属猫格</span><span class="report-brand">査老师的宠物小灶</span></div>`
      +`<div class="mbti-code-row"><strong>${safe(res.code)}</strong><em>${safe(meta.title)}</em></div>`
      +`<div class="mbti-res-tags">${tagsHtml}</div></div>`
      +`<div class="mbti-bars-box"><h2>四维性格倾向</h2>${bars}</div>`
      +`<div class="mbti-desc-box"><h2>猫格画像</h2><p>${safe(meta.desc)}</p></div>`
      +`<div class="mbti-tip-box"><h2>査老师相处与喂养贴士</h2><p>${safe(meta.feedTip)}</p></div>`
      +`<p class="report-foot">已自动同步到「${safe(catProfile.name||'我家猫')}」的档案卡；本测试为趣味性格参考，不替代兽医评估。</p></article>`
      +`<div class="bcs-page-actions">${action('open-mbti-poster','保存性格卡 PNG（晒小红书/朋友圈）','primary')}${action('open-quiz','顺手测测它适合什么猫粮 ›','more')}${action('mbti-restart','重新测一次','link')}</div></section>`;
  }
  function otherPage(route){
    if(route.page==='home')return homePage();
    if(route.page==='tools')return toolsPage();
    if(route.page==='care')return carePage();
    if(route.page==='safefood')return safeFoodPage();
    if(route.page==='mbti')return mbtiPage();
    if(route.page==='quiz')return quizPage();
    if(route.page==='calc')return calcPage();
    if(route.page==='transition')return transitionPage();
    if(route.page==='bcs')return bcsPage();
    if(route.page==='map')return mapPage(route);
    if(route.page==='entity')return entityPage(route);
    if(route.page==='intel'||route.page==='brands')return directoryPage(route);
    return listPage();
  }
  function cleanSeries(s){return String(s||'').replace(/^猫粮配方组$/,'').trim();}
  function processAccent(proc){return /烘焙/.test(proc||'')?'bake':/风干|冻干/.test(proc||'')?'air':'extrude';}
  function miniMeter(label, val, min, max, cls){
    const pct=Number.isFinite(val)?Math.max(10,Math.min(100,Math.round((val-min)/(max-min)*100))):0;
    return `<div class="mini-meter"><span>${label} <b>${Number.isFinite(val)?safe(val)+'%':'—'}</b></span><i class="meter-track"><em class="meter-fill ${cls}" style="width:${pct}%"></em></i></div>`;
  }
  function productRow(p,rows,extraTags=null) {
    const v=representative(rows);
    const target=v?skuAttr(v):`data-family="${p.id}"`;
    const active=v&&picked.includes(v.id);
    const brandLine=[p.brand,cleanSeries(p.series)].filter(Boolean).join(' · ');
    const accent=processAccent(v?.process||rows[0]?.process);
    const rowPrices=rows.map(x=>x.price).filter(Number.isFinite);
    const priceHtml=v&&known(v.price)?`<span class="card-price"><b>¥${safe(v.price)}</b><small>/斤</small></span>`:rowPrices.length?`<span class="card-price"><b>¥${Math.min(...rowPrices)===Math.max(...rowPrices)?Math.min(...rowPrices):Math.min(...rowPrices)+'–'+Math.max(...rowPrices)}</b><small>/斤</small></span>`:'<span class="card-price missing">价待补</span>';
    const tags=extraTags&&extraTags.length?extraTags:[v?.stage,v?.process,v?.production==='自有'?'自有生产':v?.origin].filter(Boolean).slice(0,3);
    const tagHtml=tags.map((t,i)=>`<span class="card-tag${(extraTags||t==='自有生产')&&i<2?' accent':''}">${safe(t)}</span>`).join('');
    const meters=v?`<div class="card-meters">${miniMeter('蛋白',v.protein,24,52,'m-pro')}${miniMeter('脂肪',v.fat,8,26,'m-fat')}</div>`:`<span class="card-metrics">匹配 ${rows.length} 款配方，点进查看</span>`;
    const pick=action('pick',active?'✓ 已选':'＋ 对比','card-pick'+(active?' on':''),`${target} aria-pressed="${Boolean(active)}" aria-label="${active?'移出':'加入'}对比 · ${safe(name(p))}"`);
    const related=rows.length>1?action('all-options',`${rows.length} 款配方 ›`,'link variant-count',`data-family="${p.id}"`):'';
    const matching=rows.length<p.items.length&&rows.length>1?`<p class="match">匹配到 ${safe(rows.map(variant).join('、'))}</p>`:'';
    return `<article class="product-card accent-${accent}"><button type="button" class="card-main" data-action="open-product" ${target}><div class="card-head"><div class="card-titles"><span class="prod-brand">${safe(brandLine)}</span><strong class="prod-name">${safe(p.title)}</strong></div>${priceHtml}</div><div class="card-tags">${tagHtml}</div></button><div class="card-foot">${meters}${pick}</div>${related}${matching}${extraReadings(v)}</article>`;
  }
  function clearComparisonButton(){
    return action('clear-comparison','清空对比','clear-comparison');
  }
  const field=(label,value)=>`<div class="field"><b>${safe(label)}</b><span>${safe(known(value)?value:'未收录')}</span></div>`;
  const para=(label,value)=>{const txt=known(value)?String(value):'';if(!txt)return `<div class="para"><h3>${safe(label)}</h3><p>未收录</p></div>`;if(txt.length>110)return `<div class="para para-long"><h3>${safe(label)}</h3><p class="clamped">${safe(txt)}</p><button type="button" class="link para-toggle" data-action="toggle-para">展开全文 ▾</button></div>`;return `<div class="para"><h3>${safe(label)}</h3><p>${safe(txt)}</p></div>`;};
  const readable = s=>String(s||'').replace(/;/g,'；').replace(/(?:；|;)(?=乳基冻干|冻干鸡肉碎|主粮菌种|冻干\()/g,'。\n');
  const docTitles={ingredients:'完整配料', additives:'营养添加剂', guarantees:'其他保证值',pepsin:'胃蛋白酶消化率',tract:'全肠道粗蛋白消化率',study:'喂养研究',method:'工艺说明',rd:'研发资料',animal:'动物性原料占比',animalProtein:'动物性蛋白占比'};
  function docLink(v,key,label) {
    return v[key]?action('document',safe(label||docTitles[key])+' ›','link longlink',`${skuAttr(v)} data-field="${key}"`):'未收录';
  }
  function longField(v,key){
    return `<div class="field"><b>${docTitles[key]}</b><span>${docLink(v,key,'查看全文')}</span></div>`;
  }
  function tabBar(options,tab){return `<div class="tabs" aria-label="内容分类">${options.map((label,i)=>action('tab',label,i===tab?'active':'',`data-index="${i}" aria-pressed="${i===tab}"`)).join('')}</div>`;}
  function nav(title,backText){return `<nav class="subnav">${action('back','‹ '+backText,'back')}<span>${title}</span></nav>`;}
  function singleIngredientBreakdown(v){
    const pr=parseIngredientProfile(v);
    if(!pr.top5.length)return '';
    const top5=`<ol class="single-top5">${pr.top5.map(t=>{const [lbl,cls]=classifyIng(t);return `<li><span>${safe(t)}</span><em class="ing-kind ${cls}">${lbl}</em></li>`;}).join('')}</ol>`;
    const tagLine=(title,arr)=>arr.length?`<div class="single-tag-row"><b>${title}</b><div>${arr.map(t=>`<span class="ing-chip">${safe(t)}</span>`).join('')}</div></div>`:'';
    const emptyDims=[];
    const funcRows=pr.funcs.map(f=>{
      if(!f.hits.length&&f.tone!=='warn'){emptyDims.push(f.label);return '';}
      const ikey=f.label.includes('有机螯合')?'chelated':f.label.includes('无机磷酸盐')?'inorganicP':'';
      const val=f.hits.length?`<span class="ing-hit-inline${f.tone==='warn'?' warn':''}">${safe(f.hits.slice(0,3).join('、'))}</span>`:'<span class="no">未见标示</span>';
      return `<tr><th>${safe(f.label)}${ikey?infoBtn(ikey):''}</th><td>${val}</td></tr>`;
    }).join('');
    const emptyLine=emptyDims.length?`<p class="hint" style="margin-top:6px">未见标示：${safe(emptyDims.join('、'))}</p>`:'';
    return `<section class="ing-breakdown single-ing-card"><h2>配料结构速览 <small>前 5 位与功能添加</small></h2>${top5}${tagLine('动物蛋白源',pr.proteins)}${tagLine('碳水 / 淀粉源',pr.carbs)}<div class="ing-func"><h3>营养与功能添加</h3><table class="single-func-table"><tbody>${funcRows}</tbody></table>${emptyLine}</div></section>`;
  }
  function similarCorePeers(p, v){
    const cands=[];
    for(const other of products){
      if(other.id===p.id)continue;
      const coreItem=other.items.find(x=>x.core)||other.items[0];
      if(!coreItem)continue;
      let score=0;
      if(coreItem.core)score+=4;
      if(coreItem.stage===v.stage)score+=4;
      else if(coreItem.stage==='全阶段'||v.stage==='全阶段')score+=2;
      if(coreItem.process&&coreItem.process===v.process)score+=3;
      if(coreItem.origin&&coreItem.origin===v.origin)score+=2;
      if(Number.isFinite(v.price)&&Number.isFinite(coreItem.price)){
        const diff=Math.abs(v.price-coreItem.price);
        score+=Math.max(0, 6 - diff/4);
      }
      cands.push({p:other, v:coreItem, score});
    }
    const peers=cands.sort((a,b)=>b.score-a.score).slice(0,4);
    if(!peers.length)return '';
    const rows=peers.map(({p:op,v:ov})=>`<div class="peer-row"><button type="button" class="peer-info" data-action="open-related" ${skuAttr(ov)}><strong>${safe(op.brand+' · '+op.title)}</strong><small>${known(ov.price)?'¥'+ov.price+'/斤':'价待补'} · 蛋白 ${known(ov.protein)?ov.protein+'%':'—'} · 脂肪 ${known(ov.fat)?ov.fat+'%':'—'} · ${safe(ov.process||'')}</small></button>${action('quick-compare','直接对比','peer-btn',`data-a="${safe(v.id)}" data-b="${safe(ov.id)}"`)}</div>`).join('');
    return `<section class="peer-box"><h2>同类核心款速比 <small>按同阶段 / 相近价位与工艺推荐</small></h2>${rows}</section>`;
  }
  function detailPage(route){
    const {product:p,item:v}=bySku.get(route.sku);
    const priceLabel='参考价 / 斤'+(snapshotMonth?' · '+snapshotMonth:'');
    const numbers=[[priceLabel,known(v.price)?`¥${v.price}`:'未收录'],['粗蛋白',v.proteinText||percent(v.protein)],['粗脂肪',v.fatText||percent(v.fat)]];
    const summary=`<div class="summary"><div class="identity"><div><span class="prod-brand">${safe([p.brand,cleanSeries(p.series)].filter(Boolean).join(' · '))}</span><h1>${safe(p.title)}</h1><span class="flavor-line">${safe(v.age)} · ${safe(v.process)}</span></div></div><div class="pickerline"><span>${v.core?'核心口味':'当前配方'}　<strong>${safe(v.flavor)}</strong></span>${p.items.length>1?action('variants','换配方 ›','link',skuAttr(v)):''}</div><div class="metrics">${numbers.map(([label,value])=>`<div><span>${label}</span><b class="${value==='未收录'?'missing':''}">${safe(value)}</b></div>`).join('')}</div></div>`;
    let content;
    if(route.tab===0) content=[singlePositionBars(v),singleIngredientBreakdown(v),'<p class="hint field-note">'+nutritionNote+'</p>',longField(v,'ingredients'),longField(v,'additives'),longField(v,'guarantees'),field('动物性原料占比',v.animal),field('动物性蛋白占比',v.animalProtein),field('包装规格',v.pack),field('保质期',v.shelf),similarCorePeers(p,v)].join('');
    else if(route.tab===1)content=[field('主粮工艺',v.process),field('功能分类',v.functions.join('、')),para('品牌介绍',readable(v.features)),para('品牌工艺说明',readable(v.method)),field('胃蛋白酶消化率',v.pepsin),field('全肠道粗蛋白消化率',v.tract),para('喂养研究',readable(v.study)),para('研发资料',readable(v.rd)),v.research?para('检测摘要',v.research):''].join('');
    else content=[entityButton('brand',p.brandId,'查看'+p.brand+'品牌档案','more'),field('产地属性',v.origin),field('生产方式',v.production),field('生产工厂',v.factory),v.factoryId?entityButton('factory',v.factoryId,'查看工厂档案','more'):'',v.productionNote?para('生产资料',v.productionNote):'',v.traceability?para('原料来源',v.traceability):'',newsBlock('brand',p.brandId,true),v.factoryId?newsBlock('factory',v.factoryId,true):'<section class="news-block"><h2>工厂动态</h2><p class="hint">本款具体生产企业尚未明确。</p></section>'].join('');
    const selected=picked.includes(v.id), isEating=catProfile.foodSku===v.id;
    const pick=action('pick',selected?'✓ 已加入对比':picked.length===2?'替换对比款':'＋ 加入对比','detail-pick',`${skuAttr(v)} aria-pressed="${selected}"`);
    const calcBtn=action('detail-calc','算日喂量 / 月粮费','detail-calc',skuAttr(v));
    const eatBtn=action('set-eating',isEating?'✓ 已设为我家猫在吃':'设为我家猫在吃（记开袋）','detail-eat'+(isEating?' on':''),skuAttr(v));
    return nav('产品详情','返回')+summary+`<div class="detail-action">${pick}${calcBtn}</div><div class="detail-sub-action">${eatBtn}</div>`+tabBar(tabs.detail,route.tab)+`<section class="panel">${content}</section>`;
  }
  const catalogStats=(()=>{ 
    const stat=arr=>{const s=arr.filter(Number.isFinite).sort((a,b)=>a-b);if(!s.length)return null;return {min:s[0],max:s[s.length-1],med:s[Math.floor(s.length/2)]};};
    return {
      price:stat(allItems.map(x=>x.item.price)),
      protein:stat(allItems.map(x=>x.item.protein)),
      fat:stat(allItems.map(x=>x.item.fat)),
      phosphorus:stat(allItems.map(x=>x.item.readings?.phosphorus?.bounded?x.item.readings.phosphorus.value:null))
    };
  })();
  function routeClass(p,v){
    if(/皇家|冠能|希尔思/.test(p.brand))return 'research';
    if(/烘焙|风干|冻干/.test(v.process)||(Number.isFinite(v.protein)&&v.protein>=40))return 'fresh';
    return 'general';
  }
  function splitTopIngredients(raw){
    const text=String(raw||'').replace(/^(?:原料组成|主要原料|配料表?)[：:]\s*/,'').replace(/[。\n].*$/,'').trim();
    if(!text)return [];
    const out=[];let cur='',depth=0;
    for(const ch of text){
      if('（('.includes(ch))depth++;
      else if('）)'.includes(ch))depth=Math.max(0,depth-1);
      if(depth===0&&'、,，;；'.includes(ch)){if(cur.trim())out.push(cur.trim());cur='';}
      else cur+=ch;
    }
    if(cur.trim())out.push(cur.trim());
    return out.slice(0,5);
  }
  function classifyIng(item){
    if(/鲜|冻(?!干)|带骨|去骨|鸡肉(?!粉)|鸭肉(?!粉)|牛肉(?!粉)|兔肉(?!粉)|乳鸽|三文鱼(?!油|粉)|鳕鱼(?!粉)|鲱鱼(?!粉)/.test(item)&&!/粉/.test(item))return ['鲜/冻肉','ing-meat'];
    if(/肉粉|鱼粉|禽粉|鸡粉|鸭粉|蛋白粉/.test(item))return ['肉粉/蛋白','ing-meal'];
    if(/油|脂|肝|心|肺|蛋|乳|奶/.test(item))return ['油脂/内脏','ing-fat'];
    if(/玉米|小麦|大米|糙米|燕麦|大麦|高粱|碎米|谷/.test(item))return ['谷物','ing-grain'];
    if(/豌豆|红薯|甘薯|马铃薯|土豆|木薯|鹰嘴豆|扁豆|纤维|苜蓿|甜菜/.test(item))return ['薯豆/植源','ing-plant'];
    return ['其他','ing-other'];
  }
  function extractHits(text, rules){
    const hits=[];
    for(const [label, re] of rules){
      if(re.test(text)) hits.push(label);
    }
    return [...new Set(hits)];
  }
  function parseIngredientProfile(v){
    const ing=String(v.ingredients||''), all=ing+' '+String(v.additives||'');
    const top5=splitTopIngredients(ing);
    const protRules=[['鸡',/鸡/],['鸭',/鸭/],['鱼/海产',/鱼|鲑|鳕|鲱|鳀|鲭|金枪|三文鱼|虾/],['牛',/牛(?!磺)/],['羊',/羊/],['兔',/兔/],['鸽',/鸽/],['火鸡',/火鸡/],['蛋/乳',/鸡蛋|蛋黄|全蛋|蛋粉|羊奶|牛乳|乳清/]];
    const carbRules=[['玉米',/玉米/],['小麦',/小麦|面粉/],['大米/糙米',/大米|碎米|糙米/],['燕麦/大麦',/燕麦|大麦/],['豌豆/扁豆',/豌豆|扁豆|鹰嘴豆/],['红薯/紫薯',/红薯|甘薯|紫薯/],['马铃薯',/马铃薯|土豆/],['木薯',/木薯/]];
    const funcSpecs=[
      ['有机螯合矿物质', [
        ['蛋白锌',/蛋白锌/],['蛋白铜',/蛋白铜/],['蛋白铁',/蛋白铁/],['蛋白锰',/蛋白锰/],
        ['氨基酸螯合',/氨基酸.*螯合|螯合.*(?:锌|铜|铁|锰)/],['甘氨酸螯合',/甘氨酸.*(?:锌|铜|铁|锰)/],
        ['蛋氨酸螯合',/蛋氨酸.*(?:锌|铜|铁|锰)/],['酵母硒',/酵母硒|有机硒/]
      ]],
      ['无机磷酸盐添加', [
        ['磷酸氢钙',/磷酸氢钙/],['磷酸二氢钙',/磷酸二氢钙/],['磷酸三钙',/磷酸三钙/],
        ['三聚磷酸钠',/三聚磷酸钠/],['焦磷酸钠',/焦磷酸钠/],['磷酸二氢钠',/磷酸二氢钠|磷酸氢二钠/],
        ['磷酸钠/钾',/磷酸钠|磷酸钾|偏磷酸/]
      ], 'warn'],
      ['益生菌（菌株）', [
        ['屎肠球菌',/屎肠球菌|肠球菌/],['枯草芽孢',/枯草芽孢/],['地衣/凝结芽孢',/地衣芽孢|凝结芽孢|芽孢杆菌/],
        ['乳杆菌',/乳杆菌|乳酸菌/],['双歧杆菌',/双歧杆菌/],['布拉迪酵母',/布拉迪/],['益生菌',/益生菌/]
      ]],
      ['益生元（底物）', [
        ['果寡糖/FOS',/果寡糖|低聚果糖|FOS/i],['甘露寡糖/MOS',/甘露寡糖|MOS/i],
        ['菊苣/菊粉',/菊苣|菊粉/],['低聚木糖',/低聚木糖/],['酵母水解/提取物',/酵母提取物|酵母水解物/]
      ]],
      ['鱼油 / Omega-3', [
        ['三文鱼油',/三文鱼油/],['鳀鱼油',/鳀鱼油/],['磷虾油',/磷虾油/],['鱼油',/鱼油/],['EPA/DHA',/EPA|DHA/i]
      ]],
      ['天然抗氧化剂', [
        ['迷迭香',/迷迭香/],['生育酚/维E',/混合生育酚|天然维生素E|天然维E|生育酚/],['茶多酚',/茶多酚/]
      ]],
      ['丝兰 / 排毛纤维', [
        ['丝兰',/丝兰/],['车前子',/车前子/],['纤维素/甜菜粕',/纤维素|甜菜粕/]
      ]],
      ['风味剂 / 调味料', [
        ['复合调味料',/调味料|风味剂/],['水解/酶解鸡肝',/水解鸡肝|酶解鸡肝|鸡肝粉/]
      ]]
    ];
    return {
      top5,
      proteins:protRules.filter(([,re])=>re.test(ing)).map(([l])=>l),
      carbs:carbRules.filter(([,re])=>re.test(ing)).map(([l])=>l),
      funcs:funcSpecs.map(([label, rules, tone])=>({label, tone:tone||'', hits:extractHits(all, rules)}))
    };
  }
  const microNotes={
    protein:['粗蛋白怎么看（査老师理念参考）','以下分段为査老师基于健康猫的个人选粮理念参考，并非国标强制评级。按最低营养底线，成猫至少 26%、幼猫至少 30%，不是蛋白越高越好：30% 以下属基础达标；30–35% 适合日常维稳；36–42% 是目前市面常见的主流高蛋白区；42% 以上属于偏高取向，更需结合消化率、便便与饮水综合观察。'],
    fat:['粗脂肪怎么看（査老师理念参考）','以下分段为査老师基于健康猫体重管理的个人理念参考，非国标评级。按标签法规，粗脂肪 ≤10% 才可标示“低脂”；10–14% 虽不属法规低脂，但实际对易胖猫控重已有帮助；14–18% 适合大多数健康猫日常稳定喂养；18% 以上能量偏高，更偏增重或高活跃需求，易胖猫吃时要相应减克数。'],
    phosphorus:['总磷为什么只作特殊考量','健康猫按全价标准即可，控磷多用于中老年或特殊需求。由于国标通常只强制标 ≥ 最低保证值，未标 ≤ 上限无法判断实际磷高低。'],
    price:['参考价怎么看（仅作快照参考）','单斤价按收录时的常规规格折算，会随大促活动、规格与渠道明显浮动，不代表实时或固定售价，下单请以实际到手价为准。参考区间：＜15 元平价、15–25 元性价比、25–40 元主流、40 元+ 高端（国产 15–35 元较常见，进口 25–40 元属主流、60–100 元属高端）。'],
    chelated:['有机螯合矿物质','如蛋白锌、氨基酸螯合铜/铁/锰、酵母硒等，通常比普通无机盐吸收率与生物利用率更稳，常见于中高阶配方。'],
    inorganicP:['有机磷 vs 无机磷酸盐','肉骨中的天然磷多为有机磷；磷酸氢钙、三聚磷酸钠等属于无机磷酸盐，吸收率更高。中老年或需要控磷的猫可结合总磷上限一起看。'],
    scope:['「主打款」和「全部」有什么区别','主打款：优先展示各品牌最常见、咨询最多的代表性主粮系列，方便先看主流款不眼花。\n\n全部：展开猫粮智库收录的全部产品系列。\n\n提示：只要输入搜索词或使用「按条件精准选粮」，都会自动在全库产品中查找，不会漏掉任何一款。']
  };
  const infoBtn=key=>action('micro-info','ⓘ','info-btn',`data-key="${key}" aria-label="查看指标说明"`);
  function zonePos(val, stops){
    const n=stops.length-1;
    if(val<=stops[0])return 3;
    if(val>=stops[n])return 97;
    for(let i=0;i<n;i++){
      if(val<=stops[i+1]){
        const frac=(val-stops[i])/(stops[i+1]-stops[i]);
        return Math.max(3,Math.min(97,((i+frac)/n)*100));
      }
    }
    return 97;
  }
  function renderZoneRow(r, single=false){
    const n=r.zones.length, segW=100/n;
    const zonesHtml=r.zones.map((_,idx)=>`<span class="zone z${idx}" style="left:${(idx*segW).toFixed(2)}%;width:${segW.toFixed(2)}%"></span>`).join('');
    const ticksHtml=r.ticks.map((t,idx)=>`<em class="zone-tick" style="left:${((idx+1)*segW).toFixed(2)}%">${t}</em>`).join('');
    let dots='', valText='';
    if(single){
      const val=r.vals[0], p=Number.isFinite(val)?zonePos(val,r.stops):null;
      dots=p!==null?`<i class="pos-dot dot-single" style="left:${p.toFixed(1)}%" title="${val}${r.unit}"></i>`:'';
      valText=`<span class="pos-val v-0">${Number.isFinite(val)?val+r.unit:(r.note||'未收录')}</span>`;
    }else{
      const p0=Number.isFinite(r.vals[0])?zonePos(r.vals[0],r.stops):null;
      const p1=Number.isFinite(r.vals[1])?zonePos(r.vals[1],r.stops):null;
      let s0='', s1='';
      if(p0!==null&&p1!==null&&Math.abs(p0-p1)<8){
        if(p0<=p1){s0=' shift-l';s1=' shift-r';}
        else{s0=' shift-r';s1=' shift-l';}
      }
      const shifts=[s0,s1];
      dots=[p0,p1].map((p,i)=>p!==null?`<i class="pos-dot dot-${i}${shifts[i]}" style="left:${p.toFixed(1)}%" title="${i?'B':'A'}款 ${r.vals[i]}${r.unit}">${i?'B':'A'}</i>`:'').join('');
      valText=r.vals.map((val,i)=>`<span class="pos-val v-${i}">${i?'B':'A'} ${Number.isFinite(val)?val+r.unit:(r.note||'未收录')}</span>`).join('');
    }
    const tag=r.tag?`<span class="origin-chip">${safe(r.tag)}</span>`:'';
    return `<div class="pos-item"><div class="pos-head"><b>${r.label}${tag}${infoBtn(r.key)}</b><div class="pos-vals">${valText}</div></div><div class="pos-track zone-track">${zonesHtml}${dots}</div><div class="pos-ticks">${ticksHtml}</div><div class="pos-zones cols-${n}">${r.zones.map(z=>`<span>${z}</span>`).join('')}</div></div>`;
  }
  const posFoot='<p class="pos-foot">注：营养分段为査老师基于健康猫的个人选粮理念参考，非国标评级；单斤价仅为快照参考，随活动与规格浮动，不代表实时售价。</p>';
  function positionBars(pair){
    const hasBoundedP=pair.some(({item})=>item.readings?.phosphorus?.bounded);
    const origins=[...new Set(pair.map(({item})=>item.origin).filter(Boolean))];
    const originTag=origins.length===2?'国产 vs 进口':(origins[0]||'');
    const rows=[
      {key:'protein',label:'粗蛋白',unit:'%',stops:[24,30,35,42,52],ticks:['30%','35%','42%'],zones:['基础达标','日常维稳','主流高蛋白','偏高取向'],vals:pair.map(({item})=>item.protein)},
      {key:'fat',label:'粗脂肪',unit:'%',stops:[6,10,14,18,26],ticks:['10%','14%','18%'],zones:['低脂','偏低控重','日常稳定','高能增重'],vals:pair.map(({item})=>item.fat)},
      {key:'price',label:'单斤参考价',tag:originTag,unit:'元/斤',stops:[0,15,25,40,80],ticks:['15','25','40'],zones:['平价','性价比','主流','高端'],vals:pair.map(({item})=>item.price)},
      ...(hasBoundedP?[{key:'phosphorus',label:'总磷上限',unit:'%',stops:[0.6,1.0,1.3,1.8],ticks:['1.0%','1.3%'],zones:['偏低','常见','偏高'],vals:pair.map(({item})=>item.readings?.phosphorus?.bounded?item.readings.phosphorus.value:null),note:'未标上限'}]:[])
    ];
    return `<section class="pos-card"><div class="pos-card-head"><h2>营养与价位定位</h2><small>査老师理念参考 · 点 ⓘ 看口径</small></div>${rows.map(r=>renderZoneRow(r,false)).join('')}${posFoot}</section>`;
  }
  function singlePositionBars(v){
    const hasBoundedP=Boolean(v.readings?.phosphorus?.bounded);
    const rows=[
      {key:'protein',label:'粗蛋白',unit:'%',stops:[24,30,35,42,52],ticks:['30%','35%','42%'],zones:['基础达标','日常维稳','主流高蛋白','偏高取向'],vals:[v.protein]},
      {key:'fat',label:'粗脂肪',unit:'%',stops:[6,10,14,18,26],ticks:['10%','14%','18%'],zones:['低脂','偏低控重','日常稳定','高能增重'],vals:[v.fat]},
      ...(known(v.price)?[{key:'price',label:'单斤参考价',tag:v.origin||'',unit:'元/斤',stops:[0,15,25,40,80],ticks:['15','25','40'],zones:['平价','性价比','主流','高端'],vals:[v.price]}]:[]),
      ...(hasBoundedP?[{key:'phosphorus',label:'总磷上限',unit:'%',stops:[0.6,1.0,1.3,1.8],ticks:['1.0%','1.3%'],zones:['偏低','常见','偏高'],vals:[v.readings.phosphorus.value]}]:[])
    ];
    return `<section class="pos-card detail-pos"><div class="pos-card-head"><h2>营养与价位定位</h2><small>査老师理念参考 · 点 ⓘ 看口径</small></div>${rows.map(r=>renderZoneRow(r,true)).join('')}${posFoot}</section>`;
  }
  function ingredientBreakdown(pair){
    const profs=pair.map(({item})=>parseIngredientProfile(item));
    if(!profs[0].top5.length&&!profs[1].top5.length)return '';
    const top5Cols=profs.map((pr,idx)=>`<div class="ing-col"><span class="ing-col-tag tag-${idx}">${idx?'B 款':'A 款'} 前 5 位</span>`+(pr.top5.length?`<ol>${pr.top5.map(t=>{const [lbl,cls]=classifyIng(t);return `<li><span>${safe(t)}</span><em class="ing-kind ${cls}">${lbl}</em></li>`;}).join('')}</ol>`:'<p class="missing-cell">配料未收录</p>')+'</div>').join('');
    const sideBlock=(title,arrA,arrB)=>{
      if(!arrA.length&&!arrB.length)return '';
      const renderCol=(mine,other,cls)=>mine.length?mine.map(t=>`<span class="ing-chip${other.includes(t)?'':' diff '+cls}">${safe(t)}</span>`).join(''):'<span class="missing-cell">未见标示</span>';
      return `<div class="ing-tag-group"><h3>${title}</h3><div class="ing-two-col"><div>${renderCol(arrA,arrB,'diff-a')}</div><div>${renderCol(arrB,arrA,'diff-b')}</div></div></div>`;
    };
    const cellHtml=(hits,tone)=>hits.length?`<span class="ing-hit-inline${tone==='warn'?' warn':''}">${safe(hits.slice(0,2).join('、'))}</span>`:'<span class="no">—</span>';
    const emptyDims=[];
    const funcRows=profs[0].funcs.map((fA,i)=>{
      const fB=profs[1].funcs[i];
      if(!fA.hits.length&&!fB.hits.length&&fA.tone!=='warn'){emptyDims.push(fA.label);return '';}
      const ikey=fA.label.includes('有机螯合')?'chelated':fA.label.includes('无机磷酸盐')?'inorganicP':'';
      return `<tr><th>${safe(fA.label)}${ikey?infoBtn(ikey):''}</th><td class="${fA.hits.length?'yes':'no'}">${cellHtml(fA.hits,fA.tone)}</td><td class="${fB.hits.length?'yes':'no'}">${cellHtml(fB.hits,fB.tone)}</td></tr>`;
    }).join('');
    const emptyLine=emptyDims.length?`<p class="hint" style="margin-top:6px">两款均未见标示：${safe(emptyDims.join('、'))}</p>`:'';
    return `<section class="ing-breakdown"><h2>配料结构速览 <small>仅差异项标色</small></h2><div class="ing-top5">${top5Cols}</div>${sideBlock('动物蛋白源',profs[0].proteins,profs[1].proteins)}${sideBlock('碳水 / 淀粉源',profs[0].carbs,profs[1].carbs)}<div class="ing-func"><h3>营养与功能添加对照</h3><table><thead><tr><th>关注维度</th><th>A 款</th><th>B 款</th></tr></thead><tbody>${funcRows}</tbody></table>${emptyLine}<p class="hint" style="margin-top:6px">注：肉骨中的天然磷为有机磷；磷酸氢钙等无机磷酸盐吸收率更高，中老年或控磷猫可结合总磷上限一起看。</p></div></section>`;
  }
  function formatBoundHtml(val){
    return safe(val).replace(/≥/g,'<em class="bound-badge ge">≥下限</em> ').replace(/≤/g,'<em class="bound-badge le">≤上限</em> ');
  }
  function comparePage(route){
    const pair=picked.map(k=>bySku.get(k));
    const headActions=pair.length===2?`<div class="compare-head-actions">${action('toggle-diff',compareDiffOnly?'✓ 仅差异':'只看差异','diff-toggle'+(compareDiffOnly?' chosen':''),`aria-pressed="${compareDiffOnly}"`)}${action('copy-compare','复制链接','copy-link-btn')}${action('tray','管理','link')}</div>`:(pair.length?action('tray','管理已选','link'):'');
    const heading=nav('两款对比','返回')+(pair.length?'<header class="compare-heading compact-compare-head">'+headActions+'</header>':'<header class="compare-heading"><h1 class="compare-title">两款对比</h1></header>');
    if(pair.length<2){
      const current=pair.length?`<strong>${safe(name(pair[0].product))}</strong><p>${safe(variant(pair[0].item))}</p>`:'';
      return heading+`<section class="panel compare-start">${current}<p>${pair.length?'再选一款，即可并排查看。':'选择两款配方，并排查看营养、配料和生产信息。'}</p>${action('find',pair.length?'去选第二款':'去找粮','primary')}</section>`;
    }
    const plain=(label,key)=>row(label,pair.map(({item})=>item[key]));
    const missing='<span class="missing-cell">未收录</span>';
    const normDiff=v=>String(v??'').replace(/\s+/g,'').trim();
    function row(label,values,html=false,rawValues=null,boundAware=false){
      const cmp=rawValues||values;
      const bothKnown=known(cmp[0])&&known(cmp[1]);
      const isDiff=bothKnown&&normDiff(cmp[0])!==normDiff(cmp[1]);
      const oneMissing=known(cmp[0])!==known(cmp[1]);
      if(compareDiffOnly&&!isDiff&&!oneMissing)return '';
      const hasConflict=boundAware&&bothKnown&&((/≥/.test(cmp[0])&&/≤/.test(cmp[1]))||(/≤/.test(cmp[0])&&/≥/.test(cmp[1])));
      const badge=(hasConflict?' <span class="diff-tag conflict">口径不同</span>':'')+(isDiff?' <span class="diff-tag">差异</span>':'');
      return '<div class="compare-row'+(isDiff?' is-diff':'')+'"><h3>'+safe(label)+badge+'</h3>'+values.map(value=>'<div class="compare-cell">'+(known(value)?(html?value:boundAware?formatBoundHtml(value):safe(value)):missing)+'</div>').join('')+'</div>';
    }
    function guaranteeTable(){
      const tables=pair.map(({item})=>phoneAnalysis.guaranteedRows(item.guarantees));
      const labels=new Set(tables.flatMap(t=>[...t.keys()]));
      if(labels.delete('其他标示'))labels.add('其他标示');
      return [...labels].map(label=>row(label,tables.map(t=>t.get(label)?.join('\n')),false,null,true)).join('');
    }
    function brandNewsCell(brandId){
      const intel=publicLoader?publicLoader.intel:(typeof mobileIntel!=='undefined'?mobileIntel:null);
      const n=intel?.brands?.[brandId]?.items?.length||0;
      return n?action('entity',`有 ${n} 条记录 ›`,'link',`data-kind="brand" data-id="${safe(brandId)}" data-section="news"`):'暂无收录记录';
    }
    const rc=[routeClass(pair[0].product,pair[0].item),routeClass(pair[1].product,pair[1].item)];
    const crossRoute=(rc.includes('research')&&rc.includes('fresh'))?'<div class="cross-route-banner"><strong>跨路线对比提示</strong><p>一款偏「研发与品控稳定」路线，一款偏「高肉原料 / 工艺」路线。两者设计取向不同，建议先结合猫咪消化反馈看定位，再比单项指标。</p></div>':'';
    function section(){
      if(route.tab===0){
        const priceTitle='参考价 · 元/斤'+(snapshotMonth?'（'+snapshotMonth+'快照）':'');
        return positionBars(pair)+plain('适用阶段','age')+row(priceTitle,pair.map(({item})=>item.price))
          +row('粗蛋白',pair.map(({item})=>item.proteinText||percent(item.protein)),false,null,true)
          +row('粗脂肪',pair.map(({item})=>item.fatText||percent(item.fat)),false,null,true)
          +(pair.some(({item})=>item.basis)?plain('标示基准','basis'):'')+guaranteeTable();
      }
      if(route.tab===1){
        return ingredientBreakdown(pair)+plain('动物性原料占比','animal')+plain('动物性蛋白占比','animalProtein')
          +plain('配料表原文','ingredients')+plain('营养添加剂原文','additives');
      }
      if(route.tab===2)return plain('主粮工艺','process')+plain('胃蛋白酶消化率','pepsin')
        +plain('全肠道粗蛋白消化率','tract')+plain('检测摘要','research')+plain('喂养研究','study')+plain('工艺说明','method')+plain('研发资料','rd');
      return row('品牌',pair.map(({product:p})=>entityButton('brand',p.brandId,p.brand)),true,pair.map(({product:p})=>p.brand))
        +row('公开记录',pair.map(({product:p})=>brandNewsCell(p.brandId)),true,pair.map(({product:p})=>brandNewsCell(p.brandId)))
        +row('品牌创立或推出年份',pair.map(({item})=>item.brandYear&&item.brandYear+' 年'))+plain('产地属性','origin')+plain('生产方式','production')
        +row('工厂',pair.map(({item:v})=>entityButton('factory',v.factoryId,v.factory)),true,pair.map(({item:v})=>v.factory));
    }
    const body=section();
    const pins=pair.map(({product:p,item:v},i)=>'<div class="pin"><div class="pin-top"><i class="pin-badge pin-'+i+'">'+(i?'B':'A')+'</i><span>'+safe([p.brand,cleanSeries(p.series)].filter(Boolean).join(' · '))+'</span></div><strong>'+safe(p.title)+'</strong><span>'+safe(variant(v))+'</span></div>').join('');
    const liveAskBar='<div class="live-ask-bar"><div><strong>对比完还是纠结？</strong><small>一键复制猫况和两款粮，直接粘贴到直播间公屏问</small></div>'+action('copy-live-ask','复制去直播间问','primary','data-ctx="compare"')+'</div>';
    return heading+crossRoute
      +'<div class="compare-pins pair-head">'+pins+'</div>'+tabBar(tabs.compare,route.tab)
      +'<div class="compare-rows">'+(body||'<p class="empty">本分类下两款暂无差异项</p>')+'</div>'+liveAskBar;
  }
  function weightBarHtml(cat, weightVal, bcsVal){
    const br=getBreed(cat.breed), sex=cat.sex==='female'?'female':'male', [lo,hi]=br[sex]||br.male;
    const ageInfo=resolveCatAge(cat), w=Number(weightVal);
    if(ageInfo.months<12){
      const pct=Math.max(8,Math.min(96,Math.round((ageInfo.months/12)*100)));
      return `<div class="wbar"><div class="wbar-track kitten"><span class="wbar-fill" style="width:${pct}%"></span><i class="wbar-dot" style="left:${pct}%"></i></div><div class="wbar-ticks"><span>出生</span><span>${ageInfo.months} 月龄</span><span>12 月龄成年</span></div></div>`;
    }
    const span=hi-lo, minS=Math.max(1.5, Number((lo-span*0.7).toFixed(1))), maxS=Number((hi+span*0.7).toFixed(1));
    const bandL=((lo-minS)/(maxS-minS))*100, bandW=((hi-lo)/(maxS-minS))*100;
    const dotP=Number.isFinite(w)&&w>0?Math.max(4,Math.min(96,((w-minS)/(maxS-minS))*100)):null;
    return `<div class="wbar"><div class="wbar-track"><span class="wbar-band" style="left:${bandL.toFixed(1)}%;width:${bandW.toFixed(1)}%"></span>${dotP!==null?`<i class="wbar-dot" style="left:${dotP.toFixed(1)}%"></i>`:''}</div><div class="wbar-ticks"><span style="left:${bandL.toFixed(1)}%">${lo}kg</span><span style="left:${(bandL+bandW).toFixed(1)}%">${hi}kg</span></div></div>`;
  }
  function drawCatPoster(cat){
    const br=getBreed(cat.breed), sex=cat.sex==='female'?'female':'male', [lo,hi]=br[sex]||br.male;
    const ageInfo=resolveCatAge(cat), sexWord=sex==='female'?'母':'公';
    const q={age:ageInfo.tierKey, neutered:Boolean(cat.neutered), weight:cat.weight, bcs:cat.bcs};
    const energy=computeEnergy(q, Number(calcState.kcal)||390, null, Number(cat.bagKg||calcState.bagKg)||1.5, calcState.wetGrams, calcState.wetKcal);
    const assess=assessCatWeight(cat, energy.weight, cat.bcs);
    const waterGoal=Math.round(energy.weight*50), treatCap=Math.max(10,Math.round(energy.der*0.1));
    const cv=document.createElement('canvas');
    const W=720, H=980; cv.width=W; cv.height=H;
    const g=cv.getContext('2d');
    const rrect=(x,y,w,h,r)=>{g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();};
    const wrapText=(text,x,y,maxW,lh)=>{let line='',cy=y;for(const ch of String(text||'')){if(g.measureText(line+ch).width>maxW&&line){g.fillText(line,x,cy);line=ch;cy+=lh;}else line+=ch;}if(line)g.fillText(line,x,cy);return cy+lh;};
    g.fillStyle='#fffaf1'; g.fillRect(0,0,W,H);
    rrect(18,18,W-36,H-36,28); g.fillStyle='#fffdf8'; g.fill(); g.lineWidth=2; g.strokeStyle='#e4ddd0'; g.stroke();
    const grad=g.createLinearGradient(36,36,W-36,246);
    grad.addColorStop(0,'#182b7d'); grad.addColorStop(1,'#2945b0');
    rrect(36,36,W-72,206,22); g.fillStyle=grad; g.fill();
    g.save(); g.globalAlpha=0.14; g.fillStyle='#fffaf1';
    g.beginPath(); g.arc(W-118,148,54,0,Math.PI*2); g.fill();
    g.beginPath(); g.moveTo(W-162,118); g.lineTo(W-154,68); g.lineTo(W-120,100); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(W-74,118); g.lineTo(W-82,68); g.lineTo(W-116,100); g.closePath(); g.fill();
    g.restore();
    g.fillStyle='#ffd9a0'; g.font='600 20px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText('査老师的宠物小灶 · 猫咪专属档案卡',64,84);
    g.fillStyle='#fffaf1'; g.font='800 50px "PingFang SC","Microsoft YaHei",sans-serif';
    const cname=String(cat.name||'我家猫').slice(0,10);
    g.fillText(cname,64,152);
    if(cat.mbti?.code){
      const mw=g.measureText(cname).width;
      const mtxt=`${cat.mbti.code} · ${cat.mbti.title||''}`;
      g.font='700 19px "PingFang SC","Microsoft YaHei",sans-serif';
      const mtw=g.measureText(mtxt).width+26;
      const mx=Math.min(W-64-mtw, 64+mw+16);
      rrect(mx,116,mtw,36,18); g.fillStyle='rgba(255,217,160,0.22)'; g.fill();
      g.fillStyle='#ffd9a0'; g.fillText(mtxt,mx+13,140);
    }
    g.fillStyle='#dfe5ff'; g.font='500 24px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(`${br.short}${sexWord} · ${ageInfo.ageText} · ${cat.neutered?'已绝育':'未绝育'} · ${bodyFeelLabel(cat.bcs)}`,64,202);
    rrect(36,266,W-72,222,20); g.fillStyle='#ffffff'; g.fill(); g.lineWidth=1.5; g.strokeStyle='#e8e2d6'; g.stroke();
    g.fillStyle='#62606b'; g.font='600 21px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText('当前体重与同品种定位',64,308);
    const toneMap={ok:['#e7f3ec','#1f6e43'],caution:['#fdf2dd','#9c5812'],warn:['#fae6e3','#a93228']};
    const [pillBg,pillFg]=toneMap[assess.tone]||toneMap.ok;
    const badgeTxt=ageInfo.months<12?'成长期':(cat.bcs>=7?'建议稳步控重':cat.bcs<=3?'偏瘦留意':'体况理想');
    g.font='700 20px "PingFang SC","Microsoft YaHei",sans-serif';
    const bw=g.measureText(badgeTxt).width+34;
    rrect(W-64-bw,282,bw,36,18); g.fillStyle=pillBg; g.fill();
    g.fillStyle=pillFg; g.fillText(badgeTxt,W-64-bw+17,307);
    g.fillStyle='#182b7d'; g.font='800 54px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(`${energy.weight}`,64,376);
    const wNumW=g.measureText(`${energy.weight}`).width;
    g.fillStyle='#62606b'; g.font='600 24px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText('kg',72+wNumW,374);
    const bx=64, by=404, bW=W-128, bH=20;
    rrect(bx,by,bW,bH,10); g.fillStyle='#eeeae0'; g.fill();
    if(ageInfo.months<12){
      const frac=Math.max(0.08,Math.min(0.96,ageInfo.months/12));
      rrect(bx,by,bW*frac,bH,10); g.fillStyle='#96c9a8'; g.fill();
      g.beginPath(); g.arc(bx+bW*frac,by+bH/2,13,0,Math.PI*2); g.fillStyle='#182b7d'; g.fill(); g.lineWidth=3; g.strokeStyle='#fff'; g.stroke();
      g.fillStyle='#62606b'; g.font='500 19px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText(`幼猫快速生长期（${ageInfo.ageText}），暂不套用成年体重区间`,bx,462);
    }else{
      const span=hi-lo, minS=Math.max(1.5,lo-span*0.7), maxS=hi+span*0.7;
      const fLo=(lo-minS)/(maxS-minS), fHi=(hi-minS)/(maxS-minS);
      rrect(bx+bW*fLo,by,bW*(fHi-fLo),bH,10); g.fillStyle='#b8dfc6'; g.fill();
      const fDot=Math.max(0.04,Math.min(0.96,(energy.weight-minS)/(maxS-minS)));
      g.beginPath(); g.arc(bx+bW*fDot,by+bH/2,14,0,Math.PI*2); g.fillStyle='#a93228'; g.fill(); g.lineWidth=3.5; g.strokeStyle='#fff'; g.stroke();
      g.fillStyle='#4f566b'; g.font='600 18px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText(`${lo}kg`,bx+bW*fLo-16,448); g.fillText(`${hi}kg`,bx+bW*fHi-16,448);
      g.fillStyle='#62606b'; g.font='500 18px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText(`${assess.refText}（同品种骨架有差异，以手感为准）`,bx,474);
    }
    const kpis=[
      ['建议日干粮',`${energy.grams}g`,energy.wetG>0?`已扣湿粮 ${energy.wetG}g`:`约 ${energy.der} kcal`],
      ['每日饮水目标',`${waterGoal}ml`,'按体重 × 50ml'],
      ['零食 10% 红线',`≤${treatCap}kcal`,`约 ${Math.max(1,Math.floor(treatCap/10))} 条猫条`]
    ];
    const gap=16, cw=(W-72-gap*2)/3;
    kpis.forEach(([lbl,val,sub],i)=>{
      const cx=36+i*(cw+gap), cy=510;
      rrect(cx,cy,cw,156,18); g.fillStyle='#f5f4fb'; g.fill(); g.lineWidth=1.5; g.strokeStyle='#dfe2f2'; g.stroke();
      g.fillStyle='#62606b'; g.font='600 19px "PingFang SC","Microsoft YaHei",sans-serif'; g.fillText(lbl,cx+18,cy+42);
      g.fillStyle='#182b7d'; g.font='800 36px "PingFang SC","Microsoft YaHei",sans-serif'; g.fillText(val,cx+18,cy+98);
      g.fillStyle='#5c6480'; g.font='500 17px "PingFang SC","Microsoft YaHei",sans-serif'; g.fillText(sub,cx+18,cy+134);
    });
    rrect(36,690,W-72,196,20); g.fillStyle='#fff9ec'; g.fill(); g.lineWidth=1.5; g.strokeStyle='#ebe0ca'; g.stroke();
    g.fillStyle='#a93228'; g.font='700 21px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText('专属日常喂养参考',64,732);
    g.fillStyle='#222438'; g.font='500 22px "PingFang SC","Microsoft YaHei",sans-serif';
    const tipStr=assess.advice+(cat.foodName?` 当前在吃：${cat.foodName}。`:'');
    wrapText(tipStr,64,772,W-128,34);
    g.fillStyle='#8c8794'; g.font='500 18px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(`生成于 ${todayIso()} · 纯本地保存，不替代兽医诊疗`,40,932);
    g.fillStyle='#243d9c'; g.font='700 20px "PingFang SC","Microsoft YaHei",sans-serif';
    const footR='査老师的宠物小灶';
    g.fillText(footR,W-40-g.measureText(footR).width,932);
    return cv.toDataURL('image/png');
  }
  function buildLiveAskText(ctx){
    const br=getBreed(catProfile.breed), ageInfo=resolveCatAge(catProfile), sexWord=catProfile.sex==='female'?'母':'公';
    const catPrefix=catProfile.setup?`${br.short} ${ageInfo.ageText.replace(/\s+/g,'')} ${sexWord}${catProfile.neutered?'已绝育':'未绝育'} ${catProfile.weight}kg`:'';
    if(ctx==='compare'&&picked.length===2){
      const a=bySku.get(picked[0])?.product, b=bySku.get(picked[1])?.product;
      const nA=a?`${a.brand} ${a.title}`:'A款', nB=b?`${b.brand} ${b.title}`:'B款';
      return `${catPrefix?catPrefix+'，':''}正在对比 ${nA} 和 ${nB}，求主播帮忙看怎么选？`;
    }
    const foodPart=catProfile.foodName?`，目前在吃 ${catProfile.foodName}`:'';
    return `${catPrefix||'我家猫'}（${bodyFeelLabel(catProfile.bcs)}）${foodPart}，求主播帮忙看看选粮方向？`;
  }
  function copyTextWithFeedback(btn, text, okBtn, okToast, promptTitle){
    const orig=btn.textContent;
    const done=()=>{btn.textContent=okBtn;notify(okToast);setTimeout(()=>{if(btn.isConnected)btn.textContent=orig;},2000);};
    if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(done).catch(()=>{prompt(promptTitle,text);});
    else {prompt(promptTitle,text);}
  }
  function openCatPosterModal(){
    const dataUrl=drawCatPoster(catProfile);
    const fname=`猫咪档案-${catProfile.name||'我家猫'}.png`;
    const body=`<div class="poster-wrap"><img class="poster-img" src="${dataUrl}" alt="${safe(catProfile.name||'我家猫')}的专属档案卡"></div>`
      +`<p class="hint" style="text-align:center;margin:8px 0 8px">手机端可直接长按上方图片保存或转发给朋友</p>`
      +`<div class="poster-live-row">${action('poster-copy-ask','复制猫况去直播间问','tool-pill')}</div>`
      +`<div class="sheet-foot">${action('poster-edit','去修改档案','link')}<a class="primary feedback-cta poster-dl" href="${dataUrl}" download="${safe(fname)}">保存档案卡（PNG）</a></div>`;
    show(`${catProfile.name||'我家猫'} · 专属档案卡`,body,(type,node)=>{
      if(type==='poster-edit'){closeSheet();openCatEditModal(false);}
      if(type==='poster-copy-ask'){copyTextWithFeedback(node, buildLiveAskText('cat'), '✓ 已复制话术', '已复制猫况短句，去直播间公屏粘贴即可', '复制下方短句发到直播间公屏：');}
    });
  }
  function openCatEditModal(isNew=false){
    const src=isNew?defaultCat('cat_'+Date.now(),'猫 '+(cats.length+1)):catProfile;
    const draft={
      name:isNew?'':src.name,
      breed:getBreed(src.breed).key,
      sex:src.sex==='female'?'female':'male',
      ageMode:src.ageMode==='birth'?'birth':'age',
      ageVal:String(src.ageVal||'2'),
      ageUnit:src.ageUnit==='month'?'month':'year',
      birthMonth:src.birthMonth||'',
      neutered:isNew?src.neutered:quizState.neutered,
      weight:String(isNew?src.weight:quizState.weight),
      bcs:Number(isNew?src.bcs:quizState.bcs)||5
    };
    const hotBreedKeys=['domestic','bsh','ash','ragdoll','maine','devon'];
    const canDelete=!isNew&&(cats.length>1||catProfile.setup);
    const leftBtn=canDelete?action('delete-cat',cats.length>1?'删除此猫':'删除档案','link danger-link'):action('close','取消','link');
    function assessBoxHtml(){
      const a=assessCatWeight(draft, draft.weight, draft.bcs);
      return `<div class="weight-assess-box tone-${a.tone}" id="cat-weight-assess"><strong>${safe(a.refText)}</strong>${weightBarHtml(draft,draft.weight,draft.bcs)}<p>${safe(a.advice)}</p><small>同品种骨架有大小差异，区间仅供参考，以摸肋骨手感为准。</small></div>`;
    }
    function renderModal(){
      const allBreeds=catBreedsList();
      const hotBtns=hotBreedKeys.map(k=>{const b=getBreed(k);return action('cm-breed',safe(b.short),'tool-pill'+(draft.breed===k?' chosen':''),`data-v="${k}"`);}).join('');
      const breedOpts=allBreeds.map(b=>`<option value="${b.key}" ${draft.breed===b.key?'selected':''}>${safe(b.label)}</option>`).join('');
      const ageInfo=resolveCatAge(draft);
      const ageCtrl=draft.ageMode==='birth'
        ? `<div class="age-inline-row"><input id="cat-birth-in" type="month" max="${todayIso().slice(0,7)}" value="${safe(draft.birthMonth)}"><span class="age-calc-tag">${draft.birthMonth?safe(ageInfo.ageText+' · '+ageInfo.tier.label):'选出生年月自动算'}</span></div>`
        : `<div class="age-inline-row"><input id="cat-ageval-in" type="number" min="1" max="300" step="1" inputmode="numeric" value="${safe(draft.ageVal)}"><div class="switch">${action('cm-age-unit','岁',draft.ageUnit==='year'?'chosen':'','data-v="year"')}${action('cm-age-unit','个月',draft.ageUnit==='month'?'chosen':'','data-v="month"')}</div><span class="age-calc-tag">${safe(ageInfo.tier.label)}</span></div>`;
      const curBucket=bodyFeelBucket(draft.bcs);
      const feelBtns=bodyFeelOpts.map(o=>action('cm-feel',`<strong>${o.label}</strong><small>${o.hint}</small>`,'quiz-opt feel-opt'+(curBucket===o.bcs?' chosen':''),`data-v="${o.bcs}"`)).join('');
      const body=`<div class="cat-modal-fields">`
        +`<div class="cm-section"><span class="cm-sec-title">1. 基本身份</span>`
        +`<label>猫咪昵称<input id="cat-name-in" type="text" maxlength="12" placeholder="如：大橘 / 妹妹" value="${safe(draft.name)}"></label>`
        +`<div class="calc-field"><span>常见品种（点选或下方切换更多）</span><div class="hot-breed-row">${hotBtns}</div><select id="cat-breed-in" aria-label="全部品种">${breedOpts}</select></div>`
        +`<div class="calc-row"><div class="calc-field"><span>性别</span><div class="switch">${action('cm-sex','公猫',draft.sex==='male'?'chosen':'','data-v="male"')}${action('cm-sex','母猫',draft.sex==='female'?'chosen':'','data-v="female"')}</div></div>`
        +`<div class="calc-field"><span>绝育状态</span><div class="switch">${action('cm-neut','已绝育',draft.neutered?'chosen':'','data-v="true"')}${action('cm-neut','未绝育',!draft.neutered?'chosen':'','data-v="false"')}</div></div></div></div>`
        +`<div class="cm-section"><span class="cm-sec-title">2. 年龄与当前体重</span>`
        +`<div class="calc-field"><div class="age-head-row"><span>年龄（填出生年月自动算）</span><div class="switch mini-switch">${action('cm-age-mode','直接填',draft.ageMode==='age'?'chosen':'','data-v="age"')}${action('cm-age-mode','出生年月',draft.ageMode==='birth'?'chosen':'','data-v="birth"')}</div></div>${ageCtrl}</div>`
        +`<label>当前体重（kg）<input id="cat-w-in" type="number" min="0.3" max="20" step="0.1" inputmode="decimal" value="${safe(draft.weight)}"></label></div>`
        +`<div class="cm-section"><div class="age-head-row"><span class="cm-sec-title" style="margin:0">3. 摸肋骨手感</span>${action('cm-open-bcs','对照九分制图解 ›','link')}</div>`
        +`<div class="quiz-grid cols-2 feel-grid">${feelBtns}</div>`
        +assessBoxHtml()+`</div>`
        +`</div><div class="sheet-foot">${leftBtn}${action('save-cat-edit','保存并看档案卡','primary')}</div>`;
      show(isNew?'添加一只新猫（仅存本机）':'编辑猫咪档案（仅存本机）',body,(type,node)=>{
        if(type==='delete-cat'&&canDelete){
          if(cats.length>1){
            cats=cats.filter(x=>x.id!==catProfile.id);
            activeCatId=cats[0].id;catProfile=cats[0];syncQuizFromCat(catProfile);
            closeSheet();render();notify('已移除该猫咪档案');return;
          }
          cats=[defaultCat()];
          activeCatId=cats[0].id;catProfile=cats[0];
          quizState=defaultQuiz();
          mbtiState={idx:0,answers:[],done:false};
          quizEditCat=false;
          closeSheet();render();notify('已删除猫咪档案，恢复未建档状态');return;
        }
        if(type==='cm-breed'){draft.breed=node.dataset.v;renderModal();return;}
        if(type==='cm-sex'){draft.sex=node.dataset.v;renderModal();return;}
        if(type==='cm-neut'){draft.neutered=node.dataset.v==='true';renderModal();return;}
        if(type==='cm-age-mode'){draft.ageMode=node.dataset.v;renderModal();return;}
        if(type==='cm-age-unit'){draft.ageUnit=node.dataset.v;renderModal();return;}
        if(type==='cm-feel'){draft.bcs=Number(node.dataset.v);renderModal();return;}
        if(type==='cm-open-bcs'){
          quizState.bcs=draft.bcs;
          openBcsModal(()=>{draft.bcs=quizState.bcs;renderModal();});
          return;
        }
        if(type!=='save-cat-edit')return;
        const target=isNew?src:catProfile;
        const w=Number(draft.weight);
        target.name=(draft.name||(isNew?'猫 '+(cats.length+1):'我家猫')).trim();
        target.breed=draft.breed;
        target.sex=draft.sex;
        target.ageMode=draft.ageMode;
        target.ageVal=draft.ageVal;
        target.ageUnit=draft.ageUnit;
        target.birthMonth=draft.birthMonth;
        target.age=resolveCatAge(target).tierKey;
        target.neutered=draft.neutered;
        target.bcs=Math.max(1,Math.min(9,Number(draft.bcs)||5));
        target.setup=true;
        if(Number.isFinite(w)&&w>=0.3&&w<=20){
          target.weight=String(w);
          const d=todayIso();
          const last=target.weights[target.weights.length-1];
          if(!last||last.date!==d||last.kg!==w)target.weights.push({date:d,kg:w});
        }
        if(isNew){cats.push(target);activeCatId=target.id;catProfile=target;}
        syncQuizFromCat(catProfile);
        quizEditCat=false;
        render();openCatPosterModal();notify(isNew?`已添加「${catProfile.name}」`:'已保存猫咪档案并生成档案卡');
      });
      const wrap=sheetBody.querySelector('.cat-modal-fields');
      const refreshAssess=()=>{const box=id('cat-weight-assess');if(box)box.outerHTML=assessBoxHtml();};
      wrap.addEventListener('input',e=>{
        if(e.target.id==='cat-name-in')draft.name=e.target.value;
        if(e.target.id==='cat-w-in'){draft.weight=e.target.value;refreshAssess();}
        if(e.target.id==='cat-ageval-in'){
          draft.ageVal=e.target.value;
          const tag=wrap.querySelector('.age-calc-tag');if(tag)tag.textContent=resolveCatAge(draft).tier.label;
          refreshAssess();
        }
      });
      wrap.addEventListener('change',e=>{
        if(e.target.id==='cat-breed-in'){
          draft.breed=e.target.value;
          for(const b of wrap.querySelectorAll('[data-action="cm-breed"]'))b.classList.toggle('chosen',b.dataset.v===draft.breed);
          refreshAssess();
        }
        if(e.target.id==='cat-birth-in'){
          draft.birthMonth=e.target.value;
          const info=resolveCatAge(draft);
          const tag=wrap.querySelector('.age-calc-tag');if(tag)tag.textContent=draft.birthMonth?`${info.ageText} · ${info.tier.label}`:'选出生年月自动算';
          refreshAssess();
        }
      });
    }
    renderModal();
  }
  function openWeightModal(){
    const ws=catProfile.weights||[];
    const hist=ws.length?`<div class="weight-hist"><b>最近记录</b><ul>${ws.slice(-5).reverse().map(x=>`<li><span>${safe(x.date)}</span><strong>${x.kg} kg</strong></li>`).join('')}</ul></div>`:'';
    const body=`<div class="advanced-fields"><label>今日称重（kg）<input id="log-w-in" type="number" min="0.3" max="20" step="0.1" inputmode="decimal" value="${safe(quizState.weight)}"></label></div>${hist}<div class="sheet-foot">${action('close','取消','link')}${action('save-weight-log','记录今日体重','primary')}</div>`;
    show('记录体重趋势',body,type=>{
      if(type!=='save-weight-log')return;
      const w=Number(id('log-w-in').value);
      if(!Number.isFinite(w)||w<0.3||w>20)return;
      const d=todayIso();
      quizState.weight=String(w);
      catProfile.setup=true;
      const idx=catProfile.weights.findIndex(x=>x.date===d);
      if(idx>=0)catProfile.weights[idx].kg=w;else catProfile.weights.push({date:d,kg:w});
      closeSheet();render();notify('已记录今日体重，日喂量已自动更新');
    });
  }
  function openBagModal(){
    const body=`<div class="advanced-fields"><label>在吃的猫粮名称（可选）<input id="bag-food-in" type="text" placeholder="如：爱肯拿 农场盛宴" value="${safe(catProfile.foodName)}"></label>`
      +`<div class="calc-row"><label>开袋日期<input id="bag-date-in" type="date" value="${safe(catProfile.bagStart||todayIso())}"></label><label>单袋规格（kg）<input id="bag-kg-in" type="number" min="0.2" max="20" step="0.1" inputmode="decimal" value="${safe(catProfile.bagKg||calcState.bagKg||'1.5')}"></label></div></div>`
      +`<div class="sheet-foot">${action('clear-bag','清除倒计时','link')}${action('save-bag-log','开始倒计时','primary')}</div>`;
    show('开袋余量倒计时',body,type=>{
      if(type==='clear-bag'){catProfile.bagStart='';closeSheet();render();return;}
      if(type!=='save-bag-log')return;
      catProfile.foodName=id('bag-food-in').value.trim();
      catProfile.bagStart=id('bag-date-in').value||todayIso();
      catProfile.bagKg=id('bag-kg-in').value||'1.5';
      calcState.bagKg=catProfile.bagKg;
      catProfile.setup=true;
      closeSheet();render();notify('已开启开袋倒计时');
    });
  }
  function render(){
    saveView();
    const route=getRoute();
    if(route.page==='home' && location.hash) history.replaceState(null,'',location.pathname+location.search);
    if(route.page==='compare' && picked.length===2){
      const want='#'+new URLSearchParams({page:'compare',tab:route.tab,a:picked[0],b:picked[1]}).toString();
      if(location.hash!==want)history.replaceState(history.state,'',want);
    }
    const needsDetail=['detail','entity'].includes(route.page)||route.page==='compare'&&picked.length===2;
    const loadState=publicLoader ? publicLoader.prepare(route,picked,bySku,render)
      : needsDetail&&!detailsReady ? (detailsError?'error':'loading') : 'ready';
    if(loadState!=='ready'){
      app.innerHTML=nav('产品资料','返回')+'<section class="panel">'+(loadState==='error'?action('retry','重新加载资料','link'):'正在读取资料…')+'</section>'+bottomNav(route.page);
      if(!publicLoader&&!detailsError)fetchDetails();
      return;
    }
    app.innerHTML=(route.page==='detail'?detailPage(route):route.page==='compare'?comparePage(route):otherPage(route))+bottomNav(route.page);
    document.title=route.page==='home'?'猫粮智库':({list:'深度选粮',tools:'养猫工具箱',care:'日常护理与日记',safefood:'猫能不能吃速查',mbti:'猫咪 MBTI 性格测试',quiz:'选粮五维画像',calc:'RER / DER 热量计算器',transition:'换粮过渡表',bcs:'猫 BCS 九分制速评',map:'配方分布图',detail:'产品详情',compare:'两款对比',entity:'资料档案',brands:'按品牌找粮',intel:'情报库'})[route.page]+' · 猫粮智库';
  }
  function show(title,body,handler){
    sheetBody.innerHTML=`<div class="sheet-head"><h2 id="sheet-title">${safe(title)}</h2>${action('close','×','','aria-label="关闭"')}</div>${body}`;
    modalAction=handler;if(!sheet.open)sheet.showModal();sheet.scrollTop=0;
  }
  function openOptions(p,rows,mode,current) {
    const buttons=rows.map(v=>action('option',`<span>${safe(variant(v))}${v.core?'　<small>核心</small>':''}</span><small>${v.id===current?'✓ 当前':safe(price(v))}</small>`,'option'+(v.id===current?' chosen':''),skuAttr(v))).join('');
    show(mode==='pick'?'选择要对比的配方':'选择配方',`<p class="sheet-caption">${safe(name(p))}</p>`+buttons,(type,node)=>{
      if(type!=='option')return;
      const v=bySku.get(node.dataset.sku).item;closeSheet();
      if(mode==='pick'){toggle(v);return;}
      const route=getRoute();
      navigate({page:'detail',sku:v.id,tab:route.page==='detail'?route.tab:0},route.page==='detail');
    });
  }
  function tray(replacement){
    const before=getRoute();
    const body=picked.map(k=>{const {product:p,item:v}=bySku.get(k);return `<div class="selection-row"><span><b>${safe(p.brand+' · '+p.title)}</b><small>${safe(variant(v))}</small></span>${action('change',replacement?'替换此款':'移除','link',skuAttr(v))}</div>`;}).join('');
    show(replacement?'替换哪一款？':'已选配方',body,(type,node)=>{
      if(type!=='change')return;
      const k=node.dataset.sku;
      if(replacement)picked=picked.map(x=>x===k?replacement.id:x);
      else picked=picked.filter(x=>x!==k);
      closeSheet();
      if(before.page==='compare'&&picked.length<2)navigate({page:'list'},true);
      else render();
    });
  }
  function toggle(v){
    if(picked.includes(v.id))picked=picked.filter(x=>x!==v.id);
    else if(picked.length<2)picked.push(v.id);
    else {tray(v);return;}
    notify(`已选 ${picked.length} 款`);render();
  }
  sheet.addEventListener('click',event=>{
    if(event.target===sheet){const r=sheet.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeSheet();return;}
    const btn=event.target.closest('button[data-action]');
    if(!btn)return;
    if(btn.dataset.action==='close')closeSheet();else modalAction?.(btn.dataset.action,btn);
  });
  app.addEventListener('input',event=>{
    const tid=event.target.id;
    if(tid==='sf-search'){
      sfQuery=event.target.value;const el=id('sf-results');if(el)el.innerHTML=safeFoodListHtml();return;
    }
    if(tid==='dir-search'){
      directoryQuery=event.target.value;const r=getRoute();
      id('dir-results').innerHTML=directoryContent(r,r.page==='brands'?'brand':r.kind);return;
    }
    if(tid==='quiz-weight'){quizState.weight=event.target.value;saveView();return;}
    if(tid==='quiz-price-min'){quizState.priceMin=event.target.value;saveView();return;}
    if(tid==='quiz-price-max'){quizState.priceMax=event.target.value;saveView();return;}
    if(tid==='trans-grams'){calcState.transGrams=event.target.value;saveView();render();const el=id('trans-grams');if(el){el.focus();el.setSelectionRange?.(el.value.length,el.value.length);}return;}
    if(['calc-weight','calc-kcal','calc-price','calc-bag','calc-wet','calc-wet-kcal'].includes(tid)){
      if(tid==='calc-weight')quizState.weight=event.target.value;
      if(tid==='calc-kcal')calcState.kcal=event.target.value;
      if(tid==='calc-price')calcState.pricePerJin=event.target.value;
      if(tid==='calc-bag')calcState.bagKg=event.target.value;
      if(tid==='calc-wet')calcState.wetGrams=event.target.value;
      if(tid==='calc-wet-kcal')calcState.wetKcal=event.target.value;
      saveView();
      const pVal=calcState.pricePerJin!==''&&Number.isFinite(Number(calcState.pricePerJin))?Number(calcState.pricePerJin):null;
      const energy=computeEnergy(quizState, Number(calcState.kcal)||390, pVal, Number(calcState.bagKg)||1.5, calcState.wetGrams, calcState.wetKcal);
      const {dryLabel, subHtml}=calcHeroInner(energy, calcState);
      const hero=app.querySelector('.hero-energy');
      if(hero){
        hero.querySelector('.energy-metrics').innerHTML=`<div><span>基础静息 RER</span><b>${energy.rer}<small>kcal</small></b></div><div><span>每日需求 DER</span><b>${energy.der}<small>kcal</small></b></div><div><span>${dryLabel}</span><b>${energy.grams}<small>g/天</small></b></div>`;
        hero.querySelector('.energy-subrow').innerHTML=subHtml;
        hero.querySelector('.hint').textContent=energy.note+'。';
      }
      const tBtn=app.querySelector('[data-action="open-transition"]');
      if(tBtn)tBtn.textContent=`用 ${energy.grams}g/天 生成 7–10 天换粮过渡表 ›`;
      return;
    }
    if(tid!=='search')return;
    resetResultWindow();
    filters.search=event.target.value;saveView();id('results').innerHTML=results();
  });
  app.addEventListener('change',event=>{
    if(event.target.id==='calc-age'){quizState.age=event.target.value;render();return;}
    if(event.target.id==='order'){
      if(event.target.value==='more'){event.target.value=sort;openSortSheet();return;}
      sort=event.target.value;resetResultWindow();saveView();id('results').innerHTML=results();return;
    }
    if(event.target.id==='coordinates'){selectPoint(event.target.value);id('coordinates')?.focus({preventScroll:true});return;}
    const k=event.target.dataset.filter;if(!k)return;
    filters[k]=event.target.value;saveView();event.target.classList.toggle('active',Boolean(filters[k]));id('results').innerHTML=results();
  });
  app.addEventListener('click',event=>{
    const chart=event.target.closest('#distribution-chart');
    if(chart){
      const transform=chart.getScreenCTM();
      if(!transform)return;
      const pt=new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse());
      let closest=null,distance=16/transform.a;
      for(const dot of chart.querySelectorAll('[data-coordinate]')){
        const d=Math.hypot(pt.x-dot.cx.baseVal.value,pt.y-dot.cy.baseVal.value);
        if(d<=distance){distance=d;closest=dot;}
      }
      if(closest)selectPoint(closest.dataset.coordinate);
      return;
    }
    const btn=event.target.closest('[data-action]');if(!btn)return;
    const type=btn.dataset.action, route=getRoute();
    const obj=bySku.get(btn.dataset.sku), p=obj?.product || products.find(g=>g.id===btn.dataset.family), v=obj?.item;
    switch(type){
      case 'guide':guide();break;
      case 'toggle-para':{const box=btn.closest('.para-long');const pEl=box?.querySelector('p');if(pEl){const open=pEl.classList.toggle('clamped');btn.textContent=open?'展开全文 ▾':'收起 ▴';}break;}
      case 'feedback':openFeedback();break;
      case 'micro-info':{const m=microNotes[btn.dataset.key];if(m)show(m[0],`<p class="fulltext">${safe(m[1])}</p>`,null);break;}
      case 'toggle-diff':compareDiffOnly=!compareDiffOnly;render();break;
      case 'tools':if(route.page!=='tools')navigate({page:'tools'});break;
      case 'tip-next':tipOffset++;render();break;
      case 'open-care':navigate({page:'care'});break;
      case 'open-safefood':navigate({page:'safefood'});break;
      case 'sf-level':sfLevel=btn.dataset.v;render();break;
      case 'sf-cat':sfCat=btn.dataset.v;render();break;
      case 'daily-add':{
        const d=getTodayDaily(catProfile);
        d.waterMl+=Number(btn.dataset.w)||0;
        d.treatKcal+=Number(btn.dataset.k)||0;
        catProfile.setup=true;render();notify('已记入今日饮水/零食');break;
      }
      case 'daily-reset':
        catProfile.daily={date:todayIso(),waterMl:0,treatKcal:0};render();notify('已清零今日喝水与零食记录');break;
      case 'care-done':
        if(!catProfile.care)catProfile.care={};
        catProfile.care[btn.dataset.k]=todayIso();catProfile.setup=true;render();notify('已打卡，开始下一轮倒计时');break;
      case 'health-log':
        if(!Array.isArray(catProfile.healthLogs))catProfile.healthLogs=[];
        catProfile.healthLogs.push({date:todayIso(),type:btn.dataset.t});
        catProfile.setup=true;render();notify('已记入健康观察日记');break;
      case 'health-del':{
        const idx=Number(btn.dataset.idx);
        if(Number.isInteger(idx)&&idx>=0)catProfile.healthLogs.splice(idx,1);
        render();break;
      }
      case 'open-quiz':navigate({page:'quiz'});break;
      case 'open-calc':navigate({page:'calc'});break;
      case 'open-transition':calcState.transGrams='';navigate({page:'transition'});break;
      case 'trans-mode':calcState.transMode=btn.dataset.v;render();break;
      case 'trans-meals':calcState.transMeals=btn.dataset.v;render();break;
      case 'open-bcs-page':navigate({page:'bcs'});break;
      case 'open-bcs':openBcsModal(()=>render());break;
      case 'bcs-page-num':quizState.bcs=Number(btn.dataset.v);render();break;
      case 'calc-neutered':quizState.neutered=btn.dataset.v==='true';render();break;
      case 'calc-kcal':calcState.kcal=btn.dataset.v;render();break;
      case 'calc-wet-preset':calcState.wetGrams=btn.dataset.v;render();break;
      case 'quick-compare':
        if(bySku.has(btn.dataset.a)&&bySku.has(btn.dataset.b)){
          picked=[btn.dataset.a,btn.dataset.b];
          navigate({page:'compare',a:picked[0],b:picked[1],tab:0});
        }
        break;
      case 'quiz-bcs':quizState.bcs=Number(btn.dataset.v);render();break;
      case 'quiz-toggle-core':quizState.coreOnly=!quizState.coreOnly;quizLimit=5;render();break;
      case 'quiz-more':quizLimit+=10;render();break;
      case 'quiz-opt':{
        const g=btn.dataset.group, val=btn.dataset.value;
        if(g==='focus'){
          if(quizState.focus.includes(val)){if(quizState.focus.length>1)quizState.focus=quizState.focus.filter(x=>x!==val);}
          else quizState.focus=[...quizState.focus.slice(-1),val];
        }else if(g==='neutered'){
          quizState.neutered=val==='true';
        }else quizState[g]=val;
        render();break;
      }
      case 'quiz-run':catProfile.setup=true;quizLimit=5;quizState.done=true;render();window.scrollTo(0,0);break;
      case 'quiz-edit':quizState.done=false;render();window.scrollTo(0,0);break;
      case 'quiz-toggle-cat':quizEditCat=!quizEditCat;render();break;
      case 'open-cat-edit':openCatEditModal(false);break;
      case 'open-cat-poster':openCatPosterModal();break;
      case 'open-mbti':
        if(catProfile.mbti?.code){mbtiState.done=true;}else{mbtiState={idx:0,answers:[],done:false};}
        navigate({page:'mbti'});break;
      case 'mbti-ans':{
        const total=mobileCareData.catMbti.questions.length;
        mbtiState.answers[mbtiState.idx]=btn.dataset.v;
        if(mbtiState.idx<total-1){mbtiState.idx++;render();}
        else{
          catProfile.mbti=computeMbtiResult(mbtiState.answers);
          mbtiState.done=true;render();window.scrollTo(0,0);notify('已生成猫咪 MBTI 性格报告');
        }
        break;
      }
      case 'mbti-prev':if(mbtiState.idx>0){mbtiState.idx--;render();}break;
      case 'mbti-restart':mbtiState={idx:0,answers:[],done:false};render();window.scrollTo(0,0);break;
      case 'mbti-show-saved':if(catProfile.mbti?.code){mbtiState.done=true;render();window.scrollTo(0,0);}break;
      case 'open-mbti-poster':openMbtiPosterModal();break;
      case 'add-cat':openCatEditModal(true);break;
      case 'switch-cat':switchActiveCat(btn.dataset.id);render();break;
      case 'start-trans':
        catProfile.setup=true;
        catProfile.trans={active:true, mode:btn.dataset.mode==='10'?'10':'7', meals:Number(btn.dataset.meals)||2, totalG:Number(btn.dataset.total)||55, step:0, softHold:false, startDate:todayIso()};
        render();notify('换粮打卡已置顶到首页');break;
      case 'stop-trans':
        catProfile.trans=null;render();notify('已结束本次换粮打卡');break;
      case 'trans-stool':
        if(catProfile.trans?.active){
          const steps=transSteps(catProfile.trans.mode);
          if(btn.dataset.v==='soft'){
            catProfile.trans.softHold=true;render();notify('已记录偏软：建议维持当前比例稳住 2 天');
          }else{
            catProfile.trans.softHold=false;
            if((catProfile.trans.step||0)>=steps.length-1){
              catProfile.trans=null;render();notify('恭喜完成全部换粮过渡！');
            }else{
              catProfile.trans.step=(catProfile.trans.step||0)+1;render();notify('便便成型，已推进到下一阶段');
            }
          }
        }
        break;
      case 'open-weight-modal':openWeightModal();break;
      case 'open-bag-modal':openBagModal();break;
      case 'set-eating':
        if(v&&p){
          catProfile.foodSku=v.id;catProfile.foodName=p.brand+' · '+p.title;catProfile.setup=true;
          if(known(v.price))calcState.pricePerJin=String(v.price);
          render();notify('已设为我家猫在吃，回到首页可记开袋倒计时');
        }
        break;
      case 'quiz-apply-list':{
        const next=blankFilters(), bounds=budgetBounds(quizState), tier=ageByKey[quizState.age]||ageByKey.adult;
        if(bounds.min!==null)next.priceMin=String(bounds.min);
        if(bounds.max!==null)next.priceMax=String(bounds.max);
        if(tier.stage==='幼猫')next.stage='幼猫';
        if(quizState.focus.includes('phosphorus'))next.metrics.phosphorus={mode:'bounded',low:'',high:'1.3'};
        navigate({page:'list'},false,()=>{filters=next;scope=quizState.coreOnly?'core':'all';resetResultWindow();});
        break;
      }
      case 'retry':if(publicLoader){publicLoader.retry();render();}else fetchDetails();break;
      case 'jump-related':id('associated-products').focus();id('associated-products').scrollIntoView({block:'start'});break;
      case 'profile-note': {
        const e=(route.kind==='brand'?brandById:factoryById).get(route.id);
        const [label,body]=e.fields[Number(btn.dataset.index)];
        show(label,`<p class="sheet-caption">${safe(e.name)}</p><p class="fulltext">${safe(body)}</p>`,null);break;
      }
      case 'more':limit+=12;id('results').innerHTML=results();break;
      case 'more-related':entityLimit+=12;render();break;
      case 'origin':
        filters.origin=filters.origin===btn.dataset.value?'':btn.dataset.value;
        resetResultWindow();render();break;
      case 'quick-scene':{
        const s=btn.dataset.scene;
        if(s==='kitten')filters.stage=filters.stage==='幼猫'?'':'幼猫';
        else if(s==='budget25'){const on=filters.priceMax==='25'&&!filters.priceMin;filters.priceMin='';filters.priceMax=on?'':'25';}
        else if(s==='bake')filters.process=filters.process==='烘焙'?'':'烘焙';
        else if(s==='own')filters.production=filters.production==='自有'?'':'自有';
        resetResultWindow();render();break;
      }
      case 'scope':scope=btn.dataset.mode;resetResultWindow();render();break;
      case 'filter':filterSheet();break;
      case 'clear-filter':{
        const key=btn.dataset.key;
        if(key.startsWith('metric-'))delete filters.metrics[key.slice(7)];
        else if(Object.hasOwn(rangeLabels,key)){filters[key+'Min']='';filters[key+'Max']='';}
        else filters[key]='';
        resetResultWindow();render();break;
      }
      case 'map':navigate({page:'map'});break;
      case 'map-mode':navigate({...route,mode:btn.dataset.mode,point:''},true);break;
      case 'map-zoom':navigate({...route,zoom:route.zoom==='100'?'all':'100',point:''},true);break;
      case 'map-scope':navigate({...route,scope:btn.dataset.scope,point:''},true);break;
      case 'intel':if(route.page!=='intel')navigate({page:'intel',kind:'brand'},false,()=>{directoryQuery=''});break;
      case 'home':if(route.page!=='home')navigate({page:'home'});break;
      case 'catalog':if(route.page!=='list')navigate({page:'list'});break;
      case 'brands':navigate({page:'brands'},false,()=>{directoryQuery=''});break;
      case 'dir-region':navigate({...route,region:btn.dataset.region},true);break;
      case 'dir-kind':navigate({...route,kind:btn.dataset.mode},true,()=>{directoryQuery=''});break;
      case 'entity':navigate({page:'entity',kind:btn.dataset.kind,id:btn.dataset.id,...(btn.dataset.section==='news'?{tab:2}:{tab:0})},false,()=>{entityLimit=12;});break;
      case 'open-related':navigate({page:'detail',sku:v.id});break;
      case 'brand-products':navigate({page:'list'},false,()=>{filters={...filters,search:'',brand:btn.dataset.id};resetResultWindow();});break;
      case 'open-product': if(v)navigate({page:'detail',sku:v.id});else openOptions(p,matches(p),'detail');break;
      case 'variants': openOptions(p,p.items,'detail',v.id);break;
      case 'all-options': openOptions(p,matches(p),'detail');break;
      case 'pick': if(v)toggle(v);else openOptions(p,matches(p),'pick');break;
      case 'document': {
        const key=btn.dataset.field;
        show(docTitles[key],`<p class="sheet-caption">${safe(name(p)+' · '+variant(v))}</p><p class="fulltext">${safe(readable(v[key]))}</p>`,null);break;
      }
      case 'detail-calc':
        if(v&&known(v.price))calcState.pricePerJin=String(v.price);
        saveView();navigate({page:'calc'});break;
      case 'copy-compare':{
        copyTextWithFeedback(btn, location.href, '✓ 已复制链接', '已复制对比链接，可直接发给粉丝', '复制下方对比链接发给粉丝：');
        break;
      }
      case 'copy-live-ask':{
        copyTextWithFeedback(btn, buildLiveAskText(btn.dataset.ctx||'compare'), '✓ 已复制话术', '已复制提问短句，去直播间公屏粘贴即可', '复制下方短句发到直播间公屏：');
        break;
      }
      case 'compare': if(route.page!=='compare')navigate({page:'compare',...(picked.length===2?{a:picked[0],b:picked[1]}:{})});break;
      case 'clear-comparison':
        if(route.page==='compare')navigate({page:'list'},true,()=>{picked=[];});
        else {picked=[];render();}
        notify('已清空对比');break;
      case 'tray': tray();break;
      case 'tab': navigate({...route,tab:Number(btn.dataset.index)},true);break;
      case 'choose-next':
      case 'find': navigate({page:'list'});break;
      case 'back': back();break;
      case 'reset': filters=blankFilters();resetResultWindow();render();break;
    }
  });
  app.addEventListener('submit',event=>{
    if(event.target.id==='home-search-form'){
      event.preventDefault();
      const val=(id('home-search-input')?.value||'').trim();
      navigate({page:'list'},false,()=>{filters={...filters,search:val};resetResultWindow();});
    }
  });
  window.addEventListener('popstate',event=>{closeSheet();restore(event.state?.view);render();window.scrollTo(0,event.state?.view?.y||0);});
  render();
})();

