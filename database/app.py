# SPDX-License-Identifier: MIT
"""Satranç Okur. One read-only, immutable SQLite snapshot per deployment."""
import asyncio
import hashlib
import ipaddress
import json
import mimetypes
import os
import re
import sqlite3
import textwrap
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from urllib.parse import parse_qsl

BASE = Path(__file__).resolve().parent
DB = Path(os.environ.get("OKUR_DB", "/var/lib/okurdb/games.db")).resolve()
STATIC = BASE / "static"
SOURCES = {
    1: dict(name="Ana Schaigorodsky · Chess Database (2016)",
            url="https://doi.org/10.6084/m9.figshare.4276523",
            license="CC BY 4.0", license_url="https://creativecommons.org/licenses/by/4.0/"),
    2: dict(name="© Lichess · Broadcasts", url="https://database.lichess.org/#broadcasts",
            license="CC BY-SA 4.0", license_url="https://creativecommons.org/licenses/by-sa/4.0/")
}
CHANGES = "Mainline only. Headers and notation normalized. Comments, clock data and variations removed."
POOL = ThreadPoolExecutor(max_workers=3)
ALLOWED = {"/"+p.relative_to(STATIC).as_posix():p for p in STATIC.rglob("*")
           if p.is_file() and p.suffix in (".css",".js",".html",".png",".txt",".zip",".svg")}
ALLOWED["/"] = STATIC / "index.html"
DOCS = dict(
    version=1, service="Satranç Okur · Oyun arşivi",
    methods=["GET","HEAD"],
    endpoints={
      "stats":"Counts and sources. Counts describe records, including possible duplicates.",
      "search":"Search records. Example: search?player=Karpov&opponent=Timman&year=1993",
      "export.pgn":"Same filters as search, one page of games as UTF-8 PGN.",
      "games/{id}":"Game metadata, source, license and mainline PGN.",
      "games/{id}.pgn":"Download one PGN."},
    filters=dict(player="either colour",opponent="other player, either colour",
        white="white player",black="black player",event="tournament or site",year="YYYY",
        eco="A00 to E99",limit="1–100, default 16",offset="0–50000"),
    notes=["Use at least one filter. Space-separated words match in any order. Try surnames.",
           "IDs are specific to this indexed edition. Use the stats timestamp when caching.",
           "Year and player plus event or opponent sorts by date, event and round. Other results use reverse import order.",
           "Coverage is sparse or missing for 2008–2019. Dates reflect source tags.", CHANGES],
    sources=list(SOURCES.values())
)
ASSETS = {}
for url,p in ALLOWED.items():
    raw=p.read_bytes()
    typ=mimetypes.guess_type(str(p))[0] or "application/octet-stream"
    if typ.startswith("text/"): typ+="; charset=utf-8"
    ASSETS[url]=(raw,typ,'"' + hashlib.sha256(raw).hexdigest()[:20] + '"')
FOLD = str.maketrans("ıİøØłŁđĐ","iIoOlLdD")
def tokens(s):
    words=re.findall(r"[^\W_]+",s.replace("ß","ss").translate(FOLD),re.UNICODE)
    if not words or len(words)>10 or len(s)>100: raise ValueError
    return "("+" AND ".join('"'+word+'"' for word in words)+")"

def number(v,low,high):
    if not re.fullmatch("[0-9]{1,8}",v):raise ValueError
    x=int(v)
    if not low<=x<=high:raise ValueError
    return x

def filters(qs):
    args={}
    for k,v in parse_qsl(qs,keep_blank_values=True,max_num_fields=10,errors="strict"):
        if k not in DOCS["filters"] or k in args:raise ValueError
        args[k]=v.strip()
    limit=number(args.pop("limit","16"),1,100)
    offset=number(args.pop("offset","0"),0,50000)
    expr=[]
    player,other=args.get("player"),args.get("opponent")
    if player and other:
        a,b=tokens(player),tokens(other)
        expr.append(f"((w:{a} AND b:{b}) OR (b:{a} AND w:{b}))")
    elif player or other:
        expr.append("{w b}:"+tokens(player or other))
    for k,col in [("white","w"),("black","b"),("event","ev"),("year","yr"),("eco","eco")]:
        v=args.get(k)
        if not v:continue
        if k=="year" and not re.fullmatch(r"(?:1[5-9]|20)[0-9]{2}",v):raise ValueError
        if k=="eco" and not re.fullmatch("[a-eA-E][0-9]{2}",v):raise ValueError
        expr.append(col+":"+tokens(v))
    if not expr:raise ValueError
    chronological=bool(args.get("year") and ((player and (other or args.get("event"))) or
                       (args.get("white") and args.get("black"))))
    return " AND ".join(expr),limit,offset,chronological

def conn():
    c=sqlite3.connect(DB.as_uri()+"?mode=ro&immutable=1",uri=True,timeout=.5)
    c.execute("PRAGMA query_only=ON")
    c.execute("PRAGMA cache_size=-5000")
    c.execute("PRAGMA mmap_size=33554432")
    c.row_factory=sqlite3.Row
    stop=time.monotonic()+2
    c.set_progress_handler(lambda:time.monotonic()>stop,2000)
    return c

def get_stats(c):
    data=[dict(SOURCES[i],count=n,skipped=s,years=[a,b]) for i,n,s,a,b in c.execute(
        "SELECT source,n,skipped,minyear,maxyear FROM counts ORDER BY source")]
    return dict(count=sum(x["count"] for x in data),sources=data,
                updated=c.execute("select updated from build").fetchone()[0],changes=CHANGES)

