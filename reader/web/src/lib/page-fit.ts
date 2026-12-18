// The browser lays out a single live, multi-column article. Keep the same DOM
// (including link targets) and adjust only artwork that just missed a break.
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
  if(!art.length)return;
  for(const a of art)a.style.removeProperty(variable);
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
    const changes:[Art,number][]=[];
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
      if(target>=minimum && target<bounds.height)changes.push([image,target]);
    }
    if(!changes.length)break;
    for(const [image,target] of changes)image.style.setProperty(variable,target+'px');
  }
}
