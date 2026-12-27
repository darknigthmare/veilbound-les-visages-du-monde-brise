import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './helpers.mjs';

const script=read('game.js');
const engine=new vm.Script(script.slice(script.indexOf('class AudioEngine'),script.indexOf('const audio = new AudioEngine()'))+'\nnew AudioEngine()');
const masks=['anonyme','garde','corneille','phalene','crapaud','colosse','horloger','spectre'];

// Observer les événements Web Audio sans exiger de périphérique sonore en CI.
function fixture({stereo=true,supported=true}={}){
  const document={hidden:false},nodes=[],sources=[],buffers=[];
  const param=()=>({
    events:[],value:0,
    setValueAtTime(value,t){this.events.push(['set',value,t]);},
    linearRampToValueAtTime(value,t){this.events.push(['linear',value,t]);},
    exponentialRampToValueAtTime(value,t){assert.ok(value>0);this.events.push(['exp',value,t]);},
    setTargetAtTime(value,t){this.events.push(['target',value,t]);}
  });
  const node=props=>{
    const n={...props,connect(output){this.output=output;},disconnect(){this.output=null;}};
    nodes.push(n);return n;
  };
  const makeSource=props=>{
    const source=node({...props,start(t){this.startTime=t;},stop(t){this.stopTime=t;}});
    sources.push(source);return source;
  };
  class Context {
    currentTime=0;
    state='running';
    sampleRate=96000;
    destination={};
    createGain(){return node({gain:param()});}
    createBiquadFilter(){return node({frequency:param(),Q:param()});}
    createStereoPanner(){return node({pan:param()});}
    createOscillator(){return makeSource({frequency:param()});}
    createBufferSource(){return makeSource({});}
    createBuffer(channels,length,rate){
      assert.equal(channels,1);
      const data=new Float32Array(length);
      buffers.push(data);
      return {duration:length/rate,getChannelData:()=>data};
    }
  }
  if(!stereo)delete Context.prototype.createStereoPanner;
  const audio=engine.runInNewContext({window:supported?{AudioContext:Context}:{},document});
  function tick(dt){
    audio.ctx.currentTime+=dt;
    for(const src of sources)if(src.stopTime<=audio.ctx.currentTime)src.onended?.();
  }
  function voices(){
    return sources.filter(src=>src.output).map(src=>{
      const filter=src.buffer?src.output:src,gain=filter.output;
      return {
        type:filter.type,start:src.startTime,stop:src.stopTime,
        frequency:filter.frequency.events,gain:gain.gain.events,pan:gain.output.pan?.value
      };
    });
  }
  return {audio,document,nodes,sources,buffers,tick,voices};
}

test('Dons · chaque écoute reproduit le don en jeu et le même danger indépendant du visage',()=>{
  const {audio,voices,buffers,tick}=fixture();
  const signatures=new Set();
  let combat;
  for(const mask of masks){
    assert.equal(audio.gift(mask),true);
    const original=voices();
    assert.ok(original.length>=4&&original.length<=8);
    assert.ok(original.some(v=>v.type==='lowpass'));
    signatures.add(JSON.stringify(original));
    assert.equal(audio.audition(mask),true);
    assert.deepEqual(voices(),original);
    assert.equal(audio.audition(mask,true),true);
    const mix=voices();
    assert.deepEqual(mix.slice(0,-2),original);
    combat??=mix.slice(-2);
    assert.deepEqual(mix.slice(-2),combat);
    audio.stopEffects();
  }
  assert.equal(combat[0].type,'bandpass');
  assert.equal(combat[1].start,.095);
  assert.equal(signatures.size,8);
  assert.equal(buffers.length,1);
  assert.ok(buffers[0].byteLength<=192000&&buffers[0].some(x=>x!==0));
  audio.audition('spectre',true);tick(1);
  assert.equal(audio.effects.size,0);
  assert.equal(voices().length,0);
});

test('Menaces · cinq profils, direction stéréo, répétitions simultanées et repli mono',()=>{
  const {audio,voices,tick}=fixture();
  assert.equal(audio.warning('charge'),false);
  assert.equal(audio.ctx,null);
  audio.ensure();
  const starts=new Set();
  for(const [kind,count] of [['charge',1],['shot',1],['volley',3],['area',2],['slash',2]]){
    assert.equal(audio.warning(kind,-5),true);
    assert.equal(audio.warning(kind,1),false);
    const v=voices();
    assert.equal(v.length,count);
    assert.ok(v.every(s=>s.pan===-.78));
    starts.add(v[0].frequency[0][1]);
    tick(.5);
    assert.equal(audio.warning(kind,2),true);
    assert.equal(voices()[0].pan,.78);
    tick(.5);
  }
  assert.equal(starts.size,5);
  const mono=fixture({stereo:false});
  mono.audio.ensure();
  assert.equal(mono.audio.warning('charge',.7),true);
  assert.equal(mono.voices()[0].pan,undefined);
});

test('Mix · les dons et signaux restent prioritaires même pendant une avalanche d’impacts',()=>{
  const {audio,voices,tick}=fixture();
  for(let i=0;i<80;i++)audio.cue('hit');
  assert.equal(voices().length,16);
  assert.equal(audio.gift('horloger'),true);
  assert.equal(voices().length,20);
  assert.equal(audio.warning('volley'),true);
  assert.equal(audio.warning('area'),true);
  assert.equal(voices().length,24);
  assert.equal([...audio.effects].filter(f=>f.priority===2).length,5);
  assert.equal([...audio.effects].filter(f=>f.priority===1).length,8);
  tick(.5);
  assert.equal(audio.effects.size,0);
  audio.warning('charge');audio.cue('hit');
  const soft=voices().at(-1).gain[1][1];
  tick(.5);audio.cue('hit');
  assert.ok(soft>0&&soft<voices()[0].gain[1][1]);
});

test('Pas et actions · quatre surfaces et six réponses distinctes des sons de menu',()=>{
  const {audio,voices,tick}=fixture();
  audio.ensure();
  const surfaces=new Set(),pitches=new Set();
  for(const kind of ['dust','leaf','water','forge']){
    assert.equal(audio.step(kind),true);
    assert.equal(audio.step(kind),false);
    surfaces.add(voices()[1].frequency[1][1]);
    tick(.4);
  }
  assert.equal(surfaces.size,4);
  for(const name of ['select','parry','perfect','break','repair','portal','defeat']){
    audio.cue(name);
    pitches.add(voices()[0].frequency[0][1]);
    tick(1);
  }
  assert.equal(pitches.size,7);
});

test('Silence · annulation des sources différées, onglet masqué et navigateur sans AudioContext',()=>{
  const {audio,nodes,sources,document}=fixture();
  assert.equal(audio.audition('toString',true),false);
  assert.equal(audio.ctx,null);
  audio.audition('crapaud',true);
  assert.ok(sources.some(s=>s.startTime>audio.ctx.currentTime));
  audio.toggle();
  assert.ok(sources.every(s=>s.stopTime===0&&!s.onended&&!s.output));
  assert.equal(nodes.filter(n=>n.output).length,1); // gain de sortie
  const n=nodes.length;
  assert.equal(audio.audition('garde',true),false);
  audio.toggle();
  document.hidden=true;
  assert.equal(audio.audition('anonyme'),false);
  assert.equal(audio.warning('area'),false);
  assert.equal(audio.step('water'),false);
  audio.cue('defeat');
  assert.equal(nodes.length,n);
  assert.equal(fixture({supported:false}).audio.audition('crapaud',true),false);
});
