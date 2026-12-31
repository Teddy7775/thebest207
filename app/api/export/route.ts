import { context, fail, db } from '@/lib/server';
import {first} from '@/lib/store';
import {decodeState} from '@/lib/codec';
import {canExport} from '@/lib/access-control';
import { check } from '@/lib/domain';
import {hideOpenBlocks} from '@/lib/emergency';
import {hideBallots} from '@/lib/elections';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{const c=await context(),u=new URL(req.url),id=u.searchParams.get('archive');
 check(canExport(c.actor.role,u.searchParams.get('format')==='csv'),'Export non autorisé pour votre rôle.','Export not permitted for your role.',403);let s=c.state;if(id){const row=await first<{content:string}>(await db(),'SELECT content FROM archives WHERE id = ?',[id]);check(row,'Archive introuvable.','Archive not found.',404);s=await decodeState(row.content);}
 s=hideBallots(hideOpenBlocks(structuredClone(s),c.actor));
 if(u.searchParams.get('format')==='csv'){const esc=(x:unknown)=>{let t=String(x??'');if(typeof x!=='number'&&/^[\s\u0000-\u001f]*[=+@\-]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';};const lines=[['id','date','cycle','session','member','type','account','amount_USD','memo'],...s.entries.filter(e=>e.account!=='membership_paid').map(e=>[e.id,e.date,e.cycleId,e.sessionId,s.members.find(m=>m.id===e.memberId)?.name||'',e.kind,e.account,e.amount/100,e.memo])];return new Response('\uFEFF'+lines.map(r=>r.map(esc).join(',')).join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="TheBest237-journal.csv"','Cache-Control':'no-store'}});}
 return new Response(JSON.stringify({format:'thebest237-backup-v1',exportedAt:new Date().toISOString(),state:s},null,2),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="TheBest237-archive.json"','Cache-Control':'no-store'}});
 }catch(e){return fail(e);}}
