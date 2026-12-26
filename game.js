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
const GAME_VERSION = '1.2.0';
const SAVE_VERSION = 2;
const SAVE_KEY = 'veilbound_save_v2';
const SAVE_BACKUP_KEY = 'veilbound_save_v2_backup';
const LEGACY_SAVE_KEYS = ['veilbound_save_v1'];
const PREFERENCES_KEY = 'veilbound_preferences_v1';
const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

// Grilles fixes. Un échec de décodage conserve les dessins de secours du moteur.
const ART_GRID = {
  title:[1,1], cinema:[1,4], ends:[1,3], world:[2,4], journal:[1,5],
  actors:[4,6], foes:[4,4], items:[4,4], masks:[4,2], relics:[4,2],
  floors:[4,2], walls:[4,2]
};
const art = {};
if (typeof Image !== 'undefined') {
  for (const key of Object.keys(ART_GRID)) {
    const image = new Image();
    if (key === 'title') image.fetchPriority='high';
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
function texture(key,index,x,y){
  const img=art[key];
  if(!img?.naturalWidth)return false;
  // Une matière couvre seize dalles, sans créer de motif par image.
  const unit=img.naturalWidth/16;
  const u=(index%4)*4+(x/TILE)%4,v=Math.floor(index/4)*4+(y/TILE)%4;
  ctx.drawImage(img,u*unit,v*unit,unit,unit,x,y,TILE,TILE);
  return true;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const distXY = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const hash2 = (x, y, s = 0) => {
  let n = x * 374761393 + y * 668265263 + s * 69069;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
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
    this.noiseBuffers = new Map();
    try {
      const stored = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || '{}');
      this.muted = stored.muted === true;
    } catch (_) {
      this.muted = false;
    }
  }
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { return; }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.22;
    this.master.connect(this.ctx.destination);
  }
  toggle() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.22, this.ctx.currentTime, 0.03);
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ muted:this.muted })); } catch (_) {}
    return this.muted;
  }
  tone(freq = 220, duration = 0.12, type = 'sine', volume = 0.18, slide = 0) {
    this.ensure();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
  noise(duration = 0.12, volume = 0.12, cutoff = 800) {
    this.ensure();
    if (!this.ctx || this.muted) return;
    const rate = this.ctx.sampleRate;
    const cacheKey = Math.floor(rate * duration);
    let buffer = this.noiseBuffers.get(cacheKey);
    if (!buffer) {
      buffer = this.ctx.createBuffer(1, cacheKey, rate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      this.noiseBuffers.set(cacheKey, buffer);
    }
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(filter); filter.connect(gain); gain.connect(this.master);
    source.start();
  }
  // Bruit de matière et glissement de hauteur propres au don de chaque visage.
  gift(mask) {
    const [frequency,duration,wave,slide,cutoff]={
      anonyme:[670,.12,'triangle',-500,3600],
      garde:[430,.55,'sine',-45,540],
      corneille:[240,.15,'sawtooth',-175,2300],
      phalene:[810,.43,'sine',470,5400],
      crapaud:[93,.23,'triangle',268,320],
      colosse:[87,.44,'square',-65,160],
      horloger:[950,.1,'square',-625,1500],
      spectre:[320,.65,'sine',-248,3100]
    }[mask];
    this.tone(frequency,duration,wave,wave==='square'?.07:.14,slide);
    this.noise(Math.min(duration,.25),.065,cutoff);
  }
  cue(name) {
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
    };
    const t = table[name] || table.select;
    this.tone(...t);
    if (name === 'heavy' || name === 'hurt') this.noise(.09, .08, 500);
  }
}
const audio = new AudioEngine();

class InputManager {
  constructor() {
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
      this.touchActions.clear();
      this.touchPressed.clear();
      this.touchMove.x = this.touchMove.y = 0;
    });
    this.setupTouch();
  }
  setPointer(e) {
    const r = canvas.getBoundingClientRect();
    this.pointer.x = (e.clientX - r.left) * W / r.width;
    this.pointer.y = (e.clientY - r.top) * H / r.height;
  }
  setupTouch() {
    document.querySelectorAll('[data-touch]').forEach(btn => {
      const name = btn.dataset.touch;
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
    const gp = Array.from(navigator.getGamepads?.()||[]).find(Boolean);
    this.gpPressed.clear();
    if (!gp) { this.gpDown.clear(); this.gp = null; return; }
    const next = new Set();
    gp.buttons.forEach((b, i) => { if (b.pressed) next.add(i); });
    for (const i of next) if (!this.gpDown.has(i)) this.gpPressed.add(i);
    this.gpDown = next;
    this.gp = gp;
  }
  axis() {
    let x = 0, y = 0;
    if (this.down.has('KeyA') || this.down.has('KeyQ') || this.down.has('ArrowLeft')) x--;
    if (this.down.has('KeyD') || this.down.has('ArrowRight')) x++;
    if (this.down.has('KeyW') || this.down.has('KeyZ') || this.down.has('ArrowUp')) y--;
    if (this.down.has('KeyS') || this.down.has('ArrowDown')) y++;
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
    const map = {
      attack: ['Space','KeyJ'], power: ['ShiftLeft','ShiftRight','KeyK'], dash: ['KeyE','KeyL'],
      interact: ['KeyF','Enter'], pause: ['Escape'], map: ['KeyM'], mute: ['KeyO']
    };
    if (this.touchPressed.delete(name)) {
      this[`touchLatch_${name}`] = this.touchActions.has(name);
      return true;
    }
    if (this.touchActions.has(name)) {
      if (!this[`touchLatch_${name}`]) { this[`touchLatch_${name}`] = true; return true; }
    } else this[`touchLatch_${name}`] = false;
    const gpMap = { attack: 0, power: 2, dash: 1, interact: 3, pause: 9, map: 8 };
    return this.wasPressed(...(map[name] || [])) || (gpMap[name] !== undefined && this.gpPressed.has(gpMap[name]));
  }
  endFrame() {
    this.pressed.clear(); this.released.clear(); this.touchPressed.clear(); this.pointer.clicked = false; this.wheel = 0;
  }
}
const input = new InputManager();

const MASK_ORDER = ['anonyme','garde','corneille','phalene','crapaud','colosse','horloger','spectre'];
const MASKS = {
  anonyme: {
    name: 'L’Anonyme', short: 'ANONYME', color: '#d9d2c2', accent: '#7e6d96', speed: 190, attack: 'Lame-Aiguille', power: 'Fil spectral',
    description: 'Rapide et résistant aux attaques mentales. Son esquive traverse les coups.', hint: 'Forme équilibrée.'
  },
  garde: {
    name: 'Garde-Cloche', short: 'GARDE', color: '#d8bd74', accent: '#6e7f9b', speed: 155, attack: 'Épée de résonance', power: 'Égide sonore',
    description: 'Puissant au corps à corps. Son égide bloque les projectiles et son visage ouvre les postes militaires.', hint: 'Passe les portes marquées d’une cloche.'
  },
  corneille: {
    name: 'Corneille Voleuse', short: 'CORNEILLE', color: '#202231', accent: '#9a6cc0', speed: 225, attack: 'Serres jumelles', power: 'Ruée d’ombre',
    description: 'Très rapide. Sa ruée traverse les herses étroites et inflige des dégâts sur son passage.', hint: 'Les contrebandiers la reconnaissent.'
  },
  phalene: {
    name: 'Phalène Lunaire', short: 'PHALÈNE', color: '#e8e0ee', accent: '#8dc2d4', speed: 180, attack: 'Poussière lunaire', power: 'Sommeil nacré',
    description: 'Tire une poussière à distance, endort les ennemis et peut flotter au-dessus du vide.', hint: 'Traverse les gouffres violets.'
  },
  crapaud: {
    name: 'Crapaud des Profondeurs', short: 'CRAPAUD', color: '#668b70', accent: '#d7b85f', speed: 165, attack: 'Langue-harpon', power: 'Bile alchimique',
    description: 'Respire sous l’eau, nage rapidement et projette une mare de poison persistante.', hint: 'Traverse les eaux profondes.'
  },
  colosse: {
    name: 'Colosse de Cendre', short: 'COLOSSE', color: '#6f5d55', accent: '#e36d3b', speed: 115, attack: 'Poing de forge', power: 'Séisme de cendre',
    description: 'Lent mais dévastateur. Brise les murs fissurés et résiste aux sols enflammés.', hint: 'Pulvérise les blocs marqués d’un poing.'
  },
  horloger: {
    name: 'Horloger Fendu', short: 'HORLOGER', color: '#b4a37a', accent: '#61c5c8', speed: 170, attack: 'Aiguille temporelle', power: 'Arrêt local',
    description: 'Fige les ennemis proches et restaure les ponts temporels désaccordés.', hint: 'Répare les dalles marquées d’un sablier.'
  },
  spectre: {
    name: 'Spectre des Archives', short: 'SPECTRE', color: '#a6a7ca', accent: '#7768d4', speed: 185, attack: 'Éclat d’âme', power: 'Phase obscure',
    description: 'Devient immatériel et invisible. Traverse les cloisons d’âme pendant sa phase.', hint: 'Traverse les murs marqués d’un œil.'
  }
};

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
  addEntity(m, 'portal', 9, 9, { target:'city', name:'Cité des Cloches', requires:null, color:'#8097ad' });
  addEntity(m, 'portal', 29, 9, { target:'forest', name:'Forêt Renversée', requires:'boss_city', color:'#79a875' });
  addEntity(m, 'portal', 9, 16, { target:'marsh', name:'Marais aux Mille Reflets', requires:'boss_forest', color:'#62a3a1' });
  addEntity(m, 'portal', 29, 16, { target:'forge', name:'Forge des Géants', requires:'boss_marsh', color:'#b76845' });
  addEntity(m, 'portal', 14, 6, { target:'archives', name:'Archives des Noms Morts', requires:'boss_forge', color:'#8278bd' });
  addEntity(m, 'portal', 24, 6, { target:'palace', name:'Palais du Visage Unique', requires:'all_sigils', color:'#d1b778' });
  if (state.flags.boss_archives && !state.flags.gift_health) addEntity(m, 'pickup', 19, 6, { id:'gift_health', kind:'heart', amount:1, label:'Cœur de mémoire' });
  return m;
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
  return m;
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
  return m;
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
  return m;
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
  return m;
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
  return m;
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
  return m;
}

const MAP_BUILDERS = { hub:buildHub, city:buildCity, forest:buildForest, marsh:buildMarsh, forge:buildForge, archives:buildArchives, palace:buildPalace };
const REGIONS = Object.keys(MAP_BUILDERS);
const FOE_FRAMES = ['guard','archer','hound','wisp','slime','leech','automaton','librarian','maskhunter',
  'marshal','doe','choir','mother','prince','conservator','weaver'];
