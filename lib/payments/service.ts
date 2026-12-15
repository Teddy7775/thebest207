import {deliverReceipt} from './delivery';
import { readState,saveState,runtime } from '../server';
import { check,RuleError,State } from '../domain';
import { observeProvider } from './providers';
import { observePayment } from './ledger';
export async function mutatePaymentState(change:(s:State)=>State){for(let tries=0;tries<5;tries++){const data=await readState();check(data,'Communauté non initialisée.','Community not initialized.',404);const s=change(data.state);try{await saveState(s,data.version);return s;}catch(e){if(!(e instanceof RuleError)||e.status!==409||tries===4)throw e;}}throw new Error('Concurrent change');}
export async function reconcilePayment(id:string,capture=false){const data=await readState(),p=data?.state.payments?.find(p=>p.id===id);check(p,'Paiement introuvable.','Payment not found.',404);const o=await observeProvider(p,runtime(),capture);const state=await mutatePaymentState(s=>observePayment(s,id,o));if(state.payments?.find(p=>p.id===id)?.receipt)try{await deliverReceipt(id);}catch{/* A durable queued receipt remains retryable independently from the payment. */}return (await readState())?.state||state;}
