(function(root){
  'use strict';
  const S=typeof module==='object'&&module.exports?require('./solve.js'):root.GapStage;
  const sample=Object.freeze({
    count:'5',oldStart:'129',oldGap:'1',oldWidth:'15',width:'15',lockStart:'',lockGap:'',
    reserved:'1-48 前区面光\n81-105 舞台左侧\n145-148 门框\n190-192 场灯\n226-233 脚灯\n257-288 舞台右侧\n360-415 侧幕\n469-512 备用'
  });
  const keys=Object.keys(sample);
  const exact=(o,fields)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&
    Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k));
  function need(ok,problem){if(!ok)throw Error(problem);}
  function number(s,key,nullable=false){
    if(nullable&&s==='')return null;
    need(typeof s==='string'&&/^\d{1,3}$/.test(s),key+'请填写 1 到 3 位整数');
    return Number(s);
  }
  function parse(text){
    need(typeof text==='string'&&text.length<=20000,'保留区文本最多 20,000 个字符单位');
    const rows=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
    need(rows.length<=500,'保留区文本最多 500 行');
    const list=[];
    for(const [ix,raw] of rows.entries()){
      const line=ix+1;
      need(!/[\p{Cs}\p{Cf}\p{Zl}\p{Zp}\u0000-\u0008\u000b-\u001f\u007f-\u009f\p{Default_Ignorable_Code_Point}\u2800]/u.test(raw),
        '第 '+line+' 行含隐藏或无效字符');
      const s=raw.trim();if(!s)continue;
      const m=/^([0-9０-９]{1,3})(?:[\t\p{Zs}]*(?:[-–—~至到～〜－−‐‑‒─]|to)[\t\p{Zs}]*([0-9０-９]{1,3}))?(?:[\t\p{Zs}]+(.+))?$/iu.exec(s);
      need(m,'第 '+line+' 行需为 1-16 名称，或单个地址加名称');
      const lo=Number(m[1].normalize('NFKC')),hi=Number((m[2]??m[1]).normalize('NFKC')),name=(m[3]||'').trim();
      need(lo>=1&&hi>=lo&&hi<=512,'第 '+line+' 行请按升序填写 1 到 512 以内的地址');
      need(!name||(/^\p{L}/u.test(name)&&!/^(?:至|到|to|thru|through|and|和|及|与|或)(?:\s|\p{N}|$)/iu.test(name)&&
        !/[\s,，;/；、]\s*\p{N}+\s*[-–—~至到～〜－−‐‑‒─]\s*\p{N}/u.test(name)),
        '第 '+line+' 行仅可填一个地址范围。名称需以汉字或字母开头，请检查分隔符');
      need(name.length<=48&&!name.includes('\t'),'第 '+line+' 行的名称最多 48 个字符单位，不能含制表符');
      list.push({lo,hi,name,line});
    }
    return list;
  }
  function read(fields){
    need(exact(fields,keys),'配接输入字段不完整或含未知内容');
    const reservations=parse(fields.reserved);
    const q={count:number(fields.count,'段数'),oldStart:number(fields.oldStart,'原起址'),
      oldGap:number(fields.oldGap,'原间隔'),oldWidth:number(fields.oldWidth,'原宽度'),
      width:number(fields.width,'拟用宽度'),lockStart:number(fields.lockStart,'指定起址',true),
      lockGap:number(fields.lockGap,'指定间隔',true),blocks:reservations.map(r=>[r.lo,r.hi])};
    need(['15','18'].includes(fields.width)&&['15','18'].includes(fields.oldWidth),'模式仅支持 15 或 18 通道');
    const result=S.solve(q);
    const signature=list=>JSON.stringify(list.map(({lo,hi,name})=>JSON.stringify([lo,hi,name])).sort());
    const demo=signature(reservations)===signature(parse(sample.reserved));
    return {fields:{...fields},reservations,q,result,demo};
  }
  function choice(m,index){
    need(Number.isInteger(index)&&index>=0&&index<Math.max(1,m.result.solutions.length),'请重新选择有效排法');
    return m.result.solutions[index]||null;
  }
  function save(m,index=0){
    const plan=choice(m,index);
    return JSON.stringify({format:'gapstage-1',input:m.fields,chosen:plan?[plan.start,plan.gap]:null},null,2);
  }
  function open(text){
    need(typeof text==='string'&&text.length<=131072&&new TextEncoder().encode(text).length<=131072,'试排文件超过 128 KiB');
    let doc;
    try{doc=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('请输入有效的 JSON 试排文件');}
    need(exact(doc,['format','input','chosen'])&&doc.format==='gapstage-1','不支持该文件版本或格式');
    const m=read(doc.input),pair=doc.chosen;
    if(!m.result.solutions.length){
      need(pair===null,'无解的试排文件不能指定排法');return {m,index:0};
    }
    need(Array.isArray(pair)&&pair.length===2,'缺少已选排法的参数');
    const index=m.result.solutions.findIndex(p=>p.start===pair[0]&&p.gap===pair[1]);
    need(index>=0,'原先选定的配接不符合本次输入');
    return {m,index};
  }
  const columns=['用途','域范围','段 ID','原模式宽度','原起址','原末址','原状态','目标模式宽度',
    '目标起址','目标末址','起址偏移','统一间隔','段间步长','本段通道数','核验范围'];
  function csv(m,index=0){
    const p=choice(m,index);
    need(p,'无可行排法，不能导出配接表');
    const {q}=m,rows=[columns];
    const spans=S.placement(q,p.start,p.gap);
    for(const seg of spans){
      need(!seg.out&&!seg.conflicts.length,'无法导出冲突或越界的排法');
      const old=m.result.old[seg.i];
      rows.push([m.demo?'模拟试排':'地址试排','1–512',seg.i,q.oldWidth,old.lo,old.hi,
        [old.out?'越界':'',old.conflicts.length?'与保留区冲突':''].filter(Boolean).join('、')||'无地址冲突',
        q.width,seg.lo,seg.hi,seg.shift,p.gap,p.gap+q.width,q.width,'仅地址计算，须核实设备模式与段数']);
    }
    // Only numeric parameters and fixed labels. No free-form reservation names are exported.
    return '\uFEFF'+rows.map(r=>r.map(v=>'"'+v+'"').join(',')).join('\r\n')+'\r\n';
  }
  function groups(m,p){
    const next=p?S.placement(m.q,p.start,p.gap):[];
    const cells=Array.from({length:512},(_,i)=>({address:i+1,old:null,next:null,held:[]}));
    for(const [k,spans] of [['old',m.result.old],['next',next]]){
      for(const span of spans)for(let n=span.lo;n<=Math.min(span.hi,512);n++)cells[n-1][k]=span.i;
    }
    for(const [index,{lo,hi}] of m.reservations.entries())
      for(let n=lo;n<=hi;n++)cells[n-1].held.push(index);
    return cells;
  }
  const api={read,open,save,csv,groups,sample,keys};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.StageSheet=api;
})(globalThis);
