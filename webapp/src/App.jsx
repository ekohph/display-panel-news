import {useMemo,useRef,useState,useEffect,useLayoutEffect} from 'react';
import data from './generated/atlas.json';
import {colors,primary,layout,filterArticles} from './graph.js';
import {groupArticles} from './grouping.js';

function Graph({nodes,edges,selected,onSelect,onArticle,onShowAll,hidden,resetKey}) {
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
      <defs>{Object.values(colors).map(color=><radialGradient key={color} id={`node-glow-${color.slice(1)}`}><stop offset="0%" stopColor={color} stopOpacity=".98"/><stop offset="22%" stopColor={color} stopOpacity=".82"/><stop offset="48%" stopColor={color} stopOpacity=".4"/><stop offset="75%" stopColor={color} stopOpacity=".1"/><stop offset="100%" stopColor={color} stopOpacity="0"/></radialGradient>)}</defs>
      <g transform={`translate(${500*(1-zoom)+pan.x},${410*(1-zoom)+pan.y}) scale(${zoom})`}>
        {edges.map(e=><line key={e.a+e.b} className={`edge ${e.a===selected||e.b===selected?'highlight':''}`} x1={byId.get(e.a).x} y1={byId.get(e.a).y} x2={byId.get(e.b).x} y2={byId.get(e.b).y} strokeWidth={1+Math.min(4,e.count)*.6}><title>{byId.get(e.a).title} · {byId.get(e.b).title}: 공통 기사 {e.count}건</title></line>)}
        {animatedNodes.map(n=><g key={n.id} className={`node ${n.id===selected?'selected':''} ${progress===1&&selected&&!neighbors.has(n.id)&&n.id!==selected?'dim':''}`} transform={`translate(${n.x},${n.y})`} role="button" tabIndex={0} aria-label={n.title} aria-pressed={n.id===selected} aria-haspopup="dialog" aria-expanded={popup?.id===n.id} onClick={e=>selectNode(n,e)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectNode(n,e)}}}>
          <title>{n.title} · {n.count}건</title><circle className="node-glow" r={20+Math.sqrt(n.count)*3+(n.id===selected?5:0)} fill={`url(#node-glow-${colors[primary(n)].slice(1)})`}/><text x={23+Math.sqrt(n.count)*3} y="5">{n.title} · {n.count}건</text>
        </g>)}
      </g>
    </svg>
    {popup&&<section ref={cardRef} className="article-popover" role="dialog" aria-labelledby="popover-title" style={position}>
      <button ref={closeRef} className="popover-close" aria-label="기사 카드 닫기" onClick={()=>dismiss(true)}>×</button>
      <div className="eyebrow">EXPLORE STORIES</div><h2 id="popover-title">{popup.title}</h2>
      <div className="meta">현재 조건의 기사 {popup.count}건 · 최근순</div>
      <div className="popover-stories">{popup.articles.slice(0,3).map(article=><button key={article.id} onClick={()=>{dismiss();onArticle(article.id)}}><small>{article.date}</small>{article.title}</button>)}</div>
      <div className="popover-actions"><button onClick={()=>{dismiss();onShowAll()}}>전체 기사 보기 · {popup.count}건</button></div>
    </section>}
    <div className="map-caption"><span className="live-mark"/> 하나의 점, 여러 개의 이야기<p>점을 선택하면 관련 기사들을 볼 수 있습니다.</p></div>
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

function ArticlePanel({node,selectedArticle,onSelect}) {
  const article=node?.articles.find(a=>a.id===selectedArticle)||node?.articles[0];
  return <section id="article-panel" className="article-panel" tabIndex={-1} aria-label="관련 기사 목록">
    <div className="panel-heading"><div><div className="eyebrow">STORIES IN THIS GROUP</div><h2>{node?node.title:'지도에서 키워드 또는 기업을 선택하세요'}</h2></div>{node&&<span>{node.count}개 기사 · 최근순</span>}</div>
    {node&&<div className="reading-grid"><div className="group-articles">{node.articles.map(a=><button key={a.id} className={`group-article ${article?.id===a.id?'active':''}`} aria-pressed={article?.id===a.id} onClick={()=>onSelect(a.id)}><small>{a.date}</small><strong>{a.title}</strong><p>{a.text.replace(/\*/g,'').slice(0,100)}…</p></button>)}</div>
      {article&&<article className="reading-detail" aria-live="polite"><div className="meta">브리핑 {article.date}</div><h3>{article.title}</h3><div className="chips">{article.tags.map(t=><span className="chip" key={t.cat+t.group}>{t.cat} / {t.group}</span>)}</div><div className="article-text">{article.text}</div><div className="source-links">{article.links.map((l,i)=><a key={l.url+i} href={l.url} target="_blank" rel="noopener noreferrer">{l.label} · 원문 보기</a>)}</div></article>}
    </div>}
  </section>
}

