# Author portals and test coverage · 投稿系统与验证范围

**PaperWatch Local 1.3.0 · 2026-12-26**

The 22 profiles below recognize **visible** fields. A profile can serve multiple journals, and one publisher may use several systems. 17 links open an official portal or help page. The HTTP column is the first response to an unauthenticated GET from one network. 200 or a redirect does not verify an author dashboard. A 403 or 503 may be temporary or reflect restrictions on automated requests. A dash indicates there is no common link in the chooser. All example statuses below came from local **fictional pages**.

下列 22 组规则针对可见字段，不能当作实测可自动登录的站点数。17 个入口是官网或帮助页。HTTP 列为本次未登录访问的首次响应，200 或重定向均不能证明投稿记录可读。403 或 503 仅表示本次自动访问受限或站点暂不可用。横线表示没有通用入口。测试状态全部来自本机虚构页面，未访问私人账号。系统字段可能变化，识别不到时优先核对原页并手动补录。

| Platform · 站点 | HTTP | Example label · 示例字段 | Fictional check · 模拟结果 |
|---|---|---|---|
| [Elsevier](https://www.elsevier.com/researcher/author/login-to-editorial-manager) | 200 | Manuscript Num. | Required Reviews Completed |
| [Springer Nature](https://link.springernature.com/home/) | 503 | Submission reference ID | Editor selected |
| [Wiley](https://authors.wiley.com/) | 200 | Submission ref | In screening |
| [IEEE](https://ieee.submission.researchexchange.com/) | 200 | Submission ref | Awaiting Reviewer Scores → Minor Revision |
| [ACS](https://publish.acs.org/) | 302 | Manuscript identifier | Awaiting recommendation |
| [MDPI](https://susy.mdpi.com/) | 403 | Manuscript code | Pending review → login prompt |
| [ScholarOne · Author help](https://clarivate.com/academia-government/training-support/scholarone-manuscripts/authors/) | 301 | ID | Awaiting AE Assignment |
| Elsevier · Track your submission | — | Manuscript reference number | Under Review · reports 0 → 1, same tab |
| [Frontiers](https://www.frontiersin.org/my-frontiers) | 302 | Article identifier | Interactive review |
| [Taylor & Francis](https://rp.tandfonline.com/) | 200 | Submission reference no. | With Editor |
| [PeerJ](https://peerj.com/) | 200 | Article # | Under Review · reports 0 → 1 |
| [Science](https://cts.sciencemag.org/) | 403 | MS # | With Editor |
| [APS](https://authors.aps.org/Submissions/status) | 200 | Accession code | Under Review |
| [IOP Publishing](https://publishingsupport.iopscience.iop.org/questions/how-to-track-my-article/) | 403 | Manuscript ref | Under Review |
| [Microsoft CMT](https://cmt3.research.microsoft.com/) | 302 | Paper ID | Accepted |
| [EasyChair](https://easychair.org/) | 200 | Submission # | Rejected |
| [OpenReview](https://openreview.net/) | 200 | Note number | Under Review |
| [SciCloud · 科学出版社](https://www.scicloudcenter.com/) | 200 | 稿件流水号 | 专家外审 |
| CNKI · 腾云 | — | 投稿号 | 初审 |
| JournalX | — | 投稿号 | 待作者修回 |
| Peer X-Press | — | Manuscript # | With Editor |
| eJournalPress | — | MS # | Under Review |

## Reading a submission · 使用边界

- Open the page yourself. For a stable HTTPS list, compare one Check now result with the site before turning on a schedule. For a temporary page, leave the address blank. The extension only reads visible values. It does not fill a lookup form or use private publisher APIs.
- The Elsevier tracking host is excluded from saved URLs. Open the link from your own email, then click the extension. Use original-tab observation only if offered. It cannot refresh a static page. Open the page yourself to obtain new data. Do not paste a tracking link into the notice dialog.
- Review counts must share an unambiguous record and have explicit labels. All three numbers must be present. A bound such as 2+ stays a lower bound. An invitation acceptance is distinct from a publication decision. If the numbers are missing, use Edit to enter them after checking the original page.
- 先自行登录或查询，核对浏览器显示的稿号和状态。稳定且允许自动访问的 HTTPS 列表可按站点授权。临时页面请留空网址。程序不自动填写查询表单，不调用出版商的私有接口。
- 对 Elsevier 邮件进度页，网址不能保存。打开邮件中的页面后点扩展图标。若提供原页跟踪，可读取该页自身的变化。静态页需要本人重新打开。邀请数、同意数、已交报告数必须明确对应同一篇，保留 2+ 等下限。字段不足可核实后手填。
- 参考 [Editorial Manager 作者菜单](https://emhelp.editorialmanager.com/robohelp/Author_Main_Menu.htm)、[Springer Nature 稿件查询](https://support.springernature.com/en/support/solutions/articles/6000228447-find-submission-status-of-your-article-manuscript)、[Frontiers 审稿流程](https://www.frontiersin.org/for-authors/guide-to-platforms/using-peer-review-forum)、[Taylor & Francis 投稿入口说明](https://authorservices.taylorandfrancis.com/publishing-your-research/making-your-submission/using-taylor-francis-submission-portal/)、[CMT 作者通知](https://cmt3.research.microsoft.com/docs/help/author/author-notification.html) 和 [MDPI 状态说明](https://blog.mdpi.com/2022/08/03/manuscript-status-information/) 核对相应流程。

## Reproducible tests · 可复现测试

See [setup commands](../README.md#testing). The [multi-site suite](../test/portals.mjs) creates a temporary Chromium profile and local HTTPS server. A loopback resolver isolates fictional pages. Temporary copies simulate site grants and intercept notification delivery. No live account is used.

- A scheduled pass covers 21 simulated hosts using the same manuscript ID. The six-URL limit is exercised across four alarms. Two terminal decisions stop scheduling. A second check of 19 active papers makes 40 loopback page visits in total. One IEEE status changes, a PeerJ count changes with a stable stage and a simulated MDPI login blocks a misleading decision.
- The [browser suite](../test/browser.mjs) separately tests a fictional Elsevier tracking page in its original tab, grouped checks, deadlines, generic notifications and navigation. The [dashboard](../test/desk.mjs) and [workflow](../test/workflow.mjs) tests use the unmodified extension for local features, backup preview and recovery, imports and reports.
- 21 个虚构主机使用同一稿号，四轮闹钟依次查询。两篇终态稿件停止调度，其余 19 篇再次批查，合计 40 次本机页面请求。另测第 22 组规则，即 Elsevier 临时进度页，确认计数更新时不重开网址。上述测试不能证明真实登录页与模拟页面一致。
- The [upgrade test](../test/upgrade.mjs) checks the previous ZIP digest, extension ID and stored fictional records after an in-place update from 1.2.0 or 1.2.1.

Release checks ran on macOS with Chromium. Windows, installed Chrome and Edge, native calendar import, notification delivery and real journal layouts still require verification. No website login is part of the test suite.

发布前在 macOS 上用 Chromium 实测。未验证 Windows、正式版 Chrome 和 Edge、系统日历实际导入、系统通知送达或真实期刊登录后的页面。测试无需登录任何网站。
