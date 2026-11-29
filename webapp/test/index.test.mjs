import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {buildAtlas} from '../scripts/build-data.mjs';
import {filterArticles,layout} from '../src/graph.js';

test('all archive includes legacy bare URLs and every summary date',()=>{
 const data=buildAtlas({month:'all'});
 const dates=new Set(data.articles.map(a=>a.date));
 for(const file of data.files)assert(dates.has(path.basename(file,'.md')),`Missing summary: ${file}`);
 const early=data.articles.find(a=>a.date==='2026-05-24'&&a.title==='LGD');
 assert(early.links.some(l=>l.url.startsWith('https://it.chosun.com/')));
 assert.equal(new Set(data.articles.map(a=>a.id)).size,data.articles.length);
 for(const article of data.articles)for(const link of article.links)assert(!link.url.startsWith('https://github.com/ekohph'));
});

test('November archive includes headline-less sections and valid connections',()=>{
 const data=buildAtlas({month:'2026-11'});
 assert(data.files.length>0);
 assert(data.articles.length>0);
 assert(data.articles.some(a=>a.title.startsWith('TrendForce:')));
 assert(data.articles.some(a=>a.title.startsWith('백색 OLED:')));
 const ids=new Set(data.articles.map(a=>a.id));
 assert.equal(ids.size,data.articles.length);
 for(const e of data.edges){assert(ids.has(e.a)&&ids.has(e.b));assert(e.score>.12&&e.score<=1)}
 const tadf=data.articles.find(a=>a.title.startsWith('주황·적색 TADF'));
 assert(!tadf.tags.some(t=>t.group==='열·레이저 처리'),'Delayed must not match ELA');
 assert(tadf.tags.some(t=>t.group==='발광 소재·방식'));
});

test('reindex picks up additions, edits, deletions and month scope; IDs survive reordering',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'panel-atlas-test-'));
 const sub=path.join(dir,'11월');fs.mkdirSync(sub);
 const first=path.join(sub,'2026-11-01.md'),second=path.join(sub,'2026-11-02.md'),other=path.join(sub,'2026-12-01.md');
 const article=(title,text)=>`### ${title}\n\n- ${text}\n원문: [출처](https://example.com/${encodeURIComponent(title)})\n`;
 try{
  fs.writeFileSync(first,article('TADF 소재','OLED 형광 연구'));
  const initial=buildAtlas({source:dir,month:'2026-11'});assert.equal(initial.articles.length,1);
  fs.writeFileSync(second,article('LTPO 기술','TFT 구동 연구'));fs.writeFileSync(other,article('12월 기사','증착 장비'));
  let next=buildAtlas({source:dir,month:'2026-11'});assert.equal(next.articles.length,2);
  fs.writeFileSync(first,article('새 기사','장비 투자')+'\n'+article('TADF 소재','OLED 형광 수정 본문'));
  next=buildAtlas({source:dir,month:'2026-11'});
  const edited=next.articles.find(a=>a.title==='TADF 소재');assert.equal(edited.id,initial.articles[0].id);assert.match(edited.text,/수정/);
  assert.equal(buildAtlas({source:dir,month:'all'}).articles.length,4);
  fs.unlinkSync(second);assert.equal(buildAtlas({source:dir,month:'2026-11'}).articles.length,2);
  fs.unlinkSync(first);assert.equal(buildAtlas({source:dir,month:'2026-11'}).articles.length,0);
 } finally {
  for(const file of [first,second,other])if(fs.existsSync(file))fs.unlinkSync(file);
  fs.rmdirSync(sub);fs.rmdirSync(dir);
 }
});

test('month selection includes unions, all dates and no dates',()=>{
 const articles=[{date:'2026-10-01',title:'OLED',text:'',tags:[]},{date:'2026-11-25',title:'OLED',text:'',tags:[]},{date:'2026-09-01',title:'LCD',text:'',tags:[]}];
 assert.equal(filterArticles(articles).length,3);
 assert.equal(filterArticles(articles,{months:[]}).length,0);
 assert.equal(filterArticles(articles,{months:['2026-10','2026-11']}).length,2);
 assert.equal(filterArticles(articles,{months:['2026-09'],query:'OLED'}).length,0);
});

test('combined filters and singleton/empty graph remain usable',()=>{
 const data=buildAtlas({month:'2026-11'});
 const found=filterArticles(data.articles,{query:'TADF',date:'2026-11-15',category:'재료',group:'발광 소재·방식'});
 assert.equal(found.length,1);
 assert.equal(filterArticles(data.articles,{query:'unmatchablexyz'}).length,0);
 assert.deepEqual(layout([],[]),[]);
 const [node]=layout(found,[]);assert(Number.isFinite(node.x)&&Number.isFinite(node.y));
});
