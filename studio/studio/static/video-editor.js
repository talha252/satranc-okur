/* Satranç Studio — keep the document independent of the player and exported files. */
window.VideoEditor = (() => {
  'use strict'
  const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
  const round=n=>Math.round(n*100)/100
  const clockText=n=>[Math.floor(n/60),Math.floor(n%60)].map(x=>String(x).padStart(2,'0')).join(':')
  const blankScene=()=>({image:'club.jpg',text:'Başlığını buraya yaz',byline:'',subtitle:'',eyebrow:'',
    layout:'cover',transition:'fade',color:'#f6b66f',x:50,y:65,fx:50,fy:35,scale:100,duration:5})
  const blank=()=>({design:'film',format:'reel',title:'Yeni video',aspect:'9:16',caption:'',source:'',
    credits:'',music:false,volume:75,musicStart:0,scenes:[blankScene()]})
  const button=(action,title,ico='',styles='')=>
    `<button type="button" class="btn ${styles}" data-v="${action}">${I(ico)}${h(title)}</button>`
  const tool=(action,title,ico)=>`<button type="button" class="icon" data-v="${action}" aria-label="${title}" title="${title}">${I(ico)}</button>`

  function open(original, personal=null){
    Object.assign(paths,{
      vminus:'M5 12h14',vundo:'M9 4 3 10l6 6 M3 10h11a7 7 0 0 1 7 7v3',
      vredo:'M15 4l6 6-6 6 M21 10H10a7 7 0 0 0-7 7v3'
    })
    // Keep only editable data in undo history. A save never rolls back the server revision.
    const {id='',version=0,phase='',job='',assigned,edited,...initial}=original
    let project=structuredClone(initial), saved=JSON.stringify(initial)
    let pid=id, revision=version, status=phase, output=id?job:''
    let active=0, t=0, section='text', disposed=false, busy=false, dirty=false, epoch=0
    let clip=null, animation=0, playEpoch=0, startTime, group=null, gesture=null
    const past=[], future=[], urls=new Map(), audio=new Audio()
    const total=()=>seconds(project), selected=()=>project.scenes[active]
    const at=i=>project.scenes.slice(0,i).reduce((s,scene)=>s+scene.duration,0)
    const tabs={text:'Metin',look:'Görünüm',sound:'Müzik',more:'Proje'}
    const canExport=!!personal||canManage()
    root.innerHTML=`<div id="ve" class="ve">
      <header class="ve-head">
        <div class="ve-name">${personal?'':tool('back','Yayın masasına dön','back')}
          <div><div class="ve-nameinput">${I("edit")}<input id="ve-title" aria-label="Video adı" maxlength="90" value="${h(project.title)}"></div>
          <small id="ve-status" role="status"></small></div></div>
        <div class="ve-tools">${tool('undo','Geri al','vundo')}${tool('redo','Yinele','vredo')}${button('history','Sürümler','','ve-soft')}${tool('help','Kısa rehber','reader')}</div>
        <div class="ve-save">${button('save','Kaydet','save',canExport?'':'primary')}${canExport?button('export','MP4 oluştur','down','primary'):''}</div>
      </header>
      <div class="ve-body">
        <div class="ve-left">
          <div class="ve-room">
           <div class="ve-roomtop">
            <div class="ve-ratios">${['9:16','1:1','16:9'].map((r,i)=>`<button data-v="shape" data-value="${r}" title="${['Dikey','Kare','Yatay'][i]}">${r}</button>`).join('')}</div>
            <button data-v="full" class="ve-full">${I('reel')} Büyük izle</button>
           </div>
           <div class="ve-screen"><div id="ve-frame"></div><span id="ve-load">Görüntü hazırlanıyor…</span></div>
           <div class="ve-play">
            ${tool('start','Başa dön','refresh')}${button('play','Oynat','play')}
            <input type="range" id="ve-time" aria-label="Videoda ilerle" step="0.01" min="0" value="0">
            <span id="ve-clock"></span>
           </div>
          </div>
          <div class="ve-seq">
            <div class="ve-seqhead"><b id="ve-number"></b><div class="row">
              ${tool('left','Sahneyi sola taşı','back')}${tool('right','Sahneyi sağa taşı','next')}${button('add','Sahne ekle','add')}
            </div></div>
            <div class="ve-track" id="ve-strip" aria-label="Sahne sırası"></div>
          </div>
        </div>
        <div class="ve-panel">
          <div class="ve-help" id="ve-tip"><button data-v="exercise">İlk deneme · Bir başlığa 1 saniye ekle ${I('next')}</button>${tool('hide','İpucunu kapat','close')}</div>
          <div class="ve-tabs">${Object.entries(tabs).map(([key,name])=>`<button data-v="tab" data-value="${key}">${name}</button>`).join('')}</div>
          <div class="ve-fields" id="ve-fields"></div>
        </div>
      </div></div>`
    window.scrollTo(0,0)
    const host=el('ve'), frame=el('ve-frame'), strip=el('ve-strip'), fields=el('ve-fields'), timeline=el('ve-time')
    const ctrl=key=>host.querySelector('[data-v="'+key+'"]')
    const events=new AbortController()
    const listen=(node,event,fn)=>node.addEventListener(event,fn,{signal:events.signal})
    function update(){
      dirty=JSON.stringify(project)!==saved
      editing=dirty
      el('ve-status').textContent=busy?'Kaydediliyor…':dirty?'Kaydedilmedi':pid?(personal?'Bu cihazda':'Kaydedildi')+' · Sürüm '+revision:personal?'Bu tarayıcıya kaydedilir':'Yeni taslak · Kopya'
      ctrl('undo').disabled=!past.length
      ctrl('redo').disabled=!future.length
      ctrl('history').hidden=!pid
      ctrl('left').disabled=!active
      ctrl('right').disabled=active===project.scenes.length-1
      ctrl('add').disabled=project.scenes.length>=25||total()>=180
      ctrl('save').disabled=busy
      if(canExport)ctrl('export').innerHTML=I('down')+(dirty?'MP4 oluştur':({ready:'MP4 indir',queued:'Sırada',running:'Hazırlanıyor…',error:'Tekrar dene'}[output]||'MP4 oluştur'))
      host.querySelectorAll('[data-v=shape]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===project.aspect))
      el('ve-number').textContent='Sahne '+(active+1)+' / '+project.scenes.length
      timeline.max=total()
      el('ve-title').value=project.title
    }

    function snap(){return {data:structuredClone(project),active}}
    function record(key=null){
      if(key&&group===key)return
      group=key;past.push(snap());if(past.length>60)past.shift()
      future.length=0
    }
    function rewind(from,to){
      if(!from.length)return
      group=null;to.push(snap())
      const prev=from.pop();project=prev.data;active=prev.active
      redraw()
    }
    async function asset(name){
      if(!urls.has(name))urls.set(name,api(name,undefined,true).then(blob=>{
        if(disposed)return ''
        return obj(blob)
      }).catch(e=>{urls.delete(name);throw e}))
      return urls.get(name)
    }
    function drawStrip(photos){
      strip.innerHTML=project.scenes.map((s,i)=>`<button data-v="pick" data-value="${i}" aria-label="${i+1}. ${h(s.text)}">
       <img alt="" draggable="false" src="${photos[i]}"><span class="ve-no">${i+1}</span><span class="ve-sec">${s.duration} sn</span><span class="ve-desc">${h(s.text)}</span></button>`).join('')
      highlight()
    }
    function highlight(){
      Array.from(strip.children).forEach((b,i)=>b.setAttribute('aria-pressed',i===active))
      const card=strip.children[active]
      if(card){
        const x=card.getBoundingClientRect().left-strip.getBoundingClientRect().left
        if(x<0||x+card.offsetWidth>strip.clientWidth)strip.scrollLeft+=x-(strip.clientWidth-card.offsetWidth)/2
      }
    }
    async function mount(){
      const generation=++epoch
      const [w,ht]=StudioFilm.size(project.aspect)
      frame.style.setProperty('--aspect',w/ht)
      const wait=el('ve-load')
      wait.hidden=false;wait.textContent='Görüntü hazırlanıyor…'
      try{
        const photos=await Promise.all(project.scenes.map(s=>asset('image/'+s.image)))
        if(disposed||generation!==epoch)return
        const sources=new Map(project.scenes.map((s,i)=>[s.image,photos[i]]))
        clip?.destroy()
        clip=StudioFilm.mount(frame,project,name=>sources.get(name))
        drawStrip(photos);seek(t);await clip.ready
        if(disposed||generation!==epoch)return
        wait.hidden=true
      }catch(e){
        if(!disposed&&generation===epoch){wait.textContent='Görüntü açılamadı.';notify(e.message)}
      }
    }
    function form(){
      host.querySelectorAll('[data-v="tab"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===section))
      const s=selected()
      const field=(key,title,max,rows=0,value=s[key])=>
        `<label>${title}${rows?`<textarea data-key="${key}" maxlength="${max}" rows="${rows}">${h(value)}</textarea>`:
          `<input data-key="${key}" maxlength="${max}" value="${h(value)}">`}</label>`
      const choice=(key,label,choices)=>`<label>${label}<select data-key="${key}">${Object.entries(choices)
        .map(([val,txt])=>`<option value="${val}" ${s[key]===val?'selected':''}>${txt}</option>`).join('')}</select></label>`
      const range=(key,label,min,max,value,suffix)=>`<label><span>${label} <output>${value}${suffix}</output></span><input type="range" min="${min}" max="${max}" value="${value}" data-key="${key}" data-unit="${suffix}"></label>`
      const timing=`<div class="ve-length"><b>Süre</b>${tool('less','1 saniye azalt','vminus')}<input aria-label="Sahne süresi" type="number" inputmode="decimal" min="1" max="30" step="0.01" data-key="duration" value="${s.duration}"> sn ${tool('plus','1 saniye ekle','add')}</div>`
      const photo=button('image','Görseli değiştir','post')
      if(section==='text')fields.innerHTML=timing+field('text','Başlık',200,2)+photo+
        `<details ${s.byline||s.subtitle?'open':''}><summary>Üst başlık, alıntı ve yazar</summary><div class="stack">${field('eyebrow','Üst başlık',80)}${field('subtitle','Alıntı',200,3)}${field('byline','Yazar',120)}</div></details>
        <div class="row wrap">${button('copy','Çoğalt','dup')}${project.scenes.length>1?button('remove','Sahneyi sil','','danger'):''}</div>`
      if(section==='look')fields.innerHTML=photo+choice('layout','Düzen',{cover:'Tam ekran',split:'Fotoğraf ve yazı',paper:'Dergi sayfası'})+
        range('scale','Yazı boyutu',70,145,s.scale,'%')+
        `<label class="ve-hue">Vurgu rengi<input data-key="color" type="color" value="${s.color}"></label>`+
        (project.scenes.length>active+1?choice('transition','Sonraki sahneye geçiş',{fade:'Yumuşak geçiş',slide:'Kaydır',cut:'Doğrudan geç'}):'')+
        `<small>${isDiagram()?'Tahta kırpılmadan ortalanır. Yazıyı sürükleyebilirsin.':'Konumunu değiştirmek için yazıyı veya fotoğrafı ön izlemede sürükle.'}</small><details><summary>Konumu ayarla</summary><div class="stack">${['x','y','fx','fy'].map((k,i)=>range(k,['Yazı · yatay','Yazı · dikey','Fotoğraf · yatay','Fotoğraf · dikey'][i],0,100,s[k],'%')).join('')}${button('center','Ortala','refresh')}</div></details>`
      if(section==='sound')fields.innerHTML=`<label class="row"><input data-key="music" type="checkbox" ${project.music?'checked':''}> Müzik ekle</label><p class="muted">Satranç Okur · Özgün enstrümantal kayıt</p>`+
        (project.music?range('volume','Ses düzeyi',0,100,project.volume,'%')+range('musicStart','Müziği bu saniyeden başlat',0,30,project.musicStart,' sn'):'')+
        '<small>Oynat ile dinle. Müzik tüm video boyunca çalar ve sonda yavaşça kısılır.</small>'
      if(section==='more')fields.innerHTML=`<div class="row wrap">${button('blank','Boş başla','add')}${button('template','Sayı 01’i aç','media')}</div>`+
        field('caption','Paylaşım metni',3000,3,project.caption)+field('source','Kaynak',400,0,project.source)+
        field('credits','Künye ve izinler',1600,4,project.credits)+
        `<label>Planlanan tarih · İstanbul<input type="datetime-local" data-key="due" value="${h(project.due)}"></label><small>${personal?'Bu alanlar kendi notların içindir.':'Paylaşım için editör onayı gerekir.'} Otomatik paylaşım yapılmaz.</small>`
    }
    function seek(value){
      t=clamp(value,0,total())
      let i=0
      while(i+1<project.scenes.length&&at(i+1)<=t+1e-8)i++
      if(i!==active){active=i;group=null;highlight();form();update()}
      clip?.seek(t)
      timeline.value=t
      el('ve-clock').textContent=clockText(t)+' / '+clockText(total())
      audio.volume=project.volume/100*clamp((total()-t)/.6,0,1)
    }
    function stop(){
      cancelAnimationFrame(animation);animation=0;audio.pause()
      playEpoch++;ctrl('play').innerHTML=I('play')+'Oynat'
    }
    function redraw(){
      stop();t=at(active);form();update();mount()
    }
    async function play(){
      if(animation)return stop()
      if(!clip||!el('ve-load').hidden)return notify('Görüntünün yüklenmesini bekle.')
      const ticket=++playEpoch
      if(t>=total()-.01)seek(0)
      if(project.music&&project.volume){
        try{
          const url=await asset('video-music')
          if(disposed||ticket!==playEpoch)return
          if(audio.src!==url){audio.src=url;audio.loop=true}
          if(!Number.isFinite(audio.duration))await new Promise((resolve,reject)=>{
            audio.onloadedmetadata=resolve;audio.onerror=reject
          })
          if(disposed||ticket!==playEpoch)return
          audio.currentTime=(project.musicStart+t)%audio.duration
          audio.volume=project.volume/100
          await audio.play()
          if(disposed||ticket!==playEpoch){audio.pause();return}
        }catch{notify('Müzik çalınamadı. Sessiz ön izleme açıldı.')}
      }
      if(disposed||ticket!==playEpoch)return
      startTime=performance.now()-t*1000
      ctrl('play').innerHTML=I('pause')+'Duraklat'
      function tick(now){
        if(disposed)return
        seek((now-startTime)/1000)
        if(t>=total())return stop()
        animation=requestAnimationFrame(tick)
      }
      animation=requestAnimationFrame(tick)
    }

    function choose(i){
      stop();group=null;active=i;form();update();seek(at(i));highlight()
    }
    function duration(n){
      if(!Number.isFinite(n))n=selected().duration
      const max=Math.min(30,round(180-total()+selected().duration))
      const next=clamp(round(n),1,max)
      if(next!==n)notify('Bu sahne 1–'+max+' saniye olabilir. Video en fazla 3 dakika.')
      if(next!==selected().duration){
        record();selected().duration=next;t=at(active);update();mount()
      }
      fields.querySelector('[data-key=duration]').value=next
    }
    function insert(copy){
      if(project.scenes.length>=25||total()>179)return notify('En fazla 25 sahne ve 3 dakika. Önce bir sahneyi kısalt.')
      const extra=copy?structuredClone(selected()):blankScene()
      extra.duration=Math.min(extra.duration,round(180-total()))
      record();project.scenes.splice(++active,0,extra);section='text';redraw()
      if(!copy)focusText()
    }
    function focusText(){
      section='text';form()
      const title=fields.querySelector('[data-key=text]')
      title.focus();title.select()
    }
    function replacePhoto(name){
      if(disposed)return
      record();Object.assign(selected(),{image:name,fx:50,fy:50})
      modal.close();redraw()
    }
    function images(){
      popup('Görseli değiştir',button('upload','Telefondan veya bilgisayardan seç','add','primary')+
        '<small>İzinli bir görsel seç. Yeni görsel için Proje bölümündeki künyeyi güncelle.</small><div class="images">'+
        S.images.map((name,i)=>`<button data-v="photo" data-value="${h(name)}" aria-label="Görsel ${i+1}"><img alt="" data-asset="image/${h(name)}"></button>`).join('')+'</div>')
      hydrate()
    }
    function changeField(input){
      const key=input.dataset.key
      if(key==='duration')return
      if(key!=='volume'&&key!=='musicStart')stop()
      const owner=['title','credits','source','caption','due','music','musicStart','volume'].includes(key)?project:selected()
      const value=input.type==='checkbox'?input.checked:input.type==='range'?input.valueAsNumber:input.value
      record(key);owner[key]=value
      if(input.type==='range')input.closest('label').querySelector('output').textContent=value+input.dataset.unit
      if(key==='music')form()
      if(key==='text'&&strip.children[active]){
        const card=strip.children[active];card.querySelector('.ve-desc').textContent=value
        card.setAttribute('aria-label',(active+1)+'. '+value)
      }
      if(owner!==project){seek(at(active));clip?.refit()}
      if(key==='volume')audio.volume=value/100
      if(key==='musicStart'&&audio.readyState)audio.currentTime=(value+t)%audio.duration
      update()
    }
    // A single drag or typing session creates just one undo step.
    listen(frame,'pointerdown',e=>{
      if(animation||!e.isPrimary||e.button!==0)return
      const text=e.target.closest('[data-film-text]')
      const picture=e.target.closest('[data-film-image]')
      if(!text&&!picture)return
      if(picture&&isDiagram())return notify('Tahta tam görünsün diye bu görseli ortaladık.')
      const {x,y,fx,fy}=selected()
      gesture={id:e.pointerId,left:e.clientX,top:e.clientY,text:!!text,x,y,fx,fy,moved:false}
      frame.setPointerCapture(e.pointerId)
    })
    listen(frame,'pointermove',e=>{
      const g=gesture
      if(!g||e.pointerId!==g.id)return
      const dx=e.clientX-g.left,dy=e.clientY-g.top
      if(!g.moved&&Math.hypot(dx,dy)<5)return
      if(!g.moved){record();g.moved=true}
      const s=selected(), bound=n=>clamp(Math.round(n),0,100)
      if(g.text){s.x=bound(g.x+100*dx/frame.clientWidth);s.y=bound(g.y+100*dy/frame.clientHeight)}
      else{s.fx=bound(g.fx-150*dx/frame.clientWidth);s.fy=bound(g.fy-150*dy/frame.clientHeight)}
      clip?.refit();update()
    })
    listen(frame,'pointerup',e=>{
      if(!gesture||e.pointerId!==gesture.id)return
      if(!gesture.moved){if(gesture.text)focusText();else images()}
      else if(section==='look')form()
      gesture=null
    })
    listen(frame,'pointercancel',()=>{gesture=null})
    listen(timeline,'input',()=>{stop();seek(timeline.valueAsNumber)})
    el('ve-title').dataset.key='title'
    listen(host,'input',e=>{if(e.target.dataset.key)changeField(e.target)})
    listen(host,'change',e=>{
      if(e.target.dataset.key==='duration'){stop();duration(e.target.valueAsNumber)}
      group=null
    })
    function isDiagram(){return ['issue01-mugla.jpg','issue01-lucena-1497.jpg'].includes(selected().image)}
    function help(){
      stop()
      popup('İlk videonu hazırla',`<ol class="ve-steps">
       <li><b>Bir sahne seç.</b> Alttaki küçük resimlerin her biri videonun bir parçası.</li>
       <li><b>Başlığa dokun.</b> Yazıyı değiştir veya süreye bir saniye ekle. Üstteki geri okuyla değişikliği geri alabilirsin.</li>
       <li><b>Oynat.</b> Ön izleme seçtiğin yerden başlar. Tümünü izlemek için başa dön.</li>
       <li><b>Kaydet.</b> ${canExport?'MP4 oluştur ile telefona indirilebilen bir video hazırla.':'Video adını ve sürümü editöre ilet. Dosyayı o hazırlayabilir.'}</li></ol>`+
       button('exercise','Birlikte deneyelim','play','primary')+'<a target="_blank" rel="noopener noreferrer" href="https://github.com/talha252/satranc-okur/blob/main/docs/VIDEO.md">Ekip rehberini aç</a>')
    }
    function exercise(){
      modal.close();section='text'
      const i=project.scenes.findIndex(s=>s.text==='İlk sayı, ilk hamle')
      choose(i>=0?i:active)
      el('ve-tip').querySelector('button').textContent='Süre yanındaki + düğmesine dokun, sonra Oynat.'
      ctrl('plus').focus({preventScroll:true})
      ctrl('plus').scrollIntoView({block:'nearest'})
    }
    async function versions(){
      const entries=await api('versions/'+pid)
      if(disposed)return
      popup('Sürümler','<p>Önceki kaydı yeni bir taslak olarak kaydedebilirsin. Şu anki sürüm de saklanır.</p>'+
        entries.map((item,i)=>`<div class="ve-version"><div><b>${h(item.doc.title)}</b><small>Sürüm ${item.version} · ${when(item.edited)} · ${item.doc.scenes.length} sahne</small></div>
        ${item.version===revision?'Güncel':`<button class="btn" data-restore="${i}">Seç</button>`}</div>`).join(''))
      modal.querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>{
        const item=entries[+b.dataset.restore]
        popup('Sürüm '+item.version+' · '+item.doc.title,
          (personal?'<p>Kaydedilmemiş değişiklikler bırakılır. Bu sürüm cihazına yeni bir kopya olarak kaydedilir.</p>':'<p>Kaydedilmemiş değişiklikler bırakılır. Yeni taslağı inceleyicilere yönetici açabilir.</p>')+
          '<ol class="ve-steps">'+item.doc.scenes.map(s=>'<li>'+h(s.text)+'</li>').join('')+'</ol>'+
          button('restore','Yeni sürüm olarak kaydet','save','primary'))
        modal.querySelector('[data-v=restore]').onclick=()=>{
          if(item.doc.design!=='film')return notify('Bu bir klasik taslak.')
          record();project={...structuredClone(item.doc),due:project.due};active=0
          modal.close();redraw();save(false,true).catch(e=>notify(e.message))
        }
      })
    }
    function valid(){
      if(!project.title.trim()){el('ve-title').focus();throw Error('Üstteki alana video adını yaz.')}
      const missing=project.scenes.findIndex(s=>!s.text.trim())
      if(missing>=0){choose(missing);focusText();throw Error('Bu sahnenin başlığı eksik.')}
      if(total()>180)throw Error('Toplam süre 3 dakikayı geçiyor.')
    }
    function present(){
      editing=false
      const currentProject=find(pid)
      if(currentProject)view(currentProject)
    }
    async function save(render=false,confirmed=false){
      if(disposed||busy)return
      stop();valid()
      if(personal&&render){
        // Export a snapshot. Editing and saving never contact the render service.
        return personal.exportVideo(structuredClone(project),pid,revision,dirty)
      }
      if(!confirmed&&(render&&(!pid||dirty)||dirty&&['review','ready','archive'].includes(status))){
        const msg=status==='review'?'Yeni taslak kaydedilince inceleyicilerin erişimi kapanır. Yönetici tekrar açabilir.':
          status==='ready'?'Yeni taslağı paylaşmadan önce tekrar onay almalısın.':'Taslağın düzenlenebilir kalır. Dosya hazır olunca bu sayfadan indirebilirsin.'
        popup(render?'Videoyu oluştur':'Yeni sürümü kaydet','<p>'+msg+'</p>'+button(render?'confirmExport':'confirmSave',render?'Kaydet ve MP4 oluştur':'Yeni sürüm olarak kaydet','save','primary'))
        return
      }
      modal.close();busy=true;host.inert=true;update()
      let done
      try{
        if(dirty||!pid||confirmed&&!render){
          const result=await api('save',{...project,id:pid,version:revision})
          if(disposed)return
          pid=result.id;revision=result.version;status=result.phase;output=result.job
          saved=JSON.stringify(project);editing=false
          const other=S.projects.filter(p=>p.id!==pid)
          S.projects=[result,...other]
        }
        if(render&&canExport){
          if(output==='ready')return download()
          await api('action',{id:pid,version:revision,action:'render'})
          output='queued'
        }
        await refresh()
        if(!disposed)done=true
      }finally{busy=false;if(!disposed){host.inert=false;update()}}
      if(done){
        if(personal){
          popup('Bu tarayıcıya kaydedildi',
            `<p>${h(project.title)} · Sürüm ${revision}</p><small>Buradan Projelerim ile tekrar açabilirsin. Tarayıcı verilerini silersen taslakların da silinir.</small>`+
            button('export','MP4 oluştur','down','primary')+button('continue','Düzenlemeye devam et','edit'))
          return
        }
        if(render){present();notify('Video hazırlanıyor. Bu sırada diğer çalışmalarını açabilirsin.')}
        else popup('Taslak kaydedildi',`<p>${h(project.title)} · Sürüm ${revision}</p><p>${canExport?'Düzenlemeye devam edebilir veya dosyanı oluşturabilirsin.':'Videoyu hazırlaması için adını ve sürümünü editöre ilet.'}</p>`+
          (canExport?button('export',output==='ready'?'MP4 indir':'MP4 oluştur','down','primary'):'')+
          button('view','Ön izleme ve notlar','notes')+button('continue','Düzenlemeye devam et','edit'))
      }
    }
    async function download(){
      const link=document.createElement('a')
      const blob=await api('media/'+pid+'/'+revision+'/video.mp4',undefined,true)
      if(disposed)return
      link.download=project.title+'-v'+revision+'.mp4';link.href=obj(blob);link.click()
    }
    async function act(k,val){
      if(k==='play')return play()
      if(k==='full'){
        host.classList.toggle('ve-cinema');window.scrollTo(0,0)
        ctrl('full').innerHTML=host.classList.contains('ve-cinema')?I('close')+'Düzenlemeye dön':I('reel')+'Büyük izle'
        return
      }
      stop()
      switch(k){
        case 'start':return choose(0)
        case 'pick':return choose(+val)
        case 'back':formNavigation();await refresh();if(!disposed)page('home');break
        case 'tab':section=val;form();break
        case 'hide':el('ve-tip').hidden=true;break
        case 'exercise':return exercise()
        case 'help':return help()
        case 'undo':return rewind(past,future)
        case 'redo':return rewind(future,past)
        case 'plus':case 'less':return duration(selected().duration+(k==='plus'?1:-1))
        case 'shape':if(project.aspect!==val){record();project.aspect=val;redraw()}break
        case 'center':record();Object.assign(selected(),{x:50,y:65,fx:50,fy:50});redraw();break
        case 'image':return images()
        case 'photo':return replacePhoto(val)
        case 'upload':return upload(async canvas=>{
          const result=await api('upload',await new Promise(r=>canvas.toBlob(r,'image/jpeg',.94)))
          if(!disposed){S.images.push(result.name);replacePhoto(result.name)}
        })
        case 'add':case 'copy':return insert(k==='copy')
        case 'left':case 'right':{
          const target=active+(k==='left'?-1:1)
          if(!project.scenes[target])return
          record()
          const list=project.scenes
          ;[list[active],list[target]]=[list[target],list[active]]
          active=target;redraw();break
        }
        case 'remove':
          if(project.scenes.length===1)return
          record();project.scenes.splice(active,1);active=Math.min(active,project.scenes.length-1)
          redraw();notify('Sahne silindi. Geri al ile dönebilirsin.');break
        case 'blank':case 'template':
          formNavigation()
          if(k==='blank')return editVideo(blank())
          {const copy=await api('video-template');if(!disposed)editVideo(copy)}break
        case 'save':case 'confirmSave':return save(false,k==='confirmSave')
        case 'confirmExport':case 'export':return save(true,k==='confirmExport')
        case 'history':return versions()
        case 'view':modal.close();return present()
        case 'continue':modal.close();break
      }
    }
    listen(document,'click',async e=>{
      const b=e.target.closest('[data-v]')
      if(!b||b.disabled||busy||(!host.contains(b)&&!modal.contains(b))||b.dataset.v==='restore')return
      try{await act(b.dataset.v,b.dataset.value)}catch(err){notify(err.message)}
    })
    listen(document,'keydown',e=>{
      if(modal.open||busy||e.target.matches('input,textarea,select'))return
      if(e.key==='Escape'&&host.classList.contains('ve-cinema'))act('full')
      if(e.key===' '&&!e.target.closest('button')){e.preventDefault();act('play')}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();act(e.shiftKey?'redo':'undo')}
    })
    listen(document,'visibilitychange',()=>{if(document.hidden)stop()})
    if(pid||project.scenes.length===1)el('ve-tip').hidden=true
    redraw()
    return {projectId:()=>pid,destroy(){
      disposed=true;epoch++;events.abort();stop();clip?.destroy()
      audio.removeAttribute('src');audio.load();urls.clear()
    }}
  }
  return {open,blank}
})()
