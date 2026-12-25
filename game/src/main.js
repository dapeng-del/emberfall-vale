// Emberfall Vale — game loop, movement, quests, dialogue, input.
// Keyboard (WASD/arrows, Shift sprint, E talk, M map) and mouse
// (click to walk there, click the title button to begin).
import { W,H,walkable,npcs,landmarks,shards,QUESTS,VILLAGE } from './world.js';
import { iso,drawSky,drawWorld,drawHUD,drawMapOverlay,drawTitle } from './render.js';
import { chime,step } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let vw=0, vh=0, dpr=1;
function resize(){
  dpr = Math.min(window.devicePixelRatio||1, 2);
  vw = window.innerWidth; vh = window.innerHeight;
  canvas.width = vw*dpr; canvas.height = vh*dpr;
}
window.addEventListener('resize', resize); resize();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  mode: shot ? 'play' : 'title',
  player: { x:VILLAGE.x+0.5, y:VILLAGE.y+4.5, moving:false, face:1 },
  cam: null, questIndex:0, shardCount:0, gold:25,
  dialogue:null, toast:null, toastUntil:0, location:null, locationUntil:0,
  route:null, routeKey:'', target:null, quest:null, talkTarget:null, questGiver:null,
  mapOpen:false, walkTarget:null, time:0,
};
const DIALOGUE = {
  mira: ["Welcome to the Gilded Boar, traveller! Five ember shards fell over the vale last moon, and everyone's nerves are frayed.",
         "Wren at the shrine saw one land in the pinewood. Follow the west road — and mind you come back for supper."],
  tomas:["Sixty years I've watched this valley. The bridge, the mill, the castle — walk it all, that's the only way to know it."],
  wren: ["You came through the pinewood! The shrine glows stronger since the shards fell. Gather five and the vale will settle.",
         "Bram across the river saw one glinting by his wheat. Cross Seren Bridge, east of the village."],
  bram: ["Ha! A visitor over the bridge. Wheat's high, mill's turning, and yes — a shard fell by my fields, orange as harvest moon.",
         "Captain Sera at the castle wants a report from someone who's walked the whole vale. That'd be you, soon."],
  sera: ["So the shard-walker reaches my gate. Village, shrine, mill, bridge — you've crossed Emberfall on foot, as it should be crossed.",
         "The vale thanks you. Rest at the inn, keep the shards safe, and know this gate is always open to you."],
  pip:  ["I hid three conkers by the well and forgot where. If you find them they're yours. Probably."],
  fenn: ["Fish bite best by the dock at dawn. Saw a shard splash near Mirror Lake once — didn't dare dive for it."],
};
function currentQuest(){ return QUESTS[state.questIndex] || null; }
function refreshQuest(){
  state.quest = currentQuest();
  state.target = state.quest && state.quest.target ? state.quest.target : null;
  state.questGiver = state.quest ? state.quest.giver : null;
  state.routeKey = '';
}
refreshQuest();

function toast(msg){ state.toast=msg; state.toastUntil=state.time+3.4; }
function completeQuest(){
  const q = currentQuest(); if(!q) return;
  state.gold += 40; chime(880);
  toast(`Quest complete: ${q.title}  (+40 gold)`);
  state.questIndex++; refreshQuest();
  if (!currentQuest()) setTimeout(()=>toast('★ You have saved Emberfall Vale! Free-roam unlocked.'), 3600);
}

// BFS route over walkable tiles, recomputed when the target or tile changes
function computeRoute(){
  if (!state.target){ state.route=null; return; }
  const sx=Math.floor(state.player.x), sy=Math.floor(state.player.y);
  const tx=Math.floor(state.target.x), ty=Math.floor(state.target.y);
  const key = `${sx},${sy}->${tx},${ty}`;
  if (key===state.routeKey) return;
  state.routeKey=key;
  const prev = new Int32Array(W*H).fill(-2);
  const queue=[sy*W+sx]; prev[sy*W+sx]=-1;
  let head=0, found=false;
  while (head<queue.length){
    const cur=queue[head++], cx=cur%W, cy=(cur/W)|0;
    if (cx===tx&&cy===ty){ found=true; break; }
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=cx+dx, ny=cy+dy;
      if (nx<0||ny<0||nx>=W||ny>=H) continue;
      const ni=ny*W+nx;
      if (prev[ni]!==-2) continue;
      if (!walkable(nx+0.5,ny+0.5) && !(nx===tx&&ny===ty)) continue;
      prev[ni]=cur; queue.push(ni);
    }
  }
  if (!found){ state.route=null; return; }
  const path=[]; let cur=ty*W+tx;
  while (cur!==-1){ path.push([cur%W+0.5, ((cur/W)|0)+0.5]); cur=prev[cur]; }
  path.reverse();
  // thin the path for drawing
  state.route = path.filter((_,i)=> i%2===0 || i===path.length-1);
}

