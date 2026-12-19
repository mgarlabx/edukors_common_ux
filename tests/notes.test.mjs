// Tests for a document's notes (src/notes/notes.js) and the package-level parts they use. Run: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import '../src/package/package.js';
import '../src/notes/notes.js';

const P = globalThis.EdukorsPackage, N = globalThis.EdukorsNotes;
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5]);
// A document as an app writes it: the app knows nothing about notes.
const appBytes = () => P.write({
  app: { name: 'slides', version: 'v.26.12.19' },
  main: { name: 'slides/presentation.json', contentType: P.contentType('slides', 'presentation'), content: { slides: [1, 2] }, relationships: [{ id: 'rIdImg1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', target: 'media/image1.png' }] },
  parts: [{ name: 'slides/media/image1.png', contentType: 'image/png', content: png }],
  properties: { title: 'Aula 1', language: 'pt-BR' },
  thumbnail: png
});

test('notes go into the package and come back; the app\'s document is unchanged', async () => {
  const notes = 'Lembrar: revisar o slide 3.\nIdeia: 世界 🌍';
  const bytes = await N.attach(await appBytes(), notes);
  assert.equal(await N.read(bytes), notes);
  const doc = await P.read(bytes);
  assert.deepEqual(doc.json('slides/presentation.json'), { slides: [1, 2] });
  assert.deepEqual(doc.bytes('slides/media/image1.png'), png);
  assert.deepEqual(doc.bytes('docProps/thumbnail.png'), png);
  assert.equal(doc.properties.title, 'Aula 1');
  assert.deepEqual(doc.orphans, []);
  assert.equal(doc.parts.find(p => p.name === N.PART).contentType, 'text/plain');
  const root = doc.relationships();
  assert.ok(root.some(rel => rel.type === P.REL.main && rel.target === 'slides/presentation.json'));
  assert.ok(root.some(rel => rel.type === N.RELATIONSHIP && rel.target === N.PART));
  assert.deepEqual(doc.relationships('slides/presentation.json'), [{ id: 'rIdImg1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', target: 'slides/media/image1.png', external: false }]);
  assert.equal(new Set(root.map(rel => rel.id)).size, root.length);
});

test('no notes, no part; a document without notes reads as empty', async () => {
  const bytes = await appBytes();
  assert.equal(await N.attach(bytes, ''), bytes);
  assert.equal(await N.attach(bytes, '  \n\t'), bytes);
  assert.equal(await N.read(bytes), '');
});

test('line breaks are kept as \\n and the length is limited', async () => {
  assert.equal(N.clean('a\r\nb\rc'), 'a\nb\nc');
  assert.equal(N.clean('x'.repeat(N.MAX_CHARS + 10)).length, N.MAX_CHARS);
  assert.equal(N.clean(null), '');
});

test('the document object tracks unsaved notes', () => {
  const doc = {};
  N.adopt(doc, 'one');
  assert.equal(doc.notesModified, false);
  N.edit(doc, 'two');
  assert.equal(doc.notesModified, true);
  N.edit(doc, 'one');
  assert.equal(doc.notesModified, false);
  N.edit(doc, 'three');
  N.markSaved(doc, 'three');
  assert.equal(doc.notesModified, false);
  // Typed while the file was being written: still unsaved.
  N.edit(doc, 'three and more');
  N.markSaved(doc, 'three');
  assert.equal(doc.notesModified, true);
});

test('a package with notes opens in standard ZIP tools', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'edukors-notes-'));
  const file = join(dir, 'aula.eslx');
  writeFileSync(file, await N.attach(await appBytes(), 'Olá'));
  const script = `import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nassert z.namelist()[0]=='[Content_Types].xml'\nprint(z.read('notes/notes.txt').decode('utf-8'))`;
  assert.equal(execFileSync('python3', ['-c', script, file]).toString().trim(), 'Olá');
});

test('addRootParts refuses a part already there and reserved names', async () => {
  const withNotes = await N.attach(await appBytes(), 'a');
  await assert.rejects(N.attach(withNotes, 'b'), error => error instanceof P.PackageError && error.code === 'part-name');
  await assert.rejects(P.addRootParts(await appBytes(), [{ name: 'docProps/core.xml', contentType: 'text/plain', type: N.RELATIONSHIP, content: 'x' }]), error => error.code === 'part-name');
  await assert.rejects(P.addRootParts(await appBytes(), [{ name: '../x.txt', contentType: 'text/plain', type: N.RELATIONSHIP, content: 'x' }]), error => error.code === 'part-name');
  await assert.rejects(N.attach(new Uint8Array([1, 2, 3]), 'a'), error => error.code === 'zip');
});

test('notes that are not UTF-8 are reported', async () => {
  const bad = await P.addRootParts(await appBytes(), [{ name: N.PART, contentType: 'text/plain', type: N.RELATIONSHIP, content: new Uint8Array([0xff, 0xfe]) }]);
  await assert.rejects(N.read(bad), error => error instanceof P.PackageError && error.code === 'part');
});
