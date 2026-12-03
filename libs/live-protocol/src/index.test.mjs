import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTicket,
  readTicket,
  createStatus,
  readStatus,
  validSecret,
  TICKET_SECONDS,
} from './index.mjs';

const secret = 'a'.repeat(32);
const radio = 'radialla-01234567-89ab-cdef-0123-456789abcdef';

test('a ticket names one radio and expires', () => {
  const now = 1_000_000;
  const ticket = createTicket(secret, radio, now);
  assert.deepEqual(readTicket(secret, ticket, now + 1000), { radioId: radio });
  assert.equal(readTicket(secret, ticket, now + TICKET_SECONDS * 1000), null);
  assert.equal(readTicket('b'.repeat(32), ticket, now), null);
  const [body, signature] = ticket.split('.');
  const forged = Buffer.from(JSON.stringify({ radioId: 'radialla-other', exp: now + 9e9 }));
  assert.equal(readTicket(secret, `${forged.toString('base64url')}.${signature}`, now), null);
  for (const value of [`${body}.${signature}.x`, body, '', null, 'x'.repeat(600)])
    assert.equal(readTicket(secret, value, now), null);
});

test('a heartbeat is signed, fresh and cannot pass as a ticket', () => {
  const now = 2_000_000;
  const { body, signature } = createStatus(secret, [radio], now);
  assert.deepEqual(readStatus(secret, body, signature, now + 5000), { live: [radio], at: now });
  assert.equal(readStatus(secret, body, signature, now + 61_000), null);
  assert.equal(readStatus(secret, body.replace(radio, 'radialla-x'), signature, now), null);
  assert.equal(readStatus('b'.repeat(32), body, signature, now), null);
  assert.equal(readTicket(secret, `${Buffer.from(body).toString('base64url')}.${signature}`), null);
  const ticket = createTicket(secret, radio, now);
  assert.equal(readStatus(secret, ticket.split('.')[0], ticket.split('.')[1], now), null);
});

test('the shared secret must be long enough to sign anything', () => {
  assert.equal(validSecret(secret), true);
  for (const value of ['', 'short', undefined, 42]) assert.equal(validSecret(value), false);
});
