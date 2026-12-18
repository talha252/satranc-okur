import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Link} from 'react-router-dom';
import {ArrowUpRight, ChevronLeft, ChevronRight, Clapperboard, Play, RotateCcw, X} from 'lucide-react';
import { Chess } from 'chess.js';
import { asset } from './portable';

const article = '/1944-yilindan-selim-palavan-kimdir/';
const initial = '2r5/1p6/3RB1nk/1K6/7P/3P3P/8/8 b - - 0 1';
const line = [
  ['Rc6', '1… Kc6!!', 'Euwe kaleyi c6’ya bırakıyor. Beyaz kaleyi alırsa b7’deki piyon şah çekerek geri alacak.'],
  ['Rxc6', '2. Kxc6', 'Palavan d6’daki kalesiyle siyah kaleyi alıyor.'],
  ['bxc6+', '2… bxc6+', 'Şah! Şimdi beyaz şahın yerinden ayrılması gerekiyor.'],
  ['Kc5', '3. Şc5', 'Palavan şahını c5’e sürüyor.'],
  ['Nf4', '3… Af4', 'At hem e6’daki fili hem d3’teki piyonu tehdit ediyor.'],
  ['Bf5', '4. Ff5', 'Beyaz fil d3’teki piyonu savunuyor.'],
  ['Nxd3+', '4… Axd3+', 'At piyonu şah çekerek alıyor.'],
  ['Bxd3', '5. Fxd3', 'Palavan ve Euwe beraberlikte anlaşıyor. ½–½'],
];
const pieceNames = {p:'piyon', k:'şah', r:'kale', b:'fil', n:'at', q:'vezir'};

function Puzzle() {
  const [ply, setPly] = useState(0);
  const [hint, setHint] = useState('');
  const [wrong, setWrong] = useState('');
  const {board, targets, last} = useMemo(() => {
    const board = new Chess(initial);
    const targets = board.moves({square:'c8', verbose:true}).map(m => m.to);
    const last = line.slice(0, ply).map(([san]) => board.move(san)).pop();
    return {board, targets, last};
  }, [ply]);
  const step = (i:number) => { setPly(i); setHint(''); setWrong(''); };
  return <div className="pal-game">
    <div className="pal-board" role="group" aria-label="Palavan beyaz, Euwe siyah">
      {board.board().flat().map((piece, i) => {
        const f=i%8, r=Math.floor(i/8), file='abcdefgh'[f], sq=file+(8-r);
        const active=ply===0 && targets.some(t => t===sq);
        const name=piece ? (piece.color==='w' ? 'beyaz ' : 'siyah ') + pieceNames[piece.type] : '';
        return <button key={sq} disabled={!active} aria-label={active?'Kale '+sq:sq+' '+name}
          className={[(f+r)%2?'dark':'', (last ? [last.from,last.to].some(t=>t===sq) : sq==='c8')?'lit':'',
            active?'target':'',wrong===sq?'wrong':''].join(' ')}
          onClick={() => {
            if (sq==='c6') step(1);
            else {
              setWrong(sq);
              setHint(sq==='f8' ? 'Kf8 oynanırsa beyaz Fg4 ile üstünlüğünü korur. Bir daha dene.'
                : 'Euwe başka bir kare seçti. b7’deki piyondan nasıl yararlanabilirsin?');
            }
          }}>
          {piece && <img alt="" draggable={false} src={asset('/chesspublica/pieces/'+piece.color+piece.type.toUpperCase()+'.png')}/>}
          {!f && <small>{8-r}</small>}{r===7 && <em>{file}</em>}
        </button>;
      })}
    </div>
    <div className="pal-caption">
      <section aria-live="polite" aria-atomic="true">
        <h2>{ply ? line[ply-1][1] : 'Kaleyi nereye oynarsın?'}</h2>
        <p>{ply ? line[ply-1][2] : hint || 'Hamle siyahta. Fil c8’deki kaleye saldırıyor. İşaretli karelerden birini seç.'}</p>
      </section>
      <div className="pal-controls">
        {ply ? <>
          <button aria-label="Baştan başla" onClick={()=>step(0)}><RotateCcw size={20}/></button>
          <button aria-label="Önceki hamle" onClick={()=>step(ply-1)}><ChevronLeft/></button>
          <span>{ply} / {line.length}</span>
          <button aria-label="Sonraki hamle" disabled={ply===line.length} onClick={()=>step(ply+1)}><ChevronRight/></button>
        </> : <>
          <button onClick={()=>setHint('Kaleyi öyle bir kareye götür ki alınırsa b7 piyonu şah çekerek karşılık versin.')}>İpucu</button>
          <button onClick={()=>step(1)}>Çözümü göster <ChevronRight size={16}/></button>
        </>}
      </div>
    </div>
  </div>;
}

function Movie() {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);
  useEffect(()=>{
    const element = video.current!;
    // Decode only after an explicit request and free the movie when the dialog closes.
    const raw = document.getElementById('okur-film')!.textContent!;
    const chunks: BlobPart[]=[];
    for (let i=0; i<raw.length; i+=131072)
      chunks.push(Uint8Array.from(atob(raw.slice(i,i+131072)), c=>c.charCodeAt(0)));
    const url=URL.createObjectURL(new Blob(chunks,{type:'video/mp4'}));
    element.src=url;
    element.play().catch(()=>{}); // Native controls remain available if autoplay is blocked.
    return ()=>{element.pause();element.removeAttribute('src');element.load();URL.revokeObjectURL(url);};
  },[]);
  return error ? <p>Bu tarayıcı videoyu oynatamıyor. Aşağıdan oyunu inceleyebilirsin.</p> :
    <video ref={video} controls playsInline preload="metadata" aria-label="Selim Palavan’ın unutamadığı beraberlik"
      poster={document.getElementById('okur-poster')?.textContent || undefined} onError={()=>setError(true)}/>;
}

export default function Palavan(){
  const [open,setOpen]=useState(false);
  const film=!!document.getElementById('okur-film');
  const [watch,setWatch]=useState(film);
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    if(!open)return;
    const dialog=ref.current!;
    dialog.showModal();
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return ()=>{dialog.close();document.body.style.overflow=overflow;};
  },[open]);
  return <>
    <button className="pal-action" onClick={()=>{setWatch(film);setOpen(true)}} aria-haspopup="dialog">
      {film?<Play size={18} fill="currentColor"/>:<img src={asset('/chesspublica/pieces/wR.png')} alt=""/>}
      <span>{film?'Kısa film':'Hamleyi bul'}</span>Palavan – Euwe<ChevronRight size={16}/>
    </button>
    {open && createPortal(<dialog ref={ref} className={'pal-dialog '+(watch?'movie':'puzzle')}
      aria-labelledby="pal-title" onCancel={()=>setOpen(false)}
      onClick={e=>{if(e.target===ref.current)setOpen(false)}}>
      <div className="pal-inner">
        <header><div><small>Odessa · 1934</small><h1 id="pal-title">Palavan – Euwe</h1></div>
          <button aria-label="Kapat" onClick={()=>setOpen(false)}><X/></button>
        </header>
        {watch?<Movie/>:<Puzzle/>}
        <footer>
          {film && <button onClick={()=>setWatch(!watch)}>{watch?'Hamleyi bul':<><Clapperboard size={15}/>Filmi izle</>}</button>}
          <Link to={article} onClick={()=>setOpen(false)}>Söyleşiyi oku <ArrowUpRight size={16}/></Link>
        </footer>
      </div>
    </dialog>,document.body)}
  </>;
}
