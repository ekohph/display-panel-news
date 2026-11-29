import test from 'node:test';
import assert from 'node:assert/strict';
import {groupArticles,entitiesFor} from '../src/grouping.js';
import {filterArticles} from '../src/graph.js';
import {buildAtlas} from '../scripts/build-data.mjs';

test('aliases collapse into one node with unique article counts',()=>{
 const a={id:'a',title:'TCL CSOT 잉크젯 IJP',text:'TCL inkjet',tags:[],date:'2026-11-01'};
 const b={...a,id:'b',title:'CSOT IJP',date:'2026-11-02'};
 const companies=groupArticles([a,a,b],'company');
 assert.equal(companies.nodes.length,1);assert.equal(companies.nodes[0].title,'TCL CSOT');assert.equal(companies.nodes[0].count,2);
 assert.equal(companies.nodes[0].articles[0].id,'b');
 const technologies=groupArticles([a,b],'technology');
 assert.equal(technologies.nodes.length,1);assert.equal(technologies.nodes[0].title,'잉크젯 프린팅');assert.equal(technologies.nodes[0].count,2);
});

test('category/group scopes keywords; company mode keeps the same articles',()=>{
 const {articles}=buildAtlas({month:'2026-11'});
 const filters={category:'장비',group:'패터닝·가공'};
 const visible=filterArticles(articles,filters);
 const tech=groupArticles(visible,'technology',filters),companies=groupArticles(visible,'company',filters);
 assert(tech.nodes.some(n=>n.title==='잉크젯 프린팅'));
 assert(!tech.nodes.some(n=>n.title==='WOLED'));
 assert.equal(companies.nodes.filter(n=>n.title==='TCL CSOT').length,1);
 for(const grouped of [tech,companies]) {
   assert.equal(new Set(grouped.nodes.flatMap(n=>n.articles.map(a=>a.id))).size,visible.length);
   for(const node of grouped.nodes)assert.equal(node.count,new Set(node.articles.map(a=>a.id)).size);
 }
});

test('co-occurrence edges count shared articles and preserve unclassified articles',()=>{
 const a={id:'a',title:'BOE TCL CSOT',text:'',tags:[],date:'2026-11-01'};
 const b={...a,id:'b',title:'연구기관 발표'};
 const grouped=groupArticles([a,b],'company');
 assert.equal(grouped.edges.length,1);assert.equal(grouped.edges[0].count,1);assert.deepEqual(grouped.edges[0].articleIds,['a']);
 assert(grouped.nodes.some(n=>n.title==='조직 미분류'&&n.count===1));
 assert.deepEqual(groupArticles([],'technology'),{nodes:[],edges:[]});
 assert.equal(entitiesFor({...a,title:'Delayed fluorescence'},'technology').some(n=>n.title==='ALD'),false);
});

test('November organization coverage includes ASUS, patent owners and research organizations',()=>{
 const {articles}=buildAtlas({month:'2026-11'});
 const grouped=groupArticles(articles,'company');
 for(const name of ['ASUS','Universal Display Corporation','오사카대학교','JST','삼성벤처투자','시그마인텔','라이엇 게임즈','PGL'])assert(grouped.nodes.some(n=>n.title===name),name);
 const asus=grouped.nodes.find(n=>n.title==='ASUS');assert.equal(asus.count,2);
 const osaka=grouped.nodes.find(n=>n.title==='오사카대학교');assert.equal(osaka.kind,'대학');
 const edge=grouped.edges.find(e=>[e.a,e.b].includes(osaka.id)&&[e.a,e.b].includes('company:JST'));
 assert(edge?.articles.length);assert(edge.evidence.some(e=>(e.a+e.b).includes('오사카대')));
});

test('display, optics and packaging categories cover the missing November topics',()=>{
 const {articles,taxonomy}=buildAtlas({month:'2026-11'});
 for(const category of ['표시·발광 기술','광학','패키징·모듈'])assert(taxonomy[category]);
 assert(!taxonomy.OLED);
 const touch=articles.find(a=>a.title.includes('Waveshare'));
 assert(!touch.tags.some(t=>t.cat==='표시·발광 기술'&&t.group==='OLED'));
 assert(touch.tags.some(t=>t.cat==='표시·발광 기술'&&t.group==='MiniLED·LCD'));
 const mercedes=articles.find(a=>a.title.includes('Mercedes-Benz'));
 assert(mercedes.tags.some(t=>t.cat==='광학'&&t.group==='홀로그래피·투사'));
 const lens=articles.find(a=>a.title.includes('Lens Technology'));
 assert(lens.tags.some(t=>t.cat==='패키징·모듈'));
 assert(entitiesFor(lens,'technology',{category:'패키징·모듈',group:'유리기판·TGV'}).some(n=>n.title==='TGV'));
});

test('touch articles and their keywords are discoverable under sensors',()=>{
 const {articles,taxonomy}=buildAtlas({month:'2026-11'});
 assert(taxonomy['센서'].includes('터치·입력'));
 const filters={category:'센서',group:'터치·입력'};
 const visible=filterArticles(articles,filters);
 assert(visible.some(a=>a.title.includes('Waveshare')));
 const grouped=groupArticles(visible,'technology',filters);
 assert(grouped.nodes.some(n=>n.title==='터치'));
 assert(grouped.nodes.some(n=>n.title==='정전용량 터치'));
});
