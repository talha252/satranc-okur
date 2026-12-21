
'use strict';
const $=s=>document.querySelector(s), el=id=>document.getElementById(id), root=el('app'), modal=el('modal'), toast=el('toast')
const h=s=>String(s??'').replace(/[&<>]/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[a])).replaceAll('"','&quot;').replaceAll("'","&#39;")
const readerVersion=10
const readerReleases={8:'0.8.0',9:'0.9.0',10:'0.9.1'}
const roles={admin:'Yönetici',editor:'Editör',contributor:'Katkıcı',reviewer:'İnceleyici'}
const canEdit=()=>S.role!=='reviewer'
const canManage=()=>S.admin||S.role==='editor'
const paths={tasks:"M3 4h18v16H3zM9 4v9M15 4v13",inbox:"M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9M10 21h4",menu:"M3 6h18M3 12h18M3 18h18",home:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",media:"M3 4h18v16H3z M3 9h18 M7 4l3 5m4-5 3 5M10 12l5 2.5-5 2.5z",notes:"M20 16a2 2 0 0 1-2 2H9l-6 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z M7 8h9m-9 5h5",users:"M12 20v-2a5 5 0 0 0-10 0v2M7 11a4 4 0 1 1 .01 0M16 4a4 4 0 0 1 0 7M16 14q6 0 6 6",reader:"M12 6Q6 2 2 5v15q5-3 10 0 5-3 10 0V5q-5-3-10 1v14",add:"M12 4v16M4 12h16",play:"M6 3l14 9-14 9z",edit:"M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z",back:"M20 12H4m7-7-7 7 7 7",next:"M4 12h16m-7-7 7 7-7 7",close:"M5 5l14 14M5 19 19 5",save:"M5 12l5 5L20 6",out:"M12 3H4v18h8M9 12h12m-6-6 6 6-6 6",down:"M12 3v13M6 10l6 6 6-6M4 17v4h16v-4",dup:"M8 8h13v13H8zM16 4V3H3v13h1",up:"M5 15l7-7 7 7",lower:"M5 9l7 7 7-7",post:"M3 3h18v18H3zM3 17l6-6 7 7 5-5M15 8a1 1 0 1 0 0 .01",reel:"M21 6v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3M10 8l6 4-6 4z",x:"M3 3h5l13 18h-5zM4 21l7-8m3-4 6-6",calendar:"M3 5h18v16H3zM3 10h18M7 3v5m10-5v5",refresh:"M21 4v6h-6m6 0A9 9 0 1 0 19 18",send:"M2 11l19-8-7 18-3-7zM11 14 21 3",pause:"M8 5v14M16 5v14"}
const I=k=>k?`<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`:''
const B=(cmd,label,ic='',cls='')=>`<button type="button" data-do="${h(cmd)}" class="btn ${cls}">${I(ic)}${h(label)}</button>`,icon=(cmd,k,title)=>`<button type="button" class="icon" data-do="${h(cmd)}" title="${h(title)}" aria-label="${h(title)}">${I(k)}</button>`
const brand=`<div class="brand"><span class="logo"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M7 25h18v3H7zM8 23c0-4 3-6 6-9l-6 2-3-3 6-7 1-4 5 3c7 1 9 9 8 18H8z"/><circle cx="12" cy="9" r="1.3" fill="#8ae6be"/><path d="M18 7q4 4 4 12" stroke="#8ae6be" stroke-width="1.1" fill="none"/></svg></span><span>Satranç <em>Studio</em></span></div>`
const fmt={reel:'Reels',post:'Instagram',x:'X'}, stages={open:'Yeni',working:'İşlemde',done:'Çözüldü',draft:'Taslak',review:'İncelemede',ready:'Onaylı',archive:'Arşiv'}, jobText={queued:'Sırada',running:'Hazırlanıyor',ready:'İndir',error:'Yeniden dene'}
const when=x=>new Date(x*1000).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),pill=v=>`<span class="pill ${v}">${stages[v]}</span>`,empty=(msg,k='notes')=>`<div class="box empty">${I(k)}${h(msg)}</div>`
let S,tab='home',token=sessionStorage.studioToken||'',filter='all',draft,selected=0,current,clock=0,reload,editing=false,urlPool=[],notifyTimer,previewTimer,sequence=0
let videoEditor, reviewPlayer
const live=()=>S.projects.filter(p=>p.phase!=='archive'),find=id=>S.projects.find(p=>p.id===id),seconds=p=>Number(p.scenes.reduce((a,b)=>a+b.duration,0).toFixed(2)),meta=p=>p.format==='reel'?`0${Math.floor(seconds(p)/60)}:${String(Math.floor(seconds(p)%60)).padStart(2,'0')} · ${p.scenes.length} sahne`:p.format==='post'?'4:5 · Görsel':'16:9 · Görsel'
function notify(msg){clearTimeout(notifyTimer);(modal.open?modal:document.body).append(toast);toast.textContent=msg;toast.className='show';notifyTimer=setTimeout(()=>toast.className='',3600)}
window.notify=notify
function popup(title,html){if(modal.open)modal.close();modal.innerHTML=`<div class="stack"><div class="split"><h2>${h(title)}</h2>${icon('close','close','Kapat')}</div>${html}</div>`;modal.showModal()}
async function api(path,body,binary=false){
  const opt={headers:{'X-Studio':'1',...(token?{Authorization:`Bearer ${token}`}:{})}}
  if(body!==undefined){
    opt.method='POST'
    if(body instanceof Blob)opt.body=body
    else{opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body)}
  }
  const r=await fetch('api/'+path,opt)
  if(!r.ok){
    const msg=(await r.json().catch(()=>({}))).detail
    if(r.status===401&&path!=='login'){sessionStorage.removeItem('studioToken');sessionStorage.removeItem('change');token='';login()}
    throw Error(typeof msg==='string'?msg:r.status===413?'Dosya çok büyük.':'Bilgileri veya bağlantınızı kontrol edin.')
  }
  return binary?r.blob():r.json()
}
function obj(blob){let url=URL.createObjectURL(blob);urlPool.push(url);return url}
async function hydrate(){for(let x of document.querySelectorAll('[data-asset]')){
  let p=x.dataset.asset;delete x.dataset.asset
  if(S.admin)x.src='api/'+p
  else api(p,undefined,true).then(b=>{if(x.isConnected)x.src=obj(b)}).catch(e=>notify(e.message))
}}
const loginPath=location.pathname.includes('/satranc-review')||location.port==='8071'
function login(change=false){
  reset();S=null
  root.innerHTML=`<div class="login"><form id="authform" class="stack box">${brand}<h1>${change?'Parolanı belirle':'İnceleme alanı'}</h1><p class="muted">${change?'İlk giriş için en az 12 karakterli bir parola seç.':'Bir sayfa ya da sahne seç. Anladığın veya takıldığın yeri bir cümleyle anlat.'}</p>${change?'':'<label>Kullanıcı adı<input name="user" required autocapitalize="none" autocomplete="username"></label>'}<label>${change?'Yeni parola':'Parola'}<input type="password" required minlength="${change?12:1}" autocomplete="${change?'new':'current'}-password" name="pw"></label>${change?'<label>Yeni parola tekrar<input type="password" required name="again" autocomplete="new-password"></label>':''}<button class="btn primary">${change?'Kaydet ve devam et':'Giriş yap'} ${I('next')}</button><details class="joinhint"><summary>İlk giriş ve yardım</summary><p>Davetindeki kullanıcı adını ve geçici parolayı kullan. 24 saat içinde en az 12 karakterlik yeni parolanı iki kez yaz ve <b>Kaydet ve devam et</b>’e dokun.</p><p>Davetin yoksa veya süre dolduysa seni davet eden kişiye özelden yaz. Parolanı kimseyle paylaşma. Kurulum gerekmez.</p><p><a href="https://github.com/talha252/satranc-okur/blob/main/EKIP.md" target="_blank" rel="noopener noreferrer">İlk not ve yardım rehberi</a></p></details></form></div>`
  el('authform').onsubmit=async e=>{
    e.preventDefault();let f=new FormData(e.target),password=f.get('pw')
    try{
      if(change){
        if(password!==f.get('again'))throw Error('Parolalar eşleşmiyor.')
        await api('password',{password});delete sessionStorage.change
      }else{
        let a=await api('login',{name:f.get('user'),password});token=sessionStorage.studioToken=a.token
        if(a.change){sessionStorage.change=1;return login(true)}
      }
      await refresh();page('home')
    }catch(e){notify(e.message)}
  }
}
async function refresh(){S=await api('home')}
function reset(){
  videoEditor?.destroy();videoEditor=null
  reviewPlayer?.destroy();reviewPlayer=null
  clearInterval(clock);clearTimeout(reload);clearTimeout(previewTimer);sequence++
  document.querySelector('.readerPage')?.remove();document.body.classList.remove('no-scroll')
  urlPool.forEach(x=>URL.revokeObjectURL(x));urlPool=[]
  if(modal.open)modal.close()
}
function navigation(){
  return [['home',canEdit()?'Yayın masası':'İncelemeler','Ana sayfa'],
    ...canEdit()?[['media','Sosyal medya'],['calendar','Yayın takvimi']]:[],
    ['tasks','Görevler','Görevler'],['notes',canManage()?'Geri bildirim':'Notlarım','Notlar'],
    ['reader','Okuyucuyu aç','Okuyucu'],['inbox','Bildirimler','Gelenler'],
    ...S.admin?[['users','Ekip']]:[['out','Çıkış yap']]]
}
function shell(title,content,actions='',sub=''){
  reset()
  const unread=S.notes.filter(x=>x.state!=='done').length
  const menu=mobile=>navigation().filter(([, ,m])=>!mobile||m).map(([k,t,m])=>{
    const count=k==='inbox'?workspace.badge():k==='notes'?unread:0
    return `<button class="nav ${tab===k?'active':''}" data-do="nav:${k}">${I(k)}${mobile?m:t}${count?`<i>${count}</i>`:''}</button>`
  }).join('')
  const role=roles[S.role]
  root.innerHTML=`<aside>${brand}<div class="eyebrow">${canEdit()?'Çalışma alanı':'İnceleme alanı'}</div>${menu(false)}
    <div class="account row"><span class="avatar">${h(S.name[0].toLocaleUpperCase('tr'))}</span><div><b>${h(S.name)}</b><small>${role} · ${h(S.version)}</small></div></div></aside>
    <main><div class="mobile split">${brand}<div class="row">${icon('reload','refresh','Yenile')}${icon('menu','menu','Menü')}</div></div>
    <div class="pagehead split"><div><h1>${h(title)}</h1>${sub?`<div class="muted">${h(sub)}</div>`:''}</div>${actions}</div>${content}</main><nav class="bottom">${menu(true)}</nav>`
  window.scrollTo(0,0);hydrate()
}
function hero(){
 let p=live()[0]
 if(!canEdit()){
  const one=live().length===1
  const hint=one?(p.format==='reel'?'İlk yazıyı tek seferde okuyabildin mi?':'İlk olarak ne dikkatini çekti?'):'İlk cümleyi rahatça okuyabiliyor musun?'
  return `<div class="hero"><div><div class="eyebrow">${I('notes')} Bir not bırak · 2 dakika</div><h2>${one?h(p.title):'Satranç Okur'}</h2><p class="teamhint">${hint} <b>Not bırak</b> ile bir cümle yaz ve <b>Gönder</b>’e dokun. İstersen çiz.</p><div class="buttons row wrap">${one?B('view:'+p.id,'Taslağı aç','play','primary'):''}${B('nav:reader','Okuyucuyu aç','reader',one?'':'primary')}</div></div></div>`
 }
 if(!p)return ''
 return `<div class="hero"><img alt="" data-asset="image/${p.scenes[0].image}"><div><div class="eyebrow">${I(p.format)} ${p.format==='reel'?'Mini belgesel':fmt[p.format]} · ${stages[p.phase]}</div><h2>${h(p.title)}</h2><p class="meta">${meta(p)} · Sürüm ${p.version}</p><div class="row wrap buttons">${B('view:'+p.id,'Ön izle','play','primary')}${B('edit:'+p.id,'Düzenle','edit')}</div></div></div>`
}
const section=(text,go,label)=>`<div class="split section"><h2>${h(text)}</h2>${go?`<button class="link row" data-do="${go}">${label}${I('next')}</button>`:''}</div>`
function tiles(ps,large=false){return !ps.length?empty(S.admin?'Burada henüz içerik yok.':'Sana atanmış içerik yok. Okuyucuyu her zaman deneyebilirsin.','media'):`<div class="grid ${large?'large':''}">${ps.map(p=>`<button class="tile" data-do="view:${p.id}"><div class="thumb"><img data-asset="${p.design==='film'?'scene-image/'+p.id+'/'+p.version+'/0':S.admin?'image/'+p.scenes[0].image:'frame/'+p.id+'/'+p.version+'/0'}" alt=""><span class="tag">${I(p.format)} ${fmt[p.format]}</span></div><div class="info"><b>${h(p.title)}</b><div class="split">${pill(p.phase)}<small>${p.format==='reel'?seconds(p)+' sn':p.format==='post'?'4:5':'16:9'}</small></div></div></button>`).join('')}</div>`}
function noteList(a){
 return a.length?`<div class="list">${a.map(n=>`<button class="row item" data-do="note:${n.id}"><div class="thumb"><img alt="" data-asset="notes/${n.id}"></div><div class="expand"><small>${h(n.author)} · ${h(n.title)}</small><b>${h(n.text)}</b><small>${when(n.created)}</small></div>${pill(n.state)}${I('next')}</button>`).join('')}</div>`:empty('Henüz not yok. Yeni ekran işaretleri ve yorumlar burada görünecek.')
}
const tabs=options=>`<div class="tabs">${Object.entries(options).map(([k,v])=>`<button class="${filter===k?'on':''}" data-do="filter:${k}">${v}</button>`).join('')}</div>`
function page(t){
 editing=false;tab=t;current=null
 let admin=canEdit(), add='<div class="v-launch">'+B('video','Video oluştur','media','primary')+B('new','Yeni içerik','add')+'</div>',fresh=icon('reload','refresh','Yenile')
 if(t==='home')shell(admin?'Yayın masası':'İncelemeler',
   (admin?`<div class="v-start"><div><span class="eyebrow">Satranç vs. · Sayı 01</span><h2>İlk videonu hazırla</h2><p>Hazır bir kopyada tek bir başlığı değiştir. Asıl video aynı kalır.</p><div class="row wrap">${B('video','Sayı 01’i düzenle','edit','primary')}${B('blankfilm','Boş başla','add')}</div></div><img alt="" data-asset="image/issue01-jan-timman-1973.jpg"></div>`+workspace.dashboard():hero())+
   `<button class="teamlink" data-do="guide">İlk adımlar ve yardım ${I('next')}</button>`+
   (admin?'':workspace.dashboard())+
   section(admin?'Son içerikler':'İncelemeye açık',admin?'nav:media':'','Tümünü gör')+
   tiles(live().slice(0,admin?4:100))+
   section(canManage()?'Son geri bildirimler':'Notlarım','nav:notes','Tümü')+
   noteList(S.notes.slice(0,3))+workspace.activity(),
   admin?add:fresh,admin?`${live().length} içerik · ${S.notes.filter(n=>n.state!=='done').length} açık not`:'Merhaba, '+S.name)
 if(t==='tasks')return workspace.board()
 if(t==='inbox')return workspace.inbox()
 if(t==='media')shell('Sosyal medya',tabs({all:'Tümü',reel:'Reels',post:'Instagram',x:'X',review:'İncelemede',ready:'Onaylı',archive:'Arşiv'})+tiles(S.projects.filter(p=>filter==='archive'?p.phase==='archive':p.phase!=='archive'&&['all',p.phase,p.format].includes(filter)),true),add,'Kurgula, incelemeye gönder ve dosyalarını indir.')
 if(t==='calendar'){
   let dates=live().filter(p=>p.due).sort((a,b)=>a.due.localeCompare(b.due))
   shell('Yayın takvimi',`<div class="list">${dates.length?dates.map(p=>`<button class="row item" data-do="view:${p.id}">${I(p.format)}<div class="expand"><small>${h(p.due.replace('T',' '))} · ${fmt[p.format]}</small><b>${h(p.title)}</b></div>${pill(p.phase)}</button>`).join(''):empty('Düzenleme ekranında planlanan tarih ve saati seç.','calendar')}</div>`+section('Tarihi belirlenmemiş')+tiles(live().filter(p=>!p.due)),add,'İstanbul saatiyle planlama. Paylaşım manuel yapılır.')
 }
 if(t==='notes')shell(canManage()?'Geri bildirim':'Notlarım',tabs({all:'Tümü',open:'Yeni',working:'İşlemde',done:'Çözüldü',reader:'Okuyucu'})+noteList(S.notes.filter(n=>['all',n.state,n.project].includes(filter))),fresh)
 if(t==='users'&&S.admin){
   shell('Ekip',`<div class="stack smallbox"><div class="box stack"><h3>İnceleme adresi</h3><div class="row"><a class="wraptext" href="${h(S.reviewUrl)}" target="_blank" rel="noopener">${h(S.reviewUrl)}</a>${icon('copyurl','dup','Bağlantıyı kopyala')}</div><p class="muted">Hesabı etkin olan herkes Okur’u açabilir. Editörler tüm içerikleri ve notları görür. Katkıcılar kendi taslaklarıyla onlara açtığın içerikleri düzenler. İnceleyiciler yalnızca atanan sürümleri görür.</p>${B('invite','Davet hazırla','users')}</div><div class="list">${S.users.length?S.users.map(u=>`<div class="item row wrap"><div class="avatar">${h(u.name[0].toUpperCase())}</div><div class="expand"><b>${h(u.name)}</b><small>${roles[u.role]} · ${!u.active?'Devre dışı':u.change?(u.expires<Date.now()/1000?'Süre doldu':'İlk giriş bekleniyor'):'Etkin'}</small></div>${B('role:'+u.name,'Rolü değiştir')}${B('reset:'+u.name,u.active?'Parolayı yenile':'Etkinleştir')}${u.active?B('disable:'+u.name,'Kapat','','danger'):''}</div>`).join(''):empty('İlk ekip üyesini ekle.','users')}</div></div>`,B('adduser','Hesap ekle','add','primary'))
 }
}
function note(n){
 tab='notes';current={note:n.id}
 shell('Not ayrıntısı',`<div class="cols"><a id="zoom" target="_blank" rel="noopener"><img class="noteimg" id="snapshot" alt="İşaretlenmiş ekran" data-asset="notes/${n.id}"></a><div class="stack box"><div class="split">${pill(n.state)}<small>${when(n.created)}</small></div><h2>${h(n.title)}</h2><small>${h(n.author)} · ${h(n.dims)} · ${n.project==='reader'?'Okur '+(readerReleases[n.version]||''):`Sürüm ${n.version} · ${n.frame.toFixed(1)} sn`}</small><small>${h(n.route)}</small><p class="bodytext">${h(n.text)}</p>${canManage()?`<details class="response-form" open><summary>Durum ve yanıt</summary>
  <label>Durum<select id="state">${['open','working','done'].map(a=>`<option ${n.state===a?'selected':''} value="${a}">${stages[a]}</option>`).join('')}</select></label>
  <label>Durumla birlikte yanıt ekle (isteğe bağlı)<textarea id="reply" rows="2" maxlength="2000"></textarea></label>
  ${B('answer:'+n.id,'Yanıtı kaydet','save','primary')}</details>`:''}
  ${workspace.thread(n)}${find(n.project)?B('view:'+n.project,'Güncel sürümü aç','play'):''}</div></div>`,B('nav:notes','Notlar','back'))
 const snap=el('snapshot');snap.onload=()=>el('zoom').href=snap.src;if(snap.complete)el('zoom').href=snap.src
}


