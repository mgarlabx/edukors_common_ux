// Shared table size picker (Insert table): a grid under the button where the person picks rows × columns.
// EdukorsTables.pick({ x, y, t, onPick, restoreFocus, max, rows, cols }) opens it at a point, kept inside the window;
// onPick(rows, cols). Mouse: hover and click. Keyboard: arrows change the size, Enter inserts, Escape or Tab closes.
// Buttons never take the focus on pointer down from an editing surface outside the page (the grid takes it to be
// driven by the keyboard and gives it back to restoreFocus when closed without a choice).
globalThis.EdukorsTables = (() => {
  let current = null;
  function close(restore = true) {
    if (!current) return;
    const { panel, previous, cleanup } = current;
    current = null; cleanup(); panel.remove();
    if (restore && previous?.isConnected) previous.focus({ preventScroll: true });
  }

  function pick({ x, y, t, onPick, restoreFocus, max = 8, rows = 3, cols = 3 }) {
    close(false);
    const size = (r, c) => t('tableSize').replace('{rows}', r).replace('{cols}', c);
    const panel = document.createElement('div');
    panel.className = 'table-picker';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', t('insertTable'));
    const grid = document.createElement('div');
    grid.className = 'table-picker-grid';
    grid.style.gridTemplateColumns = `repeat(${max}, auto)`;
    const label = document.createElement('p');
    label.className = 'table-picker-size';
    label.setAttribute('aria-live', 'polite');
    let chosen = { rows: Math.min(max, rows), cols: Math.min(max, cols) };
    const cells = [];
    for (let r = 1; r <= max; r++) for (let c = 1; c <= max; c++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.tabIndex = -1;
      cell.dataset.rows = r; cell.dataset.cols = c;
      cell.setAttribute('aria-label', size(r, c));
      cell.addEventListener('mousedown', event => event.preventDefault());
      cell.addEventListener('mouseenter', () => show({ rows: r, cols: c }));
      cell.addEventListener('click', () => { show({ rows: r, cols: c }); choose(); });
      cells.push(cell);
    }
    grid.append(...cells);
    panel.append(grid, label);
    function show(next, focus = true) {
      chosen = next;
      for (const cell of cells) cell.classList.toggle('is-on', cell.dataset.rows <= chosen.rows && cell.dataset.cols <= chosen.cols);
      label.textContent = size(chosen.rows, chosen.cols);
      if (focus) cells[(chosen.rows - 1) * max + chosen.cols - 1].focus({ preventScroll: true });
    }
    function choose() { const { rows: r, cols: c } = chosen; close(false); onPick(r, c); }
    panel.addEventListener('keydown', event => {
      const step = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[event.key];
      if (step) { event.preventDefault(); event.stopPropagation(); show({ rows: Math.min(max, Math.max(1, chosen.rows + step[0])), cols: Math.min(max, Math.max(1, chosen.cols + step[1])) }); }
      else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); choose(); }
      else if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); close(true); }
    });
    document.body.append(panel);
    const { offsetWidth: width, offsetHeight: height } = panel;
    panel.style.left = `${Math.max(4, Math.min(x, innerWidth - width - 4))}px`;
    panel.style.top = `${Math.max(4, Math.min(y, innerHeight - height - 4))}px`;
    const onPointer = event => { if (!panel.contains(event.target)) close(false); };
    const onAway = () => close(false);
    document.addEventListener('pointerdown', onPointer, true);
    addEventListener('blur', onAway);
    addEventListener('resize', onAway);
    current = {
      panel, previous: restoreFocus || document.activeElement,
      cleanup: () => { document.removeEventListener('pointerdown', onPointer, true); removeEventListener('blur', onAway); removeEventListener('resize', onAway); }
    };
    show(chosen);
  }

  return Object.freeze({ pick, close });
})();
