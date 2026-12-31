// Outgoing e-mail through an authenticated mailbox (SMTP). Server only.
import {createTransport} from 'nodemailer';
type Env=Record<string,string|undefined>;
type Message={to:string;bcc?:string[];subject:string;text:string;from?:string;key?:string};
export const mailConfigured=(e:Env)=>!!(e.SMTP_HOST&&e.SMTP_USER&&e.SMTP_PASSWORD&&e.EMAIL_FROM);
// These failures happen before the message is handed over, so a retry cannot duplicate it.
const unsent=new Set(['ECONNECTION','EDNS','EAUTH','ENOAUTH','EENVELOPE','ETLS','ECONFIG']);
export type Delivery={accepted:boolean;uncertain:boolean;id?:string};
export async function sendMail(e:Env,m:Message):Promise<Delivery>{
 const port=Number(e.SMTP_PORT||465);
 const transport=createTransport({host:e.SMTP_HOST,port,secure:port===465,requireTLS:port!==465,auth:{user:e.SMTP_USER!,pass:e.SMTP_PASSWORD!},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:20000});
 const domain=(e.EMAIL_FROM||'').match(/@([a-z0-9.-]+)/i)?.[1]||'localhost';
 try{
  const r=await transport.sendMail({from:m.from||e.EMAIL_FROM,to:m.to,bcc:m.bcc,subject:m.subject,text:m.text,messageId:m.key?`<${m.key.replace(/[^\w.-]/g,'')}@${domain}>`:undefined});
  return {accepted:r.accepted.length>0,uncertain:false,id:r.messageId};
 }catch(error){
  const x=error as {code?:string;responseCode?:number};
  console.error('thebest237: mail failed',x.code||'',x.responseCode||'');
  return {accepted:false,uncertain:!x.responseCode&&!unsent.has(x.code||'')};
 }finally{transport.close();}
}
