import { check } from '../domain.ts';
import { mailConfigured } from '../mail.ts';
import type { Payment } from './model';
import type { Observation } from './ledger';
type Env=Record<string,string>;
export function paymentConfig(e:Env){const test=e.PAYMENTS_MODE!=='live',enabled=test||e.PAYMENTS_LIVE_ENABLED==='true',purposes=(v:string|undefined)=>(v||'').split(',').filter(Boolean);return {test,privateSite:true,emailConfigured:mailConfigured(e),webhookReady:e.PAYMENTS_WEBHOOK_READY==='true',stripe:{configured:!!e.STRIPE_SECRET_KEY&&enabled,kinds:test?['contribution','gold','membership','death','operating','bureau','age_budget','replenishment','savings','fine']:purposes(e.STRIPE_APPROVED_KINDS)},paypal:{configured:!!(e.PAYPAL_CLIENT_ID&&e.PAYPAL_CLIENT_SECRET&&e.PAYPAL_MERCHANT_ID)&&enabled,kinds:test?['contribution','gold','membership','death','operating','bureau','age_budget','replenishment','savings','fine']:purposes(e.PAYPAL_APPROVED_KINDS)}};}
async function request(url:string,init:RequestInit){const r=await fetch(url,{...init,signal:AbortSignal.timeout(15000)});const d:any=await r.json().catch(()=>({}));check(r.ok,'Le prestataire n’a pas confirmé cette opération. Vérifiez son statut avant de réessayer.','Provider did not confirm the operation. Check its status before retrying.',502);return d;}
function stripe(e:Env,path:string,init:RequestInit={}){check(e.STRIPE_SECRET_KEY,'Stripe n’est pas configuré.','Stripe is not configured.',503);return request('https://api.stripe.com/v1/'+path,{...init,headers:{Authorization:'Bearer '+e.STRIPE_SECRET_KEY,...init.headers}});}
function paypalBase(e:Env){return e.PAYMENTS_MODE==='live'?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com';}
export async function paypal(e:Env,path:string,init:RequestInit={}){check(e.PAYPAL_CLIENT_ID&&e.PAYPAL_CLIENT_SECRET,'PayPal n’est pas configuré.','PayPal is not configured.',503);const token=await request(paypalBase(e)+'/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+btoa(e.PAYPAL_CLIENT_ID+':'+e.PAYPAL_CLIENT_SECRET),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});return request(paypalBase(e)+path,{...init,headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json',...init.headers}});}
export async function createCheckout(p:Payment,e:Env,origin:string,memberCode:string){
 const cfg=paymentConfig(e);check(cfg[p.provider].configured&&cfg[p.provider].kinds.includes(p.kind),'Ce moyen de paiement n’est pas activé pour cette contribution.','This payment method is not enabled for this contribution.',503);
 check(/^https:\/\//.test(origin)||p.test,'Une adresse HTTPS est requise.','HTTPS origin required.');const success=origin+'/?payment='+encodeURIComponent(p.id),cancel=success+'&cancelled=1';
 if(p.provider==='stripe'){
  check(p.test?e.STRIPE_SECRET_KEY.startsWith('sk_test_'):e.STRIPE_SECRET_KEY.startsWith('sk_live_'),'Clé Stripe incompatible avec le mode choisi.','Stripe key does not match the selected mode.');
  const data=new URLSearchParams({mode:'payment',success_url:success,cancel_url:cancel,'payment_method_types[0]':'card','line_items[0][quantity]':'1','line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':String(p.amount),'line_items[0][price_data][product_data][name]':'TheBest237 · '+p.kind,client_reference_id:p.id,'metadata[payment_id]':p.id,'metadata[member_code]':memberCode,'payment_intent_data[metadata][payment_id]':p.id});
  const result=await stripe(e,'checkout/sessions',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':p.id},body:data});
  check(typeof result.id==='string'&&typeof result.url==='string'&&new URL(result.url).hostname==='checkout.stripe.com','Réponse Stripe invalide.','Invalid Stripe response.');return {providerId:result.id,checkoutUrl:result.url};
 }
 const result=await paypal(e,'/v2/checkout/orders',{method:'POST',headers:{'PayPal-Request-Id':p.id},body:JSON.stringify({intent:'CAPTURE',purchase_units:[{reference_id:p.id,custom_id:p.id,description:'TheBest237 · '+p.kind,amount:{currency_code:'USD',value:(p.amount/100).toFixed(2)},payee:{merchant_id:e.PAYPAL_MERCHANT_ID}}],payment_source:{paypal:{experience_context:{brand_name:'TheBest237',shipping_preference:'NO_SHIPPING',user_action:'PAY_NOW',return_url:success,cancel_url:cancel}}}})});
 const link=result.links?.find((l:any)=>['payer-action','approve'].includes(l.rel))?.href;check(link&&typeof result.id==='string','Lien PayPal indisponible.','PayPal link unavailable.');const host=new URL(link).hostname;check(host===(p.test?'www.sandbox.paypal.com':'www.paypal.com'),'Domaine PayPal inattendu.','Unexpected PayPal domain.');return {providerId:result.id,checkoutUrl:link};
}
export async function observeProvider(p:Payment,e:Env,capture=false):Promise<Observation>{
 check(p.providerId,'Le paiement est encore en création. Reprenez la même demande.','Payment is still being created. Resume the same request.',409);
 if(p.provider==='stripe'){
  const d=await stripe(e,'checkout/sessions/'+encodeURIComponent(p.providerId)+'?expand[]=payment_intent.latest_charge.balance_transaction');
  check(d.client_reference_id===p.id&&d.metadata?.payment_id===p.id,'Référence Stripe incohérente.','Stripe reference mismatch.');
  const charge=d.payment_intent?.latest_charge,bt=charge?.balance_transaction;let disputed=!!charge?.disputed,loss=0;
  if(disputed&&charge?.id){const ds=await stripe(e,'disputes?charge='+encodeURIComponent(charge.id)+'&limit=10');const open=ds.data?.filter((x:any)=>!['won','warning_closed'].includes(x.status))||[];disputed=open.some((x:any)=>x.status!=='lost');loss=open.filter((x:any)=>x.status==='lost').reduce((a:number,x:any)=>a+x.amount,0);}
  return {providerId:d.id,amount:d.amount_total,currency:d.currency,paid:d.payment_status==='paid',test:!d.livemode,captureId:charge?.id,refunded:Math.min(p.amount,(charge?.amount_refunded||0)+loss),disputed,cancelled:d.status==='expired',fee:typeof bt?.fee==='number'?bt.fee:undefined};
 }
 let d=await paypal(e,'/v2/checkout/orders/'+encodeURIComponent(p.providerId));
 const pu=d.purchase_units?.[0];check(d.purchase_units?.length===1&&pu?.reference_id===p.id&&pu?.custom_id===p.id&&pu?.payee?.merchant_id===e.PAYPAL_MERCHANT_ID,'Commande PayPal incohérente.','PayPal order mismatch.');check(pu.amount?.currency_code==='USD'&&decimalCents(pu.amount.value)===p.amount,'Montant PayPal incohérent.','PayPal amount mismatch.');
 if(capture&&d.status==='APPROVED')d=await paypal(e,'/v2/checkout/orders/'+encodeURIComponent(p.providerId)+'/capture',{method:'POST',headers:{'PayPal-Request-Id':'cap-'+p.id},body:'{}'});
 const captures=d.purchase_units?.[0]?.payments?.captures||[];check(captures.length<=1,'Plusieurs captures : rapprochement requis.','Multiple captures: reconciliation required.');let c=captures[0];
 if(c?.id)c=await paypal(e,'/v2/payments/captures/'+encodeURIComponent(c.id));
 if(c)check(c.amount?.currency_code==='USD'&&decimalCents(c.amount.value)===p.amount,'Capture PayPal incohérente.','PayPal capture mismatch.');
 const partial=c?.status==='PARTIALLY_REFUNDED',refunded=c?.status==='REFUNDED'?p.amount:p.refunded;
 return {providerId:p.providerId,amount:p.amount,currency:'USD',paid:['COMPLETED','PARTIALLY_REFUNDED','REFUNDED'].includes(c?.status),test:e.PAYMENTS_MODE!=='live',captureId:c?.id,refunded,disputed:partial,cancelled:d.status==='VOIDED',fee:c?.seller_receivable_breakdown?.paypal_fee?decimalCents(c.seller_receivable_breakdown.paypal_fee.value):undefined,review:partial?'Remboursement partiel PayPal : rapprocher le relevé du prestataire. / PayPal partial refund: reconcile provider statement.':undefined};
}
export function decimalCents(value:string){check(typeof value==='string'&&/^\d+(\.\d{1,2})?$/.test(value),'Montant monétaire invalide.','Invalid currency amount.');const [a,b='']=value.split('.');const n=Number(a)*100+Number(b.padEnd(2,'0'));check(Number.isSafeInteger(n),'Montant hors limite.','Amount out of range.');return n;}
export async function verifyStripe(raw:string,header:string|null,secret:string,now=Math.floor(Date.now()/1000)){
 check(secret&&header,'Signature absente.','Missing signature.',400);const parts=header.split(',').map(x=>x.split('='));const stamp=parts.find(p=>p[0]==='t')?.[1],signatures=parts.filter(p=>p[0]==='v1').map(p=>p[1]);
 check(stamp&&/^\d+$/.test(stamp)&&Math.abs(now-Number(stamp))<=300,'Signature expirée.','Expired signature.',400);
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 for(const sig of signatures){if(!/^[a-f0-9]{64}$/.test(sig))continue;const bytes=Uint8Array.from(sig.match(/../g)!,x=>parseInt(x,16));if(await crypto.subtle.verify('HMAC',key,bytes,new TextEncoder().encode(stamp+'.'+raw)))return;}
 check(false,'Signature invalide.','Invalid signature.',400);
}
