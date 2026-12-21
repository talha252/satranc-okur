"""Anonymous MP4 export. Run one process, separate from both private Studio services.

The reverse proxy overwrites X-Video-IP and limits bodies to 32 MiB. Do not
mount the spool in the static site or grant this service access to team data.
"""
import asyncio
from base64 import b64decode
from collections import deque
from contextlib import asynccontextmanager
from dataclasses import dataclass
from hashlib import blake2b
from io import BytesIO
import os
from pathlib import Path
import re
import secrets
import shutil
from time import monotonic
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from PIL import Image, ImageOps
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool

from film_export import render

MIB = 1024 ** 2
RESULT_LIFETIME = 15 * 60
PUBLIC_IMAGES = frozenset({
    'club.jpg', 'issue01-jan-timman-1973.jpg', 'issue01-jan-timman-amsterdam-1978-a.jpg',
    'issue01-editor.jpg', 'issue01-salon.jpg', 'issue01-at-fil.jpg',
    'issue01-levon-aronian-2023.jpg', 'issue01-mugla.jpg', 'issue01-three-zebras-drinking.jpg',
    'issue01-Tokatliyan.jpg', 'issue01-lucena-1497.jpg',
})
UPLOAD = re.compile(r'[a-f0-9]{24,48}\.jpg')
BUSY = 'Video sırası dolu. Birkaç dakika sonra tekrar dene.'


