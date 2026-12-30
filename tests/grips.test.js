import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GripSite,resolveGrips,dependsOn} from '../src/grips.js';

const fixed=handle=>({handle});
const link=other=>({other});
const person=(left,right)=>({arms:[{grip:left},{grip:right}]});
const release=arm=>{arm.grip=null};

test('single rider stays attached through a full range of sway',()=>{
 const a=person(fixed(1));
 for(const sway of [0,.2,.9,1,1,.5,0]){
  assert.equal(resolveGrips([a],sway,release).get(1),sway);
  assert.ok(a.supported);
 }
});
test('six in a chain break only the top grip at full sway',()=>{
 const riders=[person(fixed(1))];
 while(riders.length<6)riders.push(person(link(riders.at(-1))));
 resolveGrips(riders,1,release);
 assert.equal(riders[0].arms[0].grip,null);
 assert.equal(riders[1].arms[0].grip.load,5);
 assert.ok(!riders.at(-1).supported);
 assert.ok(dependsOn(riders.at(-1),riders[0]));
});
test('dual grips are forbidden for all combinations',()=>{
 for(const l of [fixed(1),link(person())])for(const r of [fixed(2),link(person())]){
  assert.throws(()=>resolveGrips([person(l,r),l.other,r.other].filter(Boolean),.1,release),/Only one hand/);
 }
});
test('right hand alone bears the full load after switching',()=>{
 const a=person(fixed(1));
 release(a.arms[0]);a.arms[1].grip=fixed(2);
 assert.equal(resolveGrips([a],1,release).get(2),1);
});
test('a rider can only be held by one passenger until released',()=>{
 const a=person(fixed(1)),b=person(link(a)),c=person(link(a));
 assert.throws(()=>resolveGrips([a,b,c],.5,release),/Only one rider/);
 release(b.arms[0]);
 assert.equal(resolveGrips([a,b,c],1,release).get(1),2);
 assert.ok(c.supported);
});
test('each seat allows one direct holder until release',()=>{
 const seat=new GripSite('seat',[]),next=new GripSite('seat',[]);
 const a=person(),b=person();
 assert.ok(seat.reserve(a));
 assert.equal(seat.reserve(b),false);
 assert.ok(next.reserve(b));
 next.release(b);
 seat.release(a);
 assert.ok(seat.reserve(b));
});
test('three holders share all positions, release frees a slot, sites are independent',()=>{
 for(const kind of ['ac','door','duct']){
  const site=new GripSite(kind,[1,2]),other=new GripSite(kind,[3,4]);
  const riders=Array.from({length:4},()=>person());
  assert.deepEqual(riders.map(p=>site.reserve(p)),[true,true,true,false]);
  assert.ok(other.reserve(riders[3]));
  other.release(riders[3]);
  site.release(riders[0]);
  assert.ok(site.reserve(riders[3]));
  assert.ok(site.full);
 }
});
test('unattached pairs cannot supply support and cycles are detected',()=>{
 const a=person(),b=person(link(a));
 resolveGrips([a,b],1,release);
 assert.ok(!b.supported);
 assert.ok(dependsOn(b,a));
 a.arms[0].grip=link(b);
 assert.throws(()=>resolveGrips([a,b],1,release),/Cyclic/);
});

test('three direct grips with riders in tow hold five but not six',()=>{
 const site=new GripSite('ac',[1,2,3,4,5,6]);
 const riders=[1,2,3].map(()=>person(fixed(site)));
 riders.push(person(link(riders[0])),person(link(riders[1])));
 assert.equal(resolveGrips(riders,1,release).get(site),5);
 riders.push(person(link(riders[2])));
 assert.equal(resolveGrips(riders,1,release).get(site),4);
});
