"""Studio threads, tasks and in-app activity. All writes share the app transaction."""

from datetime import date
import json
import re
import secrets
import time
from typing import Literal

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field


def init(c):
    # Do not use executescript here. It commits an open migration transaction.
    c.execute("""CREATE TABLE IF NOT EXISTS comments (
        id TEXT PRIMARY KEY, note TEXT NOT NULL, parent TEXT NOT NULL,
        author TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL)""")
    c.execute("CREATE INDEX IF NOT EXISTS comments_note ON comments(note)")
    c.execute("CREATE INDEX IF NOT EXISTS comments_author ON comments(author,created)")
    c.execute("""CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY, project TEXT NOT NULL, title TEXT NOT NULL,
        assignee TEXT NOT NULL, due TEXT NOT NULL, status TEXT NOT NULL,
        version INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)""")
    c.execute("CREATE INDEX IF NOT EXISTS tasks_project ON tasks(project)")
    c.execute("""CREATE TABLE IF NOT EXISTS activity (
        id INTEGER PRIMARY KEY, actor TEXT NOT NULL, kind TEXT NOT NULL,
        project TEXT NOT NULL, note TEXT NOT NULL, task TEXT NOT NULL,
        created INTEGER NOT NULL)""")
    c.execute("""CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY, recipient TEXT NOT NULL, event INTEGER NOT NULL,
        reason TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0,
        UNIQUE(recipient,event))""")
    # Zero marks an old reply with no independent timestamp ("Eski yanıt").
    # The legacy column remains intact for clients still open during the upgrade.
    c.execute("""INSERT INTO comments(id,note,parent,author,text,created)
        SELECT lower(hex(randomblob(12))),id,'','Yönetici',reply,0
        FROM notes WHERE trim(reply)!=''
        AND NOT EXISTS (SELECT 1 FROM comments WHERE note=notes.id)""")


MESSAGES = {
    "create": "hesap açtı", "reset": "geçici parola oluşturdu",
    "role": "bir ekip üyesinin rolünü değiştirdi", "disable": "bir hesabı kapattı",
    "login": "oturum açtı", "password": "parolasını değiştirdi",
    "logout": "çıkış yaptı", "upload": "görsel yükledi",
    "save": "taslağı kaydetti", "review": "içeriği incelemeye açtı",
    "ready": "içeriği onayladı", "draft": "içeriği taslağa döndürdü",
    "archive": "içeriği arşivledi", "render": "üretimi başlattı",
    "note": "not bıraktı", "reply": "yanıt verdi", "state": "notun durumunu değiştirdi",
    "comment": "yorum yazdı", "mention": "bir yorumda senden bahsetti",
    "task": "görev oluşturdu", "edit": "görevi güncelledi", "move": "görevin durumunu değiştirdi",
}


def editors(c):
    return {r["name"]: r["id"] for r in c.execute(
        "SELECT name,id FROM users WHERE active=1 AND role='editor'")}


def log(c, u, kind, project="", note="", task="", recipients=(), mentions=()):
    """Store references rather than copying private note or task text into logs."""
    event = c.execute("""INSERT INTO activity(actor,kind,project,note,task,created)
                         VALUES (?,?,?,?,?,?)""",
                      (u["name"], kind, project, note, task, int(time.time()))).lastrowid
    targets = set(recipients) | set(mentions)
    if kind in ("note", "comment"):
        targets.update(editors(c).values())
        targets.add("admin")
    targets.discard(u["id"])
    c.executemany("INSERT INTO notifications(recipient,event,reason) VALUES (?,?,?)",
                  ((uid, event, "mention" if uid in mentions else kind)
                   for uid in targets if uid))


def scope(u):
    return dict(uid=u["id"], name=u["name"], owner=u["role"] == "admin",
                manager=u["role"] in ("admin", "editor"), contributor=u["role"] == "contributor")


# A notification is never a grant of access. Recheck the current assignment and
# role on every read, including the count and the mark-as-read endpoint.
ASSIGNED = """SELECT p.id FROM projects p, json_each(p.assigned) a
              WHERE a.value=:uid AND (:contributor OR p.phase='review')"""
TASK_ACCESS = f"""(:manager OR (t.assignee=:uid AND (
    t.project='reader' OR t.project IN ({ASSIGNED}))))"""
PERSONAL = """(e.actor=:name OR EXISTS (
    SELECT 1 FROM notifications WHERE event=e.id AND recipient=:uid))"""
EVENT_ACCESS = f"""CASE
    WHEN :owner THEN 1
    WHEN e.note!='' THEN :manager OR EXISTS (
        SELECT 1 FROM notes WHERE id=e.note AND author=:name)
    WHEN e.task!='' THEN :manager OR ({PERSONAL} AND EXISTS (
        SELECT 1 FROM tasks t WHERE t.id=e.task AND {TASK_ACCESS}))
    WHEN e.project!='' THEN :manager OR (e.project IN ({ASSIGNED}) AND {PERSONAL})
    ELSE 0 END"""
