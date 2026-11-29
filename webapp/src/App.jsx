import {useMemo,useRef,useState,useEffect,useLayoutEffect} from 'react';
import data from './generated/atlas.json';
import {colors,primary,layout,filterArticles} from './graph.js';

function Graph({nodes,edges,selected,onSelect,hidden,resetKey}) {
  const [zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
  const [motion,setMotion]=useState(()=>{
    let saved;try{saved=localStorage.getItem('panel-atlas-motion')}catch{}
    return saved?saved==='on':!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [progress,setProgress]=useState(motion?0:1);
  const [popupId,setPopupId]=useState(null),[position,setPosition]=useState({left:12,top:12});
  const mapRef=useRef(null),cardRef=useRef(null),trigger=useRef(null),closeRef=useRef(null);
  const frame=useRef(null);
  const settle=()=>{cancelAnimationFrame(frame.current);setProgress(1)};
  useEffect(()=>{
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    const onPreference=()=>{
      let saved;try{saved=localStorage.getItem('panel-atlas-motion')}catch{}
      if(!saved)setMotion(!preference.matches);
    };
    preference.addEventListener('change',onPreference);
    if(!motion)setProgress(1);
    else {
      setProgress(0);
      let start;
      const tick=now=>{
        start??=now;
        const next=Math.max(0,Math.min(1,(now-start-180)/1800));
        setProgress(next);
        if(next<1)frame.current=requestAnimationFrame(tick);
      };
      frame.current=requestAnimationFrame(tick);
    }
    return()=>{cancelAnimationFrame(frame.current);preference.removeEventListener('change',onPreference)};
  },[nodes,motion]);
  useEffect(()=>{setZoom(1);setPan({x:0,y:0});setPopupId(null)},[resetKey,nodes]);
  useEffect(()=>{setPopupId(null)},[hidden,nodes]);
  const svg=useRef(null),drag=useRef(null);
  // Animate the coordinates themselves so every edge stays attached to its dots.
  const animatedNodes=nodes.map(n=>{
    const seed=[...n.id].reduce((sum,char)=>sum+char.charCodeAt(0),0);
    const delay=(seed%7)*.018;
    const t=Math.max(0,Math.min(1,(progress-delay)/(1-delay)));
    const u=t-1,ease=1+2.1*u*u*u+1.1*u*u;
    const startX=500+(n.x-500)*.12,startY=410+(n.y-410)*.12;
    return {...n,x:startX+(n.x-startX)*ease,y:startY+(n.y-startY)*ease};
  });
  const byId=new Map(animatedNodes.map(n=>[n.id,n]));
  const popup=popupId===selected&&!hidden?byId.get(popupId):null;
  const dismiss=(restoreFocus=false)=>{setPopupId(null);if(restoreFocus)trigger.current?.focus()};
  const selectNode=(node,event)=>{settle();trigger.current=event.currentTarget;onSelect(node.id);setPopupId(node.id)};
  useLayoutEffect(()=>{
    if(!popup||!cardRef.current)return;
    const place=()=>{
      const matrix=svg.current.getScreenCTM();if(!matrix)return;
      const anchor=new DOMPoint(500*(1-zoom)+pan.x+popup.x*zoom,410*(1-zoom)+pan.y+popup.y*zoom).matrixTransform(matrix);
      const bounds=mapRef.current.getBoundingClientRect(),card=cardRef.current.getBoundingClientRect();
      let left=anchor.x-bounds.left+18;
      if(left+card.width>bounds.width-12)left=anchor.x-bounds.left-card.width-18;
      setPosition({left:Math.max(12,Math.min(left,bounds.width-card.width-12)),top:Math.max(12,Math.min(anchor.y-bounds.top-24,bounds.height-card.height-12))});
    };
    place();const observer=new ResizeObserver(place);observer.observe(mapRef.current);observer.observe(cardRef.current);
    return()=>observer.disconnect();
  },[popupId,selected,hidden,zoom,pan,progress,nodes]);
  useEffect(()=>{
    if(!popupId)return;
    closeRef.current?.focus({preventScroll:true});
    const outside=e=>{if(!cardRef.current?.contains(e.target)&&!e.target.closest('.node'))setPopupId(null)};
    const escape=e=>{if(e.key==='Escape'){setPopupId(null);trigger.current?.focus()}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};
  },[popupId]);
  const neighbors=new Set(edges.filter(e=>e.a===selected||e.b===selected).flatMap(e=>[e.a,e.b]));
  const scale=f=>setZoom(z=>Math.max(.5,Math.min(3,z*f)));
  useEffect(()=>{
    const el=svg.current;
    const wheel=e=>{e.preventDefault();scale(e.deltaY>0?.9:1.1)};
    el.addEventListener('wheel',wheel,{passive:false});
    return()=>el.removeEventListener('wheel',wheel);
  },[]);
  return <div id="map" ref={mapRef} hidden={hidden} data-layout-progress={progress.toFixed(3)} data-reduced-motion={window.matchMedia('(prefers-reduced-motion: reduce)').matches} onPointerDownCapture={settle} onFocusCapture={settle}>
    <svg ref={svg} id="graph" viewBox="0 0 1000 820" role="group" aria-label="기술 관련 뉴스 연결 지도"
      onPointerDown={e=>{if(e.target.closest('.node'))return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());drag.current={...p.toJSON(),px:pan.x,py:pan.y};e.currentTarget.setPointerCapture(e.pointerId)}}
      onPointerMove={e=>{if(!drag.current)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());setPan({x:drag.current.px+p.x-drag.current.x,y:drag.current.py+p.y-drag.current.y})}}
      onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>
      <g transform={`translate(${500*(1-zoom)+pan.x},${410*(1-zoom)+pan.y}) scale(${zoom})`}>
        {edges.map(e=><line key={e.a+e.b} className={`edge ${e.a===selected||e.b===selected?'highlight':''}`} x1={byId.get(e.a).x} y1={byId.get(e.a).y} x2={byId.get(e.b).x} y2={byId.get(e.b).y} strokeWidth={1+e.score*3}/>)}
        {animatedNodes.map(n=><g key={n.id} className={`node ${n.id===selected?'selected':''} ${progress===1&&selected&&!neighbors.has(n.id)&&n.id!==selected?'dim':''}`} transform={`translate(${n.x},${n.y})`} role="button" tabIndex={0} aria-label={n.title} aria-pressed={n.id===selected} aria-haspopup="dialog" aria-expanded={popup?.id===n.id} onClick={e=>selectNode(n,e)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectNode(n,e)}}}>
          <title>{n.title}</title><circle r={n.id===selected?14:9} fill={colors[primary(n)]}/><text x="15" y="5">{n.title.split(/[:：]/)[0].slice(0,17)}</text>
        </g>)}
      </g>
    </svg>
    {popup&&<section ref={cardRef} className="article-popover" role="dialog" aria-labelledby="popover-title" style={position}>
      <button ref={closeRef} className="popover-close" aria-label="기사 카드 닫기" onClick={()=>dismiss(true)}>×</button>
      <div className="eyebrow">SELECTED STORY</div><h2 id="popover-title">{popup.title}</h2>
      <div className="meta">브리핑 {popup.date}</div>
      <div className="chips">{popup.tags.slice(0,2).map(t=><span className="chip" key={t.cat+t.group}>{t.cat} / {t.group}</span>)}</div>
      <p className="popover-summary">{popup.text.replace(/\*/g,'').slice(0,170)}{popup.text.length>170?'…':''}</p>
      <div className="popover-actions"><button onClick={()=>{dismiss();const detail=document.getElementById('article-detail');detail?.focus({preventScroll:true});detail?.scrollIntoView({block:'nearest',behavior:'auto'})}}>상세 보기</button>{popup.links[0]&&<a href={popup.links[0].url} target="_blank" rel="noopener noreferrer">원문 보기</a>}</div>
    </section>}
    <div className="map-caption"><span className="live-mark"/> 가까운 기술, 이어지는 뉴스<p>점을 선택하면 기사와 연결 이유를 볼 수 있습니다.</p></div>
    <div className="zoom"><button aria-pressed={motion} onClick={()=>{const next=!motion;setMotion(next);try{localStorage.setItem('panel-atlas-motion',next?'on':'off')}catch{}}}>{motion?'움직임 켜짐':'움직임 꺼짐'}</button><button aria-label="확대" onClick={()=>scale(1.2)}>＋</button><button aria-label="축소" onClick={()=>scale(1/1.2)}>−</button><button onClick={()=>{setZoom(1);setPan({x:0,y:0})}}>전체 보기</button></div>
  </div>;
}

