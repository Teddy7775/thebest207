import {check} from './domain.ts';
// Sign-in by a one-time code sent to the member's own address.
export const CODE_MINUTES=10,MAX_TRIES=5,RESEND_SECONDS=60;
// Per address. Low enough that guessing a six-digit code stays hopeless.
export const HOURLY_CODES=5,DAILY_CODES=15;
// Addresses unknown to the community, all together and per day: strangers cannot
// use up the sending quota that members need (100 a day on Resend's free plan).
export const DAILY_UNKNOWN=60;
export const REMEMBER_DAYS=30,SHARED_HOURS=12;
const PREFIX='mail:';
export const mailUserId=(email:string)=>PREFIX+email;
export function cleanEmail(value:unknown){
 const email=String(value??'').trim().toLowerCase();
 check(email.length<=254&&/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email),'Vérifiez l’adresse e-mail.','Check the email address.');
 return email;
}
export function newCode(){
 // Reject the uneven tail so that every code is equally likely.
 let n;do{n=crypto.getRandomValues(new Uint32Array(1))[0];}while(n>=4294000000);
 return String(n%1000000).padStart(6,'0');
}
export const newToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
export async function digest(...parts:string[]){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(parts)))),n=>n.toString(16).padStart(2,'0')).join('');
}
export function codeMessage(code:string,lang:'fr'|'en'){
 return lang==='en'?{subject:`${code} is your THEBEST237 code`,text:`Your THEBEST237 sign-in code is ${code}\n\nIt works once and expires in ${CODE_MINUTES} minutes. Never share it: the committee will never ask for it.\n\nIf you did not request it, ignore this email. Nobody can sign in without the code.`}
 :{subject:`${code} est votre code THEBEST237`,text:`Votre code de connexion THEBEST237 est ${code}\n\nIl sert une seule fois et expire dans ${CODE_MINUTES} minutes. Ne le donnez à personne : le bureau ne vous le demandera jamais.\n\nSi vous n’avez rien demandé, ignorez ce message. Personne ne peut se connecter sans ce code.`};
}
