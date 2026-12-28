import {lateCharged} from './late-interest.ts';
import {activeCycle,cycleParticipants,dateAdd,businessDay,type State,type Member,type Cycle} from './domain.ts';

export const canReadFollowUp=(role:string)=>['president','treasurer','financial_secretary','investment_director','auditor','member'].includes(role);
export const canRemind=(role:string)=>['president','treasurer','financial_secretary'].includes(role);
export type Obligation={id:string;memberId:string;date:string;kind:'contribution'|'gold'|'fine'|'loan';expected:number;paid:number;remaining:number;status:'overdue'|'today'|'upcoming'|'settled';timing:'on_time'|'late'|'unknown'|'pending';sessionId?:string};
// This is an explained follow-up view, never a replacement for verified credit underwriting.
export function followUp(s:State,actor:Member,day:string):Obligation[]{
 if(!canReadFollowUp(actor.role))return [];
 const c=activeCycle(s),allowed=new Set((actor.role==='member'?[actor]:s.members).map(m=>m.id)),rows:Obligation[]=[];
 function add(r:Omit<Obligation,'remaining'|'status'>){const remaining=Math.max(0,r.expected-r.paid);rows.push({...r,remaining,status:!remaining?'settled':r.date<day?'overdue':r.date===day?'today':'upcoming'});}
 if(c)for(const m of cycleParticipants(s,c).filter(m=>allowed.has(m.id)))for(const x of c.sessions.filter(x=>x.date>=m.joined)){
  const kind=x.type==='age'?'gold':'contribution',expected=x.type==='age'?s.settings.goldPerAge:Math.round(c.amount*m.shares);
  if(expected<=0)continue;
  const receipts=s.entries.filter(e=>e.cycleId===c.id&&e.memberId===m.id&&e.kind===kind&&(e.obligationSessionId||e.sessionId)===x.id&&e.date<=day);
  const paid=Math.max(0,receipts.reduce((n,e)=>n+e.amount,0));
  // Imported sheet dates and backdated meeting entries do not establish receipt punctuality.
  const unknown=receipts.some(e=>e.relatedId?.startsWith('source-import:'))||!!c.takeover&&x.date<=c.takeover.asOf;
  const onTime=Math.max(0,Math.min(paid,receipts.filter(e=>e.date<=x.date&&businessDay(e.at,s.settings.timezone)<=x.date).reduce((n,e)=>n+e.amount,0)));
  add({id:'meeting:'+x.id+':'+m.id,memberId:m.id,date:x.date,sessionId:x.id,kind,expected,paid,timing:x.date>=day?'pending':unknown?'unknown':onTime>=expected?'on_time':paid>=expected?'late':'pending'});
 }
 for(const f of s.fines.filter(f=>allowed.has(f.memberId)&&!f.waived))add({id:'fine:'+f.id,memberId:f.memberId,date:f.due,kind:'fine',expected:f.amount,paid:f.paid,timing:'unknown'});
 for(const l of s.loans.filter(l=>allowed.has(l.memberId)&&['active','paid'].includes(l.status)))add({id:'loan:'+l.id,memberId:l.memberId,date:l.due,kind:'loan',expected:l.principal+l.interest+lateCharged(l),paid:l.paid+(l.latePaid||0),timing:'unknown'});
 return rows.sort((a,b)=>a.date.localeCompare(b.date)||a.memberId.localeCompare(b.memberId));
}
export function contributionStats(rows:Obligation[],day:string){
 const due=rows.filter(r=>['contribution','gold'].includes(r.kind)&&r.date<day),expected=due.reduce((a,r)=>a+r.expected,0),paid=due.reduce((a,r)=>a+Math.min(r.expected,r.paid),0),known=due.filter(r=>r.timing!=='unknown'),onTime=known.filter(r=>r.timing==='on_time').length;
 return {expected,paid,coverage:expected?Math.round(paid/expected*100):null,onTime,known:known.length,unknown:due.length-known.length,punctuality:known.length?Math.round(onTime/known.length*100):null};
}
export const normalizeMemberSearch=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function findMembers(members:Member[],query:string){const q=normalizeMemberSearch(query);return q?members.filter(m=>normalizeMemberSearch(m.name).includes(q)||normalizeMemberSearch(m.memberCode||m.id).includes(q)).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,10):[];}
const escapeIcs=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
function fold(line:string){let output='',size=0;for(const ch of line){const bytes=new TextEncoder().encode(ch).length;if(size+bytes>73){output+='\r\n ';size=1;}output+=ch;size+=bytes;}return output;}
export function calendarIcs(c:Cycle,lang:'fr'|'en',now=new Date().toISOString()){
 const fr=lang==='fr',stamp=now.replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//THEBEST237//Community calendar//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
 for(const x of c.sessions){const title=x.type==='age'?(fr?'Assemblée extraordinaire · GOLD':'Extraordinary assembly · GOLD'):(fr?'Réunion de tontine':'Tontine meeting');lines.push('BEGIN:VEVENT',`UID:${encodeURIComponent(c.id)}-${encodeURIComponent(x.id)}@thebest237`,
 `DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${x.date.replaceAll('-','')}`,`DTEND;VALUE=DATE:${dateAdd(x.date,1).replaceAll('-','')}`,
 'SUMMARY:'+escapeIcs('THEBEST237 · '+title),'DESCRIPTION:'+escapeIcs(c.name+'\n'+(fr?'Vérifiez l’heure et les dernières modifications dans l’application.':'Check the meeting time and latest changes in the app.')),'STATUS:CONFIRMED','TRANSP:TRANSPARENT','END:VEVENT');}
 return [...lines,'END:VCALENDAR'].map(fold).join('\r\n')+'\r\n';
}
