/* The public editor stores drafts and JPEGs on this browser, under this origin only. */
window.LocalProjects = (() => {
  'use strict'
  const historyLimit = 21 // Current revision plus the twenty most recent edits.
  const localName = /^[a-f0-9]{32}\.jpg$/
  const unavailable = 'Bu tarayıcıda kayıt alanı açılamadı. Normal bir sekmede site verilerine izin verip tekrar dene.'
  const missing = 'Bu taslak artık bu tarayıcıda yok. Taslaklarını yenile.'
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('')

  class DraftError extends Error {}

  function connect() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new DraftError(unavailable))
      const request = indexedDB.open('satranc-video-studio', 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('projects', {keyPath: 'id'})
        request.result.createObjectStore('images')
      }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => resolve(request.result)
    })
  }

  function read(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  // Serialize writes across tabs and report success only after the commit.
  async function transaction(mode, work) {
    let db
    try {
      db = await connect()
      const tx = db.transaction(['projects', 'images'], mode)
      const finished = new Promise((resolve, reject) => {
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
      })
      try {
        const result = await work(tx.objectStore('projects'), tx.objectStore('images'))
        await finished
        return result
      } catch (error) {
        try { tx.abort() } catch { /* Already aborted. */ }
        await finished.catch(() => {})
        throw error
      }
    } catch (error) {
      if (error instanceof DraftError) throw error
      if (error?.name === 'QuotaExceededError') {
        throw new Error('Kayıt alanı doldu. Cihazında yer açıp yeniden dene. Site verilerini silersen taslakların da silinir.')
      }
      throw new Error(unavailable)
    } finally {
      db?.close()
    }
  }

  const lookup = async (projects, id) => {
    const record = await read(projects.get(id))
    if (!record) throw new DraftError(missing)
    return record
  }

  function current({id, revisions}) {
    const {doc, version, edited} = revisions[0]
    return {...doc, id, version, edited, phase:'draft', job:''}
  }

  function photos(revisions) {
    const names = new Set()
    for (const {doc} of revisions) {
      for (const scene of doc.scenes) if (localName.test(scene.image)) names.add(scene.image)
    }
    return names
  }

  // Only consider photos from removed revisions. Other uploads may belong to
  // an unsaved project in another tab. Retain shared images even in history.
  async function discardPhotos(projects, images, removed) {
    const candidates = photos(removed)
    if (!candidates.size) return
    for (const {revisions} of await read(projects.getAll())) {
      for (const name of photos(revisions)) candidates.delete(name)
    }
    for (const name of candidates) await read(images.delete(name))
  }

  async function save(input) {
    const {id, version = 0, phase, edited, assigned, job, ...doc} = structuredClone(input)
    if (doc.design !== 'film' || !doc.title?.trim() || !doc.scenes?.length) {
      throw new DraftError('Video adına ve en az bir sahneye ihtiyacın var.')
    }
    return transaction('readwrite', async (projects, images) => {
      const project = id ? await lookup(projects, id) : {id:newId(), revisions:[]}
      if (version !== (project.revisions[0]?.version ?? 0)) {
        throw new DraftError('Bu taslak başka bir sekmede değişti. Son sürümü açıp değişikliklerini tekrar uygula.')
      }
      for (const name of photos([{doc}])) {
        if (!await read(images.count(name))) {
          throw new DraftError('Bir fotoğraf bu cihazda bulunamadı. Görseli tekrar seçip kaydet.')
        }
      }
      project.touched = Date.now()
      project.revisions.unshift({version:version+1, edited:Math.floor(project.touched / 1000), doc})
      const removed = project.revisions.splice(historyLimit)
      await read(id ? projects.put(project) : projects.add(project))
      await discardPhotos(projects, images, removed)
      return current(project)
    })
  }

  function remove(id) {
    return transaction('readwrite', async (projects, images) => {
      const {revisions} = await lookup(projects, id)
      await read(projects.delete(id))
      await discardPhotos(projects, images, revisions)
    })
  }

  function upload(blob) {
    return transaction('readwrite', async (_, images) => {
      if (!(blob instanceof Blob) || blob.type !== 'image/jpeg' || !blob.size) {
        throw new DraftError('Fotoğraf açılamadı. Farklı bir görsel dene.')
      }
      const name = newId() + '.jpg'
      await read(images.add(blob, name))
      return {name}
    })
  }

  function image(name) {
    return transaction('readonly', async (_, images) => {
      const blob = await read(images.get(name))
      if (!blob) throw new DraftError('Bu görsel artık cihazında yok. Yeni bir görsel seç.')
      return blob
    })
  }

  return {
    save, remove, upload, image,
    list: () => transaction('readonly', async projects =>
      (await read(projects.getAll())).sort((a,b) => b.touched-a.touched).map(current)),
    get: id => transaction('readonly', async projects => current(await lookup(projects, id))),
    versions: id => transaction('readonly', async projects => (await lookup(projects, id)).revisions),
    images: () => transaction('readonly', (_, images) => read(images.getAllKeys()))
  }
})()
