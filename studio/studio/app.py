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
import collaboration

VERSION = "0.3.0"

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
    # Two services may start together. Lock before looking at the schema.
    with db(True) as c:
        if 'role' not in {r['name'] for r in c.execute('PRAGMA table_info(users)')}:
            c.execute("""ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'reviewer'
                         CHECK (role IN ('reviewer','contributor','editor'))""")
        c.execute("CREATE TABLE IF NOT EXISTS uploads(name TEXT PRIMARY KEY, owner TEXT NOT NULL)")
        collaboration.init(c)
        # The current revision stays in projects. Keep its document in the
        # same transaction as each edit, without touching existing reviews.
        c.execute("""CREATE TABLE IF NOT EXISTS project_versions (
            project TEXT NOT NULL, version INTEGER NOT NULL, edited INTEGER NOT NULL,
            doc TEXT NOT NULL, writers TEXT NOT NULL, PRIMARY KEY(project,version))""")
        c.execute('PRAGMA user_version=3')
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
CSP="default-src 'none'; script-src 'self' 'sha256-PLNHWjswOgQxyP7VoDVZsw5tcBfNJnkEn4eDw7x3O54='; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' data:; frame-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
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
    if ADMIN:return dict(id='admin',name='Yönetici',role='admin',change=0)
    token=req.headers.get('authorization','').removeprefix('Bearer ')
    with db() as c:
        u=c.execute('select u.id,u.name,u.change,u.role from users u join sessions s on u.id=s.user where s.hash=? and until>? and active=1 and (change=0 or expires>?)',(sha(token),now(),now())).fetchone()
    if not u:fail(401,'Lütfen tekrar giriş yapın.')
    if u['change'] and req.url.path not in ('/api/password','/api/logout'):fail(403,'Önce parolanızı değiştirin.')
    return dict(u)
def admin(u=Depends(auth)):
    if not ADMIN:fail(403,'Yönetici yetkisi gerekli.')
    return u
def writer(u=Depends(auth)):
    if u['role'] not in ('admin','editor','contributor'):
        fail(403,'İçerik düzenleme yetkisi gerekli.')
    return u

def manager(u=Depends(auth)):
    if u['role'] not in ('admin','editor'):
        fail(403,'Editör yetkisi gerekli.')
    return u

def manages(u):
    return u['role'] in ('admin','editor')

collaboration.register(app, db, auth)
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
            collaboration.log(c, u, 'login')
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
        collaboration.log(c, u, 'password')
    return {}
@app.post('/api/logout')
def logout(req:Request,u=Depends(auth)):
    with db(True) as c:
        c.execute("delete from sessions where hash=?",(sha(req.headers.get('authorization','').removeprefix('Bearer ')),))
        collaboration.log(c,u,'logout')
    return {}
class UserAction(BaseModel):
    action:Literal['create','reset','disable','role']
    name:str=Field(pattern=r'^[a-zA-Z0-9_.-]{3,32}$')
    role:Literal['reviewer','contributor','editor']|None=None

@app.post('/api/users')
def user_action(b:UserAction,u=Depends(admin)):
    name=b.name.lower()
    if name=='admin':fail(400,'Bu ad kullanılamaz.')
    cred=secrets.token_urlsafe(14)
    salt=uid()
    with db(True) as c:
        r=c.execute("select id,role from users where name=?",(name,)).fetchone()
        if b.action=='create':
            if r:fail(409,'Kullanıcı adı zaten kayıtlı.')
            c.execute("""insert into users(id,name,salt,pass,active,change,expires,role)
                         values(?,?,?,?,1,1,?,?)""",
                      (uid(),name,salt,password(cred,salt),now()+86400,b.role or 'reviewer'))
        else:
            if not r:fail(404,'Kullanıcı bulunamadı.')
            c.execute('delete from sessions where user=?',(r['id'],))
            if b.action=='disable':
                c.execute("update users set active=0 where name=?",(name,))
            elif b.action=='role':
                if not b.role:fail(400,'Bir rol seçin.')
                c.execute("update users set role=? where name=?",(b.role,name))
                # Do not turn a staff assignment into access to a closed review.
                if b.role=='reviewer':
                    for p in c.execute("select id,assigned from projects where phase!='review'").fetchall():
                        ids=json.loads(p['assigned'])
                        if r['id'] in ids:
                            ids.remove(r['id'])
                            c.execute("update projects set assigned=? where id=?",(json.dumps(ids),p['id']))
            else:
                c.execute('update users set salt=?,pass=?,active=1,change=1,expires=? where name=?',
                          (salt,password(cred,salt),now()+86400,name))
        collaboration.log(c, u, b.action)
    return dict(name=name,password=cred) if b.action in ('create','reset') else {}

