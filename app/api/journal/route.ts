import {check} from '@/lib/domain';
import {journalCheck,type JournalCount} from '@/lib/journal';
import {backupPrefix,bucket,context,db,fail,json} from '@/lib/server';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const c=await context();
 check(['president','treasurer','auditor','financial_secretary','investment_director'].includes(c.actor.role),'Accès financier requis.','Finance access required.',403);
 const key=new URL(req.url).searchParams.get('backup');
 if(key){
  // A full copy holds every member's data: same right as the full export.
  check(c.actor.role==='president'&&key.startsWith(backupPrefix),'Téléchargement réservé à la présidence.','Only the president can download copies.',403);
  const object=await bucket().get(key);check(object,'Sauvegarde introuvable.','Backup not found.',404);
  return new Response(object.body as unknown as BodyInit,{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="TheBest237-sauvegarde.json"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }
 const rows=await db().prepare('SELECT cycle, COUNT(*) AS count, SUM(cents) AS cents FROM ledger_entries GROUP BY cycle').all<JournalCount>();
 const backups:{key:string;at:string;size:number}[]=[];
 let cursor:string|undefined;
 do{const page=await bucket().list({prefix:backupPrefix,cursor});backups.push(...page.objects.map(o=>({key:o.key,at:o.uploaded.toISOString(),size:o.size})));cursor=page.truncated?page.cursor:undefined;}while(cursor);
 return json({cycles:journalCheck(c.state,rows.results),backups:backups.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,60)});
}catch(e){return fail(e);}}