INBOX = f"""FROM notifications n JOIN activity e ON e.id=n.event
             WHERE n.recipient=:uid AND ({EVENT_ACCESS})"""


def describe(row):
    item = dict(row)
    verb = MESSAGES.get(item["kind"], "bir işlem yaptı")
    item["text"] = f"{item.pop('actor')} {verb}."
    item["read"] = bool(item["read"])
    return item


def participants(c, author, staff):
    members = {"admin": "admin", **staff}
    if author != "Yönetici" and author not in members:
        row = c.execute("SELECT id FROM users WHERE name=? AND active=1", (author,)).fetchone()
        if row:
            members[author] = row["id"]
    return members


def home(c, u, projects, notes):
    """The caller already filtered notes to the current user's allowed threads."""
    params = scope(u)
    by_id = {n["id"]: n for n in notes}
    staff = editors(c)
    audiences = {}
    for n in notes:
        author = n["author"]
        if author not in audiences:
            members = participants(c, author, staff)
            audiences[author] = sorted(name for name, uid in members.items() if uid != u["id"])
        n.update(comments=[], mentionable=audiences[author])
    for row in c.execute("""SELECT id,note,parent,author,text,created FROM comments
                             WHERE note IN (SELECT value FROM json_each(?)) ORDER BY rowid""",
                         (json.dumps(list(by_id)),)):
        item = dict(row)
        by_id[item.pop("note")]["comments"].append(item)
    tasks = c.execute(f"""SELECT id,project,title,due,assignee,status,version
                          FROM tasks t WHERE {TASK_ACCESS} ORDER BY updated DESC,rowid DESC""", params)
    activity = c.execute(f"""SELECT id,actor,kind,created,project,note,task,1 AS read
                           FROM activity e WHERE {EVENT_ACCESS} ORDER BY id DESC LIMIT 50""", params)
    alerts = c.execute(f"""SELECT n.id,e.actor,n.reason AS kind,e.created,e.project,e.note,e.task,n.read
                            {INBOX} ORDER BY n.read,n.id DESC LIMIT 100""", params)
    unread = c.execute(f"SELECT count(*) {INBOX} AND n.read=0", params).fetchone()[0]
    return dict(tasks=[dict(t) for t in tasks],
                activity=[describe(r) for r in activity],
                notifications=[describe(r) for r in alerts], unread=unread)


class Comment(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    parent: str = Field(default="", max_length=64)


MENTION = re.compile(r"(?<![\w@])@([A-Za-z0-9_.-]+)(?!\w)")


def comment(c, u, nid, text, parent=""):
    note = c.execute("SELECT author,project FROM notes WHERE id=?", (nid,)).fetchone()
    if not note or (not scope(u)["manager"] and note["author"] != u["name"]):
        raise HTTPException(404, "Not bulunamadı.")
    if parent and not c.execute("SELECT 1 FROM comments WHERE id=? AND note=?",
                                (parent, nid)).fetchone():
        raise HTTPException(404, "Bu notta böyle bir yorum yok.")
    text = text.strip()
    if not text:
        raise HTTPException(400, "Önce bir yorum yazın.")
    now = int(time.time())
    recent = c.execute("SELECT count(*) FROM comments WHERE author=? AND created>?",
                       (u["name"], now - 3600)).fetchone()[0]
    if recent >= 180:
        raise HTTPException(429, "Saatlik yorum sınırına ulaşıldı.")
    members = participants(c, note["author"], editors(c))
    mentions = set()
    for token in MENTION.findall(text):
        name = token.lower()
        if name not in members:
            name = name.rstrip(".")
        if name not in members:
            raise HTTPException(400, "Yalnızca bu notun katılımcılarından bahsedebilirsiniz.")
        mentions.add(members[name])
    cid = secrets.token_hex(12)
    c.execute("INSERT INTO comments(id,note,parent,author,text,created) VALUES (?,?,?,?,?,?)",
              (cid, nid, parent, u["name"], text, now))
    log(c, u, "comment", project=note["project"], note=nid,
        recipients=members.values(), mentions=mentions)
    return {"id": cid}


class Task(BaseModel):
    model_config = {"extra": "forbid"}
    id: str = Field(default="", max_length=64)
    version: int | None = Field(default=None, ge=1)
    project: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=160)
    assignee: str = Field(min_length=1, max_length=64)
    due: str = Field(default="", max_length=10)
    status: Literal["todo", "doing", "done"] = "todo"


