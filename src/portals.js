import { profiles, byPath } from "./profiles.js";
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
    publisher: "ScholarOne · Author help",
    entry:
      "https://clarivate.com/academia-government/training-support/scholarone-manuscripts/authors/",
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
  {
    key: "track",
    name: "Elsevier · Track your submission",
    hosts: ["track.authorhub.elsevier.com"],
    tips: [
      "只在当前页面核对进度，请勿保存邮件中的私密链接。",
      "Read this page in its original tab. Do not save the link from the email.",
    ],
    rules: {
      single: true,
      rows: ".submission-details,.tracking-details",
      idLabels: ["Manuscript reference number", "Manuscript reference no."],
      statusLabels: [
        "Peer review status",
        "Latest manuscript status",
        "Current manuscript status",
      ],
    },
  },
  {
    key: "frontiers",
    name: "Frontiers",
    publisher: "Frontiers",
    hosts: ["frontiersin.org"],
    entry: "https://www.frontiersin.org/my-frontiers",
    tips: [
      "在 My Frontiers 打开投稿或评审论坛，核对稿号和当前阶段。",
      "Open the submission or review forum in My Frontiers. Look for the ID and current stage.",
    ],
    rules: {
      rows: ".review-forum,.article-row",
      ids: ".article-reference",
      states: ".review-phase",
      idLabels: ["Article identifier", "Article reference"],
      statusLabels: ["Review phase", "Review process stage"],
    },
  },
  {
    key: "tandf",
    name: "Taylor & Francis",
    publisher: "Taylor & Francis",
    hosts: ["rp.tandfonline.com"],
    entry: "https://rp.tandfonline.com/",
    tips: [
      "选择 Author Dashboard 里的已投稿件，排除未完成的草稿。",
      "Choose a submitted paper in Author Dashboard, excluding drafts.",
    ],
    rules: {
      rows: ".submission-list-item",
      ids: ".submission-code",
      states: ".submission-state",
      idLabels: ["Submission reference no.", "Submission identifier"],
      statusLabels: ["Submission state", "Current submission stage"],
    },
  },
  {
    key: "peerj",
    name: "PeerJ",
    publisher: "PeerJ",
    hosts: ["peerj.com"],
    entry: "https://peerj.com/",
    tips: [
      "进入个人投稿列表，选择含编号和状态的记录。",
      "Use a submission listing with both an ID and a status.",
    ],
    rules: {
      rows: ".submission-tile",
      ids: ".article-number",
      states: ".status-text",
      idLabels: ["Article #", "Submission ref"],
      statusLabels: ["Article state"],
    },
  },
  {
    key: "science",
    name: "Science",
    publisher: "Science",
    hosts: ["cts.sciencemag.org"],
    entry: "https://cts.sciencemag.org/",
    tips: [
      "在本刊的作者中心查看已投稿件，登录后手动打开列表。",
      "Open submitted manuscripts in the journal’s author area after signing in.",
    ],
    rules: {
      rows: ".submission-entry",
      idLabels: ["MS #", "Manuscript identifier"],
      statusLabels: ["Current disposition", "Manuscript state"],
    },
  },
  {
    key: "aps",
    name: "APS · Physical Review",
    publisher: "APS",
    hosts: ["authors.aps.org"],
    entry: "https://authors.aps.org/Submissions/status",
    tips: [
      "在 APS 自行查询后点击扩展图标。含姓名或参数的网址请留空。",
      "Run the lookup on APS and click the toolbar icon. Leave links with names or parameters blank.",
    ],
    rules: {
      single: true,
      rows: ".manuscript-info",
      idLabels: ["Accession code"],
      statusLabels: ["Current disposition"],
    },
  },
  {
    key: "iop",
    name: "IOP Publishing",
    publisher: "IOP Publishing",
    hosts: ["iopscience.iop.org", "ioppublishing.org"],
    entry:
      "https://publishingsupport.iopscience.iop.org/questions/how-to-track-my-article/",
    tips: [
      "在 Track my article 自行查询，选择明确显示稿号与状态的结果。",
      "Use Track my article and choose a result with an explicit ID and status.",
    ],
    rules: {
      single: true,
      rows: ".article-tracking",
      idLabels: ["Manuscript ref", "Article reference"],
      statusLabels: ["Publication stage", "Article progress"],
    },
  },
  {
    key: "cmt",
    name: "Microsoft CMT",
    publisher: "Microsoft CMT",
    hosts: ["cmt3.research.microsoft.com"],
    entry: "https://cmt3.research.microsoft.com/",
    tips: [
      "在会议的 Author Console 查看 Paper ID 和 Status。未显示决定时不要推断结果。",
      "Find Paper ID and Status in the conference’s Author Console. An absent decision is inconclusive.",
    ],
    rules: {
      rows: ".paper-list-item",
      idLabels: ["Paper ID", "Paper #"],
      statusLabels: ["Paper decision", "Decision"],
    },
  },
  {
    key: "easychair",
    name: "EasyChair",
    publisher: "EasyChair",
    hosts: ["easychair.org"],
    entry: "https://easychair.org/",
    tips: [
      "进入会议的作者视图，使用投稿编号和决定列。",
      "Open the conference in the author role. Check the submission number and decision column.",
    ],
    rules: {
      rows: ".submission-view",
      idLabels: ["Submission #", "Submission no."],
      statusLabels: ["Decision", "Decision status"],
    },
  },
  {
    key: "openreview",
    name: "OpenReview",
    publisher: "OpenReview",
    hosts: ["openreview.net"],
    entry: "https://openreview.net/",
    tips: [
      "先选具体会议的 Author Console。只有明确显示的投稿编号和状态才会记录。",
      "Open the venue’s Author Console. Only explicit submission numbers and statuses are recorded.",
    ],
    rules: {
      rows: ".note-row",
      ids: ".note-number",
      states: ".note-status",
      idLabels: ["Note number", "Paper #"],
      statusLabels: ["Decision", "Venue status"],
    },
  },
  {
    key: "scicloud",
    name: "SciCloud",
    publisher: "SciCloud · 科学出版社",
    hosts: ["scicloudcenter.com"],
    entry: "https://www.scicloudcenter.com/",
    tips: [
      "进入具体期刊的作者工作区，在已投稿件里核对稿号。",
      "Open your journal’s author area. Check the ID in submitted manuscripts.",
    ],
    rules: {
      rows: ".paper-list-row",
      idLabels: ["稿件流水号", "投稿号", "稿件序号"],
      statusLabels: ["当前审理阶段", "稿件流程", "稿件处理阶段"],
    },
  },
  {
    key: "cnki",
    name: "CNKI · 腾云",
    hosts: ["cbpt.cnki.net"],
    tips: [
      "在本刊作者工作中心打开已投稿件列表，遇到验证码请自行操作。",
      "Open the journal’s author workspace and find the submitted list. Complete verification yourself.",
    ],
    rules: {
      rows: ".manuscript-list-item",
      idLabels: ["投稿号", "文章号", "稿件流水号"],
      statusLabels: ["审稿进程", "当前环节", "处理进度", "当前处理状态"],
    },
  },
  {
    key: "journalx",
    name: "JournalX",
    hosts: ["manuscriptcloud.com"],
    tips: [
      "打开本刊工作桌面的稿件列表，临时文件夹页请留空网址。",
      "Open the journal’s manuscript folder. Omit temporary folder URLs.",
    ],
    rules: {
      rows: ".paper-info",
      idLabels: ["投稿号", "稿件代码"],
      statusLabels: ["所处阶段", "当前处理环节", "稿件处理情况"],
    },
  },
  {
    key: "aip",
    name: "Peer X-Press",
    hosts: ["peerx-press.org"],
    tips: [
      "打开本刊作者区的在投稿件。",
      "Open live manuscripts in the journal’s author area.",
    ],
    rules: {
      rows: ".manuscript-info",
      idLabels: ["Manuscript #", "MS #"],
      statusLabels: ["Current disposition", "Manuscript state"],
    },
  },
  {
    key: "ejp",
    name: "eJournalPress",
    hosts: ["msubmit.net", "pnascentral.org"],
    tips: [
      "从本刊作者主页打开能显示稿号和处理阶段的页面。",
      "Open the status detail page that shows the full ID and status.",
    ],
    rules: {
      rows: ".manuscript-data",
      idLabels: ["MS #", "Manuscript #"],
      statusLabels: ["Current manuscript stage", "Manuscript disposition"],
    },
  },
  ...profiles,
];
// A platform name alone can disambiguate a status without retaining a one-use URL.
export function contextURL(p) {
  if (p.url) return p.url;
  const site = p.portalKey && portals.find((x) => x.key === p.portalKey);
  if (!site) return "";
  // Path-only systems have no canonical host. This label is for local
  // status interpretation only and is never used to navigate.
  if (!site.hosts.length)
    return site.key === "ojs"
      ? "https://example.invalid/authorDashboard/submission/"
      : "https://example.invalid/Journalx_example/";
  return "https://" + site.hosts[0] + "/";
}
export function portalFor(url) {
  let host, path;
  try {
    const p = new URL(url);
    if (p.protocol !== "https:") return null;
    path = p.pathname;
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
  if (!best) {
    const key = byPath(path);
    return key ? portals.find((p) => p.key === key) : null;
  }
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
