import {activeCycle,check,uid,type State} from '../domain.ts';
import type {SourceArchive} from './model.ts';
import {incorporateCurrentCycle} from './current-cycle.ts';
export function sourceRefreshPreview(s:State,a:SourceArchive,actor:string){
 const c=activeCycle(s);if(!c?.takeover||c.takeover.source!=='2026-2027')return {available:false,added:[],changed:[],blocked:[],next:null};
 const base=structuredClone(s);base.cycles=[];base.entries=[];
 const next=incorporateCurrentCycle(base,a,actor),nc=activeCycle(next)!;
 const imported=next.entries.filter(e=>e.relatedId?.startsWith('source-import:')),existing=s.entries.filter(e=>e.cycleId===c.id&&e.relatedId?.startsWith('source-import:'));
 const added=imported.filter(e=>!existing.some(v=>v.id===e.id));
 const changed=imported.flatMap(e=>{const old=existing.find(v=>v.id===e.id);return old&&(old.amount!==e.amount||old.date!==e.date)?[{before:old,after:e}]:[];});
 const blocked:string[]=[];
 if(c.takeover.validated)blocked.push('Reprise déjà validée : rapprochement manuel requis. / Opening balance already validated: manual reconciliation required.');
 if(changed.length)blocked.push('Des écritures déjà importées ont changé : corriger avec justificatif. / Previously imported entries changed: use documented corrections.');
 if(existing.some(e=>!imported.some(v=>v.id===e.id)))blocked.push('Des écritures précédentes sont absentes ou signalées dans le nouveau fichier. / Previous entries are absent or flagged in the new file.');
 if(s.sourceCorrections?.length)blocked.push('Des corrections locales existent : rapprochement manuel requis. / Local corrections exist: manual reconciliation required.');
 if(added.some(e=>s.entries.some(v=>v.cycleId===c.id&&!v.relatedId?.startsWith('source-import:')&&v.kind!=='source_reconciliation_hold'&&v.memberId===e.memberId&&v.date===e.date&&v.kind===e.kind)))blocked.push('Une saisie locale peut doubler une ligne du fichier. / A local entry may duplicate a source row.');
 const removed=c.sessions.filter(x=>!nc.sessions.some(v=>v.id===x.id));
 if(removed.some(x=>x.status==='closed'||s.entries.some(e=>e.sessionId===x.id)||Object.keys(x.attendance).length))blocked.push('La séance de transition comporte des opérations locales. / Transition meeting contains local activity.');
 return {available:c.takeover.asOf<a.retrievedAt||added.length>0||removed.length>0,added,changed,blocked,next};
}
export function refreshCurrentCycle(original:State,a:SourceArchive,actor:string,now=new Date().toISOString()){
 const preview=sourceRefreshPreview(original,a,actor);check(preview.available,'Sources déjà rapprochées.','Sources already reconciled.');check(!preview.blocked.length,preview.blocked.join(' '),preview.blocked.join(' '));
 return applyPreview(original,a,actor,now,preview);
}
function applyPreview(original:State,a:SourceArchive,actor:string,now:string,preview:ReturnType<typeof sourceRefreshPreview>){
 const s=structuredClone(original),c=activeCycle(s)!,nc=activeCycle(preview.next!)!;
 delete c.takeover!.tontineReview;
 for(const e of preview.added)s.entries.push({...e,at:now,actor});
 for(const account of ['tontine','gold','savings','association','death']){const delta=preview.added.filter(e=>e.account===account).reduce((n,e)=>n+e.amount,0);if(delta)s.entries.push({id:uid(),at:now,date:a.retrievedAt,cycleId:c.id,kind:'source_reconciliation_hold',account,amount:-delta,memo:'Complément source en attente de rapprochement / Source update held for reconciliation',actor});}
 c.sessions=c.sessions.filter(x=>nc.sessions.some(v=>v.id===x.id));
 for(const x of c.sessions){const incoming=nc.sessions.find(v=>v.id===x.id)!;if(x.status==='planned'&&incoming.status==='closed'&&!Object.keys(x.attendance).length&&!s.entries.some(e=>e.sessionId===x.id&&!e.relatedId?.startsWith('source-import:'))){Object.assign(x,incoming);} }
 c.end=nc.end;c.takeover!.asOf=a.retrievedAt;
 s.audit.push({id:uid(),at:now,actor,action:'refreshCurrentCycle',detail:JSON.stringify({sourceVersion:a.version,added:preview.added.map(e=>e.id),asOf:a.retrievedAt})});return s;
}

// A scoped supplement is projected on read. Only the normal version-checked
// save can persist it. Extend untouched sessions only; keep cash on hold.
export function reconcileTontine(s:State,a:SourceArchive):State{
 const u=a.tontineUpdate,c=activeCycle(s);
 if(!u||!c?.takeover||c.takeover.source!==u.source||c.takeover.asOf>=u.through)return s;
 const review=()=>{c.takeover!.tontineReview=true;return s;};
 if(c.takeover.asOf!==u.prior||s.sourceCorrections?.length||u.through!==a.retrievedAt)return review();
 const sessions=c.sessions.filter(x=>x.date>u.prior&&x.date<=u.through);
 const ids=new Set(sessions.map(x=>x.id));
 if(!sessions.length||sessions.some(x=>x.type!=='ordinary'||x.status!=='planned'||x.report||x.notes||x.decisions?.length||Object.keys(x.attendance).length)
   ||[...s.proposals,...s.fines,...s.payments||[]].some(v=>v.sessionId&&ids.has(v.sessionId))
   ||s.entries.some(e=>ids.has(e.sessionId||'')||ids.has(e.obligationSessionId||'')||
    (e.cycleId===c.id&&e.account==='tontine'&&e.kind!=='source_reconciliation_hold'&&e.date<=u.through&&!e.relatedId?.startsWith('source-import:'))))return review();
 const actor='source-reconciliation',at=u.through+'T00:00:00.000Z';
 const p=sourceRefreshPreview(s,a,actor);
 if(!p.next||p.blocked.some(reason=>!reason.startsWith("Reprise déjà validée"))||!p.added.length||p.added.some(e=>e.account!=='tontine'||!ids.has(e.sessionId||'')||!['payout','contribution'].includes(e.kind)))return review();
 const incoming=activeCycle(p.next)!;
 if(incoming.id!==c.id||c.sessions.length!==incoming.sessions.length||
  c.sessions.some(x=>!incoming.sessions.some(y=>y.id===x.id&&y.date===x.date&&x.type===y.type)))return review();
 const ledger=[...s.entries,...p.added].filter(e=>e.cycleId===c.id&&e.date<=u.through&&e.account==='tontine');
 const sum=(kind:string)=>ledger.reduce((n,e)=>n+(e.kind===kind?e.amount:0),0);
 if(sum('contribution')!==u.collected||sum('payout')!==-u.paid)return review();
 const result=applyPreview(s,a,actor,at,p),updated=activeCycle(result)!;
 updated.end=c.end;
 for(const x of updated.sessions.filter(x=>ids.has(x.id)&&x.report)){
  x.report.closedAt=at;
  for(const e of x.report.entries)e.at=at;
 }
 const key='supplement:'+u.sha256;
 const audit=result.audit.at(-1)!;audit.id=key;
 for(const e of result.entries.slice(s.entries.length)){
  if(e.kind==='source_reconciliation_hold')e.id=key+':hold:'+e.account;
  if(e.kind==='payout'&&e.memberId)(result.sourcePayouts??=[]).push({cycleId:u.source,memberId:e.memberId,date:e.date,amount:-e.amount});
 }
 return result;
}
