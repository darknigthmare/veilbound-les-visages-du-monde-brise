import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from './helpers.mjs';

const window={};
vm.runInNewContext(read('rendering.js'),{window});
const {Spray}=window.VeilRender;

test('Gerbes · le mouvement soulève la matière vers l’arrière et le choc projette vers l’avant',()=>{
  for(const kind of ['water','dust','forge','leaf','spark']){
    const spray=new Spray();
    spray.emit(kind,70,42,1,0);
    assert.ok(spray.items.length);
    assert.ok(spray.items.every(p=>kind==='spark'?p.vx>0:p.vx<0));
    spray.update(0);
    assert.ok(spray.items.every(p=>!p.age&&!p.z));
    spray.update(.08,.4);
    assert.ok(spray.items.every(p=>p.z>0&&Number.isFinite(p.x+p.y+p.z)));
    spray.update(1.7);
    assert.equal(spray.items.length,0);
  }
});

test('Gerbes · l’eau retombe en cercles fixes et les étincelles rebondissent une fois',()=>{
  for(const kind of ['water','forge','spark']){
    const spray=new Spray();
    spray.emit(kind,20,30);
    const p=spray.items[0],h=p.flight,v=p.vz;
    spray.update(h);
    assert.ok(spray.items.includes(p));
    assert.equal(p.z,0);
    if(kind==='water'){
      assert.ok(p.ripple);
      const x=p.x,y=p.y;
      spray.update(.12,.8);
      assert.equal(p.x,x);assert.equal(p.y,y);
    }else{
      assert.ok(p.bounced&&p.vz>0&&p.vz<v);
    }
    spray.update(p.flight);
    assert.ok(!spray.items.includes(p));
  }
});

test('Gerbes · pas de temps et vent cohérents au franchissement du sol',()=>{
  const big=new Spray(),small=new Spray();
  for(const kind of ['water','leaf','spark']){
    big.emit(kind,40,44);small.emit(kind,40,44);
  }
  big.update(.42,.85);
  for(let i=0;i<42;i++)small.update(.01,.85);
  assert.equal(big.items.length,small.items.length);
  assert.ok(big.items.some(p=>p.ripple));
  assert.ok(big.items.some(p=>p.bounced));
  big.items.forEach((p,i)=>{
    const q=small.items[i];
    for(const key of ['x','y','z','age','vz'])assert.ok(Math.abs(p[key]-q[key])<1e-8,key);
  });
});

test('Gerbes · les impacts restent prioritaires dans une foule et le changement de carte vide le lot',()=>{
  const spray=new Spray();
  for(let i=0;i<50;i++)spray.emit('dust',0,0);
  assert.equal(spray.items.length,96);
  spray.emit('spark',5,4);
  const hits=spray.items.filter(p=>p.kind==='spark');
  for(let i=0;i<50;i++)spray.emit('water',8,7);
  assert.equal(spray.items.length,96);
  assert.ok(hits.length&&hits.every(p=>spray.items.includes(p)));
  assert.ok(!spray.items.some(p=>p.kind==='dust'));
  spray.clear();
  assert.equal(spray.items.length,0);
});

test('Gerbes · tracé sans changement de simulation et restauration du contexte 2D',()=>{
  const spray=new Spray();
  for(const kind of ['dust','leaf','spark','water','forge'])spray.emit(kind,60,30);
  spray.update(.12,-.2);
  const initial=JSON.stringify(spray.items);
  let balance=0,strokes=0;
  const finite=(...args)=>assert.ok(args.every(Number.isFinite));
  const ctx={globalAlpha:.8,save(){balance++;},restore(){balance--;},beginPath(){},ellipse:finite,
    moveTo:finite,lineTo:finite,fillRect:finite,stroke(){strokes++;},fill(){}};
  spray.draw(ctx);
  assert.equal(balance,0);assert.ok(strokes>0);
  assert.equal(JSON.stringify(spray.items),initial);
});
