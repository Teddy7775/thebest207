"""Read-only migration analysis. Original values/formulas remain in the private archive."""
import json, re, unicodedata, hashlib, gzip, base64
from pathlib import Path
from decimal import Decimal, ROUND_HALF_UP
from collections import Counter, defaultdict

ROOT=Path(__file__).resolve().parents[1]
SCRATCH=ROOT/'.private'
books=[json.loads((SCRATCH/(x+'-workbook.json')).read_text()) for x in ['history','live']]
aliases=json.loads((SCRATCH/'aliases.json').read_text()) if (SCRATCH/'aliases.json').is_file() else {}
def norm(v):
    x=re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',str(v or '')).encode('ascii','ignore').decode().lower())
    return aliases.get(x,x)
def number(v):return isinstance(v,(float,int)) and not isinstance(v,bool)
def cents(v):return int((Decimal(str(v))*100).quantize(Decimal('1'),rounding=ROUND_HALF_UP)) if number(v) else None
def date(v):
    if isinstance(v,str) and re.match(r'^20\d\d-\d\d-\d\d',v):return v[:10]
    return None
def title(v):return re.sub(r'([a-z])([A-Z])',r'\1 \2',str(v)).strip()
members={};records=[];issues=[];cycles=[]
def issue(kind,message,source,refs=[],memberKey=None,extra=None):
    key=f'{kind}|{source}|{refs}|{memberKey}|{message}'
    issues.append({'id':hashlib.sha256(key.encode()).hexdigest()[:16],'kind':kind,'message':message,'source':source,'refs':refs,'memberKey':memberKey,'extra':extra})
def person(name,source,ref,contact=None):
    k=norm(name)
    if not k or k in ['total','names','noms','thebestsinvestments','nom','thebest','association']:return None
    if k not in members:members[k]={'key':k,'name':title(name),'aliases':[],'sources':[],'contacts':[],'joined':None,'firstSeen':None}
    m=members[k]
    if str(name) not in m['aliases']:m['aliases'].append(str(name))
    if source not in m['sources']:m['sources'].append(source)
    if contact:m['contacts'].append({'source':source,'ref':ref,**contact})
    return k
def record(src,sheet,refs,category,k=None,day=None,amount=None,values=None):
    records.append({'id':hashlib.sha256(f'{src}|{sheet}|{refs}|{category}'.encode()).hexdigest()[:20],'source':src,'sheet':sheet,'refs':refs,'category':category,'memberKey':k,'date':day,'amount':amount,'values':values or {}})