def game(row,full=False):
    obj=dict(row)
    src=SOURCES[obj["source"]]
    url=obj.pop("url")
    line=obj.pop("moves")
    obj["source"]=src["name"]
    obj["year"]=int(obj["date"][:4])
    if full:
        url=url if url.startswith("https://lichess.org/broadcast/") else src["url"]
        obj.update(source_url=url,license=src["license"],license_url=src["license_url"])
        tags=[(k.capitalize(),obj[k] or "?") for k in ("event","site","date","round","white","black","result")]
        if obj["eco"]:tags.append(("ECO",obj["eco"]))
        tags.extend([("Source",obj["source"]),("SourceURL",url),("License",src["license_url"]),("Changes",CHANGES)])
        head="\n".join('['+k+' "'+v.replace("\\","\\\\").replace('"','\\"')+'"]' for k,v in tags)
        obj["pgn"]=head+"\n\n"+textwrap.fill(line,width=78,break_on_hyphens=False,break_long_words=False)+"\n"
    return obj

def plain(data,status=200):
    return status,json.dumps(data,ensure_ascii=False,separators=(",",":")).encode(),"application/json; charset=utf-8",[]
def pgn(body,name):
    return 200,body.encode(),"application/x-chess-pgn; charset=utf-8",[(b'content-disposition',f'attachment; filename="{name}.pgn"'.encode())]
def api(path,qs):
    if path in ("/api/v1","/api/v1/"):return plain(DOCS)
    not_found=plain({"error":"not_found"},404)
    with closing(conn()) as c:
        if path in ("/api/v1/stats","/healthz"):return plain(get_stats(c))
        g=re.fullmatch(r"/api/v1/games/([1-9][0-9]{0,9})(\.pgn)?",path)
        if g:
            row=c.execute("SELECT * FROM games WHERE id=?",(int(g[1]),)).fetchone()
            if not row:return not_found
            value=game(row,True)
            return pgn(value["pgn"],"okur-"+g[1]) if g[2] else plain(value)
        if path not in ("/api/v1/search","/api/v1/export.pgn"):return not_found
        expr,limit,offset,chronological=filters(qs)
        # Only sort within a specified year and player pairing or tournament.
        # For broad queries seek the FTS rowids first, then read a page of games.
        if chronological:
            statement="""SELECT g.* FROM idx JOIN games g ON g.id=idx.rowid WHERE idx MATCH ?
                ORDER BY g.date, g.event, CAST(g.round AS INTEGER), g.id LIMIT ? OFFSET ?"""
        else:
            statement="""SELECT g.* FROM (SELECT rowid AS hit FROM idx WHERE idx MATCH ?
                ORDER BY rowid DESC LIMIT ? OFFSET ?) AS hits JOIN games g ON g.id=hits.hit
                ORDER BY g.id DESC"""
        results=c.execute(statement,(expr,limit+1,offset)).fetchall()
        if path.endswith(".pgn"):
            if not results:return not_found
            return pgn("\n".join(game(r,True)["pgn"] for r in results[:limit]),"okur-"+str(offset+1))
        return plain(dict(items=[game(r) for r in results[:limit]],more=len(results)>limit and offset+limit<=50000,
                          offset=offset,limit=limit))

buckets={}
def permit(key,cost):
    now=time.monotonic()
    if len(buckets)>8192:
        for k,(_,t) in list(buckets.items()):
            if now-t>60:del buckets[k]
        if len(buckets)>8192:key="overflow"
    balance,last=buckets.get(key,(80,now))
    balance=min(80,balance+(now-last)*2)
    buckets[key]=(max(0,balance-cost) if balance>=cost else balance,now)
    return balance>=cost

async def app(scope,receive,send):
    if scope["type"]!="http":return
    method=scope["method"];path=scope["path"];head=dict(scope["headers"])
    # A separate HTTPS listener is the only ingress. Never trust arbitrary client headers.
    peer=scope.get("client") or ("local",0)
    addr=peer[0]
    if addr in ("127.0.0.1","::1"):
        try:addr=str(ipaddress.ip_address(head.get(b"x-forwarded-for",b"").split(b",")[-1].strip().decode()))
        except ValueError:pass
    cost=10 if path.endswith((".zip","export.pgn")) else 2 if path.startswith("/api/") else .2
    try:
        if method not in ("GET","HEAD"):
            status,data,typ,extra=plain({"error":"read_only"},405)
            extra.append((b"allow",b"GET, HEAD"))
        elif len(scope["query_string"])>2048 or len(path)>250:status,data,typ,extra=plain({"error":"too_long"},414)
        elif not permit(addr,cost):
            status,data,typ,extra=plain({"error":"rate_limited"},429);extra.append((b"retry-after",b"5"))
        elif path in ASSETS:
            data,typ,tag=ASSETS[path];status=200
            extra=[(b'etag',tag.encode())]
            if head.get(b'if-none-match')==tag.encode():status=304;data=b''
        else:
            status,data,typ,extra=await asyncio.get_running_loop().run_in_executor(POOL,api,path,scope["query_string"].decode("ascii"))
    except ValueError:status,data,typ,extra=plain({"error":"invalid_filters"},400)
    except (sqlite3.Error,OSError):status,data,typ,extra=plain({"error":"busy"},503)
    headers=[(b"content-type",typ.encode()),(b"content-length",str(len(data)).encode()),
        (b"cache-control",b"public,max-age=120" if path in ASSETS and status==200 else b"no-store"),
        (b"x-content-type-options",b"nosniff"),(b"referrer-policy",b"same-origin"),
        (b"content-security-policy",b"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"),
        (b"permissions-policy",b"camera=(), microphone=(), geolocation=()")]
    await send(dict(type="http.response.start",status=status,headers=headers+extra))
    await send(dict(type="http.response.body",body=b"" if method=="HEAD" else data))

