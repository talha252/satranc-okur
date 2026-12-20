# Editoryal arşiv ve üretim kaynakları

[Studio’da içerik hazırlama](../docs/EDITOR.md) · [İlk inceleme](../EKIP.md) · [Palavan filmi](palavan-reel/README.md)

Bu dizin daha önce paylaşılan hikâyeleri, görsel ve ses kaynaklarını, altyazıları ve ayrı üretim araçlarını içerir. Özel Studio taslaklarına kişisel davetle erişilir. Buradaki seslendirme ve tahta araçları Studio editöründen bağımsız çalışır. Bir çalışmayı yeniden kullanmadan önce aşağıdaki künye ve izin notlarını kontrol et.

Özellikle Palavan hikâyesinde portre izni doğrulanana kadar [kartpostallı alternatif kapak ile ona ait açıklamayı](palavan/story/Alternatif/) birlikte kullan.

## Sayı 01 · Dergi tanıtımı

[Video ve künye](https://github.com/talha252/satranc-okur/releases/tag/issue-01) · [Kaynaktan üretim ve doğrulama](issue-01/README.md) · [Koleksiyon rehberi](../docs/issue-01/README.md)

Bu tanıtımda sekiz yazı ile kitap ekinin özgün başlıklarını, yazar adlarını ve kısa alıntıları kullanıyoruz. Ses kanalında yalnızca müzik var. Aşağıdaki tek yazıya odaklanan filmlerin üretim adımları ayrı.

## Production archive

Editorial source archive for the 1982 Jan Timman and 1934 Selim Palavan stories. The source tree contains the individual slides, original captions, alternative text, references, subtitles and production files. These materials are separate from the reader downloads. Refer to the credits and permission notes before reuse.

| Story | Files | Review before publication |
| --- | --- | --- |
| [Jan Timman in Mar del Plata](timman/story/) | Seven cards in numerical order | [Photo credits and games](timman/story/Kaynaklar.txt) |
| [Palavan and Euwe in Odessa](palavan/story/) | Seven cards and a replacement cover | [Use the postcard cover and matching caption](palavan/story/Alternatif/) in place of the portrait until permission is confirmed |
| [Timman Reel](reel/kit/) | Cover, Turkish SRT, caption and credits | [Narration and source notes](reel/kit/Kaynaklar.txt) |

## Rebuild the cards

Run the commands below individually from the repository root. Install the locked packages in [reader/web](../reader/web/) first. The renderers reuse that installation of Playwright and chess.js, along with the reader’s images, fonts, chess pieces and archived game scores. Use Playwright’s Chromium or point the optional `CHROMIUM_PATH` environment variable to an installed Chromium executable. The renderer reads local assets, with no remote image or font requests.

| Command | Result |
| --- | --- |
| `node media/timman/render.mjs` | Replays Karpov–Timman, verifies the final position and writes seven JPEGs and a PDF |
| `node media/palavan/render.mjs` | Checks the Palavan–Euwe endgame and writes seven JPEGs and a private portrait-cover PDF |
| `node media/palavan/render.mjs alt` | Writes the replacement Tokatlıyan cover as JPEG and PDF |

Each renderer writes to its own ignored `output/` folder, keeping checked-in cards intact. Edit the text and layout in each `render.mjs`. The Palavan stylesheet imports [Timman’s base styles](timman/story.css). Original cards are 1080 × 1350. Browser and font rasterization differences can alter pixels between builds.

## Rebuild the Reel

Use Python 3, NumPy, SciPy, FFmpeg with libx264 and AAC, and ffprobe. The checked-in voice clips let you rebuild both audio tracks without any speech model.

1. Run `python3 media/check.py --decode`. It checks the 15 images, story text files, 21 WAV clips and Turkish subtitle timings, decodes [full.flac](reel/score/full.flac) to `media/reel/score/full.wav` and verifies the exact original WAV. Omit `--decode` for a read-only check. An existing, different WAV is never overwritten.
2. Run `python3 media/reel/score/mix.py` for the narrated mix, then `python3 media/reel/score/bed.py` for music and effects. Both produce 48 kHz stereo masters. The [score generator](reel/score/score.py) is included for new arrangements. Its defaults produce a 52-second sketch. The archived FLAC is the exact 59.1-second score used here.
3. Run `node media/reel/view.mjs check` to sample 18 frames and verify the Panno and Karpov moves against the PGNs. Run `node media/reel/view.mjs poster` to render the cover at 1.05 seconds. The visual design lives in [design.js](reel/design.js).
4. Run `node media/reel/view.mjs render` to encode all 1,773 frames to `media/reel/output/video.mp4`. For a short test, `node media/reel/view.mjs render 0 30` writes the first second to a separate segment.
5. Run `python3 media/reel/export.py` to combine the picture with each master. It checks stream types, duration, dimensions and frame count. Both portrait videos appear in `media/reel/output/`. Move older exported cuts aside before repeating this step.

The decoded WAV’s SHA-256 is `900734bac354eb7bb182303dbdbae5f15cab1eb5fd0548611a1a2d887c8da8eb`. The clips in [wav](reel/wav/) are mono, 22,050 Hz, 16-bit. Each clip aligns with [time.json](reel/time.json) and the [Turkish subtitle file](reel/kit/Jan-Timman-TR.srt).

### Optional speech edits

[The narration script](reel/speak.py) uses the Python package piper-tts 1.9.2 and the [Turkish DFKI medium voice](https://huggingface.co/rhasspy/piper-voices/tree/main/tr/tr_TR/dfki/medium). For a new recording, put the ONNX model and configuration in `media/reel/voices/` as `dfki-tr_TR-dfki-medium.onnx` and `dfki-tr_TR-dfki-medium.onnx.json`. They are excluded from version control.

Work in a copy. For example, `python3 media/reel/speak.py 7` replaces the eighth clip and updates the timing file. The argument `all` replaces every clip. Check subtitle timing, caption text, board cues and total duration after edits. Synthesized audio can differ from the archived recording.

## Credits and permissions

- FM Nazmi Can Doğan wrote the Timman article. The Palavan story draws on Behiç Besler’s 1944 interview. Keep each story’s Turkish source sheet and its photo credits with the material.
- The Jan Timman archive photographs are credited to Anefo and the Dutch National Archives under CC0. The Palavan portrait belongs to İstanbul Satranç Derneği. Its social-media permission is unverified. The private preview preserves it for review.
- Colin M. L. Burnett created the chess pieces. Keep attribution and the [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) license for the adapted diagrams and board sequences. The magazine mark and article material retain their respective ownership.
- The [Piper model card](reel/voices/dfki-MODEL_CARD) identifies the training dataset as CC BY-NC-SA 4.0. Commercial voice use remains unverified. Use the music-and-effects cut for a separately cleared recording and adjust the AI voice disclosure in the caption. The original score and effects were synthesized for this project.
