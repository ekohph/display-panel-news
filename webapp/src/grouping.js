// Canonical labels collapse aliases into one navigation node. Membership means
// a term is mentioned in the briefing, not a verified commercial relationship.
const tech = [
  ['잉크젯 프린팅','잉크젯|inkjet|\\bIJP\\b','장비/패터닝·가공','공정/패터닝'],
  ['FMM','\\bFMM\\b','장비/패터닝·가공','공정/패터닝'],
  ['노광','노광|리소그래피|lithography','장비/패터닝·가공','공정/패터닝'],
  ['식각','식각|etching','장비/패터닝·가공','공정/패터닝'],
  ['레이저 가공','레이저|\\blaser\\b','장비/패터닝·가공','공정/열·레이저 처리'],
  ['증착','증착|evaporation','장비/증착·성막','공정/성막'],
  ['스퍼터링','스퍼터|sputter','장비/증착·성막','공정/성막'],
  ['CVD','\\bCVD\\b','장비/증착·성막','공정/성막'],
  ['ALD','\\bALD\\b','장비/증착·성막','공정/성막'],
  ['봉지','봉지|encapsulation|\\bTFE\\b','장비/조립·봉지','공정/봉지·접합','재료/전극·절연·봉지 소재'],
  ['본딩·접합','본딩|접합|bonding|라미네','장비/조립·봉지','공정/봉지·접합'],
  ['결함 검사','결함|검사|검출|VerdictAD','장비/검사·측정'],
  ['설비 투자','장비 반입|장비 투자|생산설비|설비 역량|CAPEX','장비/설비·투자'],
  ['어닐링','어닐링|annealing|\\bELA\\b','공정/열·레이저 처리'],
  ['TGV','\\bTGV\\b','공정/패터닝'],
  ['TADF','TADF','재료/발광 소재·방식'],
  ['MR-TADF','MR-TADF|multi-resonance','재료/발광 소재·방식'],
  ['인광','인광|phosphorescen','재료/발광 소재·방식'],
  ['형광','형광|fluorescen','재료/발광 소재·방식'],
  ['Hyperfluorescence','Hyperfluorescence|하이퍼형광','재료/발광 소재·방식'],
  ['Quantum Dot','Quantum Dot|양자점|퀀텀닷|QD-OLED','재료/소재 계열'],
  ['Perovskite','Perovskite|페로브스카이트','재료/소재 계열'],
  ['Oxide','산화물|\\boxide\\b|IGZO|IGO 채널','재료/소재 계열'],
  ['도펀트','도펀트|dopant','재료/OLED 기능성 소재'],
  ['OLED 소재','OLED 소재|발광 소재|소재 특허','재료/OLED 기능성 소재'],
  ['Black PDL','Black PDL|블랙 PDL','재료/OLED 기능성 소재'],
  ['절연막','절연막|dielectric','재료/전극·절연·봉지 소재'],
  ['전극','전극|electrode','재료/전극·절연·봉지 소재'],
  ['Tandem OLED','탠덤|tandem','OLED/소자 구조'],
  ['RGBB OLED','RGBB','OLED/소자 구조','구동/구동 방식'],
  ['WOLED','WOLED|백색 OLED|white.*electroluminescence','OLED/색 구현'],
  ['QD-OLED','QD-OLED','OLED/색 구현'],
  ['폴더블','폴더블|foldable','OLED/형태'],
  ['롤러블','롤러블|rollable','OLED/형태'],
  ['플렉시블','플렉시블|flexible|유연','OLED/형태'],
  ['투명 디스플레이','투명','OLED/형태'],
  ['초박형','초박형','OLED/형태'],
  ['효율·EQE','효율|\\bEQE\\b','OLED/성능·열화'],
  ['수명','수명|번인|LT80|LT50','OLED/성능·열화'],
  ['휘도','휘도|밝기','OLED/성능·열화'],
  ['LTPO','\\bLTPO\\b','BP/TFT 기술'],
  ['LTPS','\\bLTPS\\b','BP/TFT 기술'],
  ['IGZO TFT','IGZO','BP/TFT 기술'],
  ['Oxide TFT','산화물.*(?:TFT|트랜지스터)|IGO 채널|oxide semiconductor','BP/TFT 기술'],
  ['강유전체 TFT','강유전체|ferroelectric','BP/소자 구조'],
  ['문턱전압','문턱전압','BP/전기적 특성'],
  ['유연 기판','유연 TFT|PI 기판','BP/기판'],
  ['DDIC','\\bDDIC\\b|\\bDDI\\b','구동/회로·IC'],
  ['논리 회로','인버터|논리','구동/회로·IC'],
  ['보상','보상|compensation','구동/보상'],
  ['선택 구동','선택 구동|서브픽셀 전환','구동/구동 방식'],
  ['고주사율','주사율|\\d[,.\\d]*\\s*Hz','구동/동작·화질','OLED/성능·열화'],
  ['저전력 구동','저전력|플리커','구동/동작·화질'],
  ['MicroLED','MicroLED|Micro-LED','기타·미분류/표시 기술'],
  ['MiniLED','MiniLED|Mini-LED','기타·미분류/표시 기술'],
  ['LCD','\\bLCD\\b','기타·미분류/표시 기술'],
  ['터치','터치|touch','센서/터치·입력'],
  ['정전용량 터치','정전용량|capacitive','센서/터치·입력'],
  ['펜·스타일러스','스타일러스|stylus|펜 입력','센서/터치·입력'],
  ['광·이미지 센서','광센서|이미지 센서|photodetector|image sensor','센서/광·이미지 센서'],
  ['조도 센서','조도 센서|ambient light sensor','센서/광·이미지 센서'],
  ['NIR 센서','NIR 센서','센서/광·이미지 센서'],
  ['지문 센서','지문|fingerprint','센서/생체인식'],
  ['생체인식','생체인식|biometric','센서/생체인식'],
  ['압력 센서','압력 센서|pressure sensor','센서/압력·근접 센서'],
  ['근접 센서','근접 센서|proximity sensor','센서/압력·근접 센서'],
  ['유리 패키징','유리기판|glass packaging','기타·미분류/패키징'],
];
const company = [
  ['TCL CSOT','\\bTCL\\b|\\bCSOT\\b|차이나스타|화싱'],
  ['BOE','\\bBOE\\b|징둥팡'],
  ['삼성디스플레이','삼성디스플레이|삼성D|Samsung Display|삼성 OLED'],
  ['LG디스플레이','LG디스플레이|LGD|LG Display'],
  ['삼성전자','삼성전자|Samsung Electronics'],
  ['LG전자','LG전자|LG Electronics'],
  ['Mercedes-Benz','Mercedes-Benz|메르세데스'],
  ['Li Auto','Li Auto|리오토'],
  ['Kyulux','Kyulux|큐럭스'],
  ['덕산네오룩스','덕산네오룩스|DS Neolux'],
  ['LG화학','LG화학|LG Chem'],
  ['지린OLED','지린OLED|Jilin OLED'],
  ['Garmin','Garmin|가민'],
  ['Waveshare','Waveshare'],
  ['Lenovo','Lenovo|레노버'],
  ['Lens Technology','Lens Technology|렌즈테크놀로지'],
  ['HKC','\\bHKC\\b'],
  ['태성','태성'],
  ['선익시스템','선익시스템|Sunic'],
  ['Apple','Apple|애플'],
  ['AOC','\\bAOC\\b'],['ASUS','\\bASUS\\b'],['MSI','\\bMSI\\b'],
  ['TitanArmy','TitanArmy'],['ViewSonic','ViewSonic'],['ANTGAMER','ANTGAMER'],
  ['Counterpoint','Counterpoint'],['TrendForce','TrendForce'],
];

