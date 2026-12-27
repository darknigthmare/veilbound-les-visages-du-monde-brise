import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { launch } from './runtime-helper.mjs';
import { read } from './helpers.mjs';

const regions=['hub','city','forest','marsh','forge','archives','palace'];
function prepare(){
  const game=launch();
  game.newGame();
  game.finishIntro();
  game.closeDialogue();
  return game;
}

test('Cinéma · six entrées à trois plans, horloge du monde figée et même délai de grâce',()=>{
  const g=prepare(),faces=new Set(),gestures=[];
  g.drawGuardianFigure=(e,form)=>gestures.push([e.bossKind,form]);
  g.renderWorld=()=>assert.fail('rendu du monde sous le carton opaque');
  for(const id of regions.slice(1)){
    g.enterMap(id);g.closeDialogue();
    const b=g.enemies.find(e=>e.bossKind),before=[g.state.worldTime,g.state.playtime,b.hp,g.player.hp];
    g.startBoss(b);
    assert.equal(g.bossIntro.duration,2.9);
    assert.equal(g.areaTitle,0);
    g.updateBossIntro(.3);g.render();
    assert.equal(g.bossIntro.beat,undefined);
    g.updateBossIntro(.7);g.render();
    assert.equal(g.bossIntro.beat,'face');
    assert.equal(gestures.length,0);
    g.updateBossIntro(1.3);g.render();
    assert.equal(g.bossIntro.beat,'stance');
    assert.deepEqual(gestures.pop(),[b.bossKind,1]);
    faces.add(b.guardian.frame);
    g.updateBossIntro(.61);
    assert.equal(g.mode,'playing');assert.equal(g.bossIntro,null);assert.ok(b.stateTimer>=.6);
    assert.deepEqual([g.state.worldTime,g.state.playtime,b.hp,g.player.hp],before);
  }
  assert.equal(faces.size,6);
});

test('Cinéma · la pose est fixe en mouvement réduit et le passage direct ne joue aucun plan ultérieur',()=>{
  const g=prepare();
  g.reducedMotion=true;
  for(const id of regions.slice(1)){
    g.enterMap(id);g.closeDialogue();
    const b=g.enemies.find(e=>e.bossKind),poses=[];
    g.drawGuardianFigure=(e,...args)=>poses.push(args);
    g.startBoss(b);g.renderBossIntro();
    g.updateBossIntro(1);g.renderBossIntro();
    g.updateBossIntro(1.6);g.renderBossIntro();
    assert.equal(poses.length,3);
    assert.deepEqual(poses[0],poses[1]);assert.deepEqual(poses[1],poses[2]);
    g.updateBossIntro(3);
    g.enterMap(id);
    g.startBoss(g.enemies.find(e=>e.bossKind));
    const intro=g.bossIntro;
    g.updateBossIntro(3);assert.equal(g.bossIntro,null);assert.equal(intro.beat,undefined);
  }
});

test('Cinéma · le bandeau des sept régions s’efface devant les dangers et la roue',()=>{
  const g=prepare(),seen=[];
  const draw=g.drawThreshold.bind(g);
  g.drawThreshold=()=>{seen.push(g.map.id);draw();};
  for(const id of regions){
    g.enterMap(id);g.closeDialogue();
    assert.equal(g.areaTitle,3.2);
    g.areaTitle=2;g.dangerCue=()=>null;g.renderHUD();
    g.maskWheel=true;g.renderHUD();g.maskWheel=false;
    g.dangerCue=()=>({});g.dangerStrip=()=>{};g.renderHUD();
    g.dangerCue=()=>null;g.areaTitle=0;g.renderHUD();
  }
  assert.deepEqual(seen,regions);
});

test('Cinéma · matières distinctes et bornées, aucune source différée ou capable de couvrir une alerte',()=>{
  const script=read('game.js');
  const audio=vm.runInNewContext(script.slice(script.indexOf('class AudioEngine'),script.indexOf('const audio = new AudioEngine()'))+'\nnew AudioEngine()',{document:{}});
  const calls=[];
  audio.ctx={state:'running',currentTime:1};
  audio.noise=(duration,volume,hz,opts)=>{
    assert.ok(duration<.65&&volume<.3&&hz>0&&opts.to>0);
    assert.equal(opts.delay,undefined);assert.equal(opts.priority,undefined);
    calls.push([hz,opts.to]);return true;
  };
  for(const id of regions)audio.threshold(id);
  assert.equal(new Set(calls.map(c=>c.join('/'))).size,7);
  calls.length=0;
  for(const id of regions.slice(1))for(const beat of ['face','stance'])audio.threshold(id,beat);
  assert.equal(calls.length,24);
  assert.equal(new Set(calls.filter((_,i)=>!(i%2)).map(c=>c.join('/'))).size,12);
  audio.muted=true;audio.threshold('city');
  audio.muted=false;audio.alertUntil=2;audio.threshold('forge','stance');
  assert.equal(calls.length,24);
});
