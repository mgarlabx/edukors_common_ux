// List markers (bullets and numbers) take the look of their item's text: color, font, size, weight and style.
// A marker is drawn with the <li>'s own style, so text formatted inside the item (a span with a color, <b>…) would
// leave it plain. `EdukorsListMarkers.sync(root)` copies the look of each item's first characters into custom
// properties on the <li> (only where it differs from the <li>'s own), and `EdukorsListMarkers.css` is the rule that
// applies them to ::marker; an unset property leaves the marker as the browser draws it. Apps add the CSS to the
// document that shows the lists (and to what they export) and call sync after each edit of a list, before saving
// its HTML. `sync` uses nothing outside itself, so an app may also inject its source (sync.toString()) into a frame.
(() => {
  function sync(root) {
    const props = ['color', 'font-family', 'font-size', 'font-weight', 'font-style'];
    const items = root.matches && root.matches('li') ? [root, ...root.querySelectorAll('li')] : [...root.querySelectorAll('li')];
    for (const li of items) {
      const doc = li.ownerDocument, view = doc.defaultView, walk = doc.createTreeWalker(li, 4);
      let text = null;
      for (let node = walk.nextNode(); node; node = walk.nextNode()) if (node.textContent.trim() && node.parentElement.closest('li') === li) { text = node.parentElement; break; }
      const own = view.getComputedStyle(li), first = text && text !== li ? view.getComputedStyle(text) : null;
      for (const prop of props) {
        const name = `--edukors-marker-${prop}`, value = first ? first.getPropertyValue(prop) : '';
        if (value && value !== own.getPropertyValue(prop)) li.style.setProperty(name, value); else li.style.removeProperty(name);
      }
      if (!li.getAttribute('style')) li.removeAttribute('style');
    }
  }
  const css = 'li::marker{color:var(--edukors-marker-color);font-family:var(--edukors-marker-font-family);font-size:var(--edukors-marker-font-size);font-weight:var(--edukors-marker-font-weight);font-style:var(--edukors-marker-font-style)}';
  globalThis.EdukorsListMarkers = Object.freeze({ sync, css });
})();
