import test from 'node:test';
import assert from 'node:assert/strict';
import { UPDATES } from '../data/updates.js';
test('riwayat pembaruan urut dari yang terbaru', () => {
  for (let i = 1; i < UPDATES.length; i++) assert.ok(UPDATES[i - 1].id > UPDATES[i].id && UPDATES[i - 1].date >= UPDATES[i].date);
  for (const u of UPDATES) assert.ok(u.title && u.items.length && !Number.isNaN(Date.parse(u.date)));
});
