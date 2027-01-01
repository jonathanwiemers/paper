/* Paper: light engine, icons, motion, the blind and the climate tile. Shared by the component sheet and the tablet. */
const Paper=(()=>{
const $=i=>document.getElementById(i),R=document.documentElement,calm=matchMedia('(prefers-reduced-motion: reduce)');
const cl=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),sm=v=>(v=cl(v),v*v*(3-2*v)),lp=(a,b,k)=>a+(b-a)*k;
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mix=(a,b,k)=>a.map((v,i)=>lp(v,b[i],k)),rgb=c=>`rgb(${c.map(Math.round).join(' ')})`;
const nf=(v,d=1)=>v.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const hm=t=>{const m=Math.round(t*60)%1440;return String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};

/* Icons: 24 box, 1.5 line. The part with class l lights up. */
const IC={up:'<path d="M5.5 14.5 12 8l6.5 6.5"/>',down:'<path d="M5.5 9.5 12 16l6.5-6.5"/>',stop:'<rect class="l" x="6.5" y="6.5" width="11" height="11" rx="2"/>',play:'<path class="l" d="M8 5v14l11-7z"/>',pause:'<path class="l" d="M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z"/>',prev:'<path class="l" d="M18 6v12l-9-6z"/><path d="M6 6v12"/>',next:'<path class="l" d="M6 6v12l9-6z"/><path d="M18 6v12"/>',sound:'<path class="l" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9c1.6 1.8 1.6 4.2 0 6M18.5 6.5c3 3.2 3 7.8 0 11"/>',floor:'<path class="l" d="M8.5 3.5h7l2.8 7H5.7z"/><path d="M12 10.5v10M8.5 20.5h7"/>',shelf:'<rect x="4" y="3.5" width="16" height="17" rx="2"/><path class="l" d="M4 9.2h16v5.6H4z"/>',pendant:'<path d="M12 3v5M4.5 20.5h15"/><path class="l" d="M5 15c0-4 3-7 7-7s7 3 7 7z"/>',wave:'<path d="M3.5 9.5c2.8-3.6 5.7-3.6 8.5 0s5.7 3.6 8.5 0M3.5 15.5c2.8-3.6 5.7-3.6 8.5 0s5.7 3.6 8.5 0"/>',desk:'<path d="M3.5 8.5h17M5.5 8.5v11M18.5 8.5v11"/><path class="l" d="M12 8.5h6.5v5H12z"/>',tv:'<rect class="l" x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M8.5 20h7"/>',pad:'<path class="l" d="M8 7.5h8c3 0 4.5 3.2 4.9 7.2.2 3-2.7 3.6-4.3 1.5l-1-1.2H8.4l-1 1.2c-1.6 2.1-4.5 1.5-4.3-1.5C3.5 10.7 5 7.5 8 7.5z"/><path d="M8.2 9.8v3M6.7 11.3h3M15.6 11.3h.01"/>',star:'<path class="l" d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',drop:'<path class="l" d="M12 3.5c3.6 4.2 6 7.2 6 10.4a6 6 0 0 1-12 0c0-3.2 2.4-6.2 6-10.4z"/>',moon:'<path class="l" d="M19.8 14.3A8.2 8.2 0 0 1 9.7 4.2a8.2 8.2 0 1 0 10.1 10.1z"/>',film:'<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path class="l" d="M10.3 9.2v5.6l4.6-2.8z"/>',sun:'<circle class="l" cx="12" cy="12" r="4"/><path d="M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.6 5.6l1.3 1.3M17.1 17.1l1.3 1.3M5.6 18.4l1.3-1.3M17.1 6.9l1.3-1.3"/>',wash:'<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><circle class="l" cx="12" cy="13.3" r="4"/><path d="M7.8 6.6h.01M10.4 6.6h.01"/>',robot:'<circle cx="12" cy="12" r="8.5"/><circle class="l" cx="12" cy="9.2" r="2.4"/><path d="M6.6 16.2h10.8"/>',cloud:'<circle class="l" cx="8.6" cy="8.4" r="3.4"/><path d="M8.4 19.5h9a3.6 3.6 0 0 0 .5-7.2 5.2 5.2 0 0 0-9.9 1.1 3.1 3.1 0 0 0 .4 6.1z"/>',rain:'<path d="M8 14.5h9a3.6 3.6 0 0 0 .5-7.2A5.2 5.2 0 0 0 7.6 8.4 3.1 3.1 0 0 0 8 14.5z"/><path class="l" d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3"/>',cat:'<path class="l" d="M5 4.5l4 2.7a11 11 0 0 1 6 0l4-2.7v8.6c0 3.9-3.1 6.9-7 6.9s-7-3-7-6.9z"/><path d="M9.3 12.2h.01M14.7 12.2h.01M12 15.2v.6"/>',lock:'<rect class="l" x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9"/>',unlock:'<rect class="l" x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.6a4 4 0 0 1 7.6-1.7"/>',bin:'<path class="l" d="M6 7.5h12l-1 13H7z"/><path d="M4 7.5h16M9.5 7.5V4h5v3.5"/>',bulb:'<path class="l" d="M9 16.5c0-2-3-3.2-3-7a6 6 0 0 1 12 0c0 3.8-3 5-3 7z"/><path d="M9.5 20h5"/>',sofa:'<path d="M5.5 11V8a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v3"/><path class="l" d="M3.5 12.8a2 2 0 0 1 4 0v1.7h9v-1.7a2 2 0 0 1 4 0v5.7h-17z"/>',plug:'<path d="M9 3.5v4M15 3.5v4M12 16.5v4"/><path class="l" d="M6 7.5h12v3.5a6 5.5 0 0 1-12 0z"/>',load:'<path d="M12 3.8v10.4M7.8 10.2l4.2 4.2 4.2-4.2"/><path class="l" d="M4.5 18h15v2.5h-15z"/>'};
const icon=k=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
/* The sky at key hours: three soft stops each. Day and night are separate, so text never meets a mid grey. */
const DAY=[[6,'#f4cfc4','#f2dfe0','#e0e3f1'],[9.5,'#d6e6f8','#e8eef6','#f8ecdd'],[13.5,'#cde3fb','#e2edf9','#f5f2e8'],[17,'#dde3f5','#f1e7e4','#fcdcbe'],[20,'#e9c6d3','#f4c8b6','#f9c096']];
const NIGHT=[[0,'#12162b','#1a1f3a','#262a49'],[4.5,'#12162b','#1a1f3a','#262a49'],[6.1,'#23264a','#352f50','#553f54'],[19.9,'#23264a','#352f50','#573f52'],[22.5,'#151a33','#1d2342','#2b2e50'],[24,'#12162b','#1a1f3a','#262a49']];
const at=(K,t)=>{let i=0;while(i<K.length-2&&t>K[i+1][0])i++;const a=K[i],b=K[i+1],k=cl((t-a[0])/(b[0]-a[0]));return[1,2,3].map(j=>mix(hex(a[j]),hex(b[j]),k))};

/* Light engine: time in, custom properties out. */
function light(t){
  const a=Math.PI*(t-6)/14,e=Math.sin(a),d=sm((e+.12)/.3),c0=sm((d-.3)/.3),c=c0<.5?c0*.36:1-(1-c0)*.36,low=sm(1-cl(e)/.6)*c;
  const len=lp(1.75,.75,cl(e)),sx=lp(.25,cl(Math.cos(a),-1,1)*len,d),sy=lp(.95,lp(.75,1.15,cl(e)),d);
  const warm=t<13?[255,232,222]:[255,222,196],dark=c0<.5,[k1,k2,k3]=at(dark?NIGHT:DAY,t);
  const tint=x=>x.map((v,i)=>v*lp(1,warm[i]/255,low*.6)),ink=hex(dark?'#f4f2f0':'#1d2030');
  const P={sk1:k1,sk2:k2,sk3:k3,ground:k2,ink,soft:mix(ink,k2,dark?.15:.21)};
  P.paper=dark?mix(hex('#3a3f58'),k2,.12):tint(hex('#fffefc'));P.paperlo=dark?mix(P.paper,k1,.42):mix(P.paper,k3,.42);
  P.part=hex(dark?'#f1f3fa':'#ffffff');P.partlo=dark?hex('#8d96b3'):mix(k1,hex('#b9c6da'),.35);P.line=mix(P.paper,ink,dark?.2:.13);
  P.wet=mix(P.paper,hex(dark?'#6aa6d6':'#7db4dc'),dark?.3:.36);P.wet2=mix(P.paper,hex(dark?'#5d8fd6':'#6f9fdc'),dark?.5:.56);
  P.sky=dark?mix(k1,hex('#0c1024'),.45):mix(k1,hex('#8cc0ee'),.55*(1-low));
  P.hill=mix(hex('#131731'),mix(hex('#86a59a'),hex('#8a6a78'),low),dark?0:1);
  for(const k in P)R.style.setProperty('--'+k,rgb(P[k]));
  const al=(x,a)=>rgb(x).replace(')','/'+a+')'),S=(k,x)=>R.style.setProperty('--'+k,x);
  S('deep',dark?'rgb(4 6 22/.42)':'rgb(52 64 104/.13)');S('gt',dark?'rgb(190 205 255/.07)':al(mix(k1,hex('#a9c2e6'),.28),.62));
  S('e1',dark?'rgb(236 240 255/.62)':'#fff');S('e2',dark?'rgb(214 222 255/.13)':'rgb(255 255 255/.5)');S('e3',dark?'rgb(150 190 255/.34)':'rgb(214 236 255/.95)');S('e4',dark?'rgb(255 206 178/.42)':'rgb(255 226 206/.95)');
  S('beam',dark?'rgb(206 216 255/.15)':'rgb(255 255 255/.92)');S('touch',dark?'rgb(200 214 255/.34)':'rgb(255 255 255/.95)');S('shade',dark?'rgb(3 5 20/.12)':'rgb(52 62 104/.07)');S('glint',dark?'#ffe2ae':'#f0a548');S('dir',sx<0?-1:1);S('dull',dark?'#b9b09a':'#ece4d2');S('dull2',dark?'#a59b84':'#d9ccb4');S('disc',dark?'rgb(226 232 255/.9)':low>.4?'#fff3d6':'#fffdf2');
  S('pane1',dark?'rgb(64 68 102/.92)':'rgb(255 255 255/.92)');S('pane2',dark?'rgb(40 44 72/.94)':al(mix(k1,[255,255,255],.5),.92));
  S('ang',(Math.atan2(sx,-sy)*180/Math.PI).toFixed(1)+'deg');S('sunx',(50-46*cl(Math.cos(a),-1,1)).toFixed(1)+'%');S('suny',lp(62,-8,cl(e)).toFixed(1)+'%');
  S('halo',dark?'150 170 255/.1':low>.4?'255 232 196/.85':'255 253 240/.85');
  const v={sx,sy,sha:lp(.38,lp(.14,.17,cl(e)),c),rim:lp(.13,.95,c),glow:lp(.9,.6,c),g1:dark?.12:.88,ge:dark?.13:.6,gr:dark?.34:.95};
  for(const k in v)R.style.setProperty('--'+k,v[k].toFixed(3));
  R.style.setProperty('--shc',dark?'3 5 20':low>.4?'120 66 62':'52 62 104');
  const h=e>0?Math.round(e*58):0;
  return{sx,h,sha:v.sha,low,glow:v.glow,dark}
}
/* Motion. Nothing here is needed to see or use a component: if an animation never runs, the end state is already there. */
const spring=globalThis.CSS?.supports('transition-timing-function','linear(0,1)')?'linear(0,.096,.298,.534,.752,.924,1.041,1.106,1.128,1.121,1.098,1.068,1.039,1.015,.998,.988,.984,.984,.986,.99,.994,.997,1,1.001,1.002,1)':'cubic-bezier(.3,1.35,.5,1)';
const still=()=>calm.matches||document.hidden;
const anim=(e,k,o)=>still()?null:e.animate(k,{easing:'cubic-bezier(.3,.7,.3,1)',...o});
const soon=(e,ms)=>setTimeout(()=>e.remove(),ms);
/* Where the finger was last. Lamps fill from there, popups unfold from there. */
let last={x:0,y:0,t:-1e9,el:null};
const within=(e,x,y)=>{const r=e.getBoundingClientRect();return[(x-r.left)/r.width*100,(y-r.top)/r.height*100]};
addEventListener('pointerdown',ev=>{
  last={x:ev.clientX,y:ev.clientY,t:performance.now(),el:ev.target.closest?.('button')};
  const g=ev.target.closest?.('.g:not(.blur)');if(!g||still()||ev.target.type=='range'||g.closest('[data-off]')||ev.target.disabled)return;
  const [x,y]=within(g,ev.clientX,ev.clientY),i=document.createElement('i');i.className='tap';i.style.cssText=`--x:${x}%;--y:${y}%`;g.append(i);soon(i,800);
  if(g.matches('.lamp,.cat,.open')){g.style.setProperty('--ry',(x-50)*.14+'deg');g.style.setProperty('--rx',(50-y)*.14+'deg');g.setAttribute('data-press','');const up=()=>{g.removeAttribute('data-press');removeEventListener('pointerup',up);removeEventListener('pointercancel',up)};addEventListener('pointerup',up);addEventListener('pointercancel',up)}
},true);
addEventListener('keydown',ev=>{if(ev.key=='Enter'||ev.key==' '){const b=ev.target.closest?.('button');if(b){const r=b.getBoundingClientRect();last={x:r.left+r.width/2,y:r.top+r.height/2,t:performance.now(),el:b}}}},true);
/* Lit: switch a pane on or off and let the light pour in from the finger */
function lit(e,on){on=!!on;if(e.hasAttribute('data-on')==on)return;e.toggleAttribute('data-on',on);if(still()||performance.now()-last.t>4000)return;
  let [x,y]=within(e,last.x,last.y);if(x<0||x>100||y<0||y>100)x=50,y=60;
  e.querySelectorAll('.pour').forEach(p=>p.remove());const i=document.createElement('i');i.className='pour '+(on?'fill':'drain');i.style.cssText=`--x:${x}%;--y:${y}%`;e.append(i);soon(i,740)}
/* Glide: the pill of an index slides to the new choice. render() draws the new state. */
function glide(box,render){const at=()=>{const b=box.querySelector('[aria-selected=true]');return b&&{left:b.offsetLeft+'px',width:b.offsetWidth+'px',top:b.offsetTop+'px',height:b.offsetHeight+'px'}},a=at();render();const b=at();
  if(!a||!b||a.left==b.left||still())return;const i=document.createElement('i');i.className='g pill';Object.assign(i.style,b);box.append(i);box.classList.add('gliding');
  i.animate([{left:a.left,width:a.width},{left:b.left,width:b.width}],{duration:480,easing:spring});setTimeout(()=>{i.remove();if(!box.querySelector('.pill'))box.classList.remove('gliding')},480)}
/* Nod: a small icon answers */
const nod=e=>e&&anim(e,[{transform:'none'},{transform:'rotate(-14deg) scale(1.1)'},{transform:'rotate(10deg) scale(1.1)'},{transform:'rotate(-5deg)'},{transform:'none'}],{duration:520});
/* Unfold: a popup opens out of the key that asked for it, and folds back into it */
const folded=(p,from)=>{const r=p.getBoundingClientRect(),k=r.width/p.offsetWidth||1,f=from?.isConnected?from.getBoundingClientRect():{left:r.left,top:r.bottom,width:r.width,height:0};
  return`perspective(1600px) translate(${(f.left+f.width/2-r.left-r.width/2)/k}px,${(f.top+f.height/2-r.top-r.height/2)/k}px) scale(${Math.max(.2,Math.min(1,f.width/r.width))},.3) rotateX(-64deg)`};
function unfold(p,from,rows=[]){if(still())return;p.animate([{transform:folded(p,from),opacity:0},{opacity:1,offset:.3},{transform:'perspective(1600px)',opacity:1}],{duration:560,easing:spring});
  [...rows].forEach((e,i)=>e.animate([{transform:'translateY(16px)',opacity:0},{transform:'none',opacity:1}],{duration:320,delay:90+i*22,easing:'cubic-bezier(.3,.7,.3,1)',fill:'backwards'}))}
function fold(p,from){if(still())return Promise.resolve();p.animate([{transform:'perspective(1600px)',opacity:1},{transform:folded(p,from),opacity:0}],{duration:240,easing:'cubic-bezier(.5,0,.8,.4)',fill:'forwards'});return new Promise(r=>setTimeout(()=>{p.getAnimations().forEach(a=>a.cancel());r()},230))}
/* Wave: runs through a board from the last touch, or from a given key. Each sheet dips as it passes, and hit() is where a lamp goes out. */
function wave(root,hit=()=>{},from){const o=root.getBoundingClientRect(),k=o.width/root.offsetWidth||1,f=from?.getBoundingClientRect(),x=f?f.left+f.width/2:last.x,y=f?f.top+f.height/2:last.y,es=[...root.querySelectorAll('.s,.g')].filter(e=>e.offsetWidth&&!e.parentElement.closest('.s,.g'));
  if(still()){es.forEach(hit);return 0}
  const i=document.createElement('i');i.className='wave';i.style.cssText=`--x:${(x-o.left)/k}px;--y:${(y-o.top)/k}px`;root.append(i);soon(i,1250);let max=0;
  es.forEach(e=>{const r=e.getBoundingClientRect(),d=Math.hypot(r.left+r.width/2-x,r.top+r.height/2-y)/k*.75;max=Math.max(max,d);e.animate([{transform:'none'},{transform:'translateY(5px) scale(.982)'},{transform:'translateY(-2px) scale(1.004)'},{transform:'none'}],{duration:640,delay:d,easing:'ease-in-out'});setTimeout(()=>hit(e),d+160)});return max+200}

/* Blind: 100 is open, as in Home Assistant. goal is the wish, pos is where the slats really are. */
const LV=[100,75,50,25,0],LN=['Auf','75 %','50 %','25 %','Zu'];
function mkBlind(id,name,start,o={}){
  const E=$(id);E.innerHTML=`<div class="row"><b class="n" id="${id}n">${name}</b><span class="v"></span></div><div class="sill"><div class="c win" role="slider" tabindex="0" aria-labelledby="${id}n" aria-valuemin="0" aria-valuemax="100" aria-orientation="vertical"><svg viewBox="0 0 200 200" preserveAspectRatio="none" aria-hidden="true"><path d="M0 138Q50 104 104 132T200 118V200H0Z" fill="var(--hill)" opacity=".5"/><path d="M0 168Q66 132 128 160T200 152V200H0Z" fill="var(--hill)"/></svg><div class="pl"></div><i class="goal"></i><i class="grip"></i></div><div class="levels" role="group" aria-label="Höhe">${LN.map((n,i)=>`<button type="button" class="g key"${i%4?` aria-label="${LV[i]} % offen"`:''}>${n}</button>`).join('')}</div></div>`;
  const W=E.querySelector('.win'),v=E.querySelector('.v'),pl=E.querySelector('.pl'),gl=E.querySelector('.goal'),gr=E.querySelector('.grip'),ks=[...E.querySelectorAll('.levels .key')],top=p=>lp(100,7,p/100)+'%';if(o.busy)W.insertAdjacentHTML('beforeend','<i class="beam" style="--bx:0px;--bw:100%"></i>');
  const near=g=>LV.reduce((a,l,i)=>Math.abs(l-g)<Math.abs(LV[a]-g)?i:a,0);
  let pos=start,goal=start,aim=null,held=o.fail?4:-1,id2=0,sent=false,fail=!!o.fail,busy=!!o.busy;
  const draw=()=>{const go=Math.abs(goal-pos)>.01,p=Math.round(pos),s=aim!=null?'Auf '+aim+' %':fail?'Keine Antwort':sent?'Gesendet':go?(goal>pos?'Öffnet, ':'Schließt, ')+p+' %':o.say?o.say(p):p==0?'Geschlossen':p==100?'Offen':p+' % offen';
    pl.style.height=top(pos);gl.style.height=gr.style.top=top(aim??goal);W.toggleAttribute('data-goes',go||aim!=null);W.toggleAttribute('data-hold',aim!=null);W.toggleAttribute('data-wait',sent);E.toggleAttribute('data-fail',fail);if(o.busy)E.setAttribute('aria-busy',busy);
    ks.forEach((k,i)=>{const t=fail&&i==held?'Nochmal':go&&!sent&&i==held?'Stopp':LN[i];if(k.firstChild.data!=t)k.firstChild.data=t;k.setAttribute('aria-pressed',!busy&&!go&&!fail&&Math.round(pos)==LV[i])});
    if(busy){v.textContent='';W.setAttribute('aria-valuetext','Position unbekannt');return}v.textContent=s;W.setAttribute('aria-valuenow',Math.round(goal));W.setAttribute('aria-valuetext',s)};
  const go=(g,k)=>{goal=cl(Math.round(g),0,100);held=k??near(goal);busy=fail=false;const me=++id2,wait=o.lag&&goal!=pos;sent=!!wait;
    if(wait){draw();if(o.hold&&!o.used){o.used=1;return}setTimeout(()=>{if(me!=id2)return;sent=false;if(o.mute){goal=pos;fail=true;draw()}else run(me)},o.lag)}else run(me)};
  const settle=()=>anim(pl,[{transform:'none'},{transform:'scaleY(1.018)'},{transform:'scaleY(.992)'},{transform:'none'}],{duration:420});
  const run=me=>{if(calm.matches)pos=goal;let last=performance.now();const moved=pos!=goal;
    const f=n=>{if(me!=id2)return;const d=Math.max(0,n-last)/1000*16;last=n;pos=Math.abs(goal-pos)<=d?goal:pos+Math.sign(goal-pos)*d;if(pos==goal){if(moved)settle();if(o.done)o.done(pos)}draw();if(pos!=goal)requestAnimationFrame(f);else if(o.loop&&!o.mine)setTimeout(()=>{if(me==id2&&!o.mine)go(goal>50?25:75)},1800)};draw();if(!(calm.matches&&o.loop))requestAnimationFrame(f)};
  E.addEventListener('pointerdown',()=>o.mine=1);E.addEventListener('keydown',()=>o.mine=1);
  ks.forEach((k,i)=>k.onclick=()=>held==i&&!sent&&!fail&&pos!=goal?go(pos,i):go(LV[i],i));
  /* Pull: the grip follows the finger and rests briefly on each level. The blind is told only when you let go. */
  const pull=e=>{const r=W.getBoundingClientRect(),g=cl(Math.round(100-((e.clientY-r.top)/r.height*100-7)/.93),0,100),l=LV[near(g)];aim=Math.abs(l-g)<4?l:g;draw()};
  W.addEventListener('pointerdown',e=>{W.setPointerCapture(e.pointerId);pull(e)});
  W.addEventListener('pointermove',e=>{if(aim!=null)pull(e)});
  W.addEventListener('pointerup',()=>{if(aim!=null){const g=aim;aim=null;go(g)}});
  W.addEventListener('pointercancel',()=>{aim=null;draw()});
  W.addEventListener('keydown',e=>{const k={ArrowUp:5,ArrowRight:5,ArrowDown:-5,ArrowLeft:-5,Home:-100,End:100}[e.key];if(k){e.preventDefault();go(goal+k)}});
  draw();if(o.hold)go(25);if(o.loop)go(25);go.draw=draw;go.set=p=>{++id2;sent=fail=false;aim=null;pos=goal=p;draw()};return go}
/* Air: what a humidity means. The limits are options later; these are the usual ones for living rooms. */
const air=h=>h<30?'dry':h<60?'ok':h<70?'damp':'wet',airSay={dry:'zu trocken',ok:'gut',damp:'bald lüften',wet:'jetzt lüften'};
let airN=0;
function airTile(n,t,h,o={}){const y=100-h*.82,a=air(h),i='a'+airN++,f=`${nf(t)}<small>°</small>`,v=h+'\u202f%';return`<div class="s damp air" data-air="${a}" role="group" aria-label="${n}, ${nf(t)} Grad, ${h} Prozent, ${airSay[a]}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${i}" x1="0" y1="0" x2="0" y2="1"><stop offset=".2" stop-color="var(--wet)"/><stop offset="1" stop-color="var(--wet2)"/></linearGradient></defs><path d="M0 ${y+2}C14 ${y-4} 26 ${y+4} 42 ${y}S72 ${y-5} 84 ${y+1}S96 ${y+3} 100 ${y-1}V110H0Z" fill="url(#${i})" opacity="${h>=60?1:.6}"/></svg><b class="n">${n}</b><div class="row"><strong class="fig"${o.late?` data-v="${f}"`:''}>${o.late?'':f}</strong><span class="v"${o.late?` data-v="${v}"`:''}>${o.late?'':v}</span></div></div>`}
const came=e=>{e.setAttribute('data-came','');setTimeout(()=>e.removeAttribute('data-came'),400)};
return{cl,lp,nf,hm,IC,icon,light,mkBlind,calm,came,anim,lit,glide,nod,unfold,fold,wave,air,airSay,airTile,last:()=>last}})();
