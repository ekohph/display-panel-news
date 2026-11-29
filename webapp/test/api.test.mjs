import test from 'node:test';
import assert from 'node:assert/strict';
import {readAtlasResponse} from '../src/api.js';

test('HTML fallback identifies missing API routing instead of exposing a JSON parse error',async()=>{
 await assert.rejects(readAtlasResponse(new Response('<!doctype html><html></html>',{headers:{'Content-Type':'text/html'}})),/API 대신 웹페이지/);
});
test('valid atlas JSON is accepted',async()=>{
 const data={month:'all',files:[],taxonomy:{},articles:[]};
 assert.deepEqual(await readAtlasResponse(Response.json(data)),data);
});
test('API failure and invalid JSON are reported clearly',async()=>{
 await assert.rejects(readAtlasResponse(new Response('',{status:503})),/준비 중/);
 await assert.rejects(readAtlasResponse(new Response('<html>',{headers:{'Content-Type':'application/json'}})),/JSON 응답/);
 await assert.rejects(readAtlasResponse(Response.json(null)),/데이터 형식/);
});