function Filters({filters,setFilters,onReset}) {
  const categories={...data.taxonomy,'기타·미분류':[]};
  return <aside className="filters">
    <div className="eyebrow">EXPLORE THE CONNECTIONS</div><h1>뉴스를 잇고,<br/>기술을 읽다.</h1><p className="intro">디스플레이 뉴스를<br/>기술의 연결로 탐색하세요.</p>
    <label className="search"><span>⌕</span><input aria-label="기사 검색" type="search" placeholder="기업, 기술, 기사 검색" value={filters.query} onChange={e=>setFilters({...filters,query:e.target.value})}/></label>
    <div className="filter-title"><h2>기술 분류</h2><button onClick={onReset}>초기화</button></div>
    <div id="filters">{Object.entries(categories).map(([cat,groups])=>{
      const count=filterArticles(data.articles,{category:cat}).length;
      return <div className="category" key={cat}><button className={`cat ${filters.category===cat?'active':''}`} aria-pressed={filters.category===cat} onClick={()=>setFilters({...filters,category:filters.category===cat?'':cat,group:''})}><span className="dot" style={{background:colors[cat]}}/>{cat}<span className="num">{count}</span></button>
        {filters.category===cat&&<div className="groups">{groups.map(group=>{const n=filterArticles(data.articles,{category:cat,group}).length;return <button key={group} disabled={!n} className={`group ${filters.group===group?'active':''}`} aria-pressed={filters.group===group} onClick={()=>setFilters({...filters,group:filters.group===group?'':group})}>{group} <small>{n}</small></button>})}</div>}
      </div>
    })}</div>
    <label className="date-label" htmlFor="date">브리핑 날짜</label><select id="date" value={filters.date} onChange={e=>setFilters({...filters,date:e.target.value})}><option value="">전체 날짜</option>{[...new Set(data.articles.map(a=>a.date))].map(date=><option key={date}>{date}</option>)}</select>
    <div className="source-note">GitHub summary · {data.files.length}개 브리핑<br/>{data.month==='all'?'전체 기간':data.month} 수록분<span>날짜는 원문 발행일이 아닌 브리핑일입니다.</span></div>
  </aside>
}

