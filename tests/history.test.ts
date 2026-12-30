import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHistory, makeChat, titleFor, isArchived } from '../src/history.js';
const turn = { key: 'sample', prompt: 'Make a blue mug', state: 'accepted' as const };
test('empty and malformed storage produce a new local chat', () => {
    for (const value of [null, '{bad', '{"chats":[]}']) {
        const h = parseHistory(value, null, 'new', 'session', 10);
        assert.equal(h.selected, 'new'); assert.deepEqual(h.chats[0]?.turns, []);
    }
});
test('migrates previous single chat without assuming live server continuity', () => {
    const h = parseHistory(null, JSON.stringify([turn]), 'new', 'session', 10);
    assert.equal(h.chats[0]?.title, turn.prompt); assert.deepEqual(h.chats[0]?.turns, [turn]);
    assert.equal(isArchived(h.chats[0]!, 'session'), true);
});
test('multiple chats restore with correct selection and isolated turns', () => {
    const a = makeChat('a', 'session', 1), b = makeChat('b', 'session', 2); a.turns.push(turn);
    const h = parseHistory(JSON.stringify({ selected: 'b', chats: [a,b] }), null, 'new', 'session', 10);
    assert.equal(h.selected, 'b'); assert.equal(h.chats.length, 2); assert.equal(h.chats[0]?.turns.length, 1); assert.equal(h.chats[1]?.turns.length, 0);
});
test('unknown selected chat falls back and server restart archives only nonempty chats', () => {
    const a = makeChat('a', 'old', 1), b = makeChat('b', 'old', 2); a.turns.push(turn);
    const h = parseHistory(JSON.stringify({ selected: 'missing', chats: [a,b] }), null, 'new', 'session', 10);
    assert.equal(h.selected, 'a'); assert.equal(isArchived(a, 'session'), true); assert.equal(isArchived(a, 'old'), false); assert.equal(isArchived(b, 'session'), false);
});
test('chat titles normalize whitespace and truncate at a fixed length', () => {
    assert.equal(titleFor('  one   two\nthree '), 'one two three'); assert.equal(titleFor('x'.repeat(100)).length, 48); assert.equal(titleFor(' '), 'New conversation');
});