def visible(row,u):
    return manages(u) or (u['id'] in json.loads(row['assigned']) and
                          (u['role']=='contributor' or row['phase']=='review'))

def project(row,u):
    if not row or not visible(row,u):fail(404,'Bu sürüm incelemeye kapalı.')
    doc=json.loads(row['doc'])
    return dict(**doc,id=row['id'],version=row['version'],edited=row['edited'],
                phase=row['phase'],due=row['due'],job=row['job'] or '',
                assigned=json.loads(row['assigned']) if manages(u) else [])

Q="select p.*,j.state job from projects p left join jobs j on p.id=j.project and p.version=j.version "
def get(c,pid,u):return project(c.execute(Q+'where id=?',(pid,)).fetchone(),u)

def image_names(c,u):
    if u['role']=='reviewer':return set()
    if manages(u):return {x.name for x in ASSETS.glob('*.jpg') if x.is_file()}
    # Contributors can use the starter kit, own uploads and assigned art.
    names={'club.jpg'}
    names.update(x.name for x in ASSETS.glob('issue01-*.jpg') if x.is_file())
    names.update(r[0] for r in c.execute('select name from uploads where owner=?',(u['id'],)))
    for r in c.execute("select doc,phase,assigned from projects"):
        if visible(r,u):names.update(x['image'] for x in json.loads(r['doc'])['scenes'])
    return names

@app.get('/api/home')
def home(u=Depends(auth)):
    with db() as c:
        c.execute('BEGIN')
        collaboration.check_current(c,u)
        projects=[project(r,u) for r in c.execute(Q+'order by edited desc,p.rowid') if visible(r,u)]
        users=[dict(r) for r in c.execute('select id,name,active,change,expires,role from users order by name')] if ADMIN else []
        members=[dict(id='admin',name='Yönetici',role='admin')]
        if manages(u):
            members.extend(dict(r) for r in c.execute('select id,name,role from users where active=1 order by name'))
        else:
            members.append({k:u[k] for k in ('id','name','role')})
        notes=[dict(r) for r in c.execute("select id,author,project,version,title,route,frame,text,created,state,reply,dims from notes "+("" if manages(u) else "where author=? ")+"order by created desc",() if manages(u) else (u['name'],))]
        return dict(version=VERSION,name=u['name'],userId=u['id'],admin=ADMIN,role=u['role'],
                    reviewUrl=REVIEW_URL if ADMIN else '',users=users,members=members,
                    projects=projects,notes=notes,images=sorted(image_names(c,u)),
                    **collaboration.home(c,u,projects,notes))

class Scene(BaseModel):
    text:str=Field(min_length=1,max_length=200)
    duration:float=Field(ge=1,le=30,allow_inf_nan=False)
    image:str=Field(pattern=r'^[A-Za-z0-9_-]{1,48}\.jpg$')
    byline:str=Field(default='',max_length=120)
    eyebrow:str=Field(default='',max_length=80)
    subtitle:str=Field(default='',max_length=200)
    color:str=Field(default='#f4ba72',pattern=r'^#[a-fA-F0-9]{6}$')
    layout:Literal['cover','split','paper']='cover'
    transition:Literal['fade','cut','slide']='fade'
    x:float=Field(default=50,ge=0,le=100,allow_inf_nan=False)
    y:float=Field(default=65,ge=0,le=100,allow_inf_nan=False)
    fx:float=Field(default=50,ge=0,le=100,allow_inf_nan=False)
    fy:float=Field(default=38,ge=0,le=100,allow_inf_nan=False)
    scale:int=Field(default=100,ge=70,le=145)

