"""Exercise Studio collaboration against two ASGI roles sharing a temporary database."""
import base64
import json
import secrets
import unittest
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient

if __package__:
    from .test_api import OWNER, jpeg, load_role
else:
    from test_api import OWNER, jpeg, load_role


class TeamCase(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(TemporaryDirectory())
        self.server, self.base = load_role("admin", directory)
        self.portal, self.origin = load_role("review", directory)
        self.passwords = {}

    def start(self):
        self.owner = self.enterContext(TestClient(
            self.server.app, base_url=self.base,
            headers={"origin": self.base, "x-studio": "1", "tailscale-user-login": OWNER}))
        self.project = self.home(self.owner)["projects"][0]

    def client(self):
        return self.enterContext(TestClient(
            self.portal.app, base_url=self.origin, headers={"origin": self.origin, "x-studio": "1"}))

    def home(self, client):
        response = client.get("/api/home")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def post(self, client, path, **data):
        result = client.post("/api/" + path, json=data)
        self.assertEqual(result.status_code, 200, (path, result.status_code))
        return result.json()

    def denied(self, client, path, codes=(403, 404), **data):
        result = client.post("/api/" + path, json=data)
        self.assertIn(result.status_code, codes, (path, result.status_code))

    def account(self, name, role="reviewer"):
        client = self.client()
        credentials = self.post(self.owner, "users", action="create", name=name, role=role)
        login = self.post(client, "login", **credentials)
        client.headers["authorization"] = "Bearer " + login["token"]
        self.assertTrue(login["change"])
        self.assertEqual(client.get("/api/home").status_code, 403)
        self.passwords[name] = secrets.token_urlsafe(24)
        self.post(client, "password", password=self.passwords[name])
        home = self.home(client)
        self.assertEqual(home["role"], role)
        self.assertFalse(home["admin"])
        self.assertEqual(home["users"], [])
        return client, home["userId"]

    def share(self, *users):
        return self.post(self.owner, "action", id=self.project["id"], version=self.project["version"],
                         action="review", assigned=users)

    def note(self, client, project=None):
        payload = dict(project=project["id"] if project else "reader",
                       version=project["version"] if project else 1, route="#/sample", title="Örnek",
                       frame=0, text="Bir saniye daha görünsün.", marks="[]", dims="85×110",
                       photo="data:image/jpeg;base64," + base64.b64encode(jpeg()).decode())
        return self.post(client, "notes", **payload)["id"]


class UpgradeTests(TeamCase):
    def test_legacy_database_survives_multiple_startups(self):
        # Construct the previous schema, without using the new account or migration code.
        server = self.server
        doc = json.loads((server.ROOT / "seed.json").read_text())[0]
        token, salt = secrets.token_urlsafe(32), server.uid()
        digest = server.password(secrets.token_urlsafe(24), salt)
        user, project, note = server.uid(), server.uid(), server.uid()
        image = jpeg()
        with server.db() as db:
            db.executescript("""
                CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT UNIQUE, salt TEXT, pass TEXT,
                                    active INTEGER, change INTEGER, expires INTEGER);
                CREATE TABLE sessions (hash TEXT PRIMARY KEY, user TEXT, until INTEGER);
                CREATE TABLE projects (id TEXT PRIMARY KEY, doc TEXT, version INTEGER, edited INTEGER,
                                       phase TEXT, due TEXT, assigned TEXT);
                CREATE TABLE jobs (project TEXT, version INTEGER, state TEXT, PRIMARY KEY(project,version));
                CREATE TABLE notes (id TEXT PRIMARY KEY, author TEXT, project TEXT, version INTEGER,
                                    title TEXT, route TEXT, frame REAL, text TEXT, created INTEGER,
                                    state TEXT, reply TEXT, photo BLOB, marks TEXT, dims TEXT);
            """)
            db.execute("INSERT INTO users VALUES (?, 'deneme', ?, ?, 1, 0, 0)", (user, salt, digest))
            db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (server.sha(token), user, server.now() + 3600))
            db.execute("INSERT INTO projects VALUES (?, ?, 7, ?, 'review', '', ?)",
                       (project, json.dumps(doc), server.now(), json.dumps([user])))
            db.execute("""INSERT INTO notes VALUES (?, 'deneme', ?, 7, 'Başlık', '#/', 0, 'Bir not',
                          ?, 'working', 'Eski yanıt', ?, '[]', '85×110')""", (note, project, server.now(), image))

        # Both services initialize on startup. Repeated migrations must not reset an account or reply.
        self.portal.init()
        self.start()
        client = self.client()
        client.headers["authorization"] = "Bearer " + token
        home = self.home(client)
        self.assertEqual((home["role"], home["userId"]), ("reviewer", user))
        self.assertEqual([(p["id"], p["version"]) for p in home["projects"]], [(project, 7)])
        self.assertEqual(self.project["assigned"], [user])
        self.assertEqual([(n["id"], n["reply"], n["state"]) for n in home["notes"]],
                         [(note, "Eski yanıt", "working")])
        self.assertEqual(client.get("/api/notes/" + note).content, image)
        self.post(client, f"notes/{note}/comments", text="Teşekkürler.")
        self.portal.init()
        saved = self.home(self.owner)["notes"][0]
        self.assertEqual([c["text"] for c in saved["comments"]], ["Eski yanıt", "Teşekkürler."])
        self.assertEqual(saved["reply"], "Eski yanıt")
        with server.db() as db:
            row = db.execute("SELECT salt, pass, active, change FROM users WHERE id=?", (user,)).fetchone()
        self.assertEqual(tuple(row), (salt, digest, 1, 0))


