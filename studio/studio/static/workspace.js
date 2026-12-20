'use strict'

// The server scopes every collection to the signed-in account. Only render those rows.
window.workspace = (() => {
  const lanes = {todo:'Yapılacak', doing:'Devam ediyor', done:'Tamamlandı'}
  const canManage = () => S.admin || S.role === 'editor'
  const projectTitle = id => id === 'reader' ? 'Satranç Okur' : find(id)?.title
  const mine = t => t.assignee === S.userId
  const task = id => S.tasks.find(t => t.id === id)
  const taskProjects = () => canManage() ? [...live(), {id:'reader',title:'Satranç Okur'}] : []
  const assignees = project => S.members.filter(m => m.id === 'admin' ||
    m.role === 'editor' || project === 'reader' || find(project)?.assigned.includes(m.id))
  const today = () => new Date().toLocaleDateString('sv-SE', {timeZone:'Europe/Istanbul'})
  const late = t => t.status !== 'done' && t.due && t.due < today()
  const byDue = (a,b) => (a.due || '9999-12-31').localeCompare(b.due || '9999-12-31')
  const badge = () => S.unread ?? S.notifications.filter(n => !n.read).length

  function dashboard() {
    const all = live(), review = all.filter(p => p.phase === 'review')
    const personal = S.role === 'reviewer'
    const covered = p => S.notes.some(n => n.author === S.name && n.project === p.id && n.version === p.version)
    const completed = personal ? review.filter(covered).length : all.filter(p => p.phase === 'ready').length
    const pending = personal ? review.length - completed : review.length
    const total = personal ? review.length : all.length
    const tasks = S.tasks.filter(t => t.status !== 'done')
    const overdue = tasks.filter(late).length
    const stat = (go, icon, label, value, info = '') =>
      `<button class="ws-stat" data-do="${h(go)}"><span>${I(icon)}${h(label)}</span><b>${h(value)}</b>${info}</button>`
    return `<section class="ws-stats" aria-label="Çalışma özeti">
      ${stat('ws:reviews','media', personal ? 'Not bekliyor' : 'İncelemede', pending)}
      ${stat('nav:tasks','tasks','Açık görev',tasks.length,overdue ? `<small class="ws-late">${overdue} gecikti</small>` : '')}
      ${stat('ws:progress','save',personal ? 'Not bıraktığın' : 'Onaylanan', `${completed} / ${total}`,
        `<progress value="${completed}" max="${total || 1}" aria-label="İlerleme"></progress>`)}
    </section>`
  }

  function progress(onlyReviews) {
    const personal = S.role === 'reviewer'
    const projects = live().filter(p => !(personal || onlyReviews) || p.phase === 'review')
    const rows = projects.map(p => {
      const notes = S.notes.filter(n => n.project === p.id && n.version === p.version)
      if (onlyReviews && personal && notes.length) return ''
      const tasks = S.tasks.filter(t => t.project === p.id)
      const summary = [`Sürüm ${p.version}`, `${notes.length} not`]
      if (tasks.length) summary.push(`${tasks.filter(t => t.status === 'done').length}/${tasks.length} görev tamamlandı`)
      return `<button class="item stack tight" data-do="view:${h(p.id)}">
        <span class="split"><b>${h(p.title)}</b>${pill(p.phase)}</span>
        <small>${h(summary.join(' · '))}</small></button>`
    }).join('')
    popup(onlyReviews ? 'İnceleme bekleyenler' : 'İçeriklerin durumu',
      rows ? `<div class="list ws-progress">${rows}</div>` : empty(onlyReviews ? 'Bekleyen inceleme yok.' : 'Henüz etkin içerik yok.', 'media'))
  }

  function target(e) {
    if (e.note && S.notes.some(n => n.id === e.note)) return 'note:' + e.note
    if (e.task && task(e.task)) return 'ws:locate:' + e.task
    if (e.project === 'reader') return 'ws:reader'
    return find(e.project) ? 'view:' + e.project : ''
  }

  function feed(events, inboxMode = false) {
    if (!events.length) return empty(inboxMode ? 'Yeni görevler, yanıtlar ve bahsetmeler burada görünecek.' :
      'İlk işlemden sonra son hareketler burada görünecek.', inboxMode ? 'inbox' : 'home')
    return `<div class="list ws-feed">${events.map(e => {
      const go = target(e), unread = inboxMode && !e.read
      const tag = go || unread ? 'button' : 'div'
      const action = tag === 'button' ? `data-do="${h(inboxMode ? 'ws:read:' + e.id : go)}"` : ''
      const context = task(e.task)?.title || projectTitle(e.project)
      return `<${tag} class="row item${unread ? ' ws-unread' : ''}" ${action}>
        <span class="ws-event-icon">${I(e.note ? 'notes' : e.task ? 'tasks' : e.project ? 'media' : 'users')}</span>
        <span class="expand"><small>${unread ? '<strong>Yeni</strong> · ' : ''}${when(e.created)}</small>
        <span class="ws-message">${h(e.text)}</span>${context ? `<small>${h(context)}</small>` : ''}</span>
        ${go ? I('next') : unread ? '<small>Okundu say</small>' : ''}</${tag}>`
    }).join('')}</div>`
  }

  function activity() {
    return section('Son hareketler', S.activity.length > 4 ? 'ws:activity' : '', 'Tümü') + feed(S.activity.slice(0,4))
  }

  function inbox() {
    const n = badge()
    shell('Bildirimler', feed(S.notifications,true), n ? B('ws:readAll','Tümünü okundu say','save') : '',
      n ? `${n} okunmamış bildirim` : 'Okunmamış bildirim yok.')
  }

  // Refresh the small badge without replacing the form someone is currently editing.
  let polling = false
  async function checkInbox() {
    if (document.hidden || polling || !S) return
    const owner = S, buttons = document.querySelectorAll('[data-do="nav:inbox"]')
    if (!buttons.length) return
    polling = true
    try {
      const {count} = await api('notifications/unread')
      if (owner !== S) return
      owner.unread = count
      for (const b of buttons) {
        let label = b.querySelector('i')
        if (!count) { label?.remove(); continue }
        if (!label) { label = document.createElement('i'); b.append(label) }
        label.textContent = count
      }
    } catch { /* Normal navigation retries the request and reports connection errors. */ }
    finally { polling = false }
  }
  setInterval(checkInbox, 45000)

  function dateLabel(t) {
    if (!t.due) return ''
    const date = new Date(t.due + 'T12:00:00Z').toLocaleDateString('tr-TR',
      {day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Istanbul'})
    return `<small class="row${late(t) ? ' ws-late' : ''}">${I('calendar')}
      ${late(t) ? 'Gecikti · ' : ''}${h(date)}</small>`
  }

  function card(t) {
    const manage = canManage(), move = manage || mine(t)
    const label = mine(t) ? 'Sen' : S.members.find(m => m.id === t.assignee)?.name || 'Eski atama'
    const title = projectTitle(t.project)
    const options = Object.entries(lanes).filter(([s]) => s !== t.status).map(([s,label]) =>
      `<button data-do="ws:move:${h(t.id)}:${s}" title="${label} sütununa taşı">${s === 'done' ? I('save') : ''}${label}</button>`).join('')
    return `<article class="ws-card stack tight" id="ws-task-${h(t.id)}" tabindex="-1">
      <div class="split">
        ${title ? `<button class="link" data-do="${t.project === 'reader' ? 'nav:reader' : 'view:' + h(t.project)}">${h(title)}</button>` : '<small>İçerik kapalı</small>'}
        ${manage ? icon('ws:edit:' + t.id,'edit','Görevi düzenle') : ''}
      </div>
      <h3>${h(t.title)}</h3>
      <small class="row ws-person">${I('users')}${h(label)}</small>
      ${dateLabel(t)}
      ${move ? `<div class="ws-move" role="group" aria-label="${h(t.title)} görevini taşı">${options}</div>` : ''}
    </article>`
  }

  function board() {
    const tasks = [...S.tasks].sort(byDue)
    const html = Object.entries(lanes).map(([status,label]) => {
      const here = tasks.filter(t => t.status === status)
      return `<section class="ws-lane ${status} stack tight" aria-label="${label}">
        <h2 class="split">${label}<span>${here.length}</span></h2>
        ${here.length ? here.map(card).join('') : '<small class="ws-empty">Görev yok</small>'}</section>`
    }).join('')
    shell('Görevler', `<div class="ws-board">${html}</div>`,
      taskProjects().length ? B('ws:new','Yeni görev','add','primary') : '',
      'Kartın altından yeni durumu seç. Son tarihler İstanbul saatine göre gösterilir.')
  }

  function editTask(t) {
    const projects = t ? [{id:t.project,title:projectTitle(t.project)}] : taskProjects()
    const options = (rows, selected) => rows.map(([id,label]) =>
      `<option value="${h(id)}"${id === selected ? ' selected' : ''}>${h(label)}</option>`).join('')
    popup(t ? 'Görevi düzenle' : 'Yeni görev',
      `<form id="ws-editor" class="stack">
      <label>İçerik<select id="task-project" ${t ? 'disabled' : ''}>${options(projects.map(p => [p.id,p.title]), t?.project)}</select></label>
      <label>Görev<input id="task-title" required maxlength="160" placeholder="Örn. İlk sahnenin metnini kontrol et" value="${h(t?.title)}"></label>
      <label>Sorumlu<select id="task-assignee" required></select></label>
      <small id="ws-assignment"></small>
      <div class="fieldrow">
      <label>Son tarih (isteğe bağlı)<input id="task-due" type="date" value="${h(t?.due)}"></label>
      <label>Durum<select id="task-status">${options(Object.entries(lanes),t?.status)}</select></label></div>
      ${B('ws:save','Kaydet','save','primary')}</form>`)
    const project = el('task-project'), assignee = el('task-assignee')
    function update() {
      const people = assignees(project.value)
      const selected = t ? t.assignee : S.userId
      assignee.innerHTML = options([['','Bir kişi seç'], ...people.map(m => [m.id,m.name])], selected)
      el('ws-assignment').textContent = project.value === 'reader' ?
        'Okuyucu görevini etkin bir hesaba verebilirsin.' : 'Yalnızca bu içeriğe erişebilen kişileri seçebilirsin.'
    }
    update()
    project.onchange = update
    const form = el('ws-editor')
    form.dataset.id = t?.id || ''
    form.onsubmit = event => {event.preventDefault(); form.querySelector('button').click()}
    el('task-title').focus()
  }

  async function saveTask() {
    const form = el('ws-editor'), t = task(form.dataset.id)
    if (!form.reportValidity()) return
    const title = el('task-title').value.trim()
    if (!title) throw Error('Göreve kısa bir ad ver.')
    const fields = {title,project:el('task-project').value,assignee:el('task-assignee').value,
      due:el('task-due').value,status:el('task-status').value}
    const saved = await api('tasks', t ? {...fields,id:t.id,version:t.version} : fields)
    modal.close()
    await locate(saved.id)
    notify('Görev kaydedildi.')
  }

  async function locate(id) {
    await refresh()
    page('tasks')
    const target = el('ws-task-' + id)
    if (!target) return notify('Görev artık görünmüyor.')
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'center'})
  }

  // Keep the full parent chain, but cap indentation so long discussions fit a phone.
  function comments(list) {
    const children = new Map(), index = new Map(list.map(c => [c.id,c]))
    for (const c of list) {
      const parent = index.has(c.parent) ? c.parent : ''
      if (!children.has(parent)) children.set(parent,[])
      children.get(parent).push(c)
    }
    const stack = (children.get('') || []).map(c => [c,0]).reverse(), rows = []
    while (stack.length) {
      const [c,depth] = stack.pop(), parent = index.get(c.parent)
      rows.push(`<article class="ws-comment depth-${Math.min(depth,2)}" id="ws-comment-${h(c.id)}" tabindex="-1">
        <div class="split wrap"><b>${h(c.author)}</b><small>${c.created ? when(c.created) : 'Eski yanıt'}</small></div>
        ${parent ? `<button class="ws-quote" data-do="ws:jump:${h(c.parent)}">
          <span class="ellipsis">${I('up')} ${h(parent.author)} · ${h(parent.text)}</span></button>` : ''}
        <p class="bodytext">${h(c.text)}</p>
        <button class="link" data-do="ws:reply:${h(c.id)}">Yanıtla</button>
      </article>`)
      const replies = children.get(c.id) || []
      for (let i = replies.length - 1; i >= 0; i--) stack.push([replies[i],depth+1])
    }
    return rows.join('')
  }

  function thread(n) {
    return `<section class="stack tight divider ws-thread">
      <h3>Yorumlar · ${n.comments.length}</h3>
      ${comments(n.comments)}
      <div class="ws-reply split" id="ws-reply" hidden>
        <small class="ellipsis"></small>${icon('ws:reply','close','Yanıtlamaktan vazgeç')}</div>
      <label>Yorum ekle<textarea rows="3" maxlength="2000" id="comment-text" placeholder="Bir soru sor veya önerini yaz."></textarea></label>
      ${n.mentionable.length ? `<small>Birine bildirim göndermek için adına dokun.</small>
        <div class="row wrap ws-mentions">${n.mentionable.map(name =>
          B('ws:mention:' + name, '@' + name)).join('')}</div>` : ''}
      ${B('ws:comment','Gönder','send','primary')}
    </section>`
  }

  function reply(id) {
    const comment = S.notes.find(n => n.id === current?.note)?.comments.find(c => c.id === id)
    const input = el('comment-text'), box = el('ws-reply')
    input.dataset.parent = comment?.id || ''
    box.hidden = !comment
    box.querySelector('small').textContent = comment ? `${comment.author} · ${comment.text}` : ''
    input.focus()
  }

  function mention(name) {
    const input = el('comment-text')
    const left = input.value.slice(0,input.selectionStart)
    const insert = (/\S$/.test(left) ? ' ' : '') + '@' + name + ' '
    if (input.value.length + insert.length - (input.selectionEnd-input.selectionStart) > input.maxLength)
      throw Error('Yorum en fazla 2000 karakter olabilir.')
    input.setRangeText(insert,input.selectionStart,input.selectionEnd,'end')
    input.focus()
  }

  function jump(id) {
    const row = el('ws-comment-' + id)
    row?.focus({preventScroll:true})
    row?.scrollIntoView({block:'center'})
  }

  async function postComment() {
    const id = current.note, input = el('comment-text'), text = input.value.trim()
    if (!text) { input.focus(); throw Error('Göndermeden önce bir yorum yaz.') }
    const result = await api('notes/' + id + '/comments', {text, parent:input.dataset.parent || undefined})
    const remaining = input.value.trim() === text ? '' : input.value
    input.value = remaining
    await refresh()
    if (current?.note !== id) return
    const updated = S.notes.find(n => n.id === id)
    if (!updated) return page('notes')
    note(updated)
    el('comment-text').value = remaining
    jump(result.id)
    notify('Yorum gönderildi.')
  }

  async function read(id) {
    const item = S.notifications.find(n => String(n.id) === id)
    if (!id || (item && !item.read)) await api('notifications/read', id ? {id:item.id} : {})
    await refresh()
    page('inbox')
    const go = item && target(item)
    if (go) return command(go)
  }

  async function run(cmd) {
    const [,action,id,status] = cmd.split(':')
    switch (action) {
      case 'reviews': return progress(true)
      case 'progress': return progress(false)
      case 'activity': return popup('Son hareketler',feed(S.activity))
      case 'readAll': return read()
      case 'read': return read(id)
      case 'reader': modal.close(); return command('nav:reader')
      case 'new': return editTask()
      case 'edit': return editTask(task(id))
      case 'save': return saveTask()
      case 'move': {
        const t = task(id)
        if (!t || !Object.hasOwn(lanes,status)) return
        await api('tasks',{...t,status})
        await locate(id)
        notify('Yeni durum · ' + lanes[status])
        return
      }
      case 'locate': return locate(id)
      case 'jump': return jump(id)
      case 'reply': return reply(id)
      case 'mention': return mention(id)
      case 'comment': return postComment()
    }
  }

  return {dashboard,activity,board,inbox,badge,thread,command:run}
})()
