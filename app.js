(function(){
  'use strict';
  const S=GapStage,H=StageSheet,$=id=>document.getElementById(id),on=(id,f)=>$(id).addEventListener('click',f);
  const put=(id,value)=>{$(id).textContent=value;};
  const el=(tag,text,cls='')=>{
    const x=document.createElement(tag);x.textContent=text;x.className=cls;return x;
  };
  const range=(lo,hi)=>lo===hi?String(lo):lo+'–'+hi;
  const signed=n=>n>0?'+'+n:String(n);
  let m=null,index=0,side='next',dirty=false,ticket=0,pending=null,receipt=null;
  const matrix=StageMatrix.create($('matrix'),$('inspect'),n=>{
    for(const row of $('segments').querySelectorAll('button'))row.classList.toggle('active',n===Number(row.dataset.segment));
  });
  function message(text,bad=false){
    $('notice').hidden=!text;$('notice').classList.toggle('bad',bad);put('notice',text);
  }
  function mark(changed){
    dirty=changed;$('unsaved').hidden=!dirty;
  }
  const value=()=>Object.fromEntries(H.keys.map(k=>[k,$(k).value]));
  const chosen=()=>m?.result.solutions[index]||null;
  function controls(){
    $('save').disabled=!m;$('print').disabled=!chosen();$('csv').disabled=!chosen();
    $('mainwork').hidden=!m;$('demo').hidden=!m?.demo;
    document.body.classList.toggle('noPlan',!chosen());
  }
  function explain(){
    const {q,result,reservations}=m,{stats}=result;
    const locks='指定起址 '+(q.lockStart??'自动')+'，指定间隔 '+(q.lockGap??'自动');
    const text='原配置 '+q.count+' 段，每段 '+q.oldWidth+' 通道，起址 '+q.oldStart+'，间隔 '+q.oldGap+
      '。目标每段 '+q.width+' 通道。'+locks+'。搜索 '+stats.tested+' 组参数，其中越界 '+stats.overflow+' 组，范围内有冲突 '+
      stats.blocked+' 组，可行 '+stats.valid+' 组。优先改址最少，再比较最大位移和总位移。';
    put('countNote',text);
    $('sources').replaceChildren(el('b','保留区 · 共 '+stats.used+' 个地址'));
    for(const [n,r] of reservations.entries()){
      const hits=result.old.flatMap(s=>s.conflicts.filter(c=>c.n===n).map(c=>'ID '+s.i+' · '+range(c.lo,c.hi)));
      $('sources').append(el('p','行 '+r.line+'　'+range(r.lo,r.hi)+'　'+r.name+(hits.length?'　原冲突 '+hits.join('、'):'')));
    }
  }
  function list(after){
    const head=el('div','','segment head');
    const inspectConflict=!chosen()&&after.length&&side==='next';
    for(const title of ['ID','原地址',chosen()?'试排地址':after.length?'冲突示例':'无排法','偏移',inspectConflict?'示例冲突':'原配置问题'])head.append(el('span',title));
    $('segments').replaceChildren(head);
    for(const old of m.result.old){
      const target=after[old.i],row=el('button','','segment');
      row.dataset.segment=old.i;
      const checked=inspectConflict?target:old;
      const risks=checked.conflicts.map(c=>'行 '+m.reservations[c.n].line+' · '+range(c.lo,c.hi));
      if(checked.out)risks.unshift('越界 '+checked.out+' 址');
      if(risks.length>4)risks.splice(3,risks.length-3,'等 '+risks.length+' 项，请按地址查原行');
      row.append(el('span',old.i),el('span',range(old.lo,old.hi)),el('span',target?range(target.lo,target.hi):'—',
        target?.conflicts.length?'bad':'correct'),el('span',target?signed(target.shift):'—'),
        el('span',risks.length?risks.join(' / '):'无',risks.length?'bad':''));
      row.addEventListener('click',()=>{
        const item=side==='next'?target:old;
        if(item&&item.lo<=512)matrix.select(item.lo,true);
        else message('该段起址超出 512，无法定位到图中。',true);
      });
      $('segments').append(row);
    }
  }
  function visualize(address){
    const p=chosen()||m.result.near;
    const next=p?S.placement(m.q,p.start,p.gap):[];
    if(!p)side='old';
    const spans=side==='next'?next:m.result.old;
    $('after').disabled=!p;put('after',chosen()?'试排':'冲突示例');
    $('before').setAttribute('aria-pressed',String(side==='old'));
    $('after').setAttribute('aria-pressed',String(side==='next'));
    const focus=spans.find(s=>s.conflicts.length)?.conflicts[0].lo??spans[0]?.lo??1;
    const cells=H.groups(m,p),dups=cells.filter(c=>c.held.length>1).length;
    const overlaps=cells.filter(c=>c[side]!==null&&c.held.length).length;
    const out=spans.reduce((n,s)=>n+s.out,0);
    put('addressCount','保留 '+m.result.stats.used+' · 冲突 '+overlaps+' · 越界 '+out+(dups?' · 重复保留 '+dups:''));
    list(next);
    matrix.display(m,cells,spans,side,Math.min(512,address??focus));
  }
  function relax(){
    $('relax').replaceChildren();
    for(const [k,n] of Object.entries(m.result.unlock)){
      const label={start:'起址',gap:'间隔',both:'两项'}[k];
      const btn=el('button','放开'+label+' · '+n+' 种');
      btn.addEventListener('click',()=>{
        if(k!=='gap')$('lockStart').value='';
        if(k!=='start')$('lockGap').value='';
        calculate();
      });
      $('relax').append(btn);
    }
  }
  function render(){
    const {result,q}=m,{solutions,near,shortestEnd}=result,p=chosen();
    const plan=p||near;
    controls();$('paging').hidden=!p;
    $('result').classList.toggle('impossible',!p);
    $('position').value=p?String(index+1):'';
    put('total',solutions.length);
    $('prev').disabled=!index;$('next').disabled=index+1>=solutions.length;
    put('stat','每段 '+q.width+' 通道 · '+q.count+' 段');
    put('status',p?(index?'可行排法':'推荐排法'):'没有可行排法');
    for(const [key,v] of Object.entries({start:plan?.start,gap:plan?.gap,step:plan?q.width+plan.gap:null,
      end:plan?.end,moves:plan?plan.changed+' / '+q.count:null}))put(key,v??'—');
    const alerts=result.old.filter(s=>s.out||s.conflicts.length).length;
    let more=p?'最大位移 '+p.maxShift+'，总位移 '+p.totalShift+'。原配置有 '+alerts+' 段冲突或越界。':
      near?'冲突示例，不可采用。所有未越界排法都至少占用 '+near.blocked+' 个保留地址。':
        '最靠前的末段也会到 '+shortestEnd+'，超出 '+(shortestEnd-512)+' 个地址。请减少段数或调整指定值。';
    if(q.oldWidth!==q.width)more+=' 模式改变，需核实全部段的通道定义。';
    if(q.count===1)more+=' 单段按一种间隔计数。';
    if(near){
      const issues=S.placement(q,near.start,near.gap).flatMap(s=>s.conflicts.map(c=>
        'ID '+s.i+' 与行 '+m.reservations[c.n].line+' 重叠 '+range(c.lo,c.hi)));
      more+=' '+issues.slice(0,4).join('，')+(issues.length>4?' 等 '+issues.length+' 处。':'。');
    }
    put('extra',more);put('detailTitle',p?'逐段核对':near?'冲突示例 · 不可采用':'原配置核对');
    relax();explain();visualize();
  }
  function forgetReceipt(){
    receipt=null;$('ack').hidden=true;
  }
  function invalidate(){
    message('');forgetReceipt();mark(true);
    $('error').hidden=true;put('error','');
    if(m){
      m=null;matrix.clear();
      for(const id of ['segments','inspect','sources','countNote','relax','extra','addressCount'])put(id,'');
      controls();
    }
    $('reminder').hidden=false;
  }
  function install(next,pick,changed){
    m=next;index=pick;side='next';forgetReceipt();
    for(const k of H.keys)$(k).value=m.fields[k];
    $('reminder').hidden=true;$('error').hidden=true;put('error','');message('');
    mark(changed);render();
    if(matchMedia('(max-width:925px)').matches)$('controls').open=false;
  }
  function calculate(){
    try{
      const fresh=H.read(value());
      install(fresh,0,true);
      if(!$('controls').open)$('result').scrollIntoView({block:'start'});
    }catch(err){
      invalidate();$('controls').open=true;
      $('error').hidden=false;put('error',err.message);$('error').scrollIntoView({block:'nearest'});
    }
  }
  function pick(n){
    if(!m||!Number.isInteger(n)||n<0||n>=m.result.solutions.length){
      $('position').value=String(index+1);message('请输入范围内的排法序号。当前选定排法未变。',true);return;
    }
    if(n!==index){index=n;mark(true);forgetReceipt();}
    message('');side='next';render();
  }
  on('apply',calculate);on('next',()=>pick(index+1));on('prev',()=>pick(index-1));
  $('position').addEventListener('change',()=>pick(/^\d{1,5}$/.test($('position').value)?Number($('position').value)-1:-1));
  $('position').addEventListener('keydown',e=>{if(e.key==='Enter')$('position').blur();});
  for(const k of H.keys)$(k).addEventListener('input',invalidate);
  on('lock',()=>{$('lockStart').value=$('oldStart').value;$('lockGap').value=$('oldGap').value;invalidate();});
  on('empty',()=>{
    const clear=()=>{$('reserved').value='';invalidate();$('reserved').focus();};
    if(!$('reserved').value||$('reserved').value===H.sample.reserved)return clear();
    replace(clear,true);
  });
  $('controls').addEventListener('keydown',e=>{
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();calculate();}
  });
  on('before',()=>{side='old';visualize();});on('after',()=>{side='next';visualize();});
  on('help',()=>$('guide').showModal());
  function dismiss(d){
    if(d.id==='loading')++ticket;
    if(d.id==='confirm')pending=null;
    d.close();
  }
  for(const btn of document.querySelectorAll('[data-close]'))btn.addEventListener('click',()=>dismiss(btn.closest('dialog')));
  for(const d of document.querySelectorAll('dialog'))d.addEventListener('cancel',e=>{e.preventDefault();dismiss(d);});
  function replace(f,clear=false){
    if(!dirty&&!clear){f();return;}
    put('confirmTitle',clear?'清空保留地址？':'替换本次试排？');
    put('confirmText',clear?'清空后无法撤回。请先保留自定义地址原稿。':'尚未保存的输入和选定排法会丢失。取消后可先重算并保存。');
    put('proceed',clear?'确认清空':'继续替换');
    pending=f;$('confirm').showModal();
  }
  on('proceed',()=>{const f=pending;dismiss($('confirm'));if(f)f();});
  on('reset',()=>replace(()=>install(H.read(H.sample),0,false)));
  on('restore',()=>replace(()=>$('inputFile').click()));
  $('inputFile').addEventListener('change',async()=>{
    const file=$('inputFile').files[0];$('inputFile').value='';
    if(!file)return;
    const id=++ticket;$('loading').showModal();
    try{
      if(file.size>131072)throw Error('试排文件超过 128 KiB');
      const bytes=await file.arrayBuffer();
      if(id!==ticket||!$('loading').open)return;
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      const state=H.open(raw);
      install(state.m,state.index,false);message('已打开试排文件，按原输入重算。');
    }catch(err){if(id===ticket)message('未替换当前试排。'+err.message,true);}
    finally{if(id===ticket)$('loading').close();}
  });
  function download(json){
    if(!m)return;
    try{
      const body=json?H.save(m,index):H.csv(m,index);
      const link=el('a','');
      const blob=new Blob([body],{type:json?'application/json':'text/csv;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      link.href=url;link.download='留址-'+(m.demo?'模拟-':'')+(json?'试排.json':'分段表.csv');
      try{document.body.append(link);link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
      message('已发起下载，请检查文件已保存。');
      if(json){receipt=H.save(m,index);$('ack').hidden=!dirty;}
    }catch(err){message(err.message,true);}
  }
  on('save',()=>download(true));on('csv',()=>download(false));
  on('ack',()=>{
    if(m&&receipt===H.save(m,index)){mark(false);message('已确认保存试排文件。');}
    forgetReceipt();
  });
  let expanded=false;
  window.addEventListener('beforeprint',()=>{expanded=$('why').open;$('why').open=true;});
  window.addEventListener('afterprint',()=>{$('why').open=expanded;});
  on('print',()=>{if(chosen())window.print();});
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
  install(H.read(H.sample),0,false);
})();
