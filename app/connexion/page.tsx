import SignIn from './sign-in';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{return_to?:string}>}){
 // Only known destinations, never an address supplied by the link.
 return <SignIn returnTo={(await searchParams).return_to==='/inscription'?'/inscription':'/'}/>;
}
