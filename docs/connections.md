# 登录与推送 · Sign-in & alerts

PaperWatch Local 1.4.0 保留本机通知。自动登录和远程推送各自独立，安装或升级后默认关闭。普通查询先用已有登录状态。只在自己信任的浏览器配置中设置连接。

## 在微信或手机上接收提醒

1. 进入看板的 **登录与推送 → 微信与手机推送**。在下拉菜单选择服务。点击「打开服务商官网或说明」自行绑定设备。服务可用地区、额度及费用以服务商为准。
2. 只在扩展设置里输入密钥。选择状态变化、返修期限、检查暂停，可勾选多项。选择「保存并开启」，仅授权当前服务域名。
3. 选择「发送测试」，在手机上确认。服务端接收成功后仍可能出现订阅、额度、网络或手机通知权限问题。看板的本机「测试提醒」不会发给手机。
4. 多个通道可同时启用。每个通道单独选择免打扰时间，例如 22:00 到次日 08:00。静默期内每类事件最多保留一项，结束后的首轮本机调度会发送合并提醒。手动测试立即发送。设备休眠或浏览器退出期间不会后台运行。

![微信通道设置](push-zh.png)

| 通道及服务商说明 | 设备 | 设置字段 | 仅在启用后使用的推送域名 |
|---|---|---|---|
| [Server酱 Turbo](https://sct.ftqq.com/docs/getting-started/sendkey/) | 微信 | 绑定微信后复制 SCT 开头的 SendKey，仅支持 Turbo | sctapi.ftqq.com |
| [PushPlus](https://www.pushplus.plus/doc/guide/api.html) | 微信 | 绑定微信后复制 32 位个人 Token | www.pushplus.plus |
| [Bark](https://github.com/Finb/Bark/blob/master/docs/tutorial.md) | iPhone | 官方服务器的 Device Key，只填密钥 | api.day.app |
| [ntfy](https://docs.ntfy.sh/publish/) | iOS / Android | 在扩展生成随机主题，先复制到手机订阅。可选填 Access Token | ntfy.sh |
| [Pushover](https://pushover.net/api) | iOS / Android | 应用 API Token 与个人 User Key，均为 30 位 | api.pushover.net |

公开 ntfy 主题可被知道名字的人订阅，设置访问令牌本身不能保证主题私有。请先核对服务商的主题访问控制。避免使用名字、邮箱、稿号等作为主题。通道只向指定服务发送固定提示和必要投递信息，不发送稿件编号、标题、期刊、投稿网址、评审人数、具体决定或截止日期。服务商仍可看到请求时间和网络来源。

「登录与推送」旁出现感叹号时，打开查看锁定状态或上次发送结果。停用通道会清空待发提醒，保留密钥。「删除密钥」会移除本机配置和待发提醒，并在无其他使用时尝试撤回相应权限。发送失败不自动重发。没有自建中转服务器。

## 设置自动登录

1. 在网站正常登录，打开能直接重开的只读作者列表。点扩展图标，保存列表网址和稿件。用「立即查询」核对结果并授权本站。先确认网站允许自动访问和登录。
2. 遇到会话到期时，在同一网站的正常登录页点击扩展图标。保留该页，在十分钟内进入看板的「自动登录」。不要把密码或登录网址粘到稿件资料中。
3. 核对页面上显示的 HTTPS 域名、登录路径、表单提交路径和要跟踪的列表。只在确定可信时输入本站账号和密码，勾选确认，再点「绑定并开启」。同一来源的不同列表可分别绑定，每个列表一个账号，换绑只替换该列表的设置。同一来源的登录失败会阻止该站的其他列表自动尝试。已有会话不会被主动切换，需同时使用多个账号时建议分别使用浏览器配置。
4. 用「立即查询」核对。后台只在匹配所绑定列表和登录表单时尝试登录。必须稳定读到所有目标稿号及可识别状态才自动解除本次登录锁。若出现验证、失败、跳转异常或匹配冲突，先手动核对。需要重试时在设置里选择「允许再试一次」。若检查已暂停，应重新在编辑页勾选定时检查。

**适用范围**　仅支持顶层、同一 HTTPS 来源、单个账号框和当前密码框、明确登录按钮的普通 POST 表单。支持单一且匹配列表路径的返回参数。对单点登录、跨域认证、验证码、双因素验证、已自动填充的表单、内嵌框架及部分脚本驱动页面，请自行登录。不会代办投稿、修回、确认或付款。系统可读稿号和状态并不保证该站可自动登录。详见[逐站验证表](compatibility.md)。

**本机保存**　密码和推送密钥由扩展用本机不可导出的 Web Crypto 密钥加密后写入 IndexedDB。连接状态和稿件记录保存在本浏览器配置中，未单独加密。登录时目标网站会正常接收账号和密码。不要在共享配置中保存登录。能控制浏览器配置的人仍可能使用这些连接。扩展不读取 Cookie，不同步到开发者服务器，不把登录配置和推送密钥写入稿件备份、日历或报告。

在自动登录页选择「删除登录信息」可以移除绑定。删除或改掉使用所绑定列表的最后一条记录时，扩展也会删除其登录信息。撤销站点权限后须重新授权。不要把凭据、推送链接、投稿页面或真实稿件信息发到公开 issue。

## English quick start

**Push** — Choose Sign-in & alerts, then WeChat & mobile. Link your device at one of the providers above. Enter your personal keys in the extension, select events, save and allow only the chosen host. Send a test and check the receiving device. A provider acknowledgment cannot establish delivery. Public ntfy topics are readable by anyone who knows their names. Generate a random name and subscribe on your phone before saving.

Each channel can coalesce events into one digest after local quiet hours. Manual tests bypass quiet hours. Delivery failures are visible in settings and are not retried. Disable clears the pending digest. Delete keys removes local credentials. Only generic event messages and routing information are sent. Providers can see network metadata. Keep the device awake and the browser running.

**Sign-in** — Save and verify an approved read-only dashboard URL. When the session expires, click the extension icon on the site's normal sign-in page. Keep that tab open and bind it within ten minutes. Verify the HTTPS origin, form action and saved list before entering your account in the extension. Bind only if the site permits it. Bind each list separately, one account per list. A failed login blocks further attempts across the site. Existing sessions are never switched. Use Check now, compare the results and re-enable any paused schedules.

Automatic sign-in requires a matching top-level same-origin HTTPS POST form with one user field, one password field and a clear sign-in button. Complete SSO, challenges, MFA, changed forms and complex login flows manually. Each attempt locks until a stable matching read. Verify manually before allowing another attempt. Deleting the binding or the last record for that list removes the stored login.

**Privacy** — Opt-in credentials and keys are encrypted locally with a non-extractable Web Crypto key. They are excluded from backups, calendars and reports. Access to the browser profile can still allow their use. Manuscript records and connection metadata use ordinary local storage. No cookie access or developer relay. Use separate profiles for different accounts.
