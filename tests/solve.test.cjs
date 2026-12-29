'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {solve,placement,capacity,validate}=require('../solve.js'),ref=require('./oracle.cjs');
const base={count:3,width:15,oldWidth:15,oldStart:1,oldGap:1,lockStart:null,lockGap:null,blocks:[]};
const input=extra=>({...base,...extra}),run=extra=>solve(input(extra));
const order=(a,b)=>a.start-b.start||a.gap-b.gap;
function independentRank(a,b){
  for(const k of ['changed','maxShift','totalShift','end','gap','start']){
    if(a[k]!==b[k])return a[k]<b[k]?-1:1;
  }
  return 0;
}
test('all 154020 width, start and spacing combinations count the final full span',()=>{
  for(const width of [15,18]){
    let differs=0;
    for(let a=1;a<=510;a++)for(let gap=0;gap<=150;gap++){
      let n=0;
      for(let end=a+width-1;end<=512;end+=width+gap)n++;
      assert.equal(capacity(a,width,gap),n);
      if(Math.floor((512-a)/(width+gap))!==n)differs++;
    }
    assert.equal(differs,width===15?58999:56575);
  }
});
test('a one-segment plan has one gap setting per start and accepts the final address',()=>{
  for(const width of [15,18]){
    const last=513-width,q={count:1,width,oldGap:111,oldStart:last};
    const r=run(q);assert.equal(r.solutions.length,last);
    assert.deepEqual(r.solutions[0],{start:last,gap:111,changed:0,maxShift:0,totalShift:0,end:512});
    assert.equal(run({...q,lockGap:150}).solutions[0].gap,150);
    const fail=run({...q,lockStart:last+1});assert.equal(fail.shortestEnd,513);
    assert.equal(fail.near,null);assert.equal(fail.unlock.start,last);
    assert.equal(run({...q,blocks:[[512,512]]}).solutions.length,last-1);
  }
});
test('one common spacing must place every segment, and both locks can be necessary to release',()=>{
  const q={blocks:[[16,18],[34,36],[52,512]]};
  const r=run(q);
  assert.deepEqual(r.solutions,[{start:1,gap:3,changed:2,maxShift:4,totalShift:6,end:51}]);
  assert.equal(r.near,null);assert.equal(r.old[2].conflicts[0].hi,36);
  const locked=run({...q,lockStart:2,lockGap:1});
  assert.deepEqual(locked.unlock,{start:0,gap:0,both:1});
  const shifted=run({blocks:[[16,18],[34,37],[53,512]]});
  assert.equal(shifted.stats.valid,0);assert.equal(shifted.near.blocked,1);
  assert.equal(shifted.near.start,1);assert.equal(shifted.near.gap,3);
});
test('overlapping reservations count only once, yet show the exact overlap with each source',()=>{
  const q=input({count:1,lockStart:31,blocks:[[32,45],[31,33],[31,33],[47,51]]});
  const s=solve(q);
  assert.equal(s.stats.used,20);assert.equal(s.near.blocked,15);
  assert.deepEqual(placement(q,31,1)[0].conflicts,[{n:0,lo:32,hi:45},{n:1,lo:31,hi:33},{n:2,lo:31,hi:33}]);
});
test('old coordinates are preserved across a width change even when the original spills',()=>{
  const q=input({count:4,oldStart:441,oldGap:2,blocks:[[470,476]],width:18,lockStart:441,lockGap:2});
  const r=solve(q);
  assert.deepEqual(r.old.flatMap(p=>p.conflicts),[{n:0,lo:470,hi:472},{n:0,lo:475,hi:476}]);
  assert.equal(r.shortestEnd,518);assert.equal(r.stats.overflow,1);assert.equal(r.near,null);
  assert.deepEqual(placement(q,441,2).map(p=>[p.lo,p.out,p.shift]),[[441,0,0],[461,0,3],[481,0,6],[501,6,9]]);
  const old=run({oldStart:510,oldWidth:18,oldGap:150});
  assert.deepEqual(old.old.map(p=>p.out),[15,18,18]);
  assert.equal(old.solutions[0].end,512);
});
test('extreme segment counts and spacing may force overflow independently of free channels',()=>{
  const r=run({width:18,count:29});assert.equal(r.stats.overflow,77010);assert.equal(r.stats.blocked,0);
  assert.equal(r.shortestEnd,522);assert.equal(r.near,null);
  assert.equal(run({count:34}).solutions.length,3);
  assert.equal(run({count:4,lockGap:150}).solutions.length,3);
  assert.equal(run({count:4,lockGap:150,lockStart:3}).solutions[0].end,512);
});
test('4500 fragmented layouts match all triples, including impossible requests',()=>{
  let cases=0,found=0,hits=0,valid=0,unique=0,continuous=0,fixed16=0;
  for(const {blocks,pairs,baseline} of ref.cases()){
    const r=run({blocks}),actual=r.solutions.sort(order).map(p=>[p.start,p.gap]);
    assert.deepEqual(actual,pairs);
    assert.equal(r.stats.tested,r.stats.valid+r.stats.blocked+r.stats.overflow);
    assert.equal(r.stats.valid,pairs.length);
    if(!pairs.length)assert.ok(r.near.blocked>0);
    cases++;found+=Number(pairs.length>0);hits+=Number(baseline);valid+=pairs.length;
    unique+=Number(pairs.length===1);
    continuous+=Number(pairs.some(([a,g])=>g===0));fixed16+=Number(pairs.some(([a,g])=>g===1));
  }
  assert.deepEqual([cases,found,hits,valid,unique,continuous],[4500,3754,1448,12770,998,0]);
  assert.equal(fixed16,25);
});
test('five segments fit 43 ways, a sixth cannot fit, and changing both locked controls is necessary',()=>{
  const q={count:5,oldStart:129,oldGap:1,blocks:[[1,48],[81,105],[145,148],[190,192],[226,233],[257,288],[360,415],[469,512]]};
  const r=run(q);assert.equal(r.stats.valid,43);assert.equal(r.stats.used,220);
  assert.deepEqual(r.solutions[0],{start:109,gap:6,changed:4,maxShift:20,totalShift:50,end:207});
  assert.deepEqual(run({...q,lockStart:129,lockGap:1}).unlock,{start:0,gap:0,both:43});
  assert.equal(run({...q,width:18}).solutions.length,5);
  const six=run({...q,count:6});assert.equal(six.stats.valid,0);assert.ok(six.near.blocked>0);
});
test('deterministic independent channel-by-channel search verifies feasible set and recommendation order',()=>{
  let seed=593;
  const rnd=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%n;};
  for(let i=0;i<120;i++){
    const blocks=Array.from({length:rnd(14)},()=>{const lo=rnd(512)+1;return [lo,Math.min(512,lo+rnd(38))];});
    const q=input({count:rnd(34)+1,width:rnd(7)>2?15:18,oldWidth:rnd(11)>6?15:18,blocks,oldStart:rnd(510)+1,oldGap:rnd(151),
      lockStart:i%6<2?rnd(510)+1:null,lockGap:i%5<2?rnd(151):null});
    const r=solve(q),expected=ref.general(q).sort(independentRank);
    assert.deepEqual(r.solutions,expected);
    if(r.near){
      const hit=new Set();
      for(const s of placement(q,r.near.start,r.near.gap))for(const b of s.conflicts)for(let n=b.lo;n<=b.hi;n++)hit.add(n);
      assert.equal(hit.size,r.near.blocked);assert.ok(hit.size);
    }
  }
});
test('a near miss is the in-bounds parameter pair with fewest occupied addresses',()=>{
  const q=input({count:6,lockStart:7,oldStart:89,oldGap:5,blocks:[[12,64],[15,17],[100,235],[299,333],[355,501]]});
  const r=solve(q);assert.ok(r.near);assert.equal(r.solutions.length,0);
  const occupied=new Set();
  for(const [lo,hi] of q.blocks)for(let n=lo;n<=hi;n++)occupied.add(n);
  const costs=[];
  for(let gap=0;gap<=150;gap++){
    let hit=0,after;
    for(let i=0;i<6;i++){
      after=7+i*(15+gap)+15;
      for(let n=after-15;n<after;n++)hit+=Number(occupied.has(n));
    }
    if(after<=513)costs.push(hit);
  }
  assert.equal(r.near.blocked,Math.min(...costs));
});
test('invalid constraints reject, solving does not mutate input',()=>{
  for(const x of [{count:0},{count:35},{width:17},{oldWidth:'15'},{oldStart:511},{oldGap:151},{lockStart:0},
    {lockGap:undefined},{lockGap:0.5},{lockGap:-1},{lockStart:NaN},{blocks:[[7,6]]},{blocks:[[0,0]]},
    {blocks:[[1,513]]},{blocks:Array(201).fill([1,1])},{blocks:[[1,1,1]]}])assert.throws(()=>validate(input(x)));
  const q=input({blocks:[[12,13],[8,16]]}),before=JSON.stringify(q);solve(q);assert.equal(JSON.stringify(q),before);
});