const emptyFilters={query:'',category:'',group:'',date:''};
export default function App() {
  const [filters,setFilters]=useState(emptyFilters),[selected,setSelected]=useState(null),[mode,setMode]=useState('technology'),[resetKey,setResetKey]=useState(0),[selectedArticle,setSelectedArticle]=useState(null);
  const help=useRef(null);
  const visible=useMemo(()=>filterArticles(data.articles,filters),[filters]);
  const grouped=useMemo(()=>groupArticles(visible,mode,filters),[visible,mode,filters]);
  const arranged=useMemo(()=>layout(grouped.nodes,grouped.edges),[grouped]);
  const active=grouped.nodes.find(n=>n.id===selected);
  const selectGroup=id=>{setSelected(id);setSelectedArticle(null)};
  const changeFilters=next=>{setFilters(next);setSelected(null);setSelectedArticle(null)};
  const changeMode=next=>{setMode(next);setSelected(null);setSelectedArticle(null)};
  const reset=()=>{changeFilters(emptyFilters);setResetKey(k=>k+1)};
  const showArticles=()=>{const panel=document.getElementById('article-panel');panel?.focus({preventScroll:true});panel?.scrollIntoView({block:'start',behavior:'auto'})};
  const openArticle=id=>{setSelectedArticle(id);showArticles()};
  return <><header><a className="brand" href="./"><span className="logo">✳</span>PANEL ATLAS<small>디스플레이 뉴스 지도</small></a><span className="edition">{data.month==='all'?'ALL ARCHIVE':data.month}<b>초안</b></span><button onClick={()=>help.current.showModal()}>지도 읽는 법</button></header>
    <main className="atlas-main"><Filters filters={filters} setFilters={changeFilters} onReset={reset}/><div className="atlas-content"><section className="workspace">
      <div className="toolbar"><div><strong>{grouped.nodes.length}개 {mode==='technology'?'키워드':'기업 묶음'}</strong><span id="edgeCount">{visible.length} / {data.articles.length}개 기사</span></div><div className="switch" aria-label="탐색 기준"><button aria-pressed={mode==='technology'} onClick={()=>changeMode('technology')}>기술 키워드</button><button aria-pressed={mode==='company'} onClick={()=>changeMode('company')}>기업</button></div></div>
      <Graph resetKey={resetKey} hidden={!visible.length} nodes={arranged} edges={grouped.edges} selected={active?.id} onSelect={selectGroup} onArticle={openArticle} onShowAll={showArticles}/>
      {!visible.length&&<div id="empty">조건에 맞는 기사가 없습니다.<br/><button onClick={reset}>필터 초기화</button></div>}
      <footer><span>선: 같은 기사에 함께 등장 · 점 크기: 기사 수</span><span>복수 키워드·기업 허용 · 전체 기사는 중복 제외</span></footer>
    </section><ArticlePanel node={active} selectedArticle={selectedArticle} onSelect={setSelectedArticle}/></div></main>
    <dialog ref={help}><button className="close" onClick={()=>help.current.close()}>닫기</button><div className="eyebrow">ABOUT THIS MAP</div><h2>무엇을 기준으로 찾을까요?</h2><p>기술 키워드와 기업 중 탐색 기준을 선택하세요. 검색·기술 분류·브리핑 날짜 조건은 전환해도 유지됩니다.</p><p>사이드바에는 상위 분류와 하위 그룹, 지도에는 세부 기술 키워드 또는 기업을 표시합니다. 같은 이름과 별칭은 하나의 점으로 묶습니다. 분류 선택 시 해당 범위에 속하는 기술 키워드만 표시합니다.</p><p>점의 숫자는 현재 필터에서 해당하는 기사 수입니다. 점을 누르면 최근 기사 3개를 확인하고 하단에서 전체 기사와 요약을 읽을 수 있습니다. 하나의 기사가 여러 점에 포함될 수 있지만 전체 기사 수에는 한 번만 집계합니다.</p><p>선은 같은 기사에서 함께 언급된 관계이며 협력·거래 관계를 의미하지 않습니다. 굵기는 공통 기사 수, 화면 위치는 배치의 근사치입니다. 키워드·기업은 규칙 기반 추출이며 문맥 확인이 필요합니다. 사전에 없는 항목은 미분류 묶음에 남깁니다.</p><p>날짜는 원문 발행일이 아닌 브리핑일입니다. 움직임 옵션은 이 브라우저에 저장하며, 기본값은 기기의 동작 줄이기 설정을 따릅니다.</p></dialog>
  </>
}
