// A document's notes: plain text the person keeps with the document (reminders, ideas, things to check). They are
// the person's alone: the AI assistant never reads or writes them, and exports leave them out.
//
//   notes/notes.txt     UTF-8 text, reached from the package root (_rels/.rels) by the relationship type RELATIONSHIP
//
// The notes belong to the package, not to the app's own folder, so Common keeps them for every app without the app
// knowing: Save adds the part to the bytes the app's toBytes returned (attach), Open and draft recovery read it back
// (read). A document without notes has no notes part. The page keeps them on the document object:
//   doc.notes          the text now
//   doc.notesSaved     the text the file holds
//   doc.notesModified  they differ (an unsaved change, like doc.modified)
// Pure functions without DOM or Node APIs (EdukorsPackage only), so the same code runs in the page and in tests.
globalThis.EdukorsNotes = (() => {
  const RELATIONSHIP = 'https://edukors.org/package/relationships/notes';
  const CONTENT_TYPE = 'text/plain';
  const PART = 'notes/notes.txt';
  const MAX_CHARS = 1_000_000;
  const decoder = new TextDecoder('utf-8', { fatal: true });

  /** Text as kept: line breaks as \n, at most MAX_CHARS characters. */
  const clean = value => (typeof value === 'string' ? value.replace(/\r\n?/g, '\n').slice(0, MAX_CHARS) : '');
  /** Notes with nothing but spaces are no notes: no part is written for them. */
  const isEmpty = value => !clean(value).trim();

  /** The package with the notes added (unchanged when there are none). The app's bytes never hold a notes part. */
  async function attach(bytes, notes) {
    if (isEmpty(notes)) return bytes;
    return EdukorsPackage.addRootParts(bytes, [{ name: PART, contentType: CONTENT_TYPE, type: RELATIONSHIP, content: clean(notes) }]);
  }

  /** The notes a package holds; '' when it has none. A damaged notes part throws (EdukorsPackage.PackageError). */
  async function read(bytes) {
    const part = await EdukorsPackage.rootPart(bytes, RELATIONSHIP);
    if (!part) return '';
    try { return clean(decoder.decode(part)); } catch { throw new EdukorsPackage.PackageError('part', 'The notes are not valid UTF-8 text.'); }
  }

  // ----- The notes of an open document -----
  const of = doc => clean(doc?.notes);
  /** A document just opened (or recovered) with the notes its file holds. */
  function adopt(doc, notes) { doc.notes = clean(notes); doc.notesSaved = doc.notes; doc.notesModified = false; }
  /** The person changed the notes. */
  function edit(doc, notes) { doc.notes = clean(notes); doc.notesModified = doc.notes !== clean(doc.notesSaved); }
  /** The file now holds `notes` (what was written; changes made while the file was written stay unsaved). */
  function markSaved(doc, notes) { doc.notesSaved = clean(notes); doc.notesModified = of(doc) !== doc.notesSaved; }

  return Object.freeze({ RELATIONSHIP, CONTENT_TYPE, PART, MAX_CHARS, clean, isEmpty, attach, read, of, adopt, edit, markSaved });
})();
