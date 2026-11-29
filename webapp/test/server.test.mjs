import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createFrontendServer} from '../server.mjs';

test('Node serves the built frontend and forwards API status and JSON without HTML fallback',async()=>{
 const api=http.createServer((req,res)=>{res.writeHead(req.url.includes('missing')?404:200,{'Content-Type':'application/json'});res.end(JSON.stringify({path:req.url}))});
 await new Promise(resolve=>api.listen(0,'127.0.0.1',resolve));
 const server=createFrontendServer({apiOrigin:`http://127.0.0.1:${api.address().port}`});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try {
  const base=`http://127.0.0.1:${server.address().port}`;
  const page=await fetch(base+'/news-explorer/');assert.equal(page.status,200);assert.match(await page.text(),/News Explorer/);
  const response=await fetch(base+'/api/news-explorer/missing');assert.equal(response.status,404);assert.match(response.headers.get('content-type'),/json/);
  assert.equal((await response.json()).path,'/api/news-explorer/missing');
  api.closeAllConnections();await new Promise(resolve=>api.close(resolve));
  const failed=await fetch(base+'/api/news-explorer/atlas');assert.equal(failed.status,502);assert.match(failed.headers.get('content-type'),/json/);
  assert.equal((await fetch(base+'/news-explorer/missing.js')).status,404);
 } finally {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));if(api.listening)api.close()}
});
