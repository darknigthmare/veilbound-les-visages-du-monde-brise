import vm from 'node:vm';
import { read } from './helpers.mjs';

const script = new vm.Script(read('game.js'), { filename: 'game.js' });
const noop = () => {};

// Le moteur reste intact. Seuls le navigateur, l'horloge et la surface de dessin sont simulés.
export function launch(storage = new Map(), browser = {}) {
  const gradient = () => ({ addColorStop: noop });
  const ctx = new Proxy({
    createRadialGradient: gradient, createLinearGradient: gradient,
    measureText: text => ({ width: text.length * 10 }),
  }, { get: (target, key) => target[key] ?? noop });
  const element = () => ({
    dataset: {}, style: {}, classList: { add: noop, toggle: noop, remove: noop },
    addEventListener: noop, setAttribute: noop, querySelector: () => null,
    replaceChildren: noop, append: noop, children: [], contains: () => false,
    focus: noop, getContext: () => ctx, width: 1280, height: 720,
  });
  const elements = new Map();
  const document = {
    body: element(), addEventListener: noop, createElement: element,
    querySelector: () => null, querySelectorAll: () => [],
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
  };
  const sandbox = {
    document, navigator: {}, location: { protocol: 'file:' }, performance: { now: () => 0 },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
    Image: class { complete = false; naturalWidth = 0; addEventListener() {} },
    addEventListener: noop, setTimeout: noop, requestAnimationFrame: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop }),
  };
  Object.assign(sandbox,browser);
  sandbox.window = sandbox;
  script.runInNewContext(sandbox);
  return sandbox.VEILBOUND;
}