export function entitiesFor(article,mode,{category='',group=''}={}) {
  const text=article.title+' '+article.text;
  if(mode==='company')return company.filter(([,re])=>new RegExp(re,'i').test(text)).map(([title])=>({id:'company:'+title,title,tags:article.tags}));
  return tech.filter(([,re,...paths])=>new RegExp(re,'i').test(text)&&(!category||paths.some(p=>{const [cat,g]=p.split('/');return cat===category&&(!group||g===group)})))
    .map(([title,,...paths])=>({id:'technology:'+title,title,tags:paths.map(p=>{const [cat,group]=p.split('/');return {cat,group}})}));
}

export function groupArticles(articles,mode,filters={}) {
  const buckets=new Map();
  for(const article of articles) {
    let entities=entitiesFor(article,mode,filters);
    if(!entities.length)entities=[{id:mode+':unclassified',title:mode==='company'?'기업 미분류':'기술 키워드 미분류',tags:[]}];
    for(const entity of entities){
      if(!buckets.has(entity.id))buckets.set(entity.id,{...entity,articles:[],articleIds:new Set()});
      const bucket=buckets.get(entity.id);
      if(!bucket.articleIds.has(article.id)){bucket.articleIds.add(article.id);bucket.articles.push(article)}
    }
  }
  const nodes=[...buckets.values()].map(b=>({...b,count:b.articleIds.size,articles:b.articles.sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title))})).sort((a,b)=>b.count-a.count||a.title.localeCompare(b.title));
  const edges=[];
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
    const a=nodes[i],b=nodes[j];if(a.id.endsWith(':unclassified')||b.id.endsWith(':unclassified'))continue;
    const shared=[...a.articleIds].filter(id=>b.articleIds.has(id));
    if(shared.length)edges.push({a:a.id,b:b.id,count:shared.length,articleIds:shared,score:shared.length/(a.count+b.count-shared.length)});
  }
  return {nodes,edges};
}
