# Satranç Okur • Oyun arşivi 1.0.0

Self-hosted read-only chess search and PGN replay. The Turkish web client uses relative URLs, vanilla JS and a local copy of chess.js. A Python ASGI service reads SQLite FTS5. The indexer uses C++17. A web browser is sufficient. Satranç Okur 0.6.0 and later use this API for archive searches, matching game references and fetching PGNs. See the [Android reader guide](../reader/README.md).

## Archive snapshot

The December 18, 2026 import indexed 4,670,255 game records. One game can occur in more than one source or under multiple spellings. These are record counts. The archive is a snapshot with no scheduled updates.

|Collection|Indexed|Excluded by importer|Attribution and reuse|
|---|---:|---:|---|
|Historical|3,522,858|38,613|[Ana Schaigorodsky, Chess Database (2016)](https://doi.org/10.6084/m9.figshare.4276523), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)|
|Broadcasts|1,147,397|188,486|[© Lichess, monthly broadcasts through November 2026](https://database.lichess.org/#broadcasts), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)|

The database is not included in the code archive. Obtain it from the credited sources. For exported games, maintain their embedded source, original license and change notice. Share adaptations of the broadcast records under CC BY-SA 4.0. The date range shown for each source is the range of tags in the database. Some source dates are questionable. The historical collection ends in 2007. Broadcast files begin in 2020 and include a few tagged with earlier years. Coverage for 2008–2019 is very limited. Player names, dates and results can be incomplete or inconsistent.

Only completed standard games with player names, a usable year, a regular initial position, a recognized result and parseable mainline syntax are indexed. Headers are reduced and normalized. Comments, clock data, evaluations and variations are excluded. Records with incompatible data are skipped. The importer screens syntax and does not prove legality of every record. The board checks the moves with chess.js and warns if a score cannot be replayed. Check the actual position when resolving an article reference.

## Using the API

All endpoints are relative to the service root. GET and HEAD are supported. Each search requires a filter. Player names match tokens in either color. Use white and black for fixed colors. Use event for a tournament or site. Searches ignore capitalization and common Latin accents. Older archives often use abbreviations. Use family names first.

- [Filter the 1993 FIDE match](api/v1/search?player=Karpov&opponent=Timman&year=1993&event=FIDE-Wch&limit=24). This snapshot contains rounds 1 to 21. Omitting event includes two other games.
- [Find Timman at Mar del Plata](api/v1/search?player=Timman&year=1982&event=Mar+del+Plata).
- [Look up one game](api/v1/games/45407) or [download its PGN](api/v1/games/45407.pgn).
- [Download a page of mainlines](api/v1/export.pgn?player=Karpov&opponent=Timman&year=1993&event=FIDE-Wch&limit=24).
- [Stats](api/v1/stats) returns the edition timestamp, credits and counts. [Reference](api/v1/) lists the filters.

The default API page has 16 rows. The web client requests 24. The maximum is 100 per request, offset up to 50,000. Follow the more flag for pagination. IDs belong to a specific edition, so keep the updated timestamp with saved identifiers. Use the game URL with an optional ply parameter to open a particular half-move. A 429 response includes a Retry-After header. The service does not log search text.

## Rebuild and maintain

1. Use a Linux host with Python 3.11+, SQLite with FTS5, the SQLite development headers, a C++17 compiler, unzip, zstd and uvicorn. The deployed version uses uvicorn 0.52.x. Keep raw data, the database and private files outside the static directory.
2. Compile with `g++ -O3 -std=c++17 indexer.cpp -lsqlite3 -o indexer`. Run the isolated API tests using `python3 -B test_api.py`.
3. As an unprivileged user, run `python3 rebuild.py raw games-next.db` with at least 8 GiB free. This downloads the two source collections, verifies the historical file against Figshare's published MD5, verifies monthly files against Lichess SHA-256, streams decompression and checks the new database. If Figshare blocks a direct request, download [all.pgn.zip](https://ndownloader.figshare.com/files/6971717) from the record and place it in raw first. A copy of the monthly checksum list is kept in raw. To ingest a different period review the cutoffs, expected file count and year checks first.
4. Run the API locally with OKUR_DB set to the absolute path of the new database. Start `python3 -m uvicorn app:app --host 127.0.0.1 --port 18796 --no-access-log --no-proxy-headers --lifespan off --ws none` from the source directory. Test stats, example searches and exports. To offer the source download, place an archive of this directory excluding data, caches, binaries and the archive itself at static/source.zip.
5. The included systemd unit expects a dedicated okurdb account, immutable app files in /opt/okurdb and the database at /var/lib/okurdb/games.db. Keep write access to the served file disabled. Bind only to loopback and put an HTTPS proxy in front. To upgrade, stop the service, retain the previous file, atomically rename the new database on the same filesystem, then restart and verify. Roll back by restoring the retained edition and restarting. Never edit a live immutable database.

## Software and artwork

Original software is under the [MIT license](LICENSE). [chess.js](https://github.com/jhlywa/chess.js) is bundled under [BSD-2-Clause](static/vendor/LICENSE.txt). The [Cburnett pieces](static/pieces/CREDITS.txt) are under CC BY-SA 3.0. The software license does not change the licenses on the two collections or the artwork.
