import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

const masks=['anonyme','garde','corneille','phalene','crapaud','colosse','horloger','spectre'];
function start(mask='anonyme',storage=new Map(),api={}){
  const g=launch(storage,api);
  g.newGame();g.finishIntro();g.closeDialogue();
  g.player.unlocked=[...masks];
  g.player.mask=mask;
  g.player.invuln=0;
  return g;
}
function invest(g,...nodes){
  g.openLoom();g.openTalents();
  assert.equal(g.mode,'talents');
  for(const node of nodes){
    g.pickTalent(node);
    assert.equal(g.talentInfo().lock,'');
    g.assignTalent();
  }
  g.leaveTalents();g.leaveLoom();g.activatePauseOption('REPRENDRE');
}
function branch(mask,choice,api){
  const g=start(mask,new Map(),api);
  g.player.earnTrial(0);g.player.earnTrial(1);
  invest(g,...(choice?[3,4,5]:[0,1,2]));
  return g;
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' ≠ '+b);
const target=(g,d=42)=>g.spawnEnemy('automaton',g.player.x+d,g.player.y);

test('Talents · 48 nœuds, prérequis, budget, restitution, aperçu et choix conservés par visage',()=>{
  const storage=new Map(),g=start('garde',storage),names=new Set();
  for(const mask of masks){
    const p=g.player;
    p.mask=mask;
    g.openLoom();g.openTalents();
    assert.equal(g.talentInfo().points,1);
    for(let i=0;i<6;i++){
      g.pickTalent(i);
      const info=g.talentInfo();
      names.add(info.name);
      assert.equal(!!info.lock,i%3!==0);
      assert.equal(info.active,false);
      g.render();g.update(.016);
    }
    g.assignTalent();assert.equal(g.talentInfo().points,1);
    g.pickTalent(0);g.assignTalent();
    g.pickTalent(3);g.assignTalent();assert.equal(p.talent(3),false);
    g.leaveTalents();g.leaveLoom();g.activatePauseOption('REPRENDRE');
    p.earnTrial(0);p.earnTrial(1);p.earnTrial(2);
    invest(g,1,2,3);
    g.openLoom();g.openTalents();
    g.pickTalent(0);g.assignTalent();
    assert.match(g.talentInfo().lock,/dernier rang/);assert.ok(p.talent(0));
    g.pickTalent(2);g.assignTalent();
    assert.equal(g.talentInfo().points,1);
    g.pickTalent(4);g.assignTalent();
    assert.deepEqual([...g.talentInfo().ranks],[2,2]);
    g.leaveTalents();g.leaveLoom();g.activatePauseOption('REPRENDRE');
  }
  assert.equal(names.size,48);
  const resumed=launch(storage);resumed.continueGame();
  for(const mask of masks){
    resumed.player.mask=mask;
    resumed.openLoom();resumed.openTalents();
    assert.deepEqual([...resumed.talentInfo().ranks],[2,2]);
    assert.equal(resumed.talentInfo().points,0);
    resumed.leaveTalents();resumed.leaveLoom();resumed.activatePauseOption('REPRENDRE');
  }
  assert.equal(resumed.progress().total,37);
  assert.equal(resumed.progress().done,7);
});

test('Talents · seuls le don payé, le duo lancé et une vraie esquive parfaite donnent un point chacun',()=>{
  const storage=new Map(),g=start('garde',storage),p=g.player;
  g.openLoom();g.browseLoom(1,1);g.equipLoom();g.leaveLoom();g.activatePauseOption('REPRENDRE');
  const budget=()=>{
    g.openLoom();g.openTalents();const n=g.talentInfo().budget;
    g.leaveTalents();g.leaveLoom();g.activatePauseOption('REPRENDRE');return n;
  };
  p.stability=0;p.power();assert.equal(budget(),1);
  p.stability=100;p.power();p.powerCD=0;p.power();assert.equal(budget(),2);
  p.attack();assert.equal(budget(),3);
  p.invuln=0;p.startDash();p.takeDamage(1,null,true);assert.equal(budget(),3);
  p.takeDamage(1,{x:4,y:4});assert.equal(budget(),4);
  const h=launch(storage);h.continueGame();h.openLoom();h.openTalents();
  assert.equal(h.talentInfo().budget,4);
  h.leaveTalents();h.browseLoom(0,-1);h.openTalents();
  assert.equal(h.talentInfo().budget,1);
});

test('Talents · Éclipse, données incohérentes et erreur de stockage',()=>{
  const storage=new Map(),g=start('garde',storage);
  g.player.earnTrial(0);invest(g,0,1);
  g.state.flags.finalDefeated=true;g.state.ending='libre';g.saveGame(false);
  const key='veilbound_save_v2',original=storage.get(key);
  g.beginCycle(1);g.closeDialogue();
  assert.equal(g.player.talent(0),false);
  g.unlockMask('garde');g.acceptMaskUnlock();
  assert.ok(g.player.talent(0)&&g.player.talent(1));
  assert.equal(storage.get(key),original);
  const data=JSON.parse(original);
  Object.assign(data.flags,{style_talent_garde_3:true,style_talent_anonyme_2:true});
  storage.set(key,JSON.stringify(data));
  const h=launch(storage);h.continueGame(0);
  assert.equal(h.player.talent(0),false);
  h.player.mask='anonyme';assert.equal(h.player.talent(2),false);
  storage.set=()=>{throw Error('quota');};
  h.openLoom();h.openTalents();h.assignTalent();
  assert.match(h.talentNote,/impossible/);
  assert.ok(h.player.talent(0));
});

