# Portal coverage · 投稿系统与验证范围

**PaperWatch Local 1.5.0 · 2026-12-26**

63 组规则覆盖期刊、会议和预印本页面。规则按域名或路径组合使用，也可能共用同一套字段读取逻辑。各行代表可见字段配置，不能据此确定独立投稿系统数量、可自动登录的站点数或真实账号成功率。未列站点仍可尝试通用表格、自定义列名、通知导入或手动记录。

49 个链接指向官网、投稿入口或帮助页。HTTP 列沿用 1.4.0 发布时匿名请求跟随 HTTPS 跳转后的响应，44 个返回 200，4 个返回 403，1 个返回 503。未列链接的站点请由期刊、会议官网或原邮件进入。下表使用虚构字段做回归测试，未登录真实投稿账户。[提醒与登录](connections.md) 需要另行设置。

The 63 visible-field profiles cover journals, conferences and preprint servers. Profiles may share a system or reader. This count does not measure live sign-in success. HTTP results are from the 1.4.0 anonymous checks of 49 links after HTTPS redirects. Use the corresponding journal, meeting or original message for entries without a link. Samples below use fictional layouts. See [connection requirements](connections.md).

| Platform · 站点 | HTTP | Example fields · 模拟字段 | Fictional check · 模拟结果 |
|---|---|---|---|
| [Editorial Manager](https://www.elsevier.com/researcher/author/login-to-editorial-manager) | 200 | Manuscript Num. | Required Reviews Completed |
| [Springer Nature](https://link.springernature.com/home/) | 503 | Submission reference ID | Editor selected |
| [Wiley](https://authors.wiley.com/) | 200 | Submission ref | In screening |
| [IEEE](https://ieee.submission.researchexchange.com/) | 200 | Submission ref | Awaiting Reviewer Scores → Minor Revision |
| [ACS](https://publish.acs.org/) | 200 | Manuscript identifier | Awaiting recommendation |
| [MDPI · SuSy](https://susy.mdpi.com/) | 403 | Manuscript code | Pending review → login prompt |
| [ScholarOne](https://clarivate.com/academia-government/training-support/scholarone-manuscripts/authors/) | 200 | ID | Awaiting AE Assignment |
| Elsevier · Track your submission | — | Manuscript reference number | Under Review · reports 0 → 1, same tab |
| [Frontiers](https://www.frontiersin.org/my-frontiers) | 200 | Article identifier | Interactive review |
| [Taylor & Francis](https://rp.tandfonline.com/) | 200 | Submission reference no. | With Editor |
| [PeerJ](https://peerj.com/) | 200 | Article # | Under Review · reports 0 → 1 |
| [Science](https://cts.sciencemag.org/) | 403 | MS # | With Editor |
| [APS · Physical Review](https://authors.aps.org/Submissions/status) | 200 | Accession code | Under Review |
| [IOP Publishing](https://publishingsupport.iopscience.iop.org/questions/how-to-track-my-article/) | 403 | Manuscript ref | Under Review |
| [Microsoft CMT](https://cmt3.research.microsoft.com/) | 200 | Paper ID | Accepted |
| [EasyChair](https://easychair.org/) | 200 | Submission # | Rejected |
| [OpenReview](https://openreview.net/) | 200 | Note number | Under Review |
| [SciCloud](https://www.scicloudcenter.com/) | 200 | 稿件流水号 | 专家外审 |
| CNKI · 腾云 | — | 投稿号 | 初审 |
| JournalX3 · 期刊群 | — | 投稿号 | 待作者修回 |
| Peer X-Press | — | Manuscript # | With Editor |
| eJournalPress | — | MS # | Under Review |
| [Elsevier · Submit](https://submit.editorialmanager.com/) | 200 | Submission reference ID · Current step | Under Review |
| [IEEE PaperCept](https://papercept.net/) | 200 | Paper · Status of paper | Under Review |
| [IFAC PaperPlaza](https://ifac-sms.org/conferences/scripts/start.pl) | 200 | Contribution no. · Contribution status | Under Review |
| IEEE EDS / IES · Conferences Community | — | Digest ID · Digest status | Under Review |
| [TCCT · 中国控制会议系统](https://cms.amss.ac.cn/) | 200 | 论文序号 · 论文状态 | 外审中 |
| [Editorial System](https://www.editorialsystem.com/) | 200 | Manuscript identifier · Editorial process | Under Review |
| [Optica · Prism](https://prism.optica.org/) | 200 | Tracking # · Current milestone | Under Review |
| [Dove Medical Press](https://www.dovepress.com/) | 200 | Article ID No. · Current progress | Under Review |
| [SPIE AuthorHub](https://authorhub.spie.org/) | 200 | Paper code · Paper progress | Under Review |
| [JCI / JCI Insight](https://www.the-jci.org/) | 200 | JCI ID · Manuscript progress | Under Review |
| [Inderscience Submissions](https://www.indersciencesubmissions.com/) | 200 | Article ref. no. · Progress of article | Under Review |
| [A&A NESTOR](https://nestor.aanda.org/) | 200 | A&A reference · Refereeing status | Under Review |
| IEICE | — | Receipt No. · Refereeing status | Under Review |
| [AMS / Edit Flow](https://editflow.org/) | 200 | Article identifier · Production stage | In Production |
| SIAM · eJournalPress | — | MS # · Editorial disposition | Under Review |
| AGU · GEMS | — | MS tracking # · Current stage of manuscript | Under Review |
| Ivyspring | — | Manuscript ID No. · Processing state | Under Review |
| Open Journal Systems · OJS | — | ID · Current workflow stage | With Editor |
| JournalX · 经典版 | — | 稿件登记号 · 处理环节 | 编辑初审 |
| [HotCRP](https://hotcrp.com/) | 200 | # · Outcome | Under Review |
| [OpenConf](https://www.openconf.com/) | 200 | Submission # · Decision status | Under Review |
| [EDAS](https://edas.info/) | 403 | EDAS ID · Review result | Under Review |
| [ConfTool](https://www.conftool.net/en/user-documentation/instructions-for-authors.html) | 200 | Contribution number · Result of review | Under Review |
| [Ex Ordo](https://help.exordo.com/submitting-an-abstract/paper) | 200 | Abstract number · Review outcome | Under Review |
| [Sciencesconf](https://www.sciencesconf.org/) | 200 | Identifiant · Statut | En relecture |
| [Softconf · START](https://www.softconf.com/) | 200 | Paper tracking number · Final decision | Under Review |
| [Epapers](https://www.epapers.org/) | 200 | Paper tracking ID · Acceptance decision | Under Review |
| [Oxford Abstracts](https://oxfordabstracts.com/) | 200 | Abstract reference · Abstract decision | Under Review |
| [Fourwaves](https://fourwaves.com/) | 200 | Abstract # · Evaluation status | Under Review |
| [Morressier](https://www.morressier.com/) | 200 | Abstract reference · Contribution status | Under Review |
| [COMS · Conference Service](https://conference-service.com/) | 200 | Abstract no. · Review result | Under Review |
| [Scholastica](https://scholasticahq.com/) | 200 | Article identifier · Review progress | Under Review |
| [Manuscript Manager](https://www.manuscriptmanager.net/) | 200 | Manuscript code · Review state | Under Review |
| [Editorial Express](https://www.editorialexpress.com/) | 200 | Paper ref. · Paper disposition | Under Review |
| [EditorialPark](https://www.editorialpark.com/) | 200 | Submission tracking ID · Review progress | Under Review |
| [F1000Research](https://f1000research.com/) | 200 | Article version ID · Peer review state | Under Review |
| [arXiv](https://arxiv.org/user/) | 200 | Temporary ID · Processing state | Screening |
| bioRxiv / medRxiv | — | MS # · Manuscript state | In Screening |
| [Research Square](https://www.researchsquare.com/) | 200 | Tracking reference · Preprint progress | Under Screening |
| Preprints.org | — | Preprint code · Preprint stage | In Screening |
| [OSF Preprints](https://osf.io/preprints/) | 200 | Preprint identifier · Moderation status | Pending moderation |

## Reading a submission · 使用边界

- Open the page yourself. For a stable HTTPS list, compare one Check now result with the site before turning on a schedule. For a temporary page, leave the address blank. The extension only reads visible values. The status reader does not fill a lookup form or use private publisher APIs.
- The Elsevier tracking host is excluded from saved URLs. Open the link from your own email, then click the extension. Use original-tab observation only if offered. It cannot refresh a static page. Open the page yourself to obtain new data. Do not paste a tracking link into the notice dialog.
- Review counts must share an unambiguous record and have explicit labels. All three numbers must be present. A bound such as 2+ stays a lower bound. An invitation acceptance is distinct from a publication decision. If the numbers are missing, use Edit to enter them after checking the original page.
- 先自行登录或查询，核对浏览器显示的稿号和状态。稳定且允许自动访问的 HTTPS 列表可按站点授权。临时页面请留空网址。状态读取器不自动填写稿件查询表单，不调用出版商的私有接口。
- 对 Elsevier 邮件进度页，网址不能保存。打开邮件中的页面后点扩展图标。若提供原页跟踪，可读取该页自身的变化。静态页需要本人重新打开。邀请数、同意数、已交报告数必须明确对应同一篇，保留 2+ 等下限。字段不足可核实后手填。
- 参考 [Editorial Manager 作者菜单](https://emhelp.editorialmanager.com/robohelp/Author_Main_Menu.htm)、[Springer Nature 稿件查询](https://support.springernature.com/en/support/solutions/articles/6000228447-find-submission-status-of-your-article-manuscript)、[Frontiers 审稿流程](https://www.frontiersin.org/for-authors/guide-to-platforms/using-peer-review-forum)、[Taylor & Francis 投稿入口说明](https://authorservices.taylorandfrancis.com/publishing-your-research/making-your-submission/using-taylor-francis-submission-portal/)、[CMT 作者通知](https://cmt3.research.microsoft.com/docs/help/author/author-notification.html) 和 [MDPI 状态说明](https://blog.mdpi.com/2022/08/03/manuscript-status-information/) 核对相应流程。

## Reproducible tests · 可复现测试

See [testing commands](../README.md#testing). On macOS, Playwright Chromium loads a clean temporary profile. Tests use fabricated data and loopback HTTPS. Temporary builds simulate host grants and suppress native notification delivery.

- [Scheduled checks](../test/portals.mjs) run one shared fictional manuscript ID across 62 distinct hosts using 11 alarms. A second batch checks 60 active papers after two terminal decisions, totaling 122 local GETs. [Browser tests](../test/browser.mjs) cover the remaining Elsevier private-link profile in its original tab without saving the URL.
- [Profile tests](../test/profiles.mjs) exercise cards, similar IDs, conflicting readings, hidden states and login prompts. [Connections](../test/connections.mjs) tests a local sign-in server, error handling, persistence and quiet hours. [Mobile](../test/mobile.mjs) connects a temporary extension and a separate phone-sized Chromium session via the bundled companion, including deadline, disconnect, reconnect and unpair scenarios. WeChat calls use simulated responses.
- [Upgrade checks](../test/upgrade.mjs) start with a checksum-verified 1.2.0, 1.2.1, 1.3.0 or 1.4.0 ZIP. They compare the extension ID and complete fictional record, check background activation, and verify that no new external alerts or site grants were enabled. An upgrade from 1.4.0 checks that five retired delivery credentials are cleared and a locked sign-in binding survives.
- 在 macOS 上用临时 Chromium 配置验证。62 个模拟站点分别使用同一稿号，11 轮定时检查后再批查 60 篇未结束稿件，共 122 次本地访问。另测 Elsevier 临时链接原页跟踪，并对全部 63 组规则检查卡片读取、相似稿号、同号冲突、状态缺失与登录阻断。
- 自动登录用虚构账号和本机模拟站点。手机端以独立浏览器窗口和本机配套程序测试，微信接口模拟返回。用四个旧版 ZIP 验证原位升级，检查旧通道密钥清理、登录绑定保留和稿件记录一致性。未验证真实账号登录、真实设备收信、Windows、正式版 Chrome 或 Edge、系统日历导入与系统通知显示。