const NPC_FRAMES = ['guard','crow','moth','frog','clock','specter','player'];
const SIGILS = Object.values(BOSS_INFO).map(b=>b.sigil).filter(Boolean);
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
    version: SAVE_VERSION,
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
  const validMaps = Object.keys(MAP_BUILDERS);
  state.mapId = validMaps.includes(input.mapId) ? input.mapId : 'hub';
  state.flags = safeBooleanMap(input.flags);
  state.collected = safeBooleanMap(input.collected);
  state.destroyed = safeBooleanMap(input.destroyed);
  state.repaired = safeBooleanMap(input.repaired);
  state.playtime = safeNumber(input.playtime, 0, 0, 60 * 60 * 10000);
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
    this.sigils = [...(saved.sigils || [])];
    this.attackCD = 0; this.powerCD = 0; this.dashCD = 0;
    this.strikeTime=0; this.running=false;
    this.dashTimer = 0; this.dashDir = { x:1, y:0 }; this.dashHit = new Set();
    this.invuln = 0; this.block = 0; this.phase = 0; this.stun = 0;
    this.lastDamage = 0; this.lastPower = 99; this.maskLock = 0;
    this.poison = 0; this.poisonTick = 0;
    this.stepTimer = 0; this.transformFlash = 0;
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
  damageMultiplier() { return this.upgraded() ? 1.25 : 1; }
  powerCost(base) { return this.upgraded() ? base * .8 : base; }
  speed() {
    let s = MASKS[this.mask]?.speed || 180;
    const t = this.game.tileAtWorld(this.x, this.y);
    if (t === '~' && this.mask === 'crapaud') s *= 1.18;
    if (this.poison > 0) s *= .82;
    return s;
  }
  canAct() { return this.stun <= 0 && this.game.mode === 'playing'; }
  update(dt) {
    this.attackCD -= dt; this.powerCD -= dt; this.dashCD -= dt;
    this.strikeTime-=dt;this.running=false;
    this.invuln -= dt; this.block -= dt; this.phase -= dt; this.stun -= dt; this.maskLock -= dt;
    this.transformFlash -= dt; this.lastDamage += dt; this.lastPower += dt;
    if (this.poison > 0) {
      this.poison -= dt; this.poisonTick -= dt;
      if (this.poisonTick <= 0) { this.poisonTick = 1; this.takeDamage(.5, null, true); }
    }
    if (this.mask !== 'anonyme' && this.lastPower > .8 && this.lastDamage > 1.2) {
      this.stability = Math.min(this.maxStability, this.stability + dt * (this.upgraded() ? 15 : 11));
    } else if (this.mask === 'anonyme') {
      this.stability = Math.min(this.maxStability, this.stability + dt * 20);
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
      const dashSpeed = this.mask === 'corneille' ? 720 : 590;
      this.game.moveActor(this, this.dashDir.x * dashSpeed * dt, this.dashDir.y * dashSpeed * dt, true);
      if (this.mask === 'corneille') {
        for (const e of this.game.enemies) {
          if (!e.dead && !this.dashHit.has(e) && circleHit(this, e, 10)) {
            this.dashHit.add(e); e.takeDamage(1.25 * this.damageMultiplier(), this.dashDir.x * 240, this.dashDir.y * 240, { shadow:true });
          }
        }
      }
    } else {
      const speed = this.speed();
      this.game.moveActor(this, axis.x * speed * dt, axis.y * speed * dt, false);
      if (Math.hypot(axis.x, axis.y) > .2) {
        this.stepTimer -= dt;
        this.running=true;
        if (this.stepTimer <= 0) { this.stepTimer = this.mask === 'colosse' ? .42 : .28; audio.cue('move'); this.game.spawnDust(this.x, this.y + 13, 2); }
      }
      if (input.actionPressed('dash')) this.startDash();
    }

    if (input.actionPressed('attack')) this.attack();
    if (input.actionPressed('power')) this.power();

    const tile = this.game.tileAtWorld(this.x, this.y);
    if (tile === '!' && this.mask !== 'colosse' && this.invuln <= 0) this.takeDamage(.5, null, true);
  }
  startDash(force = false) {
    if ((!force && this.dashCD > 0) || this.stun > 0) return;
    this.dashCD = this.mask === 'corneille' ? .55 : .85;
    this.dashTimer = this.mask === 'corneille' ? .28 : .18;
    this.invuln = Math.max(this.invuln, this.dashTimer + .05);
    this.dashDir = { ...this.facing };
    this.dashHit.clear();
    audio.cue('dash');
    this.game.spawnBurst(this.x, this.y, MASKS[this.mask].accent, 7, 120);
  }
  attack() {
    if (this.attackCD > 0 || this.dashTimer > 0) return;
    this.strikeTime=.16;
    const mult = this.damageMultiplier();
    const fx = this.x + this.facing.x * 30;
    const fy = this.y + this.facing.y * 30;
    switch (this.mask) {
      case 'anonyme':
        this.attackCD = .28; this.game.melee(this, fx, fy, 34, 1.15 * mult, 150, MASKS.anonyme.accent); audio.cue('attack'); break;
      case 'garde':
        this.attackCD = .48; this.game.melee(this, fx, fy, 45, 1.9 * mult, 250, MASKS.garde.accent); audio.cue('heavy'); break;
      case 'corneille':
        this.attackCD = .22; this.game.melee(this, fx, fy, 32, 1.0 * mult, 130, MASKS.corneille.accent); audio.cue('attack'); break;
      case 'phalene':
        this.attackCD = .38; this.game.projectile(this, this.x + this.facing.x*20, this.y + this.facing.y*20, this.facing.x*430, this.facing.y*430, 8, 1.05*mult, 1.2, { color:MASKS.phalene.accent, kind:'dust', stun:.35 }); audio.cue('attack'); break;
      case 'crapaud':
        this.attackCD = .46; this.game.projectile(this, this.x + this.facing.x*18, this.y + this.facing.y*18, this.facing.x*520, this.facing.y*520, 7, 1.35*mult, .55, { color:MASKS.crapaud.accent, kind:'tongue', poison:2 }); audio.cue('attack'); break;
      case 'colosse':
        this.attackCD = .72; this.game.melee(this, fx, fy, 58, 2.8*mult, 390, MASKS.colosse.accent); this.game.shake = Math.max(this.game.shake, 7); audio.cue('heavy'); break;
      case 'horloger':
        this.attackCD = .4; this.game.projectile(this, this.x + this.facing.x*20, this.y + this.facing.y*20, this.facing.x*450, this.facing.y*450, 7, 1.15*mult, 1.3, { color:MASKS.horloger.accent, kind:'clock', slow:1.8 }); audio.cue('attack'); break;
      case 'spectre':
        this.attackCD = .34; this.game.projectile(this, this.x + this.facing.x*20, this.y + this.facing.y*20, this.facing.x*380, this.facing.y*380, 9, 1.25*mult, 1.45, { color:MASKS.spectre.accent, kind:'soul', pierce:2 }); audio.cue('attack'); break;
    }
  }
  spendPower(cost) {
    cost = this.powerCost(cost);
    if (this.stability < cost) { this.game.toast('Stabilité insuffisante', '#e07b7b'); audio.cue('error'); return false; }
    this.stability -= cost; this.lastPower = 0; audio.gift(this.mask); return true;
  }
  power() {
    if (this.powerCD > 0 || this.dashTimer > 0) return;
    const mult = this.damageMultiplier();
    switch (this.mask) {
      case 'anonyme':
        if (!this.spendPower(8)) return;
        this.powerCD = .8; this.startDash(true);
        const map=this.game.map;
        setTimeout(() => { if (this.game.map===map&&this.game.player===this&&this.game.mode === 'playing') this.game.melee(this, this.x, this.y, 48, 1.4*mult, 200, MASKS.anonyme.accent); }, 90);
        break;
      case 'garde':
        if (!this.spendPower(16)) return;
        this.powerCD = 1.2; this.block = this.upgraded() ? 2.2 : 1.6; this.invuln = Math.max(this.invuln, .18);
        this.game.spawnRing(this.x, this.y, MASKS.garde.accent, 72); break;
      case 'corneille':
        if (!this.spendPower(14)) return;
        this.powerCD = .8; this.dashCD = 0; this.startDash(true); this.dashTimer = this.upgraded() ? .46 : .36; break;
      case 'phalene':
        if (!this.spendPower(22)) return;
        this.powerCD = 1.7; this.game.areaEffect(this.x, this.y, this.upgraded()?145:120, 1.0*mult, { stun:this.upgraded()?4:3, color:MASKS.phalene.accent });
        this.game.spawnRing(this.x, this.y, MASKS.phalene.accent, this.upgraded()?145:120); break;
      case 'crapaud':
        if (!this.spendPower(18)) return;
        this.powerCD = 1.4; this.game.puddles.push({ x:this.x+this.facing.x*55, y:this.y+this.facing.y*55, r:this.upgraded()?72:58, life:this.upgraded()?7:5, tick:0, owner:'player', damage:.45*mult, color:MASKS.crapaud.accent });
        this.game.spawnBurst(this.x+this.facing.x*55, this.y+this.facing.y*55, MASKS.crapaud.accent, 14, 120); break;
      case 'colosse':
        if (!this.spendPower(25)) return;
        this.powerCD = 1.8; this.game.areaEffect(this.x, this.y, this.upgraded()?130:105, 2.6*mult, { knock:450, color:MASKS.colosse.accent });
        this.game.breakNearby(this.x, this.y, this.upgraded()?115:90);
        this.game.shake = 15; break;
      case 'horloger':
        if (!this.spendPower(24)) return;
        this.powerCD = 2.0;
        for (const e of this.game.enemies) if (!e.dead && dist(this,e) < (this.upgraded()?180:145)) e.applyControl('frozen', this.upgraded()?4:3);
        this.game.repairNearby(this.x, this.y, this.upgraded()?150:110);
        this.game.spawnRing(this.x, this.y, MASKS.horloger.accent, this.upgraded()?180:145); break;
      case 'spectre':
        if (!this.spendPower(20)) return;
        this.powerCD = 1.4; this.phase = this.upgraded()?4:2.8; this.invuln = Math.max(this.invuln, .35);
        this.game.spawnBurst(this.x, this.y, MASKS.spectre.accent, 18, 160); break;
    }
  }
  takeDamage(amount, source = null, environmental = false) {
    if (this.invuln > 0 || this.game.mode !== 'playing') return false;
    if (this.block > 0 && !environmental) {
      this.game.spawnRing(this.x, this.y, MASKS.garde.accent, 46); audio.cue('select');
      if (source?.owner === 'enemy') {
        source.vx *= -1.2; source.vy *= -1.2; source.owner = 'player'; source.damage *= 1.4; source.color = MASKS.garde.accent;
      }
      return false;
    }
    this.hp -= amount;
    this.lastDamage = 0;
    if (this.mask !== 'anonyme') this.stability = Math.max(0, this.stability - amount * 8);
    this.invuln = environmental ? .55 : .85;
    this.game.shake = Math.max(this.game.shake, 9);
    this.game.flash = Math.max(this.game.flash, .22);
    this.game.spawnBurst(this.x, this.y, '#d86e72', 10, 140);
    this.game.floatText(this.x, this.y - 24, `-${amount % 1 ? amount.toFixed(1) : amount}`, '#ff9b9b');
    audio.cue('hurt');
    if (source && source.x !== undefined) {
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
    this.maxHp = this.hp;
    this.dead = false; this.remove = false;
    this.attackTimer = .6 + Math.random(); this.stateTimer = 1.2;
    this.invuln = 0; this.stun = 0; this.frozen = 0; this.slow = 0; this.poison = 0; this.poisonTick = 0;
    this.alert = false; this.hitFlash = 0; this.phase = 0; this.pattern = 0;
    this.vx = 0; this.vy = 0; this.target = null;
    this.charge = 0; this.chargeDir = {x:0,y:0}; this.telegraph = 0;
    this.summonStage = 0;
    this.controlLock = 0;
  }
  update(dt) {
    if (this.dead) return;
    this.attackTimer -= dt; this.stateTimer -= dt; this.invuln -= dt; this.stun -= dt; this.hitFlash -= dt; this.slow -= dt; this.controlLock -= dt;
    if (this.frozen > 0) { this.frozen -= dt; return; }
    if (this.poison > 0) {
      this.poison -= dt; this.poisonTick -= dt;
      if (this.poisonTick <= 0) { this.poisonTick = .75; this.takeDamage(.3, 0, 0, { silent:true }); }
      if (this.dead) return;
    }
    if (this.stun > 0) return;
    if (this.bossKind) { this.updateBoss(dt); return; }
    const p = this.game.player;
    const d = dist(this, p);
    if (p.phase > 0) {
      if (d < 45) this.moveAway(p, dt, .5);
      return;
    }
    if (d < 330 || this.alert) this.alert = true;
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
    const p = this.game.player;
    this.game.enemySlash(this.x, this.y, p.x, p.y, this.r + 30, this.damage*mult, this.color);
  }
  shootAtPlayer(mult=1, opts={}) {
    this.attackTimer = this.cooldown;
    const p = this.game.player;
    const a = angleTo(this, p) + (opts.spread || 0);
    const speed = opts.speed || (this.kind === 'wisp' ? 250 : 320);
    this.game.projectile(this, this.x, this.y, Math.cos(a)*speed, Math.sin(a)*speed, opts.r||7, this.damage*mult, opts.life||2.2, {
      owner:'enemy', color:opts.color||this.color, kind:opts.kind||this.kind, drain:this.kind==='maskhunter'?10:0
    });
    audio.tone(this.kind === 'wisp' ? 420 : 170, .1, 'triangle', .05, -80);
  }
  updateBoss(dt) {
    const p = this.game.player;
    const d = dist(this,p);
    this.phase = 1 - this.hp/this.maxHp;
    if (!this.game.playerInsideBossArena()) {
      this.charge = this.telegraph = 0;
      return;
    }
    if (!this.alert && d < 360) {
      this.alert = true;
      this.game.startBoss(this);
      return;
    }
    if (!this.alert) return;
    if (this.telegraph > 0) { this.telegraph -= dt; return; }
    if (this.charge > 0) {
      this.charge -= dt;
      this.game.moveActor(this, this.chargeDir.x * (this.bossKind==='doe'?520:360)*dt, this.chargeDir.y*(this.bossKind==='doe'?520:360)*dt);
      if (circleHit(this,p,4)) p.takeDamage(this.damage*1.25, this);
      return;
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
  bossMarshal(dt,d) {
    if (this.stateTimer <= 0) {
      this.pattern = (this.pattern + 1) % 3;
      this.stateTimer = this.phase > .5 ? 1.55 : 2.1;
      if (this.pattern === 1) this.radial(10 + (this.phase>.5?4:0), 235, 1, '#d8bd74');
      if (this.pattern === 2) this.beginCharge(.38);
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
      if (this.pattern === 1) {
        for (let i=-2;i<=2;i++) this.shootAngle(angleTo(this,this.game.player)+i*.16,360,1,'#aee3e0','lightning');
      }
      if (this.pattern === 2) this.radial(8,280,.85,'#8dc2d4');
    }
    if (this.pattern !== 0) this.strafe(this.game.player,dt*.8);
  }
  bossChoir(dt,d) {
    this.strafe(this.game.player,dt*.45);
    if (this.stateTimer <= 0) {
      this.pattern = (this.pattern + 1)%3; this.stateTimer = this.phase>.5?1.25:1.75;
      if (this.pattern===0) this.radial(12,190,1,'#67b9bd');
      if (this.pattern===1) {
        const a=angleTo(this,this.game.player); for(let i=-3;i<=3;i++) this.shootAngle(a+i*.12,280,.85,'#a7c77b','song');
      }
      if (this.pattern===2 && this.game.enemies.filter(e=>!e.dead&&!e.bossKind).length<7) {
        this.game.spawnEnemy('leech',this.x+60,this.y); this.game.spawnEnemy('wisp',this.x-60,this.y);
      }
    }
  }
  bossMother(dt,d) {
    this.moveToward(this.game.player,dt,.45);
    if (this.stateTimer<=0) {
      this.pattern=(this.pattern+1)%3; this.stateTimer=this.phase>.5?1.35:1.9;
      if(this.pattern===0){const {x,y}=this;this.game.areaWarning(x,y,115,.65,()=>this.game.enemyAreaAt(this,x,y,115,1.5,'#e36d3b'));}
      if(this.pattern===1){ this.radial(14,210,1,'#e36d3b'); }
      if(this.pattern===2){
        const a=angleTo(this,this.game.player); for(let i=-2;i<=2;i++) this.shootAngle(a+i*.22,260,1.1,'#e4844f','fire');
      }
    }
    if(this.attackTimer<=0&&d<80)this.meleePlayer(1.3);
  }
  bossPrince(dt,d) {
    this.strafe(this.game.player,dt*.65);
    if(this.stateTimer<=0){
      this.pattern=(this.pattern+1)%4; this.stateTimer=this.phase>.55?1.05:1.55;
      if(this.pattern===0)this.radial(10,260,1,'#9b83cf');
      if(this.pattern===1)this.beginCharge(.25);
      if(this.pattern===2){const a=angleTo(this,this.game.player);for(let i=-2;i<=2;i++)this.shootAngle(a+i*.14,360,1,'#d5c2e8','soul');}
      if(this.pattern===3){const {x,y}=this;this.game.areaWarning(x,y,125,.55,()=>this.game.enemyAreaAt(this,x,y,125,1.25,'#7c63b8',12));}
    }
  }
  bossConservator(dt,d) {
    this.strafe(this.game.player,dt*.55);
    const fast=this.phase>.6;
    if(this.stateTimer<=0){
      this.pattern=(this.pattern+1)%5; this.stateTimer=fast?1.0:1.45;
      if(this.pattern===0)this.radial(fast?18:14,240,1.1,'#e7c77f');
      if(this.pattern===1){const a=angleTo(this,this.game.player);for(let i=-4;i<=4;i++)this.shootAngle(a+i*.1,360,1,'#f0e7d1','shard');}
      if(this.pattern===2)this.beginCharge(.28);
      if(this.pattern===3){
        const targetX=this.game.player.x,targetY=this.game.player.y;
        this.game.areaWarning(targetX,targetY,105,.7,()=>this.game.enemyAreaAt(this,targetX,targetY,105,1.5,'#b04d67',14));
      }
      if(this.pattern===4&&this.phase>.3&&this.game.enemies.filter(e=>!e.dead&&!e.bossKind).length<5){
        this.game.spawnEnemy('maskhunter',this.x+70,this.y+30); this.game.spawnEnemy('librarian',this.x-70,this.y-30);
      }
      if(fast&&chance(.35)){
        this.game.player.stability=Math.max(0,this.game.player.stability-8);
        this.game.toast('Le Conservateur fissure votre masque', '#e7c77f');
      }
    }
  }
  beginCharge(delay=.35) {
    const a=angleTo(this,this.game.player); this.chargeDir={x:Math.cos(a),y:Math.sin(a)};
    this.telegraph=delay; this.charge=this.bossKind==='doe'?.52:.42;
    this.game.spawnLine(this.x,this.y,this.x+this.chargeDir.x*240,this.y+this.chargeDir.y*240,'#efb0a1',delay);
  }
  radial(n,speed,damage,color) {
    const off=this.game.time*.3;
    for(let i=0;i<n;i++)this.shootAngle(off+i*TAU/n,speed,damage,color,'boss');
    audio.cue('boss');
  }
  shootAngle(a,speed,damage,color,kind='boss') {
    this.game.projectile(this,this.x+Math.cos(a)*this.r,this.y+Math.sin(a)*this.r,Math.cos(a)*speed,Math.sin(a)*speed,8,damage,3,{owner:'enemy',color,kind});
  }
  applyControl(kind, duration) {
    if (!['stun','frozen'].includes(kind) || duration <= 0) return false;
    if (this.bossKind) {
      if (this.controlLock > 0) return false;
      duration = Math.min(.85, duration * .28);
      this.controlLock = 2.1;
    }
    this[kind] = Math.max(this[kind], duration);
    return true;
  }
  takeDamage(amount,kx=0,ky=0,effect={}) {
    if(this.dead||this.invuln>0)return;
    if(this.bossKind&&!this.game.playerInsideBossArena())return;
    this.hp-=amount; if(!this.bossKind)this.alert=true; this.hitFlash=.12;
    if(effect.stun)this.applyControl('stun',effect.stun);
    if(effect.slow)this.slow=Math.max(this.slow,effect.slow);
    if(effect.poison)this.poison=Math.max(this.poison,effect.poison===true?2:effect.poison);
    if(!this.bossKind){ this.game.moveActor(this,kx*.025,ky*.025); }
    this.game.floatText(this.x,this.y-this.r-8,amount.toFixed(amount%1?1:0),'#fff0b0');
    this.game.spawnBurst(this.x,this.y,effect.shadow?'#8064aa':this.color,5,90);
    if(!effect.silent)audio.cue('hit');
    if(this.hp<=0)this.die();
  }
  die() {
    if(this.dead)return; this.dead=true;
    this.game.spawnBurst(this.x,this.y,this.color,this.bossKind?34:14,this.bossKind?240:150);
    if(this.bossKind)this.game.bossDefeated(this); else this.game.enemyDefeated(this);
  }
}

class Game {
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
    this.hasSave = this.readSave(false) !== null;
    this.introIndex = 0;
    this.introSlides = [
      { title:'LE GRAND EFFACEMENT', text:'Lorsque les noms commencèrent à disparaître, le monde enferma ses souvenirs dans des masques.', icon:'crack' },
      { title:'LE CONSERVATEUR', text:'Un homme promit de mettre fin au doute : un visage pour chaque vie, un rôle impossible à quitter.', icon:'crown' },
      { title:'L’ANONYME', text:'Votre propre visage fut entièrement effacé. Vous seul pouvez porter plusieurs identités sans disparaître.', icon:'mask' },
      { title:'VEILBOUND', text:'Recousez les cinq Sceaux Primordiaux. Choisissez ce qui doit survivre derrière chaque visage.', icon:'thread' }
    ];
    this.menuRects = []; this.pauseRects = []; this.choiceRects = []; this.upgradeRects = []; this.journalRects = [];
    this.autosaveElapsed = 0; this.lastAccessibilitySignature = '';
    this.reducedMotion = prefersReducedMotion;
    this.last = performance.now();
    document.body.dataset.gameMode = this.mode;
    const flushSave = () => { if (this.map || this.mode === 'intro') this.saveGame(false); };
    const pauseOnHide=()=>{
      if(this.mode==='playing'){this.pauseIndex=0;this.mode='pause';input.endFrame();}
    };
    addEventListener('blur',pauseOnHide);
    window.matchMedia?.('(pointer: coarse) and (orientation: portrait)')?.addEventListener?.('change',e=>{
      if(e.matches)pauseOnHide();
    });
    addEventListener('pagehide', flushSave);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { pauseOnHide(); flushSave(); audio.ctx?.suspend?.(); }
      else if (!audio.muted) audio.ctx?.resume?.();
    });
    requestAnimationFrame(t => this.loop(t));
    setTimeout(() => { loading.classList.add('hidden'); loading.setAttribute('aria-hidden','true'); }, 150);
  }
  loop(now) {
    const raw = Math.min(.05, (now - this.last) / 1000 || .016);
    this.last = now; this.dt = raw; this.time += raw;
    input.pollGamepad();
    this.update(raw);
    this.render();
    input.endFrame();
    requestAnimationFrame(t => this.loop(t));
  }
  readSave(apply=true) {
    try {
      const keys = [SAVE_KEY, SAVE_BACKUP_KEY, ...LEGACY_SAVE_KEYS];
      let sawInvalid = false;
      for (const key of keys) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          const data = normalizeSave(JSON.parse(raw));
          if (!data) { sawInvalid = true; continue; }
          if (key !== SAVE_KEY) {
            try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); }
            catch { this.announce('Copie chargée en lecture seule. Stockage saturé.'); }
          }
          if (apply) this.loadState(data);
          return data;
        } catch (_) {
          sawInvalid = true;
        }
      }
      if (sawInvalid) console.warn('Sauvegarde illisible : aucune copie valide trouvée.');
      return null;
    } catch (e) { console.warn('Stockage local indisponible', e); return null; }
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
      const previous = localStorage.getItem(SAVE_KEY);
      if (previous) {
        try { if (normalizeSave(JSON.parse(previous))) localStorage.setItem(SAVE_BACKUP_KEY, previous); } catch (_) {}
      }
      const snapshot = JSON.stringify(normalized);
      localStorage.setItem(SAVE_KEY, snapshot);
      this.state = normalized;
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
  continueGame() {
    const save = this.readSave(false);
    if (save) {
      audio.cue('select');
      if(!save.seenIntro && save.mapId==='hub' && !save.playtime && save.player.unlocked.length===1){
        this.state=save; this.player=new Player(this,save.player); this.map=null;
        this.introIndex=save.introIndex; this.mode='intro'; return;
      }
      this.loadState(save);
      if(save.flags.finalDefeated&&!save.ending){this.startEndingChoice();return;}
      if (this.state.pendingUnlock) {
        const pending = this.state.pendingUnlock;
        this.state.pendingUnlock = null;
        this.unlockMask(pending);
      }
    }
    else this.newGame();
  }
  clearWorldFX() {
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
    this.clearWorldFX();
    this.applyWorldChanges();
    this.enemies = this.map.entities.filter(e => e.type === 'enemy').map(e => new Enemy(this, e));
    this.map.entities = this.map.entities.filter(e => e.type !== 'enemy');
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
    this.player.strikeTime=0;this.player.running=false;
    this.safeGround={...this.map.spawn}; this.checkFooting();
    this.lastInteract=null; this.interactPrompt=''; this.maskWheel=false;
    if(this.map.bossArena&&this.state.flags['boss_'+id])this.openReturnPortal();
    this.player.hp = Math.max(this.player.hp, Math.ceil(this.player.maxHp * .45));
    this.player.stability = Math.max(this.player.stability, this.player.maxStability * .5);
    this.camera.x = clamp(this.player.x - W/2, 0, Math.max(0,this.map.w*TILE-W));
    this.camera.y = clamp(this.player.y - H/2, 0, Math.max(0,this.map.h*TILE-H));
    this.areaTitle = 3.2;
    if (!usedCheckpoint) {
      this.state.checkpoint = { mapId:id, x:this.player.x, y:this.player.y };
    }
    if (!fromLoad) this.saveGame(false);
    this.mode = 'playing';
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
    if (input.actionPressed('mute')) {
      audio.toggle();
      const message=audio.muted?'Son coupé':'Son activé';
      this.toast(message, '#e8c77c'); this.announce(message); audio.cue('select');
    }
    switch (this.mode) {
      case 'title': this.updateTitle(); break;
      case 'intro': this.updateIntro(); break;
      case 'playing': this.updatePlaying(dt); break;
      case 'dialogue': this.updateDialogue(dt); break;
      case 'maskUnlock': this.updateMaskUnlock(); break;
      case 'pause': this.updatePause(); break;
      case 'controls': this.updateControls(); break;
      case 'credits': this.updateCredits(); break;
      case 'upgrade': this.updateUpgrade(); break;
      case 'journal': this.updateJournal(); break;
      case 'map': this.updateMapOverlay(); break;
      case 'bossIntro': this.updateBossIntro(dt); break;
      case 'victory': this.updateVictory(dt); break;
      case 'choice': this.updateChoice(); break;
      case 'ending': this.updateEnding(); break;
      case 'gameover': this.updateGameOver(); break;
    }
    this.updateVisualFX(dt);
    document.body.dataset.gameMode = this.mode;
    this.syncAccessibility();
  }
  updateTitle() {
    const options = this.hasSave ? ['CONTINUER','NOUVELLE PARTIE','COMMANDES','CRÉDITS'] : ['NOUVELLE PARTIE','COMMANDES','CRÉDITS'];
    if (input.wasPressed('ArrowUp','KeyW','KeyZ') || input.gpPressed.has(12)) { this.titleIndex=(this.titleIndex-1+options.length)%options.length; audio.cue('select'); }
    if (input.wasPressed('ArrowDown','KeyS') || input.gpPressed.has(13)) { this.titleIndex=(this.titleIndex+1)%options.length; audio.cue('select'); }
    if (input.pointer.clicked) {
      if(pointInRect(input.pointer.x,input.pointer.y,SOUND_RECT)){
        audio.toggle();this.announce(audio.muted?'Son coupé.':'Son activé.');audio.cue('select');return;
      }
      const hit=this.menuRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hit>=0){this.titleIndex=hit;this.activateTitle(options[hit]);return;}
    }
    if (input.wasPressed('Enter','Space') || input.gpPressed.has(0)) this.activateTitle(options[this.titleIndex]);
  }
  activateTitle(option) {
    audio.ensure();
    if(option==='CONTINUER')this.continueGame();
    else if(option==='NOUVELLE PARTIE'){
      if(this.hasSave){
        this.startChoice(
          'NOUVELLE PARTIE',
          'Une progression existe déjà. Une nouvelle partie remplacera la sauvegarde active, tandis que la copie de secours sera conservée.',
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
      input.touchCapable?'Poussez le joystick vers le portail en haut à gauche. Touchez AGIR pour le traverser. CARTE ouvre votre atlas.':'Prenez le portail en haut à gauche. Déplacez-vous avec les flèches ou le stick, puis appuyez sur F ou Y. M ouvre votre atlas.'
    ]);
  }
  updatePlaying(dt) {
    this.state.playtime += dt; this.areaTitle -= dt; this.flash -= dt; this.shake = Math.max(0,this.shake-dt*24);
    this.autosaveElapsed += dt;
    if(this.autosaveElapsed>=30){this.autosaveElapsed=0;this.saveGame(false);}
    if(input.actionPressed('pause')){this.pauseIndex=0;this.mode='pause';audio.cue('select');return;}
    if(input.actionPressed('map')){this.openAtlas();return;}
    this.maskWheel = input.isDown('KeyR');
    this.handleMaskInput();
    this.player.update(dt);
    if(this.mode!=='playing')return;
    this.checkFooting();
    for(const e of this.enemies){e.update(dt);if(this.mode!=='playing')return;}
    this.enemies=this.enemies.filter(e=>!e.remove);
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
    for(let i=0;i<MASK_ORDER.length;i++)if(input.wasPressed(`Digit${i+1}`,`Numpad${i+1}`))this.switchMask(MASK_ORDER[i]);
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
    this.player.transformFlash=.45;this.player.attackCD=.18;
    this.spawnBurst(this.player.x,this.player.y,MASKS[mask].accent,22,190);this.spawnRing(this.player.x,this.player.y,MASKS[mask].accent,64);
    audio.cue('mask');
  }
  forceMaskBreak() {
    const old=this.player.mask;
    this.player.mask='anonyme';this.player.maskLock=3.5;this.player.transformFlash=.6;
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
    if(input.actionPressed('interact')||input.actionPressed('attack')||input.pointer.clicked){
      this.acceptMaskUnlock();
    }
  }
  acceptMaskUnlock() {
    const cb=this.maskUnlock?.onComplete;this.maskUnlock=null;this.mode='playing';if(cb)cb();
  }
  unlockMask(mask,onComplete=null) {
    if(!this.player.unlocked.includes(mask))this.player.unlocked.push(mask);
    this.player.mask=mask;this.player.stability=this.player.maxStability;
    this.state.flags[`mask_${mask}`]=true;
    this.maskUnlock={mask,onComplete};this.mode='maskUnlock';
    this.spawnBurst(this.player.x,this.player.y,MASKS[mask].accent,36,260);audio.cue('mask');this.saveGame(false);
  }
  updatePause() {
    const opts=this.pauseOptions();
    if(input.wasPressed('ArrowUp','KeyW','KeyZ')||input.gpPressed.has(12)){this.pauseIndex=(this.pauseIndex-1+opts.length)%opts.length;audio.cue('select');}
    if(input.wasPressed('ArrowDown','KeyS')||input.gpPressed.has(13)){this.pauseIndex=(this.pauseIndex+1)%opts.length;audio.cue('select');}
    if(input.actionPressed('pause')){this.mode='playing';return;}
    if(input.pointer.clicked){
      const hit=this.pauseRects.findIndex(r=>pointInRect(input.pointer.x,input.pointer.y,r));
      if(hit>=0){this.pauseIndex=hit;this.activatePauseOption(opts[hit]);return;}
    }
    if(input.actionPressed('interact')||input.actionPressed('attack'))this.activatePauseOption(opts[this.pauseIndex]);
  }
  pauseOptions(){return ['REPRENDRE','SAUVEGARDER','SOUVENIRS','COMMANDES','RECOMMENCER LA ZONE','QUITTER AU TITRE'];}
  activatePauseOption(option){
    if(option==='REPRENDRE')this.mode='playing';
    else if(option==='SAUVEGARDER')this.saveGame(true);
    else if(option==='SOUVENIRS'){this.journalIndex=0;this.mode='journal';}
    else if(option==='COMMANDES'){this.returnMode='pause';this.mode='controls';}
    else if(option==='RECOMMENCER LA ZONE')this.restartArea();
    else if(option==='QUITTER AU TITRE'){
      if(this.saveGame(false)){this.titleIndex=0;this.mode='title';this.map=null;this.hasSave=this.readSave(false)!==null;}
    }
  }
  updateControls() { if(input.wasPressed('Escape','Enter','Space')||input.pointer.clicked||input.gpPressed.has(1)){this.mode=this.returnMode;audio.cue('select');} }
  updateCredits() { if(input.wasPressed('Escape','Enter','Space')||input.pointer.clicked||input.gpPressed.has(1)){this.mode=this.returnMode;audio.cue('select');} }
  updateUpgrade() {
    const list=this.player.unlocked.filter(m=>m!=='anonyme');
    if(!list.length){this.mode='playing';return;}
    if(input.wasPressed('ArrowUp','KeyW','KeyZ')||input.gpPressed.has(12)){this.upgradeIndex=(this.upgradeIndex-1+list.length)%list.length;audio.cue('select');}
    if(input.wasPressed('ArrowDown','KeyS')||input.gpPressed.has(13)){this.upgradeIndex=(this.upgradeIndex+1)%list.length;audio.cue('select');}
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
  updateJournal(){
    const entries=Object.keys(MEMORY_LORE).filter(id=>this.state.collected[id]);
    if(!entries.length){if(input.wasPressed('Escape','Enter','Space')||input.pointer.clicked||input.gpPressed.has(1))this.mode='pause';return;}
    if(input.wasPressed('ArrowUp','ArrowLeft','KeyW','KeyZ','KeyA','KeyQ')||input.gpPressed.has(12)||input.gpPressed.has(14)){this.journalIndex=(this.journalIndex-1+entries.length)%entries.length;audio.cue('select');}
    if(input.wasPressed('ArrowDown','ArrowRight','KeyS','KeyD')||input.gpPressed.has(13)||input.gpPressed.has(15)){this.journalIndex=(this.journalIndex+1)%entries.length;audio.cue('select');}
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
  openAtlas(){
    this.mapIndex=REGIONS.indexOf(this.map.id);
    this.mode='map';audio.cue('select');
  }
  selectRegion(i){
    this.mapIndex=(i+REGIONS.length)%REGIONS.length;
    audio.cue('select');
  }
  updateMapOverlay(){
    if(input.wasPressed('ArrowUp','ArrowLeft','KeyW','KeyZ')||input.gpPressed.has(12)||input.gpPressed.has(14))this.selectRegion(this.mapIndex-1);
    if(input.wasPressed('ArrowDown','ArrowRight','KeyS')||input.gpPressed.has(13)||input.gpPressed.has(15))this.selectRegion(this.mapIndex+1);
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
    this.bossActive=enemy;this.bossIntro={enemy,timer:2.35};this.mode='bossIntro';audio.cue('boss');
  }
  updateBossIntro(dt){this.bossIntro.timer-=dt;if(this.bossIntro.timer<=0){this.mode='playing';this.bossIntro=null;}}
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
    const n=this.choice.options.length;
    if(input.wasPressed('ArrowLeft','KeyA','KeyQ','ArrowUp')||input.gpPressed.has(14)){this.choiceIndex=(this.choiceIndex-1+n)%n;audio.cue('select');}
    if(input.wasPressed('ArrowRight','KeyD','ArrowDown')||input.gpPressed.has(15)){this.choiceIndex=(this.choiceIndex+1)%n;audio.cue('select');}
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
    this.state.ending=kind;this.saveGame(false);
    const data={
      libre:{title:'LE MONDE DES VISAGES LIBRES',text:'Vous ouvrez chaque masque. Les souvenirs retournent aux vivants, non comme des ordres, mais comme des histoires. Pour la première fois, changer n’est plus un crime.'},
      sans_masque:{title:'LE MONDE SANS MASQUE',text:'Vous brisez les artefacts. Le monde perd des milliers de talents, mais retrouve la possibilité d’apprendre, d’échouer et de se nommer lui-même.'},
      gardien:{title:'LE VISAGE UNIQUE',text:'Vous prenez place sur le trône. Les voix se taisent lorsque vous levez la main. Peut-être serez-vous plus juste. Peut-être le palais a-t-il simplement trouvé un meilleur masque.'}
    }[kind];
    this.ending={...data,kind};this.mode='ending';audio.cue('victory');
  }
  updateEnding(){if(input.actionPressed('interact')||input.actionPressed('attack')||input.pointer.clicked)this.returnFromEnding();}
  returnFromEnding(){this.enterMap('hub');this.mode='playing';this.saveGame(false);}
  updateGameOver(){if(input.actionPressed('interact')||input.actionPressed('attack')||input.pointer.clicked)this.restartArea();if(input.wasPressed('Escape')){this.titleIndex=0;this.mode='title';this.map=null;this.hasSave=this.readSave(false)!==null;}}
  restartArea(){
    this.player.hp=this.player.maxHp;this.player.stability=this.player.maxStability;this.player.mask='anonyme';
    const checkpointMap=this.state.checkpoint?.mapId||this.state.mapId||'hub';
    this.enterMap(checkpointMap,true);this.mode='playing';this.saveGame(false);
  }
  playerDied(){this.mode='gameover';this.state.deaths=(this.state.deaths||0)+1;this.saveGame(false);}
  updateCamera(dt){
    const tx=clamp(this.player.x-W/2,0,Math.max(0,this.map.w*TILE-W));
    const ty=clamp(this.player.y-H/2,0,Math.max(0,this.map.h*TILE-H));
    this.camera.x=lerp(this.camera.x,tx,1-Math.pow(.001,dt));this.camera.y=lerp(this.camera.y,ty,1-Math.pow(.001,dt));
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
    if(count){this.toast('Mur fissuré pulvérisé',MASKS.colosse.accent);this.saveGame(false);}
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
    if(count){this.toast('Pont temporel entièrement restauré',MASKS.horloger.accent);this.saveGame(false);}
  }
  melee(source,x,y,r,damage,knock,color) {
    this.rings.push({x,y,r:8,target:r,life:.16,max:.16,color,fill:true});
    if(source===this.player){
      for(const e of this.enemies){
        if(e.dead||distXY(x,y,e.x,e.y)>r+e.r)continue;
        const a=Math.atan2(e.y-source.y,e.x-source.x);
        e.takeDamage(damage,Math.cos(a)*knock,Math.sin(a)*knock,{});
      }
    }
  }
  enemySlash(x,y,tx,ty,r,damage,color) {
    const a=Math.atan2(ty-y,tx-x),cx=x+Math.cos(a)*r*.45,cy=y+Math.sin(a)*r*.45;
    this.rings.push({x:cx,y:cy,r:6,target:r*.75,life:.14,max:.14,color,fill:true});
    if(distXY(cx,cy,this.player.x,this.player.y)<r*.75+this.player.r)this.player.takeDamage(damage,{x,y});
  }
  projectile(source,x,y,vx,vy,r,damage,life,opts={}) {
    this.projectiles.push({
      x,y,vx,vy,r,damage,life,maxLife:life,owner:opts.owner||(source===this.player?'player':'enemy'),source,
      color:opts.color||'#fff',kind:opts.kind||'bolt',stun:opts.stun||0,slow:opts.slow||0,poison:opts.poison||0,
      drain:opts.drain||0,pierce:opts.pierce||0,hit:new Set(),remove:false,trail:0
    });
  }
  areaEffect(x,y,r,damage,opts={}) {
    for(const e of this.enemies)if(!e.dead&&distXY(x,y,e.x,e.y)<r+e.r){
      const a=Math.atan2(e.y-y,e.x-x);e.takeDamage(damage,Math.cos(a)*(opts.knock||180),Math.sin(a)*(opts.knock||180),opts);
    }
    this.rings.push({x,y,r:10,target:r,life:.42,max:.42,color:opts.color||'#fff',fill:false});
  }
  enemyArea(source,r,damage,color,drain=0){this.enemyAreaAt(source,source.x,source.y,r,damage,color,drain);}
  enemyAreaAt(source,x,y,r,damage,color,drain=0){
    this.rings.push({x,y,r:10,target:r,life:.35,max:.35,color,fill:true});
    if(distXY(x,y,this.player.x,this.player.y)<r+this.player.r){
      const hit=this.player.takeDamage(damage,source);if(hit&&drain)this.player.stability=Math.max(0,this.player.stability-drain);
    }
    this.shake=Math.max(this.shake,8);
  }
  areaWarning(x,y,r,t,callback,color='#e77878') { this.warnings.push({x,y,r,t,max:t,callback,color,fired:false}); }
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
    this.spawnRing(enemy.x,enemy.y,id==='palace'?'#edcf87':'#e8c77c',180);
    this.victory={mapId:id,timer:1.5,name:enemy.name,sigil:BOSS_INFO[id]?.sigil||''};this.mode='victory';
    audio.cue('victory');this.victory.saved=this.saveGame(false);
  }
  updateProjectiles(dt){
    for(const p of this.projectiles){
      p.life-=dt;p.trail-=dt;if(p.life<=0){p.remove=true;continue;}
      const steps=Math.max(1,Math.ceil(Math.hypot(p.vx*dt,p.vy*dt)/16));
      for(let s=0;s<steps&&!p.remove;s++){
        p.x+=p.vx*dt/steps;p.y+=p.vy*dt/steps;
        const t=this.tileAtWorld(p.x,p.y);
        if(t==='#'||t==='B'||t==='C'||t==='Q'||(t==='G'&&!(this.map.id==='city'&&this.state.flags.boss_city))||(t==='S'&&p.kind!=='soul')){p.remove=true;break;}
        if(p.owner==='player'){
          for(const e of this.enemies){
            if(e.dead||p.hit.has(e)||!circleHit(p,e))continue;
            p.hit.add(e);e.takeDamage(p.damage,p.vx*.45,p.vy*.45,{stun:p.stun,slow:p.slow,poison:p.poison});
            if(p.pierce>0)p.pierce--;else{p.remove=true;break;}
          }
        }else if(circleHit(p,this.player)){
          const before=p.owner;const hit=this.player.takeDamage(p.damage,p);
          if(hit&&p.drain)this.player.stability=Math.max(0,this.player.stability-p.drain);
          if(p.owner===before)p.remove=true;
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
          for(const e of this.enemies)if(!e.dead&&distXY(p.x,p.y,e.x,e.y)<p.r+e.r)e.takeDamage(p.damage,0,0,{poison:2,silent:true});
        }
        else if(distXY(p.x,p.y,this.player.x,this.player.y)<p.r+this.player.r)this.player.takeDamage(p.damage,{x:p.x,y:p.y});
      }
      if(chance(dt*12))this.particles.push({x:p.x+(Math.random()*2-1)*p.r,y:p.y+(Math.random()*2-1)*p.r*.5,vx:0,vy:-20,life:.6,max:.6,color:p.color,size:3+Math.random()*4,gravity:-5});
    }
    this.puddles=this.puddles.filter(p=>p.life>0);
  }
  updateWarnings(dt){
    for(const w of this.warnings){w.t-=dt;if(w.t<=0&&!w.fired){w.fired=true;w.callback?.();}}
    this.warnings=this.warnings.filter(w=>w.t>-.08);
  }
  updateVisualFX(dt){
    for(const p of this.particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.gravity||0)*dt;p.vx*=Math.pow(.08,dt);p.vy*=Math.pow(.22,dt);}
    this.particles=this.particles.filter(p=>p.life>0);
    for(const r of this.rings)r.life-=dt;this.rings=this.rings.filter(r=>r.life>0);
    for(const l of this.lines)l.life-=dt;this.lines=this.lines.filter(l=>l.life>0);
    for(const f of this.floaters){f.life-=dt;f.y-=dt*30;}this.floaters=this.floaters.filter(f=>f.life>0);
    for(const t of this.toasts)t.life-=dt;this.toasts=this.toasts.filter(t=>t.life>0);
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
      if(!['npc','portal','shrine','chest','loom','savepoint','sigilPedestal','endingPedestal'].includes(e.type))continue;
      const d=distXY(e.x,e.y,this.player.x,this.player.y);if(d<72&&d<best){best=d;this.lastInteract=e;}
    }
    if(this.lastInteract){
      const verbs={npc:'PARLER',portal:'TRAVERSER',shrine:'REVÊTIR',chest:'OUVRIR',loom:'ÉVEILLER',savepoint:'SE RECUEILLIR',sigilPedestal:'EXAMINER',endingPedestal:'CHOISIR'};
      const key=input.touchCapable?'AGIR':'F / Y';
      this.interactPrompt=`${key}  ${verbs[this.lastInteract.type]||'INTERAGIR'}`;
    }
  }
  interact(e){
    audio.cue('talk');
    if(e.type==='npc'){this.interactNPC(e);return;}
    if(e.type==='portal'){
      let ok=true;
      if(e.requires==='all_sigils')ok=this.player.sigils.length>=5&&this.state.flags.boss_archives;
      else if(e.requires)ok=!!this.state.flags[e.requires];
      if(!ok){
        const msg=e.requires==='all_sigils'?'Le portail exige les cinq Sceaux Primordiaux.':'Le fil de ce portail n’est pas encore recousu.';
        this.startDialogue('Portail assoupi',[msg]);return;
      }
      this.enterMap(e.target);return;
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
      this.saveGame(true);this.spawnRing(e.x,e.y,'#e8c77c',100);return;
    }
    if(e.type==='sigilPedestal'){this.startDialogue(`Sceau de ${e.sigil}`,[`Le Sceau de ${e.sigil} répond aux autres fragments déjà cousus dans votre âme.`]);return;}
    if(e.type==='endingPedestal')this.startEndingChoice();
  }
  journalText(memoryId){
    const id=memoryId.split('_')[0];
    const echo=this.state.flags['echo_'+id]&&WITNESSES[id]?.[2];
    return MEMORY_LORE[memoryId].text+(echo?'   ◆   '+echo:'');
  }
  interactNPC(e){
    const m=this.player.mask;
    const id=this.map.id,witness=WITNESSES[id],memory=id+'_mem_1';
    if(witness&&e.id===witness[0]&&this.state.flags['boss_'+id]){
      const [_,mask,echo]=witness;
      if(!this.state.collected[memory]){
        this.startDialogue(e.name,['Le gardien est tombé. Un livre luit encore ici. Retrouvez-le et je vous dirai ce qui manque à son histoire.']);
      }else if(m!==mask){
        this.startDialogue(e.name,[`Ce souvenir cherche un visage. Revenez avec le masque « ${MASKS[mask].name} ».`]);
      }else{
        this.startDialogue(e.name,[echo],()=>{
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
    if(!screenTitle||!gameStatus||!accessibleActions)return;
    const memories=Object.keys(MEMORY_LORE).filter(id=>this.state.collected[id]);
    const objective=this.map?this.getObjective():'';
    const noticeActive=!!this.accessibilityNotice&&performance.now()<this.accessibilityNoticeUntil;
    const signature=JSON.stringify([
      this.mode,this.titleIndex,this.mapIndex,this.introIndex,this.pauseIndex,this.upgradeIndex,this.choiceIndex,this.journalIndex,
      this.dialogue?.index,this.maskUnlock?.mask,this.choice?.title,this.victory?.timer<=0,this.ending?.kind,
      this.map?.id,this.lastInteract?.id||this.lastInteract?.type,this.player.mask,Math.ceil(this.player.hp),Math.floor(this.player.stability/20),this.player.shards,this.player.memories,
      this.player.sigils.join(','),this.player.unlocked.join(','),Object.keys(this.player.upgrades).filter(k=>this.player.upgrades[k]).join(','),
      memories.join(','),audio.muted,this.hasSave,noticeActive,this.accessibilityNoticeId
    ]);
    if(signature===this.lastAccessibilitySignature)return;
    this.lastAccessibilitySignature=signature;

    let title='VEILBOUND';
    let status='';
    const actions=[];
    const add=(label,handler,disabled=false)=>actions.push({label,handler,disabled});
    const titleOptions=this.hasSave?['CONTINUER','NOUVELLE PARTIE','COMMANDES','CRÉDITS']:['NOUVELLE PARTIE','COMMANDES','CRÉDITS'];

    if(this.mode==='title'){
      title='Menu principal';
      status=`Option sélectionnée : ${titleOptions[this.titleIndex]}. ${this.hasSave?'Une progression peut être reprise.':'Aucune progression sauvegardée.'} Son ${audio.muted?'coupé':'activé'}.`;
      titleOptions.forEach(option=>add(option,()=>this.activateTitle(option)));
      add(audio.muted?'Activer le son':'Couper le son',()=>{audio.toggle();this.announce(audio.muted?'Son coupé.':'Son activé.');});
    }else if(this.mode==='intro'){
      const slide=this.introSlides[this.introIndex];
      title=slide.title;status=slide.text;
      add('Continuer',()=>this.advanceIntro());
      add('Passer l’introduction',()=>this.finishIntro());
    }else if(this.mode==='playing'){
      title=this.map?.title||'Monde Brisé';
      status=`${objective} Visage : ${MASKS[this.player.mask].name}. Vie ${Math.ceil(this.player.hp)} sur ${this.player.maxHp}. Stabilité ${Math.floor(this.player.stability)} sur ${this.player.maxStability}. ${this.player.sigils.length} Sceaux sur 5.`;
      if(this.lastInteract)add(this.interactPrompt||'Interagir',()=>this.interact(this.lastInteract));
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
    }else if(this.mode==='pause'){
      title='Pause';status=`Temps de jeu : ${this.formatTime(this.state.playtime)}. Défaites : ${this.state.deaths||0}.`;
      this.pauseOptions().forEach(option=>add(option,()=>this.activatePauseOption(option)));
    }else if(this.mode==='controls'){
      title='Commandes';status='Déplacement, attaque, pouvoir, esquive, interaction, changement de masque, carte, pause et son sont disponibles au clavier, à la manette et au tactile.';
      add('Revenir',()=>{this.mode=this.returnMode;audio.cue('select');});
    }else if(this.mode==='credits'){
      title='Crédits';status=`VEILBOUND version ${GAME_VERSION}. Jeu navigateur autonome sans dépendance d’exécution.`;
      add('Revenir',()=>{this.mode=this.returnMode;audio.cue('select');});
    }else if(this.mode==='upgrade'){
      const list=this.player.unlocked.filter(mask=>mask!=='anonyme');
      const selected=list[this.upgradeIndex];
      title='Métier d’éveil';
      status=selected?`${MASKS[selected].name}. ${this.player.upgrades[selected]?'Déjà éveillé.':'Coût : 5 éclats.'} Vous possédez ${this.player.shards} éclats.`:'Aucun masque ne peut encore être éveillé.';
      list.forEach(mask=>add(`${MASKS[mask].name}${this.player.upgrades[mask]?' — éveillé':''}`,()=>{this.upgradeIndex=list.indexOf(mask);this.purchaseUpgrade(mask);},!!this.player.upgrades[mask]));
      add('Revenir au monde',()=>{this.mode='playing';});
    }else if(this.mode==='journal'){
      const selected=memories[this.journalIndex];
      title='Souvenirs';
      status=selected?`${MEMORY_LORE[selected].title}. ${this.journalText(selected)}`:'Aucun souvenir n’a encore été retrouvé.';
      memories.forEach((id,index)=>add(MEMORY_LORE[id].title,()=>{this.journalIndex=index;audio.cue('select');}));
      add('Revenir à la pause',()=>{this.mode='pause';});
    }else if(this.mode==='map'){
      const stats=this.progress(),region=this.atlasRegions()[this.mapIndex];
      title='Atlas de Velmora';
      status=`${stats.done} étapes sur ${stats.total}. ${region.title}. ${this.regionInfo(region)}. ${this.regionHint(region)} ${objective}`;
      this.atlasRegions().forEach((r,i)=>add(r.title,()=>this.selectRegion(i)));
      add('Fermer la carte',()=>{this.mode='playing';audio.cue('select');});
    }else if(this.mode==='bossIntro'){
      title='Gardien du Sceau';status=this.bossIntro?.enemy?.name||'Un gardien approche.';
    }else if(this.mode==='victory'){
      title=this.victory?.mapId==='palace'?'Le trône est vide':'Sceau primordial recousu';
      status='Cinq éclats reçus, vie restaurée. '+(this.victory.saved?'Progression sauvegardée.':'Sauvegarde impossible.');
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
    if(id==='hub'){
      if(!this.state.flags.boss_city)return'Traverser le portail de la Cité des Cloches.';
      if(!this.state.flags.boss_forest)return'Rejoindre la Forêt Renversée.';
      if(!this.state.flags.boss_marsh)return'Explorer les Marais aux Mille Reflets.';
      if(!this.state.flags.boss_forge)return'Entrer dans la Forge des Géants.';
      if(!this.state.flags.boss_archives)return'Retrouver le Sceau du Nom dans les Archives.';
      if(!this.state.flags.finalDefeated)return'Ouvrir le Palais avec les cinq Sceaux.';
      return'Le monde attend le prochain visage que vous choisirez.';
    }
    if(this.state.flags[`boss_${id}`]||id==='palace'&&this.state.flags.finalDefeated)return'Retourner à l’Atelier par un portail cousu.';
    const maskNeed={city:'garde',forest:'phalene',marsh:'crapaud',forge:'colosse',archives:'spectre'}[id];
    if(maskNeed&&!this.player.unlocked.includes(maskNeed))return`Trouver le masque : ${MASKS[maskNeed].name}.`;
    if(id==='forge'&&!this.player.unlocked.includes('horloger'))return'Trouver l’Horloger Fendu au-delà du mur de cendre.';
    if(id==='palace')return'Franchir les sept seuils et vaincre le Conservateur.';
    return 'Vaincre '+(BOSS_INFO[id]?.name||'le gardien').replace(/^L/,'l')+'.';
  }

  render(){
    ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.clearRect(0,0,W,H);
    if(this.mode==='title'){this.renderTitle();return;}
    if(this.mode==='intro'){this.renderIntro();this.renderToasts();return;}
    if(this.mode==='controls'&&this.returnMode==='title'){this.renderTitleBackground();this.renderControls();return;}
    if(this.mode==='credits'&&this.returnMode==='title'){this.renderTitleBackground();this.renderCredits();return;}
    if(this.mode==='map'){this.renderMapOverlay();return;}
    if(this.mode==='ending'){this.renderEnding();return;}
    if(this.mode==='journal'){this.renderJournal();return;}
    if(this.map)this.renderWorld();else this.renderTitleBackground();
    if(this.mode==='dialogue')this.renderDialogue();
    if(this.mode==='maskUnlock')this.renderMaskUnlock();
    if(this.mode==='pause')this.renderPause();
    if(this.mode==='controls')this.renderControls();
    if(this.mode==='credits')this.renderCredits();
    if(this.mode==='upgrade')this.renderUpgrade();
    if(this.mode==='bossIntro')this.renderBossIntro();
    if(this.mode==='victory')this.renderVictory();
    if(this.mode==='choice')this.renderChoice();
    if(this.mode==='gameover')this.renderGameOver();
    if(['pause','upgrade','maskUnlock','ending','choice'].includes(this.mode))this.renderToasts();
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
  renderTitle(){
    ctx.save();
    this.renderTitleBackground();
    const shade=ctx.createLinearGradient(0,0,780,0);
    shade.addColorStop(0,'rgba(9,8,16,.72)');shade.addColorStop(.64,'rgba(9,8,16,.51)');shade.addColorStop(1,'rgba(9,8,16,0)');
    ctx.fillStyle=shade;ctx.fillRect(0,0,780,H);
    ctx.textAlign='left';ctx.fillStyle='#ffefd2';ctx.font='bold 86px Georgia';
    ctx.shadowColor='#080611';ctx.shadowBlur=14;ctx.letterSpacing='2px';
    ctx.fillText('VEILBOUND',68,190,595);
    ctx.fillStyle='#f0cb86';ctx.font='22px Georgia';ctx.letterSpacing='5px';
    ctx.fillText('LES VISAGES DU MONDE BRISÉ',76,232,575);
    ctx.letterSpacing='0px';ctx.shadowBlur=0;
    ctx.fillStyle='#ae885b';ctx.fillRect(76,265,402,1);
    const opts=this.hasSave?['CONTINUER','NOUVELLE PARTIE','COMMANDES','CRÉDITS']:['NOUVELLE PARTIE','COMMANDES','CRÉDITS'];
    this.menuRects=opts.map((option,i)=>{
      const r={x:76,y:300+i*70,w:402,h:62},active=i===this.titleIndex;
      if(active){
        const gold=ctx.createLinearGradient(r.x,0,r.x+r.w,0);
        gold.addColorStop(0,'#ffe9b2');gold.addColorStop(1,'#c7985a');
        ctx.fillStyle=gold;ctx.fillRect(r.x,r.y,r.w,r.h);
        ctx.strokeStyle='#654127';ctx.strokeRect(r.x+4.5,r.y+4.5,r.w-9,r.h-9);
      }
      ctx.fillStyle=active?'#281526':'#f4e3ce';ctx.font='bold 23px Georgia';
      ctx.fillText(option,r.x+49,r.y+39);
      ctx.fillStyle=active?'#663823':'#c5965d';ctx.font='18px Georgia';ctx.fillText('◆',r.x+19,r.y+37);
      return r;
    });
    ctx.fillStyle='#edd19b';ctx.font='20px Georgia';
    ctx.fillText(audio.muted?'Son coupé':'Son activé',76,652);
    if(!input.touchCapable){ctx.fillStyle='#c1b6b2';ctx.font='17px Georgia';ctx.fillText('[ O ]',182,651);}
    ctx.textAlign='right';ctx.fillStyle='#eee3cf';ctx.font='17px Georgia';ctx.shadowBlur=5;ctx.fillText('v'+GAME_VERSION,W-36,H-28);
    ctx.restore();
  }
  renderIntro(){
    const slide=this.introSlides[this.introIndex];
    ctx.save();ctx.fillStyle='#0a0811';ctx.fillRect(0,0,W,H);
    if(!paint('cinema',this.introIndex,0,0,W,426))this.drawIntroIcon(slide.icon,W/2,220,95);
    ctx.fillStyle='#cca369';ctx.fillRect(0,425,W,2);ctx.textAlign='center';
    ctx.fillStyle='#f4cf90';ctx.font='bold 34px Georgia';ctx.fillText(slide.title,W/2,486);
    ctx.fillStyle='#f3e8d8';ctx.font='26px Georgia';
    wrapText(ctx,slide.text,1010).forEach((line,i)=>ctx.fillText(line,W/2,542+i*35));
    ctx.fillStyle='#d3c3b9';ctx.font='20px Georgia';
    const prompt=input.touchCapable?'Touchez pour continuer':'Entrée / A pour continuer   •   Échap pour passer';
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
  renderWorld(){
    const t=THEMES[this.map.theme];ctx.fillStyle=t.edge;ctx.fillRect(0,0,W,H);
    const sx=!this.reducedMotion&&this.shake>0?(Math.random()*2-1)*this.shake:0,sy=!this.reducedMotion&&this.shake>0?(Math.random()*2-1)*this.shake:0;
    ctx.save();ctx.translate(Math.round(-this.camera.x+sx),Math.round(-this.camera.y+sy));
    this.drawTiles();
    for(const p of this.puddles)this.drawPuddle(p);
    const drawables=[];
    for(const e of this.map.entities)if(e.type!=='pickup'||!this.state.collected[e.id])drawables.push({y:e.y,kind:'entity',obj:e});
    for(const e of this.enemies)if(!e.dead)drawables.push({y:e.y,kind:'enemy',obj:e});
    drawables.push({y:this.player.y,kind:'player',obj:this.player});
    drawables.sort((a,b)=>a.y-b.y);
    for(const d of drawables){if(Math.abs(d.obj.x-this.camera.x-W/2)>W/2+130||Math.abs(d.obj.y-this.camera.y-H/2)>H/2+130)continue;if(d.kind==='entity')this.drawEntity(d.obj);else if(d.kind==='enemy')this.drawEnemy(d.obj);else this.drawPlayer();}
    this.drawWorldEffects();
    ctx.restore();
    this.drawLighting();
    this.renderHUD();
  }
  drawTiles(){
    const t=THEMES[this.map.theme];
    const minX=Math.max(0,Math.floor(this.camera.x/TILE)-1),maxX=Math.min(this.map.w-1,Math.ceil((this.camera.x+W)/TILE)+1);
    const minY=Math.max(0,Math.floor(this.camera.y/TILE)-1),maxY=Math.min(this.map.h-1,Math.ceil((this.camera.y+H)/TILE)+1);
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      const tile=this.map.tiles[y][x],px=x*TILE,py=y*TILE,n=hash2(x,y,this.map.id.length);
      if(tile==='#'){this.drawFloorTile(px,py,t,n);this.drawWallTile(px,py,t,n);continue;}
      if(tile==='V'||tile==='v'||tile==='Q'){this.drawVoidTile(px,py,t,tile,x,y);continue;}
      if(tile==='~'){this.drawWaterTile(px,py,t,x,y);continue;}
      this.drawFloorTile(px,py,t,n,tile);
      if(tile==='G')this.drawGateTile(px,py,t);
      else if(tile==='C')this.drawCrowGateTile(px,py,t);
      else if(tile==='B')this.drawBreakTile(px,py,t,x,y);
      else if(tile==='S')this.drawSpectralTile(px,py,t,x,y);
      else if(tile==='!')this.drawHazardTile(px,py,t,x,y);
      else if(tile==='R')this.drawRepairTile(px,py,t,x,y,false);
      else if(tile==='r')this.drawRepairTile(px,py,t,x,y,true);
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
    ctx.strokeStyle=tile==='Q'?'rgba(97,197,200,.35)':'rgba(166,129,204,.24)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x+20,y+20,7+4*Math.sin(this.time*2+tx+ty),0,TAU);ctx.stroke();
    if(tile==='Q'){ctx.fillStyle='rgba(97,197,200,.45)';ctx.font='18px Georgia';ctx.textAlign='center';ctx.fillText('⌛',x+20,y+26);}
  }
  drawWaterTile(x,y,t,tx,ty){
    if(!texture('floors',7,x,y)){ctx.fillStyle=t.water;ctx.fillRect(x,y,TILE,TILE);}ctx.strokeStyle='rgba(157,226,224,.22)';ctx.lineWidth=1.5;
    const off=Math.sin(this.time*2+tx*.8+ty)*4;ctx.beginPath();ctx.moveTo(x+3,y+14+off);ctx.quadraticCurveTo(x+12,y+9+off,x+21,y+14+off);ctx.quadraticCurveTo(x+30,y+19+off,x+38,y+14+off);ctx.stroke();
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
    ctx.fillStyle=t.wall;ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle='#2a2020';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+3,y+10);ctx.lineTo(x+18,y+16);ctx.lineTo(x+10,y+29);ctx.lineTo(x+30,y+36);ctx.moveTo(x+18,y+16);ctx.lineTo(x+34,y+7);ctx.moveTo(x+10,y+29);ctx.lineTo(x+4,y+37);ctx.stroke();ctx.fillStyle=t.accent;ctx.font='17px Georgia';ctx.textAlign='center';ctx.fillText('✊',x+21,y+27);
  }
  drawSpectralTile(x,y,t,tx,ty){
    ctx.fillStyle='rgba(108,96,175,.22)';ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle=`rgba(177,166,230,${.35+.18*Math.sin(this.time*2+ty)})`;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+7,y);ctx.bezierCurveTo(x+32,y+10,x+8,y+27,x+33,y+40);ctx.stroke();ctx.fillStyle='rgba(220,214,255,.65)';ctx.font='17px Georgia';ctx.textAlign='center';ctx.fillText('◉',x+20,y+27);
  }
  drawHazardTile(x,y,t,tx,ty){
    ctx.fillStyle=t.hazard;ctx.fillRect(x,y,TILE,TILE);for(let i=0;i<3;i++){const px=x+8+i*12,hh=8+7*Math.sin(this.time*4+tx+i);ctx.fillStyle='rgba(255,180,80,.55)';ctx.beginPath();ctx.moveTo(px,y+34);ctx.quadraticCurveTo(px+5,y+25-hh,px+10,y+34);ctx.fill();}
  }
  drawRepairTile(x,y,t,tx,ty,repaired){
    if(repaired){ctx.fillStyle='#36575a';ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle='rgba(97,197,200,.55)';ctx.strokeRect(x+4,y+4,TILE-8,TILE-8);ctx.fillStyle='rgba(97,197,200,.18)';ctx.fillRect(x+8,y+8,TILE-16,TILE-16);}
    else{ctx.fillStyle=t.void;ctx.fillRect(x,y,TILE,TILE);ctx.strokeStyle='rgba(97,197,200,.65)';ctx.setLineDash([5,4]);ctx.strokeRect(x+5,y+5,TILE-10,TILE-10);ctx.setLineDash([]);ctx.fillStyle='rgba(97,197,200,.75)';ctx.font='18px Georgia';ctx.textAlign='center';ctx.fillText('⌛',x+20,y+27);}
  }
  drawEntity(e){
    const taken=this.state.collected[e.id]||e.collected;
    if(e.type==='pickup'&&taken)return;
    const icon=(key,i,s,bottom=15)=>paint(key,i,e.x-s/2,e.y+bottom-s,s,s);
    if(e.type==='chest'&&icon('items',taken?10:9,48,20))return;
    if(e.type==='loom'&&icon('items',11,88,26))return;
    if(e.type==='savepoint'&&icon('items',12,60,20))return;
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
  drawPortal(e){
    if(art.items?.naturalWidth){
      const open=this.nodeUnlocked(e.target);
      ctx.save();ctx.globalAlpha=open?1:.5;
      paint('items',8,e.x-49,e.y-70,98,98);
      if(!open)paint('relics',7,e.x-31,e.y-38,62,62);
      if(this.map.id==='hub'||e.runtime){
        const name=this.atlasRegions().find(r=>r.id===e.target)?.title||e.name;
        ctx.font='bold 17px Georgia';ctx.textAlign='center';ctx.globalAlpha=1;
        const w=Math.min(244,ctx.measureText(name).width+18);
        const labelY=e.y-this.camera.y<(input.touchCapable?246:200)?e.y+(input.touchCapable?66:24):e.y-100;
        ctx.fillStyle='rgba(9,7,16,.91)';ctx.fillRect(e.x-w/2,labelY,w,27);
        ctx.fillStyle=open?'#ffe1a0':'#c3b9c9';ctx.fillText(name,e.x,labelY+19,w-10);
      }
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
  drawPlayer(){
    const p=this.player,m=p.mask,def=MASKS[m];ctx.save();ctx.translate(p.x,p.y);
    if(!this.reducedMotion&&p.invuln>0&&Math.floor(this.time*18)%2===0)ctx.globalAlpha=.42;
    if(m==='spectre'&&p.phase>0)ctx.globalAlpha=this.reducedMotion?.6:.42+.18*Math.sin(this.time*8);
    ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(0,15,m==='colosse'?25:18,m==='colosse'?9:6,0,0,TAU);ctx.fill();
    if(art.actors?.naturalWidth){
      const s=m==='colosse'?88:m==='phalene'||m==='spectre'?78:67;
      const moving=!this.reducedMotion&&p.running;
      const pose=p.strikeTime>0?16:(p.dashTimer>0||moving&&p.stepTimer>.12)?8:0;
      const step=moving?Math.abs(Math.sin(this.time*11))*4:0;
      ctx.save();
      ctx.rotate(Math.atan2(p.facing.y,p.facing.x));
      ctx.fillStyle='#fff0bb';ctx.strokeStyle='#372638';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(46,0);ctx.lineTo(34,-6);ctx.lineTo(34,6);ctx.closePath();ctx.stroke();ctx.fill();
      ctx.restore();
      ctx.save();if(p.facing.x<-.2)ctx.scale(-1,1);
      const frameSize=pose===16?s*1.14:s;
      paint('actors',pose+MASK_ORDER.indexOf(m),-frameSize/2,20-frameSize-step+(pose===16?6:0),frameSize,frameSize);ctx.restore();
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
    if(p.block>0){ctx.strokeStyle=def.accent;ctx.globalAlpha=.65;ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,35+4*Math.sin(this.time*8),0,TAU);ctx.stroke();}
    if(p.transformFlash>0){ctx.strokeStyle=def.accent;ctx.globalAlpha=clamp(p.transformFlash/.45,0,1);ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,30+(1-p.transformFlash/.45)*40,0,TAU);ctx.stroke();}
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
  drawEnemy(e){
    ctx.save();ctx.translate(e.x,e.y);if(e.frozen>0){ctx.globalAlpha=.72;ctx.shadowColor='#7bdce2';ctx.shadowBlur=16;}if(e.hitFlash>0){ctx.filter='brightness(2.2)';}
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(0,e.r*.8,e.r*1.05,e.r*.38,0,0,TAU);ctx.fill();
    const frame=FOE_FRAMES.indexOf(e.bossKind||e.kind);
    if(art.foes?.naturalWidth&&frame>=0){
      const s=e.bossKind?Math.max(108,e.r*3.7):Math.max(44,e.r*3.7);
      const top=e.r*1.25-s;
      paint('foes',frame,-s/2,top,s,s);
      if(e.telegraph>0){
        ctx.strokeStyle='#ffc799';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,e.r+14,0,TAU);ctx.stroke();
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(e.chargeDir.x*130,e.chargeDir.y*130);ctx.stroke();
      }
      if(!e.bossKind&&e.hp<e.maxHp){
        ctx.fillStyle='#19111e';ctx.fillRect(-21,top-6,42,6);
        ctx.fillStyle='#ff8690';ctx.fillRect(-20,top-5,40*clamp(e.hp/e.maxHp,0,1),4);
      }
      ctx.restore();return;
    }
    if(e.bossKind){this.drawBossBody(e);ctx.restore();return;}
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
  drawBossBody(e){
    const pulse=1+.035*Math.sin(this.time*3);ctx.scale(pulse,pulse);ctx.strokeStyle='#261d28';ctx.lineWidth=3;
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
  drawWorldEffects(){
    for(const w of this.warnings){const pulse=this.reducedMotion ? .58 : .35+.35*Math.sin(this.time*18);ctx.fillStyle=w.color;ctx.globalAlpha=pulse;ctx.beginPath();ctx.arc(w.x,w.y,w.r,0,TAU);ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle=w.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(w.x,w.y,w.r*(1-w.t/w.max),0,TAU);ctx.stroke();}
    for(const l of this.lines){ctx.save();ctx.globalAlpha=clamp(l.life/l.max,0,1)*.8;ctx.strokeStyle=l.color;ctx.lineWidth=4;ctx.setLineDash([12,8]);ctx.beginPath();ctx.moveTo(l.x1,l.y1);ctx.lineTo(l.x2,l.y2);ctx.stroke();ctx.restore();}
    for(const p of this.projectiles){ctx.save();ctx.translate(p.x,p.y);ctx.fillStyle=p.color;ctx.shadowColor=p.color;ctx.shadowBlur=12;ctx.beginPath();ctx.arc(0,0,p.r,0,TAU);ctx.fill();if(p.kind==='clock'){ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-p.r);ctx.stroke();}ctx.restore();}
    for(const r of this.rings){const q=1-r.life/r.max,rr=lerp(r.r,r.target,easeOut(q));ctx.save();ctx.globalAlpha=clamp(r.life/r.max,0,1)*.7;ctx.strokeStyle=r.color;ctx.fillStyle=r.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(r.x,r.y,rr,0,TAU);if(r.fill){ctx.globalAlpha*=.12;ctx.fill();ctx.globalAlpha*=5;};ctx.stroke();ctx.restore();}
    for(const p of this.particles){ctx.save();ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size*(.4+.6*p.life/p.max),0,TAU);ctx.fill();ctx.restore();}
    for(const f of this.floaters){ctx.save();ctx.globalAlpha=clamp(f.life/f.max,0,1);ctx.textAlign='center';ctx.font='700 15px Georgia';ctx.fillStyle='rgba(0,0,0,.7)';ctx.fillText(f.text,f.x+1,f.y+1);ctx.fillStyle=f.color;ctx.fillText(f.text,f.x,f.y);ctx.restore();}
  }
  drawLighting(){
    const t=THEMES[this.map.theme];ctx.fillStyle=t.fog;ctx.fillRect(0,0,W,H);
    const g=ctx.createRadialGradient(W/2,H/2,180,W/2,H/2,720);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.65,'rgba(0,0,0,.08)');g.addColorStop(1,'rgba(0,0,0,.58)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    if(this.flash>0&&!this.reducedMotion){ctx.fillStyle=`rgba(170,40,55,${this.flash*.55})`;ctx.fillRect(0,0,W,H);}
  }
  panel(x,y,w,h,alpha=.82){ctx.fillStyle=`rgba(9,8,14,${alpha})`;roundedRect(ctx,x,y,w,h,10);ctx.fill();ctx.strokeStyle='rgba(232,199,124,.28)';ctx.lineWidth=1;ctx.stroke();}
  renderHUD(){
    const p=this.player,d=MASKS[p.mask];
    if(this.mode!=='playing')return;
    if(input.touchCapable){this.renderTouchHUD();return;}
    const heroX=p.x-this.camera.x,heroY=p.y-this.camera.y;
    ctx.save();if(heroY<165&&heroX<410)ctx.globalAlpha=.27;
    this.panel(22,20,360,104,.78);this.drawMaskIcon(p.mask,66,71,28,1);
    ctx.textAlign='left';ctx.fillStyle='#f0e5d3';ctx.font='700 18px Georgia';ctx.fillText(d.name,106,47,190);
    if(p.upgraded(p.mask)){ctx.fillStyle=d.accent;ctx.font='12px Georgia';ctx.fillText('ÉVEILLÉ',303,46);}
    this.drawBar(106,59,246,16,p.hp/p.maxHp,'#bd5c68','#4a2730',`VIE  ${Math.ceil(p.hp)} / ${p.maxHp}`);
    this.drawBar(106,85,246,13,p.stability/p.maxStability,d.accent,'#292535',`STABILITÉ  ${Math.floor(p.stability)} / ${p.maxStability}`);

    ctx.restore();ctx.save();if(heroY<165&&heroX>915)ctx.globalAlpha=.27;
    this.panel(W-338,20,316,105,.78);ctx.textAlign='left';ctx.fillStyle='#e8c77c';ctx.font='700 16px Georgia';ctx.fillText('FIL DE DESTIN',W-316,46);
    ctx.fillStyle='#ddd3c7';ctx.font='14px Georgia';ctx.fillText(`Éclats : ${p.shards}`,W-316,72);ctx.fillText(`Souvenirs : ${p.memories}`,W-210,72);
    ctx.fillStyle='#aaa1ad';ctx.font='12px Georgia';ctx.fillText('Sceaux',W-316,99);
    SIGILS.forEach((s,i)=>{
      const x=W-245+i*39;
      if(!p.sigils.includes(s)||!paint('relics',i,x-16,79,32,32)){
        ctx.fillStyle=p.sigils.includes(s)?'#e8c77c':'#594f5c';ctx.beginPath();ctx.arc(x,95,8,0,TAU);ctx.fill();
      }
    });

    ctx.restore();ctx.save();if(heroY>607&&heroX<565)ctx.globalAlpha=.24;
    this.panel(22,H-87,520,54,.72);ctx.textAlign='left';ctx.fillStyle='#e8c77c';ctx.font='12px Georgia';ctx.fillText('OBJECTIF',40,H-63);ctx.fillStyle='#e8e0d6';ctx.font='15px Georgia';ctx.fillText(this.getObjective(),116,H-62,411);
    ctx.fillStyle='rgba(255,255,255,.48)';ctx.font='12px Georgia';ctx.fillText(input.touchCapable?'Commandes tactiles : VISAGE • CARTE • PAUSE • AGIR':'R roue  •  1–8 masques  •  M carte  •  Échap pause',40,H-42);
    ctx.restore();

    if(this.bossActive&&!this.bossActive.dead&&this.playerInsideBossArena()){
      const e=this.bossActive;this.panel(W/2-270,20,540,58,.84);ctx.textAlign='center';ctx.fillStyle='#f2e4d0';ctx.font='700 17px Georgia';ctx.fillText(e.name,W/2,43);this.drawBar(W/2-230,52,460,10,e.hp/e.maxHp,'#c55e6c','#35232a','',false);
    }
    if(this.interactPrompt&&this.mode==='playing'){
      ctx.textAlign='center';ctx.font='700 15px Georgia';const tw=ctx.measureText(this.interactPrompt).width+34;this.panel(W/2-tw/2,H-142,tw,38,.82);ctx.fillStyle='#f0e2c5';ctx.fillText(this.interactPrompt,W/2,H-117);
    }
    if(this.areaTitle>0&&this.mode==='playing'){
      const a=clamp(Math.min(this.areaTitle,3.2-this.areaTitle)*1.4,0,1);ctx.save();ctx.globalAlpha=a;ctx.textAlign='center';ctx.fillStyle='#f2e4d0';ctx.font='700 30px Georgia';ctx.fillText(this.map.title,W/2,162);ctx.fillStyle='#c8b79d';ctx.font='italic 16px Georgia';ctx.fillText(this.map.subtitle,W/2,190);ctx.restore();
    }
    this.renderToasts();
    if(this.maskWheel)this.renderMaskWheel();
  }
  renderTouchHUD(){
    const p=this.player,d=MASKS[p.mask];
    ctx.save();
    // Laisser visibles les passages en haut de carte, même sous les jauges.
    const heroY=p.y-this.camera.y;
    if(heroY<198)ctx.translate(0,356);
    this.panel(188,12,798,100,.9);
    this.drawMaskIcon(p.mask,235,61,37);
    ctx.textAlign='left';ctx.fillStyle='#fce7bf';ctx.font='bold 22px Georgia';
    ctx.fillText(d.name,284,46,256);
    ctx.fillStyle='#f1d7ae';ctx.font='21px Georgia';
    ctx.fillText(`Éclats ${p.shards}     Sceaux ${p.sigils.length}/5`,284,83,268);
    this.drawBar(576,33,236,16,p.hp/p.maxHp,'#df7582','#50283a');
    this.drawBar(576,71,236,16,p.stability/p.maxStability,d.accent,'#43354b');
    ctx.fillStyle='#f5eede';ctx.font='20px Georgia';
    ctx.fillText('Vie '+Math.ceil(p.hp)+'/'+p.maxHp,829,49,135);
    ctx.fillText('Stab. '+Math.floor(p.stability),829,87,135);
    ctx.textAlign='center';
    if(this.bossActive&&!this.bossActive.dead&&this.playerInsideBossArena()){
      const e=this.bossActive;
      this.panel(340,121,600,62,.91);ctx.font='bold 22px Georgia';ctx.fillText(e.name,W/2,150);
      this.drawBar(370,161,540,12,e.hp/e.maxHp,'#ef8192','#4b2b35');
    }else{
      ctx.font='21px Georgia';this.panel(222,119,756,47,.87);
      ctx.fillStyle='#ffdea2';ctx.fillText(this.getObjective(),600,150,730);
    }
    if(heroY<198)ctx.translate(0,-356);
    if(this.interactPrompt){
      if(heroY>578)ctx.translate(0,-175);
      ctx.font='bold 23px Georgia';this.panel(490,605,300,56,.93);
      ctx.fillStyle='#ffdda1';ctx.fillText(this.interactPrompt,W/2,641,278);
    }
    ctx.restore();this.renderToasts();
  }
  drawBar(x,y,w,h,q,fg,bg,label='',labelInside=true){
    q=clamp(q,0,1);ctx.fillStyle=bg;roundedRect(ctx,x,y,w,h,h/2);ctx.fill();if(q>0){ctx.fillStyle=fg;roundedRect(ctx,x,y,w*q,h,h/2);ctx.fill();ctx.fillStyle='rgba(255,255,255,.12)';roundedRect(ctx,x+2,y+2,Math.max(0,w*q-4),Math.max(1,h*.32),h/3);ctx.fill();}
    if(label){ctx.save();ctx.shadowColor='#080611';ctx.shadowBlur=3;ctx.fillStyle='#fff9eb';ctx.font='bold 12px Georgia';ctx.textAlign='center';ctx.fillText(label,x+w/2,y+h/2+4);ctx.restore();}
  }
  renderToasts(){
    ctx.textAlign='right';let y=input.touchCapable?195:148;
    for(let i=this.toasts.length-1;i>=0;i--){const t=this.toasts[i],a=clamp(Math.min(t.life,(t.max-t.life)*4),0,1);ctx.globalAlpha=a;ctx.font=input.touchCapable?'bold 21px Georgia':'bold 16px Georgia';const w=ctx.measureText(t.text).width+28;this.panel(W-22-w,y,w,34,.75);ctx.fillStyle=t.color;ctx.fillText(t.text,W-36,y+22);y+=40;}
    ctx.globalAlpha=1;
  }
  renderMaskWheel(){
    ctx.fillStyle='rgba(2,2,6,.48)';ctx.fillRect(0,0,W,H);const cx=W/2,cy=H/2;
    ctx.save();ctx.translate(cx,cy);ctx.fillStyle='rgba(12,10,18,.88)';ctx.beginPath();ctx.arc(0,0,175,0,TAU);ctx.fill();ctx.strokeStyle='rgba(232,199,124,.35)';ctx.lineWidth=2;ctx.stroke();
    MASK_ORDER.forEach((m,i)=>{const a=-Math.PI/2+i*TAU/MASK_ORDER.length,x=Math.cos(a)*125,y=Math.sin(a)*125,un=this.player.unlocked.includes(m),active=this.player.mask===m;ctx.globalAlpha=un?1:.18;if(active){ctx.fillStyle='rgba(232,199,124,.18)';ctx.beginPath();ctx.arc(x,y,39,0,TAU);ctx.fill();ctx.strokeStyle=MASKS[m].accent;ctx.stroke();}this.drawMaskIcon(m,x,y,22,1);ctx.fillStyle=un?'#eee2d0':'#6f6972';ctx.font='700 12px Georgia';ctx.textAlign='center';ctx.fillText(String(i+1),x,y+38);});
    ctx.globalAlpha=1;ctx.fillStyle='#f0e5d3';ctx.font='700 18px Georgia';ctx.textAlign='center';ctx.fillText(MASKS[this.player.mask].short,0,5);ctx.font='12px Georgia';ctx.fillStyle='#b9afb9';ctx.fillText(input.touchCapable?'VISAGE ◀ / ▶':'Molette / LB-RB / 1–8',0,28);ctx.restore();
  }
  renderDialogue(){
    const d=this.dialogue;if(!d)return;
    ctx.fillStyle='rgba(0,0,0,.32)';ctx.fillRect(0,0,W,H);
    this.panel(73,440,1134,245,.96);
    ctx.textAlign='left';ctx.fillStyle='#f7d189';ctx.font='bold 27px Georgia';ctx.fillText(d.speaker,118,493,750);
    ctx.textAlign='right';ctx.fillStyle='#d3c3b9';ctx.font='20px Georgia';
    ctx.fillText(input.touchCapable?'Touchez pour continuer':'F / Entrée / A',1162,492);
    ctx.fillStyle='#826546';ctx.fillRect(118,512,1044,1);
    ctx.textAlign='left';ctx.fillStyle='#fff0db';ctx.font='25px Georgia';
    const line=d.lines[d.index],lines=wrapText(ctx,line,1040);
    let remaining=Math.floor(d.char);
    lines.forEach((text,i)=>{
      if(remaining>0)ctx.fillText(text.slice(0,remaining),118,559+i*34);
      remaining-=text.length+1;
    });
  }
  renderMaskUnlock(){
    ctx.fillStyle='rgba(3,2,7,.78)';ctx.fillRect(0,0,W,H);const m=this.maskUnlock.mask,d=MASKS[m];
    this.panel(W/2-315,95,630,530,.96);ctx.textAlign='center';ctx.fillStyle='#e8c77c';ctx.font='700 18px Georgia';ctx.fillText('NOUVEAU VISAGE',W/2,138);this.drawMaskIcon(m,W/2,245,70,1);ctx.fillStyle='#f3e9da';ctx.font='700 32px Georgia';ctx.fillText(d.name,W/2,355);ctx.fillStyle=d.accent;ctx.font='700 16px Georgia';ctx.fillText(`${d.attack}  •  ${d.power}`,W/2,389);
    ctx.fillStyle='#d6cdd2';ctx.font='20px Georgia';const lines=wrapText(ctx,d.description,570);lines.forEach((l,i)=>ctx.fillText(l,W/2,435+i*27));ctx.fillStyle='#e8c77c';ctx.font='italic 18px Georgia';ctx.fillText(d.hint,W/2,532,595);ctx.fillStyle='rgba(255,255,255,.58)';ctx.font='19px Georgia';ctx.fillText(input.touchCapable?'Touchez pour revêtir le masque':'Entrée / A pour revêtir le masque',W/2,586);
  }
  renderPause(){
    ctx.fillStyle='rgba(3,2,7,.68)';ctx.fillRect(0,0,W,H);this.panel(W/2-250,60,500,600,.95);ctx.textAlign='center';ctx.fillStyle='#f2e6d4';ctx.font='700 38px Georgia';ctx.fillText('PAUSE',W/2,122);
    const opts=this.pauseOptions();this.pauseRects=[];
    opts.forEach((o,i)=>{const y=185+i*68,active=i===this.pauseIndex,r={x:W/2-200,y:y-39,w:400,h:60};this.pauseRects.push(r);ctx.fillStyle=active?'rgba(232,199,124,.13)':'rgba(255,255,255,.025)';roundedRect(ctx,r.x,r.y,r.w,r.h,8);ctx.fill();ctx.strokeStyle=active?'rgba(232,199,124,.55)':'rgba(255,255,255,.06)';ctx.stroke();ctx.fillStyle=active?'#f4e3bc':'#aaa3ad';ctx.font=`${active?'700':'400'} 22px Georgia`;ctx.fillText(o,W/2,y);});
    ctx.fillStyle='rgba(255,255,255,.78)';ctx.font='19px Georgia';ctx.fillText(`Temps de jeu : ${this.formatTime(this.state.playtime)}  •  Défaites : ${this.state.deaths||0}`,W/2,620);
  }
  renderControls(){
    ctx.fillStyle='rgba(3,2,7,.82)';ctx.fillRect(0,0,W,H);this.panel(90,55,W-180,H-110,.97);ctx.textAlign='center';ctx.fillStyle='#f2e6d4';ctx.font='700 34px Georgia';ctx.fillText('COMMANDES',W/2,108);
    const left=input.touchCapable?[['DÉPLACEMENT','Joystick gauche'],['ATTAQUE','ATQ'],['POUVOIR','DON'],['ESQUIVE','ESQ'],['INTERACTION','AGIR']]:[['DÉPLACEMENT','ZQSD / WASD / flèches / stick'],['ATTAQUE','Espace / J / A-Croix'],['POUVOIR','Maj / K / X-Carré'],['ESQUIVE','E / L / B-Rond'],['INTERACTION','F / Entrée / Y-Triangle']];
    const right=input.touchCapable?[['MASQUES','VISAGE ◀ ou ▶'],['ATLAS','CARTE'],['SOUVENIRS','PAUSE puis SOUVENIRS'],['PAUSE','PAUSE'],['AUDIO','SON']]:[['MASQUES','1–8 / molette / LB-RB'],['ROUE','Maintenir R'],['ATLAS','M / Select'],['PAUSE','Échap / Start'],['SON','O']];
    const drawCol=(arr,x)=>arr.forEach((r,i)=>{const y=180+i*74;ctx.textAlign='left';ctx.fillStyle='#e8c77c';ctx.font='700 18px Georgia';ctx.fillText(r[0],x,y);ctx.fillStyle='#ded4ca';ctx.font='22px Georgia';ctx.fillText(r[1],x,y+28,415);ctx.strokeStyle='rgba(255,255,255,.08)';ctx.beginPath();ctx.moveTo(x,y+43);ctx.lineTo(x+420,y+43);ctx.stroke();});drawCol(left,150);drawCol(right,710);
    ctx.textAlign='center';ctx.fillStyle='#e8c77c';ctx.font='20px Georgia';ctx.fillText(input.touchCapable?'Touchez pour revenir':'Échap / B-Rond / clic pour revenir',W/2,H-103);
  }
  renderCredits(){
    ctx.fillStyle='rgba(3,2,7,.82)';ctx.fillRect(0,0,W,H);this.panel(W/2-380,70,760,580,.96);ctx.textAlign='center';ctx.fillStyle='#f2e6d4';ctx.font='700 38px Georgia';ctx.fillText('VEILBOUND',W/2,138);ctx.fillStyle='#e8c77c';ctx.font='18px Georgia';ctx.fillText('Les Visages du Monde Brisé',W/2,174);
    const lines=['Concept, game design, programmation et interface','Créé comme jeu navigateur autonome pour Darknigthmare','','Moteur','HTML5 Canvas • JavaScript • Web Audio','','Contenu','8 formes jouables • 7 zones • 6 boss • 3 conclusions','','Aucun moteur externe, aucune dépendance, aucune connexion requise.'];
    lines.forEach((l,i)=>{ctx.fillStyle=i===0||i===3||i===6?'#e8c77c':'#d7ced0';ctx.font=i===0||i===3||i===6?'700 15px Georgia':'17px Georgia';ctx.fillText(l,W/2,236+i*35);});ctx.fillStyle='#bdb3b7';ctx.font='13px Georgia';ctx.fillText(`Version ${GAME_VERSION}`,W/2,586);ctx.fillStyle='#e8c77c';ctx.font='15px Georgia';ctx.fillText('Échap / B-Rond / clic pour revenir',W/2,615);
  }
  renderUpgrade(){
    ctx.fillStyle='rgba(3,2,7,.72)';ctx.fillRect(0,0,W,H);this.panel(150,60,W-300,H-120,.97);ctx.textAlign='center';ctx.fillStyle='#f2e6d4';ctx.font='700 34px Georgia';ctx.fillText('MÉTIER D’ÉVEIL',W/2,112);ctx.fillStyle='#e8c77c';ctx.font='21px Georgia';ctx.fillText(`Éclats disponibles : ${this.player.shards}  •  Coût : 5 par masque`,W/2,145);
    const list=this.player.unlocked.filter(m=>m!=='anonyme');this.upgradeRects=[];
    list.forEach((m,i)=>{const y=190+i*55,active=i===this.upgradeIndex,done=this.player.upgrades[m],r={x:250,y:y-30,w:780,h:44};this.upgradeRects.push(r);ctx.fillStyle=active?'rgba(232,199,124,.12)':'rgba(255,255,255,.025)';roundedRect(ctx,r.x,r.y,r.w,r.h,8);ctx.fill();ctx.strokeStyle=active?MASKS[m].accent:'rgba(255,255,255,.06)';ctx.stroke();this.drawMaskIcon(m,286,y-8,15,done?1:.8);ctx.textAlign='left';ctx.fillStyle=active?'#f1e4cf':'#bcb3ba';ctx.font='700 19px Georgia';ctx.fillText(MASKS[m].name,316,y-3,235);ctx.fillStyle=done?MASKS[m].accent:'#a9a0a8';ctx.font='17px Georgia';ctx.fillText(done?'ÉVEILLÉ — dégâts +25 %, pouvoir renforcé':'Éveiller : dégâts +25 %, pouvoir renforcé et coût réduit',569,y-3,443);});
    this.upgradeBackRect={x:W/2-134,y:H-113,w:268,h:61};ctx.fillStyle='rgba(232,199,124,.09)';roundedRect(ctx,this.upgradeBackRect.x,this.upgradeBackRect.y,this.upgradeBackRect.w,this.upgradeBackRect.h,8);ctx.fill();ctx.strokeStyle='rgba(232,199,124,.35)';ctx.stroke();ctx.textAlign='center';ctx.fillStyle='#e8c77c';ctx.font='700 20px Georgia';ctx.fillText('REVENIR',W/2,H-76);
  }
  renderJournal(){
    ctx.save();ctx.fillStyle='#0c0a13';ctx.fillRect(0,0,W,H);
    const memories=Object.keys(MEMORY_LORE);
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
      ctx.fillStyle='#e8dbd4';ctx.font='23px Georgia';
      wrapText(ctx,'Un livre luit au nord de la Cité, au-delà de la porte militaire. Retrouvez-le pour entendre le Guetteur.',364).forEach((line,i)=>ctx.fillText(line,818,286+i*34));
    }else{
      entries.forEach((id,i)=>{
        const y=125+i*87,active=i===this.journalIndex,r={x:60,y,w:410,h:76};
        this.journalRects.push(r);
        ctx.fillStyle=active?'#483542':'#191621';ctx.fillRect(r.x,r.y,r.w,r.h);
        if(active){ctx.strokeStyle='#e3bd7a';ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);}
        paint('relics',memories.indexOf(id),72,y+10,56,56);
        ctx.fillStyle=active?'#fff0c8':'#e0d1cb';ctx.font='bold 20px Georgia';
        ctx.fillText(MEMORY_LORE[id].title,141,y+45,311);
      });
      const id=entries[this.journalIndex],index=memories.indexOf(id);
      paint('journal',index,509,125,711,213);
      ctx.fillStyle='#efc986';ctx.font='bold 25px Georgia';ctx.fillText(MEMORY_LORE[id].title,509,386);
      ctx.fillStyle='#f1e4d7';ctx.font='22px Georgia';
      wrapText(ctx,this.journalText(id),711).forEach((line,i)=>ctx.fillText(line,509,429+i*29));
    }
    this.journalBackRect={x:56,y:592,w:420,h:81};
    ctx.fillStyle='#352634';ctx.fillRect(60,600,410,62);ctx.fillStyle='#f6d29b';ctx.font='bold 21px Georgia';
    ctx.fillText('‹    Revenir à la pause',92,639);
    ctx.restore();
  }
  regionInfo(region){
    const {id,chests}=region;
    if(id==='hub')return this.state.ending?'Épilogue disponible auprès de la Tisseuse':'Refuge et métier d’éveil';
    if(!this.nodeUnlocked(id))return id==='palace'?'Accès après les cinq Sceaux':'Gardien à vaincre · '+BOSS_INFO[REGIONS[REGIONS.indexOf(id)-1]].name;
    const loot=chests.filter(k=>this.state.collected[k]).length;
    const memory=id==='palace'?'':this.state.flags['echo_'+id]?'    •    Témoignage recueilli':this.state.collected[id+'_mem_1']?'    •    Souvenir retrouvé':'    •    Souvenir à trouver';
    return 'Coffres '+loot+' / '+chests.length+memory;
  }
  regionHint(r){
    const id=r.id,w=WITNESSES[id];
    if(!w||!this.state.flags['boss_'+id]||!this.state.collected[id+'_mem_1']||this.state.flags['echo_'+id])return r.hint;
    const witness=r.witness;
    return `Une autre voix vous attend. Parlez à « ${witness.name} » avec le masque « ${MASKS[w[1]].name} ».`;
  }
  renderMapOverlay(){
    const regions=this.atlasRegions(),r=regions[this.mapIndex],stats=this.progress();
    ctx.save();ctx.fillStyle='#0c0a13';ctx.fillRect(0,0,W,H);ctx.textAlign='left';
    ctx.fillStyle='#f4e1c0';ctx.font='bold 34px Georgia';ctx.fillText('Atlas de Velmora',59,64);
    ctx.textAlign='right';ctx.fillStyle='#edcb8c';ctx.font='23px Georgia';
    ctx.fillText(`${stats.done} / ${stats.total} étapes    ◆    ${Math.floor(stats.done*100/stats.total)} %`,1218,61);
    ctx.fillStyle='#403445';ctx.fillRect(60,86,1160,4);ctx.fillStyle='#efc986';ctx.fillRect(60,86,1160*stats.done/stats.total,4);
    ctx.textAlign='left';
    this.regionRects=regions.map(({title,id},i)=>{
      const rect={x:56,y:108+i*63,w:464,h:60},here=this.map.id===id;
      const done=this.state.flags[id==='palace'?'finalDefeated':'boss_'+id],selected=i===this.mapIndex;
      ctx.fillStyle=selected?'#483542':'#191621';ctx.fillRect(rect.x,rect.y,rect.w,rect.h);
      if(selected){ctx.strokeStyle='#e3bd7a';ctx.strokeRect(rect.x+.5,rect.y+.5,rect.w-1,rect.h-1);}
      ctx.fillStyle=this.nodeUnlocked(id)?'#f2e5d3':'#b0a7b5';ctx.font='21px Georgia';ctx.fillText(title,106,rect.y+37,356);
      ctx.fillStyle=here?'#facd7a':'#97849a';ctx.fillText(here?'◆':this.nodeUnlocked(id)?'◇':'–',73,rect.y+37);
      if(done&&!paint('relics',i===6?7:i-1,469,rect.y+9,42,42)){ctx.fillStyle='#a1e2b1';ctx.fillText('✓',477,rect.y+37);}
      return rect;
    });
    paint('world',this.mapIndex,553,110,665,374);
    const shade=ctx.createLinearGradient(0,319,0,489);
    shade.addColorStop(0,'#0c0a1300');shade.addColorStop(1,'#0c0a13');ctx.fillStyle=shade;ctx.fillRect(553,319,665,171);
    ctx.fillStyle='#fff0d6';ctx.font='bold 25px Georgia';ctx.fillText(r.subtitle,573,416,622);
    ctx.fillStyle='#ffda91';ctx.font='21px Georgia';ctx.fillText(this.regionInfo(r),573,451,622);
    ctx.fillStyle='#f1e4d8';ctx.font='21px Georgia';wrapText(ctx,this.regionHint(r),663).forEach((line,i)=>ctx.fillText(line,553,506+i*28));
    ctx.fillStyle='#292131';ctx.fillRect(56,568,1164,62);ctx.textAlign='center';
    ctx.fillStyle='#fae1b5';ctx.font='21px Georgia';
    ctx.fillText(`Masques ${stats.masks}/7    •    Éveils ${stats.upgrades}/7    •    Gardiens ${stats.bosses}/6    •    Coffres ${stats.chests}/11    •    Souvenirs ${stats.memories}/5    •    Fin ${stats.ending}/1`,W/2,606,1130);
    ctx.textAlign='left';ctx.fillStyle='#ddd0c2';ctx.font='19px Georgia';
    ctx.fillText('◆   Vous êtes ici      '+this.getObjective(),58,676,795);
    ctx.textAlign='right';ctx.fillStyle='#f0c983';ctx.fillText(input.touchCapable?'Fermer l’atlas   ×':'↑ ↓  Explorer     M / Échap  Fermer',1215,676);
    ctx.restore();
  }
  nodeUnlocked(id){if(id==='hub'||id==='city')return true;if(id==='forest')return!!this.state.flags.boss_city;if(id==='marsh')return!!this.state.flags.boss_forest;if(id==='forge')return!!this.state.flags.boss_marsh;if(id==='archives')return!!this.state.flags.boss_forge;if(id==='palace')return !!this.state.flags.boss_archives&&this.player.sigils.length>=5;return false;}
  renderBossIntro(){
    ctx.fillStyle='rgba(3,2,7,.68)';ctx.fillRect(0,0,W,H);const e=this.bossIntro.enemy,a=clamp(1-this.bossIntro.timer/2.35,0,1);ctx.save();ctx.globalAlpha=Math.sin(Math.min(1,a)*Math.PI);paint('foes',FOE_FRAMES.indexOf(e.bossKind),W/2-106,60,212,212);ctx.textAlign='center';ctx.fillStyle='#e8c77c';ctx.font='700 15px Georgia';ctx.fillText('GARDIEN DU SCEAU',W/2,H/2-52);ctx.fillStyle='#f5e9d8';ctx.font='700 36px Georgia';ctx.fillText(e.name,W/2,H/2);ctx.strokeStyle='rgba(232,199,124,.55)';ctx.beginPath();ctx.moveTo(W/2-240,H/2+24);ctx.lineTo(W/2+240,H/2+24);ctx.stroke();ctx.restore();
  }
  renderVictory(){
    ctx.fillStyle='rgba(3,2,7,.82)';ctx.fillRect(0,0,W,H);ctx.textAlign='center';
    const {mapId,sigil,saved,timer}=this.victory;
    if(sigil)paint('relics',SIGILS.indexOf(sigil),W/2-86,88,172,172);
    else this.drawMaskIcon('anonyme',W/2,172,78);
    ctx.fillStyle='#e8c77c';ctx.font='bold 23px Georgia';ctx.fillText(mapId==='palace'?'LE TRÔNE EST VIDE':'SCEAU PRIMORDIAL RECOUSU',W/2,326);
    ctx.fillStyle='#f4ead9';ctx.font='bold 40px Georgia';ctx.fillText(mapId==='palace'?'LE CONSERVATEUR EST TOMBÉ':'SCEAU DE '+sigil.toUpperCase(),W/2,389);
    ctx.fillStyle='#e6d9cd';ctx.font='22px Georgia';ctx.fillText('+5 éclats  •  Vie restaurée  •  '+(saved?'Progression sauvegardée':'Échec de la sauvegarde'),W/2,455);
    if(timer<=0){ctx.fillStyle='#e8c77c';ctx.fillText(input.touchCapable?'Touchez pour continuer':'Entrée / A pour continuer',W/2,557);}
  }
  renderChoice(){
    ctx.fillStyle='rgba(3,2,7,.82)';ctx.fillRect(0,0,W,H);this.panel(95,65,W-190,H-130,.97);ctx.textAlign='center';ctx.fillStyle='#e8c77c';ctx.font='700 18px Georgia';ctx.fillText(this.choice.title,W/2,120);ctx.fillStyle='#e8ded4';ctx.font='20px Georgia';const ls=wrapText(ctx,this.choice.text,850);ls.forEach((l,i)=>ctx.fillText(l,W/2,165+i*30));
    const n=this.choice.options.length,w=300,gap=28,total=n*w+(n-1)*gap,start=W/2-total/2;this.choiceRects=[];this.choice.options.forEach((o,i)=>{const x=start+i*(w+gap),y=300,active=i===this.choiceIndex,r={x,y,w,h:190};this.choiceRects.push(r);ctx.fillStyle=active?'rgba(232,199,124,.13)':'rgba(255,255,255,.035)';roundedRect(ctx,x,y,w,190,12);ctx.fill();ctx.strokeStyle=active?'#e8c77c':'rgba(255,255,255,.12)';ctx.stroke();ctx.fillStyle=active?'#f4e4c2':'#b7afb5';ctx.font='700 22px Georgia';ctx.fillText(o.title,x+w/2,y+55);ctx.fillStyle='#d3c9c7';ctx.font='16px Georgia';const lines=wrapText(ctx,o.text,w-48);lines.forEach((l,j)=>ctx.fillText(l,x+w/2,y+98+j*26));});ctx.fillStyle='#bdb2b7';ctx.font='14px Georgia';ctx.fillText(input.touchCapable?'Touchez une option pour confirmer':'← → choisir  •  Entrée / A confirmer',W/2,H-92);
  }
  renderEnding(){
    const {kind,title,text}=this.ending;
    ctx.save();ctx.fillStyle='#0a0811';ctx.fillRect(0,0,W,H);
    paint('ends',['libre','sans_masque','gardien'].indexOf(kind),0,-62,W,640);
    const shade=ctx.createLinearGradient(0,225,0,478);
    shade.addColorStop(0,'#0a081100');shade.addColorStop(1,'#0a0811');ctx.fillStyle=shade;ctx.fillRect(0,225,W,355);
    ctx.textAlign='center';ctx.fillStyle='#ffdda5';ctx.font='bold 39px Georgia';ctx.fillText(title,W/2,427);
    ctx.fillStyle='#f2e7d8';ctx.font='24px Georgia';
    wrapText(ctx,text,1050).forEach((line,i)=>ctx.fillText(line,W/2,482+i*32));
    ctx.fillStyle='#edc585';ctx.font='20px Georgia';
    ctx.fillText(`Sceaux ${this.player.sigils.length}/5    •    Souvenirs ${this.player.memories}/5    •    ${this.formatTime(this.state.playtime)}`,W/2,611);
    ctx.fillStyle='#e9ddd3';ctx.fillText(input.touchCapable?'Touchez pour retourner à l’Atelier':'Entrée / A pour retourner à l’Atelier',W/2,671);
    this.renderToasts();
    ctx.restore();
  }
  renderGameOver(){
    ctx.fillStyle='rgba(20,3,8,.76)';ctx.fillRect(0,0,W,H);ctx.textAlign='center';ctx.fillStyle='#d66c76';ctx.font='700 46px Georgia';ctx.fillText('LE VISAGE SE FISSURE',W/2,H/2-50);ctx.fillStyle='#e3d9d2';ctx.font='19px Georgia';ctx.fillText('L’Anonyme se recoud au dernier seuil traversé.',W/2,H/2+5);ctx.fillStyle='#e8c77c';ctx.font='15px Georgia';ctx.fillText(input.touchCapable?'Touchez pour recommencer':'Entrée / A pour recommencer  •  Échap pour le titre',W/2,H/2+70);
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