for idx,b in enumerate(books):
    src='2025-2026' if idx==0 else '2026-2027';b['id']=src
    sm={s['name']:{c['ref']:c for c in s['cells']} for s in b['sheets']}
    def val(sh,ref):return sm.get(sh,{}).get(ref,{}).get('effective')
    def v(sh,ref):return val(sh,ref)
    def nonempty(x):return x is not None and str(x).strip()!=''
    contacts=sm['Members']
    for r in range(3,60):
        name=v('Members',f'A{r}')
        if name:
            phone=v('Members',f'C{r}');phone=str(int(phone)) if number(phone) else str(phone or '').strip()
            person(name,src,f'Members!A{r}:C{r}',{'email':str(v('Members',f'B{r}') or '').strip().lower(),'phone':phone})
    # Canonical names in GOLD and ballot, including names not in the contact directory.
    for r in range(5,45):
        if v('Gold',f'B{r}'):person(v('Gold',f'B{r}'),src,f'Gold!B{r}')
    for r in range(4,104):
        name=v('Tirage',f'C{r}')
        if name:
            k=person(name,src,f'Tirage!C{r}');record(src,'Tirage',[f'B{r}:F{r}'],'draw',k,values={'rank':v('Tirage',f'B{r}'),'swappedWith':v('Tirage',f'E{r}'),'swappedAt':v('Tirage',f'F{r}')})
    # The calendar preserves the actual variable number of payout slots per meeting.
    schedule={}
    for rr in [7,10,13]:
        for col in 'DEFGHIJKLMN':
            d=date(v('Calendar',f'{col}{rr}'))
            if not d:continue
            label=v('Calendar',f'{col}{rr-1}');note=str(v('Calendar',f'{col}{rr+1}') or '')
            age=str(label).upper().startswith('AG')
            ranks=[int(x) for x in re.findall(r'\d+',note)] if not age else []
            schedule[d]={'date':d,'type':'age' if age else 'ordinary','rankSlots':ranks,'note':note,'sourceRef':f'Calendar!{col}{rr-1}:{col}{rr+1}'}
    daymap={str(int(v('Transactions',f'A{r}'))):date(v('Transactions',f'C{r}')) for r in range(5,29) if number(v('Transactions',f'A{r}'))}
    for sh,day in daymap.items():
        if not day:continue
        if idx==1 and sh=='24' and day not in schedule:
            issue('cycle_transition','La feuille 24 et G3 prolongent le suivi au-delà des 20 tontines et 3 AGE. Transition à confirmer ; données conservées hors calendrier actif.',src,['24','G3','Calendar'])
        elif day not in schedule:schedule[day]={'date':day,'type':'age' if sh in ['1','9','16','24'] else 'ordinary','rankSlots':[],'note':'','sourceRef':f'Transactions!C{int(sh)+4}'}
        if day in schedule:schedule[day]['sheet']=sh
        # Cash / presiding officer / treasurer are distinct receipt channels; V is a sum or running balance.
        for r in range(4,101):
            name=v(sh,f'R{r}')
            if not nonempty(name):continue
            vals={col:v(sh,f'{col}{r}') for col in ['S','T','U']}
            k=person(name,src,f'{sh}!R{r}')
            if not k:continue
            record(src,sh,[f'R{r}:U{r}'],'tontine_line',k,day,values={'share':v(sh,f'P{r}'),'channels':vals})
            for col,amount in vals.items():
                if number(amount) and amount!=0:record(src,sh,[f'R{r}',f'{col}{r}'],'tontine_receipt',k,day,cents(amount),{'channel':{'S':'cash','T':'presidence','U':'tresorerie'}[col]})
        for r in range(5,11):
            name=v(sh,f'J{r}');amount=v(sh,f'N{r}')
            if nonempty(name) and number(amount) and amount!=0:
                k=person(name,src,f'{sh}!J{r}');record(src,sh,[f'J{r}:N{r}'],'payout',k,day,cents(amount))
        for r in range(14,56):
            name=v(sh,f'B{r}');k=person(name,src,f'{sh}!B{r}') if nonempty(name) else None
            for col,cat in [('F','savings_deposit'),('G','savings_withdrawal'),('H','loan_disbursement'),('I','loan_repayment')]:
                amount=v(sh,f'{col}{r}')
                if number(amount) and amount!=0:record(src,sh,[f'B{r}',f'{col}{r}'],cat,k,day,cents(amount))
            name=v(sh,f'K{r}');k=person(name,src,f'{sh}!K{r}') if nonempty(name) else None
            for col,cat in [('N','fine_assessed'),('O','fine_paid')]:
                a=v(sh,f'{col}{r}')
                if number(a) and a!=0:record(src,sh,[f'K{r}',f'{col}{r}'],cat,k,day,cents(a))
        for r in range(next((r+1 for r in range(65,72) if v(sh,f'E{r}')=='CAG'),71),111):
            name=v(sh,f'B{r}');k=person(name,src,f'{sh}!B{r}') if nonempty(name) else None
            for col,cat in [('E','age_budget'),('F','bureau'),('G','operating'),('H','social_contribution')]:
                a=v(sh,f'{col}{r}')
                if number(a) and a!=0:
                    suspect=idx==1 and sh=='16' and r==75 and col in ['G','H']
                    record(src,sh,[f'B{r}',f'{col}{r}'],cat,k,day,cents(a),{'requiresReview':suspect})
                    if suspect:issue('suspicious_amount','Montant inhabituel : vérifier la rubrique et la pièce avant comptabilisation.',src,[f'{sh}!{col}{r}'],k,{'amount':cents(a)})
            name=v(sh,f'K{r}');k=person(name,src,f'{sh}!K{r}') if nonempty(name) else None
            for col,cat in [('N','gold_deposit'),('O','gold_withdrawal')]:
                a=v(sh,f'{col}{r}')
                if number(a) and a!=0:record(src,sh,[f'K{r}',f'{col}{r}'],cat,k,day,cents(a))
        for r in range(next((r+1 for r in range(113,123) if str(v(sh,f'B{r}') or '').strip() in ['Noms','Names']),119),125):
            name=v(sh,f'B{r}');a=v(sh,f'F{r}')
            if nonempty(name):
                k=person(name,src,f'{sh}!B{r}');record(src,sh,[f'B{r}:F{r}'],'membership',k,day,cents(a),{'assessed':cents(v(sh,f'E{r}'))})
        # Preserve cash/bank closing snapshots; these are not receipts to be summed again.
        rr=next((r for r in range(60,67) if str(v(sh,f'H{r}') or '').strip()=='Solde'),None)
        if rr:record(src,sh,[f'H{rr}:J{rr}'],'cash_snapshot',None,day,cents(v(sh,f'J{rr}')))
        rr=next((r for r in range(60,65) if str(v(sh,f'M{r}') or '').strip()=='Solde'),None)
        if rr:record(src,sh,[f'M{rr}:O{rr}'],'bank_snapshot',None,day,cents(v(sh,f'O{rr}')))
        # Detect broken summary references and distinguish source aggregates from detail.
        detail=sum((x['amount'] or 0) for x in records if x['source']==src and x['sheet']==sh and x['category']=='tontine_receipt')
        summary=cents(v('Transactions',f'D{int(sh)+4}')) or 0
        if detail!=summary:issue('journal_mismatch','Le journal global ne reprend pas la collecte détaillée de la séance.',src,[f'{sh}!S4:U100',f'Transactions!D{int(sh)+4}'],extra={'detail':detail,'journal':summary})
    for r in range(5,45):
        name=v('Gold',f'B{r}')
        if not name:continue
        k=person(name,src,f'Gold!B{r}');values={key:cents(v('Gold',f'{col}{r}')) for col,key in [('C','opening'),('D','deposit1'),('E','interest1'),('F','deposit2'),('G','interest2'),('H','deposit3'),('I','interest3'),('J','closing')]}
        values['dates']=['2025-08-16','2025-11-22','2026-03-14'] if idx==0 else ['2026-07-04','2026-10-10','2027-01-30']
        record(src,'Gold',[f'B{r}:J{r}'],'gold_statement',k,values=values)
        for n in range(1,4):
            a=values[f'deposit{n}'];d=values['dates'][n-1]
            if a and a<0:issue('negative_gold','Une colonne d’apport GOLD contient un montant négatif.',src,[f'Gold!'+['D','F','H'][n-1]+str(r)],k,{'amount':a})
            if idx==0 and a and d>'2026-10-10':issue('future_gold','Montant déjà renseigné dans une colonne GOLD datée dans le futur ; vérifier s’il s’agit d’une avance ou d’une prévision.',src,[f'Gold!'+['D','F','H'][n-1]+str(r)],k,{'amount':a,'date':d})
    for r in range(8,49):
        name=v('Assurance',f'C{r}')
        if not name or norm(name) in ['total','names']:continue
        k=person(name,src,f'Assurance!C{r}')
        record(src,'Assurance',[f'C{r}:AC{r}'],'death_statement',k,amount=cents(v('Assurance',f'F{r}')),values={'deposits':[{'date':date(v('Assurance',f'{col}7')),'amount':cents(v('Assurance',f'{col}{r}')),'ref':f'{col}{r}'}for col in list('GHIJKLMNOPQRSTUVWXYZ')+['AA','AB','AC'] if number(v('Assurance',f'{col}{r}')) and v('Assurance',f'{col}{r}')!=0]})
    for sh in sm:
        if sh.startswith('GR') or sh in ['G1','G2','G3']:
            d=({'GR16AUG2025':'2025-08-16','GR22NOV2025':'2025-11-22','GR14MARS2026':'2026-03-14'}.get(sh) or date(v(sh,'L2')))
            for r in range(6,49):
                name=v(sh,f'C{r}')
                if not name:continue
                k=person(name,src,f'{sh}!C{r}')
                values={key:cents(v(sh,f'{col}{r}')) for col,key in [('D','savings'),('H','savingsBalance'),('I','principal'),('J','interest'),('K','total'),('L','repaid'),('M','remaining'),('N','paidAtMeeting'),('O','newPrincipal'),('P','newInterest')]}
                record(src,sh,[f'C{r}:P{r}'],'credit_statement',k,d,values=values)
                if (values['principal'] or 0)+(values['interest'] or 0)!=(values['total'] or 0):issue('credit_total','Le total du crédit diffère du principal plus les intérêts.',src,[f'{sh}!I{r}:M{r}'],k,values)
        if sh.startswith('Appel'):
            ai=int(sh[-1])-1;d=(['2025-04-26','2025-08-16','2025-11-22'] if idx==0 else ['2026-03-14','2026-07-04','2026-10-10'])[ai]
            for r in range(5,55):
                name=v(sh,f'B{r}')
                if not name or norm(name) in ['total','noms']:continue
                k=person(name,src,f'{sh}!B{r}')
                record(src,sh,[f'B{r}:H{r}'],'attendance',k,d,cents(v(sh,f'H{r}')),{'arrival':v(sh,f'C{r}'),'exit':v(sh,f'E{r}'),'firstPresent':v(sh,f'C{r}'),'firstAbsent':v(sh,f'D{r}'),'secondPresent':v(sh,f'E{r}'),'secondAbsent':v(sh,f'F{r}'),'status':v(sh,f'G{r}'),'paid':cents(v(sh,f'I{r}'))})
    lastdate=None
    for r in range(4,72):
        name=v('projection Tontine 01',f'B{r}');lastdate=date(v('projection Tontine 01',f'C{r}')) or lastdate
        if name:
            k=person(name,src,f'projection Tontine 01!B{r}');record(src,'projection Tontine 01',[f'A{r}:G{r}'],'projection',k,lastdate,cents(v('projection Tontine 01',f'F{r}')),{'rank':v('projection Tontine 01',f'A{r}')})
    for sh in b['sheets']:
        if idx==1 and sh['name']=='Assurance':
            for r in range(8,44):
                total=v('Assurance',f'F{r}'); detail=sum(v('Assurance',f'{c}{r}') for c in list('GHIJKLMNOPQRSTUVWXYZ')+['AA','AB','AC'] if number(v('Assurance',f'{c}{r}')))
                if number(total) and (total<0 or abs(total-detail)>.01):issue('death_reconciliation','Solde décès négatif ou différent du détail des versements ; justification requise.',src,[f'Assurance!F{r}:AC{r}'],norm(v('Assurance',f'C{r}')),{'balance':cents(total),'detail':cents(detail)})
        for c in sh['cells']:
            if str(c['effective']).startswith('#'):issue('formula_error','Formule en erreur : '+str(c['effective']),src,[sh['name']+'!'+c['ref']])
    cycles.append({'id':src,'name':'Cycle '+src,'status':'closed' if idx==0 else 'source','start':min(daymap.values()),'end':max(schedule),'contribution':50000 if idx==0 else 100000,'sessions':sorted(schedule.values(),key=lambda x:x['date']),'sheets':[{'name':s['name'],'rows':s['rows'],'cols':s['cols'],'cells':len(s['cells'])}for s in b['sheets']]})
