import React,{useMemo,useState} from 'react'
import AdSlot from './AdSlot.jsx'
import {Themed,ScreenHero,SearchBar,Rail,ConciergeBand,Skeletons,Empty,SCENES,Icon} from './Kit.jsx'
import './good-times-home-v2.css'
import {EventPoster,VenuePoster} from './posters.jsx'
import HomeTimeline from './HomeTimeline.jsx'
import {State} from './Cards.jsx'
import {selectedCityClock,eventIsThisWeekend} from '../good-times-event-clock.js'
import {occurrenceUsable,eveningUsable,unique,list,labelFor,safeImage,safeLink,displayDate,displayTime} from './model.js'
import {PosterCard} from './Kit.jsx'
import {tonightOrNext} from './tonight.js'
import {houseEvents,KOLLECTIVE_PROGRAMS} from './kollective-programming.js'
import {topPlaces} from './top-places.js'
import {claim,collapseByTitle} from './dedupe.js'
import {openLink} from '../../../native.js'

// "The Best Happening" — owner-featured programming plus the biggest confirmed Atlanta events, in date order.
// House events come from the live feed (same detail sheet and Plan as any event); no city or brand label.
// Services sold on ticketing sites (party buses, concert shuttles, parking) are not events.
const NOT_AN_EVENT=/\b(concert transportation|premium transportation|party bus|shuttle|parking pass|parking only)\b/i
const MAJOR=/(state farm arena|mercedes-benz stadium|tabernacle|fox theatre|coca-cola roxy|truist park|lakewood|cellairis|ameris|gas south|buckhead theatre|masquerade|terminal west|eastern|city winery|district atlanta|believe music hall|opium|revel)/i
function bestRows(events,now){
 const house=houseEvents(events)
 const c=selectedCityClock('atlanta',now),end=new Date(`${c.date}T12:00:00Z`);end.setUTCDate(end.getUTCDate()+21);const last=end.toISOString().slice(0,10)
 const score=e=>(e.is_featured?40:0)+(MAJOR.test(`${e.venue_name||''}`)?25:0)+(safeImage(e.image_url)?15:0)+Number(e.good_times_score??e.quality_score??0)/10
 const major=unique(events).filter(e=>occurrenceUsable(e,now)&&e.event_date<=last&&!house.includes(e)&&safeImage(e.image_url)&&score(e)>=40).sort((a,b)=>score(b)-score(a)).slice(0,10)
 return [...house,...major].sort((a,b)=>`${a.event_date}T${a.event_time||'99'}`.localeCompare(`${b.event_date}T${b.event_time||'99'}`)).slice(0,14)
}
function BestRail({items,now,savedKeys,onEvent,onSave,onSeeAll}){
 if(!items.length&&!KOLLECTIVE_PROGRAMS.length)return null
 return <Rail title="The Best" accent="Happening" kicker="HAND-PICKED · ATLANTA" className="gtk-best" onSeeAll={onSeeAll}>
  {items.map(e=><EventPoster key={e.event_key} event={e} now={now} savedKeys={savedKeys} onEvent={onEvent} onSave={onSave}/>)}
  {KOLLECTIVE_PROGRAMS.map(p=>{const go=()=>openLink(p.url);return <PosterCard key={p.key} cardClass="gtk-house-card" id={`program:${p.key}`} image={p.image} kicker={p.kicker} title={p.title} lines={[p.line]} onOpen={go} action={{label:p.cta,icon:'arrow',onClick:go}}/>})}
 </Rail>
}

