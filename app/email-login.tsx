'use client';
import React,{useEffect,useState} from 'react';
import {LockKeyhole,Mail} from 'lucide-react';
type Lang='fr'|'en';
const post=async(input:unknown)=>{
 const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}),d=await r.json() as {error?:string;id?:string;next?:string};
 if(!r.ok)throw Error(d.error);return d;
};
export async function signOut(){
 try{const {next}=await post({action:'logout'});window.location.href=next||'/';}
 catch{window.alert('Déconnexion impossible : vérifiez votre connexion internet. / Could not sign out: check your internet connection.');}
}
export default function EmailLogin({lang,returnTo,onDone}:{lang:Lang;returnTo:string;onDone:()=>unknown}){
 const t=(f:string,e:string)=>lang==='fr'?f:e;
 const [method,setMethod]=useState(''),[email,setEmail]=useState(''),[id,setId]=useState(''),[code,setCode]=useState(''),[remember,setRemember]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[wait,setWait]=useState(0);
 const failed=(e:unknown)=>{const p=(e as Error).message.split(' | ');setError((lang==='fr'?p[0]:p[1]||p[0])||t('Connexion impossible.','Could not sign in.'));};
 useEffect(()=>{fetch('/api/login',{cache:'no-store'}).then(r=>r.json()).then(d=>setMethod((d as {method:string}).method)).catch(()=>setMethod('email'));},[]);
 useEffect(()=>{if(!wait)return;const timer=setTimeout(()=>setWait(wait-1),1000);return()=>clearTimeout(timer);},[wait]);
 async function send(e?:React.FormEvent){
  e?.preventDefault();if(busy)return;setBusy(true);setError('');
  try{const d=await post({action:'request',email,lang});setId(d.id!);setCode('');setWait(60);}catch(e){failed(e);}finally{setBusy(false);}
 }
 async function verify(e:React.FormEvent){
  e.preventDefault();if(busy)return;setBusy(true);setError('');
  try{await post({action:'verify',id,code,remember});await onDone();}catch(e){failed(e);setCode('');}finally{setBusy(false);}
 }
 if(!method)return <p role="status">{t('Ouverture…','Opening…')}</p>;
 if(method==='chatgpt')return <a className="button primary" href={'/signin-with-chatgpt?return_to='+encodeURIComponent(returnTo)} target="_top"><LockKeyhole size={16}/>{t('Continuer avec ChatGPT','Continue with ChatGPT')}</a>;
 return <div className="email-login">{!id?<form onSubmit={send}>
   <label htmlFor="login-email">{t('Votre adresse e-mail','Your email address')}</label>
   <input id="login-email" type="email" inputMode="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/>
   <small>{t('Celle que le bureau connaît. Vous recevrez un code à six chiffres.','The one the committee has on record. You will receive a six-digit code.')}</small>
   <button className="button primary" disabled={busy}><Mail size={16}/>{busy?t('Envoi…','Sending…'):t('Recevoir mon code','Send my code')}</button></form>
  :<form onSubmit={verify}>
   <label htmlFor="login-code">{t('Code reçu par e-mail','Code received by email')}</label>
   <input id="login-code" className="login-code" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={7} value={code} onChange={e=>setCode(e.target.value.replace(/[^\d ]/g,''))}/>
   <small>{t('Envoyé à ','Sent to ')}<b>{email.trim()}</b>. {t('Valable 10 minutes. Rien reçu ? Regardez dans les indésirables, puis contactez le bureau.','Valid for 10 minutes. Nothing received? Check your spam folder, then contact the committee.')}</small>
   <label className="login-remember"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/><span>{t('Rester connecté sur cet appareil. Décochez si vous le partagez.','Stay signed in on this device. Untick if you share it.')}</span></label>
   <button className="button primary" disabled={busy||code.replace(/\D/g,'').length!==6}><LockKeyhole size={16}/>{t('Se connecter','Sign in')}</button>
   <div className="login-again"><button type="button" className="text-button" disabled={busy||wait>0} onClick={()=>send()}>{wait?t('Nouveau code dans ','New code in ')+wait+' s':t('Renvoyer un code','Send a new code')}</button><button type="button" className="text-button" onClick={()=>{setId('');setError('');}}>{t('Changer d’adresse','Change address')}</button></div></form>}
  {error&&<p className="login-error" role="alert">{error}</p>}</div>;
}
