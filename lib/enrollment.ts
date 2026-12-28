import {check,dateAdd} from './domain.ts';
import {CHARTER} from './charter.ts';
// Draw categories and the list of names entered by the committee. The category
// number is its place in the list: category 1 is drawn first.
export type Category={name:string;rule:string};
export type NewMember={key:string;name:string;phone:string;email:string};
export type Row={memberId:string;selected:boolean;shares:string;groups:number[];name:string;code:string;fresh?:NewMember};
export const MAX_CATEGORIES=9,MAX_NAMES=20;
export const emptyCategories=()=>Array.from({length:MAX_CATEGORIES},()=>({name:'',rule:''}));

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
// Put pasted names in one category. "place" files each person once; "extra"
// gives one more name to people who already take part.
export function placeNames(rows:Row[],names:ReturnType<typeof parseNames>,group:number,mode:'place'|'extra',inactive:string[],newKey:()=>string):Placed{
 const out:Placed={rows:[...rows],created:[],added:[],moved:[],extra:[],skipped:[]};
 for(const v of names){
  const i=out.rows.findIndex(r=>sameName(r.name,v.name)),row=out.rows[i];
  if(!row){
   if(inactive.some(n=>sameName(n,v.name))){out.skipped.push({name:v.name,reason:'inactive'});continue;}
   const key=newKey();
   out.rows.push({memberId:key,selected:true,shares:'1',groups:[group],name:v.name,code:'',fresh:{key,...v}});out.created.push(v.name);continue;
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
