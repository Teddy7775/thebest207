import { type State, type Member, uid } from '../domain.ts';
import type { SourceArchive } from './model';
export const normalName=(name:string)=>name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function nextMemberCode(s:State){let n=Math.max(0,...s.members.map(m=>Number((m.memberCode||'').match(/TB237-(\d+)$/)?.[1]||0)))+1;return 'TB237-'+String(n).padStart(5,'0');}
export function importSources(original:State,source:SourceArchive,ownerId:string,now=new Date().toISOString()):State{
 const s=structuredClone(original);if(s.sourceVersion===source.version)return s;
 const owner=s.members.find(m=>m.id===ownerId);
 for(const p of source.members){
  let m=s.members.find(m=>m.sourceKey===p.key)||s.members.find(m=>!m.userId&&!m.sourceKey&&!m.accessVerified&&m.id!==ownerId&&p.aliases.some(a=>normalName(a)===normalName(m.name)));
  // Only the authenticated owner may be matched by a uniquely sourced email.
  if(!m&&owner?.email&&owner.email===p.email&&!p.identityReview)m=owner;
  if(!m){m={id:p.id,name:p.name,email:'',role:'member',shares:Math.max(.5,p.drawShares||.5),groups:Array.from({length:Math.max(1,p.drawShares)},()=>6),active:p.activeSource,completedCycles:0,joined:'',docs:false,consent:false};s.members.push(m);}
  m.sourceKey=p.key;m.sourceMemberId=p.id;m.firstSeen=p.firstSeen||undefined;m.phone=m.phone||p.phone;m.sourceEmail=p.email;
  m.memberCode=m.memberCode||(!s.members.some(x=>x.memberCode===p.code)?p.code:nextMemberCode(s));
  // Imported contact addresses are not invitations. The committee verifies each identity before access is enabled.
  if(!m.userId&&m.id!==ownerId&&m.accessVerified!==true){m.accessVerified=false;m.email='';}
 }
 for(const m of s.members)if(!m.memberCode)m.memberCode=nextMemberCode(s);
 s.sourceCycleId=source.cycles.slice().sort((a,b)=>a.start.localeCompare(b.start)).at(-1)?.id;s.sourcePayouts=source.records.filter(r=>r.category==='payout'&&r.memberKey&&r.date&&r.amount&&r.amount>0).flatMap(r=>{const m=s.members.find(m=>m.sourceKey===r.memberKey);return m?[{memberId:m.id,cycleId:r.source,date:r.date!,amount:r.amount!}]:[];});
 s.sourceVersion=source.version;s.sourceReviews=s.sourceReviews||{};s.settings.sourceImported=true;
 s.audit.push({id:uid(),at:now,actor:ownerId,action:'importSources',detail:JSON.stringify({version:source.version,members:source.members.length,records:source.records.length,sheets:source.stats.sheets,mode:'source archives; no unverified opening balances'})});
 return s;
}
