// Project the lifted sheet back around the perpendicular bisector of the drag.
// Coordinates are in CSS pixels. A right/left turn shares the same projection.
type Point = [number,number];
type Sheet = { face: HTMLElement; shadow: HTMLElement; back: HTMLElement;
  finish: (commit:boolean)=>void };
const clamp=(x:number,low=0,high=1)=>Math.max(low,Math.min(x,high));
function cut(rect:Point[], nx:number,ny:number,d:number) {
  const result:Point[]=[];
  for(let i=0;i<rect.length;i++){
    const a=rect[i],b=rect[(i+1)%rect.length];
    const da=a[0]*nx+a[1]*ny-d, db=b[0]*nx+b[1]*ny-d;
    if(da<=0)result.push(a);
    if((da<0&&db>0)||(da>0&&db<0)){
      const u=da/(da-db);
      result.push([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]);
    }
  }
  return result;
}
const poly=(pts:Point[])=>pts.length<3?'inset(50%)':'polygon('+pts.map(([x,y])=>x.toFixed(2)+'px '+y.toFixed(2)+'px').join(',')+')';

function bend(sheet:Sheet,w:number,h:number,dir:number,t:number,start:number,rise:number) {
  const {face,back,shadow}=sheet;
  const bottom=start>.5;
  const lift=Math.sin(Math.PI*t);
  const edge=bottom?h:0;
  // Lifting near a corner produces a steeper diagonal. Straight drags near
  // the middle wrap around a nearly vertical axis. Flatten at either end.
  const amount=clamp(.035+.27*Math.abs(2*start-1)+(bottom?-rise:rise)/w*.72,.012,.48);
  const slope=(bottom?1:-1)*Math.min(amount,w/h*.44)*Math.pow(lift,.68);
  const nx=dir/Math.hypot(1,slope), ny=slope*Math.abs(nx);
  const pull=t*(w+Math.abs(slope)*h);
  const d=(dir===1?w-pull:pull)*nx+edge*ny;
  const rect:Point[]=[[0,0],[w,0],[w,h],[0,h]];
  // Mirror the lifted half about n·x=d. A band the width of the
  // projected rolled edge models the transition from recto to verso.
  const radius=Math.min(w*.115,58)*Math.pow(lift,.58);
  const angle=(Math.atan2(ny,nx)*180/Math.PI+90).toFixed(2)+'deg';
  const center=d-w*nx/2-h*ny/2+(Math.abs(nx)*w+Math.abs(ny)*h)/2;
  const at=(k:number)=>(center+radius*k).toFixed(1)+'px';
  const gradient=(...stops:[string,number][])=>'linear-gradient('+angle+','+stops.map(([c,k])=>c+' '+at(k)).join(',')+')';
  face.style.clipPath=poly(cut(rect,nx,ny,d+.25));
  // The unsupported edge bows slightly between the two corners as
  // the sheet rises. The fixed edge stays registered at the spine.
  const lifted:Point[]=[];
  for(let i=0;i<=16;i++){
    const u=i/16, bow=4*u*(1-u)*Math.min(radius*.31,w*.028);
    lifted.push([dir===1?w-bow:bow,u*h]);
  }
  const fixedX=dir===1?0:w;
  lifted.push([fixedX,h],[fixedX,0]);
  back.style.clipPath=poly(cut(lifted,-nx,-ny,-d));
  back.style.transform='matrix('+[1-2*nx*nx,-2*nx*ny,-2*nx*ny,1-2*ny*ny,2*d*nx,2*d*ny].join(',')+')';
  // These stops are on the reflected surface, ordered from the crest out.
  back.style.backgroundImage=gradient(['#0008',0],['#fff4',.09],['#fff7',.24],['#fff2',.56],
    ['#0001',1],['#0003',1.8],['#0000',3.5]);
  shadow.style.backgroundImage=gradient(['#0000',-.1],['#0008',0],['#0004',.33],['#0002',.94],['#0000',2.55]);
  shadow.style.opacity=String(Math.min(1,lift*6));
}

