import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const routes={
  city:['garde','02','012','212'],
  forest:['phalene','02','12','012'],
  marsh:['crapaud','03','151525','0343034'],
  forge:['horloger','02','12333','00144'],
  archives:['spectre','021','1023210','010324321'],
  palace:['anonyme','233','313312','02302320021']
};
function start(storage=new Map()){
  const game=launch(storage);
  game.newGame();
  game.finishIntro();
  game.closeDialogue();
  return game;
}
function approach(game,id){
  game.enterMap(id);
  game.closeDialogue();
  const e=game.map.entities.find(item=>item.type==='vault');
  assert.equal(e.keyMask,routes[id][0]);
  assert.equal(game.collides(game.player,e.x,e.y),false,e.id);
  game.player.setPosition(e);
  game.updateInteraction();
  assert.equal(game.lastInteract,e);
  return e;
}
function descend(game,id){
  const e=approach(game,id);
  if(!game.player.unlocked.includes(e.keyMask))game.player.unlocked.push(e.keyMask);
  game.switchMask(e.keyMask);
  game.interact(e);
  assert.equal(game.mode,'vault');
  assert.equal(game.vault.id,id);
  return e;
}
function moves(g,steps){
  for(const s of steps)g.vaultAction(Number(s));
}
for(const [id,[mask,...path]] of Object.entries(routes)){
  test('caveau · '+id+' · trois salles, sauvegarde des gestes, reprise et récompense unique',()=>{
    const storage=new Map();
    const game=start(storage);
    if(mask!=='anonyme'){
      const e=approach(game,id);
      game.interact(e);
      assert.equal(game.mode,'dialogue');
      game.closeDialogue();
      assert.equal(game.vaultProgress().done,0);
    }
    descend(game,id);
    const count=game.progress().done;
    game.render();
    game.syncAccessibility();
    assert.equal(game.vault.room,0);
    moves(game,path[0]);
    assert.equal(game.vault.room,1);
    game.vaultAction(Number(path[1][0]));
    const recovered=launch(storage);
    recovered.continueGame();
    assert.equal(recovered.mode,'vault');
    assert.equal(recovered.vault.room,1);
    assert.equal(recovered.vault.moves,path[1][0]);
    assert.deepEqual([...recovered.vault.board],[...game.vault.board]);
    assert.equal(recovered.player.mask,mask);
    assert.equal(recovered.player.x,recovered.map.entities.find(e=>e.type==='vault').x);
    moves(recovered,path[1].slice(1));
    assert.equal(recovered.vault.room,2);
    recovered.vaultTool('hint');
    assert.ok(recovered.vault.aid.length>0);
    const rem=path[2].length;
    for(let i=0;i<rem;i++){
      const n=recovered.vaultHint();
      assert.ok(n>=0);
      recovered.vaultAction(n);
    }
    assert.equal(recovered.vault.room,3);
    assert.ok(recovered.vault.reveal.length>60);
    assert.equal(recovered.vault.reward,true);
    assert.equal(recovered.player.shards,2);
    assert.equal(recovered.vaultProgress().done,1);
    assert.equal(recovered.state.flags['vault_'+id],true);
    assert.equal(recovered.progress().done,count);
    assert.equal(recovered.progress().total,37);
    recovered.render();recovered.syncAccessibility();
    const replay=launch(storage);
    replay.continueGame();
    assert.equal(replay.vault.room,3);
    assert.equal(replay.vault.reward,false);
    replay.vaultTool('again');
    moves(replay,path.join(''));
    assert.equal(replay.vault.room,3);
    assert.equal(replay.player.shards,2);
    replay.leaveVault();
    assert.equal(replay.mode,'playing');
    assert.equal(replay.state.flags.vault_inside,undefined);
    replay.vaultAction(0);
    assert.equal(replay.player.shards,2);
    const loaded=launch(storage);
    loaded.continueGame();
    assert.equal(loaded.mode,'playing');
    assert.equal(loaded.player.shards,2);
    assert.equal(loaded.vaultProgress().done,1);
  });
}

test('caveaux · la fausse cloche et les impasses autorisent correction, indice et reprise',()=>{
  const game=start();
  descend(game,'city');
  game.vaultAction(0);game.vaultAction(0);
  assert.equal(game.vault.failed,true);
  assert.equal(game.vaultHint(),-1);
  const buttons=game.vaultButtons();
  assert.equal(buttons[game.vault.cursor].tool,'undo');
  game.pressVault(buttons[game.vault.cursor]);
  assert.equal(game.vault.failed,false);
  assert.equal(game.vault.moves,'0');
  game.vaultAction(1);
  assert.equal(game.vault.failed,false);
  game.vaultTool('reset');
  assert.equal(game.vault.moves,'');
  game.vaultAction(2);game.vaultAction(1);
  assert.equal(game.vault.failed,true);
  game.vaultTool('reset');
  game.vaultAction(-1);game.vaultAction(3);
  assert.equal(game.vault.moves,'');
  game.vaultTool('exit');
  assert.equal(game.mode,'playing');
});