// ---- input ----------------------------------------------------------------
const keys = new Set();
window.addEventListener('keydown', e=>{
  const k=e.key.toLowerCase();
  keys.add(k);
  if (state.mode==='title' && (k==='enter'||k===' ')) startGame();
  else if (k==='m') state.mapOpen=!state.mapOpen;
  else if (k==='escape'){ state.mapOpen=false; state.dialogue=null; }
  else if (k==='e') interact();
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
});
window.addEventListener('keyup', e=> keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', ()=>{ keys.clear(); state.walkTarget=null; });
canvas.addEventListener('pointerdown', e=>{
  if (state.mode==='title'){ startGame(); return; }
  if (state.dialogue){ advanceDialogue(); return; }
  if (state.mapOpen){ state.mapOpen=false; return; }
  // screen -> world (invert iso around camera)
  const cam = camera();
  const ix = e.clientX - (vw/2 - cam.x), iy = e.clientY - (vh/2 - cam.y);
  const wx = (ix/32 + iy/16)/2, wy = (iy/16 - ix/32)/2;
  if (wx>1&&wy>1&&wx<W-1&&wy<H-1) state.walkTarget={x:wx,y:wy};
});
function startGame(){ if(state.mode==='title'){ state.mode='play'; toast('Quest: A Warm Welcome — talk to Mira at the inn'); } }

function nearestNpc(){
  let best=null, bd=2.4;
  for (const n of npcs){
    const d=Math.hypot(n.x-state.player.x, n.y-state.player.y);
    if (d<bd){ bd=d; best=n; }
  }
  return best;
}
function interact(){
  if (state.dialogue){ advanceDialogue(); return; }
  const n = nearestNpc(); if(!n) return;
  const lines = DIALOGUE[n.id] || ['Hello, traveller.'];
  state.dialogue = { npc:n, name:n.name, text:lines[0], lines, i:0 };
  chime(660);
}
function advanceDialogue(){
  const d=state.dialogue; if(!d) return;
  d.i++;
  if (d.i < d.lines.length){ d.text=d.lines[d.i]; return; }
  const npcId=d.npc.id; state.dialogue=null;
  const q=currentQuest();
  if (q && q.giver===npcId) completeQuest();
}
function camera(){
  const p=iso(state.player.x,state.player.y);
  if (!state.cam) state.cam={x:p.sx,y:p.sy};
  state.cam.x += (p.sx-state.cam.x)*0.08;
  state.cam.y += (p.sy-state.cam.y)*0.08;
  return state.cam;
}

// screenshot presets: real gameplay states for the dossier cover shots
if (shot==='1'){ state.mode='title'; state.player.x=VILLAGE.x+0.5; state.player.y=VILLAGE.y+5.5; }
if (shot==='2'){ state.player.x=VILLAGE.x-1.5; state.player.y=VILLAGE.y+2.5; state.questIndex=1; refreshQuest(); }
if (shot==='3'){ state.player.x=44.5; state.player.y=57.5; state.questIndex=2; refreshQuest(); }
if (shot==='4'){ state.player.x=52.5; state.player.y=24.5; state.questIndex=4; refreshQuest(); state.shardCount=5; }
if (shot) { const p=iso(state.player.x,state.player.y); state.cam={x:p.sx,y:p.sy}; }

// ---- loop -----------------------------------------------------------------
let last=performance.now(), stepTimer=0;
function frame(now){
  const dt=Math.min(0.05,(now-last)/1000); last=now;
  state.time += dt;
  const t=state.time, pl=state.player;
  if (state.mode==='play' && !state.mapOpen && !state.dialogue){
    let dx=0, dy=0;
    // screen-relative movement mapped onto iso axes
    if (keys.has('w')||keys.has('arrowup')){ dx-=1; dy-=1; }
    if (keys.has('s')||keys.has('arrowdown')){ dx+=1; dy+=1; }
    if (keys.has('a')||keys.has('arrowleft')){ dx-=1; dy+=1; }
    if (keys.has('d')||keys.has('arrowright')){ dx+=1; dy-=1; }
    if (dx||dy) state.walkTarget=null;
    else if (state.walkTarget){
      dx=state.walkTarget.x-pl.x; dy=state.walkTarget.y-pl.y;
      if (Math.hypot(dx,dy)<0.35){ state.walkTarget=null; dx=dy=0; }
    }
    const len=Math.hypot(dx,dy);
    pl.moving = len>0.01;
    if (pl.moving && Math.abs(dx)>0.01) pl.face = dx>0 ? 1 : -1;
    if (pl.moving){
      const speed=(keys.has('shift')?8.5:5.2)*dt/len;
      const nx=pl.x+dx*speed, ny=pl.y+dy*speed;
      if (walkable(nx,pl.y)) pl.x=nx;
      if (walkable(pl.x,ny)) pl.y=ny;
      stepTimer-=dt; if(stepTimer<=0){ step(); stepTimer=0.34; }
    }
    // wanderers
    for (const n of npcs) if (n.wander){
      n.x += Math.sin(t*0.35+n.y)*0.0035; n.y += Math.cos(t*0.28+n.x)*0.0035;
    }
    // shards
    for (const s of shards) if(!s.taken && Math.hypot(s.x-pl.x,s.y-pl.y)<0.9){
      s.taken=true; state.shardCount++; state.gold+=15; chime(1175);
      toast(`◆ Ember shard gathered (${state.shardCount}/10)  +15 gold`);
      const q=currentQuest();
      if (q && q.collect && state.shardCount>=q.collect) completeQuest();
    }
    // location banner
    for (const lm of landmarks)
      if (Math.hypot(lm.x-pl.x,lm.y-pl.y)<6 && state.location!==lm.name){
        state.location=lm.name; state.locationUntil=t+3;
      }
    const near=nearestNpc();
    state.talkTarget=near?near.id:null;
    computeRoute();
  }
  if (state.toast && t>state.toastUntil) state.toast=null;
  if (state.location && t>state.locationUntil) state.location=null;

  ctx.setTransform(dpr,0,0,dpr,0,0);
  drawSky(ctx,vw,vh,t);
  const cam=camera();
  drawWorld(ctx,{camX:cam.x,camY:cam.y,w:vw,h:vh,t},state);
  if (state.mode==='title') drawTitle(ctx,vw,vh,t);
  else {
    drawHUD(ctx,vw,vh,state);
    if (state.mapOpen) drawMapOverlay(ctx,vw,vh,state);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
