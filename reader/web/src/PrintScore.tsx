import { asset } from './portable';
import { Fragment, memo, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { safeHref, safeImage } from './remote';
import './printscore.css';

type BoardProps = {
  fen:string; crop?:string; black?:boolean; label?:string;
  marks?:string; badge?:{glyph:string;square:string};
};
const dark = Array.from({length:32},(_,i)=>{
  const y=Math.floor(i/4);
  return 'M'+(i%4*2+1-y%2)+' '+y+'h1v1h-1z';
}).join('');
const colours:Record<string,string>={R:'#b62f27',G:'#248445',Y:'#e5a516',B:'#265796'};

// The board is one atomic SVG in the flow of type. It has a known aspect ratio
// before any pieces arrive, and also supports teaching diagrams without kings.
export const PrintBoard=memo(function PrintBoard({fen,crop,black=false,marks='',label='Diyagram',badge}:BoardProps) {
  const rows=fen.split(' ')[0].split('/');
  const point=(x:number,y:number)=>black?[7-x,7-y]:[x,y];
  const square=(sq:string)=>point(sq.charCodeAt(0)-97,8-Number(sq[1]));
  const pieces:ReactNode[]=[];
  if(rows.length!==8)return null;
  for(let y=0;y<8;y++){
    let file=0;
    for(const p of rows[y]){
      if(/[1-8]/.test(p)){file+=+p;continue;}
      if(!/^[rnbkqp]$/i.test(p)||file>=8)return null;
      const code=(p===p.toUpperCase()?'w':'b')+p.toUpperCase();
      const [x,row]=point(file++,y);
      pieces.push(<image key={y*8+file} x={x} y={row} width="1" height="1" href={asset('/chesspublica/pieces/'+code+'.png')}/>);
    }
    if(file!==8)return null;
  }
  const paint:ReactNode[]=[];
  for(const group of marks.matchAll(/\[%(?:cal|csl)\s+([^\]]*)\]/g)){
    for(const item of group[1].matchAll(/([RGBY])([a-h][1-8])([a-h][1-8])?/g)){
      const [x,y]=square(item[2]), fill=colours[item[1]];
      if(!item[3]){
        paint.push(<rect key={paint.length} x={x} y={y} width="1" height="1" fill={fill} opacity=".44"/>);
      }else{
        const [u,v]=square(item[3]),angle=180*Math.atan2(v-y,u-x)/Math.PI;
        const length=Math.hypot(v-y,u-x);
        if(length)paint.push(<path key={paint.length} fill={fill} opacity=".75"
          transform={'translate('+(x+.5)+' '+(y+.5)+') rotate('+angle+')'}
          d={'M0 -.08 H'+(length-.47)+'v-.13l.42 .21-.42 .21v-.13H0z'}/>);
      }
    }
  }
  const [bx,by]=square(badge?.square||'a8');
  const width=crop?.endsWith('quarter')?4:8,height=crop?4:8;
  const view=[crop?.includes('right')?4:0,crop?.includes('bottom')?4:0,width,height].join(' ');
  return <svg className="print-board" role="img" aria-label={label} viewBox={view}
    style={{aspectRatio:width+' / '+height}} xmlns="http://www.w3.org/2000/svg">
    <rect width="8" height="8" fill="#f2e4cb"/><path d={dark} fill="#b98761"/>
    {pieces}{paint}
    {badge&&<g transform={'translate('+(bx+.84)+' '+(by+.17)+')'}>
      <circle r=".22" fill="#217644"/>
      <text fontSize=".25" y=".09" fill="white" textAnchor="middle">{badge.glyph}</text>
    </g>}
  </svg>;
});

type Props = {header:string;moves:string;path?:string;id:string;slug?:string;canSeek:boolean;replayOnly?:boolean};
const nag:Record<string,string>={
  '1':'!', '2':'?', '3':'!!', '4':'??', '5':'!?', '6':'?!','10':'=', '13':'∞',
  '14':'⩲','15':'⩱','16':'±','17':'∓','18':'+−','19':'−+','36':'↑','40':'→','44':'⯹','132':'⇆','146':'N'
};
const plain=(s:string)=>s.replace(/<[^>\n]+>/g,'');
const name=(s:string)=>s?.split(',').reverse().map(t=>t.trim()).join(' ');