// Home → Explore Atlanta (owner 2026-11-30): every destination visible at once in a 5-across photo grid.
// Every tile routes to an existing, real destination (navigateTo in GoodTimesCommandAppV4). Art is editorial decoration only.
const BG='https://dzlmtvodpyhetvektfuo.supabase.co/storage/v1/object/public/good-times-backgrounds'
export const EXPLORE=[
 {id:'restaurants',label:'Food & Dining',icon:'food',tone:'food',image:`${BG}/gt-cat-family.webp`},
 {id:'nightlife-venues',label:'Drinks & Lounges',icon:'cocktail',tone:'drinks',image:`${BG}/explore-cat-drinks.jpg`},
 {id:'nightlife-events',label:'Nightlife',icon:'music',tone:'nightlife',image:`${BG}/explore-cat-nightlife.jpg`},
 {id:'events',label:'Events',icon:'ticket',tone:'events',image:`${BG}/explore-cat-music.jpg`},
 {id:'brunch',label:'Brunch',icon:'sun',tone:'brunch',image:`${BG}/gt-cat-drinks.webp`},
 {id:'concerts',label:'Concerts',icon:'mic',tone:'concerts',image:`${BG}/gt-cat-music.webp`},
 {id:'comedy',label:'Comedy & Shows',icon:'masks',tone:'comedy',image:`${BG}/gt-cat-sports.webp`},
 {id:'sports',label:'Sports',icon:'ball',tone:'sports',image:`${BG}/explore-cat-sports.jpg`},
 {id:'interactive',label:'Games & Play',icon:'game',tone:'interactive',image:`${BG}/gt-bg-neon-skyline.webp`},
 {id:'date-night',label:'Date Night',icon:'heart',tone:'date',image:`${BG}/gt-cat-mood-bougie.webp`},
 {id:'culture',label:'Arts & Culture',icon:'palette',tone:'culture',image:`${BG}/gt-cat-mood-date.webp`},
 {id:'family',label:'Family & Kids',icon:'family',tone:'family',image:`${BG}/gt-bg-courtyard-evening.webp`},
 {id:'free',label:'Free in the A',icon:'gift',tone:'free',image:`${BG}/gt-bg-skyline-terrace.webp`},
 {id:'wellness',label:'Wellness',icon:'lotus',tone:'wellness',image:`${BG}/gt-bg-penthouse-view.webp`},
 {id:'hotels',label:'Hotels',icon:'bed',tone:'hotels',image:`${BG}/gt-bg-waterfront-venue.webp`},
]
// "What's your vibe?" — each chip opens a real destination or runs a real GOOD TIMES search over verified inventory.
// Only queries verified (2026-11-30, live Atlanta data) to return results are listed — no chip leads to an empty page.
export const VIBES=[
 {target:'tonight',label:'Out Tonight',icon:'moon'},
 {q:'rooftop',label:'Rooftops',icon:'building'},
 {q:'cocktail',label:'Cocktails',icon:'cocktail'},
 {q:'jazz',label:'Jazz & Soul',icon:'music'},
 {q:'brunch',label:'Brunch',icon:'sun'},
 {q:'steakhouse',label:'Steakhouses',icon:'flame'},
 {q:'seafood',label:'Seafood',icon:'food'},
 {q:'sushi',label:'Sushi',icon:'food'},
 {q:'soul food',label:'Soul Food',icon:'heart'},
 {q:'caribbean',label:'Caribbean',icon:'sun'},
 {q:'italian',label:'Italian',icon:'food'},
]
const MODE_ICONS={'for-you':'sparkle',upcoming:'calendar',tonight:'moon'}
function ExploreGrid({onSelect}){
 return <nav className="gth-grid" aria-label="Explore Atlanta">{EXPLORE.map(it=><button type="button" key={it.id} data-gtk-tile={it.id} className={`gth-tile gth-tone-${it.tone}`} style={{'--gth-art':`url("${it.image}")`}} onClick={()=>onSelect?.(it.id,it)}><span className="gth-tile-art" aria-hidden="true"/><span className="gth-tile-icon" aria-hidden="true"><Icon name={it.icon} size={18} stroke={1.9}/></span><strong>{it.label}</strong></button>)}</nav>
}
function ConciergeStrip({onPlan}){
 return <aside className="gth-concierge" aria-label="The GOOD TIMES Concierge" style={{'--gth-art':`url("${SCENES.lounge}")`}}>
  <div className="gth-concierge-head"><span className="gth-bell" aria-hidden="true"><Icon name="sparkle" size={20}/></span><div><h2>The GOOD TIMES <em>Concierge</em></h2><small>Plan it · Discover it · Experience it</small></div></div>
  <div className="gth-concierge-actions">
   <button type="button" className="is-build" onClick={()=>onPlan?.('guided')}><Icon name="calendar" size={17}/>Build It</button>
   <button type="button" className="is-shake" onClick={()=>onPlan?.('shake')}><Icon name="shuffle" size={17}/>Shake It</button>
   <button type="button" className="is-ask" onClick={()=>onPlan?.('ask')}><Icon name="chat" size={17}/>Ask GOOD TIMES</button>
  </div>
 </aside>
}
function WeekendEdit({count,onOpen}){
 if(!count)return null
 return <button type="button" className="gth-edit" onClick={onOpen} style={{'--gth-art':`url("${SCENES.drinks}")`}}>
  <span className="gth-edit-mark"><small>THE</small><strong>ATLANTA</strong><em>Edit</em></span>
  <span className="gth-edit-copy"><strong>{count} {count===1?'pick':'picks'} for this weekend</strong><small>Dining · Nightlife · Events · Culture</small></span>
  <span className="gth-edit-go" aria-hidden="true"><Icon name="chevron" size={18}/></span>
 </button>
}
const WEEK_GROUPS=[
 ['concerts','Concerts',['concerts_live_music'],SCENES.concert],
 ['nightlife-events','Nightlife',['nightlife','day_parties_brunch'],SCENES.nightlife],
 ['comedy','Comedy & Shows',['comedy_performing_arts'],SCENES.culture],
 ['sports','Sports',['sports_watch'],SCENES.sports],
 ['culture','Culture',['arts_museums_culture','black_culture_diaspora','community_civic'],SCENES.culture],
 ['festivals','Festivals',['festivals_major_activations','seasonal_holiday'],SCENES.district],
]
// Owner 2026-11-10: keep these off the Home screen (still findable in Places / search).
export const HOME_EXCLUDE=/^(the )?(royal peacock|safari( lounge)?|x ?midtown)\b/i
const INTERACTIVE=/puttshack|flight club|cosm|f1 arcade|andretti|topgolf|top golf|sandbox vr|great big game show|spin art|game show|mini golf|darts|vr\b|immersive|sim[_ -]?racing|karting|arcade|bowling|escape|splatter|rage room|axe/i
function greeting(minute){if(minute<240||minute>=1080)return 'Good Evening,';if(minute<720)return 'Good Morning,';return 'Good Afternoon,'}

