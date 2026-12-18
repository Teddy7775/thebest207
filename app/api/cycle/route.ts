import {context,json,fail} from '@/lib/server';
import {sheetState} from '@/lib/sources/sheet-state';
import {check} from '@/lib/domain';
import {sourceArchive} from '@/lib/sources/archive';
import {sourceTrial} from '@/lib/sources/current-cycle';
export const dynamic='force-dynamic';
export async function GET(){try{const c=await context();check(['president','treasurer','financial_secretary','investment_director','auditor'].includes(c.actor.role),'Accès financier requis.','Finance access required.',403);const archive=await sourceArchive(),trial=sourceTrial(c.state,archive,c.actor.id);return json({...trial,state:sheetState(trial.state,c.actor,archive),actor:{id:c.actor.id,name:c.actor.name,email:c.actor.email,role:c.actor.role}});}catch(e){return fail(e);}}
