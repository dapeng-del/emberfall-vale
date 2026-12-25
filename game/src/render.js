// Isometric renderer for Emberfall Vale: terrain diamonds, depth-sorted
// buildings/trees/people, sky gradient with distant peaks, HUD, minimap,
// quest tracker, route line, title screen and the full map overlay.
import { W,H,TILE,tiles,noise,objects,npcs,landmarks,shards,VILLAGE,CASTLE } from './world.js';

export const TW = 64, TH = 32;               // tile diamond size
export const iso = (x,y)=>({ sx:(x-y)*TW/2, sy:(x+y)*TH/2 });

const TILE_COLORS = {
  [TILE.GRASS]:['#69a84f','#5f9c46'], [TILE.MEADOW]:['#7fbc57','#74ad4e'],
  [TILE.FOREST]:['#4c7d3e','#437136'], [TILE.WATER]:['#3d7ea6','#35708f'],
  [TILE.SAND]:['#d9c184','#cdb276'], [TILE.PATH]:['#b99a68','#ab8c5c'],
  [TILE.FIELD]:['#d8b84e','#c9a93f'], [TILE.ROCK]:['#8d8d96','#7c7c86'],
  [TILE.SNOW]:['#eef2f5','#dde6ec'], [TILE.BRIDGE]:['#9a938a','#8a8378'],
  [TILE.PLAZA]:['#c2b49a','#b3a389'],
};

export function drawSky(ctx,w,h,t){
  const g = ctx.createLinearGradient(0,0,0,h*0.55);
  g.addColorStop(0,'#7ec3e8'); g.addColorStop(0.6,'#bfe3f2'); g.addColorStop(1,'#e8f3e2');
  ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
  // sun + drifting clouds
  ctx.fillStyle='rgba(255,244,190,0.95)';
  ctx.beginPath(); ctx.arc(w*0.86,h*0.12,34,0,7); ctx.fill();
  ctx.fillStyle='rgba(255,255,255,0.85)';
  for (let i=0;i<7;i++){
    const cx = ((i*263 + t*6) % (w+240)) - 120, cy = 30 + (i%3)*36;
    ctx.beginPath(); ctx.ellipse(cx,cy,52,15,0,0,7); ctx.ellipse(cx+34,cy+4,38,12,0,0,7); ctx.fill();
  }
  // distant peaks
  ctx.fillStyle='#8fa8bf';
  ctx.beginPath(); ctx.moveTo(0,h*0.34);
  for (let x=0;x<=w;x+=w/14) ctx.lineTo(x, h*0.34 - (Math.sin(x*0.011+2)*0.5+0.5)*h*0.16);
  ctx.lineTo(w,h*0.4); ctx.lineTo(0,h*0.4); ctx.closePath(); ctx.fill();
  ctx.fillStyle='rgba(255,255,255,0.8)';
  for (let i=0;i<8;i++){ const x=w*(0.06+i*0.125), y=h*0.34-(Math.sin(x*0.011+2)*0.5+0.5)*h*0.16;
    ctx.beginPath(); ctx.moveTo(x-16,y+18); ctx.lineTo(x,y); ctx.lineTo(x+16,y+18); ctx.lineTo(x+5,y+12); ctx.lineTo(x,y+17); ctx.lineTo(x-6,y+12); ctx.closePath(); ctx.fill(); }
}

function diamond(ctx,cx,cy,color){
  ctx.fillStyle=color; ctx.beginPath();
  ctx.moveTo(cx,cy-TH/2); ctx.lineTo(cx+TW/2,cy); ctx.lineTo(cx,cy+TH/2); ctx.lineTo(cx-TW/2,cy);
  ctx.closePath(); ctx.fill();
}

