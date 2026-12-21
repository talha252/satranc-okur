/* Review a saved revision before it has a rendered MP4. */
(() => {
  'use strict'

  const asData = blob => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

  // A foreignObject cannot fetch its own assets. Include only the film's
  // local styles, fonts and the one or two images visible at this instant.
  async function filmStyles() {
    const sheet = Array.from(document.styleSheets).find(s =>
      s.href && new URL(s.href).pathname.endsWith('/film.css'))
    // cssRules drops font shorthands using var() in Chromium.
    const source = await fetch(sheet.href)
    if (!source.ok) throw Error('Video biçimi yüklenemedi.')
    const css = await source.text()
    const fonts = [...css.matchAll(/url\(["']?(fonts\/[\w-]+\.woff2)["']?\)/g)]
    const data = await Promise.all(fonts.map(async ([,path]) => {
      const res = await fetch(new URL(path, sheet.href))
      if (!res.ok) throw Error('Yazı tipi alınamadı.')
      return asData(await res.blob())
    }))
    return fonts.reduce((out, [pattern], i) => out.replace(pattern, 'url("' + data[i] + '")'), css)
  }

  // The font files and CSS are common to every note. Cache only these public
  // resources, never the images belonging to a particular revision.
  let styles
  // Some mobile browsers disallow reading foreignObject pixels. Render the
  // unscaled stage there and bake object-fit into the visible photos because
  // html2canvas doesn't implement object-fit or transformed crop coordinates.
  async function rasterFallback(screen, width, height) {
    const source = screen.querySelector('.film-stage')
    const stage = source.cloneNode(true)
    stage.querySelectorAll('.film-card').forEach(card => {
      if (card.style.display === 'none') card.remove()
    })
    for (const item of stage.querySelectorAll('.film-card')) {
      const photo = source.children[Number(item.dataset.filmIndex)].querySelector('.film-photo')
      const img = photo.querySelector('img')
      const pixels = document.createElement('canvas')
      const w = pixels.width = photo.clientWidth, h = pixels.height = photo.clientHeight
      const style = getComputedStyle(img)
      const [fx,fy] = style.objectPosition.split(' ').map(v => parseFloat(v)/100)
      const fit = style.objectFit === 'contain' ? Math.min : Math.max
      const zoom = style.transform === 'none' ? 1 : new DOMMatrixReadOnly(style.transform).a
      const factor = fit(w/img.naturalWidth, h/img.naturalHeight) * zoom
      const dw = img.naturalWidth * factor, dh = img.naturalHeight * factor
      pixels.getContext('2d').drawImage(img, (w-dw)*fx, (h-dh)*fy, dw, dh)
      item.querySelector('img').replaceWith(pixels)
    }
    stage.lang = 'tr'
    Object.assign(stage.style, {position:'fixed',top:'0',left:-width+'px',transform:'none'})
    document.body.append(stage)
    try {
      return await window.html2canvas(stage, {logging:false, width,height,scale:1})
    } finally {
      stage.remove()
    }
  }

  async function snapshot(screen, aspect, pictures) {
    const [width,height] = StudioFilm.size(aspect)
    try {
      const frame = screen.querySelector('.film-viewport').cloneNode(true)
      frame.querySelectorAll('.film-card').forEach(card => {
        if (card.style.display === 'none') card.remove()
      })
      frame.querySelector('.film-stage').style.transform = 'translate(-50%,-50%)'
      const style = document.createElement('style')
      styles ??= filmStyles().catch(err => { styles = null; throw err })
      style.textContent = await styles
      frame.prepend(style)
      await Promise.all([...frame.querySelectorAll('img')].map(async img => {
        img.src = await asData(pictures.get(img.src))
      }))
      const html = new XMLSerializer().serializeToString(frame)
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${html}</foreignObject></svg>`
      const image = new Image()
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image,0,0)
      // A few mobile browsers restrict canvas reads after drawing an SVG.
      if (!ctx.getImageData(0,0,1,1).data[3]) throw Error('Görüntü boş.')
      return canvas
    } catch {
      return rasterFallback(screen,width,height)
    }
  }

  const stamp = value => {
    const tenths = Math.round(value * 10)
    return Math.floor(tenths/600) + ':' + String(Math.floor(tenths/10)%60).padStart(2,'0') + ',' + tenths%10
  }

  function open(container, project, index = 0) {
    const [width,height] = StudioFilm.size(project.aspect)
    const {id, version, title, scenes} = project
    let total = 0
    const starts = scenes.map(scene => {
      const start = total
      total += scene.duration
      return start
    })
    total = Math.min(total,180)
    const region = document.createElement('div')
    region.className = 'film-review'
    region.style.setProperty('--review-aspect',width / height)
    region.innerHTML = `
      <div class="fr-screen"></div>
      <small class="fr-status" role="status">Ön izleme hazırlanıyor…</small>
      <fieldset disabled aria-label="Video ön izlemesi">
        <div class="split"><small class="fr-scene"></small><small class="fr-time"></small></div>
        <input type="range" min="0" step="0.01" value="0" aria-label="Videoda bir ana git">
        <div class="row">
          <button type="button" class="icon fr-prev" aria-label="Önceki sahne" title="Önceki sahne">${I('back')}</button>
          <button type="button" class="btn fr-play">${I('play')}Oynat</button>
          <button type="button" class="icon fr-next" aria-label="Sonraki sahne" title="Sonraki sahne">${I('next')}</button>
        </div>
      </fieldset>`
    container.classList.add('film-review-holder')
    container.replaceChildren(region)
    const find = selector => region.querySelector(selector)
    const screen = find('.fr-screen'), status = find('.fr-status')
    const controls = find('fieldset'), seekbar = find('input'), play = find('.fr-play')
    const prev = find('.fr-prev'), next = find('.fr-next')
    const count = find('.fr-scene'), time = find('.fr-time')
    const urls = new Map(), pictures = new Map()
    let player, music, musicUrl, disposed = false, playing = false
    let frameRequest, clockStart, position = 0, scene = 0
    seekbar.max = total
    prev.hidden = next.hidden = scenes.length === 1

    function setVolume() {
      if (music) music.volume = (project.volume ?? 100) / 100 * Math.min(1, (total-position)/.6)
    }
    function syncMusic(force) {
      if (!music || !(music.duration > 0)) return
      const target = ((project.musicStart || 0) + position) % music.duration
      if (force || Math.abs(target - music.currentTime) > .25) music.currentTime = target
      setVolume()
    }
    function draw(value) {
      position = Math.min(total, Math.max(0,value))
      scene = starts.findLastIndex(start => position >= start - 1e-7)
      player.seek(position)
      seekbar.value = position
      seekbar.setAttribute('aria-valuetext', stamp(position))
      time.textContent = stamp(position) + ' / ' + stamp(total)
      count.textContent = 'Sahne ' + (scene+1) + ' / ' + scenes.length
      prev.disabled = scene === 0
      next.disabled = scene === scenes.length - 1
    }
    function pause() {
      cancelAnimationFrame(frameRequest)
      music?.pause()
      playing = false
      play.innerHTML = I('play') + (position >= total ? 'Baştan oynat' : 'Oynat')
    }
    function tick(now) {
      if (!playing || disposed) return
      draw((now - clockStart) / 1000)
      if (position >= total) return pause()
      syncMusic(false)
      frameRequest = requestAnimationFrame(tick)
    }
    function skip(seconds) {
      draw(seconds)
      pause()
      syncMusic(true)
    }
    seekbar.oninput = () => skip(Number(seekbar.value))
    prev.onclick = () => skip(starts[scene-1])
    next.onclick = () => skip(starts[scene+1])
    play.onclick = () => {
      if (playing) return pause()
      if (position >= total) draw(0)
      playing = true
      play.innerHTML = I('pause') + 'Duraklat'
      clockStart = performance.now() - position*1000
      syncMusic(true)
      music?.play().catch(() => {
        if (playing && !disposed) status.textContent = 'Müzik çalınamadı. Video sessiz oynuyor.'
      })
      frameRequest = requestAnimationFrame(tick)
    }
    function hide() {
      if (document.hidden && playing) pause()
    }
    document.addEventListener('visibilitychange',hide)

    async function load() {
      const queue = [...new Map(scenes.map((s,i) => [s.image,i]))]
      async function loadImages() {
        while (queue.length && !disposed) {
          const [name,i] = queue.shift()
          const blob = await api(`scene-image/${id}/${version}/${i}`,undefined,true)
          if (disposed) return
          const url = URL.createObjectURL(blob)
          urls.set(name,url)
          pictures.set(url,blob)
        }
      }
      await Promise.all([loadImages(),loadImages(),loadImages()])
      if (disposed) return
      player = StudioFilm.mount(screen,project,name => urls.get(name))
      await player.ready
      if (disposed) return
      skip(starts[index] ?? 0)
      status.textContent = ''
      if (project.music && project.volume !== 0) {
        try {
          status.textContent = 'Müzik yükleniyor…'
          const blob = await api(`scene-music/${id}/${version}`,undefined,true)
          if (disposed) return
          musicUrl = URL.createObjectURL(blob)
          music = new Audio()
          music.loop = true
          music.onloadedmetadata = () => syncMusic(true)
          music.src = musicUrl
          setVolume()
          status.textContent = ''
        } catch {
          status.textContent = 'Müzik yüklenemedi. Ön izleme sessiz açıldı.'
        }
      }
      if (!disposed) controls.disabled = false
    }
    load().catch(() => {
      if (!disposed) status.textContent = 'Ön izleme açılamadı. Sayfayı yenileyip tekrar dene.'
    })
    async function mark() {
      if (controls.disabled || disposed) throw Error('Ön izlemenin açılmasını bekle.')
      pause()
      controls.disabled = true
      const previous = status.textContent
      status.textContent = 'Not için görüntü hazırlanıyor…'
      try {
        const canvas = await snapshot(screen,project.aspect,pictures)
        if (!disposed) annotate(canvas, {project:id, version, title, frame:position,
          route:'Sahne ' + (scene+1) + ' · ' + stamp(position)})
      } finally {
        if (!disposed) {
          controls.disabled = false
          status.textContent = previous
        }
      }
    }
    function destroy() {
      disposed = true
      document.removeEventListener('visibilitychange',hide)
      pause()
      if (music) {
        music.onloadedmetadata = null
        music.removeAttribute('src')
        music.load()
        URL.revokeObjectURL(musicUrl)
      }
      player?.destroy()
      pictures.forEach((_,url) => URL.revokeObjectURL(url))
      pictures.clear()
      urls.clear()
      region.remove()
      container.classList.remove('film-review-holder')
    }
    return {destroy,mark,pause}
  }
  window.FilmReview = {open}
})()
