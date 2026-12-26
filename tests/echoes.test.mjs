import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './runtime-helper.mjs';

function atelier(storage=new Map(),api={}){
  const g=launch(storage,api);
  g.newGame();g.finishIntro();g.closeDialogue();
  const book=g.map.entities.find(e=>e.id==='theatre');
  assert.equal(g.collides(g.player,book.x,book.y),false);
  g.player.setPosition(book);g.updateInteraction();
  assert.equal(g.lastInteract,book);
  g.interact(book);
  assert.equal(g.mode,'echoes');
  return g;
}

function speech(){
  const local={name:'Paul',lang:'fr-FR',localService:true};
  const voices=[{lang:'fr',localService:false},{lang:'en',localService:true}];
  const played=[];
  const output={getVoices:()=>voices,speak:u=>played.push(u),stops:0,cancel(){this.stops++;},
    addEventListener(name,fn){assert.equal(name,'voiceschanged');this.change=fn;}};
  const api={speechSynthesis:output,SpeechSynthesisUtterance:class {constructor(text){this.text=text;}}};
  return {api,voices,played,local,output};
}

test('Théâtre · le livre ouvre une scène, masque les révélations et revient à l’Atelier',()=>{
  const g=atelier();
  assert.equal(g.echoes.length,8);
  assert.equal(g.echoes.filter(s=>s.open).length,1);
  assert.equal(g.spokenLine(),null);
  g.echoAction(1);g.echoAction(2);
  assert.equal(g.echoIndex,7);
  assert.equal(g.echoBeat,-1);
  g.echoAction(3);g.echoAction(2);
  assert.equal(g.echoBeat,0);
  g.echoAction(3);assert.equal(g.echoBeat,1);
  g.echoAction(1);assert.equal(g.echoBeat,0);
  g.echoAction(0);assert.equal(g.echoBeat,-1);
  g.echoAction(0);assert.equal(g.mode,'playing');
});

test('Théâtre · huit scènes et 34 répliques sous-titrées sans modifier la campagne',()=>{
  const g=atelier();
  Object.assign(g.state.flags,{boss_city:true,boss_archives:true,dawn_thread:true,house13_private:true});
  for(const id of ['city','forest','marsh','forge','archives','palace'])g.state.flags['vault_'+id]=true;
  g.state.ending='libre';g.state.cycle=1;
  g.openEchoes();const before=JSON.stringify(g.state),actors=new Set();
  let count=0;
  for(const scene of g.echoes){
    assert.ok(scene.open,scene.title);
    g.echoAction(2);
    for(const [actor,mood,line] of scene.lines){
      assert.ok(mood>=0&&mood<4);actors.add(actor);count++;
      assert.equal(g.spokenLine().text,line);
      assert.equal(g.spokenLine().actor,actor);
      g.reducedMotion=!!(count%2);
      g.update(.032);g.render();g.echoAction(2);
    }
    assert.equal(g.echoBeat,-1);g.echoAction(3);
  }
  assert.equal(count,34);assert.equal(actors.size,4);
  assert.equal(JSON.stringify(g.state),before);
});

test('Théâtre · le billet d’Éloi et le premier matin suivent les décisions',()=>{
  const g=atelier();
  for(const [field,scene,variants] of [['maison',2,['public','private']],['fin',4,['libre','gardien','sans_masque']]]){
    const lines=variants.map(value=>{
      if(field==='maison'){
        delete g.state.flags.house13_public;
        g.state.flags['house13_'+value]=true;
      }else g.state.ending=value;
      const s=g.echoScripts()[scene];
      assert.ok(s.open);
      return JSON.stringify(s.lines);
    });
    assert.equal(new Set(lines).size,variants.length);
  }
});