# Daily obligations are separate from receipts and never become cash entries.
for cy in cycles:
    groups=defaultdict(list)
    for r in records:
        if r['source']==cy['id'] and r['category']=='tontine_line':groups[(r['memberKey'],r['date'])].append(r)
    for (k,day),lines in groups.items():
        session=next((x for x in cy['sessions'] if x['date']==day),None)
        if not session or session['type']!='ordinary':continue
        peers=defaultdict(int)
        for r in records:
            if r['source']==cy['id'] and r['memberKey']==k and r['category']=='tontine_receipt' and r['date']<='2026-10-10':peers[r['date']]+=r['amount'] or 0
        explicit=all(number(r['values']['share']) and 0<r['values']['share']<=20 for r in lines)
        candidates=Counter(v for v in peers.values() if v>0)
        expected=round(sum(r['values']['share'] for r in lines)*cy['contribution']) if explicit else (candidates.most_common(1)[0][0] if candidates else None)
        record(cy['id'],session['sheet'],[ref for r in lines for ref in r['refs']],'tontine_status',k,day,values={'expected':expected,'expectedBasis':'source_shares' if explicit else 'recurring_receipts_estimate','lineCount':len(lines)})

# Cross-cycle identity and financial reconciliation. Never merge two people by email.
emails=defaultdict(set);phones=defaultdict(set)
for k,m in members.items():
    for c in m['contacts']:
        if c['email']:emails[c['email']].add(k)
        if c['phone']:phones[re.sub(r'\D','',c['phone'])].add(k)
