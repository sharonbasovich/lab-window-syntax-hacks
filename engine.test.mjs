import test from 'node:test';
import assert from 'node:assert/strict';
import {plan} from './engine.mjs';
const resource=(id,accessible=true)=>({id,label:id,accessible});
const request=(id,opts={})=>({id,label:id,duration:15,earliest:540,latest:570,requiresAccessible:false,resourceIds:['a'],...opts});
const data=(requests,opts={})=>({resources:[resource('a')],requests,closures:{baseline:[],disruption:[]},day:{start:540,end:600},step:15,...opts});
test('reschedules a flexible request to beat first-fit',()=>{
 const p=plan(data([request('flex'),request('fixed',{latest:555})]));
 assert.equal(p.metrics.scheduled,2);
 assert.deepEqual(p.selected.map(x=>[x.requestId,x.start,x.end]),[['fixed',540,555],['flex',555,570]]);
});
test('breaks a placement tie in favor of a request requiring accessible space',()=>{
 const r=plan(data([request('a',{latest:555}),request('z',{requiresAccessible:true,latest:555})]));
 assert.equal(r.selected[0].requestId,'z'); assert.equal(r.metrics.accessScheduled,1);
});
test('minimizes start times and breaks residual ties lexically independent of input order',()=>{
 const r=plan(data([request('flex',{resourceIds:['b','a']})],{resources:[resource('b'),resource('a')]}));
 assert.deepEqual(r.selected,[{requestId:'flex',resourceId:'a',start:540,end:555}]);
});
test('closures are selected by scenario; touching endpoints are legal',()=>{
 const p=data([request('r')], {closures:{baseline:[],disruption:[{resourceId:'a',start:540,end:555}]}});
 assert.equal(plan(p).selected[0].start,540);
 assert.equal(plan(p,'disruption').selected[0].start,555);
});
test('access filters, day grid, and exact permitted end',()=>{
 const p=data([request('a',{requiresAccessible:true,resourceIds:['b']}),request('b',{earliest:541,latest:570})],
  {resources:[resource('a'),resource('b',false)]});
 const r=plan(p);assert.equal(r.byRequest.a.validSlots,0);assert.equal(r.byRequest.a.reason,'No eligible resource');
 assert.deepEqual(r.slots,[{requestId:'b',resourceId:'a',start:555,end:570}]);
});
test('fully closed eligible resource yields no open slot, not infeasible fabricated results',()=>{
 const p=data([request('r')], {closures:{baseline:[{resourceId:'a',start:540,end:570}],disruption:[]}});
 const r=plan(p);assert.equal(r.metrics.scheduled,0); assert.match(r.byRequest.r.reason,/No open slot/);
});
test('fails malformed schedules explicitly',()=>{
 assert.throws(()=>plan(data([request('r',{resourceIds:['unknown']})])),TypeError);
 assert.throws(()=>plan(data([request('r'),request('r')])),TypeError);
 assert.throws(()=>plan(data([request('r')]),'unknown'),TypeError);
});
