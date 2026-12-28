'use client';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Check,Dices,Download,FileText,Maximize,MonitorUp,ShieldCheck,ArrowLeft} from 'lucide-react';
import EmailLogin from '../email-login';
import {categoryLabel} from '@/lib/enrollment';
import qrcode from 'qrcode-generator';
import {cleanValue,revealed,verifyDraw,MIN_CONTRIBUTIONS,type DrawProof} from '@/lib/live-draw';
type Draw={id:string;status:'open'|'closed'|'revealed';rehearsal:boolean;active:boolean;cycle:string;commitment:string;tickets:number;roster:{id:string;name:string;ready:boolean}[];mine?:string;revealAt:string|null;proof?:DrawProof};
type View={me:{id:string;name:string;manage:boolean};cycle?:{name:string;ready:boolean};draw:Draw|null};
type Lang='fr'|'en';
const pick=(message:string,lang:Lang)=>{const p=message.split(' | ');return lang==='fr'?p[0]:p[1]||p[0];};
const short=(hash:string)=>hash.slice(0,16).match(/.{4}/g)!.join(' ');

// One page for every screen: phones, computers at home, and the shared monitor (?ecran=1).
export default function LiveDraw(){
 const [lang,setLang]=useState<Lang>('fr'),[view,setView]=useState<View|null>(null),[blocked,setBlocked]=useState<{status:number;error:string}|null>(null),[offline,setOffline]=useState(false),[monitor,setMonitor]=useState(false),[now,setNow]=useState(0);
 const stamp=useRef(''),clock=useRef(0),asking=useRef(false);
 const t=(f:string,e:string)=>lang==='fr'?f:e;
 useEffect(()=>{setMonitor(new URLSearchParams(location.search).has('ecran'));if(localStorage.getItem('thebest237-language')==='en')setLang('en');},[]);
 const load=useCallback(async()=>{
  if(asking.current)return;asking.current=true;
  const start=Date.now();
  try{
   const r=await fetch('/api/draw',{cache:'no-store',headers:stamp.current?{'X-Draw-Stamp':stamp.current}:{},signal:AbortSignal.timeout(10000)}),d=await r.json() as View&{serverNow:number;stamp:string;unchanged?:boolean;error?:string};
   if(!r.ok){if(r.status===401||r.status===403||r.status===404)setBlocked({status:r.status,error:d.error||''});else setOffline(true);return;}
   // Phone clocks are often wrong: follow the server's.
   clock.current=d.serverNow-(start+Date.now())/2;
   if(!d.unchanged){stamp.current=d.stamp;setView(d);}
   setBlocked(null);setOffline(false);
  }catch{setOffline(true);}finally{asking.current=false;}
 },[]);
 useEffect(()=>{load();const poll=setInterval(()=>{if(!document.hidden)load();},2000),tick=setInterval(()=>setNow(Date.now()+clock.current),250);
  document.addEventListener('visibilitychange',load);return()=>{clearInterval(poll);clearInterval(tick);document.removeEventListener('visibilitychange',load);};},[load]);
 // Keep the screen on while the draw is running.
 useEffect(()=>{let lock:WakeLockSentinel|undefined;const keep=()=>{if(!document.hidden)navigator.wakeLock?.request('screen').then(l=>{lock=l;}).catch(()=>{});};keep();document.addEventListener('visibilitychange',keep);return()=>{document.removeEventListener('visibilitychange',keep);lock?.release().catch(()=>{});};},[]);
 const draw=view?.draw,proof=draw?.proof,total=proof?.ranks.length||0;
 const shown=draw?.revealAt&&now?revealed(total,draw.revealAt,now):0,wait=draw?.revealAt&&now?Math.ceil((Date.parse(draw.revealAt)-now)/1000):0,done=total>0&&shown>=total;
 const props={draw:draw!,view:view!,shown,wait,done,t,lang,reload:load};
 return <div className={'draw '+(monitor?'draw-monitor':'draw-phone')}>
 <header><img src="/thebest-logo.png" alt=""/><div><b>{t('Tirage en direct','Live draw')}</b><span>{draw?.cycle||view?.cycle?.name||'THEBEST237'}</span></div>
  {draw?.rehearsal&&<strong className="draw-rehearsal">{t('RÉPÉTITION · sans effet','REHEARSAL · no effect')}</strong>}
  {monitor?<button onClick={()=>document.documentElement.requestFullscreen?.()} aria-label={t('Plein écran','Full screen')}><Maximize size={20}/></button>:<button onClick={()=>{const next=lang==='fr'?'en':'fr';setLang(next);localStorage.setItem('thebest237-language',next);}}>{lang==='fr'?'EN':'FR'}</button>}</header>
 {offline&&<p className="draw-offline" role="status">{t('Connexion perdue. Nouvelle tentative…','Connection lost. Retrying…')}</p>}
 <main>{blocked?<section className="draw-card"><h1>{blocked.status===401?t('Connectez-vous pour participer','Sign in to take part'):t('Accès à activer','Access not active yet')}</h1>
   <p>{blocked.status===401?t('Votre rang s’affichera ici dès le tirage.','Your rank will appear here during the draw.'):pick(blocked.error,lang)}</p>
   {blocked.status===401?<EmailLogin lang={lang} returnTo={'/tirage'+(monitor?'?ecran=1':'')} onDone={load}/>:<a className="draw-main" href="/inscription">{t('Demander mon accès','Request access')}</a>}</section>
  :!view?<p>{t('Ouverture…','Opening…')}</p>
  :monitor?draw?<Monitor {...props}/>:<section className="draw-wait"><h1>{t('Le tirage n’est pas encore ouvert','The draw is not open yet')}</h1><p>{t('Cet écran s’animera dès son ouverture.','This screen starts as soon as it opens.')}</p></section>
  :<><Phone key={draw?.id} {...props}/>{view.me.manage&&<Conduct {...props}/>}<a className="draw-back" href="/"><ArrowLeft size={16}/>{t('Retour à mon espace','Back to my space')}</a></>}</main></div>;
}
type Props={draw:Draw;view:View;shown:number;wait:number;done:boolean;t:(f:string,e:string)=>string;lang:Lang;reload:()=>Promise<void>};
const dated=(day:string,lang:Lang)=>new Intl.DateTimeFormat(lang==='fr'?'fr-FR':'en-US',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
const post=async(input:unknown)=>{const r=await fetch('/api/draw',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)}),d=await r.json() as {error?:string};if(!r.ok)throw Error(d.error);};

