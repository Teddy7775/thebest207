'use client';
import React,{useEffect,useRef,useState} from 'react';
import {RefreshCw,CloudOff,CloudCheck} from 'lucide-react';
import {syncDecision} from '@/lib/coordination';
import {today} from '@/lib/domain';

type Options={enabled:boolean;version:number;actor:any;busy:boolean;dirty:boolean;page:string;lang:string;apply:(d:any)=>void;expire:()=>void};
export function useCommunitySync(o:Options){
 const [status,setStatus]=useState<'idle'|'checking'|'offline'|'hold'>('idle');
 const [epoch,setEpoch]=useState(0);
 const current=useRef(o),draft=useRef(false),day=useRef(today()),stamp=useRef(''),channel=useRef<BroadcastChannel|null>(null);
 current.current=o;
 const run=useRef((force=false)=>{});
 const clear=()=>{draft.current=false;};
 const changed=(e:React.FormEvent<HTMLElement>)=>{
  const el=e.target as HTMLElement;
  if(el.closest('form, [role="dialog"], [data-protect]')&&!el.matches('[type="search"]'))draft.current=true;
 };
 useEffect(()=>{clear();},[o.page]);
 useEffect(()=>{
  if(!o.enabled){setStatus('idle');return;}
  let disposed=false,controller:AbortController|undefined;
  async function check(force=false){
   if(disposed||current.current.busy||document.hidden)return;
   if(controller&&!force)return;
   controller?.abort();
   const req=controller=new AbortController();
   const timeout=window.setTimeout(()=>req.abort(),14000);
   const start=current.current;
   if(force)setStatus('checking');
   try{
    const r=await fetch('/api/state',{cache:'no-store',signal:req.signal,headers:!force&&stamp.current?{'X-Community-Stamp':stamp.current}:{}});
    const data:any=await r.json(),now=current.current;
    if(disposed||req!==controller||!now.enabled||now.busy||start.version!==now.version)return;
    if(r.status===401){now.expire();return;}
    if(!r.ok)throw Error();
    if(data.unchanged){setStatus('idle');return;}
    const updatedSource=!!stamp.current&&!!data.stamp&&data.stamp!==stamp.current;
    const result=data.actor?syncDecision({version:now.version,id:now.actor.id,role:now.actor.role,day:updatedSource?'':day.current,dirty:now.dirty||draft.current,busy:now.busy},
      {version:data.version,id:data.actor.id,role:data.actor.role,day:data.day}):'reset';
    if(result==='hold'&&!force){setStatus('hold');return;}
    if(result!=='ignore'||(force&&data.version===now.version)){
     clear();now.apply(data);setEpoch(n=>n+1);
    }
    if(data.version>=now.version){stamp.current=data.stamp;day.current=data.day;}
    setStatus('idle');
   }catch{if(!disposed&&controller===req)setStatus('offline');}
   finally{window.clearTimeout(timeout);if(controller===req)controller=undefined;}
  }
  run.current=check;
  const tick=()=>check(),offline=()=>setStatus('offline');
  const interval=window.setInterval(tick,20000);
  const events=['online','focus','pageshow'];
  events.forEach(n=>window.addEventListener(n,tick));
  window.addEventListener('offline',offline);document.addEventListener('visibilitychange',tick);
  try{channel.current=new BroadcastChannel('thebest237-refresh');channel.current.onmessage=tick;}catch{}
  return ()=>{disposed=true;controller?.abort();clearInterval(interval);
   events.forEach(n=>window.removeEventListener(n,tick));
   window.removeEventListener('offline',offline);document.removeEventListener('visibilitychange',tick);
   channel.current?.close();channel.current=null;run.current=()=>{};
  };
 },[o.enabled,o.actor?.id]);
 function saved(data:any){
  clear();stamp.current=data.stamp||'';day.current=data.day||today();setStatus('idle');
  if(!data.stamp)channel.current?.postMessage('changed');
 }
 const t=(f:string,e:string)=>o.lang==='fr'?f:e;
 function refresh(){
  if((o.dirty||draft.current)&&!window.confirm(t('Abandonner les saisies non enregistrées et charger la version du bureau ?','Discard unsaved edits and load the committee version?')))return;
  run.current(true);
 }
 const note=status==='hold'?t('Nouvelle version disponible. Votre saisie reste à l’écran. Copiez-la avant de recharger.','A new version is available. Copy your unsaved edits before reloading.'):status==='offline'?t('Connexion interrompue. Les données peuvent être anciennes.','Connection interrupted. Records may be out of date.'):'';
 const title=t('Actualiser · Version ','Refresh · Version ')+o.version;
 const indicator=o.enabled&&<button className="sync-button" disabled={o.busy||status==='checking'} title={title} aria-label={title} onClick={refresh}>{status==='offline'?<CloudOff size={17}/>:status==='idle'?<CloudCheck size={18}/>:<RefreshCw size={17}/>}<span>v{o.version}</span></button>;
 const warning=o.enabled&&note&&<div className="sync-warning" role="alert">{note}<button className="text-button" disabled={o.busy} onClick={refresh}>{t('Recharger','Reload')}</button></div>;
 return {indicator,warning,changed,epoch,refresh,saved,signal:()=>channel.current?.postMessage('changed'),check:()=>run.current(),held:o.enabled&&status==='hold'};
}
