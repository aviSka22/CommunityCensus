"""Toy model of the restore rules in docs/architecture/sync-protocol.md (sections 3 to 5 and 10) and S17.

Kept as evidence for the third audit (2026-12-21). Not application code.
Started from the read-only reviewer AUD3-V's model and changed to the rules as fixed:
- the epoch raise is the first ledger write after a restore; its floor is the head the restore left;
- every resend instruction is kept outside the database, so no epoch is used twice;
- a phone applies every instruction newer than its epoch, oldest first;
- a record is trimmed only when the same check-in's signed held list names it (--no-held-check removes this);
- failovers that drop the last commits while the API keeps running are included (--no-failover removes them);
- restores use the newest copy (--any-copy lets them use any earlier copy: the plan's severity 1 case of
  "every copy newer than the secured marker is unusable", where trimmed houses are visited again).
It counts random histories in which a phone trimmed a record the server does not hold at the end.
Run: python3 restore_model.py [--no-held-check] [--no-failover] [--any-copy]
Results on 2026-12-21 (60,000 histories each): as is, 0; --no-held-check, 94; --no-failover --no-held-check, 0;
--any-copy, 80, every one after a restore from a copy that lacked a record already trimmed (the severity 1 case above).
"""

import copy, random, sys
CONFIRM='--no-held-check' not in sys.argv
ANY_COPY='--any-copy' in sys.argv
ALLOW_FAILOVER='--no-failover' not in sys.argv
class Offsite:
    def __init__(o): o.instr={}            # survives restores
class Server:
    def __init__(s, off):
        s.ledger=[]; s.epoch=1; s.instr={}; s.subs={}; s.rlog={}; s.off=off; s.paused=False; s.restore_rec=None; s.verified=None
    def head(s): return s.ledger[-1][0] if s.ledger else 0
    def append(s,subj):
        no=s.head()+1; s.ledger.append((no,s.epoch,subj)); return no
    def submit(s,rec,dev):
        if rec in s.subs: return s.subs[rec]
        no=s.append(('sub',rec)); s.subs[rec]=(s.epoch,no); s.rlog[(s.epoch,no)]=(rec,dev); return (s.epoch,no)
    def snapshot(s):
        s.verified=(s.epoch,s.head())
        return copy.deepcopy((s.ledger,s.epoch,s.instr,s.subs,s.rlog))
    def restore(s,snap):
        s.ledger,s.epoch,s.instr,s.subs,s.rlog=copy.deepcopy(snap)
        s.verified=None; s.base=s.head()
        s.restore_rec=(s.epoch,s.head())   # recorded by the restore step before anything runs
    def internal_write(s): s.append(('checkpoint',None))   # worker or reapply before the raise (operator error)
    def raise_epoch(s):
        assert s.restore_rec is not None
        floor=s.restore_rec[1]
        if any(no>floor and e==s.restore_rec[0] for (e,no) in s.rlog): return 'refused'
        for e,f in s.off.instr.items():
            s.instr.setdefault(e,f)          # put back
        new=max([s.epoch]+list(s.off.instr))+1
        s.off.instr[new]=floor; s.instr[new]=floor
        s.epoch=new; s.append(('epoch_raised',floor)); s.restore_rec=None; s.paused=False; s.base=s.head()
        return 'ok'
    def reapply(s,k):
        for i in range(k): s.append(('household.erased',i))
    def lossy_failover(s,snap):            # standby missed only commits after the last verified copy; API keeps running
        keep=max(s.verified[1] if (s.verified and s.verified[0]==s.epoch) else 0, getattr(s,'base',0))
        cut=max(keep, s.head()-3)
        lost=[x for x in s.ledger if x[0]>cut]
        s.ledger=[x for x in s.ledger if x[0]<=cut]
        for (no,e,subj) in lost:
            if subj[0]=='sub':
                rec=subj[1]; s.subs.pop(rec,None); s.rlog.pop((e,no),None)
    def marker(s):
        if s.paused or s.verified is None or s.verified[0]!=s.epoch: return None
        return s.verified
class Phone:
    def __init__(p,dev): p.dev=dev; p.epoch=1; p.floors={}; p.recs={}
    def newest(p):
        rcs=[d['rc'] for d in p.recs.values() if d['rc'] and d['state'] in ('Received','Secured')]
        return max(rcs,key=lambda x:(x[0],x[1])) if rcs else None
    def checkin(p,srv):
        nw=p.newest()
        if nw and nw[0]==srv.epoch and nw not in srv.rlog: srv.paused=True
        for e in sorted(x for x in srv.instr if x>p.epoch):
            if e!=p.epoch+1: break
            fl=srv.instr[e]
            for d in p.recs.values():
                if d['state'] in ('Received','Secured') and d['rc'][0]<e and d['rc'][1]>fl: d['state']='Saved'
            p.floors[e]=fl; p.epoch=e
        for r,d in p.recs.items():
            if d['state']=='Secured':
                d['age']=d.get('age',0)+1
                if d['age']>=2:
                    if (not CONFIRM) or srv.subs.get(r)==d['rc']: d['state']='Trimmed'
                    elif CONFIRM: d['state']='Saved'
        m=srv.marker()
        if m and m[0]==p.epoch:
            for d in p.recs.values():
                if d['state']=='Received' and d['rc'][1]<=m[1] and p.valid(d['rc']): d['state']='Secured'
    def valid(p,rc):
        e,n=rc
        if e==p.epoch: return True
        if e>p.epoch: return False
        return all(x in p.floors and n<=p.floors[x] for x in range(e+1,p.epoch+1))
    def send(p,srv):
        for r,d in p.recs.items():
            if d['state']=='Saved':
                rc=srv.submit(r,p.dev)
                if p.valid(rc): d['state']='Received'; d['rc']=rc
    def save(p,r): p.recs[r]={'state':'Saved','rc':None}
def lost(ps,srv):
    return [(p.dev,r) for p in ps for r,d in p.recs.items() if d['state']=='Trimmed' and r not in srv.subs]
bad=0; runs=0
for seed in range(60000):
    rnd=random.Random(seed); off=Offsite(); S=Server(off); P=[Phone(i) for i in range(3)]
    snaps=[]; cnt=0; online=[True]*3
    for step in range(rnd.randint(5,40)):
        a=rnd.random()
        if a<0.30:
            i=rnd.randrange(3); P[i].save(('r',i,cnt)); cnt+=1
        elif a<0.55:
            i=rnd.randrange(3)
            if online[i]: P[i].checkin(S); P[i].send(S)
        elif a<0.65: snaps.append(S.snapshot())
        elif a<0.72 and snaps:
            S.restore(rnd.choice(snaps) if ANY_COPY else snaps[-1])
            if rnd.random()<0.3: S.internal_write()   # a write before the raise
            r=S.raise_epoch()
            if r=='ok' and rnd.random()<0.5: S.reapply(rnd.randint(1,2))
        elif a<0.75 and snaps and ALLOW_FAILOVER:
            S.lossy_failover(snaps[-1])       # the API keeps running: detection must hold markers
        elif a<0.85:
            i=rnd.randrange(3); online[i]=not online[i]
        else:
            S.internal_write()
    for _ in range(2):
        for i in range(3): P[i].checkin(S)
    runs+=1
    L=lost(P,S)
    if L:
        bad+=1
        if bad<=3: print('LOSS seed',seed,L)
print('runs',runs,'; runs in which a phone trimmed a record the server lacks:',bad)
