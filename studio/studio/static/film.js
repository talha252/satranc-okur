/* Deterministic HTML film. The clock is supplied by the player or the encoder. */
(() => {
  'use strict'
  const size = aspect => aspect === '16:9' ? [1920, 1080] : aspect === '1:1' ? [1080, 1080] : [1080, 1920]
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
  const percent = (n, fallback) => clamp(Number(n ?? fallback), 0, 100) / 100
  const px = v => Math.round(v) + 'px'
  const clean = s => String(s ?? '').trim().replace(/\s+/gu, ' ')

  function node(parent, name, tag = 'div') {
    const el = document.createElement(tag)
    el.className = 'film-' + name
    parent.append(el)
    return el
  }

  // Keep the chosen hue readable on each background, including white on paper.
  function accent(value, paper) {
    const rgb = (/^#[\da-f]{6}$/i.test(value) ? value : '#f4ba72')
      .slice(1).match(/../g).map(x => parseInt(x, 16))
    const weights = [.2126, .7152, .0722]
    const luminance = () => rgb.reduce((sum, v, i) =>
      sum + weights[i] * (v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4), 0)
    for (let i = 0; i < 12 && (paper ? luminance() > .15 : luminance() < .42); i++) {
      rgb.forEach((v, k) => { rgb[k] = Math.round(v * .84 + (paper ? 0 : 40.8)) })
    }
    return 'rgb(' + rgb.join(',') + ')'
  }

  function makeCard(stage, scene, imageUrl, index, count) {
    const card = node(stage, 'card')
    card.dataset.filmIndex = index
    const diagram = scene.image === 'issue01-mugla.jpg'
    const print = scene.image === 'issue01-lucena-1497.jpg'
    if (diagram) card.dataset.filmDiagram = ''
    card.style.display = 'none'
    const photo = node(card, 'photo')
    photo.dataset.filmImage = ''
    const img = node(photo, 'picture', 'img')
    img.alt = ''
    img.draggable = false
    img.src = imageUrl(scene.image)
    const shade = node(card, 'shade')
    const header = node(card, 'header')
    if (count > 1) {
      const pad = n => String(n).padStart(2, '0')
      header.textContent = pad(index + 1) + ' / ' + pad(count)
    }
    const copy = node(card, 'copy')
    copy.dataset.filmText = ''
    const kicker = node(copy, 'kicker')
    const headline = node(copy, 'headline')
    const subtitle = node(copy, 'subtitle')
    const credit = node(copy, 'credit')
    return {card, photo, img, shade, header, copy, kicker, headline, subtitle, credit, scene, diagram, print}
  }

  function typeset(item, width, maxHeight, ratio) {
    const {scene, copy, kicker, headline, subtitle, credit} = item
    const text = clean(scene.text)
    const centered = scene.layout === 'cover' && text.length < 30 && !scene.byline
    copy.classList.toggle('film-centered', centered)
    copy.style.width = px(width)
    kicker.textContent = clean(scene.eyebrow)
    subtitle.textContent = clean(scene.subtitle)
    credit.textContent = clean(scene.byline)
    // Keep punctuation, names and word order intact when emphasizing a phrase.
    const split = text.match(/^(.{3,36}?: )(.+)$/u) ||
      text.match(/^(.{3,36}?(?:, | (?=ve |vs\.)))(.+)$/u)
    headline.textContent = split ? split[1] : text
    if (split) node(headline, 'emphasis', 'span').textContent = split[2]

    const density = clamp(1.26 - text.length / 175, .62, 1.22)
    const base = Math.min(centered ? 143 : 112, width / 7.3) * density * ratio
    const desired = clamp(Number(scene.scale ?? 100), 70, 145) / 100
    function measure(factor) {
      copy.style.setProperty('--title-size', px(base * factor))
      copy.style.fontSize = px(39 * ratio * factor)
      return copy.offsetHeight <= maxHeight && copy.scrollWidth <= copy.offsetWidth + 1
    }
    if (!measure(desired)) {
      let low = .12, high = desired
      for (let i = 0; i < 7; i++) {
        const mid = (low + high) / 2
        if (measure(mid)) low = mid
        else high = mid
      }
      measure(low)
    }
  }

  // Everything is measured in export pixels; phones scale the finished stage.
  function compose(item, w, h) {
    const {card, photo, shade, header, copy, img, scene} = item
    const paper = scene.layout === 'paper'
    const board = item.diagram || item.print
    const cover = !board && !paper && scene.layout !== 'split'
    const columns = !cover && w > h
    const x = percent(scene.x, 50), y = percent(scene.y, cover ? 65 : 70)
    const leftColumn = columns && x < .45
    const margin = w * (w > h ? .05 : .075)
    const edge = Math.min(w, h) * .044
    const minX = columns && !leftColumn ? .533 * w : margin
    const maxX = columns && leftColumn ? .467 * w : w - margin
    const available = maxX - minX
    const width = clamp(2 * Math.min(x * w - minX, maxX - x * w), available * .68, available)
    const copyW = columns ? available : Math.min(width, 1470)
    const square = w === h
    const maxHeight = h * (cover ? .68 : columns ? .70 : square ? .53 : .46)
    const display = card.style.display
    card.style.display = 'block'
    card.className = 'film-card ' + (paper ? 'film-paper' : cover ? 'film-cover' : 'film-split')
    card.style.setProperty('--spot', accent(scene.color, paper))
    header.style.left = px(minX)
    header.style.right = px(w - maxX)
    typeset(item, copyW - 1, maxHeight, square ? .84 : 1)
    const copyH = copy.offsetHeight
    const topLimit = h * .0625 + 46 + edge
    const bottomLimit = h * (w < h ? .875 : .92)
    const textAbove = !cover && !columns && y < .46
    const minY = cover || columns || textAbove ? topLimit : topLimit + h * .18
    const maxY = textAbove ? bottomLimit - h * .18 : bottomLimit
    const top = clamp(y * h - copyH / 2, minY, maxY - copyH)
    copy.style.top = px(top)
    copy.style.left = px(clamp(x * w - copyW / 2, minX, maxX - copyW))
    const focus = board ? '50% 50%' : percent(scene.fx, 50) * 100 + '% ' + percent(scene.fy, 38) * 100 + '%'
    img.style.objectPosition = focus
    img.style.transformOrigin = focus

    let photoBox = [0, 0, 0, 0]
    let scrim = 'none'
    if (cover) {
      const upper = top + copyH / 2 < h * .48
      const boundary = upper ? h - top - copyH : top
      const direction = upper ? 'to top' : 'to bottom'
      scrim = 'linear-gradient(' + direction + ',transparent ' + px(Math.max(0, boundary - .28*h)) +
        ',rgba(8,14,14,.81) ' + px(boundary) + ',rgba(8,14,14,.98))'
    } else if (columns) {
      const inset = paper ? edge : 0
      const opposite = w * .50
      photoBox = [inset, leftColumn ? inset : opposite, inset, leftColumn ? opposite : inset]
    } else if (textAbove) {
      photoBox = [top + copyH + edge, paper ? margin : 0, paper ? edge : 0, paper ? margin : 0]
    } else {
      photoBox = [paper ? topLimit : 0, paper ? margin : 0, h - top + edge, paper ? margin : 0]
    }
    // Square videos need the header's middle area to keep a diagram legible.
    // The central square of the Lucena print includes the original woodcut.
    if (board && square && !textAbove) {
      header.classList.add('film-clear')
      photoBox = [edge, .21 * w, h - top + edge, .21 * w]
    } else {
      header.classList.remove('film-clear')
    }
    if (item.print) {
      const [t, r, b, l] = photoBox
      const delta = (w - l - r - (h - t - b)) / 2
      const dx = Math.max(0, delta), dy = Math.max(0, -delta)
      photoBox = [t + dy, r + dx, b + dy, l + dx]
    }
    if (cover || (!paper && !columns && !textAbove && !board)) {
      scrim = 'linear-gradient(to bottom,rgba(8,14,14,.82),rgba(8,14,14,.59) ' +
        px(topLimit - edge) + ',transparent ' + px(topLimit + edge * 2) + ')' +
        (scrim !== 'none' ? ',' + scrim : '')
    }
    photo.style.inset = photoBox.map(px).join(' ')
    shade.style.background = scrim
    card.style.display = display
  }

  function mount(container, project, imageUrl) {
    if (!project.scenes?.length) throw new Error('Önce bir sahne ekle.')
    const [w, h] = size(project.aspect)
    const box = node(container, 'viewport')
    box.lang = 'tr'
    box.style.aspectRatio = w + ' / ' + h
    const stage = node(box, 'stage')
    stage.style.width = px(w)
    stage.style.height = px(h)
    const cards = project.scenes.map((scene, i, all) => makeCard(stage, scene, imageUrl, i, all.length))
    let total = 0
    for (const item of cards) {
      item.start = total
      item.length = Number(item.scene.duration)
      total += item.length
    }
    let current = 0, lastTime = 0, disposed = false
    let active = []
    function resize() {
      const bounds = box.getBoundingClientRect()
      const zoom = Math.min(bounds.width / w, bounds.height / h)
      stage.style.transform = 'translate(-50%, -50%) scale(' + zoom + ')'
    }
    const observer = new ResizeObserver(resize)
    observer.observe(box)
    resize()

    function draw(i, amount, progress, slide) {
      const item = cards[i]
      if (!item.composed) {
        compose(item, w, h)
        item.composed = true
      }
      item.card.style.display = 'block'
      item.card.style.opacity = String(slide ? 1 : amount)
      item.card.style.transform = slide ? 'translateX(' + (1 - amount) * 100 + '%)' : 'none'
      if (!item.diagram && !item.print) {
        item.img.style.transform = 'scale(' + (1 + .072 * (i % 2 ? 1 - progress : progress)) + ')'
      }
    }
    function seek(seconds) {
      if (disposed) return
      lastTime = clamp(Number(seconds) || 0, 0, total)
      let i = 0
      while (i + 1 < cards.length && lastTime >= cards[i + 1].start - 1e-7) i++
      current = i
      const item = cards[i]
      const elapsed = Math.max(0, lastTime - item.start)
      const transition = item.scene.transition
      const duration = Math.min(.45, .3 * item.length)
      const blend = clamp((elapsed - item.length + duration) / duration, 0, 1)
      const next = i + 1 < cards.length && transition !== 'cut' && blend > 0
      const visible = next ? [i, i + 1] : [i]
      for (const n of active) {
        if (!visible.includes(n)) cards[n].card.style.display = 'none'
      }
      active = visible
      draw(i, 1, elapsed / item.length, false)
      if (next) draw(i + 1, blend * blend * (3 - 2 * blend), 0, transition === 'slide')
    }
    function refit() {
      if (disposed) return
      cards[current].composed = false
      seek(lastTime)
    }
    seek(0)
    // Limit concurrent decodes on the server and on low-memory phones.
    const pending = cards.slice()
    async function decode() {
      while (pending.length && !disposed) await pending.shift().img.decode()
    }
    const ready = Promise.all([
      document.fonts.load('540 90px FilmSerif', 'Satranç Şİğ'),
      document.fonts.load('530 40px FilmSans', 'Satranç Şİğ'),
      decode(), decode()
    ]).then(() => {
      if (disposed) return
      for (const item of cards) item.composed = false
      resize()
      seek(lastTime)
    })
    return {
      ready, seek, refit,
      destroy() {
        disposed = true
        observer.disconnect()
        box.remove()
      }
    }
  }
  window.StudioFilm = {mount, size}
})()
