import type {Pool} from 'mysql2/promise';
import {openStore,storeConfigured} from './store';
import {RuleError} from './domain';
// Kept on globalThis so development reloads do not open a new pool each time.
const shared=globalThis as unknown as {thebestStore?:Promise<Pool>};
export async function db():Promise<Pool>{
 const unavailable=()=>new RuleError('Service de données indisponible. Réessayez. | Data service unavailable. Please retry.',503);
 if(!storeConfigured(process.env))throw unavailable();
 shared.thebestStore??=openStore(process.env);
 try{return await shared.thebestStore;}
 catch(e){shared.thebestStore=undefined;console.error('thebest237: database',(e as {code?:string}).code||'error');throw unavailable();}
}
