'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const H=require('../sheet.js');
const model=(fields={})=>H.read({...H.sample,...fields});
test('input block notation preserves physical lines and overlapping ranges',()=>{
  const m=model({reserved:'\uFEFF1 – 12 布景\r\n\r\n6-20 看台\n512\t备份\n423'});
  a.deepEqual(m.q.blocks,[[1,12],[6,20],[512,512],[423,423]]);
  a.deepEqual(m.reservations.map(r=>r.line),[1,3,4,5]);
  a.equal(m.reservations[2].name,'备份');a.equal(m.result.stats.used,22);
  const cells=H.groups(m,m.result.solutions[0]);
  a.deepEqual(cells[5].held,[0,1]);a.deepEqual(cells[511].held,[2]);
  a.equal(cells[128].old,0);a.equal(cells[128].next,0);
});
test('malformed range, extra columns and unconfirmed address do not turn into a valid shorter span',()=>{
  for(const bad of ['0','513','1-515','12-10','22 -','1-2-3','1--2','4 -x','34 82','34,82','1-8 9-10','8\u200b','0x10',
    '20 a\tb','21 '+('X'.repeat(49)),'1\n'.repeat(201),'\n'.repeat(500),' '.repeat(20001)]){
    a.throws(()=>model({reserved:bad}),'accepted '+bad.slice(0,16));
  }
  for(const fields of [{lockGap:' '},{lockStart:'1.5'},{oldGap:'1e2'},{count:'-3'},{oldStart:''},{count:5},{width:'015'},{x:1}])a.throws(()=>model(fields));
  a.equal(model({lockGap:'000'}).q.lockGap,0);
});
test('handoff round-trip retains the exact picked plan even away from first place',()=>{
  const m=model();
  for(const index of [0,1,42]){
    const receipt=H.save(m,index),again=H.open(receipt);
    a.equal(again.index,index);a.equal(H.save(again.m,index),receipt);
    a.deepEqual(again.m.result.solutions,m.result.solutions);
  }
  a.throws(()=>H.save(m,43));a.throws(()=>H.save(m,1.2));
  const doc=JSON.parse(H.save(m));
  for(const diff of [{chosen:[1,1]},{chosen:null},{chosen:[109,'6']},{format:'gapstage-2'},{results:{}}]){
    a.throws(()=>H.open(JSON.stringify({...doc,...diff})));
  }
  a.throws(()=>H.open('{"input":'));a.throws(()=>H.open(' '.repeat(131073)),/128 KiB/);
});
test('impossible witness cannot become a plan on disk or in the table',()=>{
  const m=model({count:'6'});a.ok(m.result.near);a.equal(H.open(H.save(m)).m.result.stats.valid,0);
  a.throws(()=>H.csv(m),/无可行/);
  const doc=JSON.parse(H.save(m));doc.chosen=[m.result.near.start,m.result.near.gap];
  a.throws(()=>H.open(JSON.stringify(doc)),/无解/);
});
test('address table retains zeros and signed deltas, excludes user-provided text',()=>{
  const m=model();const out=H.csv(m);a.equal(out.charCodeAt(0),0xfeff);
  const rows=out.slice(1,-2).split('\r\n').map(r=>r.slice(1,-1).split('","'));
  a.equal(rows.length,6);a.ok(rows.every(r=>r.length===15));
  a.deepEqual(rows[1].slice(0,6),['模拟试排','1–512','0','15','129','143']);
  a.deepEqual(rows[1].slice(8,13),['109','123','-20','6','21']);
  a.equal(rows[5][10],'0');a.equal(rows[5][9],'207');
  const other=model({reserved:'234-280 标签=TEST()'});
  a.doesNotMatch(H.csv(other),/TEST|模拟/);a.match(H.save(other),/TEST/);
});
test('Unicode ranges keep both endpoints and ambiguous continuations reject',()=>{
  for(const reserved of ['1 ～ 512','1 － 512','1 − 512','1 ‐ 512','１～５１２','1 到512','1 to 512','1\u3000-\u00a0 512','1 〜 512','1 ─ 512']){
    const m=model({reserved,count:'1',oldStart:'2',lockStart:'2'});
    a.equal(m.result.stats.valid,0,reserved);a.equal(m.result.stats.used,512);a.throws(()=>H.csv(m));
  }
  for(const reserved of ['1 .. 512','1 ２-５１２','1-20 ；21-512','1-20 、21-512','1-20 \u3000 21-512','1 ： 512',
    '1-20 左灯 21-512','1 thru 512','1 and 512','1-20 到 512']){
    a.throws(()=>model({reserved}),reserved);
  }
  a.equal(model({reserved:'１ 到 ３　到场灯Ａ'}).reservations[0].name,'到场灯Ａ');
});
test('format and blank lines do not remove the built-in reservation example label',()=>{
  const m=model({count:'4',reserved:H.sample.reserved.split('\n').reverse().join(' \n\n').replaceAll('-','–')});
  a.ok(m.demo);a.match(H.csv(m),/模拟试排/);
});
test('all 512 cells have valid reservation and segment owners for each feasible layout',()=>{
  const m=model();
  for(const plan of m.result.solutions){
    const cells=H.groups(m,plan);
    a.equal(cells.length,512);a.equal(cells.filter(c=>c.held.length).length,220);
    a.equal(cells.filter(c=>c.next!==null).length,75);
    a.ok(cells.every(c=>!c.held.length||c.next===null));
    for(let i=0;i<5;i++)a.equal(cells.find(c=>c.next===i).address,plan.start+i*(15+plan.gap));
  }
});
