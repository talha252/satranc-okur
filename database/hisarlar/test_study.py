"""Offline checks for the published study. No Syzygy files are needed here."""

import io
import os
import unittest
from pathlib import Path

import chess
import chess.pgn
from playwright.sync_api import sync_playwright


HERE = Path(__file__).resolve().parent
PGN = (HERE / "Hisarlar-Ornek.pgn").read_text(encoding="utf-8")


class StudyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        cls.browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.page = self.browser.new_page(
            viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, offline=True
        )
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(5000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("request", self.record_request)
        self.page.goto((HERE / "Hisarlar.html").as_uri())

    def record_request(self, request):
        if request.url.startswith(("http://", "https://")):
            self.errors.append(request.url)

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def test_pgn_and_legal_moves(self):
        game = chess.pgn.read_game(io.StringIO(PGN))
        self.assertFalse(game.errors)
        nodes = [game, *game.mainline()]
        rows = self.page.evaluate("study")
        self.assertEqual(len(nodes), 44)
        self.assertEqual(len(rows), 44)
        self.assertEqual(sum(len(r["options"]) for r in rows), 749)
        for index, (node, row) in enumerate(zip(nodes, rows)):
            with self.subTest(index=index):
                board = node.board()
                self.assertEqual(row["fen"], board.fen())
                self.assertEqual(row["next"], node.next().move.uci() if node.next() else "")
                self.assertCountEqual(
                    [option["m"] for option in row["options"]],
                    [move.uci() for move in board.legal_moves],
                )
                self.assertEqual(row["draws"], sum(o["eq"] for o in row["options"]))
                for option in row["options"]:
                    move = chess.Move.from_uci(option["m"])
                    self.assertEqual(option["san"], board.san(move))
                    board.push(move)
                    self.assertEqual(option["fen"], board.fen())
                    if option["m"] == row["next"]:
                        self.assertTrue(option["eq"])
                    board.pop()
        with self.page.expect_download() as download:
            self.page.click("#save")
        self.assertEqual(download.value.suggested_filename, "Hisarlar-Ornek.pgn")
        self.assertEqual(Path(download.value.path()).read_text(encoding="utf-8"), PGN)

    def test_exercise(self):
        page = self.page
        self.assertEqual(page.locator("#selector option").count(), 44)
        self.assertEqual(page.locator("#board img").count(), 5)
        self.assertTrue(page.evaluate("Array.from(document.images).every(img => img.naturalWidth > 0)"))
        self.assertEqual(page.locator("#options button").count(), 5)
        self.assertTrue(page.inner_text("#status").startswith("3 / 5"))
        start = page.inner_text("#fen")
        for move, verdict in [("d7e8", "Beraberlik"), ("e7e6", "kaybeder")]:
            page.tap(f"[data-id={move}]")
            self.assertIn(verdict, page.inner_text("#status"))
            board = chess.Board(start)
            board.push_uci(move)
            self.assertEqual(page.inner_text("#fen"), board.fen())
        page.click("#flip")
        self.assertEqual(page.inner_text("#orientation"), "Beyazlar altta")
        page.click("#undo")
        self.assertEqual(page.inner_text("#fen"), start)

    def test_navigation(self):
        page = self.page
        page.click("#next")
        self.assertEqual(page.input_value("#seeker"), "13")
        page.click("#prev")
        self.assertEqual(page.input_value("#seeker"), "12")
        page.select_option("#selector", "43")
        self.assertTrue(page.is_disabled("#next"))
        page.clock.install()
        page.click("#play")
        page.clock.fast_forward(1200)
        page.click("#play")
        page.clock.fast_forward(1200)
        self.assertEqual(page.input_value("#seeker"), "1")
        page.click("#home")
        self.assertEqual(page.input_value("#seeker"), "12")

    def test_widths(self):
        for width in (320, 390, 760, 1440):
            with self.subTest(width=width):
                self.page.set_viewport_size({"width": width, "height": 850})
                self.assertTrue(self.page.evaluate("document.documentElement.scrollWidth <= innerWidth"))


if __name__ == "__main__":
    unittest.main()
