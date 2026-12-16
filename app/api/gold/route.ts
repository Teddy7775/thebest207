import {context,json,fail} from '@/lib/server';
import {sourceArchive} from '@/lib/sources/archive';
import {sourceTrial} from '@/lib/sources/current-cycle';
import {marketReferences} from '@/lib/market-source';
import {goldReaders,goldBooks} from '@/lib/gold';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{const c=await context();const a=await sourceArchive();if(new URL(req.url).searchParams.get('mode')==='trial'&&goldReaders.includes(c.actor.role))return json({references:marketReferences(sourceTrial(c.state,a,c.actor.id).state,a)});return json({books:goldBooks(a,c.state,c.actor),references:marketReferences(c.state,a,goldReaders.includes(c.actor.role)?undefined:c.actor.id)});}catch(e){return fail(e);}}
