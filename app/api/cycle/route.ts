import {context,json,fail,actorView} from '@/lib/server';
import {financeReaders} from '@/lib/permissions';
import {sheetState} from '@/lib/sources/sheet-state';
import {check} from '@/lib/domain';
import {sourceArchive} from '@/lib/sources/archive';
import {sourceTrial} from '@/lib/sources/current-cycle';
export const dynamic='force-dynamic';
export async function GET(){try{const c=await context();check(financeReaders.includes(c.actor.role),'Accès financier requis.','Finance access required.',403);const archive=await sourceArchive(),trial=sourceTrial(c.state,archive,c.actor.id);return json({...trial,state:sheetState(trial.state,c.actor,archive),actor:actorView(c.state,c.actor)});}catch(e){return fail(e);}}