class Fields(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid', allow_inf_nan=False)


class Scene(Fields):
    text: str = Field(min_length=1, max_length=200)
    byline: str = Field(default='', max_length=120)
    eyebrow: str = Field(default='', max_length=80)
    subtitle: str = Field(default='', max_length=200)
    duration: float = Field(ge=1, le=30)
    image: str = Field(max_length=52)
    color: str = Field(default='#f4ba72', pattern=r'^#[a-fA-F0-9]{6}$')
    layout: Literal['cover', 'split', 'paper'] = 'cover'
    transition: Literal['fade', 'cut', 'slide'] = 'fade'
    x: float = Field(default=50, ge=0, le=100)
    y: float = Field(default=65, ge=0, le=100)
    fx: float = Field(default=50, ge=0, le=100)
    fy: float = Field(default=38, ge=0, le=100)
    scale: int = Field(default=100, ge=70, le=145)


class Film(Fields):
    design: Literal['film']
    format: Literal['reel']
    aspect: Literal['9:16', '16:9', '1:1']
    music: bool = False
    volume: int = Field(default=75, ge=0, le=100)
    musicStart: float = Field(default=0, ge=0, le=30)
    scenes: list[Scene] = Field(min_length=1, max_length=25)


class Submission(Fields):
    project: Film
    images: dict[str, str] = Field(default_factory=dict, max_length=25)


class Ticket(Fields):
    token: str = Field(pattern=r'^[A-Za-z0-9_-]{43}$')


def copy_public(source, target, name):
    path = source / name
    if path.is_symlink() or not path.is_file():
        raise OSError('Missing template asset')
    shutil.copyfile(path, target / name)


def prepare(body, public, folder):
    """Strip upload metadata and materialize only this film's image set."""
    # Reject excessively fragmented JSON before constructing a large object tree.
    if body.count(b',') + body.count(b'{') + body.count(b'[') > 25000:
        raise ValueError()
    request = Submission.model_validate_json(body)
    project = request.project
    if sum(s.duration for s in project.scenes) > 180.000001:
        raise HTTPException(400, 'Videoyu 3 dakikaya kısalt.')
    if any(not s.text.strip() for s in project.scenes):
        raise HTTPException(400, 'Her sahneye bir başlık ekle.')
    names = {s.image for s in project.scenes}
    if set(request.images) != names - PUBLIC_IMAGES:
        raise ValueError()
    if any(not UPLOAD.fullmatch(name) for name in request.images):
        raise ValueError()
    folder.mkdir(mode=0o700)
    inputs = folder / 'inputs'
    inputs.mkdir(mode=0o700)
    for name in names & PUBLIC_IMAGES:
        copy_public(public, inputs, name)
    if project.music:
        copy_public(public, inputs, 'full.flac')
    for name, data in request.images.items():
        if len(data) > 8 * MIB:
            raise HTTPException(413, 'Tek bir görsel en fazla 6 MB olabilir.')
        raw = b64decode(data, validate=True)
        with Image.open(BytesIO(raw), formats=('JPEG',)) as image:
            if image.width * image.height > 18_000_000 or max(image.size) > 8192:
                raise HTTPException(413, 'Daha küçük bir JPEG seç.')
            image.thumbnail((2560, 2560), Image.Resampling.LANCZOS)
            pixels = ImageOps.exif_transpose(image).convert('RGB')
            pixels.info.clear()
            pixels.save(inputs / name, 'JPEG', quality=94)
    return project.model_dump()


@dataclass
class Job:
    folder: Path
    project: dict | None
    state: str = 'queued'
    expires: float = float('inf')


class Exports:
    def __init__(self):
        self.origin = os.environ['VIDEO_ORIGIN'].rstrip('/')
        if not self.origin.startswith(('https://', 'http://127.0.0.1:', 'http://localhost:')):
            raise RuntimeError('Set VIDEO_ORIGIN to the public HTTPS origin')
        self.public = Path(os.environ['VIDEO_ASSETS']).resolve(strict=True)
        self.spool = Path(os.environ['VIDEO_SPOOL'])
        self.spool.mkdir(mode=0o700, parents=True, exist_ok=True)
        st = self.spool.stat()
        if (self.spool.is_symlink() or st.st_uid != os.geteuid() or st.st_mode & 0o077
                or self.spool.resolve().is_relative_to(self.public)):
            raise RuntimeError('Use an isolated service-owned VIDEO_SPOOL with mode 0700')
        # Only our own job directories. Bearer tokens never appear in paths or logs.
        for path in self.spool.iterdir():
            if re.fullmatch(r'export-[0-9a-f]{32}', path.name) and not path.is_symlink() and path.is_dir():
                shutil.rmtree(path)
        self.jobs = {}
        self.queue = asyncio.Queue(maxsize=3)
        self.intake = asyncio.Lock()
        self.accepted = {}
        self.salt = secrets.token_bytes(32)

    def sweep(self):
        now = monotonic()
        for token, job in list(self.jobs.items()):
            if now >= job.expires:
                shutil.rmtree(job.folder, ignore_errors=True)
                del self.jobs[token]
        for peer, times in list(self.accepted.items()):
            while times and times[0] <= now - 3600:
                times.popleft()
            if not times:
                del self.accepted[peer]

    async def reaper(self):
        while True:
            await asyncio.sleep(10)
            self.sweep()

    async def worker(self):
        while True:
            job = await self.queue.get()
            job.state = 'running'
            try:
                inputs, outputs = job.folder / 'inputs', job.folder / 'output'
                await run_in_threadpool(render, job.project, inputs, outputs)
                if not 0 < (outputs / 'video.mp4').stat().st_size <= 256 * MIB:
                    raise ValueError()
                shutil.rmtree(inputs)
                for name in ('captions.srt', 'poster.jpg'):
                    (outputs / name).unlink(missing_ok=True)
                job.state = 'ready'
            except Exception:
                # Never echo project content, filenames or internal rendering details.
                shutil.rmtree(job.folder, ignore_errors=True)
                job.state = 'error'
            finally:
                job.project = None
                job.expires = monotonic() + RESULT_LIFETIME
                self.queue.task_done()

    async def submit(self, request):
        self.sweep()
        ip = request.headers.get('x-video-ip') or (request.client.host if request.client else '')
        peer = blake2b(ip.encode(), key=self.salt, digest_size=16).digest()
        if len(self.accepted.get(peer, ())) >= 4:
            raise HTTPException(429, 'Aynı ağdan saatte en fazla 4 video oluşturulabilir.')
        active = sum(j.state in ('queued', 'running') for j in self.jobs.values())
        if self.intake.locked() or active >= 3 or len(self.jobs) >= 8 or len(self.accepted) >= 4096:
            raise HTTPException(429, BUSY)
        if shutil.disk_usage(self.spool).free < 1024 * MIB:
            raise HTTPException(503, BUSY)
        # Limit concurrent upload buffers and JPEG decoders independently of the renderer.
        async with self.intake:
            body = await read_body(request, 32 * MIB)
            folder = self.spool / ('export-' + secrets.token_hex(16))
            try:
                project = await run_in_threadpool(prepare, body, self.public, folder)
            except Exception as exc:
                shutil.rmtree(folder, ignore_errors=True)
                if isinstance(exc, HTTPException):
                    raise
                raise HTTPException(400, 'Sahne bilgilerini ve JPEG görsellerini kontrol et.') from None
            token = secrets.token_urlsafe(32)
            job = Job(folder, project)
            self.jobs[token] = job
            self.queue.put_nowait(job)
            self.accepted.setdefault(peer, deque()).append(monotonic())
            return {'token': token, 'state': job.state}


@asynccontextmanager
async def lifespan(app):
    exports = app.state.exports = Exports()
    tasks = [asyncio.create_task(exports.worker()), asyncio.create_task(exports.reaper())]
    try:
        yield
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False)


