"""Exercise private Studio snapshots using only generated fixtures."""
from contextlib import closing
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from studio import backup


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.data = self.root / "live"
        self.backups = self.root / "backups"
        self.dest = self.root / "restored"
        backup.prepare(self.data)
        self.image = self.data / "assets" / "fixture.jpg"
        self.image.write_bytes(b"sample")
        self.movie = self.data / "output" / "project" / "1"
        self.movie.mkdir(parents=True)
        for name in ("poster.jpg", "video.mp4", "captions.srt"):
            (self.movie / name).write_bytes(name.encode())
        self.c = self.enterContext(closing(sqlite3.connect(self.data / backup.DB)))
        self.c.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE projects(id, version, doc);
            CREATE TABLE jobs(project, version, state);
            CREATE TABLE sessions(hash);
            CREATE TABLE users(id);
            CREATE TABLE notes(photo);
            CREATE TABLE tasks(title);
            INSERT INTO jobs VALUES ('project',1,'ready');
            INSERT INTO users VALUES (1);
            INSERT INTO sessions VALUES ('fixture');
            INSERT INTO notes VALUES (X'112233');
        """)
        doc = {"format": "reel", "scenes": [{"image": self.image.name}]}
        self.c.execute("INSERT INTO projects VALUES ('project',1,?)", (json.dumps(doc),))
        self.c.execute("INSERT INTO tasks VALUES ('first')")
        self.c.commit()

    def test_wal_and_media_round_trip(self):
        scratch = self.movie / "tmpABC"
        scratch.mkdir()
        (scratch / "partial.mp4").touch()
        point = backup.create(self.data, self.backups)
        self.c.execute("INSERT INTO tasks VALUES ('later')")
        self.c.commit()
        self.dest.mkdir()
        backup.restore(point, self.dest)
        self.assertEqual(self.dest.stat().st_mode & 0o777, 0o700)
        self.assertEqual((self.dest / backup.DB).stat().st_mode & 0o777, 0o600)
        self.assertFalse((self.dest / scratch.relative_to(self.data)).exists())
        self.assertEqual((self.dest / self.image.relative_to(self.data)).read_bytes(), b"sample")
        self.assertEqual((self.dest / self.movie.relative_to(self.data) / "video.mp4").read_bytes(), b"video.mp4")
        with closing(sqlite3.connect(self.dest / backup.DB)) as copy:
            self.assertEqual(copy.execute("SELECT * FROM users").fetchall(), [(1,)])
            self.assertEqual(copy.execute("SELECT * FROM tasks").fetchall(), [("first",)])
            self.assertEqual(copy.execute("SELECT * FROM notes").fetchall(), [(bytes.fromhex("112233"),)])
            self.assertEqual(copy.execute("SELECT * FROM sessions").fetchall(), [])
        self.assertEqual(self.c.execute("SELECT * FROM sessions").fetchall(), [("fixture",)])
        backup.verify(point)

    def test_corrupt_or_incomplete_media_cannot_be_restored(self):
        point = backup.create(self.data, self.backups)
        (point / "data" / self.image.relative_to(self.data)).write_bytes(b"changed")
        with self.assertRaises(ValueError):
            backup.restore(point, self.dest)
        self.assertFalse(self.dest.exists())
        (self.movie / "poster.jpg").unlink()
        with self.assertRaises(ValueError):
            backup.create(self.data, self.backups)
        self.assertEqual(list(self.backups.glob("studio-*")), [point])

    def test_database_integrity_checked_even_with_matching_digest(self):
        point = backup.create(self.data, self.backups)
        bad = b"invalid sqlite data"
        (point / "data" / backup.DB).write_bytes(bad)
        manifest = point / "manifest.json"
        record = json.loads(manifest.read_text())
        record["files"][backup.DB] = hashlib.sha256(bad).hexdigest()
        manifest.write_text(json.dumps(record))
        with self.assertRaises(sqlite3.DatabaseError):
            backup.verify(point)

    def test_paths_and_nonempty_destinations_are_protected(self):
        with self.assertRaises(ValueError):
            backup.create(self.data, self.data / "snapshots")
        point = backup.create(self.data, self.backups)
        with self.assertRaises(ValueError):
            backup.restore(point, self.data)
        with self.assertRaises(ValueError):
            backup.restore(point, point / "in-place")
        self.dest.symlink_to(self.data)
        with self.assertRaises(ValueError):
            backup.restore(point, self.dest)
        record = json.loads((point / "manifest.json").read_text())
        record["files"]["../../outside"] = "bad"
        (point / "manifest.json").write_text(json.dumps(record))
        with self.assertRaises(ValueError):
            backup.restore(point, self.root / "isolated")
        self.assertFalse((self.root / "outside").exists())
        self.assertEqual(self.image.read_bytes(), b"sample")

    def test_private_modes_symlinks_and_low_disk(self):
        self.backups.mkdir()
        self.backups.chmod(0o755)
        with self.assertRaises(ValueError):
            backup.create(self.data, self.backups)
        self.backups.chmod(0o700)
        with patch.object(backup, "RESERVE", 2**60), self.assertRaises(ValueError):
            backup.create(self.data, self.backups)
        link = self.data / "assets" / "external"
        link.symlink_to(self.root)
        with self.assertRaises(ValueError):
            backup.create(self.data, self.backups)
        self.assertFalse(list(self.backups.glob("studio-*")))

    def test_rotation_only_after_success(self):
        latest = datetime(2026, 1, 10, 12, tzinfo=timezone.utc)
        for delta in range(47, -1, -1):
            backup.create(self.data, self.backups, latest - timedelta(days=delta))
        unrelated = self.backups / "studio-otherZ"
        unrelated.mkdir()
        newest = backup.create(self.data, self.backups, latest + timedelta(minutes=10))
        points = sorted(self.backups.glob("studio-20*Z"), reverse=True)
        self.assertEqual(len(points), 11)
        self.assertEqual(points[0], newest)
        dates = [datetime.strptime(p.name, backup.STAMP) for p in points]
        self.assertEqual([d.date() for d in dates[:7]], [(latest - timedelta(days=i)).date() for i in range(7)])
        self.assertEqual(len({d.isocalendar()[:2] for d in dates[7:]}), 4)
        self.assertTrue(unrelated.is_dir())
        self.image.unlink()
        with self.assertRaises(ValueError):
            backup.create(self.data, self.backups, latest + timedelta(days=1))
        self.assertEqual(sorted(self.backups.glob("studio-20*Z"), reverse=True), points)

    def test_cli_does_not_write_sensitive_names_on_error(self):
        result = subprocess.run([sys.executable, backup.__file__, "verify", str(self.root / "personal-name")],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 1)
        self.assertNotIn("personal-name", result.stderr)
        self.assertNotIn("Traceback", result.stderr)


if __name__ == "__main__":
    unittest.main()
