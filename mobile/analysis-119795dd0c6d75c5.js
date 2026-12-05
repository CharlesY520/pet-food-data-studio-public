/* Shared by the phone comparison and distribution views. */
const phoneAnalysis = (() => {
  const chartModes = {
    nutrition: {label:'蛋白 × 脂肪',x:'protein',y:'fat'},
    priceProtein: {label:'价格 × 蛋白',x:'price',y:'protein'},
    priceFat: {label:'价格 × 脂肪',x:'price',y:'fat'}
  };
  function distribution(entries, mode, zoom) {
    const {x,y}=chartModes[mode];
    const groups=new Map(),xs=[],ys=[];
    let missing=0,outside=0;
    for(const item of entries){
      const a=item[x],b=item[y];
      if(!Number.isFinite(a)||!Number.isFinite(b)){missing++;continue;}
      if(x==='price'&&zoom==='100'&&a>100){outside++;continue;}
      const key=a+','+b;
      if(!groups.has(key))groups.set(key,{key,x:a,y:b,items:[]});
      groups.get(key).items.push(item);
      xs.push(a);ys.push(b);
    }
    function axis(key,values){
      const metric=PetFoodScatter.metrics[key==='price'?'pricePerJin':key];
      return {...metric,...PetFoodScatter.domain(values,values.length?Math.min(...values):metric.default,metric)};
    }
    return {points:[...groups.values()].sort((a,b)=>a.x-b.x||a.y-b.y),missing,outside,count:xs.length,x:axis(x,xs),y:axis(y,ys)};
  }
  // Parse guaranteed analysis lines into aligned rows while preserving basis & source qualifiers.
  function guaranteedRows(raw) {
    const rows=new Map();
    function append(label,value){rows.set(label,[...(rows.get(label)||[]),value]);}
    const rawLines=[];
    for(const line of String(raw||'').split('\n')){
      const t=line.trim();
      if(!t)continue;
      if(/^[^。]+。\s*[^。]+$/.test(t) && /(?:主食|冻干|干粮)/.test(t)) rawLines.push(...t.split(/。+/).map(s=>s.trim()).filter(Boolean));
      else rawLines.push(t);
    }
    const labelAlias={'粗蛋白质':'粗蛋白','牛磺酸含量':'牛磺酸','水分含量':'水分','粗灰分含量':'粗灰分','粗纤维含量':'粗纤维'};
    for(let line of rawLines){
      let note='';
      if(/^(?:页面保证值表标注|标注基准)[：:]\s*/.test(line)){append('其他标示',line);continue;}
      const dmPrefix=line.match(/^(?:除水分外[,，]?\s*(?:其余项目)?以干物质计|以干物质计|干物质基础?)[：:]\s*(.+)$/);
      if(dmPrefix){line=dmPrefix[1].trim();note='（干物质）';}
      const srcPrefix=line.match(/^(?:页面承诺值|参数信息页|主食猫粮|主食冻干|系列共享展示[^：:]*)[：:]\s*(.+)$/);
      if(srcPrefix){
        const tag=/主食冻干/.test(line)?'（主食冻干）':/系列共享/.test(line)?'（系列共享）':/页面承诺/.test(line)?'（页面承诺）':'';
        line=srcPrefix[1].trim();
        if(tag && !note.includes(tag))note+=tag;
      }
      const dmSuffix=line.match(/^(.+?)\s*[（(][^()（）]*(?:以干物质计|干物质基础?)[^()（）]*[）)]\s*$/);
      if(dmSuffix){line=dmSuffix[1].trim();if(!note.includes('干物质'))note='（干物质）'+note;}
      line=line.replace(/([%％])\/100g\b/gi,'$1');
      const m=line.match(/^([\p{L}\p{N}\s+αΩ−-]+?)(\([^)]*\))?\s*[:：]?\s*((?:>=|<=|≥|≤|>|<|≈|=)?\s*\d+(?:\.\d+)?\s*(?:%|％|mg\/kg|g\/kg|ppm|IU\/kg|kcal(?:\s*ME)?\/kg|kJ\/(?:100g|kg)))$/iu);
      if(!m){append('其他标示',line+(note?' '+note:''));continue;}
      let label=labelAlias[m[1].trim()]||m[1].trim(),qualifier=m[2]||'';
      if(/^(?:omega|Ω|欧米伽)[-\s]?[36](?:脂肪酸)?$/i.test(label))label='Omega-'+label.match(/[36]/)[0];
      if(label==='总磷'||label==='磷'){qualifier=(label==='总磷'?'（总磷）':'')+qualifier;label='磷';}
      const val=m[3].replace(/％/g,'%').replace(/^>=/,'≥').replace(/^<=/,'≤');
      const suffix=(qualifier?' '+qualifier:'')+(note?' '+note:'');
      if(qualifier==='(max)')append(label,'≤'+val+(note?' '+note:''));
      else if(qualifier==='(min)')append(label,'≥'+val+(note?' '+note:''));
      else append(label,val+suffix);
    }
    return rows;
  }
  return {chartModes,distribution,guaranteedRows};
})();
