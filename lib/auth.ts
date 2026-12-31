// Passwordless sign-in: an eight-digit code sent by e-mail, then a random
// session token. Only hashes are stored. Identity never comes from request headers.
import {createHash,createHmac,randomBytes,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import type {Pool} from 'mysql2/promise';
import {first,run} from './store.ts';

export const CODE_MINUTES=10,SESSION_DAYS=7,MAX_ATTEMPTS=5,EMAIL_HOURLY=8,TOTAL_HOURLY=200;
const HOUR=3600000;
export type User={userId:string;email:string;displayName:string;fullName:string|null};
const sha=(v:string)=>createHash('sha256').update(v).digest('hex');
const codeHash=(secret:string,id:string,code:string)=>createHmac('sha256',secret).update(id+':'+code).digest('hex');
export const validSecret=(v?:string)=>!!v&&v.length>=32;

export function normalizeEmail(v:unknown){
 const email=typeof v==='string'?v.trim().toLowerCase():'';
 return email.length<=190&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(email)?email:null;
}
// The row is inserted before counting, so simultaneous requests cannot pass the limits.
export async function requestCode(db:Pool,secret:string,email:string,now=Date.now()){
 const challenge=randomBytes(32).toString('hex'),code=String(randomInt(0,1e8)).padStart(8,'0');
 await run(db,'DELETE FROM login_codes WHERE created_at<?',[now-24*HOUR]);
 await run(db,'DELETE FROM login_sessions WHERE expires_at<?',[now]);
 await run(db,'INSERT INTO login_codes(id,email,code_hash,created_at,expires_at) VALUES (?,?,?,?,?)',[challenge,email,codeHash(secret,challenge,code),now,now+CODE_MINUTES*60000]);
 const mine=await first<{n:number}>(db,'SELECT COUNT(*) n FROM login_codes WHERE email=? AND created_at>?',[email,now-HOUR]);
 const all=await first<{n:number}>(db,'SELECT COUNT(*) n FROM login_codes WHERE created_at>?',[now-HOUR]);
 if(mine!.n>EMAIL_HOURLY||all!.n>TOTAL_HOURLY){await run(db,'DELETE FROM login_codes WHERE id=?',[challenge]);return null;}
 return {challenge,code};
}
export async function verifyCode(db:Pool,secret:string,challenge:unknown,code:unknown,now=Date.now()){
 if(typeof challenge!=='string'||!/^[a-f0-9]{64}$/.test(challenge)||typeof code!=='string'||!/^\d{8}$/.test(code))return null;
 // Count the attempt before comparing: parallel guesses share the same limit.
 if(await run(db,'UPDATE login_codes SET attempts=attempts+1 WHERE id=? AND used=0 AND attempts<? AND expires_at>?',[challenge,MAX_ATTEMPTS,now])!==1)return null;
 const row=(await first<{email:string;code_hash:string}>(db,'SELECT email,code_hash FROM login_codes WHERE id=?',[challenge]))!;
 if(!timingSafeEqual(Buffer.from(row.code_hash,'hex'),Buffer.from(codeHash(secret,challenge,code),'hex')))return null;
 if(await run(db,'UPDATE login_codes SET used=1 WHERE id=? AND used=0',[challenge])!==1)return null;
 await run(db,'INSERT IGNORE INTO users(id,email,created_at) VALUES (?,?,?)',[randomUUID(),row.email,now]);
 const user=(await first<{id:string}>(db,'SELECT id FROM users WHERE email=?',[row.email]))!;
 const token=randomBytes(32).toString('hex');
 await run(db,'INSERT INTO login_sessions(token_hash,user_id,created_at,expires_at) VALUES (?,?,?,?)',[sha(token),user.id,now,now+SESSION_DAYS*24*HOUR]);
 return {token,userId:user.id};
}
export async function sessionUser(db:Pool,token:string|undefined,now=Date.now()):Promise<User|null>{
 if(!token||!/^[a-f0-9]{64}$/.test(token))return null;
 const u=await first<{id:string;email:string}>(db,'SELECT u.id,u.email FROM login_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',[sha(token),now]);
 return u&&{userId:u.id,email:u.email,displayName:u.email,fullName:null};
}
export async function endSession(db:Pool,token:string|undefined){if(token)await run(db,'DELETE FROM login_sessions WHERE token_hash=?',[sha(token)]);}
