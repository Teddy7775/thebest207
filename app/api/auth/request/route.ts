import {cookies} from 'next/headers';
import {body,db,fail,json,runtime} from '@/lib/server';
import {check} from '@/lib/domain';
import {CODE_MINUTES,normalizeEmail,requestCode,validSecret} from '@/lib/auth';
import {mailConfigured,sendMail} from '@/lib/mail';
import {LOGIN_COOKIE,cookieOptions} from '@/lib/session';
export const dynamic='force-dynamic';
export async function POST(req:Request){try{
 const p=await body(req),env=runtime(),email=normalizeEmail(p?.email);
 check(email,'Adresse e-mail invalide.','Invalid email address.');
 const development=process.env.NODE_ENV!=='production';
 check(validSecret(env.AUTH_SECRET)&&(development||mailConfigured(env)),'Connexion non configurée. Contactez le bureau.','Sign-in is not configured. Contact the committee.',503);
 const issued=await requestCode(await db(),env.AUTH_SECRET,email);
 check(issued,'Trop de demandes. Réessayez dans une heure.','Too many requests. Try again in one hour.',429);
 if(mailConfigured(env)){
  const sent=await sendMail(env,{to:email,subject:'THEBEST237 · Code de connexion / Sign-in code',text:`Votre code : ${issued.code}\nIl expire dans ${CODE_MINUTES} minutes. Ne le communiquez à personne, même au bureau.\nSi vous n’avez rien demandé, ignorez ce message.\n\nYour code: ${issued.code}\nIt expires in ${CODE_MINUTES} minutes. Never share it, not even with the committee.\nIf you did not request it, ignore this message.`});
  check(sent.accepted||sent.uncertain,'Le code n’a pas pu être envoyé. Réessayez plus tard.','The code could not be sent. Try again later.',502);
 }else console.log('[développement] code de connexion :',issued.code);
 (await cookies()).set(LOGIN_COOKIE,issued.challenge,cookieOptions(CODE_MINUTES*60));
 return json({sent:true});
}catch(e){return fail(e);}}
