// Serialized by chrome.scripting. Do not access credentials, form values, HTML or page storage.
export function readPage(columns = []) {
  // Ignore unrelated embedded sites even if they also have a permission.
  if (window !== top) {
    try {
      if (location.origin !== top.location.origin)
        return { rows: [], problem: "layout" };
    } catch {
      return { rows: [], problem: "layout" };
    }
  }
  const clean = (s) =>
    String(s || "")
      .normalize("NFKC")
      .replace(/\s+/g, " ")
      .trim();
  const visible = (e) =>
    !!e &&
    !!e.getClientRects().length &&
    getComputedStyle(e).visibility === "visible" &&
    !e.closest('[aria-hidden="true"],[hidden]');
  const text = (e) => (visible(e) ? clean(e.innerText) : "");
  const exact = (name) => ({
    test: (s) => s.toLowerCase() === name.toLowerCase(),
  });
  const idLabel = columns.length
    ? exact(columns[0])
    : /^(?:(?:manuscript|submission|article|paper|tracking|reference|ms\.?|document|journal manuscript)\s*(?:number|num|no\.?|id|ref\.?|#|code)|稿件编号|稿号|文章编号|稿件号|投稿编号|论文编号|稿件ID|稿件号码|编号)$/i;
  const statusLabel = columns.length
    ? exact(columns[1])
    : /^(?:(?:(?:current|peer review|review|editorial|manuscript|article|paper|submission|processing|author|latest)\s+){0,3}(?:status|stage)|状态|当前状态|稿件状态|处理状态|流程状态|审稿状态|进度|稿件进度|投稿状态|当前进度)$/i;
  const label = (s) =>
    clean(s)
      .replace(/[:*▲▼↑↓↕]+$/, "")
      .trim();
  const rows = [];
  function add(id, status) {
    id = clean(id).replace(
      /^(?:(?:manuscript|article|submission|paper) (?:id|number)|稿件编号|稿号)\s*:\s*/i,
      "",
    );
    status = clean(status).replace(
      /^(?:current status|status|状态|当前状态)\s*:\s*/i,
      "",
    );
    if (
      !/^[\w][\w./:-]{1,79}$/.test(id) ||
      id.includes("://") ||
      idLabel.test(id) ||
      !status ||
      status.length > 110 ||
      /@|https?:|[<>{}]/i.test(status) ||
      statusLabel.test(status)
    )
      return;
    if (
      rows.length < 200 &&
      !rows.some((r) => r.id === id && r.status === status)
    )
      rows.push({ id, status });
  }
  const q = (e, s) => Array.from(e.querySelectorAll(s));
  if (
    q(
      document,
      'input[type="password"],iframe[src*="captcha"],[id*="captcha"],[name="captcha"]',
    ).some(visible) ||
    /sign in|log in|login|登录|验证码|access denied|just a moment|verify you are human/i.test(
      document.title,
    )
  )
    return { problem: "login", rows: [] };
  function fields() {
    const ids = new Set(),
      states = new Set();
    return {
      put(k, value) {
        const v = clean(value);
        if (v && idLabel.test(label(k))) ids.add(v);
        if (v && statusLabel.test(label(k))) states.add(v);
      },
      emit() {
        if (ids.size === 1 && states.size === 1)
          add([...ids][0], [...states][0]);
      },
    };
  }
  const tableSelector = 'table,[role="table"],[role="grid"]';
  for (const table of q(document, tableSelector).slice(0, 100)) {
    let cols = null;
    const vertical = fields();
    const lines = q(table, 'tr,[role="row"]').filter(
      (r) => r.closest(tableSelector) === table && visible(r),
    );
    for (const r of lines.slice(0, 600)) {
      const cells = q(
        r,
        'th,td,[role="cell"],[role="gridcell"],[role="columnheader"]',
      ).filter((c) => c.closest('tr,[role="row"]') === r);
      const v = cells.map((c) => label(text(c)));
      const i = v.findIndex((s) => idLabel.test(s)),
        j = v.findIndex((s) => statusLabel.test(s));
      if (i >= 0 && j >= 0) {
        cols =
          v.filter((s) => idLabel.test(s)).length === 1 &&
          v.filter((s) => statusLabel.test(s)).length === 1
            ? { i, j, count: v.length }
            : null;
        continue;
      }
      if (v.length === 2 && (i === 0 || j === 0)) vertical.put(v[0], v[1]);
      if (
        cols &&
        v.length === cols.count &&
        !cells.some((c) => c.colSpan > 1 || c.rowSpan > 1)
      )
        add(v[cols.i], v[cols.j]);
    }
    if (!cols) vertical.emit();
  }
  if (columns.length) return { rows, problem: rows.length ? "" : "layout" };
  const boxSelector =
    'article,dl,[data-manuscript-id],[data-submission-id],.manuscript-card,.submission-card,[role="listitem"],.card,tr,li,[data-testid="manuscript-card"],[data-testid="submission-card"]';
  for (const box of q(document, boxSelector).slice(0, 750)) {
    if (!visible(box)) continue;
    const pair = fields();
    pair.put(
      "Manuscript ID",
      box.dataset.manuscriptId || box.dataset.submissionId,
    );
    const children = (s) =>
      q(box, s).filter((e) => e.closest(boxSelector) === box && visible(e));
    for (const el of children(
      '.manuscript-id,.submission-id,.manuscript-number,[data-testid="manuscript-id"],[data-testid="submission-id"],[data-testid="manuscript-number"]',
    ))
      pair.put("Manuscript ID", text(el));
    for (const el of children(
      '.manuscript-status,.submission-status,[data-testid="status"],[data-testid="manuscript-status"],[data-testid="submission-status"],.current-status,.status',
    ))
      pair.put("Status", text(el));
    for (const f of children("dt,[data-label],[data-title]")) {
      const k = f.dataset.label || f.dataset.title;
      pair.put(
        k || text(f),
        k
          ? text(f)
          : f.nextElementSibling?.matches("dd")
            ? text(f.nextElementSibling)
            : "",
      );
    }
    // Only explicit field names in the same card count. Never infer status from the title.
    if (!box.matches("tr") && !box.querySelector(boxSelector)) {
      for (const f of children("div,span,p,strong,b,label").slice(0, 70)) {
        const value = text(f);
        const split = value.indexOf(":");
        if (split > 0 && split < 45 && value.length <= 156)
          pair.put(value.slice(0, split), value.slice(split + 1));
        if (
          (idLabel.test(label(value)) || statusLabel.test(label(value))) &&
          f.nextElementSibling
        )
          pair.put(value, text(f.nextElementSibling));
      }
    }
    pair.emit();
  }
  return { rows, problem: rows.length ? "" : "layout" };
}