class Document(BaseModel):
    title:str=Field(min_length=1,max_length=90)
    format:Literal['reel','post','x']
    caption:str=Field(max_length=3000)
    source:str=Field(default='',max_length=400)
    credits:str=Field(default='',max_length=1600)
    music:bool=False
    design:Literal['classic','film']='classic'
    aspect:Literal['9:16','1:1','16:9']='9:16'
    volume:int=Field(default=75,ge=0,le=100)
    musicStart:float=Field(default=0,ge=0,le=30,allow_inf_nan=False)
    scenes:list[Scene]=Field(min_length=1,max_length=25)
class Project(Document):
    id:str=''
    version:int=0
    due:str=Field(default='',max_length=25)
def validate(b,c,u):
    allowed=image_names(c,u)
    if not b.title.strip() or any(not x.text.strip() or x.image not in allowed or not (ASSETS/x.image).is_file() for x in b.scenes):fail(400,'Her sahne için görsel ve metin gerekli.')
    if b.format!='reel' and len(b.scenes)!=1:fail(400,'Bu formatta tek görsel kullanın.')
    if sum(x.duration for x in b.scenes)>180:fail(400,'En fazla 180 saniye.')
    if b.format=='x' and len(b.caption)>280:fail(400,'X metnini 280 karaktere kısaltın.')
    if b.design=='film':
        if b.format!='reel':fail(400,'Video için Reels biçimini seçin.')
        return b.model_dump(include=set(Document.model_fields))
    # Keep classic documents compatible with the still and legacy Reel tools.
    if any(not x.duration.is_integer() for x in b.scenes):
        fail(400,'Klasik sahneler için tam saniye kullanın.')
    return dict(title=b.title,format=b.format,caption=b.caption,source=b.source,
                credits=b.credits,music=b.music,
                scenes=[dict(text=x.text,image=x.image,duration=int(x.duration)) for x in b.scenes])

@app.get('/api/video-template')
def video_template(u=Depends(writer)):
    path=ROOT/'private'/'issue01.json'
    if not path.is_file():fail(404,'Sayı 01 henüz hazırlanmadı. Boş bir videoyla başlayabilirsiniz.')
    template=Document.model_validate_json(path.read_bytes())
    with db() as c:return validate(template,c,u)

@app.get('/api/video-music')
def video_music(u=Depends(writer)):
    path=ASSETS/'full.flac'
    if not path.is_file():fail(404,'Müzik dosyası bulunamadı.')
    return FileResponse(path,media_type='audio/flac')

@app.get('/api/scene-music/{pid}/{ver}')
def scene_music(pid:str,ver:int,u=Depends(auth)):
    with db() as c:p=get(c,pid,u)
    if p['version']!=ver or p.get('design')!='film' or not p.get('music'):
        fail(404,'Bu sürümde müzik yok.')
    return video_music(u)

@app.get('/api/versions/{pid}')
def versions(pid:str,u=Depends(writer)):
    with db() as c:
        c.execute('BEGIN')
        collaboration.check_current(c,u)
        get(c,pid,u)
        allowed=image_names(c,u)
        result=[]
        # A later assignment must not expose a draft from before that assignment.
        # Never return old artwork outside the writer's current media permissions.
        for row in c.execute("""SELECT version,edited,doc,NULL writers FROM projects WHERE id=?
                               UNION ALL
                               SELECT version,edited,doc,writers FROM project_versions WHERE project=?
                               ORDER BY version DESC""",(pid,pid)):
            if row['writers'] and not manages(u) and u['id'] not in json.loads(row['writers']):
                continue
            doc=json.loads(row['doc'])
            if all(scene['image'] in allowed for scene in doc['scenes']):
                result.append(dict(version=row['version'],edited=row['edited'],doc=doc))
        return result

