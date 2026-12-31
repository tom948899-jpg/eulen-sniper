'use strict'
const $=id=>document.getElementById(id)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const fmt=(x,opts={})=>x==null?'–':Number(x).toLocaleString('de-DE',opts)
const usd=x=>x==null?'–':fmt(x,{maximumSignificantDigits:5})+' $'
const pnl=x=>x==null?'–':`<span class="${x<0?'down':'up'}">${fmt(x,{signDisplay:'exceptZero',maximumFractionDigits:2})} $</span>`
const short=x=>x.slice(0,5)+'…'+x.slice(-4)
const now=()=>Date.now()/1000
const age=t=>!t?'unbekannt':now()-t>=86400?Math.floor((now()-t)/86400)+' T':now()-t>=3600?Math.floor((now()-t)/3600)+' Std.':Math.max(0,Math.floor((now()-t)/60))+' Min.'
const berlin=t=>new Date(t*1000).toLocaleString('de-DE',{timeZone:'Europe/Berlin',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
const field=(key,value)=>`<div><small>${key}</small>${value}</div>`
const link=(url,title)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${title} ↗</a>`
let data,tab=0,filter,manualFilter=false,selected,markets=new Map(),fetchError='',tickError=''
async function api(url,body,timeout=10000){
  const res=await fetch(url,{signal:AbortSignal.timeout(timeout),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
  if(!res.ok)throw Error('Dienst nicht erreichbar (HTTP '+res.status+')')
  return res.json()
}
function coinPrice(x){
  if(!(x>0 && x<.01))return usd(x)
  const [digits,exp]=Number(x).toExponential(3).split('e')
  const zeros=-Number(exp)-1
  if(Number(exp)>=-2)return usd(Number(x.toPrecision(4)))
  return '0,0'+String(zeros).replace(/./g,n=>'₀₁₂₃₄₅₆₇₈₉'[n])+digits.replace('.','').replace(/0+$/,'')+' $'
}
let chartId=0
function chart(points,large=false){
  if(points.length<2)return large?'<p class="muted">Noch kein Kursverlauf verfügbar.</p>':''
  const lo=Math.min(...points),hi=Math.max(...points)
  const path=points.map((p,i)=>(i?'L':'M')+(100*i/(points.length-1)).toFixed(2)+' '+(46-42*(p-lo)/(hi-lo||1)).toFixed(2)).join('')
  const id="fill"+ ++chartId
  return `<svg role="img" aria-label="Kursverlauf" class="chart ${large?'large':''} ${points.at(-1)>=points[0]?'up':'down'}" viewBox="0 0 100 50" preserveAspectRatio="none"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".36"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path fill="url(#${id})" d="${path} L100 50H0Z"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`
}
function market(s){
  const tick=markets.get(s.mint)
  const d=tick && now()-tick.time<50?tick:s.dex
  return {...d,liquidity_usd:d.liquidity_usd!=null&&d.liquidity_usd!==''&&Number.isFinite(Number(d.liquidity_usd))&&Number(d.liquidity_usd)>=0?Number(d.liquidity_usd):null,pair_created:d.pair_created||s.dex.pair_created}
}
function change(s){
  const price=market(s).price_usd??s.sparkline.at(-1)
  return price>0&&s.entry_price>0?100*(price/s.entry_price-1):null
}
const percent=x=>fmt(x,{maximumFractionDigits:1,signDisplay:'exceptZero'})+' %'
function checkRow(label,value,ok){
  return `<div class="test"><b class="${ok==null?'unknown':ok?'up':'down'}">${ok==null?'?':ok?'✓':'✕'}</b>${label}<span>${value}</span></div>`
}
function checks(s){
  const d=market(s),liq=d.liquidity_usd,t=s.created||d.pair_created/1000,c=change(s)
  return checkRow('Liquidität',liq!=null?usd(liq):'unbekannt',liq!=null?liq>=5000:null)
    +checkRow('Pool-Alter',age(t),t?now()-t>=180&&now()-t<=420:null)
    +checkRow('Kurs seit Signal',c==null?'unbekannt':percent(c),c==null?null:c<=50&&c>=0)
}
function warning(s){
  const d=market(s),warnings=[]
  if(d.liquidity_usd==null)warnings.push('Liquidität unbekannt')
  else if(d.liquidity_usd<5000)warnings.push('<b class="down">Liquidität unter 5.000 $</b>')
  if(s.source==='live'&&s.status!=='geschlossen'&&now()-s.last_tick>180)warnings.push('Live-Status veraltet')
  if(s.t_in&&(now()-s.t_in>1800||s.entry_price&&d.price_usd>s.entry_price*1.5))warnings.push('Nicht hinterherkaufen')
  return warnings.map(w=>`<span>⚠ ${w}</span>`).join('')
}
function card(s,big=false){
  const d=market(s),hue=[...s.mint].reduce((a,c)=>(a*31+c.charCodeAt(0))%360,0)
  const image=/^https:\/\//.test(d.image)?`<img alt="" src="${esc(d.image)}">`:''
  const price=d.price_usd??s.sparkline.at(-1)
  const url=/^https:\/\/dexscreener\.com\//.test(d.dex_url)?d.dex_url:'https://dexscreener.com/solana/'+s.mint
  const c=change(s)
  const delay=Math.max(0,Math.floor((now()-s.t_in)/3600))
  return `<div class="row"><div class="avatar ${esc(s.status)}" style="--h:${hue}">${esc(s.symbol.slice(0,2).toUpperCase())}${image}</div>
  <div class="grow"><strong>${esc(s.name)}</strong><small>${s.source==='live'?'Live-Vorschlag':'Papier'} · ${age(s.t_in)}</small></div>
  <span class="chip ${esc(s.status)}">${esc(s.status)}</span></div>
  ${s.source==='paper'?`<div class="delay">◷ Papier · verspätet (${delay?delay+' Std.':age(s.t_in)})</div>`:''}
  <div class="row price"><div class="grow"><small>${d.price_usd==null?'Letzter Signalpreis':d.time?'Live-Preis':'Preis bei Aktualisierung'}</small><strong>${coinPrice(price)}</strong></div>
  ${c==null?'':`<span class="delta ${c<0?'down':'up'}">${percent(c)}<small>seit Einstieg</small></span>`}</div>
  ${chart(s.sparkline,big)}
  <div class="values">${field('Market Cap',usd(d.market_cap))}${field('Liquidität',d.liquidity_usd!=null?usd(d.liquidity_usd):'unbekannt')}${field('Papier-PnL',pnl(s.paper_pnl))}
  ${field('Einstieg',coinPrice(s.entry_price))}${field('Stop',coinPrice(s.suggested_stop))}${field('TP',coinPrice(s.suggested_tp))}</div>
  <small>${esc(s.strategy)} · ${s.source==="paper"?"Vorwärtstest":esc(s.hinweis)}${s.safety_warning?' · ⚠ '+esc(s.safety_warning):''} ${s.status==='geschlossen'?'· '+esc(s.reason):''}</small>
  <div class="warning">${warning(s)}</div>
  <div class="links"><button data-copy="${esc(s.mint)}" aria-label="Mint kopieren">⧉ ${short(esc(s.mint))}</button>${link(url,'DexScreener')}${link('https://solscan.io/token/'+s.mint,'Solscan')}</div>
  ${big?`<small>${esc(s.mint)}</small>${s.t_in?`<p>Signal ${berlin(s.t_in)} · Zeitlimit ${berlin(s.hold_until)} Uhr (Berlin)<br>Hoch ${coinPrice(s.peak_price)} · TP für ${fmt(100*(data?.quellen.find(q=>q.strategy===s.strategy)?.rules.tp_frac??.5))} %</p>`:''}`:`<div class="actions"><button class="buy" data-buy data-open="${esc(s.id)}">Kaufen</button><button data-open="${esc(s.id)}">Details</button></div>`}`
}
function hero(q){
  const v=q.stats
  const closed=data.signals.filter(s=>s.source==='paper'&&s.strategy===q.strategy&&s.status==='geschlossen')
  const rate=closed.length&&closed.length===v.closed?100*closed.filter(s=>s.paper_pnl>0).length/v.closed:null
  const share=v.total>0&&v.top_share>0?100*v.top_share:null
  return `<div class="hero"><small>Papier-PnL · ${esc(q.strategy)} · ${esc(q.cost)}</small>
    <div class="summary"><strong>${pnl(v.total)}</strong><div class="metrics">
    <span>${v.closed} geschlossen</span><span>${v.open} offen</span>${rate==null?'':`<span>${fmt(rate,{maximumFractionDigits:1})} % Treffer</span>`}</div></div>
    ${v.trades?`<div class="contribution">Davon ${pnl(v.top_pnl)} aus einem Trade (${esc(v.top_name?.split('/')[0].trim())}) ${share?`<b>${fmt(share,{maximumFractionDigits:1})} %</b>`:''}</div>
    ${share?`<div class="bar"><i style="width:${Math.min(100,share)}%"></i></div>`:''}`:''}
    <small>Realisiert ${pnl(v.closed_pnl)} · Offen (markiert) ${pnl(v.open_pnl)}</small></div>`
}
function render(animate=false){
  if(!data)return
  const stale=now()-data.generated_at>180
  $('stamp').classList.toggle('online',!!data.live_pages&&!stale)
  $('stamp').textContent=(data.live_pages&&!stale?'Live':'Stand')+' · '+berlin(data.generated_at)
  $('notice').textContent=[fetchError,...data.warnings,tickError,stale?'Datenstand älter als 3 Minuten':''].filter(Boolean).join(' · ')
  const opened=data.signals.filter(s=>s.status!=='geschlossen')
  const groups={live:opened.filter(s=>s.source==='live'&&now()-s.last_tick<=180&&now()<s.hold_until),
    offen:opened,neu:opened.filter(s=>s.status==='neu'),geschlossen:data.signals.filter(s=>s.status==='geschlossen')}
  if(!manualFilter)filter=groups.live.length?'live':'offen'
  $('feed').innerHTML=data.quellen.map(hero).join('')+`<div class="tabs">${Object.entries({live:'Live',offen:'Offen',neu:'Neu',geschlossen:'Geschlossen'}).map(([k,v])=>`<button data-filter="${k}" aria-pressed="${filter===k}" class="${filter===k?'active':''}">${v} <b>${groups[k].length}</b></button>`).join('')}</div>
  <div class="grid ${animate?'enter':''}">${groups[filter].map((s,i)=>`<article style="--i:${Math.min(i,6)}">${card(s)}</article>`).join('')||'<div class="panel empty"><strong>◎</strong>Keine passenden Signale.<small>Andere Filter prüfen oder die nächste Aktualisierung abwarten.</small></div>'}</div><small>Keine Anlageberatung.</small>`
}
async function load(){
  try{
    const next=await api('./signals.json?t='+Date.now())
    if(!Array.isArray(next.signals)||!next.quellen?.length)throw Error()
    const initial=!data
    data=next
    fetchError=''
    render(initial)
  }catch{
    fetchError='Signale konnten nicht aktualisiert werden.'
    if(!data)$('feed').textContent='Noch keine Daten. Nächster Versuch in 30 Sekunden.'
    $('notice').textContent=fetchError
  }
  setTimeout(load,30000)
}
const priceCooldown=new Map()
function recordTick(mint,next,changes){
  const old=markets.get(mint)?.price_usd
  if(old&&next.price_usd&&old!==next.price_usd)changes.set(mint,next.price_usd>old?'--mint':'--red')
  markets.set(mint,next)
}
async function fallbackPrices(mints,changes){
  const ids=mints.join(',')
  const sources=[
    {name:'jup-lite',url:'https://lite-api.jup.ag/price/v3?ids='+ids,parse:d=>{
      if(!d||typeof d!=='object'||Array.isArray(d)||d.code||d.error)throw Error('Ungültige Kursdaten')
      return mints.filter(m=>d[m]).map(m=>({mint:m,price:d[m].usdPrice,liquidity:d[m].liquidity}))
    }},
    {name:'jup',url:'https://api.jup.ag/price/v3?ids='+ids,parse:d=>{
      if(!d||typeof d!=='object'||Array.isArray(d)||d.code||d.error)throw Error('Ungültige Kursdaten')
      return mints.filter(m=>d[m]).map(m=>({mint:m,price:d[m].usdPrice,liquidity:d[m].liquidity}))
    }},
    {name:'gecko',url:'https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/'+ids,parse:d=>{
      if(!Array.isArray(d?.data))throw Error('Ungültige Kursdaten')
      return d.data.map(t=>({mint:t.attributes.address,price:t.attributes.price_usd,liquidity:t.attributes.total_reserve_in_usd,cap:t.attributes.market_cap_usd||t.attributes.fdv_usd})).filter(t=>mints.includes(t.mint))
    }}
  ]
  const available=sources.filter(s=>(priceCooldown.get(s.name)||0)<=Date.now())
  const order=[...available,...sources.filter(s=>!available.includes(s))]
  for(const source of order){
    try{
      const rows=source.parse(await api(source.url,undefined,6000))
      const signals=new Map((data?.signals||[]).map(s=>[s.mint,s]))
      for(const row of rows){
        const previous=markets.get(row.mint)||signals.get(row.mint)?.dex||{}
        const price=Number(row.price)
        recordTick(row.mint,{...previous,time:now(),price_usd:Number.isFinite(price)&&price>0?price:previous.price_usd??null,
          market_cap:row.cap??previous.market_cap??null,liquidity_usd:row.liquidity??null},changes)
      }
      priceCooldown.delete(source.name)
      return true
    }catch{priceCooldown.set(source.name,Date.now()+30000)}
  }
  return false
}
async function ticks(){
  const mints=[...new Set((data?.signals||[]).map(s=>s.mint))]
  const changes=new Map()
  tickError=''
  let dexFailed=false
  for(let i=0;i<mints.length;i+=30){
    const batch=mints.slice(i,i+30)
    try{
      if(dexFailed)throw Error('DexScreener nicht erreichbar')
      const response=await api('https://api.dexscreener.com/latest/dex/tokens/'+batch.join(','))
      if(!response||!Object.prototype.hasOwnProperty.call(response,'pairs')||(response.pairs!=null&&!Array.isArray(response.pairs)))throw Error('Ungültige Kursdaten')
      const {pairs}=response
      const seen=new Set()
      for(const p of (pairs||[]).filter(p=>p.chainId==='solana').sort((a,b)=>(b.liquidity?.usd||0)-(a.liquidity?.usd||0))){
        const mint=p.baseToken.address,price=Number(p.priceUsd)
        if(seen.has(mint)||!price)continue
        seen.add(mint)
        recordTick(mint,{time:now(),price_usd:price,market_cap:p.marketCap||p.fdv,liquidity_usd:p.liquidity?.usd,image:p.info?.imageUrl,pair_created:p.pairCreatedAt,dex_url:p.url},changes)
      }
    }catch{
      dexFailed=true
      if(!await fallbackPrices(batch,changes))tickError='Live-Preise nicht erreichbar'
    }
  }
  render()
  if(selected&&$('sheet').open){$('overview').innerHTML=card(selected,true);$('marketChecks').innerHTML=checks(selected)}
  document.querySelectorAll('.price strong').forEach(el=>{
    const color=changes.get(el.closest('article,#overview')?.querySelector('[data-copy]')?.dataset.copy)
    if(color){el.style.setProperty('--flash','var('+color+')');el.classList.add('tick')}
  })
  setTimeout(ticks,15000)
}
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement)e.target.remove()},true)
function navigate(i){
  tab=i
  if(i!==2)$('wallet').replaceChildren()
  ;['feed','coins','wallet'].forEach((key,j)=>$(key).hidden=i!==j)
  document.querySelectorAll('nav button').forEach((b,j)=>b.classList.toggle('active',i===j))
  if(i===2)walletView()
  if(i===1)coinsView()
  scrollTo(0,0)
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!b)return
  const d=b.dataset
  if(d.tab!=null){$('sheet').close();$('detail').replaceChildren();navigate(+d.tab)}
  if(d.filter){manualFilter=true;filter=d.filter;render(true)}
  if(d.open)openCoin(data?.signals.find(s=>s.id===d.open)||savedCoin(d.open),d.buy!=null)
  if(d.copy){
    try{await navigator.clipboard.writeText(d.copy);b.textContent='Kopiert ✓'}
    catch{b.textContent=d.copy}
  }
})
$('close').onclick=()=>$('sheet').close()
load().then(ticks)
