import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

function currentURL(scope: HTMLElement) {
  const boards = scope.querySelectorAll<HTMLElement>('pgn-player .player-container[data-current-fen]');
  for (const el of boards) {
    if (el.closest('[aria-hidden="true"]') || !el.getClientRects().length) continue;
    const fen = el.dataset.currentFen?.trim();
    if (fen && /^[prnbqkPRNBQK1-8/]+ [wb] [KQkq-]+ (?:[a-h][36]|-) \d+ \d+$/.test(fen))
      return 'https://lichess.org/analysis/' + fen.replace(/\s+/g, '_');
  }
  return '';
}

// Watch the rendered board, not the last move in a score. This works for
// alternate lines and training positions without disclosing the solution.
export default function PositionLink() {
  const holder = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState('');
  useEffect(() => {
    const article = holder.current?.closest('article');
    if (!article) return;
    const refresh = () => setUrl(currentURL(article));
    const observer = new MutationObserver(refresh);
    observer.observe(article, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-current-fen', 'aria-hidden'],
    });
    refresh();
    return () => observer.disconnect();
  }, []);
  return (
    <span ref={holder} className="position-link">
      <a
        href={url || undefined}
        aria-label="Konumu Lichess’te aç"
        aria-disabled={!url}
        onClick={(e) => {
          const visible = currentURL(e.currentTarget.closest('article')!);
          if (!visible) {
            e.preventDefault();
            return;
          }
          e.currentTarget.href = visible;
        }}
      >
        Lichess <ArrowUpRight size={15} />
      </a>
    </span>
  );
}