function Detail({article,edges,byId,onSelect}) {
  const ref=useRef(null);
  useEffect(()=>{ref.current.scrollTop=0},[article?.id]);
  const related=article?edges.filter(e=>e.a===article.id||e.b===article.id).sort((a,b)=>b.score-a.score):[];
  return <aside id="article-detail" tabIndex={-1} className="detail" ref={ref} aria-live="polite">{!article?<><div className="eyebrow">ARTICLE DETAIL</div><h2>탐색할 기사를 찾아보세요.</h2><p>검색어나 필터를 변경하면 기사가 표시됩니다.</p></>:<>
    <div className="eyebrow">SELECTED STORY</div><h2>{article.title}</h2><div className="meta">브리핑 {article.date} · {primary(article)}</div>
    <div className="chips">{article.tags.length?article.tags.map(t=><span className="chip" key={t.cat+t.group}>{t.cat} / {t.group}</span>):<span className="chip">기타·미분류</span>}</div>
    <div className="article-text">{article.text}</div><div className="source-links">{article.links.map((l,i)=><a key={l.url+i} href={l.url} target="_blank" rel="noopener noreferrer">{l.label} · 원문 보기</a>)}</div>
    <h3 className="related-title">연결된 기사 <span className="meta">{related.length}</span></h3>{related.length?related.map(e=>{const b=byId.get(e.a===article.id?e.b:e.a);return <button className="related" key={b.id} onClick={()=>onSelect(b.id)}>{b.title}<small>{e.shared.length?'공통 분류: '+e.shared.slice(0,3).join(' · '):'본문 표현의 유사성'}<br/>관련도 점수 {e.score.toFixed(2)} · 확률 아님</small></button>}):<p className="meta">현재 필터에서 기준을 넘는 연결이 없습니다.</p>}
  </>}</aside>
}

