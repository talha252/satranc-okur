# Satranç Okur in a browser

The standalone HTML opens from disk or a static HTTPS host. No Android package, sign-in or build tools are needed to read it. On Android, save the HTML and open it with a browser that runs JavaScript. Some file preview apps suppress scripts.

On the cover, choose **Hamleyi bul** to play Palavan–Euwe, Odessa 1934. Pick a marked destination for the black rook. **İpucu** gives a hint, and **Çözümü göster** starts the eight-ply replay. **Söyleşiyi oku** opens Behiç Besler’s interview. In an edition with an embedded movie, choose **Kısa film** and then **Hamleyi bul** to switch from the film to the puzzle.

The HTML contains the articles, book, chess players, diagrams, photos and fonts. It uses the historic Tokatlıyan postcard in place of the Palavan portrait. Native updates, vibration, page sounds and private archive queries are disabled. Only external links such as Lichess need internet access. The browser stores reading progress and bookmarks locally when allowed. It may treat a renamed or moved file as a different document. The file cannot read Android app data.

## Rebuild

Work in this directory with the dependencies from the lockfile installed. Use Node 20 or newer. The default build only needs files already in the public checkout.

1. Run `pnpm install --frozen-lockfile` to install the pinned reader tools.
2. Run `node export.mjs` to generate `build/Satranc-Okur-Web.html`. Use `--out path.html` for another destination.
3. With a Playwright Chromium browser installed, run `node tests/portable.mjs` to check the offline export. Pass a file path after the command to check another output. Set `FULL_CATALOG=1` to also open each game and chapter. Set `CHROMIUM_PATH` to use a system Chromium executable.

For a **private** movie edition, add `--video path.mp4` and optionally `--poster cover.jpg` to the export command. Use browser-compatible H.264 video and AAC audio. The file contains a complete copy of the media. Keep it outside any public publishing directory and check the image, music and voice permissions before sharing.

The export has its own build mode and does not overwrite the Android build directory. Hash routing keeps article and position links inside the file. The content security policy allows only the generated, hashed script and blocks network fetches. Rebuild after editing the source, since directly editing inline code invalidates the hash.
