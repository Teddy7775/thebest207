// Generated exclusively for tests. No names, loan amounts or history from an actual workbook.
const roster=Array.from({length:24},(_,i)=>({
  id:'fixture-'+i, key:'sample'+i, code:'TB237-'+(80000+i), name:'Example '+i,
  aliases:['Example '+i], sources:['2025-2026','2026-2027'], contacts:[],
  email:i<2?'shared@example.test':'example'+i+'@example.test', phone:'',
  joined:null, firstSeen:null, identityReview:i<2, activeSource:true, drawShares:1,
}));
export function exampleArchive(){
  const records=[],books=[],cycles=[];
  const issues=[{kind:'cycle_transition'}, {kind:'email_collision'}, {kind:'email_collision'}];
  const start=Date.parse('2026-03-14T00:00:00Z');
  const dates=Array.from({length:23},(_,i)=>new Date(start+14*i*86400000).toISOString().slice(0,10));
  const sessions=dates.map((date,i)=>({date,type:[0,8,15].includes(i)?'age':'ordinary',
    sheet:String(i+1),rankSlots:[],note:'',sourceRef:'Calendar'}));
  for(const id of ['2025-2026','2026-2027']){
    const live=id==='2026-2027';
    const sheets=[];
    function sheet(name,values){
      const cells=Object.entries(values).map(([ref,v])=>({
        ref,value:Array.isArray(v)?v[0]:v,effective:Array.isArray(v)?v[1]:v,note:null,format:''
      }));
      sheets.push({name,rows:60,cols:24,cells});
    }
    function add(key,table,refs,category,date,amount,values={}){
      records.push({id:'r'+records.length,source:id,sheet:table,refs,category,memberKey:key,date,amount,values});
    }
    const gold={E4:0.5,G4:['=G1!S43',0.25],I4:0,J45:0};
    for(const [index,m] of roster.entries()){
      const r=5+index,k=m.key;
      gold['B'+r]=m.name;
      gold['C'+r]=1000;
      gold['D'+r]=["='1'!N"+r,500];
      gold['F'+r]=["='10'!N"+(index===1?5:r),index===0?200:0];
      gold['J'+r]=[r===6?'=C6+F5':'=C'+r+'+D'+r,1500];
      gold.J45+=1500;
      add(k,'Gold',['B'+r+':J'+r],'gold_statement',null,null,{dates:[]});
      add(k,'1',['N'+r],'gold_deposit',live?dates[0]:'2025-03-15',50000);
      if(!live) continue;
      if(index===0) add(k,'10',['N5'],'gold_deposit',dates[9],20000);
      if(index===1) add(k,'10',['N6'],'gold_deposit',dates[9],30000);
      for(const s of sessions.filter(x=>x.type==='ordinary')){
        add(k,s.sheet,['R'+r],'tontine_status',s.date,null,{expected:100000});
        if(s.date<='2026-10-10') add(k,s.sheet,['S'+r],'tontine_receipt',s.date,100000);
      }
      add(k,'Appel3',['B'+r],'attendance',dates[15],null,{firstAbsent:index<4?'a':null});
      if(index<2)add(k,'16',['H'+r],'social_contribution',dates[15],900,{requiresReview:true});
    }
    sheet('Gold',gold);
    if(live){
      sheet('G1',{F48:12000,G48:480,M49:-5});
      sheet('G2',{});
      sheet('G3',{C6:'Example 0',I6:1000,J6:50,L6:0,I48:1000,I49:2000,J49:100});
      add('sample0','G3',['C6'],'credit_statement',dates[15],null,{principal:100000,interest:5000,repaid:0});
      sheet('24',{});
    }else add('sample0','unlinked',['N6'],'gold_deposit','2025-04-05',10000);
    cycles.push({id,name:id,status:live?'source':'closed',start:live?dates[0]:'2025-03-15',
      end:live?dates.at(-1):'2026-02-28',contribution:100000,sessions:live?sessions:[],
      sheets:sheets.map(s=>({...s,cells:s.cells.length}))});
    books.push({id,source:'SYNTHETIC',sheets});
  }
  const sheets=books.flatMap(b=>b.sheets),cells=sheets.flatMap(s=>s.cells);
  return {version:'synthetic',retrievedAt:'2026-10-10',members:structuredClone(roster),cycles,records,books,issues,
    stats:{sheets:sheets.length,cells:cells.length,formulas:cells.filter(c=>String(c.value).startsWith('=')).length,formulaErrors:0}};
}