const emptyFilters={query:'',category:'',group:'',date:''};
export default function App() {
  const [filters,setFilters]=useState(emptyFilters),[selected,setSelected]=useState(data.articles.find(a=>a.title.includes('Kyulux'))?.id),[mode,setMode]=useState('map'),[resetKey,setResetKey]=useState(0);
  const help=useRef(null);
  const nodes=data.articles;
  const byId=useMemo(()=>new Map(nodes.map(n=>[n.id,n])),[nodes]);
  const visible=useMemo(()=>filterArticles(nodes,filters),[nodes,filters]);
  const ids=new Set(visible.map(n=>n.id));
  const active=ids.has(selected)?selected:visible[0]?.id;
  const edges=useMemo(()=>{const visibleIds=new Set(visible.map(n=>n.id));return data.edges.filter(e=>visibleIds.has(e.a)&&visibleIds.has(e.b))},[visible]);
  const arranged=useMemo(()=>layout(visible,edges),[visible,edges]);
  const reset=()=>{setFilters(emptyFilters);setResetKey(k=>k+1)};
  return <><header><a className="brand" href="./"><span className="logo">✳</span>PANEL ATLAS<small>디스플레이 뉴스 지도</small></a><span className="edition">{data.month==='all'?'ALL ARCHIVE':data.month}<b>초안</b></span><button onClick={()=>help.current.showModal()}>지도 읽는 법</button></header>
    <main><Filters filters={filters} setFilters={setFilters} onReset={reset}/><section className="workspace">
      <div className="toolbar"><div><strong>{visible.length} / {nodes.length}개 기사</strong><span id="edgeCount">{edges.length}개 연결</span></div><div className="switch"><button aria-pressed={mode==='map'} onClick={()=>setMode('map')}>연결 지도</button><button aria-pressed={mode==='list'} onClick={()=>setMode('list')}>기사 목록</button></div></div>
      <Graph resetKey={resetKey} hidden={mode!=='map'||!visible.length} nodes={arranged} edges={edges} selected={active} onSelect={setSelected}/>
      {!visible.length?<div id="empty">조건에 맞는 기사가 없습니다.<br/><button onClick={reset}>필터 초기화</button></div>:mode==='list'&&<div id="list">{visible.map(a=><button key={a.id} className={`card ${a.id===active?'selected':''}`} onClick={()=>setSelected(a.id)}><span className="meta">{a.date} · {primary(a)}</span><h3>{a.title}</h3><p>{a.text.slice(0,130)}…</p></button>)}</div>}
      <footer><span>연결: 텍스트 유사도 + 기술 분류 공통점</span><span>분류는 규칙 기반 초안 · 다중 분류</span></footer>
    </section><Detail article={byId.get(active)} edges={edges} byId={byId} onSelect={setSelected}/></main>
    <dialog ref={help}><button className="close" onClick={()=>help.current.close()}>닫기</button><div className="eyebrow">ABOUT THIS MAP</div><h2>이 지도는 어떻게 연결되나요?</h2><p>GitHub summary {data.files.length}개의 기사·연구 항목을 사용합니다. 날짜는 브리핑일 기준입니다.</p><p>TF-IDF 코사인 유사도 65%와 하위 그룹 Jaccard 유사도 35%로 관련도를 계산합니다. 각 기사의 상위 3개 후보 중 점수가 0.12를 넘는 연결을 표시합니다.</p><p>상위 분류와 하위 그룹만 표시합니다. 다중 분류를 허용하고 해당하지 않는 항목은 기타·미분류로 남깁니다. 자동 분류는 문맥 검토가 필요한 초안입니다.</p><p>화면 거리는 배치의 근사치이며 의미 거리나 확률이 아닙니다. 임베딩 모델은 아직 사용하지 않습니다.</p><p>검색·분류·날짜 조건은 함께 적용됩니다. 지도를 휠로 확대하고 빈 공간을 드래그해 이동하세요. 키보드로는 기사 목록이나 지도 노드를 선택할 수 있습니다.</p></dialog>
  </>
}