function edit(p){
 if(p.design==='film')return editVideo(p)
 draft=structuredClone(p);selected=0;tab='media';editing=true;current=null
 shell(draft.id?'İçeriği düzenle':'Yeni içerik',`<div class="view"><div class="visual editor"><div class="split wide"><span class="subhead">Ön izleme</span><small id="duration"></small></div><img id="proof" alt="Sahne ön izlemesi"><small id="prooflabel">Ön izleme hazırlanıyor…</small></div><div class="stack">
 <div class="box stack"><label>Başlık<input id="title" maxlength="90" value="${h(p.title)}" placeholder="İçerik başlığı"></label>
 <div class="fieldrow"><label>Format<select id="kind">${Object.entries(fmt).map(([k,v])=>`<option value="${k}" ${p.format===k?'selected':''}>${v}${k==='reel'?' · 9:16':k==='post'?' · 4:5':' · 16:9'}</option>`).join('')}</select></label><label>Planlanan zaman<input id="due" type="datetime-local" value="${h(p.due)}"></label></div>
 <label class="row" id="musicrow"><input id="music" type="checkbox" ${p.music?'checked':''}> Özgün müzik</label></div>
 <div class="split"><h2 id="scenehead"></h2>${B('split','Metni böl','edit')}</div>
 <div id="scenes" class="stack tight"></div><div id="addscene">${B('addscene','Sahne ekle','add','wide')}</div>
 <div class="box stack"><label>Paylaşım metni<textarea id="caption" rows="6" maxlength="3000">${h(p.caption)}</textarea></label>
 <small id="count"></small><label>Kaynak<input id="source" maxlength="400" value="${h(p.source)}"></label>
 <label>Görsel ve metin künyesi<textarea id="credits" maxlength="1600">${h(p.credits)}</textarea></label>
 <small>Kaydetmek yeni bir taslak oluşturur ve önceki inceleme erişimini kapatır. Planlama otomatik paylaşım yapmaz.</small>
 ${B('save','Taslağı kaydet','save','primary')}</div></div></div>`, `<div class="row">${icon('cancel','close','Vazgeç')}${B('save','Kaydet','save','primary')}</div>`)
 function collect(){for(const key of ['title','caption','source','credits','due'])draft[key]=el(key).value;draft.music=el('music').checked;el('count').textContent=draft.caption.length+(draft.format==='x'?' / 280':' / 3000')+' karakter'}
 for(const id of ['title','caption','source','credits','due','music'])el(id).oninput=()=>{collect();if(id==='title')proof()}
 el('kind').onchange=e=>{
   let next=e.target.value
   if(next!=='reel'&&draft.scenes.length>1){if(!confirm('Yalnızca ilk sahne kalacak. Devam edilsin mi?')){e.target.value=draft.format;return}draft.scenes.splice(1);selected=0}
   draft.format=next;collect();drawScenes()
 }
 collect();drawScenes()
}
function drawScenes(){
 const multi=draft.format==='reel'
 el('scenehead').textContent=multi?'Sahneler':'Görsel'
 for(let q of [el('addscene'),el('musicrow'),$('[data-do="split"]')])q.style.display=multi?'':'none'
 el('scenes').innerHTML=draft.scenes.map((s,i)=>`<div class="scene ${selected===i?'active':''}" id="s${i}">
 <div class="split"><button class="subhead" data-do="pick:${i}">${multi?('Sahne '+(i+1)):'Ön izle'}</button>${multi?`<div class="row"><input aria-label="Saniye" data-sec="${i}" type="number" min="1" max="30" value="${s.duration}"><small>sn</small>${i?icon('up:'+i,'up','Yukarı'):''}${i<draft.scenes.length-1?icon('lower:'+i,'lower','Aşağı'):''}${draft.scenes.length>1?icon('del:'+i,'close','Sahneyi sil'):''}</div>`:''}</div>
 <div class="row"><button data-do="photo:${i}" title="Görseli değiştir"><img class="pick" alt="Görsel seç" data-asset="image/${s.image}"></button><textarea aria-label="Sahne metni" data-text="${i}" maxlength="200" placeholder="Görselde yer alacak metin">${h(s.text)}</textarea></div></div>`).join('')
 hydrate()
 el('scenes').oninput=e=>{
  const x=e.target,v=x.dataset
  if(v.sec!=null){selected=+v.sec;draft.scenes[selected].duration=Number(x.value)}
  if(v.text!=null){selected=+v.text;draft.scenes[selected].text=x.value}
  proof()
 }
 el('scenes').onfocusin=e=>{let i=e.target.dataset.text;if(i!=null){selected=+i;proof()}}
 proof()
}
function proof(){
 const seq=++sequence;clearTimeout(previewTimer)
 document.querySelectorAll('.scene').forEach((s,i)=>s.classList.toggle('active',selected===i))
 el('duration').textContent=meta(draft)
 previewTimer=setTimeout(async()=>{
  const p=structuredClone(draft);p.title=p.title.trim()||'Satranç Okur';p.scenes.forEach(s=>{s.text=s.text.trim()||p.title});if(p.format==='x')p.caption=''
  try{
   const img=await api('preview?i='+selected,p,true)
   if(seq!==sequence)return
   if(el('proof').src)URL.revokeObjectURL(el('proof').src)
   el('proof').src=obj(img);el('prooflabel').textContent=`${selected+1} / ${p.scenes.length} · ${fmt[p.format]}`
  }catch(e){if(seq===sequence)el('prooflabel').textContent=e.message}
 },260)
}
let idx=0,playing=false
function editVideo(p){
 reset();tab='media';current=null;editing=false
 videoEditor=VideoEditor.open(p)
}
function view(p,index=0){
 if(!p)throw Error('İçerik bulunamadı.')
 editing=false;current=p;idx=index;tab=canEdit()?'media':'home';playing=false
 let htmlMovie=p.design==='film'&&p.job!=='ready'
 let video=p.job==='ready'&&p.format==='reel', many=p.scenes.length>1, controls=''
 if(canManage()){
  controls=`<div class="box stack"><h3>Yayın işlemleri</h3>
  <div class="row wrap buttons">${S.admin?B('share','İncelemeye gönder','users','primary'):''}${p.phase==='ready'?B('phase:draft','Taslağa döndür','edit'):B('phase:ready','Onayla','save')}</div>
  <div class="row wrap buttons">${p.job==='ready'?B('download:poster.jpg',many||video?'Kapak':'Görseli indir','down')+(video?B('download:video.mp4',p.design==='film'?'MP4 indir':'MP4','down')+B('download:captions.srt','SRT','down'):''):B('phase:render',jobText[p.job]||(p.design==='film'?'MP4 oluştur':p.format==='reel'?'Videoyu oluştur':'Görseli oluştur'),'media','wide')}</div>
  <small>Dosyayı indirdikten sonra paylaşım sana ait. Önce künye ve görsel izinlerini kontrol et.</small>
  <div class="split divider"><button class="link row" data-do="duplicate">${I('dup')} Kopyala</button><button class="link" data-do="phase:${p.phase==='archive'?'draft':'archive'}">${p.phase==='archive'?'Taslağa al':'Arşivle'}</button></div></div>`
 }
 shell(p.title,`<div class="view"><div class="visual">${htmlMovie?'<div id="filmDraft"></div>':video?`<video playsinline controls data-asset="media/${p.id}/${p.version}/video.mp4" id="film"></video>`:`<img id="still" alt="Sahne">${many?`<div class="meter" id="dots"></div><div class="row">${icon('previous','back','Önceki')}${B('play','Oynat','play')}<small id="position"></small>${icon('next','next','Sonraki')}</div>`:''}`}
 ${B('mark','Not bırak','edit',S.admin?'':'primary')}</div>
 <div class="stack">${controls}<div class="box stack"><div class="split"><h3>${fmt[p.format]} · Paylaşım metni</h3>${icon('copycaption','dup','Metni kopyala')}</div><div class="bodytext">${h(p.caption||'Metin eklenmedi.')}</div>
 ${p.due?`<small>${h(p.due.replace('T',' '))} · İstanbul</small>`:''}<details><summary>Kaynaklar ve künye</summary><p class="bodytext muted">${h(p.source)}\n${h(p.credits)}</p></details>
 </div><h3>İnceleme notları</h3>${noteList(S.notes.filter(n=>n.project===p.id))}</div></div>`,`<div class="row">${icon('nav:'+tab,'back','Geri')}${canEdit()?B('edit:'+p.id,'Düzenle','edit'):''}</div>`,`${fmt[p.format]} · ${meta(p)} · ${stages[p.phase]} · v${p.version}`)
 if(htmlMovie)reviewPlayer=FilmReview.open(el('filmDraft'),p,index)
 else if(!video)showShot(index)
 if(['running','queued'].includes(p.job)){
  const b=$('[data-do="phase:render"]');if(b)b.disabled=true
  if(htmlMovie && b){
   const poll=async()=>{
    if(current!==p||!b.isConnected)return
    try{
     await refresh();if(current!==p||!b.isConnected)return
     const update=find(p.id)
     if(!update||update.version!==p.version){b.textContent='Sürümü yenile';b.dataset.do='reload';b.disabled=false;return}
     if(update.job==='ready'||update.job==='error'){
       p.job=update.job;b.disabled=false
       b.dataset.do=update.job==='ready'?'download:video.mp4':'phase:render'
       b.textContent=update.job==='ready'?'MP4 indir':'Yeniden dene'
       if(update.job==='ready'){b.insertAdjacentHTML('afterend',B('view:'+p.id,'Videoyu izle','play'));notify('Video hazır. MP4 dosyasını indirebilirsin.')}
       return
     }
     b.textContent='Video hazırlanıyor…';reload=setTimeout(poll,4500)
    }catch(e){if(b.isConnected){b.disabled=false;b.dataset.do='reload';b.textContent='Yeniden kontrol et'}}
   }
   reload=setTimeout(poll,4500)
  }else if(!htmlMovie)reload=setTimeout(async()=>{try{await refresh();if(current===p&&!$('.readerPage')&&!$('.annotator')&&!modal.open)view(find(p.id),idx);else if(current===p)notify('Güncel sürüm için sayfayı yenile.')}catch(e){notify(e.message)}},4500)
 }
}
async function showShot(i){
 clearTimeout(clock)
 const p=current;idx=(i+p.scenes.length)%p.scenes.length
 const img=el('still')
 if(!img)return
 img.dataset.index='-1'
 try{
  let path=`frame/${p.id}/${p.version}/${idx}`, url=obj(await api(path,undefined,true))
  if(!img.isConnected||i>=0&&i<p.scenes.length&&idx!==i)return
  img.src=url;await img.decode()
  if(!img.isConnected||img.src!==url)return
  img.dataset.index=idx
  if(el('dots')){
   el('dots').innerHTML=p.scenes.map((_,j)=>`<button title="Sahne ${j+1}" data-do="jump:${j}" class="${idx===j?'on':''}"></button>`).join('')
   el('position').textContent=`${idx+1} / ${p.scenes.length}`
   $('[data-do="play"]').innerHTML=playing?I('pause')+'Duraklat':I('play')+'Oynat'
   if(playing)clock=setTimeout(()=>{if(idx+1===p.scenes.length){playing=false;showShot(0)}else showShot(idx+1)},p.scenes[idx].duration*1000)
  }
 }catch(e){notify('Sahne açılamadı. Lütfen yenile.')}
}
async function reader(){
 formNavigation()
 const main=document.createElement('div')
 main.className='readerPage'
 main.innerHTML=`<iframe title="Satranç Okur"></iframe><div class="dock split"><div class="row">${icon('exitreader','back','Geri')}<b>Okur</b><small>${readerReleases[readerVersion]}</small></div><div class="row">${icon('uploadscreen','post','Ekran görüntüsü yükle')}${B('capture','Not bırak','edit','primary')}</div></div>`
 document.body.append(main);document.body.classList.add('no-scroll')
 try{const html=await (await api('reader',undefined,true)).text();if(main.isConnected)setupReader(main.querySelector('iframe'),html)}catch(e){main.remove();document.body.classList.remove('no-scroll');throw e}
}
function formNavigation(){if(editing&& !confirm('Kaydedilmemiş düzenlemeler bırakılsın mı?'))throw Error('Düzenlemeye devam edebilirsin.')}
function canvasOf(source){
 let c=document.createElement('canvas'),w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height
 if(!w||!h)throw Error('Ön izleme yükleniyor.')
 let sc=Math.min(1,1600/w,1920/h)
 c.width=w*sc;c.height=h*sc
 c.getContext('2d').drawImage(source,0,0,c.width,c.height)
 return c
}
window.sendReview=async body=>{await api('notes',body);notify('Not gönderildi. Yanıtı Notlar bölümünden takip et.');refresh().catch(()=>{})}
function upload(callback){
 const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/webp,image/png'
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return
  try{if(file.size>24000000)throw Error('En fazla 24 MB.')
   const bitmap=await createImageBitmap(file),canvas=canvasOf(bitmap);bitmap.close();await callback(canvas)
  }catch(e){notify(e.message)}
 };input.click()
}
async function copy(s){try{await navigator.clipboard.writeText(s);notify('Kopyalandı.')}catch(e){popup('Kopyala',`<textarea readonly>${h(s)}</textarea>`)}}
function chooseRole(selected='reviewer'){
 return `<label>Rol<select id="userrole">${['reviewer','contributor','editor'].map(k=>`<option value="${k}" ${selected===k?'selected':''}>${roles[k]}</option>`).join('')}</select></label>
  <div class="stack tight"><small>İnceleyici · Atanan sürümlere not bırakır.</small>
  <small>Katkıcı · İçerik üretir, kendi ve atanan taslakları düzenler.</small>
  <small>Editör · Okuyucu notları dahil tüm geri bildirimleri görür, tüm içerikleri yönetir ve onaylar.</small></div>`
}
function changeUser(name,action){
 if(action==='create')name=el('username').value.trim().toLowerCase()
 if(!/^[a-z0-9_.-]{3,32}$/.test(name))throw Error('3–32 karakter kullan. Örnek: editor.1')
 return api('users',{name,action,role:el('userrole')?.value}).then(async r=>{modal.close();await refresh();page('users')
 if(r.password){
  const s=`${S.reviewUrl}\nKullanıcı adı: ${name}\nGeçici parola: ${r.password}`
  popup('Giriş bilgileri',`<p>İlk giriş 24 saat içinde yapılmalı. Geçici parolayı yalnızca bu kişiye ayrı bir özel mesajla ilet. Bu ekranı paylaşma.</p><textarea rows="5" readonly id="credentials">${h(s)}</textarea>${B('copycred','Yalnızca geçici parolayı kopyala','dup','primary')}`)
 }else notify(action==='role'?'Rol güncellendi.':'Hesap kapatıldı.')})
}


