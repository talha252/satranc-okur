# Satranç Okur 0.1.0

A personal, unofficial Android reader for the first issue of [Satranç vs.](https://satrancvs.com/). It opens on the cover and runs from bundled resources. The issue contains nine magazine entries, the 13 sections linked by the book’s contents, and 32 distinct analysis pages.

## Using the reader

- **Dergi** opens the cover. Tap **Oku** or a story. The grid icon switches layouts. After you scroll into a story, **Kaldığın yer** returns to the last reading position.
- **Aa** changes text size and selects **Gece**, **Kâğıt** or **Gündüz**. The bookmark icon saves a story or game under **Kayıtlı**.
- **Ara** searches locally. Try **dogan**, **Timman Karpov** or **Aronian Keymer**. The book’s 13 sections are also available from the blank search screen.
- **Oyunlar** opens the annotated games. Choose a board or use **Analizi aç** in an article. A linked move in the Aronian article opens the position after 4.Bd3. On supported boards the download icon invokes Android’s document picker.
- The share icon sends a reference to the original public article, including a game anchor when applicable. The app does not publish its own URLs.

This snapshot has no update feed, accounts, network access, advertising, telemetry or cloud synchronization. Web links and videos open in an external app and may need connectivity. Clearing app data or uninstalling removes saved items and reading position. New issues require a rebuilt package.

## Contents

| Location | Purpose |
|---|---|
| android | Platform Java host, Android manifest, adaptive icon and theme |
| web/src/App.tsx | Mobile screens, navigation, bookmarks and settings |
| web/src/catalog.ts and web/src/reading.ts | Offline catalog, board thumbnails and scroll restoration |
| web/src/content and web/src/data | The bundled magazine and chapters |
| web/src/components and web/src/lib | Article reader, game links, Turkish search and annotations |
| web/public | Photographs, offline fonts and ChessPublica runtime |
| web/src/notices.txt | Publication attribution, image credits and open-source notices, also accessible under Künye |
| web/tests | Chromium phone-layout checks and preview capture |
| build.py | SDK build, verification and local signing |

## Rebuild on Linux

Use Python 3.10 or later, JDK 17 or later, Node 24, pnpm 11, Android SDK Platform 35 and Build Tools 35.0.0. Set `ANDROID_HOME` to the SDK directory. A current Android System WebView is recommended on the phone. The minimum Android API is 26. The target API is 35.

1. In the web directory, run `pnpm install --frozen-lockfile --ignore-scripts` to install the pinned dependencies. The build uses the published platform binaries.
2. In the project root, run `python3 build.py` to type-check, compile the reader, package all assets, create the DEX files, align and sign the APK, verify the signature and compare each embedded resource with the build.
3. For UI tests, run `pnpm exec playwright install chromium` from the web directory or set `CHROMIUM_PATH` to a compatible installed Chromium. Run `pnpm test` there after building. The harness intercepts all requests, supplies the same files from disk and treats unexpected remote requests as errors. Run `node tests/preview.mjs` to capture three live reader screens.

The default build makes a personal test certificate in the builder’s private home directory under `.local/share/satranc-okur`. Keep the signing identity and password private. Supply an existing PKCS12 identity with `READER_KEYSTORE`, `READER_PASS` and `READER_ALIAS` as environment variables when maintaining your own release. No signing credentials are included. A different certificate cannot update an installed copy in place.

## Verification and limits

The packaged build passed Android signature scheme v2 and v3 verification and zip alignment. The manifest requests no permissions. Browser tests covered 320, 390 and 430 CSS pixel widths, including persistence, article links, filters, move selection and the correct bishop on d3 after 4.Bd3. The catalog check exercised all 22 reading pages and all 32 board pages. A fresh install of the pinned web dependencies reproduced the same compiled assets.

No physical Android device or emulator was used. Verify installation, Android back, keyboard resizing, the share sheet, export through the document picker and reopening a saved PGN on a real phone before wider use.

## Attribution

Content comes from the [magazine repository at efd19ff](https://github.com/satrancvs/satrancvs.github.io/tree/efd19ff8ddfa5bfc245e2803e8d44a16cc78c757) and the local analysis and search changes prepared for review. This private build includes the published issue and its linked book sections. The articles, photographs and other works remain with their credited authors and rights holders. Confirm the relevant publishing permissions before distributing or listing the app publicly.
