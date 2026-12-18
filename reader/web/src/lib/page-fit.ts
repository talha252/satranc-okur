// The browser lays out a single live, multi-column article. Keep the same DOM
// and links. Recalculate only when content, fonts or viewport dimensions change.
type Art=HTMLElement|SVGSVGElement;
const artwork='figure>span.relative,figure>img,.print-photo>img,.print-position>.print-board,[data-cp]>.print-board';
const variable='--fit-size';

function before(node:Node,root:HTMLElement){
  let edge=node;
  while(edge!==root){
    if(edge.previousSibling)return edge.previousSibling;
    if(!edge.parentNode)break;
    edge=edge.parentNode;
  }
  return null;
}

export function fitPageArt(flow:HTMLElement,stride:number) {
  const art=Array.from(flow.querySelectorAll<Art>(artwork));
  for(const e of flow.querySelectorAll<HTMLElement>('[data-folio-lines]')){
    e.style.removeProperty('widows');
    e.removeAttribute('data-folio-lines');
  }
  for(const a of art){
    a.style.removeProperty(variable);
    a.parentElement?.removeAttribute('data-folio-side');
    a.removeAttribute('data-folio-large');
  }
  const box=flow.getBoundingClientRect();
  if(box.height<330)return;
  const col=(r:DOMRect)=>Math.floor((r.left-box.left+3)/stride);
  const range=document.createRange();
  function previousBottom(item:Element,page:number){
    let cursor:Node=item;
    // Step back over a short heading, player credit or game header on the
    // same page. Include its height when estimating space on the prior page.
    for(let i=0;i<9;i++){
      const prev=before(cursor,flow);
      if(!prev)break;
      cursor=prev;
      if(prev.nodeType===Node.TEXT_NODE&&!prev.textContent?.trim())continue;
      if(prev instanceof Element)range.selectNode(prev);
      else range.selectNodeContents(prev);
      const fragments=range.getClientRects();
      for(let n=fragments.length-1;n>=0;n--){
        const rect=fragments[n];
        if(rect.height<2 || rect.width<1)continue;
        if(col(rect)===page)break;
        return col(rect)===page-1?rect.bottom-box.top:box.height;
      }
    }
    return box.height;
  }
  // Batch geometry reads before writes. A second pass catches a new break
  // downstream without a layout per illustration or work during a swipe.
  for(let pass=0;pass<2;pass++){
    const changes:[Art,number,boolean][]=[];
    for(const image of art){
      if(image.style.getPropertyValue(variable))continue;
      const board=image instanceof SVGSVGElement;
      const bounds=image.getBoundingClientRect();
      if(bounds.height<135 || (board && Math.abs(bounds.width-bounds.height)>1))continue;
      const item=image.closest('.print-position,figure,.print-photo')||image;
      const r=item.getBoundingClientRect();
      const page=col(r);
      if(page<1 || r.top-box.top>box.height*.38)continue;
      const caption=item.nextElementSibling;
      const tail=caption?.matches('.art-fen-caption')?caption.getBoundingClientRect():r;
      if(col(tail)!==page)continue;
      const end=previousBottom(item,page);
      const space=box.height-end;
      if(space<box.height*.24)continue;
      // A lead photo follows the entire opening, including the header's
      // bottom margin. Text ranges stop at the glyph, inside the line box.
      const lead=item.parentElement?.matches('[data-cp]') && !item.previousElementSibling;
      const margin=lead?Math.ceil(parseFloat(getComputedStyle(flow.querySelector('.reading')!).fontSize)*1.2)+11:
        board?22:26;
      const target=Math.floor(bounds.height+space-(tail.bottom-box.top)-margin);
      const minimum=board?Math.max(160,bounds.height*.73):Math.max(130,bounds.height*.7);
      if(target>=minimum && target<bounds.height)changes.push([image,target,false]);
      else if(board&&target<minimum&&bounds.height>box.height/3&&bounds.top-box.top<4&&item.matches('.print-position')){
        // A large board on a short screen can keep the move label beside it.
        // Reserve a 10px gap, 86px for the label and the original tap target.
        const size=Math.floor(Math.min(bounds.height,box.width-96,space-(bounds.top-box.top)-15));
        if(size>=minimum)changes.push([image,size,true]);
      }
    }
    if(!changes.length)break;
    for(const [image,target,side] of changes){
      image.style.setProperty(variable,target+'px');
      if(side)image.parentElement?.setAttribute('data-folio-side','');
    }
  }

  // Column wrappers stretch to the break. Measure line-sized fragments and
  // actual illustration bounds in one read pass, excluding the final page.
  const fill:number[]=[];
  const mark=(r:DOMRect)=>{
    const page=col(r);
    if(page>=0 && r.width>0 && r.height>0)fill[page]=Math.max(fill[page]||0,r.bottom-box.top);
  }
  range.selectNodeContents(flow);
  for(const r of range.getClientRects())if(r.height<=48)mark(r);
  const solids='figure,.print-position,.print-board,.print-photo,.print-intro,pre,table,img:not([aria-hidden])';
  for(const a of flow.querySelectorAll(solids))mark(a.getBoundingClientRect());
  const room=new Map<number,number>();
  for(let i=0;i<fill.length-1;i++)if(fill[i]<box.height*.71)room.set(i,fill[i]);
  if(!room.size)return;
  // If a short page starts mid-paragraph, ask Chromium to bring a few
  // more lines from its predecessor. Keep at least two there and stop
  // at an even split or three-quarters height, whichever comes first.
  const balances:[HTMLElement,number][]=[];
  for(const p of flow.querySelectorAll<HTMLElement>('p:not(.art-fen-caption),li')){
    const pieces=p.getClientRects();
    if(pieces.length<2)continue;
    const last=pieces[pieces.length-1], donor=pieces[pieces.length-2];
    const end=room.get(col(last));
    if(!end||col(donor)!==col(last)-1)continue;
    const line=parseFloat(getComputedStyle(p).lineHeight);
    if(!(line>0))continue;
    const moves=Math.min(
      Math.floor(donor.height/line)-2,
      Math.floor((fill[col(donor)]-end)/(line*2)),
      Math.ceil((box.height*.75-end)/line)
    );
    if(moves>=1){
      balances.push([p,Math.round(last.height/line)+moves]);
      room.delete(col(last));
    }
  }
  // A complete diagram on a sparse teaching page can use some of the
  // remaining space for larger pieces. Budget once per page, leave room
  // for captions and margins, and leave cropped and paired boards alone.
  const expansions:[Art,number][]=[];
  for(const a of art){
    if(!(a instanceof SVGSVGElement) || a.viewBox.baseVal.width!==8 || a.parentElement?.hasAttribute('data-folio-side'))continue;
    const r=a.getBoundingClientRect();
    const page=col(r), end=room.get(page);
    if(!end||r.height<164||Math.abs(r.width-r.height)>1)continue;
    const target=Math.floor(Math.min(box.width*.87,r.width*1.38,r.width+(box.height-end)*.55));
    if(target>r.width+8){
      expansions.push([a,target]);
      room.delete(page);
    }
  }
  for(const [p,lines] of balances){
    p.dataset.folioLines='';
    p.style.widows=String(lines);
  }
  for(const [a,size] of expansions){
    a.setAttribute('data-folio-large','');
    a.style.setProperty(variable,size+'px');
  }
}
