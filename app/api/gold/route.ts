import {context,json,fail} from '@/lib/server';
import {sourceArchive} from '@/lib/sources/archive';
import {goldBooks} from '@/lib/gold';
export const dynamic='force-dynamic';
export async function GET(){try{const c=await context();return json({books:goldBooks(await sourceArchive(),c.state,c.actor)});}catch(e){return fail(e);}}