for email,ks in emails.items():
    if len(ks)>1:
        for k in ks:issue('email_collision','Cette adresse email est utilisée pour plusieurs identités ; connexion suspendue jusqu’à vérification.', 'cross-cycle',[],k,{'email':email,'keys':sorted(ks)})
for phone,ks in phones.items():
    if len(ks)>1:issue('shared_phone','Numéro de téléphone partagé entre plusieurs dossiers.', 'cross-cycle',[],extra={'phone':phone,'keys':sorted(ks)})
old={r['memberKey']:r for r in records if r['source']=='2025-2026' and r['category']=='gold_statement'}
new={r['memberKey']:r for r in records if r['source']=='2026-2027' and r['category']=='gold_statement'}
for k,r in new.items():
    opening=r['values']['opening'] or 0
    if k in old and opening!=(old[k]['values']['closing'] or 0):issue('opening_gap','Le report GOLD diffère du solde final du cycle précédent.','cross-cycle',old[k]['refs']+r['refs'],k,{'old':old[k]['values']['closing'],'new':opening,'difference':opening-(old[k]['values']['closing'] or 0)})
    elif k not in old and opening:issue('unmatched_opening','Ce capital initial n’a pas de dossier homonyme dans le cycle précédent.','cross-cycle',r['refs'],k,{'amount':opening})
