'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {browserTest}=require('../tools/browser.cjs');
const root=path.resolve(__dirname,'..'),temp=path.join(root,'.studio','gapstage-qa');
fs.mkdirSync(temp,{recursive:true});
const program=path.resolve(process.argv[2]||path.join(root,'releases','gapstage-1.0.0.html'));
const original=fs.readFileSync(program),copy=path.join(temp,'index.html');
fs.writeFileSync(copy,original);
browserTest(copy,async page=>{
  const q=s=>page.locator(s),text=s=>q(s).innerText(),click=s=>q(s).click(),key=s=>page.keyboard.press(s);
  const fill=(s,value)=>q(s).fill(String(value)),count=s=>q(s).count();
  const width=async(w,h=930)=>{
    await page.setViewportSize({width:w,height:h});
    const sizes=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
      ...Array.from(document.querySelectorAll('dialog[open],section'),d=>d.scrollWidth-d.clientWidth)]);
    a.ok(sizes.every(n=>n<=1),'overflow '+w+' '+sizes);
  };
  const screenshot=name=>page.screenshot({path:path.join(temp,name+'.png'),fullPage:true});
  async function download(id){
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:6000}),click(id)]);
    a.equal(await d.failure(),null);return fs.readFileSync(await d.path(),'utf8');
  }
  async function load(raw){
    await q('#inputFile').setInputFiles({name:'patch.json',mimeType:'application/json',buffer:Buffer.from(raw)});
    await q('#loading').waitFor({state:'hidden'});
  }
  async function print(name){
    const file=path.join(temp,name+'.pdf');
    await page.pdf({path:file,preferCSSPageSize:true,printBackground:true});
    return execFileSync('pdftotext',['-layout','-enc','UTF-8',file,'-'],{encoding:'utf8'}).replace(/\s/g,'');
  }
  a.equal(await count('.cell'),512);a.equal(await text('#total'),'43');
  a.deepEqual(await q('.numbers strong').allTextContents(),['109','6','21','207','4 / 5']);
  a.equal(await count('.cell.used'),75);a.equal(await count('.cell.held'),220);a.equal(await count('.cell.clash'),0);
  await width(1440);await screenshot('desk');
  const paper=await print('sample');
  a.match(paper,/109[–-]123/);a.match(paper,/侧幕/);a.match(paper,/保留区/);a.match(paper,/模拟布局/);
  await click('#before');a.equal(await count('.cell.clash'),6);
  await click('[data-address="145"]');a.match(await text('#inspect'),/门框/);
  await key('ArrowDown');a.equal(await text('#inspect b'),'177');
  await key('Home');a.equal(await text('#inspect b'),'001');await key('End');a.equal(await text('#inspect b'),'512');
  await key('ArrowRight');a.equal(await text('#inspect b'),'512');await click('#after');
  await click('[data-segment="2"]');a.equal(await text('#inspect b'),'151');
  await click('#next');a.equal(await q('#position').inputValue(),'2');await click('#prev');
  await fill('#position',43);await key('Enter');a.ok(await q('#next').isDisabled());
  await fill('#position',999);await key('Enter');a.equal(await q('#position').inputValue(),'43');
  a.match(await text('#notice'),/未变/);
  const last=await download('#save');a.ok(await q('#ack').isVisible());await click('#ack');
  a.ok(!await q('#unsaved').isVisible());const csv=await download('#csv');
  a.equal(csv.trim().split('\r\n').length,6);a.match(csv,/模拟试排/);
  await click('#reset');a.equal(await q('#position').inputValue(),'1');await load(last);
  a.equal(await q('#position').inputValue(),'43');a.equal(await download('#csv'),csv);
  const bad=JSON.parse(last);bad.chosen=[1,1];await load(JSON.stringify(bad));
  a.match(await text('#notice'),/未替换/);a.equal(await q('#position').inputValue(),'43');
  await click('#reset');await click('#lock');a.ok(await q('#csv').isDisabled());
  await click('#apply');a.match(await text('#status'),/没有可行/);a.ok(await q('#print').isDisabled());
  a.deepEqual(await q('#relax button').allTextContents(),['放开起址 · 0 种','放开间隔 · 0 种','放开两项 · 43 种']);
  a.equal(JSON.parse(await download('#save')).chosen,null);await click('#relax button:last-child');
  a.equal(await text('#total'),'43');await q('#width').selectOption('18');await click('#apply');a.equal(await text('#total'),'5');
  a.match(await text('#extra'),/模式改变/);
  await q('#width').selectOption('15');await fill('#count',6);await click('#apply');
  a.ok(await q('#csv').isDisabled());a.match(await text('#extra'),/不可采用/);await screenshot('blocked');
  a.match(await text('[data-segment="5"]'),/行 6 · 287–288/);
  const blocked=await print('no-solution');a.match(blocked,/未生成地址清单/);a.doesNotMatch(blocked,/287–301/);
  await click('#reset');a.ok(await q('#confirm').isVisible());await key('Escape');
  a.equal(await q('#count').inputValue(),'6');
  await fill('#count',1);await fill('#lockStart',498);await click('#empty');await key('Control+Enter');
  a.equal(await text('#end'),'512');a.equal(await count('.cell.used'),15);
  await fill('#lockStart',499);await click('#apply');a.ok(await q('#after').isDisabled());
  a.match(await text('#extra'),/513/);a.ok(await q('#csv').isDisabled());
  await fill('#reserved','510-514 场灯');await click('#apply');a.match(await text('#error'),/第 1 行/);
  a.ok(await q('#save').isDisabled());a.ok(!await q('#mainwork').isVisible());
  await fill('#lockStart',2);await fill('#reserved','1 ～ 512');await click('#apply');
  a.ok(await q('#csv').isDisabled());a.match(await text('#extra'),/不可采用/);
  await fill('#reserved','1 .. 512');await click('#apply');a.match(await text('#error'),/第 1 行/);
  await click('#empty');await key('Escape');a.equal(await q('#reserved').inputValue(),'1 .. 512');
  await click('#empty');await click('#proceed');a.equal(await q('#reserved').inputValue(),'');
  await fill('#lockStart','');await fill('#reserved','1-34 预备<img src=x>\n22-44 侧灯');
  await click('#apply');a.equal(await count('.cell.double'),13);await click('[data-address="22"]');
  a.match(await text('#inspect'),/<img/);a.equal(await count('img'),0);
  await click('#reset');await click('#proceed');await width(930);await width(700);await width(390);await width(320);
  await page.evaluate(()=>{
    const read=File.prototype.arrayBuffer;
    File.prototype.arrayBuffer=function(){
      File.prototype.arrayBuffer=read;
      return new Promise(resolve=>{window.later=()=>resolve(read.call(this));});
    };
  });
  await q('#inputFile').setInputFiles({name:'late.json',mimeType:'application/json',buffer:Buffer.from(last)});
  await q('#loading').waitFor({state:'visible'});await key('Escape');await q('#loading').waitFor({state:'hidden'});
  await page.evaluate(()=>window.later());await page.waitForTimeout(90);
  a.equal(await q('#position').inputValue(),'1');
  await click('#help');await width(320);await key('Escape');
  await width(390,840);await page.reload();a.ok(!await q('#reserved').isVisible());await screenshot('mobile');
  await click('[data-address="1"]');await key('ArrowDown');a.equal(await text('#inspect b'),'017');
  await click('#controls summary');await fill('#count',34);await click('#empty');await click('#apply');
  a.equal(await count('#segments button'),34);a.equal(await text('#total'),'3');await width(320);
  const big=await print('max');a.match(big,/34段/);a.match(big,/498[–-]512/);
  await width(1400);await click('#reset');await click('#proceed');await click('#controls summary');
  await fill('#reserved',Array.from({length:200},(_,i)=>'1-3 保留'+i).join('\n'));await click('#apply');
  await click('[data-address="1"]');a.match(await text('#inspect'),/保留199/);a.equal(await count('.cell.double'),3);
  await width(320);await width(1440);
  if(!await q('#reserved').isVisible())await click('#controls summary');
  await fill('#count',1);await fill('#reserved',Array.from({length:200},(_,i)=>'129-143 保留'+i).join('\n'));await click('#apply');
  a.equal(await text('#total'),'469');
  const crowded=await print('crowded');
  a.match(crowded,/行200129[–-]143保留199原冲突ID0·129[–-]143/);
  a.ok(original.equals(fs.readFileSync(copy)));a.ok(original.equals(fs.readFileSync(program)));
  console.log('PASS gapstage 512 addresses, controls, reload, CSV, print, impossible and narrow layouts');
}).catch(e=>{console.error(e);process.exitCode=1;});
