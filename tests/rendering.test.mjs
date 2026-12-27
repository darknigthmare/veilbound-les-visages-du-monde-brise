import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './helpers.mjs';
import { launch } from './runtime-helper.mjs';

function environment(storage=new Map()){
  const handlers={},fields={graphics:{addEventListener:(name,f)=>handlers[name]=f},'graphics-info':{}};
  const window={};
  const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
  const document={getElementById:id=>fields[id]};
  vm.runInNewContext(read('rendering.js'),{window,localStorage,document});
  return {api:window.VeilRender,fields,handlers};
}
function game(){
  const {api}=environment();
  const g=launch(new Map(),{VeilRender:api});
  g.newGame();g.finishIntro();g.closeDialogue();
  return g;
}
test('Éclairage · préférences distinctes des parties et repli en l’absence de WebGL',()=>{
  const storage=new Map(),{api,fields,handlers}=environment(storage);
  const a=new api.LightPass(false);
  assert.equal(a.level,'fine');
  assert.equal(a.render({scene:{}},{}),false);
  assert.equal(a.state,'failed');
  assert.match(fields['graphics-info'].textContent,/classique/);
  fields.graphics.value='classic';handlers.change();
  assert.equal(a.render({scene:{}},{}),false);
  const b=new api.LightPass(true);
  assert.equal(b.mode,'classic');
  b.select('inconnu');assert.equal(b.mode,'classic');
  b.select('auto');assert.equal(b.level,'eco');
  assert.deepEqual([...storage.keys()],['veilbound_lighting_v1']);
});

test('Éclairage · les ralentissements durables seuls déclenchent un palier automatique',()=>{
  const {api}=environment(),p=new api.LightPass(false);
  const frames=(n,dt)=>{for(let i=0;i<n;i++)p.budget(dt);};
  frames(90,.06);frames(90,.016);frames(180,1.2);
  assert.equal(p.level,'fine');
  frames(180,.04);assert.equal(p.level,'eco');
  frames(180,.05);assert.equal(p.level,'classic');
  p.select('fine');frames(600,.08);assert.equal(p.level,'fine');
  p.select('auto');assert.equal(p.level,'fine');
});

test('Ombres · carte des matières, fusion des murs et mise à jour des obstacles',()=>{
  const {api}=environment(),map={w:4,h:2,tiles:['##~B','...#'].map(row=>[...row])};
  const data=api.describe(map,{props:[{x:60,y:70,size:80,key:'monuments'}]});
  assert.deepEqual([...data.cells],[255,255,128,0,0,0,0,255]);
  assert.deepEqual([...data.fixed.slice(0,6)],[40,20,40,20,45,0]);
  assert.equal(data.fixed.length,3*6);
  assert.equal(data.mutable.length,1);
  const l=new api.LightPass(false),calls=[];
  l.gl={bindBuffer(){},bufferSubData(...args){calls.push(args);}};
  l.data=data;l.rows=new Float32Array(180);
  const s={x:22,y:20,health:1},g={map,player:{x:7,y:45},bossActive:{arena:{pillars:[s]}},enemies:[],state:{flags:{}}};
  assert.equal(l.objects(g),6);
  map.tiles[0][3]='.';s.health=0;
  assert.equal(l.objects(g),4);
  assert.equal(calls[1][1],data.fixed.byteLength);
  assert.equal(calls[1][4],6);
});

test('Ombres · éviter les prismes lointains mais conserver les deux sens de projection',()=>{
  const {api}=environment(),l=new api.LightPass(false);
  const a=[-226,60,8,6,80,0],b=[350,60,8,6,80,0];
  l.data={fixed:Float32Array.from([...a,...b,420,500,35,25,25,1]),mutable:[]};
  l.gl={bindBuffer(){},bufferSubData(){}};l.rows=new Float32Array(24);
  const g={player:{x:50,y:45},enemies:[],map:{}};
  assert.equal(l.objects(g,0,0,100,100,1,0),2);
  assert.equal(l.rows[0],-226);assert.equal(l.omitted,2);
  assert.equal(l.objects(g,0,0,100,100,-1.2,0),2);assert.equal(l.rows[0],350);
  assert.equal(l.objects(g,0,0,100,100,0,0),1);assert.equal(l.rows[0],50);
});
test('Matières · les sept cartes tiennent dans un lot et conservent leurs données',()=>{
  const g=game(),{api}=environment();
  for(const id of ['hub','city','forest','marsh','forge','archives','palace']){
    g.enterMap(id);if(g.dialogue)g.closeDialogue();
    const before=JSON.stringify(g.map.tiles),data=api.describe(g.map,{props:[]});
    assert.equal(data.cells.length,g.map.w*g.map.h);
    assert.ok(data.fixed.length>0&&data.fixed.length%6===0);
    assert.ok(data.fixed.every(Number.isFinite));
    assert.equal(JSON.stringify(g.map.tiles),before);
    for(let i=0;i<data.cells.length;i++){
      const tile=g.map.tiles[Math.floor(i/g.map.w)][i%g.map.w];
      assert.equal(data.cells[i],tile==='#'?255:tile==='~'?128:0);
    }
    g.render();
    assert.equal(g.lit,false);
  }
});
test('Gerbes · terrain, pause, mouvement réduit et changement de carte',()=>{
  const g=game(),axis={x:1,y:0};
  g.footstep(axis);assert.equal(g.spray.items[0].kind,'dust');
  g.mode='pause';const before=JSON.stringify(g.spray.items);g.update(.02);
  assert.equal(JSON.stringify(g.spray.items),before);
  g.mode='playing';g.enterMap('forest');g.closeDialogue();
  assert.equal(g.spray.items.length,0);
  g.sky=g.climate();g.footstep(axis);assert.equal(g.spray.items[0].kind,'leaf');
  g.reducedMotion=true;g.update(.02);g.footstep(axis);assert.equal(g.spray.items.length,0);
  g.reducedMotion=false;g.sky.rain=true;g.footstep(axis);assert.equal(g.spray.items[0].kind,'water');
  g.enterMap('forge');g.closeDialogue();g.sky=g.climate();g.player.startDash();
  assert.equal(g.spray.items[0].kind,'forge');
});
