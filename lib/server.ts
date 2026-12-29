import {ledgerBatches,appendSql} from './ledger-store';
import {sheetState} from './sources/sheet-state';
import {signedMember} from './admissions';
import {sourceArchive} from './sources/archive';
import {reconcileTontine} from './sources/refresh';
import {alignImportedTurns} from './tontine';
import {restoreCallOrder} from './beneficiary-order';
import { sourceVersion } from '@/data/source-archive';
import { env } from 'cloudflare:workers';
import { encodeState, decodeState } from './codec';
import {emailLogin,sessionUser} from './session';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { State, Member, RuleError, check, businessDay } from './domain';
import {retireOffices} from './managers';
import {accrueLateInterest} from './late-interest';
export function db(){if(!env.DB)throw new RuleError('Service de données indisponible. Réessayez. | Data service unavailable. Please retry.',503);return env.DB;}
export function runtime(){return env as unknown as Record<string,string>;}
export async function readState(){const row=await db().prepare('SELECT state,version,owner FROM communities WHERE id = ?').bind('thebest237').first<{state:string;version:number;owner:string}>();if(!row)return null;
 const state=retireOffices(await decodeState(row.state) as State);
 for(const c of state.cycles)if(c.takeover){if(!c.callOrder)restoreCallOrder(state,c,await sourceArchive());alignImportedTurns(c);}
 const current=state.cycles.find(c=>c.status!=='closed');
 const view=current?.takeover?reconcileTontine(state,await sourceArchive()):state;
 const now=new Date().toISOString();accrueLateInterest(view,businessDay(now,view.settings.timezone),now);
 return {state:view,version:row.version,owner:row.owner};}
export async function authenticated(){const user=emailLogin()?await sessionUser():await getChatGPTUser();check(user,'Connexion requise.','Sign in required.',401);return user;}
export async function context(){const user=await authenticated(),data=await readState();check(data,'Initialisez votre communauté.','Initialize your community.',404);const actor=signedMember(data.state,user);check(actor,'Activez votre dossier via le portail d’inscription.','Activate your profile via the registration portal.',403);return {...data,actor,user};}
export function json(data:unknown,status=200){return Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});}
export function fail(e:unknown){if(e instanceof RuleError)return json({error:e.message},e.status);console.error('thebest237: request failed',e instanceof Error?e.name:'error');return json({error:'Une erreur est survenue. Vérifiez l’état de l’opération avant de réessayer. | Something went wrong. Check the operation status before retrying.'},500);}
export async function body(req:Request){const origin=req.headers.get('origin'),requestOrigin=new URL(req.url).origin;check(!!origin&&origin===requestOrigin,'Origine de requête refusée.','Request origin rejected.',403);check(req.headers.get('content-type')?.includes('application/json'),'JSON requis.','JSON required.',415);const value=await req.text();check(value.length<=100000,'Requête trop volumineuse.','Request is too large.',413);try{return JSON.parse(value);}catch{throw new RuleError('JSON invalide / Invalid JSON');}}
export async function journalWrites(state:State,version:number){
 const rows=await db().prepare('SELECT data FROM ledger_entries ORDER BY rowid').all<{data:string}>();
 return ledgerBatches(state,rows.results.map(r=>r.data)).map(chunk=>db().prepare(appendSql).bind(version+1,chunk,'thebest237',version));
}
export async function saveState(state:State,version:number){const encoded=await encodeState(state);check(encoded.length<1800000,'Le volume de ce cycle nécessite un archivage accompagné.','This cycle volume requires assisted archival.',413);const results=await db().batch([...await journalWrites(state,version),db().prepare('UPDATE communities SET state = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?').bind(encoded,new Date().toISOString(),'thebest237',version)]);check(results.at(-1)!.meta.changes===1,'Une autre personne a enregistré une modification. Rechargez et réessayez.','Another person saved a change. Refresh and retry.',409);}
export async function responseState(state:State,version:number,actor:Member){return {state:sheetState(state,actor,await sourceArchive()),version,actor:{id:actor.id,name:actor.name,email:actor.email,role:actor.role},sourceVersion,importAvailable:!!sourceVersion&&(state.sourceVersion!==sourceVersion||!state.cycles.length)&&actor.role==='president',emailConfigured:!!(runtime().RESEND_API_KEY&&runtime().EMAIL_FROM),schedulerConfigured:!!runtime().CRON_SECRET};}

export function bucket(){check(env.BUCKET,'Service d’archives indisponible.','Archive service unavailable.',503);return env.BUCKET;}
// Full copy of the records after each closed meeting, apart from the database.
export const backupPrefix='backups/';
export async function backup(state:State,cycleId:string,date:string,version:number){
 await bucket().put(backupPrefix+cycleId+'/'+date+'-r'+version+'.json',JSON.stringify({format:'thebest237-backup-v1',exportedAt:new Date().toISOString(),state}),{httpMetadata:{contentType:'application/json'}});
}
