;'use strict'
/* Historie: Highlights, Statistik und Kerzen-Charts der Papier-Trades (history.json). Nur Anzeige. */
void function(){
const H={data:null,error:'',loading:null,strategy:'k_early',filter:'alle',sort:'neu',current:null,sig:''}
const REASON_ICON={stop:'▼',trail:'◆',zeit:'◷',datenende:'●'}
const pctTxt=x=>x==null?'–':fmt(x,{maximumFractionDigits:x>=1000?0:1,signDisplay:'exceptZero'})+' %'
const money=x=>x==null?'–':fmt(x,{signDisplay:'exceptZero',maximumFractionDigits:2})+' $'
const clock=t=>new Date(t*1000).toLocaleTimeString('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit'})
const day=t=>new Date(t*1000).toLocaleDateString('de-DE',{timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit'})
const dur=(a,b)=>{const m=Math.max(0,Math.round((b-a)/60));return m>=60?Math.floor(m/60)+' Std. '+(m%60)+' Min.':m+' Min.'}
const hueOf=m=>[...m].reduce((a,c)=>(a*31+c.charCodeAt(0))%360,0)
const strat=()=>H.data?.strategies?.[H.strategy]
const byId=id=>Object.values(H.data?.strategies||{}).flatMap(s=>s.trades||[]).find(t=>t.id===id)
const mult=t=>t.pnl_pct!=null?1+t.pnl_pct/100:null
const multTxt=t=>{const m=mult(t);return m==null?'':m>=10?fmt(m,{maximumFractionDigits:0})+'x':fmt(m,{maximumFractionDigits:1})+'x'}

async function loadHistory(force=false){
  if(H.loading)return H.loading
  H.loading=(async()=>{
    try{
      const next=await api('./history.json?t='+Date.now(),undefined,15000)
      if(!next?.strategies?.k_early)throw Error('ungültig')
      const sig=next.generated_at+'|'+next.strategies.k_early.trades.length+'|'+(next.strategies.k_early_v2?.trades?.length||0)
      H.data=next;H.error=''
      if(!strat()?.available)H.strategy='k_early'
      if(tab===3&&(force||sig!==H.sig)&&!$('sheet').open)renderHistory()
      H.sig=sig
    }catch{H.error='Historie konnte nicht geladen werden.';if(tab===3&&!H.data)renderHistory()}
    finally{H.loading=null}
  })()
  return H.loading
}

function miniCandles(t,w=260,h=84){
  const cs=t.candles||[]
  if(cs.length<2)return ''
  const spikes=new Set(t.spike_candles||[])
  const idx=x=>{let k=cs.findIndex(c=>c[0]+(t.bucket_s||60)>x);if(k<0)k=cs.length-1;return k}
  const a=idx(t.t_in),b=idx(t.t_exit)
  const off=Math.max(0,a-3)
  const view=cs.slice(off,Math.min(cs.length,b+3))
  const ok=view.filter(c=>!spikes.has(c[0]))
  const lo=Math.min(...ok.map(c=>c[3])),hi=Math.max(...ok.map(c=>c[2]))
  const top=8,bot=h-8,y=p=>bot-(bot-top)*(Math.min(hi,Math.max(lo,p))-lo)/((hi-lo)||1)
  const step=w/view.length,bw=Math.max(1.4,step*.62)
  const up=t.pnl>=0
  let bars='',line=''
  view.forEach((c,i)=>{
    const x=i*step+step/2,spike=spikes.has(c[0])
    const col=spike?'#ffcb83':c[4]>=c[1]?'#3ee6a4':'#ff6b86'
    const yo=y(c[1]),yc=y(c[4]),yh=spike?top-4:y(c[2]),yl=y(c[3])
    bars+='<line x1="'+x.toFixed(1)+'" x2="'+x.toFixed(1)+'" y1="'+yh.toFixed(1)+'" y2="'+yl.toFixed(1)+'" stroke="'+col+'" stroke-width="1" opacity=".8"/>'
      +'<rect x="'+(x-bw/2).toFixed(1)+'" y="'+Math.min(yo,yc).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(1.2,Math.abs(yc-yo)).toFixed(1)+'" fill="'+col+'" rx=".6"/>'
    line+=(i?'L':'M')+x.toFixed(1)+' '+yc.toFixed(1)
  })
  const mx=k=>((Math.min(view.length-1,Math.max(0,k-off)))*step+step/2).toFixed(1)
  const at=k=>view[Math.min(view.length-1,Math.max(0,k-off))]
  const ey=y(t.entry_price??at(a)[1])
  const xp=spikes.has(at(b)[0])&&t.exit_price_before_spike?t.exit_price_before_spike:(t.exit_price??at(b)[4])
  const xy=y(xp)
  const id='mc'+Math.random().toString(36).slice(2,8)
  const marks='<path d="M'+mx(a)+' '+(ey+3).toFixed(1)+'l-4.5 7h9z" fill="#63f5bc" stroke="#07120d" stroke-width=".8"/>'
    +(t.partial?'<circle cx="'+mx(idx(t.partial.t))+'" cy="'+y(t.partial.price).toFixed(1)+'" r="3.2" fill="#ffd27a" stroke="#1a1408" stroke-width="1"/>':'')
    +'<path d="M'+mx(b)+' '+(xy-3).toFixed(1)+'l-4.5 -7h9z" fill="'+(t.open?'#c3b2ff':up?'#63f5bc':'#ff899d')+'" stroke="#07120d" stroke-width=".8"/>'
  return '<svg class="mini" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="'+(up?'#3ee6a4':'#ff6b86')+'" stop-opacity=".28"/><stop offset="1" stop-color="'+(up?'#3ee6a4':'#ff6b86')+'" stop-opacity="0"/></linearGradient></defs><path d="'+line+'L'+(w-step/2).toFixed(1)+' '+h+'L'+(step/2).toFixed(1)+' '+h+'Z" fill="url(#'+id+')"/>'+bars+marks+'</svg>'
}

function avatar(t,cls=''){
  return '<div class="avatar '+cls+'" style="--h:'+hueOf(t.mint)+'">'+esc(t.name.slice(0,2).toUpperCase())+'</div>'
}
function reasonChip(t){
  const k=t.open?'datenende':t.reason_key
  return '<span class="rchip r-'+esc(k)+'">'+(REASON_ICON[k]||'')+' '+esc(t.reason)+'</span>'
}
function spikeNote(t){
  if(!t.spike_candles?.length)return ''
  const alt=t.pnl_before_spike!=null?' Zum letzten Kurs davor wären es etwa '+money(t.pnl_before_spike)+' gewesen.':''
  return '<div class="spike">⚠ Die letzte Kerze ist ein Daten-Ausreißer: Der Kurs sprang dort kurz um ein Vielfaches und fiel im Tief fast auf null. Der markierte Wert ist dadurch stark überzeichnet.'+alt+'</div>'
}

function highlights(s){
  const map=new Map(s.trades.map(t=>[t.id,t]))
  const top=s.highlights.map(id=>map.get(id)).filter(t=>t&&t.pnl>0).slice(0,8)
  if(!top.length)return ''
  return '<div class="hsec"><h2>Highlights</h2><span class="muted">Größte Gewinner · tippen für Chart</span></div>'
  +'<div class="carousel">'+top.map((t,i)=>'<button class="hl '+(i===0?'hl-top ':'')+(t.open?'hl-open':'')+'" data-trade="'+esc(t.id)+'" style="--i:'+i+'">'
    +'<div class="hl-rank">'+(i===0?'👑 ':'')+'#'+(i+1)+'</div>'
    +'<div class="hl-pct '+(t.pnl<0?'down':'up')+'">'+pctTxt(t.pnl_pct)+'</div>'
    +'<div class="hl-mult">'+multTxt(t)+' aus '+fmt(t.amount,{maximumFractionDigits:0})+' $</div>'
    +miniCandles(t)
    +'<div class="hl-name"><b>'+esc(t.name)+'</b><small>'+short(esc(t.mint))+'</small></div>'
    +'<div class="hl-foot"><span class="'+(t.pnl<0?'down':'up')+'">'+money(t.pnl)+'</span>'+(t.open?'<span class="rchip r-datenende">offen (markiert)</span>':'<span class="rchip r-'+esc(t.reason_key)+'">'+esc(t.reason)+'</span>')+'</div>'
    +(t.spike_candles?.length?'<div class="hl-warn">⚠ Daten-Ausreißer</div>':'')
  +'</button>').join('')+'</div>'
}

function statsBlock(s){
  const v=s.stats
  return '<div class="hero hstats"><div class="row"><small class="grow">Papier-Historie · '+esc(H.strategy)+' · '+esc(H.data.cost)+'</small><span class="muted">'+berlin(H.data.generated_at)+'</span></div>'
  +'<div class="hgrid">'
    +'<div class="hbig"><small>Realisiert · geschlossen</small><strong class="'+(v.realized<0?'down':'up')+'">'+money(v.realized)+'</strong><span class="muted">'+v.closed+' Trades · '+v.wins+' Gewinner</span></div>'
    +'<div class="hbig"><small>Offen (markiert)</small><strong class="'+(v.open_marked<0?'down':'violet')+'">'+money(v.open_marked)+'</strong><span class="muted">'+v.open+' noch nicht geschlossen</span></div>'
  +'</div>'
  +'<div class="hpills"><span>'+v.trades+' Trades</span><span>'+(v.winrate==null?'–':fmt(v.winrate,{maximumFractionDigits:1})+' %')+' Treffer</span><span>Einsatz '+fmt(s.trades[0]?.amount??40,{maximumFractionDigits:0})+' $ je Trade</span></div>'
  +'<small class="hnote">Offen (markiert) heißt: Die Kursdaten endeten, bevor der Trade nach den Regeln geschlossen wurde. Das ist ein Zwischenstand zum letzten Kurs, kein mitgenommener Gewinn.</small></div>'
}

function strategyToggle(){
  const v2=H.data.strategies.k_early_v2
  if(!v2?.available)return '<div class="v2hint">k_early v2 läuft parallel im Papier-Test. Sobald dort Trades da sind, erscheint hier ein Umschalter.</div>'
  return '<div class="tabs seg">'+[['k_early','k_early'],['k_early_v2','k_early v2']].map(([k,l])=>'<button data-hstrat="'+k+'" class="'+(H.strategy===k?'active':'')+'">'+l+'</button>').join('')+'</div>'
}

function listRows(s){
  let rows=[...s.trades]
  if(H.filter==='offen')rows=rows.filter(t=>t.open)
  if(H.filter==='gewinner')rows=rows.filter(t=>!t.open&&t.pnl>0)
  if(H.filter==='verlierer')rows=rows.filter(t=>!t.open&&t.pnl<=0)
  rows.sort(H.sort==='beste'?(a,b)=>b.pnl-a.pnl:(a,b)=>b.t_in-a.t_in)
  return rows
}
function tradeRow(t,i){
  return '<button class="trow '+(t.open?'is-open':'')+'" data-trade="'+esc(t.id)+'" style="--i:'+Math.min(i,8)+'">'
    +avatar(t,t.open?'offen':t.pnl>0?'':'geschlossen')
    +'<div class="grow"><div class="tname"><b>'+esc(t.name)+'</b>'+reasonChip(t)+'</div>'
    +'<small>'+short(esc(t.mint))+' · '+day(t.t_in)+' '+clock(t.t_in)+' · '+dur(t.t_in,t.t_exit)+(t.partial?' · ½ bei +100 %':'')+(t.spike_candles?.length?' · ⚠ Ausreißer':'')+'</small></div>'
    +'<div class="tpnl"><b class="'+(t.pnl<0?'down':'up')+'">'+pctTxt(t.pnl_pct)+'</b><small>'+money(t.pnl)+'</small></div>'
    +'<span class="chev">›</span></button>'
}
function renderHistory(){
  const box=$('history')
  if(!H.data){box.innerHTML=H.error?'<div class="panel empty"><strong>◎</strong>'+esc(H.error)+'</div>':'<div class="skeleton"></div>';return}
  const s=strat()
  const counts={alle:s.trades.length,gewinner:s.trades.filter(t=>!t.open&&t.pnl>0).length,verlierer:s.trades.filter(t=>!t.open&&t.pnl<=0).length,offen:s.trades.filter(t=>t.open).length}
  const rows=listRows(s)
  const openRows=H.filter==='alle'?s.trades.filter(t=>t.open).sort((a,b)=>b.pnl-a.pnl):[]
  box.innerHTML=statsBlock(s)+strategyToggle()+highlights(s)
    +(openRows.length?'<div class="hsec"><h2><span class="live-dot"></span>Live · offene Trades</h2><span class="muted">'+openRows.length+' offen (markiert)</span></div><div class="tlist">'+openRows.map(tradeRow).join('')+'</div>':'')
    +'<div class="hsec"><h2>Alle Trades</h2><button class="sortbtn" data-hsort>'+(H.sort==='neu'?'Neueste zuerst':'Beste zuerst')+' ⇅</button></div>'
    +'<div class="tabs">'+Object.entries({alle:'Alle',gewinner:'Gewinner',verlierer:'Verlierer',offen:'Offen'}).map(([k,v])=>'<button data-hfilter="'+k+'" aria-pressed="'+(H.filter===k)+'" class="'+(H.filter===k?'active':'')+'">'+v+' <b>'+counts[k]+'</b></button>').join('')+'</div>'
    +'<div class="tlist enter">'+(rows.map(tradeRow).join('')||'<div class="panel empty"><strong>◎</strong>Keine Trades in diesem Filter.</div>')+'</div>'
    +'<small>Papier-Test, kein echtes Geld. Vergangene Ergebnisse garantieren keine zukünftigen. Keine Anlageberatung.</small>'
}

function postExitNote(t){
  const cs=t.candles||[]
  const post=cs.filter(c=>c[0]>t.t_exit)
  if(post.length){
    const last=post[post.length-1]
    const change=t.exit_price>0?' · '+pctTxt(100*(last[4]/t.exit_price-1))+' ggü. Ausstieg':''
    return '<div class="chartnote"><b>Nach dem Ausstieg</b> '+clock(last[0])+' Uhr: <b>'+detailPrice(t,last[4])+'</b>'+change+(t.post_spike_candles?.includes(last[0])?' · ⚠ Daten-Ausreißer':'')+'. Nur zur Ansicht, ohne Einfluss auf das Ergebnis.</div>'
  }
  return '<div class="chartnote">'+(t.open?'Keine weiteren Kursdaten nach diesem Zwischenstand gespeichert.':'Keine weiteren Kursdaten nach dem Ausstieg gespeichert.')+'</div>'
}
function percentNote(t){
  return '<div class="chartnote percentnote"><b>Ergebnis oben:</b> Nettogewinn oder -verlust nach Gebühren und Slippage'+(t.partial?', inklusive Teilverkauf':'')+'.<br><b>Tooltip und Hoch:</b> reine Kursänderung gegenüber dem Einstieg. <b>Höchstkurs</b> ist das höchste Kerzenhoch bis '+(t.open?'zum letzten Kurs':'zum Ausstieg')+(t.spike_candles?.length?', ohne den Daten-Ausreißer':'')+'.</div>'
}

function unitAndPost(t){
  const u=tradeUnit(t)
  return '<div class="chartnote">'+(u.note?'Einheitliche Kursanzeige: <b>'+u.note+'</b><br>':'')+postExitNote(t)+'</div>'
}
function openTrade(id){
  const t=byId(id)
  if(!t)return
  H.current=t
  const list=strat()?.trades||[]
  const pos=list.findIndex(x=>x.id===id)
  $('detail').innerHTML='<div class="tdetail">'
    +'<div class="row">'+avatar(t,t.open?'offen':t.pnl>0?'':'geschlossen')+'<div class="grow"><strong>'+esc(t.name)+'</strong><small>'+short(esc(t.mint))+' · Papier · '+esc(H.strategy)+'</small></div>'+reasonChip(t)+'</div>'
    +'<div class="tbanner '+(t.pnl<0?'neg ':'')+(t.open?'openm':'')+'">'
      +'<div><small>'+(t.open?'Zwischenstand · offen (markiert)':'Ergebnis · geschlossen')+'</small><strong>'+pctTxt(t.pnl_pct)+'</strong><small class="netlabel">Netto nach Kosten</small></div>'
      +'<div class="tright"><b>'+money(t.pnl)+'</b><small>bei '+fmt(t.amount,{maximumFractionDigits:0})+' $ Einsatz'+(multTxt(t)?' · '+multTxt(t):'')+'</small></div>'
    +'</div>'
    +spikeNote(t)
    +(t.data_issues?.length?'<div class="spike">⚠ '+t.data_issues.map(esc).join(' ')+'</div>':'')
    +'<div class="cwrap"><canvas id="tc" aria-label="Kerzenchart mit Einstieg und Ausstieg"></canvas><div id="ctip" class="ctip" hidden></div></div>'
    +'<div class="legend"><span><i class="lg-in"></i>Einstieg</span>'+(t.partial?'<span><i class="lg-tp"></i>½ verkauft bei +100 %</span>':'')+'<span><i class="lg-out '+(t.open?'openm':'')+'"></i>'+(t.open?'Letzter Kurs (offen)':'Ausstieg')+'</span><span><i class="lg-stop"></i>Stopp</span></div>'
    +unitAndPost(t)
    +'<div class="timeline">'
      +'<div class="tl tl-in"><i></i><div><b>Einstieg</b><small>'+berlin(t.t_in)+' Uhr</small></div><span>'+detailPrice(t,t.entry_price)+'</span></div>'
      +(t.partial?'<div class="tl tl-tp"><i></i><div><b>Teilverkauf ½ bei +100 %</b><small>'+berlin(t.partial.t)+' Uhr · danach Trailing 25 %</small></div><span>'+detailPrice(t,t.partial.price)+'</span></div>':'')
      +'<div class="tl tl-out '+(t.open?'openm':'')+'"><i></i><div><b>'+(t.open?'Datenende · offen (markiert)':'Ausstieg · '+esc(t.reason))+'</b><small>'+berlin(t.t_exit)+' Uhr · '+dur(t.t_in,t.t_exit)+' im Trade</small></div><span>'+detailPrice(t,t.exit_price)+'</span></div>'
    +'</div>'
    +'<div class="values">'+field('Stopp anfangs',detailPrice(t,t.stop_price))+field('Höchstkurs',detailPrice(t,t.market_peak_price??t.peak_price))+field('Hoch vs. Einstieg',(t.market_peak_price??t.peak_price)&&t.entry_price?pctTxt(100*((t.market_peak_price??t.peak_price)/t.entry_price-1)):'–')+'</div>'
    +percentNote(t)
    +'<div class="links"><button data-copy="'+esc(t.mint)+'" aria-label="Mint kopieren">⧉ '+short(esc(t.mint))+'</button>'+link('https://dexscreener.com/solana/'+t.pool,'DexScreener')+link('https://solscan.io/token/'+t.mint,'Solscan')+'</div>'
    +'<small class="mintfull">'+esc(t.mint)+'</small>'
    +(t.namesakes?'<small class="muted">Es gibt weitere Coins mit dem Namen '+esc(t.name)+'. Maßgeblich ist nur diese Adresse.</small>':'')
    +(pos>=0&&list.length>1?'<div class="tnav"><button data-tstep="1">‹ Neuer</button><button data-tstep="-1">Älter ›</button></div>':'')
  +'</div>'
  if(!$('sheet').open)$('sheet').showModal()
  $('sheet').scrollTop=0
  requestAnimationFrame(()=>drawCandles(t))
}

function unitForPrice(max){
  if(!(max>0)||max>=.01)return {scale:1,label:'$',note:''}
  const units=[[1e-6,'µ$'],[1e-9,'n$'],[1e-12,'p$'],[1e-15,'f$']]
  for(const [scale,label] of units)if(max>=scale)return {scale,label,note:'1 '+label+' = '+fmt(scale,{maximumFractionDigits:20})+' $'}
  const exponent=Math.floor(Math.log10(max))
  const scale=10**exponent
  return {scale,label:'× 10^'+exponent+' $',note:''}
}
function tradeUnit(t){
  const spikes=new Set([...(t.spike_candles||[]),...(t.post_spike_candles||[])])
  const vals=[t.entry_price,t.stop_price,t.partial?.price,t.open&&t.exit_price_before_spike?t.exit_price_before_spike:t.exit_price]
  for(const c of t.candles||[])if(!spikes.has(c[0]))vals.push(c[2])
  return unitForPrice(Math.max(0,...vals.filter(v=>Number.isFinite(v)&&v>0)))
}
function scaledNumber(p,u,digits=4){
  return fmt(Number((p/u.scale).toPrecision(digits)),{maximumSignificantDigits:digits})
}
function detailPrice(t,p){
  if(!(p>0))return coinPrice(p)
  const u=tradeUnit(t)
  return scaledNumber(p,u)+' '+u.label
}
function axisTicks(lo,hi,u){
  const a=lo/u.scale,b=hi/u.scale
  const raw=(b-a)/4
  if(!(raw>0))return []
  const mag=10**Math.floor(Math.log10(raw)),f=raw/mag
  const factors=[1,2,2.5,5,10]
  let fi=factors.findIndex(v=>f<=v)
  if(fi<0)fi=factors.length-1
  const make=step=>{
    const out=[]
    for(let i=Math.ceil(a/step-1e-9);i*step<=b+step*1e-9&&out.length<20;i++)out.push(Number((i*step).toPrecision(12)))
    return out
  }
  let out=make(factors[fi]*mag)
  if(out.length<3&&fi>0)out=make(factors[fi-1]*mag)
  return out.map(v=>v*u.scale)
}

let chartState=null
function drawCandles(t){
  const cv=$('tc')
  if(!cv)return
  const cs=t.candles||[]
  const W=cv.parentElement.clientWidth,Hh=Math.round(Math.min(380,Math.max(290,W*.92)))
  const dpr=Math.min(2.5,devicePixelRatio||1)
  cv.width=W*dpr;cv.height=Hh*dpr;cv.style.width=W+'px';cv.style.height=Hh+'px'
  const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0)
  if(cs.length<2){g.fillStyle='#b0b9cf';g.font='13px sans-serif';g.fillText('Keine Kerzen für diesen Trade gespeichert.',14,Hh/2);return}
  const spikes=new Set([...(t.spike_candles||[]),...(t.post_spike_candles||[])])
  const u=tradeUnit(t)
  const exitShown=t.open&&t.exit_price_before_spike?t.exit_price_before_spike:t.exit_price
  const levels=[t.entry_price,t.stop_price,t.partial?.price,exitShown].filter(v=>v>0)
  const ok=cs.filter(c=>!spikes.has(c[0]))
  let lo=Math.min(...ok.map(c=>c[3]),...levels),hi=Math.max(...ok.map(c=>c[2]),...levels)
  const span=(hi-lo)||hi*.1||1
  lo=Math.max(0,lo-span*.2);hi+=span*.2
  const yticks=axisTicks(lo,hi,u)
  const tickText=p=>scaledNumber(p,u,6)
  g.font='10px Inter,-apple-system,sans-serif'
  const axisWidth=Math.max(30,g.measureText(u.label).width,...yticks.map(p=>g.measureText(tickText(p)).width))
  const padL=8,padR=Math.ceil(axisWidth+16),padT=30,padB=26
  const plotRight=W-padR,bottom=Hh-padB
  const start=padL+6,end=plotRight-22
  const ph=Hh-padT-padB
  const step=(end-start)/cs.length,bw=Math.max(1.2,Math.min(11,step*.66))
  const idx=x=>{let k=cs.findIndex(c=>c[0]+(t.bucket_s||60)>x);if(k<0)k=cs.length-1;return k}
  const X=i=>start+i*step+step/2
  const Y=p=>padT+ph*(1-(p-lo)/(hi-lo))
  chartState={t,cs,step,W,Hh,padL:start,padR,padT,padB,spikes,unit:u,labels:[]}
  const paint=progress=>{
    g.clearRect(0,0,W,Hh)
    const bg=g.createLinearGradient(0,0,0,Hh);bg.addColorStop(0,'#141a2c');bg.addColorStop(1,'#0b0e18')
    g.fillStyle=bg;g.fillRect(0,0,W,Hh)
    const iIn=idx(t.t_in),iOut=idx(t.t_exit)
    const post=cs.filter(c=>c[0]>t.t_exit)
    const boundary=Math.min(plotRight,X(iOut)+step/2)
    g.fillStyle=t.pnl>=0?'#3ee6a40d':'#ff6b860d'
    g.fillRect(X(iIn)-step/2,padT,X(iOut)-X(iIn)+step,ph)
    if(post.length){
      g.fillStyle='#9aa6c20d';g.fillRect(boundary,padT,plotRight-boundary,ph)
      g.save();g.setLineDash([3,4]);g.strokeStyle='#9aa6c255';g.lineWidth=1
      g.beginPath();g.moveTo(boundary,padT);g.lineTo(boundary,bottom);g.stroke();g.restore()
      g.font='bold 9px Inter,-apple-system,sans-serif';g.fillStyle='#9aa6c2';g.textBaseline='middle'
      if(plotRight-boundary>=g.measureText('Nach Ausstieg').width+6){
        g.textAlign='center';g.fillText('Nach Ausstieg',(boundary+plotRight)/2,padT-15)
      }else{
        g.textAlign='right';g.fillText('Nach Ausstieg',plotRight-2,padT-15)
      }
    }
    g.font='bold 10px Inter,-apple-system,sans-serif';g.fillStyle='#b0b9cf';g.textAlign='left';g.textBaseline='middle'
    g.fillText(u.label,plotRight+8,padT-15)
    g.font='10px Inter,-apple-system,sans-serif';g.textBaseline='middle'
    for(const p of yticks){
      const y=Y(p)
      g.strokeStyle='#ffffff0d';g.lineWidth=1;g.beginPath();g.moveTo(padL,y);g.lineTo(plotRight+3,y);g.stroke()
      g.fillStyle='#9aa6c2';g.textAlign='left';g.fillText(tickText(p),plotRight+8,y)
    }
    g.beginPath();g.strokeStyle='#ffffff14';g.moveTo(plotRight+3,padT);g.lineTo(plotRight+3,bottom);g.stroke()
    g.textAlign='center';g.fillStyle='#9aa6c2'
    const ticks=Math.min(4,cs.length-1)
    let lastTime=''
    for(let k=0;k<=ticks;k++){
      const i=Math.round(k*(cs.length-1)/ticks),tm=clock(cs[i][0])
      if(tm===lastTime)continue
      g.fillText(tm,Math.min(plotRight-15,Math.max(padL+15,X(i))),Hh-padB/2)
      lastTime=tm
    }
    if(t.stop_price>0){
      g.save();g.setLineDash([5,4]);g.strokeStyle='#ff6b86aa';g.lineWidth=1.2
      g.beginPath();g.moveTo(padL,Y(t.stop_price));g.lineTo(plotRight,Y(t.stop_price));g.stroke();g.restore()
    }
    if(t.entry_price>0){
      g.save();g.setLineDash([2,4]);g.strokeStyle='#63f5bc66';g.lineWidth=1
      g.beginPath();g.moveTo(X(iIn),Y(t.entry_price));g.lineTo(plotRight,Y(t.entry_price));g.stroke();g.restore()
    }
    const n=Math.ceil(cs.length*progress)
    for(let i=0;i<n;i++){
      const c=cs[i],x=X(i),spike=spikes.has(c[0]),after=c[0]>t.t_exit
      const col=spike?'#ffcb83':c[4]>=c[1]?'#2fe0a0':'#ff5f7d'
      g.save()
      if(after)g.globalAlpha=.42
      g.shadowColor=col;g.shadowBlur=after?0:spike?14:5
      g.strokeStyle=col;g.lineWidth=1.2
      g.beginPath()
      const clampY=y=>Math.max(padT+2,Math.min(bottom,y))
      if(spike){g.moveTo(x,padT+2);g.lineTo(x,clampY(Y(c[3])))}
      else{g.moveTo(x,clampY(Y(c[2])));g.lineTo(x,clampY(Y(c[3])))}
      g.stroke()
      const yo=clampY(Y(c[1])),yc=spike?padT+4:clampY(Y(c[4]))
      g.fillStyle=col
      roundRect(g,x-bw/2,Math.min(yo,yc),bw,Math.max(1.5,Math.abs(yc-yo)),Math.min(2,bw/3));g.fill()
      g.restore()
      if(spike){
       g.fillStyle='#ffcb83';g.font='bold 10px Inter,sans-serif';g.textAlign='right'
       const sw=g.measureText('⚠ Ausreißer').width
       const sx=Math.min(plotRight-2,Math.max(padL+65,x-8))
       g.fillText('⚠ Ausreißer',sx,padT+12)
       chartState.labels.push({x:sx-sw,y:padT+5,w:sw,h:14})
     }
    }
    if(progress<1)return
    // Beschriftungen der Linien bleiben im Chart; die rechte Spalte enthält nur Kurswerte.
    const lineLabels=[]
    if(t.entry_price>0)lineLabels.push({text:'Einstieg',y:Y(t.entry_price),color:'#63f5bc',bg:'#0f2e24'})
    if(t.stop_price>0)lineLabels.push({text:'Stopp −20 %',y:Y(t.stop_price),color:'#ff899d',bg:'#3a1622'})
    if(lineLabels.length===2&&Math.abs(lineLabels[0].y-lineLabels[1].y)<16){
      lineLabels[0].y-=8
      lineLabels[1].y=Math.max(lineLabels[1].y+8,lineLabels[0].y+16)
    }
    for(const l of lineLabels){
      g.font='bold 9px Inter,-apple-system,sans-serif'
      const w=g.measureText(l.text).width+16
      const y=Math.max(padT+7,Math.min(bottom-7,l.y))
      tag(g,l.text,plotRight-w-1,y,l.color,l.bg,w)
      chartState.labels.push({x:plotRight-w+1,y:y-7,w:w-6,h:14})
    }
    if(progress>=1){
      const points=[]
      if(t.entry_price>0)points.push([X(iIn),Y(t.entry_price)])
      if(t.partial)points.push([X(idx(t.partial.t)),Y(t.partial.price)])
      if(exitShown>0)points.push([X(iOut),Y(exitShown)])
      for(const [x,y] of points)chartState.labels.push({x:x-6,y:y-6,w:12,h:12})
    }
    if(t.entry_price>0)marker(g,X(iIn),Y(t.entry_price),'up','#63f5bc','EINSTIEG')
    if(t.partial)diamond(g,X(idx(t.partial.t)),Y(t.partial.price))
    if(exitShown>0)marker(g,X(iOut),Y(exitShown),'down',t.open?'#c3b2ff':t.pnl>=0?'#63f5bc':'#ff899d',t.open?'OFFEN':t.pnl>=0?'EXIT +':'EXIT −')
  }
  paint(1)
}
function roundRect(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function tag(g,text,x,y,color,bg,w){
  g.save();g.font='bold 9px Inter,-apple-system,sans-serif';g.textAlign='left';g.textBaseline='middle'
  g.fillStyle=bg;roundRect(g,x+2,y-7,w-8,14,4);g.fill()
  g.fillStyle=color;g.fillText(text,x+6,y+.5);g.restore()
}
function chartLabel(g,candidates,color,label){
  const st=chartState
  g.save();g.font='bold 9px Inter,-apple-system,sans-serif';g.textAlign='center';g.textBaseline='middle'
  const w=g.measureText(label).width+10,h=14
  const left=8,right=st.W-st.padR-3,top=3,bottom=st.Hh-st.padB-3
  const boxes=candidates.map(([x,y])=>({
    x:Math.max(left,Math.min(right-w,x-w/2)),
    y:Math.max(top,Math.min(bottom-h,y-h/2)),w,h
  }))
  const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.w+2,b.x+b.w)-Math.max(a.x-2,b.x))*Math.max(0,Math.min(a.y+a.h+2,b.y+b.h)-Math.max(a.y-2,b.y))
  const score=a=>st.labels.reduce((sum,b)=>sum+overlap(a,b),0)
  let best=boxes[0],bestScore=Infinity
  for(const b of boxes){const sc=score(b);if(sc<bestScore){best=b;bestScore=sc}if(sc===0)break}
  st.labels.push(best)
  g.fillStyle=color;roundRect(g,best.x,best.y,w,h,7);g.fill()
  g.fillStyle='#07120d';g.fillText(label,best.x+w/2,best.y+h/2+.5)
  g.restore()
}
function marker(g,x,y,dir,color,label){
  let s=dir==='up'?1:-1
  const st=chartState,bottom=st.Hh-st.padB
  y=Math.max(st.padT,Math.min(bottom,y))
  if(s>0&&y+34>bottom)s=-1
  else if(s<0&&y-34<4)s=1
  g.save()
  g.shadowColor=color;g.shadowBlur=16;g.fillStyle=color
  g.beginPath();g.arc(x,y,4.5,0,Math.PI*2);g.fill()
  const by=y+s*14
  g.beginPath();g.moveTo(x,by-s*6);g.lineTo(x-6,by+s*5);g.lineTo(x+6,by+s*5);g.closePath();g.fill()
  g.restore()
  g.save();g.font='bold 9px Inter,-apple-system,sans-serif'
  const w=g.measureText(label).width+10
  g.restore()
  const lx=dir==='up'&&s>0?x+w/2+12:x
  chartLabel(g,[[lx,by+s*15],[x,y-s*29],[x+w/2+12,y],[x-w/2-12,y],[lx,by+s*32],[x,y-s*46]],color,label)
}
function diamond(g,x,y){
  g.save();g.shadowColor='#ffd27a';g.shadowBlur=16;g.fillStyle='#ffd27a'
  g.beginPath();g.moveTo(x,y-7);g.lineTo(x+7,y);g.lineTo(x,y+7);g.lineTo(x-7,y);g.closePath();g.fill()
  g.restore()
  chartLabel(g,[[x,y-19],[x+27,y-12],[x+27,y+12],[x,y+21],[x,y-35],[x-30,y-19],[x+30,y-19]],'#ffd27a','½ TP')
}
function chartTouch(e){
  const st=chartState,cv=$('tc'),tip=$('ctip')
  if(!st||!cv||!tip)return
  const r=cv.getBoundingClientRect()
  const px=(e.touches?e.touches[0].clientX:e.clientX)-r.left
  const i=Math.max(0,Math.min(st.cs.length-1,Math.floor((px-st.padL)/st.step)))
  const c=st.cs[i],change=100*(c[4]/st.t.entry_price-1)
  tip.hidden=false
  tip.innerHTML='<b>'+clock(c[0])+'</b>'+(c[0]>st.t.t_exit?' · nach Ausstieg':'')+' · '+detailPrice(st.t,c[4])
    +'<div class="'+(change<0?'down':'up')+'">Kurs ggü. Einstieg: '+pctTxt(change)+'</div>'
    +(st.spikes.has(c[0])?'<div>⚠ Daten-Ausreißer</div>':'')
  tip.style.maxWidth=(r.width-st.padR-8)+'px'
  tip.style.left=Math.max(4,Math.min(r.width-st.padR-tip.offsetWidth-4,px-60))+'px'
}
document.addEventListener('pointerdown',e=>{if(e.target.id==='tc')chartTouch(e)})
document.addEventListener('pointermove',e=>{if(e.target.id==='tc'&&e.buttons)chartTouch(e)})
addEventListener('resize',()=>{if(H.current&&$('sheet').open&&$('tc'))drawCandles(H.current)})

const baseNavigate=navigate
navigate=function(i){
  baseNavigate(i)
  $('history').hidden=i!==3
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',+b.dataset.tab===i))
  if(i===3){renderHistory();loadHistory()}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  const d=b.dataset
  if(d.trade)openTrade(d.trade)
  if(d.hfilter){H.filter=d.hfilter;renderHistory()}
  if(d.hsort!=null){H.sort=H.sort==='neu'?'beste':'neu';renderHistory()}
  if(d.hstrat){H.strategy=d.hstrat;renderHistory()}
  if(d.tstep&&H.current){
    const list=strat()?.trades||[],k=list.findIndex(x=>x.id===H.current.id)+Number(d.tstep)
    if(list[k])openTrade(list[k].id)
  }
})
loadHistory()
setInterval(loadHistory,60000)
}()
;
