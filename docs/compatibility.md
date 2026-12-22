# Author portals and test coverage · 投稿系统与验证范围

**Version 1.2.0** adds site-specific field names, status terms and layout hints. The tests below check public entry availability and the extension’s behavior on invented pages separately. **No signed-in publisher page was inspected.** A successful public response says nothing about the layout or permissions after login.

**1.2.0 版** 为不同投稿系统增加了字段识别与状态判读规则。公开入口只核验是否响应，自动查询在本机虚构页面上测试。**没有查看任何私人投稿页，尚未验证登录后的真实页面。** 同一出版商下不同期刊可能使用不同系统。

| Portal · 公开入口 | First HTTP response · 首次响应 | Fictional test case · 虚构状态 | Author guidance · 官方说明 |
|---|---|---|---|
| [Elsevier](https://www.elsevier.com/researcher/author/login-to-editorial-manager) | 200 | Editorial Manager table · Required Reviews Completed | [Submission stages](https://www.elsevier.support/publishing/answer/what-does-the-status-of-my-submission-mean-in-editorial-manager) |
| [Springer Nature](https://link.springernature.com/home/) | 302 to sign-in · 转到登录 | Open shadow root · Editor selected | [Your research](https://support.springernature.com/en/support/solutions/articles/6000228447-find-submission-status-of-your-article-manuscript) |
| [Wiley](https://authors.wiley.com/) | 200 | Article card · In screening | [Wiley Authors](https://authors.wiley.com/help/Wiley-Authors.html) |
| [IEEE](https://ieee.submission.researchexchange.com/) | 200 | Paper card · Awaiting Reviewer Scores → Minor Revision | [Author portal](https://ieeeaccess.ieee.org/news/ieee-author-portal-saves-ieee-iaccess-i-authors-time-and-effort/) |
| [ACS](https://publish.acs.org/) | 302 internal redirect · 站内跳转 | Manuscript overview · Awaiting recommendation | [Submission guidance](https://pubs.acs.org/pages/manuscript-submission) |
| [MDPI](https://susy.mdpi.com/) | 200 | SuSy · Pending review → sign-in prompt · 登录失效 | [Status terms](https://blog.mdpi.com/2022/08/03/manuscript-status-information/) |

## What the extension checks · 查询条件

- Open the journal's own author area first. Elsevier links to a journal selector. ScholarOne and Editorial Manager also serve other publishers. The [portal rules](../src/portals.js) follow the site you visit. A general sign-in page cannot provide a manuscript status.
- Schedule only a read-only page you may reopen automatically. The browser uses its existing session. Each background check needs a stable address, a unique full ID with any revision suffix and two consistent readings. If the site requires a new sign-in or manual navigation, use the toolbar or import a notice. Never share credentials or private author links.
- A journal may use “Under Review” for several steps including invitations. MDPI’s “Pending review” is an initial check. Do not infer the first day of external peer review from either label. Only enter journal-confirmed dates in the optional fields.
- 先进入对应期刊的作者中心。Elsevier 入口用于选择期刊。ScholarOne 和 Editorial Manager 可能服务多家出版商，程序按实际访问的站点匹配字段。登录首页不能提供投稿状态。
- 只对允许自动访问且能原址重开的只读页面启用定时查询。浏览器沿用已有登录状态。要求完整稿号、修回后缀及两次一致读数。需要重新登录或手动切换页面时，请点击工具栏图标读取当前页或导入通知，切勿分享账号凭据或私密网址。
- 不同期刊可能把邀请审稿人等步骤也列为 Under Review。MDPI 的 Pending review 表示预检。两者都不能证明实际外审开始日期。仅在期刊明确告知时填写可选的首轮外审日期。

## Reproducible tests · 可复现测试

See [setup commands](../README.md#testing). The [six-site test](../test/portals.mjs) uses a temporary Chromium profile, local HTTPS fixtures, an ephemeral certificate, loopback hostname mappings and a catch-all DNS denial. Temporary host grants simulate prior consent. Notifications are intercepted. No browser profile, cookies or page exports are imported. These fixtures are hypotheses about layout, independent of publisher code.

One alarm and one batch check issue twelve local GETs for six records sharing the same fictional ID. Only the IEEE record gains a new status in round two. A visible password prompt in an open web component on the fictional MDPI page blocks a misleading acceptance behind it. The last reading remains intact. The [general browser suite](../test/browser.mjs) covers page parsing, grouping, status changes, deadlines, notification content, navigation and tab cleanup. The [dashboard suite](../test/desk.mjs) tests the unmodified extension, both languages, changed dates during export and masking. The [upgrade test](../test/upgrade.mjs) uses the previous release in a fresh profile.

自动测试只使用虚构数据、临时浏览器配置和本机 HTTPS 服务。临时测试副本预设站点授权，拦截系统通知。六家模拟站点的同号稿件经过一次定时查询和一次手动批查，共 12 次本机请求。第二轮只有 IEEE 稿件新增状态。MDPI 模拟页面在登录提示后保留了容易误判的接收状态，扩展暂停并保留原记录。未修改的发布包另测中英文界面、隐私遮挡和日期变化时的导出保护。

Release checks ran on macOS with Chromium. Windows, installed Chrome and Edge, native calendar import, notification delivery and real journal layouts still require verification. No website login is part of the test suite.

发布前在 macOS 上用 Chromium 实测。未验证 Windows、正式版 Chrome 和 Edge、系统日历实际导入、系统通知送达或真实期刊登录后的页面。测试无需登录任何网站。
