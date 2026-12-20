import {check,dateValid,uid} from '../domain.ts';
import type {State} from '../domain.ts';
import type {SourceRecord} from './model.ts';
export type SourceCorrection={id:string;recordId:string;memberId:string;at:string;by:string;reason:string;amount?:number;date?:string;expected?:number;previous:unknown};
export function correctedRecords(records:SourceRecord[],corrections:SourceCorrection[]=[]){return records.map(r=>{const edits=corrections.filter(e=>e.recordId===r.id);let v=structuredClone(r);for(const e of edits){if(e.amount!==undefined)v.amount=e.amount;if(e.date!==undefined)v.date=e.date;if(e.expected!==undefined)v.values.expected=e.expected;}if(edits.length)v.values={...v.values,corrected:true,corrections:edits.map(({previous,...e})=>e)};return v;});}
export function correctSource(original:State,actorId:string,record:SourceRecord,p:any,now=new Date().toISOString()):State{
 const s=structuredClone(original),actor=s.members.find(m=>m.id===actorId&&m.active),m=s.members.find(m=>m.sourceKey===record.memberKey);
 check(actor&&['president','treasurer','financial_secretary','investment_director'].includes(actor.role),'Responsable financier requis.','Finance officer required.',403);check(m&&record.memberKey,'Une écriture individuelle est requise.','An individual record is required.');
 check(m.id!==actor.id,'Correction de votre propre dossier interdite.','Cannot correct your own record.',403);
 check(actor.role!=='investment_director'||['gold_deposit','gold_withdrawal','loan_disbursement','loan_repayment'].includes(record.category),'Cette correction nécessite le secrétaire financier ou la trésorerie.','This correction requires the financial secretary or treasurer.',403);
 check(!['draw','projection','gold_statement','death_statement','credit_statement','attendance','tontine_line'].includes(record.category),'Ce relevé exige une vérification de ses cellules sources.','This statement requires verification of its source cells.');
 check(typeof p.reason==='string'&&p.reason.trim().length>=8&&p.reason.length<=500,'Précisez le motif et la pièce de référence.','Provide the reason and supporting reference.');
 const expected=record.category==='tontine_status'?p.expected:undefined,amount=record.category==='tontine_status'?undefined:p.amount,v=expected??amount;
 check(Number.isSafeInteger(v)&&v>=0&&v<=100000000,'Montant invalide.','Invalid amount.');check(dateValid(p.date),'Date invalide.','Invalid date.');
 const previous=correctedRecords([record],s.sourceCorrections)[0];const correction:SourceCorrection={id:uid(),recordId:record.id,memberId:m.id,at:now,by:actorId,reason:p.reason.trim(),amount,expected,date:p.date,previous:{amount:previous.amount,date:previous.date,expected:previous.values.expected}};
 // Keep imported operational records aligned without rewriting history or releasing unverified cash.
 const imported=s.entries.find(e=>e.id==='import-'+record.id),cy=imported?s.cycles.find(c=>c.id===imported.cycleId):undefined;
 if(imported&&cy&&amount!==undefined){
  check(p.date>=cy.start&&p.date<=cy.end&&(!cy.takeover||p.date<=cy.takeover.asOf),'Une correction de reprise doit rester dans la période historique importée.','An import correction must remain within the imported historical period.');
  const prior=s.entries.filter(e=>e.relatedId==='source-import:'+record.id&&e.account===imported.account),effective=prior.reduce((a,e)=>a+e.amount,0),signed=['payout','gold_withdrawal','savings_withdrawal'].includes(record.category)?-amount:amount;
  const last=prior.at(-1)||imported;const base={...imported,actor:actorId,at:now,memo:'Correction de reprise / Import correction · '+correction.reason};
  s.entries.push({...base,id:uid(),amount:-effective,date:last.date,sessionId:last.sessionId},{...base,id:uid(),amount:signed,date:p.date,sessionId:cy.sessions.find(x=>x.date===p.date)?.id});
  if(signed!==effective)s.entries.push({id:uid(),at:now,date:p.date,cycleId:cy.id,kind:'source_reconciliation_hold',account:imported.account,amount:effective-signed,memo:'Écart historique à rapprocher / Historical adjustment awaiting reconciliation',actor:actorId,relatedId:correction.id});
  if(record.category==='membership')s.entries.push({...base,id:uid(),kind:'membership_tracking',account:'membership_paid',amount:signed-effective,date:p.date});
 }
 s.sourceCorrections=[...(s.sourceCorrections||[]),correction];s.audit.push({id:uid(),at:now,actor:actorId,action:'correctSource',detail:JSON.stringify(correction)});return s;
}
