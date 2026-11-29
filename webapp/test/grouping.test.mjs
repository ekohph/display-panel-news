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
 assert(grouped.nodes.some(n=>n.title==='기업 미분류'&&n.count===1));
 assert.deepEqual(groupArticles([],'technology'),{nodes:[],edges:[]});
 assert.equal(entitiesFor({...a,title:'Delayed fluorescence'},'technology').some(n=>n.title==='ALD'),false);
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
