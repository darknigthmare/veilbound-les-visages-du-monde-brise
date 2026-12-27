(() => {
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const loading = document.getElementById('loading');
const screenTitle = document.getElementById('screen-title');
const gameStatus = document.getElementById('game-status');
const accessibleActions = document.getElementById('accessible-actions');
const W = canvas.width;
const H = canvas.height;
const TILE = 40;
const TAU = Math.PI * 2;
const GAME_VERSION = '1.10.0';
const SAVE_VERSION = 2;
const SAVE_KEY = 'veilbound_save_v2';
const SAVE_BACKUP_KEY = 'veilbound_save_v2_backup';
const LEGACY_SAVE_KEYS = ['veilbound_save_v1'];
const PREFERENCES_KEY = 'veilbound_preferences_v1';
const CONTROLS_KEY = 'veilbound_controls_v1';
const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

// Grilles fixes. Un échec de décodage conserve les dessins de secours du moteur.
const ART_GRID = {
  title:[1,1], cinema:[1,4], ends:[1,3], world:[2,4], journal:[1,5],
  actors:[4,6], foes:[4,4], items:[4,4], masks:[4,2], relics:[4,2],
  floors:[4,2], walls:[4,2], dusk:[1,1], compass:[4,4], monuments:[4,4], ornaments:[4,4], voices:[4,2],
  bearings:[4,4], stride:[8,10], duel:[8,10], ascended:[3,2], crowned:[3,2], rebirth:[4,2],
  vaults:[3,2], regalia:[4,4], eclipse:[3,2], cast:[4,4], echoes:[2,2],
  colossi:[2,3], allies:[4,2], citizens:[4,4], talents:[4,4], hours:[2,2], armature:[4,2],
  expressions:[4,4], hunt:[3,3]
};
const art = {};
let artRevision=0;
if (typeof Image !== 'undefined') {
  for (const key of Object.keys(ART_GRID)) {
    const image = new Image();
    if (key === 'dusk') image.fetchPriority='high';
    image.addEventListener('load',()=>artRevision++);
    image.src = window.VEILBOUND_ART?.[key] || 'assets/'+key+'.webp';
    art[key]=image;
  }
}
function paint(key,index,x,y,w,h){
  const img=art[key];
  if(!img?.naturalWidth||index<0)return false;
  const [cols,rows]=ART_GRID[key],sw=img.naturalWidth/cols,sh=img.naturalHeight/rows;
  ctx.drawImage(img,(index%cols)*sw,Math.floor(index/cols)*sh,sw,sh,x,y,w,h);
  return true;
}
function texture(key,index,x,y,brush=ctx){
  const img=art[key];
  if(!img?.naturalWidth)return false;
  // Une matière couvre seize dalles, sans créer de motif par image.
  const unit=img.naturalWidth/16;
  const u=(index%4)*4+(x/TILE)%4,v=Math.floor(index/4)*4+(y/TILE)%4;
  brush.drawImage(img,u*unit,v*unit,unit,unit,x,y,TILE,TILE);
  return true;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shownLife = value => String(Math.max(0,Math.round(value*100)/100)).replace('.',',');
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const distXY = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const hash2 = (x, y, s = 0) => {
  let n = x * 374761393 + y * 668265263 + s * 69069;
  // Le décalage non signé conserve toute la plage [0,1] pour les variantes de décor.
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const circleHit = (a, b, extra = 0) => distXY(a.x, a.y, b.x, b.y) < (a.r || 0) + (b.r || 0) + extra;
const pointInRect = (x, y, r) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;

function roundedRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function wrapText(c, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (c.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    // Les voix françaises et l’ambiance gardent leur propre cycle de vie.
    this.effects = new Set();
    this.effectNoise = null;
    this.nextWarning = new Map();
    this.nextWorld = new Map();
    this.mono = false;
    try { this.mono = localStorage.getItem('veilbound_mono_v1') === '1'; } catch {}
    this.alertUntil = this.nextStep = 0;
    this.foot = 1;
    this.ambience = null;
    this.fading = null;
    this.airBuffer = null;
    // Deux bandes de bruit [fréquence, résonance, niveau], puis intervalle moyen des détails.
    this.rooms = {
      hub:      { body:[186,1.2,.12], air:[1150,1.8,.026], interval:5.2 },
      city:     { body:[246,1.8,.19], air:[ 680,3.8,.085], interval:4.7 },
      forest:   { body:[325, .8,.14], air:[2470,1.3,.048], interval:3.4 },
      marsh:    { body:[142, .6,.18], air:[ 790, .8,.056], interval:2.6 },
      forge:    { body:[112, .7,.31], air:[3340, .8,.036], interval:2.2 },
      archives: { body:[215,2.4,.11], air:[1690,1.8,.018], interval:6.5 },
      palace:   { body:[128,1.6,.21], air:[ 455,4.2,.092], interval:7.8 }
    };
    try {
      const stored = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || '{}');
      this.muted = stored.muted === true;
    } catch (_) {
      this.muted = false;
    }
  }
  ensure() {
    if (this.muted || document.hidden) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch { return; }
      this.master = this.ctx.createGain();
      this.master.gain.value = .22;
      this.master.connect(this.ctx.destination);
    }
    if (!this.resuming && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
      // Un geste suivant doit pouvoir réessayer si le navigateur refuse la reprise.
      this.resuming = this.ctx.resume().catch(() => {}).finally(() => { this.resuming = null; });
    }
  }
  toggle() {
    this.muted = !this.muted;
    if (this.muted) { this.stopAmbience(); this.stopEffects(); }
    else this.ensure();
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.22, this.ctx.currentTime, 0.03);
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ muted:this.muted })); } catch (_) {}
    return this.muted;
  }
  startAmbience(room) {
    const ctx = this.ctx;
    // Un seul tampon mono de moins de 300 Kio. Les filtres évitent une boucle immuable.
    if (!this.airBuffer) {
      const rate = Math.min(ctx.sampleRate, 24000);
      this.airBuffer = ctx.createBuffer(1, 3 * rate, rate);
      const samples = this.airBuffer.getChannelData(0);
      for (let i=0; i<samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (this.fading) this.fading(); // Reprise avant la fin du fondu.
    const source = ctx.createBufferSource(), bus = ctx.createGain();
    source.buffer = this.airBuffer;
    source.loop = true;
    bus.gain.value = 0;
    bus.connect(this.master);
    function band([hz, q, level]) {
      const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      filter.Q.value = q;
      gain.gain.value = level;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      return { filter, gain:gain.gain };
    }
    this.ambience = { source, bus, body:band(room.body), air:band(room.air), detail:band([800,1,0]) };
    source.start(ctx.currentTime, Math.random() * this.airBuffer.duration);
  }
  stopAmbience() {
    if (!this.ambience) return;
    const { source, bus } = this.ambience;
    this.ambience = null;
    const release = () => {
      source.onended = null;
      source.disconnect();
      bus.disconnect();
      this.fading = null;
    };
    const now = this.ctx.currentTime;
    if (this.ctx.state !== 'running' || document.hidden) {
      source.stop(now);
      release();
      return;
    }
    this.fading = source.onended = release;
    bus.gain.setTargetAtTime(0, now, .006);
    source.stop(now + .04);
  }
  updateAmbience(mapId, dt, danger) {
    // Seuls les gestes et les commandes audio ouvrent le contexte, jamais la boucle de rendu.
    if (this.muted || this.ctx?.state !== 'running' || document.hidden || !Object.hasOwn(this.rooms, mapId)) {
      this.stopAmbience();
      return;
    }
    const room = this.rooms[mapId], now = this.ctx.currentTime;
    if (!this.ambience) this.startAmbience(room);
    const s = this.ambience;
    if (s.mapId !== mapId || (danger && !s.danger)) {
      // Annuler aussi les gestes déjà programmés (deuxième maillon, rebond, etc.).
      const { gain, filter } = s.detail, current = gain.value;
      filter.frequency.cancelScheduledValues(now);
      filter.Q.cancelScheduledValues(now);
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current, now);
      gain.linearRampToValueAtTime(0, now + .04);
    }
    if (s.mapId !== mapId) {
      // Le souffle change de couleur sans empiler de sources quand on traverse un portail.
      s.mapId = mapId;
      s.gust = 0;
      s.wait = room.interval * (.28 + Math.random() * .55);
    }
    if (s.danger !== !!danger) {
      s.danger = !!danger;
      s.bus.gain.setTargetAtTime(danger ? .22 : 1, now, danger ? .055 : .38);
    }
    s.gust -= dt;
    if (s.gust <= 0) {
      s.gust = 1.2 + Math.random() * 2.8;
      for (const key of ['body','air']) {
        const [hz, q, level] = room[key], breeze = Math.random();
        s[key].filter.frequency.setTargetAtTime(hz * (.82 + .36 * breeze), now, .48);
        s[key].filter.Q.setTargetAtTime(q, now, .32);
        s[key].gain.setTargetAtTime(level * (.64 + .72 * breeze), now, .42);
      }
    }
    s.wait -= dt;
    if (!danger && s.wait <= 0) {
      this.ambientDetail(s, now);
      s.wait = room.interval * (.65 + Math.random() * .8);
    }
  }
  ambientDetail(s, now) {
    // Le même bruit traverse une troisième bande. Les enveloppes ne se chevauchent pas.
    const { filter, gain } = s.detail;
    const size = .82 + Math.random() * .36;
    function burst(delay, from, to, q, attack, length, level) {
      const t = now + delay;
      filter.frequency.setValueAtTime(from * size, t);
      filter.frequency.exponentialRampToValueAtTime(to * size, t + length);
      filter.Q.setValueAtTime(q, t);
      gain.setValueAtTime(0, t);
      gain.linearRampToValueAtTime(level, t + attack);
      gain.exponentialRampToValueAtTime(.0001, t + length);
      gain.linearRampToValueAtTime(0, t + length + .002);
    }
    switch (s.mapId) {
      case 'hub': // Le fil coulisse, la navette bute contre le bois.
        burst(0, 900, 2950, 2, .14, .39, .09);
        burst(.4, 570, 360, 4, .005, .14, .34);
        break;
      case 'city': // Trois maillons heurtent la pierre sous la herse.
        burst(0, 1350, 1120, 15, .004, .075, .38);
        burst(.09, 3150, 2850, 24, .003, .095, .34);
        burst(.22, 1570, 1480, 19, .004, .28, .29);
        break;
      case 'forest': // La rafale prend les feuilles par-dessous.
        burst(0, 740, 4100, .85, .72, 1.8, .068);
        break;
      case 'marsh': // Deux poches d'air de tailles différentes remontent dans la vase.
        burst(0, 245, 1070, 14, .025, .14, .49);
        burst(.19, 490, 1530, 18, .012, .09, .35);
        break;
      case 'forge': // Un charbon éclate et libère un filet de vapeur.
        burst(0, 2800, 450, .9, .002, .055, .23);
        burst(.07, 3600, 1800, 1.3, .04, .61, .095);
        break;
      case 'archives': // Le feuillet se soulève et retombe à plat.
        burst(0, 1250, 4200, 1.5, .15, .36, .088);
        burst(.38, 1820, 430, 1.1, .01, .22, .14);
        break;
      case 'palace': // Un battant lourd résonne au fond de la nef.
        burst(0, 310, 93, 2.6, .012, .64, .48);
        burst(.68, 210, 105, 2, .09, .92, .16);
        break;
    }
  }
  ready() {
    return this.ctx?.state === 'running' && !document.hidden && !this.muted;
  }
  setMono(enabled) {
    this.mono = !!enabled;
    for (const fx of this.effects) {
      if (fx.side) fx.side.pan.setTargetAtTime(this.mono ? 0 : fx.pan, this.ctx.currentTime, .008);
    }
    try { localStorage.setItem('veilbound_mono_v1', this.mono ? '1' : '0'); return true; }
    catch { return false; }
  }
  // Trajet direct dans le plan de la carte, évalué seulement au départ d'un son.
  // Une porte déverrouillée laisse passer le son comme les projectiles.
  space(x,y,listener,warning=false) {
    if (!this.ready() || !listener) return null;
    const dx=x-listener.x, dy=y-listener.y, distance=Math.hypot(dx,dy);
    if (!Number.isFinite(distance) || (!warning && distance>=900)) return null;
    let wall=false;
    const game=listener.game;
    if (game?.map && game.blocksProjectile && distance>20) {
      const n=Math.min(48,Math.ceil(distance/20));
      for (let i=1;i<n;i++) {
        if (game.blocksProjectile(listener.x+dx*i/n,listener.y+dy*i/n,'sound')) {
          wall=true;break;
        }
      }
    }
    // Ne jamais sacrifier une alerte au réalisme acoustique.
    const attenuation=(wall?.48:1)/(1+(Math.max(0,distance-64)/300)**2);
    return {
      pan:dx/Math.max(160,distance),
      gain:warning?Math.max(.66,attenuation):attenuation,
      cutoff:wall?(warning?2700:880):0
    };
  }
  previewSpace(side) {
    const samples={left:[-160,0],right:[160,0],wall:[0,160],far:[0,570],near:[0,160]};
    if (!Object.hasOwn(samples,side) || this.muted || document.hidden) return false;
    this.ensure();
    this.stopEffects();
    return this.worldFX('chime',...samples[side],{x:0,y:0,game:{map:true,blocksProjectile:()=>side==='wall'}});
  }
  worldFX(kind,x,y,listener) {
    const waits={break:.06,rain:.17,wind:.46,chime:.18};
    if (!Object.hasOwn(waits,kind) || !this.ready() || this.ctx.currentTime<(this.nextWorld.get(kind)||0)) return false;
    const space=this.space(x,y,listener);
    if (!space) return false;
    let heard=false;
    switch (kind) {
      case 'break': // Craquement sec, puis deux chutes de petits débris.
        heard=this.noise(.17,.24,3100,{space,to:250,hold:.012});
        this.tone(169,.15,'triangle',.13,-103,{space,attack:.004});
        this.noise(.14,.16,980,{space,delay:.095,q:1.6,to:290});
        this.noise(.075,.11,1700,{space,delay:.19,q:1.2,to:520});
        break;
      case 'wind':
        heard=this.noise(.74,.19,340,{space,q:1.8,to:1930,attack:.16,hold:.09});
        this.noise(.41,.1,3300,{space,delay:.12,q:.9,to:940,attack:.095});
        break;
      case 'rain':
        heard=this.noise(.24,.18,5100,{space,q:1.2,to:1240,attack:.012});
        this.tone(610,.075,'sine',.06,760,{space,delay:.055});
        break;
      case 'chime':
        heard=this.tone(660,.6,'sine',.125,-8,{space,attack:.004});
        this.tone(1770,.46,'sine',.077,-23,{space,delay:.008,attack:.003});
        this.noise(.07,.16,5400,{space,to:950});
        break;
    }
    if (heard) this.nextWorld.set(kind,this.ctx.currentTime+waits[kind]);
    return heard;
  }
  // Timbre de métal unique par région. L'humidité, la tension et le grain
  // des quatre ciels altèrent les partiels simultanés d'une même frappe.
  bellTone(region,sky,x=0,y=0,listener=null) {
    if(!Number.isInteger(region)||region<0||region>6||!Number.isInteger(sky)||sky<0||sky>3)return false;
    this.ensure();
    if(!this.ready())return false;
    const space=listener?this.space(x,y,listener):null;
    if(listener&&!space)return false;
    if(!listener)this.stopEffects();
    const fundamental=[573,412,786,329,218,663,506][region];
    const [stretch,length,grain]=[[1,.68,1470],[1.08,1.05,4500],[.87,.42,710],[.97,1.44,2430]][sky];
    const f=fundamental*stretch,edge={space,priority:1,attack:.004};
    if(!this.tone(f,length,'sine',.157,-6,edge))return false;
    this.tone(f*(2.15+.09*region),length*.8,'sine',.078,-13,edge);
    this.tone(f*(3.92-.22*sky),length*.32,'sine',.045,11,edge);
    this.noise(.09,.15,grain,{...edge,to:250,q:1.6});
    return true;
  }
  combatArt(kind,x,y,listener) {
    const space=this.space(x,y,listener);
    if (!space) return false;
    const edge={space,priority:1,attack:.004};
    switch (kind) {
      case 'counter':
        if (!this.tone(1460,.19,'triangle',.116,-1210,edge)) return false;
        this.noise(.135,.23,4950,{space,q:1.4,to:540});
        this.tone(2830,.19,'sine',.054,-112,{space,delay:.026});
        break;
      case 'finish':
        if (!this.tone(201,.38,'triangle',.23,-163,{...edge,hold:.038})) return false;
        this.noise(.31,.29,2300,{space,to:170,hold:.04});
        this.noise(.31,.19,560,{space,q:1.2,to:3900,delay:.088,attack:.045});
        break;
      case 'link':
        if (!this.tone(382,.18,'triangle',.128,515,edge)) return false;
        this.tone(887,.24,'sine',.129,-509,{space,delay:.093,attack:.006});
        this.noise(.26,.12,860,{space,q:.7,to:4170,attack:.05});
        break;
      default:return false;
    }
    return true;
  }
  // Creuser brièvement le mix des effets en cours quand une alerte commence.
  duck(effect) {
    const now=this.ctx.currentTime;
    effect.cancelScheduledValues?.(now);
    effect.setTargetAtTime(.42,now,.008);
    effect.setTargetAtTime(1,this.alertUntil,.072);
  }
  stopEffects() {
    for (const fx of this.effects) fx.release(true);
    this.alertUntil = this.nextStep = 0;
    this.nextWarning.clear();
    this.nextWorld.clear();
  }
  // 16 sources usuelles, quatre places réservées aux dons et quatre aux alertes.
  // Une alerte peut reprendre une voix ordinaire même pendant une rafale d'impacts.
  claim(priority) {
    if (!this.ready()) return false;
    const limit = 16 + priority * 4;
    if (this.effects.size < limit) return true;
    for (const fx of this.effects) {
      if (fx.priority < priority) { fx.release(true); return true; }
    }
    return false;
  }
  // Enveloppe commune sur l'horloge Web Audio. Un arrêt interrompt aussi les accents différés.
  playSource(source, output, start, duration, volume, { priority=0, attack=.01, hold=0, pan=0, space }) {
    const ctx = this.ctx, amp = ctx.createGain(), end = start + duration;
    const peak = start + Math.min(duration * .8, attack);
    const level = Math.max(.0002, volume * (space?.gain ?? 1) * (!space && !priority && start < this.alertUntil ? .44 : 1));
    amp.gain.setValueAtTime(.0001, start);
    if (attack > .07) amp.gain.linearRampToValueAtTime(level, peak);
    else amp.gain.exponentialRampToValueAtTime(level, peak);
    if (hold) amp.gain.setValueAtTime(level, Math.min(peak + hold, end));
    amp.gain.exponentialRampToValueAtTime(.0001, end);
    let tail=amp;
    output.connect(amp);
    const wall=space?.cutoff ? ctx.createBiquadFilter() : null;
    if (wall) {
      wall.type='lowpass';wall.frequency.value=space.cutoff;wall.Q.value=.15;
      tail.connect(wall);tail=wall;
    }
    const trim=space && !priority ? ctx.createGain() : null;
    if (trim) {
      if (ctx.currentTime<this.alertUntil) this.duck(trim.gain);
      tail.connect(trim);tail=trim;
    }
    // Ne jamais envoyer une alerte entièrement dans une seule oreille.
    const position=.78*Math.max(-1,Math.min(1,space?.pan ?? pan));
    const side = (space||position) && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (side) {
      side.pan.value=this.mono ? 0 : position;
      tail.connect(side);tail=side;
    }
    tail.connect(this.master);
    const fx = { priority, side, pan:position, trim, release: cancel => {
      if (!this.effects.delete(fx)) return;
      source.onended = null;
      if (cancel) source.stop(ctx.currentTime);
      source.disconnect();
      if (output !== source) output.disconnect();
      amp.disconnect();
      side?.disconnect();
      wall?.disconnect();
      trim?.disconnect();
    }};
    this.effects.add(fx);
    source.onended = () => fx.release(false);
    source.start(start);
    source.stop(end + .002);
    return true;
  }
  tone(freq = 220, duration = .12, type = 'sine', volume = .18, slide = 0, options = {}) {
    this.ensure();
    if (!this.claim(options.priority ?? 0)) return false;
    const now = this.ctx.currentTime + (options.delay ?? 0);
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), now + duration);
    return this.playSource(osc, osc, now, duration, volume, options);
  }
  noise(duration = .12, volume = .12, cutoff = 800, options = {}) {
    this.ensure();
    if (!this.claim(options.priority ?? 0)) return false;
    const ctx = this.ctx, now = ctx.currentTime + (options.delay ?? 0);
    if (!this.effectNoise) {
      // Bruit commun d’une seconde, reproductible sans avancer le hasard de la campagne.
      const rate = Math.min(48000, ctx.sampleRate);
      this.effectNoise = ctx.createBuffer(1, rate, rate);
      const data = this.effectNoise.getChannelData(0);
      let seed = 1703;
      for (let i=0; i<data.length; i++) {
        seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
        data[i] = seed / 2147483648 - 1;
      }
    }
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = this.effectNoise;
    filter.type = options.q ? 'bandpass' : 'lowpass';
    if (options.q) filter.Q.value = options.q;
    filter.frequency.setValueAtTime(cutoff, now);
    if (options.to) filter.frequency.exponentialRampToValueAtTime(options.to, now + duration);
    source.connect(filter);
    return this.playSource(source, filter, now, duration, volume, { attack:.002, ...options });
  }
  // Bruits de matière, jamais programmés à l'avance. Un passage immédiat
  // au combat ne doit pas déclencher le plan sonore suivant.
  threshold(id,beat='arrival'){
    if(!this.ready()||this.ctx.currentTime<this.alertUntil)return;
    // Balayage à l'arrivée, détail du visage puis geste du gardien.
    const bands={
      hub:      [[3700,1340,1.3]],
      city:     [[1250,580,3.8],[3320,1720,6],[172,71,.8]],
      forest:   [[1910,3600,.8],[5900,680,.7],[680,107,.9]],
      marsh:    [[370,150,1],[224,1130,2.4],[980,243,1.8]],
      forge:    [[450,2500,.9],[490,3930,1],[3900,117,.7]],
      archives: [[1330,4300,1.3],[2960,820,2],[4500,1860,3]],
      palace:   [[192,515,1.3],[620,2950,3],[1330,96,.8]]
    }[id];
    const band=bands?.[beat==='face'?1:beat==='stance'?2:0];
    if(!band)return;
    const [from,to,q]=band;
    if(beat==='arrival')return this.noise(.52,.105,from,{to,q,attack:.16,hold:.04});
    const strike=beat==='stance';
    const heard=this.noise(strike?.42:.58,strike?.29:.21,from,{to,q,attack:strike?.004:.043,hold:.045,pan:-.38});
    if(heard){
      // Rebond de l'enclume, résonance du bronze ou retour du reflet.
      const metallic=id==='city'||id==='forge'||id==='palace';
      this.noise(strike?.19:.34,metallic?.17:.12,metallic?from*1.72:to,{
        to:metallic?to*1.33:from,q:metallic?5.4:1.6,attack:metallic?.004:.052,pan:.34
      });
    }
    return heard;
  }
  // Le premier transitoire et la couleur de chaque forme viennent du don d'origine.
  // Les partiels et les matières qui suivent portent le geste, même sur un petit haut-parleur.
  gift(mask) {
    const voices = {
      anonyme:[670,.12,'triangle',-500,3600],
      garde:[430,.55,'sine',-45,540],
      corneille:[240,.15,'sawtooth',-175,2300],
      phalene:[810,.43,'sine',470,5400],
      crapaud:[93,.23,'triangle',268,320],
      colosse:[87,.44,'square',-65,160],
      horloger:[950,.1,'square',-625,1500],
      spectre:[320,.65,'sine',-248,3100]
    };
    if (!Object.hasOwn(voices, mask)) return false;
    const [frequency,duration,wave,slide,cutoff] = voices[mask];
    const main = {priority:1};
    if (!this.tone(frequency,duration,wave,wave==='square'?.07:.14,slide,main)) return false;
    this.noise(Math.min(duration,.25),.065,cutoff,main);
    switch (mask) {
      case 'anonyme': // Fil tendu, fouet et pincement de la fibre.
        this.noise(.12,.22,4800,{priority:1,q:1.9,to:900,attack:.035});
        this.tone(1690,.09,'triangle',.097,-1100,{priority:1,delay:.095,attack:.002});
        break;
      case 'garde': // Résonances inharmoniques d’une cloche de métal.
        this.tone(1141,.79,'sine',.085,-9,{priority:1,attack:.002,hold:.03});
        this.tone(1764,.37,'sine',.05,-24,{priority:1,attack:.003});
        this.tone(435,.66,'sine',.066,-43,{priority:1,delay:.026});
        break;
      case 'corneille': // Deux battements secs, duveteux à la retombée.
        for (const delay of [0,.16]) {
          this.noise(.18,.22,2900,{priority:1,q:.95,to:260,delay,attack:.031,hold:.018});
          this.tone(300,.12,'sawtooth',.047,-226,{priority:1,delay:delay+.045});
        }
        break;
      case 'phalene': // Froissement de poudre et battement lent de deux ailes.
        this.tone(818,.52,'sine',.088,463,{priority:1,attack:.08,hold:.065});
        this.noise(.55,.12,4800,{priority:1,q:2.6,to:7500,attack:.13,hold:.04});
        break;
      case 'crapaud': // Trois bulles de taille décroissante.
        for (const [delay, hz] of [[.023,188],[.128,303],[.25,477]]) {
          this.tone(hz,.105,'sine',.15,hz*2.7,{priority:1,delay,attack:.018,hold:.012});
          this.noise(.078,.106,950,{priority:1,delay,q:2.3,to:2800});
        }
        break;
      case 'colosse': // Séisme et retombée de gravats.
        this.tone(178,.31,'triangle',.16,-139,{priority:1,attack:.005,hold:.025});
        this.noise(.63,.35,620,{priority:1,to:115,hold:.055});
        this.noise(.24,.17,1700,{priority:1,delay:.14,q:.8,to:395});
        this.noise(.18,.14,900,{priority:1,delay:.235,q:.9,to:180});
        break;
      case 'horloger': // Cliquet en recul, blocage brutal après trois crans.
        for (const [delay,hz] of [[0,3070],[.088,2220],[.233,1470]]) {
          this.tone(hz,.047,'triangle',.11,-245,{priority:1,delay,attack:.002,hold:.004});
          this.noise(.051,.28,hz,{priority:1,delay,q:2.8,to:hz*.56});
        }
        break;
      case 'spectre': // Aspiration inversée, puis effacement du souffle.
        this.noise(.83,.19,340,{priority:1,q:1.2,to:2380,attack:.35,hold:.075});
        this.tone(476,.79,'sine',.11,-290,{priority:1,attack:.32,hold:.068});
        break;
    }
    return true;
  }
  audition(mask, combat=false) {
    this.stopEffects();
    if (!this.gift(mask)) return false;
    if (combat) {
      // Même lit de vent et même charge pour les huit sons, sans indice lié au masque.
      this.noise(.94,.077,490,{q:.7,to:840,attack:.024,hold:.69});
      this.warning('charge',0,.095);
    }
    return true;
  }
  warning(kind, pan=0, delay=0, space=null) {
    if (!this.ready()) return false;
    const attacks = {
      charge:[138,.275,'sawtooth',.086,410],
      shot:[1650,.145,'sine',.095,-890],
      volley:[950,.105,'triangle',.115,380],
      area:[290,.22,'square',.056,-224],
      slash:[595,.153,'triangle',.108,-444],
    };
    if (!Object.hasOwn(attacks,kind)) return false;
    const now = this.ctx.currentTime;
    if (now < (this.nextWarning.get(kind) || 0)) return false;
    this.nextWarning.set(kind, now + .095);
    this.alertUntil = Math.max(this.alertUntil,now + delay + (kind==='volley'?.38:.26));
    for (const fx of this.effects) if (fx.trim) this.duck(fx.trim.gain);
    const options = {priority:2, pan, delay, attack:.004, hold:.024, space};
    if (!this.tone(...attacks[kind],options)) return false;
    if (kind === 'volley' || kind === 'area') {
      this.tone(...attacks[kind],{...options,delay:delay+.12});
      if (kind === 'volley') this.tone(...attacks[kind],{...options,delay:delay+.24});
    } else if (kind === 'slash') {
      this.noise(.17,.18,6100,{...options,q:.9,to:660});
    }
    return true;
  }
  step(kind) {
    const surfaces = {
      dust:[1080,330,.087,.095], leaf:[3550,1520,.14,.121],
      water:[730,2300,.18,.154], forge:[2060,710,.115,.132]
    };
    if (!this.ready() || !Object.hasOwn(surfaces,kind) || this.ctx.currentTime < this.nextStep) return false;
    this.nextStep = this.ctx.currentTime + .065;
    this.foot *= -1;
    const [from,to,level,duration] = surfaces[kind];
    this.tone(90,.04,'triangle',.025,20);
    const started = this.noise(duration,level,from*(1+this.foot*.06),{to,q:1.1,hold:.01});
    if (kind === 'water') this.tone(297,.074,'sine',.04,276,{delay:.046});
    if (kind === 'forge') this.tone(1340,.12,'sine',.021,-80,{delay:.015});
    return started;
  }
  cue(name,space=null) {
    const table = {
      move: [90, .04, 'triangle', .025, 20],
      attack: [190, .08, 'sawtooth', .12, -80],
      heavy: [95, .16, 'square', .17, -40],
      hit: [120, .09, 'square', .1, -70],
      hurt: [70, .18, 'sawtooth', .18, -25],
      dash: [260, .09, 'triangle', .08, 180],
      power: [300, .25, 'sine', .16, 500],
      pickup: [520, .18, 'sine', .13, 280],
      mask: [180, .42, 'triangle', .16, 620],
      talk: [260, .05, 'triangle', .04, 30],
      select: [410, .08, 'sine', .08, 70],
      boss: [58, .65, 'sawtooth', .16, -15],
      victory: [330, .55, 'triangle', .16, 440],
      error: [90, .11, 'square', .08, -10],
      save: [610, .22, 'sine', .1, 120],
      parry: [1195, .25, 'triangle', .12, -62],
      perfect: [815, .31, 'sine', .105, 696],
      break: [137, .24, 'sawtooth', .09, -88],
      repair: [362, .25, 'triangle', .106, 273],
      portal: [161, .59, 'sine', .104, 495],
      defeat: [237, .95, 'triangle', .16, -183],
    };
    const t = Object.hasOwn(table,name) ? table[name] : table.select;
    if (!this.tone(...t,{space})) return;
    if (name === 'heavy' || name === 'hurt') this.noise(.09,.08,500);
    if (name === 'parry') {
      this.tone(2630,.112,'sine',.078,-140,{attack:.002});
      this.noise(.104,.173,4800,{q:1.75,to:730});
    }
    if (name === 'perfect') this.noise(.25,.135,460,{q:1.2,to:6400,attack:.047});
    if (name === 'break') this.noise(.35,.25,2100,{q:.65,to:145,hold:.049});
    if (name === 'repair') {
      this.noise(.154,.165,680,{q:.7,to:2080});
      this.tone(1130,.39,'sine',.051,-60,{delay:.145,attack:.002});
    }
    if (name === 'portal') this.noise(.65,.184,960,{q:1.28,to:4200,attack:.235});
    if (name === 'defeat') this.noise(.91,.187,1100,{q:.72,to:96,attack:.06,hold:.07});
  }
}
const audio = new AudioEngine();

// Les codes physiques conservent les déplacements AZERTY et QWERTY.
// Les flèches, Entrée et Échap restent utilisables même après une réaffectation.
const CONTROL_KEYS = {
  up:['Haut','KeyW','KeyZ'], down:['Bas','KeyS'], left:['Gauche','KeyA','KeyQ'], right:['Droite','KeyD'],
  attack:['Attaque','Space','KeyJ'], power:['Don du masque','ShiftLeft','ShiftRight','KeyK'],
  dash:['Esquive','KeyE','KeyL'], interact:['Interaction','KeyF'], map:['Atlas','KeyM'],
  mute:['Son','KeyO'], pause:['Pause'], wheel:['Roue des masques','KeyR'],
  'mask-prev':['Visage précédent','BracketLeft'], 'mask-next':['Visage suivant','BracketRight'],
  ...Object.fromEntries(['Anonyme','Garde-Cloche','Corneille','Phalène','Crapaud','Colosse','Horloger','Spectre']
    .map((label,i)=>['face'+i,[label,'Digit'+(i+1),'Numpad'+(i+1)]]))
};
const ALWAYS_KEYS = { up:'ArrowUp', down:'ArrowDown', left:'ArrowLeft', right:'ArrowRight', pause:'Escape', interact:'Enter' };
const KEY_NAMES = {
  Space:'Espace', ShiftLeft:'Maj G', ShiftRight:'Maj D', Escape:'Échap', Enter:'Entrée',
  ArrowUp:'↑', ArrowDown:'↓', ArrowLeft:'←', ArrowRight:'→',
  BracketLeft:'[', BracketRight:']', Comma:',', Period:'.', Slash:'/', Semicolon:';', Quote:"'", Backslash:'\\',
  ...Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c=>['Key'+c,c])),
  ...Object.fromEntries([...'1234567890'].flatMap(c=>[['Digit'+c,c],['Numpad'+c,'Pavé '+c]]))
};
class InputManager {
  constructor() {
    this.largeText = false;
    this.reducedMotion = prefersReducedMotion;
    this.bindings = {};
    try {
      const saved = JSON.parse(localStorage.getItem(CONTROLS_KEY));
      if (saved?.version === 1) {
        this.largeText = saved.largeText === true;
        if (typeof saved.reducedMotion === 'boolean') this.reducedMotion = saved.reducedMotion;
        if (this.validBindings(saved.bindings)) this.bindings = saved.bindings;
      }
    } catch { /* Stockage privé ou illisible. Garder les réglages par défaut. */ }
    this.refreshKeys();
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.pointer = { x: W / 2, y: H / 2, down: false, clicked: false };
    this.wheel = 0;
    this.gpPressed = new Set();
    this.gpDown = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.touchActions = new Set();
    this.touchPressed = new Set();
    this.touchCapable = navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)')?.matches === true;
    const prevent = new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ']);
    window.addEventListener('keydown', e => {
      if(e.target!==document.body&&e.target!==canvas)return;
      if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.repeat)return;
      audio.ensure();
      if (prevent.has(e.key)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    }, { passive: false });
    window.addEventListener('keyup', e => {
      this.down.delete(e.code);
      if(e.target!==document.body&&e.target!==canvas)return;
      this.released.add(e.code);
    });
    canvas.addEventListener('pointermove', e => this.setPointer(e));
    canvas.addEventListener('pointerdown', e => {
      audio.ensure();
      this.setPointer(e); this.pointer.down = true; this.pointer.clicked = true;
      canvas.focus();
    });
    window.addEventListener('pointerup', () => { this.pointer.down = false; });
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); }, { passive: false });
    window.addEventListener('blur', () => {
      this.down.clear();
      this.endFrame();
      this.touchActions.clear();
      this.touchPressed.clear();
      this.touchMove.x = this.touchMove.y = 0;
    });
    this.setupTouch();
  }
  keysFor(action, bindings) {
    const keys = bindings[action] ? [bindings[action]] : CONTROL_KEYS[action].slice(1);
    // Garder le raccourci historique et reconnaître aussi la lettre M d’un clavier AZERTY.
    if(action==='map'&&!bindings.map&&KEY_NAMES.Semicolon==='M'&&!Object.values(bindings).includes('Semicolon'))keys.unshift('Semicolon');
    if (ALWAYS_KEYS[action]) keys.push(ALWAYS_KEYS[action]);
    return keys;
  }
  validBindings(bindings) {
    if (!bindings || typeof bindings !== 'object' || Array.isArray(bindings)) return false;
    for (const [action, code] of Object.entries(bindings)) {
      if (!Object.hasOwn(CONTROL_KEYS, action) || typeof code !== 'string' || !Object.hasOwn(KEY_NAMES, code)) return false;
    }
    const keys = Object.keys(CONTROL_KEYS).flatMap(name => this.keysFor(name, bindings));
    return keys.length === new Set(keys).size;
  }
  refreshKeys() {
    this.keys = Object.fromEntries(Object.keys(CONTROL_KEYS).map(name=>[name,this.keysFor(name,this.bindings)]));
    document.body.dataset.largeText = String(this.largeText);
    document.body.dataset.reduceMotion = String(this.reducedMotion);
  }
  label(action, all=false) {
    const keys = this.keys[action];
    return all ? keys.map(k=>KEY_NAMES[k]).join(' / ') : KEY_NAMES[keys[0]];
  }
  async localizeKeys() {
    // Les codes physiques restent stables. Sur AZERTY, KeyM désigne par exemple la virgule.
    try {
      const layout = await navigator.keyboard?.getLayoutMap?.();
      if (!layout) return;
      for (const code of Object.keys(KEY_NAMES)) {
        if (!code.startsWith('Key') && !['BracketLeft','BracketRight','Comma','Period','Slash','Semicolon','Quote','Backslash'].includes(code)) continue;
        const label = layout.get(code);
        if (label?.length === 1 && label.trim()) KEY_NAMES[code] = label===','?'Virgule':label.toLocaleUpperCase('fr');
      }
      this.refreshKeys();
    } catch { /* Le navigateur peut interdire la lecture de la disposition clavier. */ }
  }
  assign(action, code) {
    if (!Object.hasOwn(CONTROL_KEYS,action) || !Object.hasOwn(KEY_NAMES,code)) return 'Choisissez une lettre, un chiffre ou une touche de la liste.';
    const fixed = Object.values(ALWAYS_KEYS).includes(code);
    if (fixed) return 'Les flèches, Entrée et Échap sont réservées à la navigation.';
    const taken = Object.keys(this.keys).find(other=>other!==action && this.keys[other].includes(code));
    if (taken) return KEY_NAMES[code]+' est déjà utilisé pour « '+CONTROL_KEYS[taken][0]+' ». Choisissez une autre touche.';
    this.bindings[action] = code;
    this.refreshKeys();
    return '';
  }
  saveControls() {
    this.refreshKeys();
    const { largeText, reducedMotion, bindings } = this;
    try {
      localStorage.setItem(CONTROLS_KEY, JSON.stringify({ version:1, largeText, reducedMotion, bindings }));
      return true;
    } catch { return false; }
  }
  directionPressed(...actions) {
    return actions.some(name=>this.wasPressed(...this.keys[name]));
  }
  setPointer(e) {
    this.pointer.moved=e.pointerType==='mouse';
    const r = canvas.getBoundingClientRect();
    this.pointer.x = (e.clientX - r.left) * W / r.width;
    this.pointer.y = (e.clientY - r.top) * H / r.height;
  }
  setupTouch() {
    document.querySelectorAll('[data-touch]').forEach(btn => {
      const name = btn.dataset.touch;
      (this.buttons??={})[name]=btn;
      const start = e => { e.preventDefault(); audio.ensure(); this.touchPressed.add(name); this.touchActions.add(name); };
      const end = e => { e.preventDefault(); this.touchActions.delete(name); };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('click', e => {
        if (e.detail === 0) { audio.ensure(); this.touchPressed.add(name); }
      });
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointercancel', end);
      btn.addEventListener('pointerleave', end);
    });
    const stick = document.getElementById('touch-stick');
    const knob = stick?.querySelector('span');
    if (!stick || !knob) return;
    let active = false;
    const move = e => {
      if (!active) return;
      const r = stick.getBoundingClientRect();
      let x = e.clientX - (r.left + r.width / 2);
      let y = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(x, y) || 1;
      const max = r.width * .32;
      if (d > max) { x = x / d * max; y = y / d * max; }
      this.touchMove.x = x / max; this.touchMove.y = y / max;
      knob.style.transform = `translate(${x}px,${y}px)`;
    };
    stick.addEventListener('pointerdown', e => { audio.ensure(); active = true; stick.setPointerCapture(e.pointerId); move(e); });
    stick.addEventListener('pointermove', move);
    const stop = () => { active = false; this.touchMove.x = this.touchMove.y = 0; knob.style.transform = ''; };
    stick.addEventListener('pointerup', stop); stick.addEventListener('pointercancel', stop); stick.addEventListener('lostpointercapture', stop);
  }
  pollGamepad() {
    let gp;
    // Un navigateur intégré peut interdire l’API Gamepad. Garder clavier et toucher.
    try{gp=Array.from(navigator.getGamepads?.()||[]).find(Boolean);}catch{gp=null;}
    this.padLost=!!this.gp&&!gp&&this.padUsed;
    if(!gp)this.padUsed=false;
    this.gpPressed.clear();
    if (!gp) { this.gpDown.clear(); this.gp = null; return; }
    const next = new Set();
    gp.buttons.forEach((b, i) => { if (b.pressed) next.add(i); });
    for (const i of next) if (!this.gpDown.has(i)) this.gpPressed.add(i);
    if(next.size||Math.hypot(gp.axes[0]||0,gp.axes[1]||0)>.24)this.padUsed=true;
    this.gpDown = next;
    this.gp = gp;
  }
  axis() {
    let x = 0, y = 0;
    if (this.isDown(...this.keys.left)) x--;
    if (this.isDown(...this.keys.right)) x++;
    if (this.isDown(...this.keys.up)) y--;
    if (this.isDown(...this.keys.down)) y++;
    if (this.gp) {
      const gx = Math.abs(this.gp.axes[0]) > .18 ? this.gp.axes[0] : 0;
      const gy = Math.abs(this.gp.axes[1]) > .18 ? this.gp.axes[1] : 0;
      x += gx; y += gy;
      if (this.gp.buttons[14]?.pressed) x--;
      if (this.gp.buttons[15]?.pressed) x++;
      if (this.gp.buttons[12]?.pressed) y--;
      if (this.gp.buttons[13]?.pressed) y++;
    }
    x += this.touchMove.x; y += this.touchMove.y;
    const d = Math.hypot(x, y);
    return d > 1 ? { x: x / d, y: y / d } : { x, y };
  }
  isDown(...codes) { return codes.some(c => this.down.has(c)); }
  wasPressed(...codes) { return codes.some(c => this.pressed.has(c)); }
  actionPressed(name) {
    if (this.touchPressed.delete(name)) {
      this[`touchLatch_${name}`] = this.touchActions.has(name);
      return true;
    }
    if (this.touchActions.has(name)) {
      if (!this[`touchLatch_${name}`]) { this[`touchLatch_${name}`] = true; return true; }
    } else this[`touchLatch_${name}`] = false;
    const gpMap = { attack: 0, power: 2, dash: 1, interact: 3, pause: 9, map: 8 };
    return this.wasPressed(...(this.keys[name] || [])) || (gpMap[name] !== undefined && this.gpPressed.has(gpMap[name]));
  }
  endFrame() {
    this.pressed.clear(); this.released.clear(); this.touchPressed.clear(); this.pointer.clicked = this.pointer.moved = false; this.wheel = 0;
  }
}
const input = new InputManager();

const MASK_ORDER = ['anonyme','garde','corneille','phalene','crapaud','colosse','horloger','spectre'];
const MASKS = {
  anonyme: {
    name: 'L’Anonyme', cost:8, short: 'ANONYME', color: '#d9d2c2', accent: '#7e6d96', speed: 190, attack: 'Lame-Aiguille', power: 'Fil spectral',
    description: 'Rapide et résistant aux attaques mentales. Son esquive traverse les coups.', hint: 'Forme équilibrée.'
  },
  garde: {
    name: 'Garde-Cloche', cost:16, short: 'GARDE', color: '#d8bd74', accent: '#6e7f9b', speed: 155, attack: 'Épée de résonance', power: 'Égide sonore',
    description: 'Puissant au corps à corps. Son égide bloque les projectiles et son visage ouvre les postes militaires.', hint: 'Passe les portes marquées d’une cloche.'
  },
  corneille: {
    name: 'Corneille Voleuse', cost:14, short: 'CORNEILLE', color: '#202231', accent: '#9a6cc0', speed: 225, attack: 'Serres jumelles', power: 'Ruée d’ombre',
    description: 'Très rapide. Sa ruée traverse les herses étroites et inflige des dégâts sur son passage.', hint: 'Les contrebandiers la reconnaissent.'
  },
  phalene: {
    name: 'Phalène Lunaire', cost:22, short: 'PHALÈNE', color: '#e8e0ee', accent: '#8dc2d4', speed: 180, attack: 'Poussière lunaire', power: 'Sommeil nacré',
    description: 'Tire une poussière à distance, endort les ennemis et peut flotter au-dessus du vide.', hint: 'Traverse les gouffres violets.'
  },
  crapaud: {
    name: 'Crapaud des Profondeurs', cost:18, short: 'CRAPAUD', color: '#668b70', accent: '#d7b85f', speed: 165, attack: 'Langue-harpon', power: 'Bile alchimique',
    description: 'Respire sous l’eau, nage rapidement et projette une mare de poison persistante.', hint: 'Traverse les eaux profondes.'
  },
  colosse: {
    name: 'Colosse de Cendre', cost:25, short: 'COLOSSE', color: '#6f5d55', accent: '#e36d3b', speed: 115, attack: 'Poing de forge', power: 'Séisme de cendre',
    description: 'Lent mais dévastateur. Brise les murs fissurés et résiste aux sols enflammés.', hint: 'Pulvérise les blocs marqués d’un poing.'
  },
  horloger: {
    name: 'Horloger Fendu', cost:24, short: 'HORLOGER', color: '#b4a37a', accent: '#61c5c8', speed: 170, attack: 'Aiguille temporelle', power: 'Arrêt local',
    description: 'Fige les ennemis proches et restaure les ponts temporels désaccordés.', hint: 'Répare les dalles marquées d’un sablier.'
  },
  spectre: {
    name: 'Spectre des Archives', cost:20, short: 'SPECTRE', color: '#a6a7ca', accent: '#7768d4', speed: 185, attack: 'Éclat d’âme', power: 'Phase obscure',
    description: 'Devient immatériel et invisible. Traverse les cloisons d’âme pendant sa phase.', hint: 'Traverse les murs marqués d’un œil.'
  }
};

// Le premier chiffre désigne le plus petit indice de MASK_ORDER. Un duo se joue dans les deux sens.
const DUOS = {
  '01':['Point de garde','Renvoie les tirs proches et repousse les ennemis.', {reflect:134, pulse:95, hit:1.5, knock:610}],
  '02':['Aiguilles jumelles','Deux lames traversent la cible. Rend la ruée disponible.', {shots:2, spread:.08, hit:1.1, pierce:2, dash:true}],
  '03':['Cocon blanc','Endort les ennemis alentour et efface les tirs proches.', {clear:130, pulse:106, hit:.9, stun:2.4}],
  '04':['Suture verte','Dissipe le poison et lance trois aiguilles toxiques.', {clean:true, shots:3, spread:.28, hit:.65, poison:2}],
  '05':['Enclume volante','Une aiguille lourde traverse cinq cibles et les étourdit.', {shots:1, hit:3.1, pierce:4, stun:1.45, size:16}],
  '06':['Heure volée','Ralentit le cercle proche et rend la ruée disponible.', {pulse:170, hit:1.8, slow:3, dash:true}],
  '07':['Chas du voile','Trois éclats franchissent les cloisons d’âme.', {shots:3, spread:.18, hit:.95, pierce:1, soul:true}],
  '12':['Plumes de bronze','Renvoie les tirs et lance cinq plumes en éventail.', {reflect:115, shots:5, spread:.34, hit:.6}],
  '13':['Cloche sourde','Protège un instant et lance un trait de sommeil perçant.', {block:.65, shots:1, hit:2, pierce:3, stun:2.5}],
  '14':['Bain de cuivre','Dissipe le poison et renvoie les tirs dans un large rayon.', {clean:true, reflect:215, block:.55}],
  '15':['Glas de forge','Frappe le sol, repousse les assaillants et protège un instant.', {pulse:124, hit:2.4, knock:800, block:.5}],
  '16':['Midi immobile','Efface les tirs proches et gèle les assaillants.', {clear:202, pulse:105, hit:.7, freeze:2.7}],
  '17':['Garde des absents','Un cercle de six âmes traverse les cloisons. Brève protection.', {shots:6, circle:true, hit:.9, soul:true, block:.5}],
  '23':['Pluie de nuit','Sept plumes étourdissent les cibles devant vous.', {shots:7, spread:.32, hit:.46, stun:1.7}],
  '24':['Serres de ciguë','Empoisonne autour de vous et rend la ruée disponible.', {pulse:136, hit:1.5, poison:3, dash:true}],
  '25':['Chute du ciel','Projette deux lourds éclats paralysants de part et d’autre.', {shots:2, circle:true, size:14, hit:2.35, stun:2}],
  '26':['Seconde aile','Gèle un cercle étroit et rend la ruée disponible.', {pulse:90, hit:1.4, freeze:2.4, dash:true}],
  '27':['Vol des ombres','Cinq lames franchissent les cloisons. Rend la ruée disponible.', {shots:5, spread:.44, hit:.69, soul:true, dash:true}],
  '34':['Pollen vénéneux','Quatre grains en croix endorment et empoisonnent.', {shots:4, circle:true, hit:1.15, poison:3, stun:1.75}],
  '35':['Poussière de pierre','Une onde large étourdit et attire les ennemis.', {pulse:178, hit:1.6, knock:-700, stun:1.4}],
  '36':['Lune suspendue','Trois rayons perçants ralentissent et endorment.', {shots:3, spread:.39, hit:.81, pierce:2, slow:3, stun:1.4}],
  '37':['Phare des âmes','Efface les tirs proches. Une âme traverse et endort six cibles.', {clear:95, shots:1, hit:2, pierce:5, stun:2.6, soul:true}],
  '45':['Soufre vif','Écarte et empoisonne les adversaires au corps à corps.', {pulse:108, hit:2.1, poison:2.5, knock:750}],
  '46':['Venin lent','Cinq aiguilles ralentissent les cibles et prolongent le poison.', {shots:5, spread:.36, hit:.45, slow:3, poison:4}],
  '47':['Marée pâle','Huit âmes toxiques traversent les cloisons. Dissipe le poison.', {shots:8, circle:true, hit:.72, poison:2, soul:true, clean:true}],
  '56':['Heure de braise','Attire les ennemis avant de les figer dans la cendre.', {pulse:144, hit:1.9, knock:-910, freeze:2.1}],
  '57':['Brise-tombe','Un grand éclat franchit les cloisons et ralentit quatre cibles.', {shots:1, size:19, hit:3.3, pierce:3, soul:true, slow:2.8}],
  '67':['Dernier cadran','Douze âmes ralentissent en cercle et effacent les tirs proches.', {shots:12, circle:true, hit:.66, slow:2, soul:true, clear:102}]
};
const BROOCHES = [
  ['Sans broche','Aucun bonus actif.'],
  ['Aiguille','Marche et nage accélérées de 8 %.'],
  ['Cloche','Perte de stabilité réduite de moitié sur les coups reçus.'],
  ['Clef du corbeau','Délai entre deux esquives réduit de 20 %.'],
  ['Phalène','Fenêtre de duo prolongée de 2,4 à 4 secondes.'],
  ['Lys','Les poisons subis se dissipent deux fois plus vite.'],
  ['Rubis','Dégâts des attaques et du don augmentés de 10 %.'],
  ['Sablier','Recharge des duos réduite de 5 à 4 secondes.'],
  ['Grimoire','Le duo coûte 8 points de stabilité au lieu de 12.']
];
const COSTUMES = [
  ['Voyage','Les étoffes du premier voyage.'],
  ['Carmin','Velours pourpre bordé de cuivre.', '#e7434c','#5c142e','#ffca78'],
  ['Marée','Soie turquoise brodée de nacre.', '#17ded4','#13465b','#b6fde8'],
  ['Éclipse','Cape indigo sertie de fragments d’améthyste.', '#9777ff','#301a68','#dfc8ff'],
  ['Aube','Brocade solaire de la dernière audience.', '#ffbe3b','#7b3b0d','#fff8cd']
];
const TRACES = [
  ['Discrète','Conserve le repère de visée sobre.'],
  ['Fil de cuivre','Des brins de cuivre s’enroulent à vos pieds.'],
  ['Poussière d’astre','Une constellation entoure votre appui.'],
  ['Treizième heure','Les treize marques de la cloche suivent vos pas.']
];
const FINISHES = [
  ['Origine','Portrait et masque d’origine.'],
  ['Cérémonie','Pare le portrait et le masque de face au repos.']
];
const LOOM_ROWS = ['Visage','Duo','Broche','Tenue','Trace','Masque'];
const LOOM_OPTIONS = [MASK_ORDER,null,BROOCHES,COSTUMES,TRACES,FINISHES];
const duoCode=(a,b)=>a<b?''+a+b:''+b+a;
const styleKey=(face,row)=>'style_'+face+'_'+row+'_';
const duoCount=flags=>Object.keys(DUOS).filter(code=>flags['style_duo_'+code]).length;

// Deux voies par visage. Un point par palier, quatre points au maximum.
const TALENTS = {
  anonyme:[
    {name:'Ourlet',nodes:[
      ['Aiguille longue','L’attaque couvre un rayon de 43 au lieu de 34.'],
      ['Toucher vif','Le délai entre deux attaques passe de 0,28 à 0,24 s.'],
      ['Point de fuite','Le Fil spectral frappe plus large et inflige 1,9 dégâts de base.']
    ]},
    {name:'Ivoire',nodes:[
      ['Second souffle','La stabilité revient à raison de 26 points par seconde.'],
      ['Pas léger','La fenêtre d’esquive parfaite passe de 120 à 170 ms.'],
      ['Visage intact','Une esquive parfaite rend le don et l’attaque disponibles.']
    ]}
  ],
  garde:[
    {name:'Rempart',nodes:[
      ['Ferme appui','L’égide protège 0,35 s de plus.'],
      ['Contrepoids','Bloquer une attaque rend 4 points de stabilité.'],
      ['Miroir poli','Les tirs renvoyés infligent 190 % de leurs dégâts initiaux.']
    ]},
    {name:'Carillon',nodes:[
      ['Grande lame','Le rayon de l’épée passe de 45 à 54.'],
      ['Battant','Les coups d’épée repoussent 40 % plus loin.'],
      ['Heure grave','Sous l’égide, l’épée inflige 25 % de dégâts de plus.']
    ]}
  ],
  corneille:[
    {name:'Serres',nodes:[
      ['Plume d’acier','Les serres frappent dans un rayon de 39 au lieu de 32.'],
      ['Entaille','Les serres ralentissent leurs victimes pendant 0,7 s.'],
      ['Dernier vol','Les serres infligent 35 % de dégâts en plus aux cibles sous 35 % de vie.']
    ]},
    {name:'Envol',nodes:[
      ['Aile noire','Le délai entre deux esquives passe de 0,55 à 0,48 s.'],
      ['Vol rasant','Chaque ennemi traversé rend 3 points de stabilité, une fois par ruée.'],
      ['Rémiges','Les ruées infligent 1,7 dégât de base et ralentissent pendant 1,5 s.']
    ]}
  ],
  phalene:[
    {name:'Pollen',nodes:[
      ['Aile de nacre','La poussière immobilise les ennemis ordinaires pendant 0,55 s.'],
      ['Flocon','La poussière traverse une cible supplémentaire.'],
      ['Pleine lune','La poussière inflige 30 % de dégâts supplémentaires aux cibles étourdies.']
    ]},
    {name:'Lune',nodes:[
      ['Halo','Le rayon du Sommeil nacré augmente de 24.'],
      ['Cocon','Le don procure 0,3 s d’invulnérabilité.'],
      ['Nuit blanche','Le don dissipe les projectiles hostiles à portée.']
    ]}
  ],
  crapaud:[
    {name:'Chasse',nodes:[
      ['Roseau','La langue porte 0,15 s plus loin.'],
      ['Morsure','La langue ralentit sa cible pendant 1,2 s.'],
      ['Venin noir','La langue inflige 30 % de dégâts supplémentaires aux cibles empoisonnées.']
    ]},
    {name:'Marais',nodes:[
      ['Bassin','Le rayon de la mare de bile augmente de 13.'],
      ['Antidote','Le don purge le poison subi.'],
      ['Mare profonde','Les mares ralentissent leurs victimes pendant 1,1 s à chaque contact.']
    ]}
  ],
  colosse:[
    {name:'Brasier',nodes:[
      ['Poing lourd','Le rayon du poing passe de 58 à 68.'],
      ['Élan','Le délai entre deux coups passe de 0,72 à 0,64 s.'],
      ['Scories','Le poing inflige 25 % de dégâts supplémentaires aux cibles à pleine vie.']
    ]},
    {name:'Fonderie',nodes:[
      ['Ancrage','Le Colosse ne recule plus quand il reçoit un coup.'],
      ['Caldeira','Le séisme gagne 22 de rayon de combat. Sa portée sur les murs reste inchangée.'],
      ['Onde sourde','Le séisme étourdit pendant 1,2 s avant résistance.']
    ]}
  ],
  horloger:[
    {name:'Cadran',nodes:[
      ['Fil d’heure','Les aiguilles ralentissent pendant 2,6 s.'],
      ['Balancier','Une aiguille traverse une cible supplémentaire.'],
      ['Minuit','Les aiguilles infligent 40 % de dégâts en plus aux cibles gelées.']
    ]},
    {name:'Sablier',nodes:[
      ['Débordement','Le gel gagne 28 de rayon sans modifier les ponts.'],
      ['Temps volé','Chaque lancement de l’arrêt local rend l’esquive disponible.'],
      ['Dernier grain','L’arrêt local gèle les ennemis ordinaires 1 s de plus et se recharge en 1,7 s.']
    ]}
  ],
  spectre:[
    {name:'Oubli',nodes:[
      ['Parchemin','Un éclat d’âme traverse deux cibles supplémentaires.'],
      ['Rature','Les éclats ralentissent pendant 0,9 s.'],
      ['Nom perdu','Pendant la phase, les éclats infligent 20 % de dégâts de plus.']
    ]},
    {name:'Veille',nodes:[
      ['Lueur','La phase dure 0,55 s de plus.'],
      ['Braise froide','L’invulnérabilité au début de la phase passe à 0,55 s.'],
      ['Feu follet','Entrer en phase lance quatre étincelles d’âme en croix.']
    ]}
  ]
};
const TRIALS=['Don utilisé','Duo déclenché','Esquive parfaite'];
const trialKey=(mask,i)=>'style_trial_'+mask+'_'+i;
const talentKey=(mask,i)=>'style_talent_'+mask+'_'+i;
const talentBudget=(flags,mask)=>1+TRIALS.filter((_,i)=>flags[trialKey(mask,i)]).length;
function talentRanks(flags,mask){
  const ranks=[0,0];
  for(let b=0;b<2;b++)while(ranks[b]<3&&flags[talentKey(mask,b*3+ranks[b])])ranks[b]++;
  return ranks[0]+ranks[1]<=talentBudget(flags,mask)?ranks:[0,0];
}


const THEMES = {
  hub:      { floor:'#272330', floor2:'#312b3b', wall:'#62566c', edge:'#17131f', accent:'#c9a96a', water:'#253348', void:'#08070e', hazard:'#7d342e', fog:'rgba(65,47,79,.16)' },
  city:     { floor:'#303744', floor2:'#39414f', wall:'#707d8c', edge:'#181d25', accent:'#d3b464', water:'#203748', void:'#090c13', hazard:'#82413a', fog:'rgba(51,75,99,.16)' },
  forest:   { floor:'#26392f', floor2:'#304838', wall:'#50664d', edge:'#101b14', accent:'#99c67d', water:'#244b50', void:'#1a122b', hazard:'#7c3e4a', fog:'rgba(75,112,72,.15)' },
  marsh:    { floor:'#2e413d', floor2:'#38504a', wall:'#53675f', edge:'#14201d', accent:'#b8c47d', water:'#1c5962', void:'#111a20', hazard:'#775537', fog:'rgba(43,105,102,.17)' },
  forge:    { floor:'#44352e', floor2:'#523f36', wall:'#776257', edge:'#1f1512', accent:'#e4844f', water:'#2c3f47', void:'#120b09', hazard:'#b34b2e', fog:'rgba(137,67,39,.16)' },
  archives: { floor:'#303047', floor2:'#393955', wall:'#686887', edge:'#171723', accent:'#a89fe5', water:'#292a5b', void:'#090812', hazard:'#754a82', fog:'rgba(91,82,142,.18)' },
  palace:   { floor:'#49434b', floor2:'#57505a', wall:'#8c7d85', edge:'#1c171d', accent:'#edcf87', water:'#39455e', void:'#0c0911', hazard:'#9f3647', fog:'rgba(150,109,130,.14)' }
};

const BOSS_INFO = {
  city: { name:'Le Maréchal des Treize Cloches', sigil:'Cloche', intro:'La ville n’obéit qu’au rythme du Maréchal. Brisez sa cadence.' },
  forest: { name:'La Biche Foudroyée', sigil:'Racine', intro:'Une silhouette de foudre bondit entre les arbres renversés.' },
  marsh: { name:'Le Chœur Noyé', sigil:'Marée', intro:'Sous les eaux, les voix oubliées chantent d’une seule gorge.' },
  forge: { name:'La Mère des Fumées', sigil:'Braise', intro:'La forge entière respire avec elle. Chaque marteau est un battement.' },
  archives: { name:'Le Prince aux Cent Visages', sigil:'Nom', intro:'Il porte les souvenirs de ceux qu’il a effacés. Il portera bientôt les vôtres.' },
  palace: { name:'Le Conservateur', sigil:'', intro:'« Un seul visage. Un seul rôle. Plus jamais de doute. »' }
};

const MEMORY_LORE = {
  city_mem_1: {
    title:'Le Guetteur sans cloche',
    text:'Il sonna l’alarme pour sauver un quartier que la loi avait déjà effacé. Son masque se souvient encore du courage de désobéir.'
  },
  forest_mem_1: {
    title:'L’Éclaireuse des racines',
    text:'Elle apprit à marcher là où le ciel s’était renversé. Son dernier choix fut de guider les autres avant de chercher son propre nom.'
  },
  marsh_mem_1: {
    title:'La Nageuse aux mille reflets',
    text:'Chaque reflet lui proposait une autre vie. Elle les écouta tous, puis conserva la voix qui savait encore demander pardon.'
  },
  forge_mem_1: {
    title:'Le Fondeur patient',
    text:'Il fabriquait des corps de métal sans leur imposer de visage. Les automates l’appelaient père uniquement lorsqu’ils le choisissaient.'
  },
  archives_mem_1: {
    title:'Le Premier nom du Prince',
    text:'Avant les cent visages, il en portait un seul : celui d’un enfant terrifié d’être oublié. Le Conservateur transforma cette peur en prison.'
  }
};

// La seconde voix de chaque souvenir appartient à un témoin du lieu.
const WITNESSES = {
  city:['sentinelle_city','garde','La treizième cloche était fêlée. Il a frappé le métal à mains nues. Je tenais l’échelle.'],
  forest:['enfant_racine','phalene','Elle avait noué mes lacets aux siens. Si je tombais vers le ciel, elle tomberait avec moi.'],
  marsh:['medecin_marais','crapaud','Elle m’a rendu mon nom dans une petite fiole. Depuis, je laisse mes malades écrire le leur.'],
  forge:['automate_forge','horloger','Il m’a donné un ressort et la clé pour l’arrêter. J’ai choisi de remonter le ressort moi-même.'],
  archives:['archiviste','spectre','Sous les cent fiches, il restait un dessin. Deux silhouettes et, sous la plus petite, le mot « moi ».']
};

const ENDING_EPILOGUES = {
  libre: [
    'Les masques parlent encore, mais leurs souvenirs ne donnent plus d’ordres.',
    'Les habitants changent de visage comme on change de chemin : par choix, jamais par condamnation.'
  ],
  sans_masque: [
    'Les artefacts sont brisés, mais leurs talents survivent comme des gestes à réapprendre.',
    'Dans l’Atelier, leurs échos demeurent jouables afin que le monde n’oublie pas ce qu’il a décidé de dépasser.'
  ],
  gardien: [
    'Le trône vous reconnaît comme gardien, pas comme propriétaire des vies qu’il protège.',
    'Chaque masque peut désormais refuser votre main. C’est le premier décret que le palais ne pourra jamais reprendre.'
  ]
};

function makeGrid(w, h, fill = '.') {
  return Array.from({ length: h }, () => Array(w).fill(fill));
}
function setTile(m, x, y, t) { if (x >= 0 && y >= 0 && x < m.w && y < m.h) m.tiles[y][x] = t; }
function rectTiles(m, x, y, w, h, t) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setTile(m, xx, yy, t);
}
function frameTiles(m, x, y, w, h, t = '#') {
  for (let xx = x; xx < x + w; xx++) { setTile(m, xx, y, t); setTile(m, xx, y + h - 1, t); }
  for (let yy = y; yy < y + h; yy++) { setTile(m, x, yy, t); setTile(m, x + w - 1, yy, t); }
}
function lineTiles(m, x1, y1, x2, y2, t) {
  const dx = Math.sign(x2 - x1), dy = Math.sign(y2 - y1);
  let x = x1, y = y1;
  while (true) {
    setTile(m, x, y, t);
    if (x === x2 && y === y2) break;
    if (x !== x2) x += dx;
    if (y !== y2) y += dy;
  }
}
function carve(m, x, y, w, h, t = '.') { rectTiles(m, x, y, w, h, t); }
function pos(tx, ty) { return { x: (tx + .5) * TILE, y: (ty + .5) * TILE }; }
function makeMap(id, title, subtitle, w, h, theme = id) {
  const m = { id, title, subtitle, w, h, theme, tiles: makeGrid(w, h, '.'), entities: [], spawn: pos(3, Math.floor(h / 2)), bossArena: null };
  frameTiles(m, 0, 0, w, h, '#');
  return m;
}
function addEntity(m, type, tx, ty, data = {}) { m.entities.push({ type, ...pos(tx, ty), tx, ty, ...data }); }
function addEnemy(m, kind, tx, ty, data = {}) { addEntity(m, 'enemy', tx, ty, { kind, ...data }); }
function addPickup(m, id, tx, ty, kind = 'shard', amount = 1, data = {}) { addEntity(m, 'pickup', tx, ty, { id, kind, amount, ...data }); }
function addChest(m, id, tx, ty, amount = 3, requires = null) { addEntity(m, 'chest', tx, ty, { id, amount, requires }); }

// Les lendemains. Les habitants indiquent le travail sans imposer une conversation préalable.
// Une adresse par bâtiment, une case par geste. Les chemins ouverts restent franchissables à pied.
const DAWN = {
  hub:{
    name:'La maison des attaches',person:'Lise, apprentie couturière',look:'weaver',from:[14,17],home:[24,16],
    intro:'Je découds les attaches que seule une autre main pouvait ouvrir. Le premier ordre est resté à gauche du métier.',
    libre:'Je couds deux boucles à chaque manteau. La deuxième attend celui qui prendra le relais.',
    sans_masque:'Je rapièce des tabliers. Les anciens métiers se reconnaissent encore à l’usure des manches.',
    gardien:'Le trône exige une attache par visage. Alors je laisse dépasser le fil, juste assez pour le défaire.',
    result:'Une boucle intérieure. Désormais, celui qui porte le masque peut aussi le retirer.',
    steps:[
      {key:'ordre',at:[17,11],mask:'garde',verb:'LIRE L’ORDRE',hint:'Garde · Lire à gauche du métier',line:'« Coudre la boucle à l’envers. » La Tisseuse a laissé son aiguille à droite du métier.'},
      {key:'fil',at:[21,12],mask:'anonyme',verb:'DÉCOUDRE',hint:'Anonyme · Découdre à droite du métier',line:'Un nœud glisse entre vos doigts. Lise passe le fil à l’intérieur de la manche.'}
    ]
  },
  city:{
    name:'La loge de relève',person:'La voyageuse',look:'player',from:[26,10],home:[31,13],
    intro:'Il manque une ligne dans le registre du poste. Où écrire celui qui vient après le garde ?',
    libre:'Deux noms sur une ligne. Pour la première fois nous partageons le poste. La file attend que nous comptions les clés.',
    sans_masque:'Je n’ai toujours pas le coup de main. Mais chaque enfant qui sait ouvrir cette porte peut l’apprendre au suivant.',
    gardien:'Aujourd’hui je recueille les appels. Si je rentre trop tôt, qui entendra les derniers arrivés ?',
    result:'Sous l’auvent de la loge, une place attend les voyageurs de la rue effacée.',
    branches:{
      libre:[
        {key:'registre',at:[14,11],mask:'garde',verb:'SIGNER',hint:'Garde · Signer au poste militaire',line:'La Sentinelle tend son registre. Une seule ligne pour deux postes. Vous la partagez d’un trait.'},
        {key:'releve',at:[26,12],mask:'anonyme',verb:'PASSER LES CLÉS',hint:'Anonyme · Relève à l’entrée de la place',line:'Vous ôtez le masque et passez les clés à la voyageuse. Elle choisit la garde du matin.'}
      ],
      sans_masque:[
        {key:'loquet',at:[14,11],mask:'anonyme',verb:'LEVER LE LOQUET',hint:'Anonyme · Loquet du poste militaire',line:'La poignée résiste. La Sentinelle tire avec vous. Retenez la pression de votre paume.'},
        {key:'lecon',at:[26,12],mask:'anonyme',verb:'GUIDER LA MAIN',hint:'Anonyme · Leçon à l’entrée de la place',line:'La voyageuse répète le geste. L’enfant l’essaie à son tour. La porte s’ouvre sans un son.'}
      ],
      gardien:[
        {key:'refus',at:[14,11],mask:'garde',verb:'ÉCOUTER LE REFUS',hint:'Garde · Écouter au poste militaire',line:'Le Garde refuse la prochaine ronde. Vous posez son support au pied du mur.'},
        {key:'appel',at:[12,12],mask:'anonyme',verb:'FAIRE APPEL',hint:'Anonyme · Appel au sud de la Sentinelle',line:'Les mains vides, vous frappez deux fois. La Sentinelle ouvre de l’intérieur. Une voix réclame le même droit.'}
      ]
    }
  },
  forest:{
    name:'L’abri des passeurs',person:'Sève, guide des racines',look:'moth',from:[12,12],home:[24,14],
    intro:'Les rubans de l’Éclaireuse pendent sous la rive opposée. De là-haut, dis-moi où je peux poser le pied.',
    libre:'Les enfants tracent le chemin du matin. Le soir, les passeurs changent de place avec eux.',
    sans_masque:'Un premier pas, puis un autre. Mes élèves marchent en tenant le fil qui retenait jadis les ailes.',
    gardien:'Mon masque refuse de voler par temps d’orage. J’accompagne désormais les voyageurs à pied.',
    result:'Des empreintes vont et viennent sur la passerelle. Même sans ailes, on peut traverser.',
    steps:[
      {key:'route',at:[22,12],mask:'phalene',verb:'SUIVRE LES RUBANS',hint:'Phalène · Rubans sur la rive est',line:'Sur les racines, trois rubans indiquent deux points d’ancrage. Choisissez où tendre la passerelle. Cette route restera en place.',
        choice:[{title:'TRAJET DIRECT',text:'Droit vers le couchant, sous les éclairs.'},{title:'TROIS SOUCHES',text:'Au sud, à l’abri des branches.'}]},
      {key:'noeud',at:[23,12],mask:'anonyme',verb:'NOUER',hint:'Anonyme · Nouer à la souche de l’est',line:'Vos pieds touchent terre. Sève reprend la corde à deux mains et tend la passerelle.'}
    ]
  },
  marsh:{
    name:'Le dispensaire sur pilotis',person:'Naël, passeur du bac',look:'frog',from:[12,12],home:[25,14],
    intro:'Le Chœur a couvert les derniers mots de trois passagers. Les roseaux des deux îlots et de la rive est vibrent encore.',
    libre:'Chaque voyageur écrit son nom sur le billet. La traversée prend plus de temps. Personne ne reste un numéro.',
    sans_masque:'Sans les branchies du Crapaud, j’ai dû apprendre à ramer. Une digue nous permet de ramener les malades à pied.',
    gardien:'Le Chœur a refusé la liste des noyés. Le Médecin laisse chaque rescapé corriger la sienne.',
    result:'Trois voix distinctes. Les malades traversent la digue sans devoir retenir leur souffle.',
    steps:[
      {key:'cercle',at:[19,7],mask:'crapaud',verb:'ÉCOUTER LE CERCLE',hint:'Crapaud · Roseau de l’îlot nord',line:'Un cercle. « J’ai laissé les amarres libres. Il fallait que le bac revienne pour eux. »'},
      {key:'trait',at:[19,17],mask:'crapaud',verb:'ÉCOUTER LE TRAIT',hint:'Crapaud · Roseau de l’îlot sud',line:'Un trait. « La corde a cassé avant que je puisse la saisir. »'},
      {key:'lune',at:[25,11],mask:'crapaud',verb:'ÉCOUTER LA LUNE',hint:'Crapaud · Roseau sur la rive est',line:'Un croissant. « C’est moi qui ai coupé la corde. Le bac prenait l’eau. »'},
      {key:'aveu',at:[27,13],mask:'anonyme',verb:'RAPPORTER LES VOIX',hint:'Anonyme · Près du Médecin, à l’est',line:'Sur le registre du Médecin vous dessinez les trois signes. Chacun termine enfin sa phrase.'}
    ]
  },
  forge:{
    name:'L’atelier des heures libres',person:'Sept, mécanicien de relève',look:'clock',from:[18,12],home:[27,14],
    intro:'La cloche coupe la parole à mon frère. Arrête le balancier. Il te dira ce qui retient encore son bras.',
    libre:'À chacun son heure de sortie. Nous échangeons les ressorts quand le travail le demande.',
    sans_masque:'J’apprends les rouages par le toucher. Un apprenti me prête sa main pour les petites vis.',
    gardien:'La Mère exigeait une dernière coulée. Le marteau a refusé. J’ai suspendu sa réponse près de l’établi.',
    result:'L’Automate choisit son heure de sortie. Le vieux chemin des scories reste froid.',
    steps:[
      {key:'pendule',at:[24,11],mask:'horloger',power:true,verb:'ARRÊTER',hint:'Horloger · Balancier à droite de l’Automate',line:'Dans le silence, une voix de métal achève sa phrase. « Une heure de plus, pour apprendre à applaudir. »'},
      {key:'gaine',at:[25,13],mask:'colosse',power:true,verb:'BRISER LA GAINE',hint:'Colosse · Gaine au sud du balancier',line:'La gaine se fend. Deux mains de métal se rejoignent. Le premier applaudissement couvre la cloche.'}
    ]
  },
  archives:{
    name:'La bibliothèque des prêts',person:'Albe, relieuse',look:'specter',from:[11,13],home:[33,13],
    intro:'Une fiche, cent signatures et l’empreinte d’un enfant. Cherchez son livre derrière la cloison d’âme.',
    libre:'Nous laissons une ligne libre sur chaque fiche. On peut être auteur aujourd’hui, emprunteur demain.',
    sans_masque:'À force de copier les noms à la main, je reconnais les lecteurs à leur écriture.',
    gardien:'Un livre a refusé le sceau du palais. Nous attendons son auteur pour entendre son appel.',
    result:'Les lecteurs font circuler les livres par un nouveau passage au sud de la cloison.',
    steps:[
      {key:'fiche',at:[31,12],mask:'spectre',verb:'RETROUVER LA FICHE',hint:'Spectre · Fiche derrière la cloison',line:'Une petite main se dessine sur la fiche. Dans la marge, ces mots. « Je l’ai gardée pour qu’on me demande de revenir. »'},
      {key:'livre',at:[35,12],mask:'anonyme',verb:'CLASSER',hint:'Anonyme · Classer à l’est de la fiche',line:'L’Archiviste attend votre geste. À quel rayon laisser le livre de l’enfant ? La cote restera inscrite.',
        choice:[{title:'AUTEURS',text:'Garder la première page écrite par l’enfant.'},{title:'EMPRUNTEURS',text:'Garder la date à laquelle il doit revenir.'}]}
    ]
  },
  palace:{
    name:'La galerie des sept gestes',person:'Iria, gardienne du miroir',look:'crow',from:[6,11],home:[69,17],
    intro:'Votre reflet s’arrête à chaque seuil. Laissez-lui un geste de chaque visage, puis rejoignez-moi dans la salle du trône.',
    libre:'Chaque visiteur choisit le geste qu’il veut transmettre. Chaque matin le reflet apprend un métier différent.',
    sans_masque:'Les silhouettes du verre imitent nos mains. Les visages brisés nous servent encore de modèles.',
    gardien:'Le reflet refuse de me suivre dès que je lui tourne le dos. Je lui ai laissé la dernière salle.',
    result:'Sept gestes sur le verre. Votre reflet, enfin immobile, vous laisse sortir par la galerie.',
    steps:[
      {key:'grade',at:[15,13],mask:'garde',verb:'SALUER',hint:'Garde · Après la première grille',line:'Votre reflet salue un poste vide. Une corde se balance dans le verre.'},
      {key:'plume',at:[20,13],mask:'corneille',verb:'DÉPOSER UNE PLUME',hint:'Corneille · Après la herse',line:'Le reflet ramasse la plume. Au lieu de votre nom, il dessine une fenêtre.'},
      {key:'aile',at:[27,13],mask:'phalene',verb:'DÉPLOYER LES AILES',hint:'Phalène · Après le gouffre',line:'L’ombre des ailes rejoint les racines sous la rive.'},
      {key:'souffle',at:[39,13],mask:'crapaud',verb:'RESPIRER',hint:'Crapaud · Après le bassin',line:'Un cercle se forme sur le verre. Une autre voix reprend son souffle.'},
      {key:'poing',at:[47,13],mask:'colosse',verb:'OUVRIR LA MAIN',hint:'Colosse · Derrière la pierre brisée',line:'Le poing s’ouvre. Dans la paume, un ressort minuscule.'},
      {key:'rouage',at:[59,13],mask:'horloger',verb:'REMONTER',hint:'Horloger · Après le pont',line:'Le ressort tourne. Votre reflet s’arrête une seconde avant vous.'},
      {key:'ombre',at:[68,13],mask:'spectre',verb:'LAISSER PASSER',hint:'Spectre · Devant le trône',line:'Vous traversez le reflet. De l’autre côté du verre, il reste debout.'}
    ]
  }
};

function dawnAvailable(state,id){
  return !!(state.ending&&state.flags.finalDefeated&&
    (id!=='city'||state.flags.house13_public||state.flags.house13_private));
}
function dawnTasks(state,id){
  if(!dawnAvailable(state,id)||state.flags['dawn_'+id])return [];
  const job=DAWN[id],flags=state.flags;
  const steps=job.branches?.[state.ending]||job.steps;
  // Le dernier geste et l’ouverture du refuge sont enregistrés ensemble.
  const pending=steps.filter((step,index)=>index===steps.length-1||!flags['dawn_'+id+'_'+step.key]);
  if(id==='marsh'&&pending.length>1)return pending.filter(step=>step.key!=='aveu');
  const step=pending[0];
  if(id==='forest'&&step?.key==='noeud'&&flags.dawn_forest_south){
    return [{...step,at:[22,16],hint:'Anonyme · Souche sous la rive est'}];
  }
  return pending.slice(0,1);
}

function buildAftermath(m,state){
  const id=m.id,job=DAWN[id],flags=state.flags;
  if(!dawnAvailable(state,id))return m;
  const built=!!flags['dawn_'+id];
  const home=id==='city'&&flags.house13_public?[23,13]:job.home;
  // Ces raccourcis ne ferment jamais une case, même après une reprise sur le passage.
  if(built){
    if(id==='forest')carve(m,16,flags.dawn_forest_south?16:12,5,1,'d');
    if(id==='marsh')carve(m,15,12,8,1,'d');
    if(id==='forge')carve(m,29,14,3,2,'d');
    if(id==='archives')carve(m,29,14,1,1,'d');
    if(id==='palace')addEntity(m,'portal',69,9,{id:'dawn_return',runtime:true,target:'hub',name:'Galerie vers l’Atelier',color:'#f9ce97'});
  }
  addEntity(m,'refuge',...home,{id:'refuge_'+id,name:job.name,built});
  const [x,y]=built?[home[0]-2,home[1]]:job.from;
  addEntity(m,'neighbor',x,y,{id:'neighbor_'+id,name:job.person,look:job.look,built});
  for(const step of dawnTasks(state,id)){
    addEntity(m,'dawn',...step.at,{id:'dawn_'+id+'_'+step.key,name:job.name,step});
  }
  return m;
}

// Chaque serment garde sa progression dans la partie courante, y compris en Éclipse.
// Le cadran est indépendant du temps de jeu. Une garde dure 150 secondes de marche.
const WATCHES=['Aube','Midi','Crépuscule','Nuit'];
const WATCH_HOURS=['06 h','12 h','18 h','00 h'];
const CHIME_BUTTON={x:47,y:179,w:401,h:67};
const HOUR_BUTTON={x:390,y:650,w:275,h:60};
const GESTURES_BUTTON={x:328,y:46,w:342,h:70};
const TRY_GESTURE={x:610,y:628,w:591,h:70};
const PRACTICE_REPLAY={x:442,y:500,w:396,h:77};
const PRACTICE_NEXT={x:442,y:598,w:396,h:77};
// Tranches de la nef du Palais, dans l’ordre réel des sept seuils.
const GESTURES=[
  {mask:'garde',name:'La porte',x:13,width:1,region:1,tip:'La cloche reconnaît le visage du Garde. Passez entre les piliers.'},
  {mask:'corneille',name:'La herse',x:18,width:1,region:1,tip:'Visez les barreaux. Lancez votre ruée vers la droite contre la herse.'},
  {mask:'phalene',name:'Le vide',x:22,width:4,region:2,tip:'Marchez au-dessus du gouffre sans retirer le masque avant la rive.'},
  {mask:'crapaud',name:'Les eaux',x:33,width:5,region:3,tip:'Le Crapaud respire sous l’eau. Nagez jusqu’à la rive opposée.'},
  {mask:'colosse',name:'La brèche',x:45,width:1,region:4,tip:'Approchez du mur fissuré et frappez le sol avec le Séisme de cendre.'},
  {mask:'horloger',name:'Le pont',x:53,width:5,region:4,tip:'Arrêtez le temps au bord du pont. Les dalles réparées restent solides.'},
  {mask:'spectre',name:'La cloison',x:64,width:1,region:5,tip:'Activez la phase à portée de l’œil. Franchissez le voile avant son retour.'}
];
const DISTRICTS=[
  // Nom, position des deux habitants, quart de départ, tournée et quatre répliques de travail.
  ['Maëlle','Perrin',12,10,14,18,0,'La veste vide',
   'Portez à Perrin la veste du premier voyageur. J’ai laissé le col ouvert pour qu’il choisisse son nom.',
   'La veste ira sur la chaise près de la porte. Elle attendra le prochain qui n’a rien.',
   ['Je relève les ourlets avant le départ.','Je teins le lin au jus de mûre.','Je ferme les fenêtres du métier.','J’ai laissé une bobine dehors pour les rêveurs.'],
   ['Je bats le lin derrière les portes.','Je marque les patrons avec un morceau de craie.','Je range les aiguilles par taille.','J’apprends à coudre au toucher.']],
  ['Basile','Lou',4,9,5,13,1,'Le pain des absents',
   'Le registre interdit de nourrir les absents. Portez à Lou les jetons que je n’ai pas rendus.',
   'Je compte trois pains. Demain, on laissera les miches sur le rebord de la fontaine.',
   ['J’écoute les cloches avant de les graisser.','Je compte les jetons du parvis.','Je descends les cordes pour la relève.','J’enroule des chiffons autour des battants.'],
   ['Je retourne la pâte avant la première cloche.','La croûte chante en refroidissant.','Je garde la fournée du soir pour les retardataires.','Le levain travaille même après le couvre-feu.']],
  ['Saule','Orme',4,9,5,15,2,'La graine de ciel',
   'Cette graine monte au lieu de tomber. Donnez-la à Orme avant qu’elle ne s’envole.',
   'Je l’ai plantée sous la table. Nous mangerons bientôt à l’ombre de nos assiettes.',
   ['Je relève les filets entre les branches.','Les feuilles dessinent un chemin sur ma carte.','Je guette les graines de ciel.','Les racines se replient pour dormir.'],
   ['Je retourne les pots suspendus.','Je brosse la mousse des paniers.','Je cueille les champignons bleus.','J’arrose les racines à la lumière des lucioles.']],
  ['Marin','Nacre',4,10,5,14,3,'Le remède du bac',
   'Au fond du bac, cette fiole porte le nom de Nacre. Ne la laissez pas voir son reflet.',
   'Le flacon ne contient que de l’air. Une dernière respiration pour ceux qu’on ramène.',
   ['J’écope le fond du bac.','Je tends un câble entre les cabanes.','Je charge les dernières lanternes.','Je fais la traversée pour les malades.'],
   ['Je fais chauffer l’eau des tisanes.','Je rince les bocaux dans l’eau du large.','Je soigne les plaies du passeur.','J’ouvre les volets du dispensaire.']],
  ['Dune','Ocre',4,10,5,14,0,'La pince froide',
   'Confiez ces tenailles à Ocre. Il est temps de sortir du four la première pièce sans matricule.',
   'Un simple bol. On pourra le donner à qui a faim sans lui demander sa fonction.',
   ['Je surveille la couleur du métal.','Je redresse les pelles de la mine.','Je trempe les lames dans la neige de suie.','Je laisse refroidir mes mains.'],
   ['Je trie les boulets de charbon.','Je retire les pièces du foyer.','Je suspends les moules vides.','Je ferme les vannes du four.']],
  ['Mina','Nils',4,9,5,15,1,'La page blanche',
   'Nils reçoit une page chaque soir. Donnez-lui celle-ci. Le Prince a oublié de la numéroter.',
   'La première feuille libre du royaume. Je vais y dessiner la mer pour ceux qui ne la verront jamais.',
   ['Je dépoussière les cartes du monde.','Je recompte les pages interdites.','Je rapporte les volumes empruntés.','Je dépose une bougie sous chaque rayon.'],
   ['Je taille mes plumes au couteau.','Je trie les encres par parfum.','Je commence le livre des paysages.','Je laisse les pages sécher au clair de lune.']],
  ['Solène','Virgile',4,9,4,16,2,'Une rose au bal',
   'Portez ce bouton de rose à Virgile. La dernière danse de ce soir appartient au jardin.',
   'Je vais l’épingler à ma veste. C’est la première fois qu’on me demande d’entrer par la grande porte.',
   ['Je ferme les rideaux de la salle de bal.','Je compte mes pas en silence.','Je choisis les fleurs du bal.','Je danse parmi les invités sans visage.'],
   ['Je bêche les carrés de roses.','Je taille les buis du Conservateur.','Je balaie la galerie.','Je garde une danse pour les fleurs.']]
];
// Trois coques par région, hors des routes obligatoires et des arènes.
// Les positions en cases restent fixes à travers les saisons et les Lendemains.
const WIND_BELLS=[
  [[21,19],[12,12],[26,11]],
  [[7,10],[18,12],[35,14]],
  [[6,13],[25,12],[39,13]],
  [[6,11],[26,11],[41,13]],
  [[6,11],[24,13],[46,12]],
  [[6,11],[22,14],[43,11]],
  [[6,14],[29,14],[59,12]]
];
const SKY_NAMES=[
  ['fil des matins','or du métier','voile de nacre','lampe des veilleurs'],
  ['buée du beffroi','éclaircie des boulangers','eau des toits','voix dans la brume'],
  ['rosée des racines','feuille volante','pluie des cimes','graine de ciel'],
  ['souffle des noyés','pluie du bac','vent des roseaux','feu du passeur'],
  ['cendre froide','souffle du four','cœur du brasier','suie légère'],
  ['nom dans la brume','page envolée','poussière des rayons','encre de minuit'],
  ['rose du bal','soleil des jardins','eau des verrières','poussière du trône']
];
const SKY_LINES=[
  ['Le fil des clochettes traverse mes ourlets.','Le métier bat au rythme du ciel.'],
  ['Un carillon qui ne donne aucun ordre. Écoutez-le.','Ma pâte se lève au premier son.'],
  ['Ce tintement réveille les graines de ciel.','Les racines se tournent vers la musique.'],
  ['Le bac retrouve la rive à l’oreille.','Les reflets n’imitent pas ce son.'],
  ['Enfin une note que le marteau n’a pas dictée.','Les bols résonnent encore sur l’étagère.'],
  ['Une note a rendu son nom à un livre.','J’ai dessiné le bruit de la mer.'],
  ['La rose bat la mesure. À vous de danser.','Les statues ont tourné la tête.']
];
const LOCAL_SKIES=[
  ['Soie du matin','Poussière d’or','Vent de nacre','Lucioles'],
  ['Bruine','Éclaircie','Averse','Brouillard'],
  ['Rosée','Vent de feuilles','Pluie fine','Spores'],
  ['Brume','Pluie chaude','Vent du lac','Feux follets'],
  ['Cendre','Chaleur','Braises','Suie'],
  ['Brume','Pages au vent','Poussière','Encres bleues'],
  ['Pétales','Soleil','Averse','Poussière lunaire']
];
// Rosaces. Chaque salle rejoue un journal de gestes, jamais un plateau arbitraire.
const REVERS={
  hub:{
    at:[19,5],place:'Mur nord, entre les portails',name:'Les lampes de veille',gift:'Filigrane',
    rule:'Allumez les quatre lampes. Chaque souffle inverse deux ou trois flammes.',
    verbs:['Inverser I et II','Inverser II et III','Inverser III et IV','Inverser I, III et IV'],
    names:['I','II','III','IV'],start:[0,0,0,0],goal:[1,1,1,1],
    move:(a,i)=>a.map((v,k)=>[[0,1],[1,2],[2,3],[0,2,3]][i].includes(k)?1-v:v),
    story:'La Tisseuse gardait une lampe allumée pour les visages qui rentraient seuls.'
  },
  city:{
    at:[3,3],place:'Angle nord-ouest, près du mur',name:'Le puits du beffroi',gift:'Goutte de cuivre',
    rule:'Visez 3 et 4 gouttes. Capacité des bassins de gauche à droite · 3 puis 5.',
    verbs:['Remplir le petit','Vider le petit','Remplir le grand','Verser le grand dans le petit'],
    names:['Petit','Grand'],start:[0,0],goal:[3,4],
    move:([a,b],i)=>{const n=Math.min(3-a,b);return [[3,b],[0,b],[a,5],[a+n,b-n]][i];},
    story:'Au fond du seau, un enfant a gravé sa bouche pour que le puits lui rende sa voix.'
  },
  forest:{
    at:[8,4],place:'Au fond du bosquet nord-ouest',name:'La pépinière aveugle',gift:'Pépin de verre',
    rule:'Faites mûrir les trois pousses ensemble. Chaque pousse plafonne à trois.',
    verbs:['Gauche +1','Décaler vers la droite','Deux bords +1','Milieu +1'],
    names:['Gauche','Milieu','Droite'],start:[0,1,0],goal:[3,3,3],
    move:([a,b,c],i)=>[[a+1,b,c],[c,a,b],[a+1,b,c+1],[a,b+1,c]][i].map(v=>Math.min(v,3)),
    story:'Les Phalènes semaient des yeux de verre. Au printemps, les arbres voyaient la mer.'
  },
  marsh:{
    at:[12,19],place:'Entre la cabane sud et le lac',name:'Le dernier bac',gift:'Dent du passeur',
    rule:'Quai 7 à marée basse. À marée haute, le courant inverse le sens.',
    verbs:['Inverser la marée','Avancer de 2','Avancer de 3','Reculer de 1'],
    names:['Quai','Marée'],start:[1,1],goal:[7,0],
    move:([q,m],i)=>i?[clamp(q+[0,2,3,-1][i]*(m?-1:1),0,8),m]:[q,1-m],
    story:'Le passeur ne réclamait qu’un sourire. Le dernier voyageur lui a laissé sa dent en or.'
  },
  forge:{
    at:[8,19],place:'Au fond du premier four sud',name:'La gorge du four',gift:'Écaille de grès',
    rule:'Forgez deux faces à trois degrés ou plus, puis refroidissez le métal à zéro.',
    verbs:['Baisser de 2','Chauffer de 2','À chaud, forger une face (−3)','Baisser de 1'],
    names:['Degrés','Faces'],start:[0,0],goal:[0,2],
    move:([h,f],i)=>i===2?(h>=3&&f<2?[h-3,f+1]:[h,f]):[clamp(h+[-2,2,0,-1][i],0,6),f],
    story:'Deux faces, une seule jointure. La première ouvrière a forgé son rire avec sa colère.'
  },
  archives:{
    at:[8,4],place:'Au fond du rayon nord-ouest',name:'Le livre à rebours',gift:'Ex-libris',
    rule:'Reliez les feuillets dans l’ordre de un à quatre, de gauche à droite.',
    verbs:['Permuter les deux premiers','Décaler à gauche','Permuter les deux derniers','Lire à l’envers'],
    names:['A','B','C','D'],start:[4,2,3,1],goal:[1,2,3,4],
    story:'Entre les feuillets, des centaines de cils. Les lecteurs laissaient une trace de leur regard.',
    move:([a,b,c,d],i)=>[[b,a,c,d],[b,c,d,a],[a,b,d,c],[d,c,b,a]][i]
  },
  palace:{
    at:[9,4],place:'Première chapelle au nord',name:'Le vitrail jumeau',gift:'Lune de poche',
    rule:'Alignez les trois reflets. Après quatre, chaque anneau revient à zéro.',
    verbs:['Rose +1, Lune −1','Jour +2','Rose et Jour +1','Jour et Lune +1'],
    names:['Rose','Jour','Lune'],start:[1,3,2],goal:[4,4,4],
    move:(a,i)=>a.map((v,k)=>(v+5+[[1,0,-1],[0,2,0],[1,1,0],[0,1,1]][i][k])%5),
    story:'Sous les deux visages du vitrail, le verrier a signé avec son empreinte nue.'
  }
};
const reversSolved=(site,board)=>board.every((v,k)=>v===site.goal[k]);
function reversBoard(site,moves){
  let board=site.start;
  for(const key of moves){
    if(reversSolved(site,board))break;
    board=site.move(board,Number(key));
  }
  return board;
}
// Recherche au plus court sur un espace fini (125 positions au maximum).
function reversStep(site,board){
  const queue=[[board,null]],seen=new Set([board.join()]);
  for(const [a,first] of queue){
    for(let i=0;i<4;i++){
      const b=site.move(a,i),key=b.join();
      if(reversSolved(site,b))return first??i;
      if(!seen.has(key)){seen.add(key);queue.push([b,first??i]);}
    }
  }
  return -1;
}
const COMPANY_BUTTON={x:696,y:650,w:510,h:60};
const COMPANIONS=[
  {
    name:'Ysée',relay:'Tir renforcé',role:'Éclaireuse',color:'#a9e3ad',skill:'Flèche de lisière',delay:5,
    aid:'Tire sur le danger le plus proche à moins de six dalles.',
    quest:'Le chemin des petites bottes',
    intro:'Je guidais les enfants par les toits. La nuit des masques, la cloche a sonné avant que je puisse les compter.',
    steps:[
      {region:'city',at:[10,13],mask:'garde',name:'Le sifflet',hint:'Cité · Deux pas au sud du premier autel',line:'Sous la cire, les dents de lait ont creusé deux sillons. Quelqu’un a soufflé dans le sifflet après le couvre-feu.'},
      {region:'forest',at:[25,6],mask:'phalene',name:'Les rubans',hint:'Forêt · Bosquet nord après le ravin',line:'Quinze rubans. Ils se sont comptés eux-mêmes. Le dernier montre la route d’un village sans cloche.'}
    ],
    question:'Les enfants ont laissé une carte pour les prochains fugitifs. Qui doit pouvoir la lire ?',
    paths:[
      {title:'GRAVER',text:'Sur les portes. La flèche traverse une cible.',line:'On a gravé le chemin au ras du sol. Chaque matin, je découvre une nouvelle porte marquée.'},
      {title:'CODER',text:'Dans un chant. La flèche étourdit brièvement.',line:'Ils ont caché le nom du village dans la dernière note. Je ne la siffle que pour ceux qui me la demandent.'}
    ]
  },{
    name:'Baran',relay:'Étourdit les ennemis',role:'Forgeron',color:'#ffbb82',skill:'Enclume jumelle',delay:12,
    aid:'Absorbe la moitié d’un coup ennemi. Les pièges restent dangereux.',
    quest:'Le métal qui respire',
    intro:'J’ai forgé des masques pendant vingt ans. Une fillette m’a demandé pourquoi le sien ne laissait pas passer les larmes.',
    steps:[
      {region:'marsh',at:[6,19],mask:'crapaud',name:'Le moule',hint:'Marais · Cabane au sud, avant le lac',line:'L’eau est passée à travers le moule. À hauteur des yeux, deux minces conduits. Cette enfant avait déjà la solution.'},
      {region:'forge',at:[20,17],mask:'colosse',name:'Le soufflet',hint:'Forge · Four du sud après le mur fissuré',line:'Tu entends ce souffle ? Mon premier apprenti a réussi à faire pleurer le bronze. Ici, tous les masques sont ses enfants.'}
    ],
    question:'Le vieux soufflet tiendra encore une nuit. Que devons-nous forger ensemble ?',
    paths:[
      {title:'RIVETS',text:'Recoudre les masques. La parade rend 15 de stabilité.',line:'J’ai laissé l’empreinte de nos deux pouces sur chaque rivet. La petite les a pris pour des yeux.'},
      {title:'RESSORTS',text:'Libérer les mains. La parade recharge l’esquive.',line:'Avec le ressort sous le menton, un simple sourire suffit à ouvrir le masque.'}
    ]
  },{
    name:'Lin',relay:'8 de stabilité',role:'Relieuse des Archives',color:'#9fd7ff',skill:'Marge blanche',delay:9,
    aid:'Après un don, restitue 12 de stabilité si vous avez dépensé au moins 12.',
    quest:'Une page pour deux',
    intro:'Ma sœur et moi portions le même nom. Le jour du recensement, on nous a donné une seule chaise.',
    steps:[
      {region:'city',at:[30,16],mask:'corneille',name:'La liste',hint:'Cité · Au sud du carillon, sur la place',line:'L’encre s’efface sous ton aile. Deux écritures différentes. Elle serrait sa plume dans le poing, moi entre deux doigts.'},
      {region:'archives',at:[43,5],mask:'spectre',name:'Le buvard',hint:'Archives · Dernier rayon nord après la cloison',line:'Regarde à contre-jour. Elle a signé au dos de la page chaque fois qu’on me présentait le registre.'}
    ],
    question:'Le registre a une page blanche. Comment faire de la place à ma sœur ?',
    paths:[
      {title:'DÉDOUBLER',text:'Deux feuillets. La marge rend aussi 0,5 de vie.',line:'Elle a signé sa page et je l’ai reconnue au bruit de la plume. Elle écrit toujours trop fort.'},
      {title:'DÉPLIER',text:'Un grand feuillet. La marge rend 24 de stabilité.',line:'Nous avons déplié la page d’un bout à l’autre de la rue. Les voisins ont apporté leurs chaises.'}
    ]
  },{
    name:'Quatre',relay:'Esquive rechargée',role:'Corbeau mécanique',color:'#ffdc83',skill:'Aile de cuivre',delay:7,
    aid:'Intercepte un projectile ennemi qui approche à moins de deux dalles.',
    quest:'Le quatrième coup',
    intro:'Trois coups pour livrer un ordre. Quatre pour l’annuler. Mon maître a limé la dernière dent de ma roue.',
    steps:[
      {region:'forge',at:[45,6],mask:'horloger',name:'La roue',hint:'Forge · Machine nord après le pont',line:'Le cran s’emboîte. Trois coups, puis un quatrième. On peut annuler les ordres. Je me souviens de mon nom.'},
      {region:'palace',at:[9,20],mask:'anonyme',name:'La dépêche',hint:'Palais · Première chapelle au sud, avant la grille',line:'Ordre de fermer toutes les fenêtres. La date a disparu. Le destinataire, c’est moi.'}
    ],
    question:'Le pli est à moi. Il me reste une course. Vers quelle fenêtre dois-je voler ?',
    paths:[
      {title:'RENVOYER',text:'Chez le maître. Les tirs repartent en sens inverse.',line:'Il a ouvert sa fenêtre pour lire mon refus. Mission accomplie.'},
      {title:'DÉCHIRER',text:'Vers la rue. Intercepter recharge le don.',line:'J’ai donné une lettre à chaque enfant. Ils ont composé des mots que je ne connais pas encore.'}
    ]
  }
];

function buildHub(state) {
  const m = makeMap('hub', 'L’Atelier des Visages', 'Entre deux identités', 38, 25, 'hub');
  m.spawn = pos(19, 20);
  rectTiles(m, 4, 4, 30, 17, 'd');
  frameTiles(m, 4, 4, 30, 17, '#');
  carve(m, 17, 20, 5, 1);
  carve(m, 17, 4, 5, 1);
  // Alcôves et atelier central.
  rectTiles(m, 15, 8, 8, 7, 'o');
  frameTiles(m, 15, 8, 8, 7, '#');
  carve(m, 18, 14, 2, 1);
  rectTiles(m, 7, 7, 5, 4, 'o'); frameTiles(m, 7, 7, 5, 4, '#'); carve(m, 9, 10, 1, 1);
  rectTiles(m, 27, 7, 5, 4, 'o'); frameTiles(m, 27, 7, 5, 4, '#'); carve(m, 29, 10, 1, 1);
  rectTiles(m, 7, 14, 5, 4, 'o'); frameTiles(m, 7, 14, 5, 4, '#'); carve(m, 9, 14, 1, 1);
  rectTiles(m, 27, 14, 5, 4, 'o'); frameTiles(m, 27, 14, 5, 4, '#'); carve(m, 29, 14, 1, 1);
  // Cercle de couture.
  for (let y = 16; y <= 21; y++) for (let x = 15; x <= 23; x++) {
    const d = distXY(x, y, 19, 18.5);
    if (d < 3.2) setTile(m, x, y, 'c');
  }
  addEntity(m, 'npc', 19, 12, {
    id:'tisseuse', name:'La Tisseuse', look:'weaver',
    lines: state.ending ? ENDING_EPILOGUES[state.ending] : state.flags.finalDefeated ? [
      'Le palais est silencieux. Pour la première fois, les masques ne chuchotent plus par peur.',
      'Ce monde portera les visages qu’il choisira. Et vous, quel nom porterez-vous demain ?'
    ] : [
      'Votre visage a été effacé, mais l’effacement vous a rendu libre.',
      'Chaque masque conserve un talent, une faute et un souvenir. Portez-les sans les laisser vous porter.',
      'Les portails s’éveilleront à mesure que vous récupérerez les cinq Sceaux Primordiaux.'
    ]
  });
  addEntity(m, 'loom', 19, 10, { id:'metier', name:'Métier de couture' });
  addEntity(m, 'savepoint', 19, 17, { id:'miroir', name:'Miroir sans reflet' });
  addEntity(m,'npc',16,17,{id:'theatre',name:'Théâtre des échos'});
  addEntity(m,'npc',22,17,{id:'company',name:'Compagnons'});
  addEntity(m, 'portal', 9, 9, { target:'city', name:'Cité des Cloches', requires:null, color:'#8097ad' });
  addEntity(m, 'portal', 29, 9, { target:'forest', name:'Forêt Renversée', requires:'boss_city', color:'#79a875' });
  addEntity(m, 'portal', 9, 16, { target:'marsh', name:'Marais aux Mille Reflets', requires:'boss_forest', color:'#62a3a1' });
  addEntity(m, 'portal', 29, 16, { target:'forge', name:'Forge des Géants', requires:'boss_marsh', color:'#b76845' });
  addEntity(m, 'portal', 14, 6, { target:'archives', name:'Archives des Noms Morts', requires:'boss_forge', color:'#8278bd' });
  addEntity(m, 'portal', 24, 6, { target:'palace', name:'Palais du Visage Unique', requires:'all_sigils', color:'#d1b778' });
  if (state.flags.boss_archives && !state.flags.gift_health) addEntity(m, 'pickup', 19, 6, { id:'gift_health', kind:'heart', amount:1, label:'Cœur de mémoire' });
  return buildAftermath(m,state);
}

function buildCity(state) {
  const m = makeMap('city', 'La Cité des Cloches', 'Le son y tient lieu de loi', 50, 23, 'city');
  m.spawn = pos(3, 11);
  // Faubourgs.
  rectTiles(m, 5, 3, 6, 5, 'd'); frameTiles(m, 5, 3, 6, 5); carve(m, 7, 7, 2, 1);
  rectTiles(m, 5, 15, 6, 5, 'd'); frameTiles(m, 5, 15, 6, 5); carve(m, 7, 15, 2, 1);
  rectTiles(m, 16, 3, 7, 5, 'd'); frameTiles(m, 16, 3, 7, 5); carve(m, 18, 7, 2, 1);
  rectTiles(m, 16, 15, 7, 5, 'd'); frameTiles(m, 16, 15, 7, 5); carve(m, 18, 15, 2, 1);
  // Mur militaire et porte identitaire.
  lineTiles(m, 13, 1, 13, 21, '#');
  setTile(m, 13, 10, 'G'); setTile(m, 13, 11, 'G'); setTile(m, 13, 12, 'G');
  // Place centrale et carillon.
  rectTiles(m, 25, 5, 9, 13, 'c');
  frameTiles(m, 25, 5, 9, 13, '#');
  carve(m, 25, 10, 1, 3); carve(m, 33, 10, 1, 3);
  setTile(m, 29, 8, '!'); setTile(m, 29, 14, '!');
  addEntity(m, 'cord', 29, 11, { id:'thirteenth', name:'Corde du carillon' });
  addEntity(m, 'house', 27, 7, { id:'house13', name:'Maison sans numéro' });
  // Porte d’arène.
  lineTiles(m, 38, 1, 38, 21, '#'); carve(m, 38, 10, 1, 3);
  rectTiles(m, 39, 2, 10, 19, 'a');
  m.bossArena = { x:39*TILE, y:2*TILE, w:10*TILE, h:19*TILE };
  addEntity(m, 'portal', 2, 19, { target:'hub', name:'Retour à l’Atelier', color:'#ad96bd' });
  if (!state.player.unlocked.includes('garde')) addEntity(m, 'shrine', 9, 11, { mask:'garde', id:'mask_garde' });
  addEntity(m, 'npc', 12, 9, {
    id:'sentinelle_city', name:'Sentinelle aveugle', look:'guard',
    dynamic:'cityGate'
  });
  addEntity(m, 'npc', 20, 11, {
    id:'contrebandiere', name:'Contrebandière', look:'crow', dynamic:'crowGuild'
  });
  addChest(m, 'city_chest_guard', 8, 5, 4, 'garde');
  // Après le Maréchal la cour est sûre. La herse s’ouvre au pillage du coffre.
  if(state.flags.boss_city&&!state.collected.city_chest_crow)lineTiles(m,18,15,19,15,'C');
  addChest(m, 'city_chest_crow', 20, 17, 5, 'corneille');
  addPickup(m, 'city_mem_1', 18, 5, 'memory', 1, { label:'Souvenir du guetteur' });
  addPickup(m, 'city_stab_1', 31, 11, 'stability', 1, { label:'Éclat de résonance' });
  if (!state.flags.boss_city) {
    addEnemy(m, 'guard', 16, 11); addEnemy(m, 'guard', 21, 9); addEnemy(m, 'archer', 21, 14);
    addEnemy(m, 'guard', 28, 10); addEnemy(m, 'archer', 31, 7); addEnemy(m, 'guard', 35, 12);
    addEnemy(m, 'boss', 44, 11, { bossKind:'marshal', name:BOSS_INFO.city.name, hp:38, r:32 });
  } else addEntity(m, 'sigilPedestal', 44, 11, { sigil:'Cloche' });
  return buildAftermath(m,state);
}

function buildForest(state) {
  const m = makeMap('forest', 'La Forêt Renversée', 'Les racines regardent le ciel', 54, 25, 'forest');
  m.spawn = pos(3, 12);
  // Bosquets / racines.
  for (const r of [[6,3,6,5],[6,17,6,5],[23,3,7,6],[24,17,7,5],[34,5,5,5],[35,16,5,5]]) {
    rectTiles(m, ...r, 'd'); frameTiles(m, ...r, '#');
  }
  carve(m, 8, 7, 2, 1); carve(m, 8, 17, 2, 1); carve(m, 25, 8, 2, 1); carve(m, 26, 17, 2, 1);
  carve(m, 36, 9, 2, 1); carve(m, 36, 16, 2, 1);
  // Ravin lunaire.
  rectTiles(m, 16, 1, 5, 23, 'V');
  for (let y = 2; y < 23; y += 4) setTile(m, 18, y, 'v');
  // Clairière du boss.
  lineTiles(m, 42, 1, 42, 23, '#'); carve(m, 42, 11, 1, 3);
  rectTiles(m, 43, 2, 10, 21, 'a');
  m.bossArena = { x:43*TILE, y:2*TILE, w:10*TILE, h:21*TILE };
  addEntity(m, 'portal', 2, 21, { target:'hub', name:'Retour à l’Atelier', color:'#ad96bd' });
  if (!state.player.unlocked.includes('phalene')) addEntity(m, 'shrine', 10, 12, { mask:'phalene', id:'mask_phalene' });
  addEntity(m, 'npc', 8, 12, { id:'enfant_racine', name:'L’Enfant-Racine', look:'moth', dynamic:'forestHint' });
  addChest(m, 'forest_chest_1', 27, 5, 5, 'phalene');
  addChest(m, 'forest_chest_2', 37, 18, 5, 'corneille');
  addPickup(m, 'forest_mem_1', 26, 19, 'memory', 1, { label:'Souvenir de l’éclaireuse' });
  addPickup(m, 'forest_heart_1', 36, 7, 'heart', 1, { label:'Cœur de sève' });
  if (!state.flags.boss_forest) {
    addEnemy(m, 'hound', 12, 8); addEnemy(m, 'wisp', 13, 17);
    addEnemy(m, 'hound', 24, 12); addEnemy(m, 'wisp', 29, 10); addEnemy(m, 'hound', 33, 14);
    addEnemy(m, 'wisp', 39, 9);
    addEnemy(m, 'boss', 48, 12, { bossKind:'doe', name:BOSS_INFO.forest.name, hp:44, r:30 });
  } else addEntity(m, 'sigilPedestal', 48, 12, { sigil:'Racine' });
  return buildAftermath(m,state);
}

function buildMarsh(state) {
  const m = makeMap('marsh', 'Les Marais aux Mille Reflets', 'Tout reflet rêve de prendre votre place', 55, 25, 'marsh');
  m.spawn = pos(3, 12);
  rectTiles(m, 5, 4, 6, 5, 'd'); frameTiles(m, 5, 4, 6, 5); carve(m, 7, 8, 2, 1);
  rectTiles(m, 5, 16, 6, 5, 'd'); frameTiles(m, 5, 16, 6, 5); carve(m, 7, 16, 2, 1);
  // Lac profond.
  rectTiles(m, 15, 1, 8, 23, '~');
  // Îlots.
  rectTiles(m, 17, 5, 3, 3, '.'); rectTiles(m, 18, 16, 3, 3, '.');
  // Village noyé.
  rectTiles(m, 27, 4, 7, 6, 'd'); frameTiles(m, 27, 4, 7, 6); carve(m, 29, 9, 2, 1);
  rectTiles(m, 27, 15, 7, 6, 'd'); frameTiles(m, 27, 15, 7, 6); carve(m, 29, 15, 2, 1);
  rectTiles(m, 36, 8, 4, 9, '~');
  lineTiles(m, 43, 1, 43, 23, '#'); carve(m, 43, 11, 1, 3);
  rectTiles(m, 44, 2, 10, 21, 'a');
  m.bossArena = { x:44*TILE, y:2*TILE, w:10*TILE, h:21*TILE };
  addEntity(m, 'portal', 2, 21, { target:'hub', name:'Retour à l’Atelier', color:'#ad96bd' });
  if (!state.player.unlocked.includes('crapaud')) addEntity(m, 'shrine', 9, 12, { mask:'crapaud', id:'mask_crapaud' });
  addEntity(m, 'npc', 29, 12, { id:'medecin_marais', name:'Médecin des roseaux', look:'frog', dynamic:'marshHint' });
  addChest(m, 'marsh_chest_1', 18, 6, 5, 'crapaud');
  addChest(m, 'marsh_chest_2', 31, 18, 5, 'phalene');
  addPickup(m, 'marsh_mem_1', 31, 6, 'memory', 1, { label:'Souvenir de la nageuse' });
  addPickup(m, 'marsh_stab_1', 38, 12, 'stability', 1, { label:'Perle de stabilité' });
  if (!state.flags.boss_marsh) {
    addEnemy(m, 'slime', 12, 10); addEnemy(m, 'leech', 18, 12); addEnemy(m, 'leech', 21, 7);
    addEnemy(m, 'slime', 27, 12); addEnemy(m, 'archer', 32, 12); addEnemy(m, 'leech', 38, 12);
    addEnemy(m, 'boss', 49, 12, { bossKind:'choir', name:BOSS_INFO.marsh.name, hp:50, r:34 });
  } else addEntity(m, 'sigilPedestal', 49, 12, { sigil:'Marée' });
  return buildAftermath(m,state);
}

function buildForge(state) {
  const m = makeMap('forge', 'La Forge des Géants', 'Chaque machine se souvient de son créateur', 61, 25, 'forge');
  m.spawn = pos(3, 12);
  rectTiles(m, 5, 4, 7, 5, 'd'); frameTiles(m, 5, 4, 7, 5); carve(m, 7, 8, 2, 1);
  rectTiles(m, 5, 16, 7, 5, 'd'); frameTiles(m, 5, 16, 7, 5); carve(m, 7, 16, 2, 1);
  // Mur fissuré.
  lineTiles(m, 15, 1, 15, 23, '#');
  setTile(m, 15, 10, 'B'); setTile(m, 15, 11, 'B'); setTile(m, 15, 12, 'B'); setTile(m, 15, 13, 'B');
  // Fonderie.
  rectTiles(m, 19, 4, 9, 6, 'd'); frameTiles(m, 19, 4, 9, 6); carve(m, 22, 9, 2, 1);
  rectTiles(m, 19, 15, 9, 6, 'd'); frameTiles(m, 19, 15, 9, 6); carve(m, 22, 15, 2, 1);
  rectTiles(m, 29, 1, 3, 23, '!');
  carve(m, 29, 11, 3, 3, '.');
  // Gouffre temporel.
  rectTiles(m, 34, 1, 6, 23, 'V');
  rectTiles(m, 35, 10, 4, 5, 'R');
  // Machines finales.
  rectTiles(m, 43, 4, 7, 5, 'd'); frameTiles(m, 43, 4, 7, 5); carve(m, 45, 8, 2, 1);
  rectTiles(m, 43, 16, 7, 5, 'd'); frameTiles(m, 43, 16, 7, 5); carve(m, 45, 16, 2, 1);
  lineTiles(m, 51, 1, 51, 23, '#'); carve(m, 51, 11, 1, 3);
  rectTiles(m, 52, 2, 8, 21, 'a');
  m.bossArena = { x:52*TILE, y:2*TILE, w:8*TILE, h:21*TILE };
  addEntity(m, 'portal', 2, 21, { target:'hub', name:'Retour à l’Atelier', color:'#ad96bd' });
  if (!state.player.unlocked.includes('colosse')) addEntity(m, 'shrine', 10, 12, { mask:'colosse', id:'mask_colosse' });
  if (!state.player.unlocked.includes('horloger')) addEntity(m, 'shrine', 27, 12, { mask:'horloger', id:'mask_horloger' });
  addEntity(m, 'npc', 22, 12, { id:'automate_forge', name:'Automate fendu', look:'clock', dynamic:'forgeHint' });
  addChest(m, 'forge_chest_1', 23, 6, 6, 'colosse');
  addChest(m, 'forge_chest_2', 47, 18, 6, 'horloger');
  addPickup(m, 'forge_mem_1', 25, 18, 'memory', 1, { label:'Souvenir du fondeur' });
  addPickup(m, 'forge_heart_1', 47, 6, 'heart', 1, { label:'Cœur incandescent' });
  if (!state.flags.boss_forge) {
    addEnemy(m, 'automaton', 12, 12); addEnemy(m, 'archer', 20, 12); addEnemy(m, 'automaton', 25, 12);
    addEnemy(m, 'wisp', 31, 8); addEnemy(m, 'automaton', 43, 12); addEnemy(m, 'archer', 48, 10);
    addEnemy(m, 'boss', 56, 12, { bossKind:'mother', name:BOSS_INFO.forge.name, hp:58, r:38 });
  } else addEntity(m, 'sigilPedestal', 56, 12, { sigil:'Braise' });
  return buildAftermath(m,state);
}

function buildArchives(state) {
  const m = makeMap('archives', 'Les Archives des Noms Morts', 'Ici, les souvenirs lisent les visiteurs', 58, 25, 'archives');
  m.spawn = pos(3, 12);
  // Rayonnages.
  for (const r of [[5,3,7,5],[5,17,7,5],[20,3,7,6],[20,16,7,6],[31,4,6,7],[31,15,6,6],[41,3,6,6],[41,17,6,5]]) {
    rectTiles(m, ...r, 'd'); frameTiles(m, ...r, '#');
  }
  carve(m, 7, 7, 2, 1); carve(m, 7, 17, 2, 1); carve(m, 22, 8, 2, 1); carve(m, 22, 16, 2, 1);
  carve(m, 33, 10, 2, 1); carve(m, 33, 15, 2, 1);
  carve(m, 43, 8, 2, 1); carve(m, 43, 17, 2, 1);
  // Première serrure à briser, puis cloison d’âme.
  lineTiles(m, 14, 1, 14, 23, '#'); setTile(m, 14, 10, 'B'); setTile(m, 14, 11, 'B'); setTile(m, 14, 12, 'B'); setTile(m, 14, 13, 'B');
  lineTiles(m, 29, 1, 29, 23, '#'); setTile(m, 29, 9, 'S'); setTile(m, 29, 10, 'S'); setTile(m, 29, 11, 'S'); setTile(m, 29, 12, 'S'); setTile(m, 29, 13, 'S'); setTile(m, 29, 14, 'S');
  lineTiles(m, 48, 1, 48, 23, '#'); carve(m, 48, 11, 1, 3);
  rectTiles(m, 49, 2, 8, 21, 'a');
  m.bossArena = { x:49*TILE, y:2*TILE, w:8*TILE, h:21*TILE };
  addEntity(m, 'portal', 2, 21, { target:'hub', name:'Retour à l’Atelier', color:'#ad96bd' });
  if (!state.player.unlocked.includes('spectre')) addEntity(m, 'shrine', 23, 12, { mask:'spectre', id:'mask_spectre' });
  addEntity(m, 'npc', 9, 12, { id:'archiviste', name:'L’Archiviste sans bouche', look:'specter', dynamic:'archiveHint' });
  addChest(m, 'archives_chest_1', 23, 5, 7, 'spectre');
  addChest(m, 'archives_chest_2', 44, 19, 7, 'horloger');
  addPickup(m, 'archives_mem_1', 34, 7, 'memory', 1, { label:'Souvenir du prince' });
  addPickup(m, 'archives_stab_1', 44, 6, 'stability', 1, { label:'Nom stabilisé' });
  if (!state.flags.boss_archives) {
    addEnemy(m, 'librarian', 11, 9); addEnemy(m, 'maskhunter', 18, 12); addEnemy(m, 'librarian', 25, 12);
    addEnemy(m, 'maskhunter', 34, 12); addEnemy(m, 'librarian', 40, 10); addEnemy(m, 'maskhunter', 45, 14);
    addEnemy(m, 'boss', 53, 12, { bossKind:'prince', name:BOSS_INFO.archives.name, hp:66, r:34 });
  } else addEntity(m, 'sigilPedestal', 53, 12, { sigil:'Nom' });
  return buildAftermath(m,state);
}

function buildPalace(state) {
  const m = makeMap('palace', 'Le Palais du Visage Unique', 'Le dernier rôle attend son acteur', 74, 27, 'palace');
  m.spawn = pos(3, 13);
  // Longue nef d’épreuves, chaque seuil valide une transformation.
  for (let x = 7; x < 66; x += 10) {
    rectTiles(m, x, 3, 5, 6, 'd'); frameTiles(m, x, 3, 5, 6, '#'); carve(m, x + 2, 8, 1, 1);
    rectTiles(m, x, 18, 5, 6, 'd'); frameTiles(m, x, 18, 5, 6, '#'); carve(m, x + 2, 18, 1, 1);
  }
  lineTiles(m, 13, 1, 13, 25, '#'); setTile(m, 13, 12, 'G'); setTile(m, 13, 13, 'G'); setTile(m, 13, 14, 'G');
  lineTiles(m, 18, 1, 18, 25, '#'); setTile(m, 18, 12, 'C'); setTile(m, 18, 13, 'C'); setTile(m, 18, 14, 'C');
  rectTiles(m, 22, 1, 4, 25, 'V');
  rectTiles(m, 33, 1, 5, 25, '~');
  lineTiles(m, 45, 1, 45, 25, '#'); setTile(m, 45, 11, 'B'); setTile(m, 45, 12, 'B'); setTile(m, 45, 13, 'B'); setTile(m, 45, 14, 'B'); setTile(m, 45, 15, 'B');
  rectTiles(m, 53, 1, 5, 25, 'V'); rectTiles(m, 54, 11, 3, 5, 'R');
  lineTiles(m, 64, 1, 64, 25, '#'); for (let y = 10; y <= 16; y++) setTile(m, 64, y, 'S');
  lineTiles(m, 66, 1, 66, 25, '#'); carve(m, 66, 12, 1, 3);
  rectTiles(m, 67, 2, 6, 23, 'a');
  m.bossArena = { x:67*TILE, y:2*TILE, w:6*TILE, h:23*TILE };
  addEntity(m, 'portal', 2, 23, { target:'hub', name:'Retour à l’Atelier', color:'#ad96bd' });
  addEntity(m, 'npc', 8, 13, { id:'echo_anonyme', name:'Votre ancien reflet', look:'player', dynamic:'palaceHint' });
  addPickup(m, 'palace_heart_1', 30, 6, 'heart', 1, { label:'Cœur sans maître' });
  addPickup(m, 'palace_stab_1', 50, 20, 'stability', 1, { label:'Volonté intacte' });
  addChest(m, 'palace_chest_1', 59, 6, 10, 'spectre');
  if (!state.flags.finalDefeated) {
    addEnemy(m, 'guard', 17, 13); addEnemy(m, 'wisp', 29, 10); addEnemy(m, 'leech', 35, 13);
    addEnemy(m, 'automaton', 42, 13); addEnemy(m, 'librarian', 60, 13);
    addEnemy(m, 'boss', 70, 13, { bossKind:'conservator', name:BOSS_INFO.palace.name, hp:92, r:38 });
  } else if (!state.ending) addEntity(m, 'endingPedestal', 70, 13, { name:'Trône vide' });
  else addEntity(m, 'npc', 70, 13, { id:'trone_muet', name:'Le Trône muet', look:'specter', lines:ENDING_EPILOGUES[state.ending] });
  return buildAftermath(m,state);
}

const MAP_BUILDERS = { hub:buildHub, city:buildCity, forest:buildForest, marsh:buildMarsh, forge:buildForge, archives:buildArchives, palace:buildPalace };
const REGIONS = Object.keys(MAP_BUILDERS);
const FOE_FRAMES = ['guard','archer','hound','wisp','slime','leech','automaton','librarian','maskhunter',
  'marshal','doe','choir','mother','prince','conservator','weaver'];
const NPC_FRAMES = ['guard','crow','moth','frog','clock','specter','player'];
const SIGILS = Object.values(BOSS_INFO).map(b=>b.sigil).filter(Boolean);
// Les caveaux n'ouvrent aucun seuil de la campagne. Chaque énigme tient sur un plateau indépendant.
const VAULTS={
  city:{
    name:'Le beffroi sans battant',at:[8,17],keyMask:'garde',hint:'Maison au sud du premier autel',color:'#f9c26e',
    story:'Sous les pavés, gardez la mesure du quartier disparu.',
    reveal:'On a fondu ma cloche pour frapper des pièces. Éloi en a gardé une. Quand il marche, toute la rue résonne.',
    rule:'Additionnez les coups. Deux fois de suite la même cloche brise l’écho.',
    rooms:[
      {name:'La relève',init:[0,-1],bells:[2,3,5],goal:7},
      {name:'Le couvre-feu',init:[0,-1],bells:[2,4,5],goal:11},
      {name:'La treizième heure',init:[0,-1],bells:[2,3,5],goal:13}
    ]
  },
  forest:{
    name:'Le jardin suspendu',at:[9,19],keyMask:'phalene',hint:'Bosquet sud avant le ravin',color:'#c4e780',
    story:'À la racine du ciel, une branche attend le printemps.',
    reveal:'Je n’ai jamais coupé les racines. J’ai retourné l’arbre pour que les enfants voient où boit la forêt.',
    rule:'Faites fleurir toutes les pousses. Toucher une pousse inverse aussi ses voisines immédiates.',
    rooms:[
      {name:'La graine',init:[0,1,0]},
      {name:'Les greffes',init:[0,1,1,0]},
      {name:'La canopée',init:[1,0,1,0,1]}
    ]
  },
  marsh:{
    name:'La cale des reflets',at:[7,6],keyMask:'crapaud',hint:'Cabane au nord avant le lac',color:'#8aedd7',
    story:'Les passeurs mesuraient le tirant d’eau en pleurs.',
    reveal:'Ils avaient compté trois corps dans la barque. Le quatrième reflet, c’était moi. J’ai ramené la barque.',
    rule:'Dosez les bassins. L’eau coule jusqu’à vider la source ou remplir l’autre bassin.',
    rooms:[
      {name:'La citerne',init:[6,0,0],caps:[6,4,2],goal:[2,2,2]},
      {name:'Le contrepoids',init:[7,0,0],caps:[7,4,3],goal:[5,2,0]},
      {name:'La ligne de flottaison',init:[8,0,0],caps:[8,5,3],goal:[4,4,0]}
    ]
  },
  forge:{
    name:'La fabrique de minuit',at:[21,6],keyMask:'horloger',hint:'Four nord après le mur fissuré',color:'#ffa171',
    story:'Sous la fonte, une seconde échappe au contremaître.',
    reveal:'La première heure libre, personne n’a bougé. Puis un géant a fabriqué une petite chaise pour sa fille.',
    rule:'Alignez les aiguilles sur midi. Un cran à droite fait tourner les voisines d’un cran à gauche.',
    rooms:[
      {name:'Le ressort',init:[3,2,3]},
      {name:'La chaîne',init:[1,0,3,2]},
      {name:'La dernière relève',init:[3,1,1,2,2]}
    ]
  },
  archives:{
    name:'Le rayon des ratures',at:[33,18],keyMask:'spectre',hint:'Rayon sud après le voile',color:'#ddbbff',
    story:'Six pages déliées retiennent le silence d’un prince.',
    reveal:'Le Prince m’avait confié son vrai nom. J’ai rendu la page blanche. Lui seul pouvait décider de la remplir.',
    rule:'Reformez le mot en échangeant deux pages voisines. Choisissez la couture entre elles.',
    rooms:[
      {name:'L’encrier',init:[2,0,3,1],word:'ÉCHO'},
      {name:'La page arrachée',init:[2,4,1,3,0],word:'ANCRE'},
      {name:'Le nom refusé',init:[4,2,0,5,3,1],word:'VISAGE'}
    ]
  },
  palace:{
    name:'Les deux captifs',at:[49,5],keyMask:'anonyme',hint:'Chapelle nord avant le pont',color:'#ffe79c',
    story:'Une glace sépare deux personnes du même corps.',
    reveal:'J’étais le premier visage du Conservateur. Il m’a déposé ici pour ne plus entendre sa propre voix trembler.',
    rule:'Réunissez les deux visages sur l’étoile. Le reflet va à l’opposé. Un mur arrête un seul visage.',
    rooms:[
      {name:'La loge',init:[0,14],walls:[1,13],goal:7},
      {name:'Les coulisses',init:[0,4],walls:[5,7,9],goal:8},
      {name:'Le dernier miroir',init:[4,10],walls:[1,5,8,12],goal:9}
    ]
  }
};
// En Éclipse, la dernière salle garde la règle apprise et change de mécanisme.
const ECLIPSE_ROOMS={
  city:{name:'La veille des absents',init:[0,-1],bells:[3,4,7],goal:23},
  forest:{name:'Le printemps nocturne',init:[0,1,1,1,0]},
  marsh:{name:'La traversée de nuit',init:[10,0,0],caps:[10,7,3],goal:[5,5,0]},
  forge:{name:'Les heures volées',init:[2,1,1,2,1]},
  archives:{name:'Le livre de la sortie',init:[5,3,4,1,2,0],word:'PORTES'},
  palace:{name:'Le bal des captifs',init:[4,10],walls:[1,6,9,13],goal:3}
};
const VALVES=[[0,1],[0,2],[1,0],[1,2],[2,0],[2,1]];
const VAULT_ARROWS=['Gauche','Haut','Bas','Droite'];
function vaultActions(id,room){
  if(id==='city')return room.bells.map(n=>'+'+n);
  if(id==='marsh')return VALVES.map(([a,b])=>'ABC'[a]+' → '+'ABC'[b]);
  if(id==='palace')return VAULT_ARROWS;
  if(id==='archives')return Array.from({length:room.init.length-1},(_,i)=>(i+1)+' ↔ '+(i+2));
  return room.init.map((_,i)=>String(i+1));
}
function vaultStep(id,room,board,i){
  const next=board.slice();
  switch(id){
    case 'city':
      next[0]+=room.bells[i];
      next[1]=i===board[1]?-2:i;
      break;
    case 'forest':
    case 'forge':
      for(let j=Math.max(0,i-1);j<=Math.min(board.length-1,i+1);j++){
        next[j]=id==='forest'?1-board[j]:(board[j]+(i===j?1:3))%4;
      }
      break;
    case 'marsh': {
      const [a,b]=VALVES[i],water=Math.min(board[a],room.caps[b]-board[b]);
      if(!water)return null;
      next[a]-=water;next[b]+=water;
      break;
    }
    case 'archives':
      next[i]=board[i+1];next[i+1]=board[i];
      break;
    case 'palace':
      for(let j=0;j<2;j++){
        const square=board[j]+(j?-1:1)*[-1,-5,5,1][i];
        if(square>=0&&square<15&&Math.abs(board[j]%5-square%5)<=1&&!room.walls.includes(square))next[j]=square;
      }
      if(next[0]===board[0]&&next[1]===board[1])return null;
      break;
  }
  return next;
}
function vaultSolved(id,room,board){
  switch(id){
    case 'city': return board[0]===room.goal&&board[1]!==-2;
    case 'forest': return board.every(n=>n===1);
    case 'marsh': return board.every((n,i)=>n===room.goal[i]);
    case 'forge': return board.every(n=>n===0);
    case 'archives': return board.every((n,i)=>room.word[n]===room.word[i]);
    case 'palace': return board.every(n=>n===room.goal);
  }
}
// L'indice est le prochain geste possible depuis le plateau réel, y compris après un détour.
function vaultRoute(id,room,start){
  const n=vaultActions(id,room).length;
  const queue=[[start,'']],seen=new Set([String(start)]);
  for(const [board,path] of queue){
    if(vaultSolved(id,room,board))return path;
    if(id==='city'&&(board[0]>room.goal||board[1]===-2))continue;
    for(let i=0;i<n;i++){
      const next=vaultStep(id,room,board,i);
      if(!next||seen.has(String(next)))continue;
      queue.push([next,path+i]);seen.add(String(next));
    }
  }
  return null;
}

const SOUND_RECT = {x:62,y:611,w:234,h:70};
const TRAILS = [
  'Parlez à la Tisseuse. Ses portails relient toutes les régions.',
  'Le Garde-Cloche franchit les grilles. Après le Maréchal, essayez la ruée de la Corneille à la herse du sud.',
  'Franchissez les brèches avec la Phalène. La Corneille ouvre les passages étroits.',
  'Le Crapaud traverse les eaux. Cherchez le Chœur au-delà des roseaux.',
  'Le Colosse pulvérise les murs fissurés. L’Horloger restaure les ponts brisés.',
  'Le Spectre franchit les voiles. Cherchez le dernier Sceau dans les rayonnages.',
  'Réunissez les cinq Sceaux et traversez les épreuves des masques jusqu’au trône.'
];

function freshState() {
  return {
    version: SAVE_VERSION, cycle: 0, worldTime: 0,
    mapId: 'hub',
    checkpoint: { mapId:'hub', x:19.5*TILE, y:20.5*TILE },
    player: {
      hp: 8, maxHp: 8, stability: 100, maxStability: 100,
      mask: 'anonyme', unlocked: ['anonyme'], shards: 0, memories: 0,
      upgrades: {}, sigils: []
    },
    flags: {}, collected: {}, destroyed: {}, repaired: {},
    playtime: 0, deaths: 0, ending: null, seenIntro: false
  };
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const safeNumber = (value, fallback, min, max) => Number.isFinite(Number(value)) ? clamp(Number(value), min, max) : fallback;
const safeBooleanMap = value => {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([key, enabled]) => /^[a-z0-9_:,-]+$/i.test(key) && enabled === true));
};

function normalizeSave(input) {
  if (!isRecord(input) || !isRecord(input.player)) return null;
  if (![1, SAVE_VERSION].includes(Number(input.version))) return null;

  const state = freshState();
  if(input.cycle!==undefined&&(!Number.isInteger(input.cycle)||!CYCLES[input.cycle]))return null;
  state.cycle=input.cycle||0;
  const validMaps = Object.keys(MAP_BUILDERS);
  state.mapId = validMaps.includes(input.mapId) ? input.mapId : 'hub';
  state.flags = safeBooleanMap(input.flags);
  // Un palier isolé ne vaut pas ses prérequis. Une allocation hors budget rend ses points.
  for(const mask of MASK_ORDER){
    const ranks=talentRanks(state.flags,mask);
    for(let i=0;i<6;i++)if(i%3>=ranks[Math.floor(i/3)])delete state.flags[talentKey(mask,i)];
  }
  state.allyWait=safeNumber(input.allyWait,0,0,12);
  state.collected = safeBooleanMap(input.collected);
  state.destroyed = safeBooleanMap(input.destroyed);
  state.repaired = safeBooleanMap(input.repaired);
  if(isRecord(input.revers)){
    state.revers={};
    for(const id of REGIONS){
      const moves=input.revers[id];
      if(state.flags['revers_'+id]||typeof moves!=='string'||!/^[0-3]{0,64}$/.test(moves))continue;
      if(!reversSolved(REVERS[id],reversBoard(REVERS[id],moves)))state.revers[id]=moves;
    }
  }
  if(state.flags.vault_inside||input.pendingUnlock||!state.flags['revers_'+state.mapId]&&state.revers?.[state.mapId]==null){
    delete state.flags.revers_inside;
  }
  if(isRecord(input.vaults)){
    state.vaults={};
    for(const id of Object.keys(VAULTS)){
      const progress=input.vaults[id];
      if(!isRecord(progress)||!Number.isInteger(progress.room)||!VAULTS[id].rooms[progress.room])continue;
      const moves=typeof progress.moves==='string'&&/^[0-5]{0,64}$/.test(progress.moves)?progress.moves:'';
      state.vaults[id]={room:progress.room,moves};
    }
  }
  state.playtime = safeNumber(input.playtime, 0, 0, 60 * 60 * 10000);
  state.worldTime=safeNumber(input.worldTime,0,0,Number.MAX_SAFE_INTEGER-1200);
  state.deaths = Math.floor(safeNumber(input.deaths, 0, 0, 100000));
  state.ending = ['libre','sans_masque','gardien'].includes(input.ending) ? input.ending : null;
  state.seenIntro = input.seenIntro === true;
  state.introIndex = Math.floor(safeNumber(input.introIndex,0,0,3));
  state.pendingUnlock = MASK_ORDER.includes(input.pendingUnlock) ? input.pendingUnlock : null;

  const sourcePlayer = input.player;
  const unlocked = Array.isArray(sourcePlayer.unlocked)
    ? [...new Set(sourcePlayer.unlocked.filter(mask => MASK_ORDER.includes(mask)))]
    : [];
  if (!unlocked.includes('anonyme')) unlocked.unshift('anonyme');

  const progressionMasks = [
    ['boss_city',['garde','corneille']],
    ['boss_forest',['phalene']],
    ['boss_marsh',['crapaud']],
    ['boss_forge',['colosse','horloger']],
    ['boss_archives',['spectre']]
  ];
  for (const [flag, masks] of progressionMasks) {
    if (state.flags[flag]) for (const mask of masks) if (!unlocked.includes(mask)) unlocked.push(mask);
  }

  const maxHp = safeNumber(sourcePlayer.maxHp, 8, 4, 40);
  const maxStability = safeNumber(sourcePlayer.maxStability, 100, 40, 400);
  const upgrades = safeBooleanMap(sourcePlayer.upgrades);
  state.player = {
    hp: safeNumber(sourcePlayer.hp, maxHp, 0, maxHp),
    maxHp,
    stability: safeNumber(sourcePlayer.stability, maxStability, 0, maxStability),
    maxStability,
    mask: unlocked.includes(sourcePlayer.mask) ? sourcePlayer.mask : 'anonyme',
    unlocked,
    shards: Math.floor(safeNumber(sourcePlayer.shards, 0, 0, 99999)),
    memories: Math.floor(safeNumber(sourcePlayer.memories, 0, 0, Object.keys(MEMORY_LORE).length)),
    upgrades: Object.fromEntries(Object.entries(upgrades).filter(([mask]) => unlocked.includes(mask) && mask !== 'anonyme')),
    sigils: Array.isArray(sourcePlayer.sigils)
      ? [...new Set(sourcePlayer.sigils.filter(sigil => sigil && Object.values(BOSS_INFO).some(info => info.sigil === sigil)))]
      : []
  };

  const expectedSigils = [
    ['boss_city','Cloche'],['boss_forest','Racine'],['boss_marsh','Marée'],['boss_forge','Braise'],['boss_archives','Nom']
  ];
  for (const [flag, sigil] of expectedSigils) if (state.flags[flag] && !state.player.sigils.includes(sigil)) state.player.sigils.push(sigil);
  state.player.memories = Math.max(state.player.memories, Object.keys(MEMORY_LORE).filter(id => state.collected[id]).length);

  const checkpoint = isRecord(input.checkpoint) ? input.checkpoint : {};
  state.checkpoint = {
    mapId: validMaps.includes(checkpoint.mapId) ? checkpoint.mapId : state.mapId,
    x: safeNumber(checkpoint.x, state.mapId === 'hub' ? 19.5*TILE : 3.5*TILE, TILE, 100000),
    y: safeNumber(checkpoint.y, state.mapId === 'hub' ? 20.5*TILE : 12.5*TILE, TILE, 100000)
  };
  return state;
}

// Oscillation analytique amortie au point d'appui. Les collisions restent sur la simulation.
function recoil(actor,x,y,force){
  if(actor.game.reducedMotion||!force)return;
  const length=Math.hypot(x,y);
  if(!length)return;
  const mass=actor.bossKind?3.4:actor.mask==='colosse'?2.3:actor.mask==='garde'?1.5:1;
  actor.impact={x:x/length,y:y/length,amplitude:Math.min(1.3,force)/mass,age:0};
}
function settle(actor,dt){
  if(actor.impact&&(actor.game.reducedMotion||(actor.impact.age+=dt)>=.34))actor.impact=null;
}
function lean(actor){
  const k=actor.impact;
  if(!k||actor.game.reducedMotion)return;
  const impulse=1.68*k.amplitude*Math.sin(k.age*26)*Math.exp(-k.age*11);
  ctx.translate(impulse*k.x*3,impulse*k.y*3);
  ctx.rotate(impulse*k.x*.18);
}

// Les pans du fil s'inclinent autour de l'attache au col. Les profils décrivent
// le rayon de l'orbite, la hauteur, le nombre de pans et la vitesse angulaire.
const RITES={
  anonyme:[38,33,6,1],garde:[40,28,8,.6],corneille:[51,31,9,1.3],phalene:[48,43,10,.7],
  crapaud:[41,32,7,.55],colosse:[54,23,7,.45],horloger:[46,32,12,.9],spectre:[44,45,8,-.85]
};

class Player {
  constructor(game, saved) {
    this.game = game;
    this.x = 0; this.y = 0; this.r = 15;
    this.vx = 0; this.vy = 0;
    this.facing = { x:1, y:0 };
    this.hp = saved.hp; this.maxHp = saved.maxHp;
    this.stability = saved.stability; this.maxStability = saved.maxStability;
    this.mask = saved.mask || 'anonyme';
    this.unlocked = [...(saved.unlocked || ['anonyme'])];
    this.shards = saved.shards || 0;
    this.memories = saved.memories || 0;
    this.upgrades = { ...(saved.upgrades || {}) };
    if(game.state.cycle)for(const m of this.unlocked)if(game.state.flags['inherited_'+m])this.upgrades[m]=true;
    this.sigils = [...(saved.sigils || [])];
    this.attackCD = 0; this.powerCD = 0; this.dashCD = 0;
    this.duoTime=0;this.duoCD=0;
    this.strikeTime=0; this.running=false;
    this.strikeBuffer=0; this.dodgeWindow=0; this.counterTime=0;
    this.dashTimer = 0; this.dashDir = { x:1, y:0 }; this.dashHit = new Set();
    this.invuln = 0; this.block = 0; this.phase = 0; this.stun = 0;
    this.lastDamage = 99; this.lastPower = 99; this.maskLock = 0;
    this.poison = 0; this.poisonTick = 0;
    this.transformFlash=0;this.ritualLength=.45;this.previousMask=this.mask;
    this.gait=0;this.trail=[];this.dashLength=.18;this.strikeLength=.2;
  }
  serialize() {
    return {
      hp:this.hp, maxHp:this.maxHp, stability:this.stability, maxStability:this.maxStability,
      mask:this.mask, unlocked:[...this.unlocked], shards:this.shards, memories:this.memories,
      upgrades:{...this.upgrades}, sigils:[...this.sigils]
    };
  }
  setPosition(p) { this.x = p.x; this.y = p.y; }
  upgraded(mask = this.mask) { return !!this.upgrades[mask]; }
  talent(i){return !!this.game.state.flags[talentKey(this.mask,i)];}
  earnTrial(i){
    const g=this.game,key=trialKey(this.mask,i);
    if(g.state.flags[key]||!this.unlocked.includes(this.mask))return;
    g.state.flags[key]=true;
    const message='Maîtrise · '+MASKS[this.mask].short+' +1 · Équipement › Talents';
    g.toast(message,'#ffdea4');g.announce(message);
    g.saveGame(false);
  }
  damageMultiplier() { return (this.upgraded()?1.25:1)*(this.brooch===6?1.1:1); }
  powerCost(base=MASKS[this.mask].cost) { return this.upgraded() ? base * .8 : base; }
  speed() {
    let s = MASKS[this.mask]?.speed || 180;
    const t = this.game.tileAtWorld(this.x, this.y);
    if (t === '~' && this.mask === 'crapaud') s *= 1.18;
    if (this.poison > 0) s *= .82;
    if(this.brooch===1)s*=1.08;
    return s;
  }
  canAct() { return this.stun <= 0 && this.game.mode === 'playing'; }
  update(dt) {
    this.attackCD -= dt; this.powerCD -= dt; this.dashCD -= dt;
    this.duoTime=Math.max(0,this.duoTime-dt);this.duoCD=Math.max(0,this.duoCD-dt);
    this.strikeTime-=dt;this.running=false;
    if(this.trail.length){
      for(const point of this.trail)point.life-=dt;
      while(this.trail.length&&this.trail[0].life<=0)this.trail.shift();
    }
    this.dodgeWindow-=dt;this.strikeBuffer-=dt;this.counterTime=Math.max(0,this.counterTime-dt);
    this.invuln -= dt; this.block -= dt; this.phase -= dt; this.stun -= dt; this.maskLock -= dt;
    settle(this,dt);
    this.transformFlash -= dt; this.lastDamage += dt; this.lastPower += dt;
    if (this.poison > 0) {
      this.poison -= dt*(this.brooch===5?2:1); this.poisonTick -= dt;
      if (this.poisonTick <= 0) { this.poisonTick = 1; this.takeDamage(.5, null, true); }
    }
    if (this.mask !== 'anonyme' && this.lastPower > .8 && this.lastDamage > 1.2) {
      this.stability = Math.min(this.maxStability, this.stability + dt * (this.upgraded() ? 15 : 11));
    } else if (this.mask === 'anonyme') {
      this.stability = Math.min(this.maxStability, this.stability + dt * (this.talent(3)?26:20));
    }
    if (this.stability <= 0 && this.mask !== 'anonyme') {
      this.stability = 0; this.game.forceMaskBreak();
    }
    if (!this.canAct()) return;

    const axis = input.axis();
    if (Math.hypot(axis.x, axis.y) > .1) {
      const d = Math.hypot(axis.x, axis.y) || 1;
      this.facing.x = axis.x / d; this.facing.y = axis.y / d;
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      if(!this.game.reducedMotion&&(!this.trail.length||dist(this,this.trail.at(-1))>=12)){
        this.trail.push({x:this.x,y:this.y,life:.115});
      }
      const dashSpeed = this.mask === 'corneille' ? 720 : 590;
      this.game.moveActor(this, this.dashDir.x * dashSpeed * dt, this.dashDir.y * dashSpeed * dt, true);
      if (this.mask === 'corneille') {
        for (const e of this.game.enemies) {
          if (!e.dead && !this.dashHit.has(e) && circleHit(this, e, 10)) {
            this.dashHit.add(e);
            const strong=this.talent(5);
            if(this.talent(4)&&e.invuln<=0&&(!e.bossKind||this.game.playerInsideBossArena()))this.stability=Math.min(this.maxStability,this.stability+3);
            e.takeDamage((strong?1.7:1.25)*this.damageMultiplier(),this.dashDir.x*240,this.dashDir.y*240,{shadow:true,slow:strong?1.5:0});
          }
        }
      }
    } else {
      const speed=this.speed(),x=this.x,y=this.y;
      this.game.moveActor(this,axis.x*speed*dt,axis.y*speed*dt,false);
      const traveled=Math.hypot(this.x-x,this.y-y);
      this.running=traveled>.05;
      if(this.running){
        const next=this.gait+traveled/(this.mask==='colosse'?99:84);
        if(Math.floor(next*2)!==Math.floor(this.gait*2)){
          this.game.footstep(axis);
        }
        this.gait=next%1;
      }
      if (input.actionPressed('dash')) this.startDash();
    }

    // Le Fil spectral suit le temps de jeu. Une pause ne doit pas consommer son impact.
    if(this.threadHit&&(this.threadHit.time-=dt)<=1e-8){
      const {wide,mult}=this.threadHit;
      this.threadHit=null;
      this.game.melee(this,this.x,this.y,wide?63:48,(wide?1.9:1.4)*mult,200,MASKS.anonyme.accent,{mask:'anonyme'});
      if(!this.canAct())return;
    }
    // Retenir une frappe un peu précoce, jamais une touche maintenue.
    if(input.actionPressed('attack'))this.strikeBuffer=.14;
    if(this.strikeBuffer>0&&this.attackCD<=0&&this.dashTimer<=0)this.attack();
    if (input.actionPressed('power')) this.power();

    const tile = this.game.tileAtWorld(this.x, this.y);
    if (tile === '!' && this.mask !== 'colosse' && this.invuln <= 0) this.takeDamage(.5, null, true);
  }
  startDash(force = false) {
    if ((!force && this.dashCD > 0) || this.stun > 0) return;
    this.dashCD = this.mask === 'corneille' ? (this.talent(3)?.48:.55) : .85;
    if(this.brooch===3)this.dashCD*=.8;
    this.dashTimer = this.mask === 'corneille' ? .28 : .18;
    this.dashLength=this.dashTimer;this.trail.length=0;this.strikeTime=0;
    this.dodgeWindow=this.invuln<=0 ? (this.mask==='anonyme'&&this.talent(4)?.17:.12) : 0;
    this.invuln = Math.max(this.invuln, this.dashTimer + .05);
    this.dashDir = { ...this.facing };
    this.dashHit.clear();
    audio.cue('dash');
    this.game.footstep(this.dashDir);
    this.game.spawnBurst(this.x, this.y, MASKS[this.mask].accent, 7, 120);
  }
  // Cinq angles peints. Les trois autres conservent le même appui au sol par symétrie.
  motionPose(){
    const dash=this.dashTimer>0,strike=this.strikeTime>0&&!dash;
    const aim=dash?this.dashDir:this.facing;
    const angle=strike?this.strikeAngle:Math.atan2(aim.y,aim.x);
    const octant=(Math.round(angle*4/Math.PI)+8)%8;
    const row=[2,1,0,1,2,3,4,3][octant],flip=octant>=3&&octant<=5;
    const moving=this.running&&!this.game.reducedMotion;
    const beat=moving?Math.floor(this.gait*4):0;
    const face=this.mask;
    const idx=MASK_ORDER.indexOf(face);
    const pose=(action,sheet,frame,lift=0,reach=0,mirror=flip)=>({
      action,sheet,frame,angle,octant,row,flip:mirror,lift,reach
    });
    const pass=row*16+idx,flight=pass+8;
    const contact=()=>pose('contact',['actors','bearings','compass','bearings','compass'][row],
      [8,0,8,8,0][row]+idx,0,0,(row===0||row===4)?beat===3:flip);
    if(dash){
      const q=clamp(1-this.dashTimer/this.dashLength,0,1);
      if(!this.game.reducedMotion&&q>.84)return pose('land','stride',pass);
      if(!this.game.reducedMotion&&q<.13)return contact();
      return pose('dash','stride',flight,this.game.reducedMotion?0:5*Math.sin(Math.PI*q));
    }
    if(strike){
      const q=1-this.strikeTime/this.strikeLength;
      if(!this.game.reducedMotion&&q<.21)return pose('raise','duel',pass,0,-2);
      if(!this.game.reducedMotion&&q>.8)return pose('recover','stride',pass);
      const reach=this.game.reducedMotion?0:Math.sin(Math.PI*q)*(face==='colosse'?9:5);
      return row===0?pose('hit','actors',16+idx,0,reach):pose('hit','duel',flight,0,reach);
    }
    if(this.transformFlash>0&&!this.game.reducedMotion){
      const q=1-this.transformFlash/this.ritualLength;
      if(q<.18)return pose('release','stride',row*16+MASK_ORDER.indexOf(this.previousMask),q*20);
      if(q<.4)return pose('weave','duel',8+idx,Math.sin(q*Math.PI)*9,0,false);
      if(q<.82)return pose('appear','stride',flight,(1-q)*12);
    }
    if(moving){
      if(beat===1||beat===3)return contact();
      return pose('pass','stride',beat===0?pass:flight,Math.abs(Math.cos(this.gait*TAU))*2);
    }
    if(row===0||this.game.map?.id==='hub')return pose('idle','actors',idx,0,0,false);
    return pose('idle','stride',pass);
  }
  beginTransformation(previous,duration){
    this.previousMask=previous;
    this.duoTime=0;
    this.ritualLength=duration;this.transformFlash=duration;
    this.strikeTime=0;this.strikeBuffer=0;
    this.gait=0;
  }
  attack() {
    if (this.attackCD > 0 || this.dashTimer > 0) return;
    this.strikeLength=this.mask==='colosse'?.34:this.mask==='garde'?.27:this.mask==='corneille'?.19:.22;
    this.strikeTime=this.strikeLength;
    this.strikeBuffer=0;this.strikeAngle=Math.atan2(this.facing.y,this.facing.x);
    const mult = this.damageMultiplier();
    // Le tir garde le visage et la riposte du départ, même après un changement de masque.
    const strike={mask:this.mask,counter:this.counterTime>0};
    this.counterTime=0;
    const fx = this.x + this.facing.x * 30;
    const fy = this.y + this.facing.y * 30;
    switch (this.mask) {
      case 'anonyme':
        this.attackCD = this.talent(1)?.24:.28; this.game.melee(this, fx, fy, this.talent(0)?43:34, 1.15 * mult, 150, MASKS.anonyme.accent,{strike}); audio.cue('attack'); break;
      case 'garde':
        this.attackCD = .48; this.game.melee(this,fx,fy,this.talent(3)?54:45,1.9*mult*(this.block>0&&this.talent(5)?1.25:1),this.talent(4)?350:250,MASKS.garde.accent,{strike}); audio.cue('heavy'); break;
      case 'corneille':
        this.attackCD = .22; this.game.melee(this,fx,fy,this.talent(0)?39:32,mult,130,MASKS.corneille.accent,{strike,slow:this.talent(1)?.7:0,finish:this.talent(2)}); audio.cue('attack'); break;
      case 'phalene':
        this.attackCD = .38; this.game.projectile(this, this.x + this.facing.x*20, this.y + this.facing.y*20, this.facing.x*430, this.facing.y*430, 8, 1.05*mult, 1.2, { strike, color:MASKS.phalene.accent, kind:'dust', stun:this.talent(0)?.55:.35, pierce:this.talent(1)?1:0, bonus:this.talent(2)?'stun':null }); audio.cue('attack'); break;
      case 'crapaud':
        this.attackCD = .46; this.game.projectile(this, this.x + this.facing.x*18, this.y + this.facing.y*18, this.facing.x*520, this.facing.y*520, 7, 1.35*mult, this.talent(0)?.7:.55, { strike, color:MASKS.crapaud.accent, kind:'tongue', poison:2, slow:this.talent(1)?1.2:0, bonus:this.talent(2)?'poison':null }); audio.cue('attack'); break;
      case 'colosse':
        this.attackCD = this.talent(1)?.64:.72; this.game.melee(this,fx,fy,this.talent(0)?68:58,2.8*mult,390,MASKS.colosse.accent,{strike,opener:this.talent(2)}); this.game.shake = Math.max(this.game.shake, 7); audio.cue('heavy'); break;
      case 'horloger':
        this.attackCD = .4; this.game.projectile(this, this.x + this.facing.x*20, this.y + this.facing.y*20, this.facing.x*450, this.facing.y*450, 7, 1.15*mult, 1.3, { strike, color:MASKS.horloger.accent, kind:'clock', slow:this.talent(0)?2.6:1.8, pierce:this.talent(1)?1:0, bonus:this.talent(2)?'frozen':null }); audio.cue('attack'); break;
      case 'spectre':
        this.attackCD = .34; this.game.projectile(this, this.x + this.facing.x*20, this.y + this.facing.y*20, this.facing.x*380, this.facing.y*380, 9, 1.25*mult*(this.phase>0&&this.talent(2)?1.2:1), 1.45, { strike, color:MASKS.spectre.accent, kind:'soul', pierce:this.talent(0)?4:2,slow:this.talent(1)?.9:0 }); audio.cue('attack'); break;
    }
    if(this.duoTime>0)this.releaseDuo();
  }
  get brooch(){return this.game.wornSlot(this.mask,2);}
  duoCost(){return this.brooch===8?8:12;}
  duoDuration(){return this.brooch===4?4:2.4;}
  partner(){
    const other=MASK_ORDER[this.game.wornSlot(this.mask,1)-1];
    return this.unlocked.includes(other)&&other!==this.mask?other:null;
  }
  primeDuo(){
    const partner=this.partner();
    this.duoTime=0;
    if(!partner||this.duoCD>0||this.maskLock>0||!this.canAct())return;
    if(this.stability<this.duoCost()){
      this.game.floatText(this.x,this.y-48,'Duo · stabilité faible','#ffce91');
      return;
    }
    this.duoTime=this.duoDuration();
    this.game.announce('Duo prêt. Attaquez avec '+MASKS[partner].name+'.');
  }
  releaseDuo(){
    const partner=this.partner(),g=this.game;
    if(this.duoTime<=0||!partner||this.duoCD>0||this.maskLock>0||!this.canAct())return;
    this.duoTime=0;
    if(this.stability<this.duoCost()){
      g.floatText(this.x,this.y-48,'Duo · stabilité faible','#ffce91');
      return;
    }
    const code=duoCode(MASK_ORDER.indexOf(this.mask),MASK_ORDER.indexOf(partner));
    const [name,,effect]=DUOS[code],color=MASKS[partner].accent;
    this.duoCD=this.brooch===7?4:5;
    this.stability-=this.duoCost();this.lastPower=0;
    this.earnTrial(1);
    const discovered=!g.state.flags['style_duo_'+code];
    if(discovered){
      g.state.flags['style_duo_'+code]=true;
      const count=duoCount(g.state.flags);
      g.toast('Duo découvert · '+count+'/28'+(count===3?' · Poussière d’astre':''),'#ffdf95');
    }
    g.spawnRing(this.x,this.y,color,54);
    g.floatText(this.x,this.y-58,name,'#ffe19f');
    g.announce(name+'.');audio.gift(partner);
    if(effect.dash)this.dashCD=0;
    if(effect.clean)this.poison=0;
    if(effect.block)this.block=Math.max(this.block,effect.block);
    const radius=effect.clear||effect.reflect;
    if(radius)for(const shot of g.projectiles){
      if(shot.owner!=='enemy'||shot.remove||dist(shot,this)>radius)continue;
      if(effect.clear)shot.remove=true;
      else{
        shot.owner='player';shot.vx*=-1;shot.vy*=-1;
        shot.damage=Math.min(shot.damage,1.5);shot.color=color;
      }
    }
    if(radius)g.spawnRing(this.x,this.y,color,radius);
    if(effect.shots){
      const step=effect.circle?TAU/effect.shots:effect.spread||0;
      const start=this.strikeAngle-(effect.circle?0:step*(effect.shots-1)/2);
      for(let i=0;i<effect.shots;i++){
        const a=start+i*step;
        g.projectile(this,this.x,this.y,425*Math.cos(a),425*Math.sin(a),effect.size||7,effect.hit,1.12,
          {...effect,color,kind:effect.soul?'soul':'needle'});
      }
    }
    if(effect.pulse){
      g.spawnRing(this.x,this.y,color,effect.pulse);
      for(const enemy of g.enemies){
        if(enemy.dead||enemy.invuln>0||dist(this,enemy)>effect.pulse+enemy.r)continue;
        if(enemy.bossKind&&!g.playerInsideBossArena())continue;
        const a=angleTo(this,enemy),push=effect.knock||0;
        enemy.takeDamage(effect.hit,Math.cos(a)*push,Math.sin(a)*push,effect);
        if(!enemy.dead&&effect.freeze)enemy.applyControl('frozen',effect.freeze);
        if(g.mode!=='playing')break;
      }
    }
    if(discovered&&g.mode==='playing')g.saveGame(false);
  }
  spendPower(cost) {
    cost = this.powerCost(cost);
    if (this.stability < cost) { this.game.toast('Stabilité insuffisante', '#e07b7b'); audio.cue('error'); return false; }
    this.game.giftTrace=this.game.reducedMotion?null:{mask:this.mask,start:this.game.state.playtime,x:this.x,y:this.y,fx:this.facing.x,fy:this.facing.y};
    this.stability -= cost; this.lastPower = 0; this.game.companyGift(cost); audio.gift(this.mask); this.primeDuo(); return true;
  }
  power() {
    if (this.powerCD > 0 || this.dashTimer > 0) return;
    const mult = this.damageMultiplier();
    switch (this.mask) {
      case 'anonyme':
        if (!this.spendPower()) return;
        this.powerCD = .8; this.startDash(true);
        this.threadHit={time:.09,wide:this.talent(2),mult};
        break;
      case 'garde':
        if (!this.spendPower()) return;
        this.powerCD = 1.2; this.block = (this.upgraded()?2.2:1.6)+(this.talent(0)?.35:0); this.invuln = Math.max(this.invuln, .18);
        this.game.spawnRing(this.x, this.y, MASKS.garde.accent, 72); break;
      case 'corneille':
        if (!this.spendPower()) return;
        this.powerCD = .8; this.dashCD = 0; this.startDash(true); this.dashLength = this.dashTimer = this.upgraded() ? .46 : .36; break;
      case 'phalene':
        if (!this.spendPower()) return;
        this.powerCD = 1.7;
        const radius=(this.upgraded()?145:120)+(this.talent(3)?24:0);
        if(this.talent(4))this.invuln=Math.max(this.invuln,.3);
        if(this.talent(5))for(const p of this.game.projectiles)if(p.owner==='enemy'&&dist(this,p)<=radius)p.remove=true;
        this.game.areaEffect(this.x,this.y,radius,mult,{stun:this.upgraded()?4:3,color:MASKS.phalene.accent});
        this.game.spawnRing(this.x,this.y,MASKS.phalene.accent,radius);break;
      case 'crapaud':
        if (!this.spendPower()) return;
        if(this.talent(4))this.poison=0;
        this.powerCD = 1.4; this.game.puddles.push({ x:this.x+this.facing.x*55, y:this.y+this.facing.y*55, r:(this.upgraded()?72:58)+(this.talent(3)?13:0), slow:this.talent(5)?1.1:0, life:this.upgraded()?7:5, tick:0, owner:'player', damage:.45*mult, color:MASKS.crapaud.accent });
        this.game.spawnBurst(this.x+this.facing.x*55, this.y+this.facing.y*55, MASKS.crapaud.accent, 14, 120); break;
      case 'colosse':
        if (!this.spendPower()) return;
        this.powerCD = 1.8; this.game.areaEffect(this.x,this.y,(this.upgraded()?130:105)+(this.talent(4)?22:0),2.6*mult,{knock:450,stun:this.talent(5)?1.2:0,color:MASKS.colosse.accent});
        this.game.breakNearby(this.x, this.y, this.upgraded()?115:90);
        this.game.shake = 15; break;
      case 'horloger':
        if (!this.spendPower()) return;
        this.powerCD = this.talent(5)?1.7:2;
        if(this.talent(4))this.dashCD=0;
        const reach=(this.upgraded()?180:145)+(this.talent(3)?28:0);
        for(const e of this.game.enemies)if(!e.dead&&dist(this,e)<reach&&(!e.bossKind||this.game.playerInsideBossArena())){
          e.applyControl('frozen',(this.upgraded()?4:3)+(this.talent(5)&&!e.bossKind?1:0));
        }
        this.game.repairNearby(this.x, this.y, this.upgraded()?150:110);
        this.game.spawnRing(this.x,this.y,MASKS.horloger.accent,reach); break;
      case 'spectre':
        if (!this.spendPower()) return;
        this.powerCD=1.4;this.phase=(this.upgraded()?4:2.8)+(this.talent(3)?.55:0);
        this.invuln=Math.max(this.invuln,this.talent(4)?.55:.35);
        if(this.talent(5))for(let i=0;i<4;i++){
          const a=Math.atan2(this.facing.y,this.facing.x)+i*Math.PI/2;
          this.game.projectile(this,this.x,this.y,330*Math.cos(a),330*Math.sin(a),7,.8*mult,.8,{kind:'soul',color:MASKS.spectre.accent});
        }
        this.game.spawnBurst(this.x, this.y, MASKS.spectre.accent, 18, 160); break;
    }
    this.earnTrial(0);
  }
  takeDamage(amount, source = null, environmental = false) {
    if(this.game.mode!=='playing')return false;
    if(this.invuln>0){
      if(this.dodgeWindow>0&&this.dashTimer>0&&!environmental&&source){
        this.dodgeWindow=0;this.counterTime=1.2;
        this.stability=Math.min(this.maxStability,this.stability+12);
        this.dashCD*=.5;
        if(this.mask==='anonyme'&&this.talent(5))this.powerCD=this.attackCD=0;
        this.game.spawnRing(this.x,this.y,'#ffe19f',72);
        this.game.floatText(this.x,this.y-54,'ESQUIVE PARFAITE','#fff0ad');
        this.earnTrial(2);
        audio.cue('perfect');
      }
      return false;
    }
    if (this.block > 0 && !environmental) {
      this.game.spawnRing(this.x, this.y, MASKS.garde.accent, 46); audio.cue('parry');
      if(this.mask==='garde'&&this.talent(1))this.stability=Math.min(this.maxStability,this.stability+4);
      if (source?.owner === 'enemy') {
        source.vx *= -1.2; source.vy *= -1.2; source.owner = 'player'; source.damage *= this.mask==='garde'&&this.talent(2)?1.9:1.4; source.color = MASKS.garde.accent;
      }
      return false;
    }
    if(!environmental&&source&&amount>0)amount=this.game.companyGuard(amount);
    this.hp -= amount;
    if(source&&Number.isFinite(source.x)&&Number.isFinite(source.y))
      recoil(this,this.x-source.x,this.y-source.y,.72+amount*.25);
    this.lastDamage = 0;
    if (this.mask !== 'anonyme') this.stability = Math.max(0, this.stability - amount * (this.brooch===2?4:8));
    this.invuln = environmental ? .55 : .85;
    this.game.shake = Math.max(this.game.shake, 9);
    this.game.flash = Math.max(this.game.flash, .22);
    this.game.spawnBurst(this.x, this.y, '#d86e72', 10, 140);
    this.game.floatText(this.x, this.y - 24, `-${amount % 1 ? amount.toFixed(1) : amount}`, '#ff9b9b');
    audio.cue('hurt');
    if (source && source.x !== undefined && !(this.mask==='colosse'&&this.talent(3))) {
      const a = angleTo(source, this);
      this.game.moveActor(this, Math.cos(a)*18, Math.sin(a)*18, false);
    }
    if (this.hp <= 0) this.game.playerDied();
    return true;
  }
  heal(v) { this.hp = Math.min(this.maxHp, this.hp + v); this.game.floatText(this.x, this.y-25, `+${v}`, '#9be5a8'); }
}

const ENEMY_STATS = {
  guard:      { hp:5, speed:92, r:15, damage:1, range:35, cooldown:1.15, color:'#7d8da1', xp:1 },
  archer:     { hp:3.5, speed:70, r:14, damage:1, range:250, cooldown:1.8, color:'#a28e76', xp:1 },
  hound:      { hp:3, speed:142, r:13, damage:1, range:28, cooldown:.85, color:'#647c5f', xp:1 },
  wisp:       { hp:3, speed:75, r:12, damage:.75, range:220, cooldown:1.5, color:'#9bb7c9', xp:1 },
  slime:      { hp:4, speed:60, r:17, damage:.75, range:30, cooldown:1.3, color:'#708f75', xp:1 },
  leech:      { hp:3.5, speed:115, r:12, damage:.75, range:26, cooldown:1.0, color:'#507b80', xp:1 },
  automaton:  { hp:8, speed:62, r:20, damage:1.5, range:42, cooldown:1.55, color:'#8a6e5e', xp:2 },
  librarian:  { hp:4, speed:68, r:14, damage:1, range:240, cooldown:1.45, color:'#827aa3', xp:1 },
  maskhunter: { hp:6, speed:110, r:16, damage:1, range:35, cooldown:1.0, color:'#6e5b79', xp:2 },
};

// Le nom de la forme et son indice tactique sont partagés par le HUD et le lecteur d'écran.
const GUARDIANS = {
  marshal: {
    frame:0, color:'#ffce77', forms:['Le guet','Le carillon','La treizième cloche'],
    tells:['Contournez sa charge','Deux volées de six puis sept coups','La seconde volée vous vise']
  },
  doe: {
    frame:1, color:'#9ce9ff', forms:['La clairière','Les bois d’orage','La foudre croisée'],
    tells:['Écartez-vous des éclairs','Quittez la ligne des éclairs','Changez d’axe après le premier éclair']
  },
  choir: {
    frame:2, color:'#84e7cf', forms:['La plainte','Le duo des noyés','Les trois souffles'],
    tells:['Passez entre les voix','Deux voix suivent vos pas','Trois voix suivent vos pas']
  },
  mother: {
    frame:3, color:'#ff9c60', forms:['Le soufflet','Les marteaux','Le cœur du four'],
    tells:['Éloignez-vous du brasier','Restez entre les marteaux','Quittez le centre après le choc']
  },
  prince: {
    frame:4, color:'#d3b4ff', forms:['Le premier nom','Le double','Le nom usurpé'],
    tells:['Évitez le cercle des âmes','Son reflet prend sa place','Son reflet charge à son tour']
  },
  conservator: {
    frame:5, color:'#ffe29e', forms:['Le décret','La sentence','Le visage unique'],
    tells:['Quittez le cercle écarlate','Évitez la rangée de lames','Changez de côté après les lames']
  }
};

const REGION_TITLE_SECONDS=3.2;
const GUARDIAN_CUTS={face:.54,stance:1.76};
const CYCLE_KEY = 'veilbound_cycle_v2';
const CYCLES = ['Campagne','Éclipse I','Éclipse II','Éclipse III'];
const cycleKey = n => n ? SAVE_KEY+'_cycle_'+n : SAVE_KEY;
const cycleComplete = slot => !!(slot?.ending && slot.flags.finalDefeated);
const eclipseCount = slot => REGIONS.slice(1).filter(id=>slot.flags['eclipse_'+id]).length;
const ECLIPSE = {
  city: {
    at:[6,4], mask:'garde', hint:'faubourg nord-ouest', form:'La cloche noire', tell:'Deux salves, puis quittez la nef',
    line:'J’avais cousu ma bouche sous le casque. Au treizième coup, quelqu’un m’a demandé si je voulais encore sonner.'
  },
  forest: {
    at:[9,5], mask:'phalene', hint:'bosquet nord-ouest', form:'La couronne d’hiver', tell:'Après la croix, évitez les diagonales',
    line:'Une branche pousse du côté où le ciel était autrefois. Un ruban y flotte. Quelqu’un avait prévu notre retour.'
  },
  marsh: {
    at:[8,18], mask:'crapaud', hint:'hutte sud-ouest', form:'Les voix de l’envers', tell:'Le dernier écho revient au départ',
    line:'Sur le fond, les pierres gardent la trace de nos pas. Au milieu, quatre pas d’un enfant. Il savait déjà marcher dans notre monde.'
  },
  forge: {
    at:[9,6], mask:'colosse', hint:'atelier nord-ouest', form:'L’enclume du couchant', tell:'Après les marteaux, bougez en hauteur',
    line:'J’ai limé une dent du grand rouage. Un instant par jour, le bras hésite. C’est pendant cet instant que je lui apprends à écrire.'
  },
  archives: {
    at:[8,19], mask:'spectre', hint:'rayon sud-ouest', form:'Le faussaire de noms', tell:'Quittez la trace de son double',
    line:'Je retrouve mon nom dans la marge, rayé six fois. La septième signature est de moi. Je n’ai pas encore choisi de la rayer.'
  },
  palace: {
    at:[60,22], mask:'horloger', hint:'alcôve sud après le pont', form:'Le dernier métier', tell:'Deux rangs, puis quittez votre trace',
    line:'Mon premier décret avait deux signatures. Je rangeais le second nom au dos du miroir. Il attendait que vous appreniez à le retourner.'
  }
};

// Une arène recommence avec son gardien. Les ruines ne font jamais partie des
// collisions des acteurs ni de la sauvegarde permanente du monde.
const BUTTRESSES = {
  marshal:     {name:'Beffrois',  tone:520, hint:'Égide de 2 s',      claim(p){p.block=Math.max(p.block,2);}},
  doe:         {name:'Ramures',   tone:780, hint:'Ruée et don prêts',claim(p){p.dashCD=p.powerCD=0;}},
  choir:       {name:'Conques',   tone:150, hint:'Vie +1 et remède', claim(p){p.poison=0;p.heal(1);}},
  mother:      {name:'Creusets',  tone:100, hint:'Coulée de braise', claim(p,g,b,base){
    g.puddles.push({x:base.x,y:base.y,r:95,life:5,tick:0,owner:'player',damage:.45,color:'#ffa15d',molten:true});
  }},
  prince:      {name:'Miroirs',   tone:860, hint:'Gel des ennemis',  claim(p,g){
    for(const enemy of g.enemies)if(!enemy.dead)enemy.applyControl('frozen',enemy.bossKind?3:2);
    for(const shot of g.projectiles)if(shot.owner==='enemy')shot.remove=true;
  }},
  conservator: {name:'Couronnes', tone:345, hint:'Trois traits ciblés',claim(p,g,b,base){
    for(const dy of [-32,0,32]){
      const angle=Math.atan2(b.y-base.y-dy,b.x-base.x);
      g.projectile(p,base.x,base.y+dy,430*Math.cos(angle),430*Math.sin(angle),8,1.3,2.4,{kind:'needle',color:'#ffe5a0'});
    }
  }}
};

class ColossalArena {
  constructor(boss){
    this.boss=boss;
    this.material=BUTTRESSES[boss.bossKind];
    this.collected=0;
    this.pillars=[];
    const arena=boss.game.map.bossArena;
    for(const side of [-1,1])for(const offset of [-180,0,180]){
      this.pillars.push({x:arena.x+(side<0?50:arena.w-50),y:arena.y+arena.h/2+offset,
        r:20,health:2,age:0,used:false,index:this.pillars.length});
    }
  }
  active(){
    const b=this.boss,g=b.game;
    return g.mode==='playing'&&g.bossActive===b&&!b.dead&&g.playerInsideBossArena();
  }
  // Les six socles servent de couvert. Un coup du gardien vaut deux frappes du joueur.
  impact(x,y,r,heavy=false,shot=null){
    if(!this.active())return false;
    const g=this.boss.game;
    let hit=false;
    for(const a of this.pillars){
      if(a.health<=0||shot?.hit.has(a)||distXY(x,y,a.x,a.y)>r+a.r)continue;
      hit=true;
      shot?.hit.add(a);
      a.health=Math.max(0,a.health-(heavy?2:1));
      a.age=0;
      const color=this.boss.guardian.color;
      if(!g.reducedMotion){
        g.spawnBurst(a.x,a.y-15,color,a.health?5:13,a.health?100:170);
        g.spawnRing(a.x,a.y,color,a.health?25:55);
      }
      const space=audio.space(a.x,a.y,g.player);
      if(a.health)audio.noise(.09,.06,770,{space});
      else {
        const hz=this.material.tone;
        audio.tone(hz,.29,'triangle',.135,-hz*.46,{space});
        audio.noise(.18,.08,580,{space});
      }
      if(shot)break;
    }
    return hit;
  }
  // À chaque métamorphose, le premier socle intact de chaque flanc se fend.
  fracture(){
    const live=this.pillars.filter(a=>a.health>0);
    const first=live.find(a=>a.index<3),second=live.find(a=>a.index>=3);
    for(const a of [first,second])if(a)this.impact(a.x,a.y,1,true);
  }
  update(dt){
    if(!this.active())return;
    const b=this.boss,g=b.game,p=g.player;
    for(const a of this.pillars){
      a.age+=dt;
      if(a.health||a.used||dist(a,p)>a.r+p.r+7)continue;
      a.used=true;
      this.collected++;
      this.material.claim(p,g,b,a);
      if(this.collected%3===0)p.stability=Math.min(p.maxStability,p.stability+30);
      const note=this.material.hint+(this.collected%3===0?' · Stabilité +30':'');
      g.floatText(p.x,p.y-48,note,b.guardian.color);
      g.announce(note+'. '+this.collected+' sur six.');
      if(!g.reducedMotion)g.spawnRing(p.x,p.y,b.guardian.color,53);
      audio.cue('pickup');
    }
  }
  summary(){
    return this.material.name+' · '+this.collected+'/6 · '+this.material.hint;
  }
}

// Une seule sentinelle par famille. Les renforts sans case et les salles
// d’entraînement ne peuvent pas hériter d’une spécialité par accident.
const ELITES={
  guard:{map:'city',at:[28,10],region:'Cité',name:'Le Bourdon',color:'#ffd47e',tone:175,
    label:'GLAS',hint:'Sortez du cercle',reach:75,delay:.72,radius:66,
    lore:'Sa cloche a perdu son battant. Il y a suspendu son propre visage.',
    tactic:'Le glas frappe tout autour du casque. Sortez du cercle puis revenez avant la relève.'},
  archer:{map:'city',at:[31,7],region:'Cité',name:'La Fourche',color:'#ffc0a0',tone:970,
    label:'TRIDENT',hint:'Entre les flèches',reach:257,delay:.72,spread:[-.38,0,.38],
    lore:'Trois sœurs échangèrent leur masque contre une seule paire d’yeux.',
    tactic:'Trois flèches partent ensemble. Prenez du recul pour élargir les intervalles ou levez l’égide.'},
  hound:{map:'forest',at:[24,12],region:'Forêt',name:'Le Croc de sève',color:'#cff48d',tone:240,
    label:'BOND',hint:'Quittez la cible',reach:134,delay:.65,radius:38,
    lore:'Une mâchoire en bois de cerf. Elle s’ouvre quand les branches se courbent.',
    tactic:'Le bond s’arrête sur votre ancienne trace. Faites un pas de côté et attaquez à la réception.'},
  wisp:{map:'forest',at:[29,10],region:'Forêt',name:'Le Feu jumeau',color:'#a7efff',tone:1330,
    label:'CISEAUX',hint:'Restez dans l’axe',reach:222,delay:.69,spread:[-.33,.33],
    lore:'Deux flammes se disputent la place du regard. Entre elles le silence est intact.',
    tactic:'Laissez passer les deux lueurs de chaque côté. Gardez au moins deux dalles de distance.'},
  slime:{map:'marsh',at:[27,12],region:'Marais',name:'La Vasque',color:'#b2ffe3',tone:194,
    label:'REMOUS',hint:'Quittez la cible',reach:165,delay:.87,radius:59,
    lore:'La pluie dessine sur son dos les visages des passants disparus.',
    tactic:'La flaque jaillit à vos pieds. Marchez sans revenir en arrière jusqu’à la fin du remous.'},
  leech:{map:'marsh',at:[38,12],region:'Marais',name:'La Buveuse',color:'#ff9cac',tone:440,
    label:'SIPHON',hint:'Évitez le trait',reach:158,delay:.58,spread:[0],drain:8,
    lore:'Elle aspire le reflet avant que le visage ne touche l’eau.',
    tactic:'Son aiguillon vole huit points de stabilité en plus du choc. Décalez-vous ou renvoyez-le avec le Garde.'},
  automaton:{map:'forge',at:[25,12],region:'Forge',name:'Le Laminoir',color:'#ffaf68',tone:112,
    label:'PRESSE',hint:'Passez derrière',reach:123,delay:.91,radius:63,
    lore:'Son dernier moule est resté vide. Le métal attend toujours un front à sceller.',
    tactic:'La presse tombe à une dalle et demie devant lui. Glissez dans son dos et frappez pendant la remontée.'},
  librarian:{map:'archives',at:[25,12],region:'Archives',name:'La Marge',color:'#e4c4ff',tone:790,
    label:'RATURE',hint:'Quittez la cible',reach:245,delay:.81,radius:45,drain:6,
    lore:'Elle inscrit votre nom dans la marge. Un instant plus tard, la page se referme.',
    tactic:'Une rature fixe vous coûte six points de stabilité si elle vous touche. Sortez du sceau et réduisez la distance.'},
  maskhunter:{map:'archives',at:[34,12],region:'Archives',name:'Le Découseur',color:'#ffafde',tone:566,
    label:'ÉPINGLES',hint:'Intervalles',reach:194,delay:.76,spread:[-.9,-.45,0,.45,.9],
    lore:'Son masque tient par cinq épingles. Une pour chaque nom qu’il a dérobé.',
    tactic:'Cinq aiguilles en éventail. Le Spectre interrompt son geste en disparaissant. Frappez-le au retour.'}
};
const ELITE_KINDS=Object.keys(ELITES);
const BESTIARY={x:496,y:16,w:278,h:68};
const CLOSE_BESTIARY={x:66,y:593,w:411,h:76};

class Enemy {
  constructor(game, data) {
    this.game = game;
    this.x = data.x; this.y = data.y;
    this.kind = data.kind;
    this.rewardId = Number.isFinite(data.tx) && Number.isFinite(data.ty)
      ? `enemy:${game.map?.id || 'zone'}:${data.kind}:${data.tx},${data.ty}`
      : null;
    this.bossKind = data.bossKind || null;
    this.name = data.name || this.kind;
    const s = this.bossKind ? { hp:data.hp||40, speed:90, r:data.r||30, damage:1.5, range:45, cooldown:1.2, color:'#b15b65', xp:8 } : ENEMY_STATS[this.kind];
    Object.assign(this, s);
    const cycle=game.state.cycle;
    if(cycle){
      this.hp*=1+(this.bossKind ? .12 : .08)*cycle;
      this.speed*=1+.04*cycle;
      if(!this.bossKind)this.cooldown*=1-.045*cycle;
    }
    const profile=ELITES[this.kind];
    if(profile&&game.map?.id===profile.map&&data.tx===profile.at[0]&&data.ty===profile.at[1]){
      this.elite=profile;
      this.name=profile.name;
      this.hp+=1;
      this.rest=0;
      this.specialReady=true;
    }
    this.maxHp = this.hp;
    this.dead = false; this.remove = false;
    this.attackTimer = .6 + Math.random(); this.stateTimer = 1.2;
    this.invuln = 0; this.stun = 0; this.frozen = 0; this.slow = 0; this.poison = 0; this.poisonTick = 0;
    this.alert = false; this.hitFlash = 0; this.phase = 0; this.pattern = 0;
    this.vx = 0; this.vy = 0; this.target = null;
    this.charge = 0; this.chargeDir = {x:0,y:0}; this.telegraph = 0;
    this.windup = null;
    if (this.bossKind) {
      this.guardian = GUARDIANS[this.bossKind];
      if(cycle){
        const {forms,tells}=this.guardian, ritual=ECLIPSE[game.map.id];
        this.guardian={...this.guardian,color:'#f2b1ff',
          forms:[forms[0],forms[1],ritual.form],tells:[tells[0],tells[1],ritual.tell]};
      }
      this.form = 1;
      this.formChange = null;
      this.rite = null;
      this.patternsLeft = 3;
      this.motionTime = 0;
      this.arena=new ColossalArena(this);
    }
    this.controlLock = 0;
  }
  update(dt) {
    if (this.dead || this.game.mode !== 'playing') return;
    settle(this,dt);
    this.attackTimer -= dt; this.stateTimer -= dt; this.invuln -= dt; this.stun -= dt; this.hitFlash -= dt; this.slow -= dt; this.controlLock -= dt;
    if (this.frozen > 0) { this.frozen -= dt; return; }
    if (this.poison > 0) {
      this.poison -= dt; this.poisonTick -= dt;
      if (this.poisonTick <= 0) { this.poisonTick = .75; this.takeDamage(.3, 0, 0, { silent:true }); }
      if (this.dead) return;
    }
    if (this.stun > 0) return;
    if (this.bossKind) {
      if (this.game.playerInsideBossArena()) this.updateBoss(dt);
      else if (this.formChange || this.rite || this.windup || this.charge > 0 || this.game.warnings.length) this.cancelAttack();
      return;
    }
    const p = this.game.player;
    const d = dist(this, p);
    if(this.elite){
      this.rest=Math.max(0,this.rest-dt);
      if(this.game.playerInsideBossArena()||d>455){
        if(this.windup)this.cancelAttack();
        this.alert=false;
        return;
      }
    }
    if (p.phase > 0) {
      if (this.windup) this.cancelAttack();
      if (d < 45) this.moveAway(p, dt, .5);
      return;
    }
    if (this.windup) { this.advanceWindup(dt); return; }
    if(this.elite){
      if(this.rest>0)return;
      const inSight=this.canSee(p);
      if(d<330&&inSight)this.alert=true;
      if(!this.alert)return;
      if(inSight){
        this.discoverElite();
        if(this.specialReady&&this.attackTimer<=0&&d<=this.elite.reach&&
          !this.game.enemies.some(e=>e.windup?.elite)){
          this.specialAttack();
          return;
        }
      }else{
        this.moveToward(p,dt,.7);
        return;
      }
    }else if(d<330)this.alert=true;
    if (!this.alert) {
      const a = Math.sin(this.game.time*.7 + this.x*.01) * .5;
      this.game.moveActor(this, Math.cos(a)*this.speed*.15*dt, Math.sin(a)*this.speed*.15*dt);
      return;
    }
    if (this.kind === 'archer' || this.kind === 'wisp' || this.kind === 'librarian') {
      const wanted = this.kind === 'wisp' ? 165 : 205;
      if (d < wanted - 35) this.moveAway(p, dt);
      else if (d > wanted + 30) this.moveToward(p, dt);
      else this.strafe(p, dt);
      if (this.attackTimer <= 0 && d < this.range) this.shootAtPlayer();
    } else {
      if (d > this.range * .8) this.moveToward(p, dt);
      if (this.attackTimer <= 0 && d < this.range + p.r + 8) this.meleePlayer();
    }
  }
  canSee(p){
    return this.game.clearTrajectory({x:this.x,y:this.y,vx:p.x-this.x,vy:p.y-this.y,kind:this.kind},1);
  }
  discoverElite(){
    const g=this.game,key='elite_'+this.kind;
    if(g.state.flags[key])return;
    g.state.flags[key]=true;
    g.floatText(this.x,this.y-73,this.name,this.elite.color);
    g.announce('Bestiaire. '+this.name+'. '+this.elite.tactic);
    g.saveGame(false);
  }
  // Une signature, un temps de riposte, puis une attaque ordinaire.
  // Le pas du chien et les trois sorts de sol utilisent la cible annoncée.
  specialAttack(){
    const f=this.elite,g=this.game,p=g.player,a=angleTo(this,p);
    const angles=f.spread?.map(off=>a+off)||[];
    const x=this.x,y=this.y,range=f.spread?f.reach+90:f.reach;
    let zone;
    if(!f.spread){
      const offset=this.kind==='guard'?0:this.kind==='automaton'?60:dist(this,p);
      zone={x:x+Math.cos(a)*offset,y:y+Math.sin(a)*offset,r:f.radius};
    }
    const kind=zone?'area':angles.length>1?'volley':'shot';
    this.attackTimer=f.delay+this.cooldown+.28;
    this.prepare(kind,f.delay,angles,f.color,range,()=>{
      this.rest=.51;
      const space=audio.space(this.x,this.y,p);
      if(space){
        audio.tone(f.tone,.21,'triangle',.064,-f.tone*.62,{space});
        audio.noise(.12,.046,zone?540:3200,{space,to:zone?120:750});
      }
      if(zone){
        if(this.kind==='hound'){
          const steps=Math.ceil(dist(this,zone)/6),fromX=this.x,fromY=this.y;
          for(let n=1;n<=steps;n++){
            const nx=fromX+(zone.x-fromX)*n/steps,ny=fromY+(zone.y-fromY)*n/steps;
            if(g.collides(this,nx,ny))return;
            this.x=nx;this.y=ny;
          }
          if(!g.reducedMotion)g.spawnLine(fromX,fromY,this.x,this.y,f.color,.21);
        }
        // Un mur entre la cible et l’assaillant fait écran même après le verrouillage.
        if(!g.reducedMotion)g.spawnBurst(zone.x,zone.y,f.color,10,110);
        if(this.canSee(p))g.enemyAreaAt(this,zone.x,zone.y,zone.r,this.damage,f.color,f.drain);
        else g.spawnRing(zone.x,zone.y,f.color,zone.r);
      }else{
        const speed=this.kind==='wisp'?220:300;
        for(const angle of angles)g.projectile(this,x,y,Math.cos(angle)*speed,Math.sin(angle)*speed,7,this.damage,range/speed,
          {owner:'enemy',kind:this.kind,color:f.color,drain:f.drain});
      }
    });
    this.specialReady=false;
    Object.assign(this.windup,{elite:f,zone,origin:{x,y}});
  }
  speedNow() { return this.speed * (this.slow > 0 ? .48 : 1); }
  moveToward(target, dt, mult=1) {
    const a = angleTo(this, target);
    this.game.moveActor(this, Math.cos(a)*this.speedNow()*mult*dt, Math.sin(a)*this.speedNow()*mult*dt);
  }
  moveAway(target, dt, mult=1) {
    const a = angleTo(target, this);
    this.game.moveActor(this, Math.cos(a)*this.speedNow()*mult*dt, Math.sin(a)*this.speedNow()*mult*dt);
  }
  strafe(target, dt) {
    const a = angleTo(this, target) + Math.PI/2 * (Math.sin(this.x + this.y) > 0 ? 1 : -1);
    this.game.moveActor(this, Math.cos(a)*this.speedNow()*.55*dt, Math.sin(a)*this.speedNow()*.55*dt);
  }
  meleePlayer(mult=1) {
    this.attackTimer = this.cooldown;
    // Le cercle affiché et les dégâts partagent le même point, même après une esquive.
    const a=angleTo(this,this.game.player),reach=this.r+30;
    const x=this.x+Math.cos(a)*reach*.45,y=this.y+Math.sin(a)*reach*.45,r=reach*.75;
    this.prepare('slash',this.bossKind?.46:.38,[a],this.color,reach,()=>{
      this.game.enemySlash(this.x,this.y,x,y,r,this.damage*mult,this.color);
    });
    this.windup.zone={x,y,r};
  }
  // La visée est verrouillée à l'annonce. Seule la simulation active avance le délai.
  prepare(kind, duration, angles, color, range, release) {
    if(this.elite)this.specialReady=true;
    this.windup = {kind, duration, remaining:duration, angles, color, range, release};
    audio.warning(kind,0,0,audio.space(this.x,this.y,this.game.player,true));
  }
  advanceWindup(dt) {
    const w = this.windup;
    w.remaining = Math.max(0, w.remaining - dt);
    if (w.kind === 'charge') this.telegraph = w.remaining;
    if (w.remaining > 1e-8) return;
    this.windup = null;
    this.telegraph = 0;
    w.release();
  }
  cancelAttack() {
    if (this.bossKind) {
      this.rite = this.formChange = null;
      this.stateTimer = Math.max(.65,this.stateTimer);
      this.attackTimer = Math.max(.45,this.attackTimer);
    }
    this.windup = null;
    this.telegraph = this.charge = 0;
    if (this.game.warnings.length) this.game.warnings = this.game.warnings.filter(w => w.source !== this);
  }
  shootAtPlayer(mult=1, opts={}) {
    this.attackTimer = this.cooldown;
    const p = this.game.player;
    const a = angleTo(this, p) + (opts.spread || 0);
    const speed = opts.speed || (this.kind === 'wisp' ? 250 : 320);
    const color = opts.color || this.color;
    this.prepare('shot', .36, [a], color, this.range, () => {
      this.game.projectile(this, this.x, this.y, Math.cos(a)*speed, Math.sin(a)*speed, opts.r||7, this.damage*mult, opts.life||2.2, {
        owner:'enemy', color, kind:opts.kind||this.kind, drain:this.kind==='maskhunter'?10:0
      });
      const space=audio.space(this.x,this.y,this.game.player);
      if(space)audio.tone(this.kind === 'wisp' ? 420 : 170, .1, 'triangle', .05, -80,{space});
    });
  }
  updateBoss(dt) {
    const p = this.game.player;
    const d = dist(this,p);
    this.phase = 1 - this.hp/this.maxHp;
    if (!this.alert && (d < 360 || this.hp < this.maxHp)) {
      this.alert = true;
      this.game.startBoss(this);
      return;
    }
    if (!this.alert) return;
    this.motionTime += dt;
    if (this.formChange) {
      this.formChange.remaining -= dt;
      if (this.formChange.remaining > 1e-8) return;
      this.formChange = null;
      this.beginRite();
      return;
    }
    if (this.windup) { this.advanceWindup(dt); return; }
    if (this.charge > 0) {
      const step = Math.min(dt, this.charge);
      this.charge -= step;
      const distance = this.chargeSpeed() * step;
      this.game.moveActor(this, this.chargeDir.x * distance, this.chargeDir.y * distance);
      this.arena.impact(this.x,this.y,this.r,true);
      if (circleHit(this,p,4)) p.takeDamage(this.damage*1.25, this);
      return;
    }
    if (this.rite) {
      this.rite.wait -= dt;
      if (this.rite.wait <= 1e-8) this.advanceRite();
      return;
    }
    if (this.form > 1 && this.stateTimer <= 0) {
      if (!this.patternsLeft) { this.beginRite(); return; }
      this.patternsLeft--;
    }
    switch (this.bossKind) {
      case 'marshal': this.bossMarshal(dt,d); break;
      case 'doe': this.bossDoe(dt,d); break;
      case 'choir': this.bossChoir(dt,d); break;
      case 'mother': this.bossMother(dt,d); break;
      case 'prince': this.bossPrince(dt,d); break;
      case 'conservator': this.bossConservator(dt,d); break;
    }
  }
  changeForm(form) {
    // Une blessure peut traverser deux seuils. Ni invincibilité ni contrôle du joueur.
    const from = this.form;
    this.cancelAttack();
    this.form = form;
    this.patternsLeft = 3;
    const duration = 1.28;
    this.formChange = {from, duration, remaining:duration};
    this.arena.fracture();
    for (const shot of this.game.projectiles) {
      if (shot.source === this && shot.owner === 'enemy') shot.remove = true;
    }
    const {forms,tells,color} = this.guardian;
    this.game.announce(this.name+'. '+forms[form-1]+'. '+tells[form-1]+'. '+this.arena.summary()+'. Marchez sur les losanges.');
    if (!this.game.reducedMotion) this.game.spawnRing(this.x,this.y,color,this.r*2.35);
    audio.cue('boss');
  }
  beginRite() {
    this.patternsLeft = this.form===3&&this.game.state.cycle ? 4-this.game.state.cycle : 3;
    this.rite = {step:0, wait:0};
    if(this.game.state.cycle&&this.form===3){
      const p=this.game.player;
      this.rite.start={x:p.x,y:p.y};
      this.rite.origin={x:this.x,y:this.y};
    }
    this.advanceRite();
  }
  eclipseRite(rite) {
    // Ces cibles restent figées pendant l'avertissement. Chaque issue est accessible à pied.
    const {x,y}=this.game.player, a=this.game.map.bossArena;
    const mark=(px,py,r)=>{
      if(px<a.x||px>a.x+a.w||py<a.y||py>a.y+a.h)return;
      this.warnArea({x:px,y:py},r,.88,1.25,this.guardian.color,this.bossKind==='conservator'?8:0);
    };
    switch(this.bossKind){
      case 'marshal':
        for(let i=-2;i<=2;i++)mark(x,y+i*72,38);
        break;
      case 'doe':
        for(const i of [-2,-1,0,1,2]){
          mark(x+i*46,y+i*46,30);
          if(i)mark(x-i*46,y+i*46,30);
        }
        break;
      case 'choir':
        mark(rite.start.x,rite.start.y,58);
        mark(x,y,38);
        break;
      case 'mother':
        for(let i=-2;i<=2;i++)mark(x+i*66,y,35);
        break;
      case 'prince':
        mark(rite.origin.x,rite.origin.y,60);
        mark(this.x,this.y,60);
        break;
      case 'conservator':
        for(const dy of [-68,0,68])mark(rite.start.x,rite.start.y+dy,34);
        mark(x,y,35);
        break;
    }
  }
  advanceRite() {
    // Les temps de repos ne commencent qu'après un tir ou une charge.
    // Les zones, elles, suivent l'horloge de Game.updateWarnings.
    const rite = this.rite;
    if(rite.done&&rite.start&&!rite.eclipse){
      rite.eclipse=true;rite.wait=1.1;this.eclipseRite(rite);return;
    }
    if (rite.done) {
      this.rite = null;
      this.stateTimer = .48;
      this.attackTimer = Math.max(this.attackTimer,.38);
      return;
    }
    const step = rite.step++;
    const p = this.game.player, a = this.game.map.bossArena;
    const final = this.form === 3;
    const color = this.guardian.color;
    switch (this.bossKind) {
      case 'marshal': {
        // La première couronne laisse des intervalles. La seconde sonne à contretemps.
        if (!step) rite.angle = angleTo(this,p);
        const start = step ? (final ? angleTo(this,p) : rite.angle+Math.PI/6) : rite.angle;
        const count = step ? 7 : 6;
        this.volley(Array.from({length:count},(_,i)=>start+i*TAU/count),step?265:210,1,color,'boss');
        rite.wait = step ? .42 : .22;
        rite.done = step === 1;
        break;
      }
      case 'doe': {
        // La Biche précise chaque axe à sa propre annonce.
        for (let i=-2; i<=2; i++) {
          const x = p.x + (step ? i*60 : 0), y = p.y + (step ? 0 : i*60);
          if (x >= a.x-16 && x <= a.x+a.w+16 && y >= a.y-16 && y <= a.y+a.h+16)
            this.warnArea({x,y},32,.68,1.15,color);
        }
        rite.wait = .84;
        rite.done = !final || step === 1;
        break;
      }
      case 'choir':
        this.warnArea(p,46,.65,.9,color);
        rite.wait = .74;
        rite.done = step === (final ? 2 : 1);
        break;
      case 'mother': {
        if (!step) {
          rite.center = {x:a.x+a.w/2, y:p.y};
          for (const side of [-1,1]) {
            this.warnArea({x:rite.center.x+side*105,y:p.y},63,.85,1.5,color);
          }
        } else this.warnArea(rite.center,72,.72,1.5,color);
        rite.wait = step ? .88 : 1;
        rite.done = !final || step === 1;
        break;
      }
      case 'prince': {
        if (!step) {
          // L'autre extrémité de l'arène reçoit l'image du Prince. Le double
          // ne devient solide qu'au terme de la marque, sans toucher au joueur.
          const x = this.x < a.x+a.w/2 ? a.x+a.w-this.r-15 : a.x+this.r+15;
          const y = clamp(p.y,a.y+this.r,a.y+a.h-this.r);
          rite.mirror = {x,y};
          this.game.areaWarning(x,y,58,.8,()=>{
            if (this.rite !== rite || this.dead) return;
            rite.mirror = null;
            if (!this.game.collides(this,x,y)) {
              if (!this.game.reducedMotion) this.game.spawnRing(this.x,this.y,color,54);
              this.x=x;this.y=y;
            }
            this.game.enemyAreaAt(this,x,y,58,1,color,10);
          },color,this);
        } else this.beginCharge(.5);
        rite.wait = step ? .36 : 1.04;
        rite.done = !final || step === 1;
        break;
      }
      case 'conservator': {
        // Trois lames, une issue. La seconde rangée inverse le passage.
        if (!step) rite.gap = p.x < a.x+a.w/2 ? 3 : 0;
        else rite.gap = 3-rite.gap;
        for (let i=0;i<4;i++) if (i !== rite.gap) {
          this.warnArea({x:a.x+(i+.5)*a.w/4,y:p.y},32,.78,1.25,color,8);
        }
        rite.wait = .94;
        rite.done = !final || step === 1;
        break;
      }
    }
  }
  bossMarshal(dt,d) {
    if (this.stateTimer <= 0) {
      this.pattern = (this.pattern + 1) % 3;
      this.stateTimer = this.phase > .5 ? 1.55 : 2.1;
      if (this.pattern === 1) this.radial(10 + (this.phase>.5?4:0), 235, 1, '#d8bd74');
      if (this.pattern === 2) this.beginCharge(.38);
      if (this.windup) return;
    }
    if (this.pattern === 0) {
      this.moveToward(this.game.player,dt,.85);
      if (this.attackTimer<=0 && d<72) this.meleePlayer(1.15);
    } else this.strafe(this.game.player,dt*.5);
  }
  bossDoe(dt,d) {
    if (this.stateTimer <= 0) {
      this.pattern = (this.pattern + 1) % 3;
      this.stateTimer = this.phase>.55 ? 1.25 : 1.75;
      if (this.pattern === 0) this.beginCharge(.28);
      if (this.pattern === 1) this.fan(2,.16,360,1,'#aee3e0','lightning');
      if (this.pattern === 2) this.radial(8,280,.85,'#8dc2d4');
      if (this.windup) return;
    }
    if (this.pattern !== 0) this.strafe(this.game.player,dt*.8);
  }
  bossChoir(dt,d) {
    this.strafe(this.game.player,dt*.45);
    if (this.stateTimer <= 0) {
      this.pattern = (this.pattern + 1)%3; this.stateTimer = this.phase>.5?1.25:1.75;
      if (this.pattern===0) this.radial(12,190,1,'#67b9bd');
      if (this.pattern===1) this.fan(3,.12,280,.85,'#a7c77b','song');
      if (this.pattern===2 && this.game.enemies.filter(e=>!e.dead&&!e.bossKind).length<7) {
        this.game.spawnEnemy('leech',this.x+60,this.y); this.game.spawnEnemy('wisp',this.x-60,this.y);
      }
    }
  }
  bossMother(dt,d) {
    this.moveToward(this.game.player,dt,.45);
    if (this.stateTimer<=0) {
      this.pattern=(this.pattern+1)%3; this.stateTimer=this.phase>.5?1.35:1.9;
      if(this.pattern===0)this.warnArea(this,115,.65,1.5,'#e36d3b');
      if(this.pattern===1){ this.radial(14,210,1,'#e36d3b'); }
      if(this.pattern===2)this.fan(2,.22,260,1.1,'#e4844f','fire');
      return;
    }
    if(this.attackTimer<=0&&d<80)this.meleePlayer(1.3);
  }
  bossPrince(dt,d) {
    this.strafe(this.game.player,dt*.65);
    if(this.stateTimer<=0){
      this.pattern=(this.pattern+1)%4; this.stateTimer=this.phase>.55?1.05:1.55;
      if(this.pattern===0)this.radial(10,260,1,'#9b83cf');
      if(this.pattern===1)this.beginCharge(.25);
      if(this.pattern===2)this.fan(2,.14,360,1,'#d5c2e8','soul');
      if(this.pattern===3)this.warnArea(this,125,.55,1.25,'#7c63b8',12);
    }
  }
  bossConservator(dt,d) {
    this.strafe(this.game.player,dt*.55);
    const fast=this.phase>.6;
    if(this.stateTimer<=0){
      this.pattern=(this.pattern+1)%5; this.stateTimer=fast?1.0:1.45;
      if(this.pattern===0)this.radial(fast?18:14,240,1.1,'#e7c77f');
      if(this.pattern===1)this.fan(4,.1,360,1,'#f0e7d1','shard');
      if(this.pattern===2)this.beginCharge(.28);
      if(this.pattern===3)this.warnArea(this.game.player,105,.7,1.5,'#b04d67',14);
      if(this.pattern===4&&this.phase>.3&&this.game.enemies.filter(e=>!e.dead&&!e.bossKind).length<5){
        this.game.spawnEnemy('maskhunter',this.x+70,this.y+30); this.game.spawnEnemy('librarian',this.x-70,this.y-30);
      }
    }
  }
  warnArea({x,y}, r, duration, damage, color, drain=0) {
    this.game.areaWarning(x,y,r,duration,() => this.game.enemyAreaAt(this,x,y,r,damage,color,drain),color,this);
  }
  chargeSpeed() { return this.bossKind === 'doe' ? 520 : 360; }
  beginCharge(delay=.35) {
    const a = angleTo(this, this.game.player);
    const dx = Math.cos(a), dy = Math.sin(a);
    this.chargeDir = {x:dx, y:dy};
    // Couper la trajectoire à la première limite, sans glisser le long du mur.
    const arena = this.game.map.bossArena;
    let range = this.chargeSpeed() * (this.bossKind === 'doe' ? .52 : .42);
    if (arena) {
      if (Math.abs(dx) > 1e-8) range = Math.min(range, (arena.x + (dx > 0 ? arena.w - this.r : this.r) - this.x) / dx);
      if (Math.abs(dy) > 1e-8) range = Math.min(range, (arena.y + (dy > 0 ? arena.h - this.r : this.r) - this.y) / dy);
      range = Math.max(0, range);
    }
    this.telegraph = Math.max(.35,delay);
    this.prepare('charge',this.telegraph,[a],'#efb0a1',range,() => { this.charge = range / this.chargeSpeed(); });
  }
  fan(half,step,speed,damage,color,kind) {
    const a = angleTo(this,this.game.player);
    this.volley(Array.from({length:half*2+1},(_,i) => a+(i-half)*step),speed,damage,color,kind);
  }
  radial(n,speed,damage,color) {
    const off = this.game.time*.3;
    this.volley(Array.from({length:n},(_,i) => off+i*TAU/n),speed,damage,color,'boss');
  }
  volley(angles,speed,damage,color,kind) {
    this.prepare('volley',.42,angles,color,240,() => {
      for (const a of angles) this.shootAngle(a,speed,damage,color,kind);
      if (kind === 'boss') audio.cue('boss');
    });
  }
  shootAngle(a,speed,damage,color,kind='boss') {
    const drain = this.bossKind === 'conservator' && this.form === 3 && kind === 'shard' ? 8 : 0;
    this.game.projectile(this,this.x+Math.cos(a)*this.r,this.y+Math.sin(a)*this.r,Math.cos(a)*speed,Math.sin(a)*speed,8,damage,3,{owner:'enemy',color,kind,drain});
  }
  applyControl(kind, duration) {
    if (!['stun','frozen'].includes(kind) || duration <= 0) return false;
    if (this.bossKind) {
      if (this.controlLock > 0) return false;
      duration = Math.min(.85, duration * .28);
      this.controlLock = 2.1;
    }
    this[kind] = Math.max(this[kind], duration);
    this.cancelAttack();
    return true;
  }
  takeDamage(amount,kx=0,ky=0,effect={}) {
    if(this.dead||this.invuln>0)return;
    if(this.bossKind && (this.game.mode!=='playing' || !this.game.playerInsideBossArena()))return;
    if(this.elite)this.discoverElite();
    this.hp-=amount; if(!this.bossKind)this.alert=true; this.hitFlash=.12;
    if (this.bossKind && this.hp > 0) {
      const form = this.hp <= this.maxHp/3 ? 3 : this.hp <= 2*this.maxHp/3 ? 2 : 1;
      if (form > this.form) this.changeForm(form);
    }
    if(effect.stun)this.applyControl('stun',effect.stun);
    if(effect.slow)this.slow=Math.max(this.slow,effect.slow);
    if(effect.poison)this.poison=Math.max(this.poison,effect.poison===true?2:effect.poison);
    if(!effect.silent)recoil(this,kx,ky,.46+Math.hypot(kx,ky)/220);
    if(!this.bossKind){ this.game.moveActor(this,kx*.025,ky*.025); }
    this.game.floatText(this.x,this.y-this.r-8,amount.toFixed(amount%1?1:0),'#fff0b0');
    this.game.spawnBurst(this.x,this.y,effect.shadow?'#8064aa':this.color,5,90);
    if(!effect.silent){
      if(!this.game.reducedMotion)this.game.spray?.emit('spark',this.x,this.y-3,kx,ky);
      const space=audio.space(this.x,this.y,this.game.player);
      if(space)audio.cue('hit',space);
    }
    if(this.hp<=0)this.die();
  }
  die() {
    if(this.dead)return; this.dead=true;
    this.cancelAttack();
    this.game.spawnBurst(this.x,this.y,this.color,this.bossKind?34:14,this.bossKind?240:150);
    if(this.bossKind)this.game.bossDefeated(this); else this.game.enemyDefeated(this);
  }
}

// Lecture locale des répliques. Aucun envoi vers un service de voix distant.
const SPOKEN_KEY='veilbound_spoken_v1';
const VOICE_CREDITS=[
  'Voix originales de VEILBOUND synthétisées hors ligne avec Piper',
  'SIWIS · J. Yamagishi, P.-E. Honnet, P. Garner et A. Lazaridis · CC BY 4.0',
  'doi.org/10.7488/ds/1705   •   creativecommons.org/licenses/by/4.0/',
  'CSS10 français · Gilles G. Le Blanc · LibriVox · CC0'
];
const CAST_NAMES=['La Tisseuse','Le Conservateur','La Contrebandière','La Sentinelle'];
class StageVoice {
  constructor(){
    this.enabled=true;
    try{this.enabled=localStorage.getItem(SPOKEN_KEY)!=='off';}catch{}
    try{this.output=window.speechSynthesis;}catch{this.output=null;}
    this.options=[];
    this.line=null;
    this.current=null;
    this.elapsed=0;
    this.scan();
    this.output?.addEventListener?.('voiceschanged',()=>this.scan());
    const toggle=document.getElementById('spoken');
    toggle?.addEventListener('click',()=>this.toggle());
    document.getElementById('speech-demo')?.addEventListener('click',()=>{
      if(audio.muted||!this.enabled){
        this.note(audio.muted?'Activez le son pour écouter un extrait.':'Activez les voix françaises pour écouter un extrait.');return;
      }
      audio.ensure();
      this.play('Réveillez-vous, Anonyme. La Cité des Cloches détient le premier Sceau.',0);
    });
    this.refresh();
  }
  note(text){
    const status=document.getElementById('settings-status');
    if(status)status.textContent=text;
  }
  scan(){
    let available=[];
    try{available=this.output?.getVoices?.()||[];}catch{this.output=null;}
    this.options=available.filter(v=>v.localService&&/^fr([-_]|$)/i.test(v.lang));
    this.refresh();
  }
  refresh(){
    document.getElementById('spoken')?.setAttribute('aria-pressed',String(this.enabled));
    const help=document.getElementById('voice-help');
    if(help)help.textContent='Scènes préenregistrées en français par synthèse vocale. Sous-titres permanents. '+
      (this.options.length?'Répliques variables · '+this.options.map(v=>v.name).join(' · ')+'.':
       'Aucune voix locale détectée pour les dialogues variables.');
  }
  toggle(){
    this.enabled=!this.enabled;this.stop();this.line=null;
    this.refresh();
    try{
      localStorage.setItem(SPOKEN_KEY,this.enabled?'on':'off');
      this.note(this.enabled?'Voix activées.':'Voix coupées. Les effets sonores restent indépendants.');
    }catch{this.note('Stockage indisponible. Réglage temporaire.');}
  }
  // Une seule réplique en mémoire PCM. Un changement de scène invalide le décodage précédent.
  async recording(ticket,data,text,actor){
    const c=audio.ctx;
    try{
      const bytes=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0));
      const buffer=await c.decodeAudioData(bytes.buffer);
      if(this.ticket!==ticket||document.hidden||audio.muted||!this.enabled)return;
      const source=c.createBufferSource(),gain=c.createGain();
      source.buffer=buffer;gain.gain.value=.51;source.connect(gain);gain.connect(c.destination);
      this.source=source;
      this.pcm=buffer.getChannelData(0);this.rate=buffer.sampleRate;this.began=c.currentTime;
      source.onended=()=>{
        source.disconnect();gain.disconnect();
        if(this.source===source){this.source=null;this.pcm=null;}
      };
      source.start();
    }catch{
      if(this.ticket===ticket){this.source=null;this.pcm=null;this.speak(text,actor);}
    }
  }
  speaking(){
    if(!this.pcm)return null;
    const start=Math.floor((audio.ctx.currentTime-this.began)*this.rate),end=Math.min(start+this.rate*.09,this.pcm.length);
    let energy=0;
    for(let i=start;i<end;i+=32)energy+=Math.abs(this.pcm[i]);
    return energy*32>.022*(end-start);
  }
  stop(){
    this.ticket=null;
    if(this.source){
      const source=this.source;
      this.source=null;this.pcm=null;
      try{source.stop();}catch{}
    }
    if(!this.current)return;
    this.current=null;
    try{this.output?.cancel?.();}catch{}
  }
  play(text,actor){
    this.stop();
    if(!this.enabled||audio.muted||document.hidden||!text)return;
    const data=window.VEILBOUND_VOICES?.[text];
    if(data&&audio.ctx?.decodeAudioData){
      this.ticket={};
      this.recording(this.ticket,data,text,actor);
      return;
    }
    this.speak(text,actor);
  }
  speak(text,actor){
    if(!this.options.length&&this.output)this.scan();
    if(!this.options.length||!window.SpeechSynthesisUtterance){
      this.note('Lecture indisponible sur cet appareil.');return;
    }
    const clean=text.replace(/[◆·]/g,', ').replace(/[«»]/g,'').trim();
    let u;
    try{u=new window.SpeechSynthesisUtterance(clean);}catch{this.note('Lecture indisponible sur cet appareil.');return;}
    const match=[/Hortense/i,/Paul|Henri|Thomas/i,/Julie|Amélie/i,/Paul|Henri|Thomas/i][actor];
    const voice=this.options.find(v=>match?.test(v.name))||this.options[actor%this.options.length]||this.options[0];
    u.lang=voice.lang;u.voice=voice;
    u.rate=[.93,.89,1.04,.91][actor]||.97;
    u.pitch=[.97,.87,1.09,.77][actor]||1;
    u.volume=.86;
    u.onend=()=>{if(this.current===u)this.current=null;};
    u.onerror=()=>{
      if(this.current!==u)return;
      this.current=null;this.note('Lecture interrompue. Les sous-titres restent disponibles.');
    };
    this.current=u;
    try{this.output.speak(u);}catch{u.onerror();}
  }
  // Une seule énonciation par réplique, même en cas de rafraîchissement de la liste des voix.
  sync(game,dt){
    const caption=game.spokenLine();
    if(this.caption?.token!==caption?.token||this.caption?.text!==caption?.text)this.elapsed=0;
    this.caption=caption;
    this.elapsed+=dt;
    if(game.mode==='controls'){
      if(this.line){this.stop();this.line=null;}
      return;
    }
    const line=caption;
    if(!line||document.hidden||audio.muted||!this.enabled){
      this.stop();this.line=null;return;
    }
    if(this.line?.token!==line.token||this.line.text!==line.text){
      this.line=line;this.play(line.text,line.actor);
      this.elapsed=0;this.waiting=!this.options.length&&!this.ticket;
    }else if(this.waiting&&(this.options.length||window.VEILBOUND_VOICES?.[line.text])&&this.elapsed<1.6){
      this.waiting=false;this.play(line.text,line.actor);
    }
  }
}

class Game {
  // Répertoire du théâtre de l’Atelier. Les conditions découlent de la sauvegarde active.
  echoScripts(){
    const {flags,ending,cycle}=this.state, named=this.houseDecision()==='public';
    const scenes=[
      {title:'Le point de départ',open:true,background:0,lines:[
        [0,0,'Tu vois cette boucle au revers du masque ? Tire dessus.'],
        [1,1,'Si elle cède, le prochain porteur oubliera son métier.'],
        [0,1,'Ou bien il s’en souviendra demain. Et ce soir, il pourra rentrer chez lui.'],
        [1,2,'Qui tiendra la porte cette nuit ?'],
        [0,3,'Quelqu’un qui aura dormi.']
      ]},
      {title:'Les deux ordres',open:!!flags.boss_city,need:'Vaincre le Maréchal de la Cité',background:1,lines:[
        [3,0,'Deux hommes portaient mon casque. L’un criait de fermer la porte. L’autre, de laisser passer les familles.'],
        [1,1,'J’ai compté les morts au matin. Voilà pourquoi chaque masque ne doit répondre qu’à une seule voix.'],
        [3,2,'Et quand cette voix ordonne de fermer ?'],
        [1,0,'Alors on saura à qui demander des comptes.'],
        [3,1,'Vous avez effacé la rue avant qu’elle puisse témoigner.']
      ]},
      {title:'Le billet plié',open:!!this.houseDecision(),need:'Décider du sort du nom d’Éloi',background:2,lines:[
        [2,0,'J’ai gardé le billet. La pluie a mangé la date.'],
        [3,1,named?'La place entière connaît son nom. Pourquoi le garder ?':'Vous aviez promis de ne laisser aucune trace.'],
        [2,2,named?'Ils connaissent le nom du héros. Moi, je savais comment il pliait ses lettres.':'Sur le papier, il ne reste rien. Passez le pouce sur le pli.'],
        [3,2,'Trois plis. Deux petits et un grand.'],
        [2,3,'C’est comme ça qu’il frappait à la porte.']
      ]},
      {title:'Le fil de trop',open:!!flags.boss_archives,need:'Réunir les cinq Sceaux',background:3,lines:[
        [1,0,'Cinq Sceaux. Tu as laissé un sixième fil.'],
        [0,1,'Regarde mieux. Il ne tient rien.'],
        [1,2,'Il pend de ma manche.'],
        [0,3,'Oui. C’est le tien. Quand tu voudras descendre du trône, tire doucement.']
      ]},
      {title:'Le premier matin',open:!!ending,need:'Choisir une conclusion au Palais',background:3,lines:[
        [0,0,'Qu’est-ce qui a changé au lever du jour ?'],
        [3,1,ending==='gardien'?'Mon casque a refusé la ronde. J’ai dû l’écouter.':ending==='sans_masque'?'J’ai dû montrer à ma fille comment on sonne. Trois essais.':'À la relève, on m’a demandé à quelle heure je voulais revenir.'],
        [0,3,'Et toi, qu’as-tu répondu ?'],
        [3,3,ending==='gardien'?'Je l’ai emporté sous le bras. On est allés voir la mer.':ending==='sans_masque'?'Au quatrième coup, j’ai lâché la corde. La cloche a sonné.':'Demain. Après le petit déjeuner.']
      ]},
      {title:'Six portes sous le monde',open:this.vaultProgress().done===6,need:'Élucider les six caveaux',background:2,lines:[
        [2,1,'Les six portes n’ont pas de serrure de notre côté.'],
        [0,0,'Ce sont des issues. Quelqu’un les a creusées en venant vers nous.'],
        [2,2,'J’ai trouvé des empreintes de main dans la pierre. Toutes petites.'],
        [0,3,'Tu avais sept ans, la première fois que tu t’es enfuie du Palais.']
      ]},
      {title:'La dernière doublure',open:!!flags.dawn_thread,need:'Revoir la Tisseuse après les sept chantiers',background:0,lines:[
        [0,0,'Lise a fini de doubler ton manteau. Essaie-le.'],
        [2,1,'Il y a sept poches. Pourquoi sept ?'],
        [0,3,'Pour les sept clés. Maintenant, où que tu sois, tu peux rentrer chez toi.']
      ]},
      {title:'L’autre côté du soleil',open:!!cycle,need:'Commencer une Éclipse',background:1,lines:[
        [1,1,'Tu m’as déjà vaincu. Je reconnais la couture de ta manche.'],
        [0,2,'Ce fil vient d’un monde que vous ne pouvez plus atteindre.'],
        [1,0,'À chaque fois que je perds, tu reprends ton aiguille.'],
        [0,1,'Et à chaque fois, tu pourrais ouvrir la main.']
      ]}
    ];
    return scenes;
  }
  openEchoes(){
    this.echoes=this.echoScripts();this.echoIndex=0;this.echoBeat=-1;this.mode='echoes';
    this.maskWheel=false;this.echoTime=0;
  }
  echoAction(i){
    if(this.mode!=='echoes')return;
    const scene=this.echoes[this.echoIndex];
    if(i===0){
      if(this.echoBeat<0)this.mode='playing';
      this.echoBeat=-1;
    }else if(i===2){
      if(this.echoBeat<0){
        if(!scene.open){audio.cue('error');this.announce(scene.need);return;}
        this.echoBeat=0;
      }else if(++this.echoBeat===scene.lines.length)this.echoBeat=-1;
    }else if(i===1||i===3){
      const step=i===1?-1:1;
      if(this.echoBeat<0)this.echoIndex=(this.echoIndex+step+this.echoes.length)%this.echoes.length;
      else this.echoBeat=clamp(this.echoBeat+step,0,scene.lines.length-1);
    }
    this.echoTime=0;this.voice.line=null;audio.cue('select');
  }
  echoButtons(){
    const play=this.echoBeat>=0,last=this.echoBeat===this.echoes[this.echoIndex].lines.length-1;
    return [
      {x:42,w:235,label:play?'Fermer':'Atelier'},
      {x:295,w:179,label:'‹ Préc.'},
      {x:492,w:462,label:play?(last?'Terminer':'Continuer'):this.echoes[this.echoIndex].open?'Jouer la scène':'Scène verrouillée'},
      {x:972,w:266,label:play?'Réplique suiv. ›':'Scène suiv. ›'}
    ].map(b=>({...b,y:610,h:84}));
  }
  updateEchoes(dt){
    this.echoTime+=dt;
    if(input.actionPressed('pause')||input.gpPressed.has(1))return this.echoAction(0);
    if(input.pointer.clicked){
      const i=this.echoButtons().findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(i>=0)this.echoAction(i);
      return;
    }
    if(input.directionPressed('left','up')||input.gpPressed.has(14))return this.echoAction(1);
    if(input.directionPressed('right','down')||input.gpPressed.has(15))return this.echoAction(3);
    if(input.actionPressed('interact')||input.actionPressed('attack'))this.echoAction(2);
  }
  castFor(speaker){
    if(speaker==='La Tisseuse')return 0;
    if(speaker==='Le Conservateur')return 1;
    if(speaker==='Contrebandière'||speaker==='La Contrebandière')return 2;
    if(speaker==='Sentinelle aveugle'||speaker==='La Sentinelle')return 3;
    return -1;
  }
  spokenLine(){
    const mode=this.mode;
    if(mode==='intro')return {token:'prologue'+this.introIndex,text:this.introSlides[this.introIndex].text,actor:this.introIndex===1?1:0};
    if(mode==='ending')return {token:this.ending,text:this.ending.text,actor:this.ending.kind==='gardien'?1:0};
    if(mode==='choice'&&this.choice){
      const i=COMPANIONS.findIndex(c=>c.question===this.choice.text);
      if(i>=0)return {token:this.choice,text:this.choice.text,actor:[2,3,0,1][i]};
    }
    if(mode==='dialogue'&&this.dialogue){
      const {speaker,lines,index}=this.dialogue;
      const ally=COMPANIONS.findIndex(c=>c.name===speaker);
      return {token:this.dialogue,text:lines[index],actor:ally>=0?[2,3,0,1][ally]:Math.max(0,this.castFor(speaker))};
    }
    if(mode==='echoes'&&this.echoBeat>=0){
      const line=this.echoes[this.echoIndex].lines[this.echoBeat];
      return {token:line,text:line[2],actor:line[0]};
    }
    if(mode==='vault'&&this.vault?.room===3)return {token:this.vault,text:this.vault.reveal,actor:this.vault.id==='palace'?1:0};
    return null;
  }
  constructor() {
    this.time = 0; this.dt = 0;
    this.mode = 'title';
    this.state = freshState();
    this.player = new Player(this, this.state.player);
    this.map = null; this.enemies = [];
    this.projectiles = []; this.puddles = []; this.particles = []; this.rings = [];
    this.warnings = []; this.lines = []; this.floaters = []; this.toasts = [];
    this.camera = { x:0, y:0 }; this.shake = 0; this.flash = 0;
    this.titleIndex = 0; this.pauseIndex = 0; this.upgradeIndex = 0; this.choiceIndex = 0; this.journalIndex = 0;
    this.returnMode = 'title'; this.maskWheel = false;
    this.dialogue = null; this.maskUnlock = null; this.bossActive = null; this.bossIntro = null;
    this.victory = null; this.ending = null; this.areaTitle = 0;
    this.lastInteract = null; this.interactPrompt = '';
    this.accessibilityNotice = ''; this.accessibilityNoticeId = 0; this.accessibilityNoticeUntil = 0;
    this.activeCycle=0;
    try {
      const n=Number(localStorage.getItem(CYCLE_KEY));
      if(Number.isInteger(n)&&CYCLES[n])this.activeCycle=n;
    } catch {}
    this.refreshCycles();
    this.introIndex = 0;
    this.introSlides = [
      { title:'LE GRAND EFFACEMENT', text:'Lorsque les noms commencèrent à disparaître, le monde enferma ses souvenirs dans des masques.', icon:'crack' },
      { title:'LE CONSERVATEUR', text:'Un homme promit de mettre fin au doute : un visage pour chaque vie, un rôle impossible à quitter.', icon:'crown' },
      { title:'L’ANONYME', text:'Votre propre visage fut entièrement effacé. Vous seul pouvez porter plusieurs identités sans disparaître.', icon:'mask' },
      { title:'VEILBOUND', text:'Recousez les cinq Sceaux Primordiaux. Choisissez ce qui doit survivre derrière chaque visage.', icon:'thread' }
    ];
    this.menuRects = []; this.pauseRects = []; this.choiceRects = []; this.upgradeRects = []; this.journalRects = [];
    this.autosaveElapsed = 0; this.lastAccessibilitySignature = '';
    this.reducedMotion = input.reducedMotion;
    this.voice=new StageVoice();
    const render=window.VeilRender;
    this.lighting=render?new render.LightPass(input.touchCapable):null;
    this.spray=render?new render.Spray():null;this.lit=false;
    this.setupControls();
    // Les coordonnées d’entrée restent en 1280 × 720, même sur une dalle haute densité.
    const resize=()=>{
      const width=canvas.getBoundingClientRect?.().width||W;
      this.resolution=clamp(width*(window.devicePixelRatio||1)/W,1,1.5);
      const next=Math.round(W*this.resolution);
      if(canvas.width!==next){canvas.width=next;canvas.height=Math.round(H*this.resolution);}
    };
    resize();addEventListener('resize',resize);
    this.last = performance.now();
    document.body.dataset.gameMode = this.mode;
    const flushSave = () => { if (this.map || this.mode === 'intro') this.saveGame(false); };
    const pauseOnHide=()=>{
      this.voice.stop();
      if(this.mode==='practice'){this.showGestures();input.endFrame();}
      if(this.mode==='playing'){this.pauseIndex=0;this.mode='pause';this.player.strikeBuffer=0;input.endFrame();}
    };
    addEventListener('blur',pauseOnHide);
    window.matchMedia?.('(pointer: coarse) and (orientation: portrait)')?.addEventListener?.('change',e=>{
      if(e.matches)pauseOnHide();
    });
    addEventListener('pagehide',()=>{this.voice.stop();flushSave();});
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { pauseOnHide(); flushSave(); audio.stopEffects(); audio.ctx?.suspend?.(); }
      else if (!audio.muted) audio.ctx?.resume?.();
    });
    requestAnimationFrame(t => this.loop(t));
    setTimeout(() => { loading.classList.add('hidden'); loading.setAttribute('aria-hidden','true'); }, 150);
  }
  // Mesures de rendu locales. N'accumuler ni menus, ni onglets masqués,
  // ni identifiant d'appareil et ne rien écrire dans les parties.
  sampleFrame(elapsed){
    if(!(elapsed>0&&elapsed<.3)||this.mode!=='playing'||document.hidden)return;
    const preset=this.lit?this.lighting.level:'classic';
    const sample=this.frameSample;
    if(!sample||sample.preset!==preset||sample.region!==this.map.id){
      this.frameSample={preset,region:this.map.id,title:this.map.title,times:[],count:0};
    }
    const m=this.frameSample;
    m.times[m.count++%180]=elapsed*1000;
    if(this.lit)this.lighting.budget(elapsed);
  }
  deviceSummary(){
    const m=this.frameSample;
    const pad=input.gp?'manette détectée':'aucune manette détectée';
    const screen=input.touchCapable?'écran tactile':'clavier et souris';
    const target=screen+' · '+pad+' · '+canvas.width+' × '+canvas.height;
    if(!m?.count)return target+'. Jouez pour mesurer la fluidité.';
    const sorted=m.times.slice().sort((a,b)=>a-b),n=sorted.length;
    const fps=Math.round(1000*n/sorted.reduce((a,b)=>a+b));
    const label={fine:'détaillé',eco:'léger',classic:'classique'}[m.preset];
    const p95=sorted[Math.ceil(n*.95)-1].toFixed(1).replace('.',',');
    return target+'. '+m.title+' · '+label+' · '+n+(n===1?' image':' images')+' · '+fps+' i/s. 95 % des intervalles ≤ '+p95+' ms.';
  }
  loop(now) {
    const elapsed=(now-this.last)/1000;
    if(this.wasPlaying)this.sampleFrame(elapsed);
    this.wasPlaying=this.mode==='playing';
    const raw = Math.min(.05,elapsed||.016);
    this.last = now; this.dt = raw; this.time += raw;
    input.pollGamepad();
    if(input.padLost&&this.mode==='practice')this.showGestures();
    if(input.padLost&&this.mode==='playing'){
      this.mode='pause';this.pauseIndex=0;
      input.endFrame();this.saveGame(false);
      this.toast('Manette déconnectée · Partie en pause');this.announce('Manette déconnectée. Partie en pause.');
    }
    this.update(raw);
    this.render();
    input.endFrame();
    requestAnimationFrame(t => this.loop(t));
  }
  readSave(apply=true,cycle=this.activeCycle) {
    if(!Number.isInteger(cycle)||!CYCLES[cycle])return null;
    try {
      const primary=cycleKey(cycle);
      const keys=cycle?[primary,primary+'_backup']:[SAVE_KEY,SAVE_BACKUP_KEY,...LEGACY_SAVE_KEYS];
      for(const key of keys){
        const raw=localStorage.getItem(key);
        if(!raw)continue;
        let data;
        try { data=normalizeSave(JSON.parse(raw)); } catch (_) { continue; }
        // Un emplacement endommagé ne doit jamais adopter une autre campagne.
        if(!data||data.cycle!==cycle)continue;
        if(key!==primary){
          try { localStorage.setItem(primary,JSON.stringify(data)); }
          catch { this.announce('Copie chargée en lecture seule. Stockage saturé.'); }
        }
        if(apply)this.loadState(data);
        return data;
      }
    } catch (e) { console.warn('Stockage local indisponible',e); }
    return null;
  }
  refreshCycles() {
    this.cycleSlots=CYCLES.map((_,n)=>this.readSave(false,n));
    if(!this.cycleSlots[this.activeCycle])this.activeCycle=Math.max(0,this.cycleSlots.findIndex(Boolean));
    this.hasSave=!!this.cycleSlots[this.activeCycle];
  }
  rememberCycle(n) {
    this.activeCycle=n;
    try {
      if(localStorage.getItem(CYCLE_KEY)!==String(n))localStorage.setItem(CYCLE_KEY,String(n));
    } catch {
      const note='Emplacement actif non mémorisé. Retrouvez-le dans Nouvelle partie +.';
      this.toast(note,'#e07b7b');this.announce(note);
    }
  }
  loadState(data) {
    const normalized = normalizeSave(data);
    if (!normalized) return false;
    this.state = normalized;
    this.player = new Player(this, this.state.player);
    this.enterMap(this.state.mapId || 'hub', true);
    return true;
  }
  syncState() {
    this.state.player = this.player.serialize();
    this.state.mapId = this.map?.id || this.state.mapId || 'hub';
  }
  saveGame(show=true) {
    if (this.map) this.syncState();
    this.state.version = SAVE_VERSION;
    try {
      const normalized = normalizeSave(this.state);
      if (!normalized) throw new Error('État de jeu invalide');
      const key=cycleKey(normalized.cycle);
      const previous=normalized.cycle?localStorage.getItem(key):localStorage.getItem(SAVE_KEY);
      if(previous){
        try {
          if(normalizeSave(JSON.parse(previous))?.cycle===normalized.cycle)localStorage.setItem(key+'_backup',previous);
        } catch (_) {}
      }
      const snapshot=JSON.stringify(normalized);
      if(normalized.cycle)localStorage.setItem(key,snapshot);
      else localStorage.setItem(SAVE_KEY,snapshot);
      this.state=normalized;
      this.cycleSlots[normalized.cycle]=JSON.parse(snapshot);
      if(this.activeCycle!==normalized.cycle)this.rememberCycle(normalized.cycle);
      this.hasSave = true;
      if (show) { this.toast('Progression sauvegardée', '#e8c77c'); this.announce('Progression sauvegardée.'); audio.cue('save'); }
      return true;
    } catch (e) {
      this.toast('Sauvegarde impossible dans ce navigateur', '#e07b7b');
      this.announce('La sauvegarde a échoué. La partie reste ouverte.');
      this.hasSave = this.readSave(false) !== null;
      return false;
    }
  }
  newGame() {
    this.map = null; this.enemies = [];
    this.state = freshState();
    this.player = new Player(this, this.state.player);
    this.introIndex = 0; this.mode = 'intro';
    this.clearWorldFX();
    this.saveGame(false);
    audio.cue('select');
  }
  continueGame(cycle=this.activeCycle) {
    const save = this.readSave(false,cycle);
    if(!save&&(cycle||this.cycleSlots[cycle])){
      this.cycleError('Cette sauvegarde est indisponible. Aucun emplacement n’a été remplacé.');return;
    }
    if(save&&cycle!==this.activeCycle)this.rememberCycle(cycle);
    if (save) {
      audio.cue('select');
      if(!save.seenIntro && save.mapId==='hub' && !save.playtime && save.player.unlocked.length===1){
        this.state=save; this.player=new Player(this,save.player); this.map=null;
        this.introIndex=save.introIndex; this.mode='intro'; return;
      }
      this.loadState(save);
      if(save.flags.finalDefeated&&!save.ending){this.startEndingChoice();return;}
      if(save.flags.revers_inside&&!save.pendingUnlock&&this.mode==='playing'){
        this.openRevers(this.map.entities.find(e=>e.type==='revers'),true);
      }
      if(save.flags.vault_inside&&!save.pendingUnlock&&VAULTS[save.mapId]&&this.mode==='playing'){
        this.openVault(this.map.entities.find(e=>e.type==='vault'),true);
      }
      if (this.state.pendingUnlock) {
        const pending = this.state.pendingUnlock;
        this.state.pendingUnlock = null;
        this.unlockMask(pending);
      }
    }
    else this.newGame();
  }
  eclipseProgress(){
    return {done:eclipseCount(this.state),total:6};
  }
  eclipseWelcome(){
    const {cycle,flags}=this.state;
    const origin=flags.origin_gardien?'Je vous ai vu prendre le trône. Le bois porte encore la marque de vos mains.':
      flags.origin_sans_masque?'Vous aviez brisé tous les masques. Cette nuit, les tessons ont recommencé à chanter.':
      'Vous aviez libéré les visages. Six d’entre eux ont choisi de revenir.';
    const lines=[
      origin,
      'Retrouvez les masques pour réveiller leurs anciens dons. Les gardiens ont appris un dernier rituel. Ils ont '+cycle*12+' % de vie en plus.',
      'Chaque victoire dévoile un fil de l’ombre. Retrouvez les six puis rapportez-les au miroir. Le premier attend au nord-ouest de la Cité.',
      'L’Atlas indique aussi les caveaux. À chaque porte cerclée d’or, portez le masque gravé.'
    ];
    this.startDialogue('La Tisseuse',lines,()=>{
      this.state.flags.eclipse_seen=true;this.saveGame(false);
    });
  }
  revealEclipseThread(){
    const id=this.map.id,thread=ECLIPSE[id];
    if(!this.state.cycle||!thread||!this.state.flags[id==='palace'?'finalDefeated':'boss_'+id]||this.map.entities.some(e=>e.eclipse))return;
    addEntity(this.map,'npc',...thread.at,{id:'eclipse_'+id,name:'Fil de l’ombre',eclipse:true});
    if(!this.state.flags['eclipse_'+id])this.toast('Fil de l’ombre · '+thread.hint,'#f3d9ff');
  }
  readEclipseThread(e){
    const t=ECLIPSE[this.map.id],p=this.player,flags=this.state.flags;
    if(!t||!this.state.cycle||!this.map.entities.includes(e))return;
    if(flags[e.id]){this.startDialogue('Fil de l’ombre',[t.line]);return;}
    if(p.mask!==t.mask){
      this.startDialogue('Fil de l’ombre',['Un fil court entre deux mondes. Le nœud attend le masque « '+MASKS[t.mask].name+' ».']);
      return;
    }
    flags[e.id]=true;
    p.stability=p.maxStability=Math.min(400,p.maxStability+3);
    const {done,total}=this.eclipseProgress();
    this.spawnRing(e.x,e.y,'#ebb6ff',88);audio.cue('pickup');
    const lines=[t.line,'Fils de l’ombre · '+done+'/'+total+'    Stabilité maximale +3.'];
    if(done===total)lines.push('Les six voix demandent une dernière couture. Revenez au miroir de l’Atelier.');
    if(!this.saveGame(false))lines.push('Sauvegarde impossible. Gardez cette partie ouverte pour réessayer.');
    this.startDialogue('Fil de l’ombre',lines);
  }
  bindEclipseThreads(){
    const {cycle,flags}=this.state;
    flags.eclipse_bound=true;
    this.player.hp=this.player.maxHp=Math.min(40,this.player.maxHp+2);
    const lines=[
      'La Tisseuse retire son gant. Six fils courent sous sa peau. Un septième pend entre vos doigts.',
      ['','« Je me souviens de vos anciens choix parce que je cousais le monde à vos côtés. »',
        '« Je vous ai donné un nom différent à chaque retour. Cette fois, la dernière page restera blanche. »',
        '« Il n’y aura plus d’éclipse. Si nos fils se séparent un jour, ce sera pour coudre deux chemins. »'][cycle],
      'Le dernier point · Vie maximale +2. Les six fils sont à vous.'
    ];
    if(!this.saveGame(false))lines.push('Sauvegarde impossible. Réessayez depuis la pause.');
    this.spawnRing(this.player.x,this.player.y,'#ffdea4',115);audio.cue('victory');
    this.startDialogue('La Tisseuse',lines);
  }
  drawEclipseThread(e){
    const taken=this.state.flags[e.id],t=this.reducedMotion?0:this.state.playtime;
    const color=taken?'#addef2':'#ffce94';
    ctx.save();ctx.translate(e.x,e.y);
    this.glow(0,-16,61,taken?'#5296c7':'#ce74ef',.5);
    ctx.strokeStyle=color;ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,8,21,7,0,0,TAU);ctx.stroke();
    for(let i=0;i<2;i++){
      const side=i?-1:1;
      ctx.beginPath();ctx.moveTo(0,7);
      ctx.bezierCurveTo(side*42,0,-side*10,-22,side*26,-42+4*Math.sin(t+i));ctx.stroke();
    }
    this.drawMaskIcon(ECLIPSE[this.map.id].mask,0,-25,19,taken?.58:1);
    ctx.textAlign='center';ctx.font='bold 20px Georgia';ctx.fillStyle=color;
    ctx.fillText(taken?'✓':'✧',0,-51);ctx.restore();
  }
  clearWorldFX() {
    this.giftTrace=null;
    this.artBeat=null;this.relay=null;this.relayReady=0;this.player.counterTime=0;
    this.spray?.clear();
    this.projectiles.length = 0; this.puddles.length = 0; this.particles.length = 0; this.rings.length = 0;
    this.warnings.length = 0; this.lines.length = 0; this.floaters.length = 0; this.toasts.length = 0;
  }
  enterMap(id, fromLoad=false) {
    if (!MAP_BUILDERS[id]) id = 'hub';
    const savedCheckpoint = fromLoad && this.state.checkpoint?.mapId === id
      ? { x:this.state.checkpoint.x, y:this.state.checkpoint.y }
      : null;
    this.syncState();
    this.state.mapId = id;
    this.map = MAP_BUILDERS[id](this.state);
    this.scheduleTown();
    this.bells=WIND_BELLS[REGIONS.indexOf(id)].map(([tx,ty],i)=>({
      ...pos(tx,ty),key:'bell_'+id+'_'+i,split:-1
    }));
    this.revers=null;
    if(!fromLoad)delete this.state.flags.revers_inside;
    addEntity(this.map,'revers',...REVERS[id].at,{id:'revers_'+id,name:REVERS[id].name});
    this.vault=null;
    if(!fromLoad)delete this.state.flags.vault_inside;
    const vault=VAULTS[id];
    if(vault)addEntity(this.map,'vault',...vault.at,{id:'vault_'+id,name:vault.name,keyMask:vault.keyMask});
    this.clearWorldFX();
    this.applyWorldChanges();
    this.enemies = this.map.entities.filter(e => e.type === 'enemy').map(e => new Enemy(this, e));
    this.map.entities = this.map.entities.filter(e => e.type !== 'enemy');
    this.refreshCompany();
    this.projectiles = []; this.puddles = []; this.warnings = []; this.lines = [];
    this.bossActive = null;
    const checkpointPosition = savedCheckpoint
      ? {
          x:clamp(savedCheckpoint.x, this.player.r, this.map.w*TILE-this.player.r),
          y:clamp(savedCheckpoint.y, this.player.r, this.map.h*TILE-this.player.r)
        }
      : null;
    const usedCheckpoint = !!checkpointPosition && !this.collides(this.player, checkpointPosition.x, checkpointPosition.y);
    if (usedCheckpoint) this.player.setPosition(checkpointPosition);
    else this.player.setPosition(this.map.spawn);
    this.player.invuln = 1; this.player.stun = 0; this.player.phase = 0; this.player.block = 0;
    this.player.dashTimer=0; this.player.poison=0; this.player.maskLock=0;
    this.player.strikeTime=0;this.player.running=false;this.player.threadHit=null;this.giftTrace=null;
    this.player.duoTime=0;
    this.player.lastDamage=99;this.player.impact=null;
    this.player.trail.length=0;this.player.gait=0;this.player.transformFlash=0;
    this.player.strikeBuffer=0;this.player.dodgeWindow=0;this.scene=null;this.fabric=null;
    this.frameSample=null;this.wasPlaying=false;
    this.sky=this.climate();
    if(this.lighting)this.lighting.scene=null;
    this.safeGround={...this.map.spawn}; this.checkFooting();
    this.lastInteract=null; this.interactPrompt=''; this.maskWheel=false;
    if(this.map.bossArena&&this.state.flags['boss_'+id])this.openReturnPortal();
    this.player.hp = Math.max(this.player.hp, Math.ceil(this.player.maxHp * .45));
    this.player.stability = Math.max(this.player.stability, this.player.maxStability * .5);
    this.zoom=input.touchCapable?1.26:1.2;
    this.updateCamera(1,true);
    this.areaTitle = REGION_TITLE_SECONDS;
    const heroY=(this.player.y-this.camera.y)*this.zoom;
    this.arrivalY=heroY<330&&!(input.touchCapable&&heroY<198)?446:236;
    if (!usedCheckpoint) {
      this.state.checkpoint = { mapId:id, x:this.player.x, y:this.player.y };
    }
    if (!fromLoad) this.saveGame(false);
    this.mode = 'playing';
    this.revealEclipseThread();
    if(id==='hub'&&this.state.cycle&&!this.state.flags.eclipse_seen){this.eclipseWelcome();return;}
    if (id !== 'hub' && !this.state.flags[`visited_${id}`]) {
      this.state.flags[`visited_${id}`] = true;
      const info = BOSS_INFO[id];
      if (info) this.startDialogue('Écho du lieu', [info.intro], () => { this.mode='playing'; });
    }
  }
  applyWorldChanges() {
    for (let y=0;y<this.map.h;y++) for(let x=0;x<this.map.w;x++) {
      const key=`${this.map.id}:${x},${y}`;
      if (this.state.destroyed[key] && this.map.tiles[y][x]==='B') this.map.tiles[y][x]='.';
      if (this.state.repaired[key] && this.map.tiles[y][x]==='R') this.map.tiles[y][x]='r';
    }
  }
  update(dt) {
    if (this.mode!=='controls' && input.actionPressed('mute')) {
      audio.toggle();
      const message=audio.muted?'Son coupé':'Son activé';
      this.toast(message, '#e8c77c'); this.announce(message); audio.cue('select');
    }
    switch (this.mode) {
      case 'title': this.updateTitle(); break;
      case 'cycles': this.updateCycles(); break;
      case 'intro': this.updateIntro(); break;
      case 'echoes': this.updateEchoes(dt); break;
      case 'playing': this.updatePlaying(dt); break;
      case 'dialogue': this.updateDialogue(dt); break;
      case 'maskUnlock': this.updateMaskUnlock(); break;
      case 'gestures': this.updateGestures(); break;
      case 'practice': this.updatePractice(dt); break;
      case 'pause': this.updatePause(); break;
      case 'companions': this.updateCompanions(); break;
      case 'hours': this.updateHours(); break;
      case 'loom': this.updateLoom(); break;
      case 'talents': this.updateTalents(); break;
      case 'controls': this.updateControls(); break;
      case 'credits': this.updateCredits(); break;
      case 'upgrade': this.updateUpgrade(); break;
      case 'journal': this.updateJournal(); break;
      case 'map': this.updateMapOverlay(); break;
      case 'revers': this.updateRevers(); break;
      case 'vault': this.updateVault(dt); break;
      case 'bossIntro': this.updateBossIntro(dt); break;
      case 'victory': this.updateVictory(dt); break;
      case 'choice': this.updateChoice(); break;
      case 'ending': this.updateEnding(); break;
      case 'gameover': this.updateGameOver(); break;
    }
    if(this.mode!=='playing'&&this.player)this.player.strikeBuffer=0;
    audio.updateAmbience(this.mode==='playing'?this.map?.id:null,dt,
      (!!this.bossActive&&this.playerInsideBossArena())||this.warnings.length>0||this.enemies.some(e=>e.windup));
    this.updateVisualFX(dt);
    this.voice.sync(this,dt);
    document.body.dataset.gameMode = this.mode==='practice'?'playing':this.mode;
    this.syncAccessibility();
  }
  titleOptions(){
    const options=['NOUVELLE PARTIE','COMMANDES','CRÉDITS'];
    if(this.cycleSlots.some((save,n)=>n?save:cycleComplete(save)))options.unshift('NOUVELLE PARTIE +');
    if(this.hasSave)options.unshift('CONTINUER');
    return options;
  }
  openCycles(){
    this.refreshCycles();
    this.cycleIndex=this.activeCycle;
    if(cycleComplete(this.cycleSlots[this.activeCycle]) && this.activeCycle<CYCLES.length-1)this.cycleIndex++;
    this.cycleRects=[];
    this.cycleNote='';
    this.mode='cycles';
  }
  cycleDescription(n){
    const slot=this.cycleSlots[n];
    if(!slot){
      if(n===0)return 'Aucune campagne enregistrée';
      return cycleComplete(this.cycleSlots[n-1])?'Commencer une nouvelle histoire':n===1?'Terminer la campagne':'Terminer l’'+CYCLES[n-1];
    }
    const ending={libre:'Libérer',sans_masque:'Briser',gardien:'Garder'}[slot.ending];
    return (ending?ending+' · ':'')+slot.player.sigils.length+'/5 Sceaux · '+this.formatTime(slot.playtime);
  }
  cycleError(message){
    this.openCycles();this.cycleNote=message;this.announce(message);audio.cue('error');
  }
  selectCycle(n){
    if(n===CYCLES.length){this.mode='title';this.titleIndex=0;return;}
    if(!Number.isInteger(n)||!CYCLES[n])return;
    if(this.cycleSlots[n]){this.continueGame(n);return;}
    if(!n||!cycleComplete(this.cycleSlots[n-1])){audio.cue('error');return;}
    this.startChoice('NOUVELLE PARTIE +  ·  '+CYCLES[n].toUpperCase(),
      'Chaque Éclipse a sa propre sauvegarde. Les masques sont à retrouver. Vos tenues et vos éveils vous suivent.',[
        {title:'ANNULER',text:'Retourner au choix de la partie.'},
        {title:'COMMENCER',text:'Nouveaux gardiens, six fils secrets et un autre destin.'}
      ],i=>{if(i===1)this.beginCycle(n);else this.openCycles();});
    this.choice.cancelOnBack=true;
  }
  beginCycle(n){
    if(!Number.isInteger(n)||n<1||!CYCLES[n])return;
    const source=this.readSave(false,n-1);
    if(!cycleComplete(source)){this.cycleError('La fin précédente est introuvable.');return;}
    const next=freshState();
    next.cycle=n;next.seenIntro=true;
    next.flags['origin_'+source.ending]=true;
    next.player.hp=next.player.maxHp=10;
    next.player.shards=5;
    for(const k of Object.keys(source.flags))if(k.startsWith('style_'))next.flags[k]=true;
    for(const m of MASK_ORDER.slice(1))if(source.player.upgrades[m])next.flags['inherited_'+m]=true;
    // Lancer seulement si le premier point de reprise tient dans un emplacement libre.
    try {
      const key=cycleKey(n);
      if(localStorage.getItem(key)!==null||localStorage.getItem(key+'_backup')!==null){
        this.cycleError('Cet emplacement existe déjà. Sa progression reste protégée.');return;
      }
      localStorage.setItem(key,JSON.stringify(next));
    } catch {this.cycleError('Impossible de créer la partie. Vérifiez le stockage local.');return;}
    this.cycleSlots[n]=next;
    this.hasSave=true;
    this.loadState(next);
    this.rememberCycle(n);
    audio.cue('select');
  }
  updateCycles(){
    if(input.actionPressed('pause')||input.gpPressed.has(1)){this.selectCycle(CYCLES.length);return;}
    const delta=Number(input.directionPressed('down')||input.gpPressed.has(13))-Number(input.directionPressed('up')||input.gpPressed.has(12));
    const count=CYCLES.length+1;
    if(delta){this.cycleIndex=(this.cycleIndex+delta+count)%count;audio.cue('select');}
    if(input.pointer.moved||input.pointer.clicked){
      const hit=this.cycleRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hit>=0)this.cycleIndex=hit;
      if(input.pointer.clicked){if(hit>=0)this.selectCycle(hit);return;}
    }
    if(input.actionPressed('attack')||input.actionPressed('interact'))this.selectCycle(this.cycleIndex);
  }
  updateTitle() {
    const options=this.titleOptions();
    if(input.pointer.moved){
      const hovered=this.menuRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hovered>=0)this.titleIndex=hovered;
    }
    if (input.directionPressed('up') || input.gpPressed.has(12)) { this.titleIndex=(this.titleIndex-1+options.length)%options.length; audio.cue('select'); }
    if (input.directionPressed('down') || input.gpPressed.has(13)) { this.titleIndex=(this.titleIndex+1)%options.length; audio.cue('select'); }
    if (input.pointer.clicked) {
      if(pointInRect(input.pointer.x,input.pointer.y,SOUND_RECT)){
        audio.toggle();this.announce(audio.muted?'Son coupé.':'Son activé.');audio.cue('select');return;
      }
      const hit=this.menuRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hit>=0){this.titleIndex=hit;this.activateTitle(options[hit]);return;}
    }
    if (input.actionPressed('interact') || input.actionPressed('attack')) this.activateTitle(options[this.titleIndex]);
  }
  activateTitle(option) {
    audio.ensure();
    if(option==='CONTINUER')this.continueGame();
    else if(option==='NOUVELLE PARTIE +')this.openCycles();
    else if(option==='NOUVELLE PARTIE'){
      if(this.cycleSlots[0]){
        this.startChoice(
          'NOUVELLE PARTIE',
          'Une nouvelle campagne remplacera la campagne initiale. Les sauvegardes des Éclipses restent disponibles.',
          [{title:'ANNULER',text:'Conserver la partie actuelle.'},{title:'RECOMMENCER',text:'Créer une nouvelle histoire.'}],
          i=>{if(i===1)this.newGame();else this.mode='title';}
        );
      }else this.newGame();
    }
    else if(option==='COMMANDES'){this.returnMode='title';this.mode='controls';}
    else if(option==='CRÉDITS'){this.returnMode='title';this.mode='credits';}
  }
  updateIntro() {
    if (input.actionPressed('interact') || input.actionPressed('attack') || input.pointer.clicked) {
      this.advanceIntro();
    }
    if(input.wasPressed('Escape'))this.finishIntro();
  }
  advanceIntro() {
    audio.cue('talk');
    if(this.introIndex<this.introSlides.length-1){ this.state.introIndex=++this.introIndex; this.saveGame(false); }
    else this.finishIntro();
  }
  finishIntro() {
    this.state.seenIntro=true;this.enterMap('hub');
    this.startDialogue('La Tisseuse', [
      'Réveillez-vous, Anonyme. La Cité des Cloches détient le premier Sceau.',
      'Trouvez le Garde-Cloche. Son visage vous ouvrira ce que la force seule ne pourrait franchir.',
      input.touchCapable?'Poussez le joystick vers le portail en haut à gauche. Touchez AGIR pour le traverser. CARTE ouvre votre atlas.':`Prenez le portail en haut à gauche. Déplacez-vous avec les flèches ou le stick, puis appuyez sur ${input.label('interact')} ou Y. ${input.label('map')} ouvre votre atlas.`
    ]);
  }
  updatePlaying(dt) {
    this.state.playtime += dt; this.areaTitle -= dt; this.flash -= dt; this.shake = Math.max(0,this.shake-dt*24);
    const previous=Math.floor(this.state.worldTime/150);
    this.state.worldTime+=dt;
    this.walkTown();
    const phase=Math.floor(this.state.worldTime/150);
    if(phase!==previous&&!this.bossActive){
      const sky=this.hourInfo(),line=WATCHES[sky.phase]+' · '+sky.weather;
      this.toast(line,'#ffc980');this.announce(line);
    }
    this.autosaveElapsed += dt;
    if(this.autosaveElapsed>=30){this.autosaveElapsed=0;this.saveGame(false);}
    if(input.actionPressed('pause')){this.pauseIndex=0;this.mode='pause';audio.cue('select');return;}
    if(input.actionPressed('map')){this.openAtlas();return;}
    const arrival=REGION_TITLE_SECONDS-this.areaTitle;
    if(arrival>=.28&&arrival-dt<.28&&!this.bossActive&&!this.warnings.length&&!this.dangerCue()){
      audio.threshold(this.map.id);
    }
    this.maskWheel = input.isDown(...input.keys.wheel);
    this.handleMaskInput();
    if(this.reducedMotion)this.spray?.clear();
    else this.spray?.update(dt,this.sky?.wind||0);
    this.player.update(dt);
    this.updateCloth(dt);
    this.bossActive?.arena.update(dt);
    if(this.mode!=='playing')return;
    this.checkFooting();
    if(this.mode!=='playing')return;
    this.listenBell();
    for(const e of this.enemies){e.update(dt);if(this.mode!=='playing')return;}
    this.enemies=this.enemies.filter(e=>!e.remove);
    this.updateCompany(dt);
    this.updateProjectiles(dt);
    if(this.mode!=='playing')return;
    this.updatePuddles(dt);
    if(this.mode!=='playing')return;
    this.updateWarnings(dt);
    if(this.mode!=='playing')return;
    this.collectPickups();
    if(this.mode!=='playing')return;
    this.updateInteraction();
    if(input.actionPressed('interact') && this.lastInteract)this.interact(this.lastInteract);
    this.updateCamera(dt);
  }
  handleMaskInput() {
    for(let i=0;i<MASK_ORDER.length;i++)if(input.actionPressed('face'+i))this.switchMask(MASK_ORDER[i]);
    if(input.wheel!==0)this.cycleMask(input.wheel>0?1:-1);
    if(input.gpPressed.has(5))this.cycleMask(1);
    if(input.gpPressed.has(4))this.cycleMask(-1);
    if(input.actionPressed('mask-next'))this.cycleMask(1);
    if(input.actionPressed('mask-prev'))this.cycleMask(-1);
  }
  cycleMask(dir) {
    const available=MASK_ORDER.filter(m=>this.player.unlocked.includes(m));
    const i=available.indexOf(this.player.mask);
    this.switchMask(available[(i+dir+available.length)%available.length]);
  }
  switchMask(mask) {
    if(!this.player.unlocked.includes(mask)||mask===this.player.mask)return;
    if(this.player.maskLock>0){this.toast('Votre visage refuse de changer', '#e07b7b');audio.cue('error');return;}
    const tile=this.tileAtWorld(this.player.x,this.player.y);
    if(tile==='~'&&mask!=='crapaud'){this.toast('Impossible de retirer le masque sous ces eaux', '#7fcbd0');audio.cue('error');return;}
    if((tile==='V'||tile==='v')&&mask!=='phalene'){this.toast('La Phalène seule vous maintient au-dessus du vide', '#c8b8dc');audio.cue('error');return;}
    if(tile==='S'&&mask!=='spectre'){this.toast('Vous êtes encore pris dans la cloison d’âme', '#aa9bdf');audio.cue('error');return;}
    const previous=this.player.mask;
    this.player.mask=mask;
    if(this.collides(this.player,this.player.x,this.player.y)){
      this.player.mask=previous; this.toast('Franchissez complètement le seuil avant de changer de visage.'); return;
    }
    this.player.phase=0; this.player.block=0; this.player.dashTimer=0;
    this.player.beginTransformation(previous,.45);this.player.attackCD=.18;
    this.spawnBurst(this.player.x,this.player.y,MASKS[mask].accent,22,190);this.spawnRing(this.player.x,this.player.y,MASKS[mask].accent,64);
    audio.cue('mask');
  }
  forceMaskBreak() {
    const old=this.player.mask;
    this.player.mask='anonyme';this.player.maskLock=3.5;this.player.beginTransformation(old,.6);
    this.player.phase=0; this.player.dashTimer=0; this.checkFooting();
    this.spawnBurst(this.player.x,this.player.y,MASKS[old].accent,28,230);
    this.toast(`${MASKS[old].name} s’est fissuré`, '#ef9b9b');audio.cue('hurt');
  }
  updateDialogue(dt) {
    if(!this.dialogue){this.mode='playing';return;}
    this.dialogue.char=this.reducedMotion
      ? this.dialogue.lines[this.dialogue.index].length
      : Math.min(this.dialogue.lines[this.dialogue.index].length,this.dialogue.char+dt*52);
    if(input.actionPressed('interact')||input.actionPressed('attack')||input.pointer.clicked){
      this.advanceDialogue();
    }
    if(input.wasPressed('Escape'))this.closeDialogue();
  }
  advanceDialogue() {
    if(!this.dialogue)return;
    const line=this.dialogue.lines[this.dialogue.index];
    if(this.dialogue.char<line.length){this.dialogue.char=line.length;audio.cue('talk');return;}
    this.dialogue.index++;audio.cue('talk');
    if(this.dialogue.index>=this.dialogue.lines.length)this.closeDialogue();
    else this.dialogue.char=0;
  }
  closeDialogue() {
    if(!this.dialogue)return;
    const cb=this.dialogue.onComplete;this.dialogue=null;this.mode='playing';if(cb)cb();
  }
  startDialogue(speaker,lines,onComplete=null) {
    this.dialogue={speaker,lines:Array.isArray(lines)?lines:[lines],index:0,char:0,onComplete};this.mode='dialogue';
  }
  updateMaskUnlock() {
    if(input.actionPressed('power')||input.pointer.clicked&&pointInRect(input.pointer.x,input.pointer.y,TRY_GESTURE)){
      this.openGestures();return;
    }
    if(input.actionPressed('interact')||input.actionPressed('attack')||input.pointer.clicked){
      this.acceptMaskUnlock();
    }
  }
  acceptMaskUnlock() {
    const cb=this.maskUnlock?.onComplete;this.maskUnlock=null;this.mode='playing';if(cb)cb();
  }
  unlockMask(mask,onComplete=null) {
    if(!this.player.unlocked.includes(mask))this.player.unlocked.push(mask);
    if(this.state.cycle&&this.state.flags['inherited_'+mask])this.player.upgrades[mask]=true;
    const previous=this.player.mask;
    this.player.mask=mask;
    this.player.beginTransformation(previous,.45);this.player.stability=this.player.maxStability;
    this.state.flags[`mask_${mask}`]=true;
    this.maskUnlock={mask,onComplete};this.mode='maskUnlock';
    this.spawnBurst(this.player.x,this.player.y,MASKS[mask].accent,36,260);audio.cue('mask');this.saveGame(false);
  }
  companionBond(i){
    const c=COMPANIONS[i],f=this.state.flags,key='ally_'+i+'_';
    let rank=0;
    while(rank<3&&f[key+rank])rank++;
    const path=rank===3?c.paths.findIndex((_,n)=>f[key+'path'+n]):-1;
    const step=rank?c.steps[rank-1]:null;
    const next=step?step.hint+' · '+MASKS[step.mask].short:
      !rank?'Atelier · Invitez ce compagnon à voyager.':
      path<0?'Atelier · Retrouvez le fanion au sud-est du miroir.':c.paths[path].line;
    return {key,rank:rank+Number(path>=0),path,step,next,delay:c.delay-Math.max(0,rank-1)*.5};
  }
  activeCompanion(){
    const f=this.state.flags;
    return COMPANIONS.findIndex((_,i)=>f['ally_'+i+'_active']&&f['ally_'+i+'_0']);
  }
  companionInfo(){
    const i=this.companyIndex,c=COMPANIONS[i],bond=this.companionBond(i);
    const active=this.activeCompanion()===i;
    const available=bond.rank>0||this.map.id==='hub';
    const action=!available?'Recruter à l’Atelier':active?'Voyager seul':bond.rank?'Faire équipe':'Recruter';
    const detail=bond.path>=0?c.paths[bond.path].text:'Chaque indice rapproche les interventions de 0,5 s.';
    return {i,c,bond,active,available,action,detail};
  }
  openCompanions(){
    if(!this.map||!['playing','pause'].includes(this.mode))return;
    this.companyReturn=this.mode;
    this.companyIndex=Math.max(0,this.activeCompanion());
    this.companyNote='';this.mode='companions';this.maskWheel=false;
    audio.cue('select');
  }
  browseCompany(index){
    this.companyIndex=(index+COMPANIONS.length)%COMPANIONS.length;
    this.companyNote='';audio.cue('move');
  }
  companyButtons(){
    const {action,available}=this.companionInfo();
    return [
      {x:42,w:235,label:'Retour'},
      {x:299,w:422,label:'Conversation'},
      {x:743,w:495,label:action,disabled:!available}
    ].map(b=>({...b,y:610,h:84}));
  }
  companyAction(index){
    if(this.mode!=='companions')return;
    const {i,c,bond,available,active}=this.companionInfo();
    if(index===0){this.mode=this.companyReturn;audio.cue('select');return;}
    if(index===1){
      const lines=[c.intro,...c.steps.slice(0,Math.max(0,bond.rank-1)).map(s=>s.line),bond.next];
      this.startDialogue(c.name,lines,()=>{this.mode='companions';});
      return;
    }
    if(index!==2||!available){audio.cue('error');return;}
    const f=this.state.flags;
    COMPANIONS.forEach((_,n)=>delete f['ally_'+n+'_active']);
    if(!active){
      f[bond.key+'active']=true;
      f[bond.key+'0']=true;
    }
    this.refreshCompany();
    const saved=this.saveGame(false);
    this.companyNote=saved?(active?'Vous reprenez la route en solitaire.':c.name+' vous accompagne.'):'Écriture impossible. Réessayez depuis la pause.';
    this.announce(this.companyNote);audio.cue('select');
    if(!bond.rank){
      const lines=[c.intro,c.aid,this.companionBond(i).next];
      if(!saved)lines.push(this.companyNote);
      this.startDialogue(c.name,lines,()=>{this.mode='companions';});
    }
  }
  updateCompanions(){
    if(input.actionPressed('pause')||input.gpPressed.has(1))return this.companyAction(0);
    if(input.pointer.clicked){
      const {x,y}=input.pointer;
      const i=this.companyButtons().findIndex(r=>pointInRect(x,y,r));
      if(i>=0)return this.companyAction(i);
      if(y>=84&&y<=178&&x>=42&&x<1238)this.browseCompany(Math.floor((x-42)/299));
      return;
    }
    if(input.directionPressed('left','up')||input.gpPressed.has(12)||input.gpPressed.has(14))return this.browseCompany(this.companyIndex-1);
    if(input.directionPressed('right','down')||input.gpPressed.has(13)||input.gpPressed.has(15))return this.browseCompany(this.companyIndex+1);
    if(input.actionPressed('power'))return this.companyAction(1);
    if(input.actionPressed('attack')||input.actionPressed('interact'))this.companyAction(2);
  }
  refreshCompany(){
    const map=this.map,i=this.activeCompanion();
    this.follower=null;this.relay=null;
    this.lastInteract=null;this.interactPrompt='';
    map.entities=map.entities.filter(e=>!e.pledge);
    if(i<0)return;
    const {step,rank}=this.companionBond(i);
    const at=step?.region===map.id?step.at:rank===3&&map.id==='hub'?[23,19]:null;
    if(at)addEntity(map,'npc',...at,{id:'pledge_'+i,pledge:true,ally:i,name:step?.name||'Serment'});
  }
  interactPledge(e){
    const i=e.ally,c=COMPANIONS[i],p=this.player;
    if(this.mode!=='playing'||this.activeCompanion()!==i||!this.map.entities.includes(e)||dist(p,e)>=72)return;
    const {step,rank,key}=this.companionBond(i);
    if(step&&step.mask!==p.mask){
      this.startDialogue(c.name,[step.name+' · Portez le masque « '+MASKS[step.mask].name+' » et revenez au fanion.']);
      return;
    }
    const finish=path=>{
      this.mode='playing';
      if(!this.map.entities.includes(e)||this.activeCompanion()!==i||this.companionBond(i).rank!==rank)return;
      const lines=[];
      if(step){
        this.state.flags[key+rank]=true;lines.push(step.line);
      }else{
        this.state.flags[key+'path'+path]=true;
        p.shards+=2;lines.push(c.paths[path].line,c.paths[path].text+' Deux éclats reçus.');
      }
      this.refreshCompany();
      const bond=this.companionBond(i);
      lines.push('Affinité '+bond.rank+'/4 · '+(step?bond.next:c.skill+' renforcée.'));
      if(!this.saveGame(false))lines.push('Écriture impossible. Réessayez depuis la pause.');
      this.spawnRing(e.x,e.y,c.color,84);audio.cue('victory');this.startDialogue(c.name,lines);
    };
    if(step){finish();return;}
    if(rank!==3)return;
    this.startChoice(c.quest.toUpperCase(),c.question,[
      {title:'ATTENDRE',text:'Laisser la décision ouverte.'},...c.paths
    ],choice=>{if(choice)finish(choice-1);else this.mode='playing';});
    this.choice.cancelOnBack=true;
  }
  companyAid(i){
    const c=COMPANIONS[i],bond=this.companionBond(i),p=this.player;
    this.state.allyWait=bond.delay;
    this.spawnRing(p.x,p.y,c.color,59);
    this.floatText(p.x,p.y-68,c.skill,c.color);
    this.announce(c.name+' · '+c.skill);
    audio.cue('select');
    return bond.path;
  }
  companyGuard(damage){
    if(this.state.allyWait>0||this.activeCompanion()!==1)return damage;
    const path=this.companyAid(1);
    if(path===0)this.player.stability=Math.min(this.player.maxStability,this.player.stability+15);
    if(path===1)this.player.dashCD=0;
    return damage*.5;
  }
  companyGift(cost){
    if(cost<12||this.state.allyWait>0||this.activeCompanion()!==2)return;
    const p=this.player,path=this.companyAid(2);
    p.stability=Math.min(p.maxStability,p.stability+(path===1?24:12));
    if(path===0&&p.hp<p.maxHp)p.heal(.5);
  }
  updateCompany(dt){
    if(this.mode!=='playing')return;
    this.state.allyWait=Math.max(0,(this.state.allyWait||0)-dt);
    const i=this.activeCompanion();
    if(i<0)return;
    const p=this.player;
    // Le partenaire suit la trace réelle du porteur dans les couloirs et se replie aux téléportations.
    if(!this.follower||dist(p,this.follower)>200)this.follower={i,x:p.x,y:p.y,walk:0,trail:[]};
    const a=this.follower,end=a.trail.at(-1)||a;
    if(dist(p,end)>7)a.trail.push({x:p.x,y:p.y});
    if(a.trail.length>32)a.trail.splice(0,a.trail.length-32);
    let stride=dt*(dist(a,p)>95?520:300);
    while(stride>0&&a.trail.length&&(a.trail.length>7||dist(a,p)>60)){
      const target=a.trail[0],distance=dist(a,target),travel=Math.min(distance,stride);
      const q=distance?travel/distance:1;
      a.x=lerp(a.x,target.x,q);a.y=lerp(a.y,target.y,q);a.walk+=travel;
      if(distance<=stride)a.trail.shift();
      stride-=travel;
    }
    if(this.state.allyWait||p.phase>0)return;
    if(i===0){
      let target,range=240;
      for(const enemy of this.enemies){
        if(enemy.dead||enemy.invuln>0||enemy.formChange)continue;
        if(enemy.bossKind?this.bossActive!==enemy||!this.playerInsideBossArena():!enemy.alert)continue;
        const d=dist(enemy,p);
        if(d<=range){range=d;target=enemy;}
      }
      if(!target)return;
      const path=this.companyAid(i),angle=angleTo(a,target);
      this.projectile(p,a.x,a.y,Math.cos(angle)*570,Math.sin(angle)*570,6,1.25,.62,
        {color:COMPANIONS[i].color,slow:.8,pierce:path===0?1:0,stun:path===1?.7:0});
    }else if(i===3){
      const shot=this.projectiles.find(s=>!s.remove&&s.life>0&&s.owner==='enemy'&&!s.source?.dead&&
        (!s.source?.bossKind||this.playerInsideBossArena())&&dist(p,s)<80&&s.vx*(s.x-p.x)+s.vy*(s.y-p.y)<0);
      if(!shot)return;
      const path=this.companyAid(i);
      this.spawnLine(a.x,a.y,shot.x,shot.y,COMPANIONS[i].color,.18);
      if(path===0){
        shot.owner='player';shot.vx*=-1;shot.vy*=-1;shot.color=COMPANIONS[i].color;
      }else{
        shot.remove=true;
        if(path===1)p.powerCD=0;
      }
    }
  }
  hourInfo(id=this.map.id,offset=0){
    const t=this.state.worldTime+offset*150;
    const quarter=Math.floor(t/150),phase=quarter%4,day=Math.floor(t/600)+1;
    const region=REGIONS.indexOf(id),d=DISTRICTS[region];
    const sky=(phase+Math.floor(t/600)*3+this.state.cycle)%4;
    const weather=LOCAL_SKIES[region][sky];
    const delivered=!!this.state.flags['errand_'+id];
    const carrying=!delivered&&!!this.state.flags['letter_'+id];
    const ready=!delivered&&!carrying&&d[6]===phase;
    const task=delivered?'Tournée achevée · '+d[7]:
      carrying?'Remettre le pli à '+d[1]+' au sud.':ready?'Voir '+d[0]+' au nord pour le départ.':
      d[0]+' confie un pli au nord · '+WATCHES[d[6]];
    return {t,region,day,phase,weather,sky,ready,carrying,delivered,task};
  }
  scheduleTown(){
    const m=this.map,r=REGIONS.indexOf(m.id),d=DISTRICTS[r];
    for(let i=0;i<2;i++){
      const tx=d[2+i*2],ty=d[3+i*2];
      addEntity(m,'npc',tx,ty,{id:'artisan_'+r+'_'+i,name:d[i],local:true,frame:r*2+i,role:i});
    }
    this.locals=m.entities.filter(e=>e.local);
    this.walkTown(true);
  }
  walkTown(snap=false){
    const info=this.hourInfo(),clock=info.t;
    for(const e of this.locals){
      const offset=([0,1,1,0][(info.phase+e.role)%4]-.5)*36;
      const drift=this.reducedMotion?0:Math.sin(clock*.39+e.frame)*6;
      let x=(e.tx+.5)*TILE+offset+drift;
      const y=(e.ty+.5)*TILE+(this.reducedMotion?0:Math.cos(clock*.26+e.frame)*7);
      // Les promeneurs restent sur leur dalle si la bordure traverse un obstacle.
      if(this.collides({r:16},x,y)||this.tileAtWorld(x,y)==='!')x=(e.tx+.5)*TILE;
      if(!snap&&dist(e,this.player)<94)continue;
      e.facing=x>=e.x?1:-1;
      const k=snap||this.reducedMotion?1:.06;
      e.x=lerp(e.x,x,k);e.y=lerp(e.y,y,k);
    }
  }
  bellLedger(id=this.map.id){
    let seals=0,notes=0;
    for(let i=0;i<3;i++)if(this.state.destroyed['bell_'+id+'_'+i])seals++;
    for(let i=0;i<4;i++)if(seals&&this.state.flags['sky_'+id+'_'+i])notes++;
    return {seals,notes};
  }
  bellSummary(){
    const {seals,notes}=this.bellLedger();
    let opened=0,heard=0;
    for(const id of REGIONS){
      const region=this.bellLedger(id);
      opened+=region.seals;heard+=region.notes;
    }
    return 'Ici '+seals+'/3 coques · '+notes+'/4 airs   /   Monde '+opened+'/21 · '+heard+'/28 · '+this.completion(opened+heard,49);
  }
  strikeBell(x,y,r,shot=null){
    if(!this.bells||this.mode!=='playing'||this.bossActive)return;
    for(const bell of this.bells){
      if(this.state.destroyed[bell.key]||distXY(x,y,bell.x,bell.y)>r+15)continue;
      // La mêlée et les ondes ne traversent ni un mur ni une porte verrouillée.
      // Le moteur a déjà vérifié la trajectoire de chaque projectile.
      if(!shot){
        const p=this.player,steps=Math.ceil(dist(bell,p)/12);
        let blocked=false;
        for(let i=1;i<steps;i++){
          const tile=this.tileAtWorld(lerp(p.x,bell.x,i/steps),lerp(p.y,bell.y,i/steps));
          if(this.tileSolid(tile,p)){blocked=true;break;}
        }
        if(blocked)continue;
      }
      this.state.destroyed[bell.key]=true;
      bell.split=this.state.playtime;
      const n=this.bellLedger().seals;
      if(n===3)this.player.shards++;
      const saved=this.saveGame(false);
      const note='Coques '+n+'/3 · '+(n===3?' +1 éclat':'Touchez la clochette')+(saved?'':' · Sauvegarde impossible');
      this.toast(note,'#f9d59b');this.announce(note);
      audio.worldFX?.('break',bell.x,bell.y,this.player);
      if(!this.reducedMotion)this.spawnBurst(bell.x,bell.y-12,'#ffecbc',9,115);
    }
  }
  listenBell(){
    if(!this.bells||this.bossActive||this.mode!=='playing'||this.player.hp<=0)return;
    const p=this.player;
    for(const bell of this.bells){
      if(!this.state.destroyed[bell.key]||dist(p,bell)>33)continue;
      const {region,sky,weather}=this.hourInfo(),key='sky_'+this.map.id+'_'+sky;
      if(this.state.flags[key])return;
      this.state.flags[key]=true;
      const n=this.bellLedger().notes;
      if(n===4)p.shards++;
      const rainfall=['Bruine','Averse','Pluie fine','Pluie chaude','Rosée'].includes(weather);
      const wind=/[Vv]ent|Suie|Cendre|Pétales/.test(weather);
      const warmth=['Chaleur','Braises','Soleil','Éclaircie'].includes(weather);
      let reply;
      if(rainfall){
        p.poison=0;p.hp=Math.min(p.maxHp,p.hp+1);reply='Soin et purification';
      }else if(wind){
        p.dashCD=0;p.powerCD=0;reply='Esquive et don prêts';
      }else if(warmth){
        p.block=Math.max(p.block,2);reply='Égide · 2 s';
      }else{
        p.stability=Math.min(p.maxStability,p.stability+30);reply='Stabilité restaurée';
      }
      const saved=this.saveGame(false);
      const note='Airs '+n+'/4 · '+SKY_NAMES[region][sky]+(n===4?' · +1 éclat':'')+(saved?'':' · Sauvegarde impossible');
      this.toast(note,'#ffdf97');this.announce(note+'. '+reply);
      this.floatText(bell.x,bell.y-48,reply,'#c6ffe7');
      if(!this.reducedMotion)this.spawnRing(bell.x,bell.y,'#9bffcf',68);
      audio.bellTone(region,sky,bell.x,bell.y,p);
      if(rainfall||wind)audio.worldFX(rainfall?'rain':'wind',bell.x,bell.y,p);
      return;
    }
  }
  localWeather(e,info){
    const {seals,notes}=this.bellLedger(),name=SKY_NAMES[info.region][info.sky];
    const hint=!seals?'Frappez les trois coques blanches, puis touchez une clochette.':
      !this.state.flags['sky_'+this.map.id+'_'+info.sky]?'Touchez une clochette ouverte pour capter un nouvel air.':
      notes<4?'Revenez sous un autre ciel. Dans les Heures, surveillez la prévision.':
      seals<3?'Il reste de la porcelaine à fendre.':'Ici, tous les airs sont libres.';
    const line=notes?SKY_LINES[info.region][e.role]:'Le ciel a son air à lui, le « '+name+' ».';
    return info.weather+' · '+line+' '+hint+'  ('+seals+'/3 · '+notes+'/4)';
  }
  mailCount(){return REGIONS.filter(id=>this.state.flags['errand_'+id]).length;}
  meetLocal(e){
    if(this.mode!=='playing'||!this.locals.includes(e)||dist(e,this.player)>=72)return;
    const id=this.map.id,info=this.hourInfo(),d=DISTRICTS[info.region];
    const line=d[10+e.role][info.phase],flags=this.state.flags;
    if(info.ready&&!e.role){
      flags['letter_'+id]=true;
      const saved=this.saveGame(false);
      this.startDialogue(e.name,[d[8],d[7]+' · Remettez le pli à '+d[1]+' au sud. Le pli reste valable à toute heure.'+
        (saved?'':' Sauvegarde impossible. Réessayez en pause.')]);
    }else if(info.carrying&&e.role){
      delete flags['letter_'+id];flags['errand_'+id]=true;
      this.player.shards+=2;
      const total=this.mailCount();
      if(total===7)this.player.stability=this.player.maxStability=Math.min(400,this.player.maxStability+10);
      const saved=this.saveGame(false);
      const reward=total===7?'Les sept plis · Le balancier d’or vous suit. Stabilité maximale +10.':'Tournées · '+total+' / 7';
      this.startDialogue(e.name,[d[9],reward+' Vous recevez deux éclats.'+(saved?'':' Sauvegarde impossible. Réessayez en pause.')]);
      this.spawnRing(e.x,e.y,'#ffde91',86);audio.cue('pickup');
    }else{
      const changed=this.state.flags['dawn_'+id]?' La maison de relève veille sur nous.':'';
      this.startDialogue(e.name,[line,info.delivered?d[9]:info.task+' Consultez les Heures en pause.'+changed,this.localWeather(e,info)]);
    }
  }
  // Le carnet ne lit que les timbres réellement acquis sur cette sauvegarde.
  openChimes(){
    if(this.mode!=='hours')return;
    this.songPage=REGIONS.indexOf(this.map.id);
    this.songIndex=this.hourInfo().sky;
    this.songNote='';
  }
  heard(id,sky){
    return this.bellLedger(id).seals>0&&!!this.state.flags['sky_'+id+'_'+sky];
  }
  songButtons(){
    const id=REGIONS[this.songPage];
    const rows=LOCAL_SKIES[this.songPage].map((weather,index)=>({
      label:weather+'   ·   '+(this.heard(id,index)?SKY_NAMES[this.songPage][index]:'À recueillir'),
      x:600,y:179+index*85,w:606,h:78
    }));
    return [...rows,{x:52,y:578,w:246,h:82,label:'‹   Région'},
      {x:306,y:578,w:246,h:82,label:'Région   ›'},{x:600,y:578,w:606,h:82,label:'Retour aux Heures'}];
  }
  playBell(i){
    if(this.mode!=='hours'||this.songPage==null||!Number.isInteger(i)||i<0||i>6)return;
    if(i===6){
      this.songPage=null;audio.stopEffects();return;
    }
    if(i>=4){
      this.songPage=(this.songPage+(i===4?6:1))%7;
      this.songNote='';audio.stopEffects();return;
    }
    this.songIndex=i;
    const id=REGIONS[this.songPage];
    const note=!this.heard(id,i)?'Approchez une clochette ouverte par ce temps.':
      audio.muted?'Son coupé. Rétablissez le son dans le jeu.':
      audio.bellTone(this.songPage,i)?'Écoute · '+SKY_NAMES[this.songPage][i]:'Son indisponible. Réessayez.';
    this.songNote=note;this.announce(note);
  }
  updateChimes(){
    if(input.actionPressed('pause')||input.gpPressed.has(1)||input.actionPressed('power'))return this.playBell(6);
    if(input.pointer.clicked){
      const i=this.songButtons().findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(i>=0)this.playBell(i);
      return;
    }
    if(input.directionPressed('left')||input.gpPressed.has(14))return this.playBell(4);
    if(input.directionPressed('right')||input.gpPressed.has(15))return this.playBell(5);
    const step=Number(input.directionPressed('down')||input.gpPressed.has(13))-Number(input.directionPressed('up')||input.gpPressed.has(12));
    if(step){this.songIndex=(this.songIndex+step+4)%4;this.songNote='';}
    if(input.actionPressed('attack')||input.actionPressed('interact'))this.playBell(this.songIndex);
  }
  renderChimes(){
    const i=this.songPage,r=this.atlasRegions()[i],ledger=this.bellLedger(r.id);
    const ink='#ffecc7',gold='#e4b66d',aqua='#a9f1dc';
    ctx.save();ctx.fillStyle='#0c0914';ctx.fillRect(0,0,W,H);
    paint('world',i,0,0,W,H);
    const shade=ctx.createLinearGradient(0,0,0,H);
    shade.addColorStop(0,'#100d1cda');shade.addColorStop(.51,'#0e061342');shade.addColorStop(1,'#0a0811fb');
    ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
    this.panel(569,43,670,635,.92);
    ctx.textAlign='left';ctx.fillStyle=gold;ctx.font='bold 22px Georgia';ctx.letterSpacing='3px';
    ctx.fillText('LES CARILLONS DU CIEL',56,70,488);ctx.letterSpacing='0px';
    ctx.fillStyle=ink;ctx.font='bold 34px Georgia';ctx.fillText(r.title,55,121,480);
    ctx.save();ctx.translate(288,310);
    this.glow(0,0,202,gold,.4);
    ctx.fillStyle='#130d22db';ctx.beginPath();ctx.arc(0,0,145,0,TAU);ctx.fill();
    for(let k=0;k<4;k++){
      ctx.strokeStyle=this.heard(r.id,k)?aqua:'#a4825f';ctx.lineWidth=k===this.songIndex?6:2;
      ctx.beginPath();ctx.arc(0,0,139,-Math.PI/2+k*Math.PI/2+.065,k*Math.PI/2-.065);ctx.stroke();
    }
    ctx.strokeStyle=gold;ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,127,0,TAU);ctx.stroke();
    paint('ornaments',i*2,-108,-108,216,216);
    ctx.restore();
    ctx.fillStyle=ink;ctx.font='bold 25px Georgia';ctx.textAlign='center';
    ctx.fillText(ledger.seals+'/3 coques    ·    '+ledger.notes+'/4 airs    ·    '+this.completion(ledger.seals+ledger.notes,7),299,521,493);
    ctx.textAlign='left';ctx.fillStyle=gold;ctx.font='bold 22px Georgia';ctx.fillText('RÉGION   '+(i+1)+' / 7',604,86);
    ctx.fillStyle=ink;ctx.font='23px Georgia';
    ctx.fillText(input.touchCapable?'Touchez un air recueilli pour l’entendre.':'← →   Région       ↑ ↓   Air       '+input.label('attack')+'   Écouter',604,134,606);
    ctx.fillStyle=aqua;ctx.fillText(this.songNote||'Chaque ciel donne un timbre à la cloche.',602,550,606);
    this.songButtons().forEach((b,k)=>{
      const selected=this.songIndex===k,known=k<4&&this.heard(r.id,k);
      ctx.fillStyle=selected?'#53373b':'#1a1424';ctx.fillRect(b.x,b.y,b.w,b.h);
      ctx.strokeStyle=selected?gold:'#876747';ctx.lineWidth=selected?2:1;
      ctx.strokeRect(b.x,b.y,b.w,b.h);
      ctx.fillStyle=known?aqua:ink;ctx.textAlign='center';ctx.font='bold '+(input.largeText?28:24)+'px Georgia';
      ctx.fillText(b.label,b.x+b.w/2,b.y+b.h/2+8,b.w-30);
    });
    ctx.restore();
  }
  openHours(){
    if(this.mode!=='pause')return;
    this.mode='hours';this.hourIndex=1;this.hourNote='';this.songPage=null;
  }
  canWait(){
    return !(this.bossActive||this.warnings.length||this.projectiles.some(s=>!s.remove)||
      this.enemies.some(e=>!e.dead&&(dist(this.player,e)<275||e.windup))||
      this.player.stun>0||this.player.poison>0||this.player.dashTimer>0||this.player.phase>0||
      this.tileAtWorld(this.player.x,this.player.y)==='!'||
      this.puddles.some(p=>p.owner!=='player'&&p.life>0&&dist(this.player,p)<this.player.r+p.r)||
      this.collides({r:this.player.r},this.player.x,this.player.y));
  }
  hourButtons(){
    const opts=[1,2,3,4].map(n=>this.hourInfo(this.map.id,n));
    return [{x:47,w:218,label:'‹   Pause'},...opts.map((f,i)=>({
      x:287+i*239,w:225,label:WATCHES[f.phase]+' · J'+f.day
    }))].map(b=>({...b,y:605,h:79}));
  }
  hourAction(i){
    if(this.mode!=='hours'||this.songPage!=null||!Number.isInteger(i)||i<0||i>4)return;
    if(!i){this.mode='pause';return;}
    if(!this.canWait()){
      this.hourNote='Attendez sur la terre ferme, loin des ennemis et des tirs.';this.announce(this.hourNote);return;
    }
    this.state.worldTime=(Math.floor(this.state.worldTime/150)+i)*150;
    this.walkTown(true);
    const sky=this.hourInfo();
    const saved=this.saveGame(false);
    this.hourIndex=1;
    this.hourNote=saved?WATCHES[sky.phase]+' · Jour '+sky.day+' · '+sky.weather+' · Heure enregistrée.':'Heure modifiée. Sauvegarde impossible.';
    this.announce(this.hourNote);audio.cue('save');
  }
  updateHours(){
    if(this.songPage!=null)return this.updateChimes();
    if(input.actionPressed('power')||input.pointer.clicked&&pointInRect(input.pointer.x,input.pointer.y,CHIME_BUTTON))return this.openChimes();
    if(input.actionPressed('pause')||input.gpPressed.has(1))return this.hourAction(0);
    if(input.pointer.clicked){
      const n=this.hourButtons().findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(n>=0)this.hourAction(n);
      return;
    }
    const step=Number(input.directionPressed('right','down')||input.gpPressed.has(15)||input.gpPressed.has(13))-
      Number(input.directionPressed('left','up')||input.gpPressed.has(14)||input.gpPressed.has(12));
    if(step){this.hourIndex=(this.hourIndex+step+5)%5;audio.cue('select');}
    if(input.actionPressed('interact')||input.actionPressed('attack'))this.hourAction(this.hourIndex);
  }
  cityLedger(){
    const flags=this.state.flags;
    return [
      ['Tournées',this.mailCount(),7],
      ['Maîtrises',this.player.unlocked.reduce((n,m)=>n+talentBudget(flags,m)-1,0),24],
      ['Serments',COMPANIONS.filter((_,i)=>this.companionBond(i).rank===4).length,4],
      ['Couronnes',REGIONS.filter(id=>flags['laurel_'+id]).length,6]
    ];
  }
  hourSummary(){
    const current=this.hourInfo(),next=this.hourIndex?this.hourInfo(this.map.id,this.hourIndex):null;
    return ['Jour '+current.day+' · '+WATCHES[current.phase]+' · '+current.weather,current.task,
      next?'Attendre · '+WATCHES[next.phase]+' · '+next.weather+'. '+next.task:'Retour à la pause',
      'Carillons du ciel. '+this.bellSummary(),...this.cityLedger().map(([name,n,total])=>name+' '+n+' sur '+total+', '+this.completion(n,total)),this.hourNote].join('. ');
  }
  renderHours(){
    if(this.songPage!=null)return this.renderChimes();
    const current=this.hourInfo(),large=input.largeText||input.touchCapable;
    const next=this.hourIndex?this.hourInfo(this.map.id,this.hourIndex):current;
    const ink='#fff2d6',gold='#ffd995';
    ctx.save();ctx.fillStyle='#0a0912';ctx.fillRect(0,0,W,H);
    paint('hours',current.phase,0,-94,1280,720);
    const g=ctx.createLinearGradient(0,0,0,572);
    g.addColorStop(0,'#090719a6');g.addColorStop(.31,'#100d2200');g.addColorStop(.68,'#0b0917de');g.addColorStop(.9,'#0a0912');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,624);
    ctx.textAlign='left';ctx.shadowColor='#080514';ctx.shadowBlur=6;
    ctx.fillStyle=gold;ctx.font='bold 24px Georgia';ctx.letterSpacing='3px';
    ctx.fillText('LES HEURES DE VELMORA',54,56);ctx.letterSpacing='0px';
    ctx.textAlign='right';ctx.fillStyle=ink;ctx.font='bold 26px Georgia';ctx.fillText(this.map.title,1226,56,618);
    ctx.fillStyle='#160f20d6';ctx.fillRect(44,95,744,71);
    ctx.textAlign='left';ctx.fillStyle=gold;ctx.font='bold 20px Georgia';
    ctx.fillText('Carillons du ciel   ·   '+this.bellSummary(),56,121,720);
    ctx.fillStyle=ink;ctx.font='20px Georgia';
    const {seals,notes}=this.bellLedger();
    const hint=!seals?'Frappez une coque de porcelaine, puis touchez la clochette.':
      !this.state.flags['sky_'+this.map.id+'_'+current.sky]?'Touchez une clochette ouverte pour entendre cet air.':
      notes<4?'Un autre temps fera chanter la même clochette.':
      seals<3?'Tous les airs sont libres. Retrouvez les coques restantes.':'Les trois clochettes de cette région chantent ensemble.';
    ctx.fillText(hint,56,150,720);
    const btn=CHIME_BUTTON;
    this.panel(btn.x,btn.y,btn.w,btn.h,.88);
    ctx.fillStyle=gold;ctx.font='bold 24px Georgia';
    ctx.fillText('Écouter les carillons'+(input.touchCapable?'   ›':'    '+input.label('power')+' / X'),btn.x+16,btn.y+42,btn.w-32);
    this.drawAutomaton(986,307,2.1,this.reducedMotion?0:this.time,0);
    ctx.textAlign='left';ctx.font='bold 57px Georgia';ctx.fillStyle=ink;
    ctx.fillText(WATCHES[current.phase],54,297,600);
    ctx.font='bold 28px Georgia';ctx.fillStyle=gold;
    ctx.fillText('Jour '+current.day+'   ·   '+WATCH_HOURS[current.phase]+'   ·   '+current.weather,56,342,760);
    ctx.fillStyle=ink;ctx.font=large?'30px Georgia':'26px Georgia';ctx.fillText(current.task,56,390,1172);
    this.filament(46,415,1184);
    this.cityLedger().forEach(([name,n,total],i)=>{
      const x=58+i*297;
      ctx.fillStyle=n===total?'#a4edd1':'#efd4ab';ctx.font='bold 24px Georgia';
      ctx.fillText(name+'  '+n+'/'+total+'  ·  '+this.completion(n,total),x,462,263);
      ctx.fillStyle='#382f40';ctx.fillRect(x,479,264,5);
      ctx.fillStyle='#e6b46d';ctx.fillRect(x,479,264*n/total,5);
    });
    const ok=this.canWait();
    ctx.fillStyle='#c9d6f1';ctx.font=large?'26px Georgia':'23px Georgia';
    ctx.fillText(this.hourNote||'L’horloge avance en exploration. Choisissez une heure pour attendre en lieu sûr.',56,532,1164);
    ctx.fillStyle=ok?ink:'#ffb994';
    ctx.fillText(!ok?'Attente impossible ici. Éloignez-vous du combat et rejoignez un sol stable.':
      this.hourIndex?'Prévision · '+next.weather+'   /   '+next.task:'Revenir à la pause',56,574,1164);
    this.hourButtons().forEach((b,i)=>{
      const active=i===this.hourIndex;
      ctx.fillStyle=active?'#58372e':'#191523';ctx.fillRect(b.x,b.y,b.w,b.h);
      ctx.strokeStyle=active?'#ffd391':'#8c7458';ctx.lineWidth=active?2:1;ctx.strokeRect(b.x,b.y,b.w,b.h);
      ctx.fillStyle=i&&!ok?'#bfb3b6':active?'#fff5cf':'#f3ddbb';ctx.font='bold 25px Georgia';ctx.textAlign='center';
      ctx.fillText(b.label,b.x+b.w/2,654,b.w-18);
    });
    ctx.restore();
  }
  practiceProgress(){
    const done=GESTURES.filter(g=>this.state.flags['practice_'+g.mask]).length;
    return {done,total:GESTURES.length};
  }
  practiceScore(){
    const {done,total}=this.practiceProgress();
    return done+'/'+total+'   ·   '+this.completion(done,total);
  }
  gestureAvailable(i){
    // Le premier reflet prête le Garde dès le réveil, sans le donner à la campagne.
    return i===0||!!GESTURES[i]&&this.player.unlocked.includes(GESTURES[i].mask);
  }
  gestureInfo(i){
    const g=GESTURES[i];
    if(this.gestureAvailable(i))return g.tip;
    if(g.mask==='corneille')return 'Battez le Maréchal dans la Cité des Cloches.';
    return 'Trouvez ce visage '+['','','dans la Forêt Renversée.','dans les Marais.','à la Forge des Géants.','dans les Archives.'][g.region];
  }
  openGestures(){
    if(this.mode!=='pause'&&this.mode!=='maskUnlock')return;
    this.gestureOrigin=this.mode;
    if(this.mode==='maskUnlock'){
      const i=GESTURES.findIndex(s=>s.mask===this.maskUnlock.mask);
      if(i>=0){this.startPractice(i);return;}
    }
    this.gestureIndex=Math.max(0,GESTURES.findIndex((g,i)=>this.gestureAvailable(i)&&!this.state.flags['practice_'+g.mask]));
    this.showGestures();
  }
  showGestures(){
    this.practice=null;this.mode='gestures';
  }
  leaveGestures(){
    this.practice=null;
    this.mode=this.gestureOrigin;
    if(this.mode==='maskUnlock')this.acceptMaskUnlock();
    else if(this.map.id==='hub'&&!this.state.flags.boss_city){
      const notice='Portail de la Cité en haut à gauche.';
      this.announce(notice);this.toast(notice,'#ffe6b7');
    }
  }
  gestureRow(i){return {x:62,y:127+i*74,w:553,h:69};}
  gestureBack(){return {x:65,y:650,w:545,h:64};}
  gestureStart(){return {x:685,y:628,w:530,h:76};}
  updateGestures(){
    if(input.actionPressed('pause')||input.gpPressed.has(1)){this.leaveGestures();return;}
    const go=input.directionPressed('up','left')||input.gpPressed.has(12)||input.gpPressed.has(14)?-1:
      input.directionPressed('down','right')||input.gpPressed.has(13)||input.gpPressed.has(15)?1:0;
    if(go){
      this.gestureIndex=(this.gestureIndex+go+GESTURES.length)%GESTURES.length;
      audio.cue('select');
    }
    if(input.pointer.clicked){
      const hit=r=>pointInRect(input.pointer.x,input.pointer.y,r);
      if(hit(this.gestureBack())){this.leaveGestures();return;}
      const selected=GESTURES.findIndex((_,i)=>hit(this.gestureRow(i)));
      if(selected>=0){this.gestureIndex=selected;audio.cue('select');return;}
      if(hit(this.gestureStart()))this.startPractice(this.gestureIndex);
    }else if(input.actionPressed('interact')||input.actionPressed('attack'))this.startPractice(this.gestureIndex);
  }
  startPractice(i){
    if(!['gestures','practice','maskUnlock'].includes(this.mode)||!this.gestureAvailable(i)){audio.cue('error');return;}
    const step=GESTURES[i],state=freshState(),palace=MAP_BUILDERS.palace(state);
    // Utiliser les vraies dalles du Palais et les mêmes règles que dans la nef.
    const map=makeMap('palace',step.name,'Les sept gestes',24,14);
    map.spawn=pos(7,6);
    frameTiles(map,3,4,18,5);
    for(let y=5;y<=7;y++)for(let x=0;x<step.width;x++)setTile(map,10+x,y,palace.tiles[y+7][step.x+x]);
    state.player.unlocked.push(step.mask);
    state.flags[trialKey(step.mask,0)]=true;
    state.flags.visited_palace=true;
    state.worldTime=150;
    // Ce double n’installe aucun gestionnaire, n’a pas de cycle et ne sauvegarde jamais.
    // Une interruption de page ne peut ainsi écrire que l’état réel de la campagne.
    const room=Object.assign(Object.create(Game.prototype),{
      map,state,mode:'playing',time:0,areaTitle:0,autosaveElapsed:0,shake:0,flash:0,zoom:4/3,
      safeGround:{...map.spawn},camera:{x:0,y:0},reducedMotion:this.reducedMotion,lighting:this.lighting,
      spray:window.VeilRender?new window.VeilRender.Spray():null,
      locals:[],enemies:[],projectiles:[],puddles:[],particles:[],rings:[],warnings:[],lines:[],floaters:[],toasts:[],
      saveGame:()=>false,renderHUD:()=>{}
    });
    room.player=new Player(room,state.player);
    room.player.setPosition(map.spawn);
    room.sky=room.climate();
    this.practice={step,room,done:false,goal:(11.5+step.width)*TILE};
    this.gestureIndex=i;this.mode='practice';
    this.practice.hint=this.practiceHint();
    audio.cue('select');
  }
  practiceNext(){
    if(this.gestureOrigin==='maskUnlock')return 'Revêtir ce masque';
    return this.gestureAvailable(this.gestureIndex+1)?'Geste suivant':'Retour à la pause';
  }
  advancePractice(){
    if(this.gestureOrigin==='pause'&&this.gestureAvailable(this.gestureIndex+1))this.startPractice(this.gestureIndex+1);
    else this.leaveGestures();
  }
  practiceHint(){
    const {step,room}=this.practice,p=room.player;
    if(p.maskLock>0)return 'Le masque se répare. Réessayez dans un instant.';
    if(p.mask!==step.mask){
      const key=input.touchCapable?'VISAGE ▶':input.gp?'RB':'Touche '+input.label('face'+(this.gestureIndex+1));
      return key+'   ·   Portez le masque « '+MASKS[step.mask].name+' ».';
    }
    const power=input.touchCapable?'DON':input.gp?'X':input.label('power');
    const move='Allez à droite jusqu’au losange.';
    const ready=p.x>=10*TILE-57;
    if(p.x>=(10+step.width)*TILE+p.r)return move;
    if(p.stability<p.powerCost())return 'Attendez que la stabilité remonte ou recommencez.';
    if(step.mask==='corneille')return 'Maintenez la droite. Contre la herse, appuyez sur '+power+'.';
    if(step.mask==='spectre'&&p.phase>0)return 'Phase active. Traversez vite vers la droite.';
    if(['colosse','horloger','spectre'].includes(step.mask)){
      const tile=room.tileAt(10,Math.floor(p.y/TILE));
      if(tile==='.'||tile==='r')return move;
      if(!ready)return 'Avancez à droite jusqu’à l’obstacle.';
      if(p.powerCD>0)return 'Laissez le don se recharger au bord du passage.';
      return power+'   ·   '+MASKS[step.mask].power+', puis traversez à droite.';
    }
    return move;
  }
  updatePractice(dt){
    const t=this.practice,{room,step}=t;
    if(input.actionPressed('pause')||input.actionPressed('map')){this.showGestures();return;}
    if(input.actionPressed('interact')||t.done&&input.pointer.clicked&&pointInRect(input.pointer.x,input.pointer.y,PRACTICE_NEXT)){
      if(t.done)this.advancePractice();
      else this.startPractice(this.gestureIndex);
      return;
    }
    if(t.done&&(input.actionPressed('attack')||input.pointer.clicked&&pointInRect(input.pointer.x,input.pointer.y,PRACTICE_REPLAY))){
      this.startPractice(this.gestureIndex);return;
    }
    room.time+=dt;
    room.updateVisualFX(dt);
    if(t.done){
      room.spray?.update(dt);
      return;
    }
    room.updatePlaying(dt);
    t.hint=this.practiceHint();
    const p=room.player;
    if(p.x<t.goal||p.dashTimer>0)return;
    t.done=true;
    p.running=false;p.strikeTime=0;p.powerCD=p.dashCD=p.attackCD=0;
    room.shake=0;
    const key='practice_'+step.mask;
    this.state.flags[key]=true;
    t.hint='Gestes réussis   ·   '+this.practiceScore();
    if(!this.cycleSlots[this.state.cycle]?.flags[key]&&!this.saveGame(false))t.hint='Réussi · Suivi temporaire, sauvegarde impossible.';
    room.spawnRing(p.x,p.y,'#ffe5a0',80);audio.cue('victory');
  }
  updatePause() {
    if(input.directionPressed('right')||input.gpPressed.has(15)||input.pointer.clicked&&pointInRect(input.pointer.x,input.pointer.y,GESTURES_BUTTON)){
      this.openGestures();return;
    }
    if(input.actionPressed('map')||(input.pointer.clicked&&pointInRect(input.pointer.x,input.pointer.y,HOUR_BUTTON))){this.openHours();return;}
    if(input.actionPressed('power')||(input.pointer.clicked&&pointInRect(input.pointer.x,input.pointer.y,COMPANY_BUTTON))){this.openCompanions();return;}
    const opts=this.pauseOptions();
    if(input.pointer.moved){
      const hovered=this.pauseRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hovered>=0)this.pauseIndex=hovered;
    }
    if(input.directionPressed('up')||input.gpPressed.has(12)){this.pauseIndex=(this.pauseIndex-1+opts.length)%opts.length;audio.cue('select');}
    if(input.directionPressed('down')||input.gpPressed.has(13)){this.pauseIndex=(this.pauseIndex+1)%opts.length;audio.cue('select');}
    if(input.actionPressed('pause')){this.mode='playing';return;}
    if(input.pointer.clicked){
      const hit=this.pauseRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hit>=0){this.pauseIndex=hit;this.activatePauseOption(opts[hit]);return;}
    }
    if(input.actionPressed('interact')||input.actionPressed('attack'))this.activatePauseOption(opts[this.pauseIndex]);
  }
  pauseOptions(){return ['REPRENDRE','SAUVEGARDER','SOUVENIRS','COMMANDES','ÉQUIPEMENT','RECOMMENCER LA ZONE','QUITTER AU TITRE'];}
  activatePauseOption(option){
    if(option==='REPRENDRE')this.mode='playing';
    else if(option==='SAUVEGARDER')this.saveGame(true);
    else if(option==='SOUVENIRS'){this.journalIndex=0;this.beastIndex=null;this.mode='journal';}
    else if(option==='COMMANDES'){this.returnMode='pause';this.mode='controls';}
    else if(option==='ÉQUIPEMENT')this.openLoom();
    else if(option==='RECOMMENCER LA ZONE')this.restartArea();
    else if(option==='QUITTER AU TITRE'){
      if(this.saveGame(false)){this.titleIndex=0;this.mode='title';this.map=null;this.hasSave=this.readSave(false)!==null;}
    }
  }
  setupEar(get){
    const status=get('ear-status'),report=get('ear-best'),choices=get('ear-list');
    const stage=get('ear-space'),feedback=get('ear-review');
    for(const [side,label] of Object.entries({left:'À gauche',right:'À droite',near:'Tout près',far:'Au loin',wall:'Derrière le mur'})){
      const sample=document.createElement('button');
      sample.type='button';sample.dataset.space=side;sample.textContent=label;
      sample.addEventListener('click',async()=>{
        if(trial)return;
        const token=++pending;
        this.voice.stop();audio.ensure();
        if(audio.resuming)await audio.resuming;
        if(token!==pending||this.mode!=='controls'||this.controlPage!=='ear')return;
        const note=audio.muted?'Son coupé.':audio.previewSpace(side)?
          label+(audio.mono?' · Sortie mono.':' · Sortie stéréo.'):'Son indisponible.';
        get('space-note').textContent=note;
      });
      get('space-list').append(sample);
    }
    const quiet=get('ear-quiet'),battle=get('ear-battle'),again=get('ear-replay'),leave=get('ear-leave');
    const key='veilbound_ear_v1',best=[null,null];
    try{
      const data=JSON.parse(localStorage.getItem(key));
      for(let i=0;i<2;i++)if(Number.isInteger(data?.[i])&&data[i]>=0&&data[i]<=8)best[i]=data[i];
    }catch{}
    const result=n=>n===null?'à essayer':n+'/8 · '+String(n*12.5).replace('.',',')+' %';
    const scores=()=>{report.textContent='Meilleurs scores · Calme '+result(best[0])+'   /   Combat '+result(best[1]);};
    scores();
    let trial=null,pending=0;
    const buttons=MASK_ORDER.map(id=>{
      const b=document.createElement('button');
      b.type='button';b.dataset.timbre=id;
      b.textContent=MASKS[id].name+' · '+MASKS[id].power;
      b.addEventListener('click',()=>choose(id));
      choices.append(b);
      return b;
    });
    const display=()=>{
      quiet.hidden=battle.hidden=stage.hidden=!!trial;
      if(trial)feedback.hidden=true;
      again.hidden=leave.hidden=!trial;
      again.textContent=trial?.answered?'Son suivant':'Réécouter';
      for(const button of buttons)button.disabled=!!trial&&(!trial.played||trial.answered);
    };
    const reset=(message='Écoute libre · Choisissez un don.')=>{
      pending++;trial=null;audio.stopEffects();display();status.textContent=message;
    };
    this.stopEar=()=>reset();
    const play=async id=>{
      const token=++pending;
      this.voice.stop();audio.stopEffects();
      const error=message=>{
        reset(message);quiet.focus();
      };
      if(audio.muted)return error('Son coupé. Rétablissez le son dans le jeu pour écouter les dons.');
      audio.ensure();
      if(audio.resuming)await audio.resuming;
      if(pending!==token||this.controlPage!=='ear'||this.mode!=='controls')return;
      if(!audio.audition(id,!!trial?.battle))return error('Son indisponible. Revenez dans la fenêtre et réessayez.');
      if(!trial){status.textContent=MASKS[id].name+' · '+MASKS[id].power;return;}
      trial.played=true;display();
      status.textContent=(trial.battle?'Combat':'Calme')+' · Son '+(trial.index+1)+'/8 · Quel visage entendez-vous ?';
    };
    const start=combat=>{
      if(trial)return;
      const order=[...MASK_ORDER];
      for(let i=order.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [order[i],order[j]]=[order[j],order[i]];
      }
      trial={battle:combat,index:0,correct:0,misses:[],order,played:false,answered:false};
      display();again.focus();play(order[0]);
    };
    const choose=id=>{
      if(!trial){play(id);return;}
      if(!trial.played||trial.answered)return;
      const target=trial.order[trial.index],ok=id===target;
      if(ok)trial.correct++;
      else trial.misses.push(MASKS[target].name+' entendu comme '+MASKS[id].name);
      const note=ok?'Juste. ':'C’était '+MASKS[target].name+'. ';
      if(trial.index<7){
        trial.answered=true;display();again.focus();
        status.textContent=note+trial.correct+' bonne(s) réponse(s) sur '+(trial.index+1)+'. Passez au son suivant.';
        return;
      }
      const n=Number(trial.battle);
      best[n]=Math.max(best[n]??0,trial.correct);
      let message=note+(n?'Combat':'Calme')+' · '+result(trial.correct);
      try{localStorage.setItem(key,JSON.stringify(best));}catch{message+=' · Score temporaire.';}
      feedback.hidden=false;
      feedback.textContent=trial.misses.length?'À réécouter · '+trial.misses.join(' • '):'Huit timbres reconnus sur huit.';
      reset(message);scores();(n?battle:quiet).focus();
    };
    quiet.addEventListener('click',()=>start(false));
    battle.addEventListener('click',()=>start(true));
    again.addEventListener('click',()=>{
      if(!trial)return;
      if(trial.answered){trial.index++;trial.answered=false;trial.played=false;display();}
      play(trial.order[trial.index]);
    });
    leave.addEventListener('click',()=>{reset();quiet.focus();});
    display();
  }
  setupControls() {
    const get = id=>document.getElementById(id);
    const dialog = this.settings = get('settings');
    this.setupEar(get);
    const pages = ['reading','keys','masks','ear'];
    get('pad-test').addEventListener('click',()=>this.togglePadTest(!this.padTest));
    const tabs = [...document.querySelectorAll('#settings [data-page]')];
    const status = get('settings-status'), picker = get('key-picker'), reset = get('settings-reset');
    const buttons = new Map();
    const refresh = () => {
      get('large-text').setAttribute('aria-pressed',String(input.largeText));
      get('reduce-motion').setAttribute('aria-pressed',String(input.reducedMotion));
      get('mono').setAttribute('aria-pressed',String(audio.mono));
      get('frame-stats').textContent=this.deviceSummary();
      for (const [action,{key}] of buttons) key.textContent=input.label(action,true);
    };
    const save = message => {
      this.reducedMotion=input.reducedMotion;
      status.textContent=input.saveControls()?message:'Réglage temporaire. Stockage indisponible.';
      refresh();
    };
    const show = (page, message='') => {
      if(this.controlPage==='ear'&&page!=='ear')this.stopEar();
      if(this.padTest)this.togglePadTest(false);
      if(page==='ear')this.voice.stop();
      this.controlPage=page;
      this.resetPending=false;
      reset.textContent='Rétablir les touches';
      reset.hidden=page==='capture'||page==='reading'||page==='ear';
      for(const name of [...pages,'capture'])get('settings-'+name).hidden=name!==page;
      for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.page===page));
      get('settings-scroll').scrollTop=0;
      status.textContent=message;
      this.captureAction=null;
      refresh();
    };
    const finish = code => {
      const action=this.captureAction;
      if(!action)return;
      if(code){
        const conflict=input.assign(action,code);
        if(conflict){status.textContent=conflict;return;}
      }
      show(action.startsWith('face')?'masks':'keys');
      if(code)save('Touche '+input.label(action)+' pour « '+CONTROL_KEYS[action][0]+' ».');
      else status.textContent='Modification annulée.';
      buttons.get(action).button.focus();
    };
    this.openSettings = () => {
      if(dialog.open)return;
      input.down.clear();
      show('reading');
      dialog.showModal?.();
      get('large-text').focus();
    };
    this.closeSettings = () => {
      if(this.padTest)this.togglePadTest(false);
      get('pad-result').textContent='';
      if(this.controlPage==='ear')this.stopEar();
      this.voice.stop();
      if(this.captureAction){finish(null);return;}
      if(this.resetPending){show(this.controlPage,'Restauration annulée.');reset.focus();return;}
      input.down.clear();input.endFrame();
      dialog.close?.();
      this.mode=this.returnMode;
      canvas.focus();
      audio.cue('select');
    };
    for (const tab of tabs)tab.addEventListener('click',()=>show(tab.dataset.page));
    for (const [code,label] of Object.entries(KEY_NAMES)){
      if(Object.values(ALWAYS_KEYS).includes(code))continue;
      const option=document.createElement('option');
      option.value=code;option.textContent=label;
      picker.append(option);
    }
    input.localizeKeys().then(()=>{
      for(const option of picker.children)option.textContent=KEY_NAMES[option.value];
      this.lastAccessibilitySignature='';
      refresh();
    });
    for (const [action,[name]] of Object.entries(CONTROL_KEYS)){
      const button=document.createElement('button'),key=document.createElement('kbd');
      button.type='button';button.dataset.bind=action;button.textContent=name+' ';button.append(key);
      buttons.set(action,{button,key});
      get(action.startsWith('face')?'mask-list':'key-list').append(button);
      button.addEventListener('click',()=>{
        show('capture');
        this.captureAction=action;
        const heading=get('capture-title');
        heading.textContent=name+' · '+input.label(action,true);
        picker.value=action==='pause'&&!input.bindings.pause?'KeyP':input.keys[action][0];
        heading.focus();
      });
    }
    get('large-text').addEventListener('click',()=>{
      input.largeText=!input.largeText;
      save(input.largeText?'Grands caractères activés.':'Taille standard rétablie.');
    });
    get('mono').addEventListener('click',()=>{
      const saved=audio.setMono(!audio.mono);
      status.textContent=(audio.mono?'Effets recentrés en mono.':'Stéréo rétablie.')+(saved?'':' Réglage temporaire.');
      refresh();
    });
    get('reduce-motion').addEventListener('click',()=>{
      input.reducedMotion=!input.reducedMotion;
      if(input.reducedMotion)this.spray?.clear();
      save(input.reducedMotion?'Mouvement réduit.':'Mouvement standard.');
    });
    get('key-apply').addEventListener('click',()=>finish(picker.value));
    get('key-cancel').addEventListener('click',()=>finish(null));
    reset.addEventListener('click',()=>{
      if(!this.resetPending){
        this.resetPending=true;
        reset.textContent='Confirmer';
        status.textContent='Rétablir toutes les touches ? Échap ou Retour pour annuler.';
        return;
      }
      input.bindings={};show(this.controlPage);save('Touches d’origine rétablies.');
    });
    get('settings-back').addEventListener('click',this.closeSettings);
    dialog.addEventListener('cancel',e=>{e.preventDefault();this.closeSettings();});
    dialog.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        e.preventDefault();
        if(!e.repeat){if(this.padTest)this.togglePadTest(false);else this.closeSettings();}
        return;
      }
      if(!this.captureAction||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
      if(e.key==='Tab'||e.target===picker)return;
      if(e.key==='Enter'&&e.target!==get('capture-title'))return;
      if(e.target!==get('capture-title')&&e.code==='Space')return;
      e.preventDefault();
      if(!e.repeat)finish(e.code||'Unidentified');
    });
  }
  togglePadTest(active){
    const button=document.getElementById('pad-test');
    button.setAttribute('aria-pressed',String(active));
    button.textContent=active?'Terminer l’essai':'Tester la manette';
    // Attendre le relâchement du bouton qui a ouvert le test.
    this.padTest=active?{seen:new Set(),armed:!input.gpDown.size,held:0}:null;
    if(active)document.getElementById('pad-result').textContent='Appuyez sur un bouton pour commencer.';
  }
  checkPad(){
    const test=this.padTest,gp=input.gp,output=document.getElementById('pad-result');
    if(input.wasPressed('Escape')){this.togglePadTest(false);return;}
    if(!gp){
      if(test.seen.size)test.seen.clear();
      test.held=0;test.armed=true;
      const msg='Aucune manette détectée. Connectez-la puis pressez un bouton.';
      if(output.textContent!==msg)output.textContent=msg;
      return;
    }
    if(!test.armed){test.armed=!input.gpDown.size;return;}
    test.held=input.gpDown.has(9)?test.held+this.dt:0;
    if(test.held>=1){this.togglePadTest(false);return;}
    const names=['A','B','X','Y','LB','RB','Select','Start','haut','bas','gauche','droite',
      'stick gauche','stick droite','stick haut','stick bas'];
    [0,1,2,3,4,5,8,9,12,13,14,15].forEach((b,i)=>{if(input.gpDown.has(b))test.seen.add(i);});
    const [x,y]=gp.axes;
    [-x,x,-y,y].forEach((v,i)=>{if(v>.55)test.seen.add(12+i);});
    const todo=names.filter((_,i)=>!test.seen.has(i));
    const msg=test.seen.size+' / 16 · '+(todo.length?'À essayer · '+todo.join(', '):'Toutes les commandes ont répondu.');
    if(output.textContent!==msg)output.textContent=msg;
  }
  updateControls() {
    // Le navigateur peut n’exposer une manette qu’après le premier appui.
    if(this.padDetected!==!!input.gp){
      this.padDetected=!!input.gp;
      document.getElementById('frame-stats').textContent=this.deviceSummary();
    }
    if(this.padTest){this.checkPad();return;}
    if(input.gpPressed.has(1)||input.wasPressed('Escape')){this.closeSettings();return;}
    if(!input.gpPressed.size)return;
    const list=[...this.settings.querySelectorAll('button,select')].filter(el=>!el.disabled&&el.getClientRects().length);
    const i=list.indexOf(document.activeElement);
    if(input.gpPressed.has(0)){
      if(this.lighting&&list[i]===this.lighting.menu)this.lighting.nextMode();
      else list[i]?.click();
      return;
    }
    const step=input.gpPressed.has(12)||input.gpPressed.has(14)?-1:input.gpPressed.has(13)||input.gpPressed.has(15)?1:0;
    if(step&&list.length)list[(i+step+list.length)%list.length].focus();
  }
  updateCredits() { if(input.wasPressed('Escape','Enter','Space')||input.pointer.clicked||input.gpPressed.has(1)){this.mode=this.returnMode;audio.cue('select');} }
  // Un seul choix par emplacement. N'accepter que les indices connus et les visages obtenus.
  styleLock(face,row,value){
    if(!value)return '';
    const p=this.player,flags=this.state.flags;
    if(row===1&&(!p.unlocked.includes(MASK_ORDER[value-1])||value===face+1))return 'Obtenez un autre visage.';
    if(this.state.cycle>0)return '';
    if(row===2&&!p.unlocked.includes(MASK_ORDER[value-1]))return 'Obtenez le visage '+MASKS[MASK_ORDER[value-1]].name+'.';
    if(row===3){
      if(value===2&&!p.memories)return 'Retrouvez un premier souvenir.';
      if(value===3&&!REGIONS.some(id=>flags['vault_'+id]))return 'Résolvez un caveau.';
      if(value===4&&!this.state.ending)return 'Choisissez une conclusion au Palais.';
    }
    if(row===4){
      if(value===2&&duoCount(flags)<3)return 'Déclenchez trois duos différents.';
      if(value===3&&!flags.house13_private&&!flags.house13_public)return 'Décidez du sort du nom d’Éloi.';
    }
    if(row===5&&!(face?p.upgraded(MASK_ORDER[face]):p.sigils.length))return face?'Éveillez ce visage au métier.':'Gagnez un premier Sceau.';
    return '';
  }
  wornSlot(mask,row){
    if(!this.player?.unlocked.includes(mask))return 0;
    const face=MASK_ORDER.indexOf(mask),prefix=styleKey(face,row),flags=this.state.flags;
    const n=row===1?9:LOOM_OPTIONS[row].length;
    for(let i=1;i<n;i++)if(flags[prefix+i]&&!this.styleLock(face,row,i))return i;
    return 0;
  }
  worn(mask){
    return LOOM_ROWS.map((label,row)=>row?this.wornSlot(mask,row):MASK_ORDER.indexOf(mask));
  }
  openLoom(){
    this.mode='loom';
    this.loomFace=MASK_ORDER.indexOf(this.player.mask);
    this.loomRow=this.player.unlocked.length>1?1:3;
    this.loomPick=null;this.loomNote='';
    this.loomRects=[];
    audio.cue('select');
  }
  loomChoices(row){
    const faces=MASK_ORDER.map((m,i)=>i).filter(i=>this.player.unlocked.includes(MASK_ORDER[i]));
    if(row===0)return faces;
    if(row===1)return [0,...faces.filter(i=>i!==this.loomFace).map(i=>i+1)];
    return LOOM_OPTIONS[row].map((item,i)=>i);
  }
  loomItem(row,value){
    if(!row)return [MASKS[MASK_ORDER[value]].name,'Choisissez le visage à habiller sans changer celui en jeu.'];
    if(row!==1)return LOOM_OPTIONS[row][value];
    if(!value)return ['Aucun partenaire',this.player.unlocked.length>1?'Choisissez un second visage. Votre don habituel reste disponible.':'Trouvez le Garde-Cloche pour associer vos deux premiers visages.'];
    const code=duoCode(this.loomFace,value-1),[name,effect]=DUOS[code];
    const mastery=this.state.flags['style_duo_'+code]?'Acquis':'À découvrir';
    return [MASKS[MASK_ORDER[value-1]].name,name+' · '+mastery+'. '+effect];
  }
  loomInfo(){
    const row=this.loomRow,face=this.loomFace;
    const items=this.worn(MASK_ORDER[face]);
    const current=items[row],value=this.loomPick??current;
    items[row]=value;
    const [name,details]=this.loomItem(row,value);
    const lock=this.styleLock(face,row,value);
    return {row,face,items,current,value,name,details,lock};
  }
  browseLoom(row,step){
    this.loomNote='';
    if(row!==this.loomRow){this.loomRow=row;this.loomPick=null;}
    if(step){
      const choices=this.loomChoices(row),index=choices.indexOf(this.loomInfo().value);
      const value=choices[(index+step+choices.length)%choices.length];
      if(!row)this.loomFace=value;
      else this.loomPick=value;
    }
    audio.cue('select');
  }
  equipLoom(){
    const {row,face,current,value,name,lock}=this.loomInfo();
    if(!row){this.browseLoom(1,0);return;}
    if(lock){this.loomNote=lock;audio.cue('error');return;}
    if(value===current){this.loomNote='Déjà équipé';return;}
    const flags=this.state.flags,prefix=styleKey(face,row);
    for(const key of Object.keys(flags))if(key.startsWith(prefix))delete flags[key];
    if(value)flags[prefix+value]=true;
    if(this.player.mask===MASK_ORDER[face]&&row<=2)this.player.duoTime=0;
    this.loomPick=null;
    this.loomNote=this.saveGame(false)?'Enregistré · '+name:'Actif en mémoire · sauvegarde impossible';
    this.announce(this.loomNote);audio.cue('select');
  }
  leaveLoom(){
    this.mode='pause';this.pauseIndex=this.pauseOptions().indexOf('ÉQUIPEMENT');
    this.loomPick=null;audio.cue('select');
  }
  openTalents(){
    if(this.mode!=='loom'||!this.player.unlocked.includes(MASK_ORDER[this.loomFace]))return;
    this.mode='talents';this.talentNote='';this.talentIndex=0;
    this.talentRects=[];
    audio.cue('select');
  }
  talentInfo(){
    const mask=MASK_ORDER[this.loomFace],flags=this.state.flags;
    const ranks=talentRanks(flags,mask),budget=talentBudget(flags,mask);
    const points=budget-ranks[0]-ranks[1];
    const branch=Math.floor(this.talentIndex/3),level=this.talentIndex%3;
    const path=TALENTS[mask][branch],rank=ranks[branch];
    const [name,description]=path.nodes[level];
    const active=level<rank;
    const lock=active&&level!==rank-1?'Retirez d’abord le dernier rang de cette voie.':
      level>rank?'Apprenez d’abord « '+path.nodes[level-1][0]+' ».':
      !active&&!points?'Gagnez un point ou retirez un rang actif.':'';
    return {mask,ranks,budget,points,path,name,description,active,lock};
  }
  pickTalent(i){
    if(this.mode!=='talents'||!Number.isInteger(i)||i<0||i>5)return;
    this.talentIndex=i;this.talentNote='';audio.cue('select');
  }
  assignTalent(){
    if(this.mode!=='talents')return;
    const {mask,name,active,lock}=this.talentInfo();
    if(lock||!this.player.unlocked.includes(mask)){audio.cue('error');this.announce(lock);return;}
    const key=talentKey(mask,this.talentIndex);
    if(active)delete this.state.flags[key];
    else this.state.flags[key]=true;
    this.talentNote=this.saveGame(false)?(active?'Point rendu · ':'Appris · ')+name:'Actif en mémoire · sauvegarde impossible';
    this.announce(this.talentNote);audio.cue('select');
  }
  leaveTalents(){
    this.mode='loom';this.loomRects=[];audio.cue('select');
  }
  updateTalents(){
    if(input.actionPressed('pause')||input.gpPressed.has(1)){this.leaveTalents();return;}
    if(input.pointer.clicked){
      this.talentRects.find(r=>pointInRect(input.pointer.x,input.pointer.y,r))?.run();
      return;
    }
    const i=this.talentIndex,base=i-i%3;
    if(input.directionPressed('left','right')||input.gpPressed.has(14)||input.gpPressed.has(15))this.pickTalent((i+3)%6);
    else if(input.directionPressed('up')||input.gpPressed.has(12))this.pickTalent(base+(i+2)%3);
    else if(input.directionPressed('down')||input.gpPressed.has(13))this.pickTalent(base+(i+1)%3);
    if(input.actionPressed('interact')||input.actionPressed('attack'))this.assignTalent();
  }
  updateLoom(){
    if(input.actionPressed('power')){this.openTalents();return;}
    if(input.actionPressed('pause')||input.gpPressed.has(1)){this.leaveLoom();return;}
    if(input.pointer.clicked){
      const hit=this.loomRects.find(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hit)hit.run();
      return;
    }
    if(input.directionPressed('up')||input.gpPressed.has(12))this.browseLoom((this.loomRow+5)%6,0);
    if(input.directionPressed('down')||input.gpPressed.has(13))this.browseLoom((this.loomRow+1)%6,0);
    if(input.directionPressed('left')||input.gpPressed.has(14))this.browseLoom(this.loomRow,-1);
    if(input.directionPressed('right')||input.gpPressed.has(15))this.browseLoom(this.loomRow,1);
    if(input.actionPressed('interact')||input.actionPressed('attack'))this.equipLoom();
  }
  updateUpgrade() {
    const list=this.player.unlocked.filter(m=>m!=='anonyme');
    if(!list.length){this.mode='playing';return;}
    if(input.directionPressed('up')||input.gpPressed.has(12)){this.upgradeIndex=(this.upgradeIndex-1+list.length)%list.length;audio.cue('select');}
    if(input.directionPressed('down')||input.gpPressed.has(13)){this.upgradeIndex=(this.upgradeIndex+1)%list.length;audio.cue('select');}
    if(input.wasPressed('Escape')||input.gpPressed.has(1)){this.mode='playing';return;}
    if(input.pointer.clicked){
      const hit=this.upgradeRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hit>=0){this.upgradeIndex=hit;this.purchaseUpgrade(list[hit]);return;}
      if(this.upgradeBackRect&&pointInRect(input.pointer.x,input.pointer.y,this.upgradeBackRect)){this.mode='playing';return;}
    }
    if(input.actionPressed('interact')||input.actionPressed('attack'))this.purchaseUpgrade(list[this.upgradeIndex]);
  }
  purchaseUpgrade(mask){
    if(this.player.upgrades[mask]){this.toast('Ce masque est déjà éveillé', '#e8c77c');audio.cue('error');return;}
    const cost=5;
    if(this.player.shards<cost){this.toast(`Il manque ${cost-this.player.shards} éclat(s)`, '#e07b7b');audio.cue('error');return;}
    this.player.shards-=cost;this.player.upgrades[mask]=true;this.spawnBurst(this.player.x,this.player.y,MASKS[mask].accent,24,180);
    this.toast(`${MASKS[mask].name} est éveillé`, MASKS[mask].accent);audio.cue('victory');this.saveGame(false);
  }
  bestiary(){
    const pages=ELITE_KINDS.map(kind=>{
      const f=ELITES[kind],seen=!!this.state.flags['elite_'+kind];
      const known=seen||!!this.state.flags['boss_'+f.map];
      return {kind,known,seen,...f};
    });
    const done=pages.filter(f=>f.known).length,total=pages.length;
    return {pages,done,total,score:done+' / '+total+'   ·   '+this.completion(done,total)};
  }
  showBestiary(index){
    const first=this.bestiary().pages.findIndex(f=>f.known);
    this.beastIndex=index===undefined?Math.max(0,first):index;
    audio.cue('select');
  }
  beastRect(i){return {x:66+(i%3)*143,y:115+Math.floor(i/3)*153,w:128,h:138};}
  updateJournal(){
    const clicked=r=>input.pointer.clicked&&pointInRect(input.pointer.x,input.pointer.y,r);
    if(this.beastIndex!=null){
      if(input.wasPressed('Escape')||input.gpPressed.has(1)||clicked(CLOSE_BESTIARY))return this.showBestiary(null);
      const n=ELITE_KINDS.length;
      const dx=Number(input.directionPressed('right')||input.gpPressed.has(15))-Number(input.directionPressed('left')||input.gpPressed.has(14));
      const dy=Number(input.directionPressed('down')||input.gpPressed.has(13))-Number(input.directionPressed('up')||input.gpPressed.has(12));
      if(dx||dy)return this.showBestiary((this.beastIndex+(dx||dy*3)+n)%n);
      if(input.pointer.clicked)for(let i=0;i<n;i++)if(clicked(this.beastRect(i)))return this.showBestiary(i);
      return;
    }
    if(clicked(BESTIARY)||input.actionPressed('power'))return this.showBestiary();
    const entries=Object.keys(MEMORY_LORE).filter(id=>this.state.collected[id]);
    if(!entries.length){if(input.wasPressed('Escape','Enter','Space')||input.pointer.clicked||input.gpPressed.has(1))this.mode='pause';return;}
    if(input.directionPressed('up','left')||input.gpPressed.has(12)||input.gpPressed.has(14)){this.journalIndex=(this.journalIndex-1+entries.length)%entries.length;audio.cue('select');}
    if(input.directionPressed('down','right')||input.gpPressed.has(13)||input.gpPressed.has(15)){this.journalIndex=(this.journalIndex+1)%entries.length;audio.cue('select');}
    if(input.wasPressed('Escape')||input.gpPressed.has(1)){this.mode='pause';return;}
    if(input.pointer.clicked){
      const hit=this.journalRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hit>=0){this.journalIndex=hit;audio.cue('select');return;}
      if(this.journalBackRect&&pointInRect(input.pointer.x,input.pointer.y,this.journalBackRect)){this.mode='pause';return;}
    }
  }
  // Le catalogue provient des cartes vierges. Aucune statistique à migrer.
  atlasRegions(){
    if(!this.regions)this.regions=REGIONS.map((id,i)=>{
      const map=MAP_BUILDERS[id](freshState());
      const chests=map.entities.filter(e=>e.type==='chest').map(e=>e.id);
      return {id,title:map.title,subtitle:map.subtitle,chests,witness:map.entities.find(e=>e.id===WITNESSES[id]?.[0]),hint:TRAILS[i]};
    });
    return this.regions;
  }
  progress(){
    const masks=MASK_ORDER.slice(1);
    const chests=this.atlasRegions().flatMap(r=>r.chests);
    const memories=Object.keys(MEMORY_LORE);
    const bosses=Object.keys(BOSS_INFO);
    const counts={
      masks:masks.filter(m=>this.player.unlocked.includes(m)).length,
      upgrades:masks.filter(m=>this.player.upgraded(m)).length,
      bosses:bosses.filter(id=>this.state.flags[id==='palace'?'finalDefeated':'boss_'+id]).length,
      memories:memories.filter(id=>this.state.collected[id]).length,
      chests:chests.filter(id=>this.state.collected[id]).length,
      ending:Number(!!this.state.ending)
    };
    return {...counts,done:Object.values(counts).reduce((a,b)=>a+b,0),
      total:masks.length*2+bosses.length+memories.length+chests.length+1};
  }
  completion(n,total){
    return String(Math.round(1000*n/total)/10).replace('.',',')+' %';
  }
  atlasDetails(stats=this.progress()){
    return [['Masques',stats.masks,7],['Éveils',stats.upgrades,7],['Gardiens',stats.bosses,6],
      ['Coffres',stats.chests,11],['Souvenirs',stats.memories,5],['Fin',stats.ending,1]];
  }
  extraProgress(){
    const flags=this.state.flags;
    const tracks=[
      ['Duos',duoCount(flags),28],
      ['Caveaux',this.vaultProgress().done,6],
      ['Théâtre',this.echoScripts().filter(s=>s.open).length,8],
      ['Témoins',Object.keys(WITNESSES).filter(id=>flags['echo_'+id]).length,5],
      ['Refuges',this.aftermathProgress().done,7]
    ];
    if(this.state.cycle)tracks.push(['Fils',this.eclipseProgress().done,6]);
    else tracks.push(['Éloi',Number(!!this.houseDecision()),1]);
    return tracks;
  }
  threadHint(id){
    if(!this.state.cycle)return '';
    const flags=this.state.flags,t=ECLIPSE[id],count=this.eclipseProgress().done;
    if(!t)return flags.eclipse_bound?'Les six fils sont réunis.':count===6?'Rapportez les fils au miroir.':'Fils de l’ombre · '+count+'/6';
    if(flags['eclipse_'+id])return 'Fil de l’ombre retrouvé · '+count+'/6';
    if(!flags[id==='palace'?'finalDefeated':'boss_'+id])return 'Fil de l’ombre · Vaincre le gardien';
    return 'Fil · '+t.hint+' · '+MASKS[t.mask].short;
  }
  openAtlas(){
    this.mapIndex=REGIONS.indexOf(this.map.id);
    this.mode='map';audio.cue('select');
  }
  selectRegion(i){
    this.mapIndex=(i+REGIONS.length)%REGIONS.length;
    audio.cue('select');
  }
  updateMapOverlay(){
    if(input.directionPressed('up','left')||input.gpPressed.has(12)||input.gpPressed.has(14))this.selectRegion(this.mapIndex-1);
    if(input.directionPressed('down','right')||input.gpPressed.has(13)||input.gpPressed.has(15))this.selectRegion(this.mapIndex+1);
    if(input.pointer.clicked){
      const i=this.regionRects?.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(i>=0){this.selectRegion(i);return;}
    }
    if(input.actionPressed('map')||input.wasPressed('Escape','Enter')||input.gpPressed.has(1)||input.pointer.clicked){
      this.mode='playing';audio.cue('select');
    }
  }
  startBoss(enemy) {
    if(this.mode!=='playing'||this.bossActive===enemy)return;
    const duration=2.9;
    this.bossActive=enemy;this.bossIntro={enemy,timer:duration,duration};
    this.areaTitle=0;
    this.mode='bossIntro';audio.cue('boss');
    this.announce(enemy.guardian.tells[this.state.cycle?2:0]+'.');
  }
  updateBossIntro(dt){
    if(this.mode!=='bossIntro'||!this.bossIntro)return;
    const intro=this.bossIntro;
    intro.timer-=dt;
    const skip=intro.duration-intro.timer>.22 && (input.actionPressed('interact')||input.actionPressed('attack')||input.pointer.clicked);
    const pause=input.actionPressed('pause');
    if (intro.timer<=0 || skip || pause) {
      this.mode=pause?'pause':'playing';
      this.pauseIndex=0;
      this.bossIntro=null;
      intro.enemy.stateTimer=Math.max(.6,intro.enemy.stateTimer);
      return;
    }
    const elapsed=intro.duration-intro.timer;
    const beat=elapsed>=GUARDIAN_CUTS.stance?'stance':elapsed>=GUARDIAN_CUTS.face?'face':null;
    if(beat&&beat!==intro.beat){
      intro.beat=beat;
      audio.threshold(this.map.id,beat);
    }
  }
  updateVictory(dt) {
    this.victory.timer-=dt;
    if(this.victory.timer<=0&&(input.actionPressed('interact')||input.actionPressed('attack')||input.pointer.clicked)){
      this.continueVictory();
    }
  }
  continueVictory() {
    if(!this.victory||this.victory.timer>0)return;
    const mapId=this.victory.mapId;this.victory=null;
    if(mapId==='palace'){this.startEndingChoice();return;}
    if(mapId==='city'&&this.state.pendingUnlock==='corneille'){
      this.state.pendingUnlock=null;this.unlockMask('corneille');
    }
    else this.mode='playing';
  }
  startChoice(title,text,options,callback){this.choiceIndex=0;this.choice={title,text,options,callback};this.mode='choice';}
  updateChoice(){
    if(this.choice.cancelOnBack&&(input.actionPressed('pause')||input.gpPressed.has(1))){this.selectChoice(0);return;}
    const n=this.choice.options.length;
    if(input.pointer.moved){
      const hovered=this.choiceRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hovered>=0)this.choiceIndex=hovered;
    }
    if(input.directionPressed('left','up')||input.gpPressed.has(14)){this.choiceIndex=(this.choiceIndex-1+n)%n;audio.cue('select');}
    if(input.directionPressed('right','down')||input.gpPressed.has(15)){this.choiceIndex=(this.choiceIndex+1)%n;audio.cue('select');}
    if(input.pointer.clicked){
      const hit=this.choiceRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hit>=0){this.selectChoice(hit);return;}
    }
    if(input.actionPressed('interact')||input.actionPressed('attack'))this.selectChoice(this.choiceIndex);
  }
  selectChoice(index) {
    if(!this.choice)return;
    const c=this.choice;const i=clamp(index,0,c.options.length-1);this.choiceIndex=i;this.choice=null;c.callback(i);
  }
  startEndingChoice(){
    this.startChoice('LE DERNIER VISAGE','Le Conservateur tombe. Les masques du monde attendent votre décision.',[
      {title:'LIBÉRER',text:'Rendre à chaque mémoire le droit de choisir.'},
      {title:'BRISER',text:'Détruire les masques et recommencer sans rôles imposés.'},
      {title:'GARDER',text:'Prendre le trône et devenir le nouveau Conservateur.'}
    ],i=>this.finishEnding(['libre','sans_masque','gardien'][i]));
  }
  finishEnding(kind){
    this.state.ending=kind;const saved=this.saveGame(false);
    const data={
      libre:{title:'LE MONDE DES VISAGES LIBRES',text:'Vous ouvrez chaque masque. Les souvenirs retournent aux vivants, non comme des ordres, mais comme des histoires. Pour la première fois, changer n’est plus un crime.'},
      sans_masque:{title:'LE MONDE SANS MASQUE',text:'Vous brisez les artefacts. Le monde perd des milliers de talents, mais retrouve la possibilité d’apprendre, d’échouer et de se nommer lui-même.'},
      gardien:{title:'LE VISAGE UNIQUE',text:'Vous prenez place sur le trône. Les voix se taisent lorsque vous levez la main. Peut-être serez-vous plus juste. Peut-être le palais a-t-il simplement trouvé un meilleur masque.'}
    }[kind];
    this.ending={...data,kind,saved};this.mode='ending';audio.cue('victory');
  }
  updateEnding(){if(input.actionPressed('interact')||input.actionPressed('attack')||input.pointer.clicked)this.returnFromEnding();}
  returnFromEnding(){this.enterMap('hub');this.mode='playing';this.saveGame(false);}
  updateGameOver(){if(input.actionPressed('interact')||input.actionPressed('attack')||input.pointer.clicked)this.restartArea();if(input.wasPressed('Escape')){this.titleIndex=0;this.mode='title';this.map=null;this.hasSave=this.readSave(false)!==null;}}
  restartArea(){
    this.player.hp=this.player.maxHp;this.player.stability=this.player.maxStability;this.player.mask='anonyme';
    const checkpointMap=this.state.checkpoint?.mapId||this.state.mapId||'hub';
    this.enterMap(checkpointMap,true);this.mode='playing';this.saveGame(false);
  }
  playerDied(){audio.cue('defeat');this.mode='gameover';this.state.deaths=(this.state.deaths||0)+1;this.saveGame(false);}
  updateCamera(dt,snap=false){
    const w=W/this.zoom,h=H/this.zoom;
    const arena=this.map.bossArena,right=this.map.w*TILE-w;
    // À l'approche du combat, dégager la vue à droite de la dernière muraille.
    const focus=arena ? clamp((this.player.x-arena.x+200)/205,0,1) : 0;
    const maxX=arena ? lerp(right,arena.x+arena.w/2-w*.58,focus) : right;
    const tx=clamp(this.player.x-w/2,0,Math.max(0,maxX));
    // Un cadre plus haut laisse la place aux bois et à la couronne sans perdre les pieds du héros.
    const duel=this.bossActive&&this.playerInsideBossArena();
    const headroom=duel?clamp((this.player.y-this.bossActive.y+65)/160,0,1)*.195:0;
    const ty=clamp(this.player.y-h*(.5+headroom),0,Math.max(0,this.map.h*TILE-h));
    const blend=snap||this.reducedMotion?1:1-Math.pow(.00005,dt);
    this.camera.x=lerp(this.camera.x,tx,blend);this.camera.y=lerp(this.camera.y,ty,blend);
  }
  tileAt(tx,ty){if(!this.map||tx<0||ty<0||tx>=this.map.w||ty>=this.map.h)return '#';return this.map.tiles[ty][tx];}
  tileAtWorld(x,y){return this.tileAt(Math.floor(x/TILE),Math.floor(y/TILE));}
  playerInsideBossArena(){
    const arena=this.map?.bossArena;
    if(!arena)return true;
    return this.player.x>=arena.x-this.player.r&&this.player.x<=arena.x+arena.w+this.player.r&&
      this.player.y>=arena.y-this.player.r&&this.player.y<=arena.y+arena.h+this.player.r;
  }
  tileSolid(tile,actor,dashing=false){
    if(tile==='#'||tile==='Q')return true;
    if(tile==='G'){
      if(actor!==this.player)return true;
      if(actor.mask==='garde')return false;
      return !(this.map?.id==='city'&&this.state.flags.boss_city);
    }
    if(tile==='C')return !(actor===this.player&&actor.mask==='corneille'&&dashing);
    if(tile==='B')return true;
    if(tile==='S')return !(actor===this.player&&actor.mask==='spectre'&&actor.phase>0);
    if(tile==='V'||tile==='v')return !(actor===this.player&&actor.mask==='phalene');
    if(tile==='R')return true;
    if(tile==='~'){
      if(actor===this.player)return actor.mask!=='crapaud';
      return !(actor.kind==='leech'||actor.bossKind==='choir');
    }
    return false;
  }
  collides(actor,nx,ny,dashing=false){
    const r=actor.r||14;
    const minX=Math.floor((nx-r)/TILE),maxX=Math.floor((nx+r)/TILE),minY=Math.floor((ny-r)/TILE),maxY=Math.floor((ny+r)/TILE);
    for(let ty=minY;ty<=maxY;ty++)for(let tx=minX;tx<=maxX;tx++){
      const tile=this.tileAt(tx,ty);if(!this.tileSolid(tile,actor,dashing))continue;
      const rx=tx*TILE,ry=ty*TILE;
      const cx=clamp(nx,rx,rx+TILE),cy=clamp(ny,ry,ry+TILE);
      if(distXY(nx,ny,cx,cy)<r)return true;
    }
    return false;
  }
  moveActor(actor,dx,dy,dashing=false){
    if(!this.map)return;
    const nx=actor.x+dx;if(!this.collides(actor,nx,actor.y,dashing))actor.x=nx;
    const ny=actor.y+dy;if(!this.collides(actor,actor.x,ny,dashing))actor.y=ny;
    actor.x=clamp(actor.x,actor.r,this.map.w*TILE-actor.r);actor.y=clamp(actor.y,actor.r,this.map.h*TILE-actor.r);
    const arena=this.map.bossArena;
    if(actor.bossKind&&arena){
      actor.x=clamp(actor.x,arena.x+actor.r,arena.x+arena.w-actor.r);
      actor.y=clamp(actor.y,arena.y+actor.r,arena.y+arena.h-actor.r);
    }
  }
  checkFooting(){
    // Le point de repli doit être praticable même sans le pouvoir perdu.
    const p=this.player;
    if(this.collides(p,p.x,p.y,p.dashTimer>0)){
      p.setPosition(this.safeGround||this.map.spawn); p.invuln=Math.max(.65,p.invuln);
    }else if(!this.collides({r:p.r},p.x,p.y)){
      this.safeGround.x=p.x;this.safeGround.y=p.y;
    }
  }
  openReturnPortal(){
    const a=this.map.bossArena;
    addEntity(this.map,'portal',a.x/TILE+2,a.y/TILE+3,{target:'hub',name:'Passage cousu vers l’Atelier',color:'#c1a7d2',runtime:true});
  }
  breakNearby(x,y,radius){
    let count=0;
    const minX=Math.floor((x-radius)/TILE),maxX=Math.floor((x+radius)/TILE),minY=Math.floor((y-radius)/TILE),maxY=Math.floor((y+radius)/TILE);
    for(let ty=minY;ty<=maxY;ty++)for(let tx=minX;tx<=maxX;tx++)if(this.tileAt(tx,ty)==='B'&&distXY(x,y,(tx+.5)*TILE,(ty+.5)*TILE)<radius){
      this.map.tiles[ty][tx]='.';this.state.destroyed[`${this.map.id}:${tx},${ty}`]=true;count++;this.spawnBurst((tx+.5)*TILE,(ty+.5)*TILE,'#b48b6e',14,180);
    }
    if(count){audio.cue('break');this.toast('Mur fissuré pulvérisé',MASKS.colosse.accent);this.saveGame(false);}
  }
  repairNearby(x,y,radius){
    let trigger=false;
    for(let ty=0;ty<this.map.h;ty++)for(let tx=0;tx<this.map.w;tx++){
      if(this.tileAt(tx,ty)==='R'&&distXY(x,y,(tx+.5)*TILE,(ty+.5)*TILE)<radius)trigger=true;
    }
    if(!trigger)return;
    let count=0;
    for(let ty=0;ty<this.map.h;ty++)for(let tx=0;tx<this.map.w;tx++)if(this.tileAt(tx,ty)==='R'){
      this.map.tiles[ty][tx]='r';this.state.repaired[`${this.map.id}:${tx},${ty}`]=true;count++;this.spawnBurst((tx+.5)*TILE,(ty+.5)*TILE,MASKS.horloger.accent,6,100);
    }
    if(count){audio.cue('repair');this.toast('Pont temporel entièrement restauré',MASKS.horloger.accent);this.saveGame(false);}
  }
  canFinish(e){
    return !e.bossKind&&!e.dead&&e.invuln<=0&&e.hp>0&&e.hp<=e.maxHp*.22;
  }
  activeRelay(){
    const a=this.relay;
    return a&&!a.enemy.dead&&a.until>this.state.playtime?a:null;
  }
  artHint(){
    const p=this.player;
    if(p.counterTime>0)return 'Riposte · Attaquez';
    if(this.enemies.some(e=>this.canFinish(e)&&dist(e,p)<250))return 'Exécution · Attaquez';
    const a=this.activeRelay();
    if(a)return a.mask===p.mask?'Relais · Changez de visage':'Relais · Même cible';
    return '';
  }
  strikeTarget(e,damage,kx,ky,effect){
    if(e.dead||e.invuln>0||this.mode!=='playing'||e.bossKind&&!this.playerInsideBossArena())return;
    const strike=effect.strike;
    // Un tir renvoyé, un don et la flèche d’Ysée ne sont pas une attaque manuelle.
    if(!strike){e.takeDamage(damage,kx,ky,effect);return;}
    const p=this.player,now=this.state.playtime,ally=this.activeCompanion();
    const counter=strike.counter,finish=!strike.executed&&this.canFinish(e);
    const previous=this.activeRelay();
    const link=ally>=0&&previous?.enemy===e&&previous.mask!==strike.mask;
    // Un tir perforant ne dépense qu’une seule riposte et ne récompense qu’une exécution.
    if(counter){strike.counter=false;damage*=e.bossKind?1.3:1.6;}
    if(link){
      const bond=this.companionBond(ally);
      this.relay=null;this.relayReady=now+5;
      damage+=(ally===0?1.5:.85)+.1*(bond.rank-1);
      if(ally===1)effect={...effect,stun:Math.max(effect.stun||0,.8)};
      if(ally===2)p.stability=Math.min(p.maxStability,p.stability+8);
      if(ally===3)p.dashCD=0;
    }else if(ally>=0&&now>=this.relayReady&&damage<e.hp&&!finish&&p.unlocked.length>1){
      // La première cible viable de la salve garde la marque jusqu’à la prochaine attaque.
      if(!strike.marked){
        this.relay={mask:strike.mask,enemy:e,until:now+3};
        strike.marked=true;
      }
    }
    if(finish){
      strike.executed=true;damage=e.hp;
      p.stability=Math.min(p.maxStability,p.stability+6);
    }
    if(link||finish||counter){
      const type=link?'link':finish?'finish':'counter';
      const label=[counter?'Riposte':'',link?'Relais · '+COMPANIONS[ally].name:'',finish?'Exécution':''].filter(Boolean).join(' + ');
      const origin=link&&this.follower||p;
      this.artBeat={type,label,ally:link?ally:-1,mask:strike.mask,x:e.x,y:e.y-e.r*.65,
        ox:origin.x,oy:origin.y-24,start:now,finish,counter};
      audio.combatArt?.(type,e.x,e.y,p);
      this.announce(label);
    }
    e.takeDamage(damage,kx,ky,effect);
  }
  melee(source,x,y,r,damage,knock,color,effect={}) {
    this.rings.push({x,y,r:8,target:r,life:.16,max:.16,color,fill:true});
    if(source===this.player){
      this.strikeBell(x,y,r);
      this.bossActive?.arena.impact(x,y,r,(effect.mask??source.mask)==='colosse');
      for(const e of this.enemies){
        if(e.dead||distXY(x,y,e.x,e.y)>r+e.r)continue;
        const a=Math.atan2(e.y-source.y,e.x-source.x);
        const bonus=effect.finish&&e.hp<e.maxHp*.35?1.35:effect.opener&&e.hp===e.maxHp?1.25:1;
        this.strikeTarget(e,damage*bonus,Math.cos(a)*knock,Math.sin(a)*knock,effect);
      }
    }
  }
  enemySlash(x,y,cx,cy,r,damage,color) {
    this.rings.push({x:cx,y:cy,r:6,target:r,life:.14,max:.14,color,fill:true});
    if(distXY(cx,cy,this.player.x,this.player.y)<r+this.player.r)this.player.takeDamage(damage,{x,y});
  }
  projectile(source,x,y,vx,vy,r,damage,life,opts={}) {
    this.projectiles.push({
      x,y,vx,vy,r,damage,life,maxLife:life,owner:opts.owner||(source===this.player?'player':'enemy'),source,
      color:opts.color||'#fff',kind:opts.kind||'bolt',stun:opts.stun||0,slow:opts.slow||0,poison:opts.poison||0,
      strike:opts.strike,bonus:opts.bonus,drain:opts.drain||0,pierce:opts.pierce||0,hit:new Set(),remove:false,trail:0
    });
  }
  areaEffect(x,y,r,damage,opts={}) {
    this.strikeBell(x,y,r);
    this.bossActive?.arena.impact(x,y,r,true);
    for(const e of this.enemies)if(!e.dead&&distXY(x,y,e.x,e.y)<r+e.r){
      const a=Math.atan2(e.y-y,e.x-x);e.takeDamage(damage,Math.cos(a)*(opts.knock||180),Math.sin(a)*(opts.knock||180),opts);
    }
    this.rings.push({x,y,r:10,target:r,life:.42,max:.42,color:opts.color||'#fff',fill:false});
  }
  enemyArea(source,r,damage,color,drain=0){this.enemyAreaAt(source,source.x,source.y,r,damage,color,drain);}
  enemyAreaAt(source,x,y,r,damage,color,drain=0){
    source?.arena?.impact(x,y,r,true);
    this.rings.push({x,y,r:10,target:r,life:.35,max:.35,color,fill:true});
    if(distXY(x,y,this.player.x,this.player.y)<r+this.player.r){
      const hit=this.player.takeDamage(damage,source);if(hit&&drain)this.player.stability=Math.max(0,this.player.stability-drain);
    }
    this.shake=Math.max(this.shake,8);
  }
  areaWarning(x,y,r,t,callback,color='#e77878',source=null) {
    this.warnings.push({x,y,r,t,max:t,callback,color,source,fired:false});
    audio.warning('area',0,0,audio.space(x,y,this.player,true));
  }
  spawnLine(x1,y1,x2,y2,color,life=.4){this.lines.push({x1,y1,x2,y2,color,life,max:life});}
  spawnEnemy(kind,x,y){
    const e=new Enemy(this,{kind,x,y});this.enemies.push(e);this.spawnBurst(x,y,e.color,12,130);return e;
  }
  enemyDefeated(enemy){
    enemy.remove=true;
    const firstReward=enemy.rewardId&&!this.state.collected[enemy.rewardId];
    const reward=firstReward?(ENEMY_STATS[enemy.kind]?.xp||1):0;
    if(enemy.rewardId)this.state.collected[enemy.rewardId]=true;
    if(reward){
      this.player.shards+=reward;
      this.floatText(enemy.x,enemy.y-30,`+${reward} éclat${reward>1?'s':''}`,'#e8c77c');
      if(chance(.18))this.player.heal(.5);
    }
  }
  bossDefeated(enemy){
    enemy.remove=true;this.projectiles=[];this.warnings=[];this.bossActive=null;
    const id=this.map.id;
    this.player.hp=this.player.maxHp;this.player.stability=this.player.maxStability;this.player.shards+=5;
    if(id==='palace')this.state.flags.finalDefeated=true;
    else{
      this.state.flags[`boss_${id}`]=true;
      const sigil=BOSS_INFO[id]?.sigil;if(sigil&&!this.player.sigils.includes(sigil))this.player.sigils.push(sigil);
      if(id==='city'){
        if(!this.player.unlocked.includes('corneille'))this.player.unlocked.push('corneille');
        this.state.pendingUnlock='corneille';
      }
      this.map.entities.push({type:'sigilPedestal',x:enemy.x,y:enemy.y,tx:Math.floor(enemy.x/TILE),ty:Math.floor(enemy.y/TILE),sigil});
      this.openReturnPortal();
    }
    this.revealEclipseThread();
    this.spawnRing(enemy.x,enemy.y,id==='palace'?'#edcf87':'#e8c77c',180);
    // La couronne n’est acquise qu’à la victoire. Aucun bonus en quittant l’arène.
    const trophy=enemy.arena.collected>=3&&!this.state.flags['laurel_'+id];
    if(trophy){
      this.state.flags['laurel_'+id]=true;
      this.player.stability=this.player.maxStability=Math.min(400,this.player.maxStability+3);
    }
    this.victory={trophy,mapId:id,timer:1.5,name:enemy.name,sigil:BOSS_INFO[id]?.sigil||''};this.mode='victory';
    audio.cue('victory');this.victory.saved=this.saveGame(false);
  }
  blocksProjectile(x,y,kind){
    const t=this.tileAtWorld(x,y);
    return t==='#'||t==='B'||t==='C'||t==='Q'||(t==='G'&&!(this.map.id==='city'&&this.state.flags.boss_city))||(t==='S'&&kind!=='soul');
  }
  clearTrajectory(b,time){
    // Même pas maximal que la collision. Une prévision ne doit jamais fissurer un socle.
    const steps=Math.max(1,Math.ceil(Math.hypot(b.vx,b.vy)*time/16));
    const arena=b.source===this.bossActive?this.bossActive?.arena:null;
    const cover=arena?.active()?arena.pillars:null;
    for(let i=1;i<=steps;i++){
      const x=b.x+b.vx*time*i/steps,y=b.y+b.vy*time*i/steps;
      if(this.blocksProjectile(x,y,b.kind)||cover?.some(a=>a.health>0&&distXY(x,y,a.x,a.y)<=b.r+a.r))return false;
    }
    return true;
  }
  updateProjectiles(dt){
    if(this.mode!=='playing')return;
    for(const p of this.projectiles){
      if(p.owner==='enemy' && (p.source?.dead || (p.source?.bossKind && !this.playerInsideBossArena()) ||
        (p.source?.elite && this.playerInsideBossArena()))){
        p.remove=true;
        continue;
      }
      p.life-=dt;p.trail-=dt;if(p.life<=0){p.remove=true;continue;}
      const steps=Math.max(1,Math.ceil(Math.hypot(p.vx*dt,p.vy*dt)/16));
      for(let s=0;s<steps&&!p.remove;s++){
        p.x+=p.vx*dt/steps;p.y+=p.vy*dt/steps;
        if(this.blocksProjectile(p.x,p.y,p.kind)){p.remove=true;break;}
        if(this.bossActive&&(p.owner==='player'||p.source===this.bossActive)
          &&this.bossActive.arena.impact(p.x,p.y,p.r,p.owner==='enemy',p)){
          if(p.owner==='enemy'){p.remove=true;break;}
        }
        if(p.owner==='player'){
          this.strikeBell(p.x,p.y,p.r,p);
          for(const e of this.enemies){
            if(e.dead||p.hit.has(e)||!circleHit(p,e))continue;
            // La cible doit déjà subir l’effet avant que ce tir ne l’applique.
            const bonus=p.bonus&&e[p.bonus]>0?(p.bonus==='frozen'?1.4:1.3):1;
            p.hit.add(e);this.strikeTarget(e,p.damage*bonus,p.vx*.45,p.vy*.45,{strike:p.strike,stun:p.stun,slow:p.slow,poison:p.poison});
            if(this.mode!=='playing')return;
            if(p.pierce>0)p.pierce--;else{p.remove=true;break;}
          }
        }else if(circleHit(p,this.player)){
          const before=p.owner;const hit=this.player.takeDamage(p.damage,p);
          if(hit&&p.drain)this.player.stability=Math.max(0,this.player.stability-p.drain);
          if(p.owner===before)p.remove=true;
          if(this.mode!=='playing')return;
        }
      }
      if(p.trail<=0){p.trail=.035;this.particles.push({x:p.x,y:p.y,vx:-p.vx*.05,vy:-p.vy*.05,life:.25,max:.25,color:p.color,size:p.r*.55,gravity:0});}
    }
    this.projectiles=this.projectiles.filter(p=>!p.remove);
  }
  updatePuddles(dt){
    for(const p of this.puddles){
      p.life-=dt;p.tick-=dt;
      if(p.tick<=0){p.tick=.55;
        if(p.owner==='player'){
          for(const e of this.enemies)if(!e.dead&&distXY(p.x,p.y,e.x,e.y)<p.r+e.r)e.takeDamage(p.damage,0,0,{poison:p.molten?0:2,slow:p.slow,silent:true});
        }
        else if(distXY(p.x,p.y,this.player.x,this.player.y)<p.r+this.player.r)this.player.takeDamage(p.damage,{x:p.x,y:p.y});
      }
      if(chance(dt*12))this.particles.push({x:p.x+(Math.random()*2-1)*p.r,y:p.y+(Math.random()*2-1)*p.r*.5,vx:0,vy:-20,life:.6,max:.6,color:p.color,size:3+Math.random()*4,gravity:-5});
    }
    this.puddles=this.puddles.filter(p=>p.life>0);
  }
  updateWarnings(dt){
    if(this.mode!=='playing')return;
    for(const w of this.warnings){
      if(w.source?.dead || (w.source?.bossKind && !this.playerInsideBossArena())){
        w.fired=true;
        continue;
      }
      w.t-=dt;
      if(w.t<=1e-8&&!w.fired){
        w.fired=true;
        w.callback?.();
        if(this.mode!=='playing')break;
      }
    }
    this.warnings=this.warnings.filter(w=>!w.fired);
  }
  updateVisualFX(dt){
    for(const p of this.particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.gravity||0)*dt;p.vx*=Math.pow(.08,dt);p.vy*=Math.pow(.22,dt);}
    this.particles=this.particles.filter(p=>p.life>0);
    for(const r of this.rings)r.life-=dt;this.rings=this.rings.filter(r=>r.life>0);
    for(const l of this.lines)l.life-=dt;this.lines=this.lines.filter(l=>l.life>0);
    for(const f of this.floaters){f.life-=dt;f.y-=dt*30;}this.floaters=this.floaters.filter(f=>f.life>0);
    for(const t of this.toasts)t.life-=dt;this.toasts=this.toasts.filter(t=>t.life>0);
  }
  footstep(axis){
    if(this.mode!=='playing'||!this.map)return;
    const {x,y}=this.player,wet=this.tileAtWorld(x,y)==='~'||this.sky?.rain;
    const kind=wet?'water':this.map.id==='forge'?'forge':this.map.id==='forest'?'leaf':'dust';
    audio.step(kind);
    if(this.reducedMotion)return;
    if(this.spray)this.spray.emit(kind,x,y+12,axis.x,axis.y);
    else this.spawnDust(x,y+13,2);
  }
  spawnBurst(x,y,color,count=12,speed=120){
    for(let i=0;i<count;i++){const a=Math.random()*TAU,s=speed*(.3+Math.random()*.7);this.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.35+Math.random()*.45,max:.8,color,size:2+Math.random()*5,gravity:20});}
  }
  spawnDust(x,y,count=3){for(let i=0;i<count;i++)this.particles.push({x:x+(Math.random()*2-1)*10,y:y+(Math.random()*2-1)*4,vx:(Math.random()*2-1)*18,vy:-8-Math.random()*16,life:.35,max:.35,color:'rgba(220,210,190,.45)',size:3+Math.random()*4,gravity:-5});}
  spawnRing(x,y,color,r=90){this.rings.push({x,y,r:8,target:r,life:.55,max:.55,color,fill:false});}
  floatText(x,y,text,color='#fff'){this.floaters.push({x,y,text,color,life:1,max:1});}
  toast(text,color='#fff'){this.toasts.push({text,color,life:2.8,max:2.8});if(this.toasts.length>4)this.toasts.shift();}
  collectPickups(){
    if(!this.map)return;
    for(const e of this.map.entities){
      if(e.type!=='pickup'||e.collected||this.state.collected[e.id])continue;
      if(distXY(e.x,e.y,this.player.x,this.player.y)>28+this.player.r)continue;
      e.collected=true;this.state.collected[e.id]=true;
      const label=e.label||({shard:'Éclat de mémoire',memory:'Fragment de souvenir',heart:'Cœur de mémoire',stability:'Éclat de stabilité'}[e.kind]||'Objet');
      if(e.kind==='shard')this.player.shards+=e.amount||1;
      if(e.kind==='memory'){this.player.memories+=e.amount||1;this.player.shards+=2;}
      if(e.kind==='heart'){this.player.maxHp+=2;this.player.hp=this.player.maxHp;if(e.id==='gift_health')this.state.flags.gift_health=true;}
      if(e.kind==='stability'){this.player.maxStability+=20;this.player.stability=this.player.maxStability;}
      this.toast(label,e.kind==='heart'?'#e8868e':'#e8c77c');this.floatText(e.x,e.y-24,label,'#f5e3a1');
      this.spawnBurst(e.x,e.y,e.kind==='heart'?'#e8868e':'#e8c77c',18,150);audio.cue('pickup');this.saveGame(false);
      if(e.kind==='memory'&&MEMORY_LORE[e.id]){
        this.startDialogue(MEMORY_LORE[e.id].title,[MEMORY_LORE[e.id].text]);
        return;
      }
    }
  }
  updateInteraction(){
    this.lastInteract=null;this.interactPrompt='';let best=999;
    for(const e of this.map.entities){
      if(e.collected||this.state.collected[e.id]&&(e.type==='chest'||e.type==='pickup'))continue;
      if(e.type==='neighbor'&&!this.reducedMotion&&dist(e,this.player)>110){
        // À portée du joueur, l’habitant s’arrête pour faciliter le dialogue au tactile.
        e.x=(e.tx+.5)*TILE+Math.sin(this.state.playtime*.85+e.tx)*19;
      }
      if(!['npc','portal','shrine','chest','loom','savepoint','sigilPedestal','endingPedestal','cord','house','dawn','neighbor','refuge','revers','vault'].includes(e.type))continue;
      const d=distXY(e.x,e.y,this.player.x,this.player.y);if(d<72&&d<best){best=d;this.lastInteract=e;}
    }
    if(this.lastInteract){
      const verbs={npc:this.lastInteract.id==='theatre'?'THÉÂTRE DES ÉCHOS':'PARLER',portal:'TRAVERSER',shrine:'REVÊTIR',chest:'OUVRIR',loom:'ÉVEILLER',savepoint:'SE RECUEILLIR',sigilPedestal:'EXAMINER',endingPedestal:'CHOISIR',cord:'EXAMINER LA CORDE',house:'EXAMINER LA PORTE',
        dawn:this.lastInteract.step?.verb,neighbor:'PARLER',refuge:this.lastInteract.built?'SE REPOSER':'VOIR LE CHANTIER',revers:'ROSACE',vault:'CAVEAU'};
      if(this.lastInteract.id==='company')verbs.npc='COMPAGNONS';
      if(this.lastInteract.local)verbs.npc=this.lastInteract.name.toLocaleUpperCase('fr');
      if(this.lastInteract.pledge)verbs.npc='SERMENT · '+COMPANIONS[this.lastInteract.ally].name;
      const key=input.touchCapable?'AGIR':input.label('interact')+' / Y';
      this.interactPrompt=`${key}  ${verbs[this.lastInteract.type]||'INTERAGIR'}`;
    }
  }
  reversProgress(){
    const done=REGIONS.filter(id=>this.state.flags['revers_'+id]).length;
    return {done,total:REGIONS.length,percent:this.completion(done,REGIONS.length)};
  }
  reversPlace(id){
    return this.state.flags['revers_'+id]?'Médaillon · '+REVERS[id].gift:'Rosace · '+REVERS[id].place;
  }
  openRevers(e,resume=false){
    if(this.mode!=='playing'||e?.type!=='revers'||!this.map.entities.includes(e)||this.bossActive)return;
    if(!resume&&dist(this.player,e)>=72)return;
    if(resume){
      this.player.setPosition(e);this.safeGround={x:e.x,y:e.y};this.updateCamera(1,true);
    }
    const id=this.map.id,site=REVERS[id],{sky,region,weather}=this.hourInfo();
    const won=!!this.state.flags[e.id],saved=this.state.revers?.[id];
    const moves=won?'':saved??String(sky);
    this.revers={id,region,moves,board:won?site.goal:reversBoard(site,moves),cursor:won?7:sky,won,
      pulse:0,note:saved!=null?'Rosace retrouvée.':'Premier souffle du lieu · '+weather};
    this.mode='revers';this.maskWheel=false;this.state.flags.revers_inside=true;
    this.saveRevers();audio.cue('portal');
  }
  saveRevers(){
    const v=this.revers;
    this.state.revers??={};
    if(v.won)delete this.state.revers[v.id];
    else this.state.revers[v.id]=v.moves;
    v.failed=!this.saveGame(false);
  }
  reversHint(){
    const v=this.revers;
    if(!v||v.won)return -1;
    return reversStep(REVERS[v.id],v.board);
  }
  reversValue(k){
    const v=this.revers,site=REVERS[v.id],n=v.board[k];
    if(v.id==='marsh'&&k===1)return n?'Haute → basse':'Basse';
    if(v.id==='hub')return n?'Allumée':'Éteinte';
    return n+' → '+site.goal[k];
  }
  reversButtons(){
    const v=this.revers,site=REVERS[v.id];
    return [...LOCAL_SKIES[v.region].map((label,i)=>({
      label,detail:site.verbs[i],x:687,y:119+i*105,w:545,h:96
    })),...['Annuler','Repartir','Indice','Sortir'].map((label,i)=>({
      label,x:48+298*i,y:593,w:289,h:90
    }))];
  }
  reversAction(i){
    const v=this.revers;
    if(this.mode!=='revers'||!v||!Number.isInteger(i)||i<0||i>7)return;
    if(i===7){
      delete this.state.flags.revers_inside;
      this.saveRevers();this.revers=null;this.mode='playing';audio.cue('select');return;
    }
    if(v.won)return;
    const site=REVERS[v.id],skies=LOCAL_SKIES[v.region];
    v.cursor=i;
    if(i===6){
      const step=this.reversHint();
      v.note=step<0||v.moves.length>=64?'Repartez pour rétablir le mécanisme.':'Essayez · '+skies[step];
      v.cursor=step<0||v.moves.length>=64?5:step;audio.cue('select');return;
    }
    if(i<4&&v.moves.length>=64){v.note='Limite de 64 gestes · annulez ou repartez.';audio.cue('error');return;}
    const before=v.board;
    v.moves=i===5?'':i===4?v.moves.slice(0,-1):v.moves+i;
    v.board=reversBoard(site,v.moves);v.pulse=this.time;
    v.note=i===4?'Dernier geste retiré.':i===5?'Rosace remise à zéro.':skies[i]+' · '+(before.join()===v.board.join()?'aucun effet':site.verbs[i]);
    if(reversSolved(site,v.board)&&!this.state.flags['revers_'+v.id]){
      this.state.flags['revers_'+v.id]=true;
      v.won=true;v.cursor=7;v.reward=this.reversProgress().done===REGIONS.length?4:1;
      this.player.shards+=v.reward;audio.cue('perfect');
    }else if(i<4)audio.bellTone(v.region,i);
    else audio.cue('move');
    this.saveRevers();
  }
  updateRevers(){
    const v=this.revers;
    if(input.actionPressed('pause')||input.gpPressed.has(1))return this.reversAction(7);
    if(input.pointer.clicked){
      this.reversAction(this.reversButtons().findIndex(b=>pointInRect(input.pointer.x,input.pointer.y,b)));
      return;
    }
    if(!v.won){
      if(input.actionPressed('power'))return this.reversAction(6);
      const dir=Number(input.directionPressed('right','down')||input.gpPressed.has(15)||input.gpPressed.has(13))
        -Number(input.directionPressed('left','up')||input.gpPressed.has(14)||input.gpPressed.has(12));
      if(dir){v.cursor=(v.cursor+dir+8)%8;audio.cue('move');}
    }
    if(input.actionPressed('attack')||input.actionPressed('interact'))this.reversAction(v.cursor);
  }
  reversInfo(){
    const v=this.revers,s=REVERS[v.id],p=this.reversProgress();
    const count='Médaillons · '+p.done+'/7 · '+p.percent;
    const note=v.failed?'Sauvegarde impossible · partie en mémoire':v.won?
      v.reward?'Médaillon gagné · +'+v.reward+(v.reward===1?' éclat':' éclats'):'Médaillon retrouvé':v.note;
    return {count,note,detail:v.won?s.story:s.rule};
  }
  vaultRoom(){
    const {id,room}=this.vault;
    return this.state.cycle&&room===2?ECLIPSE_ROOMS[id]:VAULTS[id].rooms[room];
  }
  vaultProgress(){
    const ids=Object.keys(VAULTS);
    return {done:ids.filter(id=>this.state.flags['vault_'+id]).length,total:ids.length};
  }
  vaultInfo(id){
    const site=VAULTS[id];
    if(!site)return 'Théâtre des échos · Livre à gauche du miroir';
    if(!this.nodeUnlocked(id))return 'Caveau caché · Région verrouillée';
    if(this.state.flags['vault_'+id])return site.name+' · Révélé';
    return site.hint+' · '+MASKS[site.keyMask].short;
  }
  openVault(e,resume=false){
    const id=this.map.id,site=VAULTS[id],done=this.state.flags['vault_'+id];
    if(!site||e?.type!=='vault'||!this.map.entities.includes(e)||this.mode!=='playing')return;
    if(!resume&&dist(this.player,e)>=72)return;
    if(!done&&this.player.mask!==site.keyMask){
      if(resume){delete this.state.flags.vault_inside;return;}
      this.startDialogue(site.name,[site.story,'Une empreinte sous la poussière. Présentez le visage « '+MASKS[site.keyMask].name+' » pour descendre.']);
      return;
    }
    if(resume){
      this.player.setPosition(e);this.safeGround={x:e.x,y:e.y};this.updateCamera(1,true);
    }
    const progress=this.state.vaults?.[id];
    this.vault={id,reveal:site.reveal,room:progress?.room??(done?3:0),moves:progress?.moves||'',cursor:0,aid:'',message:'',reward:false};
    this.mode='vault';
    this.maskWheel=false;this.state.flags.vault_inside=true;
    this.rebuildVault();
    if(!resume)this.saveVault();
    audio.cue('mask');
  }
  // Seul le journal des gestes est sérialisé. Une position impossible ne traverse pas le rechargement.
  rebuildVault(){
    const v=this.vault,room=this.vaultRoom();
    v.hint=-1;v.aid='';v.failed=false;v.focus=-1;v.pulse=0;
    if(!room){v.labels=[];v.cursor=1;return;}
    v.labels=vaultActions(v.id,room);v.board=room.init.slice();
    for(const key of v.moves){
      const next=+key<v.labels.length&&!v.failed?vaultStep(v.id,room,v.board,+key):null;
      if(!next||vaultSolved(v.id,room,next)){
        v.moves='';v.board=room.init.slice();v.failed=false;break;
      }
      v.board=next;
      if(v.id==='city'&&(next[1]===-2||next[0]>room.goal))v.failed=true;
    }
    // Une marche au miroir peut emprisonner les deux reflets. Laisser toujours une issue.
    if(v.moves&&['palace','city','marsh'].includes(v.id)&&!v.failed)v.failed=!vaultRoute(v.id,room,v.board);
    if(v.moves.length>=64)v.failed=true;
    v.cursor=v.failed?v.labels.length:Math.min(v.cursor,v.labels.length-1);
  }
  saveVault(){
    const v=this.vault;
    this.state.vaults??={};
    if(v.room<3)this.state.vaults[v.id]={room:v.room,moves:v.moves};
    else delete this.state.vaults[v.id];
    v.saveFailed=!this.saveGame(false);
  }
  leaveVault(){
    if(this.mode!=='vault')return;
    delete this.state.flags.vault_inside;
    this.saveVault();
    this.vault=null;this.mode='playing';audio.cue('select');
  }
  vaultHint(){
    if(this.mode!=='vault'||this.vault.room===3||this.vault.failed)return -1;
    const v=this.vault,path=vaultRoute(v.id,this.vaultRoom(),v.board);
    return path?Number(path[0]):-1;
  }
  vaultTool(tool){
    if(this.mode!=='vault')return;
    const v=this.vault;
    if(tool==='exit'){this.leaveVault();return;}
    if(v.room===3){
      if(tool!=='again')return;
      v.room=0;v.reward=false;
    }else if(tool==='hint'){
      v.hint=this.vaultHint();
      v.aid=v.hint===-1?'Impasse. Revenez en arrière ou reprenez la salle.':'Indice · Essayez '+v.labels[v.hint]+'.';
      if(v.hint!==-1)v.cursor=v.hint;
      this.announce(v.aid);audio.cue('select');return;
    }else if(tool!=='reset'&&tool!=='undo')return;
    v.moves=tool==='undo'?v.moves.slice(0,-1):'';
    v.cursor=0;this.rebuildVault();
    v.message=tool==='undo'?'Retour au geste précédent.':'La salle est prête.';
    this.saveVault();audio.cue('select');
  }
  vaultAction(index){
    if(this.mode!=='vault')return;
    const v=this.vault,{id}=v,room=this.vaultRoom();
    if(!room||!Number.isInteger(index)||index<0||index>=v.labels.length)return;
    if(v.failed){audio.cue('error');return;}
    const next=vaultStep(id,room,v.board,index);
    v.cursor=index;v.message='';v.aid='';v.hint=-1;
    if(!next){
      v.message=id==='marsh'?'Le canal est à sec ou le bassin est plein.':'Les murs bloquent les deux visages.';
      audio.cue('error');return;
    }
    if(vaultSolved(id,room,next)){
      v.room++;v.moves='';v.cursor=0;
      if(v.room===3){
        if(!this.state.flags['vault_'+id]){
          this.state.flags['vault_'+id]=true;
          this.player.shards+=2;v.reward=true;
        }
        audio.cue('victory');
      }else{
        v.message='Passage ouvert · « '+room.name+' »';audio.cue('pickup');
      }
      this.rebuildVault();
    }else{
      v.moves+=index;
      this.rebuildVault();v.focus=index;v.pulse=.47;
      if(v.failed)audio.cue('error');
      else if(id==='city')audio.tone([222,360,479][index],.32,'sine',.13,-16);
      else audio.cue(id==='forge'?'heavy':'select');
    }
    this.saveVault();
  }
  vaultButtons(){
    const v=this.vault,tools=v.room===3?
      [['again','Rejouer'],['exit','Sortir']]:
      [['undo','Annuler'],['reset','Réinitialiser'],['hint','Indice'],['exit','Sortir']];
    const row=(n,w,x,y,h)=>({x:x+n*w+4,y,w:w-8,h});
    const buttons=v.labels.map((label,i)=>({...row(i,736/v.labels.length,504,413,97),label,action:i}));
    tools.forEach(([tool,label],i)=>buttons.push({...row(i,1180/tools.length,50,612,82),label,tool}));
    return buttons;
  }
  pressVault(button){
    if(button.tool)this.vaultTool(button.tool);
    else this.vaultAction(button.action);
  }
  updateVault(dt){
    const v=this.vault;
    this.state.playtime+=dt;
    v.pulse=Math.max(0,v.pulse-dt);
    if(input.actionPressed('pause')||input.gpPressed.has(1)){this.leaveVault();return;}
    const list=this.vaultButtons();
    if(input.pointer.clicked||input.pointer.moved){
      const i=list.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(i>=0){
        v.cursor=i;
        if(input.pointer.clicked){this.pressVault(list[i]);return;}
      }
    }
    if(input.actionPressed('power')){this.vaultTool(v.room===3?'again':'hint');return;}
    const step=input.directionPressed('left','up')||input.gpPressed.has(14)||input.gpPressed.has(12)?-1:
      input.directionPressed('right','down')||input.gpPressed.has(15)||input.gpPressed.has(13)?1:0;
    if(step){v.cursor=(v.cursor+step+list.length)%list.length;audio.cue('move');}
    if(input.actionPressed('interact')||input.actionPressed('attack'))this.pressVault(list[v.cursor]);
  }
  aftermathProgress(){
    const done=REGIONS.filter(id=>dawnAvailable(this.state,id)&&this.state.flags['dawn_'+id]).length;
    return {done,total:REGIONS.length};
  }
  aftermathHint(id=this.map?.id){
    if(!DAWN[id]||!dawnAvailable(this.state,id))return '';
    if(this.state.flags['dawn_'+id])return DAWN[id].name+' · Repos';
    const tasks=dawnTasks(this.state,id);
    if(id==='marsh'&&tasks.length>1)return 'Crapaud · Roseaux '+(3-tasks.length)+'/3 · '+tasks[0].hint.split(' · ')[1];
    return tasks[0].hint;
  }
  // Rafraîchir les seuls objets du chantier préserve le portail, le joueur et le terrain déjà réparé.
  refreshAftermath(){
    this.map.entities=this.map.entities.filter(e=>e.id!=='dawn_return'&&!['refuge','neighbor','dawn'].includes(e.type));
    buildAftermath(this.map,this.state);
    this.lastInteract=null;this.interactPrompt='';
    if(this.state.flags['dawn_'+this.map.id])this.scene=null;
  }
  aftermathStory(id){
    const flags=this.state.flags,decision=this.houseDecision(),job=DAWN[id];
    const lines=[job[this.state.ending]];
    if(id==='forest'&&flags.dawn_forest_route)lines.push(flags.dawn_forest_south?
      'À la troisième souche les racines font un toit. Les plus petits y attendent la fin de l’orage.':
      'Suivez les traces au milieu de la clairière. Quand la foudre tombe, j’y cours avec les derniers voyageurs.');
    if(id==='archives'&&flags.dawn_archives)lines.push(flags.dawn_archives_loan?
      'Rayon des emprunteurs. La fiche du Prince porte enfin une date de retour. Il reste une place pour son empreinte.':
      'Rayon des auteurs. Sur la première page, un enfant a dessiné sa main et écrit « moi ».');
    if(decision){
      const named=decision==='public';
      const trail={
        hub:named?'Sur chaque doublure je brode Éloi, le nom du Guetteur.':'Treize petits points dans la doublure. Les gens de la rue sauront les lire.',
        city:named?'La loge donne sur le chemin du poste. Tout le monde y lit Éloi, même ceux qui portent l’uniforme.':'La loge est à l’abri des murs de la place. Dehors, nous ignorons toujours le nom du Guetteur.',
        forest:named?'Nous avons donné le nom d’Éloi à la traversée.':'Treize nœuds, aucun nom. Les gens du carillon m’ont appris ce signe.',
        marsh:named?'J’ai noté Éloi au bas de la liste des sauveteurs.':'Quelqu’un de la Cité nous envoie des bandes de tissu sans signature.',
        forge:named?'Le nom d’Éloi figure sur le bronze des nouvelles cloches.':'La dernière cloche n’a pas de marque. Le fondeur a tenu parole.',
        archives:named?'Éloi, guetteur. Pour une fois, la cote du livre me suffit pour retrouver un homme.':'La fiche de la rue effacée restera sous pli. Même moi, je ne peux pas la consulter.',
        palace:named?'Sous le premier miroir, un nom demeure. Éloi.':'Au pied du premier miroir une fenêtre éclaire une rue qui n’a pas de nom.'
      };
      lines.push(trail[id]);
    }
    return lines;
  }
  interactAftermath(e){
    const id=this.map.id,job=DAWN[id];
    if(!dawnAvailable(this.state,id)||!this.map.entities.includes(e))return;
    if(e.type==='refuge'&&e.built){
      // Le refuge est utilisable autant de fois que souhaité, sans repayer le chantier.
      this.player.hp=this.player.maxHp;this.player.stability=this.player.maxStability;
      this.player.poison=0;
      this.state.checkpoint={mapId:id,x:e.x,y:e.y};
      const saved=this.saveGame(false);
      this.spawnRing(e.x,e.y,'#ffdb85',100);
      this.startDialogue(e.name,[job.result,saved?
        'Vie et stabilité restaurées. Votre prochain réveil aura lieu ici.':
        'Vie et stabilité restaurées. Le navigateur n’a pas pu enregistrer ce refuge.']);
      return;
    }
    if(e.type==='neighbor'||e.type==='refuge'){
      const lines=e.built?this.aftermathStory(id):[job.intro,this.aftermathHint(id)+'.'];
      if(e.built)lines.push(job.result,'La maison vous est ouverte. Vous pouvez vous y reposer et y reprendre votre voyage.');
      this.startDialogue(e.name,lines);
      return;
    }

    const {step}=e,p=this.player;
    if(step.mask!==p.mask){
      this.startDialogue(job.person,[job.intro,`Ici, il faut revêtir le visage « ${MASKS[step.mask].name} ». Puis revenez à ce repère.`]);
      return;
    }
    if(step.power){
      if(!p.canAct()||p.dashTimer>0||p.powerCD>0){this.toast('Attendez que le don soit prêt.');return;}
      p.power();
      if(p.powerCD<=0)return;
    }
    const finish=(choice=0)=>{
      // Ne jamais capturer l’ancien objet flags, remplacé par la sauvegarde de mise en veille.
      if(this.map.id!==id||!this.map.entities.includes(e)||this.state.flags['dawn_'+id])return;
      const flags=this.state.flags;
      if(step.choice&&id==='forest'&&choice===2)flags.dawn_forest_south=true;
      if(step.choice&&id==='archives'&&choice===2)flags.dawn_archives_loan=true;
      const steps=job.branches?.[this.state.ending]||job.steps;
      const built=step.key===steps[steps.length-1].key;
      if(built){
        flags['dawn_'+id]=true;
        this.player.shards++;
      }else flags[e.id]=true;
      this.refreshAftermath();
      const saved=this.saveGame(false);
      const lines=[];
      if(!step.choice)lines.push(step.line);
      if(built){
        const house=this.map.entities.find(item=>item.type==='refuge');
        const {done,total}=this.aftermathProgress();
        this.spawnRing(house.x,house.y,'#ffda80',110);audio.cue('victory');
        lines.push(job.result,`${job.name} · +1 éclat. Refuges ouverts ${done}/${total}. Reposez-vous au bâtiment pour y fixer votre réveil.`);
        if(id==='palace')lines.push('Le portail au nord du trône vous ramènera à l’Atelier.');
        if(done===total)lines.push('Les sept refuges brillent ensemble. La Tisseuse a laissé une bobine pour vous.');
      }else{
        this.spawnRing(e.x,e.y,'#c4f8e6',60);audio.cue('pickup');
        lines.push(this.aftermathHint(id)+'.');
      }
      if(!saved)lines.push('Sauvegarde impossible. Gardez cette partie ouverte pour réessayer.');
      this.startDialogue(job.person,lines);
    };
    if(step.choice){
      this.startChoice(job.name.toUpperCase(),step.line,[
        {title:'ATTENDRE',text:'Laisser la décision ouverte et revenir plus tard.'},...step.choice
      ],index=>{this.mode='playing';if(index>0)finish(index);});
    }else finish();
  }
  drawAftermath(){
    if(!dawnAvailable(this.state,this.map.id))return;
    const id=this.map.id,flags=this.state.flags;
    ctx.save();
    // Planches posées au niveau du sol sur les nouveaux passages, avec traverses et rivets.
    const span=id==='forest'?[16,flags.dawn_forest_south?16:12,5]:
      id==='marsh'?[15,12,8]:id==='forge'?[29,14,3]:id==='archives'?[29,14,1]:null;
    if(span&&flags['dawn_'+id]){
      const [tx,ty,length]=span;
      for(let i=0;i<length*3;i++){
        const x=tx*TILE+i*TILE/3,y=ty*TILE;
        ctx.fillStyle=i%2?'#845b3c':'#70523b';ctx.fillRect(x,y,TILE/3-1,TILE);
        ctx.fillStyle='#ffdc8d';ctx.fillRect(x+5,y+4,2,2);ctx.fillRect(x+5,y+34,2,2);
        if(id==='forest'&&i%2===0){
          ctx.fillStyle='#d9c7aa';ctx.beginPath();ctx.ellipse(x+6,y+16+(i%4)*4,2,4,1.3,0,TAU);ctx.fill();
        }
      }
      ctx.fillStyle='#d8a85f';
      for(const dy of [1,37])ctx.fillRect(tx*TILE,ty*TILE+dy,length*TILE,2);
    }
    for(const e of this.map.entities){
      if(e.type==='dawn')this.glow(e.x,e.y,66,'#ffca65',this.reducedMotion?.33:.33+.07*Math.sin(this.time*2));
      if(e.type==='refuge'&&e.built)this.glow(e.x,e.y-16,123,'#ffc06c',.44);
    }
    ctx.restore();
  }
  drawAftermathEntity(e){
    const id=this.map.id;
    if(e.type==='house'&&this.houseDecision()&&art.rebirth?.naturalWidth){
      ctx.save();
      if(this.player.y<e.y+2&&Math.abs(this.player.x-e.x)<51&&e.y-this.player.y<115)ctx.globalAlpha=.35;
      this.glow(e.x,e.y-16,86,'#ffb438',.43);
      paint('rebirth',7,e.x-70,e.y-117,140,140);ctx.restore();
      return true;
    }
    if(e.type!=='neighbor'&&e.type!=='refuge'&&e.type!=='dawn')return false;
    const i=REGIONS.indexOf(id);
    ctx.save();ctx.translate(e.x,e.y);
    ctx.fillStyle='#09071499';ctx.beginPath();ctx.ellipse(0,14,e.type==='refuge'?55:20,9,0,0,TAU);ctx.fill();
    if(e.type==='refuge'){
      if(this.player.y<e.y+3&&Math.abs(this.player.x-e.x)<63&&e.y-this.player.y<130)ctx.globalAlpha=.38;
      if(e.built){
        if(!paint('rebirth',i,-78,-132,156,156)&&!paint('monuments',i*2,-66,-110,132,132)){
          ctx.fillStyle='#594336';ctx.fillRect(-42,-53,84,66);
          ctx.fillStyle=THEMES[id].accent;
          ctx.beginPath();ctx.moveTo(-54,-53);ctx.lineTo(0,-98);ctx.lineTo(54,-53);ctx.fill();
          for(const x of [-32,18])ctx.fillRect(x,-39,14,20);
          ctx.fillStyle='#201824';ctx.fillRect(-11,-31,22,44);
        }
        // Les doubles fanions, le montant de bois et le sceau identifient les trois mondes.
        ctx.fillStyle='#7c583c';ctx.fillRect(46,-62,3,78);
        if(this.state.ending==='libre'){
          for(const [dy,color] of [[0,'#e3ac6f'],[16,'#a8e1de']]){
            ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(48,-62+dy);ctx.lineTo(73,-56+dy);ctx.lineTo(48,-51+dy);ctx.fill();
          }
        }else if(this.state.ending==='sans_masque'){
          ctx.fillStyle='#e2b374';ctx.fillRect(37,-54,22,6);ctx.fillRect(37,-41,22,6);
        }else{
          ctx.fillStyle='#eac78b';ctx.beginPath();ctx.arc(48,-54,10,0,TAU);ctx.fill();
          ctx.fillStyle='#74324a';ctx.beginPath();ctx.arc(48,-54,6,0,TAU);ctx.fill();
        }
        // La place partage une plaque gravée, la porte laisse sur chaque enseigne treize points discrets.
        const decision=this.houseDecision();
        if(decision){
          ctx.fillStyle='#251829';ctx.fillRect(-33,-23,66,21);
          ctx.strokeStyle='#e7c68c';ctx.lineWidth=1;ctx.strokeRect(-33,-23,66,21);
          ctx.fillStyle='#ffdea2';ctx.textAlign='center';ctx.font='bold 14px Georgia';
          if(decision==='public')ctx.fillText('ÉLOI',0,-8);
          else for(let j=0;j<13;j++)ctx.fillRect(-25+j*4,-16+(j%2)*3,2,6);
        }
        ctx.fillStyle='#fff0c1';ctx.font='bold 17px Georgia';ctx.textAlign='center';ctx.fillText('✦',0,16);
      }else{
        paint('ornaments',i*2,-31,-42,62,62);
        ctx.strokeStyle='#c39862';ctx.lineWidth=4;
        ctx.beginPath();ctx.moveTo(-36,13);ctx.lineTo(-36,-20);ctx.lineTo(0,-46);ctx.lineTo(36,-20);ctx.lineTo(36,13);ctx.stroke();
        ctx.beginPath();ctx.moveTo(-42,-15);ctx.lineTo(42,-15);ctx.stroke();
      }
    }else if(e.type==='neighbor'){
      const lift=this.reducedMotion?0:Math.sin(this.time*2.7+e.tx)*1.5;
      const weaver=e.look==='weaver';
      if(!paint(weaver?'foes':'items',weaver?15:NPC_FRAMES.indexOf(e.look),-32,-45+lift,64,64))this.drawNPC({...e,x:0,y:0});
      ctx.font='bold 17px Georgia';ctx.fillStyle='#a5efed';ctx.textAlign='center';ctx.fillText('◆',0,-48);
    }else{
      const y=this.reducedMotion?0:Math.sin(this.time*2.7)*3;
      ctx.translate(0,y);ctx.lineWidth=2;ctx.strokeStyle='#ffdc87';ctx.fillStyle='#181529e8';
      ctx.beginPath();ctx.arc(0,-9,21,0,TAU);ctx.fill();ctx.stroke();
      this.drawMaskIcon(e.step.mask,0,-9,16);
      if(id==='marsh'&&e.step.key!=='aveu'){
        ctx.fillStyle='#fff0c2';ctx.textAlign='center';ctx.font='bold 20px Georgia';
        ctx.fillText({cercle:'○',trait:'│',lune:'☾'}[e.step.key],0,-36);
      }
    }
    ctx.restore();
    return true;
  }

  houseDecision(){
    const flags=this.state.flags;
    return flags.house13_public?'public':flags.house13_private?'private':null;
  }
  interactHouse(e){
    const {flags,collected,ending}=this.state;
    const decision=this.houseDecision(),door=e.type==='house';
    if(decision){
      const named=decision==='public';
      if(!door){
        this.startDialogue(e.name,[named?
          'Les enfants épellent le nom gravé au pied du carillon. « É-lo-i. C’est lui qui a sauvé la rue ? »':
          'La pierre est vierge. Un carré de lumière, au nord-ouest de la place, vous indique où le billet est arrivé.']);
        return;
      }
      const lines=[named?
        'Une voyageuse lit le nom sur la place. « Éloi… J’étais dans cette rue quand il a donné l’alarme. »':
        'Le nom d’Éloi est gravé au revers de la porte. Dehors, une voyageuse demande encore qui a sonné l’alarme.'];
      // Rejouer une fin change le sort des masques, jamais l’inscription.
      if(ending==='libre')lines.push(
        'Deux volontaires se passent le masque à la porte. La file s’allonge le temps de compter les clés.',
        'La voyageuse retrousse ses manches. « Je prends la garde du matin. L’après-midi, je dors enfin. »');
      if(ending==='sans_masque')lines.push(
        'Une poignée de bois remplace l’emblème. Il faut trois essais à la voyageuse pour lever le loquet.',
        'Elle prend la main d’un enfant. « Place ta paume ici. Surtout, n’attends pas la cloche. »');
      if(ending==='gardien')lines.push(
        'Par décret du trône, le masque peut refuser son porteur. Il se ferme au nez du garde. La Sentinelle ouvre pour entendre son appel.',
        'La voyageuse passe devant lui. « Je vous ai attendu longtemps. Aujourd’hui, c’est à vous d’attendre. »');
      this.startDialogue(e.name,lines);
      return;
    }

    if(!flags.boss_city||!collected.city_mem_1||!flags.echo_city){
      const clue=door?'La fenêtre est noire. Sous la porte, une fente de la largeur d’un billet.':
        collected.city_mem_1?'La corde effilochée cède à peine. Le Guetteur a dû trouver un autre moyen de sonner.':
        'Douze cordes sont hors de portée. Une treizième pend à hauteur de votre main.';
      const next=!flags.boss_city?'Les bottes du Maréchal résonnent encore à l’est. Personne n’ose répondre.':
        !collected.city_mem_1?'Un livre luit au nord de la Contrebandière. Cherchez-y le souvenir du Guetteur.':
        'La Sentinelle, près du mur à l’ouest, reconnaîtra le Garde-Cloche. Demandez-lui ce qu’elle a entendu.';
      this.startDialogue(e.name,[clue,next]);
      return;
    }

    const ring=this.player.mask==='garde';
    if(!ring&&this.player.mask!=='corneille'){
      this.startDialogue(e.name,['Le Garde-Cloche peut faire sonner la place. La Corneille peut glisser un billet sous la porte.']);
      return;
    }
    this.startChoice('LA TREIZIÈME MAISON',ring?
      'Le Garde-Cloche peut rendre son nom à Éloi. Toute la Cité saura quelle rue il a sauvée. La Corneille pourrait garder le secret.':
      'La Corneille peut confier le nom d’Éloi aux seuls habitants de la maison. Le Garde-Cloche pourrait le faire entendre à toute la Cité.',[
      {title:'ATTENDRE',text:'Revenir plus tard ou changer de masque.'},
      ring?{title:'SONNER',text:'Graver le nom sur la place publique. Ce choix est définitif.'}:
        {title:'GLISSER LE BILLET',text:'Inscrire le nom au revers de la porte. Ce choix est définitif.'}
    ],index=>{
      this.mode='playing';
      if(index!==1||this.houseDecision())return;
      // Une sauvegarde de mise en veille peut avoir remplacé l’état depuis l’ouverture du choix.
      this.state.flags[ring?'house13_public':'house13_private']=true;
      this.saveGame(false);
      if(dawnAvailable(this.state,'city'))this.refreshAftermath();
      if(ring){
        audio.tone(486,1.3,'sine',.14,-3);
        audio.tone(1126,.53,'sine',.055,-6);
      }else audio.noise(.26,.08,2850);
      const house=this.map.entities.find(item=>item.id==='house13');
      this.spawnRing(house.x,house.y,'#f3d59b',100);
      this.startDialogue('La treizième maison',[ring?
        'Au treizième coup, quelqu’un crie « Éloi ! ». Une main grave son nom au pied du carillon.':
        'Le billet disparaît sous la porte. De l’autre côté, une pointe grave quatre lettres dans le bois. Éloi.',
        'La fenêtre sans numéro s’allume au nord-ouest de la place. Une voix vous invite à la porte.']);
    });
  }
  interact(e){
    audio.cue('talk');
    if(e.local){this.meetLocal(e);return;}
    if(e.id==='company'){this.openCompanions();return;}
    if(e.pledge){this.interactPledge(e);return;}
    if(e.type==='revers'){this.openRevers(e);return;}
    if(e.type==='vault'){this.openVault(e);return;}
    if(e.type==='dawn'||e.type==='neighbor'||e.type==='refuge'){this.interactAftermath(e);return;}
    if(e.id==='theatre'){this.openEchoes();return;}
    if(e.type==='npc'){this.interactNPC(e);return;}
    if(e.type==='cord'||e.type==='house'){this.interactHouse(e);return;}
    if(e.type==='portal'){
      let ok=true;
      if(e.requires==='all_sigils')ok=this.player.sigils.length>=5&&this.state.flags.boss_archives;
      else if(e.requires)ok=!!this.state.flags[e.requires];
      if(!ok){
        const msg=e.requires==='all_sigils'?'Le portail exige les cinq Sceaux Primordiaux.':'Le fil de ce portail n’est pas encore recousu.';
        this.startDialogue('Portail assoupi',[msg]);return;
      }
      audio.cue('portal');this.enterMap(e.target);return;
    }
    if(e.type==='shrine'){this.map.entities=this.map.entities.filter(item=>item!==e);this.unlockMask(e.mask);return;}
    if(e.type==='chest'){
      if(this.state.collected[e.id])return;
      if(e.requires&&this.player.mask!==e.requires){this.toast(`Ce coffre reconnaît ${MASKS[e.requires].name}`,'#e07b7b');audio.cue('error');return;}
      this.state.collected[e.id]=true;e.collected=true;this.player.shards+=e.amount||3;this.player.heal(1);
      if(e.id==='city_chest_crow')carve(this.map,18,15,2,1);
      this.spawnBurst(e.x,e.y,'#e8c77c',20,170);this.toast(`Coffre : +${e.amount||3} éclats`,'#e8c77c');audio.cue('pickup');this.saveGame(false);return;
    }
    if(e.type==='loom'){
      if(this.player.unlocked.length<=1){this.startDialogue('Métier de couture',['Aucun masque ne peut encore être éveillé.']);return;}
      this.upgradeIndex=0;this.mode='upgrade';return;
    }
    if(e.type==='savepoint'){
      this.player.hp=this.player.maxHp;this.player.stability=this.player.maxStability;this.state.checkpoint={mapId:this.map.id,x:this.player.x,y:this.player.y};
      if(this.state.cycle&&!this.state.flags.eclipse_bound&&this.eclipseProgress().done===6){this.bindEclipseThreads();return;}
      this.saveGame(true);this.spawnRing(e.x,e.y,'#e8c77c',100);return;
    }
    if(e.type==='sigilPedestal'){this.startDialogue(`Sceau de ${e.sigil}`,[`Le Sceau de ${e.sigil} répond aux autres fragments déjà cousus dans votre âme.`]);return;}
    if(e.type==='endingPedestal')this.startEndingChoice();
  }
  journalText(memoryId){
    const id=memoryId.split('_')[0];
    const echo=this.state.flags['echo_'+id]&&WITNESSES[id]?.[2];
    let note='';
    if(id==='city'&&echo){
      const decision=this.houseDecision();
      note=decision==='public'?'Éloi a retrouvé son nom sur la place.':decision==='private'?'Seule la treizième maison connaît le nom d’Éloi.':'Une corde attend au centre de la place.';
    }
    const restored=this.state.flags['dawn_'+id]&&DAWN[id]?.name;
    return [MEMORY_LORE[memoryId].text,echo,note,restored].filter(Boolean).join('   ◆   ');
  }
  interactNPC(e){
    if(e.eclipse){this.readEclipseThread(e);return;}
    if(e.id==='tisseuse'&&dawnAvailable(this.state,'hub')){
      const {done,total}=this.aftermathProgress();
      const lines=[...e.lines,`Refuges ouverts · ${done}/${total}. Les habitants ont marqué leurs chantiers dans l’Atlas. Reposez-vous dans leur maison pour y fixer votre réveil.`];
      if(this.state.cycle){
        const missing=Object.entries(ECLIPSE).filter(([id])=>!this.state.flags['eclipse_'+id]);
        if(missing.length){
          const regions=this.atlasRegions();
          const hints=missing.map(([id,t])=>regions.find(r=>r.id===id).title+' · '+t.hint);
          for(let i=0;i<hints.length;i+=2)lines.push('Fils de l’ombre · '+(6-missing.length)+'/6. '+hints.slice(i,i+2).join('. ')+'.');
        }else lines.push(this.state.flags.eclipse_bound?'Le miroir vous rend votre vrai visage.':'Les six fils attendent devant le miroir de l’Atelier.');
      }
      if(done===total){
        lines.push('Sur le métier, une bobine relie les sept refuges. « Cette dernière boucle, c’est à vous de la défaire. »');
        if(this.state.flags.dawn_thread)lines.push('Au bout du fil libre, une place pour votre nom. Vous pouvez aussi la laisser vide.');
      }
      this.startDialogue(e.name,lines,()=>{
        if(done===total&&!this.state.flags.dawn_thread){
          this.state.flags.dawn_thread=true;this.saveGame(false);this.toast('Le fil reste libre.','#ffdb85');
        }
      });
      return;
    }
    const m=this.player.mask;
    const id=this.map.id,witness=WITNESSES[id],memory=id+'_mem_1';
    if(witness&&e.id===witness[0]&&this.state.flags['boss_'+id]){
      const [_,mask,echo]=witness;
      if(!this.state.collected[memory]){
        this.startDialogue(e.name,['Le gardien est tombé. Un livre luit encore ici. Retrouvez-le et je vous dirai ce qui manque à son histoire.']);
      }else if(m!==mask){
        this.startDialogue(e.name,[`Ce souvenir cherche un visage. Revenez avec le masque « ${MASKS[mask].name} ».`]);
      }else{
        const lines=[echo];
        if(id==='city'){
          const decision=this.houseDecision();
          if(decision==='public')lines.push('Éloi. Même les enfants connaissent son nom, maintenant. J’espère que les officiers ont oublié le chemin de sa rue.');
          else if(decision==='private')lines.push('Douze coups. J’ai entendu un volet s’ouvrir à la place du treizième. Je garderai ça pour moi.');
          else lines.push('Douze coups pour les douze maisons. Le dernier, je le compte dans ma tête.',
            'Le Guetteur s’appelait Éloi. Au carillon, à l’est, le Garde peut sonner son nom. La Corneille, elle, sait écrire.');
        }
        this.startDialogue(e.name,lines,()=>{
          if(this.state.flags['echo_'+id])return;
          this.state.flags['echo_'+id]=true;
          this.toast('Une voix rejoint le journal','#f3d59b');this.saveGame(false);
        });
      }
      return;
    }
    if(!e.dynamic){this.startDialogue(e.name,e.lines||['Le masque ne répond pas.']);return;}
    let lines=[];
    if(e.dynamic==='cityGate')lines=m==='garde'?
      ['Capitaine… votre visage est enregistré. La porte vous reconnaîtra.','Ne laissez pas le Maréchal entendre votre véritable voix.']:
      ['Halte. Seuls les officiers de la Cloche peuvent franchir le mur militaire.','Le sanctuaire du Garde se trouve dans les faubourgs.'];
    if(e.dynamic==='crowGuild'){
      if(m==='corneille'){
        lines=this.state.flags.crow_reward?['Toujours les mêmes plumes. Toujours une autre personne dessous.']:[
          'Cette démarche… ces serres… La Corneille est revenue.',
          'Prenez ceci avant que les cloches ne comprennent la supercherie.'
        ];
        if(!this.state.flags.crow_reward){this.state.flags.crow_reward=true;this.player.shards+=4;this.saveGame(false);}
        if(!this.state.collected.city_chest_crow)lines.push('Au sud, visez la herse devant le coffre. Gardez ces plumes, avancez et lancez une ruée. Je vous attends ici.');
        const decision=this.houseDecision();
        if(decision==='public')lines.push('Toute la place connaît son nom. Si des uniformes se pointent, fais le guet pour la treizième maison.');
        else if(decision==='private')lines.push('Laisse le nom de côté. Dis-moi seulement si tu vois de la lumière.');
        else lines.push('Compte les portes sur la place. J’en connais treize. Pour la dernière, glisse un billet sous la porte. Évite la cloche.');
      }else lines=['Je ne parle pas aux visages officiels. Trouvez des plumes, puis revenez.'];
    }
    if(e.dynamic==='forestHint')lines=m==='phalene'?['La lune vous porte. Même le vide devra vous laisser passer.']:['La Phalène dort plus loin. Sa poussière fait naître des chemins au-dessus du ravin.'];
    if(e.dynamic==='marshHint')lines=m==='crapaud'?['Sous l’eau, écoutez les voix séparément. Le Chœur déteste qu’on distingue ses chanteurs.']:['Ces eaux avalent tous les visages, sauf celui du Crapaud des Profondeurs.'];
    if(e.dynamic==='forgeHint')lines=m==='colosse'?['Votre poids peut briser la vieille paroi. Plus loin, seul l’Horloger saura recoudre le gouffre.']:['La forge n’obéit plus aux mains légères. Cherchez un corps de cendre.'];
    if(e.dynamic==='archiveHint')lines=m==='spectre'?['Activez votre Phase obscure devant les cloisons marquées d’un œil. Elles ne retiennent que les corps.']:['Brisez d’abord la serrure avec le Colosse. Le Spectre vous attend derrière les rayonnages.'];
    if(e.dynamic==='palaceHint')lines=['Chaque seuil répète une leçon : identité, ruée, envol, profondeur, force, temps et oubli.','Le Conservateur croit que vos masques sont des chaînes. Faites-en une langue.'];
    this.startDialogue(e.name,lines);
  }
  announce(message) {
    this.accessibilityNotice=String(message||'');
    this.accessibilityNoticeId++;
    this.accessibilityNoticeUntil=performance.now()+3500;
    this.lastAccessibilitySignature='';
  }
  syncAccessibility() {
    if(this.mode==='controls'){this.lastAccessibilitySignature='';this.openSettings();return;}
    if(!screenTitle||!gameStatus||!accessibleActions)return;
    const memories=Object.keys(MEMORY_LORE).filter(id=>this.state.collected[id]);
    const objective=this.map?this.getObjective():'';
    const cue=this.dangerCue();
    const artHint=this.mode==='playing'?this.artHint():'';
    const noticeActive=!!this.accessibilityNotice&&performance.now()<this.accessibilityNoticeUntil;
    const signature=JSON.stringify([
      this.mode==='hours'?[this.hourIndex,this.hourNote,this.state.worldTime,this.songPage,this.songIndex,this.songNote]:null,
      this.mode==='companions'?[this.companyIndex,this.companyNote]:null,
      this.mode==='loom'?[this.loomRow,this.loomFace,this.loomPick,this.loomNote]:null,this.player.duoTime>0,
      this.mode==='talents'?[this.talentIndex,this.talentNote]:null,
      this.mode,this.titleIndex,this.activeCycle,this.cycleIndex,this.cycleNote,this.mapIndex,this.introIndex,this.pauseIndex,this.upgradeIndex,this.choiceIndex,this.journalIndex,
      this.mode==='revers'?this.revers:null,
      this.mode==='vault'?[this.vault.room,this.vault.moves,this.vault.cursor,this.vault.aid,this.vault.message,this.vault.saveFailed]:null,
      this.mode==='echoes'?[this.echoIndex,this.echoBeat]:null,
      this.mode==='gestures'||this.mode==='practice'?[this.gestureIndex,this.practice?.done,this.practice?.room.player.mask,this.practice?.hint]:null,
      this.dialogue?.index,this.maskUnlock?.mask,this.choice?.title,this.victory?.timer<=0,this.ending?.kind,
      this.map?.id,this.lastInteract?.id||this.lastInteract?.type,this.player.mask,shownLife(this.player.hp),Math.floor(this.player.stability/20),this.player.shards,this.player.memories,
      this.player.sigils.join(','),this.player.unlocked.join(','),Object.keys(this.player.upgrades).filter(k=>this.player.upgrades[k]).join(','),
      this.mode==='journal'?this.beastIndex:null,cue?.label,
      memories.join(','),audio.muted,this.hasSave,noticeActive,this.accessibilityNoticeId,cue?.kind,cue?.near,artHint
    ]);
    if(signature===this.lastAccessibilitySignature)return;
    this.lastAccessibilitySignature=signature;

    let title='VEILBOUND';
    let status='';
    const actions=[];
    const add=(label,handler,disabled=false)=>actions.push({label,handler,disabled});
    const titleOptions=this.titleOptions();

    if(this.mode==='title'){
      title='Menu principal';
      status=`Option sélectionnée : ${titleOptions[this.titleIndex]}. ${this.hasSave?'Une progression peut être reprise.':'Aucune progression sauvegardée.'} Son ${audio.muted?'coupé':'activé'}.`;
      titleOptions.forEach(option=>add(option==='CONTINUER'&&this.activeCycle?option+' · '+CYCLES[this.activeCycle]:option,()=>this.activateTitle(option)));
      add(audio.muted?'Activer le son':'Couper le son',()=>{audio.toggle();this.announce(audio.muted?'Son coupé.':'Son activé.');});
    }else if(this.mode==='cycles'){
      title='Nouvelle partie +';
      status=this.cycleNote||this.cycleDetail(this.cycleIndex);
      CYCLES.forEach((name,n)=>add(name+' · '+this.cycleDescription(n),()=>this.selectCycle(n),
        !this.cycleSlots[n]&&!cycleComplete(this.cycleSlots[n-1])));
      add('Retour au titre',()=>this.selectCycle(CYCLES.length));
    }else if(this.mode==='echoes'){
      const scene=this.echoes[this.echoIndex],line=scene.lines[this.echoBeat];
      title='Théâtre des échos · '+scene.title;
      status=line?CAST_NAMES[line[0]]+'. '+line[2]:scene.open?'Scène disponible.':scene.need;
      this.echoButtons().forEach((b,i)=>add(b.label,()=>this.echoAction(i),i===2&&!scene.open));
    }else if(this.mode==='intro'){
      const slide=this.introSlides[this.introIndex];
      title=slide.title;status=slide.text;
      add('Continuer',()=>this.advanceIntro());
      add('Passer l’introduction',()=>this.finishIntro());
    }else if(this.mode==='playing'){
      title=this.map?.title||'Monde Brisé';
      status=`${objective} Visage : ${MASKS[this.player.mask].name}. Vie ${shownLife(this.player.hp)} sur ${this.player.maxHp}. Stabilité ${Math.floor(this.player.stability)} sur ${this.player.maxStability}. ${this.player.sigils.length} Sceaux sur 5.`;
      if(cue)status=cue.label+'. '+cue.action+'. '+status;
      if(this.lastInteract)add(this.interactPrompt||'Interagir',()=>this.interact(this.lastInteract));
      const ally=this.activeCompanion();
      if(ally>=0)status+=' Avec '+COMPANIONS[ally].name+'. '+this.companionBond(ally).next;
      if(artHint)status+=' '+artHint+'.';
      if(this.player.duoTime>0)status+=' Duo prêt. Attaquez pour le déclencher.';
      if(this.bossActive&&this.playerInsideBossArena())status+=' '+this.bossActive.arena.summary()+'.';
      add('Attaquer',()=>{if(this.player.canAct())this.player.attack();});
      add('Utiliser le don',()=>{if(this.player.canAct())this.player.power();});
      add('Esquiver',()=>{if(this.player.canAct())this.player.startDash();});
      if(this.player.unlocked.length>1){
        add('Visage précédent',()=>this.cycleMask(-1));
        add('Visage suivant',()=>this.cycleMask(1));
      }
      add('Ouvrir l’atlas',()=>this.openAtlas());
      add('Mettre en pause',()=>{this.pauseIndex=0;this.mode='pause';audio.cue('select');});
    }else if(this.mode==='dialogue'){
      const line=this.dialogue?.lines[this.dialogue.index]||'';
      title=this.dialogue?.speaker||'Dialogue';status=line;
      add('Continuer le dialogue',()=>this.advanceDialogue());
      add('Fermer le dialogue',()=>this.closeDialogue());
    }else if(this.mode==='maskUnlock'){
      const mask=this.maskUnlock?.mask||'anonyme';
      title='Nouveau visage';status=`${MASKS[mask].name}. ${MASKS[mask].description}`;
      add('Revêtir ce masque',()=>this.acceptMaskUnlock());
      add('Essayer le geste en sécurité',()=>this.openGestures());
    }else if(this.mode==='gestures'){
      const step=GESTURES[this.gestureIndex];
      title='Les sept gestes · '+this.practiceScore();
      status=step.name+'. '+MASKS[step.mask].name+'. '+this.gestureInfo(this.gestureIndex);
      GESTURES.forEach((g,i)=>add(g.name+' · '+MASKS[g.mask].name+(this.state.flags['practice_'+g.mask]?' · Réussi':''),()=>this.startPractice(i),!this.gestureAvailable(i)));
      add('Retour',()=>this.leaveGestures());
    }else if(this.mode==='practice'){
      const {room,step,hint,done}=this.practice;
      title='Entraînement · '+step.name;
      status=MASKS[room.player.mask].name+'. '+hint;
      if(!done){
        add('Porter '+MASKS[step.mask].name,()=>room.switchMask(step.mask));
        add('Utiliser le don',()=>room.player.power());
      }
      add('Recommencer le geste',()=>this.startPractice(this.gestureIndex));
      if(done)add(this.practiceNext(),()=>this.advancePractice());
      add('Liste des gestes',()=>this.showGestures());
    }else if(this.mode==='pause'){
      title='Pause';status=`Temps de jeu : ${this.formatTime(this.state.playtime)}. Défaites : ${this.state.deaths||0}.`;
      const stats=this.progress();
      status+=' '+CYCLES[this.state.cycle]+'. Atlas '+stats.done+' sur '+stats.total+'. '+
        this.extraProgress().map(([name,n,total])=>name+' '+n+' sur '+total+', '+this.completion(n,total)).join('. ')+'.';
      this.pauseOptions().forEach(option=>add(option,()=>this.activatePauseOption(option)));
      add('Compagnons',()=>this.openCompanions());
      add('Les Heures de Velmora',()=>this.openHours());
      add('Les sept gestes · '+this.practiceScore(),()=>this.openGestures());
    }else if(this.mode==='hours'&&this.songPage!=null){
      title='Carillons du ciel · '+this.atlasRegions()[this.songPage].title;
      const list=this.songButtons();
      status=list[this.songIndex].label+'. '+this.songNote;
      list.forEach((b,i)=>add(b.label,()=>this.playBell(i)));
    }else if(this.mode==='hours'){
      title='Les Heures de Velmora';
      add('Écouter les carillons',()=>this.openChimes());
      status=this.hourSummary();
      if(!this.canWait())status+=' Attente impossible ici.';
      this.hourButtons().forEach((b,i)=>add(i?'Attendre · '+b.label:'Retour à la pause',()=>this.hourAction(i),!!i&&!this.canWait()));
    }else if(this.mode==='companions'){
      const {c,bond,active,detail}=this.companionInfo();
      title='Compagnons · '+c.name;
      status=c.role+'. Affinité '+bond.rank+' sur 4. '+(active?'En équipe. ':'')+c.skill+' toutes les '+String(bond.delay).replace('.',',')+' secondes. '+c.aid+' Relais en frappant une cible sous deux visages en trois secondes. '+c.relay+'. '+detail+' '+c.quest+'. '+bond.next+' '+this.companyNote;
      COMPANIONS.forEach((ally,index)=>add(ally.name,()=>this.browseCompany(index)));
      this.companyButtons().forEach((b,index)=>add(b.label,()=>this.companyAction(index),!!b.disabled));
    }else if(this.mode==='loom'){
      const {row,face,items,current,value,name,details,lock}=this.loomInfo();
      title='Équipement · '+MASKS[MASK_ORDER[face]].name;
      status=LOOM_ROWS[row]+' · '+name+'. '+details+' '+lock+' '+this.loomNote+
        ' Don puis attaque sous '+(items[2]===4?'4':'2,4')+' secondes. Coût supplémentaire de '+(items[2]===8?8:12)+' en stabilité.';
      LOOM_ROWS.forEach((label,i)=>add(label,()=>this.browseLoom(i,0)));
      add('Choix précédent',()=>this.browseLoom(row,-1));
      add('Choix suivant',()=>this.browseLoom(row,1));
      add('Équiper',()=>this.equipLoom(),!row||!!lock||value===current);
      add('Revenir à la pause',()=>this.leaveLoom());
      add('Talents de '+MASKS[MASK_ORDER[face]].name,()=>this.openTalents());
    }else if(this.mode==='talents'){
      const {mask,budget,points,path,name,description,active,lock}=this.talentInfo();
      title='Talents · '+MASKS[mask].name;
      const todo=TRIALS.filter((_,i)=>!this.state.flags[trialKey(mask,i)]);
      status='Maîtrise '+budget+' sur 4. Points libres '+points+'. '+path.name+'. '+name+'. '+description+' '+
        (active?'Acquis. ':'')+lock+' '+this.talentNote+(todo.length?' Épreuves restantes. '+todo.join('. '):'');
      TALENTS[mask].forEach((branch,b)=>branch.nodes.forEach(([label],i)=>
        add(branch.name+' · rang '+(i+1)+' · '+label,()=>this.pickTalent(b*3+i))));
      add(active?'Retirer un point':'Apprendre ce talent',()=>this.assignTalent(),!!lock);
      add('Retour à l’équipement',()=>this.leaveTalents());
    }else if(this.mode==='credits'){
      title='Crédits';status=`VEILBOUND version ${GAME_VERSION}. Jeu navigateur autonome sans dépendance d’exécution.`+' '+VOICE_CREDITS.join('. ');
      add('Revenir',()=>{this.mode=this.returnMode;audio.cue('select');});
    }else if(this.mode==='upgrade'){
      const list=this.player.unlocked.filter(mask=>mask!=='anonyme');
      const selected=list[this.upgradeIndex];
      title='Métier d’éveil';
      status=selected?`${MASKS[selected].name}. ${this.player.upgrades[selected]?'Déjà éveillé.':'Coût : 5 éclats.'} Vous possédez ${this.player.shards} éclats.`:'Aucun masque ne peut encore être éveillé.';
      list.forEach(mask=>add(`${MASKS[mask].name}${this.player.upgrades[mask]?' — éveillé':''}`,()=>{this.upgradeIndex=list.indexOf(mask);this.purchaseUpgrade(mask);},!!this.player.upgrades[mask]));
      add('Revenir au monde',()=>{this.mode='playing';});
    }else if(this.mode==='journal'&&this.beastIndex!=null){
      const book=this.bestiary(),f=book.pages[this.beastIndex];
      title='Bestiaire des élites';
      status=book.score+'. '+f.region+'. '+(f.known?f.name+'. '+f.lore+' '+f.tactic:'Rencontrez cette élite ou libérez la région.');
      book.pages.forEach((v,i)=>add((i+1)+' · '+v.region+' · '+(v.known?v.name:'À découvrir'),()=>this.showBestiary(i)));
      add('Retour aux souvenirs',()=>this.showBestiary(null));
    }else if(this.mode==='journal'){
      const selected=memories[this.journalIndex];
      title='Souvenirs';
      status=selected?`${MEMORY_LORE[selected].title}. ${this.journalText(selected)}`:'Aucun souvenir n’a encore été retrouvé.';
      memories.forEach((id,index)=>add(MEMORY_LORE[id].title,()=>{this.journalIndex=index;audio.cue('select');}));
      add('Bestiaire des élites · '+this.bestiary().score,()=>this.showBestiary());
      add('Revenir à la pause',()=>{this.mode='pause';});
    }else if(this.mode==='revers'){
      const v=this.revers,site=REVERS[v.id],list=this.reversButtons(),info=this.reversInfo();
      title='Les Revers du ciel · '+site.name;
      const board=site.names.map((name,k)=>name+' '+this.reversValue(k).replace('→','objectif')).join('. ');
      const selected=list[v.cursor];
      status=[info.count,info.detail,v.won?site.gift:board,info.note,selected.label,selected.detail].filter(Boolean).join('. ');
      list.forEach((b,i)=>{if(!v.won||i===7)add([b.label,b.detail].filter(Boolean).join(' · '),()=>this.reversAction(i));});
    }else if(this.mode==='vault'){
      title=VAULTS[this.vault.id].name;
      status=this.vaultDescription();
      this.vaultButtons().forEach(b=>add(b.label,()=>this.pressVault(b),this.vault.failed&&b.action!==undefined));
    }else if(this.mode==='map'){
      const stats=this.progress(),region=this.atlasRegions()[this.mapIndex];
      title='Atlas de Velmora';
      status=`${stats.done} étapes sur ${stats.total}. ${region.title}. ${this.regionInfo(region)}. ${this.regionHint(region)} ${objective}`;
      status+=' '+this.atlasDetails(stats).map(([name,n,total])=>name+' '+n+' sur '+total+', '+this.completion(n,total)).join('. ')+'.';
      status+=' '+this.reversPlace(region.id)+'. '+this.reversProgress().done+' médaillons sur sept.';
      status+=' Caveaux '+this.vaultProgress().done+' sur 6. '+this.vaultInfo(region.id);
      if(this.state.cycle)status+='. '+this.threadHint(region.id);
      this.atlasRegions().forEach((r,i)=>add(r.title,()=>this.selectRegion(i)));
      add('Fermer la carte',()=>{this.mode='playing';audio.cue('select');});
    }else if(this.mode==='bossIntro'){
      title='Gardien du Sceau';status=this.bossIntro?.enemy?.name||'Un gardien approche.';
      if(this.bossIntro)status+=' '+this.bossIntro.enemy.arena.summary()+'. Brisez les socles et marchez sur trois losanges pour gagner une couronne.';
      add('Passer la présentation',()=>this.updateBossIntro(3));
    }else if(this.mode==='victory'){
      title=this.victory?.mapId==='palace'?'Le trône est vide':'Sceau primordial recousu';
      status='Cinq éclats reçus, vie restaurée. '+(this.victory.saved?'Progression sauvegardée.':'Sauvegarde impossible.');
      if(this.victory.trophy)status+=' Couronne acquise. Stabilité maximale +3.';
      if(this.victory?.timer<=0)add('Continuer',()=>this.continueVictory());
    }else if(this.mode==='choice'){
      title=this.choice?.title||'Choix';status=`${this.choice?.text||''} Option sélectionnée : ${this.choice?.options[this.choiceIndex]?.title||''}.`;
      this.choice?.options.forEach((option,index)=>add(`${option.title} — ${option.text}`,()=>this.selectChoice(index)));
    }else if(this.mode==='ending'){
      title=this.ending?.title||'Conclusion';status=this.ending?.text||'';
      add('Retourner dans le monde',()=>this.returnFromEnding());
    }else if(this.mode==='gameover'){
      title='Le visage se fissure';status='L’Anonyme se recoud au dernier point de couture sauvegardé.';
      add('Recommencer au point de couture',()=>this.restartArea());
      add('Quitter au titre',()=>{this.mode='title';this.map=null;});
    }

    if(noticeActive)status=`${status} ${this.accessibilityNotice}`.trim();
    const help=document.getElementById('game-help');
    if(help)help.textContent=`Flèches pour naviguer, Entrée pour confirmer, Échap pour revenir. Attaque ${input.label('attack')}, don ${input.label('power')}, esquive ${input.label('dash')}, interaction ${input.label('interact')}. Atlas ${input.label('map')}, pause ${input.label('pause')}, son ${input.label('mute')}.`;
    screenTitle.textContent=title;
    gameStatus.textContent=status||'Jeu prêt.';
    canvas.setAttribute('aria-label',`Zone de jeu VEILBOUND — ${title}`);
    const focus=accessibleActions.contains?.(document.activeElement)?document.activeElement.textContent:null;
    accessibleActions.replaceChildren();
    for(const action of actions){
      const button=document.createElement('button');
      button.type='button';button.textContent=action.label;button.disabled=action.disabled;
      button.addEventListener('click',()=>{audio.ensure();action.handler();this.lastAccessibilitySignature='';});
      accessibleActions.append(button);
    }
    if(focus){
      const available=[...accessibleActions.children].filter(b=>!b.disabled);
      (available.find(b=>b.textContent===focus)||available[0]||canvas).focus?.({preventScroll:true});
    }
  }
  getObjective(){
    if(!this.map)return'';
    const id=this.map.id;
    if(dawnAvailable(this.state,id)){
      const restored=this.aftermathProgress();
      if(restored.done===restored.total)return this.state.flags.dawn_thread?'Sept refuges ouverts · Revoir les habitants.':'Sept refuges · Revoir la Tisseuse à l’Atelier.';
      if(this.state.flags['dawn_'+id])return `Refuges ${restored.done}/7 · Voir les chantiers dans l’Atlas.`;
      return this.aftermathHint(id);
    }
    if(id==='hub'){
      if(!this.state.flags.boss_city)return'Traverser le portail de la Cité des Cloches.';
      if(!this.state.flags.boss_forest)return'Rejoindre la Forêt Renversée.';
      if(!this.state.flags.boss_marsh)return'Explorer les Marais aux Mille Reflets.';
      if(!this.state.flags.boss_forge)return'Entrer dans la Forge des Géants.';
      if(!this.state.flags.boss_archives)return'Retrouver le Sceau du Nom dans les Archives.';
      if(!this.state.flags.finalDefeated)return'Ouvrir le Palais avec les cinq Sceaux.';
      return'Le monde attend le prochain visage que vous choisirez.';
    }
    if(id==='city'&&this.state.flags.boss_city&&!this.houseDecision()){
      if(!this.state.collected.city_mem_1)return'Facultatif · Livre au nord de la Contrebandière.';
      if(!this.state.flags.echo_city)return'Facultatif · Parler à la Sentinelle en Garde.';
      return'Facultatif · Carillon à l’est, en Garde ou Corneille.';
    }
    if(this.state.flags[`boss_${id}`]||id==='palace'&&this.state.flags.finalDefeated)return'Retourner à l’Atelier par un portail cousu.';
    const maskNeed={city:'garde',forest:'phalene',marsh:'crapaud',forge:'colosse',archives:'spectre'}[id];
    if(maskNeed&&!this.player.unlocked.includes(maskNeed))return`Trouver le masque : ${MASKS[maskNeed].name}.`;
    if(id==='forge'&&!this.player.unlocked.includes('horloger'))return'Trouver l’Horloger Fendu au-delà du mur de cendre.';
    if(id==='palace')return'Franchir les sept seuils et vaincre le Conservateur.';
    return 'Vaincre '+(BOSS_INFO[id]?.name||'le gardien').replace(/^L/,'l')+'.';
  }

  render(){
    ctx.setTransform(this.resolution,0,0,this.resolution,0,0);ctx.globalAlpha=1;ctx.clearRect(0,0,W,H);
    if(this.mode==='title'){this.renderTitle();return;}
    if(this.mode==='cycles'){this.renderCycles();return;}
    if(this.mode==='intro'){this.renderIntro();this.renderToasts();return;}
    if(this.mode==='echoes'){this.renderEchoes();return;}
    if(this.mode==='companions'){this.renderCompanions();return;}
    if(this.mode==='hours'){this.renderHours();return;}
    if(this.mode==='gestures'){this.renderGestures();return;}
    if(this.mode==='practice'){this.renderPractice();return;}
    if(this.mode==='controls'){this.renderTitleBackground();this.renderControls();return;}
    if(this.mode==='credits'&&this.returnMode==='title'){this.renderTitleBackground();this.renderCredits();return;}
    if(this.mode==='revers'){this.renderRevers();return;}
    if(this.mode==='vault'){this.renderVault();return;}
    if(this.mode==='map'){this.renderMapOverlay();return;}
    if(this.mode==='pause'){this.renderPause();this.renderToasts();return;}
    if(this.mode==='loom'){this.renderLoom();return;}
    if(this.mode==='talents'){this.renderTalents();return;}
    if(this.mode==='ending'){this.renderEnding();return;}
    if(this.mode==='journal'){this.renderJournal();return;}
    // Le carton opaque couvre la totalité du monde, y compris les passes GPU.
    if(this.mode==='bossIntro'){this.renderBossIntro();return;}
    if(this.map&&this.mode==='dialogue'&&this.dialogue)this.dialogueBackdrop();
    else if(this.map)this.renderWorld();else this.renderTitleBackground();
    if(this.mode==='dialogue')this.renderDialogue();
    if(this.mode==='maskUnlock')this.renderMaskUnlock();
    if(this.mode==='credits')this.renderCredits();
    if(this.mode==='upgrade')this.renderUpgrade();
    if(this.mode==='victory')this.renderVictory();
    if(this.mode==='choice')this.renderChoice();
    if(this.mode==='gameover')this.renderGameOver();
    if(['upgrade','maskUnlock','ending','choice'].includes(this.mode))this.renderToasts();
  }
  renderTitleBackground(){
    if(paint('title',0,0,0,W,H))return;
    const motionTime=this.reducedMotion?0:this.time;
    const g=ctx.createRadialGradient(W*.5,H*.42,20,W*.5,H*.42,650);g.addColorStop(0,'#242033');g.addColorStop(.55,'#0c0a13');g.addColorStop(1,'#030306');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.save();ctx.globalAlpha=.18;
    for(let i=0;i<18;i++){
      const a=i*TAU/18+motionTime*.025;const r=240+70*Math.sin(i*2.1);const x=W/2+Math.cos(a)*r,y=H/2+Math.sin(a)*r*.48;
      this.drawMaskIcon(MASK_ORDER[i%MASK_ORDER.length],x,y,36+8*Math.sin(motionTime+i),.7);
    }
    ctx.restore();
    for(let i=0;i<45;i++){
      const x=(hash2(i,3)*W+motionTime*(8+hash2(i,7)*12))%W,y=hash2(i,9)*H;
      ctx.fillStyle=`rgba(232,199,124,${.05+hash2(i,4)*.12})`;ctx.fillRect(x,y,1.5,1.5);
    }
  }
  cycleDetail(n){
    if(n===CYCLES.length)return 'Revenir au menu principal.';
    if(!n)return 'La première histoire de Velmora. Tous les choix, coffres et refuges de cette campagne sont conservés.';
    const saved=this.cycleSlots[n];
    const intro=saved ? 'Reprendre ici. ' : cycleComplete(this.cycleSlots[n-1]) ? 'Créer cette partie. ' : 'Partie verrouillée. ';
    const rate='Vie des gardiens +'+(n*12)+' %. ';
    const found=saved?'Fils de l’ombre '+eclipseCount(saved)+'/6. ':'Six fils de l’ombre à découvrir. ';
    return intro+rate+found+['','Un dernier rituel change chaque duel.','Le dernier rituel revient tous les deux motifs.','Le dernier rituel revient après chaque motif.'][n];
  }
  renderCycles(){
    const n=this.cycleIndex,large=input.largeText||input.touchCapable;
    const slot=this.cycleSlots[n];
    ctx.save();ctx.textAlign='left';
    const index=n>0&&n<CYCLES.length?Math.min(slot?.player.sigils.length||0,5):0;
    paint('world',n>0&&n<CYCLES.length?index+1:0,0,0,W,H);
    ctx.fillStyle='#060510cc';ctx.fillRect(0,0,W,H);
    ctx.font=large?'bold 41px Georgia':'bold 37px Georgia';ctx.fillStyle='#ffdda1';
    ctx.fillText('Nouvelle partie +',67,74);
    ctx.font=large?'26px Georgia':'22px Georgia';ctx.fillStyle='#e7d4be';
    ctx.fillText('Chaque partie garde sa propre sauvegarde.',68,116,1120);
    this.filament(62,140,1150);
    this.cycleRects=CYCLES.map((name,i)=>{
      const r={x:62,y:165+104*i,w:578,h:94},selected=i===n;
      const available=!!this.cycleSlots[i]||cycleComplete(this.cycleSlots[i-1]);
      ctx.fillStyle=selected?'#53333b':'#161221ed';ctx.fillRect(r.x,r.y,r.w,r.h);
      ctx.strokeStyle=selected?'#ffcd72':'#5c4858';ctx.lineWidth=selected?2:1;
      ctx.strokeRect(r.x,r.y,r.w,r.h);
      ctx.font=large?'bold 30px Georgia':'bold 26px Georgia';
      ctx.fillStyle=available?'#ffdfaa':'#d0bacc';
      ctx.fillText((selected?'◆   ':'◇   ')+name,r.x+20,r.y+38,r.w-50);
      ctx.font=large?'26px Georgia':'21px Georgia';ctx.fillStyle='#eee6dc';
      ctx.fillText(this.cycleDescription(i),r.x+61,r.y+75,r.w-78);
      return r;
    });
    this.cycleRects.push({x:62,y:589,w:578,h:83});
    this.menuLine('RETOUR AU TITRE',n===CYCLES.length,this.cycleRects.at(-1));
    this.panel(679,165,531,508,.78);
    this.glow(944,299,170,'#a256df',.45);
    if(!n||n===CYCLES.length||!paint('eclipse',index,820,171,248,248))this.drawMaskIcon('anonyme',944,296,111);
    this.filament(734,422,426);ctx.textAlign='center';
    ctx.fillStyle=this.cycleNote?'#ffae9f':'#ffe4be';ctx.font=large?'28px Georgia':'23px Georgia';
    const lines=wrapText(ctx,this.cycleNote||this.cycleDetail(n),467);
    lines.forEach((s,i)=>ctx.fillText(s,944,468+i*(large?33:29),473));
    ctx.restore();
  }
  renderTitle(){
    ctx.save();
    if(!paint('dusk',0,0,0,W,H))this.renderTitleBackground();
    const shade=ctx.createLinearGradient(0,0,850,0);
    shade.addColorStop(0,'rgba(2,9,13,.74)');shade.addColorStop(.6,'rgba(2,10,16,.47)');shade.addColorStop(1,'rgba(2,9,14,0)');
    ctx.fillStyle=shade;ctx.fillRect(0,0,850,H);
    this.drawDrift('#ffd88b',68,0,0);
    ctx.textAlign='left';ctx.shadowColor='#080611';ctx.shadowBlur=14;
    const foil=ctx.createLinearGradient(0,106,0,194);
    foil.addColorStop(0,'#e1b36e');foil.addColorStop(.5,'#fff5dc');foil.addColorStop(1,'#dea656');
    ctx.fillStyle=foil;ctx.font='90px Georgia';ctx.letterSpacing='5px';
    ctx.fillText('VEILBOUND',68,186,603);
    ctx.fillStyle='#ffe1a3';ctx.font='20px Georgia';ctx.letterSpacing='5.4px';
    ctx.fillText('LES VISAGES DU MONDE BRISÉ',79,234,590);
    ctx.letterSpacing='0px';ctx.shadowBlur=0;
    this.filament(76,264,464);
    const opts=this.titleOptions();
    this.menuRects=opts.map((option,i)=>{
      const r={x:60,y:(opts.length>4?284+i*63:300+i*70),w:455,h:62};
      const label=option==='CONTINUER'&&this.activeCycle?option+' · '+CYCLES[this.activeCycle]:option;
      this.menuLine(label,i===this.titleIndex,r);
      return r;
    });
    ctx.fillStyle='#edd19b';ctx.font='18px Georgia';ctx.letterSpacing='1px';
    ctx.fillText(audio.muted?'Son coupé':'Son activé',112,652);
    if(!input.touchCapable){ctx.fillStyle='#dbccb7';ctx.font='16px Georgia';ctx.fillText('[ '+input.label('mute')+' ]',235,651);}
    for(let i=0;i<5;i++){
      const t=this.reducedMotion?0:this.time;
      const h=audio.muted?2:5+Math.abs(Math.sin(t*2+i*2))*13;
      ctx.fillStyle='#e7bb72';ctx.fillRect(78+i*5,645-h/2,2,h);
    }
    ctx.textAlign='right';ctx.fillStyle='#eee3cf';ctx.font='16px Georgia';ctx.shadowBlur=5;ctx.fillText('v'+GAME_VERSION,W-36,H-28);
    ctx.restore();
  }
  filament(x,y,width){
    const g=ctx.createLinearGradient(x,0,x+width,0);
    g.addColorStop(0,'#c89c5100');g.addColorStop(.48,'#ecbc72');g.addColorStop(1,'#c89c5100');
    ctx.save();ctx.fillStyle=g;ctx.fillRect(x,y,width,1);
    ctx.translate(x+width/2,y);ctx.rotate(Math.PI/4);ctx.strokeStyle='#c48c45';ctx.strokeRect(-6,-6,12,12);
    ctx.fillStyle='#ffe6a2';ctx.fillRect(-3,-3,6,6);ctx.restore();
  }
  menuLine(option,active,r){
    ctx.save();ctx.translate(r.x,r.y);ctx.textAlign='left';
    if(active){
      const g=ctx.createLinearGradient(0,0,r.w,0);
      g.addColorStop(0,'#daa1560a');g.addColorStop(.18,'#daa15647');g.addColorStop(1,'#daa15600');
      ctx.fillStyle=g;ctx.fillRect(0,0,r.w,r.h);ctx.globalAlpha=.35;
      ctx.fillStyle='#eab870';ctx.fillRect(22,0,r.w*.57,1);ctx.fillRect(22,r.h-1,r.w*.57,1);ctx.globalAlpha=1;
    }
    ctx.shadowColor='#070608';ctx.shadowBlur=6;
    ctx.fillStyle=active?'#ffe6a4':'#ede7d9';ctx.font=active?'bold 23px Georgia':'22px Georgia';ctx.letterSpacing='2px';
    ctx.fillText(option,56,r.h/2+8,r.w-64);
    ctx.translate(24,r.h/2);ctx.rotate(Math.PI/4);
    if(active){ctx.shadowColor='#ffd270';ctx.shadowBlur=12;ctx.fillRect(-5,-5,10,10);ctx.strokeStyle='#ffda8b';ctx.strokeRect(-9,-9,18,18);}
    else{ctx.strokeStyle='#d5aa6f';ctx.strokeRect(-3,-3,6,6);}
    ctx.restore();
  }
  drawDrift(color,count,x,y){
    const t=this.reducedMotion?0:this.time;
    ctx.save();ctx.fillStyle=color;
    for(let i=0;i<count;i++){
      const seed=hash2(i,82),depth=hash2(i,7),r=.65+depth*1.55;
      const xx=((seed*W+Math.sin(i+t*.42)*28-x*depth) % W+W)%W;
      const yy=((hash2(i,58)*H-t*(9+depth*23)-y*depth)%H+H)%H;
      ctx.globalAlpha=.23+depth*.45+.17*Math.sin(i+t*2);
      ctx.fillRect(xx,yy,r,r*(i%6?1:2.1));
    }
    ctx.restore();
  }
  // Vignettes peintes et éléments animés séparés. Le texte ne dépend jamais du son.
  stageMotes(t,rows,tone){
    if(this.reducedMotion)return;
    ctx.save();ctx.globalCompositeOperation='screen';
    for(let i=0;i<rows;i++){
      const depth=.35+hash2(i,1);
      const x=(W*hash2(i,3)+t*depth*17+10*Math.sin(i+t))%(W+40);
      const y=431-((497*hash2(i,5)+t*depth*27)%481);
      ctx.globalAlpha=clamp(.24+.27*Math.sin(t*1.6+i)+depth*.24,0,.92);
      ctx.fillStyle=tone;ctx.fillRect(x,y,1+depth,1+depth);
      if(i%7===0)this.glow(x,y,11,tone,.71);
    }
    ctx.restore();
  }
  stageFace(actor,mood,x,y,size,elapsed){
    let frame=mood;
    if(!this.reducedMotion){
      // Prise de parole, pause, réaction. Les poses sont peintes séparément.
      const duration=clamp((this.spokenLine()?.text?.length||12)/14,1.3,12);
      if(elapsed<.24)frame=0;
      else if(elapsed<duration){
        const beat=elapsed%2.85;
        if(beat<.43)frame=1;
        else if(beat<.74)frame=0;
        else if(beat<1.46)frame=mood;
        else if(beat<2.1)frame=1;
        else frame=mood===1?0:mood;
      }else if(frame===1)frame=0;
      const voiced=this.voice.speaking();
      if(voiced!==null)frame=voiced?1:mood===1?0:mood;
    }
    if(!paint('cast',actor*4+frame,x,y,size,size))paint('voices',[0,7,2,1][actor],x,y,size,size);
  }
  renderEchoes(){
    const scene=this.echoes[this.echoIndex],beat=this.echoBeat,play=beat>=0;
    const t=this.reducedMotion?0:this.echoTime,large=input.largeText||input.touchCapable;
    const entry=scene.lines[beat],actor=entry?.[0]??scene.lines[0][0];
    const right=actor===1||actor===3;
    const accent=['#ffdc96','#ffd88e','#c3c0ff','#ffe4b9'][actor];
    ctx.save();ctx.fillStyle='#080811';ctx.fillRect(0,0,W,H);
    if(!scene.open)ctx.globalAlpha=.22;
    paint('echoes',scene.background,0,-80,W,H);
    ctx.globalAlpha=1;
    const veil=ctx.createLinearGradient(0,0,0,588);
    veil.addColorStop(0,'#030611e6');veil.addColorStop(.24,'#05041119');
    veil.addColorStop(.58,'#09081926');veil.addColorStop(.84,'#090815ed');veil.addColorStop(1,'#080811');
    ctx.fillStyle=veil;ctx.fillRect(0,0,W,H);
    if(scene.open){
      this.stageMotes(t,55,accent);
      this.glow(510+Math.sin(t*.86)*175,271,232,accent,.13);
    }
    ctx.textAlign='left';ctx.fillStyle='#ffdc96';ctx.font='bold 22px Georgia';ctx.letterSpacing='3px';
    ctx.fillText('THÉÂTRE DES ÉCHOS',53,59);
    ctx.textAlign='right';ctx.letterSpacing='0px';ctx.fillStyle='#fff3d3';ctx.font=large?'28px Georgia':'23px Georgia';
    ctx.fillText(play?scene.title+'   ·   '+(beat+1)+' / '+scene.lines.length:
      this.echoes.filter(s=>s.open).length+' / '+this.echoes.length+' scènes révélées',1227,59,790);
    if(play){
      const size=313,x=right?914:53,y=248;
      const textX=right?56:410;
      ctx.save();
      const f=ctx.createLinearGradient(x,y,x+size,y+size);
      f.addColorStop(0,'#ffecb7');f.addColorStop(.48,'#70523b');f.addColorStop(1,accent);
      ctx.fillStyle=f;ctx.fillRect(x-4,y-4,size+8,size+8);
      this.stageFace(actor,entry[1],x,y,size,t);
      ctx.strokeStyle='#ffdf967d';ctx.lineWidth=1.5;ctx.strokeRect(x+6,y+6,size-12,size-12);
      ctx.restore();
      ctx.textAlign='left';ctx.font='bold 35px Georgia';ctx.fillStyle=accent;
      ctx.shadowColor='#080514';ctx.shadowBlur=6;ctx.fillText(CAST_NAMES[actor],textX,404);
      this.filament(textX,420,810);
      ctx.fillStyle='#fff4dd';ctx.font=large?'33px Georgia':'29px Georgia';
      const lines=wrapText(ctx,entry[2],805);
      lines.forEach((s,i)=>ctx.fillText(s,textX,470+i*(large?41:37),805));
    }else{
      ctx.textAlign='center';ctx.font='21px Georgia';ctx.fillStyle='#ffdfa1';ctx.letterSpacing='3px';
      ctx.fillText('TABLEAU   '+String(this.echoIndex+1).padStart(2,'0'),640,409);
      ctx.letterSpacing='0px';ctx.font='bold 49px Georgia';ctx.fillStyle='#fff3d7';ctx.fillText(scene.title,640,470,1160);
      ctx.font=large?'30px Georgia':'25px Georgia';ctx.fillStyle='#e7d4be';
      ctx.fillText(scene.open?scene.lines.length+' répliques   ·   '+[...new Set(scene.lines.map(l=>CAST_NAMES[l[0]]))].join(' et '):scene.need,640,519,1170);
      for(let i=0;i<this.echoes.length;i++){
        const d=640+(i-3.5)*39;
        ctx.save();ctx.translate(d,563);ctx.rotate(Math.PI/4);ctx.strokeStyle=this.echoes[i].open?'#ddbb7a':'#67594b';
        ctx.strokeRect(-6,-6,12,12);
        if(this.echoIndex===i){ctx.fillStyle='#ffdda5';ctx.fillRect(-8,-8,16,16);}
        ctx.restore();
      }
    }
    this.echoButtons().forEach((r,i)=>{
      const active=i===2&&scene.open;
      ctx.fillStyle=active?'#442b28':'#151322';ctx.fillRect(r.x,r.y,r.w,r.h);
      ctx.strokeStyle=active?'#edc586':'#615148';ctx.strokeRect(r.x,r.y,r.w,r.h);
      ctx.textAlign='center';ctx.fillStyle=active?'#ffe9b0':'#efe7dc';
      ctx.font=large?'bold 30px Georgia':'bold 25px Georgia';ctx.fillText(r.label,r.x+r.w/2,r.y+52,r.w-20);
    });
    ctx.restore();
  }
  renderIntro(){
    const slide=this.introSlides[this.introIndex];
    ctx.save();ctx.fillStyle='#0a0811';ctx.fillRect(0,0,W,H);
    if(!paint('cinema',this.introIndex,0,0,W,426))this.drawIntroIcon(slide.icon,W/2,220,95);
    const actor=this.introIndex===1?1:0;
    this.stageMotes(this.voice.elapsed,42,actor?'#ffbf57':'#fdeaa9');
    if(art.cast?.naturalWidth&&this.introIndex!==2){
      const size=164,x=42,y=246;
      ctx.fillStyle='#0c0812';ctx.fillRect(x-6,y-6,size+12,size+12);
      this.stageFace(actor,[2,1,0,3][this.introIndex],x,y,size,this.voice.elapsed);
      ctx.strokeStyle='#e7c587';ctx.strokeRect(x-3,y-3,size+6,size+6);
    }
    ctx.fillStyle='#cca369';ctx.fillRect(0,425,W,2);ctx.textAlign='center';
    ctx.fillStyle='#f4cf90';ctx.font='bold 34px Georgia';ctx.fillText(slide.title,W/2,486);
    ctx.fillStyle='#f3e8d8';ctx.font=input.largeText?'34px Georgia':'26px Georgia';
    wrapText(ctx,slide.text,input.largeText?1150:1010).forEach((line,i)=>ctx.fillText(line,W/2,542+i*(input.largeText?41:35)));
    ctx.fillStyle='#d3c3b9';ctx.font=input.largeText?'27px Georgia':'20px Georgia';
    const prompt=input.touchCapable?'Touchez pour continuer':input.label('interact')+' / A pour continuer   •   Échap pour passer';
    ctx.fillText(`${this.introIndex+1} / ${this.introSlides.length}    ◆    ${prompt}`,W/2,668);
    ctx.restore();
  }
  drawIntroIcon(kind,x,y,s){
    ctx.save();ctx.translate(x,y);ctx.strokeStyle='#e8c77c';ctx.fillStyle='rgba(232,199,124,.09)';ctx.lineWidth=3;ctx.shadowColor='#e8c77c';ctx.shadowBlur=18;
    if(kind==='mask'){this.drawMaskIcon('anonyme',0,0,s*.65,1);ctx.restore();return;}
    if(kind==='crack'){
      ctx.beginPath();ctx.arc(0,0,s*.6,0,TAU);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-15,-55);ctx.lineTo(5,-18);ctx.lineTo(-8,8);ctx.lineTo(22,55);ctx.stroke();
    }
    if(kind==='crown'){
      ctx.beginPath();ctx.moveTo(-65,35);ctx.lineTo(-50,-35);ctx.lineTo(-18,5);ctx.lineTo(0,-55);ctx.lineTo(22,5);ctx.lineTo(52,-35);ctx.lineTo(65,35);ctx.closePath();ctx.fill();ctx.stroke();
    }
    if(kind==='thread'){
      ctx.beginPath();ctx.arc(-30,0,34,0,TAU);ctx.arc(30,0,34,0,TAU);ctx.stroke();ctx.beginPath();ctx.moveTo(-70,0);ctx.bezierCurveTo(-20,-80,25,80,70,0);ctx.stroke();
    }
    ctx.restore();
  }
  // Une seule carte précalculée à la fois. Les portes, les dégâts et l'eau restent dynamiques.
  prepareScene(){
    if(this.scene||!art.floors?.naturalWidth||!art.walls?.naturalWidth)return;
    const {w,h,id}=this.map,region=REGIONS.indexOf(id);
    const base=document.createElement('canvas');
    base.width=w*TILE;base.height=h*TILE;
    const b=base.getContext('2d',{alpha:false});
    if(!b)return;
    const props=[],lights=[];
    const put=(tx,ty,index,size,key='monuments',color=null)=>{
      const x=(tx+.5)*TILE,y=(ty+1)*TILE;
      props.push({x,y,index,size,key});
      if(color)lights.push({x,y:y-size*.43,color,r:Math.max(66,size*.91)});
    };
    const pool=(x,y,r,c)=>{
      const g=b.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,c.slice(0,7)+'00');
      b.fillStyle=g;b.fillRect(x-r,y-r,2*r,2*r);
    };
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const tile=this.tileAt(x,y);
      texture('floors',region,x*TILE,y*TILE,b);
      b.fillStyle='coa'.includes(tile)?'#ffcd8b0d':'#06061733';b.fillRect(x*TILE,y*TILE,TILE,TILE);
    }
    for(let i=0;i<w;i++){
      pool(hash2(i,28)*base.width,hash2(i,11)*base.height,115+hash2(i,4)*153,
        i%3?'#01011261':THEMES[id].accent+'2a');
    }
    if(id==='hub'){
      const rug=b.createLinearGradient(697,0,863,0);
      rug.addColorStop(0,'#1c102476');rug.addColorStop(.48,'#812e48a8');rug.addColorStop(1,'#1c102476');
      b.fillStyle=rug;b.fillRect(697,338,166,534);
      for(const x of [701,707,852,858]){
        b.fillStyle='#ffcb7485';b.fillRect(x,338,1,534);
        for(let y=365;y<858;y+=23)b.fillRect(x-1,y,3,3);
      }
      for(const r of [77,106,120,125]){
        b.strokeStyle='#ffcc704b';b.beginPath();b.ellipse(780,707,r*1.14,r*.85,0,0,TAU);b.stroke();
      }
      for(let i=0;i<48;i++){
        const a=i*TAU/48;
        b.strokeStyle=i%4?'#ffcd6866':'#ffce87bf';b.beginPath();
        b.moveTo(780+124*Math.cos(a),707+93*Math.sin(a));b.lineTo(780+137*Math.cos(a),707+102*Math.sin(a));b.stroke();
      }
      for(const x of [15,22])for(const y of [8,14])put(x,y,1,126,'monuments','#eaa34d');
      for(const x of [7,11,27,31])for(const y of [10,17])put(x,y,1,95,'monuments','#ffc067');
      for(const x of [6,12,16,22,26,32])put(x,20,1,135,'monuments','#ffad60');
      for(const x of [9,29])for(const y of [7,14])put(x,y,0,120);
      for(const x of [14,24])put(x,4,0,148);
      for(const x of [16.4,21.6])for(const y of [14.5,17.4,20.5])put(x,y,0,44,'ornaments','#ffb54d');
      put(19,8,0,156);lights.push({x:780,y:700,color:'#8ecfff',r:192});
    }
    if(id==='city'){
      for(const x of [5,10,16,22])for(const y of [7,19])put(x,y,14,135);
      for(const x of [13,38])for(const y of [9,16])put(x,y,3,119);
      for(const x of [25,33])for(const y of [5,17])put(x,y,2,144);
    }
    const colors=['#ffc278','#ffb263','#bfff7c','#6dfbdd','#ff702e','#af8dff','#ffdb84'];
    const propSize=[0,0,145,145,124,110,126][region];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(this.tileAt(x,y)!=='#')continue;
      const px=x*TILE,py=y*TILE;
      const edge=this.tileAt(x,y+1)!=='#',rim=this.tileAt(x,y-1)!=='#';
      if(edge||rim){
        const top=edge?py+39:py+1,to=edge?top+33:top-16;
        const g=b.createLinearGradient(0,top,0,to);
        g.addColorStop(0,'#03020cbd');g.addColorStop(1,'#09071700');
        b.fillStyle=g;b.fillRect(px,top,TILE,to-top);
      }
      if(!x||!y||x>=w-1||y>=h-1||id==='hub')continue;
      const n=hash2(x,y,region);
      const corner=(this.tileAt(x-1,y)!=='#'||this.tileAt(x+1,y)!=='#')&&
        (this.tileAt(x-1,y)==='#'||this.tileAt(x+1,y)==='#');
      if(propSize&&(corner&&(edge||rim)||!edge&&!rim&&y%7===1)){
        put(x,y,region*2+Number(n>.51),Math.round(propSize*(.78+n*.32)));
      }else if((edge||rim)&&n>.68||!edge&&!rim&&y%7===4){
        const lit=n>.83;
        put(x,y,region*2+Number(lit),lit?62:42,'ornaments',lit?colors[region]:null);
      }
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(this.tileAt(x,y)!=='#')continue;
      const px=x*TILE,py=y*TILE;
      texture('walls',region,px,py,b);
      b.fillStyle='#0a091a40';b.fillRect(px,py,TILE,TILE);
      if(this.tileAt(x,y+1)!=='#'){
        const g=b.createLinearGradient(0,py+27,0,py+40);
        g.addColorStop(0,'#17111d66');g.addColorStop(1,'#080612f5');
        b.fillStyle=g;b.fillRect(px,py+27,TILE,13);
        b.fillStyle=THEMES[id].accent+'ab';b.fillRect(px,py+26,TILE,1);
      }
      if(this.tileAt(x,y-1)!=='#'){b.fillStyle='#ffebb74a';b.fillRect(px,py,TILE,2);}
      for(const side of [-1,1])if(this.tileAt(x+side,y)!=='#'){
        b.fillStyle=side<0?'#ead9af46':'#0e071ea8';b.fillRect(px+(side<0?0:36),py,4,TILE);
      }
    }
    // Le sceau de l'arène est gravé dans le sol et mis en cache avec les dalles.
    if(this.map.bossArena){
      const a=this.map.bossArena,r=a.w*.41;
      b.save();b.translate(a.x+a.w/2,a.y+a.h/2);
      b.strokeStyle=THEMES[id].accent;b.globalAlpha=.36;b.lineWidth=1.5;
      for(const radius of [r*.37,r*.44,r*.87,r*.94,r]){
        b.beginPath();b.arc(0,0,radius,0,TAU);b.stroke();
      }
      const points=region===1?13:region+5;
      for(let j=0;j<points;j++){
        b.beginPath();b.moveTo(0,-r*.44);
        b.bezierCurveTo(-r*.21,-r*.58,-r*.12,-r*.75,0,-r*.87);
        b.bezierCurveTo(r*.12,-r*.75,r*.21,-r*.58,0,-r*.44);b.stroke();
        b.fillStyle='#ffde9a';b.fillRect(-2,-r,4,.065*r);b.rotate(TAU/points);
      }
      b.restore();
    }
    for(const {x,y,r,color} of lights)pool(x,y,r*1.5,color+'4b');
    for(const p of props){
      b.save();b.translate(p.x+6,p.y-4);b.scale(1,.27);
      pool(0,0,p.size*.65,'#040312ed');b.restore();
    }
    const growth=[],water=[];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const tile=this.tileAt(x,y);
      if(tile==='~')water.push({x:x*TILE,y:y*TILE,width:TILE});
      if((region!==2&&region!==3)||tile!=='.')continue;
      const seed=hash2(x,y,region+17);
      if(seed<.63)continue;
      if([this.tileAt(x-1,y),this.tileAt(x+1,y),this.tileAt(x,y-1),this.tileAt(x,y+1)].some(t=>t==='#'||t==='~')){
        growth.push({x:x*TILE+6,y:y*TILE+TILE*.72,seed:seed*125});
      }
    }
    // Indexer les dalles animées par ligne. Lire la tuile actuelle au rendu
    // pour tenir compte d'une porte ouverte ou d'un pont réparé.
    const active=this.map.tiles.map(row=>{
      const columns=[];
      for(let x=0;x<row.length;x++)if('VvQ~GCBS!Rr'.includes(row[x]))columns.push(x);
      return columns;
    });
    this.scene={base,props,lights,growth,water,active};
  }
  glow(x,y,r,color,alpha){
    const cache=this.lightTextures??=new Map();
    if(!cache.has(color)){
      const tile=document.createElement('canvas');tile.width=tile.height=192;
      const b=tile.getContext('2d');
      if(!b)return;
      const g=b.createRadialGradient(96,96,0,96,96,96);
      g.addColorStop(0,color);g.addColorStop(1,'transparent');
      b.fillStyle=g;b.fillRect(0,0,192,192);cache.set(color,tile);
    }
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha*=alpha;
    ctx.drawImage(cache.get(color),x-r,y-r,2*r,2*r);ctx.restore();
  }
  drawThread(){
    // Les points intermédiaires suivent les ouvertures de l’Atelier.
    const dest=REGIONS.slice(1).find(id=>!this.state.flags[id==='palace'?'finalDefeated':'boss_'+id]);
    if(!dest)return;
    const portal=this.map.entities.find(e=>e.type==='portal'&&e.target===dest);
    if(!portal)return;
    const {tx,ty}=portal,lane=tx<19?13:25;
    const path=[[19,20],[19,18],[lane,18],[lane,12]];
    if(ty===6)path.push([lane,6]);
    else path.push([tx,12]);
    path.push([tx,ty]);
    const points=path.map(([x,y])=>pos(x,y));
    ctx.save();ctx.beginPath();
    for(let i=0;i<points.length;i++){
      const p=points[i];
      if(!i)ctx.moveTo(p.x,p.y);
      else if(i===points.length-1)ctx.lineTo(p.x,p.y);
      else ctx.arcTo(p.x,p.y,points[i+1].x,points[i+1].y,27);
    }
    ctx.lineWidth=1.5;ctx.strokeStyle='#ffcb6755';ctx.stroke();
    ctx.strokeStyle='#ffdf94d9';ctx.lineWidth=2;ctx.setLineDash([6,14]);
    ctx.lineDashOffset=this.reducedMotion?0:-this.time*20;
    ctx.stroke();ctx.restore();
  }
  // Horloge de la partie. Les pauses figent la pluie et les vaguelettes.
  climate(){
    const region=REGIONS.indexOf(this.map.id),t=this.reducedMotion?0:this.state.playtime;
    const hour=this.hourInfo();
    const rain=['Bruine','Averse','Pluie fine','Pluie chaude'].includes(hour.weather);
    const haze=['Brume','Brouillard','Suie'].includes(hour.weather);
    const weather=['filaments','pluie','feuilles','brume','braises','feuillets','pétales'][region];
    const front=.5-.5*Math.cos(t*TAU/49+region*.68);
    const gust=Math.sin(t*.72+region)+.35*Math.sin(t*2.5);
    const calm=!!this.state.flags['dawn_'+this.map.id];
    const intensity=(.35+.65*front)*(hour.sky===2?1:.8)*(calm?.57:1);
    const wind=this.reducedMotion?0:((region===1||region===3?-1:1)*.52+gust*.48)*intensity;
    return {t,region,weather,wind,intensity,calm,rain,haze,forecast:hour.weather};
  }
  // Une simulation par pas de jeu. Aucun ressort n’avance au rendu, même pendant un reflet.
  updateCloth(dt){
    const p=this.player;
    if(this.reducedMotion){this.fabric=null;return;}
    const f=this.fabric??={x:p.x,y:p.y,hem:0,tip:0,v:0,w:0,rise:0,d:0};
    const speed=dt>0?clamp((f.x-p.x)/(dt*280),-1.6,1.6):0;
    const vertical=dt>0?clamp((f.y-p.y)/(dt*280),-1.6,1.6):0;
    f.x=p.x;f.y=p.y;
    const wind=this.sky?.wind||0;
    const spring=(s,key,d,target,k)=>{
      s[d]+=(k*(target-s[key])-Math.sqrt(k)*1.48*s[d])*h;
      s[key]+=s[d]*h;
    };
    const steps=Math.ceil(Math.min(dt,.1)*90),h=steps?Math.min(dt,.1)/steps:0;
    for(let i=0;i<steps;i++){
      spring(f,'hem','v',speed+wind*.53,155);
      spring(f,'tip','w',f.hem+wind*.24,74);
      spring(f,'rise','d',.8*Math.abs(vertical)+.16*Math.abs(speed)+(p.dashTimer>0?.55:0),106);
      for(const a of this.locals){
        a.locks??={s:0,v:0};
        spring(a.locks,'s','v',wind*4+Math.sin(this.state.playtime*3+a.frame)*.85,64);
      }
      for(const a of this.scene?.growth||[]){
        const dx=a.x+7-p.x,dy=a.y-p.y;
        if(!a.sway&&Math.abs(dx)+Math.abs(dy)>68)continue;
        a.sway??={s:0,v:0};
        const force=clamp(1-Math.hypot(dx,dy)/44,0,1);
        spring(a.sway,'s','v',(dx<0?-1:1)*force*(p.dashTimer>0?32:17),112);
        if(!force&&Math.abs(a.sway.s)+Math.abs(a.sway.v)<.03)a.sway=null;
      }
    }
  }
  // Couche locale prémultipliée. L'alpha du dessin borne exactement l’éclairage.
  lightAt(actor){
    const sun=this.sunlight();
    let power=.18,dx=-Math.cos(sun.angle),color=sun.dark>.62?'#99bfff':sun.warm>.5?'#ffbf74':'#ffedcd';
    const sample=(x,y,r,c)=>{
      const x0=x-actor.x,y0=y-actor.y+18;
      const k=1-(x0*x0+y0*y0)/(r*r);
      if(k<=power)return;
      power=k;color=c;dx=clamp(x0/(.6*r),-1,1);
    };
    for(const l of this.scene?.lights||[])sample(l.x,l.y,l.r*1.35,l.color);
    for(const a of this.map.entities)if(a.type==='portal'&&this.nodeUnlocked(a.target))sample(a.x,a.y,116,a.color||'#99ffe0');
    for(const a of this.projectiles)if(!a.remove)sample(a.x,a.y,65+a.r*3,a.color);
    if(actor!==this.player)sample(this.player.x,this.player.y,124,MASKS[this.player.mask].accent);
    if(actor===this.player&&(actor.block>0||actor.phase>0||actor.lastPower<.46)){
      power=1;color=MASKS[actor.mask].accent;dx=actor.facing.x;
    }
    return {dx,color,power,dark:sun.dark};
  }
  paintActor(actor,key,index,x,y,w,h,mirror=false){
    if(!this.lit||this.mode!=='playing'||!art[key]?.naturalWidth||index<0)return paint(key,index,x,y,w,h);
    const metal=actor===this.player?['garde','horloger','colosse'].includes(actor.mask):
      ['guard','automaton','marshal','mother'].includes(actor.bossKind||actor.kind);
    const side=actor.bossKind?256:128;
    const tile=(this.ink??={})[side]??=document.createElement('canvas');
    if(tile.width!==side)tile.width=tile.height=side;
    const b=tile.getContext('2d');
    if(!b)return paint(key,index,x,y,w,h);
    const {dx,color,power,dark}=this.lightAt(actor),s=side,d=mirror?-dx:dx;
    const [cols,rows]=ART_GRID[key],img=art[key],sw=img.naturalWidth/cols,sh=img.naturalHeight/rows;
    b.clearRect(0,0,s,s);
    b.drawImage(img,index%cols*sw,Math.floor(index/cols)*sh,sw,sh,0,0,s,s);
    b.save();b.globalCompositeOperation='source-atop';
    b.globalAlpha=.05+.22*dark;b.fillStyle='#160f38';b.fillRect(0,0,s,s);
    const grad=b.createLinearGradient(s*(.5-d*.48),s*.9,s*(.5+d*.48),s*.12);
    grad.addColorStop(0,'transparent');grad.addColorStop(.53,'transparent');grad.addColorStop(1,color);
    b.fillStyle=grad;b.globalAlpha=.2+power*.4;b.fillRect(0,0,s,s);
    if(metal){
      const offset=clamp(.45+d*.28+(this.reducedMotion?0:.08*Math.sin(actor.x*.067+actor.y*.04)),.17,.82);
      const shine=b.createLinearGradient(0,s*.73,s,s*.25);
      shine.addColorStop(offset-.13,'transparent');shine.addColorStop(offset,'#fff6dc');
      shine.addColorStop(offset+.07,'transparent');
      b.fillStyle=shine;b.globalAlpha=.14+power*.26;b.fillRect(0,0,s,s);
    }
    b.restore();ctx.drawImage(tile,x,y,w,h);
    return true;
  }
  drawSprig(x,y,length,seed,reed,bend){
    const {wind,t}=this.sky;
    const sway=bend+wind*length*.53+length*.09*Math.sin(t*2.5+seed);
    const tip=x+sway,top=y-length;
    ctx.strokeStyle=reed?'#b7b06e':'#758747';ctx.lineWidth=1.35;
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x,y-length*.66,tip,top);ctx.stroke();
    if(reed){
      ctx.strokeStyle='#ce8752';ctx.lineWidth=2.8;
      ctx.beginPath();ctx.moveTo(tip,top);ctx.lineTo(tip+sway*.22,top-6);ctx.stroke();
    }
    for(let i=1;i<=3;i++){
      const a=i/4,side=i%2?-1:1;
      const bx=x+sway*a*a,by=y-length*a;
      ctx.fillStyle=i===3?'#a7b656':reed?'#5c9258':'#4e8a47';
      ctx.beginPath();ctx.moveTo(bx,by);
      ctx.quadraticCurveTo(bx+side*7,by-8,bx+side*10+sway*.55,by-8);
      ctx.quadraticCurveTo(bx+side*5,by,bx,by);ctx.fill();
    }
  }
  drawFoliage(visible){
    if(!this.scene)return;
    const {region,t,wind}=this.sky;
    if(region!==2&&region!==3)return;
    ctx.save();ctx.globalAlpha=.87;
    for(const tuft of this.scene.growth)if(visible(tuft)){
      const {x,y,seed}=tuft;
      for(let j=0;j<4;j++)this.drawSprig(x+j*5,y+Math.sin(j)*3,12+hash2(seed,j)*19,seed+j,region===3,this.reducedMotion?0:tuft.sway?.s||0);
    }
    for(const p of this.scene.props){
      if(!visible(p)||p.key!=='monuments'||![4,6].includes(p.index)||dist(this.player,p)<115)continue;
      // Des rameaux articulés au bord de la couronne suivent le vent.
      const willow=p.index===6;
      for(let i=0;i<8;i++){
        const dx=(i-3.5)*p.size*.087;
        const x=p.x+dx,y=p.y-p.size*(.74-.21*Math.abs(dx)/(p.size*.4));
        const trail=(willow?44:15)+hash2(i,p.x)*15;
        const lean=wind*14+Math.sin(t*1.6+i*.8)*3;
        ctx.strokeStyle=willow?'#92ac5d99':'#bb994e88';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+lean*.7,y+trail*.62,x+lean,y+trail);ctx.stroke();
        for(let j=1;j<=4;j++){
          ctx.fillStyle=['#a19845','#7f9652','#dac364'][j%3];
          ctx.beginPath();ctx.ellipse(x+lean*j/4,y+trail*j/4,1.45,3.8,Math.sin(j+i+t)*.55-wind,0,TAU);ctx.fill();
        }
      }
    }
    ctx.restore();
  }
  drawReflections(visible){
    if(!this.scene?.water?.length)return;
    const p=this.player,{t}=this.sky;
    ctx.save();ctx.beginPath();
    const spans=this.scene.water.filter(visible);
    if(!spans.length){ctx.restore();return;}
    for(const span of spans)ctx.rect(span.x,span.y,span.width,TILE);
    ctx.clip();
    ctx.save();ctx.globalAlpha=.29;
    for(const prop of this.scene.props){
      if(!visible(prop))continue;
      ctx.save();ctx.translate(prop.x,prop.y);ctx.scale(1,-.62);
      paint(prop.key,prop.index,-prop.size/2,-prop.size,prop.size,prop.size);ctx.restore();
    }
    ctx.restore();
    if(this.tileAtWorld(p.x,p.y)==='~'||this.tileAtWorld(p.x,p.y+35)==='~'){
      ctx.save();ctx.translate(p.x,p.y+14);ctx.scale(1,-.73);ctx.globalAlpha=.52;
      // Les rides cisaillent uniquement la silhouette réfléchie.
      ctx.transform(1,0,this.reducedMotion?0:.062*Math.sin(t*5+p.x*.03),1,0,0);
      this.drawMotionPose(p.motionPose());ctx.restore();
      if(this.tileAtWorld(p.x,p.y)==='~'){
        for(let i=0;i<3;i++){
          const q=(t*(p.running?1.35:.65)+i/3)%1;
          ctx.strokeStyle='#c2fbef';ctx.globalAlpha=(1-q)*.69;ctx.lineWidth=1.5;
          const drift=p.running?q*34:0;
          ctx.beginPath();ctx.ellipse(p.x-p.facing.x*drift,p.y+13-p.facing.y*drift,12+q*43,6+q*18,0,0,TAU);ctx.stroke();
        }
      }
    }
    // Le plan de l'eau découpe aussi les reflets des acteurs proches de la rive.
    for(const a of this.enemies){
      if(a.dead||!visible(a))continue;
      const frame=FOE_FRAMES.indexOf(a.bossKind||a.kind);
      const size=a.bossKind?Math.max(122,a.r*3.96)*[0,1.15,1.43,1.74][a.form]:Math.max(55,a.r*4.05);
      const sheet=a.form===3?(this.state.cycle?'eclipse':'crowned'):a.form===2?'ascended':'foes';
      ctx.save();ctx.translate(a.x,a.y+a.r*.85);ctx.scale(1,-.54);
      ctx.globalAlpha=a.bossKind?.22:.32;
      paint(sheet,a.form>1?a.guardian.frame:frame,-size/2,-size,size,size);
      ctx.restore();
    }
    ctx.globalCompositeOperation='screen';
    for(const span of spans){
      ctx.globalAlpha=.23;
      ctx.fillStyle='#82d5cc';
      for(let i=0;i<span.width/25;i++){
        const x=span.x+hash2(i,span.y,span.x)*span.width;
        const wave=2+Math.sin(t*2+x)*1.8;
        ctx.fillRect(x,span.y+37*hash2(i+12,span.y,span.x)+wave,4+3*wave,1);
      }
    }
    ctx.restore();
  }
  drawWeather(){
    const {region,t,wind,intensity}=this.sky;
    const cx=this.camera.x*this.zoom,cy=this.camera.y*this.zoom;
    const wrap=(v,n)=>((v%n)+n)%n;
    const danger=!!(this.bossActive&&this.playerInsideBossArena()||this.warnings.length||this.enemies.some(e=>e.windup));
    const opacity=danger?.46:1;
    ctx.save();
    // Nappes à distance variable. L’ombre se déplace plus lentement que les feuilles.
    if(!this.lit&&(this.sky.haze||region===2||region===1||region===3)){
      const mist=region===3;
      for(let i=0;i<5;i++){
        const x=wrap(i*384+t*(mist?24:11)-cx*.42,W+660)-330;
        const y=wrap(i*207-cy*.38,H+180)-90;
        ctx.save();ctx.translate(x,y);ctx.scale(1,mist?.25:.61);
        ctx.globalAlpha=(mist?.16:.23)*intensity*opacity;
        const fog=ctx.createRadialGradient(0,0,10,0,0,310);
        fog.addColorStop(0,mist?'#b3efde':'#081027');fog.addColorStop(1,'transparent');
        ctx.fillStyle=fog;ctx.fillRect(-310,-310,620,620);ctx.restore();
      }
    }
    const {rain,forecast}=this.sky;
    const sparks=forecast==='Braises'||forecast==='Chaleur';
    const motes=['Lucioles','Spores','Feux follets','Poussière lunaire','Encres bleues','Rosée'].includes(forecast);
    const mist=this.sky.haze||forecast==='Feux follets';
    const count=Math.floor((rain?173:[34,52,63,45,103,34,48][region])*(.6+intensity*.65)*(this.reducedMotion?.32:1));
    for(let i=0;i<count;i++){
      const depth=.35+.7*hash2(i,7,region);
      const dx=hash2(i,2,region)*1460,dy=hash2(i,31,region)*940;
      const speed=rain?630:sparks?-96:region===0||mist||motes?-22:47;
      const gust=Math.sin(t*1.05+i*.75);
      const x=wrap(dx-cx*depth+t*depth*(rain?-125:31)+gust*(rain?4:26)+wind*31,W+120)-60;
      const y=wrap(dy-cy*depth+speed*t*depth,H+120)-60;
      ctx.globalAlpha=opacity*clamp((.36+depth*.39)*intensity,.12,.87);
      if(rain){
        ctx.strokeStyle='#bfdeef';ctx.lineWidth=.55*depth+.4;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-(2-wind*3)*depth,y+15*depth);ctx.stroke();
        const q=(t*2+depth*7)%1;
        if(i%5===0&&q<.65){
          ctx.globalAlpha*=.55*(1-q);
          ctx.beginPath();ctx.ellipse(wrap(dx-cx,W),wrap(dy-cy,H),2+q*10,1+q*3,0,0,TAU);ctx.stroke();
        }
      }else if(sparks||region===0||mist||motes||region===4||region===1||forecast==='Poussière'){
        ctx.fillStyle=forecast==='Encres bleues'?'#86baff':forecast==='Poussière lunaire'?'#dccdff':
          mist||motes?'#acffdb':sparks?(i%2?'#ff7b32':'#ffce6b'):region===4?'#d4bec0':'#ffdf9a';
        ctx.fillRect(x,y,2*depth+.7,(sparks?5:2)*depth);
        if(i%9===0)this.glow(x,y,18,ctx.fillStyle,.4);
      }else{
        const page=region===5;
        ctx.save();ctx.translate(x,y);ctx.rotate(i+t*1.6+wind);
        ctx.fillStyle=page?'#fde5ba':region===6?(i%2?'#ff9b94':'#ffd89c'):(i%2?'#c3d76b':'#e4a654');
        if(page){
          ctx.fillRect(-4,-3,9*depth,7*depth);ctx.fillStyle='#593742';ctx.fillRect(-3,-2,6*depth,1);
        }else{
          ctx.beginPath();ctx.ellipse(0,0,(1.8+1.3*gust)*depth,6*depth,0,0,TAU);ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }
  castShadow(o){
    const {region,wind}=this.sky;
    const dx=o.x-this.player.x,dy=o.y-this.player.y;
    const length=Math.hypot(dx,dy),near=length>1&&length<159;
    const angle=near?Math.atan2(dy,dx):this.sunlight().angle+wind*.35;
    const r=o.r||15;
    ctx.save();ctx.translate(o.x,o.y+r*.74);ctx.rotate(angle);
    const h=near?22*(1-length/175):9+4*region/6+13*this.sunlight().warm;
    ctx.globalAlpha=.39;ctx.fillStyle='#04030d';
    ctx.beginPath();ctx.ellipse(h,0,h+r*.68,r*.66,0,0,TAU);ctx.fill();ctx.restore();
  }
  drawVista(){
    if(!this.map.bossArena)return;
    const edge=this.map.w*TILE;
    const width=this.camera.x+W/this.zoom-edge;
    if(width<=-4)return;
    const height=H/this.zoom;
    const y=this.camera.y;
    ctx.save();ctx.beginPath();ctx.rect(edge,y-12,Math.max(0,width+16),height+24);ctx.clip();
    // Lointain derrière le parapet. Un mouvement plus lent sépare les deux plans.
    const d=this.reducedMotion?0:(y+height/2-this.map.h*TILE/2)*.28;
    const imageH=height+210;
    paint('world',this.sky.region,edge-390,y-105-d,imageH*16/9,imageH);
    const shade=ctx.createLinearGradient(edge,0,edge+275,0);
    shade.addColorStop(0,'#090819f0');shade.addColorStop(.21,'#101025ad');shade.addColorStop(1,'#0e0a1c66');
    ctx.fillStyle=shade;ctx.fillRect(edge,y-12,width+16,height+24);ctx.restore();
  }
  drawProp(p){
    const {x,y,size}=p;
    const behind=o=>o.y<y&&o.y>y-size-12&&Math.abs(o.x-x)<size*.42;
    ctx.save();
    if(behind(this.player)||this.enemies.some(e=>!e.dead&&behind(e))||this.map.entities.some(e=>e.type!=='portal'&&behind(e)&&!this.state.collected[e.id]))ctx.globalAlpha=.22;
    paint(p.key,p.index,x-size/2,y-size,size,size);ctx.restore();
  }
  renderWorld(){
    const t=THEMES[this.map.theme];ctx.fillStyle=t.edge;ctx.fillRect(0,0,W,H);
    const shake=this.reducedMotion||this.mode!=='playing'?0:this.shake;
    this.sky=this.climate();
    const z=this.zoom,w=W/z,h=H/z,x=this.camera.x,y=this.camera.y;
    const visible=o=>o.x>x-110&&o.x<x+w+110&&o.y>y-80&&o.y<y+h+(o.bossKind?285:165);
    ctx.save();
    const dx=Math.round(-x*z+(Math.random()*2-1)*shake),dy=Math.round(-y*z+(Math.random()*2-1)*shake);
    ctx.translate(dx,dy);ctx.scale(z,z);this.prepareScene();
    // L’éclairage ne touche ni les textes, ni les silhouettes, ni les signaux de combat.
    this.lit=this.lighting?.render(this,ctx,art,-dx/z,-dy/z,w,h,MASKS[this.player.mask].accent)||false;
    this.drawTiles();
    this.drawVista();
    if(!this.lit)this.drawDaylight(visible);
    this.drawReflections(visible);this.drawFoliage(visible);
    this.drawAftermath();
    if(this.map.id==='hub'){
      this.drawAutomaton(778,373,.78,this.sky.t,0);
      for(const [frame,px,py] of [[14,604,782],[15,980,781]]){
        const angle=this.sky.t*.53+frame;
        paint('citizens',frame,px+12*Math.sin(angle)-18,py+4*Math.cos(angle)-33,40,40);
      }
    }
    if(this.map.id==='hub'){
      paint('ornaments',1,656,607,248,200);
      this.drawThread();
    }
    for(const p of this.puddles)this.drawPuddle(p);
    for(const l of this.scene?.lights||[])if(visible(l)){
      this.glow(l.x,l.y,l.r,l.color,this.reducedMotion?.22:.22+.035*Math.sin(l.x+this.sky.t*5));
    }
    for(const e of this.map.entities)if(visible(e)){
      if(e.type==='portal'&&this.nodeUnlocked(e.target))this.glow(e.x,e.y-18,102,e.color||'#e3c88a',.43);
      if(e.type==='pickup'&&!this.state.collected[e.id])this.glow(e.x,e.y-6,43,'#ffb95a',.4);
    }
    const hero=this.player;
    const power=this.reducedMotion?0:hero.transformFlash>0?1:hero.dashTimer>0?.76:hero.strikeTime>0?.52:0;
    this.glow(hero.x,hero.y-15,124+power*42,MASKS[hero.mask].accent,.29+power*.22);
    let lit=0;
    for(const shot of this.projectiles)if(!shot.remove&&visible(shot)){
      this.glow(shot.x,shot.y,shot.r*4+21,shot.color,.32);
      if(++lit===24)break;
    }
    const drawables=[];
    for(const bell of this.bells||[])if(visible(bell))drawables.push({y:bell.y,kind:'bell',obj:bell});
    for(const p of this.scene?.props||[])if(visible(p))drawables.push({y:p.y-8,kind:'prop',obj:p});
    for(const e of this.map.entities)if(visible(e)&&(e.type!=='pickup'||!this.state.collected[e.id]))drawables.push({y:e.y,kind:'entity',obj:e});
    if(this.follower)drawables.push({y:this.follower.y,kind:'ally',obj:this.follower});
    for(const e of this.enemies)if(!e.dead&&visible(e))drawables.push({y:e.y,kind:'enemy',obj:e});
    drawables.push({y:this.player.y,kind:'player',obj:this.player});
    drawables.sort((a,b)=>a.y-b.y);
    if(!this.lit){
      this.castShadow(this.player);
      for(const enemy of this.enemies)if(!enemy.dead&&visible(enemy))this.castShadow(enemy);
    }
    this.drawButtresses(this.bossActive?.arena);
    this.drawGift();
    // Les télégraphes restent visibles par-dessus les silhouettes et les effets.
    for(const d of drawables){
      if(d.kind==='prop')this.drawProp(d.obj);
      else if(d.kind==='bell')this.drawWindBell(d.obj);
      else if(d.kind==='entity')this.drawEntity(d.obj);
      else if(d.kind==='enemy')this.drawEnemy(d.obj);
      else if(d.kind==='ally')this.drawCompanion(d.obj);
      else this.drawPlayer();
    }
    // Tracer les menaces au-dessus du colosse. Sa silhouette cache sinon les axes des salves.
    this.drawLandmarks();this.drawWorldEffects();this.drawThreats();
    ctx.restore();this.drawLighting();
    if(this.mode==='playing'&&this.bossActive?.formChange&&this.playerInsideBossArena())this.drawTitanPanel(this.bossActive);
    this.renderHUD();
  }
  drawTiles(){
    if(this.scene&&!this.lit)ctx.drawImage(this.scene.base,0,0);
    const t=THEMES[this.map.theme];
    const minX=Math.max(0,Math.floor(this.camera.x/TILE)-1),maxX=Math.min(this.map.w-1,Math.ceil((this.camera.x+W/this.zoom)/TILE)+1);
    const minY=Math.max(0,Math.floor(this.camera.y/TILE)-1),maxY=Math.min(this.map.h-1,Math.ceil((this.camera.y+H/this.zoom)/TILE)+1);
    for(let y=minY;y<=maxY;y++){
      const row=this.scene?.active?.[y];
      for(let i=row?0:minX;i<=(row?row.length-1:maxX);i++){
        const x=row?row[i]:i;
        if(x<minX||x>maxX)continue;
        const tile=this.map.tiles[y][x],px=x*TILE,py=y*TILE,n=this.scene?0:hash2(x,y,this.map.id.length);
        if(tile==='#'){if(this.scene)continue;this.drawFloorTile(px,py,t,n);this.drawWallTile(px,py,t,n);continue;}
        if(tile==='V'||tile==='v'||tile==='Q'){this.drawVoidTile(px,py,t,tile,x,y);continue;}
        if(tile==='~'){this.drawWaterTile(px,py,t,x,y);continue;}
        if(!this.scene)this.drawFloorTile(px,py,t,n,tile);
        if(tile==='G')this.drawGateTile(px,py,t);
        else if(tile==='C')this.drawCrowGateTile(px,py,t);
        else if(tile==='B')this.drawBreakTile(px,py,t,x,y);
        else if(tile==='S')this.drawSpectralTile(px,py,t,x,y);
        else if(tile==='!')this.drawHazardTile(px,py,t,x,y);
        else if(tile==='R')this.drawRepairTile(px,py,t,x,y,false);
        else if(tile==='r')this.drawRepairTile(px,py,t,x,y,true);
      }
    }
  }
  drawFloorTile(x,y,t,n,tile='.'){
    if(texture('floors',REGIONS.indexOf(this.map.theme),x,y)){
      ctx.fillStyle=tile==='c'||tile==='o'||tile==='a'?'rgba(234,197,137,.09)':'rgba(8,7,17,.19)';
      ctx.fillRect(x,y,TILE,TILE);
      if(tile!=='c')return;
    }else{
    ctx.fillStyle=tile==='a'?t.floor2:tile==='c'||tile==='o'||tile==='d'?t.floor2:t.floor;ctx.fillRect(x,y,TILE,TILE);
    }
    ctx.strokeStyle=`rgba(255,255,255,${.018+n*.025})`;ctx.strokeRect(x+.5,y+.5,TILE-1,TILE-1);
    if(tile==='c'){
      ctx.strokeStyle='rgba(232,199,124,.18)';ctx.beginPath();ctx.arc(x+20,y+20,11,0,TAU);ctx.stroke();
    }else if(tile==='d'||tile==='o'){
      ctx.fillStyle='rgba(0,0,0,.06)';ctx.fillRect(x+5+n*10,y+7,TILE-12,2);
    }else if(n>.86){ctx.fillStyle='rgba(255,255,255,.04)';ctx.beginPath();ctx.arc(x+8+n*22,y+8+n*18,1.5,0,TAU);ctx.fill();}
  }
  drawWallTile(x,y,t,n){
    if(texture('walls',REGIONS.indexOf(this.map.theme),x,y)){
      const tx=x/TILE,ty=y/TILE;
      ctx.fillStyle='rgba(16,12,24,.23)';ctx.fillRect(x,y,TILE,TILE);
      if(this.tileAt(tx,ty+1)!=='#'){
        ctx.fillStyle='rgba(5,3,14,.68)';ctx.fillRect(x,y+TILE-7,TILE,7);
        ctx.fillStyle=t.accent;ctx.fillRect(x,y+TILE-8,TILE,1);
      }
      if(this.tileAt(tx,ty-1)!=='#'){ctx.fillStyle=t.accent;ctx.fillRect(x,y,TILE,2);}
      return;
    }
    ctx.fillStyle=t.wall;ctx.fillRect(x,y,TILE,TILE-7);ctx.fillStyle=t.edge;ctx.fillRect(x,y+TILE-7,TILE,7);
    ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(x,y,TILE,3);ctx.strokeStyle='rgba(0,0,0,.25)';ctx.strokeRect(x+.5,y+.5,TILE-1,TILE-1);
    if(n>.45){ctx.strokeStyle='rgba(0,0,0,.16)';ctx.beginPath();ctx.moveTo(x+8,y+9);ctx.lineTo(x+23,y+16);ctx.lineTo(x+31,y+10);ctx.stroke();}
  }
  drawVoidTile(x,y,t,tile,tx,ty){
    if(!texture('walls',7,x,y)){
    const g=ctx.createRadialGradient(x+20,y+20,2,x+20,y+20,28);g.addColorStop(0,tile==='Q'?'#15343b':'#24183a');g.addColorStop(1,t.void);ctx.fillStyle=g;ctx.fillRect(x,y,TILE,TILE);
    }else{ctx.fillStyle='rgba(5,3,17,.45)';ctx.fillRect(x,y,TILE,TILE);}
    ctx.strokeStyle=tile==='Q'?'rgba(97,197,200,.35)':'rgba(166,129,204,.24)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x+20,y+20,7+4*Math.sin((this.reducedMotion?0:this.time)*2+tx+ty),0,TAU);ctx.stroke();
    if(tile==='Q'){ctx.fillStyle='rgba(97,197,200,.45)';ctx.font='18px Georgia';ctx.textAlign='center';ctx.fillText('⌛',x+20,y+26);}
  }
  drawWaterTile(x,y,t,tx,ty){
    if(!this.lit&&!texture('floors',7,x,y)){ctx.fillStyle=t.water;ctx.fillRect(x,y,TILE,TILE);}
    const n=hash2(tx,ty);
    if(n>.91)paint('ornaments',7,x,y,38,38);
    if(n<.37){
      const offset=Math.sin(this.sky.t*1.6+tx*.8+ty)*2.5;
      ctx.strokeStyle='rgba(157,226,224,.22)';ctx.lineWidth=1.3;
      ctx.beginPath();ctx.moveTo(x+3,y+10+offset);
      ctx.quadraticCurveTo(x+12,y+6+offset,x+33,y+10+offset);ctx.stroke();
    }
  }
  drawGateTile(x,y,t){
    if(this.map.id==='city'&&this.state.flags.boss_city)return;
    if(paint('relics',7,x,y,TILE,TILE))return;
    ctx.fillStyle='#414b59';ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle=t.accent;ctx.lineWidth=3;for(let i=7;i<TILE;i+=9){ctx.beginPath();ctx.moveTo(x+i,y);ctx.lineTo(x+i,y+TILE);ctx.stroke();}
    ctx.fillStyle=t.accent;ctx.font='18px Georgia';ctx.textAlign='center';ctx.fillText('◉',x+20,y+27);
  }
  drawCrowGateTile(x,y,t){
    ctx.fillStyle='#252433';ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle=MASKS.corneille.accent;ctx.lineWidth=2;
    for(let i=5;i<TILE;i+=7){ctx.beginPath();ctx.moveTo(x+i,y);ctx.lineTo(x+i,y+TILE);ctx.stroke();}
    ctx.fillStyle='#d6c4e6';ctx.font='17px Georgia';ctx.textAlign='center';ctx.fillText('◆',x+20,y+27);
  }
  drawBreakTile(x,y,t,tx,ty){
    if(paint('ornaments',15,x-3,y-3,46,46))return;
    ctx.fillStyle=t.wall;ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle='#2a2020';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+3,y+10);ctx.lineTo(x+18,y+16);ctx.lineTo(x+10,y+29);ctx.lineTo(x+30,y+36);ctx.moveTo(x+18,y+16);ctx.lineTo(x+34,y+7);ctx.moveTo(x+10,y+29);ctx.lineTo(x+4,y+37);ctx.stroke();ctx.fillStyle=t.accent;ctx.font='17px Georgia';ctx.textAlign='center';ctx.fillText('✊',x+21,y+27);
  }
  drawSpectralTile(x,y,t,tx,ty){
    ctx.fillStyle='rgba(108,96,175,.22)';ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle=`rgba(177,166,230,${.35+.18*Math.sin((this.reducedMotion?0:this.time)*2+ty)})`;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+7,y);ctx.bezierCurveTo(x+32,y+10,x+8,y+27,x+33,y+40);ctx.stroke();ctx.fillStyle='rgba(220,214,255,.65)';ctx.font='17px Georgia';ctx.textAlign='center';ctx.fillText('◉',x+20,y+27);
  }
  drawHazardTile(x,y,t,tx,ty){
    if(art.ornaments?.naturalWidth){
      ctx.fillStyle='#762d25';ctx.fillRect(x,y,TILE,TILE);paint('ornaments',14,x,y,40,40);return;
    }
    ctx.fillStyle=t.hazard;ctx.fillRect(x,y,TILE,TILE);for(let i=0;i<3;i++){const px=x+8+i*12,hh=8+7*Math.sin(this.time*4+tx+i);ctx.fillStyle='rgba(255,180,80,.55)';ctx.beginPath();ctx.moveTo(px,y+34);ctx.quadraticCurveTo(px+5,y+25-hh,px+10,y+34);ctx.fill();}
  }
  drawRepairTile(x,y,t,tx,ty,repaired){
    if(repaired){ctx.fillStyle='#36575a';ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle='rgba(97,197,200,.55)';ctx.strokeRect(x+4,y+4,TILE-8,TILE-8);ctx.fillStyle='rgba(97,197,200,.18)';ctx.fillRect(x+8,y+8,TILE-16,TILE-16);}
    else{ctx.fillStyle=t.void;ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle='rgba(97,197,200,.65)';ctx.setLineDash([5,4]);ctx.strokeRect(x+5,y+5,TILE-10,TILE-10);ctx.setLineDash([]);ctx.fillStyle='rgba(97,197,200,.75)';ctx.font='18px Georgia';ctx.textAlign='center';ctx.fillText('⌛',x+20,y+27);}
  }
  drawCompanion(a){
    const c=COMPANIONS[a.i],p=this.player,close=dist(a,p)<35;
    const t=this.reducedMotion?0:this.state.playtime;
    const bird=a.i===3,size=bird?55:76;
    const lift=bird?30+4*Math.sin(t*3):this.reducedMotion?0:Math.abs(Math.sin(a.walk/17))*3;
    ctx.save();ctx.translate(a.x,a.y);
    ctx.globalAlpha=close?.4:this.bossActive?.67:.93;
    ctx.fillStyle='#080916aa';ctx.beginPath();ctx.ellipse(0,8,19,6,0,0,TAU);ctx.fill();
    this.glow(0,-18-lift,41,c.color,.29);
    if(!this.paintActor(a,'allies',a.i+4,-size/2,13-lift-size,size,size))paint('items',a.i,-29,-48-lift,58,58);
    ctx.strokeStyle=this.state.allyWait?'#93897e':c.color;ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,8,20,6,0,0,TAU);ctx.stroke();ctx.restore();
  }
  drawCompanyMark(e){
    const hub=e.id==='company',i=hub?this.activeCompanion():e.ally;
    const color=COMPANIONS[i]?.color||'#f1cf8e',lift=this.reducedMotion?0:Math.sin(this.state.playtime*3)*2;
    ctx.save();ctx.translate(e.x,e.y);
    if(dist(this.player,e)<36)ctx.globalAlpha=.5;
    this.glow(0,-20,72,color,.44);
    ctx.strokeStyle='#e2bc7c';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-17,5);ctx.lineTo(-17,-52);ctx.lineTo(20,-52);ctx.stroke();
    ctx.fillStyle='#251b31';ctx.strokeStyle=color;ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(-14,-50);ctx.lineTo(18,-50);ctx.lineTo(18,-8+lift);
    ctx.lineTo(2,1+lift);ctx.lineTo(-14,-8+lift);ctx.closePath();ctx.fill();ctx.stroke();
    if(hub&&i>=0)paint('allies',i,-13,-47,30,30);
    else if(hub)paint('regalia',9,-16,-48,36,36);
    else{
      const mask=this.companionBond(i).step?.mask;
      if(mask)this.drawMaskIcon(mask,2,-29,16);
      else paint('regalia',13,-16,-48,36,36);
    }
    ctx.fillStyle='#0c0815df';ctx.font='bold 16px Georgia';ctx.textAlign='center';
    const width=Math.min(152,ctx.measureText(e.name).width+14);
    ctx.fillRect(-width/2,-80+lift,width,22);ctx.fillStyle=color;
    ctx.fillText(e.name,0,-64+lift,width-10);ctx.restore();
  }
  renderCompanions(){
    const {i,c,bond,active,detail}=this.companionInfo(),large=input.largeText||input.touchCapable;
    const label=(text,x,y,w,font,color='#ffeed6')=>{
      ctx.font=font;ctx.fillStyle=color;ctx.fillText(text,x,y,w);
    };
    const paragraph=(str,y,color)=>{
      ctx.font=(large?27:23)+'px Georgia';ctx.fillStyle=color;
      const lines=wrapText(ctx,str,739);
      lines.forEach((s,n)=>ctx.fillText(s,487,y+n*31,739));
    };
    ctx.save();ctx.fillStyle='#0b0813';ctx.fillRect(0,0,W,H);
    ctx.globalAlpha=.14;paint('world',0,0,0,W,H);ctx.globalAlpha=1;
    this.glow(224,373,485,c.color,.17);
    ctx.textAlign='left';
    label('COMPAGNONS',43,56,480,'bold 34px Georgia','#ffda92');
    ctx.textAlign='right';
    const count=COMPANIONS.filter((_,n)=>this.companionBond(n).rank===4).length;
    label('Serments '+count+' / 4   ·   '+(COMPANIONS[this.activeCompanion()]?.name||'En solitaire'),1236,54,650,large?'26px Georgia':'22px Georgia');
    COMPANIONS.forEach((ally,n)=>{
      const x=42+n*299,current=i===n;
      ctx.fillStyle=current?'#493035':'#181323';ctx.fillRect(x,84,290,94);
      ctx.strokeStyle=current?ally.color:'#584458';ctx.lineWidth=current?2:1;ctx.strokeRect(x,84,290,94);
      if(!paint('allies',n,x+6,91,80,80))paint('voices',n,x+6,91,80,80);
      ctx.textAlign='left';label(ally.name,x+105,125,155,'bold 28px Georgia',current?ally.color:'#ead6bb');
      const rank=this.companionBond(n).rank;
      for(let j=0;j<4;j++){
        ctx.fillStyle=rank>j?ally.color:'#5a4b53';ctx.fillRect(x+106+j*39,146,34,6);
      }
    });
    if(!paint('allies',i,42,203,390,390))paint('voices',i,42,203,390,390);
    ctx.strokeStyle=c.color;ctx.lineWidth=1.5;ctx.strokeRect(42,203,390,390);
    ctx.textAlign='left';label(c.role,487,236,440,'bold 32px Georgia',c.color);
    ctx.textAlign='right';label('Affinité '+bond.rank+' / 4'+(active?'   ◆':''),1227,234,264,'25px Georgia');
    ctx.textAlign='left';this.filament(476,258,756);
    const delay=active&&this.state.allyWait>0?' · Encore '+Math.ceil(this.state.allyWait)+' s':'';
    label(c.skill+'   ·   '+String(bond.delay).replace('.',',')+' s'+delay,487,301,735,'bold 27px Georgia','#ffda92');
    paragraph(c.aid,339,'#fff4df');
    paragraph(detail,404,c.color);
    label(c.quest,487,479,742,'bold 27px Georgia','#ffda92');
    paragraph(bond.next,516,'#fff4df');
    ctx.fillStyle='#0c0a18ef';ctx.fillRect(43,511,388,81);
    ctx.textAlign='center';
    label('RELAIS · Deux visages sur une cible',237,541,365,'bold 21px Georgia',c.color);
    label('En 3 s · '+c.relay,237,574,367,'21px Georgia','#fff4df');
    ctx.textAlign='left';
    const help=input.touchCapable?'Touchez un portrait pour consulter son histoire.':
      '← →  Choisir     '+input.label('power')+' / X  Parler     Entrée / A  Équipe     Échap / B  Retour';
    label(this.companyNote||help,487,588,735,large?'23px Georgia':'20px Georgia',this.companyNote?'#ffd89d':'#d7c6d6');
    ctx.textAlign='center';
    this.companyButtons().forEach((b,n)=>{
      ctx.fillStyle=n===2&&!b.disabled?'#4b3029':'#161221ed';ctx.fillRect(b.x,b.y,b.w,b.h);
      ctx.strokeStyle=n===2&&!b.disabled?'#e4b575':'#5e4d59';ctx.strokeRect(b.x,b.y,b.w,b.h);
      label(b.label,b.x+b.w/2,b.y+52,b.w-30,'bold 27px Georgia',b.disabled?'#d8bdca':'#ffedcd');
    });
    ctx.restore();
  }
  // Squelette du balancier. Les rotations sont locales au parent, du torse jusqu’aux doigts.
  drawAutomaton(x,y,scale,time,reach){
    if(!art.armature?.naturalWidth)return;
    const t=this.reducedMotion?0:time,beat=Math.sin(t*1.72),open=clamp(reach,0,1);
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    ctx.translate(0,-10+beat*2.6);ctx.rotate(.032*beat);
    this.glow(0,-10,109,'#f8a94b',.32);
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);ctx.translate(14,-22);
      ctx.rotate(-2.01-.18*beat-.48*open);
      for(let i=0;i<6;i++){
        ctx.save();ctx.rotate(i*.17);paint('armature',5,-18,-3,36,68-i*4);ctx.restore();
      }
      ctx.restore();
    }
    ctx.save();ctx.translate(0,20);ctx.rotate(Math.sin(2*t)*.28);
    paint('armature',6,-31,-7,62,60);
    ctx.rotate(.13*Math.sin(2*t-.7));paint('armature',7,-25,0,50,53);ctx.restore();
    paint('armature',0,-32,-36,64,64);
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);ctx.translate(18,-21);
      ctx.rotate(-.53-.11*beat-open*.72);
      paint('armature',2,-16,-4,32,34);
      paint('armature',1,-11,-11,23,23);
      ctx.translate(0,26);ctx.rotate(-.82+.37*Math.sin(t*1.9+side*.4)-open*.65);
      paint('armature',3,-15,-5,30,31);paint('armature',1,-6,-6,12,12);
      ctx.translate(0,23);ctx.rotate(.32*Math.cos(t*2.4)-open*.42);
      paint('armature',4,-12,-4,24,24);
      ctx.restore();
    }
    ctx.translate(0,-43);ctx.rotate(.12*Math.sin(t*.9));
    paint('regalia',6,-20,-24,40,41);ctx.restore();
  }
  drawTassel(pose,size){
    if(!art.armature?.naturalWidth)return;
    const p=this.player,t=this.reducedMotion?0:this.state.playtime;
    const swing=this.reducedMotion?0:(p.dashTimer>0?1.26:p.running?.58+.27*Math.sin(p.gait*TAU):0)
      +(this.fabric?.tip||0)*.26+(this.fabric?.rise||0)*.4;
    ctx.save();ctx.scale(size/100,size/100);
    ctx.translate(pose.row===2?-13:12,-48);
    const wind=this.sky?.wind||0;
    for(let i=0;i<4;i++){
      ctx.rotate((i?-.07:.39)+swing*(i?.09:.74)+wind*.11+Math.sin(4*t-i*.57)*.13);
      ctx.fillStyle=i%2?'#bc7848':'#ffd083';ctx.fillRect(-.9,0,1.8,7.6);
      ctx.translate(0,7);ctx.fillStyle='#ffeaad';ctx.fillRect(-1.7,-1.7,3.4,3.4);
    }
    paint('armature',7,-11,-6,22,22);ctx.restore();
  }
  drawWindBell(bell){
    const {region,t,wind}=this.sky,age=this.state.playtime-bell.split;
    const broken=this.state.destroyed[bell.key],sky=this.hourInfo().sky;
    const heard=this.state.flags['sky_'+this.map.id+'_'+sky],near=dist(bell,this.player)<91;
    const ink=['#ffcc7b','#8bc6ff','#c6f995','#87f7ee','#ff9562','#c9afff','#ffb9cf'][region];
    ctx.save();ctx.translate(bell.x,bell.y);
    ctx.fillStyle='#10081899';ctx.beginPath();ctx.ellipse(0,7,18,6,0,0,TAU);ctx.fill();
    paint('ornaments',region*2,-19,-22,38,38);
    if(broken){
      // Deux éclats restent au pied de la cloche. Leur chute est calculée en temps de jeu.
      const k=this.reducedMotion?1:clamp(age/.41,0,1);
      for(const side of [-1,1]){
        ctx.save();ctx.translate(side*(7+11*k),-14+20*k*k-10*Math.sin(Math.PI*k));
        ctx.rotate(side*1.25*k);ctx.fillStyle='#fff0cd';ctx.strokeStyle='#76442c';
        ctx.beginPath();ctx.moveTo(-2,5);ctx.lineTo(-2,-6);ctx.lineTo(3,-2);ctx.lineTo(1,2);
        ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
      }
    }
    const a=broken?(heard?.12:.49):.23;
    this.glow(0,-17,42,ink,a);
    ctx.lineWidth=1.5;ctx.strokeStyle=heard?'#b58158':'#ffce87';
    ctx.beginPath();ctx.moveTo(-15,4);ctx.lineTo(-15,-21);ctx.quadraticCurveTo(0,-46,15,-21);
    ctx.lineTo(15,4);ctx.stroke();ctx.save();ctx.translate(0,-32);
    ctx.rotate(this.reducedMotion?0:wind*.37+Math.sin(t*2.35+bell.x)*.11);
    const metal=ctx.createLinearGradient(-10,0,10,0);
    metal.addColorStop(0,'#57252b');metal.addColorStop(.33,'#fff2b6');metal.addColorStop(.85,'#b36a2d');metal.addColorStop(1,'#ffec9f');
    ctx.fillStyle=metal;ctx.strokeStyle='#43233d';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(-3,3);ctx.lineTo(3,3);ctx.quadraticCurveTo(6,5,7,13);
    ctx.lineTo(10,17);ctx.lineTo(-10,17);ctx.lineTo(-7,13);ctx.quadraticCurveTo(-6,5,-3,3);
    ctx.fill();ctx.stroke();
    ctx.fillStyle=heard?'#bf9168':ink;ctx.beginPath();ctx.arc(0,19,3,0,TAU);ctx.fill();
    ctx.fillRect(-1,0,2,4);ctx.restore();
    if(!broken){
      const porcelain=ctx.createLinearGradient(-14,-29,14,-4);
      porcelain.addColorStop(0,'#efe0c9');porcelain.addColorStop(.31,'#fffcef');porcelain.addColorStop(1,'#71647d');
      ctx.fillStyle=porcelain;ctx.strokeStyle='#513343';
      ctx.beginPath();ctx.ellipse(0,-16,13,16,0,0,TAU);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.moveTo(-4,-31);ctx.lineTo(1,-22);ctx.lineTo(-3,-14);ctx.lineTo(5,-11);ctx.lineTo(2,-1);
      ctx.moveTo(-3,-14);ctx.lineTo(-10,-12);ctx.stroke();
      ctx.fillStyle='#482539';ctx.fillRect(-8,-20,4,3);ctx.fillRect(4,-20,4,3);
    }else if(!heard){
      const q=this.reducedMotion?.6:(t*.8)%1;
      ctx.globalAlpha=1-q*.73;ctx.strokeStyle=ink;
      ctx.beginPath();ctx.ellipse(0,6,20+q*12,6+q*5,0,0,TAU);ctx.stroke();ctx.globalAlpha=1;
    }
    if(near&&(!broken||!heard)&&!this.warnings.length&&!this.enemies.some(e=>e.windup)){
      ctx.textAlign='center';ctx.font='bold 14px Georgia';ctx.shadowColor='#080514';ctx.shadowBlur=6;
      ctx.fillStyle='#fff2ca';ctx.fillText(broken?'Touchez':'Frappez',0,-43,85);
    }
    ctx.restore();
  }
  drawLocalSky(e,info,ready){
    const {rain,wind,t}=this.sky;
    if(rain){
      // La main gauche tient la hampe. Le bord de l’ombrelle reste derrière l’icône du pli.
      ctx.strokeStyle='#ddaa68';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(20,-15);ctx.lineTo(20,-69);ctx.stroke();
      ctx.save();ctx.translate(12,-52);ctx.rotate(wind*.09);
      const silk=ctx.createLinearGradient(-28,-20,28,2);
      silk.addColorStop(0,'#341d48');silk.addColorStop(.5,e.role?'#be5764':'#4379a2');silk.addColorStop(1,'#281d3a');
      ctx.fillStyle=silk;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-28,0);
      ctx.quadraticCurveTo(-20,-18,0,-18);ctx.quadraticCurveTo(20,-18,28,0);
      for(let i=28;i>-28;i-=14)ctx.quadraticCurveTo(i-7,-6,i-14,0);
      ctx.fill();ctx.stroke();ctx.restore();
    }
    // Après chaque air, les deux artisans portent une nouvelle perle.
    const count=this.bellLedger().notes;
    if(!count)return;
    const hit=this.state.flags['sky_'+this.map.id+'_'+info.sky];
    const y=ready?-43:-45;
    ctx.fillStyle=hit?'#fce29b':'#9cb6cf';
    for(let i=0;i<count;i++){
      const x=-25+wind*i*4;
      ctx.beginPath();ctx.arc(x,y+i*7+Math.sin(t*2+i),2.6,0,TAU);ctx.fill();
    }
  }
  drawLocal(e){
    const info=this.hourInfo(),ready=e.role?info.carrying:info.ready;
    const t=this.sky.t,night=this.sunlight().dark;
    ctx.save();ctx.translate(e.x,e.y);
    ctx.fillStyle='#07031780';ctx.beginPath();ctx.ellipse(0,10,19,6,0,0,TAU);ctx.fill();
    if(ready||night>.3)this.glow(-7,-17,67,'#ffb754',.18+night*.22);
    this.drawLocalSky(e,info,ready);
    const sway=this.reducedMotion?0:Math.sin(t*2+e.frame);
    const size=e.frame===1||e.frame===5?57:69;
    // Mèches visibles des habitants sans coiffe. Conserver intact le portrait de face.
    if(!this.reducedMotion&&e.locks&&[0,2,3,7,9,10,12].includes(e.frame)){
      ctx.save();ctx.translate(-7,17-size+sway);ctx.lineCap='round';
      ctx.strokeStyle=['#a77f68','','#382333','#75462c','','','','#402330','','#4e2a24','#896242','','#714025'][e.frame];
      for(let j=0;j<3;j++){
        const end=-9-j*1.6+e.locks.s*(1+j*.29);
        ctx.lineWidth=2.35-j*.42;ctx.beginPath();ctx.moveTo(6,3);
        ctx.bezierCurveTo(-9,6,-5,13,end,18+j*2);ctx.stroke();
      }
      ctx.restore();
    }
    if(!this.paintActor(e,'citizens',e.frame,-size/2,12-size+sway,size,size))this.drawMaskIcon('anonyme',0,-16,16);
    ctx.save();ctx.translate(-16,-19);ctx.rotate(sway*.16);
    if(night>.45){
      ctx.fillStyle='#ffc674';ctx.fillRect(-3,-1,6,10);this.glow(0,5,24,'#ffb65c',.66);
    }else if(e.frame%2)paint('armature',5,-12,-14,23,23);
    ctx.restore();
    if(ready){
      ctx.save();ctx.translate(0,-70+sway*3);
      ctx.fillStyle='#f6d590';ctx.fillRect(-11,-7,22,14);ctx.strokeStyle='#452529';
      ctx.beginPath();ctx.moveTo(-11,-7);ctx.lineTo(0,2);ctx.lineTo(11,-7);ctx.stroke();ctx.restore();
    }
    if(dist(this.player,e)<100){
      ctx.fillStyle='#ffeab9';ctx.font='bold 15px Georgia';ctx.shadowColor='#080514';ctx.shadowBlur=5;
      ctx.textAlign='center';ctx.fillText(e.name,0,ready||this.sky.rain?-86:-64,126);
    }
    ctx.restore();
  }
  sunlight(){
    // Pas de variation d’éclat brusque à la jonction d’une garde.
    const hour=(this.state.worldTime%600)/150;
    const altitude=Math.cos((hour-1)*Math.PI/2);
    return {dark:(1-altitude)*.5,warm:1-altitude*altitude,angle:hour*Math.PI/2};
  }
  drawDaylight(visible){
    const sky=this.sky,{dark,warm,angle}=this.sunlight();
    const x=this.camera.x,y=this.camera.y,w=W/this.zoom,h=H/this.zoom;
    const tint=ctx.createLinearGradient(x,y,x+w,y+h);
    const wet=sky.rain||sky.haze;
    const direction=(Math.cos(angle)+1)/2;
    const sunColor=wet?'129,145,210':'255,165,71';
    tint.addColorStop(0,'rgba('+sunColor+','+(.04+.29*direction)+')');
    tint.addColorStop(.5,'#2d224d00');
    tint.addColorStop(1,'rgba('+sunColor+','+(.33-.29*direction)+')');
    ctx.save();ctx.fillStyle=tint;ctx.globalAlpha=.45+.45*warm;ctx.fillRect(x-9,y-9,w+18,h+18);
    ctx.fillStyle='#091134';ctx.globalAlpha=.29*dark;ctx.fillRect(x-9,y-9,w+18,h+18);
    ctx.globalAlpha=1;
    if(wet&&!this.bossActive){
      ctx.globalCompositeOperation='screen';
      for(let i=0;i<56;i++){
        const px=(Math.floor(x/TILE)+Math.floor(hash2(i,6)*(w/40+1)))*TILE;
        const py=(Math.floor(y/TILE)+Math.floor(hash2(i,11)*(h/40+1)))*TILE;
        if(!['.','d','c','r','~'].includes(this.tileAtWorld(px,py)))continue;
        const u=(this.sky.t*.45+i*.67)%1;
        ctx.globalAlpha=(1-u)*.25;ctx.strokeStyle='#ceeaff';ctx.lineWidth=1;
        ctx.beginPath();ctx.ellipse(px+21,py+23,4+u*13,1+u*4,0,0,TAU);ctx.stroke();
      }
    }
    ctx.restore();
    for(const l of this.scene?.lights||[])if(visible(l)){
      this.glow(l.x,l.y,l.r*1.22,l.color,dark*.23);
      if(wet){
        ctx.save();ctx.translate(l.x,l.y+24);ctx.scale(.28,1);
        this.glow(0,0,66,l.color,.29);ctx.restore();
      }
    }
  }
  drawEntity(e){
    if(e.local){this.drawLocal(e);return;}
    if(e.id==='company'||e.pledge){this.drawCompanyMark(e);return;}
    if(e.id==='theatre'){
      const lift=this.reducedMotion?0:Math.sin(this.state.playtime*2)*3;
      this.glow(e.x,e.y-15,75,'#df9f4d',.5);
      if(!paint('regalia',15,e.x-25,e.y-43+lift,50,50))this.drawShrine({...e,mask:'anonyme'});
      ctx.save();ctx.fillStyle='#ffe2a5';ctx.textAlign='center';ctx.font='bold 17px Georgia';
      ctx.shadowBlur=4;ctx.shadowColor='#080514';ctx.fillText('Échos',e.x,e.y-51);
      ctx.restore();return;
    }
    if(e.eclipse){this.drawEclipseThread(e);return;}
    if(e.type==='revers'){this.drawRevers(e);return;}
    if(e.type==='vault'){this.drawVaultDoor(e);return;}
    if(this.drawAftermathEntity(e))return;
    const taken=this.state.collected[e.id]||e.collected;
    if(e.type==='pickup'&&taken)return;
    const icon=(key,i,s,bottom=15)=>paint(key,i,e.x-s/2,e.y+bottom-s,s,s);
    if(e.type==='cord'||e.type==='house'){
      const house=e.type==='house',decision=this.houseDecision();
      ctx.save();
      if(house&&!decision)ctx.filter='brightness(.45) grayscale(.85)';
      if(this.player.y<e.y+2&&Math.abs(this.player.x-e.x)<42&&e.y-this.player.y<108)ctx.globalAlpha=.35;
      if(decision)this.glow(e.x,e.y-16,70,'#ffb438',.5);
      if(!icon('monuments',house?14:15,house?127:98,22)){
        ctx.fillStyle='#fff0ac';ctx.font='24px Georgia';ctx.textAlign='center';ctx.fillText(house?'XIII':'♢',e.x,e.y);
      }
      ctx.restore();
      return;
    }
    if(e.type==='chest'&&icon('items',taken?10:9,48,20))return;
    if(e.type==='loom'&&icon('items',11,88,26))return;
    if(e.type==='savepoint'&&icon('items',12,60,20)){
      // Le Miroir sans reflet ne rend le visage qu’une fois les six fils d’Éclipse liés.
      const p=this.player,d=dist(p,e),bound=this.state.flags.eclipse_bound;
      if(d<155){
        ctx.save();ctx.translate(e.x,e.y-12);
        const sheen=clamp((155-d)/114,0,1);
        ctx.globalAlpha=.76*sheen;ctx.beginPath();ctx.ellipse(0,0,17,12,0,0,TAU);ctx.clip();
        const off=clamp((e.x-p.x)*.14,-9,9);
        if(bound){ctx.save();ctx.translate(off,0);ctx.scale(-1,1);this.drawMaskIcon(p.mask,0,0,13);ctx.restore();}
        ctx.globalCompositeOperation='screen';
        const grad=ctx.createLinearGradient(-18+off,-6,18+off,6);
        grad.addColorStop(0,'transparent');grad.addColorStop(.4,MASKS[p.mask].accent);
        grad.addColorStop(.54,'#fffada');grad.addColorStop(.63,'#99dafb');grad.addColorStop(1,'transparent');
        ctx.fillStyle=grad;ctx.fillRect(-18,-12,36,24);ctx.restore();
      }
      return;
    }
    if(e.type==='npc'){
      const weaver=e.look==='weaver',throne=e.id==='trone_muet';
      if(icon(weaver?'foes':'items',weaver?15:throne?7:NPC_FRAMES.indexOf(e.look),weaver?84:throne?90:64,19)){
        ctx.save();ctx.fillStyle='#ffdc8c';ctx.shadowColor='#080514';ctx.shadowBlur=6;
        ctx.font='bold 17px Georgia';ctx.textAlign='center';ctx.fillText('◆',e.x,e.y-(weaver||throne?73:51));ctx.restore();return;
      }
    }
    if(e.type==='pickup'){
      const lift=this.reducedMotion?0:Math.sin(this.time*2+e.x)*3;
      if(e.kind==='memory'?icon('relics',5,46,16+lift):icon('items',e.kind==='heart'?14:e.kind==='stability'?15:13,32,8+lift))return;
    }
    if(e.type==='shrine'&&icon('relics',6,64,28)){this.drawMaskIcon(e.mask,e.x,e.y-35,25);return;}
    if((e.type==='sigilPedestal'||e.type==='endingPedestal')&&icon('relics',6,70,30)){
      if(e.sigil)icon('relics',SIGILS.indexOf(e.sigil),52,-10);else this.drawMaskIcon('anonyme',e.x,e.y-36,24);
      return;
    }
    if(e.type==='pickup'){if(this.state.collected[e.id]||e.collected)return;this.drawPickup(e);return;}
    if(e.type==='portal'){this.drawPortal(e);return;}
    if(e.type==='shrine'){this.drawShrine(e);return;}
    if(e.type==='npc'){this.drawNPC(e);return;}
    if(e.type==='chest'){if(this.state.collected[e.id]||e.collected)return;this.drawChest(e);return;}
    if(e.type==='loom'){this.drawLoom(e);return;}
    if(e.type==='savepoint'){this.drawSavepoint(e);return;}
    if(e.type==='sigilPedestal'||e.type==='endingPedestal'){this.drawPedestal(e);return;}
  }
  drawLandmarks(){
    if(this.mode!=='playing'||this.bossActive)return;
    const z=this.zoom,hero=this.player;
    const labels=[];
    ctx.save();ctx.textAlign='center';ctx.font='bold 17px Georgia';
    for(const e of this.map.entities){
      const portal=e.type==='portal'&&(this.map.id==='hub'||e.runtime);
      const engraved=e.type==='cord'&&this.houseDecision()==='public';
      if(!portal&&!engraved)continue;
      const sx=(e.x-this.camera.x)*z,sy=(e.y-this.camera.y)*z;
      if(sy<0||sy>H||sx<0||sx>W)continue;
      const open=engraved||this.nodeUnlocked(e.target);
      if(!open&&(dist(hero,e)>220||this.lastInteract?.local))continue;
      const name=engraved?'ÉLOI':this.atlasRegions().find(r=>r.id===e.target)?.title||e.name;
      const w=Math.min(244,ctx.measureText(name).width+18);
      const x=clamp(e.x,this.camera.x+w/2+8,this.camera.x+W/z-w/2-8);
      const y0=this.camera.y+(input.touchCapable?207:142)/z;
      const above=e.y-109,below=e.y+35;
      let y=above>=y0?above:Math.max(y0,below);
      if(Math.abs(hero.x-x)<w/2+26&&hero.y-58<y+27&&hero.y+17>y){
        y=y===above?below:above;
        if(y<y0||y+27>this.camera.y+H/z)continue;
      }
      const clashes=yy=>labels.some(b=>Math.abs(b.x-x)<(b.w+w)/2+4&&Math.abs(b.y-yy)<30)||
        this.locals.some(o=>Math.abs(o.x-x)<w/2+40&&o.y-91<yy+27&&o.y+15>yy);
      if(clashes(y)){
        y=y===above?below:above;
        if(y<y0||y+27>this.camera.y+H/z||clashes(y)||Math.abs(hero.x-x)<w/2+26&&hero.y-58<y+27&&hero.y+17>y)continue;
      }
      labels.push({x,y,w});
      ctx.fillStyle='#0a0916e6';ctx.fillRect(x-w/2,y,w,27);
      ctx.fillStyle=open?'#ffe1a0':'#c3b9c9';ctx.fillText(name,x,y+19,w-10);
    }
    ctx.restore();
  }
  drawPortal(e){
    if(art.items?.naturalWidth){
      const open=this.nodeUnlocked(e.target);
      ctx.save();ctx.globalAlpha=open?1:.5;
      paint('items',8,e.x-49,e.y-70,98,98);
      if(open&&dist(e,this.player)<148){
        ctx.save();ctx.translate(e.x,e.y-14);ctx.beginPath();ctx.ellipse(0,0,20,29,0,0,TAU);ctx.clip();
        ctx.globalAlpha=.58*(1-dist(e,this.player)/148);
        ctx.translate(clamp((e.x-this.player.x)*.23,-21,21),10);ctx.scale(-.6,.6);
        this.drawMotionPose(this.player.motionPose());ctx.restore();
      }
      if(!open)paint('relics',7,e.x-31,e.y-38,62,62);
      ctx.restore();return;
    }
    ctx.save();ctx.translate(e.x,e.y);const pulse=1+.08*Math.sin(this.time*2.3+e.x);ctx.scale(pulse,pulse);
    ctx.strokeStyle=e.color||'#b59bcc';ctx.lineWidth=4;ctx.globalAlpha=.75;ctx.beginPath();ctx.ellipse(0,-7,25,36,0,0,TAU);ctx.stroke();ctx.globalAlpha=.35;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,-7,16,28,-this.time*.4,0,TAU);ctx.stroke();
    ctx.fillStyle='rgba(10,8,18,.55)';ctx.beginPath();ctx.ellipse(0,-7,18,29,0,0,TAU);ctx.fill();
    for(let i=0;i<5;i++){const a=this.time*(.6+i*.08)+i*TAU/5;ctx.fillStyle=e.color||'#fff';ctx.globalAlpha=.4;ctx.beginPath();ctx.arc(Math.cos(a)*20, -7+Math.sin(a)*31,2.5,0,TAU);ctx.fill();}
    ctx.restore();
  }
  drawShrine(e){
    ctx.save();ctx.translate(e.x,e.y);ctx.fillStyle='#211d27';ctx.beginPath();ctx.ellipse(0,15,30,10,0,0,TAU);ctx.fill();ctx.fillStyle='#5d5363';ctx.fillRect(-18,-2,36,20);ctx.fillStyle='#7a6d7e';ctx.beginPath();ctx.moveTo(-24,-3);ctx.lineTo(24,-3);ctx.lineTo(16,-12);ctx.lineTo(-16,-12);ctx.closePath();ctx.fill();this.drawMaskIcon(e.mask,0,-31,25,1);ctx.restore();
  }
  drawNPC(e){
    ctx.save();ctx.translate(e.x,e.y);ctx.fillStyle='rgba(0,0,0,.24)';ctx.beginPath();ctx.ellipse(0,15,16,6,0,0,TAU);ctx.fill();
    let color='#766b81',mask='anonyme';if(e.look==='weaver'){color='#695878';mask='spectre';}if(e.look==='guard'){color='#667a8e';mask='garde';}if(e.look==='crow'){color='#282735';mask='corneille';}if(e.look==='moth'){color='#879a80';mask='phalene';}if(e.look==='frog'){color='#5c7c70';mask='crapaud';}if(e.look==='clock'){color='#8b7057';mask='horloger';}if(e.look==='specter'){color='#565574';mask='spectre';}
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-15,14);ctx.lineTo(-12,-12);ctx.lineTo(12,-12);ctx.lineTo(17,14);ctx.closePath();ctx.fill();this.drawMaskIcon(mask,0,-22,13,.9);ctx.restore();
  }
  drawChest(e){
    ctx.save();ctx.translate(e.x,e.y);ctx.fillStyle='#463326';ctx.fillRect(-17,-5,34,20);ctx.fillStyle='#6d4e33';ctx.beginPath();ctx.arc(0,-5,17,Math.PI,TAU);ctx.lineTo(17,-5);ctx.lineTo(-17,-5);ctx.fill();ctx.strokeStyle='#d1a95f';ctx.lineWidth=3;ctx.strokeRect(-17,-5,34,20);ctx.fillStyle='#d1a95f';ctx.fillRect(-4,1,8,9);ctx.restore();
  }
  drawLoom(e){
    ctx.save();ctx.translate(e.x,e.y);ctx.strokeStyle='#b99d69';ctx.lineWidth=4;ctx.strokeRect(-28,-38,56,62);for(let i=-20;i<=20;i+=8){ctx.strokeStyle=i%16===0?'#8c75ad':'#d1b675';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(i,-34);ctx.lineTo(-i,18);ctx.stroke();}ctx.restore();
  }
  drawSavepoint(e){
    ctx.save();ctx.translate(e.x,e.y);ctx.fillStyle='#2c2731';ctx.beginPath();ctx.ellipse(0,14,26,9,0,0,TAU);ctx.fill();ctx.strokeStyle='#d8c6e6';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,-10,20,31,0,0,TAU);ctx.stroke();ctx.fillStyle='rgba(143,122,176,.22)';ctx.fill();ctx.restore();
  }
  drawPedestal(e){
    ctx.save();ctx.translate(e.x,e.y);ctx.fillStyle='#5b5059';ctx.beginPath();ctx.moveTo(-25,18);ctx.lineTo(-17,-5);ctx.lineTo(17,-5);ctx.lineTo(25,18);ctx.closePath();ctx.fill();ctx.fillStyle=e.type==='endingPedestal'?'#d9c17e':'#b99bd3';ctx.beginPath();ctx.arc(0,-20,10+2*Math.sin(this.time*2),0,TAU);ctx.fill();ctx.restore();
  }
  drawPickup(e){
    ctx.save();ctx.translate(e.x,e.y-6+Math.sin(this.time*2+e.x)*4);let c='#e8c77c';if(e.kind==='heart')c='#e87986';if(e.kind==='stability')c='#7ed0d0';if(e.kind==='memory')c='#b99bd3';ctx.fillStyle=c;ctx.shadowColor=c;ctx.shadowBlur=12;ctx.rotate(this.time*.7);ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,0);ctx.lineTo(0,10);ctx.lineTo(-7,0);ctx.closePath();ctx.fill();ctx.restore();
  }
  drawMotionPose(pose){
    const p=this.player,m=pose.action==='release'?p.previousMask:p.mask;
    const weight=m==='colosse'?91:m==='phalene'||m==='spectre'?84:74;
    const low=pose.action==='dash'||pose.action==='appear'||pose.action==='hit'||pose.action==='pass'&&pose.frame%16>7;
    const wide=pose.row===2&&low;
    const size=weight*(wide?1.18:pose.action==='hit'?1.09:1);
    const x=Math.cos(pose.angle)*pose.reach;
    const y=20+Math.sin(pose.angle)*pose.reach-pose.lift+(wide?10:low?3:0);
    ctx.save();ctx.translate(x,y);lean(p);
    if(pose.flip)ctx.scale(-1,1);
    const items=this.worn(m),decorated=items[3]||items[5]||items[2];
    if(decorated)this.drawOutfit(items,pose,size,false);
    if(!this.paintActor(p,pose.sheet,pose.frame,-size/2,-size,size,size,pose.flip))paint('actors',MASK_ORDER.indexOf(m),-size/2,-size,size,size);
    if(decorated)this.drawOutfit(items,pose,size,true);
    if(this.state.flags.errand_hub&&this.mailCount()===7)this.drawTassel(pose,size);
    ctx.restore();
  }
  // Les fragments passent derrière les épaules, puis devant sur la même orbite.
  // Une rupture libère les morceaux de l'ancien visage au lieu de les réunir.
  drawFacets(front,q){
    const p=this.player,broken=p.maskLock>0&&p.mask==='anonyme',m=broken?p.previousMask:p.mask;
    const [radius,height,count,turn]=RITES[m],def=MASKS[m];
    const a=broken?q:Math.sin(Math.PI*q),strength=Math.sin(q*Math.PI);
    const color=q<.42&&!broken?MASKS[p.previousMask].accent:def.accent;
    ctx.save();ctx.globalAlpha*=strength;
    for(let i=0;i<count;i++){
      const seed=hash2(i,count),phase=TAU*(i/count+q*turn),depth=Math.sin(phase);
      if((depth>=0)!==front)continue;
      const r=10+a*radius*(.86+.25*seed);
      let x=Math.cos(phase)*r,y=-24+depth*r*.42;
      let angle=phase+Math.PI*.5,w=2,h=7;
      if(broken){
        x=Math.cos(i*TAU/count)*(12+q*60);
        y=-35-65*q*(.5+seed)+99*q*q;
        angle+=q*6;w=4;h=8;
      }else switch(m){
        case 'garde':y-=a*14;w=4;h=10;angle=0;break;
        case 'corneille':y-=a*height*seed;x-=q*a*17*p.facing.x;h=13;angle+=.58;break;
        case 'phalene':y-=a*height*(.45+.49*Math.cos(2*phase));w=4;h=11;angle=phase+.37*Math.sin(q*TAU*3);break;
        case 'crapaud':y-=height*q*(.7+seed);w=h=2+seed*3;break;
        case 'colosse':y+=5-a*height*(.4+seed);w=4+3*seed;h=w*1.17;angle+=q*2;break;
        case 'horloger':x=Math.cos(phase)*r;y=-24+depth*r*.84;angle=phase+Math.PI*.5;w=1.7;h=i%3?4:9;break;
        case 'spectre':y-=q*height*(.6+seed);angle=.25*Math.sin(phase);h=14;break;
        default:y-=a*height*.3;h=10;
      }
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.scale(.88+.17*depth,.88+.17*depth);
      ctx.strokeStyle=color;ctx.fillStyle=def.color;ctx.lineWidth=1.15;
      ctx.beginPath();
      if(m==='crapaud'&&!broken)ctx.arc(0,0,w,0,TAU);
      else{
        ctx.moveTo(0,-h);ctx.lineTo(w,h*.25);ctx.lineTo(-.25*w,h);ctx.lineTo(-w,-h*.19);ctx.closePath();
      }
      ctx.fill();ctx.stroke();
      ctx.fillStyle='#ffefc2';ctx.fillRect(-.7,-h*.71,1.5,h*.69);
      ctx.restore();
    }
    ctx.restore();
  }
  drawThreadRite(pose,front){
    const p=this.player;
    if(p.transformFlash<=0||this.reducedMotion)return;
    const q=clamp(1-p.transformFlash/p.ritualLength,0,1);
    this.drawFacets(front,q);
    const spread=22+Math.sin(q*Math.PI)*20;
    ctx.save();ctx.lineWidth=1.5;
    ctx.globalAlpha*=Math.sin(q*Math.PI)*.82;
    for(let i=0;i<3;i++){
      const a=q*TAU+i*TAU/3,dx=Math.cos(a)*spread,dy=Math.sin(a)*spread;
      if((dy>=0)!==front)continue;
      ctx.strokeStyle=i===0?'#ffe9a7':MASKS[p.mask].color;
      ctx.beginPath();ctx.moveTo(-dx*.65,10);
      ctx.bezierCurveTo(dx*2,dy*.4+7,dx*1.6,-40+dy*.3,-dx*.7,-66);
      ctx.stroke();
    }
    const a=pose.angle+Math.PI*q;
    if(front){
      this.drawMaskIcon(p.previousMask,Math.cos(a)*spread,-24+Math.sin(a)*23,12*(1-q)+4);
      this.drawMaskIcon(p.mask,-Math.cos(a)*spread,-24-Math.sin(a)*23,12*q+4);
    }
    ctx.restore();
  }
  drawStroke(pose){
    const p=this.player,q=clamp(1-p.strikeTime/p.strikeLength,0,1);
    const def=MASKS[p.mask];
    ctx.save();ctx.rotate(pose.angle);
    ctx.globalAlpha*=this.reducedMotion?.6:clamp(1.25-q,0,1);
    if(['phalene','spectre','horloger','crapaud'].includes(p.mask)){
      ctx.strokeStyle=def.color;ctx.lineWidth=1.6;
      ctx.beginPath();ctx.ellipse(32,-3,6,9+(this.reducedMotion?0:q*12),0,0,TAU);ctx.stroke();
      this.glow(32,-4,25,def.color,.48);
    }else{
      const r={anonyme:60,garde:70,corneille:53,colosse:81}[p.mask];
      const sweep=this.reducedMotion?1:clamp(q*1.6,0,1);
      const count=p.mask==='corneille'?3:1;
      for(let i=0;i<count;i++){
        ctx.lineWidth=p.mask==='colosse'?6:count>1?2:3;
        ctx.strokeStyle=def.color;ctx.beginPath();
        ctx.arc(0,0,r-i*8,-1+q*.5,-.87+sweep*1.98);ctx.stroke();
      }
      ctx.strokeStyle='#fff5cb';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.arc(0,0,r+4,-.6,-.46+1.15*sweep);ctx.stroke();
    }
    ctx.restore();
  }
  drawPlayer(){
    const p=this.player,m=p.mask,def=MASKS[m];ctx.save();ctx.translate(p.x,p.y);
    if(!this.reducedMotion&&p.invuln>0&&p.lastDamage<.85)ctx.globalAlpha=.76+.16*Math.sin(this.time*10);
    if(m==='spectre'&&p.phase>0)ctx.globalAlpha=this.reducedMotion?.6:.42+.18*Math.sin(this.time*8);
    ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(0,15,m==='colosse'?25:18,m==='colosse'?9:6,0,0,TAU);ctx.fill();
    if(art.actors?.naturalWidth){
      const pose=p.motionPose();
      this.drawEmbroidery(this.worn(m),p.duoTime>0);
      ctx.save();ctx.translate(0,9);ctx.scale(1,.62);
      ctx.strokeStyle='#edd8a8ac';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,0,29,0,TAU);ctx.stroke();ctx.restore();
      ctx.save();ctx.rotate(pose.angle);
      ctx.fillStyle='#ffebac';ctx.strokeStyle='#372638';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(44,0);ctx.lineTo(34,-5);ctx.lineTo(34,5);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
      if(p.dashTimer>0&&!this.reducedMotion){
        for(const point of p.trail){
          ctx.save();ctx.translate(point.x-p.x,point.y-p.y);ctx.globalAlpha*=point.life*2;
          this.drawMotionPose(pose);ctx.restore();
        }
      }
      if(!this.reducedMotion&&p.transformFlash>0&&p.ritualLength>0){
        const a=Math.sin(Math.PI*clamp(p.transformFlash/p.ritualLength,0,1));
        ctx.save();ctx.globalAlpha*=.7*a;this.drawAutomaton(0,-62,.74,this.sky?.t||0,a);ctx.restore();
      }
      this.drawThreadRite(pose,false);this.drawMotionPose(pose);this.drawThreadRite(pose,true);
      if(p.strikeTime>0&&p.dashTimer<=0)this.drawStroke(pose);
    }else{
    const a=Math.atan2(p.facing.y,p.facing.x);ctx.rotate(a+Math.PI/2);
    if(m==='colosse'){
      ctx.fillStyle='#4e423d';roundedRect(ctx,-22,-17,44,42,9);ctx.fill();ctx.fillStyle=def.accent;ctx.fillRect(-17,6,34,5);
      ctx.fillStyle='#755d4d';ctx.beginPath();ctx.arc(-24,5,10,0,TAU);ctx.arc(24,5,10,0,TAU);ctx.fill();
    }else if(m==='crapaud'){
      ctx.fillStyle=def.color;ctx.beginPath();ctx.ellipse(0,8,24,19,0,0,TAU);ctx.fill();ctx.fillStyle='#344c3b';ctx.beginPath();ctx.arc(-16,-2,9,0,TAU);ctx.arc(16,-2,9,0,TAU);ctx.fill();
    }else{
      ctx.fillStyle=m==='spectre'?'rgba(92,87,125,.75)':'#2a2631';ctx.beginPath();ctx.moveTo(-14,19);ctx.lineTo(-12,-11);ctx.quadraticCurveTo(0,-22,12,-11);ctx.lineTo(16,19);ctx.closePath();ctx.fill();
      if(m==='phalene'){
        ctx.fillStyle='rgba(205,218,229,.42)';ctx.beginPath();ctx.ellipse(-20,-2,17,28,-.35,0,TAU);ctx.ellipse(20,-2,17,28,.35,0,TAU);ctx.fill();ctx.strokeStyle=def.accent;ctx.lineWidth=1;ctx.stroke();
      }
      if(m==='corneille'){
        ctx.fillStyle='#191b25';ctx.beginPath();ctx.moveTo(-11,2);ctx.lineTo(-30,11);ctx.lineTo(-15,-10);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(11,2);ctx.lineTo(30,11);ctx.lineTo(15,-10);ctx.closePath();ctx.fill();
      }
      if(m==='garde'){
        ctx.fillStyle='#7b8796';ctx.beginPath();ctx.arc(-20,5,12,0,TAU);ctx.fill();ctx.strokeStyle=def.accent;ctx.lineWidth=3;ctx.stroke();
      }
      if(m==='horloger'){
        ctx.strokeStyle=def.accent;ctx.lineWidth=2;for(let i=0;i<8;i++){const aa=i*TAU/8;ctx.beginPath();ctx.moveTo(Math.cos(aa)*16,Math.sin(aa)*16-5);ctx.lineTo(Math.cos(aa)*23,Math.sin(aa)*23-5);ctx.stroke();}
      }
    }
    ctx.rotate(-(a+Math.PI/2));
    this.drawMaskIcon(m,0,-16,m==='colosse'?18:m==='crapaud'?17:15,1);
    }
    if(p.block>0){ctx.strokeStyle=def.accent;ctx.globalAlpha=.65;ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,35+4*Math.sin((this.reducedMotion?0:this.time)*8),0,TAU);ctx.stroke();}
    if(p.transformFlash>0){
      const q=clamp(p.transformFlash/p.ritualLength,0,1);
      ctx.strokeStyle=def.accent;ctx.globalAlpha=q;ctx.lineWidth=2;ctx.beginPath();
      ctx.arc(0,0,this.reducedMotion?36:30+(1-q)*40,0,TAU);ctx.stroke();
    }
    ctx.restore();
  }
  drawMaskIcon(mask,x,y,s,alpha=1){
    if(art.masks?.naturalWidth){
      ctx.save();ctx.globalAlpha*=alpha;paint('masks',MASK_ORDER.indexOf(mask),x-s,y-s,2*s,2*s);ctx.restore();return;
    }
    const d=MASKS[mask]||MASKS.anonyme;ctx.save();ctx.translate(x,y);ctx.globalAlpha*=alpha;ctx.fillStyle=d.color;ctx.strokeStyle=d.accent;ctx.lineWidth=Math.max(1,s*.09);ctx.lineJoin='round';
    if(mask==='garde'){
      ctx.beginPath();ctx.moveTo(-s*.65,s*.25);ctx.lineTo(-s*.52,-s*.55);ctx.lineTo(0,-s*.78);ctx.lineTo(s*.52,-s*.55);ctx.lineTo(s*.65,s*.25);ctx.lineTo(0,s*.72);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle='#343743';ctx.beginPath();ctx.moveTo(0,-s*.68);ctx.lineTo(0,s*.45);ctx.moveTo(-s*.42,-s*.12);ctx.lineTo(s*.42,-s*.12);ctx.stroke();
    }else if(mask==='corneille'){
      ctx.beginPath();ctx.moveTo(-s*.62,-s*.5);ctx.quadraticCurveTo(-s*.7,s*.35,0,s*.6);ctx.quadraticCurveTo(s*.25,s*.25,s*.85,s*.08);ctx.lineTo(s*.18,-s*.2);ctx.quadraticCurveTo(0,-s*.68,-s*.62,-s*.5);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=d.accent;ctx.beginPath();ctx.arc(-s*.18,-s*.05,s*.09,0,TAU);ctx.fill();
    }else if(mask==='phalene'){
      ctx.beginPath();ctx.moveTo(0,-s*.75);ctx.quadraticCurveTo(-s*.75,-s*.35,-s*.55,s*.45);ctx.quadraticCurveTo(-s*.22,s*.75,0,s*.5);ctx.quadraticCurveTo(s*.22,s*.75,s*.55,s*.45);ctx.quadraticCurveTo(s*.75,-s*.35,0,-s*.75);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=d.accent;ctx.beginPath();ctx.arc(-s*.23,0,s*.08,0,TAU);ctx.arc(s*.23,0,s*.08,0,TAU);ctx.fill();
    }else if(mask==='crapaud'){
      ctx.beginPath();ctx.ellipse(0,0,s*.68,s*.58,0,0,TAU);ctx.fill();ctx.stroke();ctx.fillStyle=d.accent;ctx.beginPath();ctx.arc(-s*.35,-s*.38,s*.18,0,TAU);ctx.arc(s*.35,-s*.38,s*.18,0,TAU);ctx.fill();ctx.fillStyle='#17201a';ctx.beginPath();ctx.arc(-s*.35,-s*.38,s*.07,0,TAU);ctx.arc(s*.35,-s*.38,s*.07,0,TAU);ctx.fill();
    }else if(mask==='colosse'){
      ctx.beginPath();ctx.moveTo(-s*.68,-s*.55);ctx.lineTo(s*.55,-s*.68);ctx.lineTo(s*.72,s*.48);ctx.lineTo(0,s*.75);ctx.lineTo(-s*.72,s*.48);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=d.accent;ctx.fillRect(-s*.38,-s*.06,s*.22,s*.12);ctx.fillRect(s*.16,-s*.06,s*.22,s*.12);ctx.beginPath();ctx.moveTo(-s*.36,s*.32);ctx.lineTo(0,s*.12);ctx.lineTo(s*.36,s*.32);ctx.stroke();
    }else if(mask==='horloger'){
      ctx.beginPath();ctx.arc(0,0,s*.67,0,TAU);ctx.fill();ctx.stroke();ctx.strokeStyle=d.accent;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-s*.42);ctx.moveTo(0,0);ctx.lineTo(s*.32,s*.18);ctx.stroke();for(let i=0;i<8;i++){const a=i*TAU/8;ctx.beginPath();ctx.moveTo(Math.cos(a)*s*.68,Math.sin(a)*s*.68);ctx.lineTo(Math.cos(a)*s*.84,Math.sin(a)*s*.84);ctx.stroke();}
    }else if(mask==='spectre'){
      ctx.beginPath();ctx.moveTo(0,-s*.78);ctx.quadraticCurveTo(-s*.68,-s*.48,-s*.52,s*.48);ctx.lineTo(-s*.25,s*.72);ctx.lineTo(0,s*.52);ctx.lineTo(s*.25,s*.72);ctx.lineTo(s*.52,s*.48);ctx.quadraticCurveTo(s*.68,-s*.48,0,-s*.78);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#29263c';ctx.beginPath();ctx.ellipse(-s*.22,-s*.08,s*.1,s*.18,0,0,TAU);ctx.ellipse(s*.22,-s*.08,s*.1,s*.18,0,0,TAU);ctx.fill();
    }else{
      ctx.beginPath();ctx.moveTo(0,-s*.78);ctx.quadraticCurveTo(-s*.67,-s*.55,-s*.58,s*.2);ctx.quadraticCurveTo(-s*.32,s*.72,0,s*.75);ctx.quadraticCurveTo(s*.32,s*.72,s*.58,s*.2);ctx.quadraticCurveTo(s*.67,-s*.55,0,-s*.78);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#332f3d';ctx.beginPath();ctx.ellipse(-s*.23,-s*.08,s*.11,s*.18,-.15,0,TAU);ctx.ellipse(s*.23,-s*.08,s*.11,s*.18,.15,0,TAU);ctx.fill();
    }
    ctx.restore();
  }
  // Armatures de masque en deux couches, amarrées au point d’appui.
  // Le signe reste lisible sans mouvement, même en mode classique.
  drawEliteCrest(kind,f,t,q,size){
    ctx.save();ctx.scale(size/64,size/64);
    ctx.strokeStyle=f.color;ctx.fillStyle='#241725';ctx.lineWidth=2;ctx.lineJoin='round';
    const beat=Math.sin(t*f.tone**.18*1.6);
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);ctx.translate(14,-17);
      ctx.beginPath();
      switch(kind){
        case 'guard':
          ctx.rotate(q*.38);ctx.moveTo(-2,1);ctx.lineTo(0,-19);ctx.lineTo(10,-25);
          ctx.lineTo(14,-9);ctx.lineTo(9,8);ctx.closePath();ctx.fill();ctx.stroke();
          ctx.fillStyle=f.color;ctx.fillRect(4,-16,3,14);break;
        case 'archer':
          ctx.translate(3+q*7,0);ctx.moveTo(2,-24);ctx.quadraticCurveTo(22,-6,2,17);
          ctx.lineTo(-q*10,-6);ctx.closePath();ctx.stroke();break;
        case 'hound':
          ctx.rotate(beat*.07-q*.3);ctx.moveTo(-4,-2);ctx.lineTo(13,-13);ctx.lineTo(18,-26);
          ctx.moveTo(10,-12);ctx.lineTo(8,-22);ctx.moveTo(14,-15);ctx.lineTo(24,-14);ctx.stroke();break;
        case 'wisp':
          ctx.rotate(.6+beat*.24+q*.5);ctx.ellipse(6,-14,6,16,0,0,TAU);ctx.fill();ctx.stroke();
          ctx.fillStyle=f.color;ctx.fillRect(4,-23,4,12);break;
        case 'slime':
          for(let j=0;j<3;j++){
            ctx.beginPath();ctx.arc(4+j*4,2-j*9+Math.cos(t*4+j)*3-q*9,6-j,0,TAU);ctx.fill();ctx.stroke();
          }break;
        case 'leech':
          ctx.moveTo(1,8);ctx.bezierCurveTo(24,-4,7,-24+beat*6,20,-31-q*14);
          ctx.quadraticCurveTo(11,-20,17,1);ctx.closePath();ctx.fill();ctx.stroke();break;
        case 'automaton':
          ctx.translate(7,-7-q*17);ctx.rotate(t*.8);ctx.arc(0,0,9,0,TAU);ctx.fill();ctx.stroke();
          ctx.fillStyle=f.color;for(let i=0;i<8;i++){ctx.rotate(TAU/8);ctx.fillRect(-2,-13,4,4);}break;
        case 'librarian':
          ctx.translate(3,beat*3);ctx.rotate(.31+q*.4);ctx.rect(-2,-20,14,24);ctx.fill();ctx.stroke();
          ctx.fillStyle=f.color;for(let j=0;j<3;j++)ctx.fillRect(1,-15+j*5,8,2);break;
        case 'maskhunter':
          ctx.rotate(.25+beat*.08+q*.7);ctx.moveTo(-4,8);ctx.lineTo(14,-23);ctx.lineTo(6,5);
          ctx.closePath();ctx.fill();ctx.stroke();break;
      }
      ctx.restore();
    }
    ctx.translate(0,-43);ctx.rotate(Math.PI/4);ctx.fillStyle='#1b1323';ctx.fillRect(-5,-5,10,10);
    ctx.strokeRect(-5,-5,10,10);ctx.fillStyle=f.color;ctx.fillRect(-2,-2,4,4);ctx.restore();
  }
  drawEnemy(e){
    if (e.bossKind) { this.drawGuardian(e); return; }
    ctx.save();ctx.translate(e.x,e.y);if(e.frozen>0){ctx.globalAlpha=.72;ctx.shadowColor='#7bdce2';ctx.shadowBlur=16;}if(e.hitFlash>0){ctx.filter='brightness(2.2)';}
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(0,e.r*.8,e.r*1.05,e.r*.38,0,0,TAU);ctx.fill();
    const frame=FOE_FRAMES.indexOf(e.kind);
    if(e.elite){
      const size=Math.max(55,e.r*4.05),f=e.elite;
      const t=this.reducedMotion||e.frozen>0?0:this.time;
      const q=e.windup?clamp(1-e.windup.remaining/e.windup.duration,0,1):0;
      this.drawEliteCrest(e.kind,f,t,this.reducedMotion?0:q,size);
      if(e.rest>0){
        ctx.strokeStyle='#b9ffcf';ctx.lineWidth=3;
        ctx.beginPath();ctx.arc(0,0,e.r+7,-Math.PI/2,TAU*e.rest/.51-Math.PI/2);ctx.stroke();
      }
    }
    if(art.foes?.naturalWidth&&frame>=0){
      const s=Math.max(55,e.r*4.05);
      const top=e.r*1.25-s;
      ctx.save();lean(e);
      if(e.elite&&!this.reducedMotion&&e.frozen<=0){
        const q=e.windup?1-e.windup.remaining/e.windup.duration:0;
        const lift=e.kind==='wisp'?Math.sin(this.time*4)*4:0;
        const squat=(e.kind==='hound'||e.kind==='slime'?.22:.09)*q;
        ctx.translate(0,lift+e.rest*8);ctx.scale(1+squat*.65,1-squat);
      }
      this.paintActor(e,'foes',frame,-s/2,top,s,s);
      ctx.restore();
      if(e.windup){
        ctx.fillStyle='#400f1d';ctx.beginPath();ctx.arc(0,top-20,12,0,TAU);ctx.fill();
        ctx.fillStyle='#fff1ad';ctx.textAlign='center';ctx.font='bold 20px Georgia';ctx.fillText('!',0,top-13);
      }
      if(e.hp<e.maxHp){
        ctx.fillStyle='#19111e';ctx.fillRect(-21,top-6,42,6);
        ctx.fillStyle='#ff8690';ctx.fillRect(-20,top-5,40*clamp(e.hp/e.maxHp,0,1),4);
      }
      ctx.restore();return;
    }
    ctx.fillStyle=e.color;ctx.strokeStyle='rgba(20,15,25,.75)';ctx.lineWidth=2;
    if(e.kind==='guard'){
      ctx.beginPath();ctx.moveTo(-14,15);ctx.lineTo(-11,-14);ctx.lineTo(11,-14);ctx.lineTo(15,15);ctx.closePath();ctx.fill();ctx.stroke();this.drawMaskIcon('garde',0,-19,12,.9);
    }else if(e.kind==='archer'){
      ctx.beginPath();ctx.moveTo(-12,15);ctx.lineTo(-9,-13);ctx.lineTo(9,-13);ctx.lineTo(12,15);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle='#c8b38f';ctx.beginPath();ctx.arc(14,-2,11,-Math.PI/2,Math.PI/2);ctx.stroke();
    }else if(e.kind==='hound'){
      ctx.beginPath();ctx.ellipse(0,3,18,11,0,0,TAU);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(10,-2);ctx.lineTo(23,-8);ctx.lineTo(17,4);ctx.closePath();ctx.fill();
    }else if(e.kind==='wisp'){
      ctx.globalAlpha*=.82;ctx.beginPath();ctx.arc(0,-4,12,0,TAU);ctx.fill();ctx.beginPath();ctx.moveTo(-10,3);ctx.quadraticCurveTo(-5,22,0,9);ctx.quadraticCurveTo(6,24,11,2);ctx.fill();
    }else if(e.kind==='slime'){
      ctx.beginPath();ctx.moveTo(-17,12);ctx.quadraticCurveTo(-20,-11,0,-16);ctx.quadraticCurveTo(20,-11,17,12);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#d2d68a';ctx.beginPath();ctx.arc(-6,-4,3,0,TAU);ctx.arc(6,-4,3,0,TAU);ctx.fill();
    }else if(e.kind==='leech'){
      ctx.rotate(Math.sin(this.time*5+e.x)*.25);ctx.beginPath();ctx.ellipse(0,0,18,9,0,0,TAU);ctx.fill();ctx.stroke();ctx.fillStyle='#1b2729';ctx.beginPath();ctx.arc(10,0,5,0,TAU);ctx.fill();
    }else if(e.kind==='automaton'){
      roundedRect(ctx,-18,-20,36,40,5);ctx.fill();ctx.stroke();ctx.fillStyle='#e4844f';ctx.beginPath();ctx.arc(0,-3,6,0,TAU);ctx.fill();ctx.strokeStyle='#3b2d28';ctx.beginPath();ctx.moveTo(-24,-7);ctx.lineTo(-15,-7);ctx.moveTo(15,-7);ctx.lineTo(24,-7);ctx.stroke();
    }else if(e.kind==='librarian'){
      ctx.beginPath();ctx.moveTo(-14,15);ctx.lineTo(-11,-15);ctx.lineTo(11,-15);ctx.lineTo(14,15);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#c6b9e9';ctx.fillRect(-10,-12,20,17);ctx.fillStyle='#3d3757';ctx.fillRect(-6,-8,12,2);ctx.fillRect(-6,-3,9,2);
    }else if(e.kind==='maskhunter'){
      ctx.beginPath();ctx.moveTo(-15,15);ctx.lineTo(-13,-15);ctx.lineTo(13,-15);ctx.lineTo(15,15);ctx.closePath();ctx.fill();ctx.stroke();this.drawMaskIcon('anonyme',0,-18,12,.7);ctx.strokeStyle='#c16878';ctx.beginPath();ctx.moveTo(-18,10);ctx.lineTo(18,-12);ctx.stroke();
    }
    if(e.hp<e.maxHp){ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(-18,-e.r-17,36,4);ctx.fillStyle='#d96e75';ctx.fillRect(-18,-e.r-17,36*clamp(e.hp/e.maxHp,0,1),4);}
    ctx.restore();
  }
  // Décombres et fissures restent visibles jusqu’au départ. La récompense
  // reste au sol jusqu’au passage du héros, même après la fin des particules.
  drawButtresses(arena){
    if(!arena)return;
    const b=arena.boss,{frame,color}=b.guardian;
    const time=this.reducedMotion?0:b.motionTime;
    for(const a of arena.pillars){
      ctx.save();ctx.translate(a.x,a.y);
      const broken=a.health===0;
      const underfoot=dist(this.player,a)<50;
      ctx.fillStyle='#05060cdc';ctx.beginPath();ctx.ellipse(0,5,27,11,0,0,TAU);ctx.fill();
      if(broken){
        const q=this.reducedMotion?1:clamp(a.age/.52,0,1);
        for(let i=0;i<8;i++){
          const ray=i*TAU/8,stretch=18+hash2(i,a.index)*35;
          ctx.save();ctx.rotate(ray);
          ctx.lineWidth=2;ctx.strokeStyle='#151017';
          ctx.beginPath();ctx.moveTo(6,0);ctx.lineTo(13,-6);ctx.lineTo(22,0);ctx.lineTo(stretch,-5);ctx.stroke();
          if(!a.used){ctx.globalAlpha=.6;ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();}
          ctx.restore();
          const radius=7+easeOut(q)*stretch*.64;
          ctx.save();ctx.translate(Math.cos(ray)*radius,Math.sin(ray)*radius*.56-(1-q)*34-32*Math.sin(Math.PI*q));
          ctx.rotate(q*i);
          ctx.fillStyle='#493441';ctx.strokeStyle='#bd9863';ctx.lineWidth=1;
          ctx.beginPath();ctx.moveTo(-5,2);ctx.lineTo(-1,-6);ctx.lineTo(6,4);ctx.closePath();ctx.fill();ctx.stroke();
          ctx.restore();
        }
        if(!a.used){
          this.glow(0,-12,49,color,.56);
          ctx.translate(0,-15+Math.sin(time*3+a.index)*3);
          ctx.rotate(Math.PI/4);ctx.fillStyle=color;ctx.fillRect(-8,-8,16,16);
          ctx.fillStyle='#fff9de';ctx.fillRect(-4,-4,8,8);
          ctx.lineWidth=1.5;ctx.strokeStyle=color;ctx.strokeRect(-12,-12,24,24);
        }
      }else{
        if(underfoot)ctx.globalAlpha=.6;
        const shine=ctx.createLinearGradient(-18,0,18,0);
        for(const [at,tone] of [[0,'#2c2131'],[.19,'#cea570'],[.3,'#574257'],[.72,'#151326'],[1,'#755743']])shine.addColorStop(at,tone);
        const block=(x,y,w,h)=>{
          ctx.fillStyle=shine;ctx.strokeStyle='#c39867';ctx.lineWidth=1;
          roundedRect(ctx,x,y,w,h,3);ctx.fill();ctx.stroke();
        };
        block(-21,-6,42,12);block(-15,-40,30,33);block(-20,-47,40,9);
        this.glow(0,-44,50,color,.31);
        ctx.strokeStyle=color;ctx.lineWidth=1.75;
        ctx.beginPath();ctx.arc(0,-49,19,0,TAU);ctx.stroke();
        ctx.beginPath();ctx.arc(0,-49,15,0,TAU);ctx.stroke();
        // Une silhouette gravée, différente par matière, reste lisible sans texture.
        if(!paint('relics',frame,-16,-65,32,32)){
          ctx.save();ctx.translate(0,-49);
          for(let i=0;i<3+frame;i++){
            ctx.rotate(TAU/(3+frame));ctx.fillStyle=color;ctx.fillRect(-1,-12,2,11);
          }
          ctx.restore();
        }
        if(a.health===1){
          ctx.strokeStyle='#fff1ae';ctx.lineWidth=2.3;ctx.beginPath();ctx.moveTo(12,-54);
          ctx.lineTo(-3,-34);ctx.lineTo(5,-30);ctx.lineTo(-9,-16);ctx.lineTo(-4,-12);ctx.lineTo(-10,3);ctx.stroke();
        }
        for(const side of [-1,1]){
          ctx.save();ctx.translate(side*7,-18);ctx.rotate(Math.PI/4);
          ctx.fillStyle=a.health===1&&side===1?'#201c28':color;ctx.fillRect(-3,-3,6,6);ctx.restore();
        }
      }
      ctx.restore();
    }
  }
  drawTitanPanel(e){
    const c=e.formChange;
    if(!c||!e.arena)return;
    // Le volet se déploie sur le côté libre. Toute la bande marchable reste visible.
    const left=(this.map.bossArena.x-this.camera.x)*this.zoom;
    const w=Math.min(468,left-94);
    if(w<255)return;
    const q=clamp(1-c.remaining/c.duration,0,1),still=this.reducedMotion;
    const open=still?1:easeOut(clamp(Math.min(q,1-q)*6,0,1));
    const {color,frame,forms}=e.guardian;
    const h=w*9/16,top=176;
    ctx.save();ctx.translate(25-(1-open)*65,top);
    ctx.globalAlpha=open;
    ctx.fillStyle='#080916f2';ctx.fillRect(-4,-4,w+8,h+80);
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    if(!paint('colossi',frame,0,0,w,h))paint('world',frame+1,0,0,w,h);
    const shade=ctx.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#03051094');shade.addColorStop(.4,'#08061210');shade.addColorStop(1,'#050411f5');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    if(!still){
      ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();
      for(let j=0;j<=13;j++){
        const x=w*(q*1.35-.17)+Math.sin(j*8)*11,y=h*j/13;
        if(!j)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle='#fff0c8';
    ctx.font='bold 20px Georgia';ctx.fillText('MÉTAMORPHOSE   ·   '+(e.form===2?'II':'III'),16,30,w-27);
    ctx.font='bold 28px Georgia';ctx.fillText(forms[e.form-1],16,h-15,w-30);
    ctx.fillStyle=color;ctx.font='bold 21px Georgia';ctx.fillText(e.arena.summary(),15,h+29,w-26);
    ctx.fillStyle='#f8edd3';ctx.font='20px Georgia';ctx.fillText('Marchez sur les losanges',15,h+56,w-26);
    ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.strokeRect(0,0,w,h+72);
    ctx.restore();
  }
  drawGuardian(e) {
    const {color}=e.guardian, change=e.formChange;
    const time=this.reducedMotion?0:e.motionTime;
    const progress=change?clamp(1-change.remaining/change.duration,0,1):1;
    const lift=this.reducedMotion?0:Math.sin(Math.PI*progress);
    const tension=e.windup?clamp(1-e.windup.remaining/e.windup.duration,0,1):0;
    const scale=[0,1.15,1.43,1.74];
    const factor=change&&!this.reducedMotion?lerp(scale[change.from],scale[e.form],easeOut(progress)):scale[e.form];
    const size=Math.max(122,e.r*3.96)*factor;
    const hero=this.player;
    const overlap=hero.y<e.y && hero.y>e.y-size && Math.abs(hero.x-e.x)<size*.45;
    const mirror=e.rite?.mirror;
    if (mirror) {
      ctx.save();ctx.translate(mirror.x,mirror.y+e.r*.65);ctx.scale(-1,1);
      ctx.globalAlpha=.48;
      this.drawGuardianFigure(e,e.form,size*.85,time,0);
      ctx.restore();
    }
    ctx.save();ctx.translate(e.x,e.y);
    ctx.fillStyle='rgba(0,0,0,.4)';
    ctx.beginPath();ctx.ellipse(0,e.r*.86,e.r*1.15,e.r*.39,0,0,TAU);ctx.fill();
    if (e.form>1 || e.windup) this.glow(0,-size*.29,size*.74,color,.23+.24*lift+.15*tension);
    ctx.translate(0,e.r*1.2-15*lift);
    if(e.frozen>0){ctx.globalAlpha=.72;ctx.shadowColor='#7bdce2';ctx.shadowBlur=14;}
    if(overlap)ctx.globalAlpha*=.4;
    if(e.hitFlash>0&&!this.reducedMotion)ctx.filter='brightness(1.7)';
    if (change && !this.reducedMotion) {
      // La nouvelle silhouette se déploie des pieds à la tête, sur le même appui au sol.
      const seam=12-progress*(size*1.28+18);
      for (const before of [true,false]) {
        ctx.save();ctx.beginPath();
        ctx.rect(-size,seam,2*size,(before?-2:2)*size);ctx.clip();
        this.drawGuardianFigure(e,before?change.from:e.form,size,time,lift);
        ctx.restore();
      }
      ctx.fillStyle=color;ctx.globalAlpha*=lift;
      ctx.fillRect(-size*.51,seam-1,size*1.02,2);
      for (let i=0;i<9;i++) {
        const x=(i-4)*size*.111;
        ctx.fillRect(x,seam-4,1.5,8+14*Math.abs(Math.sin(i*3.7+progress*4)));
      }
    } else {
      this.drawGuardianFigure(e,e.form,size,time,tension);
    }
    if(e.windup){
      const y=-size-20;
      ctx.globalAlpha=1;
      ctx.fillStyle='#400f1d';ctx.beginPath();ctx.arc(0,y,12,0,TAU);ctx.fill();
      ctx.fillStyle='#fff1ad';ctx.textAlign='center';ctx.font='bold 20px Georgia';ctx.fillText('!',0,y+7);
    }
    ctx.restore();
  }
  drawGuardianFigure(e,form,size,time,tension) {
    const {frame,color}=e.guardian;
    const sheet=form===3?(this.state.cycle&&art.eclipse?.naturalWidth?'eclipse':'crowned'):form===2?'ascended':'foes';
    ctx.save();ctx.scale(size/100,size/100);
    lean(e);
    ctx.lineJoin='round';ctx.lineCap='round';
    this.drawGuardianRegalia(e,form,time,tension,color);
    if(e.bossKind==='conservator'&&form>1)this.drawAutomaton(0,-58,.58,this.reducedMotion?0:time,tension);
    if (!this.reducedMotion) {
      // Le pivot reste au sol. Le gardien arme sa charge dans la direction annoncée.
      const tilt=e.charge>0 ? .11*e.chargeDir.x : e.telegraph>0 ? -.065*tension*e.chargeDir.x : 0;
      ctx.rotate(tilt);
    }
    if(!this.paintActor(e,sheet,form===1?FOE_FRAMES.indexOf(e.bossKind):frame,-50,-100,100,100)
       && (form===1 || !paint('foes',FOE_FRAMES.indexOf(e.bossKind),-50,-100,100,100))) {
      ctx.translate(0,-36);
      this.drawBossBody(e);
    }
    ctx.restore();
  }
  drawGuardianRegalia(e,form,t,tension,color) {
    const count=form+1;
    const open=1+.14*tension;
    const wave=Math.sin(t*3);
    ctx.save();ctx.translate(0,-52);ctx.strokeStyle=color;ctx.lineWidth=1;
    ctx.fillStyle='#201826';ctx.globalAlpha*=.86;
    const line=(x,y,u,v)=>{
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
    };
    const joint=(x,y,r)=>{
      ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.stroke();
    };
    // Épaules symétriques, avec un pivot propre à chaque articulation.
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);
      switch(e.bossKind){
        case 'marshal': {
          const pivot=-.22-.12*wave-.32*tension;
          line(10,-16,43,-35);
          ctx.translate(43,-35);joint(0,0,2);ctx.rotate(pivot);
          line(0,0,0,18);
          ctx.translate(0,18);ctx.rotate(.2*Math.sin(t*3-.8));
          ctx.beginPath();ctx.moveTo(-7,8);ctx.quadraticCurveTo(-5,7,-4,1);
          ctx.arc(0,1,4,Math.PI,TAU);ctx.quadraticCurveTo(5,7,7,8);
          ctx.closePath();ctx.fill();ctx.stroke();joint(0,10,1.4);
          break;
        }
        case 'doe':
          for(let i=0;i<count;i++){
            ctx.save();ctx.translate(28,-20);ctx.rotate(i*.4-.5-.17*tension);
            const reach=(20+3*form)*open;
            ctx.beginPath();ctx.moveTo(0,0);
            for(let k=1;k<=5;k++){
              const y=(k%2?1:-1)*3+Math.sin(k*3+t*6+i)*1.6;
              ctx.lineTo(k*reach/5,y);
            }
            ctx.stroke();ctx.restore();
          }
          break;
        case 'choir':
          for(let i=0;i<count;i++){
            const angle=t*1.5+i*TAU/count;
            const x=43*open+Math.cos(angle)*5,y=26*Math.sin(angle);
            ctx.beginPath();ctx.moveTo(19,5);
            ctx.bezierCurveTo(30,18,42,y-10,x,y);ctx.stroke();
            joint(x,y,3.8);line(x-1,y-2,x+1,y-2);
          }
          break;
        case 'mother': {
          ctx.translate(24,18);ctx.rotate(-.43-.38*tension+.09*wave);
          ctx.lineWidth=3;line(0,0,20,0);ctx.translate(20,0);
          joint(0,0,3);
          ctx.rotate(-.94+.23*wave-.4*tension);line(0,0,17,0);
          ctx.lineWidth=.9;ctx.fillRect(15,-7,8,14);ctx.strokeRect(15,-7,8,14);
          for(let n=0;n<3;n++)line(17,-4+4*n,21,-4+4*n);
          break;
        }
        case 'prince':
          for(let i=0;i<count;i++){
            ctx.save();ctx.rotate((i-(count-1)*.5)*.49+.07*wave);
            line(17,0,44*open,0);ctx.translate(46*open,0);
            ctx.rotate(.26*Math.sin(t*2+i));
            this.drawMaskIcon(['garde','corneille','phalene','spectre'][i],0,0,8,.95);
            ctx.restore();
          }
          break;
        case 'conservator':
          for(let i=0;i<count;i++){
            const x=45+i*3;
            ctx.save();ctx.translate(x,-29+i*6);
            ctx.rotate(-.21+.075*Math.sin(t*2+i)-tension*.36);
            const chain=19+i*4;
            line(0,0,0,chain);joint(0,chain,1.8);
            ctx.translate(0,chain);ctx.rotate(.15*Math.sin(t*2+i-.75));
            ctx.beginPath();ctx.moveTo(-2,3);ctx.lineTo(2,3);ctx.lineTo(0,17);ctx.closePath();
            ctx.fill();ctx.stroke();ctx.restore();
          }
          break;
      }
      ctx.restore();
    }
    ctx.restore();
  }
  drawBossBody(e){
    const time=this.reducedMotion?0:e.motionTime;
    const pulse=1+.035*Math.sin(time*3);ctx.scale(pulse,pulse);ctx.strokeStyle='#261d28';ctx.lineWidth=3;
    if(e.bossKind==='marshal'){
      ctx.fillStyle='#596574';ctx.beginPath();ctx.moveTo(-30,25);ctx.lineTo(-23,-30);ctx.lineTo(23,-30);ctx.lineTo(30,25);ctx.closePath();ctx.fill();ctx.stroke();this.drawMaskIcon('garde',0,-37,24,1);for(let i=-2;i<=2;i++){ctx.strokeStyle='#d8bd74';ctx.beginPath();ctx.arc(i*13,6,6,0,TAU);ctx.stroke();}
    }else if(e.bossKind==='doe'){
      ctx.fillStyle='#6b785f';ctx.beginPath();ctx.ellipse(0,4,30,18,0,0,TAU);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(18,-5);ctx.lineTo(34,-16);ctx.lineTo(25,3);ctx.fill();ctx.strokeStyle='#aee3e0';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(20,-10);ctx.lineTo(28,-35);ctx.lineTo(40,-50);ctx.moveTo(28,-35);ctx.lineTo(18,-48);ctx.stroke();
    }else if(e.bossKind==='choir'){
      ctx.fillStyle='#4f7a7d';ctx.beginPath();ctx.arc(0,0,34,0,TAU);ctx.fill();ctx.stroke();for(let i=0;i<5;i++){const a=i*TAU/5+this.time*.15;this.drawMaskIcon(i%2?'crapaud':'phalene',Math.cos(a)*22,Math.sin(a)*22,10,.8);}ctx.strokeStyle='#b8c47d';ctx.beginPath();ctx.arc(0,0,25+4*Math.sin(this.time*5),0,TAU);ctx.stroke();
    }else if(e.bossKind==='mother'){
      ctx.fillStyle='#6f5042';roundedRect(ctx,-35,-35,70,70,12);ctx.fill();ctx.stroke();ctx.fillStyle='#e36d3b';ctx.beginPath();ctx.arc(0,0,13,0,TAU);ctx.fill();for(let i=0;i<6;i++){const a=i*TAU/6;ctx.strokeStyle='#9a7462';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(Math.cos(a)*30,Math.sin(a)*30);ctx.lineTo(Math.cos(a)*47,Math.sin(a)*47);ctx.stroke();}
    }else if(e.bossKind==='prince'){
      ctx.fillStyle='#554d6e';ctx.beginPath();ctx.moveTo(-29,28);ctx.lineTo(-20,-30);ctx.lineTo(20,-30);ctx.lineTo(29,28);ctx.closePath();ctx.fill();ctx.stroke();const masks=['garde','corneille','phalene','crapaud'];for(let i=0;i<4;i++){const a=this.time*.4+i*TAU/4;this.drawMaskIcon(masks[i],Math.cos(a)*38,Math.sin(a)*22-8,10,.75);}this.drawMaskIcon(MASK_ORDER[Math.floor(this.time)%MASK_ORDER.length],0,-36,20,1);
    }else{
      ctx.fillStyle='#72636a';ctx.beginPath();ctx.moveTo(-34,32);ctx.lineTo(-25,-30);ctx.lineTo(25,-30);ctx.lineTo(34,32);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#edcf87';ctx.beginPath();ctx.moveTo(-24,-32);ctx.lineTo(-18,-58);ctx.lineTo(-5,-40);ctx.lineTo(0,-66);ctx.lineTo(9,-40);ctx.lineTo(21,-58);ctx.lineTo(25,-32);ctx.closePath();ctx.fill();this.drawMaskIcon('anonyme',0,-27,23,1);ctx.strokeStyle='#edcf87';ctx.globalAlpha=.45;ctx.beginPath();ctx.arc(0,-8,50+5*Math.sin(this.time*2),0,TAU);ctx.stroke();
    }
    if(e.telegraph>0){ctx.strokeStyle='#efb0a1';ctx.globalAlpha=.55+.35*Math.sin(this.time*18);ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,e.r+14,0,TAU);ctx.stroke();}
  }
  drawPuddle(p){
    ctx.save();ctx.globalAlpha=clamp(p.life,0,1)*.38;ctx.fillStyle=p.color;ctx.beginPath();ctx.ellipse(p.x,p.y,p.r,p.r*.62,0,0,TAU);ctx.fill();ctx.restore();
  }
  dangerCue(){
    const p=this.player;
    if(!p||this.mode!=='playing')return null;
    // En cas de chevauchement, signaler d'abord la menace sur le joueur, puis la plus proche dans le temps.
    let first=null;
    const mark=(kind,time,max,near,elite)=>{
      if(!(time>0)||first&&(first.near&&!near||first.near===near&&first.time<=time))return;
      first={kind,time,max,near,elite};
    };
    for(const z of this.warnings){
      if(z.fired||z.source?.dead||dist(p,z)>z.r+295)continue;
      mark('area',z.t,z.max,dist(p,z)<z.r+p.r);
    }
    for(const e of this.enemies){
      const a=e.windup;
      if(e.dead||!a||dist(p,e)>Math.max(520,a.range+60))continue;
      const origin=a.origin||e;
      const x=p.x-origin.x,y=p.y-origin.y;
      const near=a.zone?dist(p,a.zone)<a.zone.r+p.r:a.angles.some(angle=>{
        const c=Math.cos(angle),s=Math.sin(angle),forward=c*x+s*y;
        return forward>=-p.r&&(a.kind!=='charge'||forward<a.range+p.r+e.r)
          &&Math.abs(c*y-s*x)<p.r+(a.kind==='charge'?e.r+4:8);
      });
      mark(a.kind,a.remaining,a.duration,near,a.elite);
    }
    for(const b of this.projectiles){
      if(b.remove||b.owner!=='enemy'||b.source?.dead)continue;
      const x=p.x-b.x,y=p.y-b.y,v=b.vx*b.vx+b.vy*b.vy;
      if(!v)continue;
      const dot=x*b.vx+y*b.vy,det=dot*dot-v*(x*x+y*y-(p.r+b.r)**2);
      if(dot<=0||det<0)continue;
      const time=(dot-Math.sqrt(det))/v;
      if(time>0&&time<=.6&&time<b.life&&this.clearTrajectory(b,time))mark('incoming',time,.6,true);
    }
    if(!first)return null;
    if(first.elite)return {...first,label:first.elite.label,action:first.near?first.elite.hint:'Maintenez l’écart'};
    const [label,action]={
      slash:['FRAPPE','Reculez'],shot:['TIR','Décalez-vous'],charge:['CHARGE','Quittez l’axe'],
      area:['IMPACT','Sortez du cercle'],volley:['SALVE','Visez un intervalle'],incoming:['PROJECTILE','Esquivez']
    }[first.kind];
    return {...first,label,action:first.near?action:'Gardez vos distances'};
  }
  dangerStrip(cue,x,y,w,touch){
    const strong=cue.near,fg=strong?'#fff5cd':'#ffe6b2';
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle=strong?'#410f1df5':'#1c1122f5';ctx.fillRect(0,0,w,40);
    ctx.strokeStyle=strong?'#ff9572':'#cca572';ctx.lineWidth=1.5;ctx.strokeRect(.5,.5,w-1,39);
    ctx.fillStyle=fg;ctx.strokeStyle=fg;ctx.lineWidth=2.3;
    ctx.save();ctx.translate(22,18);
    ctx.beginPath();
    if(cue.kind==='area'||cue.kind==='slash'){
      ctx.arc(0,0,10,0,TAU);ctx.stroke();ctx.beginPath();
      if(cue.kind==='slash'){ctx.moveTo(-9,9);ctx.lineTo(9,-9);}
      else ctx.arc(0,0,4,0,TAU);
    }else{
      const n=cue.kind==='volley'?3:1;
      for(let j=0;j<n;j++){
        ctx.save();ctx.rotate((j-(n-1)/2)*.73);
        ctx.moveTo(-9,0);ctx.lineTo(11,0);ctx.lineTo(6,4);ctx.moveTo(11,0);ctx.lineTo(6,-4);
        if(cue.kind==='charge'){ctx.moveTo(-5,-6);ctx.lineTo(1,0);ctx.lineTo(-5,6);}
        ctx.restore();
      }
    }
    ctx.stroke();ctx.restore();
    ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.font='bold '+(touch||input.largeText?22:17)+'px Georgia';
    ctx.fillText(cue.label+'  ·  '+cue.action,44,18,w-112);
    ctx.textAlign='right';ctx.fillText((Math.ceil(cue.time*10)/10).toFixed(1).replace('.',',')+' s',w-10,18,59);
    ctx.fillRect(1,35,(w-2)*clamp(cue.time/cue.max,0,1),4);ctx.restore();
  }
  drawZone(z,q){
    ctx.save();ctx.translate(z.x,z.y);ctx.fillStyle=z.color;
    ctx.globalAlpha=.16;ctx.beginPath();ctx.arc(0,0,z.r,0,TAU);ctx.fill();
    ctx.globalAlpha=.95;ctx.strokeStyle='#170818';ctx.lineWidth=6;ctx.stroke();
    ctx.strokeStyle=z.color;ctx.lineWidth=3;ctx.stroke();
    ctx.strokeStyle='#fff4d2';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,z.r*q,0,TAU);ctx.stroke();
    ctx.fillStyle='#fff4d2';
    for(let i=0;i<8;i++){ctx.rotate(TAU/8);ctx.fillRect(z.r-9,-1.5,8,3);}
    ctx.restore();
  }
  drawThreats(){
    for(const w of this.warnings)this.drawZone(w,clamp(1-w.t/w.max,0,1));
    for(const e of this.enemies){
      const a=e.windup;if(!a||e.dead)continue;
      const q=clamp(1-a.remaining/a.duration,0,1);
      if(a.zone){this.drawZone({...a.zone,color:a.color},q);continue;}
      const origin=a.origin||e;
      ctx.save();ctx.translate(origin.x,origin.y);
      for(const heading of a.angles){
        ctx.save();ctx.rotate(heading);
        const size=a.kind==='charge'?e.r:6;
        ctx.fillStyle=a.color;ctx.globalAlpha=.12+.14*q;ctx.fillRect(0,-size,a.range,2*size);
        ctx.globalAlpha=.85;ctx.strokeStyle='#fff0c1';ctx.lineWidth=1.7;
        ctx.setLineDash([8,6]);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(a.range,0);ctx.stroke();
        ctx.fillStyle='#fff1ba';ctx.fillRect(0,-1.6,a.range*q,3.2);
        for(let d=58;d<a.range;d+=78){
          ctx.beginPath();ctx.moveTo(d-7,-6);ctx.lineTo(d+3,0);ctx.lineTo(d-7,6);ctx.fill();
        }
        ctx.restore();
      }
      ctx.strokeStyle=a.color;ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,e.r+11,-Math.PI/2,TAU*q-Math.PI/2);ctx.stroke();
      ctx.restore();
    }
  }
  // Une empreinte par don. Tracés au-dessous des acteurs pour garder les attaques lisibles.
  drawGift(){
    const m=this.giftTrace;
    if(!m||this.reducedMotion)return;
    const q=clamp((this.state.playtime-m.start)/.58,0,1);
    if(q>=1)return;
    const p=this.player,ink=MASKS[m.mask].accent,light=MASKS[m.mask].color;
    ctx.save();ctx.translate(m.x,m.y+11);
    ctx.globalAlpha=Math.min(1,4*(1-q))*(this.bossActive?.67:.93);
    ctx.lineWidth=2;ctx.strokeStyle=ink;ctx.fillStyle=light;
    ctx.shadowColor=ink;ctx.shadowBlur=6;
    if(m.mask==='anonyme'||m.mask==='corneille'){
      // Fil tendu ou deux rangées de rémiges selon la ruée.
      const crow=m.mask==='corneille',length=Math.hypot(p.x-m.x,p.y-m.y);
      ctx.rotate(Math.atan2(p.y-m.y,p.x-m.x));
      for(const wing of [-1,1]){
        ctx.save();ctx.scale(1,wing);
        ctx.beginPath();ctx.moveTo(0,0);
        ctx.bezierCurveTo(length*.2,35*(1-q),length*.8,14,length,0);
        ctx.strokeStyle=crow?'#d8a8ff':'#fff2ca';ctx.stroke();
        if(crow)for(let i=1;i<=6;i++){
          const x=length*i/7;
          ctx.beginPath();ctx.moveTo(x,7);ctx.lineTo(x-25,17+12*q);ctx.lineTo(x-7,14);ctx.closePath();
          ctx.fillStyle=i%2?'#9669c2':'#45295e';ctx.fill();ctx.stroke();
        }
        ctx.restore();
      }
    }else if(m.mask==='crapaud'){
      ctx.translate(m.fx*55,m.fy*55);
      for(let i=0;i<10;i++){
        const a=i*2.4,r=12+29*easeOut(q);
        ctx.beginPath();ctx.arc(Math.cos(a)*r,Math.sin(a)*r*.65-54*q*(1-q),1+4*(i%3)*(1-q),0,TAU);
        ctx.fill();ctx.strokeStyle='#dcf89e';ctx.stroke();
      }
    }else{
      const clock=m.mask==='horloger',wing=m.mask==='phalene',stone=m.mask==='colosse',veil=m.mask==='spectre';
      const n=clock?12:wing?4:stone?9:veil?5:6;
      const r=stone?88:clock||wing?81:44;
      ctx.scale(1,.71);
      for(let i=0;i<n;i++){
        ctx.save();ctx.rotate(i*TAU/n+(stone?0:clock?-q*1.6:q*.42));
        const l=r*(.43+.64*easeOut(q));
        ctx.strokeStyle=i%2?ink:'#ffedbe';ctx.beginPath();
        if(stone){
          ctx.moveTo(9,0);
          for(let j=1;j<=6;j++)ctx.lineTo(l*j/6,(hash2(i,j,7)-.5)*20);
        }else if(clock){
          ctx.moveTo(0,-l);ctx.lineTo(0,-l+(i%3?7:15));
          if(i===0){ctx.moveTo(0,-l*.74);ctx.lineTo(0,0);ctx.lineTo(l*.43,0);}
        }else if(wing||veil){
          const width=wing?l*.58:l*.23;
          ctx.moveTo(0,-8);ctx.bezierCurveTo(-width,-l*.73,-width,-l*1.2,0,-l);
          ctx.quadraticCurveTo(width*1.37,-l*.76,0,-8);
          ctx.save();ctx.globalAlpha*=.28;ctx.fill();ctx.restore();
        }else{
          ctx.moveTo(-l*.44,-l*.82);ctx.lineTo(0,-l);ctx.lineTo(l*.44,-l*.82);
          ctx.lineTo(0,-l*.52);ctx.closePath();
        }
        ctx.stroke();ctx.restore();
      }
    }
    ctx.restore();
  }
  drawCombatArt(){
    const a=this.activeRelay();
    ctx.save();
    // L’or signale l’exécution. Le losange ouvert reprend la couleur du compagnon.
    for(const e of this.enemies){
      const finish=this.canFinish(e);
      if(!finish&&a?.enemy!==e)continue;
      if(dist(this.player,e)>650)continue;
      const x=e.x,y=e.y-e.r*(e.bossKind?3:2.9)-8;
      ctx.save();ctx.translate(x-32,y);
      ctx.strokeStyle='#24122d';ctx.lineWidth=3;
      ctx.fillStyle=finish?'#ffe192':COMPANIONS[this.activeCompanion()]?.color||'#fff';
      ctx.beginPath();ctx.moveTo(-10,0);ctx.lineTo(0,-11);ctx.lineTo(10,0);ctx.lineTo(0,11);ctx.closePath();
      ctx.stroke();ctx.fill();
      if(finish){ctx.beginPath();ctx.moveTo(-4,-2);ctx.lineTo(0,3);ctx.lineTo(4,-2);ctx.stroke();}
      else{
        ctx.fillStyle='#24122d';ctx.fillRect(-3,-3,6,6);
        ctx.strokeStyle=ctx.fillStyle='#fff4c4';ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(0,0,14,-Math.PI/2,TAU*(a.until-this.state.playtime)/3-Math.PI/2);ctx.stroke();
      }
      ctx.restore();
    }
    const b=this.artBeat,t=b?(this.state.playtime-b.start)/.48:1;
    if(t<1&&!this.reducedMotion){
      const accent=COMPANIONS[b.ally]?.color||MASKS[b.mask].accent;
      const reach=1-Math.pow(1-t,3);
      ctx.globalAlpha=Math.min(1,(1-t)*2);
      ctx.globalCompositeOperation='screen';
      if(b.ally>=0){
        // Deux fils entrelacés relient le compagnon à la cible.
        for(const side of [-1,1]){
          ctx.strokeStyle=side<0?accent:MASKS[b.mask].accent;ctx.lineWidth=3;
          ctx.beginPath();ctx.moveTo(b.ox,b.oy);
          ctx.bezierCurveTo(lerp(b.ox,b.x,.25),b.oy+side*54,lerp(b.ox,b.x,.75),b.y-side*62,b.x,b.y);ctx.stroke();
        }
      }
      ctx.translate(b.x,b.y);
      ctx.rotate(Math.atan2(b.y-b.oy,b.x-b.ox));
      const size=19+reach*(b.finish?50:35);
      ctx.strokeStyle=accent;ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(0,0,size*.76,0,TAU);ctx.stroke();
      // Les deux lames du sceau se séparent après l’impact.
      for(const side of [-1,1]){
        ctx.save();ctx.rotate(side*(b.counter?.58:.93));
        ctx.fillStyle=side===1?'#fff5d5':accent;
        ctx.beginPath();ctx.moveTo(-size,0);ctx.quadraticCurveTo(0,side*17,size,0);
        ctx.quadraticCurveTo(0,side*4,-size,0);ctx.fill();
        if(b.finish){
          ctx.translate(0,side*reach*29);ctx.rotate(side*t*.6);
          ctx.beginPath();ctx.moveTo(-15,0);ctx.lineTo(0,side*21);ctx.lineTo(15,0);ctx.closePath();ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }
  drawWorldEffects(){
    this.drawCombatArt();
    if(!this.reducedMotion)this.spray?.draw(ctx);
    for(const l of this.lines){ctx.save();ctx.globalAlpha=clamp(l.life/l.max,0,1)*.8;ctx.strokeStyle=l.color;ctx.lineWidth=4;ctx.setLineDash([12,8]);ctx.beginPath();ctx.moveTo(l.x1,l.y1);ctx.lineTo(l.x2,l.y2);ctx.stroke();ctx.restore();}
    for(const p of this.projectiles){ctx.save();ctx.translate(p.x,p.y);ctx.save();ctx.rotate(Math.atan2(p.vy,p.vx));ctx.globalAlpha=.63;ctx.fillStyle=p.color;ctx.beginPath();ctx.moveTo(-26,0);ctx.lineTo(0,-p.r);ctx.lineTo(0,p.r);ctx.fill();ctx.restore();ctx.fillStyle=p.color;ctx.shadowColor=p.color;ctx.shadowBlur=12;ctx.beginPath();ctx.arc(0,0,p.r,0,TAU);ctx.fill();ctx.fillStyle='#fff8e4';ctx.beginPath();ctx.arc(0,0,p.r*.48,0,TAU);ctx.fill();if(p.kind==='clock'){ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-p.r);ctx.stroke();}ctx.restore();}
    for(const r of this.rings){const q=1-r.life/r.max,rr=lerp(r.r,r.target,easeOut(q));ctx.save();ctx.globalAlpha=clamp(r.life/r.max,0,1)*.7;ctx.strokeStyle=r.color;ctx.fillStyle=r.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(r.x,r.y,rr,0,TAU);if(r.fill){ctx.globalAlpha*=.12;ctx.fill();ctx.globalAlpha*=5;};ctx.stroke();ctx.restore();}
    for(const p of this.particles){ctx.save();ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size*(.4+.6*p.life/p.max),0,TAU);ctx.fill();ctx.restore();}
    for(const f of this.floaters){ctx.save();ctx.globalAlpha=clamp(f.life/f.max,0,1);ctx.textAlign='center';ctx.font='700 15px Georgia';ctx.fillStyle='rgba(0,0,0,.7)';ctx.fillText(f.text,f.x+1,f.y+1);ctx.fillStyle=f.color;ctx.fillText(f.text,f.x,f.y);ctx.restore();}
  }
  drawLighting(){
    if(!this.lit)this.drawClassicLight();
    this.drawWeather();
    const g=ctx.createRadialGradient(W/2,H/2,175,W/2,H/2,745);
    g.addColorStop(0,'#00000000');g.addColorStop(.64,'#09061821');g.addColorStop(1,'#050410a6');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    if(this.flash>0&&!this.reducedMotion){ctx.fillStyle=`rgba(170,40,55,${this.flash*.55})`;ctx.fillRect(0,0,W,H);}
  }
  drawClassicLight(){
    const t=THEMES[this.map.theme],region=REGIONS.indexOf(this.map.id);
    const {wind,intensity,calm}=this.sky;
    ctx.save();ctx.globalAlpha=.32+intensity*.28;ctx.fillStyle=t.fog;ctx.fillRect(0,0,W,H);ctx.restore();
    const tone=['#f1ce87','#aecfff','#e1ffb3','#9fffe8','#ff9840','#c7b7ff','#ffe4a1'][region];
    ctx.save();ctx.globalCompositeOperation='screen';
    for(let i=0;i<4;i++){
      const x=150+i*410-this.camera.x*.13+wind*61;
      const slant=wind*82;
      ctx.globalAlpha=Math.min(1,(calm?1:.95)-intensity*.32+.12*Math.sin(this.sky.t*.45+i));
      const beam=ctx.createLinearGradient(x,0,x+100,500);
      beam.addColorStop(0,tone+'23');beam.addColorStop(1,tone+'00');ctx.fillStyle=beam;
      ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+95,0);ctx.lineTo(x+290+slant,560);ctx.lineTo(x+85+slant,560);ctx.fill();
    }
    ctx.restore();
  }
  panel(x,y,w,h,alpha=.82){ctx.fillStyle=`rgba(9,8,14,${alpha})`;roundedRect(ctx,x,y,w,h,10);ctx.fill();ctx.strokeStyle='rgba(232,199,124,.28)';ctx.lineWidth=1;ctx.stroke();}
  fade(x,y,w,h){
    ctx.save();ctx.translate(x,y);ctx.scale(Math.sign(w),Math.sign(h));
    const g=ctx.createRadialGradient(0,0,10,0,0,Math.abs(w));
    g.addColorStop(0,'#080810fa');g.addColorStop(.64,'#090815e8');g.addColorStop(.85,'#09081597');g.addColorStop(1,'#09081500');
    ctx.scale(1,Math.abs(h/w)*1.25);ctx.fillStyle=g;ctx.fillRect(0,0,Math.abs(w),Math.abs(w));ctx.restore();
  }
  gauge(x,y,w,q,color,steps){
    ctx.save();ctx.fillStyle='#281e2b';ctx.fillRect(x,y,w,13);
    const shine=ctx.createLinearGradient(0,y,0,y+13);
    shine.addColorStop(0,'#fff6e6');shine.addColorStop(.18,color);shine.addColorStop(1,color+'99');
    ctx.fillStyle=shine;ctx.fillRect(x,y,w*clamp(q,0,1),13);
    ctx.fillStyle='#0f0b1c88';for(let i=1;i<steps;i++)ctx.fillRect(x+i*w/steps,y,2,13);
    ctx.strokeStyle='#efd7a557';ctx.lineWidth=1;ctx.strokeRect(x-.5,y-.5,w+1,14);ctx.restore();
  }
  powerMark(x,y,w){
    const p=this.player;
    // Encoche = coût courant du prochain don, éveil compris.
    ctx.save();ctx.translate(x+w*p.powerCost()/p.maxStability,y);
    ctx.strokeStyle='#120b17';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,-2);ctx.lineTo(0,16);ctx.stroke();
    ctx.strokeStyle=p.stability<p.powerCost()?'#ff907c':'#fff4bf';ctx.lineWidth=2;ctx.stroke();
    ctx.restore();
  }
  drawThreshold(){
    const region=REGIONS.indexOf(this.map.id),large=input.touchCapable||input.largeText;
    const age=REGION_TITLE_SECONDS-this.areaTitle;
    const open=this.reducedMotion?1:easeOut(clamp(Math.min(age,this.areaTitle)/.6,0,1));
    const tone=THEMES[this.map.theme].accent;
    // Garder le centre jouable, même en arrivant par une couture en haut de carte.
    const y=this.arrivalY||236,heroY=(this.player.y-this.camera.y)*this.zoom;
    if((y===446&&(this.interactPrompt||input.touchCapable&&heroY<198))||Math.abs(heroY-y-18)<95)return;
    ctx.save();ctx.translate(W/2,y);ctx.globalAlpha=open;
    const shade=ctx.createLinearGradient(-417,0,417,0);
    shade.addColorStop(0,'#08051400');shade.addColorStop(.21,'#080514dc');
    shade.addColorStop(.79,'#080514dc');shade.addColorStop(1,'#08051400');
    ctx.fillStyle=shade;ctx.fillRect(-417,-54,834,108);
    ctx.textAlign='center';ctx.textBaseline='alphabetic';
    ctx.fillStyle='#fff4dd';ctx.font='bold '+(large?35:30)+'px Georgia';
    ctx.fillText(this.map.title,0,-6,521);
    ctx.fillStyle='#fae1c4';ctx.font='italic '+(large?25:21)+'px Georgia';
    ctx.fillText(this.map.subtitle,0,29,519);
    for(const side of [-1,1]){
      const x=side*(321-23*open);
      this.glow(x,0,52,tone,.26);
      if(!region||region===6)this.drawMaskIcon(region?'anonyme':this.player.mask,x,0,29);
      else if(!paint('relics',region-1,x-35,-35,70,70))this.drawMaskIcon('anonyme',x,0,29);
      const width=254*open;
      this.filament(-width,side*52,2*width);
    }
    ctx.restore();
  }
  renderHUD(){
    const p=this.player,d=MASKS[p.mask];
    if(this.mode!=='playing')return;
    const cue=this.dangerCue();
    const duel=this.bossActive&&!this.bossActive.dead&&this.playerInsideBossArena();
    if(cue&&!duel&&!this.maskWheel){
      const high=(p.y-this.camera.y)*this.zoom<235;
      this.dangerStrip(cue,482,high?251:input.touchCapable?176:12,444,input.touchCapable);
    }
    if(this.areaTitle>0&&!cue&&!duel&&!this.maskWheel)this.drawThreshold();
    if(input.touchCapable){this.renderTouchHUD(cue);return;}
    const heroX=(p.x-this.camera.x)*this.zoom,heroY=(p.y-this.camera.y)*this.zoom;
    ctx.save();if(heroY<170&&heroX<435)ctx.globalAlpha=.25;
    this.fade(0,0,490,152);
    ctx.strokeStyle='#cba665';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(67,66,42,0,TAU);ctx.stroke();
    this.effectDial(67,66,46);
    const items=this.worn(p.mask);
    this.drawVisage(items,67,65,41);
    ctx.textAlign='left';ctx.fillStyle='#ffedcd';ctx.font='bold 20px Georgia';ctx.letterSpacing='1px';
    ctx.fillText(d.name,125,41,221);
    if(p.upgraded()){ctx.fillStyle='#efd390';ctx.font='13px Georgia';ctx.fillText('ÉVEILLÉ',335,41);}
    ctx.letterSpacing='0px';
    this.gauge(126,54,231,p.hp/p.maxHp,'#df5f6b',p.maxHp);
    this.gauge(126,79,231,p.stability/p.maxStability,'#69c9ca',5);
    this.powerMark(126,79,231);
    ctx.fillStyle='#fff4e5';ctx.font=input.largeText?'bold 20px Georgia':'bold 15px Georgia';ctx.fillText(shownLife(p.hp)+' / '+p.maxHp,367,67);
    ctx.fillText(Math.floor(p.stability)+' / '+p.maxStability,367,92,76);
    ctx.font=input.largeText?'20px Georgia':'15px Georgia';ctx.fillStyle='#eadcc7';ctx.fillText(input.label('power')+'  '+d.power,125,119,178);
    const cooldown=s=>s>0?(Math.ceil(s*10)/10).toFixed(1).replace('.',',')+' s':'Prêt';
    const short=p.stability<p.powerCost();
    ctx.fillStyle=p.powerCD>0||short?'#ffaca2':'#9ed3c7';ctx.fillText(p.powerCD<=0&&short?'Stab.':cooldown(p.powerCD),308,119,51);
    ctx.fillStyle=p.dashCD>0?'#ec9494':'#e9c384';ctx.fillText(input.label('dash')+'  '+cooldown(p.dashCD),364,119,116);
    const art=this.artCaption();
    if(art){
      const y=items[1]?154:128;
      this.panel(114,y,328,30,.88);
      ctx.font=input.largeText?'bold 20px Georgia':'bold 17px Georgia';ctx.fillStyle='#ffe2a0';
      ctx.fillText(art,125,y+21,306);
    }
    if(items[1]){
      const partner=MASK_ORDER[items[1]-1];
      ctx.fillStyle=p.duoTime>0?'#ffe89a':'#abdedb';ctx.font=input.largeText?'bold 20px Georgia':'bold 16px Georgia';
      const text=p.duoTime>0?input.label('attack')+' · '+p.duoTime.toFixed(1)+' s':p.duoCD>0?p.duoCD.toFixed(1)+' s':'Prêt';
      ctx.fillText('Duo · '+MASKS[partner].name+'    '+text,125,146,340);
    }
    ctx.restore();ctx.save();if(heroY<150&&heroX>945)ctx.globalAlpha=.26;
    this.fade(W,0,-370,136);
    ctx.textAlign='right';ctx.fillStyle='#ffe0af';ctx.font=input.largeText?'23px Georgia':'18px Georgia';ctx.fillText(p.shards+' éclats     ·     '+p.memories+' / 5 souvenirs',W-36,45);
    ctx.font='14px Georgia';ctx.letterSpacing='1px';ctx.fillText('SCEAUX',W-236,91);
    SIGILS.forEach((s,i)=>{
      const x=W-205+i*39;
      if(p.sigils.includes(s)&&paint('relics',i,x-20,62,40,40))return;
      ctx.save();ctx.translate(x,83);ctx.rotate(Math.PI/4);ctx.strokeStyle='#d9ad6a';ctx.strokeRect(-7,-7,14,14);
      if(p.sigils.includes(s)){ctx.fillStyle='#e8c77c';ctx.fillRect(-6,-6,12,12);}
      ctx.restore();
    });
    ctx.restore();ctx.save();if(heroY>580&&heroX<605)ctx.globalAlpha=.23;
    this.fade(0,H,666,-144);
    ctx.textAlign='left';ctx.fillStyle='#ffcd82';ctx.font='bold 14px Georgia';ctx.letterSpacing='2px';
    ctx.fillText(this.map.title.toLocaleUpperCase('fr'),36,H-95,324);ctx.letterSpacing='0px';
    const clock=this.hourInfo();
    ctx.fillStyle='#ffe9c2';ctx.font='17px Georgia';ctx.fillText(WATCHES[clock.phase]+' · '+clock.weather,372,H-95,237);
    ctx.fillStyle='#fff7e8';ctx.font=input.largeText?'25px Georgia':'19px Georgia';ctx.fillText(this.getObjective(),36,H-63,input.largeText?670:545);
    ctx.fillStyle='#d1c5bc';ctx.font=input.largeText?'20px Georgia':'15px Georgia';ctx.fillText(`${input.label('wheel')}  Roue     ${input.label('mask-prev')} ${input.label('mask-next')}  Visages     ${input.label('map')}  Atlas     ${input.label('pause')}  Pause`,36,H-30,650);
    ctx.restore();

    if(this.bossActive&&!this.bossActive.dead&&this.playerInsideBossArena()){
      this.renderGuardianHUD(false,cue);
    }
    if(this.interactPrompt&&this.mode==='playing'){
      ctx.textAlign='center';ctx.font=input.largeText?'700 21px Georgia':'700 15px Georgia';const tw=ctx.measureText(this.interactPrompt).width+34;this.panel(W/2-tw/2,H-142,tw,38,.82);ctx.fillStyle='#f0e2c5';ctx.fillText(this.interactPrompt,W/2,H-117);
    }
    this.renderToasts();
    if(this.maskWheel)this.renderMaskWheel();
  }
  touchRecovery(){
    const keys=input.buttons,p=this.player;
    if(!keys)return;
    for(const [name,time] of [['power',p.powerCD],['dash',p.dashCD],['attack',p.attackCD]]){
      const value=time>0?(Math.ceil(time*10)/10).toFixed(1).replace('.',',')+' s':
        name==='power'&&p.stability<p.powerCost()?'STAB.':'';
      const b=keys[name];
      if(b&&b.dataset.recovery!==value)b.dataset.recovery=value;
    }
    keys.mute?.setAttribute('aria-pressed',String(audio.muted));
  }
  artCaption(){
    const b=this.artBeat,p=this.player,age=b?this.state.playtime-b.start:Infinity;
    if(p.counterTime>0)return 'Riposte · '+(input.touchCapable?'ATQ':input.label('attack'))+' · '+p.counterTime.toFixed(1).replace('.',',')+' s';
    if(age<1.05)return b.label;
    return this.artHint();
  }
  renderTouchHUD(cue){
    this.touchRecovery();
    const p=this.player,d=MASKS[p.mask];
    ctx.save();
    // Laisser visibles les passages en haut de carte, même sous les jauges.
    const heroY=(p.y-this.camera.y)*this.zoom;
    if(heroY<198)ctx.translate(0,356);
    this.panel(188,12,798,100,.9);
    this.drawVisage(this.worn(p.mask),235,61,37);
    this.effectDial(235,61,41);
    ctx.textAlign='left';ctx.fillStyle='#fce7bf';ctx.font=input.largeText?'bold 27px Georgia':'bold 22px Georgia';
    ctx.fillText(d.name,284,46,256);
    ctx.fillStyle='#f1d7ae';ctx.font='21px Georgia';
    const art=this.artCaption();
    if(art&&(p.counterTime>0||p.duoTime<=0)){ctx.fillStyle='#ffde89';ctx.fillText(art,284,83,268);}
    else if(p.duoTime>0){ctx.fillStyle='#ffde89';ctx.fillText('ATQ · Duo '+p.duoTime.toFixed(1)+' s',284,83,268);}
    else if(p.partner()&&p.duoCD>0){ctx.fillStyle='#e3c9b3';ctx.fillText('Duo dans '+p.duoCD.toFixed(1)+' s',284,83,268);}
    else ctx.fillText(`Éclats ${p.shards}     Sceaux ${p.sigils.length}/5`,284,83,268);
    this.gauge(576,33,236,p.hp/p.maxHp,'#df7582',p.maxHp);
    this.gauge(576,71,236,p.stability/p.maxStability,'#69c9ca',5);
    this.powerMark(576,71,236);
    ctx.fillStyle='#f5eede';ctx.font=input.largeText?'26px Georgia':'20px Georgia';
    ctx.fillText('Vie '+shownLife(p.hp)+'/'+p.maxHp,829,49,135);
    ctx.fillText('Stab. '+Math.floor(p.stability),829,87,135);
    ctx.textAlign='center';
    if(this.bossActive&&!this.bossActive.dead&&this.playerInsideBossArena()){
      // Bandeau indépendant des jauges qui se déplacent si le héros longe le haut.
      ctx.save();
      if(heroY<198)ctx.translate(0,-356);
      this.renderGuardianHUD(true,cue);
      ctx.restore();
    }else{
      ctx.font=input.largeText?'27px Georgia':'21px Georgia';this.panel(222,119,756,47,.87);
      ctx.fillStyle='#ffdea2';ctx.fillText(this.getObjective(),600,150,730);
    }
    if(heroY<198)ctx.translate(0,-356);
    if(this.interactPrompt){
      if(heroY>578)ctx.translate(0,-175);
      ctx.font=input.largeText?'bold 28px Georgia':'bold 23px Georgia';this.panel(460,605,360,56,.93);
      ctx.fillStyle='#ffdda1';ctx.fillText(this.interactPrompt,W/2,641,338);
    }
    ctx.restore();this.renderToasts();
  }
  drawBar(x,y,w,h,q,fg,bg,label='',labelInside=true){
    q=clamp(q,0,1);ctx.fillStyle=bg;roundedRect(ctx,x,y,w,h,h/2);ctx.fill();if(q>0){ctx.fillStyle=fg;roundedRect(ctx,x,y,w*q,h,h/2);ctx.fill();ctx.fillStyle='rgba(255,255,255,.12)';roundedRect(ctx,x+2,y+2,Math.max(0,w*q-4),Math.max(1,h*.32),h/3);ctx.fill();}
    if(label){ctx.save();ctx.shadowColor='#080611';ctx.shadowBlur=3;ctx.fillStyle='#fff9eb';ctx.font='bold 12px Georgia';ctx.textAlign='center';ctx.fillText(label,x+w/2,y+h/2+4);ctx.restore();}
  }
  effectDial(x,y,r){
    const p=this.player;
    const effect=p.maskLock>0?['Fissure',p.maskLock,3.5,'#ffb895']:
      p.phase>0?['Phase',p.phase,(p.upgraded()?4:2.8)+(p.talent(3)?.55:0),'#cab8ff']:
      p.block>0?['Égide',p.block,(p.upgraded()?2.2:1.6)+(p.talent(0)?.35:0),'#ffe6a1']:
      p.poison>0?['Poison',p.poison,4,'#c7ef93']:null;
    if(!effect)return;
    const [label,t,max,col]=effect;
    ctx.save();ctx.strokeStyle=col;ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(x,y,r,-Math.PI/2,TAU*clamp(t/max,0,1)-Math.PI/2);ctx.stroke();
    ctx.textAlign='center';ctx.font=input.touchCapable||input.largeText?'bold 18px Georgia':'bold 15px Georgia';
    ctx.fillStyle='#140f21';ctx.fillRect(x-53,y+r-20,106,23);
    ctx.fillStyle=col;ctx.fillText(label+' '+(Math.ceil(t*10)/10).toFixed(1).replace('.',',')+' s',x,y+r-3,102);
    ctx.restore();
  }
  renderToasts(){
    ctx.textAlign='right';let y=input.touchCapable?195:148;
    for(let i=this.toasts.length-1;i>=0;i--){const t=this.toasts[i],a=clamp(Math.min(t.life,(t.max-t.life)*4),0,1);ctx.globalAlpha=a;ctx.font=input.touchCapable?'bold 21px Georgia':'bold 16px Georgia';const w=ctx.measureText(t.text).width+28;this.panel(W-22-w,y,w,34,.75);ctx.fillStyle=t.color;ctx.fillText(t.text,W-36,y+22);y+=40;}
    ctx.globalAlpha=1;
  }
  renderMaskWheel(){
    ctx.fillStyle='rgba(2,2,6,.48)';ctx.fillRect(0,0,W,H);const cx=W/2,cy=H/2;
    ctx.save();ctx.translate(cx,cy);ctx.fillStyle='rgba(12,10,18,.88)';ctx.beginPath();ctx.arc(0,0,175,0,TAU);ctx.fill();ctx.strokeStyle='rgba(232,199,124,.35)';ctx.lineWidth=2;ctx.stroke();
    MASK_ORDER.forEach((m,i)=>{const a=-Math.PI/2+i*TAU/MASK_ORDER.length,x=Math.cos(a)*125,y=Math.sin(a)*125,un=this.player.unlocked.includes(m),active=this.player.mask===m;ctx.globalAlpha=un?1:.18;if(active){ctx.fillStyle='rgba(232,199,124,.18)';ctx.beginPath();ctx.arc(x,y,39,0,TAU);ctx.fill();ctx.strokeStyle=MASKS[m].accent;ctx.stroke();}this.drawMaskIcon(m,x,y,22,1);ctx.fillStyle=un?'#eee2d0':'#6f6972';ctx.font=input.largeText?'700 17px Georgia':'700 12px Georgia';ctx.textAlign='center';ctx.fillText(input.label('face'+i),x,y+38,62);});
    ctx.globalAlpha=1;ctx.fillStyle='#f0e5d3';ctx.font='700 18px Georgia';ctx.textAlign='center';ctx.fillText(MASKS[this.player.mask].short,0,5);ctx.font='12px Georgia';ctx.fillStyle='#b9afb9';ctx.fillText(input.touchCapable?'VISAGE ◀ / ▶':'Molette / LB-RB',0,28);ctx.restore();
  }
  // Le temps du monde est suspendu pendant une conversation. Seuls les visages,
  // sous-titres et ornements changent. La capture appartient à cette conversation.
  dialogueBackdrop(){
    const d=this.dialogue,shot=d.backdrop;
    if(shot&&shot.width===canvas.width&&shot.height===canvas.height&&d.artRevision===artRevision){
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(shot,0,0);ctx.restore();return;
    }
    this.renderWorld();
    if(d.noCapture)return;
    const frame=shot||document.createElement('canvas');
    frame.width=canvas.width;frame.height=canvas.height;
    const brush=frame.getContext('2d',{alpha:false});
    if(!brush){d.noCapture=true;return;}
    brush.drawImage(canvas,0,0);
    d.backdrop=frame;d.artRevision=artRevision;
  }
  expressionRow(i,text){
    const c=COMPANIONS[i],voice=this.voice,t=voice.elapsed;
    const reply=c.paths.some(path=>text===path.line||text.startsWith(path.text))||text.startsWith('Affinité 4/');
    const rest=reply?3:0;
    if(this.reducedMotion)return rest;
    // Le corbeau ferme son obturateur sur le même temps que les paupières.
    if(t>.75&&(t+.31*i)%3.68<.15)return 2;
    const audioOpen=voice.speaking();
    if(audioOpen!==null)return audioOpen?1:rest;
    // Sans piste PCM, marquer la ponctuation sans présumer d’un alignement phonétique.
    const pos=Math.floor((t-.18)*15);
    if(pos<0||pos>=text.length||/[.,…!?]/.test(text[pos]))return rest;
    return (pos+i)%7<3?1:0;
  }
  drawSpeaker(i,line,x,y,size){
    const row=this.expressionRow(i,line);
    if(!paint('expressions',4*row+i,x,y,size,size))paint('allies',i,x,y,size,size);
    ctx.save();ctx.translate(x+size/2,y+size/2);
    ctx.strokeStyle=COMPANIONS[i].color;ctx.lineWidth=2;
    for(let n=0;n<4;n++){
      const r=size/2-3;
      ctx.rotate(Math.PI/2);ctx.beginPath();
      ctx.moveTo(-r+17,-r);ctx.lineTo(-r,-r);ctx.lineTo(-r,-r+17);ctx.stroke();
    }
    ctx.restore();
  }
  renderDialogue(){
    const d=this.dialogue;if(!d)return;
    const actor=this.map?.entities.find(e=>(e.type==='npc'||e.type==='neighbor')&&e.name===d.speaker);
    const look=d.speaker==='La Tisseuse'?'weaver':actor?.id==='trone_muet'?null:actor?.look;
    const portrait=look==='weaver'?0:look?NPC_FRAMES.indexOf(look)+1:-1;
    const companion=COMPANIONS.findIndex(c=>c.name===d.speaker);
    const withFace=companion>=0?(art.expressions?.naturalWidth||art.allies?.naturalWidth):actor?.local?art.citizens?.naturalWidth:portrait>=0&&art.voices?.naturalWidth;
    ctx.save();
    const large=input.largeText;
    const shade=ctx.createLinearGradient(0,large?60:240,0,H);
    shade.addColorStop(0,'#05041000');shade.addColorStop(.42,'#080810ee');shade.addColorStop(1,'#04050bff');
    ctx.fillStyle=shade;ctx.fillRect(0,large?60:240,W,H);
    const x=withFace?328:98,width=1180-x;
    if(withFace){
      const who=this.castFor(d.speaker),line=d.lines[d.index];
      if(companion>=0)this.drawSpeaker(companion,line,60,416,239);
      else if(actor?.local){
        ctx.save();
        ctx.beginPath();ctx.rect(60,416,239,239);ctx.clip();
        paint('hours',this.hourInfo().phase,-34,416,425,239);
        ctx.fillStyle='#0a081d70';ctx.fillRect(60,416,239,239);
        this.glow(180,530,155,'#eac48b',.52);
        paint('citizens',actor.frame,15,401,328,328);
        ctx.restore();
      }
      else if(who<0)paint('voices',portrait,60,416,239,239);
      else this.stageFace(who,/[?！!]/.test(line)?1:/peur|perdu|mort|oubli|effac/.test(line)?2:d.index===d.lines.length-1?3:0,60,416,239,this.voice.elapsed);
      ctx.strokeStyle='#c09964';ctx.strokeRect(55.5,411.5,248,248);
      ctx.strokeStyle='#e6c6886b';ctx.strokeRect(63.5,419.5,232,232);
    }
    const line=d.lines[d.index],size=large?37:input.touchCapable?30:27;
    ctx.font=size+'px Georgia';
    const lines=wrapText(ctx,line,width), leading=size+8;
    const heading=Math.min(large?397:454,648-lines.length*leading-24);
    ctx.textAlign='left';ctx.fillStyle='#ffda96';ctx.font=large?'bold 36px Georgia':'bold 28px Georgia';ctx.fillText(d.speaker,x,heading,width-318);
    ctx.textAlign='right';ctx.fillStyle='#dbccba';ctx.font=large?'25px Georgia':'19px Georgia';
    ctx.fillText((d.index+1)+' / '+d.lines.length+(input.touchCapable?'     Touchez pour continuer':'     '+input.label('interact')+' / Entrée / A'),1180,heading,310);
    ctx.fillStyle='#97704c';ctx.fillRect(x,heading+21,width,1);
    ctx.textAlign='left';ctx.fillStyle='#fff0db';ctx.font=size+'px Georgia';
    let remaining=Math.floor(d.char);
    lines.forEach((text,i)=>{
      if(remaining>0)ctx.fillText(text.slice(0,remaining),x,heading+30+(i+1)*leading,width);
      remaining-=text.length+1;
    });
    this.filament(x,679,width);ctx.restore();
  }
  renderMaskUnlock(){
    const m=this.maskUnlock.mask,d=MASKS[m];
    ctx.save();ctx.fillStyle='#05050fee';ctx.fillRect(0,0,W,H);
    this.glow(324,356,312,d.accent,.47);
    paint('ornaments',1,94,126,460,460);this.drawMaskIcon(m,324,352,157);
    ctx.textAlign='left';ctx.fillStyle='#efc77c';ctx.font='19px Georgia';ctx.letterSpacing='4px';
    ctx.fillText('NOUVEAU VISAGE',615,156);ctx.letterSpacing='0px';
    ctx.fillStyle='#fff1d7';ctx.font='44px Georgia';ctx.fillText(d.name,615,223,594);
    ctx.fillStyle='#c9e0ee';ctx.font='21px Georgia';ctx.fillText(d.attack+'    ·    '+d.power,615,273,580);
    this.filament(607,305,565);ctx.fillStyle='#f6ede6';ctx.font=input.largeText?'31px Georgia':'24px Georgia';
    wrapText(ctx,d.description,590).forEach((l,i)=>ctx.fillText(l,615,350+i*(input.largeText?37:32)));
    ctx.fillStyle='#f5cf8c';ctx.font=input.largeText?'italic 28px Georgia':'italic 22px Georgia';
    wrapText(ctx,d.hint,590).forEach((l,i)=>ctx.fillText(l,615,510+i*34));
    ctx.fillStyle='#abe9ee';ctx.font=input.largeText?'25px Georgia':'20px Georgia';
    ctx.fillText('Pause › Équipement    ·    Associez deux visages',615,562,575);
    ctx.fillStyle='#fff4e2';ctx.font=input.largeText?'27px Georgia':'21px Georgia';ctx.fillText(input.touchCapable?'Touchez pour revêtir le masque':input.label('interact')+' / A   Revêtir le masque',615,605);
    this.gestureButton(TRY_GESTURE,'Essayer le geste sans danger'+(input.touchCapable?'':'   '+input.label('power')+' / X'));
    ctx.restore();
  }
  drawVisage(items,x,y,size){
    if(!items[5]||!paint('regalia',items[0],x-size,y-size,size*2,size*2)){
      this.drawMaskIcon(MASK_ORDER[items[0]],x,y,size);
    }
    if(items[2])paint('regalia',7+items[2],x+size*.38,y+size*.3,size*.82,size*.82);
    if(items[1])this.drawMaskIcon(MASK_ORDER[items[1]-1],x-size*.77,y+size*.78,size*.42);
  }
  drawOutfit(items,pose,size,front){
    const [face,,pin,cape,,finish]=items;
    const idle=pose.sheet==='actors'&&pose.action==='idle';
    const low=pose.action==='dash'||pose.action==='appear'||pose.action==='hit';
    const t=this.reducedMotion?0:this.state.playtime;
    const side=pose.row===0||pose.row===4?0:-1;
    const drag=(pose.flip?-1:1)*(this.reducedMotion?0:this.fabric?.tip||0);
    const flow=side*(low?.42:.26)+.06*Math.sin(t*3)+drag*.18;
    const rise=this.reducedMotion?0:this.fabric?.rise||0;
    const behind=pose.row===4||(pose.row===3&&!idle);
    ctx.save();ctx.scale(size/100,size/100);
    // Le manteau reste attaché à l'épaule. Seul l’ourlet suit le vent et les appuis.
    if(cape&&front===behind){
      const [,,light,dark,trim]=COSTUMES[cape];
      const y=low?-44:-55;
      const silk=ctx.createLinearGradient(-33,y,21,-4);
      silk.addColorStop(0,dark);silk.addColorStop(.35,light);silk.addColorStop(.67,dark);silk.addColorStop(.89,light);silk.addColorStop(1,dark);
      for(const wing of [-1,1]){
        const end=(behind?27:42)*wing+flow*90;
        const tip=-6-Math.abs(flow)*46-Math.cos(t*2.7+wing)*3-Math.min(7,Math.abs(drag)*4)-rise*13;
        ctx.fillStyle=silk;ctx.lineWidth=1.5;ctx.strokeStyle=trim;
        ctx.beginPath();ctx.moveTo(-3*wing,y);
        ctx.bezierCurveTo(32*wing,y-12,end*.95,tip-29,end,tip);
        ctx.lineTo(end-8*wing,tip-5);ctx.lineTo(end-12*wing,tip+3);
        ctx.quadraticCurveTo(end*.72,-9,flow*50,-17);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(6*wing,y-1);ctx.quadraticCurveTo(21*wing,y+3,end-9*wing,tip-10);ctx.stroke();
      }
    }
    if(front&&idle){
      const [x,y,width,height]=[[4,-67,24,26],[4,-72,45,46],[4,-68,36,37],[0,-65,30,27],
        [0,-67,45,42],[0,-69,33,36],[2,-67,35,38],[0,-69,30,29]][face];
      if(finish)paint('regalia',face,x-width/2,y-height/2,width,height);
      if(pin)paint('regalia',7+pin,x-8,face===3?-49:-46,16,16);
    }else if(front&&behind&&pin)paint('regalia',7+pin,-7,low?-45:-54,14,14);
    ctx.restore();
  }
  drawEmbroidery(items,primed){
    const trace=items[4];
    if(!trace&&!primed)return;
    const t=this.reducedMotion?0:this.state.playtime;
    const color=primed?'#fff5b4':COSTUMES[items[3]][4]||'#e3be80';
    ctx.save();ctx.translate(0,9);ctx.scale(1,.62);
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.7;
    ctx.rotate(t*.65);
    if(trace===1||primed){
      for(let i=0;i<3;i++){
        ctx.rotate(TAU/3);ctx.beginPath();
        ctx.arc(0,0,primed?36:31,0,1.53);ctx.stroke();
        ctx.fillRect(primed?34:29,-2,4,4);
      }
    }
    if(trace===2||trace===3){
      const n=trace===2?8:13;
      for(let i=0;i<n;i++){
        ctx.rotate(TAU/n);
        if(trace===3)ctx.fillRect(-1,30,2,i===0?8:4);
        else{
          const r=30+5*Math.sin(i*19+t*2);
          ctx.fillRect(-1,r-3,2,6);ctx.fillRect(-3,r-1,6,2);
        }
      }
    }
    ctx.restore();
  }
  renderTalents(){
    const {mask,ranks,budget,points,name,description,active,lock}=this.talentInfo();
    const large=input.touchCapable||input.largeText;
    const gold='#ffda91',cream='#fff0d6',teal='#9bede0',muted='#cfc3c5';
    const label=(title,x,y,w,font,color=cream)=>{
      ctx.fillStyle=color;ctx.font=font;ctx.fillText(title,x,y,w);
    };
    this.talentRects=[];
    const button=(x,y,w,h,run,fill,edge)=>{
      this.talentRects.push({x,y,w,h,run});
      ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);
      ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
    };
    ctx.save();paint('world',0,0,0,W,H);
    ctx.fillStyle='#080610ef';ctx.fillRect(0,0,W,H);
    this.glow(211,201,294,MASKS[mask].accent,.48);
    this.drawDrift(gold,25,0,0);
    ctx.textAlign='center';ctx.letterSpacing='3px';
    label('TALENTS',210,62,326,'bold 38px Georgia',gold);ctx.letterSpacing='0px';
    this.filament(43,88,332);
    this.drawMaskIcon(mask,210,191,91);
    label(MASKS[mask].name,210,318,348,'bold 28px Georgia');
    label('Maîtrise   '+budget+' / 4',210,372,335,'bold 27px Georgia',gold);
    ctx.textAlign='left';
    ['Visage acquis',...TRIALS].forEach((trial,i)=>{
      const done=!i||this.state.flags[trialKey(mask,i-1)];
      label((done?'◆   ':'◇   ')+trial,65,412+i*38,308,large?'25px Georgia':'22px Georgia',done?teal:muted);
    });
    ctx.textAlign='center';
    label('Points libres    '+points,210,580,314,'bold 27px Georgia',gold);
    button(42,610,337,82,()=>this.leaveTalents(),'#231c2b','#987550');
    label('‹   Équipement',210,662,311,'bold 27px Georgia');
    TALENTS[mask].forEach((path,b)=>{
      const x=413+b*417,hue=b?'#aabaff':gold;
      this.glow(x+197,76,138,hue,.16);
      if(!paint('talents',this.loomFace*2+b,x+17,19,104,104))this.drawMaskIcon(mask,x+69,71,44);
      label(path.name,x+253,73,239,'bold 32px Georgia',hue);
      label(ranks[b]+' / 3',x+253,110,215,'24px Georgia',cream);
      ctx.fillStyle='#755f56';ctx.fillRect(x+48,120,3,308);
      path.nodes.forEach(([title],level)=>{
        const id=b*3+level,y=151+level*108;
        const selected=id===this.talentIndex,paid=level<ranks[b],ready=level===ranks[b]&&points;
        const color=paid?teal:ready?gold:muted;
        button(x,y,390,88,()=>this.pickTalent(id),selected?'#5c392e':paid?'#15282e':'#191523',selected?gold:paid?'#537f80':'#574451');
        label(['I','II','III'][level],x+50,y+54,56,'bold 27px Georgia',selected?gold:color);
        ctx.textAlign='left';
        label(title,x+93,y+36,284,large?'bold 26px Georgia':'bold 24px Georgia');
        label(paid?'◆   Acquis':ready?'◇   Disponible':'◇   Verrouillé',x+93,y+68,284,large?'24px Georgia':'21px Georgia',color);
        ctx.textAlign='center';
      });
    });
    ctx.font=large?'28px Georgia':'25px Georgia';
    ctx.fillStyle=cream;
    wrapText(ctx,description,811).forEach((line,i)=>ctx.fillText(line,816,497+i*33,815));
    const help=input.touchCapable?'Touchez un rang puis confirmez.':'Flèches · Choisir     Entrée / A · Valider     Échap / B · Retour';
    label(this.talentNote||lock||help,816,578,802,large?'24px Georgia':'21px Georgia',this.talentNote?teal:lock?'#ffbf95':muted);
    button(413,610,807,82,()=>this.assignTalent(),lock?'#241f2a':'#5d382c',lock?'#756171':gold);
    label(lock?'Indisponible':(active?'Retirer · ':'Apprendre · ')+name,816,662,772,'bold 28px Georgia',lock?muted:cream);
    ctx.restore();
  }
  renderLoom(){
    const {row,face,items,current,value,details,lock}=this.loomInfo();
    const large=input.largeText||input.touchCapable,changed=current!==value;
    const hue=COSTUMES[items[3]][2]||MASKS[MASK_ORDER[face]].accent;
    ctx.save();
    paint('world',0,0,0,W,H);
    ctx.fillStyle='#090812ea';ctx.fillRect(0,0,W,H);
    this.glow(264,278,400,hue,.54);
    this.drawDrift('#e9c790',26,0,0);
    this.loomRects=[];
    const target=(x,y,w,h,run)=>this.loomRects.push({x,y,w,h,run});
    const label=(title,x,y,w,font,color='#eee5cd')=>{
      ctx.fillStyle=color;ctx.font=font;ctx.fillText(title,x,y,w);
    };
    ctx.textAlign='center';ctx.letterSpacing='3px';
    label('ÉQUIPEMENT',267,66,424,'bold 38px Georgia','#ffd694');
    ctx.letterSpacing='0px';this.filament(59,88,414);
    ctx.save();ctx.translate(268,376);ctx.scale(3,3);
    const still={action:'idle',sheet:'actors',row:0};
    ctx.save();ctx.translate(0,-14);ctx.scale(.95,.78);this.drawEmbroidery(items,false);ctx.restore();
    this.drawOutfit(items,still,88,false);
    if(!paint('actors',face,-44,-88,88,88))this.drawMaskIcon(MASK_ORDER[face],0,-47,34);
    this.drawOutfit(items,still,88,true);
    ctx.restore();
    if(!items[5]||!paint('regalia',face,59,130,86,86))this.drawMaskIcon(MASK_ORDER[face],102,173,43);
    if(items[1])this.drawMaskIcon(MASK_ORDER[items[1]-1],431,170,41);
    label(MASKS[MASK_ORDER[face]].name,267,455,443,'bold 30px Georgia','#fff1d2');
    label(duoCount(this.state.flags)+' / 28 duos découverts',267,492,432,large?'25px Georgia':'22px Georgia','#edd0a3');
    const key=input.touchCapable?'DON puis ATQ':input.label('power')+' puis '+input.label('attack')+'    ·    Manette X puis A';
    label(key,267,546,440,'bold 25px Georgia','#aae4e7');
    label('Sous '+(items[2]===4?'4':'2,4')+' s    ·    −'+(items[2]===8?8:12)+' de stabilité',267,581,437,large?'24px Georgia':'21px Georgia');
    label('Recharge du duo    '+(items[2]===7?4:5)+' s',267,613,430,large?'23px Georgia':'21px Georgia');
    label('‹   Pause',146,673,177,'bold 25px Georgia','#ffda97');
    target(43,627,213,77,()=>this.leaveLoom());
    ctx.fillStyle='#452e30';ctx.fillRect(264,627,224,77);
    ctx.strokeStyle='#e7c68b';ctx.strokeRect(264,627,224,77);
    label(input.touchCapable?'Talents':'Talents · '+input.label('power')+' / X',376,673,207,'bold 25px Georgia','#ffda97');
    target(264,627,224,77,()=>this.openTalents());
    LOOM_ROWS.forEach((title,i)=>{
      const y=23+75*i,active=row===i,selection=items[i],slot=this.loomItem(i,selection)[0];
      ctx.fillStyle=active?'#66402fcc':'#181627d9';
      ctx.fillRect(516,y,704,70);ctx.lineWidth=active?2:1;
      ctx.strokeStyle=active?'#ffd180':'#ae916066';ctx.strokeRect(516,y,704,70);
      ctx.textAlign='left';
      label(title,611,y+44,i===1||i===2?78:133,large?'25px Georgia':'22px Georgia','#e5c7a2');
      label(slot,755,y+44,359,large?'bold 26px Georgia':'bold 24px Georgia',active?'#fff3d4':'#e9e5e8');
      if(i===2&&selection)paint('regalia',7+selection,696,y+11,46,46);
      if(i===1&&selection)this.drawMaskIcon(MASK_ORDER[selection-1],715,y+35,23);
      ctx.textAlign='center';
      for(const step of [-1,1]){
        const x=step===-1?516:1130;
        label(step===-1?'‹':'›',x+45,y+47,78,'bold 41px Georgia',active?'#fff0c1':'#c3ac9d');
        target(x,y,90,70,()=>this.browseLoom(i,step));
      }
      target(606,y,524,70,()=>this.browseLoom(i,0));
    });
    ctx.textAlign='center';
    ctx.font=large?'25px Georgia':'22px Georgia';
    ctx.fillStyle='#efe5d7';const lines=wrapText(ctx,details,680);
    lines.forEach((l,i)=>ctx.fillText(l,868,502+i*29,684));
    const help=input.touchCapable?'Touchez les flèches puis Équiper.':'Flèches    ·    Choix     /     Entrée    ·    Équiper';
    const advice=lock||this.loomNote||(changed?'Aperçu    ·    Confirmez pour enregistrer.':help);
    label(advice,868,595,692,large?'24px Georgia':'21px Georgia',lock?'#ffba94':'#b8e3df');
    ctx.fillStyle=lock?'#302432':changed?'#734433':'#312735';ctx.fillRect(516,618,704,76);
    ctx.strokeStyle=lock?'#a56566':'#e7c68b';ctx.strokeRect(516,618,704,76);
    const caption=!row?'Choisir le duo':lock?'Indisponible':changed?'Équiper':row===1&&!value?'Aucun duo':'Équipé';
    label(caption,868,666,670,'bold 28px Georgia','#ffedc7');
    target(516,618,704,76,()=>this.equipLoom());
    ctx.restore();
  }
  gestureButton(r,text,enabled=true){
    ctx.save();ctx.fillStyle=enabled?'#271c2bec':'#11101de6';ctx.fillRect(r.x,r.y,r.w,r.h);
    ctx.strokeStyle=enabled?'#dca764':'#807678';ctx.strokeRect(r.x,r.y,r.w,r.h);
    ctx.textAlign='center';ctx.fillStyle=enabled?'#ffe2a9':'#c6bbbb';
    ctx.font=input.largeText||input.touchCapable?'bold 26px Georgia':'bold 22px Georgia';
    ctx.fillText(text,r.x+r.w/2,r.y+r.h/2+8,r.w-22);ctx.restore();
  }
  renderGestures(){
    const i=this.gestureIndex,step=GESTURES[i],available=this.gestureAvailable(i);
    const big=input.largeText||input.touchCapable;
    ctx.save();paint('world',step.region,0,0,W,H);
    ctx.fillStyle='#090815bb';ctx.fillRect(0,0,W,H);this.fade(0,0,1090,1180);
    ctx.textAlign='left';ctx.fillStyle='#ffebc5';ctx.font='42px Georgia';ctx.letterSpacing='3px';
    ctx.fillText('LES SEPT GESTES',75,73,365);ctx.letterSpacing='0px';
    ctx.font='bold 25px Georgia';ctx.fillStyle='#f8c884';ctx.fillText(this.practiceScore(),466,70,169);
    this.filament(56,102,560);
    GESTURES.forEach((g,j)=>{
      const r=this.gestureRow(j),y=r.y+r.h/2,unlocked=this.gestureAvailable(j);
      this.menuLine(g.name.toLocaleUpperCase('fr'),i===j,r);
      this.drawMaskIcon(g.mask,r.x+344,y,31,unlocked?1:.32);
      ctx.textAlign='right';ctx.font=big?'24px Georgia':'21px Georgia';
      ctx.fillStyle=!unlocked?'#c5bcd0':this.state.flags['practice_'+g.mask]?'#a0eed4':'#f1ca97';
      ctx.fillText(!unlocked?'À découvrir':this.state.flags['practice_'+g.mask]?'Réussi':'À essayer',r.x+r.w-10,y+8,151);
    });
    this.gestureButton(this.gestureBack(),this.gestureOrigin==='maskUnlock'?'Reprendre l’aventure':'Retour à la pause');
    this.glow(947,214,220,MASKS[step.mask].accent,.4);
    paint('ornaments',1,779,46,336,336);this.drawMaskIcon(step.mask,947,212,114);
    this.panel(660,381,580,228,.85);ctx.textAlign='center';
    ctx.fillStyle='#ffe2a9';ctx.font='34px Georgia';ctx.fillText(MASKS[step.mask].name,950,427,531);
    ctx.fillStyle='#ffefe0';ctx.font=big?'27px Georgia':'24px Georgia';
    wrapText(ctx,this.gestureInfo(i),519).forEach((line,j)=>ctx.fillText(line,950,475+35*j,525));
    ctx.fillStyle='#a7ded9';ctx.font=big?'24px Georgia':'21px Georgia';
    ctx.fillText(!i&&!this.player.unlocked.includes('garde')?'Le miroir vous prête ce visage.':'Sans ennemi ni dépense en campagne.',950,587,530);
    this.gestureButton(this.gestureStart(),available?(input.touchCapable?'Essayer le geste':'Essayer le geste    ·    Entrée / A'):'Visage requis',available);
    ctx.restore();
  }
  renderPractice(){
    const {room,step,hint,goal,done}=this.practice,p=room.player,big=input.largeText||input.touchCapable;
    room.renderWorld();
    if(input.touchCapable)room.touchRecovery();
    ctx.save();
    const x=(goal-room.camera.x)*room.zoom,y=(6.5*TILE-room.camera.y)*room.zoom;
    const color=done?'#a0eed4':'#ffdf95';
    this.glow(x,y,66,color,.42);
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.strokeStyle=color;ctx.lineWidth=3;
    ctx.strokeRect(-15,-15,30,30);ctx.fillStyle=color;ctx.fillRect(-6,-6,12,12);ctx.restore();
    ctx.fillStyle='#090815c9';ctx.fillRect(0,0,W,188);ctx.fillRect(0,483,W,H-483);
    this.filament(29,188,W-58);this.filament(29,483,W-58);
    ctx.textAlign='center';ctx.fillStyle=color;ctx.font='bold 24px Georgia';ctx.letterSpacing='3px';
    ctx.fillText(done?'SEUIL FRANCHI':'GESTE   '+(this.gestureIndex+1)+' / 7     ·     '+step.name.toLocaleUpperCase('fr'),640,45,652);
    ctx.letterSpacing='0px';ctx.fillStyle='#fff0d6';ctx.font=big?'bold 33px Georgia':'30px Georgia';
    ctx.fillText(hint,640,104,993);
    ctx.font=big?'25px Georgia':'22px Georgia';ctx.fillStyle='#f5cb92';
    ctx.fillText((input.touchCapable?'PAUSE':input.label('pause')+' / Start')+'  ·  Liste des gestes',640,156);
    if(done){
      this.gestureButton(PRACTICE_REPLAY,(input.touchCapable?'ATQ':input.label('attack')+' / A')+'   ·   Rejouer le geste');
      this.gestureButton(PRACTICE_NEXT,(input.touchCapable?'AGIR':input.label('interact')+' / Y')+'   ·   '+this.practiceNext());
    }else{
      this.drawMaskIcon(p.mask,489,550,48);
      ctx.fillStyle='#ffebc5';ctx.font=big?'bold 25px Georgia':'bold 22px Georgia';
      ctx.fillText(MASKS[p.mask].name,675,540,277);
      this.gauge(553,558,248,p.stability/p.maxStability,'#69c9ca',5);
      ctx.font=big?'24px Georgia':'20px Georgia';ctx.fillStyle='#c2dfd8';
      ctx.fillText((input.touchCapable?'AGIR':input.label('interact')+' / Y')+'   ·   Recommencer',640,652,367);
    }
    ctx.restore();
  }
  renderPause(){
    ctx.save();
    paint('title',0,0,0,W,H);
    ctx.fillStyle='#070812ca';ctx.fillRect(0,0,W,H);
    this.fade(0,0,970,840);
    ctx.textAlign='left';ctx.fillStyle='#f9e3be';ctx.font='43px Georgia';ctx.letterSpacing='6px';ctx.fillText('PAUSE',104,103);
    ctx.letterSpacing='0px';this.filament(58,126,595);
    this.gestureButton(GESTURES_BUTTON,'Gestes   '+this.practiceScore()+(input.touchCapable?'':'     →'));
    this.pauseRects=this.pauseOptions().map((option,i)=>{
      const r={x:76,y:146+i*68,w:594,h:60};
      this.menuLine(option==='SOUVENIRS'?'SOUVENIRS  ·  BESTIAIRE':option,i===this.pauseIndex,r);
      return r;
    });
    const stats=this.progress(),p=this.player,region=REGIONS.indexOf(this.map.id);
    paint('world',region,699,70,506,285);
    ctx.strokeStyle='#c8a05b';ctx.strokeRect(694,65,516,295);
    const tint=ctx.createLinearGradient(0,227,0,355);
    tint.addColorStop(0,'#09081500');tint.addColorStop(1,'#090815fa');
    ctx.fillStyle=tint;ctx.fillRect(699,227,506,128);
    ctx.textAlign='center';ctx.fillStyle='#ffe3bc';ctx.font='bold 27px Georgia';ctx.fillText(this.map.title,952,305,490);
    ctx.fillStyle='#efe4d3';ctx.font='21px Georgia';ctx.fillText(CYCLES[this.state.cycle]+'    ·    '+MASKS[p.mask].name+'    ·    '+p.sigils.length+' / 5 Sceaux',952,339,480);
    ctx.fillStyle='#f1c67e';ctx.font='bold 22px Georgia';
    ctx.fillText('ATLAS     '+stats.done+' / '+stats.total+'     ·     '+this.completion(stats.done,stats.total),952,407,470);
    this.gauge(706,428,492,stats.done/stats.total,'#e7b864',0);
    ctx.font=input.largeText||input.touchCapable?'25px Georgia':'22px Georgia';
    this.extraProgress().forEach(([name,n,total],i)=>{
      const x=697+(i%2)*267,y=491+Math.floor(i/2)*62;
      ctx.textAlign='left';ctx.fillStyle='#f3e7d8';ctx.fillText(name,x,y,101);
      ctx.textAlign='right';ctx.fillStyle=n===total?'#a1ebcf':'#f3d09a';ctx.fillText(n+'/'+total+'  ·  '+this.completion(n,total),x+238,y,130);
      ctx.fillStyle='#392d42';ctx.fillRect(x,y+13,238,5);
      ctx.fillStyle=n===total?'#86dec4':'#c592d2';ctx.fillRect(x,y+13,238*n/total,5);
    });
    const hour=this.hourInfo(),hb=HOUR_BUTTON;
    ctx.fillStyle='#eee1d4';ctx.textAlign='left';ctx.font='20px Georgia';
    ctx.fillText(this.formatTime(this.state.playtime)+'    ·    '+(this.state.deaths||0)+' défaite(s)',85,686,285);
    ctx.fillStyle='#241b2b';ctx.fillRect(hb.x,hb.y,hb.w,hb.h);ctx.strokeStyle='#c6945d';ctx.strokeRect(hb.x,hb.y,hb.w,hb.h);
    ctx.textAlign='center';ctx.fillStyle='#ffe2a9';ctx.font='bold 22px Georgia';
    ctx.fillText('Heures · '+WATCHES[hour.phase]+(input.touchCapable?'':'   '+input.label('map')),hb.x+hb.w/2,688,hb.w-21);
    ctx.fillStyle='#100c1dc7';ctx.fillRect(699,70,506,46);ctx.font='bold 21px Georgia';ctx.fillStyle='#ffe4b2';
    ctx.fillText('Jour '+hour.day+'    ·    '+hour.weather,952,100,468);
    const b=COMPANY_BUTTON,member=COMPANIONS[this.activeCompanion()];
    ctx.fillStyle='#241b2b';ctx.fillRect(b.x,b.y,b.w,b.h);
    ctx.strokeStyle='#c6945d';ctx.strokeRect(b.x,b.y,b.w,b.h);
    ctx.fillStyle='#ffe2a9';ctx.font='bold 23px Georgia';ctx.textAlign='center';
    ctx.fillText('Compagnons'+(member?' · '+member.name:'')+(input.touchCapable?'':'    '+input.label('power')+' / X'),951,689,484);
    ctx.restore();
  }
  renderControls(){
    this.openSettings();
  }
  renderCredits(){
    ctx.fillStyle='rgba(3,2,7,.82)';ctx.fillRect(0,0,W,H);this.panel(W/2-380,70,760,580,.96);ctx.textAlign='center';ctx.fillStyle='#f2e6d4';ctx.font='700 38px Georgia';ctx.fillText('VEILBOUND',W/2,138);ctx.fillStyle='#e8c77c';ctx.font='18px Georgia';ctx.fillText('Les Visages du Monde Brisé',W/2,174);
    const lines=['Concept, conception du jeu, programmation et interface',
      'Créé pour Darknigthmare • HTML5 Canvas, JavaScript et Web Audio',
      '8 formes jouables • 7 zones • 6 gardiens • 3 conclusions','',...VOICE_CREDITS];
    lines.forEach((l,i)=>{
      ctx.fillStyle=i===0||i===4?'#ffd593':'#f3e5d7';
      ctx.font=i===0||i===4?'bold 21px Georgia':'20px Georgia';
      ctx.fillText(l,W/2,234+i*42,710);
    });
    ctx.fillStyle='#bdb3b7';ctx.font='17px Georgia';ctx.fillText('Version '+GAME_VERSION,W/2,580);
    ctx.fillStyle='#e8c77c';ctx.font='19px Georgia';ctx.fillText('Échap / B / clic pour revenir',W/2,618);
  }
  renderUpgrade(){
    ctx.fillStyle='rgba(3,2,7,.72)';ctx.fillRect(0,0,W,H);this.panel(150,60,W-300,H-120,.97);ctx.textAlign='center';ctx.fillStyle='#f2e6d4';ctx.font='700 34px Georgia';ctx.fillText('MÉTIER D’ÉVEIL',W/2,112);ctx.fillStyle='#e8c77c';ctx.font='21px Georgia';ctx.fillText(`Éclats disponibles : ${this.player.shards}  •  Coût : 5 par masque`,W/2,145);
    const list=this.player.unlocked.filter(m=>m!=='anonyme');this.upgradeRects=[];
    list.forEach((m,i)=>{const y=190+i*55,active=i===this.upgradeIndex,done=this.player.upgrades[m],r={x:250,y:y-30,w:780,h:44};this.upgradeRects.push(r);ctx.fillStyle=active?'rgba(232,199,124,.12)':'rgba(255,255,255,.025)';roundedRect(ctx,r.x,r.y,r.w,r.h,8);ctx.fill();ctx.strokeStyle=active?MASKS[m].accent:'rgba(255,255,255,.06)';ctx.stroke();this.drawMaskIcon(m,286,y-8,15,done?1:.8);ctx.textAlign='left';ctx.fillStyle=active?'#f1e4cf':'#bcb3ba';ctx.font='700 19px Georgia';ctx.fillText(MASKS[m].name,316,y-3,235);ctx.fillStyle=done?MASKS[m].accent:'#a9a0a8';ctx.font='17px Georgia';ctx.fillText(done?'ÉVEILLÉ — dégâts +25 %, pouvoir renforcé':'Éveiller : dégâts +25 %, pouvoir renforcé et coût réduit',569,y-3,443);});
    this.upgradeBackRect={x:W/2-134,y:H-113,w:268,h:61};ctx.fillStyle='rgba(232,199,124,.09)';roundedRect(ctx,this.upgradeBackRect.x,this.upgradeBackRect.y,this.upgradeBackRect.w,this.upgradeBackRect.h,8);ctx.fill();ctx.strokeStyle='rgba(232,199,124,.35)';ctx.stroke();ctx.textAlign='center';ctx.fillStyle='#e8c77c';ctx.font='700 20px Georgia';ctx.fillText('REVENIR',W/2,H-76);
  }
  renderBestiary(){
    const book=this.bestiary(),f=book.pages[this.beastIndex],large=input.largeText||input.touchCapable;
    const portrait=(kind,x,y,size)=>{
      if(!paint('hunt',FOE_FRAMES.indexOf(kind),x,y,size,size))paint('foes',FOE_FRAMES.indexOf(kind),x,y,size,size);
      ctx.strokeStyle='#d3ab74';ctx.lineWidth=1;ctx.strokeRect(x-.5,y-.5,size+1,size+1);
    };
    ctx.save();ctx.fillStyle='#100c19';ctx.fillRect(0,0,W,H);
    ctx.textAlign='left';ctx.fillStyle='#ffe2ad';ctx.font='bold 34px Georgia';
    ctx.fillText('Bestiaire des élites',66,68);
    ctx.textAlign='right';ctx.font='bold 27px Georgia';ctx.fillText('Fiches    '+book.score,1214,66);
    ctx.fillStyle='#865c47';ctx.fillRect(66,88,1148,1);
    ctx.textAlign='center';
    book.pages.forEach((v,i)=>{
      const r=this.beastRect(i),selected=i===this.beastIndex;
      ctx.fillStyle=selected?'#462d3a':'#211927';ctx.fillRect(r.x,r.y,r.w,r.h);
      ctx.strokeStyle=selected?'#ffe9b8':'#695361';ctx.lineWidth=selected?3:1;ctx.strokeRect(r.x,r.y,r.w,r.h);
      if(v.known)portrait(v.kind,r.x+18,r.y+7,92);
      else {ctx.font='italic 52px Georgia';ctx.fillStyle='#c19f89';ctx.fillText('?',r.x+64,r.y+70);}
      ctx.fillStyle=selected?'#ffebc1':'#dfd5d9';ctx.font=large?'bold 23px Georgia':'20px Georgia';
      ctx.fillText((selected?'› ':'')+v.region,r.x+64,r.y+122,120);
    });
    this.gestureButton(CLOSE_BESTIARY,'‹   Retour aux souvenirs');
    const region=REGIONS.indexOf(f.map);
    paint('world',region,521,114,691,253);
    const shade=ctx.createLinearGradient(0,114,0,367);
    shade.addColorStop(0,'#1b132349');shade.addColorStop(1,'#100c19f8');ctx.fillStyle=shade;ctx.fillRect(521,114,691,253);
    if(f.known)portrait(f.kind,767,116,200);
    ctx.fillStyle='#ffebc9';ctx.font='bold 33px Georgia';
    ctx.fillText(f.known?f.name:'Une empreinte dans le voile',867,354,665);
    ctx.font=large?'italic 28px Georgia':'italic 24px Georgia';ctx.fillStyle='#f8e6d6';
    const lore=f.known?f.lore:'Approchez cette élite ou libérez sa région pour retrouver le témoignage de vos alliés.';
    wrapText(ctx,lore,671).forEach((line,i)=>ctx.fillText(line,867,406+33*i));
    ctx.fillStyle=f.known?f.color:'#ffdeb1';ctx.font='bold 24px Georgia';
    ctx.fillText(f.known?f.label+'    ·    '+f.delay.toFixed(2).replace('.',',')+' s    ·    '+(f.seen?'Vue sur le terrain':'Témoignage'):f.region,867,522,676);
    ctx.fillRect(536,538,660,1);
    ctx.fillStyle='#f8eee3';ctx.font=large?'28px Georgia':'24px Georgia';
    const advice=f.known?f.tactic:'Les élites portent un losange. Un arc vert signale le moment de riposter.';
    wrapText(ctx,advice,671).forEach((line,i)=>ctx.fillText(line,867,578+34*i));
    ctx.restore();
  }
  renderJournal(){
    if(this.beastIndex!=null)return this.renderBestiary();
    ctx.save();ctx.fillStyle='#0c0a13';ctx.fillRect(0,0,W,H);
    this.gestureButton(BESTIARY,'Bestiaire'+(input.touchCapable?'  ›':'    '+input.label('power')+' / X'));
    const memories=Object.keys(MEMORY_LORE),large=input.largeText;
    const entries=memories.filter(id=>this.state.collected[id]);
    ctx.textAlign='left';ctx.fillStyle='#f9e3bb';ctx.font='bold 34px Georgia';
    ctx.fillText('Souvenirs recousus',60,71);
    ctx.textAlign='right';ctx.fillStyle='#efc986';ctx.font='23px Georgia';
    const echoes=entries.filter(id=>this.state.flags['echo_'+id.split('_')[0]]).length;
    ctx.fillText(`${entries.length} / 5 souvenirs     ◆     ${echoes} / 5 témoins`,1220,68);
    ctx.fillStyle='#835e44';ctx.fillRect(60,92,1160,1);
    this.journalRects=[];ctx.textAlign='left';
    if(!entries.length){
      paint('world',7,60,124,716,403);
      ctx.fillStyle='#f6ddb4';ctx.font='bold 26px Georgia';ctx.fillText('Le premier fil',818,233);
      ctx.fillStyle='#e8dbd4';ctx.font=large?'30px Georgia':'23px Georgia';
      wrapText(ctx,'Un livre luit au nord de la Cité, au-delà de la porte militaire. Retrouvez-le pour entendre le Guetteur.',364).forEach((line,i)=>ctx.fillText(line,818,286+i*(large?39:34)));
    }else{
      entries.forEach((id,i)=>{
        const y=125+i*87,active=i===this.journalIndex,r={x:60,y,w:410,h:76};
        this.journalRects.push(r);
        ctx.fillStyle=active?'#483542':'#191621';ctx.fillRect(r.x,r.y,r.w,r.h);
        if(active){ctx.strokeStyle='#e3bd7a';ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);}
        paint('relics',memories.indexOf(id),72,y+10,56,56);
        ctx.fillStyle=active?'#fff0c8':'#e0d1cb';ctx.font=large?'bold 26px Georgia':'bold 20px Georgia';
        const title=wrapText(ctx,MEMORY_LORE[id].title,311);
        title.forEach((text,j)=>ctx.fillText(text,141,y+45+30*j-(title.length-1)*15));
      });
      const id=entries[this.journalIndex],index=memories.indexOf(id);
      const font=large?'30px Georgia':'22px Georgia',leading=large?37:29;
      ctx.font=font;
      const lines=wrapText(ctx,this.journalText(id),711);
      const top=Math.min(386,665-lines.length*leading-15);
      const h=top-173,w=h*10/3;
      paint('journal',index,509+(711-w)/2,125,w,h);
      ctx.fillStyle='#efc986';ctx.font=large?'bold 32px Georgia':'bold 25px Georgia';ctx.fillText(MEMORY_LORE[id].title,509,top);
      ctx.fillStyle='#f1e4d7';ctx.font=font;
      lines.forEach((line,i)=>ctx.fillText(line,509,top+14+(i+1)*leading));
    }
    this.journalBackRect={x:56,y:592,w:420,h:81};
    ctx.fillStyle='#352634';ctx.fillRect(60,600,410,62);ctx.fillStyle='#f6d29b';ctx.font=large?'bold 27px Georgia':'bold 21px Georgia';
    ctx.fillText('‹    Revenir à la pause',92,639);
    ctx.restore();
  }
  regionInfo(region){
    const {id,chests}=region;
    if(id==='hub')return this.state.ending?'Épilogue disponible auprès de la Tisseuse':'Refuge et métier d’éveil';
    if(!this.nodeUnlocked(id))return id==='palace'?'Accès après les cinq Sceaux':'Gardien à vaincre · '+BOSS_INFO[REGIONS[REGIONS.indexOf(id)-1]].name;
    const loot=chests.filter(k=>this.state.collected[k]).length;
    const memory=id==='palace'?'':this.state.flags['echo_'+id]?'    •    Témoignage recueilli':this.state.collected[id+'_mem_1']?'    •    Souvenir retrouvé':'    •    Souvenir à trouver';
    return 'Coffres '+loot+' / '+chests.length+memory+(this.state.flags['laurel_'+id]?'    •    Couronne':'');
  }
  regionHint(r){
    const id=r.id,w=WITNESSES[id];
    if(dawnAvailable(this.state,id)){
      const progress=this.aftermathProgress();
      const hint=this.aftermathHint(id);
      const missing=w&&this.state.collected[id+'_mem_1']&&!this.state.flags['echo_'+id];
      return `Refuges ${progress.done}/7 · ${hint}.`+(missing?` Témoin · ${r.witness.name} en ${MASKS[w[1]].name}.`:'');
    }
    if(id==='city'&&this.state.flags.echo_city){
      if(this.houseDecision())return 'Le nom d’Éloi est '+(this.houseDecision()==='public'?'sur le carillon.':'derrière la porte.')+' Retournez à la maison après le Palais.';
      return 'Au centre de la place, examinez la corde en Garde-Cloche ou en Corneille pour choisir qui se souviendra d’Éloi.';
    }
    if(!w||!this.state.flags['boss_'+id]||!this.state.collected[id+'_mem_1']||this.state.flags['echo_'+id])return r.hint;
    const witness=r.witness;
    return `Une autre voix vous attend. Parlez à « ${witness.name} » avec le masque « ${MASKS[w[1]].name} ».`;
  }
  vaultStatus(){
    const v=this.vault,site=VAULTS[v.id],room=this.vaultRoom(),a=v.board;
    if(!room)return site.reveal;
    switch(v.id){
      case 'city': return 'Coups '+a[0]+' / '+room.goal+'  ·  Dernière cloche '+(a[1]===-2?'répétée':room.bells[a[1]]||'aucune');
      case 'marsh': return 'But  A '+room.goal[0]+'   B '+room.goal[1]+'   C '+room.goal[2]+'   ·   Niveaux '+a.join(' / ');
      case 'palace': return 'Vous '+(a[0]+1)+'  ·  Reflet '+(a[1]+1)+'  ·  Étoile '+(room.goal+1);
      case 'forest': return 'Floraison '+a.filter(Boolean).length+' / '+a.length+'   ·   '+a.map(n=>n?'Fleur':'Graine').join('  ');
      case 'forge': return 'Heures   '+a.map(n=>[12,3,6,9][n]+' h').join('   ·   ');
      case 'archives': return 'Mot gravé   '+room.word+'   ·   Pages   '+a.map(i=>room.word[i]).join(' ');
    }
  }
  vaultNote(){
    const v=this.vault;
    if(v.saveFailed)return 'Écriture impossible. Gardez cette partie ouverte.';
    if(v.room===3){
      const count=this.vaultProgress().done;
      if(count===6)return 'Théâtre des échos · Nouvelle scène à l’Atelier';
      if(count===1&&!this.state.cycle)return 'Cape d’Éclipse · Pause puis Équipement';
      return 'Retrouvez les autres portes dans l’Atlas.';
    }
    if(v.failed)return 'Impasse · Annulez un geste ou réinitialisez la salle.';
    if(v.aid||v.message)return v.aid||v.message;
    return input.touchCapable?'Touchez un mécanisme ou demandez un indice.':
      'Flèches · Choisir     '+input.label('interact')+' / A · Agir     '+input.label('power')+' / X · Indice';
  }
  vaultDescription(){
    const v=this.vault,site=VAULTS[v.id],room=this.vaultRoom();
    const tool=this.vaultButtons()[v.cursor];
    let detail=room?room.name+'. '+site.rule:v.reward?'Deux éclats reçus.':'';
    if(room&&v.id==='palace')detail+=' Cases de 1 à 15 sur trois lignes de cinq. Murs '+room.walls.map(x=>x+1).join(', ')+'.';
    if(room&&v.id==='marsh')detail+=' Capacités '+room.caps.join(', ')+'.';
    return [detail,this.vaultStatus(),this.vaultNote(),'Sélection '+tool.label+'.'].join(' ');
  }
  drawRevers(e){
    const solved=this.state.flags[e.id],{sky,region}=this.hourInfo(),near=dist(this.player,e)<148;
    const c=solved?'#aaf4cb':'#bdf2ff',t=this.reducedMotion?0:this.state.playtime;
    ctx.save();ctx.translate(e.x,e.y-16);
    this.glow(0,0,near?87:50,c,near?.46:.18);
    ctx.fillStyle='#160f20';ctx.strokeStyle=c;ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,21,0,TAU);ctx.fill();ctx.stroke();
    if(near||solved)paint('ornaments',region*2+1,-18,-18,36,36);
    ctx.rotate(.13*Math.sin(t));
    for(let i=0;i<4;i++){
      ctx.fillStyle=i===sky?'#ffcd76':c;
      ctx.beginPath();ctx.moveTo(-5,-21);ctx.lineTo(0,i===sky?-36:-28);ctx.lineTo(5,-21);ctx.lineTo(0,-16);ctx.fill();
      ctx.rotate(Math.PI/2);
    }
    ctx.restore();
  }
  renderRevers(){
    const v=this.revers,site=REVERS[v.id],{note,count,detail}=this.reversInfo();
    const paper='#fff0d6',gold='#ffd696',mint='#a9ffda',large=input.largeText||input.touchCapable;
    const line=(txt,x,y,size,color,w=575)=>{
      ctx.fillStyle=color;ctx.font='bold '+size+'px Georgia';ctx.fillText(txt,x,y,w);
    };
    ctx.save();ctx.fillStyle='#110d1f';ctx.fillRect(0,0,W,H);paint('world',v.region,0,0,W,H);
    const shade=ctx.createLinearGradient(0,0,0,H);
    shade.addColorStop(0,'#100d1cfa');shade.addColorStop(.4,'#100d1c66');shade.addColorStop(.8,'#0e0716fc');
    ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
    ctx.textAlign='left';line('LES REVERS DU CIEL',48,56,25,gold);
    line(site.name,48,107,39,paper);
    ctx.textAlign='right';line(count,1230,57,28,mint);
    line(input.touchCapable?'Touchez un souffle pour le libérer.':'Flèches · Choisir     Entrée · Valider     Échap · Sortir',1230,95,22,paper);
    ctx.textAlign='center';
    const pulse=this.reducedMotion||!v.pulse?0:Math.max(0,1-(this.time-v.pulse)*1.6);
    this.glow(347,264,224+100*pulse,v.won?mint:gold,.42+pulse*.48);
    ctx.save();ctx.translate(347,264);
    for(let i=0;i<3;i++){
      const n=v.board[i%v.board.length];
      ctx.strokeStyle=i===0?gold:'#fff1d2ac';ctx.lineWidth=i===0?3:1.5;
      for(let j=0;j<8;j++){
        const a=TAU*(j/8+n/15)+(this.reducedMotion?0:pulse*(i%2?.54:-.54));
        ctx.beginPath();ctx.arc(0,0,111+10*i,a,a+.71);ctx.stroke();
      }
    }
    ctx.fillStyle='#160e20ec';ctx.beginPath();ctx.arc(0,0,106,0,TAU);ctx.fill();
    paint('ornaments',v.region*2+(v.won?1:0),-100,-100,200,200);
    ctx.restore();
    const rows=v.won?[site.gift]:site.names;
    rows.forEach((name,k)=>{
      const w=596/rows.length,x=48+k*w,ok=v.board[k]===site.goal[k],c=ok?mint:gold;
      ctx.fillStyle='#150e1fec';ctx.fillRect(x,408,w-5,83);
      ctx.fillStyle=c;ctx.fillRect(x,408,w-5,3);
      if(v.won)line(name,x+w/2,461,33,c);
      else{
        line(name,x+w/2,442,large?25:22,paper,w-14);
        line(this.reversValue(k),x+w/2,476,large?28:25,c,w-14);
      }
    });
    ctx.font='bold '+(large?25:23)+'px Georgia';
    const story=wrapText(ctx,detail,587);
    story.forEach((txt,k)=>line(txt,346,518+k*29,large?25:23,paper,595));
    this.reversButtons().forEach((b,i)=>{
      if(v.won&&i!==7)return;
      const active=i===v.cursor;
      ctx.fillStyle=active?'#5c3a36':'#190f20f2';ctx.fillRect(b.x,b.y,b.w,b.h);
      ctx.lineWidth=active?3:1;ctx.strokeStyle=active?gold:'#b38f74';ctx.strokeRect(b.x,b.y,b.w,b.h);
      line(b.label,b.x+b.w/2,b.y+(i<4?39:54),large?30:27,active?gold:paper,b.w-22);
      if(i<4)line(b.detail,b.x+b.w/2,b.y+77,large?26:23,mint,b.w-22);
    });
    if(v.won){
      this.panel(687,119,545,412,.92);
      line('Collection des sept rosaces',959,172,30,gold,500);
      REGIONS.forEach((id,k)=>line(this.state.flags['revers_'+id]?'◆   '+REVERS[id].gift:'◇   '+this.atlasRegions()[k].title,
        959,221+k*45,25,this.state.flags['revers_'+id]?mint:paper,510));
    }
    line(note,959,566,large?26:23,v.failed?'#ffb3a5':gold,544);
    ctx.restore();
  }
  drawVaultDoor(e){
    const solved=this.state.flags[e.id],t=this.reducedMotion?0:this.state.playtime;
    const color=solved?'#a1f7db':'#f6ce83';
    ctx.save();ctx.translate(e.x,e.y-16);
    if(this.player.y<e.y+2&&Math.abs(this.player.x-e.x)<33&&e.y-this.player.y<72)ctx.globalAlpha=.4;
    this.glow(0,-9,73,color,.37+.04*Math.cos(t*2));
    ctx.beginPath();ctx.arc(0,-10,28,Math.PI,TAU);ctx.lineTo(28,27);ctx.lineTo(-28,27);ctx.closePath();
    ctx.fillStyle='#160f20';ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
    ctx.beginPath();ctx.arc(0,-8,22,0,TAU);ctx.stroke();
    this.drawMaskIcon(e.keyMask,0,-8,18);
    ctx.fillStyle=color;
    for(let i=0;i<6;i++)ctx.fillRect(-21+i*8,18,3,solved?7:4);
    ctx.translate(0,-45+3*Math.sin(t*2));ctx.rotate(Math.PI/4);ctx.fillRect(-4,-4,8,8);
    ctx.restore();
  }
  drawVaultPuzzle(site,room){
    const v=this.vault,{id,board}=v;
    const pulse=this.reducedMotion?0:Math.sin(v.pulse*Math.PI/.47);
    const count=id==='city'?room.bells.length:board.length;
    const color=site.color;
    ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
    if(id==='palace'){
      for(let n=0;n<15;n++){
        const x=872+(n%5-2)*112,y=279+(Math.floor(n/5)-1)*54,wall=room.walls.includes(n);
        ctx.fillStyle=wall?'#150d19':n===room.goal?'#765030':'#282037';
        ctx.fillRect(x-53,y-25,106,50);
        ctx.strokeStyle=n===room.goal?'#ffe187':'#84705b';ctx.lineWidth=1.5;ctx.strokeRect(x-53,y-25,106,50);
        ctx.fillStyle=wall?'#ba9587':'#ead7ad';ctx.font='19px Georgia';ctx.fillText(String(n+1),x-37,y);
        if(wall){
          ctx.strokeStyle='#9d7970';ctx.beginPath();
          for(let j=0;j<5;j++){ctx.moveTo(x-25+j*13,y+20);ctx.lineTo(x-4+j*13,y-20);}ctx.stroke();
        }
        if(room.goal===n){ctx.fillStyle='#ffe296';ctx.font='32px Georgia';ctx.fillText('✦',x+35,y);}
        board.forEach((index,j)=>{
          if(index!==n)return;
          const cx=x+(board[0]===board[1]?(j?17:-17):0);
          this.glow(cx,y,38,j?'#8edbff':'#ffb566',.65);
          this.drawMaskIcon(j?'spectre':'anonyme',cx,y,18);
        });
      }
    }else{
      for(let i=0;i<count;i++){
        const x=872+(i-(count-1)/2)*Math.min(190,695/count),active=v.focus===i;
        const n=board[i];
        ctx.save();ctx.translate(x,270);
        ctx.strokeStyle=color;ctx.fillStyle='#231c2d';ctx.lineWidth=2;
        if(id==='city'){
          ctx.beginPath();ctx.moveTo(0,-73);ctx.lineTo(0,-39);ctx.stroke();
          if(active)ctx.rotate(.2*pulse);
          const size=70+room.bells[i]*8;
          if(board[1]===i)this.glow(0,0,94,color,.77);
          paint('relics',0,-size/2,-size/2,size,size);
          ctx.fillStyle=color;ctx.font='bold 23px Georgia';ctx.fillText('+'+room.bells[i],0,68);
        }else if(id==='forest'){
          if(i<count-1){
            ctx.beginPath();ctx.moveTo(0,33);ctx.bezierCurveTo(25,85,87,9,Math.min(190,695/count),33);ctx.stroke();
          }
          if(n)this.glow(0,0,79,color,.8);
          paint('ornaments',n?5:4,-48,-48,96,96);
          ctx.fillStyle=n?color:'#f9ebdb';ctx.font='bold 22px Georgia';ctx.fillText(n?'Fleur':'Graine',0,64);
        }else if(id==='marsh'){
          const h=room.caps[i]*15,base=57;
          ctx.fillRect(-56,base-h,112,h);ctx.fillStyle='#378789';ctx.fillRect(-56,base-n*15,112,n*15);
          ctx.strokeStyle=color;ctx.lineWidth=2;ctx.strokeRect(-56,base-h,112,h);
          for(let j=1;j<room.caps[i];j++){ctx.beginPath();ctx.moveTo(-56,base-j*15);ctx.lineTo(-41,base-j*15);ctx.stroke();}
          ctx.fillStyle='#fff5cf';ctx.font='bold 27px Georgia';ctx.fillText('ABC'[i]+'  '+n,0,base-h/2,80);
          ctx.fillStyle=color;ctx.font='20px Georgia';ctx.fillText('Max. '+room.caps[i],0,78);
        }else if(id==='forge'){
          if(n===0)this.glow(0,0,72,color,.55);
          ctx.beginPath();ctx.arc(0,0,50,0,TAU);ctx.stroke();ctx.fill();
          ctx.fillStyle=color;ctx.font='18px Georgia';
          for(let j=0;j<4;j++)ctx.fillText(String(j*3||12),Math.sin(j*Math.PI/2)*37,-Math.cos(j*Math.PI/2)*37);
          ctx.save();ctx.rotate(n*Math.PI/2-(active?pulse*.16:0));
          ctx.fillStyle=n===0?'#99edcb':'#ffdba2';ctx.beginPath();
          ctx.moveTo(0,-30);ctx.lineTo(6,5);ctx.lineTo(-6,5);ctx.closePath();ctx.fill();ctx.restore();
          ctx.font='21px Georgia';ctx.fillText('N° '+(i+1),0,74);
        }else{
          ctx.translate(0,(active||v.focus+1===i)?-9*pulse:0);
          ctx.fillStyle='#ecd2ab';ctx.fillRect(-48,-65,96,125);
          ctx.strokeStyle='#835e49';ctx.strokeRect(-42,-59,84,113);
          ctx.fillStyle='#302239';ctx.font='bold 53px Georgia';ctx.fillText(room.word[n],0,-6);
          ctx.fillStyle=room.word[n]===room.word[i]?'#a0ffd7':'#f9e3be';ctx.font='22px Georgia';ctx.fillText((i+1)+(room.word[n]===room.word[i]?' ✓':''),0,78);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }
  renderVault(){
    const v=this.vault,site=VAULTS[v.id],room=this.vaultRoom(),large=input.largeText||input.touchCapable;
    const index=REGIONS.indexOf(v.id)-1,glint=this.reducedMotion?0:Math.sin(this.time*1.6);
    ctx.save();ctx.fillStyle='#0a0811';ctx.fillRect(0,0,W,H);
    this.glow(264,318,428,site.color,.14);
    this.glow(872,277,402,site.color,.055+.012*glint);
    ctx.textAlign='left';ctx.fillStyle=site.color;ctx.font='bold 21px Georgia';ctx.letterSpacing='3px';
    ctx.fillText((this.state.cycle?'ÉCLIPSE':'CAVEAU')+'   ·   '+(index+1)+' / 6',54,49);
    ctx.save();ctx.translate(374,41);ctx.strokeStyle=site.color;
    for(let i=0;i<3;i++){
      ctx.save();ctx.translate(i*36,0);ctx.rotate(Math.PI/4);
      ctx.lineWidth=i===v.room?3:1.5;ctx.strokeRect(-7,-7,14,14);
      if(i<v.room)ctx.fillRect(-6,-6,12,12);
      ctx.restore();
    }
    ctx.restore();
    ctx.letterSpacing='0px';ctx.fillStyle='#fff2d6';ctx.font='bold 32px Georgia';ctx.fillText(site.name,54,94,420);
    if(!paint('vaults',index,52,124,424,424)){
      paint('world',index+1,52,124,424,239);
      this.drawMaskIcon(site.keyMask,264,439,64);
    }
    ctx.strokeStyle='#c09966';ctx.lineWidth=1.5;ctx.strokeRect(51,123,426,426);
    ctx.strokeStyle='#eddbab80';ctx.strokeRect(58,130,412,412);
    ctx.save();ctx.beginPath();ctx.rect(60,132,410,402);ctx.clip();
    this.drawDrift(site.color,58,0,0);ctx.restore();
    const fade=ctx.createLinearGradient(0,325,0,548);
    fade.addColorStop(0,'#09061400');fade.addColorStop(1,'#090614f8');ctx.fillStyle=fade;ctx.fillRect(52,325,424,223);
    ctx.fillStyle='#fff7e2';ctx.font=(large?26:23)+'px Georgia';
    const words=wrapText(ctx,site.story,374);
    words.forEach((line,i)=>ctx.fillText(line,75,500-(words.length-1-i)*31,374));
    this.glow(264,549,72,site.color,.31+.06*glint);
    this.drawMaskIcon(site.keyMask,264,549,37);
    ctx.textAlign='center';ctx.fillStyle=site.color;ctx.font='bold 33px Georgia';
    ctx.fillText(room?['I','II','III'][v.room]+'   ·   '+room.name:'La parole retrouvée',872,61,710);
    if(room){
      ctx.font=(large?29:25)+'px Georgia';ctx.fillStyle='#f8efd9';
      const lines=wrapText(ctx,site.rule,720);
      lines.forEach((l,i)=>ctx.fillText(l,872,107+i*32,715));
      this.drawVaultPuzzle(site,room);
      ctx.fillStyle=site.color;ctx.font='bold '+(large?26:22)+'px Georgia';ctx.fillText(this.vaultStatus(),872,390,711);
    }else{
      const progress=this.vaultProgress();
      this.glow(872,169,121,site.color,.46+.13*glint);
      if(!paint('relics',index,798,95,148,148))this.drawMaskIcon(site.keyMask,872,169,61);
      ctx.fillStyle='#fff6e2';ctx.font='italic '+(large?35:30)+'px Georgia';
      const lines=wrapText(ctx,'« '+site.reveal+' »',686);
      lines.forEach((l,i)=>ctx.fillText(l,872,292+i*42,690));
      ctx.fillStyle=site.color;ctx.font='bold 30px Georgia';
      ctx.fillText('Caveaux '+progress.done+'/6'+(v.reward?'    ·    +2 éclats':''),872,495,697);
    }
    ctx.fillStyle=v.saveFailed||v.failed?'#ffb5a0':'#ead8be';ctx.font=(large?26:22)+'px Georgia';
    ctx.fillText(this.vaultNote(),872,561,711);
    this.vaultButtons().forEach((b,i)=>{
      const selected=i===v.cursor;
      ctx.fillStyle=selected?'#4b3546':'#211b2a';ctx.strokeStyle=selected?site.color:'#74604d';ctx.lineWidth=selected?3:1;
      ctx.globalAlpha=v.failed&&b.action!==undefined?.52:1;
      roundedRect(ctx,b.x,b.y,b.w,b.h,7);ctx.fill();ctx.stroke();
      ctx.fillStyle=selected?'#fff5cf':'#f0e2d0';ctx.font='bold '+(large?30:26)+'px Georgia';
      ctx.fillText(b.label,b.x+b.w/2,b.y+b.h/2+10,b.w-15);
      if(selected){ctx.fillStyle=site.color;ctx.fillRect(b.x+b.w*.3,b.y+b.h-9,b.w*.4,3);}
    });
    ctx.restore();
  }
  renderMapOverlay(){
    const regions=this.atlasRegions(),r=regions[this.mapIndex],stats=this.progress(),large=input.largeText;
    ctx.save();ctx.fillStyle='#0c0a13';ctx.fillRect(0,0,W,H);ctx.textAlign='left';
    ctx.fillStyle='#f4e1c0';ctx.font='bold 34px Georgia';ctx.fillText('Atlas de Velmora'+(this.state.cycle?' · '+CYCLES[this.state.cycle]:''),59,64,550);
    ctx.fillStyle='#d3b88f';ctx.font=(large?27:23)+'px Georgia';
    ctx.fillText('Caveaux '+this.vaultProgress().done+'/6',641,61,208);
    ctx.textAlign='right';ctx.fillStyle='#edcb8c';ctx.font='23px Georgia';
    ctx.fillText(`${stats.done} / ${stats.total} étapes    ◆    ${this.completion(stats.done,stats.total)}`,1218,61);
    ctx.fillStyle='#403445';ctx.fillRect(60,86,1160,4);ctx.fillStyle='#efc986';ctx.fillRect(60,86,1160*stats.done/stats.total,4);
    ctx.textAlign='left';
    this.regionRects=regions.map(({title,id},i)=>{
      const rect={x:56,y:108+i*63,w:464,h:60},here=this.map.id===id;
      const done=this.state.flags[id==='palace'?'finalDefeated':'boss_'+id],selected=i===this.mapIndex;
      ctx.fillStyle=selected?'#483542':'#191621';ctx.fillRect(rect.x,rect.y,rect.w,rect.h);
      if(selected){ctx.strokeStyle='#e3bd7a';ctx.strokeRect(rect.x+.5,rect.y+.5,rect.w-1,rect.h-1);}
      ctx.fillStyle=this.nodeUnlocked(id)?'#f2e5d3':'#b0a7b5';ctx.font=large?'27px Georgia':'21px Georgia';ctx.fillText(title,106,rect.y+37,356);
      ctx.fillStyle=here?'#facd7a':'#97849a';ctx.fillText(here?'◆':this.nodeUnlocked(id)?'◇':'–',73,rect.y+37);
      if(done&&!paint('relics',i===6?7:i-1,469,rect.y+9,42,42)){ctx.fillStyle='#a1e2b1';ctx.fillText('✓',477,rect.y+37);}
      return rect;
    });
    paint('world',this.mapIndex,553,110,665,374);
    ctx.fillStyle='#0c0815df';ctx.fillRect(553,110,665,45);
    ctx.fillStyle='#ffd598';ctx.font=(large?25:21)+'px Georgia';ctx.fillText('◇ '+this.vaultInfo(r.id),568,141,635);
    if(this.state.cycle){
      ctx.fillStyle='#120c20e8';ctx.fillRect(553,155,665,40);
      ctx.fillStyle='#e3c9ff';ctx.fillText('◇ '+this.threadHint(r.id),568,183,635);
    }
    const sy=this.state.cycle?195:155;
    ctx.fillStyle='#10091bde';ctx.fillRect(553,sy,665,40);
    ctx.fillStyle='#adf6e1';ctx.fillText('◇ '+this.reversPlace(r.id)+' · '+this.reversProgress().done+'/7',568,sy+28,635);
    const font=large?'29px Georgia':'21px Georgia',leading=large?36:28;
    ctx.font=font;
    const hints=wrapText(ctx,this.regionHint(r),663);
    const top=Math.min(416,526-hints.length*leading-48);
    const shade=ctx.createLinearGradient(0,top-125,0,top+24);
    shade.addColorStop(0,'#0c0a1300');shade.addColorStop(1,'#0c0a13');ctx.fillStyle=shade;ctx.fillRect(553,top-125,665,493-top+125);
    ctx.fillStyle='#fff0d6';ctx.font=large?'bold 32px Georgia':'bold 25px Georgia';ctx.fillText(r.subtitle,573,top,622);
    ctx.fillStyle='#ffda91';ctx.font=font;ctx.fillText(this.regionInfo(r),573,top+39,622);
    ctx.fillStyle='#f1e4d8';hints.forEach((line,i)=>ctx.fillText(line,553,top+62+(i+1)*leading));
    this.atlasDetails(stats).forEach(([name,n,total],i)=>{
      const x=56+i*195,done=n===total;
      ctx.fillStyle=done?'#173438':'#292131';ctx.fillRect(x,565,188,72);
      ctx.textAlign='center';ctx.font=large?'bold 23px Georgia':'bold 19px Georgia';
      ctx.fillStyle='#ffedcd';ctx.fillText(name,x+94,590,179);
      ctx.font=large?'23px Georgia':'19px Georgia';ctx.fillStyle=done?'#a1ebcf':'#eec888';
      ctx.fillText(n+'/'+total+'   ·   '+this.completion(n,total),x+94,622,176);
      ctx.fillRect(x,634,188*n/total,3);
    });
    ctx.textAlign='left';ctx.fillStyle='#ddd0c2';ctx.font=large?'24px Georgia':'19px Georgia';
    ctx.fillText('◆   Vous êtes ici      '+this.getObjective(),58,676,795);
    ctx.textAlign='right';ctx.fillStyle='#f0c983';ctx.fillText(input.touchCapable?'Fermer l’atlas   ×':'↑ ↓  Explorer     '+input.label('map')+' / Échap  Fermer',1215,676);
    ctx.restore();
  }
  nodeUnlocked(id){if(id==='hub'||id==='city')return true;if(id==='forest')return!!this.state.flags.boss_city;if(id==='marsh')return!!this.state.flags.boss_forest;if(id==='forge')return!!this.state.flags.boss_marsh;if(id==='archives')return!!this.state.flags.boss_forge;if(id==='palace')return !!this.state.flags.boss_archives&&this.player.sigils.length>=5;return false;}
  renderGuardianHUD(touch,cue) {
    const e=this.bossActive, {forms,tells,color}=e.guardian;
    const large=input.largeText;
    const w=touch?574:394, x=(W-w)/2+(touch?0:38);
    const heroY=(this.player.y-this.camera.y)*this.zoom;
    const bossY=(e.y-this.camera.y)*this.zoom;
    // Le centre bas reste libre entre les deux pouces. Libérer cette zone si le duel s’y déplace.
    const bottom=heroY<550 && (bossY<565||heroY<300);
    const y=touch?(bottom?598:121):8;
    const titleSize=(touch?23:19)+(large?4:0), hintSize=(touch?21:16)+(large?4:0);
    const tell=e.formChange || e.rite;
    const phase=['I','II','III'][e.form-1];
    const label=phase+'   ·   '+forms[e.form-1];
    ctx.save();
    // Laisser visible le héros lorsqu'il longe le bord supérieur de l'arène.
    const heroX=(this.player.x-this.camera.x)*this.zoom;
    if (!touch && heroY<144 && heroX>x-40 && heroX<x+w+40) ctx.translate(0,170);
    this.panel(x-10,y,w+20,titleSize+hintSize+38,.88);
    ctx.textAlign='center';ctx.textBaseline='alphabetic';
    ctx.fillStyle='#ffefd6';ctx.font='bold '+titleSize+'px Georgia';
    ctx.fillText(e.form>1||tell?label:e.name,x+w/2,y+titleSize+5,w-18);
    this.gauge(x+6,y+titleSize+13,w-12,e.hp/e.maxHp,'#cf4f68',3);
    const hint=tell?tells[e.form-1]:e.arena.summary();
    ctx.fillStyle=color;ctx.font='bold '+hintSize+'px Georgia';
    ctx.fillText(hint,x+w/2,y+titleSize+hintSize+30,w-12);
    if(cue)this.dangerStrip(cue,x-10,touch&&bottom?y-41:y+titleSize+hintSize+39,w+20,touch);
    ctx.restore();
  }
  drawOmen(e,t,pulse){
    const {color,frame}=e.guardian;
    ctx.save();ctx.translate(310,343);
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.5;
    ctx.globalCompositeOperation='screen';ctx.globalAlpha=.48+.31*pulse;
    switch(e.bossKind){
      case 'marshal':
        // Treize battants de bronze forgés autour du cadran.
        ctx.rotate(.1*t);
        for(let i=0;i<13;i++){
          ctx.rotate(TAU/13);
          ctx.beginPath();ctx.arc(0,0,229+10*pulse,-.207,.207);ctx.stroke();
          ctx.fillRect(216,-2,31,4);ctx.fillRect(252,-1,7,2);
        }
        break;
      case 'doe':
        for(const side of [-1,1]){
          ctx.save();ctx.scale(side,1);
          for(let branch=0;branch<3;branch++){
            ctx.beginPath();ctx.moveTo(101,-103);
            for(let i=1;i<=13;i++){
              const edge=hash2(i,branch,side)-.5;
              ctx.lineTo(101+i*17,-103+(branch-1)*i*11+edge*55+6*Math.cos(t*7+i));
            }
            ctx.stroke();
          }
          ctx.restore();
        }
        break;
      case 'choir':
        for(let i=0;i<3;i++){
          const r=(t*.36+i/3)%1;
          ctx.save();ctx.globalAlpha*=Math.sin(r*Math.PI);
          ctx.beginPath();ctx.ellipse(0,182+86*r,124+227*r,61*r,-.06,0,TAU);ctx.stroke();
          ctx.restore();
        }
        break;
      case 'mother':
        for(let i=0;i<58;i++){
          const life=(hash2(i,0)+t*(.33+hash2(i,1)*.52))%1;
          const x=(i%2?-1:1)*(119+life*173*hash2(i,3));
          const y=243-1210*life+936*life*life;
          ctx.fillRect(x,y,1+hash2(i,6)*2,2+(1-life)*13);
          if(i%6===0)this.glow(x,y,13,color,.74);
        }
        break;
      case 'prince':
        for(let i=0;i<8;i++){
          const angle=i*TAU/8+.15*t;
          this.drawMaskIcon(MASK_ORDER[i],Math.cos(angle)*236,Math.sin(angle)*219,29);
        }
        break;
      case 'conservator':
        ctx.rotate(t*-.047);
        for(let i=0;i<38;i++){
          ctx.rotate(TAU/38);
          ctx.beginPath();ctx.moveTo(204,-4);ctx.lineTo(232+hash2(i,0)*90+pulse*13,0);
          ctx.lineTo(204,4);ctx.fill();
        }
        break;
    }
    ctx.restore();
  }
  drawGuardianShots(e,t){
    const {frame,color}=e.guardian,still=this.reducedMotion;
    const fade=cut=>easeOut(clamp((t-cut)/.32,0,1));
    const face=still?0:fade(GUARDIAN_CUTS.face);
    const pose=still?1:fade(GUARDIAN_CUTS.stance);
    // Du paysage à l'effigie, puis au corps articulé de l'arène. Le décor
    // reste disponible si la planche de portraits n'est pas décodée.
    ctx.save();ctx.beginPath();ctx.rect(0,50,680,H-100);ctx.clip();
    const shift=still?0:t*19;
    paint('world',frame+1,-264-shift,0,W,H);
    if(face>0&&pose<1){
      const gaze=[.556,.56,.52,.558,.575,.59][frame];
      const scale=1+.088*(t-GUARDIAN_CUTS.face);
      ctx.save();ctx.globalAlpha=face*(1-pose);
      paint('colossi',frame,310-gaze*W*scale,50-(scale-1)*136,W*scale,H*scale);
      ctx.restore();
    }
    const pulse=still?0:Math.sin(Math.PI*(pose||face));
    const shade=ctx.createLinearGradient(0,0,0,H);
    shade.addColorStop(0,'#0303108a');shade.addColorStop(.31,'#03031000');
    shade.addColorStop(1,'#040314db');
    ctx.fillStyle=shade;ctx.fillRect(0,0,680,H);
    this.drawOmen(e,t,pulse);
    if(pose>0){
      ctx.save();ctx.globalAlpha=pose;
      const x=310,feet=601+22*(1-pose);
      this.glow(x,365,301,color,.31);
      ctx.fillStyle='rgba(6,5,12,.6)';ctx.beginPath();ctx.ellipse(x,feet,207,18,0,0,TAU);ctx.fill();
      ctx.translate(x,feet);this.drawGuardianFigure(e,1,440,t,pose*.65);ctx.restore();
    }
    const seam=ctx.createLinearGradient(441,0,680,0);
    seam.addColorStop(0,'#09061300');seam.addColorStop(1,'#090613');
    ctx.fillStyle=seam;ctx.fillRect(441,0,239,H);
    ctx.restore();
  }
  renderBossIntro(){
    const {enemy:e,timer,duration}=this.bossIntro;
    const meta=BOSS_INFO[this.map.id], {color,frame}=e.guardian;
    const q=clamp(1-timer/duration,0,1), still=this.reducedMotion;
    const elapsed=still?0:q*duration;
    ctx.save();
    ctx.fillStyle='#090613';ctx.fillRect(0,0,W,H);
    this.drawGuardianShots(e,elapsed);
    this.glow(914,145,256,color,.115);
    // Deux bandes de cinéma et un filet de métal de la couleur du Sceau.
    for(const y of [0,H-50]){
      ctx.fillStyle='#070610';ctx.fillRect(0,y,W,50);
      ctx.fillStyle=color;ctx.fillRect(0,y?y:y+49,W,1);
    }
    const tx=920,large=input.largeText||input.touchCapable;
    ctx.textAlign='center';
    if(!meta.sigil||!paint('relics',frame,tx-47,105,94,94))this.drawMaskIcon('anonyme',tx,152,45);
    ctx.fillStyle=color;ctx.font=(large?24:19)+'px Georgia';ctx.letterSpacing='3px';
    ctx.fillText(this.state.cycle?CYCLES[this.state.cycle].toUpperCase():meta.sigil?'SCEAU   ·   '+meta.sigil.toLocaleUpperCase('fr'):'LE DERNIER VISAGE',tx,229,550);
    ctx.letterSpacing='0px';ctx.fillStyle='#fff4e3';ctx.font='bold '+(large?48:42)+'px Georgia';
    const name=wrapText(ctx,e.name,590);
    name.forEach((line,i)=>ctx.fillText(line,tx,316+(i-(name.length-1)/2)*54,594));
    this.filament(tx-224,389,448);
    ctx.fillStyle='#f6e5d4';ctx.font='italic '+(large?29:25)+'px Georgia';
    wrapText(ctx,meta.intro,570).forEach((line,i)=>ctx.fillText(line,tx,450+i*36,570));
    ctx.fillStyle=color;ctx.font='bold '+(large?24:20)+'px Georgia';
    ctx.fillText(this.state.cycle?e.guardian.tells[2]:e.guardian.tells[0],tx,591,585);
    ctx.fillStyle='#ffefc9';ctx.font=(large?23:19)+'px Georgia';
    ctx.fillText('Brisez les socles · Touchez 3 losanges pour une couronne',tx,639,601);
    ctx.textAlign='left';ctx.fillStyle=color;ctx.font=(large?23:19)+'px Georgia';
    ctx.fillText(this.map.title,44,H-18,510);
    ctx.textAlign='right';ctx.fillStyle='#f0e2d4';ctx.font=(large?24:19)+'px Georgia';
    ctx.fillText(input.touchCapable?'Touchez pour passer':input.label('interact')+' / A / Y   Passer',W-44,H-18);
    ctx.restore();
  }
  renderVictory(){
    const {mapId,sigil,saved,timer}=this.victory;
    ctx.save();paint('world',REGIONS.indexOf(mapId),0,0,W,H);
    ctx.fillStyle='#080710cb';ctx.fillRect(0,0,W,H);ctx.textAlign='center';
    this.glow(640,194,225,'#d59b48',.42);this.drawDrift('#ffd780',63,0,0);
    if(sigil)paint('relics',SIGILS.indexOf(sigil),532,78,216,216);
    else this.drawMaskIcon('anonyme',640,190,98);
    ctx.fillStyle='#ebc181';ctx.font='21px Georgia';ctx.letterSpacing='3px';
    ctx.fillText(mapId==='palace'?'LE TRÔNE EST VIDE':'SCEAU PRIMORDIAL RECOUSU',640,338);
    ctx.fillStyle='#fff0d3';ctx.font='42px Georgia';ctx.letterSpacing='1px';
    ctx.fillText(mapId==='palace'?'LE CONSERVATEUR EST TOMBÉ':'SCEAU DE '+sigil.toUpperCase(),640,409);
    this.filament(329,441,622);
    ctx.letterSpacing='0px';ctx.fillStyle=saved?'#f5eadd':'#ffb4a1';ctx.font='23px Georgia';
    ctx.fillText('+5 éclats    ·    Vie restaurée    ·    '+(saved?'Progression sauvegardée':'Échec de la sauvegarde'),640,504);
    if(this.state.cycle){ctx.fillStyle='#ecd6ff';ctx.fillText('Fil de l’ombre · '+ECLIPSE[mapId].hint,640,552);}
    if(this.victory.trophy){
      ctx.fillStyle='#ffdda5';ctx.font='bold 23px Georgia';
      ctx.fillText('Couronne de l’arène    ·    Stabilité maximale +3',640,this.state.cycle?587:551);
    }
    if(timer<=0){ctx.fillStyle='#ffdc96';ctx.fillText(input.touchCapable?'Touchez pour continuer':input.label('interact')+' / A pour continuer',640,638);}
    ctx.restore();
  }
  renderChoice(){
    ctx.save();ctx.fillStyle='#060510e8';ctx.fillRect(0,0,W,H);ctx.textAlign='center';
    ctx.fillStyle='#ffdda1';ctx.font='34px Georgia';ctx.letterSpacing='4px';ctx.fillText(this.choice.title,640,110,1100);
    const large=input.largeText;
    ctx.letterSpacing='0px';this.filament(300,140,680);ctx.fillStyle='#f2eade';ctx.font=large?'31px Georgia':'23px Georgia';
    const ally=COMPANIONS.findIndex(c=>c.question===this.choice.text);
    if(ally>=0)this.drawSpeaker(ally,this.choice.text,80,54,170);
    wrapText(ctx,this.choice.text,ally>=0?752:1110).forEach((l,i)=>ctx.fillText(l,640,185+i*(large?39:32)));
    const n=this.choice.options.length,w=large?(n===2?504:376):(n===2?375:322),gap=28,start=(W-n*w-(n-1)*gap)/2;
    this.choiceRects=this.choice.options.map((o,i)=>{
      const x=start+i*(w+gap),y=290,active=i===this.choiceIndex,r={x,y,w,h:221};
      const g=ctx.createLinearGradient(0,y,0,y+221);
      g.addColorStop(0,active?'#634537':'#251f2b');g.addColorStop(1,'#100d17');
      ctx.fillStyle=g;ctx.fillRect(x,y,w,221);
      ctx.strokeStyle=active?'#efc581':'#67544e';ctx.strokeRect(x+.5,y+.5,w-1,220);
      if(active){ctx.strokeStyle='#e3b57780';ctx.strokeRect(x+5.5,y+5.5,w-11,210);}
      ctx.fillStyle=active?'#ffe9b6':'#efe6d9';ctx.font=large?'bold 29px Georgia':'bold 23px Georgia';ctx.fillText(o.title,x+w/2,y+55,w-20);
      this.filament(x+35,y+81,w-70);ctx.fillStyle='#e5ded4';ctx.font=large?'28px Georgia':'20px Georgia';
      wrapText(ctx,o.text,w-42).forEach((l,j)=>ctx.fillText(l,x+w/2,y+119+j*(large?35:26)));
      return r;
    });
    ctx.fillStyle='#f5cb91';ctx.font=large?'28px Georgia':'21px Georgia';ctx.fillText(input.touchCapable?'Touchez une option pour confirmer':'← →   Choisir        '+input.label('interact')+' / A   Confirmer',640,612);
    ctx.restore();
  }
  renderEnding(){
    const {kind,title,text}=this.ending;
    ctx.save();ctx.fillStyle='#0a0811';ctx.fillRect(0,0,W,H);
    paint('ends',['libre','sans_masque','gardien'].indexOf(kind),0,-62,W,640);
    this.stageMotes(this.voice.elapsed,69,kind==='gardien'?'#ffac58':'#fff4be');
    const shade=ctx.createLinearGradient(0,225,0,478);
    shade.addColorStop(0,'#0a081100');shade.addColorStop(1,'#0a0811');ctx.fillStyle=shade;ctx.fillRect(0,225,W,355);
    ctx.textAlign='center';ctx.fillStyle='#ffdda5';ctx.font='bold 39px Georgia';ctx.fillText(title,W/2,427);
    ctx.fillStyle='#f2e7d8';ctx.font=input.largeText?'32px Georgia':'24px Georgia';
    wrapText(ctx,text,1130).forEach((line,i)=>ctx.fillText(line,W/2,477+i*(input.largeText?39:32)));
    ctx.fillStyle='#edc585';ctx.font=input.largeText?'26px Georgia':'20px Georgia';
    ctx.fillText(`Sceaux ${this.player.sigils.length}/5    •    Souvenirs ${this.player.memories}/5    •    ${this.formatTime(this.state.playtime)}`,W/2,596);
    if(this.ending.saved&&cycleComplete(this.state)&&this.state.cycle<CYCLES.length-1){
      ctx.font=input.largeText?'25px Georgia':'20px Georgia';
      ctx.fillText('Nouvelle partie +    ·    '+CYCLES[this.state.cycle+1]+' disponible au titre',640,630);
    }else if(!this.ending.saved){
      ctx.fillText('Fin non enregistrée. Réessayez depuis la pause après le retour.',640,630,1170);
    }
    ctx.fillStyle='#e9ddd3';ctx.fillText(input.touchCapable?'Touchez pour retourner à l’Atelier':input.label('interact')+' / A pour retourner à l’Atelier',W/2,671);
    this.renderToasts();
    ctx.restore();
  }
  renderGameOver(){
    ctx.save();ctx.fillStyle='#180711dc';ctx.fillRect(0,0,W,H);ctx.textAlign='center';
    this.glow(640,207,230,'#962d37',.47);
    this.drawMaskIcon('anonyme',640,210,103);
    ctx.fillStyle='#fba19b';ctx.font='45px Georgia';ctx.letterSpacing='3px';ctx.fillText('LE VISAGE SE FISSURE',640,391);
    ctx.letterSpacing='0px';this.filament(322,425,636);
    ctx.fillStyle='#f4e3db';ctx.font='24px Georgia';ctx.fillText('L’Anonyme se recoud au dernier point de couture.',640,482);
    ctx.fillStyle='#f1cb88';ctx.font='21px Georgia';ctx.fillText(input.touchCapable?'Touchez pour recommencer':input.label('interact')+' / A   Recommencer       Échap   Titre',640,577);
    ctx.restore();
  }
  formatTime(sec){sec=Math.floor(sec||0);const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return h?`${h} h ${String(m).padStart(2,'0')} min`:`${m} min ${String(s).padStart(2,'0')} s`;}
}

// Les gouffres temporels ne peuvent pas être contournés par la Phalène.
const _forgeBuilder=MAP_BUILDERS.forge;
MAP_BUILDERS.forge=(state)=>{
  const m=_forgeBuilder(state);
  for(let y=1;y<m.h-1;y++)for(let x=34;x<=39;x++)if(m.tiles[y][x]==='V')m.tiles[y][x]='Q';
  for(let y=10;y<=14;y++)for(let x=34;x<=39;x++)m.tiles[y][x]='R';
  return m;
};
const _palaceBuilder=MAP_BUILDERS.palace;
MAP_BUILDERS.palace=(state)=>{
  const m=_palaceBuilder(state);
  for(let y=1;y<m.h-1;y++)for(let x=53;x<=57;x++)if(m.tiles[y][x]==='V')m.tiles[y][x]='Q';
  for(let y=11;y<=15;y++)for(let x=53;x<=57;x++)m.tiles[y][x]='R';
  return m;
};

if (!window.VEILBOUND_ART && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Mode hors ligne indisponible', error)));
}

const game = new Game();
window.VEILBOUND = game;
})();
