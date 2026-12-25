// Emberfall Vale — world data: terrain, landmarks, settlements, quests.
// The vale is a 96x96 tile open world: a village in the south meadows, a
// pine forest west, a river running north-south with a stone bridge, wheat
// fields east, and Emberfall Castle on the northern crag. Everything is
// generated from a fixed seed so the world is identical for every player.

export const W = 96, H = 96;
export const TILE = { GRASS:0, MEADOW:1, FOREST:2, WATER:3, SAND:4, PATH:5, FIELD:6, ROCK:7, SNOW:8, BRIDGE:9, PLAZA:10 };

function rng(seed){ let s = seed>>>0; return () => { s = (s*1664525 + 1013904223)>>>0; return s/4294967296; }; }
const rand = rng(20261224);
export const noise = [];
for (let i=0;i<W*H;i++) noise.push(rand());

export const tiles = new Uint8Array(W*H);
const at = (x,y)=> tiles[y*W+x];
const set = (x,y,t)=>{ if(x>=0&&y>=0&&x<W&&y<H) tiles[y*W+x]=t; };

// base biomes by region + noise
for (let y=0;y<H;y++) for (let x=0;x<W;x++){
  const n = noise[y*W+x];
  let t = TILE.GRASS;
  if (y < 14 + Math.sin(x*0.11)*3) t = n>0.45 ? TILE.ROCK : TILE.SNOW;          // northern crag
  else if (x < 30 && y > 22 && y < 74) t = TILE.FOREST;                          // western pinewood
  else if (x > 62 && y > 38 && y < 78) t = (x+y)%2 ? TILE.FIELD : TILE.MEADOW;   // eastern wheat fields
  else if (n > 0.82) t = TILE.MEADOW;
  set(x,y,t);
}
// the river Seren, winding north to south around x=48
export const riverX = y => 48 + Math.round(Math.sin(y*0.09)*5 + Math.sin(y*0.023)*3);
for (let y=0;y<H;y++){
  const cx = riverX(y);
  for (let dx=-2;dx<=2;dx++) set(cx+dx, y, Math.abs(dx)===2 ? TILE.SAND : TILE.WATER);
}
// lake in the south-west meadows
for (let y=70;y<86;y++) for (let x=8;x<26;x++){
  const d = ((x-17)/9)**2 + ((y-78)/7)**2;
  if (d<1) set(x,y, d>0.72 ? TILE.SAND : TILE.WATER);
}
// roads: village -> bridge -> fields, village -> castle gate, village -> forest shrine
function road(x0,y0,x1,y1){
  let x=x0, y=y0, guard=0;
  while ((x!==x1||y!==y1) && guard++<400){
    if (at(x,y)!==TILE.WATER) set(x,y,TILE.PATH);
    if (Math.abs(x1-x) > Math.abs(y1-y)) x += Math.sign(x1-x); else y += Math.sign(y1-y);
  }
  if (at(x,y)!==TILE.WATER) set(x,y,TILE.PATH);
}
export const VILLAGE = { x:38, y:66 };
export const CASTLE  = { x:52, y:16 };
export const SHRINE  = { x:16, y:40 };
export const MILL    = { x:74, y:56 };
export const BRIDGE_Y = 58;
road(VILLAGE.x, VILLAGE.y, riverX(BRIDGE_Y)-3, BRIDGE_Y);
road(riverX(BRIDGE_Y)+3, BRIDGE_Y, MILL.x, MILL.y);
road(VILLAGE.x, VILLAGE.y, 44, 44); road(44,44, CASTLE.x-4, CASTLE.y+6);
road(VILLAGE.x, VILLAGE.y, SHRINE.x+3, SHRINE.y+2);
road(VILLAGE.x, VILLAGE.y, 30, 80);
// stone bridge over the Seren
for (let dx=-3;dx<=3;dx++){ set(riverX(BRIDGE_Y)+dx, BRIDGE_Y, TILE.BRIDGE); set(riverX(BRIDGE_Y)+dx, BRIDGE_Y+1, TILE.BRIDGE); }
// village plaza
for (let y=VILLAGE.y-3;y<=VILLAGE.y+3;y++) for (let x=VILLAGE.x-4;x<=VILLAGE.x+4;x++)
  if (Math.abs(x-VILLAGE.x)+Math.abs(y-VILLAGE.y) <= 5) set(x,y,TILE.PLAZA);

