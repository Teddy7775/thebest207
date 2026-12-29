import {cookies} from 'next/headers';
import {env} from 'cloudflare:workers';
import {check,RuleError} from './domain';
import {cleanEmail,codeMessage,digest,mailUserId,newCode,newToken,CODE_MINUTES,DAILY_CODES,HOURLY_CODES,DAILY_UNKNOWN,MAX_TRIES,REMEMBER_DAYS,RESEND_SECONDS,SHARED_HOURS} from './login';

const vars=()=>env as unknown as Record<string,string|undefined>;
const db=()=>{check(env.DB,'Service de données indisponible. Réessayez.','Data service unavailable. Please retry.',503);return env.DB;};
const COOKIE='__Host-thebest237';
const iso=(ms=0)=>new Date(Date.now()+ms).toISOString();
// Once the email service is set up, codes replace the ChatGPT account and the
// identity headers of the host are no longer read at all.
export const emailLogin=()=>!!(vars().RESEND_API_KEY&&vars().EMAIL_FROM);

export async function sessionUser(){
 const token=(await cookies()).get(COOKIE)?.value;
 if(!token||!/^[0-9a-f]{64}$/.test(token))return null;
 const id=await digest(token),row=await db().prepare('SELECT email,remember,expires_at FROM login_sessions WHERE id=? AND expires_at>?').bind(id,iso()).first<{email:string;remember:number;expires_at:string}>();
 if(!row)return null;
 // A phone in regular use stays signed in; write at most once a day.
 if(row.remember&&Date.parse(row.expires_at)-Date.now()<(REMEMBER_DAYS-1)*86400000){
  const expires=iso(REMEMBER_DAYS*86400000);
  await db().prepare('UPDATE login_sessions SET expires_at=? WHERE id=?').bind(expires,id).run();
  try{await setCookie(token,true);}catch{/* read-only context: the next API call renews it */}
 }
 return {userId:mailUserId(row.email),displayName:row.email,email:row.email,fullName:null};
}
async function setCookie(token:string,remember:boolean){
 (await cookies()).set(COOKIE,token,{httpOnly:true,secure:true,sameSite:'lax',path:'/',...(remember?{maxAge:REMEMBER_DAYS*86400}:{})});
}

export async function sendMail(message:{to:string;subject:string;text:string},key:string){
 const v=vars();
 for(let attempt=0;;attempt++){
  let status=0;
  try{
   const r=await fetch((v.RESEND_API_URL||'https://api.resend.com')+'/emails',{method:'POST',headers:{Authorization:'Bearer '+v.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({from:v.EMAIL_FROM,to:[message.to],subject:message.subject,text:message.text}),signal:AbortSignal.timeout(10000)});
   if(r.ok)return true;
   status=r.status;
  }catch{/* network: same retry */}
  // A whole room signing in at once can exceed the provider's rate for a moment.
  if(attempt>=5||status&&status!==429&&status<500){console.error('thebest237: email refused',status);return false;}
  await new Promise(done=>setTimeout(done,400*2**attempt+Math.random()*400));
 }
}

export async function requestCode(input:unknown,lang:'fr'|'en',known:(email:string)=>boolean){
 const email=cleanEmail(input),who=await digest(email),id=crypto.randomUUID(),code=newCode(),familiar=known(email)?1:0;
 // Counting and recording are one statement: parallel requests cannot exceed the limits.
 const [,,made]=await db().batch([
  db().prepare('DELETE FROM login_codes WHERE created_at<?').bind(iso(-86400000)),
  db().prepare('DELETE FROM login_sessions WHERE expires_at<?').bind(iso()),
  db().prepare(`INSERT INTO login_codes (id,who,email,code,tries,known,created_at,expires_at)
   SELECT ?1,?2,?3,?4,0,?5,?6,?7
   WHERE NOT EXISTS (SELECT 1 FROM login_codes WHERE who=?2 AND created_at>?8)
   AND (SELECT COUNT(*) FROM login_codes WHERE who=?2 AND created_at>?9)<?10
   AND (SELECT COUNT(*) FROM login_codes WHERE who=?2)<?11`).bind(id,who,email,await digest(id,code),familiar,iso(),iso(CODE_MINUTES*60000),iso(-RESEND_SECONDS*1000),iso(-3600000),HOURLY_CODES,DAILY_CODES)
 ]);
 check(made.meta.changes===1,'Un code a déjà été demandé. Attendez une minute, ou réessayez plus tard après plusieurs demandes.','A code was already requested. Wait a minute, or try later after several requests.',429);
 if(!familiar){
  const n=await db().prepare('SELECT COUNT(*) AS n FROM login_codes WHERE known=0 AND rowid<=(SELECT rowid FROM login_codes WHERE id=?)').bind(id).first<{n:number}>();
  // Same answer as usual: the reply never tells whether an address is a member's.
  if((n?.n||0)>DAILY_UNKNOWN){console.error('thebest237: unknown address quota reached');return id;}
 }
 if(!await sendMail({to:email,...codeMessage(code,lang)},'login-'+id)){
  // Not the member's fault: do not count this attempt.
  await db().prepare('DELETE FROM login_codes WHERE id=?').bind(id).run();
  throw new RuleError('L’e-mail n’a pas pu partir. Réessayez dans un instant ou contactez le bureau. | The email could not be sent. Try again shortly or contact the committee.',503);
 }
 return id;
}

export async function useCode(id:unknown,input:unknown,remember:boolean){
 const code=String(input??'').replace(/\D/g,'');
 check(typeof id==='string'&&code.length===6,'Le code contient six chiffres.','The code has six digits.');
 // The try is counted before the comparison, so parallel guesses gain nothing.
 const row=await db().prepare('UPDATE login_codes SET tries=tries+1 WHERE id=? AND tries<? AND used_at IS NULL AND expires_at>? RETURNING email,code').bind(id,MAX_TRIES,iso()).first<{email:string;code:string}>();
 check(row,'Ce code n’est plus valable. Demandez-en un nouveau.','This code is no longer valid. Request a new one.',410);
 check(row.code===await digest(id,code),'Code incorrect. Utilisez le dernier e-mail reçu.','Wrong code. Use the latest email received.');
 const token=newToken(),now=iso();
 const [used]=await db().batch([
  db().prepare('UPDATE login_codes SET used_at=? WHERE id=? AND used_at IS NULL').bind(now,id),
  db().prepare('INSERT INTO login_sessions (id,email,remember,created_at,expires_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM login_codes WHERE id=? AND used_at=?) AND changes()=1').bind(await digest(token),row.email,Number(remember),now,iso(remember?REMEMBER_DAYS*86400000:SHARED_HOURS*3600000),id,now)
 ]);
 check(used.meta.changes===1,'Ce code n’est plus valable. Demandez-en un nouveau.','This code is no longer valid. Request a new one.',410);
 await setCookie(token,remember);
}
export async function endSession(){
 const jar=await cookies(),token=jar.get(COOKIE)?.value;
 if(token)await db().prepare('DELETE FROM login_sessions WHERE id=?').bind(await digest(token)).run();
 jar.set(COOKIE,'',{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:0});
}
// Suspension or a new address signs out every device, pending codes included.
export async function endAllSessions(email:string){
 if(!emailLogin()||!email)return;
 await db().batch([db().prepare('DELETE FROM login_sessions WHERE email=?').bind(email.toLowerCase()),db().prepare('UPDATE login_codes SET used_at=? WHERE email=? AND used_at IS NULL').bind(iso(),email.toLowerCase())]);
}
