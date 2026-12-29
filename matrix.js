(function(root){
  'use strict';
  function create(box,info,changed){
    const buttons=[];
    let current=1,records=[],side='next',rows=[],reservations=[];
    function words(cell,short=false){
      const n=cell[side];
      const parts=[];
      if(n!==null){
        const r=rows[n];
        parts.push('ID '+n+' · 第 '+(cell.address-r.lo+1)+' 通道 · '+r.lo+'–'+r.hi);
      }
      if(cell.held.length){
        const labels=cell.held.map(i=>{
          const item=reservations[i];
          return '第 '+item.line+' 行'+(item.name?' '+item.name:'');
        });
        parts.push((n===null?'保留':'冲突')+' · '+(short&&labels.length>2?labels.length+' 处保留':labels.join('、')));
      }
      return parts.join('　')||'空闲';
    }
    function select(address,focus=false){
      if(!records.length)return;
      const prev=buttons[current-1],idx=address-1;
      prev.tabIndex=-1;prev.setAttribute('aria-pressed','false');
      current=address;
      const button=buttons[idx];button.tabIndex=0;button.setAttribute('aria-pressed','true');
      const label=document.createElement('b');label.textContent=String(address).padStart(3,'0');
      info.replaceChildren(label,document.createTextNode(words(records[idx])));
      if(focus)button.focus();
      changed(records[idx][side]);
    }
    for(let i=1;i<=512;i++){
      if((i-1)%16===0){
        const axis=document.createElement('span');axis.className=(i-1)%32?'axis mid':'axis';
        axis.textContent=i;axis.setAttribute('aria-hidden','true');box.append(axis);
      }
      const btn=document.createElement('button');btn.type='button';btn.tabIndex=-1;
      btn.className='cell';btn.dataset.address=i;
      btn.addEventListener('click',()=>select(i));
      btn.addEventListener('keydown',e=>{
        const cols=matchMedia('(max-width:700px)').matches?16:32;
        const key={ArrowRight:i+1,ArrowLeft:i-1,ArrowDown:i+cols,ArrowUp:i-cols,Home:1,End:512}[e.key];
        if(typeof key!=='number')return;
        e.preventDefault();
        select(Math.max(1,Math.min(512,key)),true);
      });
      box.append(btn);buttons.push(btn);
    }
    function display(model,data,spans,key,initial){
      records=data;rows=spans;side=key;reservations=model.reservations;
      for(const cell of records){
        const btn=buttons[cell.address-1],n=cell[side],busy=cell.held.length;
        btn.className='cell '+(n!==null?(busy?'clash':'used'):'')+
          (busy&&n===null?' held':'')+(busy>1?' double':'')+
          (n!==null&&rows[n].lo===cell.address?' lead':'');
        btn.title=cell.address+' · '+words(cell,true);
        btn.setAttribute('aria-label',btn.title);
      }
      select(initial??current);
    }
    function clear(){
      records=[];rows=[];reservations=[];info.replaceChildren();
      for(const btn of buttons){btn.removeAttribute('aria-label');btn.title='';btn.className='cell';}
    }
    return {display,select,clear};
  }
  root.StageMatrix={create};
})(globalThis);