export default function HomeScreen({events=[],venues=[],profile,savedKeys,onEvent,onVenue,onSave,onSearch,onNavigate,onPlan,mode,onMode,now,loading,error,onRetry,sponsored=null}){
 const c=selectedCityClock('atlanta',now),[q,setQ]=useState('')
 const nav=target=>onNavigate?.(target)
 const live=useMemo(()=>unique(events).filter(e=>occurrenceUsable(e,now)&&!NOT_AN_EVENT.test(e.title||'')).sort((a,b)=>String(a.event_date).localeCompare(String(b.event_date))||String(a.event_time||'99').localeCompare(String(b.event_time||'99'))),[events,now])
 const night=useMemo(()=>tonightOrNext(events,now),[events,now])
 // Every event / venue appears once on Home, in rail order; multi-date shows collapse to their next date.
 const rails=useMemo(()=>{
  const used=new Set()
  const best=claim(bestRows(live,now),used,14)
  const nightRows=claim(collapseByTitle(night.rows),used,10)
  const tonight=night.next?[]:nightRows
  const homeVenues=unique(venues).filter(v=>!HOME_EXCLUDE.test(String(v.name||'').trim()))
  const places=claim(topPlaces(homeVenues.filter(v=>!INTERACTIVE.test(`${v.name} ${v.venue_subcategory||''}`)||/^cosm\b/i.test(v.name)),40),used,14)
  const weekend=claim(collapseByTitle(live.filter(e=>eventIsThisWeekend(e,'atlanta',now))),used,10)
  const comingUp=claim(collapseByTitle(live.filter(e=>String(e.event_date)>c.date)),used,10)
  const different=claim(homeVenues.filter(v=>INTERACTIVE.test([v.name,v.category_key,v.venue_subcategory,v.subcategory].filter(Boolean).join(' '))),used,10)
  return {best,nightRows,tonight,places,weekend,comingUp,different}
 },[live,night,venues,now,c.date])
 const {tonight,places,weekend,comingUp,different}=rails
 const firstName=String(profile?.full_name||'').trim().split(/\s+/)[0]
 const greet=greeting(c.minute).replace(',','')
 return <Themed theme="gold" className="gtc-home gtk-home gth-home">
  <ScreenHero size="md" eyebrow={(firstName?`${greet}, ${firstName}`:greet).toUpperCase()} title="What’s Good in" accent="Atlanta?" tagline="Eat · Drink · Play · Explore" image={SCENES.home} script={null}>
   <SearchBar inputLabel="Search Atlanta" placeholder="Find restaurants, events, nightlife and more…" value={q} onChange={setQ} onSubmit={v=>v.trim()&&onSearch?.(v)} onFilters={()=>q.trim()?onSearch?.(q):nav('places')}/>
  </ScreenHero>
  <div className="gtk-time-tabs gth-time"><nav className="gtc-tabs gt5-home-modes gtk-time-nav" aria-label="GOOD TIMES Home views">{[['for-you','For You'],['upcoming','Upcoming'],['tonight','Tonight']].map(([id,label])=><button key={id} className={id===mode?'active':''} aria-pressed={id===mode} onClick={()=>onMode(id)}><Icon name={MODE_ICONS[id]} size={15}/>{label}</button>)}</nav><button type="button" onClick={()=>nav('weekend')}><Icon name="calendar" size={15}/>This Weekend</button></div>
  {mode!=='for-you'?<HomeTimeline key={mode} mode={mode} events={events} venues={venues.filter(v=>!HOME_EXCLUDE.test(String(v.name||'').trim()))} now={now} savedKeys={savedKeys} onEvent={onEvent} onVenue={onVenue} onSave={onSave}/>:<>
   <section className="gtk-section gth-explore"><header className="gtk-section-head"><div><h2>Explore <em>Atlanta</em></h2></div><button type="button" className="gtk-see-all" onClick={()=>nav('places')}>All Categories<Icon name="arrow" size={16}/></button></header><ExploreGrid onSelect={nav}/></section>
   <section className="gtk-section gth-vibes"><header className="gtk-section-head"><div><h2>What’s Your <em>Vibe?</em></h2></div><button type="button" className="gtk-see-all" onClick={()=>onPlan?.('guided')}>Plan My Night<Icon name="arrow" size={16}/></button></header><div className="gth-vibe-row" role="group" aria-label="Search by vibe">{VIBES.map(v=><button type="button" key={v.label} onClick={()=>v.target?nav(v.target):onSearch?.(v.q)}><Icon name={v.icon} size={15}/>{v.label}</button>)}</div></section>
   {error&&<State error title="Couldn’t refresh all recommendations" body={error} action={<button onClick={onRetry}>Retry</button>}/>}
   {loading&&!events.length&&!venues.length?<Skeletons/>:<>
    {rails.nightRows.length>0&&<Rail title={night.title} accent="in Atlanta" kicker={night.kicker} className="gth-now" onSeeAll={()=>onMode(night.next?'upcoming':'tonight')}>{rails.nightRows.map(e=><EventPoster key={e.event_key} event={e} now={now} savedKeys={savedKeys} onEvent={onEvent} onSave={onSave}/>)}</Rail>}
   </>}
   <ConciergeStrip onPlan={onPlan}/>
   <AdSlot placement="home" slot={0}/>
   <BestRail items={rails.best} now={now} savedKeys={savedKeys} onEvent={onEvent} onSave={onSave} onSeeAll={()=>onMode('upcoming')}/>
   {!(loading&&!events.length&&!venues.length)&&<>
    <Rail title="Top Places" accent="in Atlanta" kicker="VERIFIED PICKS" onSeeAll={()=>nav('places')}>{places.length?places.map(v=><VenuePoster key={v.id} venue={v} savedKeys={savedKeys} onVenue={onVenue} onSave={onSave}/>):<Empty title="Places are loading" body="Verified Atlanta places will appear here."/>}</Rail>
    <WeekendEdit count={weekend.length} onOpen={()=>nav('weekend')}/>
    {weekend.length>0&&<Rail title="This" accent="Weekend" kicker="FRI – SUN" onSeeAll={()=>nav('weekend')}>{weekend.map(e=><EventPoster key={e.event_key} event={e} now={now} savedKeys={savedKeys} onEvent={onEvent} onSave={onSave}/>)}</Rail>}
    {comingUp.length>0&&<Rail title="Coming" accent="Up" kicker="PLAN AHEAD" onSeeAll={()=>onMode('upcoming')}>{comingUp.map(e=><EventPoster key={e.event_key} event={e} now={now} savedKeys={savedKeys} onEvent={onEvent} onSave={onSave}/>)}</Rail>}
    {different.length>0&&<Rail title="Something" accent="Different" kicker="PLAY · COMPETE · CONNECT" onSeeAll={()=>nav('interactive')}>{different.map(v=><VenuePoster key={v.id} venue={v} size="sm" showAction={false} savedKeys={savedKeys} onVenue={onVenue} onSave={onSave}/>)}</Rail>}
    {!rails.nightRows.length&&!weekend.length&&!comingUp.length&&!places.length&&<Empty title="Find your next good time" body="Browse the full Atlanta collection, or refresh current recommendations." action={<button onClick={onRetry}>Refresh</button>}/>}
    <AdSlot placement="home" slot={1}/>
    <ConciergeBand onClick={()=>onPlan?.('ask')}/>
    {sponsored}
   </>}
  </>}
  <footer className="gtk-home-footer" style={{margin:'24px 0 8px',padding:'0 16px',fontSize:12,lineHeight:1.6,color:'rgba(255,255,255,.55)',textAlign:'center'}}>Operated by Washington Parq LLC</footer>
 </Themed>
}
