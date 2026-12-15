import {context,json,fail} from '@/lib/server';
import {check} from '@/lib/domain';
import {sourceArchive} from '@/lib/sources/archive';
import {sourceTrial} from '@/lib/sources/current-cycle';
export const dynamic='force-dynamic';
export async function GET(){try{const c=await context();check(['president','treasurer','financial_secretary','investment_director','auditor'].includes(c.actor.role),'Accès financier requis.','Finance access required.',403);return json({...sourceTrial(c.state,await sourceArchive(),c.actor.id),actor:c.actor});}catch(e){return fail(e);}}
