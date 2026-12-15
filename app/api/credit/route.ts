import { context,json,fail } from '@/lib/server';
import { check } from '@/lib/domain';
import { creditAssessment,creditScope,proposedCreditPolicy } from '@/lib/credit';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const c=await context(),id=new URL(req.url).searchParams.get('id')||c.actor.id,m=c.state.members.find(m=>m.id===id||m.memberCode===id),finance=['president','treasurer','auditor','financial_secretary','investment_director'].includes(c.actor.role);
 check(m&&(m.id===c.actor.id||finance),'Dossier non accessible.','Profile unavailable.',403);
 const assessment=creditAssessment(c.state,m.id);if(!finance)assessment.fundLimit=null;
 const v=c.state.creditVerifications?.find(v=>v.memberId===m.id&&v.cycleId===creditScope(c.state));
 const intents=(c.state.loanIntentions||[]).filter(i=>i.memberId===m.id).map(i=>({...i,assessment:{...i.assessment,fundLimit:finance?i.assessment.fundLimit:null}}));
 return json({member:{id:m.id,memberCode:m.memberCode,name:m.name,joined:m.joined},assessment,policy:c.state.creditPolicy||proposedCreditPolicy,verification:v?{...v,entryIds:undefined}:null,intentions:intents,version:c.version});
 }catch(e){return fail(e);}}
