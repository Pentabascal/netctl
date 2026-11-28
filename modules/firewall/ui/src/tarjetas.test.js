import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nombreTarjeta } from './tarjetas.js';

test('nombreTarjeta con y sin alias', () => {
  assert.equal(nombreTarjeta({ alias: { eth0: 'Fibra' } }, 'eth0'), 'Fibra (eth0)');
  assert.equal(nombreTarjeta({ alias: {} }, 'eth1'), 'eth1');
  assert.equal(nombreTarjeta({}, 'eth1'), 'eth1');
});
