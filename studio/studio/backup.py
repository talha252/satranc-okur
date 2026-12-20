"""Local Studio data snapshots. Run as the service user, outside the web app."""
import argparse
from contextlib import closing
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import sys
from tempfile import TemporaryDirectory

STAMP = "studio-%Y%m%dT%H%M%S%fZ"
DB = "studio.sqlite"
RESERVE = 1024**3


class SnapshotError(ValueError):
    pass


def require(ok, message="Geçersiz dizin veya eksik veri."):
    if not ok:
        raise SnapshotError(message)


def check_space(parent, needed):
    require(shutil.disk_usage(parent).free > RESERVE + needed, "Boş alan yetersiz. En az 1 GiB boş kalmalı.")


def separate(source, target):
    require(not source.is_symlink() and not target.is_symlink())
    a, b = source.resolve(), target.resolve()
    require(not a.is_relative_to(b) and not b.is_relative_to(a))


def media(data, live=False):
    """Render jobs publish finished files by renaming them out of temporary folders."""
    for name in ("assets", "output"):
        root = data / name
        require(root.is_dir() and not root.is_symlink())

        def walk(folder):
            for item in folder.iterdir():
                require(not item.is_symlink())
                if item.is_dir():
                    if live and name == "output" and item.name.startswith("tmp") and item.parent.parent.parent == root:
                        continue
                    yield from walk(item)
                else:
                    require(item.is_file())
                    yield item.relative_to(data)

        yield from walk(root)


def transfer(src, dst=None):
    """Do not follow symbolic links or accept files changing while being copied."""
    with os.fdopen(os.open(src, os.O_RDONLY | os.O_NOFOLLOW), "rb") as stream:
        before = os.fstat(stream.fileno())
        if dst is None:
            digest = hashlib.file_digest(stream, "sha256")
        else:
            dst.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
            digest = hashlib.sha256()
            with dst.open("xb") as out:
                os.fchmod(out.fileno(), 0o600)
                while block := stream.read(1024 * 1024):
                    digest.update(block)
                    out.write(block)
                out.flush()
                os.fsync(out.fileno())
        after = os.fstat(stream.fileno())
        require(before.st_size == after.st_size and before.st_mtime_ns == after.st_mtime_ns)
        return digest.hexdigest()


