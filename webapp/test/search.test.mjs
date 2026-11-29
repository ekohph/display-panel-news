import test from 'node:test';
import assert from 'node:assert/strict';
import {filterArticles} from '../src/graph.js';

test('mixed organization/technology search uses AND and bilingual aliases',()=>{
  const articles=[
    {id:'both',title:'징둥팡 신규 발표',text:'유리 기판',date:'2026-10-01',tags:[]},
    {id:'org',title:'BOE',text:'OLED',date:'2026-11-01',tags:[]},
    {id:'tech',title:'Glass packaging',text:'ASUS',date:'2026-10-01',tags:[]},
  ];
  for(const query of ['BOE glass','BOE, glass','BOE + glass',"'BOE', 'glass'",'징둥팡 유리']){
    assert.deepEqual(filterArticles(articles,{query}).map(a=>a.id),['both']);
  }
  assert.equal(filterArticles(articles,{query:'BOE glass',months:['2026-11']}).length,0);
  assert.equal(filterArticles(articles,{query:'BOE unknown'}).length,0);
  assert.equal(filterArticles(articles,{query:'  '}).length,3);
  assert.equal(filterArticles([{...articles[0],title:'LG디스플레이'}],{query:'"LG Display" glass'}).length,1);
});
