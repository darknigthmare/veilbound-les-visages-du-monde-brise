import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './helpers.mjs';

const source = read('game.js');
const engine = new vm.Script(source.slice(source.indexOf('class AudioEngine'), source.indexOf('const audio = new AudioEngine()')) + '\nnew AudioEngine()');
const regions = ['hub', 'city', 'forest', 'marsh', 'forge', 'archives', 'palace'];

// L'horloge audio continue jusqu'à stop(), même quand le moteur ne rend plus d'images.
function fixture({ state = 'running', muted = false, supported = true } = {}) {
  const document = { hidden:false };
  const prefs = { muted };
  const nodes = [], sources = [], buffers = [];
  let time = 0, resumes = 0;
  function param() {
    const calls = [];
    return {
      value:0, calls,
      setValueAtTime(value, t) { calls.push(['set', value, t]); this.value = value; },
      setTargetAtTime(value, t, tau) { calls.push(['target', value, t, tau]); this.value = value; },
      linearRampToValueAtTime(value, t) { calls.push(['linear', value, t]); },
      exponentialRampToValueAtTime(value, t) { assert.ok(value > 0); calls.push(['exp', value, t]); },
      cancelScheduledValues(t) { calls.splice(0, calls.length, ...calls.filter(c => c[2] < t)); },
    };
  }
  function node(props) {
    const n = {
      ...props, outputs:[],
      connect(target) { this.outputs.push(target); },
      disconnect() { this.outputs.length = 0; },
    };
    nodes.push(n);
    return n;
  }
  class Context {
    state = state;
    sampleRate = 48000;
    destination = {};
    get currentTime() { return time; }
    async resume() { resumes++; if (resumes === 1) throw Error('Geste requis'); this.state = 'running'; }
    createGain() { return node({ gain:param() }); }
    createBiquadFilter() { return node({ frequency:param(), Q:param() }); }
    createBuffer(channels, size, rate) {
      assert.equal(channels, 1);
      const data = new Float32Array(size);
      buffers.push(data);
      return { duration:size / rate, getChannelData:() => data };
    }
    createBufferSource() {
      const src = node({
        start(t, offset) { assert.ok(offset >= 0 && offset < this.buffer.duration); this.started = t; },
        stop(t) { this.end = t; },
      });
      sources.push(src);
      return src;
    }
  }
  const audio = engine.runInNewContext({
    window:supported ? { AudioContext:Context } : {}, document, PREFERENCES_KEY:'preferences',
    localStorage:{ getItem:() => JSON.stringify(prefs), setItem:(_, raw) => Object.assign(prefs, JSON.parse(raw)) },
    Math:Object.assign(Object.create(Math), { random:() => .35 }),
  });
  function tick(map, frames = 1, danger = false) {
    for (let i=0; i<frames; i++) {
      time += 1/60;
      audio.updateAmbience(map, 1/60, danger);
      for (const src of sources) if (src.end <= time) src.onended?.();
    }
  }
  return { audio, nodes, sources, buffers, document, prefs, tick, resumes:() => resumes };
}

test('aucune ouverture automatique, reprise refusée puis autorisée au geste suivant', async () => {
  const { audio, tick, sources, resumes } = fixture({ state:'suspended' });
  tick('city', 60);
  assert.equal(audio.ctx, null);
  audio.ensure();
  audio.ensure();
  await audio.resuming;
  tick('city', 300);
  assert.equal(resumes(), 1);
  assert.equal(sources.length, 0);
  audio.ensure();
  await audio.resuming;
  tick('city');
  assert.equal(sources.length, 1);
  const unsupported = fixture({ supported:false });
  unsupported.audio.ensure();
  unsupported.tick('marsh');
  assert.equal(unsupported.nodes.length, 0);
});

test('sept signatures de bruit filtré, une seule source et un seul tampon au fil des portails', () => {
  const { audio, nodes, sources, buffers, tick } = fixture();
  audio.ensure();
  const sounds = new Set(), bands = new Set();
  for (const id of regions) {
    tick(id);
    const { body, air, detail, source, bus } = audio.ambience;
    assert.equal(source.loop, true);
    assert.equal(bus.outputs[0], audio.master);
    assert.equal(source.outputs.length, 3);
    assert.ok(source.outputs.every(filter => filter.type === 'bandpass'));
    bands.add([body.filter.frequency.value, air.filter.frequency.value].join());
    const index = detail.filter.frequency.calls.length;
    tick(id, 360);
    const events = detail.filter.frequency.calls.slice(index);
    assert.ok(events.some(c => c[0] === 'exp'), id);
    sounds.add(events[0][1]);
  }
  assert.equal(sounds.size, 7);
  assert.equal(bands.size, 7);
  const count = nodes.length;
  for (let i=0; i<140; i++) tick(regions[i%7]);
  assert.equal(sources.length, 1);
  assert.equal(nodes.length, count);
  assert.equal(buffers.length, 1);
  assert.ok(buffers[0].byteLength <= 300*1024);
});

test('le danger atténue le souffle et laisse la place aux signaux de combat', () => {
  const { audio, tick } = fixture();
  audio.ensure();
  tick('marsh');
  const { bus, detail } = audio.ambience;
  tick('marsh', 600, true);
  assert.ok(bus.gain.value > 0 && bus.gain.value < .3);
  assert.equal(bus.gain.calls.length, 2);
  assert.equal(detail.filter.frequency.calls.length, 0);
  tick('marsh');
  assert.equal(bus.gain.value, 1);
  assert.ok(detail.filter.frequency.calls.length > 0);
  assert.equal(audio.master.gain.value, .22);
});

test('pause, silence persistant et reprise rapide libèrent la source et le bus', () => {
  const { audio, prefs, tick, sources, buffers, document } = fixture({ muted:true });
  audio.ensure();
  tick('hub');
  assert.equal(audio.ctx, null);
  audio.toggle();
  tick('hub');
  const { source, bus } = audio.ambience;
  tick(null);
  assert.equal(audio.ambience, null);
  assert.equal(bus.gain.value, 0);
  tick(null, 10);
  assert.equal(source.outputs.length + bus.outputs.length, 0);
  assert.equal(audio.fading, null);
  tick('forge');
  audio.toggle();
  assert.equal(prefs.muted, true);
  assert.equal(audio.ambience, null);
  tick('forge', 60);
  assert.equal(sources.length, 2);
  audio.toggle();
  for (let i=0; i<30; i++) { tick('archives'); tick(null); }
  tick('palace');
  assert.equal(sources.filter(s => s.outputs.length).length, 1);
  assert.equal(buffers.length, 1);
  document.hidden = true;
  tick('palace');
  assert.ok(sources.every(src => !src.outputs.length && Number.isFinite(src.end)));
  document.hidden = false;
  tick('toString');
  assert.equal(audio.ambience, null);
});