class CollaborationTests(TeamCase):
    def setUp(self):
        super().setUp()
        self.start()

    def test_role_boundaries_assignment_revision_and_session_revocation(self):
        editor, edit_id = self.account("edit.test", "editor")
        writer, write_id = self.account("metin.test", "contributor")
        reader, read_id = self.account("incele.test")
        self.assertEqual(self.home(self.owner)["role"], "admin")
        self.denied(self.owner, "users", codes=(400, 422), action="create", name="test.owner", role="admin")
        for client in (editor, writer, reader):
            self.denied(client, "users", action="role", name="incele.test", role="editor")
        for client in (writer, reader):
            self.denied(client, "save", **self.project)
            self.assertEqual(self.home(client)["projects"], [])
        self.assertEqual({p["id"] for p in self.home(editor)["projects"]},
                         {p["id"] for p in self.home(self.owner)["projects"]})
        shared = self.share(write_id, read_id)
        action = dict(id=shared["id"], version=shared["version"])
        self.denied(editor, "action", **action, action="review", assigned=[read_id])
        self.denied(writer, "action", **action, action="ready")
        self.denied(reader, "save", **shared)
        revised = self.post(writer, "save", **dict(shared, title="Düzenlenmiş metin"))
        self.assertEqual(revised["version"], shared["version"] + 1)
        self.assertEqual(self.home(reader)["projects"], [])
        self.assertEqual(self.home(writer)["projects"][0]["title"], revised["title"])
        self.assertEqual(self.home(editor)["projects"][0]["title"], revised["title"])
        self.denied(editor, "save", codes=(409,), **shared)
        approved = self.post(editor, "action", id=shared["id"], version=revised["version"], action="ready")
        self.assertEqual(approved["phase"], "ready")
        archived = self.post(editor, "action", id=shared["id"], version=revised["version"], action="archive")
        self.assertEqual(archived["phase"], "archive")
        self.post(self.owner, "users", action="role", name="edit.test", role="reviewer")
        self.assertEqual(editor.get("/api/home").status_code, 401)
        self.post(self.owner, "users", action="disable", name="metin.test")
        self.assertEqual(writer.get("/api/home").status_code, 401)
        home = self.home(self.owner)
        self.assertTrue(home["activity"])
        self.assertEqual(next(u["role"] for u in home["users"] if u["id"] == edit_id), "reviewer")

    def test_contributor_media_tracks_project_scope(self):
        writer, write_id = self.account("metin.test", "contributor")
        peer, peer_id = self.account("metin.baska", "contributor")
        upload = writer.post("/api/upload", content=jpeg())
        self.assertEqual(upload.status_code, 200)
        image = upload.json()["name"]
        document = dict(title="Çalışma", caption="Örnek", format="post",
                        scenes=[dict(image=image, text="Başlık", duration=3)])
        draft = self.post(writer, "save", **document)
        self.assertEqual([p["id"] for p in self.home(writer)["projects"]], [draft["id"]])
        self.assertEqual(self.home(peer)["projects"], [])
        self.assertIn(image, self.home(self.owner)["images"])
        self.assertNotIn(image, self.home(peer)["images"])
        self.assertEqual(peer.get("/api/image/" + image).status_code, 404)
        self.denied(peer, "save", codes=(400, 403, 404), **document)
        self.denied(peer, "preview", codes=(400, 403, 404), **document)
        self.project = draft
        self.share(write_id, peer_id)
        self.assertEqual(peer.get("/api/image/" + image).status_code, 200)
        self.assertEqual(peer.post("/api/preview", json=document).status_code, 200)
        self.post(self.owner, "action", id=draft["id"], version=draft["version"], action="unshare")
        self.assertEqual(self.home(peer)["projects"], [])
        self.assertEqual(peer.get("/api/image/" + image).status_code, 404)
        self.assertEqual(writer.get("/api/image/" + image).status_code, 200)
        self.denied(writer, "save", **draft)

    def test_thread_membership_mentions_and_inbox_isolation(self):
        editor, _ = self.account("edit.test", "editor")
        author, author_id = self.account("not.test")
        peer, peer_id = self.account("kisi.test")
        shared = self.share(author_id, peer_id)
        nid = self.note(author, shared)
        private = self.note(author)
        thread = f"notes/{nid}/comments"
        self.assertEqual(peer.get("/api/notes/" + private).status_code, 404)
        self.denied(peer, f"notes/{private}/comments", text="Okuyucu notu")
        self.assertEqual(editor.get("/api/notes/" + private).status_code, 200)
        self.post(editor, f"notes/{private}/comments", text="Okuyucu notu")
        self.post(editor, f"notes/{private}", state="done", reply="Tamamlandı.")
        private_note = next(n for n in self.home(author)["notes"] if n["id"] == private)
        self.assertEqual(private_note["state"], "done")
        self.assertEqual([c["text"] for c in private_note["comments"]], ["Okuyucu notu", "Tamamlandı."])
        self.assertEqual(peer.get("/api/notes/" + nid).status_code, 404)
        self.denied(peer, thread, text="Aynı taslakta başka bir kişi")
        self.post(author, "notifications/read")
        self.assertEqual(author.get("/api/notifications/unread").json()["count"], 0)
        first = self.post(editor, thread, text="@not.test Süreyi uzatalım mı?")["id"]
        self.assertEqual(author.get("/api/notifications/unread").json()["count"], 1)
        second = self.post(author, thread, text="@admin Evet.", parent=first)["id"]
        self.denied(self.owner, f"notes/{private}/comments", codes=(400, 404, 422), parent=first, text="Yanıt")
        self.denied(author, thread, codes=(400, 422), text="  ")
        self.denied(author, thread, codes=(400, 403, 404, 422), text="@kisi.test Bu notu incele.")
        note = next(n for n in self.home(author)["notes"] if n["id"] == nid)
        comments = {c["id"]: c for c in note["comments"]}
        self.assertEqual(set(comments), {first, second})
        self.assertEqual(comments[second]["parent"], first)
        self.assertEqual(comments[first]["author"], "edit.test")
        self.assertNotIn("kisi.test", note["mentionable"])
        self.assertNotIn(nid, json.dumps(self.home(peer)))
        self.assertNotIn(private, json.dumps(self.home(peer)))
        self.assertTrue(any(n["note"] == nid and not n["read"] for n in self.home(self.owner)["notifications"]))
        notice = next(n for n in self.home(author)["notifications"] if n["note"] == nid and not n["read"])
        self.denied(peer, "notifications/read", id=notice["id"])
        self.assertFalse(next(n["read"] for n in self.home(author)["notifications"] if n["id"] == notice["id"]))
        self.post(author, "notifications/read", id=notice["id"])
        self.assertTrue(next(n["read"] for n in self.home(author)["notifications"] if n["id"] == notice["id"]))
        self.post(self.owner, "notifications/read")
        self.assertFalse(any(not n["read"] for n in self.home(self.owner)["notifications"]))
        self.post(self.owner, "users", action="role", name="edit.test", role="reviewer")
        self.denied(editor, thread, codes=(401,), text="Erişim kapalı")
        old_editor = self.client()
        login = self.post(old_editor, "login", name="edit.test", password=self.passwords["edit.test"])
        old_editor.headers["authorization"] = "Bearer " + login["token"]
        restricted = self.home(old_editor)
        self.assertEqual(restricted["role"], "reviewer")
        self.assertNotIn(nid, json.dumps(restricted))
        self.assertNotIn(private, json.dumps(restricted))
        self.assertEqual(old_editor.get("/api/notifications/unread").json()["count"], 0)
        self.denied(old_editor, thread, text="Erişim kapalı")

    def test_task_scope_deadlines_status_and_conflicts(self):
        editor, edit_id = self.account("edit.test", "editor")
        reader, read_id = self.account("incele.test")
        other, other_id = self.account("diger.test")
        shared = self.share(read_id)
        task = dict(project=shared["id"], title="Görseli incele", due="2032-02-29", assignee=read_id, status="todo")
        self.denied(reader, "tasks", **task)
        self.denied(editor, "tasks", codes=(400, 403, 404, 422), **dict(task, assignee=other_id))
        for invalid in (dict(title="  "), dict(due="2031-02-29"), dict(status="invalid")):
            self.denied(self.owner, "tasks", codes=(400, 422), **dict(task, **invalid))
        created = self.post(editor, "tasks", **task)
        tid = created["id"]
        self.assertEqual([t["id"] for t in self.home(reader)["tasks"]], [tid])
        self.assertTrue(any(n["task"] == tid for n in self.home(reader)["notifications"]))
        self.assertNotIn(tid, json.dumps(self.home(other)))
        update = dict(task, id=tid, version=created["version"], status="doing")
        self.denied(other, "tasks", **update)
        for change in (dict(title="Başka görev"), dict(assignee=edit_id), dict(due=""), dict(project="reader")):
            self.denied(reader, "tasks", codes=(400, 403, 404, 422), **dict(update, **change))
        doing = self.post(reader, "tasks", **update)
        self.assertEqual(doing["version"], created["version"] + 1)
        self.denied(self.owner, "tasks", codes=(409,), **update)
        self.post(reader, "tasks", **dict(update, version=doing["version"], status="done"))
        self.assertEqual(self.home(self.owner)["tasks"][0]["status"], "done")
        self.assertEqual(self.home(editor)["tasks"][0]["due"], task["due"])
        self.share(other_id)
        self.assertNotIn(tid, json.dumps(self.home(reader)))
        reader_task = self.post(editor, "tasks", **dict(task, project="reader", due=""))
        self.assertEqual([t["id"] for t in self.home(reader)["tasks"]], [reader_task["id"]])
        self.assertNotIn(reader_task["id"], json.dumps(self.home(other)))
        self.assertEqual(len(self.home(editor)["tasks"]), 2)


if __name__ == "__main__":
    unittest.main()
