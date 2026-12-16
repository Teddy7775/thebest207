import {context,json,fail} from '@/lib/server';
import {visibleState,check} from '@/lib/domain';
import {sourceArchive} from '@/lib/sources/archive';
import {sourceTrial} from '@/lib/sources/current-cycle';
export const dynamic='force-dynamic';
export async function GET(){try{const c=await context();check(['president','treasurer','financial_secretary','investment_director','auditor'].includes(c.actor.role),'Accès financier requis.','Finance access required.',403);const trial=sourceTrial(c.state,await sourceArchive(),c.actor.id);return json({...trial,state:visibleState(trial.state,c.actor),actor:{id:c.actor.id,name:c.actor.name,email:c.actor.email,role:c.actor.role}});}catch(e){return fail(e);}}
