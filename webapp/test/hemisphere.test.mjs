import test from 'node:test';
import assert from 'node:assert/strict';
import {sphereLayout,projectHemisphere,hemisphereLabels} from '../src/hemisphere.js';
import {groupArticles} from '../src/grouping.js';
import {buildAtlas} from '../scripts/build-data.mjs';

test('hemisphere keeps real keyword and organization dots separated at desktop and narrow sizes',()=>{
  const {articles}=buildAtlas({month:'all'});
  for(const mode of ['technology','company']){
    const group=groupArticles(articles,mode);
    const input=sphereLayout(group.nodes,group.edges);
    for(const [w,h] of [[1200,440],[760,340],[360,280]]){
      const nodes=projectHemisphere(input,w,h);
      assert.equal(nodes.length,input.length);
      assert.deepEqual(nodes,projectHemisphere(input,w,h));
      for(const n of nodes){
        assert(n.depth>=0&&n.depth<=1);
        assert(n.x-n.radius>=0&&n.x+n.radius<=w);
        assert(n.y-n.radius>=0&&n.y+n.radius<=h);
      }
      for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
        const a=nodes[i],b=nodes[j];
        assert(Math.hypot(a.x-b.x,a.y-b.y)>=a.radius+b.radius-.2,`${mode} ${w}: ${a.id} overlaps ${b.id}`);
      }
      const labels=hemisphereLabels(nodes,w,h);
      if(w>=760)assert(labels.size>0);
      for(const id of labels.keys())assert(nodes.find(n=>n.id===id).depth>=.5);
    }
  }
});

test('empty and single-node maps are centered and finite',()=>{
  assert.deepEqual(projectHemisphere([],800,400),[]);
  const [node]=projectHemisphere([{id:'only',x:500,y:410,count:1,title:'OLED'}],800,400);
  assert.equal(node.x,400);assert.equal(node.y,200);assert.equal(node.depth,1);
});

test('rotation changes projection and depth, resets exactly, and separates rotated dots',()=>{
  const {articles}=buildAtlas({month:'all'});
  const group=groupArticles(articles,'company');
  const input=sphereLayout(group.nodes,group.edges);
  const original=projectHemisphere(input,1000,440);
  for(const rotation of [{yaw:.8,pitch:.4},{yaw:Math.PI,pitch:0},{yaw:2,pitch:1.5}]){
    const rotated=projectHemisphere(input,1000,440,rotation);
    assert.notDeepEqual(rotated,original);
    assert.equal(rotated.length,original.length);
    for(let i=0;i<rotated.length;i++)for(let j=i+1;j<rotated.length;j++){
      const a=rotated[i],b=rotated[j];
      assert(Math.hypot(a.x-b.x,a.y-b.y)>=a.radius+b.radius-.2);
    }
  }
  assert.deepEqual(projectHemisphere(input,1000,440,{yaw:0,pitch:0}),original);
});

test('graph clusters remain on the whole unit sphere and shorten related distances',()=>{
  const g=groupArticles(buildAtlas({month:'all'}).articles,'technology');
  const points=sphereLayout(g.nodes,g.edges);
  for(const n of points)assert(Math.abs(Math.hypot(n.sx,n.sy,n.sz)-1)<1e-10);
  for(const k of ['sx','sy','sz']){
    assert(Math.min(...points.map(n=>n[k]))<-.8);
    assert(Math.max(...points.map(n=>n[k]))>.8);
    const positive=points.filter(n=>n[k]>0).length/points.length;
    assert(positive>.3&&positive<.7);
  }
  const cost=ps=>{
    const m=new Map(ps.map(n=>[n.id,n]));
    return g.edges.reduce((sum,e)=>{const a=m.get(e.a),b=m.get(e.b);return sum+e.score*Math.hypot(a.sx-b.sx,a.sy-b.sy,a.sz-b.sz)},0);
  };
  assert(cost(points)<cost(sphereLayout(g.nodes))*.95);
});
