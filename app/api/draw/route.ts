import {activeCycle,check,drawableCycle,recordDraw,RuleError,uid} from '@/lib/domain';
import {assertDrawable,cleanValue,drawList,listHash,newSecret,resolveDraw,sha256,MIN_CONTRIBUTIONS,REVEAL_DELAY,type Contribution,type DrawList,type DrawProof} from '@/lib/live-draw';
import type {Category} from '@/lib/enrollment';
import {authenticated,body,context,db,fail,json,saveState} from '@/lib/server';
export const dynamic='force-dynamic';
type Data={cycle:string;openedAt:string;openedBy:string;list:DrawList;listHash:string;commitment:string;names:Record<string,string>;categories?:Category[];cancelled?:{at:string;by:string;reason:string}};
type Row={id:string;cycle:string;status:'open'|'closed'|'revealed'|'cancelled';rehearsal:number;active:number|null;secret:string;data:string;proof:string|null;reveal_at:string|null};
const managers=['president','financial_secretary'];
const latest=()=>db().prepare("SELECT * FROM draws WHERE active=1 OR (status='revealed' AND rehearsal=0) ORDER BY active DESC,created_at DESC LIMIT 1").first<Row>();
const contributions=async(id:string)=>(await db().prepare('SELECT member AS memberId,value,author AS "by" FROM draw_contributions WHERE draw=? ORDER BY member').bind(id).all<Contribution>()).results;
const stampOf=(user:string,row:Row|null,count:number)=>sha256(JSON.stringify([user,row?.id,row?.status,row?.active,count]));

// Phones ask every two seconds: answer without reading the records when
// nothing moved. Only a person already admitted can hold a valid stamp.
export async function GET(req:Request){try{
 const user=await authenticated(),row=await latest(),sent=row?await contributions(row.id):[],stamp=await stampOf(user.userId,row,sent.length),serverNow=Date.now();
 if(req.headers.get('X-Draw-Stamp')===stamp)return json({unchanged:true,serverNow});
 const {actor,state}=await context(),current=activeCycle(state),me={id:actor.id,name:actor.name,manage:managers.includes(actor.role)};
 const cycle=current&&{name:current.name,ready:current.status==='draft'&&!!current.rulesAccepted&&!current.drawn};
 if(!row||!row.active&&row.cycle!==current?.id)return json({serverNow,stamp,me,cycle,draw:null});
 const d=JSON.parse(row.data) as Data,done=new Map(sent.map(c=>[c.memberId,c]));
 return json({serverNow,stamp,me,cycle,draw:{id:row.id,status:row.status,rehearsal:!!row.rehearsal,active:!!row.active,cycle:d.cycle,commitment:d.commitment,tickets:d.list.tickets.length,
  roster:Object.entries(d.names).map(([id,name])=>({id,name,ready:done.has(id)})).sort((a,b)=>a.name.localeCompare(b.name)),mine:done.get(actor.id)?.value,
  revealAt:row.reveal_at,proof:row.status==='revealed'?JSON.parse(row.proof!) as DrawProof:undefined}});
}catch(e){return fail(e);}}