// ---- placed objects -------------------------------------------------------
export const objects = [];   // {kind,x,y,...} drawn depth-sorted
const occupied = new Set();
function place(kind,x,y,extra={}){
  const k = x+','+y; if (occupied.has(k)) return;
  occupied.add(k); objects.push({kind,x,y,...extra});
}
// village houses around the plaza
const houseSpots = [[-7,-4],[-3,-6],[3,-6],[7,-4],[-8,1],[8,1],[-6,5],[0,7],[6,5],[-10,-2],[10,-2],[2,-9]];
houseSpots.forEach(([dx,dy],i)=> place('house', VILLAGE.x+dx, VILLAGE.y+dy, {seed:i, roof:['#b5523c','#8a5a33','#7a4a6e','#a03c30'][i%4]}));
place('inn', VILLAGE.x-5, VILLAGE.y-8, {name:'The Gilded Boar Inn'});
place('well', VILLAGE.x, VILLAGE.y);
place('stall', VILLAGE.x+5, VILLAGE.y+3); place('stall', VILLAGE.x-5, VILLAGE.y+3);
// castle on the crag: keep, towers, gate, banners
place('keep', CASTLE.x, CASTLE.y);
[[-6,-2],[6,-2],[-6,4],[6,4],[0,-5]].forEach(([dx,dy])=> place('tower', CASTLE.x+dx, CASTLE.y+dy));
for (let dx=-6;dx<=6;dx++) if (dx!==0) place('wall', CASTLE.x+dx, CASTLE.y+5);
place('gate', CASTLE.x, CASTLE.y+5);
place('banner', CASTLE.x-2, CASTLE.y+5); place('banner', CASTLE.x+2, CASTLE.y+5);
// shrine, mill, lighthouse-ish watchtower, ruins, standing stones
place('shrine', SHRINE.x, SHRINE.y);
place('mill', MILL.x, MILL.y);
place('watchtower', 84, 30);
place('ruin', 24, 84); place('ruin', 27, 82);
[[66,24],[69,22],[72,24],[69,27]].forEach(([x,y])=> place('stone', x, y));
place('dock', riverX(74)-3, 74); place('boat', riverX(74)-1, 74);
place('camp', 58, 82); place('campfire', 59, 83);
// trees, rocks, flowers scattered by biome
for (let y=2;y<H-2;y++) for (let x=2;x<W-2;x++){
  const t = at(x,y), n = noise[(y*W+x+37)%(W*H)];
  if (t===TILE.FOREST && n>0.32) place(n>0.85?'oak':'pine', x, y, {s:0.8+n*0.5});
  else if (t===TILE.GRASS && n>0.93) place('oak', x, y, {s:0.9+n*0.4});
  else if (t===TILE.MEADOW && n>0.9) place('flowers', x, y);
  else if ((t===TILE.ROCK||t===TILE.SNOW) && n>0.55) place('rock', x, y, {s:0.7+n});
  else if (t===TILE.SAND && n>0.8) place('reed', x, y);
}
export const solid = new Set(objects.filter(o=>['house','inn','keep','tower','wall','gate','mill','watchtower','shrine','well','tree','pine','oak','rock','stone','ruin'].includes(o.kind)).map(o=>o.x+','+o.y));
export function walkable(x,y){
  const tx=Math.floor(x), ty=Math.floor(y);
  if (tx<1||ty<1||tx>=W-1||ty>=H-1) return false;
  const t = at(tx,ty);
  if (t===TILE.WATER) return false;
  return !solid.has(tx+','+ty);
}

