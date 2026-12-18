// Run with node --experimental-strip-types --test scripts/fx-quality.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFxSampler, monitorFxQuality, getFxQuality } from '../src/hooks/fxQuality.ts';

function feed(sample, delta, count) {
  for (let frame = 0; frame < count; frame++) sample(delta);
}

test('a single stall, irregular refresh and one slow window keep full detail', () => {
  const events = [];
  const sample = createFxSampler('high', q => events.push(q));
  feed(sample, 8, 100);
  sample(2000);
  feed(sample, 16, 45);
  feed(sample, 32, 25);
  feed(sample, 16, 100);
  assert.deepEqual(events, []);
});

test('sustained load steps down, then recovers a tier per eight stable seconds', () => {
  const events = [];
  const sample = createFxSampler('high', q => events.push(q));
  feed(sample, 32, 49);
  assert.deepEqual(events, []);
  sample(32);
  assert.deepEqual(events, ['balanced']);
  feed(sample, 32, 50);
  feed(sample, 16, 499);
  assert.deepEqual(events, ['balanced', 'low']);
  sample(16);
  feed(sample, 16, 500);
  assert.deepEqual(events, ['balanced', 'low', 'balanced', 'high']);
});

test('a failed recovery backs off to avoid repeatedly switching detail', () => {
  const events = [];
  const sample = createFxSampler('balanced', q => events.push(q));
  feed(sample, 16, 500);
  feed(sample, 32, 50);
  feed(sample, 16, 999);
  assert.deepEqual(events, ['high', 'balanced']);
  sample(16);
  assert.deepEqual(events, ['high', 'balanced', 'high']);
});

test('mobile quality recovers without exceeding the balanced ceiling', () => {
  const events = [];
  const sample = createFxSampler('balanced', q => events.push(q), 'balanced');
  feed(sample, 16, 500);
  assert.deepEqual(events, []);
  feed(sample, 32, 50);
  feed(sample, 16, 1500);
  assert.deepEqual(events, ['low', 'balanced']);
});

test('low quality needs no sampler, hidden tabs resume with fresh timestamps', t => {
  const doc = new EventTarget();
  doc.documentElement = { dataset: {} };
  const motion = new EventTarget();
  const globals = ['document', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame'];
  const saved = globals.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  t.after(() => globals.forEach((name, i) => {
    if (saved[i]) Object.defineProperty(globalThis, name, saved[i]);
    else delete globalThis[name];
  }));
  let next;
  globalThis.document = doc;
  globalThis.matchMedia = () => motion;
  globalThis.requestAnimationFrame = callback => { next = callback; return 1; };
  globalThis.cancelAnimationFrame = () => { next = undefined; };
  monitorFxQuality('low');
  assert.equal(getFxQuality(), 'low');
  assert.equal(next, undefined);
  const stop = monitorFxQuality('high');
  assert.equal(getFxQuality(), 'high');
  assert.equal(typeof next, 'function');
  for (let n = 1; n <= 26; n++) next(32*n);
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(next, undefined);
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  for (let n = 1; n <= 26; n++) next(60000+32*n);
  assert.equal(getFxQuality(), 'high');
  for (let n = 27; n <= 51; n++) next(60000+32*n);
  assert.equal(doc.documentElement.dataset.fxQuality, 'balanced');
  motion.matches = true;
  motion.dispatchEvent(new Event('change'));
  assert.equal(next, undefined);
  motion.matches = false;
  motion.dispatchEvent(new Event('change'));
  assert.equal(typeof next, 'function');
  stop();
  assert.equal(next, undefined);
});