@app.post('/api/save')
def save(b:Project,u=Depends(writer)):
    pid=b.id or uid()
    with db(True) as c:
        collaboration.check_current(c,u)
        old=get(c,pid,u) if b.id else None
        doc=validate(b,c,u)
        if old:
            if old['version']!=b.version:fail(409,'Yeni bir sürüm var. Sayfayı yenileyin.')
            assigned=staff(c,pid)
            c.execute("""INSERT INTO project_versions(project,version,edited,doc,writers)
                         SELECT id,version,edited,doc,? FROM projects WHERE id=?""",
                      (json.dumps(assigned),pid))
            c.execute("update projects set doc=?,version=version+1,edited=?,phase='draft',due=?,assigned=? where id=?",
                      (json.dumps(doc),now(),b.due,json.dumps(assigned),pid))
        else:
            assigned=[u['id']] if u['role']=='contributor' else []
            c.execute("insert into projects values(?,?,1,?,'draft',?,?)",(pid,json.dumps(doc),now(),b.due,json.dumps(assigned)))
        collaboration.log(c,u,'save',project=pid,recipients=['admin',*assigned])
        return get(c,pid,u)

def staff(c,pid):
    ids=json.loads(c.execute("select assigned from projects where id=?",(pid,)).fetchone()[0])
    return [r[0] for r in c.execute("select id from users where role in ('editor','contributor')") if r[0] in ids]

class Action(BaseModel):
    id:str
    version:int
    action:Literal['review','ready','draft','archive','render','unshare']
    assigned:list[str]=Field(default_factory=list,max_length=100)

@app.post('/api/action')
def action(b:Action,u=Depends(manager)):
    if b.action in ('review','unshare') and not ADMIN:fail(403,'Erişimleri yalnızca yönetici değiştirebilir.')
    with db(True) as c:
        collaboration.check_current(c,u)
        p=get(c,b.id,u)
        if p['version']!=b.version:fail(409,'Sürüm değişti.')
        assigned=[]
        if b.action=='render':
            if p['job'] not in ('ready','running','queued'):
                c.execute("insert or replace into jobs values(?,?,'queued')",(b.id,b.version))
            else:return p
        else:
            if b.action=='review':
                valid={r[0] for r in c.execute('select id from users where active=1')}
                if not b.assigned or not set(b.assigned)<=valid:fail(400,'Etkin bir ekip üyesi seçin.')
                assigned=list(dict.fromkeys(b.assigned))
            elif b.action not in ('archive','unshare'):
                assigned=staff(c,b.id)
            phase='draft' if b.action=='unshare' else b.action
            c.execute("update projects set phase=?,assigned=? where id=?",(phase,json.dumps(assigned),b.id))
        collaboration.log(c,u,'draft' if b.action=='unshare' else b.action,project=b.id,recipients=['admin',*assigned])
        return get(c,b.id,u)

def jpeg(img,size=(900,1300)):
    img.thumbnail(size,Image.Resampling.LANCZOS)
    out=io.BytesIO();img.convert('RGB').save(out,'JPEG',quality=89)
    return Response(out.getvalue(),media_type='image/jpeg')
@app.post('/api/preview')
def preview(b:Document,i:int=0,u=Depends(writer)):
    if not 0<=i<len(b.scenes):fail(404,'')
    with db() as c:doc=validate(b,c,u)
    return jpeg(render.still(doc,ASSETS,i))
@app.get('/api/frame/{pid}/{ver}/{idx}')
def frame(pid:str,ver:int,idx:int,u=Depends(auth)):
    with db() as c:p=get(c,pid,u)
    if ver!=p['version'] or not 0<=idx<len(p['scenes']):fail(404,'Sahne artık mevcut değil.')
    return jpeg(render.still(p,ASSETS,idx))

