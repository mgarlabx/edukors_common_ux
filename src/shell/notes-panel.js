// Notes: the toolbar button (last group, before Settings) and the panel where the person writes the active document's
// notes (reminders, ideas). The text lives on the document (EdukorsNotes, src/notes/notes.js) and is saved inside its
// file by Save; the AI assistant has nothing to do with it.
//
// The panel floats over the workspace without blocking it (a non-modal dialog), so the person can keep working with
// it open; it follows the active tab and closes with the last document. Esc or its close button closes it.
// A document opened from another format (saved back in that format) cannot keep notes: the button is disabled for it.
(() => {
  const button = document.querySelector('[data-command="notes"]');
  if (!button) return;
  const messages = () => (EdukorsLanguages[document.documentElement.lang] || EdukorsLanguages.en).messages;
  const t = key => messages()[key] || EdukorsLanguages.en.messages[key];

  const panel = document.createElement('dialog');
  panel.className = 'notes-panel';
  panel.id = 'notes-panel';
  panel.setAttribute('aria-labelledby', 'notes-title');
  panel.innerHTML = `
    <header class="panel-header"><h2 id="notes-title"><span id="notes-icon" aria-hidden="true"></span><span id="notes-label"></span></h2><button class="tool panel-close" type="button" id="notes-close"><span class="tooltip" aria-hidden="true"></span></button></header>
    <textarea id="notes-text" spellcheck="true"></textarea>
    <p class="notes-hint" id="notes-hint"></p>`;
  document.body.append(panel);
  const text = panel.querySelector('#notes-text');
  const close = panel.querySelector('#notes-close');
  panel.querySelector('#notes-icon').innerHTML = EdukorsIcons.svg('common-notes');
  close.insertAdjacentHTML('afterbegin', EdukorsIcons.svg('graph-Close'));
  let shownDoc = null;

  // Documents that cannot keep notes: opened from another format, saved back into it (files.js, saveOriginal).
  const canKeep = doc => !!doc && !doc.originFormat;

  function render() {
    const doc = EdukorsDocuments.active();
    const label = t('notes');
    document.getElementById('notes-label').textContent = doc ? `${label} · ${EdukorsDocuments.nameOf(doc)}` : label;
    close.setAttribute('aria-label', t('close'));
    close.querySelector('.tooltip').textContent = t('close');
    text.setAttribute('aria-label', label);
    text.placeholder = t('notesPlaceholder');
    document.getElementById('notes-hint').textContent = t('notesHint');
    // The button: pressed while the panel is open; disabled (still focusable, saying why) for a document that cannot keep notes.
    const blocked = !!doc && !canKeep(doc);
    if (blocked) button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled');
    const buttonLabel = blocked ? `${label} (${t('notesUnavailable')})` : label;
    button.setAttribute('aria-label', buttonLabel);
    button.querySelector('.tooltip').textContent = buttonLabel;
    button.setAttribute('aria-pressed', String(panel.open));
    if (panel.open && !canKeep(doc)) { hide(); return; }
    // Another document became active: its notes replace the ones shown.
    if (panel.open && doc !== shownDoc) { shownDoc = doc; text.value = EdukorsNotes.of(doc); }
  }

  function show() {
    const doc = EdukorsDocuments.active();
    if (!canKeep(doc)) return;
    shownDoc = doc;
    text.value = EdukorsNotes.of(doc);
    panel.show();
    render();
    text.focus();
  }
  function hide({ focus = false } = {}) {
    if (!panel.open) return;
    panel.close();
    shownDoc = null;
    button.setAttribute('aria-pressed', 'false');
    if (focus) button.focus({ preventScroll: true });
  }

  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => (panel.open ? hide() : show()));
  close.addEventListener('click', () => hide({ focus: true }));
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); hide({ focus: true }); }
  });
  // Typing changes the document's notes: its tab shows unsaved changes and a draft is kept (files.js).
  text.addEventListener('input', () => {
    if (!shownDoc || !EdukorsDocuments.list().includes(shownDoc)) return;
    EdukorsNotes.edit(shownDoc, text.value);
    document.dispatchEvent(new CustomEvent('edukors:document-modified', { detail: { id: shownDoc.id } }));
  });

  document.addEventListener('edukors:documents-changed', event => { if (!event.detail?.open) hide(); render(); });
  document.addEventListener('edukors:preferences-changed', render);
  document.addEventListener('edukors:document-saved', render);
  render();
})();
