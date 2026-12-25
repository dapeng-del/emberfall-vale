// Tiny synthesized sound effects (WebAudio, no audio files): soft footsteps
// and quest chimes. Created lazily on first user gesture; silent if blocked.
let ac = null;
function ctx(){
  if (!ac){ try { ac = new (window.AudioContext||window.webkitAudioContext)(); } catch { return null; } }
  if (ac.state==='suspended') ac.resume().catch(()=>{});
  return ac;
}
export function chime(freq=880){
  const a=ctx(); if(!a) return;
  const o=a.createOscillator(), g=a.createGain();
  o.type='sine'; o.frequency.value=freq;
  g.gain.setValueAtTime(0.12,a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001,a.currentTime+0.55);
  o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime+0.6);
  const o2=a.createOscillator(), g2=a.createGain();
  o2.type='sine'; o2.frequency.value=freq*1.5;
  g2.gain.setValueAtTime(0.06,a.currentTime+0.09);
  g2.gain.exponentialRampToValueAtTime(0.001,a.currentTime+0.7);
  o2.connect(g2).connect(a.destination); o2.start(a.currentTime+0.09); o2.stop(a.currentTime+0.75);
}
export function step(){
  const a=ctx(); if(!a) return;
  const len=a.sampleRate*0.05, buf=a.createBuffer(1,len,a.sampleRate), d=buf.getChannelData(0);
  for (let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len)*0.25;
  const src=a.createBufferSource(); src.buffer=buf;
  const f=a.createBiquadFilter(); f.type='lowpass'; f.frequency.value=420;
  const g=a.createGain(); g.gain.value=0.16;
  src.connect(f).connect(g).connect(a.destination); src.start();
}
