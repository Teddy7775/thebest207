import {check} from '@/lib/domain';
import {drawReport,liveProof,reportCycle} from '@/lib/draw-report';
import {context,fail,json} from '@/lib/server';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const {actor,state}=await context(),cycle=reportCycle(state,new URL(req.url).searchParams.get('cycle'));
 check(cycle,'Aucun tirage enregistré pour le moment.','No draw has been recorded yet.',404);
 // A live draw already showed every rank to every member. Otherwise members
 // only see their own turns, as in their personal space.
 check(actor.role!=='member'||liveProof(cycle),'Ce rapport est réservé aux gestionnaires. Vos rangs sont dans votre espace.','This report is for the managers. Your ranks are in your space.',403);
 return json({report:drawReport(state,cycle)});
}catch(e){return fail(e);}}