export async function POST(req:Request){try{
 const input=await body(req),ctx=await context(),{actor,state}=ctx,manage=managers.includes(actor.role),now=new Date().toISOString();
 if(input.action==='open'){
  check(manage,'Seuls la présidence et le secrétariat financier ouvrent un tirage.','Only the president or financial secretary can open a draw.',403);
  const rehearsal=input.rehearsal===true,cycle=rehearsal?activeCycle(state):drawableCycle(state,actor,now);
  check(cycle,'Aucun cycle en cours.','No current cycle.');
  const list=drawList(state,cycle,rehearsal),secret=newSecret();
  await assertDrawable(list);
  const ids=new Set(list.tickets.map(t=>t.memberId));
  const data:Data={cycle:cycle.name,openedAt:now,openedBy:actor.name,list,listHash:await listHash(list),commitment:await sha256(secret),categories:cycle.categories,names:Object.fromEntries(state.members.filter(m=>ids.has(m.id)).map(m=>[m.id,m.name]))};
  // A finished draw gives way to the next one; a running one never does.
  const res=await db().batch([
   db().prepare("UPDATE draws SET active=NULL WHERE active=1 AND status='revealed'"),
   db().prepare("INSERT OR IGNORE INTO draws (id,cycle,status,rehearsal,active,secret,data,created_at) VALUES (?,?,'open',?,1,?,?,?)").bind(uid(),cycle.id,Number(rehearsal),secret,JSON.stringify(data),now)
  ]);
  check(res[1].meta.changes===1,'Un tirage est déjà ouvert.','A draw is already open.',409);
  return json({ok:true});
 }
 const row=await db().prepare('SELECT * FROM draws WHERE id=? AND active=1').bind(String(input.id)).first<Row>();
 check(row,'Ce tirage n’est plus ouvert.','This draw is no longer open.',409);
 const data=JSON.parse(row.data) as Data;
 if(input.action==='contribute'){
  const memberId=input.memberId&&manage?String(input.memberId):actor.id,value=cleanValue(input.value);
  check(data.names[memberId],'Vous ne participez pas à ce tirage.','You are not part of this draw.',403);
  check(value,'Saisissez un mot ou un nombre.','Enter a word or a number.');
  // One contribution each, never replaced, refused once the draw is closed.
  const res=await db().prepare("INSERT OR IGNORE INTO draw_contributions (draw,member,value,author,at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM draws WHERE id=? AND status='open')").bind(row.id,memberId,value,actor.id,now,row.id).run();
  check(res.meta.changes===1,'Participation déjà enregistrée ou tirage lancé.','Already recorded, or the draw has started.',409);
  return json({ok:true});
 }
 check(manage,'Seuls la présidence et le secrétariat financier conduisent le tirage.','Only the president or financial secretary can run the draw.',403);
 if(input.action==='finish'){
  await db().prepare("UPDATE draws SET active=NULL WHERE id=? AND status='revealed'").bind(row.id).run();return json({ok:true});
 }
 if(input.action==='cancel'){
  const reason=cleanValue(input.reason);check(row.rehearsal||reason.length>=4,'Indiquez le motif de l’annulation.','Give the reason for cancelling.');
  // Already written to the cycle: it can only be published, not withdrawn.
  check(row.status==='revealed'||!state.cycles.some(c=>c.drawProof?.includes(row.id)),'Le résultat est déjà enregistré. Relancez la publication.','The result is already recorded. Publish it again.',409);
  data.cancelled={at:now,by:actor.name,reason};
  const res=await db().prepare("UPDATE draws SET active=NULL,status='cancelled',data=? WHERE id=? AND status IN ('open','closed')").bind(JSON.stringify(data),row.id).run();
  check(res.meta.changes===1,'Le résultat est déjà publié.','The result is already published.',409);
  return json({ok:true});
 }
 check(input.action==='reveal','Opération invalide.','Invalid operation.');
 if(row.status==='revealed')return json({ok:true});
 if(!row.rehearsal&&activeCycle(state)?.drawn!==true)check(await listHash(drawList(state,drawableCycle(state,actor,now)))===data.listHash,'Les noms, les catégories ou les dates ont changé depuis l’ouverture. Annulez ce tirage et ouvrez-en un autre.','Names, categories or dates changed since opening. Cancel this draw and open another.');
 const count=(await contributions(row.id)).length;
 check(row.rehearsal||count>=MIN_CONTRIBUTIONS,`Il faut au moins ${MIN_CONTRIBUTIONS} participations.`,`At least ${MIN_CONTRIBUTIONS} contributions are required.`);
 // Freeze first: from here the result is fixed, and a retry gives the same one.
 await db().prepare("UPDATE draws SET status='closed' WHERE id=? AND status='open'").bind(row.id).run();
 const all=await contributions(row.id),result=await resolveDraw(data.list,row.secret,all);
 const cancelled=(await db().prepare("SELECT data FROM draws WHERE cycle=? AND rehearsal=0 AND status='cancelled' ORDER BY created_at").bind(row.cycle).all<{data:string}>()).results.map(r=>(JSON.parse(r.data) as Data).cancelled!);
 let proof:DrawProof={format:'thebest237-draw-v1',id:row.id,rehearsal:!!row.rehearsal,cycle:data.cycle,openedAt:data.openedAt,drawnAt:now,list:data.list,listHash:data.listHash,commitment:data.commitment,secret:row.secret,contributions:all,attempt:result.attempt,ranks:result.ranks,names:data.names,categories:data.categories,cancelled};
 if(!row.rehearsal)for(let attempt=0;;attempt++){
  const fresh=attempt?await context():ctx,cycle=fresh.state.cycles.find(c=>c.id===row.cycle);
  const saved=cycle?.drawProof?JSON.parse(cycle.drawProof) as DrawProof:null;
  if(saved?.id===row.id){proof=saved;break;}
  try{await saveState(recordDraw(fresh.state,actor.id,result.tickets,proof,now),fresh.version);break;}
  catch(e){if(!(e instanceof RuleError&&e.status===409&&attempt<3))throw e;}
 }
 await db().prepare("UPDATE draws SET status='revealed',proof=?,reveal_at=? WHERE id=? AND status='closed'").bind(JSON.stringify(proof),new Date(Date.now()+REVEAL_DELAY).toISOString(),row.id).run();
 return json({ok:true});
}catch(e){return fail(e);}}
