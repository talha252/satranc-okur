'use strict'
// Public shell. No sign-in, privileged cookies, private routes or account data.
const S={images:[], projects:[]}
let editing=false, editor=null, urlPool=[], notifyTimer, original, originals=[]
const seconds=p=>Number(p.scenes.reduce((n,s)=>n+s.duration,0).toFixed(2))
const when=x=>new Date(x*1000).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const icon=(cmd,k,title)=>`<button type="button" data-close class="icon" aria-label="${title}">${I(k)}</button>`
const $=s=>document.querySelector(s), el=id=>document.getElementById(id), root=el('app'), modal=el('modal'), toast=el('toast')
const h=s=>String(s??'').replace(/[&<>]/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[a])).replaceAll('"','&quot;').replaceAll("'","&#39;")
const paths={tasks:"M3 4h18v16H3zM9 4v9M15 4v13",inbox:"M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9M10 21h4",menu:"M3 6h18M3 12h18M3 18h18",home:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",media:"M3 4h18v16H3z M3 9h18 M7 4l3 5m4-5 3 5M10 12l5 2.5-5 2.5z",notes:"M20 16a2 2 0 0 1-2 2H9l-6 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z M7 8h9m-9 5h5",users:"M12 20v-2a5 5 0 0 0-10 0v2M7 11a4 4 0 1 1 .01 0M16 4a4 4 0 0 1 0 7M16 14q6 0 6 6",reader:"M12 6Q6 2 2 5v15q5-3 10 0 5-3 10 0V5q-5-3-10 1v14",add:"M12 4v16M4 12h16",play:"M6 3l14 9-14 9z",edit:"M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z",back:"M20 12H4m7-7-7 7 7 7",next:"M4 12h16m-7-7 7 7-7 7",close:"M5 5l14 14M5 19 19 5",save:"M5 12l5 5L20 6",out:"M12 3H4v18h8M9 12h12m-6-6 6 6-6 6",down:"M12 3v13M6 10l6 6 6-6M4 17v4h16v-4",dup:"M8 8h13v13H8zM16 4V3H3v13h1",up:"M5 15l7-7 7 7",lower:"M5 9l7 7 7-7",post:"M3 3h18v18H3zM3 17l6-6 7 7 5-5M15 8a1 1 0 1 0 0 .01",reel:"M21 6v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3M10 8l6 4-6 4z",x:"M3 3h5l13 18h-5zM4 21l7-8m3-4 6-6",calendar:"M3 5h18v16H3zM3 10h18M7 3v5m10-5v5",refresh:"M21 4v6h-6m6 0A9 9 0 1 0 19 18",send:"M2 11l19-8-7 18-3-7zM11 14 21 3",pause:"M8 5v14M16 5v14"}
const I=k=>k?`<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`:''
function notify(msg){clearTimeout(notifyTimer);(modal.open?modal:document.body).append(toast);toast.textContent=msg;toast.className='show';notifyTimer=setTimeout(()=>toast.className='',3600)}
function popup(title,html){if(modal.open)modal.close();modal.innerHTML=`<div class="stack"><div class="split"><h2>${h(title)}</h2>${icon('close','close','Kapat')}</div>${html}</div>`;modal.showModal()}
function obj(blob){let url=URL.createObjectURL(blob);urlPool.push(url);return url}
function formNavigation(){if(editing&& !confirm('Kaydedilmemiş düzenlemeler bırakılsın mı?'))throw Error('Düzenlemeye devam edebilirsin.')}
const imageAsset=/^[0-9a-f]{32}\.jpg$/
async function staticFile(path,json=false){
  const reply=await fetch(path,{credentials:'omit'})
  if(!reply.ok)throw Error('Dosya açılamadı. İnternet bağlantını kontrol et.')
  return json?reply.json():reply.blob()
}

async function api(path,body){
  if(path==='save')return LocalProjects.save(body)
  if(path==='upload')return LocalProjects.upload(body)
  if(path==='video-template')return structuredClone(original)
  if(path==='video-music')return staticFile('assets/full.flac')
  if(path.startsWith('versions/'))return LocalProjects.versions(path.slice(9))
  if(path.startsWith('image/')){
    const name=path.slice(6)
    if(imageAsset.test(name))return LocalProjects.image(name)
    if(originals.includes(name))return staticFile('assets/'+name)
  }
  throw Error('Dosya bu projede bulunamadı.')
}

async function refresh(){
  const [docs,photos]=await Promise.all([LocalProjects.list(),LocalProjects.images()])
  S.projects=docs
  S.images=[...originals,...photos]
}
function hydrate(){
  for(const image of modal.querySelectorAll('img[data-asset]')){
    const path=image.dataset.asset
    delete image.dataset.asset
    api(path).then(data=>{if(image.isConnected)image.src=obj(data)}).catch(()=>{image.alt='Fotoğraf eksik'})
  }
}
function upload(callback){
  const input=document.createElement('input')
  input.type='file';input.accept='image/jpeg,image/png,image/webp'
  input.onchange=async()=>{
    const file=input.files[0]
    if(!file)return
    try{
      if(file.size>24000000||!['image/jpeg','image/png','image/webp'].includes(file.type))
        throw Error('24 MB veya daha küçük bir JPG, PNG ya da WebP seç.')
      const image=await createImageBitmap(file)
      const canvas=document.createElement('canvas')
      const scale=Math.min(1,1920/Math.max(image.width,image.height))
      canvas.width=Math.max(1,Math.round(image.width*scale))
      canvas.height=Math.max(1,Math.round(image.height*scale))
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
      image.close();await callback(canvas)
    }catch(e){notify(e.message)}
  }
  input.click()
}

function editVideo(doc){
  if(modal.open)modal.close()
  editor?.destroy()
  urlPool.forEach(url=>URL.revokeObjectURL(url));urlPool=[]
  editing=false
  editor=VideoEditor.open(doc,PublicExport)
}
function switchTo(doc){
  try{formNavigation();editVideo(doc)}catch(e){notify(e.message)}
}
async function projects(){
  await refresh()
  popup('Projelerim',
    '<small>Taslaklar yalnızca bu cihazın bu tarayıcısında saklanır. Site verilerini temizlersen silinir.</small>'+
    '<button class="btn primary" data-template>Sayı 01’in yeni kopyasını aç</button>'+
    (S.projects.length?S.projects.map((p,i)=>`<div class="local-row">
       <button data-open="${i}"><img alt="" data-asset="image/${h(p.scenes[0].image)}">
       <span><b>${h(p.title)}</b><small>${when(p.edited)} · Sürüm ${p.version}</small></span></button>
       <button class="danger" data-delete="${i}" aria-label="${h(p.title)} taslağını sil">Sil</button>
     </div>`).join(''):'<p>Henüz bir taslak kaydetmedin. Düzenlediğin videoyu daha sonra açmak için üstteki <b>Kaydet</b> düğmesine dokun.</p>'))
  hydrate()
  modal.querySelector('[data-template]').onclick=()=>switchTo(structuredClone(original))
  for(const b of modal.querySelectorAll('[data-open]')){
    const doc=S.projects[+b.dataset.open]
    b.onclick=()=>switchTo(doc)
  }
  for(const b of modal.querySelectorAll('[data-delete]')){
    const doc=S.projects[+b.dataset.delete]
    b.onclick=async()=>{
      if(!confirm('“'+doc.title+'” ve bu tarayıcıdaki tüm sürümleri silinsin mi?'))return
      try{
        await LocalProjects.remove(doc.id)
        if(editor?.projectId?.()===doc.id)editVideo(structuredClone(original))
        await projects()
      }catch(e){notify(e.message)}
    }
  }
}

function help(){
  popup('Video Studio',`<div class="stack">
    <p><b>1 · Bir sahne seç.</b> Ön izlemenin altındaki bir resme dokun. Başlığı değiştir ya da süreye bir saniye ekle.</p>
    <p><b>2 · Oynat ve kaydet.</b> Taslağı aynı tarayıcıdaki Projelerim bölümünden tekrar açabilirsin. Paylaşılan cihazlarda aynı tarayıcıyı kullananlar da bu kayıtları görebilir.</p>
    <p><b>3 · MP4 oluştur.</b> Onay verdiğinde sadece filmdeki sahneler, seçtiğin görseller ve müzik ayarları geçici olarak sunucuya gönderilir. Sosyal medyada paylaşım yapılmaz.</p>
    <p>Fotoğraf ve yazıları kullanma iznin olduğundan emin ol. Kişisel veya gizli bilgi ekleme.</p>
    <a href="https://github.com/talha252/satranc-okur/blob/main/docs/VIDEO.md" target="_blank" rel="noopener noreferrer">Adım adım rehber</a>
    <a href="https://github.com/talha252/satranc-okur/blob/main/media/issue-01/Satranc-vs-Sayi-01-Kunye.txt" target="_blank" rel="noopener noreferrer">Sayı 01 · Kaynaklar ve kullanım koşulları</a>
    <small>Satranç vs. için bağımsız çalışma. Derginin resmî uygulaması değildir.</small></div>`)
}
document.addEventListener('click',e=>{if(e.target.closest('[data-close]'))modal.close()})
window.addEventListener('beforeunload',e=>{if(editing){e.preventDefault();e.returnValue=''}})
el('how').onclick=help
el('start-blank').onclick=()=>switchTo(VideoEditor.blank())
el('your-projects').onclick=()=>projects().catch(e=>notify(e.message))
async function start(){
  try{
    original=await staticFile('issue01.json',true)
    originals=[...new Set(['club.jpg',...original.scenes.map(s=>s.image)])]
    S.images=originals
    await refresh().catch(e=>notify(e.message))
    editVideo(structuredClone(original))
    PublicExport.resume()
  }catch(e){
    root.innerHTML='<p class="opening">Video açılamadı. <a href="./">Tekrar dene</a></p>'
    notify(e.message)
  }
}
start()
