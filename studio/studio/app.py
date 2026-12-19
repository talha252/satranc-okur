"""Satranç Studio. Run admin and review as separate ASGI processes with one shared data directory."""
from pathlib import Path
from contextlib import contextmanager,asynccontextmanager
from collections import deque
from threading import Thread, Event, Lock
import os, time, sqlite3, logging, hashlib, secrets, json, re, io, base64, shutil, hmac
from fastapi import FastAPI, HTTPException, Request, Depends
from fastapi.responses import FileResponse, Response, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from typing import Literal
from PIL import Image, ImageOps
import render

ROOT=Path(__file__).resolve().parent
DATA=Path(os.environ.get("STUDIO_DATA",ROOT/"data")).resolve()
ADMIN=os.environ.get('STUDIO_ROLE')=='admin'
OWNER=os.environ.get('STUDIO_OWNER','').strip().lower()
ORIGIN=os.environ.get('STUDIO_ORIGIN','').rstrip('/')
REVIEW_URL=os.environ.get('REVIEW_URL','/satranc-review/')
DB=DATA/'studio.sqlite'
ASSETS=DATA/'assets'
for folder in (DATA,ASSETS,DATA/'output'):
    folder.mkdir(mode=0o700,exist_ok=True)
def now():return int(time.time())
def uid():return secrets.token_hex(12)
def fail(status,msg):raise HTTPException(status,msg)
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def password(s,salt):return hashlib.scrypt(s.encode(),salt=bytes.fromhex(salt),n=2**15,r=8,p=2,maxmem=64*1024**2).hex()
@contextmanager
def db(write=False):
    c=sqlite3.connect(DB,timeout=8)
    c.row_factory=sqlite3.Row
    try:
        if write:c.execute("BEGIN IMMEDIATE")
        yield c
        c.commit()
    finally:c.close()