export function drawWorld(ctx,view,state){
  const {camX,camY,w,h,t} = view;
  const ox = w/2 - camX, oy = h/2 - camY;
  const P = (x,y)=>{ const p=iso(x,y); return {x:p.sx+ox, y:p.sy+oy}; };
  // visible tile range
  const corners = [[0,0],[w,0],[0,h],[w,h]].map(([sx,sy])=>{
    const ix = sx-ox, iy = sy-oy;
    return { x:(ix/(TW/2)+iy/(TH/2))/2, y:(iy/(TH/2)-ix/(TW/2))/2 };
  });
  const minX=Math.max(0,Math.floor(Math.min(...corners.map(c=>c.x)))-2), maxX=Math.min(W-1,Math.ceil(Math.max(...corners.map(c=>c.x)))+2);
  const minY=Math.max(0,Math.floor(Math.min(...corners.map(c=>c.y)))-2), maxY=Math.min(H-1,Math.ceil(Math.max(...corners.map(c=>c.y)))+2);
  for (let y=minY;y<=maxY;y++) for (let x=minX;x<=maxX;x++){
    const tile = tiles[y*W+x], p = P(x+0.5,y+0.5);
    let color = TILE_COLORS[tile][noise[y*W+x]>0.5?0:1];
    if (tile===TILE.WATER && Math.sin(t*2+x*1.3+y)>0.6) color='#4d90b8';
    diamond(ctx,p.x,p.y,color);
    if (tile===TILE.FIELD){ ctx.strokeStyle='rgba(150,115,30,0.5)'; ctx.beginPath();
      ctx.moveTo(p.x-14,p.y-4); ctx.lineTo(p.x+14,p.y+4); ctx.moveTo(p.x-14,p.y+3); ctx.lineTo(p.x+14,p.y+11); ctx.stroke(); }
    if (tile===TILE.BRIDGE){ ctx.strokeStyle='rgba(90,84,74,0.6)'; ctx.strokeRect(p.x-16,p.y-6,32,12); }
  }
  // route line to quest target
  if (state.route && state.route.length>1){
    ctx.save(); ctx.strokeStyle='rgba(255,214,90,0.95)'; ctx.lineWidth=4; ctx.setLineDash([2,12]); ctx.lineCap='round';
    ctx.beginPath();
    state.route.forEach(([x,y],i)=>{ const p=P(x,y); i?ctx.lineTo(p.x,p.y-4):ctx.moveTo(p.x,p.y-4); });
    ctx.stroke(); ctx.restore();
  }
  // depth-sorted drawables
  const drawables = [];
  for (const o of objects) if (o.x>=minX-3&&o.x<=maxX+3&&o.y>=minY-3&&o.y<=maxY+3) drawables.push({d:o.x+o.y, fn:()=>drawObject(ctx,P(o.x+0.5,o.y+0.5),o,t)});
  for (const s of shards) if (!s.taken) drawables.push({d:s.x+s.y, fn:()=>drawShard(ctx,P(s.x,s.y),t)});
  for (const n of npcs) drawables.push({d:n.x+n.y, fn:()=>drawPerson(ctx,P(n.x,n.y),n.color,n.name,t,n.id===state.talkTarget, state.questGiver===n.id)});
  const pl = state.player;
  drawables.push({d:pl.x+pl.y, fn:()=>drawPerson(ctx,P(pl.x,pl.y),'#d64541','You',t,false,false,pl)});
  drawables.sort((a,b)=>a.d-b.d).forEach(d=>d.fn());
  // quest target beacon
  if (state.target){
    const p=P(state.target.x,state.target.y), bob=Math.sin(t*3)*5;
    ctx.fillStyle='rgba(255,205,60,0.25)'; ctx.beginPath(); ctx.ellipse(p.x,p.y,26,12,0,0,7); ctx.fill();
    ctx.fillStyle='#ffcd3c'; ctx.strokeStyle='#8a6408'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(p.x,p.y-64+bob); ctx.lineTo(p.x+11,p.y-46+bob); ctx.lineTo(p.x,p.y-30+bob); ctx.lineTo(p.x-11,p.y-46+bob); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle='#5c4300'; ctx.font='bold 17px Georgia'; ctx.textAlign='center'; ctx.fillText('!',p.x,p.y-42+bob);
  }
  // landmark labels
  ctx.font='600 13px Georgia'; ctx.textAlign='center';
  for (const lm of landmarks){
    const p=P(lm.x+0.5,lm.y+0.5);
    if (p.x<-80||p.x>w+80||p.y<-40||p.y>h+40) continue;
    ctx.fillStyle='rgba(20,35,25,0.55)';
    const tw=ctx.measureText(lm.name).width;
    roundRect(ctx,p.x-tw/2-7,p.y-96,tw+14,20,9); ctx.fill();
    ctx.fillStyle='#fff7dd'; ctx.fillText(lm.name,p.x,p.y-82);
  }
}

function drawShard(ctx,p,t){
  const bob=Math.sin(t*2.6+p.x)*4;
  ctx.fillStyle='rgba(255,140,40,0.3)'; ctx.beginPath(); ctx.ellipse(p.x,p.y,15,7,0,0,7); ctx.fill();
  ctx.fillStyle='#ff8c28'; ctx.strokeStyle='#a34d00'; ctx.lineWidth=1.5;
  ctx.beginPath(); ctx.moveTo(p.x,p.y-26+bob); ctx.lineTo(p.x+8,p.y-12+bob); ctx.lineTo(p.x,p.y-2+bob); ctx.lineTo(p.x-8,p.y-12+bob); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#ffd9a0'; ctx.beginPath(); ctx.moveTo(p.x,p.y-26+bob); ctx.lineTo(p.x+4,p.y-13+bob); ctx.lineTo(p.x,p.y-8+bob); ctx.closePath(); ctx.fill();
}

