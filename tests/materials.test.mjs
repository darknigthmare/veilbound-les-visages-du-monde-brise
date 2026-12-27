import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './helpers.mjs';
import { launch } from './runtime-helper.mjs';

const window={};
vm.runInNewContext(read('rendering.js'),{window,document:{getElementById:()=>null}});
const {LightPass,emitters}=window.VeilRender;

function hub(){
  const game=launch();
  game.newGame();game.finishIntro();game.closeDialogue();
  game.scene={lights:[]};
  return game;
}

test('Relief · un seul calcul par atlas et contexte, même au changement de carte',()=>{
  const pass=new LightPass(false),sources=[],targets=[],draws=[];
  pass.bake={u:{paint:'atlas'}};
  pass.limit=4096;
  pass.gl={
    createFramebuffer:()=>({}),useProgram(){},activeTexture(){},viewport(){},
    texImage2D(...args){if(args.length===6)sources.push(args.at(-1));},
    drawArrays(...args){draws.push(args.at(-1));},deleteFramebuffer(){},
    uniform1i(){},getError:()=>0,NO_ERROR:0,bindBuffer(){},bufferData(){},
  };
  pass.target=(fb,unit,w,h)=>targets.push([unit,w,h]);
  const img={naturalWidth:1024,naturalHeight:512},art={floors:img,walls:{...img}};
  const map={w:1,h:1,tiles:[['#']]},base={width:40,height:40};
  const game={enemies:[],map,scene:{base,props:[]}};
  pass.upload(game,art);
  const next={...base};game.scene={base:next,props:[]};
  pass.upload(game,art);
  assert.deepEqual(targets,[[6,1024,512],[7,1024,512]]);
  assert.deepEqual(draws,[3,3]);
  assert.deepEqual(sources,[art.floors,art.walls,base,next]);
  pass.baked=false; // Nouveau contexte WebGL, tous les atlas doivent être recalculés.
  pass.upload(game,art);
  assert.equal(draws.length,4);
});

test('Halo · le don module la lumière du masque, le mouvement réduit conserve sa couleur fixe',()=>{
  const g=hub(),a=new Float32Array(6),p=g.player;
  const hero=()=>{
    assert.equal(emitters(g,'#61c5c8',a,0,0,2000,2000),1);
    return [...a];
  };
  const rest=hero();
  assert.deepEqual(rest.slice(0,2),[p.x,p.y-10]);
  assert.ok(rest[5]>rest[4]&&rest[4]>rest[3]);
  p.lastPower=0;
  const pulse=hero();
  assert.ok(pulse[2]>rest[2]&&pulse[5]>rest[5]);
  g.reducedMotion=true;
  assert.deepEqual(hero(),rest);
  g.reducedMotion=false;p.lastPower=.6;
  assert.deepEqual(hero(),rest);
});

test('Halo · sélection des portails actifs, objets restants et tirs amis visibles',()=>{
  const g=hub(),a=new Float32Array(6*64);
  const count=()=>emitters(g,'#7e6d96',a,0,0,2000,2000);
  const start=count();
  g.state.flags.boss_city=true;
  assert.equal(count(),start+1);
  g.map.entities.push({type:'pickup',id:'essai',x:35,y:35},{type:'shrine',x:72,y:75});
  assert.equal(count(),start+3);
  g.state.collected.essai=true;
  assert.equal(count(),start+2);
  const shot={owner:'player',x:70,y:50,r:5,color:'#ffffff'};
  g.projectiles.push(shot,{...shot,owner:'enemy'},{...shot,x:3400},{...shot,remove:true});
  assert.equal(count(),start+3);
  g.projectiles.push(...Array(90).fill(shot));
  assert.equal(count(),64);
  assert.ok(a.every(Number.isFinite));
  assert.equal(a[0],g.player.x);
  assert.equal(g.projectiles.length,94);
});