async function command(cmd){
 const [k,a]=cmd.split(':'),i=Number(a)
 if(k==='close')return modal.close()
 if(k==='ws')return workspace.command(cmd)
 if(k==='menu')return popup('Menü',`<small>${h(S.name)} · ${roles[S.role]} · ${h(S.version)}</small>${navigation().filter(([, ,m])=>!m).map(([key,label])=>B('nav:'+key,label,key)).join('')}${B('guide','İlk adımlar ve yardım','reader')}`)
 if(k==='guide')return popup('Ekip rehberi',teamGuide.render(false,S.admin,S))
 if(k==='invite'&&S.admin)return invite()
 if(k==='nav'){
  if(modal.open)modal.close()
  if(a==='reader')return reader()
  formNavigation()
  if(a==='out'){await api('logout',{}).catch(()=>{});sessionStorage.removeItem('studioToken');sessionStorage.removeItem('change');token='';return login()}
  await refresh();filter='all';page(a)
 }
 if(k==='cancel'){formNavigation();page(tab)}
 if(k==='reload'){formNavigation();await refresh();if(current?.id)view(find(current.id));else if(current?.note)note(S.notes.find(n=>n.id===current.note));else page(tab)}
 if(k==='filter'){filter=a;page(tab)}
 if(k==='view')view(find(a))
 if(k==='video'||k==='blankfilm'){
   if(!canEdit())return
   if(k==='blankfilm')return editVideo(VideoEditor.blank())
   try{return editVideo(await api('video-template'))}
   catch(e){if(S)popup('Sayı 01 açılamadı','<p>'+h(e.message)+'</p>'+B('blankfilm','Boş başla','add','primary'));return}
 }
 if(k==='new')edit({title:'',format:'reel',caption:'',music:true,scenes:[{image:'club.jpg',duration:5,text:''}]})
 if(k==='duplicate')edit({...current,id:'',version:0,title:(current.title+' · Kopya').slice(0,90),due:''})
 if(k==='edit')edit(find(a))
 if(k==='pick'){selected=i;proof();if(innerWidth<821)window.scrollTo({top:0,behavior:'smooth'})}
 if(k==='photo'){
  selected=i;popup('Sahne görseli',`<div class="images">${S.images.map(x=>`<button data-do="choose:${x}"><img data-asset="image/${x}" alt="${h(x)}"></button>`).join('')}</div>${B('upload','Kendi görselini yükle','add','primary')}<small>Kullanım iznini doğruladığın görselleri seç.</small>`);hydrate()
 }
 if(k==='choose'){draft.scenes[selected].image=a;modal.close();drawScenes()}
 if(k==='upload')upload(async canvas=>{
  const img=await api('upload',await new Promise(r=>canvas.toBlob(r,'image/jpeg',.94)));S.images.push(img.name);command('choose:'+img.name)
 })
 if(k==='split')popup('Metinden sahne oluştur',`<p>Her paragraf bir sahne olur. Süreleri kelime sayısına göre ayarlar, görselleri sırayla yerleştirir. Mevcut sahneler değişir.</p><textarea id="paste" rows="7" placeholder="Paragrafları boş satırla ayır.">${h(draft.scenes.map(s=>s.text).join('\n\n'))}</textarea>${B('createScenes','Sahneleri oluştur','media','primary')}`)
 if(k==='createScenes'){
   let lines=el('paste').value.trim().split(/\n\s*\n/).filter(Boolean)
   if(!lines.length||lines.length>25||lines.some(x=>x.length>200))throw Error('1–25 paragraf, paragraf başına en fazla 200 karakter.')
   let scenes=lines.map((text,j)=>({text,image:draft.scenes[j%draft.scenes.length].image,duration:Math.min(30,Math.max(3,Math.ceil(text.split(/\s+/).length/2.25)))}))
   if(seconds({scenes})>180)throw Error('Metni 180 saniyeye sığacak şekilde kısalt.')
   draft.scenes=scenes;selected=0;drawScenes();modal.close()
 }
 if(k==='addscene'){
   if(draft.scenes.length>=25)throw Error('En fazla 25 sahne.')
   selected=draft.scenes.push({text:'',image:draft.scenes.at(-1).image,duration:5})-1;drawScenes();$(`[data-text="${selected}"]`).focus()
 }
 if(['del','up','lower'].includes(k)){
  let ss=draft.scenes;selected=k==='del'?Math.max(0,i-1):k==='up'?i-1:i+1
  if(k==='del')ss.splice(i,1);else [ss[selected],ss[i]]=[ss[i],ss[selected]]
  drawScenes()
 }
 if(k==='save'){
   if(!draft.title.trim()||draft.scenes.some(s=>!s.text.trim()||s.duration<1||s.duration>30))throw Error('Başlık, sahne metni ve 1–30 saniyelik süre gerekli.')
   const d=await api('save',draft);await refresh();view(find(d.id));notify('Taslak kaydedildi.')
 }
 if(k==='phase'){
  if(a!=='render'&&(current.phase==='review'||['archive','unshare'].includes(a))&&!confirm(['archive','unshare'].includes(a)?'İnceleyici ve katkıcı atamaları kaldırılsın mı?':'Bu işlem inceleyicilerin taslak erişimini kapatır. Devam edilsin mi?'))return
  const p=await api('action',{id:current.id,version:current.version,action:a});await refresh();view(find(p.id))
 }
 if(k==='download'){
  const link=document.createElement('a');link.href=obj(await api(`media/${current.id}/${current.version}/${a}`,undefined,true));link.download=current.title+'-v'+current.version+'-'+a;link.click()
 }
 if(k==='copycaption')return copy(current.caption)
 if(k==='play'||k==='jump'||k==='previous'||k==='next'){
   playing=k==='play'?!playing:false;showShot(k==='play'?idx:k==='jump'?i:k==='previous'?idx-1:idx+1)
 }
 if(k==='share'){
  const people=S.users.filter(u=>u.active&&u.role!=='editor')
  popup('Ekip üyelerini seç',people.length||current.assigned.length?`<p class="muted">Editörlerin tüm içeriklere erişimi var. Seçtiğin üyeler uygulamada bildirim alır. Yeni sürümde katkıcıların erişimi sürer.</p>${people.map(u=>`<label class="row"><input type="checkbox" name="assign" value="${u.id}" ${current.assigned.includes(u.id)?'checked':''}>${h(u.name)} · ${roles[u.role]}</label>`).join('')}${B('assign','İncelemeye aç','users','primary')}${current.assigned.length?B('phase:unshare','Tüm atamaları kaldır'):''}`:`<p>Önce bir katkıcı veya inceleyici hesabı aç.</p>${B('nav:users','Ekip','users','primary')}`)
 }
 if(k==='assign'){
  const p=await api('action',{id:current.id,version:current.version,action:'review',assigned:[...modal.querySelectorAll('input:checked')].map(x=>x.value)})
  await refresh();view(find(p.id));notify('İçerik incelemeye açıldı.')
 }
 if(k==='mark'){
  if(reviewPlayer)return reviewPlayer.mark()
  playing=false;clearTimeout(clock)
  let source=el('film')||el('still')
  if(source.pause)source.pause()
  if(source.dataset.index==='-1')throw Error('Sahne henüz yüklenmedi.')
  const frame=source.currentTime??seconds({scenes:current.scenes.slice(0,idx)})
  annotate(canvasOf(source),{project:current.id,version:current.version,title:current.title,frame,route:source.pause?'Video · '+frame.toFixed(1)+' sn':'Sahne '+(idx+1)})
 }
 if(k==='capture'){
  const {canvas,route,title}=await captureReader($('.readerPage iframe'))
  annotate(canvas,{project:'reader',version:readerVersion,title,route,frame:0})
 }
 if(k==='uploadscreen')upload(c=>annotate(c,{project:'reader',version:readerVersion,title:'Ekran görüntüsü',route:'Yüklenen görsel',frame:0}))
 if(k==='exitreader'){$('.readerPage')?.remove();document.body.classList.remove('no-scroll');if(!editing&&!current){await refresh();page(tab)}}
 if(k==='note')note(S.notes.find(n=>n.id===a))
 if(k==='answer'){await api('notes/'+a,{state:el('state').value,reply:el('reply').value});await refresh();note(S.notes.find(n=>n.id===a));notify('Yanıt kaydedildi.')}
 if(k==='copyurl')return copy(S.reviewUrl)
 if(k==='copycred')return copy(el('credentials').value.split('Geçici parola: ').pop())
 if(k==='role'&&S.admin)return popup(a+' · Rolü değiştir',chooseRole(S.users.find(m=>m.name===a).role)+`<small>Değişiklik açık oturumları sonlandırır. Parola aynı kalır.</small>${B('setrole:'+a,'Kaydet','save','primary')}`)
 if(k==='setrole'&&S.admin)return changeUser(a,'role')
 if(k==='adduser')popup('Yeni ekip üyesi',`<label>Kullanıcı adı<input id="username" autocomplete="off" placeholder="Örn. editor.1" maxlength="32" autocapitalize="none"></label><small>3–32 karakter. İngilizce harf, rakam, nokta, tire veya alt çizgi.</small>${chooseRole()}${B('create','Geçici parola oluştur','users','primary')}`)
 if(k==='create')await changeUser('',k)
 if(['reset','disable'].includes(k)&&confirm(a+' için açık oturumlar sonlandırılacak. Devam edilsin mi?'))await changeUser(a,k)
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-do]');if(!b||b.disabled)return
 b.disabled=true;try{await command(b.dataset.do)}catch(err){notify(err.message)}finally{b.disabled=false}
})
window.addEventListener('beforeunload',e=>{if(editing){e.preventDefault();e.returnValue=''}})
async function start(){
 if(location.pathname==='/satranc-review')return location.replace('/satranc-review/'+location.search+location.hash)
 if(loginPath&&(!token||sessionStorage.change))return login(!!sessionStorage.change)
 try{
  await refresh()
  page('home')
  if(location.hash==='#video'&&canEdit())await command('video')
 }catch(e){if(!el('authform'))root.innerHTML=`<div class="login"><div class="box stack">${brand}<p>${h(e.message)}</p><a href="./">Yeniden dene</a></div></div>`}
}
start()

