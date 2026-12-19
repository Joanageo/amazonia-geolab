(()=>{
  const {labels, fragments} = window.jgcnTextos;
  const attrs = ['aria-label','title','alt','placeholder','data-info','content'];
  const controls = document.querySelectorAll('.jg-langs button');
  const originals = new WeakMap();
  const pattern = new RegExp('(?<!\\p{L})(?:'+fragments.filter(k=>k.length>3).sort((a,b)=>b.length-a.length)
    .map(k=>k.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&')).join('|')+')(?!\\p{L})','gu');
  let lang;
  function translate(value) {
    if(lang==='pt' || !value.trim()) return value;
    const i = lang==='en'?0:1;
    const key = value.trim().replace(/\s+/g,' ');
    if(Object.hasOwn(labels,key)) return value.replace(/\S[\s\S]*\S|\S/,()=>labels[key][i]);
    const numbers = s=>lang==='en'?s.replace(/(\d) de (?=\d)/g,'$1 of ').replace(/(\d) a (?=\d)/g,'$1 to ').replace(/\b\d{1,3}(?:\.\d{3})*(?:,\d+)?\b/g,n=>n.replace(/[.,]/g,c=>c==='.'?',':'.')):s;
    if(!fragments.length) return numbers(value);
    let out='', pos=0;
    for(const m of value.matchAll(pattern)){
      out+=numbers(value.slice(pos,m.index))+labels[m[0]][i];
      pos=m.index+m[0].length;
    }
    return out+numbers(value.slice(pos));
  }
  function update(node,key) {
    const value = key?node.getAttribute(key):node.data;
    if(!value) return;
    const memo = originals.get(node)||{};
    const source = memo[key]?.result===value?memo[key].source:value;
    const result = translate(source);
    memo[key]={source,result};
    originals.set(node,memo);
    if(result!==value) {
      if(key) node.setAttribute(key,result);
      else node.data=result;
    }
  }
  function visit(node) {
    if(node.nodeType===3) {
      if(!node.parentElement?.closest('script,style,output,.jg-langs,#listaTI option,#categoria option')) update(node,'');
    } else if(node.nodeType===1 && !node.matches('script,style,output,.jg-langs')){
      if(node.tagName==='OPTION' && !node.hasAttribute('value')) node.value=node.value;
      for(const attr of attrs) if(attr!=='content'||node.matches('meta[name=description]')) update(node,attr);
      for(const child of node.childNodes) visit(child);
    }
  }
  const observer=new MutationObserver(records=>{
    observer.disconnect();
    for(const r of records) {
      if(r.type==='attributes') update(r.target,r.attributeName);
      else if(r.type==='characterData') visit(r.target);
      else r.addedNodes.forEach(visit);
    }
    watch();
  });
  function watch(){
    if(lang!=='pt') observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:attrs});
  }
  function apply(code,clicked){
    observer.disconnect();
    lang=['en','es'].includes(code)?code:'pt';
    document.documentElement.lang=lang==='pt'?'pt-BR':lang;
    try{localStorage.setItem('jgcn-lang',lang)}catch{}
    if(clicked){
      const url=new URL(location.href);
      url.searchParams.set('lang',lang);
      try{history.replaceState(history.state,'',url)}catch{}
    }
    controls.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));
    visit(document.documentElement);
    const bar=document.querySelector('.bars button[aria-pressed=true]');
    if(bar && typeof mostrar==='function') mostrar(bar);
    watch();
  }
  controls.forEach(b=>b.addEventListener('click',()=>apply(b.dataset.lang,true)));
  let saved;
  try{saved=localStorage.getItem('jgcn-lang')}catch{}
  apply(new URLSearchParams(location.search).get('lang')||saved,false);
})();
