'use client';
import React,{useState} from 'react';
import {FileText,Plus,Paperclip,Gavel,ArrowLeft} from 'lucide-react';
import {type Member,type State} from '@/lib/domain';
import {canDecide,canReadDossier,canWriteDossier,MAX_FILES,MAX_FILE_BYTES,type Dossier,type DossierMessage} from '@/lib/dossiers';
import type {OpenForm} from './default-cases';
type Props={state:State;actor:Member;lang:'fr'|'en';demo:boolean;busy:boolean;open:OpenForm;act:(action:string,payload:unknown)=>Promise<boolean>;send:(action:string,payload:unknown,files:File[])=>Promise<boolean>};
export default function Dossiers({state:s,actor,lang,demo,busy,open,act,send}:Props){
 const fr=lang==='fr',t=(f:string,e:string)=>fr?f:e;
 const [selected,setSelected]=useState(''),[creating,setCreating]=useState(false),[view,setView]=useState<'open'|'closed'|'decisions'>('open'),[error,setError]=useState('');
 const list=(s.dossiers||[]).filter(d=>canReadDossier(actor,d)),last=(d:Dossier)=>d.messages.at(-1)?.at||d.createdAt;
 const name=(id?:string)=>s.members.find(m=>m.id===id)?.name||t('Bureau','Committee'),when=(at:string)=>new Date(at).toLocaleString(fr?'fr-FR':'en-US',{timeZone:s.settings.timezone,dateStyle:'medium',timeStyle:'short'});
 const title=(d:Dossier)=>{const parts=d.subject.split(' / ');return d.defaultId&&!fr&&parts[1]?parts[1]:parts[0];};
 const waiting=(d:Dossier)=>d.messages.some(m=>canDecide(s,actor,m)),shown=list.filter(d=>view==='open'?!d.closedAt:view==='closed'?!!d.closedAt:d.messages.some(m=>m.decision?.status==='adopted')).sort((a,b)=>last(b).localeCompare(last(a)));
 const d=list.find(d=>d.id===selected),decides=['president','treasurer','financial_secretary','investment_director'].includes(actor.role);
 async function submit(e:React.FormEvent<HTMLFormElement>,action:string,id?:string){
  e.preventDefault();if(busy)return;
  const form=e.currentTarget,f=new FormData(form),files=f.getAll('files').filter((v):v is File=>v instanceof File&&v.size>0);
  if(files.length>MAX_FILES||files.some(v=>v.size>MAX_FILE_BYTES)){setError(t('Trois pièces au plus, de 5 Mo chacune.','At most three files of 5 MB each.'));return;}
  setError('');
  const ok=await send(action,{id,text:f.get('text'),decision:f.get('decision')==='on',subject:f.get('subject')||undefined,memberId:f.get('memberId')||undefined},files);
  if(ok){form.reset();setCreating(false);}
 }
 const pieces=demo?<p className="muted">{t('Les pièces jointes sont désactivées en démonstration.','Attachments are disabled in the demo.')}</p>:<label className="form-field"><span>{t('Pièces jointes','Attachments')}</span><input type="file" name="files" multiple accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"/><small>{t('PDF, image, Word ou Excel. 3 pièces de 5 Mo au plus.','PDF, image, Word or Excel. Up to 3 files of 5 MB.')}</small></label>;
 const status=(m:DossierMessage)=>({pending:t('Décision à valider','Decision pending'),adopted:t('Décision adoptée','Decision adopted'),rejected:t('Décision rejetée','Decision rejected')})[m.decision!.status];
 const decide=(d:Dossier,m:DossierMessage,approve:boolean)=>open({title:approve?t('Valider la décision','Approve decision'):t('Rejeter la décision','Reject decision'),action:'decideDossier',payload:{id:d.id,messageId:m.id,approve},description:m.text,submit:approve?t('Valider','Approve'):t('Rejeter','Reject'),
  confirm:approve?m.decision?.seizure?t('J’approuve. La saisie sera exécutée immédiatement.','I approve. The seizure runs immediately.'):t('J’approuve cette décision.','I approve this decision.'):t('Je confirme le rejet.','I confirm the rejection.')});
 return <div className={'dossiers'+(d||creating?' has-open':'')}>
 <section className="panel padded dossier-list"><div className="row-actions">{([['open',t('En cours','Open')],['decisions',t('Avec décision','With a decision')],['closed',t('Classés','Closed')]] as const).map(([k,l])=><button key={k} className={'button small '+(view===k?'primary':'secondary')} aria-pressed={view===k} onClick={()=>setView(k)}>{l}</button>)}</div>
 {actor.role!=='auditor'&&<button className="button secondary full" onClick={()=>{setCreating(true);setSelected('');}}><Plus size={16}/>{t('Nouveau dossier','New file')}</button>}
 {!shown.length&&<p className="muted">{t('Aucun dossier ici.','No files here.')}</p>}
 {shown.map(v=><button key={v.id} className="dossier-item" aria-current={v.id===selected} onClick={()=>{setSelected(v.id);setCreating(false);}}><strong>{title(v)}</strong><span>{v.memberId?name(v.memberId)+' · ':''}{when(last(v))}</span>{waiting(v)&&<span className="status gold">{t('Votre signature est attendue','Your signature is needed')}</span>}</button>)}
 </section>
 <section className="panel padded dossier-view">
 {(d||creating)&&<button className="text-button dossier-back" onClick={()=>{setSelected('');setCreating(false);}}><ArrowLeft size={15}/>{t('Tous les dossiers','All files')}</button>}
 {creating?<form className="compact-form" onSubmit={e=>submit(e,'openDossier')}><h2>{t('Nouveau dossier','New file')}</h2>
  <label className="form-field"><span>{t('Objet','Subject')}</span><input name="subject" required maxLength={150}/></label>
  <label className="form-field"><span>{t('Membre concerné','Member concerned')}</span><select name="memberId" defaultValue=""><option value="">{t('Aucun','None')}</option>{s.members.filter(m=>m.id!==actor.id).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select><small>{t('Cette personne ne pourra pas lire le dossier, même si elle est au bureau.','This person cannot read the file, even as a committee officer.')}</small></label>
  <label className="form-field"><span>{t('Message','Message')}</span><textarea name="text" required maxLength={4000} rows={5}/></label>{pieces}{error&&<p role="alert">{error}</p>}
  <button className="button primary" disabled={busy}>{t('Ouvrir le dossier','Open file')}</button></form>
 :!d?<p className="muted"><FileText size={18}/> {t('Choisissez un dossier pour lire les échanges, les décisions et les pièces.','Choose a file to read its messages, decisions and documents.')}</p>
 :<><div className="panel-heading"><div><h2>{title(d)}</h2><small>{d.memberId?name(d.memberId)+' · ':''}{t('Ouvert par','Opened by')} {name(d.createdBy)}</small></div>
  {canWriteDossier(actor,d)&&<button className="text-button" disabled={busy} onClick={()=>act('closeDossier',{id:d.id,closed:!d.closedAt})}>{d.closedAt?t('Rouvrir','Reopen'):t('Classer','Close file')}</button>}</div>
  <ol className="dossier-thread">{d.messages.map(m=><li key={m.id} className={m.decision?'decision':''}><div><strong>{name(m.by)}</strong><small>{when(m.at)}</small></div>
   {m.decision&&<span className={'status '+({pending:'gold',adopted:'green',rejected:'neutral'})[m.decision.status]}><Gavel size={13}/> {status(m)}{m.decision.by?' · '+name(m.decision.by):''}</span>}
   <p>{m.text}</p>{m.files.map(f=><a key={f.id} href={'/api/dossiers?file='+f.id}><Paperclip size={14}/>{f.name} <small>{f.size<1048576?Math.max(1,Math.round(f.size/1024))+' Ko':(f.size/1048576).toFixed(1)+' Mo'}</small></a>)}
   {m.decision?.status==='pending'&&(canDecide(s,actor,m)||m.by===actor.id&&canWriteDossier(actor,d))&&<div className="row-actions">{canDecide(s,actor,m)&&<button className="button primary small" onClick={()=>decide(d,m,true)}>{t('Valider','Approve')}</button>}<button className="text-button" onClick={()=>decide(d,m,false)}>{m.by===actor.id?t('Retirer','Withdraw'):t('Rejeter','Reject')}</button></div>}
  </li>)}</ol>
  {canWriteDossier(actor,d)&&!d.closedAt&&<form className="compact-form" key={d.id} onSubmit={e=>submit(e,'postDossier',d.id)}><label className="form-field"><span>{t('Répondre','Reply')}</span><textarea name="text" required maxLength={4000} rows={3}/></label>{pieces}
   {decides&&<label className="check-label"><input type="checkbox" name="decision"/><span>{t('Proposer comme décision. Elle sera adoptée après la signature du gestionnaire des fonds et d’un responsable financier.','Propose as a decision. It is adopted once signed by the project director and a finance officer.')}</span></label>}{error&&<p role="alert">{error}</p>}
   <button className="button primary" disabled={busy}>{t('Envoyer','Send')}</button></form>}</>}
 </section></div>;
}