// Compose a private handoff on this device. No outbound messaging or passwords.
function invite(){
 const members=S.users.filter(u=>u.active&&(!u.change||u.expires>Date.now()/1000))
 const web=/^https:\/\//i.test(S.reviewUrl) && members.length>0
 popup('Davet hazırla',`<p>Davet yalnızca metin olarak hazırlanır. Her kişiye özelden ilet. Parolayı ayrı gönder.</p>
  <form class="stack tight" id="invite">
   <label>Kime?<select name="person"><option value="">Hesapsız · Mesajla kısa görev</option>${web?members.map(u=>`<option value="${h(u.id)}">${h(u.name)}</option>`).join(''):''}</select></label>
   ${web?'':'<small>Bağlantılı davet için HTTPS inceleme adresi ve etkin bir hesap gerekir. Bu görevi doğrudan mesajla gönderebilirsin.</small>'}
   <label>İçerik<select name="item"></select></label>
   <label>Tek bir görev<textarea required name="task" rows="2" maxlength="350"></textarea></label>
   <label>Yaklaşık süre ve dönüş zamanı<input required name="timing" maxlength="120" value="2 dakika · Müsait olduğunda"></label>
   <label>Yardım için ad ve özel iletişim<input required name="help" maxlength="160" placeholder="Sana nasıl ulaşsın?"></label>
   <label>Hassas konular için ikinci kişi ve iletişim<input name="alternate" maxlength="160" placeholder="İzni olan başka bir kişi"></label>
   <small>İletişim bilgilerini paylaşmak için izin al. İkinci kişi yoksa hassas bildirimleri kimin ele alacağını ekiple belirle.</small>
   <button type="submit" class="btn primary">Daveti ön izle</button>
   <div id="invitation" class="stack tight" hidden></div>
  </form>`)
 const f=el('invite'),{person,task,timing,help,alternate}=f.elements,item=f.elements.namedItem("item"),box=el('invitation')
 function pick(){
   const p=find(item.value)
   task.value=!person.value?'Bu açılışı bir kez oku. Neyi merak ettin veya nerede takıldın? Bir cümle yeter.':
     !p?'Okuyucuyu aç ve ilk paragrafı oku. Yazıyı rahatça takip edebildin mi?':
     p.format==='reel'?'İlk beş saniyeyi izle. Yazıyı tek seferde okuyabildin mi?':
     'Görsele ve metne bak. İlk olarak ne dikkatini çekti?'
 }
 function items(){
   item.innerHTML=!person.value?'<option>Satranç · İlk Adım</option>':
     '<option value="">Satranç Okur</option>'+S.projects.filter(p=>members.find(u=>u.id===person.value)?.role==='editor'||p.assigned.includes(person.value))
     .map(p=>`<option value="${h(p.id)}">${h(p.title)} · Sürüm ${p.version}</option>`).join('')
   pick()
 }
 items()
 person.onchange=items;item.onchange=pick
 f.oninput=()=>box.replaceChildren()
 f.onsubmit=e=>{
   e.preventDefault()
   for(const field of [task,timing,help])if(!field.value.trim()){field.focus();return}
   const user=members.find(u=>u.id===person.value)
   const msg=['Merhaba! Satranç Studio için küçük bir ricam var.',
     user?S.reviewUrl+'\nKullanıcı adın '+user.name+(user.change?'. Geçici parolanı ayrıca ileteceğim. İlk 24 saat içinde kendi parolanı belirle.':''):
       'Kısa videomuz böyle başlıyor.\n“Son hamleden önce saatine mi, tahtaya mı bakarsın?”',
     item.selectedOptions[0].textContent+' · '+timing.value.trim(),task.value.trim(),
     user?'Not bırak’a dokun, bir cümle yaz ve Gönder’e bas. Çizim isteğe bağlı. Yanıtı Notlar bölümünde görebilirsin. Notunu ve ekran görüntünü yönetici ve tüm editörler de görür.':'',
     'Bu mesaja özelden yazıyla veya sesle de dönebilirsin. Taslakları ekip dışında paylaşma.',
     'Yardım için '+help.value.trim(),alternate.value.trim()&&'Hassas konularda özelden ulaşabileceğin diğer kişi · '+alternate.value.trim()
   ].filter(Boolean).join('\n\n')
   box.hidden=false
   box.innerHTML=`<label>Davet metni<textarea rows="8" readonly></textarea></label>${user?'':'<small>Bu davet tek başına yeterli. İstersen İlk Adım PDF’sini de ekle.</small>'}<button type="button" class="btn">Daveti kopyala</button><div role="status"></div>`
   const out=box.querySelector('textarea');out.value=msg
   box.querySelector('button').onclick=()=>teamGuide.copyMessage(msg,box.querySelector('[role=status]'))
   out.focus();box.scrollIntoView({block:'nearest'})
 }
}