function drawPerson(ctx,p,color,name,t,highlight,questMark,player){
  const walk = player && player.moving ? Math.sin(t*11)*3 : 0;
  const bob = player && player.moving ? Math.abs(Math.sin(t*11))*2.5 : Math.sin(t*2+p.x)*0.8;
  ctx.fillStyle='rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(p.x,p.y,11,5,0,0,7); ctx.fill();
  if (highlight){ ctx.strokeStyle='#ffcd3c'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.ellipse(p.x,p.y,16,8,0,0,7); ctx.stroke(); }
  // legs, tunic, head, hat/hood
  ctx.strokeStyle='#4a3826'; ctx.lineWidth=4.5; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(p.x,p.y-13-bob); ctx.lineTo(p.x-4+walk,p.y-1); ctx.moveTo(p.x,p.y-13-bob); ctx.lineTo(p.x+4-walk,p.y-1); ctx.stroke();
  ctx.fillStyle=color;
  ctx.beginPath(); ctx.moveTo(p.x-8,p.y-12-bob); ctx.lineTo(p.x-6,p.y-27-bob); ctx.lineTo(p.x+6,p.y-27-bob); ctx.lineTo(p.x+8,p.y-12-bob); ctx.closePath(); ctx.fill();
  ctx.strokeStyle=color; ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(p.x-6,p.y-25-bob); ctx.lineTo(p.x-10,p.y-15-bob-walk*0.6);
  ctx.moveTo(p.x+6,p.y-25-bob); ctx.lineTo(p.x+10,p.y-15-bob+walk*0.6); ctx.stroke();
  ctx.fillStyle='#f2c79b'; ctx.beginPath(); ctx.arc(p.x,p.y-33-bob,6.5,0,7); ctx.fill();
  ctx.fillStyle= player? '#7a3b2e' : color;
  ctx.beginPath(); ctx.arc(p.x,p.y-35-bob,7,Math.PI,0); ctx.fill();
  ctx.fillRect(p.x-8.5,p.y-36-bob,17,3);
  if (player){ // sword on back + shield
    ctx.strokeStyle='#cfd8e3'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(p.x+5,p.y-34-bob); ctx.lineTo(p.x+13,p.y-46-bob); ctx.stroke();
  }
  ctx.font='600 11.5px Georgia'; ctx.textAlign='center';
  const tw=ctx.measureText(name).width;
  ctx.fillStyle='rgba(15,25,18,0.6)'; roundRect(ctx,p.x-tw/2-5,p.y-58-bob,tw+10,16,7); ctx.fill();
  ctx.fillStyle= player? '#ffe9a8':'#ffffff'; ctx.fillText(name,p.x,p.y-46-bob);
  if (questMark){ ctx.fillStyle='#ffcd3c'; ctx.font='bold 20px Georgia'; ctx.fillText('!',p.x,p.y-62-bob+Math.sin(t*3)*2); }
}