test('Talents · l’Anonyme gagne en portée, en vitesse et en récupération',()=>{
  let hit;
  const g=branch('anonyme',0),p=g.player;
  g.melee=(...args)=>{hit=args;};
  p.attack();near(p.attackCD,.24);near(hit[3],43);
  p.power();p.update(.08);near(hit[3],43);
  p.update(.01);near(hit[3],63);near(hit[4],1.9);
  const h=branch('anonyme',1),q=h.player;
  q.stability=10;q.update(.5);near(q.stability,23);
  q.attackCD=q.powerCD=2;q.startDash();near(q.dodgeWindow,.17);
  q.takeDamage(2,{x:0,y:0});near(q.attackCD,0);near(q.powerCD,0);
});

test('Talents · l’égide du Garde, le renvoi et l’attaque sous protection',()=>{
  const g=branch('garde',0),p=g.player;
  p.power();near(p.block,1.95);p.invuln=0;
  const shot={owner:'enemy',vx:100,vy:0,damage:1};
  p.takeDamage(1,shot);near(shot.damage,1.9);near(p.stability,88);
  const h=branch('garde',1),e=target(h,61),x=e.x;
  h.player.power();h.player.attack();near(e.hp,e.maxHp-1.9*1.25);near(e.x-x,350*.025);
});

test('Talents · les serres achèvent une cible blessée, la ruée ne rend la stabilité qu’une fois',()=>{
  const g=branch('corneille',0),e=target(g,87);
  e.hp=2;g.player.attack();near(e.hp,.65);near(e.slow,.7);
  const h=branch('corneille',1),p=h.player,t=target(h,16);
  p.stability=34;p.startDash();near(p.dashCD,.48);
  p.update(.01);p.update(.01);
  near(t.hp,t.maxHp-1.7);near(t.slow,1.5);near(p.stability,37.22);
});

test('Talents · le pollen récompense le sommeil préalable et le halo épargne les projectiles alliés',()=>{
  const g=branch('phalene',0),e=target(g);
  e.stun=.1;g.player.attack();const shot=g.projectiles[0];near(shot.pierce,1);
  g.updateProjectiles(.03);near(e.hp,e.maxHp-1.05*1.3);near(e.stun,.55);
  const h=branch('phalene',1),p=h.player;
  for(const [owner,d] of [['enemy',140],['player',140],['enemy',149]])h.projectile(p,p.x+d,p.y,1,0,1,1,1,{owner});
  p.power();near(p.invuln,.3);
  assert.deepEqual(Array.from(h.projectiles,s=>s.remove),[true,false,false]);
});

test('Talents · la langue profite du poison, la bile purge puis ralentit les ennemis',()=>{
  const g=branch('crapaud',0),e=target(g);
  e.poison=.1;g.player.attack();near(g.projectiles[0].life,.7);g.updateProjectiles(.03);
  near(e.hp,e.maxHp-1.35*1.3);near(e.slow,1.2);
  const h=branch('crapaud',1),p=h.player,t=target(h);
  p.poison=3;p.power();near(p.poison,0);
  near(h.puddles[0].r,71);h.updatePuddles(.02);near(t.slow,1.1);
});

test('Talents · les deux voies du Colosse respectent la portée des murs',()=>{
  const g=branch('colosse',0),e=target(g,113);
  g.player.attack();near(g.player.attackCD,.64);near(e.hp,e.maxHp-3.5);
  const h=branch('colosse',1),p=h.player,t=target(h,136),x=p.x;
  p.takeDamage(1,t);near(p.x,x);
  let reach;h.breakNearby=(_x,_y,r)=>{reach=r;};p.power();near(reach,90);near(t.stun,1.2);
});

test('Talents · l’Horloger immobilise plus loin, sans étendre le pouvoir sur les ponts',()=>{
  const g=branch('horloger',0),e=target(g);
  e.frozen=.1;g.player.attack();near(g.projectiles[0].pierce,1);g.updateProjectiles(.03);
  near(e.hp,e.maxHp-1.15*1.4);near(e.slow,2.6);
  const h=branch('horloger',1),p=h.player,t=target(h,169);
  let reach;h.repairNearby=(_x,_y,r)=>{reach=r;};p.dashCD=1;p.power();
  near(t.frozen,4);near(reach,110);near(p.dashCD,0);near(p.powerCD,1.7);
});

test('Talents · le Spectre renforce ses éclats en phase ou projette une croix de feu',()=>{
  const g=branch('spectre',0),p=g.player;
  p.power();p.attack();const shot=g.projectiles[0];
  near(shot.pierce,4);near(shot.slow,.9);near(shot.damage,1.5);
  const h=branch('spectre',1),q=h.player;
  q.power();near(q.phase,3.35);near(q.invuln,.55);
  assert.equal(h.projectiles.length,4);
  for(const [i,s] of h.projectiles.entries()){
    near(s.vx,330*Math.cos(i*Math.PI/2));near(s.vy,330*Math.sin(i*Math.PI/2));
  }
});