// Only the magazine's inline notation is interpreted. Unrecognised content is
// rendered as React text. In particular, PGN annotations never become raw HTML.
function rich(text:string,fen?:string){
  return plain(text).split(/(\[[^\]\n]+\]\([^\s()]+\)|==[^=\n]+==|\*\*[^*\n]+\*\*|\[Lichess\])/g).map((s,i)=>{
    if(s==='[Lichess]')return fen?<a key={i} href={'https://lichess.org/analysis/'+fen.replace(/ /g,'_')}>Lichess ↗</a>:null;
    const ref=s.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if(ref)return safeHref(ref[2])?<a key={i} href={ref[2]}>{ref[1]}</a>:ref[1];
    if(s.startsWith('==')&&s.endsWith('=='))return <mark key={i}>{s.slice(2,-2)}</mark>;
    if(s.startsWith('**')&&s.endsWith('**'))return <strong key={i}>{s.slice(2,-2)}</strong>;
    return s;
  });
}

function notes(text:string,fen?:string){
  let prose=false;
  return text.replace(/\[%(?:\w+)[^\]]*\]|\[>\]/g,'').split(/\n+/).map((raw,k)=>{
    const line=raw.trim();
    if(!line)return null;
    const needsBreak=prose;
    prose=false;
    if(line.startsWith('### '))return <span key={k} className="cp-heading">{rich(line.slice(4))}</span>;
    if(line.startsWith('>'))return <span key={k} className="print-quote">{rich(line.slice(1).trim(),fen)}</span>;
    const img=line.match(/^!\[([^\]]*)\]\((\S+?)(?:\s+"(.*)")?\)$/);
    if(img&&safeImage(img[2]))return <span key={k} className="print-photo">
      <img alt={img[1]} src={asset('/'+img[2].replace(/^\//,''))}/>{rich(img[3]||'')}
    </span>;
    prose=true;
    return <Fragment key={k}>{needsBreak&&<br/>}{rich(line,fen)}</Fragment>;
  });
}

type Line={chess?:Chess; prior?:string; label?:string; whiteNumber?:string};
function lineAt(fen?:string):Line{
  try{return {chess:new Chess(fen),prior:fen};}catch{return {};}
}

function score({moves,canSeek,path}:Props,t:Record<string,string>,puzzle:boolean){
  const out:ReactNode[]=[];
  const stack:Line[]=[lineAt(t.FEN)];
  let ply=0,number='',diagramAt='';
  // Whitespace belongs before each unit. A variation can start or end with
  // prose, so its parentheses must hug either the note or the move.
  const space=()=>out[out.length-1]===' ('?'':' ';
  let white:{end:number;length:number}|undefined;
  const go=()=>path&&canSeek&&!puzzle&&ply>0&&stack.length===1?path+'#hamle-'+ply:path;
  function diagram(fen?:string,marks='',question=false,badge?:BoardProps['badge'],analysis=false){
    if(!fen||(!question&&fen===diagramAt))return;
    diagramAt=fen;
    const turn=fen.split(' ')[1]==='b'?'Siyah':'Beyaz';
    const title=question?'Hamle '+(turn==='Siyah'?'siyahta':'beyazda'):
      analysis?'Analiz konumu':stack[stack.length-1].label||'Başlangıç konumu';
    const url=question||analysis?path:go();
    const board=<PrintBoard fen={fen} black={question?turn==='Siyah':t.Orientation==='black'}
      marks={marks} badge={badge} label={title}/>;
    const hint=<span>{title}{question&&<> · Çöz <ChevronRight size={14}/></>}</span>;
    out.push(url?<a key={out.length} className="print-position" href={url}>{board}{hint}</a>
      :<span key={out.length} className="print-position">{board}{hint}</span>);
  }
  if(t.FEN&&!/^\s*\{\s*\[(?:D|P\d*)\]/.test(moves))diagram(t.FEN);
  // At each variation resume from immediately before the parent's last move.
  // Stop at the first puzzle prompt. The original board retains the solution.
  const tokens=moves.match(/\{[^}]*\}|[()]|\$\d+|\d+\.+|[^\s(){}$]+/g)||[];
  for(let i=0;i<tokens.length;i++){
    const token=tokens[i];
    const line=stack[stack.length-1];
    if(token==='('){
      stack.push(line.prior?lineAt(line.prior):{});
      out.push(' (');number='';continue;
    }
    if(token===')'){
      if(stack.length>1)stack.pop();
      out.push(')');number='';continue;
    }
    if(token.startsWith('{')){
      const fen=line.chess?.fen();
      const text=token.slice(1,-1);
      const prompt=text.search(/\[P\s*\d*\]/);
      const pieces=(prompt<0?text:text.slice(0,prompt)).split(/(\[D\]|\[FEN\s+"[^"]+"\](?:[ \t]*\[[?!]{1,2}\s+[a-h][1-8]\])?)/g);
      for(const piece of pieces){
        const pos=piece.match(/^\[FEN\s+"([^"]+)"\](?:\s*\[([?!]{1,2})\s+([a-h][1-8])\])?/);
        if(piece==='[D]')diagram(fen,text);
        else if(pos)diagram(pos[1],text,false,pos[2]?{glyph:pos[2],square:pos[3]}:undefined,true);
        else if(piece.replace(/\[%[^\]]*\]|\[>\]/g,'').trim())
          out.push(space(),<span key={out.length} className="pgn-comment" data-fen={fen}>{notes(piece.trim(),fen)}</span>);
      }
      if(prompt>=0){diagram(fen,text,true);break;}
      continue;
    }
    if(/^\d+\.+$/.test(token)){number=token;continue;}
    if(token.startsWith('$')){out.push(nag[token.slice(1)]||'');continue;}
    if(/^(?:1-0|0-1|1\/2-1\/2|\*)$/.test(token)){
      if(token!=='*')out.push(<strong key={out.length} style={{whiteSpace:'nowrap'}}>{'\u00a0'+token.replace(/1\/2/g,'½').replace('-','–')}</strong>);
      continue;
    }
    const san=token.replace(/[?!]+/g,'');
    const prior=line.chess?.fen();
    if(line.chess){
      try{line.chess.move(san,{strict:true});line.prior=prior;}
      catch{line.chess=undefined;line.prior=undefined;}
    }
    if(stack.length===1)ply++;
    const turn=prior?.split(' ');
    // Keep short, uninterrupted move pairs together. After a diagram,
    // variation or comment, restore the number for Black's reply.
    let move=token;
    while(tokens[i+1]?.startsWith('$'))move+=nag[tokens[++i].slice(1)]||'';
    const black=turn?.[1]==='b';
    if(turn && !black)line.whiteNumber=number.replace(/\.+$/,'')||turn[5];
    const pair=black && !number && white?.end===out.length && white.length+move.length<=13;
    const marker=number||(!turn || pair?'':black?(line.whiteNumber||turn[5])+'…':turn[5]+'.');
    const last=(marker?marker+'\u00a0':'')+move;
    line.label=turn?turn[5]+(black?'...':'.')+'\u00a0'+token:last;
    number='';
    const url=go();
    out.push(pair?'\u00a0':space());
    if(stack.length===1&&url&&canSeek&&!puzzle&&line.chess)
      out.push(<a key={out.length} className="print-san" href={url}>{last}</a>);
    else out.push(<span key={out.length} className={stack.length===1?'print-san':'print-side'}>{last}</span>);
    white=turn && !black?{end:out.length,length:last.length}:undefined;
  }
  return out;
}

export default memo(function PrintScore(props:Props) {
  const {header,moves,id,path,replayOnly}=props;
  const t:Record<string,string>=Object.fromEntries([...header.matchAll(/^\[(\w+)\s+"([^"]*)"\]/gm)].map(m=>[m[1],m[2]]));
  const puzzle=/\[P\s*\d*\]/.test(moves);
  const names=t.White==='Beyaz'&&t.Black==='Siyah'?t.Event:[name(t.White),name(t.Black)].filter(Boolean).join(' – ');
  const subtitle=t.EventLine||[t.Round&&t.Round+'. tur',t.Site||t.Event,t.Date?.match(/\b\d{4}\b/)?.[0]].filter(Boolean).join(' · ');
  const action=puzzle||t.Flip==='puzzle'?'Bulmacayı aç':'Analizi aç';
  const heading=<><span className="print-names">{names||t.Event}</span>
    {subtitle&&<span className="print-venue">{rich(subtitle)}</span>}</>;
  return <section className="print-score" id={id}>
    <div className="print-intro">
      {heading}
      {path&&<a className="print-action" href={path}>{action}<ArrowUpRight size={15}/></a>}
    </div>
    {!replayOnly&&<div className="print-moves">{score(props,t,puzzle)}</div>}
  </section>;
});