function drawObject(ctx,p,o,t){
  const s = o.s||1;
  ctx.fillStyle='rgba(0,0,0,0.18)';
  if (!['flowers','reed','banner'].includes(o.kind)){ ctx.beginPath(); ctx.ellipse(p.x,p.y,20*s,8*s,0,0,7); ctx.fill(); }
  switch(o.kind){
    case 'pine': {
      ctx.fillStyle='#6b4a2f'; ctx.fillRect(p.x-3*s,p.y-14*s,6*s,14*s);
      for (let i=0;i<3;i++){ const wdt=(30-i*7)*s, top=p.y-(26+i*17)*s;
        ctx.fillStyle=['#2e5d33','#35703c','#3f8447'][i];
        ctx.beginPath(); ctx.moveTo(p.x-wdt/2,top+22*s); ctx.lineTo(p.x,top); ctx.lineTo(p.x+wdt/2,top+22*s); ctx.closePath(); ctx.fill(); }
      break; }
    case 'oak': {
      ctx.fillStyle='#6b4a2f'; ctx.fillRect(p.x-4*s,p.y-20*s,8*s,20*s);
      ctx.fillStyle='#4e8a3d';
      [[0,-42,21],[-15,-32,15],[15,-32,15],[0,-28,17]].forEach(([dx,dy,r])=>{ ctx.beginPath(); ctx.arc(p.x+dx*s,p.y+dy*s,r*s,0,7); ctx.fill(); });
      ctx.fillStyle='rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.arc(p.x-6*s,p.y-46*s,11*s,0,7); ctx.fill();
      break; }
    case 'flowers': {
      ['#e86a92','#f5d13d','#ffffff','#b388e8'].forEach((c,i)=>{ ctx.fillStyle=c;
        ctx.beginPath(); ctx.arc(p.x-12+i*8,p.y-3+(i%2)*5,3,0,7); ctx.fill(); });
      break; }
    case 'reed': ctx.strokeStyle='#5d8a4a'; ctx.lineWidth=2.5;
      for(let i=-1;i<=1;i++){ ctx.beginPath(); ctx.moveTo(p.x+i*7,p.y); ctx.lineTo(p.x+i*7+Math.sin(t*2+i)*2,p.y-20); ctx.stroke(); } break;
    case 'rock': ctx.fillStyle='#8d8d96';
      ctx.beginPath(); ctx.moveTo(p.x-16*s,p.y); ctx.lineTo(p.x-8*s,p.y-16*s); ctx.lineTo(p.x+5*s,p.y-21*s); ctx.lineTo(p.x+16*s,p.y-6*s); ctx.lineTo(p.x+13*s,p.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#a7a7b0'; ctx.beginPath(); ctx.moveTo(p.x-8*s,p.y-16*s); ctx.lineTo(p.x+5*s,p.y-21*s); ctx.lineTo(p.x+8*s,p.y-8*s); ctx.lineTo(p.x-3*s,p.y-6*s); ctx.closePath(); ctx.fill(); break;
    case 'house': case 'inn': {
      const big = o.kind==='inn', bw=big?74:54, bh=big?46:34, rh=big?34:26;
      ctx.fillStyle='#e8dcc0'; ctx.fillRect(p.x-bw/2,p.y-bh,bw,bh);
      ctx.fillStyle='#d8c8a6'; ctx.fillRect(p.x,p.y-bh,bw/2,bh);
      ctx.strokeStyle='rgba(120,90,55,0.7)'; ctx.lineWidth=3;
      ctx.strokeRect(p.x-bw/2,p.y-bh,bw,bh);
      ctx.beginPath(); ctx.moveTo(p.x-bw/2,p.y-bh/2); ctx.lineTo(p.x+bw/2,p.y-bh/2); ctx.stroke();
      ctx.fillStyle= big? '#8a3b2e' : (o.roof||'#b5523c');
      ctx.beginPath(); ctx.moveTo(p.x-bw/2-8,p.y-bh); ctx.lineTo(p.x,p.y-bh-rh); ctx.lineTo(p.x+bw/2+8,p.y-bh); ctx.closePath(); ctx.fill();
      ctx.fillStyle='rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.moveTo(p.x,p.y-bh-rh); ctx.lineTo(p.x+bw/2+8,p.y-bh); ctx.lineTo(p.x,p.y-bh); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#5d4028'; ctx.fillRect(p.x-7,p.y-22,14,22);
      ctx.fillStyle='#ffd97a'; ctx.fillRect(p.x-bw/2+8,p.y-bh+10,11,11); ctx.fillRect(p.x+bw/2-19,p.y-bh+10,11,11);
      ctx.strokeStyle='#5d4028'; ctx.lineWidth=2; ctx.strokeRect(p.x-bw/2+8,p.y-bh+10,11,11); ctx.strokeRect(p.x+bw/2-19,p.y-bh+10,11,11);
      if (big){ ctx.fillStyle='#fff3d6'; ctx.font='bold 12px Georgia'; ctx.textAlign='center';
        const tw=ctx.measureText('THE GILDED BOAR').width;
        ctx.fillStyle='rgba(70,45,20,0.9)'; roundRect(ctx,p.x-tw/2-8,p.y-bh-rh-24,tw+16,19,5); ctx.fill();
        ctx.fillStyle='#ffd97a'; ctx.fillText('THE GILDED BOAR',p.x,p.y-bh-rh-10); }
      break; }
    case 'well': ctx.fillStyle='#9a938a'; ctx.beginPath(); ctx.ellipse(p.x,p.y-6,17,9,0,0,7); ctx.fill();
      ctx.fillStyle='#3d6e8a'; ctx.beginPath(); ctx.ellipse(p.x,p.y-8,12,6,0,0,7); ctx.fill();
      ctx.strokeStyle='#6b4a2f'; ctx.lineWidth=4; ctx.beginPath(); ctx.moveTo(p.x-15,p.y-6); ctx.lineTo(p.x-15,p.y-34); ctx.moveTo(p.x+15,p.y-6); ctx.lineTo(p.x+15,p.y-34); ctx.stroke();
      ctx.fillStyle='#b5523c'; ctx.beginPath(); ctx.moveTo(p.x-20,p.y-32); ctx.lineTo(p.x,p.y-46); ctx.lineTo(p.x+20,p.y-32); ctx.closePath(); ctx.fill(); break;
    case 'stall': ctx.fillStyle='#8a6238'; ctx.fillRect(p.x-20,p.y-16,40,16);
      ['#d64541','#f2ead8'].forEach((c,i)=>{ ctx.fillStyle=c; ctx.beginPath();
        ctx.moveTo(p.x-24+i*24,p.y-30); ctx.lineTo(p.x-12+i*24,p.y-42); ctx.lineTo(p.x+i*24,p.y-30); ctx.closePath(); ctx.fill(); });
      ctx.fillStyle='#e8913a'; for(let i=0;i<4;i++){ ctx.beginPath(); ctx.arc(p.x-13+i*9,p.y-19,4.5,0,7); ctx.fill(); } break;
    case 'keep': case 'tower': case 'watchtower': {
      const keep=o.kind==='keep', bw=keep?92:44, bh=keep?104:84;
      ctx.fillStyle='#b9bcc4'; ctx.fillRect(p.x-bw/2,p.y-bh,bw,bh);
      ctx.fillStyle='#a2a6b0'; ctx.fillRect(p.x,p.y-bh,bw/2,bh);
      ctx.strokeStyle='rgba(90,95,105,0.55)'; ctx.lineWidth=2;
      for(let yy=p.y-bh+16;yy<p.y-8;yy+=16){ ctx.beginPath(); ctx.moveTo(p.x-bw/2,yy); ctx.lineTo(p.x+bw/2,yy); ctx.stroke(); }
      ctx.fillStyle='#8f939e';
      for(let xx=p.x-bw/2;xx<p.x+bw/2-8;xx+=15) ctx.fillRect(xx,p.y-bh-11,10,12);
      ctx.fillRect(p.x-bw/2-4,p.y-bh-3,bw+8,7);
      ctx.fillStyle= keep? '#5d4a8a':'#46586e';
      ctx.beginPath(); ctx.moveTo(p.x-bw/2-7,p.y-bh-2); ctx.lineTo(p.x,p.y-bh-(keep?58:44)); ctx.lineTo(p.x+bw/2+7,p.y-bh-2); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#ffd97a';
      const wins = keep? [[-26,-78],[0,-88],[26,-78],[-18,-48],[18,-48]] : [[0,-58],[0,-34]];
      wins.forEach(([dx,dy])=> ctx.fillRect(p.x+dx-4,p.y+dy,8,13));
      if (keep){ ctx.fillStyle='#3a2f22'; ctx.beginPath(); ctx.arc(p.x,p.y-16,15,Math.PI,0); ctx.fill(); ctx.fillRect(p.x-15,p.y-16,30,16);
        flag(ctx,p.x,p.y-bh-58,t,'#d64541'); }
      else flag(ctx,p.x,p.y-bh-44,t,'#3d7ea6');
      break; }
    case 'wall': ctx.fillStyle='#aeb2ba'; ctx.fillRect(p.x-24,p.y-38,48,38);
      ctx.fillStyle='#969aa4'; for(let xx=p.x-24;xx<p.x+16;xx+=13) ctx.fillRect(xx,p.y-47,9,10); break;
    case 'gate': ctx.fillStyle='#aeb2ba'; ctx.fillRect(p.x-26,p.y-52,52,52);
      ctx.fillStyle='#3a2f22'; ctx.beginPath(); ctx.arc(p.x,p.y-20,16,Math.PI,0); ctx.fill(); ctx.fillRect(p.x-16,p.y-20,32,20);
      ctx.fillStyle='#969aa4'; for(let xx=p.x-26;xx<p.x+18;xx+=13) ctx.fillRect(xx,p.y-61,9,10); break;
    case 'banner': ctx.strokeStyle='#5d4028'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(p.x,p.y-8); ctx.lineTo(p.x,p.y-58); ctx.stroke();
      ctx.fillStyle='#d64541'; ctx.beginPath(); ctx.moveTo(p.x,p.y-58); ctx.lineTo(p.x+20+Math.sin(t*4+p.x)*2,p.y-51); ctx.lineTo(p.x,p.y-40); ctx.closePath(); ctx.fill(); break;
    case 'shrine': ctx.fillStyle='#cfc8b8';
      [-20,20].forEach(dx=>{ ctx.fillRect(p.x+dx-6,p.y-52,12,52); ctx.fillRect(p.x+dx-9,p.y-58,18,8); });
      ctx.fillRect(p.x-32,p.y-66,64,10);
      ctx.fillStyle='#7fbc57'; ctx.beginPath(); ctx.ellipse(p.x,p.y-2,34,11,0,0,7); ctx.fill();
      ctx.fillStyle='#a8e6ff'; const gl=0.6+Math.sin(t*3)*0.3;
      ctx.globalAlpha=gl; ctx.beginPath(); ctx.arc(p.x,p.y-30,10,0,7); ctx.fill(); ctx.globalAlpha=1;
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(p.x,p.y-30,4.5,0,7); ctx.fill(); break;
    case 'mill': ctx.fillStyle='#e3d3ae'; ctx.fillRect(p.x-26,p.y-66,52,66);
      ctx.fillStyle='#8a5a33'; ctx.beginPath(); ctx.moveTo(p.x-33,p.y-64); ctx.lineTo(p.x,p.y-92); ctx.lineTo(p.x+33,p.y-64); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#5d4028'; ctx.fillRect(p.x-8,p.y-26,16,26);
      ctx.save(); ctx.translate(p.x,p.y-74); ctx.rotate(t*0.55);
      ctx.fillStyle='rgba(245,240,225,0.95)';
      for(let i=0;i<4;i++){ ctx.rotate(Math.PI/2); ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(7,-52); ctx.lineTo(17,-52); ctx.lineTo(9,0); ctx.closePath(); ctx.fill(); }
      ctx.restore(); ctx.fillStyle='#5d4028'; ctx.beginPath(); ctx.arc(p.x,p.y-74,5,0,7); ctx.fill(); break;
    case 'ruin': ctx.fillStyle='#b5aea0'; ctx.fillRect(p.x-18,p.y-34,13,34); ctx.fillRect(p.x+7,p.y-22,13,22);
      ctx.fillStyle='#9d9688'; ctx.fillRect(p.x-20,p.y-40,17,8); break;
    case 'stone': ctx.fillStyle='#8d929c';
      ctx.beginPath(); ctx.moveTo(p.x-9,p.y); ctx.lineTo(p.x-6,p.y-38); ctx.lineTo(p.x+5,p.y-44); ctx.lineTo(p.x+10,p.y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle='rgba(120,220,255,0.8)'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(p.x-2,p.y-32); ctx.lineTo(p.x+2,p.y-20); ctx.lineTo(p.x-2,p.y-10); ctx.stroke(); break;
    case 'dock': ctx.fillStyle='#8a6238'; ctx.fillRect(p.x-6,p.y-8,44,12);
      ctx.strokeStyle='#6b4a2f'; for(let i=0;i<5;i++){ ctx.beginPath(); ctx.moveTo(p.x+i*10,p.y-8); ctx.lineTo(p.x+i*10,p.y+4); ctx.stroke(); } break;
    case 'boat': ctx.fillStyle='#7a4a2e'; ctx.beginPath();
      ctx.moveTo(p.x-24,p.y-6+Math.sin(t*2)*1.5); ctx.lineTo(p.x+24,p.y-6+Math.sin(t*2)*1.5); ctx.lineTo(p.x+14,p.y+5); ctx.lineTo(p.x-14,p.y+5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle='#5d4028'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(p.x,p.y-6); ctx.lineTo(p.x,p.y-40); ctx.stroke();
      ctx.fillStyle='#f2ead8'; ctx.beginPath(); ctx.moveTo(p.x,p.y-40); ctx.lineTo(p.x+18,p.y-10); ctx.lineTo(p.x,p.y-10); ctx.closePath(); ctx.fill(); break;
    case 'camp': ctx.fillStyle='#c9b18a'; ctx.beginPath();
      ctx.moveTo(p.x-26,p.y); ctx.lineTo(p.x,p.y-36); ctx.lineTo(p.x+26,p.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#8a6f45'; ctx.beginPath(); ctx.moveTo(p.x-8,p.y); ctx.lineTo(p.x,p.y-20); ctx.lineTo(p.x+8,p.y); ctx.closePath(); ctx.fill(); break;
    case 'campfire': ctx.fillStyle='#5d4028'; ctx.fillRect(p.x-12,p.y-4,24,5);
      const fl=1+Math.sin(t*9)*0.18;
      ctx.fillStyle='#ff8c28'; ctx.beginPath(); ctx.moveTo(p.x-8,p.y-3); ctx.quadraticCurveTo(p.x,p.y-30*fl,p.x+8,p.y-3); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#ffd13d'; ctx.beginPath(); ctx.moveTo(p.x-4,p.y-3); ctx.quadraticCurveTo(p.x,p.y-18*fl,p.x+4,p.y-3); ctx.closePath(); ctx.fill(); break;
  }
}
function flag(ctx,x,y,t,color){
  ctx.strokeStyle='#4a3826'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y-26); ctx.stroke();
  ctx.fillStyle=color; ctx.beginPath(); ctx.moveTo(x,y-26);
  ctx.quadraticCurveTo(x+13,y-23+Math.sin(t*5)*2,x+26,y-19); ctx.quadraticCurveTo(x+13,y-16,x,y-13); ctx.closePath(); ctx.fill();
}
export function roundRect(ctx,x,y,w,h,r){
  ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
}

// ---- HUD ------------------------------------------------------------------
export function drawHUD(ctx,w,h,state){
  const q = state.quest;
  // quest tracker, top-left
  ctx.fillStyle='rgba(24,32,26,0.82)'; roundRect(ctx,16,16,330,q?118:64,12); ctx.fill();
  ctx.strokeStyle='rgba(255,217,122,0.65)'; ctx.lineWidth=1.5; roundRect(ctx,16,16,330,q?118:64,12); ctx.stroke();
  ctx.textAlign='left'; ctx.fillStyle='#ffd97a'; ctx.font='bold 15px Georgia';
  ctx.fillText('⚔  '+(q? q.title : 'The Vale is at peace'),32,42);
  ctx.fillStyle='#f2ead8'; ctx.font='13.5px Georgia';
  if (q){
    wrap(ctx,q.text,32,64,300,17,2);
    ctx.fillStyle='#ffe9a8'; ctx.font='bold 13.5px Georgia';
    ctx.fillText('➤ '+(q.collect? `Ember shards: ${state.shardCount} / ${q.collect}` : q.target.label),32,122);
  } else ctx.fillText('Every quest complete. Free-roam the vale!',32,64);
  // shards + gold, top center
  ctx.fillStyle='rgba(24,32,26,0.82)'; roundRect(ctx,w/2-105,16,210,38,19); ctx.fill();
  ctx.strokeStyle='rgba(255,217,122,0.65)'; roundRect(ctx,w/2-105,16,210,38,19); ctx.stroke();
  ctx.fillStyle='#ffb35c'; ctx.font='bold 16px Georgia'; ctx.textAlign='center';
  ctx.fillText(`◆ ${state.shardCount} shards    ● ${state.gold} gold`,w/2,41);
  // controls, bottom-left
  ctx.fillStyle='rgba(24,32,26,0.72)'; roundRect(ctx,16,h-52,430,38,10); ctx.fill();
  ctx.fillStyle='#e8e2d0'; ctx.font='13px Georgia'; ctx.textAlign='left';
  ctx.fillText('WASD / arrows move · Shift sprint · E talk · M map · click to walk',30,h-28);
  // location banner
  if (state.location){
    ctx.font='bold 21px Georgia'; const tw=ctx.measureText(state.location).width;
    ctx.fillStyle='rgba(24,32,26,0.78)'; roundRect(ctx,w/2-tw/2-18,66,tw+36,36,18); ctx.fill();
    ctx.fillStyle='#fff3d6'; ctx.textAlign='center'; ctx.fillText(state.location,w/2,90);
  }
  drawMinimap(ctx,w-196,16,180,180,state);
  // dialogue box
  if (state.dialogue){
    const bw=Math.min(760,w-80), bx=w/2-bw/2, by=h-168;
    ctx.fillStyle='rgba(28,24,18,0.93)'; roundRect(ctx,bx,by,bw,118,14); ctx.fill();
    ctx.strokeStyle='#c9a227'; ctx.lineWidth=2; roundRect(ctx,bx,by,bw,118,14); ctx.stroke();
    ctx.fillStyle='#ffd97a'; ctx.font='bold 17px Georgia'; ctx.textAlign='left';
    ctx.fillText(state.dialogue.name,bx+24,by+34);
    ctx.fillStyle='#f7f1de'; ctx.font='16px Georgia';
    wrap(ctx,state.dialogue.text,bx+24,by+62,bw-48,22,2);
    ctx.fillStyle='#b8ab8a'; ctx.font='italic 13px Georgia'; ctx.textAlign='right';
    ctx.fillText('E / click to continue',bx+bw-20,by+102);
  }
  if (state.toast){
    ctx.font='bold 17px Georgia'; const tw=ctx.measureText(state.toast).width;
    ctx.fillStyle='rgba(58,42,10,0.92)'; roundRect(ctx,w/2-tw/2-20,h-232,tw+40,42,12); ctx.fill();
    ctx.strokeStyle='#ffcd3c'; roundRect(ctx,w/2-tw/2-20,h-232,tw+40,42,12); ctx.stroke();
    ctx.fillStyle='#ffe9a8'; ctx.textAlign='center'; ctx.fillText(state.toast,w/2,h-205);
  }
}
function wrap(ctx,text,x,y,maxW,lh,maxLines){
  const words=text.split(' '); let line='', lines=0;
  for (const word of words){
    if (ctx.measureText(line+word).width>maxW && line){ ctx.fillText(line,x,y); y+=lh; line=''; if(++lines>=maxLines) return; }
    line+=word+' ';
  }
  if (line && lines<maxLines) ctx.fillText(line,x,y);
}
const MINI = { [TILE.GRASS]:'#69a84f',[TILE.MEADOW]:'#7fbc57',[TILE.FOREST]:'#3c6b34',[TILE.WATER]:'#3d7ea6',
  [TILE.SAND]:'#d9c184',[TILE.PATH]:'#c9ab74',[TILE.FIELD]:'#d8b84e',[TILE.ROCK]:'#8d8d96',[TILE.SNOW]:'#eef2f5',
  [TILE.BRIDGE]:'#9a938a',[TILE.PLAZA]:'#c2b49a' };
export function drawMinimap(ctx,x,y,size,hh,state,big=false){
  ctx.fillStyle='rgba(24,32,26,0.85)'; roundRect(ctx,x-6,y-6,size+12,hh+12,14); ctx.fill();
  ctx.strokeStyle='rgba(255,217,122,0.7)'; ctx.lineWidth=2; roundRect(ctx,x-6,y-6,size+12,hh+12,14); ctx.stroke();
  const sc=size/W;
  for (let ty=0;ty<H;ty++) for (let tx=0;tx<W;tx++){
    ctx.fillStyle=MINI[tiles[ty*W+tx]];
    ctx.fillRect(x+tx*sc,y+ty*(hh/H),Math.ceil(sc),Math.ceil(hh/H));
  }
  // route on map
  if (state.route && state.route.length>1){
    ctx.strokeStyle='#ffcd3c'; ctx.lineWidth=big?3:2; ctx.setLineDash([4,4]); ctx.beginPath();
    state.route.forEach(([rx,ry],i)=> i?ctx.lineTo(x+rx*sc,y+ry*(hh/H)):ctx.moveTo(x+rx*sc,y+ry*(hh/H)));
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (const lm of landmarks){
    ctx.fillStyle='#fff3d6'; ctx.beginPath(); ctx.arc(x+lm.x*sc,y+lm.y*(hh/H),big?4:2.6,0,7); ctx.fill();
    if (big){ ctx.font='600 14px Georgia'; ctx.textAlign='left'; ctx.fillStyle='#fff';
      ctx.shadowColor='rgba(0,0,0,0.8)'; ctx.shadowBlur=4;
      ctx.fillText(lm.name,x+lm.x*sc+8,y+lm.y*(hh/H)+5); ctx.shadowBlur=0; }
  }
  for (const s of shards) if(!s.taken){ ctx.fillStyle='#ff8c28'; ctx.beginPath(); ctx.arc(x+s.x*sc,y+s.y*(hh/H),big?4.5:3,0,7); ctx.fill(); }
  if (state.target){ ctx.fillStyle='#ffcd3c'; ctx.strokeStyle='#8a6408';
    ctx.beginPath(); ctx.arc(x+state.target.x*sc,y+state.target.y*(hh/H),big?8:5.5,0,7); ctx.fill(); ctx.stroke();
    ctx.fillStyle='#5c4300'; ctx.font=`bold ${big?12:10}px Georgia`; ctx.textAlign='center';
    ctx.fillText('!',x+state.target.x*sc,y+state.target.y*(hh/H)+4); }
  const px=x+state.player.x*sc, py=y+state.player.y*(hh/H);
  ctx.fillStyle='#d64541'; ctx.strokeStyle='#fff'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.arc(px,py,big?7:5,0,7); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#ffd97a'; ctx.font='bold 13px Georgia'; ctx.textAlign='center';
  ctx.fillText('N',x+size/2,y+14);
}
export function drawMapOverlay(ctx,w,h,state){
  ctx.fillStyle='rgba(10,16,14,0.78)'; ctx.fillRect(0,0,w,h);
  const size=Math.min(w,h)-140;
  ctx.fillStyle='#fff3d6'; ctx.font='bold 30px Georgia'; ctx.textAlign='center';
  ctx.fillText('Map of Emberfall Vale',w/2,52);
  drawMinimap(ctx,w/2-size/2,74,size,size,state,true);
  ctx.fillStyle='#e8e2d0'; ctx.font='15px Georgia';
  ctx.fillText('◆ ember shard    ! quest    ● you    — — route        M / Esc to close',w/2,74+size+36);
}
export function drawTitle(ctx,w,h,t){
  ctx.fillStyle='rgba(12,22,28,0.42)'; ctx.fillRect(0,0,w,h);
  ctx.textAlign='center';
  ctx.shadowColor='rgba(0,0,0,0.75)'; ctx.shadowBlur=14;
  ctx.fillStyle='#ffd97a'; ctx.font='bold 74px Georgia';
  ctx.fillText('EMBERFALL VALE',w/2,h*0.30);
  ctx.shadowBlur=8; ctx.fillStyle='#fff7dd'; ctx.font='italic 23px Georgia';
  ctx.fillText('An open-world adventure — village, pinewood, river & castle',w/2,h*0.30+44);
  ctx.shadowBlur=0;
  const bw=270,bh=58,bx=w/2-bw/2,by=h*0.52;
  ctx.fillStyle='#b5523c'; roundRect(ctx,bx,by,bw,bh,14); ctx.fill();
  ctx.strokeStyle='#ffd97a'; ctx.lineWidth=2.5; roundRect(ctx,bx,by,bw,bh,14); ctx.stroke();
  ctx.fillStyle='#fff7dd'; ctx.font='bold 25px Georgia';
  ctx.fillText('▶  Begin the Journey',w/2,by+38);
  ctx.font='16.5px Georgia'; ctx.fillStyle='rgba(255,247,221,0.95)';
  ctx.fillText('WASD / arrows or click to travel · Shift sprint · E talk · M map',w/2,by+98);
  ctx.fillText('Five quests, ten ember shards, one valley to cross on foot.',w/2,by+124);
}
