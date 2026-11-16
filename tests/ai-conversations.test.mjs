// AI conversations inside a document package, and the plain ZIP reader used for skills. Run: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/package/package.js';
import '../src/ai/ui/ai-conversations.js';

const P = globalThis.EdukorsPackage;
const C = globalThis.EdukorsAiConversations;

const conversation = (id, updated, extra = {}) => ({
  id, updated, accountId: 'acc1', resumeId: 'r-' + id, running: null, sessionId: 'live-session',
  tokens: { input: 1200, output: 340, cached: 0, known: true },
  items: [
    { kind: 'user', text: 'Add a title' },
    { kind: 'tool', tool: 'insert_text', state: 'ok', callId: 'x' },
    { kind: 'approve', tool: 'insert_text', decision: null, resolve() {} },
    { kind: 'assistant', text: 'Done.', requestId: 'q' },
    { kind: 'question', questionId: 'k', prompt: 'Which color?', options: ['red'], answer: null }
  ],
  ...extra
});

test('conversations travel inside the package, one part per conversation, reached from the main part', async () => {
  const list = [conversation('c-1', '2026-11-01T10:00:00Z'), conversation('c-2', '2026-11-01T12:00:00Z'), { id: 'empty', items: [] }];
  const { parts, relationships } = C.toPackage('common', list);
  assert.deepEqual(parts.map(p => p.name), ['common/ai/conversations/c-2.json', 'common/ai/conversations/c-1.json']);
  const bytes = await P.write({
    app: { name: 'common' },
    main: { name: 'common/document.json', contentType: P.contentType('common', 'document'), content: { objects: [] }, relationships },
    parts
  });
  const pkg = await P.read(bytes);
  assert.deepEqual(pkg.orphans, []);
  const back = C.fromPackage(pkg);
  assert.deepEqual(back.map(c => c.id), ['c-2', 'c-1']);
  const first = back[0];
  assert.equal(first.resumeId, 'r-c-2');
  assert.deepEqual(first.tokens, { input: 1200, output: 340, cached: 0, known: true });
  // Live state and pending approvals are not kept; an unanswered question is closed.
  assert.deepEqual(first.items.map(i => i.kind), ['user', 'tool', 'assistant', 'question']);
  assert.equal(first.items[3].answer, '');
  assert.equal('sessionId' in first, false);
});

test('a document without conversations, or with a damaged one, still opens', async () => {
  const plain = await P.read(await P.write({ app: { name: 'common' }, main: { name: 'common/document.json', contentType: P.contentType('common', 'document'), content: {} } }));
  assert.deepEqual(C.fromPackage(plain), []);
  const bad = await P.read(await P.write({
    app: { name: 'common' },
    main: { name: 'common/document.json', contentType: P.contentType('common', 'document'), content: {}, relationships: [{ type: C.RELATIONSHIP, target: 'ai/conversations/x.json' }] },
    parts: [{ name: 'common/ai/conversations/x.json', contentType: C.CONTENT_TYPE, content: '{not json' }]
  }));
  assert.deepEqual(C.fromPackage(bad), []);
  assert.equal(C.deserialize({ format: 99, id: 'a', items: [{ kind: 'user', text: 'hi' }] }), null);
});

test('a name and a favorite mark are saved with the conversation', async () => {
  const list = [conversation('c-1', '2026-11-01T10:00:00Z', { title: '  Title\n ideas  ', favorite: true }), conversation('c-2', '2026-11-01T12:00:00Z', { title: '', favorite: false })];
  const { parts, relationships } = C.toPackage('common', list);
  assert.equal(parts[1].content.title, 'Title ideas');
  assert.equal(parts[1].content.favorite, true);
  assert.equal('title' in parts[0].content, false);
  assert.equal('favorite' in parts[0].content, false);
  const pkg = await P.read(await P.write({
    app: { name: 'common' },
    main: { name: 'common/document.json', contentType: P.contentType('common', 'document'), content: {}, relationships },
    parts
  }));
  const [second, first] = C.fromPackage(pkg);
  assert.deepEqual([first.title, first.favorite, second.title, second.favorite], ['Title ideas', true, '', false]);
  assert.equal(C.deserialize({ format: 1, id: 'a', title: 'x'.repeat(500), favorite: 'yes', items: [{ kind: 'user', text: 'hi' }] }).title.length, C.MAX_TITLE);
  assert.equal(C.deserialize({ format: 1, id: 'a', favorite: 'yes', items: [{ kind: 'user', text: 'hi' }] }).favorite, false);
});

test('favorites are kept when a document has too many conversations', () => {
  const day = i => `2026-10-${String(i + 1).padStart(2, '0')}T10:00:00Z`;
  const list = Array.from({ length: C.MAX_CONVERSATIONS + 5 }, (_, i) => conversation('c-' + i, day(i % 28), { favorite: i < 2 }));
  const ordered = [...list].sort((a, b) => b.updated.localeCompare(a.updated));
  const kept = C.keep(ordered);
  assert.equal(kept.length, C.MAX_CONVERSATIONS);
  assert.ok(kept.some(c => c.id === 'c-0') && kept.some(c => c.id === 'c-1'));
  assert.deepEqual(kept, ordered.filter(c => kept.includes(c)), 'order is kept');
  const saved = C.toPackage('common', list).parts.map(p => p.content.id);
  assert.ok(saved.includes('c-0') && saved.includes('c-1'));
});

test('unzip reads a plain ZIP with the package limits', async () => {
  const bytes = await P.write({ app: { name: 'common' }, main: { name: 'common/document.json', contentType: P.contentType('common', 'document'), content: { a: 1 } } });
  const entries = await P.unzip(bytes);
  assert.ok(entries.some(e => e.name === 'common/document.json'));
  await assert.rejects(P.unzip(bytes, { maxEntries: 2 }), e => e.code === 'limit');
  await assert.rejects(P.unzip(new Uint8Array([1, 2, 3])), e => e.code === 'zip');
});
