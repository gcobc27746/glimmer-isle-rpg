/**
 * Zero-dependency bundler: compiles patch-gg/pixelfx core + curated effects
 * into a classic offline-compatible IIFE script (js/vendor/pixelfx-bundle.js
 * exposing window.PixelFXLib) so index.html works via file:// with no server.
 *
 * Usage:
 *   node tools/build-pixelfx-bundle.mjs <path-to-pixelfx-repo>
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const srcRepo = process.argv[2];
if (!srcRepo || !fs.existsSync(path.join(srcRepo, 'src/core/index.js'))) {
  console.error('Usage: node tools/build-pixelfx-bundle.mjs <path-to-pixelfx-repo>');
  process.exit(1);
}

const EFFECTS = [
  // Melee & Impacts
  'melee/sword-slash',
  'melee/heavy-cleave',
  'melee/spin-slash',
  'melee/double-slash',
  'impacts/hit-spark',
  'impacts/crit-hit',
  'impacts/ground-slam',
  'impacts/shield-block',
  'impacts/heavy-landing',
  // Fire
  'fire/fireball',
  'fire/meteor',
  'fire/fire-ring',
  'fire/fire-tornado',
  'fire/flame-pillar',
  'fire/brazier',
  'fire/campfire',
  // Ice
  'ice/frost-nova',
  'ice/ice-crystal',
  'ice/ice-lance',
  'ice/ice-spikes',
  'ice/ice-shatter',
  'ice/snowflake-burst',
  'ice/blizzard-vortex',
  'ice/freeze',
  // Lightning
  'lightning/zap-hit',
  'lightning/storm-cloud',
  'lightning/lightning-strike',
  'lightning/thunderclap',
  'lightning/charge-up',
  'lightning/tesla-coil',
  'lightning/electrified',
  // Nature / Earth / Poison / Wind
  'nature/tornado',
  'nature/toxic-puddle',
  'nature/poison-cloud',
  'nature/acid-splash',
  'nature/spore-burst',
  'nature/earth-spike',
  'nature/quake',
  'nature/boulder',
  // Explosions
  'explosions/small-explosion',
  'explosions/big-explosion',
  'explosions/plasma-explosion',
  'explosions/implosion',
  'explosions/dirt-explosion',
  'explosions/smoke-bomb',
  // Projectiles
  'projectiles/energy-disc',
  'projectiles/plasma-shot',
  // Arcane / Water / Sci-Fi / Holy
  'arcane/rune-circle',
  'arcane/blink-out',
  'arcane/blink-in',
  'arcane/mana-burst',
  'water/splash',
  'water/geyser',
  'scifi/emp-blast',
  'holy/divine-shield',
  'holy/heal',
  // Status / UI / Pickups
  'status/burning',
  'status/poisoned',
  'status/stunned',
  'status/haste',
  'ui/level-up',
  'pickups/collect-burst'
];

const srcRoot = path.resolve(srcRepo, 'src');

function normId(absFile) {
  return path.relative(srcRoot, absFile).replace(/\\/g, '/');
}

// Parse top-level comma-separated binding names from a const/let/var declaration statement
function extractVarNames(declSource) {
  const names = [];
  let i = 0;
  const n = declSource.length;
  let depthParen = 0, depthBrack = 0, depthBrace = 0;
  let inStr = null, esc = false;
  let expectingName = true;

  function skipWsAndComments() {
    while (i < n) {
      const c = declSource[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && declSource[i + 1] === '/') {
        i += 2;
        while (i < n && declSource[i] !== '\n') i++;
        continue;
      }
      if (c === '/' && declSource[i + 1] === '*') {
        i += 2;
        while (i < n && !(declSource[i] === '*' && declSource[i + 1] === '/')) i++;
        i += 2;
        continue;
      }
      break;
    }
  }

  while (i < n) {
    const c = declSource[i];
    if (inStr) {
      if (esc) { esc = false; i++; continue; }
      if (c === '\\') { esc = true; i++; continue; }
      if (c === inStr) inStr = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { inStr = c; i++; continue; }
    if (c === '/' && declSource[i + 1] === '/') { while (i < n && declSource[i] !== '\n') i++; continue; }
    if (c === '/' && declSource[i + 1] === '*') { i += 2; while (i < n && !(declSource[i] === '*' && declSource[i + 1] === '/')) i++; i += 2; continue; }

    if (depthParen === 0 && depthBrack === 0 && depthBrace === 0) {
      if (expectingName) {
        skipWsAndComments();
        const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(declSource.slice(i));
        if (m) {
          names.push(m[0]);
          i += m[0].length;
          expectingName = false;
          continue;
        }
      }
      if (c === ',') {
        expectingName = true;
        i++;
        continue;
      }
      if (c === ';') break;
    }

    if (c === '(') depthParen++;
    else if (c === ')') depthParen--;
    else if (c === '[') depthBrack++;
    else if (c === ']') depthBrack--;
    else if (c === '{') depthBrace++;
    else if (c === '}') depthBrace--;
    i++;
  }
  return names;
}

// Find end of a statement starting at pos (handles balanced braces/parens/brackets/strings/comments)
function findStatementEnd(code, start) {
  let i = start;
  const n = code.length;
  let dp = 0, db = 0, dc = 0;
  let inStr = null, esc = false;
  while (i < n) {
    const c = code[i];
    if (inStr) {
      if (esc) { esc = false; i++; continue; }
      if (c === '\\') { esc = true; i++; continue; }
      if (c === inStr) inStr = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { inStr = c; i++; continue; }
    if (c === '/' && code[i + 1] === '/') { while (i < n && code[i] !== '\n') i++; continue; }
    if (c === '/' && code[i + 1] === '*') { i += 2; while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++; i += 2; continue; }
    if (c === '(') dp++;
    else if (c === ')') dp--;
    else if (c === '[') db++;
    else if (c === ']') db--;
    else if (c === '{') dc++;
    else if (c === '}') dc--;
    else if (c === ';' && dp === 0 && db === 0 && dc === 0) return i + 1;
    i++;
  }
  return n;
}

function transformModule(absFile) {
  let code = fs.readFileSync(absFile, 'utf8').replace(/\r\n/g, '\n');
  const dir = path.dirname(absFile);
  const deps = [];
  const exportedNames = new Set();
  const extraExportLines = [];

  const resolveDep = (spec) => {
    const target = path.resolve(dir, spec);
    if (!fs.existsSync(target)) {
      throw new Error(`Cannot resolve "${spec}" from ${absFile}`);
    }
    const id = normId(target);
    deps.push(target);
    return id;
  };

  // 1. Transform import statements (multiline-safe)
  // import * as foo from "./bar.js";
  code = code.replace(/^import\s+\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s+["']([^"']+)["'];?/gm, (_, ns, spec) => {
    const id = resolveDep(spec);
    return `const ${ns} = __req(${JSON.stringify(id)});`;
  });

  // import { a, b as c } from "./bar.js";
  code = code.replace(/^import\s+\{([\s\S]*?)\}\s+from\s+["']([^"']+)["'];?/gm, (_, specList, spec) => {
    const id = resolveDep(spec);
    const bindings = specList
      .replace(/\/\/[^\n]*/g, '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .map(item => {
        const m = /^([A-Za-z_$][A-Za-z0-9_$]*)\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/.exec(item);
        return m ? `${m[1]}: ${m[2]}` : item;
      });
    return `const { ${bindings.join(', ')} } = __req(${JSON.stringify(id)});`;
  });

  // 2. Transform re-exports
  // export * from "./bar.js";
  code = code.replace(/^export\s+\*\s+from\s+["']([^"']+)["'];?/gm, (_, spec) => {
    const id = resolveDep(spec);
    return `Object.assign(__exp, __req(${JSON.stringify(id)}));`;
  });

  // export { a, b as c } from "./bar.js";
  code = code.replace(/^export\s+\{([\s\S]*?)\}\s+from\s+["']([^"']+)["'];?/gm, (_, specList, spec) => {
    const id = resolveDep(spec);
    const items = specList
      .replace(/\/\/[^\n]*/g, '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const tmp = '__re_' + Math.random().toString(36).slice(2, 7);
    const assigns = items.map(item => {
      const m = /^([A-Za-z_$][A-Za-z0-9_$]*)\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/.exec(item);
      return m ? `__exp.${m[2]} = ${tmp}.${m[1]};` : `__exp.${item} = ${tmp}.${item};`;
    });
    return `const ${tmp} = __req(${JSON.stringify(id)}); ${assigns.join(' ')}`;
  });

  // 3. Transform local `export { a, b as c };`
  code = code.replace(/^export\s+\{([\s\S]*?)\};?/gm, (_, specList) => {
    const items = specList
      .replace(/\/\/[^\n]*/g, '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    for (const item of items) {
      const m = /^([A-Za-z_$][A-Za-z0-9_$]*)\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/.exec(item);
      if (m) extraExportLines.push(`__exp.${m[2]} = ${m[1]};`);
      else exportedNames.add(item);
    }
    return '';
  });

  // 4. Transform `export function foo` and `export class Foo`
  code = code.replace(/^export\s+(function|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm, (_, kind, name) => {
    exportedNames.add(name);
    return `${kind} ${name}`;
  });

  // 5. Transform `export const|let|var ...` (handles multi-declarators!)
  const exportVarRe = /^export\s+(const|let|var)\s+/gm;
  let match;
  const replacements = [];
  while ((match = exportVarRe.exec(code)) !== null) {
    const startIdx = match.index;
    const afterKw = startIdx + match[0].length;
    const endIdx = findStatementEnd(code, afterKw);
    const declBody = code.slice(afterKw, endIdx);
    const names = extractVarNames(declBody);
    names.forEach(nm => exportedNames.add(nm));
    replacements.push({ start: startIdx, end: startIdx + 7 }); // strip "export "
  }
  for (let i = replacements.length - 1; i >= 0; i--) {
    const r = replacements[i];
    code = code.slice(0, r.start) + code.slice(r.end);
  }

  const tail = [];
  for (const name of exportedNames) {
    tail.push(`__exp.${name} = ${name};`);
  }
  tail.push(...extraExportLines);

  return {
    id: normId(absFile),
    code: code + '\n' + tail.join('\n'),
    deps
  };
}

// Collect full transitive dependency graph
const visited = new Map();
const queue = [
  path.join(srcRoot, 'core/index.js'),
  path.join(srcRoot, 'fx/lightning/_lib.js'),
  ...EFFECTS.map(id => path.join(srcRoot, 'fx', id + '.js'))
];

while (queue.length > 0) {
  const abs = queue.shift();
  const id = normId(abs);
  if (visited.has(id)) continue;
  const mod = transformModule(abs);
  visited.set(id, mod);
  for (const dep of mod.deps) {
    if (!visited.has(normId(dep))) queue.push(dep);
  }
}

// Emit classic IIFE bundle exposing window.PixelFXLib = { core, lightningLib, fx }
const moduleEntries = [];
for (const [id, mod] of visited.entries()) {
  moduleEntries.push(`${JSON.stringify(id)}: function(__exp, __req) {\n${mod.code}\n}`);
}

const fxMapLines = EFFECTS.map(id => `    ${JSON.stringify(id)}: __req(${JSON.stringify('fx/' + id + '.js')})`);

const bundle = `/*!
 * Bundled from patch-gg/pixelfx (https://github.com/patch-gg/pixelfx)
 * MIT License — Copyright (c) Patch (patch.gg), with portions adapted from
 * Hugo Duprez / Sprite Fusion (MIT) and Hollow Crown (MIT).
 * Curated ${EFFECTS.length} procedural pixel-art VFX modules for Glimmer Isle RPG.
 */
(function (global) {
  'use strict';
  const __mods = {
${moduleEntries.join(',\n')}
  };
  const __cache = Object.create(null);
  function __req(id) {
    if (__cache[id]) return __cache[id];
    const fn = __mods[id];
    if (!fn) throw new Error('PixelFXLib missing module: ' + id);
    const exp = Object.create(null);
    __cache[id] = exp;
    fn(exp, __req);
    return exp;
  }
  const core = __req("core/index.js");
  const lightningLib = __req("fx/lightning/_lib.js");
  const fx = {
${fxMapLines.join(',\n')}
  };
  global.PixelFXLib = { core, lightningLib, fx, effectIds: Object.keys(fx) };
})(typeof window !== 'undefined' ? window : globalThis);
`;

const outFile = path.resolve('js/vendor/pixelfx-bundle.js');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, bundle, 'utf8');

