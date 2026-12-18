# SPDX-License-Identifier: MIT
"""Rebuild a separate database from the two archive sources. Does not publish it."""
import argparse
import hashlib
import os
import re
import shutil
import sqlite3
import subprocess
import urllib.request
from contextlib import closing
from pathlib import Path

HERE=Path(__file__).resolve().parent
BROADCAST="https://database.lichess.org/broadcast/"
ORIGINAL="https://ndownloader.figshare.com/files/6971717"

def checked(path,url,digest,algo,limit):
    if not path.exists():
        temp=path.with_suffix(path.suffix+".partial")
        with urllib.request.urlopen(url,timeout=120) as resp, temp.open("wb") as sink:
            if not resp.geturl().startswith("https://"):raise RuntimeError("HTTPS required")
            while chunk:=resp.read(1024*1024):
                if sink.tell()+len(chunk)>limit:raise RuntimeError("Unexpected file size")
                sink.write(chunk)
        check(temp,digest,algo)
        temp.rename(path)
    else:check(path,digest,algo)

def check(path,digest,algo):
    with path.open("rb") as f:
        if hashlib.file_digest(f,algo).hexdigest()!=digest:raise ValueError("Checksum mismatch: "+path.name)

def feed(indexer,output,number,command):
    with subprocess.Popen(command,stdout=subprocess.PIPE) as proc:
        try:subprocess.run([indexer,output,str(number)],stdin=proc.stdout,check=True)
        finally:proc.stdout.close()
        if proc.wait()!=0:raise IOError("Decompression failed")

def main():
    p=argparse.ArgumentParser()
    p.add_argument("raw",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--indexer",type=Path,default=HERE/"indexer")
    args=p.parse_args()
    raw,out=args.raw.resolve(),args.output.resolve()
    raw.mkdir(parents=True,exist_ok=True)
    work=out.with_name(out.name+".partial")
    if out.exists() or work.exists():p.error("Choose a new output path")
    if shutil.disk_usage(out.parent).free<8*1024**3:p.error("At least 8 GiB of free space needed")
    archive=raw/"all.pgn.zip"
    checked(archive,ORIGINAL,"90bed9e33640e7eab354a40dfd1eddb8","md5",875000000)
    sums=raw/"sha256sums.txt"
    if not sums.exists():
        with urllib.request.urlopen(BROADCAST+sums.name,timeout=60) as response:
            sums.write_bytes(response.read(512000))
    monthly={}
    for item in sums.read_text("ascii").splitlines():
        m=re.fullmatch(r"([a-f0-9]{64})\s+(lichess_db_broadcast_[0-9]{4}-[0-9]{2}\.pgn\.zst)",item)
        if not m:raise ValueError("Unexpected checksum entry")
        if m[2]<="lichess_db_broadcast_2026-11.pgn.zst":monthly[m[2]]=m[1]
    if len(monthly)!=83:raise ValueError("Expected 83 monthly archives through November 2026")
    for name,digest in sorted(monthly.items()):
        checked(raw/name,BROADCAST+name,digest,"sha256",128*1024*1024)
    os.umask(0o027)
    feed(args.indexer.resolve(),work,1,["unzip","-p",archive,"all.pgn"])
    feed(args.indexer.resolve(),work,2,["zstd","-dcq",*(raw/k for k in sorted(monthly))])
    with closing(sqlite3.connect(work.as_uri()+"?mode=ro&immutable=1",uri=True)) as c:
        stats=c.execute("SELECT * FROM counts").fetchall()
        if len(stats)!=2 or sum(r[1] for r in stats)!=c.execute("SELECT count(*) FROM games").fetchone()[0]:
            raise RuntimeError("Count check failed")
        if c.execute("PRAGMA quick_check").fetchall()!=[("ok",)]:raise RuntimeError("Integrity check failed")
    work.rename(out)
    print(out,stats)

if __name__=="__main__":main()
