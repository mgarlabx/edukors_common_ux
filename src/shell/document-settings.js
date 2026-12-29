// Settings → This document: what is kept about the active document, inside its file. Common puts the AI assistant's
// memory here (src/memory/memory.js), which the person reads, edits, or clears; an app may add its own fields after it,
// in #document-panel, and name the section after its documents (EdukorsAppConfig.documentSettings: { label: { en, … },
// icon }, for example "This course").
(() => {
  const section = document.getElementById('document-panel');
  if (!section) return; // the app has no assistant memory (EdukorsAppConfig.assistantMemory, boot.js)
  const config = globalThis.EdukorsAppConfig?.documentSettings || {};
  const language = () => document.documentElement.lang;
  const t = key => (EdukorsLanguages[language()] || EdukorsLanguages.en).messages[key] || EdukorsLanguages.en.messages[key];

  const field = document.createElement('div');
  field.className = 'document-memory';
  field.innerHTML = `
    <h3 id="document-settings-title"></h3>
    <p class="ai-muted" id="document-settings-none"></p>
    <div class="ai-field" id="document-memory-field">
      <label class="ai-label" for="document-memory"></label>
      <textarea class="ai-textarea" id="document-memory" rows="10" maxlength="${EdukorsMemory.MAX_CHARS}" aria-describedby="document-memory-hint"></textarea>
      <small class="ai-muted" id="document-memory-hint"></small>
    </div>`;
  section.prepend(field);
  const text = field.querySelector('#document-memory');

  function render() {
    const doc = EdukorsDocuments.active();
    const label = config.label?.[language()] || (config.label ? config.label.en : '') || t('thisDocument');
    document.getElementById('document-nav-label').textContent = label;
    document.getElementById('document-settings-title').textContent = label;
    const none = document.getElementById('document-settings-none');
    none.textContent = t('thisDocumentNone');
    none.hidden = !!doc;
    document.getElementById('document-memory-field').hidden = !doc;
    field.querySelector('label').textContent = t('aiMemory');
    text.placeholder = t('aiMemoryPlaceholder');
    const keeps = EdukorsMemory.canKeep(doc);
    text.disabled = !keeps;
    document.getElementById('document-memory-hint').textContent = doc && !keeps ? t('aiMemoryUnavailable') : t('aiMemoryHint');
    // Only when it differs, so typing keeps its place.
    const memory = EdukorsMemory.of(doc);
    if (text.value !== memory) text.value = memory;
  }

  text.addEventListener('input', () => {
    const doc = EdukorsDocuments.active();
    if (!EdukorsMemory.canKeep(doc)) return;
    EdukorsMemory.edit(doc, text.value);
    document.dispatchEvent(new CustomEvent('edukors:document-modified', { detail: { id: doc.id } }));
  });
  for (const type of ['edukors:documents-changed', 'edukors:preferences-changed', 'edukors:document-saved', 'edukors:memory-changed']) document.addEventListener(type, render);
  render();
})();
