const assert = (ok, detail) => { if (!ok) throw new TypeError(detail); };
const min = n => Number.isInteger(n) && n >= 0 && n <= 1440;
const overlaps = (a,b) => a.resourceId === b.resourceId && a.start < b.end && b.start < a.end;
const cmp = (a,b) => a < b ? -1 : a > b ? 1 : 0;
function ids(xs, name) {
  assert(Array.isArray(xs) && xs.every(x=>x && typeof x.id==='string' && x.id.trim() &&
    typeof x.label==='string' && x.label.trim()),name);
  const set=new Set(xs.map(x=>x.id)); assert(set.size===xs.length,name+' IDs must be unique'); return set;
}
export function plan(problem, scenario='baseline') {
  assert(problem && typeof problem==='object','A problem is required');
  const {resources, requests, closures, day, step}=problem;
  const resourceIds=ids(resources,'resources'); ids(requests,'requests');
  assert(resources.length<=8 && requests.length<=6,'At most eight resources and six requests');
  assert(day && min(day.start) && min(day.end) && day.start<day.end && step===15,'Invalid day or step');
  assert(resources.every(r=>typeof r.accessible==='boolean'),'Invalid accessibility flag');
  assert(closures && Object.hasOwn(closures,scenario) && ['baseline','disruption'].includes(scenario),'Invalid scenario');
  for(const mode of ['baseline','disruption']) {
    assert(Array.isArray(closures[mode]) && closures[mode].every(c=>c && resourceIds.has(c.resourceId) &&
      min(c.start) && min(c.end) && day.start<=c.start && c.start<c.end && c.end<=day.end), 'Invalid closure');
  }
  for(const r of requests) {
    assert(min(r.earliest) && min(r.latest) && day.start<=r.earliest && r.earliest<r.latest && r.latest<=day.end &&
      min(r.duration) && r.duration>0 && typeof r.requiresAccessible==='boolean' &&
      Array.isArray(r.resourceIds) && r.resourceIds.every(x=>resourceIds.has(x)) &&
      new Set(r.resourceIds).size===r.resourceIds.length,'Invalid request: '+r.id);
  }
  const order=[...requests].sort((a,b)=>cmp(a.id,b.id));
  const candidates=order.map(r=>resources.filter(x=>r.resourceIds.includes(x.id)&&(!r.requiresAccessible||x.accessible)).sort((a,b)=>cmp(a.id,b.id)));
  const lists=order.map((r,i)=>{
    let lst=[];
    for(let start=day.start+Math.ceil((r.earliest-day.start)/step)*step;start+r.duration<=r.latest;start+=step) {
      for(const x of candidates[i]) {
        const slot={requestId:r.id,resourceId:x.id,start,end:start+r.duration};
        if(!closures[scenario].some(c=>overlaps(c,slot))) lst.push(slot);
      }
    }
    return lst;
  });
  const slots=lists.flat(), path=[];
  let best=[], score=[0,0,0], nodes=0;
  const lex=(a,b)=> { for(let i=0;i<a.length;i++){let z=cmp(a[i].requestId,b[i].requestId)||cmp(a[i].resourceId,b[i].resourceId)||cmp(a[i].start,b[i].start);if(z)return z;} return 0; };
  function walk(i, n, access, sum) {
    if(++nodes>1_000_000) throw new RangeError('Planner exceeded its exact-search limit; narrow the time windows or resource choices');
    const available=lists.slice(i).map(lst=>lst.filter(s=>!path.some(p=>overlaps(p,s))));
    const viable=available.filter(lst=>lst.length).length;
    if(n+viable<score[0])return;
    if(n+viable===score[0]){
      const ac=access+available.reduce((x,lst,j)=>x+Number(lst.length>0 && order[i+j].requiresAccessible),0);
      if(ac<score[1])return;
      if(ac===score[1] && sum+available.reduce((x,lst)=>x+(lst[0]?.start??0),0)>score[2])return;
    }
    if(i===order.length){
      const rank=cmp(n,score[0])||cmp(access,score[1])||cmp(score[2],sum);
      if(rank>0 || (rank===0&&lex(path,best)<0)){score=[n,access,sum];best=path.slice();}
      return;
    }
    for(const s of available[0]){path.push(s);walk(i+1,n+1,access+Number(order[i].requiresAccessible),sum+s.start);path.pop();}
    walk(i+1,n,access,sum);
  }
  walk(0,0,0,0);
  const selected=best;
  const byRequest=Object.fromEntries(order.map((r,i)=>[r.id,{
    validSlots:lists[i].length,
    reason:selected.some(s=>s.requestId===r.id)?'Scheduled':!candidates[i].length?'No eligible resource':
      !lists[i].length?'No open slot fits the requested window':'Valid slots conflict with higher-ranked placements'
  }]));
  return {slots,selected,byRequest,metrics:{requested:order.length,scheduled:score[0],accessScheduled:score[1]}};
}
