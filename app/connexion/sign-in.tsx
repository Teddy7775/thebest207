'use client';
import {useState,type FormEvent} from 'react';
import {Globe,LockKeyhole,Mail} from 'lucide-react';

export default function SignIn({returnTo}:{returnTo:string}){
 const [lang,setLang]=useState<'fr'|'en'>('fr'),[email,setEmail]=useState(''),[code,setCode]=useState('');
 const [step,setStep]=useState<'email'|'code'>('email'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const t=(f:string,e:string)=>lang==='fr'?f:e;
 async function post(path:string,data:object){
  setBusy(true);setError('');
  try{
   const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
   if(r.ok)return true;
   const message=String((await r.json().catch(()=>({}))).error||'').split(' | ');
   setError((lang==='fr'?message[0]:message[1]||message[0])||t('Une erreur est survenue. Réessayez.','Something went wrong. Try again.'));
  }catch{setError(t('Connexion au serveur impossible. Vérifiez votre réseau.','Cannot reach the server. Check your connection.'));}
  finally{setBusy(false);}
  return false;
 }
 async function sendCode(e:FormEvent){e.preventDefault();if(await post('/api/auth/request',{email})){setCode('');setStep('code');}}
 async function confirm(e:FormEvent){e.preventDefault();if(await post('/api/auth/verify',{code:code.replace(/\s/g,'')}))location.assign(returnTo);}
 return <main className="join-space">
 <header><img alt="TheBest237" src="/thebest-logo.png" width={70} height={48}/><div><button className="language" onClick={()=>setLang(lang==='fr'?'en':'fr')}><Globe size={16}/>{lang.toUpperCase()}</button></div></header>
 <div className="sign-in"><section className="join-form">
 <h1>{t('Connexion','Sign in')}</h1>
 {error&&<div role="alert" className="notice error">{error}</div>}
 {step==='email'?<form onSubmit={sendCode}>
 <p>{t('Nous vous envoyons un code à usage unique. Utilisez l’adresse e-mail connue du bureau.','We will send you a one-time code. Use the email address the committee has on file.')}</p>
 <label>{t('Adresse e-mail','Email address')}<input type="email" name="email" autoComplete="email" required autoFocus value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <button className="button primary" disabled={busy}><Mail size={16}/>{busy?t('Envoi…','Sending…'):t('Recevoir mon code','Send my code')}</button>
 </form>:<form onSubmit={confirm}>
 <p>{t('Saisissez le code à 8 chiffres envoyé à ','Enter the 8-digit code sent to ')}<b>{email}</b>. {t('Il expire dans 10 minutes. Vérifiez aussi vos courriers indésirables.','It expires in 10 minutes. Check your spam folder too.')}</p>
 <label>{t('Code de connexion','Sign-in code')}<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{8,9}" maxLength={9} required autoFocus value={code} onChange={e=>setCode(e.target.value)}/></label>
 <button className="button primary" disabled={busy}><LockKeyhole size={16}/>{busy?t('Vérification…','Checking…'):t('Se connecter','Sign in')}</button>
 <button type="button" className="text-button" disabled={busy} onClick={()=>{setStep('email');setError('');}}>{t('Changer d’adresse ou renvoyer un code','Change address or send a new code')}</button>
 </form>}
 </section></div></main>;
}
