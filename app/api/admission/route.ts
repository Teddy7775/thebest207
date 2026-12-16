import {signedMember} from '@/lib/admissions';
import { authenticated,readState,json,fail,body } from '@/lib/server';
import { check } from '@/lib/domain';
import { submitAdmission,decideAdmission } from '@/lib/admissions';
import { mutatePaymentState } from '@/lib/payments/service';
export const dynamic='force-dynamic';
export async function GET(){try{const u=await authenticated(),data=await readState();check(data,'La communauté n’est pas encore ouverte.','The community is not open yet.',409);const actor=signedMember(data.state,u),office=actor&&['president','secretary'].includes(actor.role);return json({user:{email:u.email,name:u.fullName||''},office:!!office,requests:(data.state.admissions||[]).filter(r=>office||r.userId===u.userId).map(r=>office?{...r,userId:undefined,registeredName:r.existingCode?data.state.members.find(m=>m.memberCode===r.existingCode)?.name:undefined}:{memberCode:r.memberCode,status:r.status,existingCode:r.existingCode,at:r.at}),memberCode:actor?.memberCode});}catch(e){return fail(e);}}
export async function POST(req:Request){try{const u=await authenticated(),p=await body(req);const state=await mutatePaymentState(s=>{if(p.action==='submit')return submitAdmission(s,u,p);check(p.action==='decide','Action inconnue.','Unknown action.');const actor=signedMember(s,u);check(actor,'Accès bureau requis.','Committee access required.',403);return decideAdmission(s,actor,p);});return json({ok:true,request:state.admissions?.filter(r=>r.userId===u.userId).at(-1)?.memberCode});}catch(e){return fail(e);}}
