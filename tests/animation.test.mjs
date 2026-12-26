import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const faces = ['anonyme','garde','corneille','phalene','crapaud','colosse','horloger','spectre'];
const maps = ['hub','city','forest','marsh','forge','archives','palace'];
function start() {
  const g = launch();
  g.newGame();
  g.finishIntro();
  g.closeDialogue();
  return g;
}

test('huit masques et huit directions parcourent toutes les poses sans sortir des planches', () => {
  const g = start(), p = g.player;
  g.enterMap('city');
  const limits = { actors:24, compass:16, bearings:16, stride:80, duel:80 };
  const used = new Set();
  for (const [i,mask] of faces.entries()) for (let octant=0; octant<8; octant++) {
    p.mask = mask;
    const theta = octant*Math.PI/4;
    p.facing = {x:Math.cos(theta),y:Math.sin(theta)};
    p.running = false;
    p.transformFlash = p.dashTimer = p.strikeTime = 0;
    function check(action) {
      const pose = p.motionPose();
      assert.equal(pose.octant,octant);
      assert.equal(pose.action,action);
      assert.ok(pose.frame>=0 && pose.frame<limits[pose.sheet]);
      assert.equal(pose.frame%8,action==='release'?(i+7)%8:i);
      assert.ok(Number.isFinite(pose.lift+pose.reach));
      used.add(pose.sheet+'-'+pose.frame);
      g.drawMotionPose(pose);
    }
    check('idle');
    p.running = true;
    for (const [beat,action] of ['pass','contact','pass','contact'].entries()) {
      p.gait = beat/4;
      check(action);
    }
    p.running = false;
    p.strikeAngle = theta;
    for (const [remaining,action] of [[.98,'raise'],[.47,'hit'],[.15,'recover']]) {
      p.strikeTime = p.strikeLength*remaining;
      check(action);
    }
    p.startDash(true);
    for (const [remaining,action] of [[1,'contact'],[.5,'dash'],[.1,'land']]) {
      p.dashTimer = p.dashLength*remaining;
      check(action);
    }
    p.dashTimer = 0;
    p.beginTransformation(faces[(i+7)%8],.5);
    for (const [remaining,action] of [[.95,'release'],[.7,'weave'],[.4,'appear']]) {
      p.transformFlash = p.ritualLength*remaining;
      check(action);
    }
  }
  assert.equal(used.size,216);
});

test('la frappe et la ruée conservent leur cap et se dissipent au changement de lieu', () => {
  const g = start(), p = g.player;
  p.facing = {x:0,y:-1};
  p.attack();
  p.facing = {x:-1,y:0};
  assert.equal(p.motionPose().octant,6);
  p.startDash();
  p.facing = {x:1,y:0};
  assert.equal(p.motionPose().octant,4);
  p.update(.03);
  assert.ok(p.trail.length>0);
  g.enterMap('marsh');
  assert.equal(p.trail.length,0);
  assert.equal(p.motionPose().action,'idle');
});

test('sept microclimats, pause, mouvement réduit et accalmie après ouverture du refuge', () => {
  const g = start(), kinds = new Set();
  for (const id of maps) {
    g.enterMap(id);
    const sky = g.climate();
    kinds.add(sky.weather);
    g.time += 4;
    assert.deepEqual(g.climate(),sky);
    g.state.playtime += 5;
    assert.notEqual(g.climate().wind,sky.wind);
    const before = g.climate();
    g.state.flags['dawn_'+id] = true;
    assert.ok(g.climate().intensity < before.intensity);
    g.renderWorld();
  }
  assert.equal(kinds.size,7);
  g.reducedMotion = true;
  const settled = g.climate();
  g.state.playtime += 10;
  assert.deepEqual(g.climate(),settled);
  g.player.startDash();
  assert.equal(g.player.motionPose().lift,0);
  g.player.update(.02);
  assert.equal(g.player.trail.length,0);
});
