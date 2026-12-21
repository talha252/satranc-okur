"""Prepare the local Studio demo from the public repository, without a network request."""
import json
from issue_template import issue01
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INPUTS = (
    ("web-export/Satranc-Okur-Web.html", "private/reader.html",
     "2a70f3a76a52368a60b97176e3e0d6963af2d676e2722f6bdccdf4eba3eae19d"),
    ("media/reel/score/full.flac", "assets/full.flac",
     "dc7b212bea38a1113660d2bffb29e43d50c40603fd45ac501387c9cdaa966b0e"),
    ("reader/web/public/images/jan-timman-amsterdam-1978-a.jpg", "assets/club.jpg",
     "0c1aaa4561708f6cfa3da0123db8e040707ee8ef85b26bfa1772df333090c228"),
    ("reader/web/public/images/jan-timman-1973.jpg", "assets/issue01-jan-timman-1973.jpg",
     "a8325314adfcc85782f6cad0311226fbd92da7317b87f415da65c8007e661b90"),
    ("reader/web/public/images/jan-timman-amsterdam-1978-a.jpg", "assets/issue01-jan-timman-amsterdam-1978-a.jpg",
     "0c1aaa4561708f6cfa3da0123db8e040707ee8ef85b26bfa1772df333090c228"),
    ("reader/web/public/images/editor.jpg", "assets/issue01-editor.jpg",
     "beaf7103cbd3dd65d7e156ced2109f0ee1bccf496276c626cb5c1fa78091f2f4"),
    ("reader/web/public/images/salon.jpg", "assets/issue01-salon.jpg",
     "3bfca5cd0f5782c65ca1c42a3ff3e76bcb8ef27ee5c3415e3f19f45d75c8a65e"),
    ("reader/web/public/images/at-fil.jpg", "assets/issue01-at-fil.jpg",
     "6ff76d9fd274b93ae34cee2b3889af3da3230ce0e4794295ce278f6e6ee71474"),
    ("reader/web/public/images/levon-aronian-2023.jpg", "assets/issue01-levon-aronian-2023.jpg",
     "cdb0db5033ae67a5a49297024775e7290068dbf5d0e380ed6570c709c8860d22"),
    ("studio/template/mugla.jpg", "assets/issue01-mugla.jpg",
     "07a757356298d07334e1e7eaa4b89079ac887ae38ec0895dfb4fb30b81616ba7"),
    ("reader/web/public/images/three-zebras-drinking.jpg", "assets/issue01-three-zebras-drinking.jpg",
     "e54b12fe8d3c5765506d7000900cc7b8294d16333ac59fe715b4b80446754dfd"),
    ("media/palavan/Tokatliyan.jpg", "assets/issue01-Tokatliyan.jpg",
     "8b567f40b5712d75a711d2d46b3dd3a3c5f53db4f408f9660385cf599494903e"),
    ("reader/web/public/images/lucena-1497.jpg", "assets/issue01-lucena-1497.jpg",
     "3084970a03ea261de4b7034e4f836ae15f33b7220c22865737d6a5950f2a0760"),
    ("reader/web/public/type/OFL-dm-sans.txt", "static/fonts/OFL-dm-sans.txt",
     "6fbd040a29c2037a765dfb9f2561e9965b5c95c6dcb5dce516089d63d5f17af7"),
    ("reader/web/public/type/OFL-fraunces.txt", "static/fonts/OFL-fraunces.txt",
     "cd3384cafac6f2bddc3955273958a2e029f97027c8037ac539ef5744a77b579e"),
    ("reader/web/public/type/dm-sans-latin-ext-standard-normal.woff2", "static/fonts/dm-sans-latin-ext-standard-normal.woff2",
     "5d18d31d23ada61ebee1d589b11d5da30db9e158f589d5e35221ba2b1a45de54"),
    ("reader/web/public/type/dm-sans-latin-standard-normal.woff2", "static/fonts/dm-sans-latin-standard-normal.woff2",
     "ca72d2bcea8f4daa783dbdfa2d9b46068c3ce38168e05918fb867aa453b4f890"),
    ("reader/web/public/type/fraunces-latin-ext-standard-normal.woff2", "static/fonts/fraunces-latin-ext-standard-normal.woff2",
     "bf67426d58598c0f203f3802c21f7077d218d372fc2e0c4ffcc3b2a66b96216e"),
    ("reader/web/public/type/fraunces-latin-standard-normal.woff2", "static/fonts/fraunces-latin-standard-normal.woff2",
     "460720442a1e802a99354e83b86bb39c1aef13bf3ccf421affa5cfcd34a302ae"),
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
    # Regenerate only the bundled starter. Saved projects live in the Studio database.
    template = ROOT / "studio/private/issue01.json"
    if template.is_symlink() or template.parent.is_symlink():
        raise SystemExit("Şablon için yerel bir dosya kullan.")
    template.write_text(json.dumps(issue01(), ensure_ascii=False, indent=2), encoding="utf8")
    print("Okuyucu ve örnek medya hazır.")


if __name__ == "__main__":
    prepare()
