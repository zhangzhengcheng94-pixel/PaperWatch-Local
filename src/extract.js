// Serialized by chrome.scripting. Do not access credentials, form values, HTML or page storage.
export function readPage(columns = [], rules = {}) {
  const entry = window.navigation?.currentEntry?.id;
  if (
    rules.bound &&
    (entry !== rules.bound ||
      window !== top ||
      location.origin !== rules.origin)
  )
    return { rows: [], problem: "liveEnded" };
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
  if (window !== top && !visible(window.frameElement))
    return { rows: [], problem: "layout" };
  const text = (e) => (visible(e) ? clean(e.innerText) : "");
  const exact = (name) => ({
    test: (s) => s.toLowerCase() === name.toLowerCase(),
  });
  const originalID = columns.length
    ? exact(columns[0])
    : /^(?:(?:manuscript|submission|article|paper|tracking|reference|ms\.?|document|journal manuscript|manuscript reference|submission reference)\s*(?:number|num|no\.?|id|ref\.?|#|code)|稿件编号|稿号|文章编号|稿件号|投稿编号|论文编号|稿件ID|稿件号码|登记号|稿件编码|论文号|编号|manuscript reference|submission reference|reference no\.?)$/i;
  const originalStatus = columns.length
    ? exact(columns[1])
    : /^(?:(?:(?:current|peer review|review|editorial|manuscript|article|paper|submission|processing|author|latest)\s+){0,3}(?:status|stage)|状态|当前状态|稿件状态|处理状态|流程状态|审稿状态|进度|稿件进度|投稿状态|当前进度|稿件当前状态|稿件处理状态|审理状态|出版状态|稿件处理进度|稿件进展|workflow status|status of submission)$/i;
  const extend = (base, terms = []) => ({
    test: (s) =>
      base.test(s) ||
      (!columns.length &&
        terms.some((t) => t.toLowerCase() === s.toLowerCase())),
  });
  const idLabel = extend(originalID, rules.idLabels);
  const statusLabel = extend(originalStatus, rules.statusLabels);
  const label = (s) =>
    clean(s)
      .replace(/[:*▲▼↑↓↕]+$/, "")
      .trim();
  const rows = [];
  let overflow = false;
  // Exact column headings only. A bare "Accepted" can mean a manuscript decision.
  const counters = [
    /^(?:review invitations? sent|reviewers? invited|invitations? sent|已邀请审稿人(?:数)?|邀请审稿人数|已发邀请数)$/i,
    /^(?:review invitations? accepted|reviewers? (?:agreed|accepted)|invitations? accepted|已接受邀请(?:人数)?|同意审稿人数|接受邀请人数)$/i,
    /^(?:reviews? completed|completed reviews?|review reports? received|已完成审稿(?:人数)?|已收审稿意见数|已返回报告数)$/i,
  ];
  function add(id, status, progress) {
    id = clean(id).replace(
      /^(?:(?:manuscript|article|submission|paper) (?:id|number)|稿件编号|稿号)\s*:\s*/i,
      "",
    );
    if (rules.hashID && /^#\s*\d+$/.test(id)) id = id.replace(/^#\s*/, "");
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
    const counts =
      progress?.length === 3 &&
      progress.every((s) => /^(?:0|[1-9]\d{0,2}\+?)$/.test(s))
        ? progress
        : null;
    const earlier = rows.find((r) => r.id === id && r.status === status);
    if (earlier) {
      if (counts && earlier.counts?.join() !== counts.join())
        earlier.counts = [];
      return;
    }
    if (rows.length >= 200) overflow = true;
    else rows.push({ id, status, ...(counts ? { counts } : {}) });
  }
  const q = (e, s) => Array.from(e.querySelectorAll(s));
  const blocked = (root) => {
    if (
      q(
        root,
        'input[type="password"],iframe[src*="captcha"],[id*="captcha"],[name="captcha"]',
      ).some(visible) ||
      /sign in|log in|login|登录|验证码|access denied|just a moment|verify you are human/i.test(
        document.title,
      )
    )
      return { problem: "login", rows: [] };
    if (
      q(
        root,
        '[aria-busy="true"],.loading-overlay,[role="progressbar"][aria-label="Loading"]',
      ).some(visible)
    )
      return { problem: "loading", rows: [] };
  };
  const blocker = blocked(document);
  if (blocker) return blocker;
  function fields() {
    const ids = new Set(),
      states = new Set(),
      totals = counters.map(() => new Set());
    return {
      put(k, value) {
        const v = clean(value);
        if (v && idLabel.test(label(k))) ids.add(v);
        if (v && statusLabel.test(label(k))) states.add(v);
        counters.forEach((pattern, i) => {
          if (pattern.test(label(k))) totals[i].add(v);
        });
      },
      emit() {
        if (ids.size === 1 && states.size === 1)
          add(
            [...ids][0],
            [...states][0],
            totals.map((set) => (set.size === 1 ? [...set][0] : "")),
          );
      },
    };
  }
  // Open shadow roots are isolated scopes. Never combine an ID from one component
  // with a status in another. No traversal of closed or cross-origin roots.
  const scopes = [document];
  if (rules.rows) {
    let examined = 0;
    for (const root of scopes) {
      if (root !== document) {
        const blocker = blocked(root);
        if (blocker) return blocker;
      }
      const iter = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
      let node;
      while ((node = iter.nextNode())) {
        if (++examined > 25000 || scopes.length > 60) {
          overflow = true;
          break;
        }
        if (node.shadowRoot && visible(node)) scopes.push(node.shadowRoot);
      }
      if (overflow) break;
    }
  }
  const all = (selector) => scopes.flatMap((scope) => q(scope, selector));
  const tableSelector = 'table,[role="table"],[role="grid"]';
  const tables = all(tableSelector);
  if (tables.length > 100) overflow = true;
  for (const table of tables.slice(0, 100)) {
    let cols = null;
    const vertical = fields();
    const lines = q(table, 'tr,[role="row"]').filter(
      (r) => r.closest(tableSelector) === table && visible(r),
    );
    if (lines.length > 600) overflow = true;
    for (const r of lines.slice(0, 600)) {
      const cells = q(
        r,
        'th,td,[role="cell"],[role="gridcell"],[role="columnheader"]',
      ).filter((c) => c.closest('tr,[role="row"]') === r);
      const v = cells.map((c) => label(text(c)));
      if (cells.some((c) => c.colSpan > 1 || c.rowSpan > 1)) {
        if (cells.some((c) => c.matches('th,[role="columnheader"]')))
          cols = null;
        continue;
      }
      const i = v.findIndex((s) => idLabel.test(s)),
        j = v.findIndex((s) => statusLabel.test(s));
      if (i >= 0 && j >= 0) {
        cols =
          v.filter((s) => idLabel.test(s)).length === 1 &&
          v.filter((s) => statusLabel.test(s)).length === 1
            ? {
                i,
                j,
                count: v.length,
                progress: columns.length
                  ? []
                  : counters.map((pattern) =>
                      v.filter((h) => pattern.test(h)).length === 1
                        ? v.findIndex((h) => pattern.test(h))
                        : -1,
                    ),
              }
            : null;
        continue;
      }
      if (v.length === 2 && (i === 0 || j === 0)) vertical.put(v[0], v[1]);
      if (
        cols &&
        v.length === cols.count &&
        !cells.some((c) => c.colSpan > 1 || c.rowSpan > 1)
      )
        add(
          v[cols.i],
          v[cols.j],
          cols.progress.map((index) => text(cells[index])),
        );
    }
    if (!cols) vertical.emit();
  }
  if (overflow) return { rows: [], problem: "overflow" };
  if (columns.length) return { rows, problem: rows.length ? "" : "layout" };
  const defaultBoxes =
    'article,dl,[data-manuscript-id],[data-submission-id],.manuscript-card,.submission-card,[role="listitem"],.card,tr,li,[data-testid="manuscript-card"],[data-testid="submission-card"],.manuscript-item,.submission-item,[data-testid="submission-details"],.manuscript-details,.submission-details';
  const boxSelector = defaultBoxes + (rules.rows ? "," + rules.rows : "");
  const boxes = all(boxSelector);
  if (boxes.length > 750) return { rows: [], problem: "overflow" };
  for (const box of boxes) {
    if (!visible(box)) continue;
    if (
      box.matches("li") &&
      !box.querySelector(
        "[data-label],.status,.manuscript-id,.submission-id,.manuscript-status,.submission-status",
      ) &&
      !/稿号|编号|manuscript|submission|article id/i.test(text(box))
    )
      continue;
    const pair = fields();
    pair.put(
      "Manuscript ID",
      box.dataset.manuscriptId || box.dataset.submissionId,
    );
    const children = (s) =>
      q(box, s).filter((e) => e.closest(boxSelector) === box && visible(e));
    if (rules.ids)
      for (const el of children(rules.ids)) pair.put("Manuscript ID", text(el));
    if (rules.states)
      for (const el of children(rules.states)) pair.put("Status", text(el));
    for (const el of children(
      '.manuscript-id,.submission-id,.manuscript-number,[data-testid="manuscript-id"],[data-testid="submission-id"],[data-testid="manuscript-number"]',
    ))
      pair.put("Manuscript ID", text(el));
    for (const el of children(
      '.manuscript-status,.submission-status,[data-testid="status"],[data-testid="manuscript-status"],[data-testid="submission-status"],.current-status,.status',
    ))
      pair.put("Status", text(el));
    for (const f of children("dt,[data-label],[data-title],[aria-label]")) {
      const k =
        f.dataset.label || f.dataset.title || f.getAttribute("aria-label");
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
  // Some single-paper detail views put an explicit label and value on
  // separate lines rather than in a table. Restrict this fallback to opted-in
  // hosts and one main area. Never invent an ID from a URL, title or byline.
  if (rules.single && !rows.length && !overflow) {
    const mains = q(document, 'main,[role="main"]').filter(visible);
    if (mains.length <= 1) {
      const area = mains[0] || document.body;
      const lines = area.innerText.split(/\r?\n/).map(clean).filter(Boolean);
      if (lines.length > 400) return { rows: [], problem: "overflow" };
      const pair = fields();
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const j = line.indexOf(":");
        const name = label(j < 0 ? line : line.slice(0, j));
        if (
          !idLabel.test(name) &&
          !statusLabel.test(name) &&
          !counters.some((re) => re.test(name))
        )
          continue;
        const value = (j < 0 ? "" : line.slice(j + 1).trim()) || lines[i + 1];
        if (value && value.length <= 110) pair.put(name, value);
      }
      pair.emit();
    }
  }
  if (overflow) return { rows: [], problem: "overflow" };
  return {
    rows,
    problem: rows.length ? "" : "layout",
    ...(rules.capture && entry && window === top ? { entry } : {}),
  };
}