@app.middleware('http')
async def no_cache(request, call_next):
    response = await call_next(request)
    response.headers.update({'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'})
    return response


def check_headers(request, limit):
    headers = request.headers
    if (headers.getlist('origin') != [request.app.state.exports.origin]
            or headers.getlist('x-video-studio') != ['1']):
        raise HTTPException(403, 'Video Studio sayfasından tekrar dene.')
    if headers.get('content-type', '').split(';')[0].strip().lower() != 'application/json':
        raise HTTPException(415, 'JSON verisi gerekli.')
    lengths = headers.getlist('content-length')
    if len(lengths) != 1 or not re.fullmatch(r'\d{1,10}', lengths[0]):
        raise HTTPException(411, 'Dosya boyutu gerekli.')
    length = int(lengths[0])
    if length > limit:
        raise HTTPException(413, 'Görselleri küçültüp tekrar dene.')
    return length


async def read_body(request, limit):
    length = check_headers(request, limit)
    body = bytearray()
    try:
        async with asyncio.timeout(90):
            async for chunk in request.stream():
                if len(body) + len(chunk) > length:
                    raise HTTPException(413, 'Dosya boyutu geçersiz.')
                body.extend(chunk)
    except TimeoutError:
        raise HTTPException(408, 'Yükleme süresi doldu.') from None
    if len(body) != length:
        raise HTTPException(400, 'Yükleme tamamlanamadı.')
    return body


@app.post('/export/new', status_code=202)
async def submit(request: Request):
    check_headers(request, 32 * MIB)
    return await request.app.state.exports.submit(request)


async def lookup(request):
    data = await read_body(request, 512)
    try:
        token = Ticket.model_validate_json(data).token
    except ValueError:
        raise HTTPException(400, 'Geçersiz video isteği.') from None
    job = request.app.state.exports.jobs.get(token)
    if job is None or monotonic() >= job.expires:
        raise HTTPException(404, 'Dosyanın süresi doldu. Videoyu tekrar oluştur.')
    return job


@app.post('/export/status')
async def status(request: Request):
    return {'state': (await lookup(request)).state}


@app.post('/export/file')
async def download(request: Request):
    job = await lookup(request)
    if job.state != 'ready':
        raise HTTPException(409, 'Video henüz hazır değil.')
    # Open immediately. A cleanup tick can unlink expired files without disrupting
    # a download already in progress on the Linux worker.
    movie = (job.folder / 'output/video.mp4').open('rb')

    def chunks():
        with movie:
            while data := movie.read(128 * 1024):
                yield data

    return StreamingResponse(chunks(), media_type='video/mp4', headers={
        'Content-Length': str(os.fstat(movie.fileno()).st_size),
        'Content-Disposition': 'attachment; filename="Video-Studio.mp4"',
    })
