import {check,dateAdd} from './domain.ts';
import {CHARTER} from './charter.ts';
import {ordinary} from './beneficiary-order.ts';
import type {Cycle,State} from './domain.ts';
// Draw categories and the list of names entered by the committee. The category
// number is its place in the list: category 1 is drawn first.
export type Category={name:string;rule:string};
export type NewMember={key:string;name:string;phone:string;email:string};
export type Row={memberId:string;selected:boolean;shares:string;groups:number[];name:string;code:string;standing:Standing;fresh?:NewMember};
export const MAX_CATEGORIES=9,MAX_NAMES=20;

// What article 28 looks at. Two failures or more in one cycle count, not one.
export type Standing={seniority:''|'senior'|'one'|'new';absent:boolean;failed:boolean};
export const unknownStanding:Standing={seniority:'',absent:false,failed:false};
export const article28Categories=():Category[]=>[
 ['Anciens présents','Premier nom des anciens membres présents au tirage'],
 ['Anciens absents','Premier nom des anciens membres absents'],
 ['Un tour fait, présents','Premier nom des nouveaux présents qui ont fait un tour complet'],
 ['Anciens, 2e nom','Anciens membres qui veulent un nom de plus'],
 ['Un tour fait, absents','Premier nom des nouveaux absents qui ont fait un tour complet'],
 ['Nouveaux présents','Premier nom des nouveaux membres présents'],
 ['Anciens, 3e nom ; un tour fait, 2e nom','Troisième nom des anciens présents, deuxième nom de ceux qui ont fait un tour'],
 ['Nouveaux, 2e nom','Deuxième nom des nouveaux membres'],
 ['Deux échecs ou plus','Anciens et nouveaux qui ont échoué au moins deux fois au cycle précédent']
].map(([name,rule])=>({name,rule}));
const titles=JSON.stringify(article28Categories().map(c=>c.name));
export const followsArticle28=(categories:Category[]|undefined)=>JSON.stringify(categories?.map(c=>c.name))===titles;
// Category of someone's nth name, or 0 when the article does not say: a new
// member who is absent, an absent senior's third name, a fourth name. The
// committee then decides.
export function article28(p:Standing,nth:number){
 if(p.failed)return 9;
 if(p.seniority==='senior')return nth===1?(p.absent?2:1):nth===2?4:nth===3&&!p.absent?7:0;
 if(p.seniority==='one')return nth===1?(p.absent?5:3):nth===2?7:0;
 if(p.seniority==='new')return nth===1?(p.absent?0:6):nth===2?8:0;
 return 0;
}
export const refile=(row:Row,all=false):Row=>({...row,groups:row.groups.map((g,i)=>g&&!all?g:article28(row.standing,i+1))});
// Names filed elsewhere than the article says, for the committee to confirm.
export const deviations=(rows:Row[])=>rows.filter(r=>r.selected).flatMap(r=>r.groups.map((group,i)=>({name:r.name,nth:i+1,group,expected:article28(r.standing,i+1)})).filter(v=>v.group&&v.expected&&v.group!==v.expected));
export const FAILURES=['failure_before','failure_after'];
// Starting point for the committee. Imported members have no history of
// completed cycles here, so theirs is left to fill in rather than guessed.
export function standingFor(s:State,memberId:string,previous?:Cycle):Standing{
 const m=s.members.find(v=>v.id===memberId),known=previous?.standings?.[memberId]?.seniority,took=!!previous&&(previous.participants?.some(p=>p.memberId===memberId)??true);
 const cycles=(m?.completedCycles||0)+(took&&previous!.status!=='closed'?1:0);
 const seniority=known==='senior'||known==='one'?'senior':known==='new'?'one':cycles>=2?'senior':!m||m.sourceKey?'':cycles===1?'one':'new';
 const rounds=new Set(previous?ordinary(previous).map(x=>x.id):[]);
 return {seniority,absent:false,failed:new Set(s.fines.filter(f=>f.memberId===memberId&&!f.waived&&FAILURES.includes(f.reason)&&rounds.has(f.sessionId||'')).map(f=>f.sessionId)).size>=2};
}
export function cleanStandings(value:unknown,ids:string[]):Record<string,Standing>|undefined{
 if(!value||typeof value!=='object')return undefined;
 const all=value as Record<string,Partial<Standing>|undefined>;
 return Object.fromEntries(ids.filter(id=>Object.hasOwn(all,id)).map(id=>{
  const v=all[id],seniority=v?.seniority??'';check((['','senior','one','new'] as string[]).includes(seniority),'Ancienneté invalide.','Invalid seniority.');
  return [id,{seniority,absent:v?.absent===true,failed:v?.failed===true}];
 }));
}

