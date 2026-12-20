"""Prepare the local Studio demo from the public repository, without a network request."""
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INPUTS = (
    ("web-export/Satranc-Okur-Web.html", "private/reader.html",
     "fb7c232f14db814465cdf21434037490aff0e80f5cbcd730e0b9136c3e486000"),
    ("media/reel/score/full.flac", "assets/full.flac",
     "dc7b212bea38a1113660d2bffb29e43d50c40603fd45ac501387c9cdaa966b0e"),
    ("reader/web/public/images/jan-timman-amsterdam-1978-a.jpg", "assets/club.jpg",
     "0c1aaa4561708f6cfa3da0123db8e040707ee8ef85b26bfa1772df333090c228"),
)


def prepare():
    pending = []
    for source, target, expected in INPUTS:
        src = ROOT.parent / source
        dst = ROOT / "studio" / target
        if not src.is_file():
            raise SystemExit(f"{source} eksik. Depoyu tüm klasörleriyle indir.")
        data = src.read_bytes()
        if sha256(data).hexdigest() != expected:
            raise SystemExit(f"{source} beklenen sürümden farklı. Kaynak sürümünü doğrula.")
        if dst.is_symlink() or dst.parent.is_symlink():
            raise SystemExit(f"{target} için yerel bir dosya ve dizin kullan.")
        if dst.exists():
            if dst.read_bytes() != data:
                raise SystemExit(f"{target} farklı bir dosya içeriyor. Önce dosyayı yedekle.")
        else:
            pending.append((dst, data))

    for path, data in pending:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as stream:
            stream.write(data)
    print("Okuyucu ve örnek medya hazır.")


if __name__ == "__main__":
    prepare()
