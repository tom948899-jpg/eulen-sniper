'use strict'
const SOL='So11111111111111111111111111111111111111112'
const JUP='https://lite-api.jup.ag/swap/v1/'
const MAIN='https://solana.rpc.sentio.xyz'
const FALLBACK_RPC='https://xrpc.sh/rpc/solana'
const PUBLICNODE='https://solana-rpc.publicnode.com'
const OFFICIAL_RPC='https://api.mainnet-beta.solana.com'
const TOKEN_RPCS=[MAIN,FALLBACK_RPC]
const RPCS=[PUBLICNODE,MAIN,FALLBACK_RPC,'https://solana-rpc.blockreq.com/v1/rpc/public','https://solana.api.pocket.network/',OFFICIAL_RPC]
const rpcCooldown=new Map()
const programs=['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']
function stored(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
}
// Standard-Einsatz 31.12.2026 (Tom: "25 pro Trade bis 40"): etwa 25 € statt vorher 40 €. Der SOL-Betrag wird live aus dem
// SOL/EUR-Kurs berechnet, bis Tom selbst einen Betrag speichert (settings.customAmount).
const DEFAULT_EUR=25
const PRESET_EUR=[25,30,40]
const MAX_PRESET_EUR=40
const FALLBACK_SOL_EUR=55
let solEur=null,solEurAt=0
let settings=stored('eulen-settings',{amount:.05,slip:3,rpc:''})
if(!settings||typeof settings!=='object')settings={amount:.05,slip:3,rpc:''}
const usesDefaultEur=()=>!settings.customAmount&&(settings.amount==null||Number(settings.amount)===0.05||settings.eurDefault===true)
const defaultSol=()=>{
  const price=solEur||FALLBACK_SOL_EUR
  return (Math.round(DEFAULT_EUR/price*10000)/10000).toFixed(4)
}
// Merken: nach dem Umrechnen ist settings.amount nicht mehr 0,05, der Standard soll aber weiter live nachgefuehrt werden.
let defaultEurActive=usesDefaultEur()
if(defaultEurActive)settings.amount=defaultSol()
const eurToSol=eur=>{
  const price=solEur||FALLBACK_SOL_EUR
  return (Math.round(eur/price*10000)/10000).toFixed(4)
}
// Schnellwahl 25 / 30 / 40 € (40 € ist die hoechste Voreinstellung). Betrifft nur das Eingabefeld dieses Kaufs.
function presetButtons(){
  return '<small>Schnellwahl · Euro</small><div class="row choices presets">'+PRESET_EUR.filter(e=>e<=MAX_PRESET_EUR).map(e=>
    '<button type="button" data-eur-preset="'+e+'">'+e+' €</button>').join('')+'</div>'
}
function bindPresets(root,invalidate){
  if(!root||typeof root.querySelectorAll!=='function')return
  root.querySelectorAll('[data-eur-preset]').forEach(b=>b.onclick=()=>{
    const a=$('amount')
    if(!a)return
    a.value=eurToSol(Number(b.dataset.eurPreset))
    a.dataset.touched='1'
    a.dataset.presetEur=b.dataset.eurPreset
    refreshEurLabels()
    if(invalidate)invalidate()
  })
}
function eurText(sol){
  const v=Number(String(sol).trim().replace(',','.'))
  if(!Number.isFinite(v)||v<=0)return ''
  if(!solEur)return '€-Wert wird geladen'
  return 'ca. '+(v*solEur).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' €, 1 SOL = '+solEur.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'
}
function refreshEurLabels(){
  if(typeof document.querySelectorAll!=='function')return
  document.querySelectorAll('[data-eur]').forEach(el=>{
    const input=document.getElementById(el.dataset.eur)
    el.textContent=input?eurText(input.value):''
  })
  document.querySelectorAll('[data-default-eur]').forEach(el=>{
    el.textContent=defaultEurActive?'Standard: etwa '+DEFAULT_EUR+' € pro Kauf'+(solEur?' ('+defaultSol().replace('.',',')+' SOL)':''):''
  })
}
async function loadSolEur(){
  if(solEur&&Date.now()-solEurAt<300000)return solEur
  const sources=[
    ['https://api.coinbase.com/v2/prices/SOL-EUR/spot',d=>Number(d?.data?.amount)],
    ['https://api.kraken.com/0/public/Ticker?pair=SOLEUR',d=>Number(d?.result?.SOLEUR?.c?.[0])],
    ['https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=eur',d=>Number(d?.solana?.eur)],
  ]
  for(const [url,pick] of sources){
    try{
      const v=pick(await api(url,undefined,6000))
      if(Number.isFinite(v)&&v>1&&v<100000){
        solEur=v;solEurAt=Date.now()
        if(defaultEurActive)settings.amount=defaultSol()
        if(typeof document.querySelectorAll!=='function'){refreshEurLabels();return solEur}
        document.querySelectorAll('input#amount').forEach(input=>{
          if(defaultEurActive&&input.dataset.touched!=='1')input.value=settings.amount
        })
        refreshEurLabels()
        return solEur
      }
    }catch{}
  }
  refreshEurLabels()
  return solEur
}
let provider,owner='',session=0,busy=false
const trades=()=>stored('eulen-'+owner,[])
const spent=mint=>trades().filter(t=>t.mint===mint).reduce((a,t)=>a+BigInt(t.lamports),0n)
const units=(n,d)=>fmt(Number(n)/10**d,{maximumSignificantDigits:9})
function lamports(input){
  const value=String(input).trim().replace(',','.')
  if(!/^\d+(\.\d{1,9})?$/.test(value))throw Error('SOL-Betrag mit maximal 9 Nachkommastellen eingeben.')
  const [whole,fraction='']=value.split('.')
  const n=BigInt(whole)*1000000000n+BigInt(fraction.padEnd(9,'0'))
  if(n<=0n||n>18446744073709551615n)throw Error('Ungültiger Betrag')
  return n
}
async function rpc(method,...params){
  const sending=method==='sendTransaction'
  let urls=settings.rpc?[settings.rpc]:method==='getTokenAccountsByOwner'?[...TOKEN_RPCS]:
    sending?[PUBLICNODE,OFFICIAL_RPC,MAIN,FALLBACK_RPC,...RPCS.slice(3,5)]:[...RPCS]
  if(!settings.rpc&&!sending){
    const time=Date.now()
    const healthy=urls.filter(u=>(rpcCooldown.get(method+'|'+u)||0)<=time)
    const cooling=urls.filter(u=>(rpcCooldown.get(method+'|'+u)||0)>time)
    urls=method==='getTokenAccountsByOwner'&&healthy.length?healthy:[...healthy,...cooling]
  }
  let last
  for(const url of urls){
    try{
      const body={jsonrpc:'2.0',id:1,method,params}
      const r=sending?await api(url,body):await api(url,body,6000)
      if(r.error)throw Error(r.error.message)
      if(!Object.prototype.hasOwnProperty.call(r,'result'))throw Error('Ungültige RPC-Antwort')
      if(method==='getTokenAccountsByOwner'){
        if(!Array.isArray(r.result?.value)||r.result.value.some(item=>{
          const info=item?.account?.data?.parsed?.info
          return !info?.mint||!/^\d+$/.test(String(info.tokenAmount?.amount))||!Number.isInteger(info.tokenAmount?.decimals)
        }))throw Error('Ungültige Bestandsdaten')
      }
      rpcCooldown.delete(method+'|'+url)
      return r.result
    }catch(e){
      last=e
      if(!sending)rpcCooldown.set(method+'|'+url,Date.now()+60000)
    }
  }
  throw last
}
function addBalance(map,mint,amount,decimals){
  map.set(mint,{amount:(map.get(mint)?.amount||0n)+BigInt(amount),decimals})
}
async function balances(address){
  const map=new Map()
  try{
    const list=await Promise.all(programs.map(programId=>rpc('getTokenAccountsByOwner',address,{programId},{encoding:'jsonParsed'})))
    for(const {value} of list)for(const item of value){
      const {mint,tokenAmount:t}=item.account.data.parsed.info
      addBalance(map,mint,t.amount,t.decimals)
    }
    return map
  }catch(e){
    if(settings.rpc)throw e
    for(const host of ['https://lite-api.jup.ag','https://api.jup.ag']){
      try{
        const d=await api(host+'/ultra/v1/holdings/'+encodeURIComponent(address),undefined,6000)
        if(!d?.tokens||typeof d.tokens!=='object'||Array.isArray(d.tokens))throw Error('Ungültige Bestandsdaten')
        const fallback=new Map()
        for(const [mint,accounts] of Object.entries(d.tokens)){
          if(!Array.isArray(accounts))throw Error('Ungültige Bestandsdaten')
          for(const t of accounts){
            if(!programs.includes(t.programId))continue
            if(!/^\d+$/.test(String(t.amount))||!Number.isInteger(t.decimals))throw Error('Ungültige Bestandsdaten')
            addBalance(fallback,mint,t.amount,t.decimals)
          }
        }
        return fallback
      }catch{}
    }
    // Retry the previous providers only if all current alternatives fail.
    try{
      const list=[]
      for(const url of [PUBLICNODE,OFFICIAL_RPC]){
        try{
          list.push(...await Promise.all(programs.map(async programId=>{
            const r=await api(url,{jsonrpc:'2.0',id:1,method:'getTokenAccountsByOwner',params:[address,{programId},{encoding:'jsonParsed'}]},6000)
            if(r.error||!Array.isArray(r.result?.value))throw Error('Bestände nicht verfügbar')
            const entries=r.result.value.map(item=>item.account.data.parsed.info)
            for(const info of entries){
              if(!info?.mint||!/^\d+$/.test(String(info.tokenAmount?.amount))||!Number.isInteger(info.tokenAmount?.decimals))throw Error('Ungültige Bestandsdaten')
            }
            return entries
          })))
          for(const entries of list)for(const info of entries)addBalance(map,info.mint,info.tokenAmount.amount,info.tokenAmount.decimals)
          return map
        }catch{list.length=0}
      }
    }catch{}
    throw e
  }
}
function reset(){
  session++
  owner=''
  provider=null
  $('sheet').close()
  $('connect').textContent='Verbinden'
  $('coins').replaceChildren()
  navigate(2)
}
const providers=()=>({Phantom:window.phantom?.solana||window.solana,Solflare:window.solflare})
function preferences(){
  return `<label>Standard-Einsatz in SOL<input id="amount" inputmode="decimal" value="${esc(settings.amount)}"></label>
  <small data-eur="amount">${esc(eurText(settings.amount))}</small><small data-default-eur></small>
  ${presetButtons()}
  <label>Slippage<select id="slip">${[1,3,5,10].map(n=>`<option value="${n}" ${n===settings.slip?'selected':''}>${n} %</option>`).join('')}</select></label>`
}
function walletView(){
  const deep=encodeURIComponent(location.href.split('#')[0])+'?ref='+encodeURIComponent(location.origin)
  $('wallet').innerHTML=`<h2>Wallet</h2><div class="panel">${owner?`<small>Öffentliche Adresse</small><p>${esc(owner)}</p><button id="disconnect">Trennen</button>`:
    Object.entries(providers()).map(([name,p])=>p?`<button class="buy" data-provider="${name}">${name} verbinden</button>`:
    `<a class="action" href="https://${name==='Phantom'?'phantom.app/ul':'solflare.com/ul/v1'}/browse/${deep}">In ${name} öffnen</a>`).join('')}
    <small>Jede Order einzeln in der Wallet prüfen und bestätigen.</small><div id="walletMsg" role="status"></div></div>
    <h2>Einstellungen</h2><div class="panel">${preferences()}<label>RPC-URL (optional, HTTPS)<input id="rpc" type="url" placeholder="${MAIN}" value="${esc(settings.rpc)}"></label>
    <button id="save">Speichern</button><p id="saved" role="status"></p></div>`
  if(owner)$('disconnect').onclick=async()=>{const p=provider;reset();try{await p.disconnect()}catch{}}
  $('wallet').querySelectorAll('[data-provider]').forEach(b=>b.onclick=async()=>{
    try{
      const p=providers()[b.dataset.provider]
      const r=await p.connect()
      const key=(p.publicKey||r.publicKey).toString()
      provider=p;owner=key;session++
      const current=session
      p.on?.('disconnect',()=>{if(current===session)reset()})
      p.on?.('accountChanged',k=>{if(current===session&&k?.toString()!==owner)reset()})
      $('connect').textContent=short(owner)
      walletView()
    }catch(e){$('walletMsg').textContent=e.message}
  })
  const amountInput=$('amount')
  if(amountInput)amountInput.oninput=()=>{amountInput.dataset.touched='1';refreshEurLabels()}
  refreshEurLabels()
  bindPresets($('wallet'))
  loadSolEur()
  $('save').onclick=()=>{
    try{
      const url=$('rpc').value.trim()
      if(url&&new URL(url).protocol!=='https:')throw Error('HTTPS erforderlich')
      const amount=unitsRaw(lamports($('amount').value))
      const custom=defaultEurActive?$('amount').dataset.touched==='1'&&Number(amount)!==Number(defaultSol()):true
      const next={amount,slip:+$('slip').value,rpc:url,customAmount:custom,eurDefault:!custom}
      localStorage.setItem('eulen-settings',JSON.stringify(next))
      settings=next
      defaultEurActive=!next.customAmount
      $('saved').textContent='Gespeichert'
    }catch(e){$('saved').textContent=e.message}
  }
}
function unitsRaw(n){
  return n/1000000000n+'.'+String(n%1000000000n).padStart(9,'0')
}
function savedCoin(mint){
  const t=trades().find(t=>t.mint===mint)
  return {id:mint,mint,symbol:t?.symbol||short(mint),name:'Wallet',status:'Bestand',dex:{},sparkline:[],strategy:'Wallet',hinweis:'Lokaler Kauf'}
}
async function quote(inputMint,outputMint,n,slip){
  if(n<=0n)throw Error('Kein verkaufbarer Bestand.')
  const params=new URLSearchParams({inputMint,outputMint,amount:String(n),slippageBps:String(slip*100)})
  const q=await api(JUP+'quote?'+params)
  if(q.inputMint!==inputMint||q.outputMint!==outputMint||BigInt(q.inAmount)!==n||
     +q.slippageBps!==slip*100||q.swapMode!=='ExactIn'||BigInt(q.outAmount)<=0n||BigInt(q.otherAmountThreshold)<=0n)
    throw Error('Keine passende Quote.')
  return q
}
async function coinsView(){
  const address=owner,box=$('coins')
  if(!address){box.innerHTML='<h2>Meine Coins</h2><button class="buy" data-tab="2">Wallet verbinden</button>';return}
  box.textContent='Bestände werden geladen …'
  const records=trades()
  let amounts,fail=''
  try{amounts=await balances(address)}catch(e){fail='Bestände nicht verfügbar · '+e.message}
  if(address!==owner||tab!==1)return
  box.innerHTML=`<h2>Meine Coins</h2><p class="warning">${esc(fail)}</p><small>Geschätzter PnL in SOL aus Verkaufsquote und lokalen Käufen und Verkäufen. Transfers, Gebühren und Abweichungen zur Quote sind nicht berücksichtigt.</small>`
  const known=new Set(records.map(t=>t.mint))
  const all=new Set([...known,...(data?.signals||[]).map(s=>s.mint)])
  let count=0
  for(const mint of all){
    const balance=amounts?.get(mint),n=balance?.amount||0n
    if(!n&&!known.has(mint))continue
    count++
    const s=data?.signals.find(s=>s.mint===mint)||savedCoin(mint)
    const el=document.createElement('article')
    el.innerHTML=`<strong>${esc(s.symbol)}</strong><p>${amounts?units(n,balance?.decimals||0):'–'} Token</p><div class="estimate"></div>
      ${records.filter(t=>t.mint===mint).map(t=>`<small>${berlin(t.time)} · ${link('https://solscan.io/tx/'+t.signature,t.buy?'Kauf':'Verkauf')} · ${units(t.lamports,9)} SOL</small>`).join('')}
      <button class="buy" data-open="${esc(s.id)}">Details & Handel</button>`
    box.append(el)
    if(known.has(mint)&&amounts){
      const label=el.querySelector('.estimate')
      label.textContent='Bewertung läuft …'
      try{
        const value=n?BigInt((await quote(mint,SOL,n,settings.slip)).outAmount):0n
        if(owner!==address||tab!==1)return
        const diff=value-spent(mint)
        label.classList.add(diff<0n?'down':'up')
        label.textContent='PnL ≈ '+units(diff,9)+' SOL'
      }catch{label.textContent='PnL ohne Quote unbekannt'}
    }
  }
  if(!count&&!fail)box.insertAdjacentHTML('beforeend','<p>Keine Signal-Coins oder lokalen Käufe gefunden.</p>')
}
function authorities(info={}){
  return ['mint','freeze'].map(k=>{
    const a=info[k+'Authority']
    return checkRow((k==='mint'?'Mint':'Freeze')+'-Authority',a===null?'aufgehoben':a?'aktiv':'unbekannt',a===null?true:a?false:null)
  }).join('')
}
async function openCoin(s,focusBuy=false){
  selected=s
  const address=owner,current=++openCoin.version,openedSession=session
  const valid=()=>openedSession===session&&current===openCoin.version&&$('sheet').open&&address===owner
  $('detail').innerHTML=`<div id="overview">${card(s,true)}</div>
  <h3>Sicherheitscheck</h3><div id="marketChecks">${checks(s)}</div>
  <div id="check">${authorities()}</div><small id="rpcState">Prüfe Mint …</small>
  <small>Richtwerte · k_early v2 · Pool 3–7 Min. · Liquidität ab 10.000 $ · Kurs +20 % bis +100 %</small>
  <p class="warning">Stop und TP sind Hinweise. Keine automatischen Verkäufe.</p>
  <h3 id="orderTitle">Kaufen</h3>
  ${address?`<div id="orderSettings"><label>Einsatz in SOL<input id="amount" inputmode="decimal" value="${esc(settings.amount)}"></label>
  <small data-eur="amount">${esc(eurText(settings.amount))}</small><small data-default-eur></small>
  ${presetButtons()}
  <input type="hidden" id="slip" value="${esc(settings.slip)}">
  <small>Slippage</small><div class="row choices">${[1,3,5,10].map(n=>`<button data-slip="${n}" aria-pressed="${n===settings.slip}">${n} %</button>`).join('')}</div>
  <small>Schnellwahl · SOL</small>
  <div class="row choices">${[...new Set([defaultSol(),'0.05','0.1','0.25'])].map(v=>`<button data-sol="${v}">${v.replace('.',',')}</button>`).join('')}</div></div>
  <button class="buy" data-mode="buy" disabled>Kaufen · Quote prüfen</button>
  <h3>Verkaufen</h3><small id="balance">Lade Bestand …</small>
  <div class="row choices"><button class="sell" data-mode="half" disabled>50 % verkaufen</button><button class="sell" data-mode="all" disabled>100 % verkaufen</button></div>
  <button class="sell" data-mode="cost" disabled>Einsatz raus</button>`:'<button class="buy" data-tab="2">Wallet verbinden</button>'}
  <div id="result" role="status"></div><div id="tx"></div>`
  $('sheet').showModal()
  $('close').blur()
  $('sheet').scrollTop=0
  requestAnimationFrame(()=>{$('sheet').scrollTop=0})
  if(focusBuy)$('orderTitle').scrollIntoView({block:'start'})
  let decimals,balance=0n,version=0
  const buttons=[...$('detail').querySelectorAll('[data-mode]')]
  function invalidate(){version++;$('result').replaceChildren()}
  if(address){
    $('orderSettings').oninput=e=>{if(e.target?.id==='amount')e.target.dataset.touched='1';refreshEurLabels();invalidate()}
    const slips=$('detail').querySelectorAll('[data-slip]')
    slips.forEach(b=>b.onclick=()=>{
      $('slip').value=b.dataset.slip
      slips.forEach(el=>el.setAttribute('aria-pressed',el===b))
      invalidate()
    })
    $('detail').querySelectorAll('[data-sol]').forEach(b=>b.onclick=()=>{const a=$('amount');a.value=b.dataset.sol;a.dataset.touched='1';refreshEurLabels();invalidate()})
    refreshEurLabels()
    bindPresets($('detail'),invalidate)
    loadSolEur()
    balances(address).then(m=>{
      if(!valid())return
      const t=m.get(s.mint)
      balance=t?.amount||0n
      decimals??=t?.decimals
      $('balance').textContent='Bestand · '+units(balance,t?.decimals||0)+' Token'
      buttons.slice(1).forEach(b=>b.disabled=!balance)
    }).catch(()=>{if(valid())$('balance').textContent='Bestand nicht verfügbar'})
  }
  try{
    const info=(await rpc('getAccountInfo',s.mint,{encoding:'jsonParsed'})).value.data.parsed.info
    if(!valid())return
    if(!Number.isInteger(info.decimals))throw Error()
    decimals=info.decimals
    $('check').innerHTML=authorities(info)
    $('rpcState').textContent=''
    if(address)buttons[0].disabled=false
  }catch{
    if(valid()){
      $('rpcState').textContent='Mint-Prüfung gerade nicht möglich. Du kannst trotzdem kaufen, prüfe den Token vorher auf Solscan.'
      if(address)buttons[0].disabled=false
    }
  }
  buttons.forEach(b=>b.onclick=async()=>{
    if(busy)return
    const id=++version,mode=b.dataset.mode,buy=mode==='buy',slip=+$('slip').value
    const fresh=()=>valid()&&id===version
    const result=$('result')
    result.textContent='Quote wird geladen …'
    try{
      let n=buy?lamports($('amount').value):mode==='half'?balance/2n:balance
      if(mode==='cost'){
        const cost=spent(s.mint)
        if(cost<=0n)throw Error('Kein offener Einsatz gespeichert.')
        const value=BigInt((await quote(s.mint,SOL,n,slip)).outAmount)
        if(value<=cost)throw Error('Positionswert liegt höchstens beim Einsatz.')
        n=(n*cost+value-1n)/value
      }
      const q=await quote(buy?SOL:s.mint,buy?s.mint:SOL,n,slip)
      if(!fresh())return
      const expiry=now()+30,unit=buy?' Token':' SOL',d=buy?decimals:9
      result.innerHTML=`<h3>Jupiter-Quote</h3>Eingabe · ${units(n,buy?9:decimals??0)} ${buy?'SOL':decimals==null?'Basiseinheiten':'Token'}<br>
      Erwartet · ${units(q.outAmount,d)+unit}<br>Minimum · ${units(q.otherAmountThreshold,d)+unit}<br>
      Preis-Impact · ${fmt(Number(q.priceImpactPct)*100)} %<br>Slippage · ${slip} %<br>
      Route · ${esc(q.routePlan.map(x=>x.swapInfo.label).join(' → '))}
      <p class="warning">Beträge, Ziel und Gebühren in der Wallet prüfen.</p>
      ${window.solanaWeb3?`<button id="send" class="${buy?'buy':'sell'}">${buy?'Kauf':'Verkauf'} in Wallet prüfen</button>`:'Solana-Bibliothek fehlt. Senden gesperrt.'}`
      result.scrollIntoView({block:'nearest'})
      if(!$('send'))return
      $('send').onclick=async()=>{
        if(!fresh()||busy)return
        busy=true
        result.textContent='Tausch wird vorbereitet …'
        try{
          const signature=await swap(q,address,()=>fresh()&&now()<expiry)
          const status=$('tx')
          if(valid())status.innerHTML=link('https://solscan.io/tx/'+signature,'Auf Solscan prüfen')+' · Bestätigung läuft …'
          await confirmTx(signature)
          const key='eulen-'+address
          const record={mint:s.mint,symbol:s.symbol,buy,signature,time:now(),lamports:buy?q.inAmount:'-'+q.outAmount,tokens:buy?q.outAmount:q.inAmount}
          try{localStorage.setItem(key,JSON.stringify([...stored(key,[]),record]))}
          catch{throw Error('Bestätigt, lokale Speicherung fehlgeschlagen.')}
          if(valid()){
            status.innerHTML=link('https://solscan.io/tx/'+signature,'Bestätigt · Solscan')
            result.textContent='Bestand neu laden durch erneutes Öffnen.'
            buttons.forEach(b=>b.disabled=true)
          }
          if(tab===1)coinsView()
        }catch(e){if(valid())result.textContent=e.message}
        finally{busy=false}
      }
    }catch(e){if(fresh())result.textContent=e.message}
  })
}
openCoin.version=0
async function swap(q,address,fresh){
  const p=provider
  const check=()=>{
    if(!fresh()||p!==provider||p.publicKey?.toString()!==address)throw Error('Wallet geändert oder Quote abgelaufen. Neue Quote anfordern.')
  }
  check()
  const {swapTransaction}=await api(JUP+'swap',{quoteResponse:q,userPublicKey:address,wrapAndUnwrapSol:true,dynamicComputeUnitLimit:true,prioritizationFeeLamports:'auto'})
  const tx=solanaWeb3.VersionedTransaction.deserialize(Uint8Array.from(atob(swapTransaction),c=>c.charCodeAt(0)))
  if(tx.message.staticAccountKeys[0].toString()!==address||tx.message.header.numRequiredSignatures!==1)throw Error('Unerwartete Signaturanforderung.')
  check()
  if(p.signAndSendTransaction){
    const sent=await p.signAndSendTransaction(tx)
    return sent.signature||sent
  }
  const signed=await p.signTransaction(tx)
  check()
  return rpc('sendTransaction',btoa(String.fromCharCode(...signed.serialize())),{encoding:'base64'})
}
async function confirmTx(signature){
  for(let i=0;i<30;i++){
    await new Promise(resolve=>setTimeout(resolve,2000))
    let state
    try{state=(await rpc('getSignatureStatuses',[signature],{searchTransactionHistory:true})).value[0]}catch{continue}
    if(state?.err)throw Error('Transaktion fehlgeschlagen.')
    if(['confirmed','finalized'].includes(state?.confirmationStatus))return
  }
  throw Error('Status unklar. Vor erneutem Handel Solscan prüfen.')
}
