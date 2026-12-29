(function(root){
  'use strict';
  const LIMIT=512;
  function check(ok,message){if(!ok)throw Error(message);}
  const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  function validate(input){
    check(input&&typeof input==='object','请输入配接参数');
    const {count,width,oldWidth,oldStart,oldGap,lockStart,lockGap,blocks}=input;
    check(integer(count,1,34),'段数应在 1 到 34 之间');
    check([15,18].includes(width)&&[15,18].includes(oldWidth),'每段仅支持 15 或 18 个通道');
    check(integer(oldStart,1,510)&&(lockStart===null||integer(lockStart,1,510)),'起址应在 1 到 510 之间');
    check(integer(oldGap,0,150)&&(lockGap===null||integer(lockGap,0,150)),'间隔应在 0 到 150 之间');
    check(Array.isArray(blocks)&&blocks.length<=200,'最多 200 个保留区');
    for(const r of blocks)check(Array.isArray(r)&&r.length===2&&integer(r[0],1,LIMIT)&&integer(r[1],r[0],LIMIT),
      '保留区需按小到大填写，地址 1 到 512');
  }
  function placement(q,start,gap,width=q.width){
    const spans=[];
    for(let i=0;i<q.count;i++){
      const lo=start+i*(width+gap),hi=lo+width-1;
      const old=q.oldStart+i*(q.oldWidth+q.oldGap);
      const conflicts=[];
      for(const [n,[a,b]] of q.blocks.entries()){
        if(lo<=b&&hi>=a)conflicts.push({n,lo:Math.max(a,lo),hi:Math.min(b,hi)});
      }
      spans.push({i,lo,hi,old,shift:lo-old,out:Math.max(0,hi-Math.max(lo-1,LIMIT)),conflicts});
    }
    return spans;
  }
  function capacity(start,width,gap){
    // Inclusive end address. There is no trailing spacer after the last span.
    return Math.floor((LIMIT+1-start+gap)/(width+gap));
  }
  function prepare(q){
    const prefix=new Uint16Array(LIMIT+1);
    for(const [a,b] of q.blocks)prefix.fill(1,a,b+1);
    for(let i=1;i<=LIMIT;i++)prefix[i]+=prefix[i-1];
    const cost=new Uint16Array(LIMIT+1),starts=[];
    for(let a=1;a<=LIMIT-q.width+1;a++){
      cost[a]=prefix[a+q.width-1]-prefix[a-1];
      if(!cost[a])starts.push(a);
    }
    return {cost,starts,used:prefix[LIMIT]};
  }
  function describe(q,start,gap){
    const stride=q.width+gap,delta=stride-q.oldWidth-q.oldGap;
    let changed=0,maxShift=0,totalShift=0;
    for(let i=0;i<q.count;i++){
      const d=Math.abs(start-q.oldStart+i*delta);
      if(d)changed++;
      maxShift=Math.max(maxShift,d);totalShift+=d;
    }
    return {start,gap,changed,maxShift,totalShift,end:start+(q.count-1)*stride+q.width-1};
  }
  function compare(a,b){
    return a.changed-b.changed||a.maxShift-b.maxShift||a.totalShift-b.totalShift||
      a.end-b.end||a.gap-b.gap||a.start-b.start;
  }
  function search(q,context,full){
    const {count,width,lockStart,lockGap}=q,{cost,starts}=context;
    const fixed=lockGap??(count===1?q.oldGap:null);
    const first=fixed??0,last=fixed??150;
    const from=lockStart??1,to=lockStart??510;
    const tested=(last-first+1)*(to-from+1);
    const openings=lockStart===null?starts:(cost[lockStart]===0?[lockStart]:[]);
    const solutions=[];
    let within=0,valid=0;
    for(let gap=first;gap<=last;gap++){
      const step=width+gap,limit=Math.min(to,LIMIT+1-width-(count-1)*step);
      if(limit<from)break;
      within+=limit-from+1;
      candidates:for(const a of openings){
        if(a>limit)break;
        for(let i=1;i<count;i++)if(cost[a+i*step])continue candidates;
        valid++;
        if(full)solutions.push(describe(q,a,gap));
      }
    }
    if(!full)return valid;
    solutions.sort(compare);
    let near=null;
    // Only explain an impossible request. The witness always violates at least one constraint.
    if(!valid&&within){
      let minimum=Infinity;
      for(let gap=first;gap<=last;gap++){
        const step=width+gap,limit=Math.min(to,LIMIT+1-width-(count-1)*step);
        if(limit<from)break;
        for(let a=from;a<=limit;a++){
          let blocked=0;
          for(let i=0;i<count&&blocked<=minimum;i++)blocked+=cost[a+i*step];
          if(blocked>minimum)continue;
          const plan=describe(q,a,gap);
          if(blocked<minimum||compare(plan,near)<0){
            near={...plan,blocked};minimum=blocked;
          }
        }
      }
    }
    return {solutions,near,stats:{tested,overflow:tested-within,blocked:within-valid,valid,used:context.used}};
  }
  function solve(q){
    validate(q);
    const context=prepare(q),result=search(q,context,true);
    const unlock={};
    if(!result.solutions.length){
      if(q.lockStart!==null)unlock.start=search({...q,lockStart:null},context,false);
      if(q.lockGap!==null)unlock.gap=search({...q,lockGap:null},context,false);
      if(q.lockStart!==null&&q.lockGap!==null)unlock.both=search({...q,lockStart:null,lockGap:null},context,false);
    }
    const old=placement(q,q.oldStart,q.oldGap,q.oldWidth);
    const shortestEnd=(q.lockStart??1)+(q.count-1)*(q.width+(q.lockGap??0))+q.width-1;
    return {...result,old,unlock,shortestEnd};
  }
  const api={solve,placement,validate,capacity};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.GapStage=api;
})(globalThis);