// Smoke test every single bundled effect in a clean VM sandbox!
const sandbox = { globalThis: null, Math, Uint8Array, Uint32Array, Uint8ClampedArray, Int32Array, Float32Array, Float64Array, WeakMap, Map, Set, Object, Array, Number, String, Boolean, Error, console };
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
vm.runInNewContext(bundle, sandbox, { filename: 'pixelfx-bundle.js' });

const lib = sandbox.PixelFXLib;
const frame = lib.core.createFrame(160, 120, -80, -60);
const outRgba = new Uint8ClampedArray(160 * 120 * 4);
let tested = 0;
for (const id of EFFECTS) {
  const mod = lib.fx[id];
  if (!mod || (!mod.draw && !mod.create)) {
    throw new Error(`Effect ${id} missing draw/create export`);
  }
  const inst = lib.core.createFx(mod, { x: 0, y: 0 });
  inst.update(0.08);
  lib.core.clearFrame(frame);
  inst.draw(frame, 'back');
  inst.draw(frame, 'front');
  lib.core.composite(frame, outRgba, null, 1);
  tested++;
}

const stat = fs.statSync(outFile);
console.log(`SUCCESS: Built ${outFile} (${(stat.size / 1024).toFixed(1)} KB, ${visited.size} modules, ${tested}/${EFFECTS.length} effects smoke-tested!)`);
