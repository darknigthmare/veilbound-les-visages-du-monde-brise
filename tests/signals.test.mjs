import assert from 'node:assert/strict';
import test from 'node:test';
import { launch } from './runtime-helper.mjs';

function hub(){
  const g=launch(new Map([['veilbound_preferences_v1','{"muted":true}']]));
  g.newGame();g.finishIntro();g.closeDialogue();
  g.player.invuln=0;
  return g;
}

test('Atlas · les six dénominateurs détaillés correspondent au 37/37, entraînement exclu',()=>{
  const g=hub();
  const total=g.atlasDetails().reduce((n,t)=>n+t[2],0);
  assert.equal(total,37);
  assert.equal(g.completion(8,8),'100 %');
  assert.equal(g.completion(1,7),'14,3 %');
  g.state.flags.practice_garde=true;
  assert.equal(g.progress().done,0);
  assert.equal(g.practiceProgress().done,1);
});

test('Don · le seuil annoncé tient compte de chaque éveil et du coût réellement débité',()=>{
  for(const [mask,cost] of Object.entries({anonyme:8,garde:16,corneille:14,phalene:22,crapaud:18,colosse:25,horloger:24,spectre:20})){
    const g=hub(),p=g.player;
    p.mask=mask;
    assert.equal(p.powerCost(),cost);
    p.stability=cost-.01;p.power();
    assert.equal(p.powerCD,0);
    assert.ok(!g.giftTrace);
    p.upgrades[mask]=true;
    assert.equal(p.powerCost(),cost*.8);
    p.stability=p.powerCost();p.power();
    assert.equal(p.stability,0);
    assert.equal(g.giftTrace.mask,mask);
    g.drawGift();g.enterMap('hub');
    assert.equal(g.giftTrace,null);
    g.reducedMotion=true;p.stability=100;p.powerCD=0;p.power();
    assert.ok(!g.giftTrace);
  }
});

test('Le Fil spectral frappe une seule fois après une pause et jamais dans la salle suivante',()=>{
  const g=hub(),p=g.player;
  let hits=0;g.melee=()=>hits++;
  p.power();g.update(.04);g.mode='pause';g.update(.4);
  assert.equal(hits,0);
  g.mode='playing';g.update(.05);g.update(.01);
  assert.equal(hits,1);
  p.dashTimer=0;p.powerCD=0;p.power();g.enterMap('hub');g.update(.12);
  assert.equal(hits,1);
});

test('Le Fil lancé avant un changement de masque conserve la force de l’Anonyme',()=>{
  const g=hub(),p=g.player,hits=[];
  p.power();p.mask='colosse';
  g.bossActive={arena:{impact:(x,y,r,heavy)=>hits.push([r,heavy])}};
  p.update(.09);
  g.melee(p,p.x,p.y,25,1,1,'#fff');
  assert.deepEqual(hits,[[48,false],[25,true]]);
});

test('Le HUD tient compte des murs, des cloisons spectrales et des socles sans les détruire',()=>{
  const g=hub(),p=g.player;
  g.projectile({},p.x-100,p.y,245,0,8,1,1,{owner:'enemy'});
  const b=g.projectiles[0];
  for(const tile of ['#','B','C','Q','G','S']){
    g.tileAtWorld=x=>x<p.x-30&&x>p.x-70?tile:'.';
    assert.equal(g.dangerCue(),null);
  }
  b.kind='soul';assert.equal(g.dangerCue().kind,'incoming');
  const cover={x:p.x-50,y:p.y,r:20,health:1};
  g.bossActive=b.source={arena:{active:()=>true,pillars:[cover]}};
  assert.equal(g.dangerCue(),null);assert.equal(cover.health,1);
  cover.health=0;assert.equal(g.dangerCue().kind,'incoming');
  g.bossActive=null;b.kind='bolt';g.updateProjectiles(.4);
  assert.equal(g.projectiles.length,0);assert.equal(p.hp,p.maxHp);
});

test('Frappe · visée verrouillée, riposte au même emplacement et annulation par le gel',()=>{
  const g=hub(),p=g.player;
  g.spawnEnemy('guard',p.x,p.y-25);
  const a=g.enemies[0],hp=p.hp;
  a.meleePlayer();const z=a.windup.zone;
  assert.equal(g.dangerCue().kind,'slash');assert.ok(g.dangerCue().near);
  a.update(.18);assert.equal(p.hp,hp);
  const here=p.x;p.x+=90;
  assert.equal(g.dangerCue().near,false);
  assert.equal(z.x,here);a.update(.21);assert.equal(p.hp,hp);
  p.x=here;a.meleePlayer();a.applyControl('frozen',.2);
  assert.equal(g.dangerCue(),null);a.update(.23);
  a.meleePlayer();a.update(.39);assert.ok(p.hp<hp);
});

test('Sans son · ordre de danger, temps de réponse et renvoi de projectile',()=>{
  const g=hub(),p=g.player;
  g.areaWarning(p.x+155,p.y,25,.1);
  g.areaWarning(p.x,p.y,25,.65);
  assert.equal(g.dangerCue().time,.65);
  g.projectile({},p.x-90,p.y,245,0,8,1,1,{owner:'enemy'});
  assert.equal(g.dangerCue().kind,'incoming');
  g.projectiles[0].owner='player';
  assert.equal(g.dangerCue().kind,'area');
  g.mode='pause';assert.equal(g.dangerCue(),null);
  g.updateWarnings(1);g.mode='playing';assert.equal(g.dangerCue().time,.65);
  g.updateWarnings(1);assert.equal(g.dangerCue(),null);
});

test('Ressorts · pas borné, flexion puis relâchement, carte et mouvement réduit',()=>{
  const g=hub(),p=g.player;
  g.updateCloth(1/60);
  g.scene={growth:[{x:p.x-12,y:p.y}]};
  for(let i=0;i<5;i++){p.x+=4;g.updateCloth(1/60);}
  assert.ok(g.fabric.hem<0);assert.ok(g.fabric.tip<0);
  const a=g.scene.growth[0];assert.ok(a.sway.s<0);
  p.x+=100;
  for(let i=0;i<150;i++)g.updateCloth(1/60);
  assert.equal(a.sway,null);
  g.reducedMotion=true;g.updateCloth(1/30);
  assert.equal(g.fabric,null);
  g.enterMap('city');assert.equal(g.fabric,null);
});

test('Silhouettes · la source proche prime sur le soleil et la couleur locale suit le don',()=>{
  const g=hub(),p=g.player;
  g.scene={lights:[{x:p.x+15,y:p.y-18,r:88,color:'#dca251'}]};
  assert.equal(g.lightAt(p).color,'#dca251');
  assert.ok(g.lightAt(p).dx>0);
  p.mask='horloger';p.lastPower=.1;
  assert.equal(g.lightAt(p).color,'#61c5c8');
});
