import { archivePath, mentionsFor } from './game-archive';
import { citationDetails } from './mentions';
import type { Article } from '../data/articles';

// PGN text is rendered and sometimes replaced by ChessPublica after a board
// enters the viewport. Only link text in an article or its visible commentary.
const scope='.art-prose, .pgn-comment, .pgn-comment-inline, .pgn-variation-line, .pgn-mainline, .art-fen-caption';
const normalize=(s:string)=>s.replace(/[‐‑‒–—−]/g,'-').replace(/[’‘]/g,"'").replace(/\u00a0/g,' ');
export function watchMentions(root:HTMLElement,article:Article){
  const terms=mentionsFor(article).map(q=>({q,needle:normalize(q.label)})).sort((a,b)=>b.needle.length-a.needle.length);
  if(!terms.length) return;
  const repeated=new Set(terms.filter((t,i)=>terms.some((u,j)=>i!==j && u.needle===t.needle)).map(t=>t.needle));
  function link(node:Text){
    const parent=node.parentElement;
    if(!parent || !parent.closest(scope) || parent.closest('a,button,code,pre,script,textarea,.pgn-move,.pgn-result'))return;
    const text=normalize(node.data);
    if(!text.includes('-') && !text.includes(' ile ')) return;
    const fragments: {start:number; end:number; term:typeof terms[number]}[]=[];
    for(const term of terms){
      let i=text.indexOf(term.needle);
      while(i!==-1){
        const end=i+term.needle.length;
        // The date of a repeat meeting can be in an adjacent italic text node.
        // Bind it to its own score, even when both games were in the same year.
        if(repeated.has(term.needle)){
          const range=document.createRange();
          range.selectNodeContents(parent.closest('p')||parent);
          range.setStart(node,end);
          const info=citationDetails(range.toString().slice(0,120));
          if((info.date && info.date!==term.q.date) || (info.year && info.year!==term.q.year) ||
              (info.result && info.result!==term.q.result) || (info.event && info.event!==term.q.event)){
            i=text.indexOf(term.needle,end);
            continue;
          }
        }
        if(!/[\p{L}\p{N}]/u.test(text[i-1]||'') && !/[\p{L}\p{N}]/u.test(text[end]||'') &&
           (!term.q.year || !/^\D{0,58}(?:1[5-9]|20)\d\d/.test(text.slice(end,end+64)) ||
            text.slice(end,end+64).includes(String(term.q.year))) &&
           !fragments.some(f=>f.start<end && f.end>i)) fragments.push({start:i,end,term});
        i=text.indexOf(term.needle,end);
      }
    }
    if(!fragments.length)return;
    for(const {start,end,term} of fragments.sort((a,b)=>b.start-a.start)){
      const anchor=document.createElement('a');
      const fen=parent.closest<HTMLElement>('.pgn-comment-inline[data-fen], .pgn-comment[data-fen]')?.dataset.fen;
      if(fen && fen.split(' ').length===6 && fen.length<129) term.q.fen=fen;
      anchor.href=archivePath(article,term.q);
      anchor.title='Arşivde bul';
      anchor.className='game-mention';
      anchor.setAttribute('aria-label',term.q.label+' · Arşivde bul');
      const target=node.splitText(start);
      target.splitText(end-start);
      target.replaceWith(anchor);
      anchor.appendChild(target);
    }
  }
  function scan(el:Node){
    if(!el.isConnected || !root.contains(el))return;
    if(el.nodeType===3){link(el as Text);return;}
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    const text:Text[]=[];
    while(walker.nextNode())text.push(walker.currentNode as Text);
    text.forEach(link);
  }
  const observer=new MutationObserver(records=>{
    for(const record of records){
      if(record.type==='characterData')scan(record.target);
      else record.addedNodes.forEach(scan);
    }
  });
  scan(root);
  observer.observe(root,{subtree:true,childList:true,characterData:true});
  return ()=>observer.disconnect();
}