def init():
    with db() as c:
        c.execute('pragma journal_mode=WAL')
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT UNIQUE, salt TEXT, pass TEXT, active INTEGER, change INTEGER, expires INTEGER);
        CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user TEXT, until INTEGER);
        CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, doc TEXT, version INTEGER, edited INTEGER, phase TEXT, due TEXT, assigned TEXT);
        CREATE TABLE IF NOT EXISTS jobs(project TEXT,version INTEGER, state TEXT, PRIMARY KEY(project,version));
        CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY, author TEXT, project TEXT, version INTEGER, title TEXT, route TEXT, frame REAL, text TEXT, created INTEGER, state TEXT, reply TEXT, photo BLOB, marks TEXT, dims TEXT);
        """)
    if ADMIN:
        for p in (ROOT/'assets').iterdir():
            if p.is_file() and not (ASSETS/p.name).exists():shutil.copyfile(p,ASSETS/p.name)
        with db(True) as c:
            if not c.execute("select count(*) from projects").fetchone()[0]:
                for i,p in enumerate(json.loads((ROOT/'seed.json').read_text())):
                    c.execute("insert into projects values(?,?,1,?,'draft','','[]')",(uid(),json.dumps(p),now()-i))
            c.execute("update jobs set state='queued' where state='running'")
stop=Event()
def run_worker():
    while not stop.wait(1):
        with db(True) as c:
            row=c.execute("""select j.project,j.version,p.doc from jobs j join projects p on p.id=j.project
              where p.version=j.version and j.state='queued' order by j.rowid limit 1""").fetchone()
            if not row:continue
            key=(row[0],row[1])
            c.execute("update jobs set state='running' where project=? and version=?",key)
        try:
            if shutil.disk_usage(DATA).free<1024**3:raise ValueError("disk")
            render.render(json.loads(row['doc']),ASSETS,DATA/'output'/row[0]/str(row[1]))
            result='ready'
        except Exception:
            logging.exception("Render failed")
            result='error'
        with db(True) as c:c.execute("update jobs set state=? where project=? and version=?",(result,*key))
@asynccontextmanager
async def lifespan(app):
    init()
    if ADMIN:
        stop.clear()
        Thread(target=run_worker,daemon=True).start()
    yield
    stop.set()
app=FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
CSP="default-src 'none'; script-src 'self' 'sha256-16KCDpjO3pZaFt2YZLY1popuX5JCjYJ14bk8JTWxuyI='; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' data:; frame-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
@app.middleware('http')
async def guard(req,call_next):
    if ADMIN and (not OWNER or req.headers.get('tailscale-user-login','').lower()!=OWNER):
        return Response("Yönetim için yetkili Tailscale hesabı gerekli.",403)
    if req.method not in ('GET','HEAD'):
        if (not ORIGIN or req.headers.get("origin")!=ORIGIN or req.headers.get('x-studio')!='1'):
            return Response(status_code=403)
        if not req.headers.get("content-length","").isdigit() or int(req.headers['content-length'])>9*1024*1024:
            return Response(status_code=413)
    r=await call_next(req)
    r.headers.update({'Content-Security-Policy':CSP,'Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex,nofollow','Permissions-Policy':'camera=(), microphone=(), geolocation=()'})
    return r
@app.exception_handler(Exception)
async def err(req,exc):
    logging.exception("Request failed")
    return JSONResponse({'detail':'İşlem tamamlanamadı.'},status_code=500)
app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')
@app.get('/')
def index():
    path = ROOT/'static/index.html'
    # Funnel strips the prefix before forwarding both spellings of the review URL.
    # Load the same bootstrap even when a messaging app trims the final slash.
    if not ADMIN and ORIGIN.startswith("https://") and REVIEW_URL.rstrip('/') == ORIGIN+'/satranc-review':
        return Response(path.read_text().replace('"static/', '"/satranc-review/static/'), media_type='text/html')
    return FileResponse(path)
def auth(req:Request):
    if ADMIN:return dict(id='admin',name='Yönetici',change=0)
    token=req.headers.get('authorization','').removeprefix('Bearer ')
    with db() as c:
        u=c.execute('select u.id,u.name,u.change from users u join sessions s on u.id=s.user where s.hash=? and until>? and active=1 and (change=0 or expires>?)',(sha(token),now(),now())).fetchone()
    if not u:fail(401,'Lütfen tekrar giriş yapın.')
    if u['change'] and req.url.path not in ('/api/password','/api/logout'):fail(403,'Önce parolanızı değiştirin.')
    return dict(u)
def admin(u=Depends(auth)):
    if not ADMIN:fail(403,'Yönetici yetkisi gerekli.')
    return u
attempts=deque(); gate=Lock()
class Login(BaseModel):
    name:str=Field(default='',max_length=60)
    password:str=Field(max_length=128)
@app.post('/api/login')
def login(b:Login):
    if ADMIN:fail(404,'')
    name=b.name.strip().lower()
    with gate:
        while attempts and attempts[0][0]<=now()-300:attempts.popleft()
        if len(attempts)>=60 or sum(v==name for _,v in attempts)>=8:fail(429,'Birkaç dakika sonra tekrar deneyin.')
        attempts.append((now(),name))
        with db() as c:u=c.execute('select * from users where name=?',(name,)).fetchone()
        test=password(b.password,u['salt'] if u else '00'*16)
        if not u or not hmac.compare_digest(test,u['pass']) or not u['active'] or (u['change'] and u['expires']<now()):
            fail(401,'Kullanıcı adı veya parola geçersiz. Geçici parolanın süresi dolmuş olabilir.')
        token=secrets.token_urlsafe(32)
        with db(True) as c:
            if not c.execute('select 1 from users where id=? and active=1 and pass=?',(u['id'],test)).fetchone():fail(401,'Giriş yenilendi.')
            c.execute('delete from sessions where until<=?',(now(),))
            c.execute('insert into sessions values(?,?,?)',(sha(token),u['id'],now()+7*86400))
    return dict(token=token,change=u['change'])
@app.post('/api/password')
def change_password(b:Login, req:Request,u=Depends(auth)):
    if ADMIN or len(b.password.strip())<12:fail(400,'En az 12 karakter kullanın.')
    salt=uid();value=password(b.password,salt)
    with db(True) as c:
        h=sha(req.headers['authorization'].removeprefix('Bearer '))
        if not c.execute('select 1 from sessions where hash=?',(h,)).fetchone():fail(401,'Tekrar giriş yapın.')
        c.execute('update users set change=0,salt=?,pass=? where id=?',(salt,value,u['id']))
        c.execute('delete from sessions where user=? and hash!=?',(u['id'],h))
    return {}
@app.post('/api/logout')
def logout(req:Request,u=Depends(auth)):
    with db(True) as c:c.execute("delete from sessions where hash=?",(sha(req.headers.get('authorization','').removeprefix('Bearer ')),))
    return {}
class UserAction(BaseModel):
    action:Literal['create','reset','disable']
    name:str=Field(pattern=r'^[a-zA-Z0-9_.-]{3,32}$')
@app.post('/api/users')
def user_action(b:UserAction,u=Depends(admin)):
    name=b.name.lower()
    if name=='admin':fail(400,'Bu ad kullanılamaz.')
    cred=secrets.token_urlsafe(14);salt=uid()
    with db(True) as c:
        r=c.execute("select id from users where name=?",(name,)).fetchone()
        if b.action=='create':
            if r:fail(409,'Kullanıcı adı zaten kayıtlı.')
            c.execute("insert into users values(?,?,?,?,1,1,?)",(uid(),name,salt,password(cred,salt),now()+86400))
        else:
            if not r:fail(404,'Kullanıcı bulunamadı.')
            c.execute('delete from sessions where user=?',(r['id'],))
            if b.action=='disable':
                c.execute("update users set active=0 where name=?",(name,))
                return {}
            c.execute('update users set salt=?,pass=?,active=1,change=1,expires=? where name=?',(salt,password(cred,salt),now()+86400,name))
    return dict(name=name,password=cred)
def project(row,u):
    if not row:fail(404,'İçerik bulunamadı.')
    assigned=json.loads(row['assigned'])
    if not ADMIN and u['id'] not in assigned:fail(404,'Bu sürüm incelemeye kapalı.')
    doc=json.loads(row['doc'])
    return dict(**doc,id=row['id'],version=row['version'],edited=row['edited'],phase=row['phase'],due=row['due'],assigned=assigned if ADMIN else [],job=row['job'] or '')
Q="select p.*,j.state job from projects p left join jobs j on p.id=j.project and p.version=j.version "
def get(c,pid,u):return project(c.execute(Q+'where id=?',(pid,)).fetchone(),u)
@app.get('/api/home')
def home(u=Depends(auth)):
    with db() as c:
        projects=[project(r,u) for r in c.execute(Q+'order by edited desc,p.rowid') if ADMIN or u['id'] in json.loads(r['assigned'])]
        users=[dict(r) for r in c.execute('select id,name,active,change,expires from users order by name')] if ADMIN else []
        notes=[dict(r) for r in c.execute("select id,author,project,version,title,route,frame,text,created,state,reply,dims from notes "+("" if ADMIN else "where author=? ")+"order by created desc",() if ADMIN else (u['name'],))]
    return dict(name=u['name'],admin=ADMIN,reviewUrl=REVIEW_URL if ADMIN else '',users=users,projects=projects,notes=notes,images=sorted(x.name for x in ASSETS.glob("*.jpg")) if ADMIN else [])
class Scene(BaseModel):
    text:str=Field(min_length=1,max_length=200)
    duration:int=Field(ge=1,le=30)
    image:str=Field(pattern=r'^[A-Za-z0-9_-]{1,48}\.jpg$')
class Document(BaseModel):
    title:str=Field(min_length=1,max_length=90)
    format:Literal['reel','post','x']
    caption:str=Field(max_length=3000)
    source:str=Field(default='',max_length=400)
    credits:str=Field(default='',max_length=1600)
    music:bool=False
    scenes:list[Scene]=Field(min_length=1,max_length=25)
class Project(Document):
    id:str=''
    version:int=0
    due:str=Field(default='',max_length=25)
def validate(b):
    if not b.title.strip() or any(not x.text.strip() or not (ASSETS/x.image).is_file() for x in b.scenes):fail(400,'Her sahne için görsel ve metin gerekli.')
    if b.format!='reel' and len(b.scenes)!=1:fail(400,'Bu formatta tek görsel kullanın.')
    if sum(x.duration for x in b.scenes)>180:fail(400,'En fazla 180 saniye.')
    if b.format=='x' and len(b.caption)>280:fail(400,'X metnini 280 karaktere kısaltın.')
    return b.model_dump(include=set(Document.model_fields))
@app.post('/api/save')
def save(b:Project,u=Depends(admin)):
    doc=validate(b);pid=b.id or uid()
    with db(True) as c:
        if b.id:
            old=get(c,pid,u)
            if old['version']!=b.version:fail(409,'Yeni bir sürüm var. Sayfayı yenileyin.')
            c.execute("update projects set doc=?,version=version+1,edited=?,phase='draft',due=?,assigned='[]' where id=?",(json.dumps(doc),now(),b.due,pid))
        else:c.execute("insert into projects values(?,?,1,?,'draft',?,'[]')",(pid,json.dumps(doc),now(),b.due))
        return get(c,pid,u)
class Action(BaseModel):
    id:str
    version:int
    action:Literal['review','ready','draft','archive','render']
    assigned:list[str]=Field(default_factory=list,max_length=100)
@app.post('/api/action')
def action(b:Action,u=Depends(admin)):
    with db(True) as c:
        p=get(c,b.id,u)
        if p['version']!=b.version:fail(409,'Sürüm değişti.')
        if b.action=='render':
            if p['job'] not in ('ready','running','queued'):
                c.execute("insert or replace into jobs values(?,?,'queued')",(b.id,b.version))
        else:
            if b.action=='review':
                valid={r[0] for r in c.execute('select id from users where active=1')}
                if not b.assigned or not set(b.assigned)<=valid:fail(400,'Etkin bir inceleyici seçin.')
            c.execute("update projects set phase=?,assigned=? where id=?",(b.action,json.dumps(b.assigned if b.action=='review' else []),b.id))
        return get(c,b.id,u)
def jpeg(img,size=(900,1300)):
    img.thumbnail(size,Image.Resampling.LANCZOS)
    out=io.BytesIO();img.convert('RGB').save(out,'JPEG',quality=89)
    return Response(out.getvalue(),media_type='image/jpeg')
@app.post('/api/preview')
def preview(b:Document,i:int=0,u=Depends(admin)):
    if not 0<=i<len(b.scenes):fail(404,'')
    return jpeg(render.still(validate(b),ASSETS,i))
@app.get('/api/frame/{pid}/{ver}/{idx}')
def frame(pid:str,ver:int,idx:int,u=Depends(auth)):
    with db() as c:p=get(c,pid,u)
    if ver!=p['version'] or not 0<=idx<len(p['scenes']):fail(404,'Sahne artık mevcut değil.')
    return jpeg(render.still(p,ASSETS,idx))
@app.get('/api/media/{pid}/{ver}/{name}')
def media(pid:str,ver:int,name:str,u=Depends(auth)):
    with db() as c:p=get(c,pid,u)
    if ver!=p['version'] or p['job']!='ready' or name not in ('poster.jpg','captions.srt','video.mp4') or (name!='poster.jpg' and p['format']!='reel'):fail(404,'Dosya hazır değil.')
    return FileResponse(DATA/'output'/pid/str(ver)/name,media_type={'poster.jpg':'image/jpeg','captions.srt':'text/plain','video.mp4':'video/mp4'}[name])
@app.get('/api/reader')
def reader(u=Depends(auth)):return FileResponse(ROOT/'private/reader.html',media_type="text/plain")
@app.get('/api/image/{name}')
def image(name:str,u=Depends(admin)):
    if not re.fullmatch(r'[a-zA-Z0-9_-]{1,48}\.jpg',name) or not (ASSETS/name).is_file():fail(404,'')
    return FileResponse(ASSETS/name)
def decode(data):
    try:
        with Image.open(io.BytesIO(data)) as im:
            if im.format not in ('JPEG','PNG','WEBP') or im.width*im.height>18000000:raise ValueError()
            return ImageOps.exif_transpose(im).convert('RGB')
    except Exception:fail(400,'JPEG, PNG veya WebP yükleyin. En çok 18 megapiksel.')
@app.post('/api/upload')
async def upload(req:Request,u=Depends(admin)):
    raw=await req.body()
    img=decode(raw)
    name=uid()+'.jpg';img.thumbnail((2560,2560));img.save(ASSETS/name,quality=92)
    return dict(name=name)
class Note(BaseModel):
    project:str
    version:int
    route:str=Field(max_length=320)
    title:str=Field(max_length=160)
    frame:float=Field(ge=0,le=180)
    text:str=Field(min_length=1,max_length=2000)
    photo:str=Field(max_length=4000000)
    marks:str=Field(max_length=240000)
    dims:str=Field(max_length=80)
@app.post('/api/notes')
def add(b:Note,u=Depends(auth)):
    with db() as c:
        if b.project!='reader':
            p=get(c,b.project,u)
            if b.version!=p['version']:fail(409,'Yeni sürümü açın.')
        if c.execute('select count(*) from notes where author=? and created>?',(u['name'],now()-3600)).fetchone()[0]>=70:fail(429,'Saatlik not sınırına ulaşıldı.')
    if not b.text.strip():fail(400,'Bir not yazın.')
    try: photo=base64.b64decode(b.photo.split(',')[-1],validate=True)
    except Exception:fail(400,'Ekran görüntüsü geçersiz.')
    img=decode(photo)
    if img.width*img.height>4000000:fail(400,'Ekran görüntüsü çok büyük.')
    buf=io.BytesIO();img.save(buf,format='JPEG',quality=90)
    nid=uid()
    with db(True) as c:c.execute("insert into notes values(?,?,?,?,?,?,?,?,?,'open','',?,?,?)",(nid,u['name'],b.project,b.version,b.title,b.route,b.frame,b.text.strip(),now(),buf.getvalue(),b.marks,b.dims))
    return dict(id=nid)
@app.get('/api/notes/{nid}')
def snapshot(nid:str,u=Depends(auth)):
    with db() as c:
        r=c.execute('select photo,author from notes where id=?',(nid,)).fetchone()
        if not r or (not ADMIN and r['author']!=u['name']):fail(404,'')
        return Response(r['photo'],media_type='image/jpeg')
class Reply(BaseModel):
    state:Literal['open','working','done']
    reply:str=Field(max_length=2000)
@app.post('/api/notes/{nid}')
def reply(nid:str,b:Reply,u=Depends(admin)):
    with db(True) as c:
        if not c.execute('update notes set state=?,reply=? where id=?',(b.state,b.reply,nid)).rowcount:fail(404,'')
    return {}
