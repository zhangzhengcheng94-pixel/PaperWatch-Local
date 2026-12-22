// Public author entry points. A click opens the selected site, never a URL from a paper.
// Field aliases are heuristics and not a contract with a publisher.
const rex = {
  rows: '[data-testid="submission-row"],[data-test="submission-card"],.submission-summary,.submission-row,.manuscript-summary',
  ids: '[data-test="submission-id"],[data-testid="reference-id"],[data-test="manuscript-id"],.submission-reference',
  states:
    '[data-test="submission-status"],[data-testid="submission-stage"],[data-test="manuscript-status"],.workflow-stage',
  idLabels: ["Submission ref", "Reference ID", "Tracking ID"],
  statusLabels: ["Submission progress", "Current step", "Peer review progress"],
};
export const portals = [
  {
    key: "em",
    publisher: "Elsevier",
    name: "Editorial Manager",
    entry:
      "https://www.elsevier.com/researcher/author/login-to-editorial-manager",
    hosts: ["editorialmanager.com", "elsevier.com"],
    tips: [
      "进入本刊的作者中心，打开处理中稿件列表。若页面依赖临时会话，请使用当前页读取。",
      "Open the journal's author page and choose Submissions Being Processed. Use a current-page check for session-only views.",
    ],
    rules: {
      rows: ".submissionRow,.manuscriptRow,[data-role='submission']",
      ids: ".manuscriptNumber,.msNumber",
      states: ".currentStatus,.submissionStatus",
      idLabels: ["Manuscript Num.", "Manuscript #", "Ms #", "MS Number"],
      statusLabels: ["Current submission status", "Current disposition"],
    },
  },
  {
    key: "springer",
    publisher: "Springer Nature",
    name: "Springer Nature",
    entry: "https://link.springernature.com/home/",
    hosts: ["springernature.com", "springer.com", "nature.com"],
    tips: [
      "在 Your research 的 Submitted 中打开稿件。优先选择同时列有编号和当前状态的详情页。",
      "In Your research, open Submitted and choose a detail page showing the submission ID and current status.",
    ],
    rules: {
      rows: '[data-test="submission"],[data-test="submission-details"],[data-test="submitted-article"],.submission-overview,.research-card',
      ids: '[data-test="submission-id"],[data-test="manuscript-id"],.submission-reference',
      states:
        '[data-test="submission-status"],[data-test="current-status"],[data-test="submission-progress"],.submission-stage',
      idLabels: ["Submission reference ID", "Your submission ID"],
      statusLabels: [
        "Submission progress",
        "Current step",
        "Current submission stage",
        "Progress",
      ],
    },
  },
  {
    key: "wiley",
    publisher: "Wiley",
    name: "Wiley",
    entry: "https://authors.wiley.com/",
    hosts: ["wiley.com", "researchexchange.com", "atyponrex.com"],
    tips: [
      "在 Wiley Authors 或 Research Exchange 里选择已提交稿件。只选有稿号的记录。",
      "Open submitted articles in Wiley Authors or Research Exchange. Choose a view with a manuscript ID.",
    ],
    rules: {
      ...rex,
      rows: rex.rows + ',.article-card,[data-testid="article-row"]',
      ids: rex.ids + ",.article-id",
      states: rex.states + ",.article-status",
      idLabels: [...rex.idLabels, "Article reference"],
    },
  },
  {
    key: "ieee",
    publisher: "IEEE",
    name: "IEEE",
    entry: "https://ieee.submission.researchexchange.com/",
    hosts: [
      "ieee.org",
      "ieee.atyponrex.com",
      "ieee.submission.researchexchange.com",
    ],
    tips: [
      "使用本刊的 IEEE Author Portal 或 ScholarOne 作者列表。区分初投稿号和修回稿号。",
      "Use the journal's IEEE Author Portal or ScholarOne author list. Keep any revision suffix in the ID.",
    ],
    rules: {
      ...rex,
      rows: rex.rows + ",.paper-row,.paper-card",
      ids: rex.ids + ",.paper-id",
      states: rex.states + ",.paper-status",
      idLabels: [
        ...rex.idLabels,
        "Paper no",
        "Paper identifier",
        "Paper tracking number",
        "Paper ref",
      ],
      statusLabels: [...rex.statusLabels, "Paper progress", "Review state"],
    },
  },
  {
    key: "acs",
    publisher: "ACS",
    name: "ACS",
    entry: "https://publish.acs.org/",
    hosts: ["acs.org", "acs.manuscriptcentral.com"],
    tips: [
      "在 ACS Publishing Center 打开已提交列表或稿件详情。不要使用邀请或审批链接。",
      "Open submitted manuscripts or details in ACS Publishing Center. Avoid invitation and approval links.",
    ],
    rules: {
      rows: '.manuscript-overview,.article-summary,[data-testid="manuscript-list-item"],[data-testid="publication-card"]',
      ids: '.manuscript-reference,[data-testid="manuscript-reference"],.ms-id',
      states:
        '.manuscript-stage,[data-testid="current-status"],[data-testid="peer-review-status"]',
      idLabels: [
        "Manuscript identifier",
        "Manuscript ref",
        "Journal reference",
      ],
      statusLabels: [
        "Current step",
        "Manuscript progress",
        "Peer review state",
      ],
    },
  },
  {
    key: "mdpi",
    publisher: "MDPI",
    name: "MDPI · SuSy",
    entry: "https://susy.mdpi.com/",
    hosts: ["mdpi.com"],
    tips: [
      "在 SuSy 作者区打开已投列表。Pending review 表示预检。",
      "Open submitted manuscripts in the SuSy author area. Pending review refers to pre-check.",
    ],
    rules: {
      rows: ".manuscript,.submission,[data-role='manuscript-row']",
      ids: ".manuscript_id,.ms_id",
      states: ".manuscript_status,.ms_status,.status-label",
      idLabels: ["Manuscript code", "Manuscript ID No."],
      statusLabels: [
        "Process status",
        "Review progress",
        "Manuscript processing status",
      ],
    },
  },
  {
    key: "scholarone",
    name: "ScholarOne",
    hosts: ["scholarone.com", "manuscriptcentral.com"],
    tips: [
      "打开本刊 Author Center 的已提交稿件列表。",
      "Open the journal's submitted manuscripts in Author Center.",
    ],
    rules: {
      rows: ".manuscriptRow",
      ids: ".msid,.manuscriptId",
      states: ".manuscriptStatus,.statusText",
      idLabels: ["ID", "Manuscript No", "MS ID"],
      statusLabels: ["Manuscript state", "Reviewer status", "Current step"],
    },
  },
];
// A platform name alone can disambiguate a status without retaining a one-use URL.
export function contextURL(p) {
  return (
    p.url ||
    (p.portalKey ? portals.find((x) => x.key === p.portalKey)?.entry : "") ||
    ""
  );
}
export function portalFor(url) {
  let host;
  try {
    const p = new URL(url);
    if (p.protocol !== "https:") return null;
    host = p.hostname.toLowerCase();
  } catch {
    return null;
  }
  let best = null,
    len = 0;
  for (const platform of portals)
    for (const domain of platform.hosts) {
      if (
        domain.length > len &&
        (host === domain || host.endsWith("." + domain))
      ) {
        best = platform;
        len = domain.length;
      }
    }
  if (!best) return null;
  if (
    best.key === "wiley" &&
    !host.endsWith(".wiley.com") &&
    host !== "wiley.com"
  )
    return { ...best, name: "Research Exchange" };
  if (
    best.key === "em" &&
    (host === "elsevier.com" || host.endsWith(".elsevier.com"))
  )
    return { ...best, name: "Elsevier" };
  return best;
}
