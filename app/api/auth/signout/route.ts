import {cookies} from 'next/headers';
import {body,db,fail,json} from '@/lib/server';
import {endSession} from '@/lib/auth';
import {SESSION_COOKIE,cookieOptions} from '@/lib/session';
export const dynamic='force-dynamic';
export async function POST(req:Request){try{
 await body(req);const jar=await cookies();
 await endSession(await db(),jar.get(SESSION_COOKIE)?.value);
 jar.set(SESSION_COOKIE,'',cookieOptions(0));
 return json({signedOut:true});
}catch(e){return fail(e);}}
