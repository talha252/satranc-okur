"""Exercise Studio's video editor with two service roles and synthetic assets."""
from contextlib import closing
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from unittest.mock import patch

from studio import backup

if __package__:
    from .test_team import TeamCase, jpeg
else:
    from test_team import TeamCase, jpeg


class FilmApiTests(TeamCase):
    def setUp(self):
        super().setUp()
        self.root = Path(self.enterContext(TemporaryDirectory()))
        assets = self.root / "assets"
        assets.mkdir()
        for name in ("club.jpg", "issue01-cover.jpg", "private.jpg"):
            (assets / name).write_bytes(jpeg())
        (assets / "full.flac").write_bytes(b"fLaC-test")
        self.film = dict(title="Başlangıç", design="film", aspect="9:16", format="reel",
                         music=True, volume=80, musicStart=15, caption="İlk sayı",
                         scenes=[dict(text="İlk hamle", image="issue01-cover.jpg",
                                      duration=2.48, byline="Yayın ekibi", transition="slide")])
        (self.root / "private").mkdir()
        self.template = self.root / "private" / "issue01.json"
        self.template.write_text(json.dumps(self.film))
        (self.root / "seed.json").write_bytes((self.server.ROOT / "seed.json").read_bytes())
        self.server.ROOT = self.portal.ROOT = self.root
        # Queue checks should not depend on an actual browser or ffmpeg worker.
        with patch.object(self.server, "run_worker", lambda: None):
            self.start()

    def test_template_is_a_copy_and_does_not_publish_or_queue(self):
        writer, _ = self.account("katki.test", "contributor")
        draft = writer.get("/api/video-template").json()
        self.assertEqual(draft["scenes"][0]["duration"], 2.48)
        self.assertNotIn("id", draft)
        self.assertIn("issue01-cover.jpg", self.home(writer)["images"])
        self.assertNotIn("private.jpg", self.home(writer)["images"])
        self.assertEqual(writer.get("/api/image/issue01-cover.jpg").content, jpeg())
        music = writer.get("/api/video-music")
        self.assertEqual(music.content, b"fLaC-test")
        self.assertEqual(music.headers["content-type"], "audio/flac")
        self.assertIn("media-src 'self' blob:", music.headers["content-security-policy"])
        self.assertIn("no-store", music.headers["cache-control"])
        self.assertEqual(self.home(writer)["projects"], [])
        saved = self.post(writer, "save", **dict(draft, title="Benim kopyam"))
        self.assertEqual((saved["phase"], saved["job"], saved["version"]), ("draft", "", 1))
        self.assertEqual(writer.get("/api/video-template").json(), draft)
        self.denied(writer, "action", action="render", id=saved["id"], version=1)
        editor, _ = self.account("editor.test", "editor")
        for _ in range(2):
            job = self.post(editor, "action", action="render", id=saved["id"], version=1)
            self.assertEqual(job["job"], "queued")
        with self.server.db() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM jobs").fetchone()[0], 1)
        self.template.unlink()
        self.assertEqual(writer.get("/api/video-template").status_code, 404)
        (self.server.ASSETS / "full.flac").unlink()
        self.assertEqual(writer.get("/api/video-music").status_code, 404)

    def test_scene_image_and_feedback_require_current_shared_version(self):
        reader, reviewer_id = self.account("deneme.test")
        other, _ = self.account("diger.test")
        self.project = self.post(self.owner, "save", **self.film)
        pid = self.project["id"]
        scene = f"/api/scene-image/{pid}/1/0"
        guest = self.client()
        for path in ("/api/video-template", "/api/video-music", f"/api/versions/{pid}", scene):
            self.assertEqual(guest.get(path).status_code, 401)
            self.assertIn(reader.get(path).status_code, (403, 404))
        self.share(reviewer_id)
        image = reader.get(scene)
        self.assertEqual(image.content, jpeg())
        self.assertEqual(image.headers["content-type"], "image/jpeg")
        self.assertEqual(other.get(scene).status_code, 404)
        for suffix in ("1/-1", "1/1", "2/0"):
            self.assertEqual(reader.get(f"/api/scene-image/{pid}/{suffix}").status_code, 404)
        for path in ("/api/video-template", "/api/video-music", f"/api/versions/{pid}",
                     "/api/image/issue01-cover.jpg"):
            self.assertEqual(reader.get(path).status_code, 403)
        nid = self.note(reader, self.project)
        revised = self.post(self.owner, "save", **dict(self.project, title="İkinci sürüm"))
        self.assertEqual(revised["phase"], "draft")
        self.assertEqual(reader.get(scene).status_code, 404)
        self.assertEqual(self.owner.get(scene).status_code, 404)
        self.assertEqual(self.home(reader)["notes"][0]["id"], nid)
        self.assertEqual(self.home(reader)["projects"], [])
        self.assertEqual(self.owner.get(f"/api/scene-image/{pid}/2/0").content, jpeg())

    def test_document_validation_and_classic_compatibility(self):
        for change in (dict(format="post"), dict(aspect="3:2"), dict(volume=-1),
                       dict(volume=101), dict(musicStart=31), dict(design="freeform"),
                       dict(scenes=[dict(self.film["scenes"][0], duration=30)] * 7)):
            self.denied(self.owner, "save", codes=(400, 422), **dict(self.film, **change))
        for change in (dict(text=" "), dict(byline="a"*121), dict(eyebrow="a"*81),
                       dict(subtitle="a"*201), dict(color="red"), dict(layout="url"),
                       dict(x=-1), dict(y=101), dict(fx=101), dict(fy=-1), dict(scale=146),
                       dict(transition="tilt"), dict(duration=0.99), dict(duration=30.1),
                       dict(image="../club.jpg")):
            scene = dict(self.film["scenes"][0], **change)
            self.denied(self.owner, "save", codes=(400, 422), **dict(self.film, scenes=[scene]))
        scene = dict(self.film["scenes"][0], color="#FAB210", layout="paper", scale=112,
                     x=43.2, y=69.1, fx=20, fy=40, eyebrow="Dergi", subtitle="Örnek")
        for aspect in ("16:9", "9:16", "1:1"):
            saved = self.post(self.owner, "save", **dict(self.film, aspect=aspect, scenes=[scene]))
            self.assertEqual(saved["aspect"], aspect)
            self.assertEqual(saved["scenes"], [scene])
        classic = self.post(self.owner, "save", **self.project)
        self.assertEqual(classic["scenes"], self.project["scenes"])
        self.assertIs(type(classic["scenes"][0]["duration"]), int)
        self.assertEqual(self.owner.get(f"/api/scene-image/{classic['id']}/2/0").status_code, 404)
        self.denied(self.owner, "save", codes=(400, 422), **dict(self.film, design="classic"))

    def test_history_restore_conflict_and_snapshot(self):
        # Simulate the first edit of a document from before history was available.
        pid = self.project["id"]
        url = f"/api/versions/{pid}"
        first = self.owner.get(url).json()
        self.assertEqual([v["version"] for v in first], [1])
        revised = self.post(self.owner, "save", **dict(self.project, title="Düzeltme"))
        self.denied(self.owner, "save", codes=(409,), **self.project)
        self.portal.init()
        self.assertEqual([v["version"] for v in self.owner.get(url).json()], [2, 1])
        restored = self.post(self.owner, "save", id=pid, version=revised["version"], **first[0]["doc"])
        self.assertEqual((restored["title"], restored["version"]), (self.project["title"], 3))
        history = self.owner.get(url).json()
        self.assertEqual([v["version"] for v in history], [3, 2, 1])
        self.assertEqual(history[-1], first[0])
        self.assertEqual(history[1]["doc"]["title"], "Düzeltme")
        snapshot = backup.create(self.server.DATA, self.root / "backups")
        destination = self.root / "restored"
        backup.restore(snapshot, destination)
        with closing(sqlite3.connect(destination / backup.DB)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM project_versions").fetchone()[0], 2)
            self.assertEqual(db.execute("SELECT version FROM projects WHERE id=?", (pid,)).fetchone()[0], 3)

    def test_contributor_history_checks_assignments_and_current_image_access(self):
        writer, uid = self.account("katki.test", "contributor")
        first = self.post(self.owner, "save", **dict(self.film, title="Önceki özel sürüm"))
        self.project = self.post(self.owner, "save", **dict(first, title="Ekip çalışması"))
        url = "/api/versions/" + self.project["id"]
        self.assertEqual(writer.get(url).status_code, 404)
        self.share(uid)
        second = writer.get(url).json()
        self.assertEqual([v["version"] for v in second], [2])
        scene = dict(self.film["scenes"][0], image="private.jpg")
        third = self.post(self.owner, "save", **dict(self.project, scenes=[scene]))
        self.assertEqual([v["version"] for v in writer.get(url).json()], [3, 2])
        self.assertEqual(writer.get("/api/image/private.jpg").status_code, 200)
        fourth = self.post(writer, "save", id=third["id"], version=3, **second[0]["doc"])
        self.assertEqual([v["version"] for v in writer.get(url).json()], [4, 2])
        self.assertEqual(writer.get("/api/image/private.jpg").status_code, 404)
        self.assertEqual([v["version"] for v in self.owner.get(url).json()], [4, 3, 2, 1])
        self.post(self.owner, "action", action="unshare", id=fourth["id"], version=4)
        self.assertEqual(writer.get(url).status_code, 404)
