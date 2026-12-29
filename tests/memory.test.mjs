// Tests for a document's memory (src/memory/memory.js). Run: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/package/package.js';
import '../src/notes/notes.js';
import '../src/memory/memory.js';
import '../src/i18n/translations.js';

const P = globalThis.EdukorsPackage, N = globalThis.EdukorsNotes, M = globalThis.EdukorsMemory;
const appBytes = () => P.write({
  app: { name: 'graph', version: 'v.26.12.29' },
  main: { name: 'graph/course.json', contentType: P.contentType('graph', 'course'), content: { nodes: [] } },
  properties: { title: 'Aula' }
});

test('the memory goes into the package beside the notes and comes back', async () => {
  const memory = 'Público: 9º ano.\nTom: formal. 世界';
  const bytes = await M.attach(await N.attach(await appBytes(), 'minhas notas'), memory);
  assert.equal(await M.read(bytes), memory);
  assert.equal(await N.read(bytes), 'minhas notas');
  const doc = await P.read(bytes);
  assert.deepEqual(doc.json('graph/course.json'), { nodes: [] });
  assert.deepEqual(doc.orphans, []);
  assert.equal(doc.parts.find(p => p.name === M.PART).contentType, 'text/markdown');
});

test('no memory, no part', async () => {
  const bytes = await appBytes();
  assert.equal(await M.attach(bytes, ' \n'), bytes);
  assert.equal(await M.read(bytes), '');
});

test('a damaged memory is reported', async () => {
  const bad = await P.addRootParts(await appBytes(), [{ name: M.PART, contentType: M.CONTENT_TYPE, type: M.RELATIONSHIP, content: new Uint8Array([0xff, 0xfe]) }]);
  await assert.rejects(M.read(bad), error => error instanceof P.PackageError && error.code === 'part');
});

test('the assistant rewrites the memory, an unsaved change until the file is written', () => {
  const doc = {};
  M.adopt(doc, 'a');
  assert.equal(M.update(doc, { memory: ' a\r\nb ' }, 'a'), true);
  assert.equal(doc.memory, 'a\nb');
  assert.equal(doc.memoryModified, true);
  assert.equal(M.update(doc, { memory: 'a\nb' }, 'a\nb'), false);
  M.markSaved(doc, 'a\nb');
  assert.equal(doc.memoryModified, false);
  assert.equal(M.update(doc, { memory: '' }, 'a\nb'), true);
  assert.equal(M.of(doc), '');
});

test('an update never overwrites what the person changed meanwhile, nor cuts a long text', () => {
  const doc = {};
  M.adopt(doc, 'old');
  M.edit(doc, 'the person\'s');
  assert.throws(() => M.update(doc, { memory: 'new' }, 'old'), /the person's/);
  assert.equal(doc.memory, 'the person\'s');
  assert.throws(() => M.update(doc, { memory: 'x'.repeat(M.MAX_CHARS + 1) }, 'the person\'s'), /limit/);
  assert.throws(() => M.update(doc, {}, 'the person\'s'), /must be text/);
  assert.equal(doc.memory, 'the person\'s');
});

test('a document kept in another format has no memory', () => {
  const doc = { originFormat: 'html' };
  assert.throws(() => M.update(doc, { memory: 'x' }, ''), /another format/);
  assert.equal(doc.memory, undefined);
  assert.match(M.withMemory(null, doc).documentMemory, /cannot have a memory/);
});

test('the memory goes with the context, whatever the app gives', () => {
  const doc = {};
  M.adopt(doc, 'm');
  assert.deepEqual(M.withMemory({ blocks: [1] }, doc), { blocks: [1], documentMemory: 'm' });
  assert.deepEqual(M.withMemory('text', doc), { document: 'text', documentMemory: 'm' });
  assert.deepEqual(M.withMemory(null, doc), { documentMemory: 'm' });
});

test('every language has the same texts', () => {
  const languages = Object.entries(globalThis.EdukorsLanguages), keys = Object.keys(globalThis.EdukorsLanguages.en.messages).sort();
  for (const [code, { messages }] of languages) assert.deepEqual(Object.keys(messages).sort(), keys, code);
});
