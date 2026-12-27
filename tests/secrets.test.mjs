import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

test('Revers du ciel · les indices conduisent au médaillon depuis les 276 configurations accessibles',()=>{
  const g=launch();
  g.newGame();
  // Explorer le graphe via les gestes du jeu, indépendamment du calcul d’indice.
  g.saveGame=()=>true;
  const counts=[];
  for(const {id} of g.atlasRegions()){
    enter(g,id);
    const v=g.revers,key='revers_'+id;
    const queue=[''],seen=new Set();
    function restore(moves){
      v.won=false;
      delete g.state.flags[key];
      g.reversAction(5);
      for(const i of moves)g.reversAction(Number(i));
    }
    for(const moves of queue){
      restore(moves);
      const signature=v.board.join();
      if(seen.has(signature))continue;
      seen.add(signature);
      if(v.won)continue;
      for(let i=0;i<4;i++)queue.push(moves+i);
      for(let n=0;n<8&&!v.won;n++)g.reversAction(g.reversHint());
      assert.ok(v.won,id+' · '+signature);
    }
    counts.push(seen.size);
    g.reversAction(7);
  }
  assert.deepEqual(counts,[16,9,63,18,21,24,125]);
});

function enter(g,id) {
  g.state.seenIntro=true;
  g.state.flags['visited_'+id]=true;
  g.enterMap(id);
  const gate=g.map.entities.find(e=>e.type==='revers');
  assert.ok(gate);
  assert.equal(g.collides(g.player,gate.x,gate.y),false);
  g.interact(gate);
  assert.equal(g.mode,'playing','Le passage exige la proximité');
  g.player.setPosition(gate);
  g.updateInteraction();
  assert.equal(g.lastInteract,gate);
  assert.match(g.interactPrompt,/ROSACE/);
  g.interact(gate);
  assert.equal(g.mode,'revers');
  g.update(.01);
  g.render();
}

function solve(g) {
  for(let n=0;n<16&&!g.revers.won;n++){
    const step=g.reversHint();
    assert.ok(step>=0 && step<4);
    g.reversAction(6);
    assert.equal(g.revers.cursor,step);
    g.reversAction(step);
  }
  assert.ok(g.revers.won);
  g.update(.01);
  g.render();
}

test('Revers du ciel · 7 régions × 4 ciels, 7 médaillons par cycle, aucun impact sur la campagne',()=>{
  for(let sky=0;sky<4;sky++){
    const g=launch();
    g.newGame();
    const clock=g.state.worldTime=150*sky;
    let n=0;
    for(const {id} of g.atlasRegions()){
      enter(g,id);
      const before=g.progress().done;
      assert.equal(g.revers.moves,String(sky));
      solve(g);
      assert.equal(g.reversProgress().done,++n);
      assert.equal(g.state.worldTime,clock);
      assert.equal(g.progress().done,before);
      g.reversAction(7);
      g.updateInteraction();
      g.interact(g.lastInteract);
      assert.ok(g.revers.won);
      g.reversAction(5);
      assert.ok(g.revers.won);
      g.reversAction(7);
    }
    assert.equal(g.player.shards,10);
    assert.equal(g.reversProgress().percent,'100 %');
  }
});

test('Revers du ciel · reprise au passage, annulation et récompense sans doublon',()=>{
  const storage=new Map();
  let g=launch(storage);
  g.newGame();
  enter(g,'city');
  g.reversAction(5);
  g.reversAction(2);
  g.reversAction(3);
  assert.equal(g.revers.board.join(),'3,2');
  g=launch(storage);
  g.continueGame();
  assert.equal(g.mode,'revers');
  assert.equal(g.revers.moves,'23');
  assert.equal(g.revers.board.join(),'3,2');
  g.reversAction(4);
  assert.equal(g.revers.board.join(),'0,5');
  g.reversAction(7);
  g.updateInteraction();
  g.interact(g.lastInteract);
  assert.equal(g.revers.moves,'2');
  solve(g);
  g=launch(storage);
  g.continueGame();
  assert.ok(g.revers.won);
  assert.equal(g.player.shards,1);
  g.reversAction(7);
  g=launch(storage);
  g.continueGame();
  assert.equal(g.mode,'playing');
  assert.equal(g.reversProgress().done,1);
});

test('Revers du ciel · journal corrompu, issue permanente et panne de stockage',()=>{
  const storage=new Map();
  const g=launch(storage);
  g.newGame();
  enter(g,'hub');
  g.state.revers={hub:'02',forest:'4',bad:'20',city:'0'.repeat(65),palace:'1'};
  assert.ok(g.saveGame(false));
  assert.equal(g.state.flags.revers_inside,undefined);
  assert.equal(Object.keys(g.state.revers).join(),'palace');
  g.reversAction(7);
  enter(g,'city');
  storage.set=()=>{throw new Error('quota');};
  g.reversAction(5);
  assert.ok(g.revers.failed);
  assert.match(g.reversInfo().note,/impossible/);
  g.reversAction(7);
  assert.equal(g.mode,'playing');
});
