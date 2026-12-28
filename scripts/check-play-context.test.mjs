import assert from 'node:assert/strict';
import test from 'node:test';
import { CreatePlayClock, DescribePlayDevice } from '../apps/rehabtrainerhub/app/playContext.js';

function View(queries, width, height) {
  return { matchMedia: query => ({ matches: queries.includes(query) }), screen: { width, height } };
}

test('play time counts only visible time between the first start and the result', () => {
  let now = 1000;
  const listeners = new Set();
  const page = { visibilityState: 'visible', addEventListener: (name, listener) => listeners.add(listener),
    removeEventListener: (name, listener) => listeners.delete(listener) };
  const Show = state => { page.visibilityState = state; listeners.forEach(listener => listener()); };
  const clock = CreatePlayClock(page, () => now);
  assert.equal(clock.Stop(), null, 'A result without a start has no play time.');
  assert.equal(clock.Read(), null);
  clock.Start(); now += 5000.4; clock.Start();
  Show('hidden'); now += 60000; Show('visible'); now += 1000;
  assert.equal(clock.Read(), 6000, 'Reading does not stop the clock.'); now += 1000;
  assert.equal(clock.Stop(), 7000);
  assert.equal(listeners.size, 0);
  now += 9000; clock.Start(); now += 100;
  assert.equal(clock.Stop(), 100, 'A replay starts from zero.');
});

test('the device is described only as phone, tablet or computer with its main input', () => {
  assert.deepEqual(DescribePlayDevice(View(['(pointer: coarse)'], 844, 390)), { device_class: 'phone', primary_input: 'touch' });
  assert.deepEqual(DescribePlayDevice(View(['(pointer: coarse)'], 820, 1180)), { device_class: 'tablet', primary_input: 'touch' });
  assert.deepEqual(DescribePlayDevice(View(['(pointer: fine)'], 1440, 900)), { device_class: 'computer', primary_input: 'mouse' });
  assert.deepEqual(DescribePlayDevice({}), { device_class: 'computer', primary_input: 'other' });
});
