import assert from 'node:assert/strict';
import test from 'node:test';
import { compareWorkspaces, keepChatOrder } from '../client/model.ts';

test('last prompt controls recency within a status group', () => {
  const first = { indicator: 'running', lastPromptAt: '2026-04-03', statusEnteredAt: '2026-04-03' };
  const older = { indicator: 'running', lastPromptAt: '2026-04-02', statusEnteredAt: '2026-04-04' };
  assert.ok(compareWorkspaces(first, older) < 0);
  assert.ok(compareWorkspaces(first, older, 'status') > 0);
  assert.ok(compareWorkspaces(first, { ...older, lastPromptAt: '2026-04-05' }) > 0);
});

test('acknowledging an older chat preserves its place until it starts a turn', () => {
  const a = { key: 'local/1' }, b = { key: 'local/2' }, c = { key: 'local/3' };
  const initial = keepChatOrder([a, b, c], undefined, new Set());
  const read = keepChatOrder([c, a, b], initial, new Set());
  assert.deepEqual(read, [a, b, c]);
  const resumed = keepChatOrder([c, a, b], read, new Set([b.key]));
  assert.deepEqual(resumed, [b, a, c]);
  assert.deepEqual(keepChatOrder([b, c, a], resumed, new Set()), [b, a, c]);
});

test('additions, removals and same IDs across hosts keep the remaining order', () => {
  const a = { key: 'one/1' }, b = { key: 'two/1' }, c = { key: 'one/2' }, d = { key: 'two/2' };
  const next = keepChatOrder([d, b, a], [a, b, c], new Set());
  assert.deepEqual(next, [d, a, b]);
  assert.deepEqual(keepChatOrder([b, d, a], next, new Set([b.key])), [b, d, a]);
});
