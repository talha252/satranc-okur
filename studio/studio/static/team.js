/* Same Turkish first steps in the private workspace and the handout. */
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
  function render(offline=false, admin=false) {
    const path=offline ?
      'Kaydet’e dokun. <b>Metni kopyala</b> veya çizim için <b>Notu indir</b>. Metni ya da dosyayı daveti gönderen kişiye özelden ilet. Sekmeyi yenilersen ya da kapatırsan buradaki notlar silinir.' :
      '<b>Gönder</b> ile notun ve ekrandaki görüntü yöneticiye ulaşır. Durumu ve yanıtı görmek için <b>Notlarım</b> bölümünü yeniden aç (telefonda <b>Notlar</b>) ve notuna dokun. Otomatik bildirim yok.'
    return `<section class="team" aria-label="Ekip rehberi">
      <details><summary>İlk notumu nasıl bırakırım?</summary>
      <ol><li>Bir sayfayı veya taslağı aç. İlk cümle anlaşılır mı?</li>
      <li><b>Not bırak</b> ile ekranı durdur. Bir cümle yaz. İstersen ok çiz. Görüntüde özel bilgi olmadığını kontrol et.</li>
      <li>${path}</li></ol>
      <p class="quote">“İlk beş saniyede son kelimeyi okuyamadım.”</p>
      ${offline ? '' : '<p>Beklediğin taslak yoksa davet edenden güncel sürümü hesabına açmasını iste.</p>'}
      </details>
      ${choices.map(([title,desc,label,example],i)=>`<details><summary>${title}</summary>
        <form class="stack tight" data-suggest="${i}">
        <p>${desc}</p>
        <label>${label}<textarea required maxlength="1600" name="suggestion" placeholder="${example}"></textarea></label>
        <label>Kaynak veya bağlantı (isteğe bağlı)<input name="source" maxlength="500"></label>
        <button class="btn" type="submit">Mesajı kopyala</button>
        <small>Mesajı daveti gönderen kişiye özelden ilet. Burada kaydedilmez veya gönderilmez.</small>
        <div role="status"></div></form></details>`).join('')}
      ${admin?'<details><summary>Yeni birini ekibe kat</summary><p><b>İnceleyiciler</b> (telefonda <b>Ekip</b>) → <b>Hesap ekle</b>. Geçici parolayı ayrı ve özel ilet. Taslağı <b>İncelemeye gönder</b> ile kişiye aç. Ekip ekranında <b>Davet hazırla</b> ile bir görev ve bir yardım kişisi belirle. Mümkünse hassas konular için ikinci kişiyi ekle.</p><p>Notu aldığını bildir. <b>Geri bildirim</b> ekranında sorumluyu ve bir sonraki adımı yaz. Değişen sürümü tekrar aç ve haber ver. Yayından önce kaynakları, izinleri ve katkı sahibinin ad tercihini kontrol et.</p></details>':''}
      ${help}
      ${offline?'':'<p><a class="teamlink" href="https://github.com/talha252/satranc-okur/blob/main/docs/README.md" target="_blank" rel="noopener noreferrer">Rehberler ve telefon PDF’si</a></p>'}</section>`
  }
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
