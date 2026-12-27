(() => {
'use strict';

// Gerbes locales en coordonnées monde. La hauteur se projette vers le haut de l’écran.
class Spray {
  constructor(){
    this.items=[];
    this.seed=14737;
    // Nombre, priorité, vitesse au sol, impulsion verticale, gravité et prise au vent.
    this.presets={
      dust:  [5,0,45,38,116,100],
      leaf:  [6,0,55,80,170,76],
      water: [9,1,79,118,490,16],
      forge: [7,1,76,105,410,35],
      spark: [12,2,132,116,465,18],
    };
  }
  random(){
    // Les effets ne consomment jamais l’aléatoire des ennemis ou des butins.
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
    return this.seed/4294967296;
  }
  clear(){this.items.length=0;}
  emit(kind,x,y,dx=0,dy=0){
    if(!Object.hasOwn(this.presets,kind)||!Number.isFinite(x+y+dx+dy))return;
    const [count,priority,speed,lift,gravity,drift]=this.presets[kind];
    const axis=Math.atan2(dy,dx)+(kind==='spark'?0:Math.PI);
    const cone=dx||dy?(kind==='spark'?2.9:2.55):2*Math.PI;
    const list=this.items;
    for(let i=0;i<count;i++){
      if(list.length===96){
        // Remplacer d’abord la plus ancienne gerbe de priorité minimale.
        let slot=-1;
        for(let j=0;j<list.length;j++){
          if(list[j].priority>priority||slot>=0&&list[j].priority>=list[slot].priority)continue;
          slot=j;
          if(!list[j].priority)break;
        }
        if(slot<0)return;
        list.splice(slot,1);
      }
      const a=axis+((i+this.random())/count-.5)*cone;
      const v=speed*(.48+.65*this.random()),vz=lift*(.56+.61*this.random());
      const size=.85+this.random()*1.25;
      list.push({kind,priority,x:x+this.random()*8-4,y:y+this.random()*3-1.5,
        z:0,vz,gravity,drift,vx:v*Math.cos(a),vy:v*Math.sin(a)*.64,
        size,phase:a,age:0,flight:2*vz/gravity,bounced:false,ripple:false});
    }
  }
  update(dt,wind=0){
    if(!(dt>0))return;
    if(dt>=2){this.clear();return;}
    wind=Number.isFinite(wind)?Math.max(-1,Math.min(1,wind)):0;
    const list=this.items;
    let keep=0;
    for(const p of list){
      let step=dt;
      // Franchir le contact au temps exact, même si deux images sont éloignées.
      while(step>0){
        const h=Math.min(step,p.flight-p.age);
        if(!p.ripple){
          p.x+=(p.vx+.5*wind*p.drift*h)*h;
          p.vx+=wind*p.drift*h;p.y+=p.vy*h;
          p.z=Math.max(0,p.z+(p.vz-.5*p.gravity*h)*h);
          p.vz-=p.gravity*h;
        }
        p.age+=h;step-=h;
        if(p.age<p.flight)break;
        if(p.kind==='water'&&!p.ripple){
          p.ripple=true;p.age=0;p.flight=.23;p.z=0;
        }else if((p.kind==='spark'||p.kind==='forge')&&!p.bounced){
          p.bounced=true;p.age=0;p.z=0;p.vz*=-.34;
          p.vx*=.53;p.vy*=.53;p.flight=2*p.vz/p.gravity;
        }else break;
      }
      if(p.age<p.flight)list[keep++]=p;
    }
    list.length=keep;
  }
  draw(ctx){
    if(!this.items.length)return;
    ctx.save();ctx.lineCap='round';
    const opacity=ctx.globalAlpha;
    for(const p of this.items){
      const x=p.x,y=p.y-p.z,q=p.age/p.flight,r=p.size;
      ctx.globalAlpha=opacity*(1-.5*q);
      ctx.beginPath();
      if(p.ripple){
        ctx.globalAlpha=opacity*.52*(1-q);
        ctx.strokeStyle='#c3f4fd';ctx.lineWidth=.85;
        ctx.ellipse(x,y,1+7*r*q,.6+3*r*q,0,0,Math.PI*2);ctx.stroke();
      }else if(p.kind==='dust'){
        ctx.globalAlpha=opacity*.38*(1-q);
        ctx.fillStyle='#edcfaa';ctx.ellipse(x,y,r*(2+3*q),r*(1+2*q),0,0,Math.PI*2);ctx.fill();
      }else if(p.kind==='leaf'){
        const spin=p.phase+p.age*8;
        ctx.globalAlpha=opacity*(1-q*q);
        ctx.fillStyle=Math.cos(spin)>0?'#e4ba70':'#a9be70';
        ctx.ellipse(x+3*Math.sin(spin),y,r*2.7,r*(.3+Math.abs(Math.cos(spin))),spin,0,Math.PI*2);ctx.fill();
      }else{
        const water=p.kind==='water',tail=water?.029:.045;
        ctx.moveTo(x,y);ctx.lineTo(x-p.vx*tail,y-(p.vy-p.vz)*tail);
        ctx.strokeStyle=water?'#78d8ea':p.bounced?'#e45b2a':'#ffa23d';
        ctx.lineWidth=r;ctx.stroke();
        ctx.fillStyle=water?'#e8ffff':'#fff4b8';ctx.fillRect(x-r*.65,y-r*.65,r*1.3,r*1.3);
      }
    }
    ctx.restore();
  }
}

// Soleil et matières de Velmora. Le repère monde, en pixels, reste celui du jeu 2D.
const fullScreen=(flip=false)=>`#version 300 es
out vec2 uv;
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  uv=vec2(p.x,${flip?'1.-p.y':'p.y'});
  gl_Position=vec4(2.*p-1.,0.,1.);
}`;

// Le soleil voit le monde suivant une projection orthographique oblique.
// Un prisme par instance. Chaque face latérale et le toit écrivent dans la profondeur.
const casterVertex=`#version 300 es
layout(location=0) in vec4 footprint;
layout(location=1) in vec2 shape;
uniform vec4 view;
uniform vec2 castDir;
const int tri[9]=int[9](0,1,2,2,1,3,2,3,4);
void main(){
  int i=tri[gl_VertexID%9];
  int edge=gl_VertexID/9+(i&1);
  vec2 d=vec2(cos(float(edge)*.78539816),sin(float(edge)*.78539816));
  d=mix(d/max(abs(d.x),abs(d.y)),d,shape.y);
  float z=i<2?0.:shape.x;
  vec2 world=footprint.xy+(i==4?vec2(0.):d*footprint.zw)+castDir*z;
  vec2 lightUV=(world-view.xy+160.)/(view.zw+320.);
  gl_Position=vec4(lightUV*2.-1.,1.-z/128.,1.);
}`;
const casterFragment=`#version 300 es
precision highp float;
void main(){}`;

const atmosphere=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec2 uv;
out vec4 field;
uniform sampler2DShadow depthMap;
uniform vec4 view;
uniform vec2 castDir;
uniform vec4 air; // densité, vent, temps et jour
uniform int samples;
float sun(vec2 p,float h){
  return texture(depthMap,vec3((p+castDir*h-view.xy+160.)/(view.zw+320.),1.-(h+1.6)/256.));
}
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 b=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(hash(b),hash(b+vec2(1,0)),u.x),mix(hash(b+vec2(0,1)),hash(b+1.),u.x),u.y);
}
void main(){
  vec2 p=view.xy+uv*view.zw;
  float visible=.25*(sun(p+vec2(1.45,0.),0.)+sun(p-vec2(1.45,0.),0.)+
                     sun(p+vec2(0.,1.45),0.)+sun(p-vec2(0.,1.45),0.));
  // Intégrer la lumière transmise à plusieurs hauteurs sur le trajet vers la caméra.
  float jitter=hash(floor(p*.24)),lit=0.;
  float altitude=112./float(samples);
  for(int i=0;i<10;i++){
    if(i>=samples)break;
    float h=(float(i)+.25+.5*jitter)*altitude;
    lit+=sun(p+vec2(0.,h*.39),h)*exp(-h*.009);
  }
  lit=lit*1.57/float(samples);
  vec2 drift=vec2(air.z*3.+air.y*9.,air.z*.9);
  float mist=noise((p+drift)*.006)+.43*noise((p-drift)*.018);
  // Des ouvertures de la canopée et de la voûte découpent les rais.
  float lateral=(p.x-p.y*(castDir.x*.48+.21))+air.y*6.;
  float opening=noise(vec2(lateral*.0073,2.38))*.7+.3*noise(vec2(lateral*.037,4.41));
  float windowLight=smoothstep(.49,.74,opening);
  float veil=noise(vec2(lateral*.134,6.42));
  float shafts=windowLight*lit*(.53+.47*mist)*(.62+.52*veil);
  // Diffusion simple de Rayleigh et de Mie (phase de Henyey-Greenstein).
  float mu=clamp(dot(normalize(vec3(-castDir,1.)),normalize(vec3((uv-.5)*vec2(.8,.42),.94))),-.99,.99);
  float g=.58;
  float phaseR=.75*(1.+mu*mu);
  float phaseM=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
  float depth=(.32+.68*(1.-uv.y))*(.54+.48*mist);
  float opacity=1.-exp(-air.x*depth);
  field=vec4(visible,clamp(shafts*(.84+.085*phaseM),0.,1.),opacity*phaseR,opacity*min(3.,phaseM)*lit);
}`;

// Une passe par atlas, au premier chargement. Le relief est estimé d’après la
// peinture. Les voisins du filtre de Sobel ne traversent jamais une autre case.
const bakeFragment=`#version 300 es
precision highp float;
uniform sampler2D paint;
out vec4 surface;
float heightAt(ivec2 p,ivec2 lo,ivec2 hi){
  return dot(texelFetch(paint,clamp(p,lo,hi),0).rgb,vec3(.2126,.7152,.0722));
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(paint,0)/ivec2(4,2);
  ivec2 lo=p/size*size,hi=lo+size-1;
  float a=heightAt(p+ivec2(-1,-1),lo,hi),b=heightAt(p+ivec2(0,-1),lo,hi);
  float c=heightAt(p+ivec2(1,-1),lo,hi),d=heightAt(p+ivec2(-1,0),lo,hi);
  float e=heightAt(p,lo,hi),f=heightAt(p+ivec2(1,0),lo,hi);
  float g=heightAt(p+ivec2(-1,1),lo,hi),h=heightAt(p+ivec2(0,1),lo,hi);
  float i=heightAt(p+ivec2(1,1),lo,hi);
  vec2 slope=vec2(c+2.*f+i-a-2.*d-g,g+2.*h+i-a-2.*b-c);
  vec3 n=normalize(vec3(-slope*.56,1.));
  float grain=abs(e-.25*(b+d+f+h));
  float roughness=clamp(.68-.52*e+min(.3,grain*3.+length(slope)*.07),.19,.94);
  surface=vec4(n*.5+.5,roughness);
}`;

// Seules les sources magiques et les lampes alimentent le halo. Ce tampon
// ne contient jamais les éclats de l’interface ni les indications de danger.
const emissionVertex=`#version 300 es
layout(location=0) in vec3 disk;
layout(location=1) in vec3 energy;
uniform vec4 view;
out vec2 radius;
out vec3 flux;
void main(){
  radius=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  flux=energy;
  vec2 uv=(disk.xy+disk.z*radius-view.xy)/view.zw;
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const emissionFragment=`#version 300 es
precision highp float;
in vec2 radius;
in vec3 flux;
out vec4 color;
void main(){
  float edge=max(0.,1.-dot(radius,radius));
  color=vec4(flux*edge*edge,1.);
}`;
const blurFragment=`#version 300 es
precision highp float;
in vec2 uv;
uniform vec2 stepUV;
uniform sampler2D sourceMap;
out vec4 color;
void main(){
  color=.227027*texture(sourceMap,uv);
  color+=.316216*(texture(sourceMap,uv-1.384615*stepUV)+texture(sourceMap,uv+1.384615*stepUV));
  color+=.070270*(texture(sourceMap,uv-3.230769*stepUV)+texture(sourceMap,uv+3.230769*stepUV));
}`;

// La couche peinte garde les gravures et l’occlusion de contact. L’atlas de couleur
// et la grille des matériaux sont indépendants des ombres et du ciel dynamiques.
const surfaceFragment=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D ground;
uniform sampler2D walls;
uniform sampler2D detail;
uniform sampler2D tiles;
uniform sampler2D lightMap;
uniform sampler2D groundNormals;
uniform sampler2D wallNormals;
uniform sampler2D bloom;
uniform vec4 bloomView;
uniform vec4 view;
uniform vec2 castDir;
uniform vec4 air;
uniform vec3 tint;
uniform vec4 keyLight; // centre, intensité, chaleur
uniform vec2 worldSize;
uniform int region;
uniform float danger;
uniform float wet;
vec3 linearRGB(vec3 x){return x*x;}
vec3 film(vec3 x){
  // Épaule filmique et pied doux, en lumière linéaire avant retour écran.
  x=max(x,vec3(0.));
  vec3 curve=x*(2.51*x+.03)/(x*(2.43*x+.59)+.14);
  return sqrt(clamp(mix(curve,x/(x+.84),.30),0.,1.));
}
vec2 atlas(int id,vec2 p){
  vec2 cell=vec2(id%4,id/4);
  return (cell+clamp(fract(p/160.),.003,.997))*vec2(.25,.5);
}
vec3 diffuseLeaf(vec2 t,vec4 field){
  // Diffusion latérale de l’éclairement incident entre fibres voisines.
  vec2 u=normalize(castDir)*vec2(1./view.z,1./view.w);
  vec2 v=vec2(-u.y*view.w/view.z,u.x*view.z/view.w);
  float nearLight=texture(lightMap,t+u*5.).r+texture(lightMap,t-u*5.).r+
                  texture(lightMap,t+v*5.).r+texture(lightMap,t-v*5.).r;
  float farLight=texture(lightMap,t-u*14.).r+texture(lightMap,t+u*14.).r;
  return mix(vec3(field.r),mix(vec3(nearLight*.25),vec3(farLight*.5),vec3(.35,.52,.08)),vec3(.54,.79,.24));
}
void main(){
  vec2 p=view.xy+uv*view.zw;
  if(any(lessThan(p,vec2(0.)))||any(greaterThanEqual(p,worldSize))){color=vec4(0.);return;}
  vec2 st=p/worldSize;
  float kind=texture(tiles,st).r;
  bool stone=kind>.9,water=kind>.45&&!stone;
  int id=water?7:region;
  vec2 ripple=water?sin(p.yx*vec2(.079,.095)+air.z*vec2(1.48,1.18)):vec2(0.);
  vec2 coord=atlas(id,p+ripple*1.48);
  vec3 paint=stone?texture(walls,coord).rgb:texture(ground,coord).rgb;
  vec4 relief=stone?texture(wallNormals,coord):texture(groundNormals,coord);
  vec3 albedo=linearRGB(paint);
  vec3 base=linearRGB(texture(detail,st).rgb);
  vec4 light=texture(lightMap,uv);
  vec3 normal=normalize(relief.rgb*2.-1.+vec3(ripple*vec2(.11,.16),0.));
  float rough=relief.a*(water?.39:1.-.22*wet);
  vec3 sunDir=normalize(vec3(-castDir,1.));
  float strength=air.w;
  float warm=keyLight.w;
  vec3 sun=mix(vec3(.23,.48,1.),mix(vec3(1.07,1.,.91),vec3(1.48,.76,.32),warm),smoothstep(.0,.63,strength));
  vec3 ambient=mix(vec3(.42,.56,1.),vec3(.82,.86,1.02),strength);
  float vis=stone?.87:light.r;
  vec3 direct=vec3(vis);
  float organic=!stone&&!water&&(region==2||region==3)?smoothstep(.004,.1,paint.g-paint.b)*smoothstep(.07,.24,paint.g):0.;
  if(organic>0.){
    vec3 scatter=diffuseLeaf(uv,light);
    direct=mix(direct,scatter,organic);
    // Les bords minces transmettent davantage le contre-jour vert doré.
    albedo+=vec3(.077,.125,.024)*organic*max(scatter.g-vis,0.)*(1.-paint.g);
  }
  float diffuse=max(0.,dot(normal,sunDir));
  float ndh=max(0.,dot(normal,normalize(sunDir+vec3(0,0,1))));
  vec3 room=water?albedo:mix(base,albedo,stone?.30:.23);
  vec2 delta=keyLight.xy-p;
  float lantern=exp(-dot(delta,delta)*.000060)*keyLight.z;
  float reflected=pow(ndh,mix(90.,6.,sqrt(rough)))*(1.56-rough)*(water?.064:stone?.017:.007);
  vec3 local=vec3(1.23,.81,.39)*lantern*(.45+.65*max(0.,dot(normal,normalize(vec3(delta,65.)))));
  vec3 illumination=ambient*(.52+.30*strength)+sun*direct*(.44+.92*strength)*(.42+.75*diffuse)+local;
  vec3 hdr=room*illumination+sun*reflected*vis;
  float reduce=mix(1.,.5,danger);
  vec2 glowUV=(p-bloomView.xy)/bloomView.zw;
  hdr+=texture(bloom,glowUV).rgb*(.108-.033*rough)*reduce;
  if(water){
    float caustic=pow(max(0.,1.-abs(ripple.x+ripple.y)),9.);
    hdr+=vec3(.03,.17,.19)*caustic*(.4+.6*vis);
    // Reflet du ciel à incidence rasante. Les sources colorées s’étirent vers
    // la caméra et se brisent sur la normale locale, y compris au bord de l’eau.
    vec3 eye=vec3(0.,.8,.6);
    vec3 reflectedDir=reflect(-eye,normal);
    float incidence=1.-clamp(dot(normal,eye),0.,1.);
    float fresnel=.026+.44*pow(incidence,5.);
    vec3 sky=mix(sun*.48,ambient*.58,clamp(reflectedDir.z,0.,1.));
    sky*=.28+.57*strength+.15*vis;
    vec2 offset=normal.xy*vec2(25.,15.)+vec2(0.,-33.);
    vec3 streak=texture(bloom,glowUV+offset/bloomView.zw).rgb;
    streak+=.52*texture(bloom,glowUV+1.8*offset/bloomView.zw).rgb;
    hdr=mix(hdr,sky,fresnel)+streak*(.13+.16*incidence)*(1.-rough)*reduce;
  }
  vec3 haze=mix(vec3(.28,.42,.76),tint,.50);
  vec3 airmass=(haze*vec3(.33,.56,1.)*light.b*.21+sun*light.a*.048)*reduce*(.41+.59*strength);
  float rayWeight=(.024+.161*strength)*(.14+.86*(1.-uv.y))*reduce;
  // Les gouttes au sol réfléchissent la source la plus proche sous une averse.
  if(wet>.5&&air.z>0.&&!stone&&!water){
    vec2 cell=floor(p/48.);
    float seed=fract(dot(cell,vec2(.27471,.73517)));
    float q=fract(air.z*1.04+seed*19.);
    vec2 localUV=fract(p/48.)-vec2(.25+.5*seed,.25+.5*fract(seed*37.));
    float ring=abs(length(localUV*vec2(1.,2.85))-.24*q);
    hdr+=vec3(.042,.083,.11)*(1.-smoothstep(.006,.026,ring))*(1.-q)*step(.39,seed)*reduce;
  }
  hdr=hdr*(1.-light.b*.56)+airmass+mix(sun,tint,.24)*light.g*rayWeight;
  // Conserver les détails des ombres de l’illustration d’origine.
  vec3 finalRGB=mix(film(hdr*1.18),sqrt(max(room,vec3(0.))),.21);
  float night=(1.-smoothstep(.02,.48,strength))*(1.-clamp(lantern,0.,1.));
  finalRGB=mix(finalRGB,finalRGB*vec3(.75,.85,1.08)+vec3(.012,.017,.041),night);
  color=vec4(finalRGB,1.);
}`;

const qualityKey='veilbound_lighting_v1';
const modes=['auto','fine','eco','classic'];
const tones=[[1,.72,.44],[.57,.79,1],[.62,1,.53],[.37,1,.90],[1,.38,.16],[.73,.63,1],[1,.86,.54]];

function compile(gl,vs,fs){
  const program=gl.createProgram();
  try{
    for(const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const u={};
    const n=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);
    for(let i=0;i<n;i++){
      const {name}=gl.getActiveUniform(program,i);
      u[name]=gl.getUniformLocation(program,name);
    }
    return {program,u};
  }catch(error){gl.deleteProgram(program);throw error;}
}

// Un atlas de matériaux compact, des rangées de murs fusionnées et des volumes
// simplifiés. Les obstacles destructibles sont relus à chaque image.
function describe(map,scene){
  const cells=new Uint8Array(map.w*map.h);
  const fixed=[],mutable=[];
  for(let y=0;y<map.h;y++){
    let left=-1;
    for(let x=0;x<=map.w;x++){
      const tile=map.tiles[y][x];
      if(tile==='#'){
        cells[y*map.w+x]=255;
        if(left<0)left=x;
      }else if(left>=0){
        fixed.push((x+left)*20,y*40+20,(x-left)*20,20,45,0);
        left=-1;
      }
      if(tile==='~')cells[y*map.w+x]=128;
      if(tile==='B'||tile==='G')mutable.push({x,y});
    }
  }
  for(const a of scene.props){
    const r=a.size*(a.key==='monuments'?.206:.13);
    fixed.push(a.x,a.y-7,r,r*.65,a.size*.7,1);
  }
  return {cells,mutable,fixed:new Float32Array(fixed)};
}

// Une ligne par source visible. En cas de rafale le héros et les interactions
// gardent la priorité. Les tirs hostiles conservent leurs propres télégraphes.
function emitters(game,accent,rows,x,y,w,h){
  let at=0;
  const add=(cx,cy,r,color,strength)=>{
    if(at+6>rows.length||cx+r<x||cy+r<y||cx-r>x+w||cy-r>y+h)return;
    const rgb=parseInt(color.slice(1),16);
    rows[at++]=cx;rows[at++]=cy;rows[at++]=r;
    // Couleur sRGB de la source vers lumière linéaire.
    const power=strength/(255*255);
    rows[at++]=(rgb>>16)**2*power;
    rows[at++]=(rgb>>8&255)**2*power;
    rows[at++]=(rgb&255)**2*power;
  };
  const p=game.player;
  const pulse=game.reducedMotion?0:Math.max(0,1-p.lastPower/.55,p.transformFlash/p.ritualLength,p.dashTimer>0?.48:0);
  add(p.x,p.y-10,46+42*pulse,accent,.54+1.15*pulse);
  for(const e of game.map.entities){
    if(e.type==='portal'&&game.nodeUnlocked(e.target))add(e.x,e.y-18,62,e.color||'#e3c88a',.91);
    if(e.type==='shrine')add(e.x,e.y-24,46,'#ffdea4',.49);
    if(e.type==='pickup'&&!game.state.collected[e.id])add(e.x,e.y-4,27,'#ffbf74',.65);
  }
  for(const s of game.projectiles){
    if(!s.remove&&s.owner==='player')add(s.x,s.y,18+s.r*1.6,s.color==='#fff'?'#ffffff':s.color,.76);
  }
  for(const l of game.scene.lights)add(l.x,l.y,Math.min(48,.4*l.r),l.color,.31);
  return at/6;
}

class LightPass {
  constructor(touch){
    this.mode='auto';this.touch=touch;
    try{const mode=localStorage.getItem(qualityKey);if(modes.includes(mode))this.mode=mode;}catch{}
    this.surface=null;this.state='idle';this.frames=0;this.instances=0;
    this.menu=document.getElementById('graphics');
    this.info=document.getElementById('graphics-info');
    this.menu?.addEventListener('change',()=>this.select(this.menu.value));
    this.resetBudget();
    this.refresh();
  }
  nextMode(){
    this.select(modes[(modes.indexOf(this.mode)+1)%modes.length]);
  }
  resetBudget(){
    this.level=this.mode==='auto'?(this.touch?'eco':'fine'):this.mode;
    this.cost=0;this.count=0;this.slow=0;
  }
  select(mode){
    if(!modes.includes(mode))return;
    this.mode=mode;this.resetBudget();
    if(this.state==='failed'&&mode!=='classic'&&!this.gl)this.state='idle';
    try{localStorage.setItem(qualityKey,mode);this.temporary=false;}catch{this.temporary=true;}
    this.refresh();
  }
  refresh(){
    if(this.menu)this.menu.value=this.mode;
    if(!this.info)return;
    const label=this.level==='eco'?'léger':'détaillé';
    const reason=this.level==='classic'?'Rendu classique 2D.':
      this.state==='lost'?'Contexte graphique interrompu. Le rendu classique prend le relais.':
      this.state==='failed'?'WebGL 2 indisponible. Le rendu classique reste actif.':
      this.state==='idle'?'Éclairage '+label+' au prochain décor si WebGL 2 est disponible.':
      'Éclairage '+label+' actif sur WebGL 2.';
    this.info.textContent=reason+(this.mode==='auto'?' Le jeu réduit les effets en cas de ralentissement prolongé.':'')+
      (this.temporary?' Réglage temporaire.':'');
  }
  budget(seconds){
    if(this.mode!=='auto'||this.level==='classic'||!(seconds>0&&seconds<.3))return;
    this.cost+=seconds;
    if(++this.count<90)return;
    this.slow=this.cost/this.count>(this.level==='fine'?.032:.047)?this.slow+1:0;
    this.cost=0;this.count=0;
    if(this.slow>=2){
      this.level=this.level==='fine'?'eco':'classic';this.slow=0;this.refresh();
    }
  }
  init(){
    if(!window.WebGL2RenderingContext)throw Error('WebGL 2 absent');
    if(!this.surface){
      this.surface=document.createElement('canvas');
      this.surface.addEventListener('webglcontextlost',event=>{
        event.preventDefault();
        this.state='lost';this.scene=null;this.refresh();
      });
      this.surface.addEventListener('webglcontextrestored',()=>{
        this.state='idle';this.scene=null;this.resetBudget();this.refresh();
      });
    }
    const gl=this.gl=this.surface.getContext('webgl2',{
      alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:true,preserveDrawingBuffer:false
    });
    if(!gl||gl.isContextLost())throw Error('WebGL 2 non initialisé');
    this.shadow=compile(gl,casterVertex,casterFragment);
    // FBO orienté comme les données monde. Seule la composition finale retourne la verticale.
    this.haze=compile(gl,fullScreen(),atmosphere);
    this.material=compile(gl,fullScreen(true),surfaceFragment);
    this.bake=compile(gl,fullScreen(),bakeFragment);
    this.emission=compile(gl,emissionVertex,emissionFragment);
    this.blur=compile(gl,fullScreen(),blurFragment);
    this.emissionVA=gl.createVertexArray();
    gl.bindVertexArray(this.emissionVA);
    this.emitBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.emitBuffer);
    this.sources=new Float32Array(6*64);gl.bufferData(gl.ARRAY_BUFFER,this.sources.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
      gl.vertexAttribDivisor(i,1);
    }
    this.shadowVA=gl.createVertexArray();
    gl.bindVertexArray(this.shadowVA);
    this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i?2:4,gl.FLOAT,false,24,i*16);
      gl.vertexAttribDivisor(i,1);
    }
    gl.bindVertexArray(null);
    this.images=Array.from({length:10},(_,unit)=>{
      const texture=gl.createTexture();
      gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);
      for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
      for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,unit===3?gl.NEAREST:gl.LINEAR);
      return texture;
    });
    const target=gl.TEXTURE_2D;
    gl.activeTexture(gl.TEXTURE5);
    gl.texParameteri(target,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(target,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
    this.depth=gl.createFramebuffer();this.fog=gl.createFramebuffer();
    this.bloomTargets=[gl.createFramebuffer(),gl.createFramebuffer()];
    gl.useProgram(this.haze.program);gl.uniform1i(this.haze.u.depthMap,5);
    gl.useProgram(this.material.program);
    ['ground','walls','detail','tiles','lightMap'].forEach((name,unit)=>gl.uniform1i(this.material.u[name],unit));
    ['groundNormals','wallNormals','bloom'].forEach((name,i)=>gl.uniform1i(this.material.u[name],6+i));
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    this.layout=null;this.scene=null;this.baked=false;
    this.limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.failure=null;this.frames=0;
    this.state='ready';this.refresh();
  }
  target(fb,unit,w,h){
    const gl=this.gl;
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.images[unit],0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Surface de lumière indisponible');
  }
  resize(){
    const gl=this.gl,eco=this.level==='eco';
    // Les tampons de travail sont réutilisés au changement de carte.
    this.surface.width=eco?896:1280;this.surface.height=eco?504:720;
    this.depthSize=eco?512:1024;
    this.fieldW=eco?224:480;this.fieldH=eco?126:270;
    const t=gl.TEXTURE_2D,fb=gl.FRAMEBUFFER;
    gl.activeTexture(gl.TEXTURE5);
    gl.texImage2D(t,0,gl.DEPTH_COMPONENT24,this.depthSize,this.depthSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    gl.bindFramebuffer(fb,this.depth);
    gl.framebufferTexture2D(fb,gl.DEPTH_ATTACHMENT,t,this.images[5],0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    if(gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Profondeur indisponible');
    this.target(this.fog,4,this.fieldW,this.fieldH);
    this.glowW=eco?180:288;this.glowH=eco?110:176;
    this.bloomTargets.forEach((f,i)=>this.target(f,8+i,this.glowW,this.glowH));
    gl.bindFramebuffer(fb,null);
    this.layout=this.level;this.checkDraw=true;
  }
  upload(game,art){
    const gl=this.gl,scene=game.scene,m=game.map;
    if(Math.max(scene.base.width,scene.base.height)>this.limit)throw Error('Carte trop grande pour ce GPU');
    const data=this.data=describe(m,scene);
    if(!this.baked){
      const fb=gl.createFramebuffer();
      gl.useProgram(this.bake.program);
      try{
        [art.floors,art.walls].forEach((image,i)=>{
          const w=image.naturalWidth,h=image.naturalHeight;
          gl.activeTexture(gl.TEXTURE0+i);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
          this.target(fb,6+i,w,h);
          gl.uniform1i(this.bake.u.paint,i);
          gl.viewport(0,0,w,h);gl.drawArrays(gl.TRIANGLES,0,3);
        });
        if(gl.getError()!==gl.NO_ERROR)throw Error('Relief des atlas indisponible');
        this.baked=true;
      }finally{gl.deleteFramebuffer(fb);}
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scene.base);
    gl.activeTexture(gl.TEXTURE3);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,m.w,m.h,0,gl.RED,gl.UNSIGNED_BYTE,data.cells);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    this.rows=new Float32Array(data.fixed.length+6*(data.mutable.length+game.enemies.length+16));
    this.rows.set(data.fixed);
    gl.bufferData(gl.ARRAY_BUFFER,this.rows,gl.DYNAMIC_DRAW);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Échec de préparation des textures');
    this.scene=scene;this.checkDraw=true;
  }
  // Limiter les prismes à la projection réelle de la carte d'ombre, avec sa
  // marge de 160 unités. Inclure les deux extrémités de l'ombre oblique.
  objects(game,x=0,y=0,w=Infinity,h=Infinity,tx=0,ty=0){
    const gl=this.gl,{fixed,mutable}=this.data,a=this.rows;
    const view=Number.isFinite(w)&&Number.isFinite(h);
    const keep=(cx,cy,r,d,height)=>{
      const dx=tx*height,dy=ty*height;
      return cx+r+Math.max(0,dx)>=x-162&&cx-r+Math.min(0,dx)<=x+w+162
        &&cy+d+Math.max(0,dy)>=y-162&&cy-d+Math.min(0,dy)<=y+h+162;
    };
    let n=view?0:fixed.length;
    const add=(x,y,w,d,h,k=1)=>{
      if(view&&!keep(x,y,w,d,h))return;
      if(n+6>a.length)return;
      a[n++]=x;a[n++]=y;a[n++]=w;a[n++]=d;a[n++]=h;a[n++]=k;
    };
    if(view)for(let i=0;i<fixed.length;i+=6)
      add(fixed[i],fixed[i+1],fixed[i+2],fixed[i+3],fixed[i+4],fixed[i+5]);
    const staticCount=n;
    for(const {x,y} of mutable){
      const tile=game.map.tiles[y][x];
      if(tile==='B'||tile==='G'&&!game.state.flags.boss_city)add(40*x+20,40*y+20,20,16,39,0);
    }
    for(const s of game.bossActive?.arena?.pillars||[])if(s.health>0)add(s.x,s.y,17,11,52);
    for(const e of game.enemies)if(!e.dead)add(e.x,e.y,e.r*.81,e.r*.54,e.r*1.72);
    if(game.follower)add(game.follower.x,game.follower.y,12,8,31);
    add(game.player.x,game.player.y,12,8,35);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    // Sans caméra la première partie est déjà en mémoire graphique.
    const start=view?0:fixed.length;
    if(n>start)gl.bufferSubData(gl.ARRAY_BUFFER,start*4,a,start,n-start);
    this.omitted=(fixed.length-staticCount)/6;
    return n/6;
  }
  glow(game,accent,x,y,w,h){
    const gl=this.gl,[a,b]=this.bloomTargets;
    this.sourceCount=emitters(game,accent,this.sources,x,y,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,a);
    gl.viewport(0,0,this.glowW,this.glowH);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.emission.program);
    gl.uniform4f(this.emission.u.view,x,y,w,h);
    gl.bindVertexArray(this.emissionVA);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.emitBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,this.sources,0,this.sourceCount*6);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.sourceCount);
    gl.disable(gl.BLEND);gl.bindVertexArray(null);
    // Filtre gaussien séparable. Une marge monde contient aussi les reflets
    // provenant de sources hors champ, sans étirer la dernière ligne de pixels.
    gl.useProgram(this.blur.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER,b);
    gl.uniform1i(this.blur.u.sourceMap,8);
    gl.uniform2f(this.blur.u.stepUV,11/w,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,a);
    gl.uniform1i(this.blur.u.sourceMap,9);
    gl.uniform2f(this.blur.u.stepUV,0,11/h);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  render(game,ctx,art,x,y,w,h,accent='#ffdea4'){
    if(this.level==='classic'||this.state==='lost'||this.state==='failed'||!game.scene)return false;
    try{
      if(this.state==='idle')this.init();
      const gl=this.gl;
      if(gl.isContextLost())return false;
      if(this.layout!==this.level)this.resize();
      if(this.scene!==game.scene)this.upload(game,art);
      const sky=game.sky,sun=game.sunlight(),day=1-sun.dark,eco=this.level==='eco';
      const reach=.45+.94*sun.warm,tx=Math.cos(sun.angle)*reach,ty=Math.sin(sun.angle)*reach;
      const density=(sky.haze?.38:sky.rain?.26:.15)*(.78+.46*sky.intensity);
      const use=pass=>{
        const {program,u}=pass;
        gl.useProgram(program);
        gl.uniform4f(u.view,x,y,w,h);gl.uniform2f(u.castDir,tx,ty);
        if(u.air)gl.uniform4f(u.air,density,sky.wind,sky.t,day);
        if(u.samples)gl.uniform1i(u.samples,eco?5:10);
        return u;
      };
      this.instances=this.objects(game,x,y,w,h,tx,ty);
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.depth);gl.viewport(0,0,this.depthSize,this.depthSize);
      gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
      use(this.shadow);gl.bindVertexArray(this.shadowVA);
      gl.drawArraysInstanced(gl.TRIANGLES,0,72,this.instances);
      gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.fog);gl.viewport(0,0,this.fieldW,this.fieldH);
      use(this.haze);gl.drawArrays(gl.TRIANGLES,0,3);
      this.glow(game,accent,x-80,y-128,w+160,h+192);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.surface.width,this.surface.height);
      const u=use(this.material);
      gl.uniform4f(u.bloomView,x-80,y-128,w+160,h+192);
      gl.uniform2f(u.worldSize,this.scene.base.width,this.scene.base.height);
      gl.uniform1i(u.region,sky.region);gl.uniform3fv(u.tint,tones[sky.region]);
      gl.uniform1f(u.wet,sky.rain?1:0);
      gl.uniform1f(u.danger,game.bossActive||game.warnings.length||game.enemies.some(e=>e.windup)?1:0);
      gl.uniform4f(u.keyLight,game.player.x,game.player.y,.42+.42*sun.dark,sun.warm);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(this.checkDraw&&gl.getError()!==gl.NO_ERROR)throw Error('Rendu incomplet');
      this.checkDraw=false;
      ctx.drawImage(this.surface,x,y,w,h);
      this.frames++;
      return true;
    }catch(error){
      this.failure=String(error.message||error);this.scene=null;
      this.state=this.gl?.isContextLost?.()?'lost':'failed';this.refresh();
      return false;
    }
  }
}
window.VeilRender={LightPass,Spray,describe,emitters};
})();