for i,(k,m) in enumerate(sorted(members.items())):
    m['code']=f'TB237-{i+1:05d}';m['id']='src-'+hashlib.sha256(k.encode()).hexdigest()[:24]
    m['firstSeen']=min((r['date'] for r in records if r['memberKey']==k and r['date']),default=None)
    contacts=sorted(m['contacts'],key=lambda c:c['source'],reverse=True)
    m['email']=next((c['email'] for c in contacts if c['email']),'');m['phone']=next((c['phone'] for c in contacts if c['phone']),'')
    m['identityReview']=any(i['kind']=='email_collision' and i['memberKey']==k for i in issues)
    m['activeSource']='2026-2027' in m['sources']
    m['drawShares']=sum(1 for r in records if r['source']=='2026-2027' and r['memberKey']==k and r['category']=='draw')
issue('schedule_rules','Le calendrier source utilise des lots variables par séance. Les paiements effectifs des feuilles journalières et le tirage sont conservés séparément des projections.','cross-cycle')
issue('date_gap','G1/G2/G3 indiquent un grand remboursement deux semaines avant les dates AGE du calendrier ; l’échéance du prochain cycle doit être validée.','2026-2027',['G1!L2','G2!L2','G3!L2'])
issue('joined_unknown','Aucune colonne ne confirme les dates individuelles d’adhésion. La première présence dans les sources n’est pas une date d’entrée.','cross-cycle')
issue('gold_member_reference','Rapprocher les références GOLD avec les identifiants des membres.','2026-2027',['Gold!F37','Gold!F38','10!N104'])
issue('gold_period_factor','Gold G4 reprend le coefficient G1 ; G2 S43 inclut aussi de l’épargne individuelle dans son dénominateur. Aucun rendement validé automatiquement.','2026-2027',['Gold!G4','G2!S43','G2!D49'])
issue('credit_double_count','G2 N/O/P et G3 I/J/K/M incluent des totaux collectifs déjà présents dans le détail nominatif.','2026-2027',['G2!N48:P49','G3!I48:M49'])
issue('unresolved_credit','Contrôler les soldes G2 et le principal. Les intérêts étant retenus au départ, leur addition au dû doit être corrigée ; justificatifs et report G3 requis.','2026-2027',['G2!M9','G2!M21','G2!M28','G2!M31','G2!M34','G2!M37'])
issue('mixed_funds','G3 D47 est à justifier ; D48 reprend de l’épargne personnelle dans la base collective.','2026-2027',['G3!D47:D49'])
manifest={'version':'2026-10-21-v6','retrievedAt':'2026-10-10','members':list(members.values()),'cycles':cycles,'records':records,'issues':issues,'stats':{'sheets':sum(len(b['sheets'])for b in books),'cells':sum(len(s['cells'])for b in books for s in b['sheets']),'formulas':sum(str(c['value']).startswith('=')for b in books for s in b['sheets']for c in s['cells']),'formulaErrors':sum(i['kind']=='formula_error'for i in issues)},'books':books}
blob=base64.b64encode(gzip.compress(json.dumps(manifest,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)).decode()
(SCRATCH/'source-archive.ts').write_text('// PRIVATE: only import from server routes. Complete immutable source snapshot.\nexport const archiveGzipBase64='+json.dumps(blob)+';\n')
(SCRATCH/'source-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
print(json.dumps({'members':len(members),'records':len(records),'issues':dict(Counter(i['kind']for i in issues)),'stats':manifest['stats'],'compressedBytes':len(blob)},ensure_ascii=False))
