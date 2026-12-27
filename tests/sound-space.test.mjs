import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './helpers.mjs';

const script=read('game.js');
const engine=new vm.Script(script.slice(script.indexOf('class AudioEngine'),script.indexOf('const audio = new AudioEngine()'))+'\nnew AudioEngine()');
function audioFixture(storage=new Map()){
  const nodes=[];
  const param=()=>({
    value:1,events:[],
    setValueAtTime(value,t){this.events.push([value,t]);},
    linearRampToValueAtTime(value,t){this.events.push([value,t]);},
    exponentialRampToValueAtTime(value,t){this.events.push([value,t]);},
    setTargetAtTime(value,t){this.events.push([value,t]);},
    cancelScheduledValues(t){this.events=this.events.filter(e=>e[1]<t);}
  });
  const node=props=>{
    const n={...props,connect(target){this.output=target;},disconnect(){this.output=null;}};
    nodes.push(n);return n;
  };
  class Context {
    currentTime=0;
    state='running';
    sampleRate=48000;
    destination={};
    createGain(){return node({gain:param()});}
    createBiquadFilter(){return node({frequency:param(),Q:param()});}
    createStereoPanner(){return node({pan:param()});}
    createOscillator(){return node({frequency:param(),start(){},stop(){}});}
    createBufferSource(){return node({start(){},stop(){}});}
    createBuffer(_,len){const a=new Float32Array(len);return {getChannelData:()=>a};}
  }
  const document={hidden:false};
  const audio=engine.runInNewContext({
    window:{AudioContext:Context},document,PREFERENCES_KEY:'prefs',
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
  });
  audio.ensure();
  return {audio,nodes,document};
}

test('Acoustique · distance radiale, axe vertical, mur, trajet borné et seuil de sécurité des alertes',()=>{
  const {audio}=audioFixture();
  const p={x:100,y:100,game:{map:true}};
  const l=audio.space(-100,100,p),r=audio.space(300,100,p),up=audio.space(100,-100,p);
  assert.equal(l.pan,-r.pan);assert.equal(up.pan,0);
  assert.equal(l.gain,up.gain);assert.ok(audio.space(100,560,p).gain<l.gain);
  p.game.blocksProjectile=x=>x>185&&x<215;
  const muffled=audio.space(300,100,p);
  assert.ok(muffled.cutoff>0&&muffled.gain<l.gain);
  assert.equal(audio.space(-100,100,p).cutoff,0);
  assert.equal(audio.space(NaN,100,p),null);
  assert.equal(audio.space(1100,100,p),null);
  let count=0;p.game.blocksProjectile=()=>{count++;return false;};
  assert.ok(audio.space(4000,300,p,true).gain>=.66);assert.ok(count<48);
});

test('Mono · aperçu de mur, recentrage immédiat, restitution et choix local sans déverrouiller de masque',()=>{
  const storage=new Map(),{audio,nodes}=audioFixture(storage);
  assert.equal(audio.previewSpace('left'),true);
  const event=[...audio.effects][0];
  assert.ok(event.side.pan.value<0);
  assert.ok(audio.setMono(true));assert.equal(event.side.pan.events.at(-1)[0],0);
  assert.equal(audioFixture(storage).audio.mono,true);
  assert.ok(audio.setMono(false));assert.equal(event.side.pan.events.at(-1)[0],event.pan);
  assert.equal(audio.previewSpace('wall'),true);
  assert.ok(nodes.some(n=>n.output&&n.type==='lowpass'&&n.frequency.value===880));
  assert.equal(audio.previewSpace('toString'),false);
  audio.stopEffects();
  assert.equal(nodes.filter(n=>n.output).length,1);
  storage.set=()=>{throw Error('quota');};
  assert.equal(audio.setMono(true),false);assert.equal(audio.mono,true);
  assert.deepEqual([...storage.keys()],['veilbound_mono_v1']);
});

test('Combat · sept signatures d’action et de décor, limite par type et priorité aux avertissements',()=>{
  const {audio,nodes}=audioFixture(),p={x:0,y:0};
  const sets=new Set();
  for(const kind of ['break','rain','wind','chime','counter','finish','link']){
    const world=['break','rain','wind','chime'].includes(kind);
    const first=nodes.length;
    assert.equal(audio[world?'worldFX':'combatArt'](kind,125,0,p),true);
    if(world)assert.equal(audio.worldFX(kind,-125,0,p),false);
    sets.add(JSON.stringify(nodes.slice(first).filter(n=>n.frequency).map(n=>n.frequency.events)));
    assert.ok([...audio.effects].every(f=>f.side.pan.value>0));
    audio.stopEffects();
  }
  assert.equal(sets.size,7);
  audio.combatArt('finish',105,0,p);
  const fx=[...audio.effects].find(f=>f.trim);
  assert.ok(audio.warning('volley',0,0,audio.space(-100,0,p,true)));
  const [cut,restore]=fx.trim.gain.events;
  assert.ok(cut[0]<1&&restore[0]===1&&restore[1]>=.35);
  for(let i=0;i<80;i++)audio.combatArt('link',98,20,p);
  assert.ok(audio.effects.size<=24);
  assert.equal([...audio.effects].filter(f=>f.priority===2).length,3);
  assert.equal(audio.worldFX('rain',1800,0,p),false);
  audio.toggle();
  assert.equal(audio.effects.size,0);
  assert.equal(audio.previewSpace('far'),false);
  assert.equal(audio.combatArt('counter',85,0,p),false);
});

test('Carillons · 28 timbres distincts, écoute sans cumul et sourdine',()=>{
  const {audio,nodes}=audioFixture();
  const signatures=new Set();
  for(let region=0;region<7;region++)for(let sky=0;sky<4;sky++){
    const start=nodes.length;
    assert.equal(audio.bellTone(region,sky),true);
    signatures.add(JSON.stringify(nodes.slice(start).filter(n=>n.frequency).map(n=>n.frequency.events)));
    assert.equal(audio.effects.size,4);
  }
  assert.equal(signatures.size,28);
  assert.equal(audio.bellTone(7,0),false);
  assert.equal(audio.bellTone(0,-1),false);
  audio.toggle();assert.equal(audio.bellTone(1,1),false);
  assert.equal(audio.effects.size,0);
});
