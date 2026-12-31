// Leave the page only once the server has closed the session.
export async function signOut(to='/'){
 const failed='Déconnexion impossible. Réessayez avant de quitter cet appareil. / Sign-out failed. Try again before leaving this device.';
 try{const r=await fetch('/api/auth/signout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error();}
 catch{alert(failed);return;}
 location.assign(to);
}
