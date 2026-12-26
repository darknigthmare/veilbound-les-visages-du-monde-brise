import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { read } from './helpers.mjs';

const script = new vm.Script(read('game.js'), { filename:'game.js' });
const html = read('index.html');
const key = 'veilbound_controls_v1';
const noop = () => {};

// Exercer les gestionnaires du jeu et les boutons de la boîte de dialogue sans modifier le moteur.
function launch(storage = new Map(), reduced = false, keyboard = undefined) {
  const elements = new Map(), texts = [];
  const size = () => Number(ctx.font?.match?.(/(\d+)px/)?.[1] || 18);
  const gradient = () => ({ addColorStop:noop });
  const ctx = new Proxy({
    measureText:text => ({ width:text.length*size()*.51 }),
    fillText(text,x,y) { texts.push({ text, x, y, size:size() }); },
    createLinearGradient:gradient, createRadialGradient:gradient,
  }, { get:(target,k)=>target[k]??noop });
  const element = () => ({
    dataset:{}, style:{}, children:[], attrs:{}, handlers:{}, width:1280, height:720,
    addEventListener(name,fn){ (this.handlers[name]??=[]).push(fn); },
    emit(name,e={}){ for(const fn of this.handlers[name]||[])fn({target:this, preventDefault:noop, ...e}); },
    click(){ this.emit('click'); },
    setAttribute(name,value){ this.attrs[name]=value; },
    append(child){ this.children.push(child); },
    replaceChildren(){ this.children=[]; },
    contains(child){return this.children.includes(child);},
    focus(){document.activeElement=this;},
    showModal(){this.open=true;}, close(){this.open=false;},
    querySelector:()=>null, getContext:()=>ctx,
  });
  for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))elements.set(id,element());
  const get=id=>elements.get(id);
  const tabs=[...html.matchAll(/\bdata-page="([^"]+)"/g)].map(([,page])=>Object.assign(element(),{dataset:{page}}));
  const document = {
    body:element(), getElementById:get, createElement:element, addEventListener:noop,
    querySelectorAll:selector=>selector==='#settings [data-page]'?tabs:[],
  };
  const window = Object.assign(element(), {
    document, navigator:{keyboard}, location:{protocol:'file:'}, performance:{now:()=>0},
    requestAnimationFrame:noop, setTimeout:noop,
    matchMedia:query=>({matches:reduced&&query.includes('reduced-motion'),addEventListener:noop}),
    localStorage:{ getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k) },
  });
  window.window=window;
  window.addEventListener=window.addEventListener.bind(window);
  script.runInNewContext(window);
  const game=window.VEILBOUND, settings=get('settings');
  let time=0;
  const press=(code,letter=code)=>{
    const target=settings.open?document.activeElement:get('game');
    const e={code,key:letter,target};
    if(settings.open)settings.emit('keydown',e);
    window.emit('keydown',e);
    game.loop(time+=16);
    window.emit('keyup',e);
  };
  const bind=(action,code)=>{
    const masks=action.startsWith('face');
    tabs[masks?2:1].click();
    get(masks?'mask-list':'key-list').children.find(b=>b.dataset.bind===action).click();
    if(code)press(code);
  };
  return {game,tabs,get,settings,press,bind,texts,document};
}

test('Commandes ouvre les réglages au titre et en pause et revient au même écran', () => {
  const {game,settings,press,get,document}=launch();
  press('ArrowDown');press('Enter');
  assert.equal(settings.open,true);
  assert.equal(document.activeElement,get('large-text'));
  press('Escape');
  assert.equal(game.mode,'title');
  assert.equal(game.titleIndex,1);
  game.newGame();game.finishIntro();game.closeDialogue();
  press('Escape');
  assert.equal(game.mode,'pause');
  for(let i=0;i<3;i++)press('ArrowDown');
  press('Enter');
  assert.equal(settings.open,true);
  get('settings-back').click();
  assert.equal(game.mode,'pause');
  assert.equal(game.pauseIndex,3);
  assert.equal(settings.open,false);
});

test('les conflits, l’annulation et la double confirmation protègent les raccourcis', () => {
  const storage=new Map();
  const {game,bind,get,press}=launch(storage);
  game.activateTitle('COMMANDES');game.update(.016);
  bind('attack','KeyK');
  assert.match(get('settings-status').textContent,/déjà utilisé.*Don du masque/);
  assert.equal(storage.has(key),false);
  press('Escape');
  assert.equal(game.mode,'controls');
  bind('attack','KeyT');
  assert.equal(JSON.parse(storage.get(key)).bindings.attack,'KeyT');
  bind('face0','KeyT');
  assert.match(get('settings-status').textContent,/Attaque/);
  get('key-cancel').click();
  get('settings-reset').click();
  press('Escape');
  assert.equal(JSON.parse(storage.get(key)).bindings.attack,'KeyT');
  get('settings-reset').click();get('settings-reset').click();
  assert.deepEqual(JSON.parse(storage.get(key)).bindings,{});
});