type Binding={
  start:(dir:number)=>Sheet|null;
  jump:(dir:number)=>void;
  instant:()=>boolean;
  contents:()=>void;
};
export function gestures(root:HTMLElement, hooks:Binding){
  let active:Sheet|null=null;
  let intent:'pending'|'contents'|'page'='pending';
  let pointer=-1, x=0, y=0, top=0, w=0,h=0, side=0, rise=0, progress=0;
  let velocity=0,last=0,time=0, anim=0,frame=0, ignoreUntil=0;
  const reduced=hooks.instant;
  const paint=()=>{frame=0;if(active && !reduced())bend(active,w,h,side,progress,y/h,rise)};
  function stop(complete=false) {
    cancelAnimationFrame(anim); cancelAnimationFrame(frame);
    anim=frame=0;
    const old=active;
    active=null; pointer=-1; intent='pending';
    old?.finish(complete);
  }
  function settle(commit:boolean,auto=false) {
    if(!active)return;
    if(reduced()){stop(commit);return;}
    cancelAnimationFrame(frame);frame=0;
    const p=progress, from=performance.now(), end=commit?1:0;
    const duration=auto?485:clamp(165+Math.abs(end-p)*242-Math.abs(velocity)*55,160,400);
    const v=rise;
    const tick=(now:number)=>{
      const u=clamp((now-from)/duration);
      const smooth=auto?u*u*(3-2*u):1-(1-u)**(commit?2.18:2.7);
      progress=p+(end-p)*smooth;
      rise=v*(1-u);
      paint();
      if(u<1)anim=requestAnimationFrame(tick);else stop(commit);
    };
    anim=requestAnimationFrame(tick);
  }
  function measure(){
    const box=root.getBoundingClientRect();
    w=box.width;h=box.height;top=box.top;
    return box;
  }
  function turn(dir:number){
    if(active||pointer!==-1||!dir)return;
    measure();
    side=dir;y=h*.93;rise=velocity=progress=0;
    if(reduced()){hooks.jump(dir);return;}
    active=hooks.start(side);
    if(active){paint();settle(true,true)}
  }
  function down(e:PointerEvent){
    if(!e.isPrimary){if(pointer!==-1)stop();return;}
    if(active || pointer!==-1 || e.button!==0 || !e.isPrimary)return;
    ignoreUntil=0;
    if((e.target as Element).closest('button,input,select,textarea,video,iframe,[data-keep-touch],.crosstable,.art-table,pre,.folio-track'))return;
    const box=measure();
    intent='pending';
    pointer=e.pointerId;x=e.clientX;y=e.clientY-box.top;
    last=0;time=e.timeStamp;velocity=progress=rise=0;
  }
  function move(e:PointerEvent){
    if(pointer!==e.pointerId)return;
    const dx=x-e.clientX,dy=e.clientY-top-y;
    if(intent==='pending'){
      if(Math.max(Math.abs(dx),Math.abs(dy))<10)return;
      if(window.getSelection()?.type==='Range'){pointer=-1;return;}
      // Lock to one axis. Keep a diagonal dead zone and ordinary text selection.
      if(-dy>Math.abs(dx)*1.35){
        intent='contents';
      }else if(Math.abs(dx)>Math.abs(dy)*1.16){
        intent='page';
        side=dx>0?1:-1;
        if(!reduced()){
          active=hooks.start(side);
          if(!active){pointer=-1;return;}
        }
      }else if(Math.max(Math.abs(dx),Math.abs(dy))<23)return;
      else {pointer=-1;return;}
      root.setPointerCapture(e.pointerId);
    }
    e.preventDefault();
    if(intent==='contents')return;
    const dist=dx*side,dt=e.timeStamp-time;
    if(dt>0)velocity=clamp(.35*velocity+.65*(dist-last)/Math.max(dt,5),-3,3);
    time=e.timeStamp;last=dist;
    rise=dy;
    progress=clamp(dist/(2*w),.0001,.61);
    if(active && !frame)frame=requestAnimationFrame(paint);
  }
  function up(e:PointerEvent){
    if(e.type==='lostpointercapture' && e.target!==root)return;
    if(pointer!==e.pointerId)return;
    pointer=-1;
    const action=intent;
    intent='pending';
    if(action==='pending')return;
    ignoreUntil=performance.now()+140;
    if(action==='contents'){
      const distance=top+y-e.clientY;
      if(e.type==='pointerup' && distance>clamp(h*.085,48,82) &&
          distance>Math.abs(x-e.clientX)*1.25 && window.getSelection()?.type!=='Range')
        hooks.contents();
      return;
    }
    if(e.timeStamp-time>90)velocity=0;
    const dist=(x-e.clientX)*side;
    const commit=e.type==='pointerup' && dist>16 && velocity>-.48 &&
       (dist>w*.32 || (velocity>.42 && dist>w*.072));
    // Instant turns leave the real page untouched until a swipe commits.
    if(active)settle(commit);
    else if(commit)hooks.jump(side);
  }
  function guard(e:Event){
    if(performance.now()<ignoreUntil && (e as MouseEvent).detail>0){
      e.preventDefault();e.stopPropagation();
    }
  }
  // On Chromium a flick can suppress the next tap while it stops a native
  // fling. Consume only our own drags, leaving zoom and scrollable blocks alone.
  function consumeDrag(e:TouchEvent){
    if(pointer!==-1 && intent!=='pending' && e.touches.length===1 && e.cancelable)
      e.preventDefault();
  }
  function keys(e:KeyboardEvent){
    if(document.querySelector('dialog[open]') || (e.target as Element).closest('input,textarea,select,[contenteditable]') ||
      e.metaKey||e.ctrlKey||e.altKey)return;
    if(['ArrowLeft','ArrowRight','PageDown','PageUp'].includes(e.key)){
      e.preventDefault();turn(e.key==='ArrowLeft'||e.key==='PageUp'?-1:1);
    }
  }
  const cancel=()=>stop();
  root.addEventListener('pointerdown',down);
  root.addEventListener('pointermove',move);
  root.addEventListener('touchmove',consumeDrag,{passive:false});
  root.addEventListener('pointerup',up);
  root.addEventListener('pointercancel',up);
  root.addEventListener('lostpointercapture',up);
  root.addEventListener('click',guard,true);
  window.addEventListener('keydown',keys);
  window.addEventListener('blur',cancel);
  return {turn,cancel,dispose(){
    stop();
    root.removeEventListener('pointerdown',down);
    root.removeEventListener('pointermove',move);
    root.removeEventListener('touchmove',consumeDrag);
    root.removeEventListener('pointerup',up);
    root.removeEventListener('pointercancel',up);
    root.removeEventListener('lostpointercapture',up);
    root.removeEventListener('click',guard,true);
    window.removeEventListener('keydown',keys);
    window.removeEventListener('blur',cancel);
  }};
}