def check_db(data, hashes):
    # Check only the self-contained copy, without creating WAL/SHM files beside it.
    with closing(sqlite3.connect((data / DB).as_uri() + "?immutable=1", uri=True)) as c:
        c.execute("PRAGMA trusted_schema=OFF")
        require(c.execute("PRAGMA integrity_check").fetchall() == [("ok",)])
        require(not c.execute("PRAGMA foreign_key_check").fetchone())
        tables = {row[0] for row in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        require({"projects", "jobs", "users", "sessions", "notes"} <= tables)
        for pid, version, raw, state in c.execute(
            "SELECT p.id, p.version, p.doc, j.state FROM projects p "
            "LEFT JOIN jobs j ON j.project=p.id AND j.version=p.version"
        ):
            doc = json.loads(raw)
            for scene in doc["scenes"]:
                require("assets/" + scene["image"] in hashes)
            if doc.get("music"):
                require("assets/full.flac" in hashes)
            if state == "ready":
                files = ["poster.jpg"]
                if doc["format"] == "reel":
                    files.extend(["captions.srt", "video.mp4"])
                require(all(f"output/{pid}/{version}/{file}" in hashes for file in files))


def verify(snapshot):
    require(not snapshot.is_symlink())
    manifest = snapshot / "manifest.json"
    require(not manifest.is_symlink() and manifest.is_file())
    record = json.loads(manifest.read_text(encoding="utf-8"))
    require(record["format"] == 1)
    data = snapshot / "data"
    require(not data.is_symlink() and {p.name for p in data.iterdir()} == {DB, "assets", "output"})
    require((data / DB).is_file())
    files = [Path(DB), *media(data)]
    # Never use paths from a manifest as filesystem destinations.
    hashes = {str(p): transfer(data / p) for p in files}
    require(hashes == record["files"], "Dosyalar yedek özetleriyle eşleşmiyor.")
    check_db(data.resolve(), hashes)
    return hashes


def rotate(root):
    """Keep the newest point per day for seven days, then per week for four weeks."""
    days, weeks = set(), set()
    for path in sorted(root.glob("studio-*Z"), reverse=True):
        if path.is_symlink() or not path.is_dir() or not (path / "manifest.json").is_file():
            continue
        try:
            moment = datetime.strptime(path.name, STAMP)
        except ValueError:
            continue
        if moment.strftime(STAMP) != path.name:
            continue
        day, week = moment.date(), moment.isocalendar()[:2]
        if len(days) < 7 and day not in days:
            days.add(day)
        elif day not in days and len(weeks) < 4 and week not in weeks:
            weeks.add(week)
        else:
            shutil.rmtree(path)


def prepare(data):
    for folder in (data, data / "assets", data / "output"):
        folder.mkdir(mode=0o700)


def create(data, backups, moment=None):
    separate(data, backups)
    require((data / DB).is_file() and not (data / DB).is_symlink())
    backups.mkdir(mode=0o700, exist_ok=True)
    require(backups.stat().st_uid == os.geteuid() and not backups.stat().st_mode & 0o077,
            "Yedek dizininin sahibini ve 0700 iznini kontrol edin.")
    fd = os.open(backups / ".lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "r+") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        target = backups / (moment or datetime.now(timezone.utc)).strftime(STAMP)
        require(not target.exists())
        with TemporaryDirectory(dir=backups) as tmp:
            stage = Path(tmp) / "snapshot"
            dest = stage / "data"
            stage.mkdir(mode=0o700)
            prepare(dest)
            with closing(sqlite3.connect((data / DB).resolve().as_uri() + "?mode=ro", uri=True)) as src:
                need = src.execute("PRAGMA page_count").fetchone()[0] * src.execute("PRAGMA page_size").fetchone()[0]
                check_space(backups, need)
                with closing(sqlite3.connect(dest / DB)) as out:
                    src.backup(out, pages=512)
                    out.execute("PRAGMA journal_mode=DELETE")
            (dest / DB).chmod(0o600)
            files = {DB: transfer(dest / DB)}
            for p in media(data, live=True):
                check_space(backups, (data / p).stat().st_size)
                files[str(p)] = transfer(data / p, dest / p)
            with (stage / "manifest.json").open("x", encoding="utf-8") as out:
                os.fchmod(out.fileno(), 0o600)
                json.dump({"format": 1, "files": files}, out, sort_keys=True)
                out.flush()
                os.fsync(out.fileno())
            verify(stage)
            stage.rename(target)
        rotate(backups)
        return target.resolve()


def restore(snapshot, destination):
    separate(snapshot, destination)
    require(not destination.exists() or (destination.is_dir() and not any(destination.iterdir())),
            "Kurtarma hedefi boş olmalı.")
    hashes = verify(snapshot)
    check_space(destination.parent, sum((snapshot / "data" / name).stat().st_size for name in hashes))
    with TemporaryDirectory(dir=destination.parent) as tmp:
        stage = Path(tmp) / "restore"
        prepare(stage)
        for name, expected in hashes.items():
            require(transfer(snapshot / "data" / name, stage / name) == expected)
        with closing(sqlite3.connect(stage / DB)) as c:
            c.execute("PRAGMA trusted_schema=OFF")
            c.execute("DELETE FROM sessions")
            c.commit()
        check_db(stage.resolve(), hashes)
        stage.rename(destination)


def main():
    os.umask(0o077)
    cli = argparse.ArgumentParser(description=__doc__)
    actions = cli.add_subparsers(dest="action", required=True)
    new = actions.add_parser("create")
    new.add_argument("--data", type=Path, default=Path("/var/lib/satranc-studio"))
    new.add_argument("--backups", type=Path, default=Path("/var/backups/satranc-studio"))
    actions.add_parser("verify").add_argument("snapshot", type=Path)
    recover = actions.add_parser("restore")
    recover.add_argument("snapshot", type=Path)
    recover.add_argument("destination", type=Path)
    args = cli.parse_args()
    try:
        if args.action == "create":
            print(create(args.data, args.backups))
        elif args.action == "verify":
            verify(args.snapshot)
            print("Yedek doğrulandı.")
        else:
            restore(args.snapshot, args.destination)
            print("Kurtarma tamamlandı. Yeniden giriş gerekli.")
    except Exception as error:
        # No paths, usernames, database rows or traceback in the service journal.
        reason = str(error) if isinstance(error, SnapshotError) else type(error).__name__
        print(f"Studio {args.action} başarısız. {reason}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
