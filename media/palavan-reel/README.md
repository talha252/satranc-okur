# Selim Palavan’ın unutamadığı beraberlik

A 60-second vertical film about Palavan, his first chess book and his 1934 draw with Max Euwe. It uses the interview published in June 1944 and the endgame excerpt reproduced in [Satranç vs.](https://satrancvs.com/1944-yilindan-selim-palavan-kimdir/). The board gives the viewer four seconds to choose a rook move at 00:34. The rook reaches c6 at 00:38.50.

[Turkish captions](Selim-Palavan-TR.srt) · [Social copy](Paylasim-metni.txt) · [Sources and credits](Kaynaklar.txt) · [Interactive browser edition](../../reader/web/PORTABLE.md)

## Make a local copy

Use Node 22 or 24, Python 3.11 or 3.12, NumPy, SciPy and FFmpeg with libx264 and AAC. Install the locked dependencies in `reader/web` using `pnpm install --frozen-lockfile` and install the browser using `pnpm exec playwright install chromium`. A system Chromium path can be supplied via `CHROMIUM_PATH`. Run the following commands from this directory. They write to the ignored `output/` directory.

1. `node render.mjs check` checks subtitle order, the starting position, all eight plies with chess.js and the resulting position. It exports sample frames and an SRT. Additional arguments are preview times in seconds.
2. `node render.mjs poster` makes the 1080 × 1920 chess cover. `node render.mjs render` draws 1,800 frames and encodes the captioned, silent picture at 30 fps.
3. `python3 sound.py` synthesizes the waltz, page turns, countdown ticks and board sounds. The score and effects are separate 48 kHz stereo files.
4. To add synthetic Turkish speech locally, install `piper-tts==1.9.2` and supply a compatible Turkish DFKI medium ONNX voice with the matching .onnx.json alongside it. Run `python3 voice.py /path/to/tr_TR-dfki-medium.onnx`. See the [model card](../reel/voices/dfki-MODEL_CARD) for the dataset terms. Alternatively, supply a 60-second mono recording as `output/voice.wav` and change the end credit in `film.js` before rendering.
5. `python3 finish.py` measures loudness and creates a stereo music and effects mix. When `output/voice.wav` exists it also ducks the music under dialogue, masters the sound and writes `output/Selim-Palavan-Reel-TR.mp4`. A frame already contains the captions. The SRT is an editing aid.

## Edit a cue

Each row of `script.json` contains a start time, end time, Turkish subtitle and optional spoken text for pronunciation. Times are in seconds. After changing a line, use `--retry 2 13` on the voice command to regenerate just cues 2 and 13, counting from zero. Regenerate every clip after reordering the lines. Rebuild the picture and sound after editing and copy the generated SRT here when updating the source.

The photographs are stills. The book jacket is illustrative. The opening board uses the same pieces as the reader. Keep the attribution with the diagrams. Check voice permissions before public distribution. The repository contains the new film’s source, without its rendered film, voice model or generated audio.

## İnceleme için

Bu dizindeki 60 saniyelik arşiv filmi, Studio’da farklı süre ve metinle hazırlanabilen çalışma sürümlerinden ayrıdır. Geri bildirim verirken izlediğin sürümü ve saniyeyi belirt. İzin durumunu [medya kaynaklarından](../README.md) kontrol et. [Editör rehberi](../../docs/EDITOR.md)
