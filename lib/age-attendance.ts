import {check,type Session} from './domain.ts';
export type AgeCalls={first:'present'|'absent'|'unknown';second:'present'|'absent'|'unknown';confirmed:boolean};
export function ageAttendance(p:any){
 for(const key of ['first','second'])check(['present','absent','unknown'].includes(p[key]),'Appel invalide.','Invalid roll call.');
 check(['present','late','absent','excused','pending'].includes(p.status),'État invalide.','Invalid status.');
 check(!p.arrival||/^([01]\d|2[0-3]):[0-5]\d$/.test(p.arrival),'Heure invalide.','Invalid time.');
 const confirmed=p.confirmed===true,reason=String(p.reason||'').trim().slice(0,500);
 if(confirmed){check(p.status!=='pending','Décision finale requise.','Final decision required.');check(p.first!=='unknown'&&p.second!=='unknown'||reason.length>=5,'Complétez les deux appels ou justifiez les informations manquantes.','Complete both calls or explain missing evidence.');check(!['excused','late'].includes(p.status)||reason.length>=5,'Justifiez la décision.','Explain the decision.');check(!(p.status==='absent'&&(p.first==='present'||p.second==='present'))||reason.length>=5,'Une présence est enregistrée ; justifiez la décision d’absence.','Presence is recorded; explain the absence decision.');}
 return {status:confirmed?p.status:'pending',arrival:p.arrival||'',reason,calls:{first:p.first,second:p.second,confirmed} as AgeCalls};
}
