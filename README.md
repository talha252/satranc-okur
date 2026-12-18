# Satranç Okur

[![Verification](https://github.com/talha252/satranc-okur/actions/workflows/verify.yml/badge.svg)](https://github.com/talha252/satranc-okur/actions/workflows/verify.yml)

A browser and Android reader for [Satranç vs.](https://satrancvs.com). Read a magazine page, open a game at the move being discussed and return to the same passage.

**[Download the standalone web reader](https://github.com/talha252/satranc-okur/raw/refs/heads/main/web-export/Satranc-Okur-Web.html)** · [Browser guide](reader/web/PORTABLE.md) · [Palavan Reel source](media/palavan-reel/)

Open the downloaded HTML in a browser. This edition is based on v0.7.0 and includes 57 games, the articles and book chapters, local bookmarks and a playable puzzle. Choose **Hamleyi bul** on the cover to try Max Euwe’s move, then **Söyleşiyi oku** to read the 1944 interview. The public file contains no movie. The live archive and update services remain Android features.

**[Install v0.7.0](https://github.com/talha252/satranc-okur/releases/download/v0.7.0/Satranc-Okur-0.7.0.apk)** · [Release downloads](https://github.com/talha252/satranc-okur/releases/tag/v0.7.0) · [Reading guide](reader/README.md) · [Reader changes since v0.6.1](https://github.com/talha252/satranc-okur/compare/v0.6.1...reader/v0.7.0)

![The Timman cover, Turkish reading preferences and private update controls](docs/reader.png)

## Android installation

1. Install the signed APK from the release over your existing copy. Choose **Update** to keep bookmarks and reading progress. Keep the previous app installed.
2. Open **Aa** on the cover. Choose **Dergi** to turn pages, **Akış** to scroll, or **Analiz** for the board. Switch **Açılış** to **Kaldığım yer** to resume your last passage.
3. Connect Tailscale. Open **Aa → Güncellemeler ve depolama** to check the app and inspect offline games. The private Hetzner feed handles new signed versions. The app defaults to unmetered downloads and asks for Android approval before installing. Magazine articles sync independently.
4. Search **Timman** and **Karpov** in 1993. The board can open the source, export PGN and send the current position to Lichess. An ambiguous reference gives you a shortlist.

## Project map

| Directory | Contents |
| --- | --- |
| [reader](reader/) | Android package, React reader, 57 bundled boards, article sync, matching, page animation, updater, build tools and tests |
| [database](database/) | C++ indexer, SQLite FTS5, Python API, Turkish search client and service definition for the 4,670,255-record archive snapshot |
| [website](website/) | Owner-review patch for 42 discoverable URLs, Turkish archive search, linked analysis pages and editor support. The magazine repository is unchanged. |
| [media](media/) | Jan Timman and Selim Palavan carousels, alternative cover, editable layouts, Turkish narration, subtitles, original score and source credits |
| [docs](docs/) | [Illustrated offline guide](docs/guide.html) and [release preview](docs/reader.png) |

## Build and verify

Follow the [Android build guide](reader/README.md#rebuild-on-linux) and [database guide](database/README.md). The [verification workflow](.github/workflows/verify.yml) builds a temporary test APK, checks Android behavior and mobile layouts, compiles the indexer and tests the database, media and website patch. It cannot sign a production release, deploy the website or modify the live update feed.

The Git history imports the original reader source archives as snapshots. Tags v0.1.0 through v0.6.1 and [reader/v0.7.0](https://github.com/talha252/satranc-okur/tree/reader/v0.7.0) identify those exact reader trees. The **v0.7.0** release includes the complete project. Commit times reflect the import.

## Next work

- Confirm background delivery and Android approval on the Honor and retest layouts on narrow screens.
- Improve coverage for 2008–2019 and schedule duplicate-aware imports after reviewing each source license.
- Review the site patch with the magazine owner before publication and confirm media permissions.

## Private distribution

Signing keys, credentials, speech models and raw game databases stay outside Git. The app source includes private service routing information. Keep the repository private. The original database code has its own [MIT license](database/LICENSE). Magazine content, photographs, board art, fonts, speech and game data retain their individual terms. See the [editorial notes](media/README.md) before sharing either story.
