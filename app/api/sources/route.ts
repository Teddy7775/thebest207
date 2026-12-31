import {sourceRefreshPreview} from '@/lib/sources/refresh';
import {correctedRecords} from '@/lib/sources/corrections';
import { context,json,fail } from '@/lib/server';
import { check } from '@/lib/domain';
import { sourceArchive } from '@/lib/sources/archive';
import {can,financeReaders,managers} from '@/lib/permissions';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const ctx=await context();check(financeReaders.includes(ctx.actor.role),'Accès financier du bureau requis.','Committee financial access required.',403);
 const a=await sourceArchive(),url=new URL(req.url),mode=url.searchParams.get('mode');
 const rawAccess=managers.includes(ctx.actor.role);
 if(mode==='export'||mode==='sheet')check(rawAccess,'Classeur brut réservé aux trois gestionnaires.','Raw workbook is restricted to the three managers.',403);
 if(mode==='refresh'){const {next,...preview}=sourceRefreshPreview(ctx.state,a,ctx.actor.id);return json(preview);}
 if(mode==='sheet'){
  const book=a.books.find(b=>b.id===url.searchParams.get('cycle')),sheet=book?.sheets.find(s=>s.name===url.searchParams.get('sheet'));check(sheet,'Feuille introuvable.','Sheet not found.',404);
  const start=Math.max(1,Number(url.searchParams.get('start'))||1),end=start+99;
  return json({...sheet,cells:sheet.cells.filter(c=>{const r=Number(c.ref.match(/\d+$/)?.[0]);return r>=start&&r<=end;}),start,end});
 }
 if(mode==='export')return new Response(JSON.stringify(a),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="TheBest237-sources-2025-2027.json"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 return json({rawAccess,canApply:can(ctx.state,ctx.actor,'admin'),canReview:can(ctx.state,ctx.actor,['treasury','market']),version:a.version,stats:a.stats,cycles:a.cycles,issues:rawAccess?a.issues:a.issues.map(i=>({...i,extra:undefined})),reviews:ctx.state.sourceReviews||{},members:a.members.map(p=>({key:p.key,code:ctx.state.members.find(m=>m.sourceKey===p.key)?.memberCode||p.code,name:p.name,sourceId:p.id,active:p.activeSource})),records:correctedRecords(a.records,ctx.state.sourceCorrections).filter(r=>['draw','payout','gold_statement','tontine_receipt'].includes(r.category)),retrievedAt:a.retrievedAt});
 }catch(e){return fail(e);}}
