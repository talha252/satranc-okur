# SPDX-License-Identifier: MIT
"""Offline regression for pinned extraction, the compiled indexer and safe staging."""
from contextlib import closing
import hashlib
import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import extend


def record(year, white="Alpha", part="B", source="OlimpBase"):
    return (f'[Event "Cup {year}"]\n[Date "{year}.05.05"]\n[White "{white}"]\n'
            f'[Black "Beta"]\n[Result "1-0"]\n[GabyPart "{part}"]\n[Source "{source}"]\n\n'
            '1. e4 e5 2. Nf3 Nc6 1-0\n\n')


class StagingTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.base = self.root / "before.db"
        self.output = self.root / "after.db"
        self.zip = self.root / "sample.zip"
        self.converter = self.root / "convert"
        self.indexer = Path(os.environ.get("INDEXER", "./indexer")).resolve()
        with zipfile.ZipFile(self.zip, "w") as z:
            for suffix in (".si4", ".sg4", ".sn4"):
                z.writestr(extend.GABY_BASE + suffix, b"sample")
            z.writestr("../unexpected", b"ignored")
            z.writestr(extend.GABY_BASE + ".ord", b"ignored")
        self.digest = hashlib.sha256(self.zip.read_bytes()).hexdigest()

    def test_pin_and_members(self):
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            extend.extract(self.zip, self.root)
        with patch.object(extend, "GABY_SHA256", self.digest):
            extend.extract(self.zip, self.root)
        self.assertEqual(sorted(f.name for f in self.root.iterdir()),
                         ["gaby_autres.sg4", "gaby_autres.si4", "gaby_autres.sn4", "sample.zip"])

    def test_no_overwrite(self):
        self.output.write_bytes(b"running")
        with self.assertRaises(FileExistsError):
            extend.stage(self.base, self.zip, self.output, self.indexer, self.converter)
        self.assertEqual(self.output.read_bytes(), b"running")
        self.output.unlink()
        self.output.symlink_to(self.base)
        with self.assertRaises(FileExistsError):
            extend.stage(self.base, self.zip, self.output, self.indexer, self.converter)
        self.assertFalse(self.base.exists())

    def test_append(self):
        if not self.indexer.is_file() and "INDEXER" not in os.environ:
            self.skipTest("Compile the indexer or set INDEXER")
        for source, game in [(1, record(1993)), (2, record(2010, "Prior"))]:
            subprocess.run([self.indexer, self.base, str(source)], input=game, text=True, check=True)
        with closing(sqlite3.connect(self.base)) as c:
            c.execute("UPDATE build SET updated='2026-11-01T00:00:00Z'")
            c.commit()
            original = c.execute("SELECT * FROM games ORDER BY id").fetchall()
        before = self.base.read_bytes()
        # Keep a distinct pairing with the same score, reject both kinds of
        # exact duplicates, wrong years/part, anonymous players and no credit.
        games = [record(y) for y in range(2008, 2020)] + [
            record(2008), record(2010, "Prior"), record(2007), record(2020),
            record(2016, "Else", "A"), record(2016, "?"), record(2016, "Else", source="")]
        part_a = self.root / "part_a.zip"
        with zipfile.ZipFile(part_a, "w") as z:
            for suffix in (".si4", ".sg4", ".sn4"):
                z.writestr(extend.LICHESS_BASE + suffix, b"part A fixture")
        part_a_digest = hashlib.sha256(part_a.read_bytes()).hexdigest()
        def championship(year, name, part="A", source="Lichess"):
            return record(year, name, part, source).replace("Cup ", "FIDE World Championship ")
        championships = [championship(2013, f"Player{i}") for i in range(120)]
        championships += [record(2011, f"Other{i}", "A", "Lichess") for i in range(280)]
        championships += [championship(2020, "Late"), championship(2013, "Wrong", part="B"),
                          championship(2013, "Wrong", source="OlimpBase")]
        self.converter.write_text(
            "#!/usr/bin/env python3\nimport sys, pathlib\n"
            "assert sys.argv[2:] == ['--date','2008..2019']\n"
            "base=pathlib.Path(sys.argv[1])\n"
            "assert base.name in ('gaby_autres','gaby_lichess') and base.with_suffix('.si4').is_file()\n"
            "print(" + repr("".join(games)) + " if base.name=='gaby_autres' else "
            + repr("".join(championships)) + ")\n")
        self.converter.chmod(0o700)

        def stage(extra=None):
            return extend.stage(self.base, self.zip, self.output, self.indexer, self.converter, extra)

        with patch.object(extend, "GABY_SHA256", self.digest):
            with self.assertRaisesRegex(ValueError, "candidates"):
                stage()
            self.assertFalse(self.output.exists())
            with patch.object(extend, "CANDIDATES", len(games)):
                self.assertEqual(stage(), (12, 7))
                self.output.rename(self.root / "accepted.db")
                with self.assertRaisesRegex(ValueError, "SHA-256"):
                    stage(part_a)
                with patch.object(extend, "LICHESS_SHA256", part_a_digest):
                    with patch.object(extend, "CHAMPIONSHIP_COUNTS", (119, 284)):
                        with self.assertRaisesRegex(ValueError, "championship counts"):
                            stage(part_a)
                        self.assertFalse(self.output.exists())
                    self.assertEqual(stage(part_a), (132, 290))
                    self.output.rename(self.root / "complete.db")
                with self.converter.open("a") as f:
                    f.write("sys.exit(5)\n")
                with self.assertRaises(subprocess.CalledProcessError):
                    stage()
                self.assertFalse(self.output.exists())
        self.assertEqual(self.base.read_bytes(), before)
        self.assertFalse(list(self.root.glob(".extend-*")))
        with extend.connect(self.root / "accepted.db") as c:
            self.assertEqual(c.execute("SELECT * FROM games WHERE id<3 ORDER BY id").fetchall(), original)
            self.assertEqual(c.execute("SELECT * FROM edition").fetchall(), [("2026-11-01T00:00:00Z", 3)])
            self.assertEqual(c.execute("SELECT * FROM counts WHERE source=3").fetchall(), [(3, 12, 7, 2008, 2019)])
            self.assertEqual(c.execute("SELECT rowid FROM idx WHERE idx MATCH 'yr:2010' ORDER BY rowid").fetchall(),
                             [(2,), (5,)])
            self.assertEqual(c.execute("SELECT DISTINCT url FROM games WHERE source=3").fetchall(), [("OlimpBase",)])
        with extend.connect(self.root / "complete.db") as c:
            self.assertEqual(c.execute("SELECT * FROM edition").fetchall(), [("2026-11-01T00:00:00Z", 3)])
            self.assertEqual(c.execute("SELECT * FROM counts WHERE source=4").fetchall(), [(4, 120, 283, 2013, 2013)])
            self.assertEqual(c.execute("SELECT DISTINCT url FROM games WHERE source=4").fetchall(), [("Lichess",)])
            self.assertEqual(c.execute("SELECT COUNT(*) FROM idx WHERE idx MATCH 'ev:Championship'").fetchone(), (120,))


if __name__ == "__main__":
    unittest.main()
