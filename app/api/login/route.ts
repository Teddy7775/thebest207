import {check} from '@/lib/domain';
import {body,fail,json,readState} from '@/lib/server';
import {emailLogin,endSession,requestCode,useCode as redeem} from '@/lib/session';
export const dynamic='force-dynamic';
export async function GET(){return json({method:emailLogin()?'email':'chatgpt'});}
export async function POST(req:Request){try{
 const p=await body(req);
 if(p.action==='logout'){
  if(!emailLogin())return json({next:'/signout-with-chatgpt?return_to=/'});
  await endSession();return json({next:'/'});
 }
 check(emailLogin(),'La connexion par e-mail n’est pas encore configurée.','Email sign-in is not set up yet.',503);
 if(p.action==='request'){
  const data=await readState();
  return json({id:await requestCode(p.email,p.lang==='en'?'en':'fr',email=>!!data?.state.members.some(m=>m.active&&m.email.toLowerCase()===email))});
 }
 check(p.action==='verify','Action inconnue.','Unknown action.');
 await redeem(p.id,p.code,p.remember!==false);
 return json({ok:true});
}catch(e){return fail(e);}}