test('tactile, mouvements, actions et visages gardent leurs affectations à la reprise', () => {
  const storage=new Map();
  const a=launch(storage);
  a.game.activateTitle('COMMANDES');a.game.update(.016);
  a.bind('map');
  a.get('key-picker').value='KeyI';a.get('key-apply').click();
  a.bind('up','KeyU');a.bind('attack','KeyT');a.bind('wheel','KeyV');a.bind('face0','KeyP');
  a.bind('pause','KeyN');
  const {game,press,get}=launch(storage);
  game.newGame();game.finishIntro();game.closeDialogue();
  const before=game.player.y;
  press('KeyW');assert.equal(game.player.y,before);
  press('KeyU');assert.ok(game.player.y<before);
  press('KeyM');assert.equal(game.mode,'playing');
  press('KeyI');assert.equal(game.mode,'map');
  press('KeyI');assert.equal(game.mode,'playing');
  assert.match(get('game-help').textContent,/Attaque T.*Atlas I/);
  press('Space');assert.ok(game.player.attackCD<=0);
  press('KeyT');assert.ok(game.player.attackCD>0);
  press('KeyV');assert.equal(game.maskWheel,true);
  game.unlockMask('garde');game.acceptMaskUnlock();
  press('KeyP');assert.equal(game.player.mask,'anonyme');
  press('KeyN');assert.equal(game.mode,'pause');
  press('Escape');assert.equal(game.mode,'playing');
});

test('les préférences invalides ou le stockage bloqué laissent les actions disponibles', () => {
  for(const raw of ['{', 'null', '{"version":1,"bindings":{"attack":"KeyM"}}',
    '{"version":1,"bindings":{"attack":"Escape"}}','{"version":1,"bindings":{"fake":"KeyB"}}']){
    const {game,press}=launch(new Map([[key,raw]]));
    press('Space');assert.equal(game.mode,'intro');
  }
  const storage=new Map();
  storage.set=()=>{throw Error('quota');};
  const {game,get}=launch(storage,true);
  game.activateTitle('COMMANDES');game.update(.016);
  assert.equal(game.reducedMotion,true);
  get('reduce-motion').click();
  assert.equal(game.reducedMotion,false);
  assert.match(get('settings-status').textContent,/temporaire/);
});

test('la touche M de la disposition AZERTY et le code historique ouvrent le même atlas', async () => {
  const keyboard={getLayoutMap:async()=>new Map([['Semicolon','m'],['KeyM',',']])};
  const {game,get,press,bind}=launch(new Map(),false,keyboard);
  await new Promise(resolve=>setImmediate(resolve));
  game.newGame();game.finishIntro();game.closeDialogue();
  press('Semicolon','m');assert.equal(game.mode,'map');
  press('KeyM',',');assert.equal(game.mode,'playing');
  assert.match(get('game-help').textContent,/Atlas M/);
  game.activatePauseOption('COMMANDES');game.update(.016);
  bind('attack','Semicolon');
  assert.match(get('settings-status').textContent,/Atlas/);
});

test('taille et mouvement restent indépendants et les récits changent réellement de ligne', () => {
  const storage=new Map(), first=launch(storage);
  first.game.activateTitle('COMMANDES');first.game.update(.016);
  first.get('large-text').click();
  assert.equal(first.game.reducedMotion,false);
  first.get('reduce-motion').click();
  assert.equal(first.get('large-text').attrs['aria-pressed'],'true');
  const normal=launch(), large=launch(storage);
  assert.equal(large.game.reducedMotion,true);
  const sample='La Tisseuse tend le fil et interroge la Sentinelle. '.repeat(3).trim();
  const render=({game,texts})=>{
    game.startDialogue('La Tisseuse',sample);
    game.dialogue.char=sample.length;
    game.renderDialogue();
    const lines=texts.slice(2);
    assert.equal(lines.map(l=>l.text).join(' '),sample);
    assert.ok(lines.every(l=>l.y<680));
    return lines;
  };
  const small=render(normal), big=render(large);
  assert.ok(big[0].size>small[0].size && big.length>small.length);
  const {game,texts}=large;
  game.closeDialogue();game.enterMap('hub');game.closeDialogue();
  for(const region of ['city','forest','marsh','forge','archives']){
    game.state.flags['echo_'+region]=true;
    game.state.collected[region+'_mem_1']=true;
    game.journalIndex=Object.keys(game.state.collected).filter(k=>k.endsWith('_mem_1')).length-1;
    texts.length=0;game.renderJournal();
    const story=texts.filter(l=>l.x===509&&l.size===30);
    assert.ok(story.length>0&&story.at(-1).y<680);
  }
  for(let i=0;i<7;i++){
    game.mapIndex=i;texts.length=0;game.renderMapOverlay();
    const hints=texts.filter(l=>l.x===553&&l.size===29);
    assert.ok(hints.length>0&&hints.at(-1).y<563);
  }
  game.startEndingChoice();texts.length=0;game.renderChoice();
  const choices=texts.filter(l=>l.size===28&&l.y>300&&l.y<600);
  assert.ok(choices.length>=3&&choices.every(l=>l.y<511));
});