export function cleanCategories(value:unknown):Category[]|undefined{
 if(value===undefined||value===null)return undefined;
 check(Array.isArray(value)&&value.length>=1&&value.length<=MAX_CATEGORIES,'Définissez de 1 à 9 catégories.','Define 1 to 9 categories.');
 const list=value.map(c=>({name:String(c?.name??'').trim(),rule:String(c?.rule??'').trim()}));
 check(list.every(c=>c.name.length<=60&&c.rule.length<=300),'Nom de catégorie (60 caractères) ou critère (300) trop long.','Category name (60 characters) or rule (300) too long.');
 return list;
}
export function categoryLabel(categories:Category[]|undefined,group:number,lang:'fr'|'en'='fr'){
 const name=categories?.[group-1]?.name;
 return !group?(lang==='fr'?'Sans catégorie':'No category'):(lang==='fr'?'Catégorie ':'Category ')+group+(name?' · '+name:'');
}
const plain=(name:string)=>name.replace(/([a-zà-ÿ])([A-ZÀ-Ý])/g,'$1 $2').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[a-z0-9]+/g)||[];
// Same person whatever the case, accents, spacing or order of the names.
export const sameName=(a:string,b:string)=>{
 const x=plain(a),y=plain(b);
 return x.length>0&&(x.join('')===y.join('')||[...x].sort().join(' ')===[...y].sort().join(' '));
};
// One person per line, typed or pasted from a spreadsheet: the name, then a
// phone and an email in any order. A leading list number is ignored.
export function parseNames(text:string){
 return text.split(/\r?\n/).map(line=>{
  const cells=line.split(/[\t;,]/).map(v=>v.trim()).filter(Boolean),out={name:'',phone:'',email:''};
  for(const v of cells){
   if(/^\S+@\S+\.\S+$/.test(v))out.email=v.toLowerCase();
   else if(/^\+?[\d\s().-]+$/.test(v)){if(v.replace(/\D/g,'').length>=7)out.phone=v.replace(/\.0$/,'');}
   else if(!out.name)out.name=v.replace(/^\d{1,3}\s*[.)-]?\s+/,'').slice(0,100);
  }
  return out;
 }).filter(v=>v.name);
}
// One meeting every 14 days. An AGE takes the place of a tontine: seven before
// the second AGE, six before the third, then the last seven.
export function suggestDates(start:string){
 const slot=(n:number)=>dateAdd(start,n*CHARTER.intervalDays);
 return {start,end:slot(CHARTER.rounds+CHARTER.assemblies-1),ageDates:[start,slot(8),slot(15)]};
}
export const ticketCount=(shares:string|number)=>Math.max(0,Math.min(MAX_NAMES,Math.ceil(Number(shares)||0)));
export function resize(row:Row,shares:string):Row{
 const n=ticketCount(shares);
 return {...row,shares,...(n?{groups:Array.from({length:n},(_,i)=>row.groups[i]||0)}:{})};
}
export type Placed={rows:Row[];created:string[];added:string[];moved:string[];extra:string[];skipped:{name:string;reason:'already'|'several'|'limit'|'inactive'}[]};
// Put pasted names in one category; 0 leaves the category to be worked out. "place" files each person once; "extra"
// gives one more name to people who already take part.
export function placeNames(rows:Row[],names:ReturnType<typeof parseNames>,group:number,mode:'place'|'extra',inactive:string[],newKey:()=>string):Placed{
 const out:Placed={rows:[...rows],created:[],added:[],moved:[],extra:[],skipped:[]};
 for(const v of names){
  const i=out.rows.findIndex(r=>sameName(r.name,v.name)),row=out.rows[i];
  if(!row){
   if(inactive.some(n=>sameName(n,v.name))){out.skipped.push({name:v.name,reason:'inactive'});continue;}
   const key=newKey();
   out.rows.push({memberId:key,selected:true,shares:'1',groups:[group],name:v.name,code:'',standing:{...unknownStanding,seniority:'new'},fresh:{key,...v}});out.created.push(v.name);continue;
  }
  if(!row.selected){out.rows[i]={...row,selected:true,shares:'1',groups:[group]};out.added.push(row.name);continue;}
  if(mode==='extra'){
   const shares=Number(row.shares);
   if(!(shares>0)||shares+1>MAX_NAMES){out.skipped.push({name:row.name,reason:'limit'});continue;}
   // A partial share is always the last one.
   const full=Math.floor(shares);
   out.rows[i]={...row,shares:String(Math.round((shares+1)*100)/100),groups:[...row.groups.slice(0,full),group,...row.groups.slice(full)]};out.extra.push(row.name);continue;
  }
  if(row.groups.includes(group)){out.skipped.push({name:row.name,reason:'already'});continue;}
  const open=row.groups.length===1?0:row.groups.indexOf(0);
  if(open<0){out.skipped.push({name:row.name,reason:'several'});continue;}
  out.rows[i]={...row,groups:row.groups.map((g,n)=>n===open?group:g)};(row.groups[open]?out.moved:out.added).push(row.name);
 }
 return out;
}
// Moving or removing a category renumbers the names filed in it.
export const renumber=(rows:Row[],to:(group:number)=>number)=>rows.map(r=>({...r,groups:r.groups.map(g=>g?to(g):0)}));
