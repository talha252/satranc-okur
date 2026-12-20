// Review a frozen frame. Only the image seen here and its note leave the browser.
window.annotate = function (source, meta) {
  if (document.querySelector('.annotator')) return;
  const panel = document.createElement('section');
  panel.className = 'annotator';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Ekrana not ekle');
  panel.setAttribute('aria-modal', 'true');
  const icons = {
    pen:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
    rect:'M3 5h18v14H3z', arrow:'M4 20 20 4M8 4h12v12',
    undo:'M9 4 3 10l6 6M4 10h10a6 6 0 0 1 6 6v3',
    reset:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6',
    close:'M6 6l12 12M6 18 18 6', send:'M21 3 3 10l8 3 3 8zM11 13 21 3'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
  const tool = (name,label) => `<button class="icon" type="button" data-tool="${name}" aria-label="${label}" title="${label}">${icon(name)}</button>`;
  const colors = [['#ff655b','Mercan'],['#fcd64d','Sarı'],['#64eac3','Mint']];
  panel.innerHTML = `
    <style>
      .annotator .icon[aria-pressed=true]{color:var(--mint);background:#254338}
      .annotator .icon:disabled{cursor:default;opacity:.32}
      .annotator .tools{flex-wrap:wrap;gap:3px;flex-shrink:0}
      .annotator .swatch{margin-inline:4px;flex-shrink:0}
      .annotator .paint canvas{display:block;flex:none;border-radius:2px}
      .annotator .ann-title{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;display:block}
      .annotator .send{flex-shrink:0}
      .annotator .send textarea{resize:none}
      @media(max-width:360px){.annotator .tools{gap:1px}.annotator .tools .icon{padding:5px;min-width:32px}}
    </style>
    <div class="split"><div style="min-width:0"><h2>Ekrana not ekle</h2><small class="ann-title"></small></div>
      ${tool('close','İptal')}</div>
    <div class="paint"><canvas aria-label="Çizim alanı"></canvas></div>
    <div class="tools row" role="group" aria-label="Çizim araçları">
      ${tool('pen','Kalem')}${tool('rect','Dikdörtgen')}${tool('arrow','Ok')}
      ${colors.map(([c,label])=>`<button type="button" class="swatch" title="${label}" aria-label="${label}" style="background:${c}" data-color="${c}"></button>`).join('')}
      ${tool('undo','Geri al')}${tool('reset','Çizimleri temizle')}
    </div>
    <small class="notice">Notunu ve ekran görüntünü yönetici ve tüm editörler görür. Özel bilgileri kaldır.</small>
    <form class="send row"><textarea id="notetext" rows="2" maxlength="2000" aria-label="Notunuz" placeholder="Bir cümle yaz. Çizim isteğe bağlı." required></textarea>
      <button type="submit" id="sendnote" class="btn primary">${icon('send')} Gönder</button></form>`;
  const get = s => panel.querySelector(s);
  const note = get('#notetext'), send = get('#sendnote'), c = get('canvas');
  const restoreFocus = document.activeElement, previous = document.body.style.overflow;
  get('.ann-title').textContent = meta.title + (meta.frame ? ' · ' + Number(meta.frame).toFixed(1) + ' sn' : '');
  document.body.append(panel);
  document.body.style.overflow = 'hidden';
  const factor = Math.min(1, 1440/source.width, 1920/source.height);
  const W = c.width = Math.max(1,Math.floor(source.width*factor));
  const H = c.height = Math.max(1,Math.floor(source.height*factor));
  const paint = get('.paint'), ctx = c.getContext('2d', {alpha:false});
  const fit = new ResizeObserver(() => {
    const s = Math.min(paint.clientWidth/W,paint.clientHeight/H);
    c.style.width = W*s+'px'; c.style.height = H*s+'px';
  });
  fit.observe(paint);
  let mode='pen', color=colors[0][0], drag=null, busy=false;
  const marks=[];
  const controls = () => {
    for(const b of panel.querySelectorAll('[data-color]')) {
      b.classList.toggle('on', b.dataset.color===color);
      b.setAttribute('aria-pressed', b.dataset.color===color);
    }
    for(const b of panel.querySelectorAll('[data-tool]')) {
      const id=b.dataset.tool;
      if(['pen','rect','arrow'].includes(id)) b.setAttribute('aria-pressed',id===mode);
      b.disabled=busy || (!marks.length && ['undo','reset'].includes(id));
    }
    note.disabled=send.disabled=busy;
    send.innerHTML=busy?'Gönderiliyor…':icon('send')+' Gönder';
  };
  function draw(mark){
    const {type,color,points,width} = mark;
    const [x,y]=points[0], [u,v]=points[points.length-1];
    const dx=u-x, dy=v-y, a=Math.atan2(dy,dx);
    ctx.beginPath();ctx.moveTo(x,y);
    if(points.length===1 || (type!=='pen' && !dx && !dy)) ctx.lineTo(x+.1,y);
    else if(type==='rect') ctx.rect(x,y,dx,dy);
    else if(type==='arrow') {
      ctx.lineTo(u,v);
      const head=Math.min(width*5.5,Math.hypot(dx,dy)*.55);
      for(const b of [a-.55,a+.55]){
        ctx.moveTo(u,v);ctx.lineTo(u-head*Math.cos(b),v-head*Math.sin(b));
      }
    } else for(const p of points) ctx.lineTo(p[0],p[1]);
    ctx.lineJoin=ctx.lineCap='round';
    ctx.lineWidth=width*1.6;ctx.strokeStyle='#0910149c';ctx.stroke();
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  function refresh(){
    ctx.fillStyle='#101416';ctx.fillRect(0,0,W,H);ctx.drawImage(source,0,0,W,H);
    marks.forEach(draw);
  }
  refresh(); controls();
  function point(e){
    const r=c.getBoundingClientRect();
    return [Math.round(W*Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))),
            Math.round(H*Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)))];
  }
  c.onpointerdown=e=>{
    if(busy || drag!==null || e.button!==0) return;
    c.setPointerCapture(e.pointerId);drag=e.pointerId;
    marks.push({type:mode,color,width:Math.max(2,Math.round(W*3.5/c.clientWidth)),points:[point(e)]});
    refresh();controls();
  };
  c.onpointermove=e=>{
    if(drag!==e.pointerId)return;
    const m=marks[marks.length-1], p=point(e);
    if(m.type==='pen'){
      const last=m.points[m.points.length-1];
      if(Math.hypot(p[0]-last[0],p[1]-last[1])<1)return;
      m.points.push(p);
    } else m.points[1]=p;
    refresh();
  };
  c.onpointerup=e=>{if(drag===e.pointerId){c.onpointermove(e);drag=null;}};
  c.onlostpointercapture=e=>{if(drag===e.pointerId)drag=null;};
  const close=()=>{
    fit.disconnect();panel.remove();
    document.body.style.overflow=previous;
    restoreFocus?.focus({preventScroll:true});
  };
  panel.onkeydown=e=>{
    if(e.key==='Escape' && !busy){e.preventDefault();close();}
    if(e.key==='Tab'){
      const first=get('button:not(:disabled)');
      if(e.shiftKey && document.activeElement===first) {e.preventDefault();send.focus();}
      else if(!e.shiftKey && document.activeElement===send){e.preventDefault();first?.focus();}
    }
  };
  panel.onclick=e=>{
    const b=e.target.closest('button');
    if(!b || busy || drag!==null)return;
    const t=b.dataset.tool;
    if(t==='close')return close();
    if(t==='undo') marks.pop();
    if(t==='reset') marks.length=0;
    if(['pen','rect','arrow'].includes(t))mode=t;
    if(b.dataset.color)color=b.dataset.color;
    refresh();controls();
  };
  get('form.send').onsubmit=async e=>{
    e.preventDefault();
    if(busy || drag!==null)return;
    const text=note.value.trim();
    if(!text){window.notify('Bir not yazın.');note.focus();return;}
    busy=true;controls();
    try{
      const data=JSON.stringify(marks);
      let photo=c.toDataURL('image/jpeg',.91);
      if(photo.length>3800000) photo=c.toDataURL('image/jpeg',.74);
      await window.sendReview({...meta,title:meta.title.slice(0,160),route:meta.route.slice(0,320),
        photo, marks:data.length<=240000?data:'[]',dims:W+' × '+H,text});
      close();
    }catch(error){
      busy=false;controls();
      window.notify(error.message);
    }
  };
  get('[data-tool="pen"]').focus({preventScroll:true});
};