test('caveaux · annuler les gestes, changer de région et revenir conserve chaque plateau',()=>{
  const game=start();
  descend(game,'forest');
  moves(game,'021');
  game.leaveVault();
  descend(game,'marsh');
  game.vaultAction(5);
  assert.equal(game.vault.moves,'');
  game.vaultAction(0);
  const before=game.vaultStatus();
  game.vaultAction(2);game.vaultTool('undo');
  assert.equal(game.vaultStatus(),before);
  game.leaveVault();
  descend(game,'forest');
  assert.equal(game.vault.room,1);
  assert.equal(game.vault.moves,'1');
  game.leaveVault();
  descend(game,'marsh');
  assert.equal(game.vaultStatus(),before);
});

test('caveaux · six révélations, Atlas et fabrication sans double compte',()=>{
  const game=start();
  game.reducedMotion=true;
  assert.equal(game.vaultProgress().total,6);
  for(const [id,[mask,...path]] of Object.entries(routes)){
    descend(game,id);
    const life=game.player.hp;
    game.update(.04);
    assert.equal(game.player.hp,life);
    for(const steps of path){
      game.renderVault();
      game.syncAccessibility();
      moves(game,steps);
    }
    game.leaveVault();
    assert.ok(game.vaultInfo(id).length>0);
  }
  game.openAtlas();game.render();game.syncAccessibility();
  assert.equal(game.vaultProgress().done,6);
  assert.equal(game.player.shards,12);
  assert.equal(game.progress().total,37);
  assert.equal(game.progress().masks,5);
});

test('caveaux · le journal altéré revient à une position autorisée',()=>{
  const storage=new Map();
  const game=start(storage);
  descend(game,'marsh');
  const data=JSON.parse(storage.get('veilbound_save_v2'));
  data.vaults={marsh:{room:2,moves:'55'},city:{room:12,moves:'02'},forest:{room:0,moves:'2'.repeat(800)}};
  storage.set('veilbound_save_v2',JSON.stringify(data));
  const recovered=launch(storage);
  recovered.continueGame();
  assert.equal(recovered.vault.moves,'');
  assert.equal(recovered.vault.room,2);
  assert.equal(recovered.state.vaults.city,undefined);
  assert.equal(recovered.state.vaults.forest.moves,'');
  assert.equal(recovered.vaultProgress().done,0);
});

test('caveaux · échec d’écriture signalé et tentative sans nouveau versement',()=>{
  const storage=new Map();
  const game=start(storage);
  descend(game,'city');
  moves(game,'0201221');
  const write=storage.set.bind(storage);
  storage.set=()=>{throw new Error('Stockage saturé');};
  game.vaultAction(2);
  assert.equal(game.player.shards,2);
  assert.equal(game.vault.saveFailed,true);
  assert.match(game.vaultNote(),/impossible/);
  storage.set=write;
  game.leaveVault();
  const recovered=launch(storage);
  recovered.continueGame();
  assert.equal(recovered.player.shards,2);
  assert.equal(recovered.vaultProgress().done,1);
});

const eclipse={
  city:'02020',forest:'023',marsh:'034343034',forge:'00222444',archives:'0121032143210',palace:'002012013'
};
for(const [id,final] of Object.entries(eclipse)){
  test('Éclipse · '+id+' · le dernier mécanisme et la reprise restent propres au cycle',()=>{
    const storage=new Map(),game=start(storage);
    const original=storage.get('veilbound_save_v2');
    game.state.cycle=1;
    game.state.flags.eclipse_seen=true;
    descend(game,id);
    moves(game,routes[id][1]+routes[id][2]);
    assert.equal(game.vault.room,2);
    game.vaultAction(Number(final[0]));
    const recovered=launch(storage);
    recovered.continueGame(1);
    assert.equal(recovered.state.cycle,1);
    assert.equal(recovered.mode,'vault');
    assert.equal(recovered.vault.room,2);
    assert.equal(recovered.vault.moves,final[0]);
    recovered.renderVault();
    moves(recovered,final.slice(1));
    assert.equal(recovered.vault.room,3);
    assert.equal(recovered.player.shards,2);
    assert.equal(storage.get('veilbound_save_v2'),original);
  });
}
