# PaperWatch Local · 投稿追踪

**A bilingual manuscript tracker for authors working across journals.** See what changed, which revision is due next and when the portal was last checked. Check authorized author pages, compare your review times by journal and export deadlines to your calendar. Records stay in this browser profile.

**跨期刊投稿状态提醒**　为硕博士、教师和研究人员设计。按站点授权查询，在本机按期刊统计审稿耗时、返修轮次和个人接收率，支持导出日历。支持中文、English、macOS 和 Windows 上的桌面 Chromium 扩展环境。

[Download ZIP · 下载扩展 1.5.0](https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/releases/download/v1.5.0/PaperWatch-Local-1.5.0.zip) · [选装手机与微信配套程序 · Companion](https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/releases/download/v1.5.0/PaperWatch-Companion-1.5.0.zip) · [中文说明](#中文说明) · [Portal coverage · 站点验证范围](docs/compatibility.md) · [Tests · 测试](#testing) · [MIT](LICENSE)

**1.5.0** · Local alert history, per-device quiet hours, direct mobile pairing on a private network and optional Tencent templates through your own WeChat service account. [Setup and limits](docs/connections.md) · [Dark theme](docs/dark.png)

**1.5.0** · 电脑提醒开箱即用。手机在可信私网直连电脑，微信只支持自有服务号直连腾讯。两个选项均默认关闭，五个第三方提醒通道已移除。[配对与登录设置](docs/connections.md) · [深色预览](docs/dark.png)

**升级请覆盖原目录后重新加载，勿卸载。** Keep the original extension directory. Replace its files and reload the existing extension. Screenshots use fictional records.

![Fictitious author dashboard in English](docs/en.png)

## Install and try it

1. Unzip the download into a permanent local folder. In [Chrome](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world) open `chrome://extensions` or in [Edge](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading) open `edge://extensions`. Enable **Developer mode** and select **Load unpacked**. Choose the folder containing `manifest.json`. For a source checkout, select `src`. This is a manual installation.
2. Pin PaperWatch. Click it on a new tab and choose **Preview fictitious records** to explore without any journal access. Switch languages in the top bar. Use **Test alert** to check your system's notification settings.
3. Sign in on the official journal site yourself. Open a list showing your manuscript ID and current status. Click the PaperWatch toolbar icon. Review a detected pair, enter the journal name and submission date, and optionally use a local alias. No need to enter a manuscript title.
4. If allowed by the journal, enter a stable, read-only HTTPS dashboard URL. First verify that reopening this exact URL displays your row. Save, then use **Check now** and grant only that site. Compare with the portal. Enable scheduled checks via **Edit / update**. Choose every 2, 6 (default), 12 or 24 hours. Keep the browser running and the device awake.
5. If automatic detection misses a table, add the record manually and enter both exact **Custom table headers**. For a fictional table headed “Tracking code” and “Workflow phase”, enter those two labels. Mappings apply per record. If the link expires, leave the URL blank. Use the toolbar when viewing the page or update the record by hand.
6. Enter the revision deadline from the decision letter, checking the journal's time zone. The extension uses local calendar dates. It reminds once per observed window at 7, 3, 1, 0 days and overdue. Recheck the date for each round. Status changes between stages generally clear the old due date. Deadline alerts also work without site access.

## Using the 1.5 dashboard

- **Triage.** Select a count to see overdue and next-seven-day deadlines, revision requests without a date, problems and unknown statuses, or long waits. These groups can overlap. Guide lets you choose 14, 30 (default), 60 or 90 days since a status or review count changed. An unchanged check does not restart the clock. No email is sent.
- **Review progress.** The reader can capture explicit numbers for invitations sent, reviewers who agreed and reports completed. You can also enter all three under Edit. Keep lower bounds like `2+`. A change from one complete reading to another during the same status can trigger an alert. This leaves the stage start unchanged. Under a new status, counts start afresh. Reports do not establish acceptance. See [the test matrix](docs/compatibility.md) for the limits of individual fields.
- **Your journal history.** During the first observed review, compare elapsed time with your own median from three or more other papers in the same journal. Each contributes only its first complete observed review span, including archived papers. Mid-review starts, missing endpoints and truncated histories are excluded. This sample omits still-open reviews and cannot predict the decision date.
- **Bulk intake.** Select manuscripts from a detected list, or paste up to 100 spreadsheet rows without a heading. Use tab-separated columns in this order — journal, ID, current status, submission date, optional revision deadline and optional alias. Use YYYY-MM-DD. Leave the deadline column blank to keep only an alias. Correct flagged rows before saving. Scheduling stays off.
- **Find and archive.** Group by journal, sort by activity, or search for the old ID of a revised paper. Archive a closed paper from its timeline. It still counts in Statistics and backups. In Archived, open the timeline to bring it back.
- **Data tools.** Save a password-protected `.pwl` file of your records, including aliases and histories, up to 10 MiB. Use a long, unique passphrase of at least 12 characters and store it separately. There is no recovery service. Restore previews matches, skips matching keys or the same journal and current or previous ID, and only adds new records. Check calendar dates, re-enter dashboard URLs and authorize sites again. A separate Markdown report exports the filtered view in plain text. It uses codes by default. Dates and outcomes can still be sensitive. The optional identified copy includes journals, IDs, aliases and original wording.
- **Author portals** includes 49 official home or help links. Search 63 profiles by name, domain or keyword. Profile tests use fictional layouts. A working entry page does not establish support for its private dashboard.
- **Automatic sign-in** is optional. Bind an eligible account separately for each saved list. A failed attempt locks automatic sign-in across the same site. Complete challenges and SSO manually. Never enter a password in a paper field.
- **Alert center** keeps the last 50 generic events locally. Set quiet hours and events for each destination or just use desktop notifications. The optional companion needs Node.js 22+ on the computer. Open the mobile page on your trusted private network to see alerts in the foreground. No lock-screen push. WeChat requires your own eligible service account. [Pairing and privacy](docs/connections.md)

## Checks, statistics and calendar

- **Check scheduled papers** runs all enabled schedules now. Papers sharing a URL use one visit. The extension compares two readings before updating. A pause keeps the last successful reading. If the site only works in an open tab, capture the current record from the toolbar. When offered, choose **Observe the original tab only** and leave any temporary URL blank. This reads a self-updating top-level document every 15 minutes without refreshing it. It cannot discover server changes on a static page. Reconnect after closing, reloading, navigation or browser restart.
- **Statistics** uses all local records or one selected journal. See median submission-to-review or direct-decision time, median completed review span, distinct revision rounds and your personal acceptance rate. Each duration shows its sample size. Unknown and incomplete intervals are omitted. The denominator for acceptance is explicit acceptances plus rejections. A publication without an acceptance record does not count. The rate describes your records and cannot predict a journal's decision.
- **Confirmed first external review** in Edit accepts dates supplied by the journal. The date sent gives the time before external review. Add the end date for the first external review duration. The two medians are separate from observed portal stages. A change may have occurred between checks.
- **Calendar export** creates a local [iCalendar](https://www.rfc-editor.org/rfc/rfc5545.html) file with selected deadlines from today onward. Import it in [Apple Calendar](https://support.apple.com/guide/calendar/import-or-export-calendars-icl1023/mac) or [Outlook](https://support.microsoft.com/en-us/office/import-or-subscribe-to-a-calendar-in-outlook-com-or-outlook-on-the-web-cff1429c-5af6-41ec-a5b4-74f2c278e98c). Find each random PW code on the corresponding manuscript card. Events omit manuscript IDs, journals, titles and URLs. Each all-day event requests alerts 7, 3 and 1 days before and on the deadline when applicable. Clients can ignore alarms. A calendar may sync externally. Use a local calendar for private dates. Check for stale or duplicate events after changes. Export creates a snapshot.

## Revision workflow

![Fictional decision fields in a local dialog](docs/notice-en.png)

- **Import notice** is a fallback when a publisher only sends email or uses short-lived links. Paste labelled fields from a single message, one per line. Include Manuscript ID and Status or Decision. Submission date and Revision due are optional. Use a date like 2028-05-01 or 1 May 2028. No inbox access or clipboard permission is requested. The parser has a 12,000-character limit, rejects conflicting fields and does not follow links. Inspect the proposed record before saving. Delete any other text and never paste a private tracking link.
- **Preserve the deadline.** If a page reverts from a revision request to an earlier review stage, the app keeps the current decision and deadline and pauses for review. When a manual edit, captured page or pasted notice contradicts a protected decision, check the original letter and confirm before saving. Check the letter yourself. Explicit revision submission or a terminal result can close the current deadline.
- **Link revised ID.** If the journal already assigned a different number to a submitted revision, open Status history, then Link revised ID. Confirm the new ID. The local record keeps its timeline including the ID change, clears the previous deadline and pauses scheduling. Check the revised entry on the site before re-enabling. For an unchanged ID, edit the status in the existing record.
- **Retries.** Temporary offline, timeout or loading failures delay an enabled schedule by 30 minutes, then two hours, before pausing on a third failure. The last confirmed reading stays visible. A successful check resets the counter. Permission problems, challenges and identification conflicts require attention immediately.
- **Upgrade in place.** Keep the existing extension folder path, extract the updated files into that folder, then use Reload in the browser extension manager. Uninstalling or installing into a different folder can lose access to the previous local data. The visibility preference now survives refresh.

## Finding the right page

Use only your own author account. A manuscript number alone cannot retrieve private editorial records. Portal labels in the interface are based on the hostname. Recognition depends on the visible page layout. The following links are starting points for authors. **No live publisher accounts were used to validate coverage.**

| Author portal | Where to look | 操作提示 |
|---|---|---|
| [Editorial Manager](https://emhelp.editorialmanager.com/robohelp/Author_Main_Menu.htm) | Author main menu, Submissions Being Processed | 打开处理中稿件列表，核对稿号和状态列。 |
| [ScholarOne Manuscripts](https://clarivate.com/academia-government/training-support/scholarone-manuscripts/authors/) | Author dashboard, submitted manuscripts | 先进入对应期刊，核对修回稿号后缀。 |
| [Springer Nature](https://support.springernature.com/en/support/solutions/articles/6000228447) | Your research, submission details | 只有详情页同时显示稿号和状态时才尝试读取。 |
| [MDPI](https://blog.mdpi.com/2022/08/03/manuscript-status-information/) | SuSy author list | 以系统原文和编辑部来信为准。 |
| [Wiley, IEEE, ACS and additional guidance](docs/compatibility.md) | A visible table, labelled card or definition list | 使用可重开的作者列表。有多种投稿系统时，按实际页面设置。 |

The dashboard retains original status wording alongside 16 bilingual categories. “Required Reviews Completed” indicates reviews are complete. Only an explicit acceptance status maps to “Accepted”. “Under Review” alone cannot tell you who is reviewing. A detected change is a prompt to read the official decision letter. A history time is when a change was first observed.

### What happens in the background

- A local alarm examines schedules every 15 minutes while the browser is available. It groups due records sharing a URL into a single temporary background tab and checks up to six due URLs per cycle. It processes up to two sites at a time, in sequence within each site. Browser sleep, throttling and a queue can delay checks. No real-time guarantee.
- The reader looks for visible ID and status pairs in conventional tables, ARIA grids, cards, label pairs and accessible same-origin frames. It requires a full ID match after case, whitespace and Unicode normalization, including revision suffixes. Conflicting or unfamiliar statuses, redirects, challenges, sign-in, missing rows and permission failures pause the affected check. The previous successful reading stays visible. Reopen the portal yourself, resolve the issue, check again, then re-enable the schedule.
- Paginated, virtualized, cross-origin, deeply nested, one-time-link and session-only dashboards may not work. The reader bounds its work, including 200 extracted pairs per pass. Check pages that require navigation manually. The extension never clicks submission buttons, handles a CAPTCHA or enters login details.
- Generic desktop notifications omit the journal, ID, title and decision. The badge counts records needing attention. To remove a record and its history, expand **Status history** and choose **Remove**. Use Link revised ID for a confirmed resubmission. Use a separate record for another journal.

## 中文说明

![中文看板，全部为虚构稿件](docs/zh.png)

1. 下载并解压到固定目录。在 Chrome 地址栏打开 `chrome://extensions` 或在 Edge 打开 `edge://extensions`，开启「开发者模式」，选择「加载已解压的扩展程序」，选中直接包含 `manifest.json` 的目录。从源码安装时选择 `src`。安装后不要移动该目录。
2. 固定工具栏图标。先在新标签页点击图标，选择「预览虚构案例」。右上角切换中英文。「测试提醒」可检查本机是否允许浏览器通知。
3. 在期刊官网自行登录，打开同时显示稿号和当前状态的页面，点扩展图标，核对识别结果，补填期刊与投稿日期。建议用代号替代论文题名。系统保留原文并标注相应的中英文阶段。审稿意见已齐不代表接收，最终决定请看编辑部正式来信。
4. 期刊允许定时查询时，先验证能否在新标签页直接重开该 HTTPS 只读列表。保存后点「立即查询」并授权对应网站，手动对照一次。再到「编辑 / 更新」勾选定时检查，可选每 2、6、12、24 小时。默认 6 小时。仅凭稿号无法查看非公开的审稿进展。
5. 识别失败时，手动添加记录，在「自定义表格列名」里按原样填两个表头，例如「文章代码」「审批进度」。同一网址下的稿件可以各用不同表头。遇到临时链接、分页、单点登录、跨域嵌入或必须点菜单才能打开的页面，请留空网址，在已打开的投稿页点图标，或自行更新。
6. 程序每 15 分钟查看本机计划，每轮最多检查六个到期网址，同时访问最多两个站点。同站依次查询，同页合并访问。设备要唤醒，浏览器要运行。遇到登录失效、验证、跳转、未识别状态、稿号缺失或冲突时会暂停并保留旧记录。处理后请重新勾选定时检查。修回稿号更换后，在原稿时间线登记新稿号。
7. 返修期限请按决定信及期刊时区换算为本机日期后填写。进入剩余 7、3、1 天、当天和逾期区间时各提醒一次，未联网也可提醒。状态跨阶段变化时旧期限通常会清空，请每轮复核。时间线表示首次观察到变化的时间。点「状态时间线」可移除稿件。
8. 已验证通用页面结构和本机查询流程。不同期刊的页面结构、权限和自动访问条款不同，**未逐家使用真实投稿账号验证**。上表给出了不同投稿系统的作者入口参考。

### 1.5 版使用方法

- **先看待办。** 点击看板数字，分别查看七天内截止及逾期、缺少返修期限、查询异常或状态不明、久未变化的记录。同一篇可能出现在多组。默认 30 天没有状态或审稿计数变化时提示核对，可在「使用说明」改为 14、60 或 90 天。重复查到相同状态不会重新计天，也不会代发催稿信。
- **查看审稿进度。** 网页明确列出邀请数、同意数和已交报告数时，程序尝试一起读取，也可在编辑页手动填三项。保留 `2+` 等下限。状态没变而计数改变时可以提醒，原审稿时长继续累计。新状态从头记录计数。报告数不能证明文章录用。
- **比较个人同刊历史。** 首段审稿期间，若同刊另有至少 3 篇完整记录，卡片显示已观察天数、同刊中位数及样本量。每篇只取第一个起止可辨的审稿时段。已归档稿件也参加，排除中途开始、历史截断及仍未结束的时段。结果反映个人已完成记录，不能预测决定时间。
- **批量添加。** 在识别到多篇稿件的页面勾选条目，或从表格复制最多 100 行，不含表头。列顺序为期刊、稿号、状态、投稿日期、返修截止日、别名。后两列选填，只填别名时保留空的截止日列。日期用年-月-日。标记的问题行须先更正，保存后定时查询保持关闭。
- **分组与归档。** 可按期刊分组或按最近变化排序，能用旧稿号搜索。已结束的记录可在时间线中归档，仍计入统计和备份。需要时在「已归档」展开时间线移回。
- **数据管理。** 所有稿件都可备份到加密的 `.pwl` 文件，包含别名、日期及历史，上限 10 MiB。使用至少 12 个字符的独立长口令，单独保管，遗失无法找回。恢复前预览，遇到相同记录标识或同一期刊的新旧稿号重叠时跳过。恢复只新增，不覆盖。核对日期后，重新填写查询网址、授权并启用计划。按筛选结果导出的 Markdown 报告是明文，默认使用代号，日期和结果仍可能敏感。勾选详细版才含期刊、稿号、别名和状态原文。
- **出版商入口** 可以按名称、域名和关键词搜索。目录含 63 组可见字段规则，提供 49 个官网或帮助页入口。模拟验证范围和公开入口状态见[兼容性表](docs/compatibility.md)。
- **自动登录** 默认关闭。先保存作者列表，再在同一网站的登录页点扩展图标。核对域名后按需绑定。每个列表单独绑定，登录失败后同站自动登录锁定。验证码、单点登录和二次验证须在网站自行完成。
- **提醒中心** 在「提醒与登录」里。开箱即可用电脑通知，最近 50 条通用提醒保存在当前浏览器。可分别选择状态变化、返修期限和检查暂停，按需设置免打扰。
- **手机直连** 选装 PaperWatch 配套程序，电脑需 Node.js 22 或更新版本。手机浏览器打开配对页面后，前台约每 4 秒更新，锁屏无系统推送。默认局域网 HTTP 未加密，仅在可信个人私网使用。**微信** 需自己的服务号及模板消息权限，无账号也能单独使用电脑与手机直连。[安装与配对说明](docs/connections.md)

![本机提醒中心与虚构返修提醒](docs/center-zh.png)

### 查询、统计与日历

- **查询已启用的稿件** 可立即检查所有已启用定时查询的记录。两次读取一致才更新。遇到临时页面，可在显示稿号和状态时点扩展图标，留空临时网址，若有「仅跟踪刚才打开的标签页」可勾选。每 15 分钟读取原页面，不刷新。只有网页自己更新时才能发现变化。关闭、重载、跳转或浏览器重启后需要重新绑定。
- **投稿统计** 可按期刊查看初审和审稿时长中位数、返修轮次和个人接收率。初审从投稿日算到首次观察到进入审稿或直接决定，审稿时长只统计有起点和终点的时段。每项显示有效样本量。连续修改要求只算一轮。个人接收率为明确接收数除以明确接收与拒稿之和，仅反映本机记录，不能据此预测期刊录用概率。
- **已核实的首轮外审日期** 在编辑页选填。期刊明确给出送外审日时，可以计算送审前耗时。再填结束日即可统计首轮外审时长。两项与页面观察值分别列出。仅凭 Under Review 无法确定外审开始日期。
- **导出日历** 可选未结束稿件中今天及未来的返修期限。下载 .ics 后导入 Apple 日历或 Outlook。文件用稿件卡片上的随机 PW 代号对应记录，省略期刊、稿号、标题和网址。全天事件会按剩余时间设置提前 7、3、1 天和当天的提醒，实际提醒取决于日历客户端。文件是导出时的快照，期限更改后请核对旧事件，避免重复导入。日历服务可能同步到云端，保密日期请选本机日历。

### 返修流程

![本机导入通知，虚构字段](docs/notice-zh.png)

- **导入通知**　没有固定网址时，点「导入通知」，只粘贴一篇稿件的带标签字段。稿号和决定或状态必填，投稿日期及返修截止日选填。支持中文日期、英文月份和年在前的数字日期。上限 12,000 字符，不读取邮箱或剪贴板，不访问粘贴的链接。字段冲突或无法识别时请手动核对。保存前请确认期刊、稿号与时区。
- **保护返修决定**　网页从返修退回审稿阶段时保留原决定和期限，请核对正式决定信。终稿结论与页面冲突时也会停止自动覆盖。手工编辑、导入旧通知或读取当前页遇到冲突时，需核对决定信并确认才会更改。
- **登记修回新稿号**　如果修回已提交且期刊更换了稿号，展开「状态时间线」，确认登记新稿号。保留旧记录，清除上一轮期限，并暂停定时查询。核对新页面后再启用。稿号未变时直接编辑原记录。
- **失败重试**　定时查询遇到断网、超时或页面持续加载时，分别延后 30 分钟和 2 小时重试。连续第三次仍失败才暂停。权限、登录和识别冲突需要立即人工核对。
- **更新旧版本**　保留原文件夹路径，将新版文件解压覆盖到原目录，在浏览器扩展管理中点「重新加载」。卸载或更换目录可能无法访问原有记录。本版的隐私遮挡偏好会在刷新后保留。

## Privacy · 隐私

- For portable backups, the extension uses Web Crypto with AES-256-GCM, a new salt and IV per file and PBKDF2-HMAC-SHA-256 with 600,000 iterations. The application does not store your backup passphrase. Records on this device remain in browser storage. No query URL, tab binding or grant is included in a backup. Keep secrets out of free-text fields. Each status retains the last 30 count observations.
- 稿件记录仍保存在当前浏览器中，导出的备份文件单独加密。程序不保存备份口令，不将查询网址、标签页绑定或站点授权写入备份。每条状态最多保留最近 30 次计数记录。请勿在别名等文本字段中填入私密链接或口令。

- No telemetry, developer backend, synced extension storage or external scripts. Statistics are calculated locally. A calendar file is created only on request. The extension uses the current browser session on sites you authorize. It does not request cookie access. Optional sign-in credentials and companion pairing keys are encrypted in local IndexedDB. Keys are not included in reports, exports or backups. Anyone who controls the browser profile may still use the connections. The optional companion receives generic events and protocol metadata. It stores a local pairing key and optional WeChat configuration as private plaintext files. Only configured WeChat delivery sends routing and generic template data to Tencent. Publisher sites still receive ordinary page requests and can redirect or load their own resources. Browser history may record visits. Never use an action, invitation, payment or secret link. The URL filter cannot detect every unsafe link.
- Notice parsing retains only the fields you confirm. Pasted source text is cleared when parsing succeeds or the dialog closes. Clicking the toolbar on an HTTPS page reads visible fields locally. Candidate pairs and a permitted URL are passed through temporary session storage and removed when the dashboard reads them. For open-tab observation, the session keeps a tab ID, document and navigation identifiers, site origin and manuscript ID while bound. Saved records include the journal, ID, optional alias and URL, platform label, settings, dates and up to 150 status observations. These are local to the profile, without separate encryption. Use separate browser profiles for different accounts. Hiding details is a display option. Use the browser's extension settings to revoke grants. Removing the last record for a site also requests revocation. Uninstalling can erase records.
- 无遥测、开发者服务器、扩展云同步或远程脚本。统计在本机计算，仅在主动选择导出时生成日历文件。按站点授权，借用浏览器已有的登录会话访问页面，网站会收到正常访问请求，也可能发生跳转和第三方资源加载，浏览器可能保留访问历史。程序不读取 Cookie。用户主动配置的登录信息和配对密钥以加密形式保存在本机 IndexedDB，不写入备份、日历或报告。掌握浏览器配置的人仍可能使用这些连接。配套程序只接收通用提醒和必要的通信字段。其电脑配对密钥和可选微信配置使用本机明文文件，须保护文件权限。启用微信后，由该程序直接将投递所需信息和通用模板内容发给腾讯。请勿填入带有令牌、邀请、审核操作或付款指令的链接，网址过滤不能识别所有风险。
- 通知导入仅保存你确认的字段，成功解析或关闭弹窗时会清空粘贴框。点击工具栏图标后，候选稿号和状态在本机临时传给看板。启用原页面跟踪时，浏览器会话临时保存标签页、文档及导航标识、站点来源和稿号。已保存的数据包含期刊、稿号、可选别名与网址、平台标记、设置、日期、最近 150 条状态记录。数据仅在当前浏览器配置内保存，未单独加密。不同账号请使用不同浏览器配置。隐藏详情只改变显示。可以在扩展管理中撤回权限，移除最后一条同站记录时也会尝试撤权。卸载可能清空记录。

## Testing

The shipped extension is plain JavaScript with no runtime packages. Development tests need Node 22+, npm, OpenSSL and Playwright Chromium.

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm run test:ui
python3 tools/package.py
```

Tests use invented examples only. The unpacked extension is first loaded without site grants. Temporary copies simulate host grants, invoke the toolbar handler and intercept notification payloads. See [test details](docs/compatibility.md) for the multi-site simulation. A loopback HTTPS server serves fictional dashboards with an ephemeral certificate. Browser alarms, script injection, grouping, ID conflicts, custom columns, deadline reminders and session failures run inside a temporary Chromium profile. A second Chromium profile exercises the mobile web UI against the actual companion over loopback. Tencent responses use test doubles. No live messages are sent. System notification delivery, mobile receipt, and real journal accounts require local verification.

测试使用虚构案例、独立的 Chromium 配置及本机 HTTPS 模拟站点。手机测试运行真实配套程序和独立移动尺寸浏览器，腾讯接口使用模拟响应。未使用真实投稿账号、微信账号或实体手机，未核实操作系统通知是否显示。实测环境为 macOS，Windows 与 Edge 尚未实测。

**Contributions**　Use invented HTML fragments only. Never attach manuscript files, real screenshots, portal exports, links, cookies, tokens or author details to a public issue. 反馈请只用虚构字段和模拟页面，切勿公开真实投稿信息。This independent project has no affiliation with any publisher.


### Optional upgrade test · 可选升级测试

After packaging, run `node test/upgrade.mjs /path/to/PaperWatch-Local-1.4.0.zip` with the [original 1.4.0 ZIP](https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/releases/download/v1.4.0/PaperWatch-Local-1.4.0.zip), [1.3.0 ZIP](https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/releases/download/v1.3.0/PaperWatch-Local-1.3.0.zip), [1.2.1 ZIP](https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/releases/download/v1.2.1/PaperWatch-Local-1.2.1.zip) or [1.2.0 ZIP](https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/releases/download/v1.2.0/PaperWatch-Local-1.2.0.zip). The script checks the old file digest and updates a temporary installation in place. It uses the `unzip` utility.

构建后，可在 Mac 上用上述命令及旧版官方 ZIP 运行升级测试。脚本校验旧包散列值，在临时配置中创建虚构稿件，原位置更新并核对扩展 ID、记录、历史和截止日，不使用日常浏览器配置。