function Code({text}:{text:string}){
 const code=useMemo(()=>{const q=qrcode(0,'M');q.addData(text);q.make();const n=q.getModuleCount();let path='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))path+=`M${x} ${y}h1v1h-1z`;return {n,path};},[text]);
 return <svg viewBox={`-3 -3 ${code.n+6} ${code.n+6}`} role="img" aria-label={text} shapeRendering="crispEdges"><rect x="-3" y="-3" width="100%" height="100%" fill="#fff"/><path d={code.path} fill="#08302a"/></svg>;
}
function Board({draw,shown,lang,me}:{draw:Draw;shown:number;lang:Lang;me:string}){
 const t=(f:string,e:string)=>lang==='fr'?f:e;
 return <ol className="draw-board">{draw.proof!.ranks.map((r,i)=><li key={r.rank} className={(i<shown?'out':'')+(r.memberId===me&&i<shown?' mine':'')}><b>{r.rank}</b>{i<shown&&<span>{draw.proof!.names[r.memberId]}{r.weight<1&&<em> ({r.weight})</em>}<small>{dated(r.date,lang)} · {t('cat. ','cat. ')}{r.group}</small></span>}</li>)}</ol>;
}
function Monitor({draw,shown,wait,done,t,lang}:Props){
 const ready=draw.roster.filter(m=>m.ready).length,last=shown?draw.proof!.ranks[shown-1]:undefined,url=location.origin+'/tirage';
 if(draw.status!=='revealed')return <div className="draw-lobby"><section className="draw-join"><h1>{t('Participez avec votre téléphone','Take part with your phone')}</h1><Code text={url}/><p>{url.replace(/^https?:\/\//,'')}</p></section>
  <section><p className="draw-count" role="status"><b>{ready}</b> / {draw.roster.length}<span>{t('membres ont participé','members have taken part')}</span></p>
   <ul className="draw-roster">{draw.roster.map(m=><li key={m.id} className={m.ready?'ready':''}>{m.ready&&<Check size={18}/>}{m.name}</li>)}</ul>
   <p className="draw-print"><ShieldCheck size={20}/>{t('Empreinte du secret, publiée avant toute participation : ','Fingerprint of the secret, published before anyone took part: ')}<code>{short(draw.commitment)}</code></p></section></div>;
 return <div className="draw-stage">{!done&&(shown?<div className="draw-now" key={shown} aria-live="polite"><b>{last!.rank}</b><div><strong>{draw.proof!.names[last!.memberId]}</strong><span>{dated(last!.date,lang)}</span><small>{categoryLabel(draw.proof!.categories,last!.group,lang)}</small></div></div>:<div className="draw-now countdown" key={wait}><b>{Math.max(1,wait)}</b><div><strong>{t('Le tirage commence','The draw is starting')}</strong></div></div>)}
  {done&&<div className="draw-end"><h1>{t('Tirage terminé','Draw complete')}</h1><p>{t('Chacun peut vérifier le résultat sur son téléphone.','Everyone can check the result on their phone.')} <code>{short(draw.commitment)}</code></p></div>}
  <Board draw={draw} shown={shown} lang={lang} me=""/></div>;
}
function Phone({draw,view,shown,wait,done,t,lang,reload}:Props){
 const [value,setValue]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[check,setCheck]=useState<Awaited<ReturnType<typeof verifyDraw>>|null>(null);
 if(!draw)return <section className="draw-card"><h1>{t('Aucun tirage ouvert','No draw is open')}</h1><p>{t('Gardez cette page ouverte : elle s’actualise seule dès l’ouverture par le bureau.','Keep this page open: it updates as soon as the committee opens the draw.')}</p></section>;
 const part=draw.roster.find(m=>m.id===view.me.id),mine=draw.proof?.ranks.filter(r=>r.memberId===view.me.id)||[],out=mine.filter(r=>r.rank<=shown),ready=draw.roster.filter(m=>m.ready).length;
 async function send(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{await post({action:'contribute',id:draw.id,value});await reload();}catch(e){setError(pick((e as Error).message,lang));}finally{setBusy(false);}}
 const random=()=>setValue(String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0'));
 function save(){const url=URL.createObjectURL(new Blob([JSON.stringify(draw.proof,null,1)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='THEBEST237-tirage.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 if(draw.status==='revealed')return <><section className="draw-card draw-result" aria-live="polite">
  {!shown?<><h1>{t('Le tirage commence','The draw is starting')}</h1><p className="draw-big">{Math.max(1,wait)}</p></>
  :out.length?<><h1>{out.length>1?t('Vos rangs','Your ranks'):t('Votre rang','Your rank')}</h1>{out.map(r=><p key={r.rank} className="draw-mine"><b>{r.rank}</b><span>{dated(r.date,lang)}{r.weight<1?` · ${r.weight} ${t('part','share')}`:''}</span></p>)}</>
  :done?<h1>{t('Tirage terminé','Draw complete')}</h1>:<><h1>{t('Tirage en cours','Draw in progress')}</h1><p>{part?t('Votre nom n’est pas encore sorti.','Your name has not come out yet.'):t('Vous suivez le tirage en direct.','You are watching live.')}</p></>}
 </section>
 {done&&<section className="draw-card"><h2>{t('Vérifier le résultat','Check the result')}</h2><p>{t('Votre téléphone refait tout le calcul, sans passer par le serveur.','Your phone redoes the whole calculation without the server.')}</p>
  {part&&draw.mine&&<p>{t('Votre participation comptée : ','Your contribution, counted: ')}<b>{draw.proof!.contributions.find(c=>c.memberId===view.me.id)?.value||t('absente','missing')}</b></p>}
  {check?<ul className="draw-checks">{([[check.secret,t('Le secret correspond à l’empreinte publiée avant le tirage','The secret matches the fingerprint published before the draw')],[check.list,t('La liste des participants n’a pas changé','The participant list did not change')],[check.order,t('Le calcul redonne exactement le même ordre','The calculation gives exactly the same order')]] as const).map(([ok,label])=><li key={label} className={ok?'ok':'bad'}>{ok?'✓':'✗'} {label}</li>)}</ul>:<button className="draw-main" onClick={async()=>setCheck(await verifyDraw(draw.proof!))}><ShieldCheck size={18}/>{t('Vérifier','Check')}</button>}
  {draw.proof!.cancelled.length>0&&<p>{t('Tirages annulés avant celui-ci : ','Draws cancelled before this one: ')}{draw.proof!.cancelled.map(c=>c.by+' ('+c.reason+')').join(', ')}</p>}
  {!draw.rehearsal&&<a className="draw-main" href="/tirage/rapport"><FileText size={18}/>{t('Rapport et calendrier','Report and calendar')}</a>}
  <button className="draw-second" onClick={save}><Download size={16}/>{t('Télécharger la preuve','Download the proof')}</button></section>}
 <section className="draw-card"><Board draw={draw} shown={shown} lang={lang} me={view.me.id}/></section></>;
 return <section className="draw-card">{!part?<><h1>{t('Vous suivez le tirage','You are watching the draw')}</h1><p>{t('Vous n’avez pas de part dans ce cycle.','You have no share in this cycle.')}</p></>
  :part.ready?<><p className="draw-ok"><Check size={34}/></p><h1>{t('Participation enregistrée','Contribution recorded')}</h1><p className="draw-value">{draw.mine}</p><p>{t('Gardez cette page ouverte. Votre rang s’affichera ici.','Keep this page open. Your rank will appear here.')}</p></>
  :<form onSubmit={send}><h1>{t('Bonjour ','Hello ')}{view.me.name}</h1><label htmlFor="draw-value">{t('Choisissez un mot ou un nombre. Il sera mêlé à celui des autres pour fixer l’ordre.','Choose a word or a number. It is mixed with everyone else’s to set the order.')}</label>
   <input id="draw-value" value={value} maxLength={40} autoComplete="off" onChange={e=>setValue(e.target.value)}/><div className="draw-row"><button type="button" className="draw-second" onClick={random}><Dices size={18}/>{t('Au hasard','Random')}</button><button className="draw-main" disabled={busy||!cleanValue(value)}>{t('Participer','Take part')}</button></div><small>{t('Une seule participation, définitive.','One contribution, final.')}</small></form>}
  {error&&<p role="alert" className="draw-error">{error}</p>}
  <p className="draw-count"><b>{ready}</b> / {draw.roster.length}<span>{t('membres ont participé','members have taken part')}</span></p><p className="draw-print">{t('Empreinte du secret : ','Secret fingerprint: ')}<code>{short(draw.commitment)}</code></p></section>;
}
function Conduct({draw,view,done,t,lang,reload}:Props){
 const [ask,setAsk]=useState<'open'|'reveal'|'cancel'|''>(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reason,setReason]=useState(''),[member,setMember]=useState(''),[word,setWord]=useState('');
 async function run(input:unknown){setBusy(true);setError('');try{await post(input);setAsk('');setReason('');setMember('');setWord('');}catch(e){setError(pick((e as Error).message,lang));}finally{await reload();setBusy(false);}}
 const running=draw?.active&&draw.status!=='revealed',missing=draw?.roster.filter(m=>!m.ready)||[],ready=(draw?.roster.length||0)-missing.length;
 const sure=(text:string,label:string,input:unknown,extra?:React.ReactNode)=><div className="draw-sure"><p>{text}</p>{extra}<div className="draw-row"><button className="draw-second" onClick={()=>setAsk('')}>{t('Revenir','Back')}</button><button className="draw-main" disabled={busy} onClick={()=>run(input)}>{label}</button></div></div>;
 return <section className="draw-card draw-conduct"><h2>{t('Conduite du tirage','Run the draw')}</h2>
  <a className="draw-second" href="/tirage?ecran=1" target="_blank"><MonitorUp size={18}/>{t('Ouvrir l’écran central','Open the shared screen')}</a>
  {error&&<p role="alert" className="draw-error">{error}</p>}
  {running?<>{draw.status==='open'&&missing.length>0&&<form onSubmit={e=>{e.preventDefault();run({action:'contribute',id:draw.id,memberId:member,value:word});}}><h3>{t('Membre sans téléphone','Member without a phone')}</h3><select aria-label={t('Membre','Member')} value={member} onChange={e=>setMember(e.target.value)}><option value="">{t('Choisir un membre','Choose a member')}</option>{missing.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select><input aria-label={t('Son mot ou nombre','Their word or number')} placeholder={t('Son mot ou nombre','Their word or number')} maxLength={40} value={word} onChange={e=>setWord(e.target.value)}/><button className="draw-second" disabled={busy||!member||!cleanValue(word)}>{t('Enregistrer pour ce membre','Record for this member')}</button></form>}
   {ask==='reveal'?sure(draw.rehearsal?t('Lancer la répétition ? Rien ne sera enregistré dans le cycle.','Start the rehearsal? Nothing is saved to the cycle.'):t('Lancer le tirage ? L’ordre sera définitif et enregistré dans le cycle.','Start the draw? The order is final and saved to the cycle.')+(missing.length?' '+missing.length+t(' membres n’ont pas encore participé. Ils auront quand même un rang.',' members have not taken part yet. They still get a rank.'):''),t('Lancer maintenant','Start now'),{action:'reveal',id:draw.id})
   :ask==='cancel'?sure(t('Le motif restera attaché à la preuve du prochain tirage.','The reason stays attached to the next draw’s proof.'),t('Annuler le tirage','Cancel the draw'),{action:'cancel',id:draw.id,reason},<input aria-label={t('Motif','Reason')} placeholder={t('Motif','Reason')} maxLength={40} value={reason} onChange={e=>setReason(e.target.value)}/>)
   :<div className="draw-row"><button className="draw-second" onClick={()=>setAsk('cancel')}>{t('Annuler','Cancel')}</button><button className="draw-main" disabled={!draw.rehearsal&&ready<MIN_CONTRIBUTIONS} onClick={()=>setAsk('reveal')}>{t('Lancer le tirage','Start the draw')}</button></div>}</>
  :<>{draw?.active&&done&&<button className="draw-second" disabled={busy} onClick={()=>run({action:'finish',id:draw.id})}>{t('Fermer ce résultat','Close this result')}</button>}
   {(!draw||done)&&(ask==='open'?sure(t('Ouvrir le tirage réel ? La liste des noms et des catégories sera figée pour ce tirage.','Open the real draw? The list of names and categories is frozen for this draw.'),t('Ouvrir le tirage','Open the draw'),{action:'open'})
   :<div className="draw-row"><button className="draw-second" disabled={busy} onClick={()=>run({action:'open',rehearsal:true})}>{t('Répétition','Rehearsal')}</button><button className="draw-main" disabled={!view.cycle?.ready} onClick={()=>setAsk('open')}>{t('Ouvrir le tirage réel','Open the real draw')}</button></div>)}
   {!view.cycle?.ready&&<small>{t('Le tirage réel s’ouvre quand un cycle est en préparation et ses règles approuvées.','The real draw opens once a cycle is being prepared and its rules are approved.')}</small>}</>}
 </section>;
}
