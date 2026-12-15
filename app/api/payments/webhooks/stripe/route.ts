import { runtime,readState,json,fail } from '@/lib/server';
import { check } from '@/lib/domain';
import { verifyStripe } from '@/lib/payments/providers';
import { reconcilePayment } from '@/lib/payments/service';
export const dynamic='force-dynamic';
export async function POST(req:Request){try{const raw=await req.text();check(raw.length<=200000,'Événement trop volumineux.','Event too large.',413);await verifyStripe(raw,req.headers.get('stripe-signature'),runtime().STRIPE_WEBHOOK_SECRET);const event=JSON.parse(raw),obj=event.data?.object,s=await readState();const p=s?.state.payments?.find(p=>p.provider==='stripe'&&(p.providerId===obj?.id||p.captureId===(obj?.charge||obj?.id)));if(p)await reconcilePayment(p.id);return json({received:true});}catch(e){return fail(e);}}
