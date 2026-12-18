import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

type Props = { path: string; standalone: boolean; label: string; moves: boolean };

// The PGN renderer owns its DOM. Keep selection state in this sibling so a
// navigation click never recreates the board or resets a reader's analysis.
export default function GameLinks({ path, standalone, label, moves }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [ply, setPly] = useState(0);
  useEffect(() => {
    const section = ref.current?.closest('section');
    if (!section || !moves) return;
    const update = (event: Event) => {
      const index = (event as CustomEvent).detail?.moveIndex;
      setPly(event.type === 'cp-move' && Number.isInteger(index) && index >= 0 ? index + 1 : 0);
    };
    section.addEventListener('cp-move', update);
    section.addEventListener('cp-variation-move', update);
    return () => {
      section.removeEventListener('cp-move', update);
      section.removeEventListener('cp-variation-move', update);
    };
  }, [path, moves]);
  const fragment = ply ? '#hamle-' + ply : '';
  return (
    <div ref={ref} data-move-links={moves ? '1' : undefined} className="game-permalink">
      {!standalone && (
        <a href={path + fragment} aria-label={'Analizi aç · ' + label}>
          Analizi aç <ArrowUpRight size={18} aria-hidden />
        </a>
      )}
    </div>
  );
}

// A PGN half-move is one based in links, zero based in ChessPublica. Trigger
// its own controls to preserve evaluation, active comment and board orientation.
export function followMove(section: HTMLElement, ply: number) {
  let stopped = false;
  let timer = 0;
  const move = () => {
    if (stopped || !section.isConnected) return;
    const study = section.querySelector('pgn-study');
    if (study && !study.classList.contains('cp-ready')) return;
    const row = study
      ? study.querySelector<HTMLElement>('.pgn-move[data-ply="' + (ply - 1) + '"]')
      : section.querySelectorAll<HTMLElement>('pgn-player .video-moves .move .white-half')[ply - 1];
    if (!row?.textContent?.trim() || row.style.display === 'none') return;
    stop();
    row.click();
  };
  const observer = new MutationObserver(move);
  const stop = () => {
    stopped = true;
    observer.disconnect();
    clearTimeout(timer);
  };
  observer.observe(section, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  timer = window.setTimeout(stop, 8000);
  move();
  return stop;
}
