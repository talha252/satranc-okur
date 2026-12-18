# SPDX-License-Identifier: MIT
"""Stage Gaby part B and optional part A championship games from 2008–2019."""
import argparse
from contextlib import closing
import hashlib
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile
import zipfile


GABY_SHA256 = "31cd20b917e0c73949766bc5f5b16dadc5ecb94101f17ea87fd00387caa7dd97"
GABY_BASE = "gaby_autres_2026-11-12/gaby_autres"
CANDIDATES = 4_185_906
LICHESS_SHA256 = "b9c4c0a3fe902b9f67e96ed3bc98ff3e548d048932fe22f37a6e9c6fea5a62ce"
LICHESS_BASE = "gaby_lichess_2026-11-12/gaby_lichess"
CHAMPIONSHIP_COUNTS = (120, 283)


def extract(archive, directory, lichess=False):
    """Only open the pinned release and write fixed filenames, ignoring other members."""
    prefix = LICHESS_BASE if lichess else GABY_BASE
    digest = LICHESS_SHA256 if lichess else GABY_SHA256
    base = directory / Path(prefix).name
    with archive.open("rb") as raw:
        if hashlib.file_digest(raw, "sha256").hexdigest() != digest:
            raise ValueError(f"Gaby SHA-256 mismatch. Expected the 2026-11-12 {base.name} ZIP.")
        raw.seek(0)
        with zipfile.ZipFile(raw) as z:
            for suffix in (".si4", ".sg4", ".sn4"):
                member = prefix + suffix
                if z.namelist().count(member) != 1:
                    raise ValueError("Missing or ambiguous Scid member: " + member)
                with z.open(member) as source, base.with_suffix(suffix).open("xb") as out:
                    shutil.copyfileobj(source, out, 1024*1024)
    return base


def connect(path):
    return closing(sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True))


def baseline(path):
    with connect(path) as c:
        sources = c.execute("SELECT * FROM counts ORDER BY source").fetchall()
        if [row[0] for row in sources] != [1, 2] or c.execute(
                "SELECT 1 FROM sqlite_master WHERE name='edition'").fetchone():
            raise ValueError("Expected a two-source base without a previous extension")
        (updated,) = c.execute("SELECT updated FROM build").fetchall()
        first_new = c.execute("SELECT MAX(id)+1 FROM games").fetchone()[0]
        if not updated[0] or first_new is None:
            raise ValueError("Incomplete base snapshot")
        return sources, (updated[0], first_new)


def verify(path, sources, stamp, lichess=False):
    with connect(path) as c:
        rows = c.execute("SELECT * FROM counts ORDER BY source").fetchall()
        if len(rows) != (4 if lichess else 3) or rows[:2] != sources or rows[2][0] != 3:
            raise ValueError("Unexpected source counts")
        _, added, skipped, start, end = rows[2]
        if added <= 0 or skipped < 0 or added + skipped != CANDIDATES:
            raise ValueError(f"Expected {CANDIDATES} candidates, got {added} added and {skipped} skipped")
        if (start, end) != (2008, 2019):
            raise ValueError("Unexpected year bounds")
        if lichess:
            if rows[3][:3] != (4, *CHAMPIONSHIP_COUNTS):
                raise ValueError("Unexpected Gaby part A championship counts")
            # The indexer appends the small championship set after part B.
            extra = c.execute("""
                SELECT COUNT(*), MIN(substr(date,1,4)), MAX(substr(date,1,4))
                FROM games WHERE id>=? AND source=4 AND url='Lichess'
                AND instr(event,'World Championship')>0 AND substr(date,1,4) BETWEEN '2008' AND '2019'
                """, (stamp[1] + added,)).fetchone()
            if extra != (rows[3][1], str(rows[3][3]), str(rows[3][4])):
                raise ValueError("Unexpected Gaby part A credit, event or dates")
            added += rows[3][1]
            skipped += rows[3][2]
        if c.execute("SELECT parent,first_new FROM edition").fetchall() != [stamp]:
            raise ValueError("The extension did not preserve the base edition")
        (updated,) = c.execute("SELECT updated FROM build").fetchall()
        if not updated[0] or updated[0] == stamp[0]:
            raise ValueError("Build timestamp missing or not advanced")
        # Check the rows themselves, not just the indexer's accounting. Avoid
        # materializing a list of millions of records or grouping their moves.
        summary = c.execute("""
            SELECT COUNT(*), SUM(source=1), SUM(source=2), SUM(source=3), SUM(source=4),
                   SUM(CASE WHEN (source>=3) != (id>=?) THEN 1 ELSE 0 END),
                   COUNT(DISTINCT CASE WHEN source=3 AND length(url)>0
                     AND substr(date,1,4) BETWEEN '2008' AND '2019' THEN substr(date,1,4) END),
                   SUM(CASE WHEN source=3 AND (coalesce(url,'')='' OR
                     coalesce(substr(date,1,4),'') NOT BETWEEN '2008' AND '2019') THEN 1 ELSE 0 END)
            FROM games""", (stamp[1],)).fetchone()
        counts = [row[1] for row in rows]
        if not lichess:
            counts.append(0)
        if summary != (sum(counts), *counts, 0, 12, 0):
            raise ValueError("Game rows, continuity, credits or year coverage inconsistent")
        if c.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
            raise ValueError("SQLite quick_check failed")
        return added, skipped


def stage(base, archive, output, indexer, converter, lichess_part=None):
    if os.path.lexists(output):
        raise FileExistsError(f"Use a new staging filename: {output}")
    for db in (base, output):
        for suffix in ("-wal", "-shm", "-journal"):
            if os.path.lexists(str(db) + suffix):
                raise ValueError(f"Found a database sidecar for {db}")
    with tempfile.TemporaryDirectory(dir=output.parent, prefix=".extend-") as tmp:
        work = Path(tmp).resolve()
        staged = work / "expanded.db"
        shutil.copyfile(base, staged)
        sources, stamp = baseline(staged)
        parts = [("3", extract(archive, work))]
        if lichess_part is not None:
            parts.append(("4", extract(lichess_part, work, lichess=True)))
        for source, scid in parts:
            command = [converter, scid, "--date", "2008..2019"]
            with subprocess.Popen(command, stdout=subprocess.PIPE) as export:
                try:
                    subprocess.run([indexer, staged, source], stdin=export.stdout, check=True)
                finally:
                    export.stdout.close()
                if export.wait():
                    raise subprocess.CalledProcessError(export.returncode, command)
        result = verify(staged, sources, stamp, lichess=lichess_part is not None)
        staged.chmod(0o440)
        # Atomic, including when another process has claimed the output name.
        os.link(staged, output)
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--indexer", type=Path, default=Path(__file__).with_name("indexer"))
    parser.add_argument("--scidtopgn", type=Path, required=True)
    parser.add_argument("--lichess-part", type=Path, help="Pinned Gaby part A ZIP for World Championship games")
    args = parser.parse_args()
    added, skipped = stage(args.base, args.archive, args.output,
                           args.indexer.resolve(strict=True), args.scidtopgn.resolve(strict=True), args.lichess_part)
    print(f"Staged {args.output}. Added {added:,} games, skipped {skipped:,}.")


if __name__ == "__main__":
    main()
