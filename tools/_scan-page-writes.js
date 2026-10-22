const fs=require('fs'),path=require('path');
const dir='frontend/assets/js/pages';
for(const f of fs.readdirSync(dir).filter(x=>x.endsWith('.js'))){
  const lines=fs.readFileSync(path.join(dir,f),'utf8').split(/\r?\n/);
  let depth=0,fn=null,fnStart=0,awaits=[];
  const events=[];
  for(let i=0;i<lines.length;i++){
    const L=lines[i];
    const m=L.match(/Pages\.([A-Za-z_$][\w$]*)\s*=\s*(async\s+)?function/);
    if(m && depth===0){ fn=m[1]; fnStart=i; awaits=[]; }
    if(fn && /\bawait\b/.test(L)) awaits.push(i+1);
    if(fn && /getElementById\('page'\)/.test(L) && !/const page\s*=/.test(L)){
      events.push({fn,fnStart:fnStart+1,line:i+1,awaits:[...awaits],txt:L.trim().slice(0,90)});
    }
    for(const ch of L){ if(ch==='{') depth++; else if(ch==='}') { depth--; if(depth<=0 && fn){ fn=null; } } }
  }
  if(events.length){
    console.log('=== '+f);
    for(const e of events) console.log('  '+e.fn+' (start '+e.fnStart+') line '+e.line+' awaits-before='+(e.awaits.length?e.awaits.slice(-3).join(','):'-')+' | '+e.txt);
  }
}
