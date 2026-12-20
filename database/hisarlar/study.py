"""Rebuild the standalone Hisarlar exercise from the bundled PGN and local WDL files."""

import argparse
import base64
import io
import json
from pathlib import Path

import chess
import chess.pgn
import chess.syzygy


HERE = Path(__file__).resolve().parent
PIECES = HERE.parents[1] / "reader/web/public/chesspublica/pieces"
OUTPUT = HERE / "Hisarlar.html"


def position(board):
    return {
        "fen": board.fen(),
        "map": {chess.square_name(k): v.symbol() for k, v in board.piece_map().items()},
    }


def evaluate(board, next_move, tablebase):
    if tablebase.probe_wdl(board) != 0:
        raise ValueError(f"Ana dizide beraberlik bekleniyordu. FEN {board.fen()}")
    options = []
    for move in board.legal_moves:
        child = board.copy(stack=False)
        child.push(move)
        # Syzygy scores the side to move. The UI scores the player who just moved.
        wdl = -tablebase.probe_wdl(child)
        if wdl not in (0, -2):
            raise ValueError(f"Desteklenmeyen WDL {wdl}. FEN {child.fen()}")
        options.append({
            "san": board.san(move), "m": move.uci(), "eq": wdl == 0, **position(child)
        })
    options.sort(key=lambda option: (not option["eq"], option["san"]))
    return {
        **position(board),
        "number": str(board.fullmove_number) + ("." if board.turn else "…"),
        "turn": "Beyaz" if board.turn else "Siyah",
        "next": next_move.uci() if next_move else "",
        "options": options,
        "draws": sum(option["eq"] for option in options),
    }


def build_rows(pgn, wdl_dir):
    stream = io.StringIO(pgn)
    game = chess.pgn.read_game(stream)
    if not game or game.errors or chess.pgn.read_game(stream) is not None:
        raise ValueError("Tek ve geçerli bir PGN kaydı gerekli.")
    nodes = [game, *game.mainline()]
    if len(nodes) != 44 or nodes[12].san() != "Qf5+":
        raise ValueError("Şablon 44 konum ve 13. konumda 7.Qf5+ bekliyor.")
    with chess.syzygy.open_tablebase(str(wdl_dir)) as tablebase:
        rows = [
            evaluate(node.board(), node.next().move if node.next() else None, tablebase)
            for node in nodes
        ]
    answers = {item["san"]: item["eq"] for item in rows[12]["options"]}
    if rows[12]["next"] != "d7e8" or answers != {
        "Ke8": True, "Kd8": True, "Kc7": True, "e6": False, "Re6": False,
    }:
        raise ValueError("7.Qf5+ sonrası beklenen sonuçlar doğrulanamadı.")
    return rows


def render(rows, pieces_dir, pgn):
    pictures = {}
    for symbol in "kqprKQPR":
        filename = ("b" if symbol.islower() else "w") + symbol.upper() + ".png"
        data = base64.b64encode((pieces_dir / filename).read_bytes()).decode("ascii")
        pictures[symbol] = "data:image/png;base64," + data

    html = (HERE / "study.template").read_text(encoding="utf-8")
    for key, value in [("__DATA__", rows), ("__PICTURES__", pictures), ("__PGN__", pgn)]:
        if html.count(key) != 1:
            raise ValueError(f"Şablonda {key} bir kez bulunmalı.")
        js = json.dumps(value, separators=(",", ":"), ensure_ascii=False)
        html = html.replace(key, js.replace("<", r"\u003c"))
    return html


def main():
    parser = argparse.ArgumentParser(description="Hisarlar çalışmasını yerel verilerle üretir.")
    parser.add_argument("--wdl", required=True, type=Path, help="Syzygy .rtbw dizini")
    parser.add_argument("--pieces", type=Path, default=PIECES, help="Okur PNG taş dizini")
    parser.add_argument("--check", action="store_true", help="HTML dosyasını değiştirmeden karşılaştır")
    args = parser.parse_args()
    try:
        pgn = (HERE / "Hisarlar-Ornek.pgn").read_text(encoding="utf-8")
        rows = build_rows(pgn, args.wdl)
        html = render(rows, args.pieces, pgn)
        if args.check:
            if html != OUTPUT.read_text(encoding="utf-8"):
                parser.error("Üretilen HTML depodaki dosyadan farklı.")
        else:
            OUTPUT.write_bytes(html.encode("utf-8"))
    except (OSError, ValueError, chess.syzygy.MissingTableError) as error:
        parser.error(str(error))
    count = sum(len(row["options"]) for row in rows)
    print(f"{len(rows)} konum, {count} yasal seçenek. HTML {'doğrulandı' if args.check else 'üretildi'}.")


if __name__ == "__main__":
    main()