@app.get('/api/scene-image/{pid}/{ver}/{idx}')
def scene_image(pid:str,ver:int,idx:int,u=Depends(auth)):
    with db() as c:
        c.execute('BEGIN')
        collaboration.check_current(c,u)
        p=get(c,pid,u)
    if p.get('design')!='film' or ver!=p['version'] or not 0<=idx<len(p['scenes']):
        fail(404,'Sahne artık mevcut değil.')
    name=p['scenes'][idx]['image']
    if not re.fullmatch(r'[a-zA-Z0-9_-]{1,48}\.jpg',name) or not (ASSETS/name).is_file():
        fail(404,'Görsel bulunamadı.')
    return FileResponse(ASSETS/name,media_type='image/jpeg')

@app.get('/api/media/{pid}/{ver}/{name}')
def media(pid:str,ver:int,name:str,u=Depends(auth)):
    with db() as c:p=get(c,pid,u)
    if ver!=p['version'] or p['job']!='ready' or name not in ('poster.jpg','captions.srt','video.mp4') or (name!='poster.jpg' and p['format']!='reel'):fail(404,'Dosya hazır değil.')
    return FileResponse(DATA/'output'/pid/str(ver)/name,media_type={'poster.jpg':'image/jpeg','captions.srt':'text/plain','video.mp4':'video/mp4'}[name])
@app.get('/api/reader')
def reader(u=Depends(auth)):return FileResponse(ROOT/'private/reader.html',media_type="text/plain")
@app.get('/api/image/{name}')
def image(name:str,u=Depends(writer)):
    with db() as c:
        if name not in image_names(c,u):fail(404,'')
    if not re.fullmatch(r'[a-zA-Z0-9_-]{1,48}\.jpg',name) or not (ASSETS/name).is_file():fail(404,'')
    return FileResponse(ASSETS/name)
def decode(data):
    try:
        with Image.open(io.BytesIO(data)) as im:
            if im.format not in ('JPEG','PNG','WEBP') or im.width*im.height>18000000:raise ValueError()
            return ImageOps.exif_transpose(im).convert('RGB')
    except Exception:fail(400,'JPEG, PNG veya WebP yükleyin. En çok 18 megapiksel.')
@app.post('/api/upload')
async def upload(req:Request,u=Depends(writer)):
    raw=await req.body()
    img=decode(raw)
    name=uid()+'.jpg'
    img.thumbnail((2560,2560))
    with db(True) as c:
        collaboration.check_current(c,u)
        img.save(ASSETS/name,quality=92)
        c.execute('insert into uploads values(?,?)',(name,u['id']))
        collaboration.log(c,u,'upload')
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
    with db(True) as c:
        collaboration.check_current(c,u)
        if b.project!='reader' and get(c,b.project,u)['version']!=b.version:fail(409,'Yeni sürümü açın.')
        c.execute("insert into notes values(?,?,?,?,?,?,?,?,?,'open','',?,?,?)",(nid,u['name'],b.project,b.version,b.title,b.route,b.frame,b.text.strip(),now(),buf.getvalue(),b.marks,b.dims))
        collaboration.log(c,u,'note',project=b.project,note=nid)
    return dict(id=nid)
@app.get('/api/notes/{nid}')
def snapshot(nid:str,u=Depends(auth)):
    with db() as c:
        r=c.execute('select photo,author from notes where id=?',(nid,)).fetchone()
        if not r or (not manages(u) and r['author']!=u['name']):fail(404,'')
        return Response(r['photo'],media_type='image/jpeg')
class Reply(BaseModel):
    state:Literal['open','working','done']
    reply:str=Field(max_length=2000)
@app.post('/api/notes/{nid}')
def reply(nid:str,b:Reply,u=Depends(manager)):
    with db(True) as c:
        collaboration.check_current(c,u)
        r=c.execute("select * from notes where id=?",(nid,)).fetchone()
        if not r:fail(404,'')
        text=b.reply.strip()
        if text and text!=r['reply']:
            collaboration.comment(c,u,nid,text)
        if b.state!=r['state']:
            owner=c.execute('select id from users where name=?',(r['author'],)).fetchone()
            collaboration.log(c,u,'state',project=r['project'],note=nid,recipients=[owner[0] if owner else 'admin'])
        c.execute('update notes set state=?,reply=? where id=?',(b.state,text or r['reply'],nid))
    return {}
