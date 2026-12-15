import {drainReceipts} from '@/lib/payments/delivery';
import { runtime, readState, saveState, json, fail } from '@/lib/server';
import { check, today } from '@/lib/domain';
export const dynamic='force-dynamic';
export async function POST(req:Request){try{const expected=runtime().CRON_SECRET,provided=req.headers.get('authorization')||'';check(expected&&provided===`Bearer ${expected}`,'Accès refusé.','Access denied.',401);const data=await readState();check(data,'Communauté non initialisée.','Community not initialized.',404);let count=0;for(const n of data.state.notices)if(n.channel==='inapp'&&n.status==='queued'&&n.scheduledFor<=today()){n.status='published';count++;}if(count)await saveState(data.state,data.version);const receipts=await drainReceipts();return json({published:count,receipts});}catch(e){return fail(e);}}
