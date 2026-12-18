# Satranç Okur 0.7.0

An unofficial personal Android reader for [Satranç vs.](https://satrancvs.com/). The app includes nine published entries, 13 linked book chapters and 57 offline boards. This release leaves the public magazine website unchanged.

**First upgrade from 0.6.1** (version code 8) — Install the signed `Satranc-Okur-0.7.0.apk` (version code 9) over the existing app using Android’s **Update** option. This one-time step gives phones without a configured feed the new private update address. Uninstalling first clears your local bookmarks, reading position and cached games.

## What changed

- **0.6.0** added direct game search and automatic lookups for references in articles. **0.6.1** improved page layout around diagrams, headings and move pairs.
- **0.7.0** checks for signed app updates on the private Hetzner server, lets you adjust line spacing and choose the opening screen, and adds controls for the local game cache.

## Reading and storage settings

Tap the running title in an article to reveal the toolbar, then open **Aa**.

- **Satır aralığı** offers **Sıkı**, **Normal** (default) and **Ferah**. Changing spacing reflows magazine pages.
- **Açılış** defaults to **Kapak** for the latest issue cover. Choose **Kaldığım yer** to reopen your last saved passage on the next launch.
- **Güncellemeler ve depolama → Çevrimdışı arşiv** shows cached searches and PGN records. Choose **1.5 MB** (default), **3 MB** or **6 MB**. If the cache exceeds a lower limit, the reader asks before removing older entries. Tap a game under **Son indirilen oyunlar** to reopen it offline.
- **Önbelleği temizle → Temizle** clears the private archive cache. Bookmarks, reading progress, bundled games and exported PGN files stay intact.

## Search the private game database

1. Connect the phone to the Tailscale network that hosts the [Satranç Okur archive](https://her-germany.tail64eae1.ts.net:9443/). The device needs permission to reach that server. The reader can still open bundled articles and boards without a connection.
2. Open **Ara → Oyun arşivi** or **Oyunlar → Oyun arşivi**. Both lead to `/veritabani/`. Tap **Karpov – Timman 1993** for the 21 FIDE championship games. Clear the tournament filter and repeat the search to see the other two meetings that year. **Timman · Mar del Plata 1982** finds all 13 of his games in that tournament.
3. For a custom search, enter at least one of **Oyuncu**, **Rakip**, **Turnuva / yer**, **Yıl** or **ECO**, then tap **Oyun ara**. Either player can have either color. Try surnames first, a four-digit year or an opening code such as **B90**. Results appear in pages of up to 24. The form sends a query on submission, so you can edit several fields together.
4. Tap a result to replay it on the in-app board. **Kaynak** opens the cited source and **Lichess** opens the displayed position. Use the PGN download action to save the game with Android’s document picker. The archive provides the played main line with source attribution. Editorial notes and side variations remain in the magazine. Back restores the search and its results page.

The December 18, 2026 server snapshot contains 4,670,255 records. Some games appear more than once. **Coverage for 2008–2019 is particularly sparse.** Names, dates, tournament labels and moves may be incomplete. Try fewer filters or another spelling if a game is missing. An empty result means that the query found no candidate in this snapshot.

Search results are fresh for 15 minutes and game records for seven days. The reader can reuse an older cached response when the network is unavailable. **Önbellekten** indicates a cached result. A cached results list does not guarantee that every game on it is stored. For a fresh lookup, reconnect Tailscale and tap the refresh icon or **Yeniden dene**. If the service reports too many queries, wait briefly before retrying.

## Magazine pages

**Aa → Dergi** keeps the page turn. **Aa → Akış** switches to continuous scrolling. The layout improvements apply automatically in Dergi, including when the animation is off.

The reader now fits artwork to the available space when a small reduction can keep a board or photo on the page. It preserves the selected text size and the order of paragraphs. Captions stay with their diagrams, headings stay with the following text, and a long annotation can continue onto the next page. Short uninterrupted move pairs share a line. A separated Black reply carries its move number. Chapter links and credits share a closing section.

Page numbers can change after an upgrade, rotation or text-size change. When the layout changes the reader uses the saved passage to resume. The exact line can shift in long paragraphs. A page may still have white space before a large diagram, especially on a small phone. Opening the analysis gives a larger board.

## Start reading

- **Dergi** opens the latest issue as a full-screen cover. Drag left across the photograph from near the lower right, starting a little inward from the edge. Hold to follow the fold, let go early to return it, or pull past roughly one third of the screen to finish. A quick flick also completes the turn. Swipe right to go back. **Oku** and the arrows also turn pages.
- Swipe up on the **Dergi** cover or a page to open **İçindekiler**. The list button in the page footer opens it too. The current article has an open book icon. Other entries show the title, author, reading time and any saved progress. Tap an article to read it, then press Back to return to the previous page. Tap the current article, pull down on the handle or press Back to dismiss the list.
- Search the magazine by title, author or topic in this list. Clear the search to return to the current issue and the book chapters. The issue number opens the complete issue browser.
- Use the bottom track to jump to a page. Page numbers are local to the article and reflow with the font size and screen dimensions. The upper left arrow returns to the cover. Tap the running title to open the article toolbar. Tap a printed diagram or a highlighted move to use its interactive board, then press Back to return to the page.
- **Aa** switches between **Dergi** (pages), **Akış** (vertical scrolling) and **Analiz** (scrolling with a sticky board). In Analiz the board follows the current game and selected moves. Pin, flip or collapse it with its icons. Solve puzzles on their own boards. In Akış and Analiz, tap or swipe up on the small list handle at the lower right of the text. Swiping the text itself scrolls as usual.
- **Aa → Dergi → Sayfa animasyonu** is on by default. Switch it off for instant page changes with the same gestures and controls. The setting persists across restarts. Turning off the animation leaves sound and vibration unchanged.
- **Aa → Titreşim** and **Aa → Sayfa sesi** switch the light haptic and paper sound independently. Both default to on. Upgrading preserves your existing choices. A canceled drag stays silent. Device haptic preferences and system sound settings take priority. Reduced motion skips the animated fold when the WebView reports that preference.
- The cover grid and issue number open the full issue browser. Tap **Devam** to resume reading or the knight to see the cover games.
- Tap the circular arrows on the cover or choose **Aa → Güncellemeler ve depolama** to check the magazine status. **Şimdi denetle** starts a manual refresh. With app updates switched off, use **Dergiyi yenile** to refresh just the magazine.

## Automatic content sync

The app checks on launch and resume when 15 minutes have elapsed since the last successful refresh. A persisted Android job requests a check about every four hours while connected, including on mobile data. Android can defer checks. Publication detection uses polling.

The native client checks the public [Deploy workflow](https://github.com/satrancvs/satrancvs.github.io/actions/workflows/deploy.yml) on main and the [live sitemap](https://satrancvs.com/sitemap.xml). Article text comes from the exact successful deployment commit. The catalog and sitemap must agree. The loader reads the Markdown mapping as data and never executes remote TypeScript. It skips draft and unlisted content. The 13 previously linked book chapters remain bundled. The latest issue uses its cover story or the first published entry. A chess motif fills in when no image is available.

A failed or incomplete fetch preserves the last complete text snapshot. Missing images are retried separately. New content enters the search, author and board indexes on the next safe page load. The top of the latest cover can refresh automatically. An article in progress stays in place. A missing, corrupt or unsupported catalog can fall back to the bundled issue. Changes in site format or deployment may require an adapter update. Limits include 256 public entries and 8 MiB of article text.

## Private Android updates

1. Connect the phone to Tailscale. The default [private update feed](https://her-germany.tail64eae1.ts.net:9445/latest.json) runs on the Hetzner server on port 9445. The game database uses port 9443. An explicitly disabled or custom source from an earlier install takes precedence over the default.
2. Open **Aa → Güncellemeler ve depolama**. Automatic checks and downloads default to about every four hours on an unmetered network. Android can defer background jobs. The reader also checks on launch or resume when due. Switch off **Otomatik güncelleme** to pause app updates or **Yalnızca kotasız ağda** to allow automatic checks on metered networks. **Şimdi denetle** can use mobile data to refresh the magazine and download an app update.
3. When a new version is ready, tap **Güncellemeyi yükle**. Android may ask you to allow installs from Satranç Okur. Confirm the installation in Android. The reader checks the expected size, SHA-256 digest, package ID, version name, increasing version code and signing certificate before offering an update.

### Staging a private release

With both signed builds in the project folder, run `python3 local_release.py Satranc-Okur-0.7.0.apk --previous Satranc-Okur-0.6.1.apk --out stage-070`. Use a new output directory. This local step verifies both signatures, package ID, certificate continuity and an increasing version code. It writes the APK and matching descriptor. Every rebuild needs its own descriptor.

Upload the signed `Satranc-Okur-9.apk` **first** to the private update directory. Verify its size and SHA-256 against the staged descriptor, then replace `latest.json` atomically so phones can download the package as soon as they see the new version. Keep the previous APK available for readers with an older descriptor. Never upload the signing key.

## Find a game mentioned in the text

**Aa → Oyunları otomatik getir** is on by default. When you open an article, the reader looks for recognized game references in the background, including citations in annotations. You can keep reading while it fetches matches. Switch this setting off to look up games only when you tap a reference. This choice leaves direct database searches and magazine synchronization available.

1. Tap an underlined player pair marked **♞**. The article’s **Arşiv** view lists its references. On an existing game, the database icon searches for its complete score.
2. For a quick example, search **Selim Palavan**, open the interview and tap **Alekhine ile Dr.Lasker** in the paragraph about 1924. Two New York games appear. Choose by the colors and result. Use **Diğer oyunlar** to switch, then go back to the passage.
3. Try **Satranca İlk Adım** chapter 7 and tap **Grischuk** to open the position shown in the book. On the cover article's **Arşiv** tab, **Karpov – Timman** leads to Plovdiv 1983. The main story covers Mar del Plata 1982.
4. The board opens inside the reader. **Kaynak** opens a cited page, player collection or PGN download. **Lichess** opens the currently displayed position. These external actions need internet access.

The bundled issue and book contain 44 detected references, including PGN comments. The same detection runs for new material. The 56 bundled archive scores cover 30 of the 44 references, including 23 of 24 in the magazine and seven of 20 in the book. All 13 annotated cover games have a matching full score. These counts describe the bundled content. For a private archive example, open chapter 7, **Mat Temaları**, and tap **Soraas – Kvisla**. The server score matches the diagram after 20…Bxf6. **Taimanov – Larsen** needs a manual choice because the diagram and score place a rook on different squares.

For a recognized pair, the reader can request up to 24 scores by player names and year, when known. It checks the position locally. A tournament with many meetings, an unnamed opponent such as **N.N.**, an alternate spelling or an inconsistent diagram can prevent a reliable match. Use **Oyun arşivi** to search manually with one surname and any known event or year.

The reader can use bundled scores, cached records and the private database. For unresolved references, a manual lookup can also query [Lichess Masters](https://explorer.lichess.org/masters) by position and year and check up to two [PGN Mentor](https://www.pgnmentor.com/files.html) player collections. Those public services need an internet connection. PGN Mentor files have a separate seven-day cache with a 48 MiB limit.

The reader replays legal moves, checks colors when known and considers dates, event, result and position. Diagram matching checks piece placement because some teaching diagrams omit whose turn it is. The list shows up to four choices per page. A weak single candidate still needs a tap. Search is limited by spelling, context, the available player collections, the positions returned by the explorer and network availability. **Yeniden ara** retries a search. A missing record leaves the original passage intact.

The individual game links are in web/src/data/archive-scores.json. The Lichess Broadcast adaptations carry [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) attribution. Selected records from [Historic Chess Games](https://historicchessgames.com/terms/) and PGN Mentor are included for private study. See **Künye** for details.

## Navigation

- Tap a byline or open **Yazarlar** for six named authors and the editorial team. Their work is grouped under **Yazılar**, **Çeviriler**, **Bölümler** and **Oyunlar** when available.
- Tap a linked player in prose or a game heading on the analysis screen to find their games and relevant articles. For players who write for the issue, the profile also links to their writing.
- In a story, tap a game title, **Analizi aç** or the knight icon. The local board opens before any external app. Choose **Yazı** or **Bölüm** to return to the passage. The list in the toolbar leads to the games and selected references.
- On a board, **Kaynak** opens the cited source. **Lichess** sends only the displayed chess position as FEN to the external analysis board in your browser or another installed app. It does not send bookmarks or reading history. Both actions depend on the external service.
- The cover includes a reference to [Fischer and García Palermo](https://www.chessgames.com/perl/chessgame?gid=1279196). Its separate offline replay uses the [historical main line](https://rafaelleitao.com/fischer-x-palermo/). It is listed separately from the article’s annotated tournament games. No external commentary was imported.
- The previous and next arrows beneath a game move within the same story. Android back restores the selected mainline move when returning from a player or source list. A variation or unfinished puzzle may restart.

## Using the reader

- In the issue list, the grid icon switches layouts and **Kaldığın yer** opens the saved passage.
- **Aa** changes text size and selects **Gece**, **Kâğıt** or **Gündüz**. The bookmark icon saves a story or game under **Kayıtlı**.
- **Ara** searches locally. Try **dogan**, **Timman Karpov** or **Aronian Keymer**. The book’s 13 sections are also available from the blank search screen.
- **Oyunlar** opens the annotated games. Choose a board or use **Analizi aç** in an article. A linked move in the Aronian article opens the position after 4.Bd3. On supported boards the download icon invokes Android’s document picker.
- The share icon sends a reference to the original public article, including a game anchor when applicable. The app does not publish its own URLs.

## Privacy and network use

The private server receives search filters and game IDs over HTTPS. Automatic lookups can send a player pair and year inferred from the article you open, even before you tap a game. To avoid these background requests, switch off **Oyunları otomatik getir**. The native client restricts database requests to its configured Tailscale address and supported operations. If the server moves to a different Tailscale address, update the native client configuration and rebuild.

For the public fallback, Lichess may receive the board position, year or game ID. PGN Mentor may receive a player archive name. Lookups do not upload the article text, bookmarks or reading history. Content checks contact the magazine, GitHub API and raw content host. Optional APK checks contact the chosen release host. There is no advertising or telemetry. Android permissions cover internet access, network constraints, persisted jobs across reboots and requesting installation confirmation.

## Contents

| Location | Purpose |
|---|---|
| android | Platform Java host, Android manifest, adaptive icon and theme |
| android/src/app/satrancvs/okur/OkurDatabase.java and ArchiveRequests.java | Private HTTPS transport and the local WebView archive endpoints |
| web/src/DatabaseSearch.tsx and web/src/lib/okur-db.ts | Game filters, search results, archive requests and local cache |
| web/src/Archive.tsx, web/src/lib/game-archive.ts, mentions.ts and mention-links.ts | Inline references, scoring, candidate selection and board |
| web/src/Magazine.tsx, web/src/magazine.css and web/src/lib/page-turn.ts | Page layout, progress, gestures, and projected page fold |
| web/src/lib/page-fit.ts and web/src/PrintScore.tsx | Illustration sizing, diagrams, moves and printed annotations |
| web/src/PrintScore.tsx and web/src/StudyDock.tsx | Printed move links, diagrams and the pinned study board |
| android/res/raw/page_turn.wav | Original synthesized paper sound, played locally |
| web/src/App.tsx | Mobile screens, navigation, bookmarks and settings |
| web/src/catalog.ts, web/src/people.ts and web/src/reading.ts | Offline catalog, bylines, player identities, source references and scroll restoration |
| web/src/content and web/src/data | The bundled magazine and chapters |
| web/src/components and web/src/lib | Article reader, game links, Turkish search and annotations |
| web/public | Photographs, offline fonts and ChessPublica runtime |
| web/src/notices.txt | Publication attribution, image credits and open-source notices, also accessible under Künye |
| web/tests | Chromium phone-layout checks and preview capture |
| build.py | SDK build, verification and local signing |
| local_release.py and release/latest.json | Local staging and release descriptor |
| tests | Feed, recovery and offline update simulations |
| web/src/cache.ts, remote.ts and Updates.tsx | Snapshot, validation and status |

## Rebuild on Linux

Use Python 3.10 or later, JDK 17 or later, Node 24, pnpm 11, Android SDK Platform 35 and Build Tools 35.0.0. Set `ANDROID_HOME` to the SDK directory. A current Android System WebView is recommended on the phone. The minimum Android API is 26. The target API is 35.

1. In the web directory, run `pnpm install --frozen-lockfile --ignore-scripts` to install the pinned dependencies. The build uses the published platform binaries.
2. In the project root, run `python3 build.py` to type-check, compile the reader, package all assets, create the DEX files, align and sign the APK, verify the signature and compare each embedded resource with the build.
3. For UI tests, run `pnpm exec playwright install chromium` from the web directory or set `CHROMIUM_PATH` to a compatible installed Chromium. Run `pnpm test` there after building. The harness intercepts all requests, supplies the same files from disk and treats unexpected remote requests as errors. Run `node tests/preview.mjs` to capture three live reader screens.

The default build makes a personal test certificate in the builder’s private home directory under `.local/share/satranc-okur`. Keep the signing identity and password private. Supply an existing PKCS12 identity with `READER_KEYSTORE`, `READER_PASS` and `READER_ALIAS` as environment variables when maintaining your own release. No signing credentials are included. A different certificate cannot update an installed copy in place.

## Verification and limits

From the web directory, run `node tests/pagination.mjs` with Chromium. It checks 22 articles and chapters at 393 × 852 and 320 × 650, and a selection at 427 × 935 with the largest font. The test measures rendered text and illustration bounds, checks for blank leaves, detached captions and broken moves, and excludes the final page of each article from the page-fill statistics. On the 393 × 852 test screen, 4 of 528 interior pages used less than 70% of the available height, down from 29 of 552 in 0.6.0. Results vary with fonts, insets and WebView versions.

For an in-place update, check Android v2/v3 signatures, alignment, manifest and packaged assets. The 0.6.1 signing certificate SHA-256 is `1a50242eb31751d983f4032cfa5ae27671e52afff4065c8076b5e0123086b36f`.

The upgrade test uses the previous web assets with the same browser storage. Set `OLD_DIST` to the extracted assets directory of 0.6.1 before running the navigation tests. Set `OKUR_CATALOG` to a synchronized catalog.json for the reader and navigation tests to exercise downloaded content.

Run `python3 -B tests/test_release.py` from the root for staging checks. The signed integration case uses the 0.6.1 and 0.7.0 APKs in this folder or its parent. Run `python3 -B tests/check_native.py android-json.jar Satranc-Okur-0.7.0.apk` with an Android-compatible org.json JVM jar such as com.vaadin.external.google:android-json:0.0.20131108.vaadin1. This runs the archive, magazine and offline updater checks. Add `--live NEW_DIRECTORY` for optional live checks. The mock classes in tests/sim stay outside the APK.

The web archive tests replay bundled scores and simulate native responses. In the web directory, `node tests/database.mjs` exercises direct search, filters, paging, board replay, PGN export and returning to results. Run `node tests/auto-games.mjs` for automatic article lookups. The database client tests cover concurrent taps, cancellation, attribution, invalid records, offline fallback, cache invalidation and storage limits. Browser fixtures do not verify connectivity from a handset.

For an optional live check from a computer on the same Tailscale network, compile `tests/LiveDatabaseCheck.java` and `android/src/app/satrancvs/okur/OkurDatabase.java` together with JDK 17. Run the class `app.satrancvs.okur.LiveDatabaseCheck`. It reads statistics, searches the 1993 championship, fetches a game by ID, retrieves the Soraas–Kvisla score and checks the missing-game response. These checks depend on the contents of the private archive.

The web/tests/quick-contents.mjs checks cover the article list, search, saved pages, instant turns, migrated settings, canceled gestures and scroll behavior. The touch tests in web/tests/magazine.mjs exercise short and completed swipes, reversals, interruptions, feedback preferences and requests, page selection, rotation, reduced motion, switching modes and returning from a game. The study tests cover puzzles and board synchronization. The fold is a visual simulation with a reflected sheet, variable tilt, bowed edge, print showing through and moving light and shadow.

On a phone, connect Tailscale, run the championship example, save a PGN and return to the same results page. Disconnect Tailscale and compare a recently opened game with a fresh query. Check automatic lookup with the switch both on and off. Also check page motion, sound, haptics, system bars, magazine refresh and scheduled jobs.

### 0.7.0 release record

On December 18, 2026, Tailscale Serve reported the new 9445 route as tailnet-only. Only the signed APK and its descriptor are in the served folder, `/var/lib/satranc-okur-updates/live`. Keep staging files outside that directory. The app’s download code fetched the entire APK over TLS on the server. The 4,856,693 bytes matched the SHA-256 in `release/latest.json`. The existing private database remained reachable on port 9443.

The tests in `web/tests/reading-preferences.mjs` and `web/tests/settings.mjs` cover startup, reflow, update controls, stale offline games and clearing. The browser tests simulate native status responses. Package and installer checks use Android test doubles. The live transport check uses the real private endpoint. Installation and background scheduling on the Honor still need device verification.

## Next priorities

1. Check the in-place upgrade, opening screen, page layout and cache controls on the phone. Verify the full download and Android confirmation flow with the next higher signed build.
2. Improve archive coverage for 2008–2019 and schedule regular imports with source and license checks.
3. Review the separate website changes for search visibility, Turkish search and linked analysis pages with the magazine owner before publication.

## Attribution

The private archive combines [Ana Schaigorodsky’s Chess Database (2016)](https://doi.org/10.6084/m9.figshare.4276523) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [© Lichess broadcasts](https://database.lichess.org/#broadcasts) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Headers and notation have been normalized. Comments, clocks and variations are omitted. Retain the source, license and changes when sharing a record. Adapted broadcast records use the same share-alike license.

Content comes from the [magazine repository at efd19ff](https://github.com/satrancvs/satrancvs.github.io/tree/efd19ff8ddfa5bfc245e2803e8d44a16cc78c757) and the local analysis and search changes prepared for review. This private build includes the published issue and its linked book sections. The articles, photographs and other works remain with their credited authors and rights holders. Confirm the relevant publishing permissions before distributing or listing the app publicly.
