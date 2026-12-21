/* This tab holds a private receipt for its most recent temporary file. */
window.PublicExport=(()=>{
  'use strict'
  const key='studio.public.lastExport'
  let job=null, timer, sending=false, viewing=false
  const encode=blob=>new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=()=>reject(Error('Görsel okunamadı.'))
    reader.readAsDataURL(blob)
  })
  async function post(op,payload){
    const body=JSON.stringify(payload)
    if(new Blob([body]).size>32*1024*1024)throw Error('Fotoğrafların toplam boyutu fazla. Birkaçını küçültüp yeniden dene.')
    const response=await fetch('export/'+op,{method:'POST',credentials:'omit',cache:'no-store',
      headers:{'Content-Type':'application/json','X-Video-Studio':'1'},body})
    if(!response.ok){
      const result=await response.json().catch(()=>({}))
      const message=typeof result.detail==='string'?result.detail:'Video hizmeti meşgul. Biraz sonra tekrar dene.'
      throw Object.assign(Error(message),{status:response.status})
    }
    return op==='file'?response.blob():response.json()
  }
  function store(){
    try{if(job)sessionStorage.setItem(key,JSON.stringify(job));else sessionStorage.removeItem(key)}catch{}
  }
  function banner(){
    const b=el('job')
    b.hidden=!job&&!sending
    b.disabled=sending
    if(b.hidden)return
    b.classList.toggle('done',job?.state==='ready'&&!sending)
    b.textContent=sending?'Görseller gönderiliyor…':({
      queued:'Videon sırada · Durumu göster',
      running:'Video hazırlanıyor · Durumu göster',
      ready:'Video hazır · MP4 indir',
      error:'Video oluşturulamadı · Ayrıntılar',
      offline:'Bağlantı kesildi · Yeniden kontrol et'
    }[job.state]||'Videoyu kontrol et')
  }
  function dialog(){
    if(!job)return
    const ready=job.state==='ready',retry=job.state==='offline',error=job.state==='error'
    popup(ready?'Video hazır':retry?'İnternet bağlantını kontrol et':error?'Video oluşturulamadı':job.state==='queued'?'Videon sırada':'Video hazırlanıyor',
      `<div id="receipt"><b>${h(job.title)}</b><p>${clock(job.duration)} · ${h(job.aspect)}</p></div>`+
      (ready?'<p>Dosya hazır olduktan sonra 15 dakika içinde indir. Düzenlemelerin için taslağı ayrıca kaydet.</p><button class="btn primary" id="get-video">MP4 indir</button>':
      retry?'<p>Bağlandığında mevcut işlemi kontrol edebilirsin.</p><button class="btn primary" id="retry-export">Yeniden kontrol et</button>':
      error?'<p>Sunucu videoyu tamamlayamadı. Taslağın burada. Biraz sonra tekrar deneyebilirsin.</p>':
      '<div class="progress" aria-label="İşlem devam ediyor"></div><p>Birkaç dakika sürebilir. Sekmeyi açık tut. Hazır olunca üstteki çubuktan indirebilirsin.</p>')+
      '<button class="btn" data-close>Düzenlemeye dön</button>')
    if(ready)el('get-video').onclick=download
    if(retry)el('retry-export').onclick=poll
  }
  const clock=n=>Math.round(n*100)/100+' sn'
  async function download(){
    if(viewing||job?.state!=='ready')return
    const item=job, b=el('get-video')
    viewing=true;b.disabled=true;b.textContent='Dosya alınıyor…'
    try{
      const file=await post('file',{token:item.token})
      const link=document.createElement('a')
      link.href=URL.createObjectURL(file)
      link.download=(item.title.replace(/[\\/:*?"<>|]/g,'-')||'Video-Studio')+'.mp4'
      document.body.append(link);link.click();link.remove()
      if(b.isConnected){
        const player=document.createElement('video')
        player.controls=true;player.playsInline=true;player.src=link.href
        modal.querySelector('video')?.remove()
        b.before(player)
      }
      setTimeout(()=>URL.revokeObjectURL(link.href),300000)
    }catch(err){
      if(err.status===404){job=null;store();banner();modal.close()}
      notify(err.message)
    }finally{viewing=false;b.disabled=false;b.textContent='MP4 indir'}
  }
  async function poll(){
    clearTimeout(timer)
    const item=job
    if(!item)return
    let state
    try{({state}=await post('status',{token:item.token}))}
    catch(err){
      if(item!==job)return
      if(err.status===404){
        job=null;store();banner()
        if(modal.open&&el('receipt')){modal.close();notify(err.message)}
        return
      }
      state='offline'
    }
    if(item!==job)return
    const changed=item.state!==state
    job.state=state;store();banner()
    if(changed&&modal.open&&el('receipt'))dialog()
    if(state!=='error')timer=setTimeout(poll,state==='ready'?60000:state==='offline'?12000:3500)
  }
  async function send(doc){
    if(sending)return
    sending=true;banner()
    const {design,format,aspect,music,volume,musicStart,scenes}=doc
    const images={}
    modal.close()
    try{
      const selected=new Set(scenes.map(s=>s.image).filter(name=>imageAsset.test(name)))
      let bytes=0
      for(const name of selected){
        const blob=await LocalProjects.image(name)
        bytes+=blob.size
        if(blob.size>6*1024*1024||bytes>23.8*1024*1024)throw Error('Görseller çok büyük. Daha küçük fotoğraflar seç.')
        images[name]=await encode(blob)
      }
      const result=await post('new',{project:{design,format,aspect,music,volume,musicStart,scenes},images})
      job={token:result.token,title:doc.title,aspect,duration:seconds(doc),state:result.state}
      store();if(!modal.open)dialog();poll()
    }catch(e){notify(e instanceof TypeError?'Bağlantını kontrol edip yeniden dene.':e.message)}
    finally{sending=false;banner()}
  }
  function exportVideo(doc){
    if(sending)return
    if(job&&['queued','running','offline'].includes(job.state))return dialog()
    popup('MP4 oluştur',`<p><b>${h(doc.title)}</b> · ${clock(seconds(doc))} · ${doc.aspect}</p>
      <p>Video için sahne metinleri, seçilen görseller ve müzik ayarları sunucuya gönderilir. Video hazır olunca 15 dakika içinde bu sekmeden indir.</p>
      <small>Taslağı saklamak için ayrıca Kaydet’e dokun. Video kendiliğinden paylaşılmaz.</small>`+
      (job?.state==='ready'?'<button class="btn" id="previous-movie">Önceki videoyu indir</button><small>Yeni bir video başlatınca önceki indirme bağlantısı bu sekmeden kaldırılır.</small>':'')+
      '<button id="send-export" class="btn primary">Gönder ve MP4 oluştur</button><button class="btn" data-close>Vazgeç</button>')
    el('send-export').onclick=()=>send(doc)
    if(el('previous-movie'))el('previous-movie').onclick=dialog
  }
  function resume(){
    el('job').onclick=dialog
    try{
      const saved=JSON.parse(sessionStorage.getItem(key))
      if(/^[a-zA-Z0-9_-]{43}$/.test(saved?.token)){job=saved;poll()}
    }catch{}
  }
  return {exportVideo,resume}
})()