def check_assignee(c, project, assignee):
    assigned, phase = [], None
    if project != "reader":
        row = c.execute("SELECT assigned,phase FROM projects WHERE id=?", (project,)).fetchone()
        if not row:
            raise HTTPException(404, "İçerik bulunamadı.")
        assigned, phase = json.loads(row["assigned"]), row["phase"]
    if assignee == "admin":
        return
    member = c.execute("SELECT role FROM users WHERE id=? AND active=1", (assignee,)).fetchone()
    if not member or (project != "reader" and member["role"] != "editor"
                      and (assignee not in assigned or (member["role"] == "reviewer" and phase != "review"))):
        raise HTTPException(400, "İçeriğe erişimi olan etkin bir ekip üyesi seçin.")


def save_task(c, u, b):
    access = scope(u)
    manager = access["manager"]
    old = None
    if b.id:
        old = c.execute(f"SELECT * FROM tasks t WHERE id=:id AND {TASK_ACCESS}",
                        {**access, "id": b.id}).fetchone()
        if not old:
            raise HTTPException(404, "Görev bulunamadı.")
        if old["project"] != b.project:
            raise HTTPException(400, "Görevin bağlı olduğu içerik değiştirilemez.")
        if not manager and (b.title, b.assignee, b.due) != (old["title"], old["assignee"], old["due"]):
            raise HTTPException(403, "Yalnızca kendi görevinizin durumunu değiştirebilirsiniz.")
        if old["version"] != b.version:
            raise HTTPException(409, "Görev değişti. Sayfayı yenileyin.")
    elif not manager:
        raise HTTPException(403, "Görev oluşturma yetkiniz yok.")
    title = b.title.strip()
    if not title:
        raise HTTPException(400, "Görev için kısa bir ad yazın.")
    if b.due:
        try:
            if date.fromisoformat(b.due).isoformat() != b.due:
                raise ValueError
        except ValueError:
            raise HTTPException(400, "Geçerli bir son tarih seçin.") from None
    check_assignee(c, b.project, b.assignee)
    now = int(time.time())
    tid = b.id or secrets.token_hex(12)
    task = dict(id=tid, project=b.project, title=title, assignee=b.assignee, due=b.due,
                status=b.status, version=old["version"] + 1 if old else 1)
    if old:
        if all(old[k] == task[k] for k in ("title", "assignee", "due", "status")):
            return {**task, "version": old["version"]}
        kind = "move" if old["status"] != b.status else "edit"
        c.execute("""UPDATE tasks SET title=:title,assignee=:assignee,due=:due,
                     status=:status,version=:version,updated=:now WHERE id=:id""",
                  {**task, "now": now})
    else:
        kind = "task"
        c.execute("""INSERT INTO tasks(id,project,title,assignee,due,status,version,created,updated)
                     VALUES (:id,:project,:title,:assignee,:due,:status,:version,:now,:now)""",
                  {**task, "now": now})
    recipients = {b.assignee, "admin"}
    if not manager:
        recipients.update(editors(c).values())
    log(c, u, kind, project=b.project, task=tid, recipients=recipients)
    return task


class Read(BaseModel):
    model_config = {"extra": "forbid"}
    id: int | None = Field(default=None, gt=0, le=2**63 - 1)


def check_current(c, u):
    # A role or account may have changed while waiting for the write lock.
    if u["role"] != "admin" and not c.execute(
            "SELECT 1 FROM users WHERE id=? AND active=1 AND change=0 AND role=?",
            (u["id"], u["role"])).fetchone():
        raise HTTPException(401, "Lütfen tekrar giriş yapın.")


def register(app, db, auth):
    @app.post("/api/notes/{nid}/comments")
    def add_comment(nid: str, body: Comment, u=Depends(auth)):
        with db(True) as c:
            check_current(c, u)
            return comment(c, u, nid, body.text, body.parent)

    @app.post("/api/tasks")
    def update_task(body: Task, u=Depends(auth)):
        with db(True) as c:
            check_current(c, u)
            return save_task(c, u, body)

    @app.get("/api/notifications/unread")
    def unread(u=Depends(auth)):
        with db() as c:
            check_current(c, u)
            count = c.execute(f"SELECT count(*) {INBOX} AND n.read=0", scope(u)).fetchone()[0]
            return {"count": count}

    @app.post("/api/notifications/read")
    def mark_read(body: Read, u=Depends(auth)):
        with db(True) as c:
            check_current(c, u)
            params = {**scope(u), "id": body.id}
            updated = c.execute(f"""UPDATE notifications SET read=1 WHERE id IN (
                SELECT n.id {INBOX} AND (:id IS NULL OR n.id=:id))""", params)
            if body.id is not None and not updated.rowcount:
                raise HTTPException(404, "Bildirim bulunamadı.")
            return {}
