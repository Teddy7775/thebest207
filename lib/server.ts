import {commitState,first} from './store';
import {db} from './database';
import {mailConfigured} from './mail';
import {sheetState} from './sources/sheet-state';
import {signedMember} from './admissions';
import {sourceArchive} from './sources/archive';
import {reconcileTontine} from './sources/refresh';
import {can,rights,rightsChangeAt} from './permissions';
import {currentInterim,viewer} from './interim';
import {alignImportedTurns} from './tontine';
import {restoreCallOrder} from './beneficiary-order';
import { sourceVersion } from '@/data/source-archive';
import { encodeState, decodeState } from './codec';
import { currentUser } from './session';
import { State, Member, RuleError, check } from './domain';
export {db};
export function runtime(){return process.env as Record<string,string>;}
export async function readState(){const row=await first<{state:string;version:number;owner:string}>(await db(),'SELECT state,version,owner FROM communities WHERE id = ?',['thebest237']);if(!row)return null;
 const state=await decodeState(row.state) as State;
 for(const c of state.cycles)if(c.takeover){if(!c.callOrder)restoreCallOrder(state,c,await sourceArchive());alignImportedTurns(c);}
 const current=state.cycles.find(c=>c.status!=='closed');
 const view=current?.takeover?reconcileTontine(state,await sourceArchive()):state;
 return {state:view,version:row.version,owner:row.owner};}
export async function authenticated(){const user=await currentUser();check(user,'Connexion requise.','Sign in required.',401);return user;}
export async function context(){const user=await authenticated(),data=await readState();check(data,'Initialisez votre communauté.','Initialize your community.',404);const actor=signedMember(data.state,user);check(actor,'Activez votre dossier via le portail d’inscription.','Activate your profile via the registration portal.',403);return {...data,actor:viewer(data.state,actor),user};}
export function json(data:unknown,status=200){return Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});}
export function fail(e:unknown){if(e instanceof RuleError)return json({error:e.message},e.status);console.error('thebest237: request failed',e instanceof Error?e.name:'error');return json({error:'Une erreur est survenue. Vérifiez l’état de l’opération avant de réessayer. | Something went wrong. Check the operation status before retrying.'},500);}
// Behind Hostinger's proxy req.url holds the internal address, so the public one is configured.
export function publicOrigin(req:Request){const v=process.env.APP_ORIGIN;if(v)return new URL(v).origin;check(process.env.NODE_ENV!=='production','Adresse du site non configurée (APP_ORIGIN).','Site address is not configured (APP_ORIGIN).',503);return new URL(req.url).origin;}
export async function body(req:Request){const origin=req.headers.get('origin'),requestOrigin=publicOrigin(req);check(!!origin&&origin===requestOrigin,'Origine de requête refusée.','Request origin rejected.',403);check(req.headers.get('content-type')?.includes('application/json'),'JSON requis.','JSON required.',415);const value=await req.text();check(value.length<=100000,'Requête trop volumineuse.','Request is too large.',413);try{return JSON.parse(value);}catch{throw new RuleError('JSON invalide / Invalid JSON');}}
export async function saveState(state:State,version:number,extra:{journal?:State;archive?:{id:string;cycle:string;content:string}}={}){const encoded=await encodeState(state);check(encoded.length<1800000,'Le volume de ce cycle nécessite un archivage accompagné.','This cycle volume requires assisted archival.',413);const saved=await commitState(await db(),{id:'thebest237',version,encoded,journal:extra.journal||state,archive:extra.archive});check(saved,'Une autre personne a enregistré une modification. Rechargez et réessayez.','Another person saved a change. Refresh and retry.',409);}
// What this person may do right now, and when a temporary duty next starts or ends.
export const actorView=(s:State,a:Member)=>{const i=currentInterim(s);return {id:a.id,name:a.name,email:a.email,role:viewer(s,a).role,office:s.members.find(m=>m.id===a.id)?.role||a.role,can:rights(s,a),changesAt:rightsChangeAt(s,a),interim:i?{own:i.memberId===a.id,name:i.name,origin:i.origin,until:i.until,voteBy:i.voteBy}:undefined};};
export async function responseState(state:State,version:number,actor:Member){return {state:sheetState(state,viewer(state,actor),await sourceArchive()),version,actor:actorView(state,actor),sourceVersion,importAvailable:!!sourceVersion&&(state.sourceVersion!==sourceVersion||!state.cycles.length)&&can(state,actor,'admin'),emailConfigured:mailConfigured(runtime()),schedulerConfigured:!!runtime().CRON_SECRET};}
