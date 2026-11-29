import {entitiesFor} from '../src/grouping.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const appRoot = fileURLToPath(new URL('../', import.meta.url));
const config = JSON.parse(fs.readFileSync(path.join(appRoot, 'atlas.config.json'), 'utf8'));
export function buildAtlas({source = path.resolve(appRoot, config.sourceDirectory), month = config.month} = {}) {
if(month !== 'all' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('month must be YYYY-MM or all');
const files = fs.readdirSync(source, {recursive:true, withFileTypes:true})
 .filter(e=>e.isFile() && /^\d{4}-\d{2}-\d{2}\.md$/.test(e.name) && (month==='all'||e.name.startsWith(month+'-')))
 .map(e=>path.relative(source,path.join(e.parentPath,e.name))).sort();
const taxonomy = {
 '장비': {'증착·성막':'증착원|증착기|evaporat|sputter|CVD|ALD','패터닝·가공':'잉크젯|inkjet|IJP|노광|식각|레이저','조립·봉지':'본딩|라미네|봉지 장비','검사·측정':'검사|검출|결함|VerdictAD','설비·투자':'장비 투자|장비 반입|생산설비|설비 역량|CAPEX'},
 '공정': {'성막':'증착|스퍼터|CVD|ALD|용액 공정','패터닝':'잉크젯|inkjet|IJP|FMM|식각|노광|TGV','열·레이저 처리':'어닐링|annealing|ELA|LLO','봉지·접합':'봉지|접합|본딩|TFE'},
 '재료': {'발광 소재·방식':'TADF|인광|형광|Hyperfluorescence|발광체','소재 계열':'양자점|Quantum Dot|페로브스카이트|Perovskite|산화물|IGZO|IGO 채널|소재 특허','OLED 기능성 소재':'도펀트|dopant|host|HTL|ETL|OLED 소재|PDL','전극·절연·봉지 소재':'전극|절연막|봉지재|배리어'},
 '표시·발광 기술': {'OLED':'OLED|AMOLED|WOLED|유기발광','MicroLED':'MicroLED|Micro-LED','MiniLED·LCD':'MiniLED|Mini-LED|LCD|IPS','소자 구조':'탠덤|tandem|RGBB','색 구현':'WOLED|QD-OLED|백색 OLED|색변환','형태':'폴더블|롤러블|플렉시블|투명|초박형|foldable','성능·열화':'EQE|수명|휘도|효율|번인|색순도'},
 '광학': {'광추출·효율':'광추출|outcoupling|마이크로렌즈','편광·반사':'편광|polarizer|반사율|반사 방지','색변환·필터':'색변환|컬러필터|color conversion|color filter','홀로그래피·투사':'HOE|홀로그래픽|홀로그래피|프로젝터|holograph'},
 '패키징·모듈': {'유리기판·TGV':'유리기판|glass packaging|TGV|glass substrate','봉지·배리어':'봉지|encapsulation|TFE|배리어','접합·모듈 통합':'접합|본딩|라미네|모듈|bonding'},
 'BP': {'TFT 기술':'LTPO|LTPS|IGZO|TFT|백플레인','소자 구조':'MFMIS|게이트|강유전체','전기적 특성':'문턱전압|이동도|누설|메모리 윈도|소자 전도도','기판':'PI 기판|실리콘 기판|CMOS|유연 TFT'},
 '구동': {'회로·IC':'DDIC|TCON|화소 회로|인버터|논리 회로','보상':'보상|compensation','구동 방식':'선택 구동|전류 구동|전압 구동|PWM|PAM|서브픽셀 전환','동작·화질':'주사율|Hz|플리커|저전력|Mura'},
 '센서': {'터치·입력':'터치|touch|스타일러스|stylus|펜 입력','광·이미지 센서':'광센서|이미지 센서|조도 센서|NIR 센서|photodetector|image sensor|ambient light sensor','생체인식':'지문|생체인식|fingerprint|biometric','압력·근접 센서':'압력 센서|근접 센서|pressure sensor|proximity sensor'}
};
const articles=[];
for(const file of files) {
 const date=path.basename(file,'.md');
 const raw=fs.readFileSync(path.join(source,file),'utf8').replace(/\r/g,'');
 const headings=[...raw.matchAll(/^(##|###) (.+)$/gm)];
 for(let i=0;i<headings.length;i++) {
  const h=headings[i]; const body=raw.slice(h.index+h[0].length,headings[i+1]?.index??raw.length).split('\n---')[0].split('\n카테고리:')[0].trim();
  if(h[1]==='##' && (headings[i+1]?.[1]==='###'||/핵심 요약|논문 해석/.test(h[2])))continue;
  const originalLinks=[...body.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>\])]+)/g)].map(m=>{
    const url=(m[2]||m[3]).replace(/[.,;]+$/,'');
    return {label:m[1]||new URL(url).hostname,url};
  }).filter((link,index,links)=>links.findIndex(other=>other.url===link.url)===index);
  if(!originalLinks.length)continue;
  const links=originalLinks.filter(link=>{
    const url=new URL(link.url);
    return !(/^(www\.)?github\.com$/i.test(url.hostname)&&/^\/ekohph(?:\/|$)/i.test(decodeURIComponent(url.pathname)));
  });
  const text=body.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\*\*|`/g,'').replace(/^\s*- /gm,'').replace(/^.*(?:원문:|출처:|교차 확인:|보조 자료:).*$/gm,'').replace(/\n{3,}/g,'\n\n').trim();
  let title=h[2];
  if(date==='2026-11-22' && title==='패널 가격')title='TrendForce: 11월 하반기 LCD 패널 가격 보합';
  if(date==='2026-11-22' && title==='기술 논문 / 연구 동향')title='백색 OLED: 청색 형광·황색 인광의 효율 연구';
  const search=title+' '+text; const tags=[];
  const match=(re,s)=>new RegExp(re.split('|').map(term=>/^[A-Za-z-]+$/.test(term)?'(?<![A-Za-z])'+term+'(?![A-Za-z])':term).join('|'),'i').test(s);
  for(const [cat,groups] of Object.entries(taxonomy))for(const [group,re] of Object.entries(groups)) {
    // Generic efficiency/lifetime terms alone do not establish display technology.
    if(cat==='표시·발광 기술'&&!/OLED|AMOLED|Micro.?LED|Mini.?LED|LCD|IPS|디스플레이|발광/i.test(search))continue;
    if(match(re,search))tags.push({cat,group});
  }
  tags.sort((a,b)=>Number(match(taxonomy[b.cat][b.group],title))-Number(match(taxonomy[a.cat][a.group],title)));
  const id=date+'-'+createHash('sha256').update(title+'\n'+originalLinks[0].url).digest('hex').slice(0,12);
  const article={id,date,title,text,links,tags,sourceLabels:originalLinks.map(l=>l.label),sourceFile:file.split(path.sep).join('/'),contentHash:createHash('sha256').update(body).digest('hex')};
  article.organizations=entitiesFor(article,'company').map(({id,title,kind,evidence})=>({id,title,kind,evidence}));
  articles.push(article);
 }
}
// TF-IDF word features; taxonomy overlap is explicit and inspectable, not an embedding.
const stop=new Set('이번 공개 기사 보도 회사 설명 확인 결과 의미 것으로 대한 이번에 기존 관련 통한 기준 경우 실제 특정 발표 패널 디스플레이'.split(' '));
const tokens=articles.map(a=>((a.title+' '+a.title+' '+a.text).toLowerCase().match(/[a-z0-9-]{2,}|[가-힣]{2,}/g)||[]).filter(t=>!stop.has(t)));
const df=new Map(); tokens.forEach(ts=>new Set(ts).forEach(t=>df.set(t,(df.get(t)||0)+1)));
const vectors=tokens.map(ts=>{const v=new Map();ts.forEach(t=>v.set(t,(v.get(t)||0)+1));let norm=0;for(const [t,c]of v){const w=(1+Math.log(c))*Math.log(1+articles.length/df.get(t));v.set(t,w);norm+=w*w;}for(const [t,w]of v)v.set(t,w/Math.sqrt(norm));return v;});
const edges=[];
for(let i=0;i<articles.length;i++)for(let j=i+1;j<articles.length;j++){
 let cosine=0;for(const [t,w]of vectors[i])cosine+=w*(vectors[j].get(t)||0);
 const a=new Set(articles[i].tags.map(t=>t.cat+' / '+t.group)), b=new Set(articles[j].tags.map(t=>t.cat+' / '+t.group));const shared=[...a].filter(t=>b.has(t));const union=new Set([...a,...b]).size;
 const score=.65*cosine+.35*(union?shared.length/union:0);
 if(score>.12)edges.push({a:articles[i].id,b:articles[j].id,score,shared});
}
const kept=new Set();for(const a of articles)edges.filter(e=>e.a===a.id||e.b===a.id).sort((a,b)=>b.score-a.score).slice(0,3).forEach(e=>kept.add(e));
return {month,files:files.map(f=>f.split(path.sep).join('/')),taxonomy:Object.fromEntries(Object.entries(taxonomy).map(([k,v])=>[k,Object.keys(v)])),articles,edges:[...kept]};
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 const result=buildAtlas();
 if(!result.files.length)throw new Error('No summary files match atlas.config.json');
 const out=path.join(appRoot,'src/generated');fs.mkdirSync(out,{recursive:true});
 const target=path.join(out,'atlas.json');fs.writeFileSync(target+'.tmp',JSON.stringify(result));fs.renameSync(target+'.tmp',target);
 console.log(`Indexed ${result.files.length} summaries, ${result.articles.length} articles, ${result.edges.length} edges (${result.month}).`);
}
