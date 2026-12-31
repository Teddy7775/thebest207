import {cookies} from 'next/headers';
import {body,db,fail,json,runtime} from '@/lib/server';
import {check} from '@/lib/domain';
import {SESSION_DAYS,validSecret,verifyCode} from '@/lib/auth';
import {LOGIN_COOKIE,SESSION_COOKIE,cookieOptions} from '@/lib/session';
export const dynamic='force-dynamic';
export async function POST(req:Request){try{
 const p=await body(req),jar=await cookies(),secret=runtime().AUTH_SECRET;
 check(validSecret(secret),'Connexion non configurée. Contactez le bureau.','Sign-in is not configured. Contact the committee.',503);
 const result=await verifyCode(await db(),secret,jar.get(LOGIN_COOKIE)?.value,p?.code);
 check(result,'Code incorrect ou expiré. Demandez un nouveau code après cinq essais.','Incorrect or expired code. Request a new code after five attempts.',401);
 jar.set(SESSION_COOKIE,result.token,cookieOptions(SESSION_DAYS*86400));
 jar.set(LOGIN_COOKIE,'',cookieOptions(0));
 return json({signedIn:true});
}catch(e){return fail(e);}}
