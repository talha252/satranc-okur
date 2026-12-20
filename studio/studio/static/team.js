/* The exercise stays inside the dialog. Only real Studio actions use the network. */
window.teamGuide = (() => {
  const help = `<details><summary>Yardım ve ekip ilkeleri</summary>
    <p><b>Takıldın mı?</b> Daveti gönderen kişiye özelden “Şu adımda kaldım…” diye yaz veya sesli mesaj bırak. Yazdığın adımı birlikte deneyebilirsiniz. Ara vermek ya da başka bir görev istemek serbest.</p>
    <p><b>İşe odaklan.</b> “Bu da ne?” yerine “İlk cümlede kimin oynadığını anlayamadım” de. Her soru değerli. İyi çalışan kısmı da söyle.</p>
    <p><b>Özel tut.</b> Parolanı paylaşma. Taslakları ve ekran görüntülerini gruba veya sosyal medyaya koyma. Kaynağı belirt, adını nasıl yazmamızı istediğini söyle. İzin almadan başkasının sözlerini ya da görüntüsünü yayımlama.</p>
    <p><b>Rahatsız mı oldun?</b> Davetteki sorumluya veya diğer güvenilir kişiye özelden ulaş. Yöneticiyle ilgili bir durumsa Studio’ya not yazma, diğer kişiye ulaş. Bildirim yapan kişiye baskı kabul edilmez.</p>
  </details>`
  const choices = [
    ['Fikir veya düzeltme öner', 'Yazı, video ya da sosyal medya için bir fikir yeter. Varsa bağlantıyı da ekle.', 'Önerim', 'Beraberlik için bir soru hazırlayalım.'],
    ['Yayına hazırlığa yardım et', 'Bir noktayı kontrol et. İsim, tarih, kaynak, görsel izni veya altyazı olabilir. Emin değilsen bunu belirt. Yayın kararını editör verir.', 'Yayın kontrolü', 'İlk sahnenin metnini okuyabildim. Fotoğrafın yılı ayrıca belirtilse iyi olur.']
  ]
  const roles = {
    reviewer: ['İnceleyici','Bir sayfa veya sana açılan bir taslak seç. Bir cümle yazman yeter.'],
    contributor: ['Katkıcı','Sana açılan taslaklarda metin ve görseller üzerinde çalış.'],
    editor: ['Editör','Tüm projeleri ve geri bildirimleri incele, işleri paylaştır ve içeriği onayla.'],
    admin: ['Yönetici','İçerikleri, görevleri ve ekip üyelerinin erişimini yönet.']
  }
  function exercise(state,role) {
    const sent=(state.notes||[]).find(n=>n.author===state.name)
    const project=(state.projects||[]).find(p=>p.phase==='review'&&/^[a-f0-9]{24}$/.test(p.id))
    return `<div class="learn-start">
      <p class="learn-role"><b>${roles[role][0]}</b> ${roles[role][1]}</p>
      <div class="learn-practice">
        <div class="learn-progress"><span>Alıştırma</span><progress max="3" value="${sent?3:1}" aria-label="Alıştırma adımı"></progress><span aria-live="polite">${sent?3:1} / 3</span></div>
        <div data-stage="1" ${sent?'hidden':''}>
          <h3 tabindex="-1">İlk notunu burada dene</h3>
          <p class="learn-sample">Son hamleden önce saatine mi, tahtaya mı bakarsın?</p>
          <p>Bu girişte neyi merak ettin?</p>
          <button type="button" class="btn primary" data-learn="start">Not bırak</button>
        </div>
        <div data-stage="2" hidden>
          <label>Bir cümle yaz<textarea name="practice" maxlength="500" rows="2" autocomplete="off" placeholder="İlk cümlede…"></textarea></label>
          <button type="button" class="link" data-learn="sample">Örnek bir cümle kullan</button>
          <button type="button" class="btn primary" data-learn="check">Notumu ön izle</button>
        </div>
        <div data-stage="3" ${sent?'':'hidden'}>
          <h3 tabindex="-1">${sent?'İlk notunu gönderdin':'Alıştırma tamam'}</h3>
          <p class="quote" hidden></p>
          <p>${sent?'Notlar bölümünde konuşmayı açabilir, bir yanıt yazabilirsin.':'Şimdi gerçek bir sayfada <b>Not bırak</b>’a dokun. Görüntüyü kontrol et ve hazır olduğunda <b>Gönder</b>’e bas.'}</p>
          ${sent?'<button type="button" class="btn primary" data-do="nav:notes">Notları aç</button>':''}
          <button type="button" class="link" data-learn="retry">Tekrar dene</button>
        </div>
        <small>Alıştırmada yazdıkların kaydedilmez ve gönderilmez.</small>
      </div>
      <div class="learn-open">
        <button type="button" class="btn" data-do="nav:reader">Okuyucuyu aç</button>
        ${project?`<button type="button" class="btn" data-do="view:${project.id}">Taslağı aç</button>`:''}
      </div>
    </div>`
  }
  function topics(role) {
    const manager=role==='admin'||role==='editor'
    return `<details><summary>Ana sayfa ve proje ilerlemesi</summary>
      <p>${role==='reviewer'?'Hangi taslakların yeni not beklediğini görmek için <b>Not bekliyor</b>’a dokun. <b>Not bıraktığın</b> sadece açık taslakların güncel sürümlerini sayar.':'<b>İncelemede</b> ile görüş bekleyen içerikleri, <b>Onaylanan</b> ile etkin içeriklerin hangi aşamada olduğunu gör.'}</p>
      <p><b>Açık görev</b> tamamlanmamış işleri gösterir. <b>Son hareketler</b> bölümünde erişebildiğin işlerde nelerin değiştiğini takip et.</p>
    </details>
    <details><summary>Yanıtlar, etiketler ve bildirimler</summary>
      <p>Bir notu aç. Belirli bir yoruma karşılık vermek için o yorumun altındaki yanıt düğmesini kullan. Konuşmaya erişimi olan birinin dikkatini çekmek için <b>@</b> ile kullanıcı adını yaz. Örneğin <b>@admin</b> yöneticiyi etiketler.</p>
      <p>Yeni yanıtları ve senden bahsedilen yorumları telefonda <b>Gelenler</b>, bilgisayarda <b>Bildirimler</b> bölümünde bulursun. Yeni bildirimler uygulama içinde görünür.</p>
      <p>Notun durumu <b>Yeni</b>, <b>İşlemde</b> veya <b>Çözüldü</b> olabilir. Sorun devam ederse aynı konuşmaya ayrıntı ekle.</p>
      <button class="btn" type="button" data-do="nav:inbox">Bildirimleri aç</button>
    </details>
    <details><summary>Görev panosu ve son tarihler</summary>
      <p><b>Görevler</b> bölümünde işlerin hangi aşamada olduğunu görürsün. Bir kartın üzerindeki sorumluya ve son tarihe bak. ${manager?'Yeni bir görev açarken yapılacak işi tek cümleyle belirt, projeyi ve sorumluyu seç.':''}</p>
      <p>Kanban panosunda bir kartın altındaki <b>Devam ediyor</b> düğmesine dokun. İşi bitirdiğinde <b>Tamamlandı</b>’yı seç. Zaman yetmeyecekse editöre haber ver. Görevin son tarihi ile içeriğin yayın tarihi farklı olabilir.</p>
      <button class="btn" type="button" data-do="nav:tasks">Görevleri aç</button>
    </details>
    <details><summary>Kim neyi görebilir?</summary>
      <p><b>İnceleyici</b> okuyucuyu ve kendisine açılan taslakları inceler. <b>Katkıcı</b> ayrıca içerik oluşturur ve kendisine açılan taslakları düzenler. İkisi de kendi notlarını ve bu notlardaki yanıtları görür.</p>
      <p><b>Editör</b> tüm projeleri, görevleri ve okuyucu dâhil tüm notları görebilir. <b>Yönetici</b> ayrıca hesaplara, inceleme erişimine ve sistem ayarlarına karar verir.</p>
      <p>Özel bir durumu bildirmek için not bırakma. Davetindeki destek kişisine özelden yaz.</p>
    </details>
    <details><summary>Şifre, giriş ve görüntü sorunları</summary>
      <p>Geçici parolanın süresi 24 saat. Süre dolduysa veya yeni parolanı unuttuysan davet edenden yenisini iste. Parolanı kimseye gönderme.</p>
      <p>Okuyucuda görüntü yanlış çıktıysa notu göndermeden kapat. Telefonda ekran görüntüsü al ve özel bilgileri kırp. Okuyucunun altındaki görsel düğmesiyle bu dosyayı seç.</p>
    </details>
    ${role==='reviewer'?'':`<details><summary>Taslağı ve sahneleri düzenle</summary>
      <p>İçeriği aç, <b>Düzenle</b>’ye dokun. Ön izlemede metni ve görseli kontrol et. Bir videoda sahneyi, süresini ve metnini birlikte gözden geçir.</p>
      <p>Kaynak ve künye bilgilerini tamamla. <b>Kaydet</b> yeni bir sürüm oluşturur ve inceleyicilerin erişimini kapatır. Katkıcılar çalışmaya devam edebilir.</p>
    </details>`}
    ${manager?`<details><summary>Onay ve yayın kontrolü</summary>
      <p>Notları ve ilgili sürümü karşılaştır. Neyi değiştirdiğini veya neden değiştirmediğini yaz. Açık işleri görev panosuna ekle.</p>
      <p>İsim, tarih, altyazı, kaynak ve kullanım izinlerini son kez kontrol et. <b>Onayla</b> incelemeyi kapatır. Sosyal medya paylaşımı ayrıca yapılır.</p>
    </details>`:''}
    ${role==='admin'?`<details><summary>Yeni birini ekibe kat</summary>
      <p>Telefonda <b>Menü</b>’ye dokun. <b>Ekip</b> ekranından <b>Hesap ekle</b>’yi seç. İlk kez görüş bildirecek biri için inceleyici rolü yeterli. Taslağı <b>İncelemeye gönder</b> ile kişiye aç.</p>
      <p><b>Davet hazırla</b> ile tek bir görev ve bir yardım kişisi belirle. Mümkünse hassas konular için ikinci bir kişi ekle. Daveti özelden, geçici parolayı ayrı bir mesajla ilet.</p>
      <button class="btn" type="button" data-do="nav:users">Ekip ekranını aç</button>
    </details>
    <details><summary>Yedekleme ve geri yükleme</summary>
      <p>Yedekler hesapları ve özel notları içerir. Bunları çevrimiçi formlara veya GitHub’a yükleme. Geri yüklemeyi önce ayrı ve boş bir klasörde doğrula.</p>
      <p><a href="https://github.com/talha252/satranc-okur/blob/main/studio/RECOVERY.md" target="_blank" rel="noopener noreferrer">Sunucuda yedekleme ve kurtarma adımları</a></p>
    </details>`:''}`
  }
  function render(offline=false, admin=false, state={}) {
    const role=admin?'admin':['contributor','editor'].includes(state.role)?state.role:'reviewer'
    const path=offline ?
      'Kaydet’e dokun. <b>Metni kopyala</b> veya çizim için <b>Notu indir</b>. Metni ya da dosyayı daveti gönderen kişiye özelden ilet. Sekmeyi yenilersen ya da kapatırsan buradaki notlar silinir.' :
      '<b>Gönder</b> ile notun ve görüntü birlikte kaydedilir. Çizim yapmasan bile görüntü eklenir. Yönetici ve editörler notunu görebilir. Notlar bölümünden yanıtları takip et.'
    return `<section class="team" aria-label="Ekip rehberi">
      ${offline?'':exercise(state,role)+`<label class="learn-search">Rehberde ara
        <input type="search" placeholder="Örn. görev, şifre, bildirim" maxlength="100" autocomplete="off">
        <span role="status"></span></label>`}
      <details><summary>İlk notumu nasıl bırakırım?</summary>
      <ol><li>Bir sayfayı veya taslağı aç. İlk cümle anlaşılır mı?</li>
      <li><b>Not bırak</b> ile ekranı durdur. Bir cümle yaz. İstersen ok çiz. Görüntüde özel bilgi olmadığını kontrol et.</li>
      <li>${path}</li></ol>
      <p class="quote">“İlk beş saniyede son kelimeyi okuyamadım.”</p>
      ${offline ? '' : '<p>Beklediğin taslak yoksa davet edenden güncel sürümü hesabına açmasını iste.</p>'}
      </details>
      ${offline?'':topics(role)}
      ${choices.map(([title,desc,label,example],i)=>`<details><summary>${title}</summary>
        <form class="stack tight" data-suggest="${i}">
        <p>${desc}</p>
        <label>${label}<textarea required maxlength="1600" name="suggestion" placeholder="${example}"></textarea></label>
        <label>Kaynak veya bağlantı (isteğe bağlı)<input name="source" maxlength="500"></label>
        <button class="btn" type="submit">Mesajı kopyala</button>
        <small>Mesajı daveti gönderen kişiye özelden ilet. Burada kaydedilmez veya gönderilmez.</small>
        <div role="status"></div></form></details>`).join('')}
      ${help}
      ${offline?'':'<p><a class="teamlink" href="https://github.com/talha252/satranc-okur/blob/main/docs/README.md" target="_blank" rel="noopener noreferrer">Rehberler ve telefon PDF’si</a></p>'}</section>`
  }
  // Support Turkish and plain Latin keyboards, including dotted and dotless i.
  const fold=text=>text.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ı','i')
  document.addEventListener('input',e=>{
    if(!e.target.matches('.learn-search input'))return
    const guide=e.target.closest('.team'), query=fold(e.target.value.trim())
    const terms=query.split(/\s+/)
    let count=0
    guide.querySelectorAll('details').forEach(topic=>{
      const index=fold(topic.textContent)
      topic.hidden=!terms.every(word=>index.includes(word))
      if(!topic.hidden)count++
    })
    guide.querySelector('.learn-start').hidden=!!query
    guide.querySelector('.learn-search [role=status]').textContent=!query?'':count
      ?count+' konu bulundu. Başlığa dokunarak açabilirsin.'
      :'Konu bulunamadı. Daha kısa bir kelime dene veya davet edene özelden yaz.'
  })
  document.addEventListener('click',e=>{
    const action=e.target.closest('.team button')
    if(!action)return
    // Let the normal Studio command handler navigate once the guide is closed.
    if(action.dataset.do)return action.closest('dialog')?.close()
    const box=action.closest('.learn-practice')
    if(!box)return
    const field=box.querySelector('[name=practice]')
    function step(number) {
      box.querySelectorAll('[data-stage]').forEach(el=>el.hidden=Number(el.dataset.stage)!==number)
      box.querySelector('progress').value=number
      box.querySelector('[aria-live]').textContent=number+' / 3'
      box.querySelector('[data-stage]:not([hidden]) :is(h3,textarea)').focus()
    }
    switch(action.dataset.learn) {
      case 'start':
        return step(2)
      case 'sample':
        field.value='İlk soruyu okuyunca oyuncunun kaç saniyesi kaldığını merak ettim.'
        field.focus()
        return
      case 'check': {
        if(!field.value.trim()){
          field.setCustomValidity('Bir cümle yaz veya örneği kullan.')
          field.reportValidity()
          field.setCustomValidity('')
          return
        }
        const preview=box.querySelector('.quote')
        preview.textContent=field.value.trim()
        preview.hidden=false
        box.querySelector('[data-stage="3"] h3').textContent='Alıştırma tamam'
        return step(3)
      }
      case 'retry':
        field.value=''
        return step(1)
    }
  })
  async function copyMessage(text, target) {
    target.replaceChildren()
    try {
      await navigator.clipboard.writeText(text)
      target.textContent='Kopyalandı. Şimdi özel bir mesaja yapıştırıp iletebilirsin.'
    } catch {
      const field=document.createElement('textarea')
      field.readOnly=true
      field.rows=5
      field.setAttribute('aria-label','Kopyalanacak metin')
      field.value=text
      target.append('Metne basılı tut ve Kopyala’yı seç.',field)
      field.focus()
      field.select()
    }
  }
  document.addEventListener('submit',e=>{
    const f=e.target.closest('[data-suggest]')
    if(!f)return
    e.preventDefault()
    const msg=f.elements.suggestion.value.trim(), src=f.elements.source.value.trim()
    if(!msg) return f.elements.suggestion.focus()
    copyMessage(['Satranç Studio · '+choices[f.dataset.suggest][2],msg,src && 'Kaynak · '+src].filter(Boolean).join('\n'),f.querySelector('[role=status]'))
  })
  return {render,copyMessage}
})()
