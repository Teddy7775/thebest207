import {applyAction,check,uid} from '@/lib/domain';
import {attachFiles,canReadDossier,fileType,safeName,MAX_FILES,MAX_FILE_BYTES,type DossierFile} from '@/lib/dossiers';
import {bucket,context,fail,json,responseState,saveState} from '@/lib/server';
export const dynamic='force-dynamic';
const keyOf=(id:string)=>'dossiers/'+id;
const hex=async(b:Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('');

// A message and its documents are saved together or not at all.
export async function POST(req:Request){try{
 const ctx=await context(),origin=req.headers.get('origin');
 check(!!origin&&origin===new URL(req.url).origin,'Origine de requête refusée.','Request origin rejected.',403);
 const size=Number(req.headers.get('content-length'));
 check(size>0&&size<=MAX_FILES*MAX_FILE_BYTES+100000,'Envoi trop volumineux : 3 pièces de 5 Mo au plus.','Upload too large: at most 3 files of 5 MB.',413);
 const form=await req.formData(),action=String(form.get('action')),requestId=String(form.get('requestId')),payload=JSON.parse(String(form.get('payload')||'{}'));
 check(['openDossier','postDossier'].includes(action)&&/^[\w-]{16,80}$/.test(requestId),'Opération invalide.','Invalid operation.');
 if(ctx.state.processed.includes(requestId))return json(await responseState(ctx.state,ctx.version,ctx.actor));
 check(Number(form.get('version'))===ctx.version,'Les données ont changé. Rechargez avant de réessayer.','Data changed. Refresh before retrying.',409);
 const sent=form.getAll('files').filter((f):f is File=>typeof f!=='string'&&f.size>0);
 check(sent.length<=MAX_FILES,'Trois pièces au plus par message.','At most three files per message.');
 const now=new Date().toISOString(),files:{meta:DossierFile;bytes:Uint8Array<ArrayBuffer>}[]=[];
 for(const f of sent){
  check(f.size<=MAX_FILE_BYTES,'Chaque pièce est limitée à 5 Mo.','Each file is limited to 5 MB.',413);
  const bytes=new Uint8Array(await f.arrayBuffer()),name=safeName(f.name),type=fileType(name,bytes);
  check(type,'Format refusé. Utilisez PDF, JPG, PNG, Word (.docx) ou Excel (.xlsx).','Unsupported format. Use PDF, JPG, PNG, Word (.docx) or Excel (.xlsx).',415);
  files.push({bytes,meta:{id:uid(),name,type,size:bytes.length,sha256:await hex(bytes)}});
 }
 // Rights are checked here, before anything is stored.
 const s=applyAction(ctx.state,ctx.actor.id,action,payload,now);
 attachFiles(s,ctx.actor.id,now,files.map(f=>f.meta));s.processed.push(requestId);
 const keys=files.map(f=>keyOf(f.meta.id));
 try{
  for(const f of files)await bucket().put(keyOf(f.meta.id),f.bytes,{httpMetadata:{contentType:f.meta.type}});
  await saveState(s,ctx.version);
 }catch(e){if(keys.length)await bucket().delete(keys).catch(()=>{});throw e;}
 return json(await responseState(s,ctx.version+1,s.members.find(m=>m.id===ctx.actor.id)!));
}catch(e){return fail(e);}}

export async function GET(req:Request){try{
 const ctx=await context(),id=new URL(req.url).searchParams.get('file');
 const d=(ctx.state.dossiers||[]).find(d=>canReadDossier(ctx.actor,d)&&d.messages.some(m=>m.files.some(f=>f.id===id)));
 const file=d?.messages.flatMap(m=>m.files).find(f=>f.id===id);
 check(file,'Pièce introuvable.','File not found.',404);
 const object=await bucket().get(keyOf(file.id));check(object,'Pièce indisponible.','File unavailable.',404);
 return new Response(object.body as unknown as BodyInit,{headers:{'Content-Type':file.type,'Content-Length':String(file.size),'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"}});
}catch(e){return fail(e);}}