// ---- people & quests ------------------------------------------------------
export const npcs = [
  { id:'mira',  name:'Mira the Innkeeper', x:VILLAGE.x-4.4, y:VILLAGE.y-6.4, color:'#c94f6d', home:'village' },
  { id:'tomas', name:'Old Tomas',         x:VILLAGE.x+1.6, y:VILLAGE.y+1.4, color:'#5b7fa6', home:'village' },
  { id:'wren',  name:'Wren the Herbalist',x:SHRINE.x+1.8,  y:SHRINE.y+1.6,  color:'#4e9a51', home:'shrine' },
  { id:'bram',  name:'Bram the Miller',   x:MILL.x-1.8,    y:MILL.y+1.8,    color:'#c98a3d', home:'mill' },
  { id:'sera',  name:'Captain Sera',      x:CASTLE.x+0.6,  y:CASTLE.y+7.2,  color:'#7a4a9e', home:'castle' },
  { id:'pip',   name:'Pip',               x:VILLAGE.x+4.2,  y:VILLAGE.y-1.2,  color:'#e0b341', home:'village', wander:3 },
  { id:'fenn',  name:'Fenn the Fisher',   x:riverX(74)-3.6,y:72.6,           color:'#3d8a8a', home:'dock', wander:2 },
];
export const landmarks = [
  { name:'Emberfall Village', x:VILLAGE.x, y:VILLAGE.y },
  { name:'Emberfall Castle',  x:CASTLE.x,  y:CASTLE.y },
  { name:'Shrine of the Vale',x:SHRINE.x,  y:SHRINE.y },
  { name:'Seren Bridge',      x:riverX(BRIDGE_Y), y:BRIDGE_Y },
  { name:'Bram’s Mill',       x:MILL.x,    y:MILL.y },
  { name:'Mirror Lake',       x:17,        y:78 },
  { name:'Standing Stones',   x:69,        y:24 },
  { name:'Watchtower',        x:84,        y:30 },
];
// ember shards to collect across the vale
export const shards = [[16,44],[69,25],[84,33],[24,81],[58,79],[44,44],[74,62],[30,30],[88,66],[12,60]]
  .map(([x,y],i)=>({id:i,x:x+0.5,y:y+0.5,taken:false}));
export const QUESTS = [
  { id:'q1', title:'A Warm Welcome', giver:'mira', target:{x:VILLAGE.x-4.4,y:VILLAGE.y-6.4,label:'Talk to Mira at the inn'},
    text:'Mira at The Gilded Boar Inn keeps the vale’s news. Say hello and hear what troubles Emberfall.' },
  { id:'q2', title:'Herbs for the Shrine', giver:'wren', target:{x:SHRINE.x+1.8,y:SHRINE.y+1.6,label:'Visit Wren at the Shrine of the Vale'},
    text:'Wren tends the shrine deep in the pinewood, west past the meadows. Follow the dirt road from the village.' },
  { id:'q3', title:'Across the Seren', giver:'bram', target:{x:MILL.x-1.8,y:MILL.y+1.8,label:'Cross Seren Bridge to Bram’s Mill'},
    text:'Cross the stone bridge east and find Bram the Miller among the wheat fields. Mind the river — it is too deep to ford.' },
  { id:'q4', title:'The Ember Shards', giver:null, target:null, collect:5,
    text:'Five ember shards fell across the vale. They glint orange on the map. Gather 5 wherever your road takes you.' },
  { id:'q5', title:'Audience at the Castle', giver:'sera', target:{x:CASTLE.x+0.6,y:CASTLE.y+7.2,label:'Climb to Emberfall Castle and meet Captain Sera'},
    text:'Captain Sera holds the castle gate on the northern crag. The road north from the village climbs through the pines.' },
];
