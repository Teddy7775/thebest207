import {cookies} from 'next/headers';
import {sessionUser,type User} from './auth';
import {db} from './database';
const live=process.env.NODE_ENV==='production';
// The __Host- prefix makes browsers refuse a cookie set by another subdomain or without HTTPS.
export const SESSION_COOKIE=live?'__Host-tb_session':'tb_session';
export const LOGIN_COOKIE=live?'__Host-tb_login':'tb_login';
export const cookieOptions=(maxAge:number)=>({httpOnly:true,secure:live,sameSite:'lax' as const,path:'/',maxAge});
export async function currentUser():Promise<User|null>{
 const token=(await cookies()).get(SESSION_COOKIE)?.value;
 return token?sessionUser(await db(),token):null;
}