test('Voix · seules les voix françaises locales sont jouées, même si elles arrivent tard',()=>{
  const {api,voices,played,local,output}=speech(),g=atelier(new Map(),api);
  g.echoAction(2);g.voice.sync(g,.03);
  assert.equal(played.length,0);
  voices.push(local);output.change();
  for(let i=0;i<4;i++)g.voice.sync(g,.03);
  assert.equal(played.length,1);assert.equal(played[0].voice,local);
  assert.equal(played[0].text,g.spokenLine().text);
  g.echoAction(2);g.voice.sync(g,.03);assert.equal(output.stops,1);
  played[0].onend();
  assert.equal(g.voice.current,played[1]);
  g.echoAction(0);g.voice.sync(g,.03);
  assert.equal(output.stops,2);assert.equal(g.voice.current,null);
});

test('Voix · la préférence persiste sans interrompre les sous-titres ou la navigation',()=>{
  const {api,voices,local,output,played}=speech(),storage=new Map();
  voices.push(local);
  const g=atelier(storage,api);
  g.echoAction(2);g.voice.sync(g,.01);g.voice.toggle();
  assert.equal(output.stops,1);assert.equal(storage.get('veilbound_spoken_v1'),'off');
  const next=atelier(storage,api);next.echoAction(2);next.voice.sync(next,.01);
  assert.ok(next.spokenLine().text);assert.equal(played.length,1);
  next.voice.toggle();next.voice.sync(next,.01);
  assert.equal(played.length,2);
  assert.equal(storage.get('veilbound_spoken_v1'),'on');
});

test('Voix · un moteur vocal indisponible ne bloque ni le prologue ni la Tisseuse',()=>{
  const {api,voices,local,output}=speech();
  voices.push(local);output.speak=()=>{throw Error('audio unavailable');};
  const g=launch(new Map(),api);
  g.newGame();g.voice.sync(g,.03);assert.equal(g.voice.current,null);
  assert.ok(g.spokenLine().text);g.finishIntro();g.voice.sync(g,.03);
  assert.equal(g.mode,'dialogue');assert.equal(g.spokenLine().actor,0);
  g.closeDialogue();g.voice.sync(g,.03);assert.equal(g.spokenLine(),null);
});

test('Pause · le suivi facultatif respecte les 37 étapes et la séparation des cycles',()=>{
  const g=atelier();
  const stats=()=>JSON.parse(JSON.stringify(g.extraProgress()));
  assert.deepEqual(stats(),[['Duos',0,28],['Caveaux',0,6],['Théâtre',1,8],['Témoins',0,5],['Refuges',0,7],['Éloi',0,1]]);
  Object.assign(g.state.flags,{style_duo_01:true,echo_city:true,vault_city:true,house13_private:true});
  assert.deepEqual(stats().map(r=>r[1]),[1,1,2,1,0,1]);
  assert.equal(g.progress().done,0);assert.equal(g.progress().total,37);
  assert.equal(g.threadHint('city'),'');
  g.state.cycle=1;
  assert.match(g.threadHint('city'),/Vaincre/);
  g.state.flags.boss_city=true;
  assert.match(g.threadHint('city'),/faubourg/);
  g.state.flags.eclipse_city=true;
  assert.match(g.threadHint('city'),/retrouvé/);
  assert.deepEqual(stats().at(-1),['Fils',1,6]);
  g.mode='pause';g.update(.016);g.render();
  g.openAtlas();g.selectRegion(1);g.update(.016);g.render();
});

test('Fin · une erreur de stockage ne promet aucune Éclipse au titre',()=>{
  const storage=new Map(),g=atelier(storage);
  g.state.flags.finalDefeated=true;
  storage.set=()=>{throw Error('quota');};
  g.finishEnding('libre');g.render();
  assert.equal(g.ending.saved,false);
  assert.ok(!launch(storage).titleOptions().includes('NOUVELLE PARTIE +'));
});

test('Voix · la liste des voix peut être inaccessible au premier lancement',()=>{
  const {api,output}=speech();
  output.getVoices=()=>{throw Error('unavailable');};
  const g=atelier(new Map(),api);
  g.echoAction(2);g.voice.sync(g,.016);g.render();
  assert.ok(g.spokenLine().text);
  assert.equal(g.voice.current,null);
});
