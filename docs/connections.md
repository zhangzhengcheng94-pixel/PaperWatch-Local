# 提醒与登录 · Sign-in & alerts

**PaperWatch Local 1.5.0**　只用电脑提醒，安装[扩展](https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/releases/download/v1.5.0/PaperWatch-Local-1.5.0.zip)即可。电脑、手机、微信可独立设置。手机与微信默认关闭，自动登录须自行绑定。

升级时请先做加密稿件备份，再将扩展包解压覆盖原目录，在扩展管理页选择「重新加载」，保留原目录路径并避免卸载。升级后清除 1.4.0 的五个第三方提醒设置、待发队列和本机投递密钥。程序会尝试撤回闲置的旧站点权限。只在[清理脚本](../src/retire.js)中用旧域名匹配授权，升级不会请求这些服务。外部账号和服务商已保存的数据仍由各账号持有人管理。

## 电脑上的提醒中心

在「提醒与登录 → 提醒中心」选「这台电脑」，可勾选状态变化、返修期限、检查暂停，保存后点「发送测试」。如系统没有弹窗，请检查浏览器和操作系统的通知权限。最近 50 条提醒的类别与时间会留在当前浏览器，可单独清空。停用电脑弹窗后仍保留这个列表。

每个提醒方式可以分别设置免打扰，按电脑本地时间合并同类事件，在免打扰结束后的计划检查中发出。手动测试会立即发送。停用将清空该方式的待发提醒。失败时请查看最近结果并在解决后重新测试，失败消息不会自动重发。电脑须保持唤醒，浏览器须运行。

![电脑提醒中心示例](center-zh.png)

## 手机直连

1. 在电脑上另下载并解压 [PaperWatch Companion 1.5.0](https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/releases/download/v1.5.0/PaperWatch-Companion-1.5.0.zip)，与扩展放在不同目录。电脑需要 [Node.js 22 或更新版本](https://nodejs.org/)，无需安装 npm 依赖。手机只需浏览器。
2. 把电脑和手机连到同一个可信个人私网。启动 `Start-Mac.command` 或 `Start-Windows.cmd`，按提示输入 `y`。也可以在该目录的终端执行 `node start.mjs --lan`。普通的 `node start.mjs` 仅在本机运行。
3. 在手机浏览器输入程序显示的完整地址，输入 **10 位一次性数字码**。有效期 10 分钟，最多尝试 6 次。每次只配对一个手机浏览器。
4. 电脑扩展打开「提醒与登录 → 提醒中心」，选择「PaperWatch 手机端」。只把 **以 pw1_ 开头的电脑配对密钥** 粘贴到本机扩展，保存并允许本机访问。点击「发送测试」，手机上应出现「设备测试」。
5. 手机页面在前台约每 4 秒刷新，锁屏或关闭页面时没有系统推送。电脑端配套程序仍在运行且配对有效时，回来可看最近 50 条通用记录。手机端解除配对或重启程序后清空本次手机记录。重启后请用新的数字码配对，原电脑密钥可继续使用。

<img src="phone-zh.png" width="300" alt="手机页面中的虚构返修提醒与设备测试">

**安全与断开**　电脑扩展的配对和提醒请求仅发往 `http://127.0.0.1:17683`，手机端单独使用电脑私网地址的 17684 端口。默认局域网 HTTP 未加密，只能在可信个人网络启用。请勿在校园网、办公共享网、公共 Wi-Fi 明文配对，也不要把端口映射到互联网。可选自行管理的 HTTPS。详见[启动说明](../companion/START.txt)。多网卡时用 `PAPERWATCH_LAN` 指定本机私网 IPv4 地址。手机连接失败请检查两台设备所在网络、浏览器权限、是否开启局域网访问及防火墙规则。

在电脑扩展里「解除配对」会删除该方式的本机密钥和设置。手机上的「解除配对」会退出当前手机会话。要立即结束所有手机访问，请在配套程序终端按 Ctrl+C。密钥需要更换时停止程序后用 `node start.mjs --lan --rotate` 重新启动，更新扩展中的密钥。提醒只包含类型、时间等必要字段，省略稿号、期刊、标题、投稿网址、登录信息和具体决定。

## 微信只接腾讯官方接口

**没有自己管理的微信服务号，或不确定是否有权限，请保持关闭。** 普通个人微信号无法单独完成这项配置。仅在有权限且符合所选模板用途时启用。

1. 在[微信公众平台](https://mp.weixin.qq.com/)核实自有服务号的模板消息权限、模板、接收人授权及开发者 IP 设置。使用该服务号对应接收人的 OpenID。参考[腾讯云接入说明](https://cloud.tencent.cn/document/product/1301/100187)与[模板消息文档](https://developers.weixin.qq.com/doc/offiaccount/Message_Management/Template_Message_Interface.html)。
2. 在电脑上启动同一个配套程序。只用微信可执行 `node start.mjs`，无需开启局域网访问。首次启动会生成私有配置文件。查看终端打印的文件位置，按 Ctrl+C 停止后再编辑本机的 `wechat.json`。
3. 在该文件中填写 `appId`、`appSecret`、`openId`、`templateId`。按实际审核通过的模板修改 [fields 示例](../companion/wechat.example.json)。左侧键名要换成模板里的字段名，右侧 `event` 表示通用提醒，`time` 为发送时间，`app` 为 PaperWatch。至少保留一个 `event`。核对无误后把 `enabled` 设为 `true`，保存并重启。
4. 在「提醒中心」选择「微信 · 自有服务号」，填电脑配对密钥，保存并开启。点击「发送测试」后在微信核对。保存只检查本地配置状态，发送时由[配套程序](../companion/wechat.mjs)直连 `api.weixin.qq.com` 获取令牌并调用模板消息接口。接口受理不能证明已送达。停用时关闭扩展内该选项，并将配置文件中的 `enabled` 改为 `false` 后重启。

**保密**　配套程序将 `extension.key` 和 `wechat.json` 作为明文保存在系统用户专用目录。请保护本机文件权限。不要在聊天中分享这些文件，也不要截图、同步或上传。手机页面仅在本地保存本次会话凭据和语言偏好。浏览器扩展的凭据另行加密。微信启用后腾讯会收到接口所需的账号、收件和通用模板信息。

## 设置自动登录

1. 在网站正常登录，打开能直接重开的只读作者列表。点扩展图标，保存列表网址和稿件。用「立即查询」核对结果并授权本站。先确认网站允许自动访问和登录。
2. 遇到会话到期时，在同一网站的正常登录页点击扩展图标。保留该页，在十分钟内进入看板的「自动登录」。不要把密码或登录网址粘到稿件资料中。
3. 核对页面上显示的 HTTPS 域名、登录路径、表单提交路径和要跟踪的列表。只在确定可信时输入本站账号和密码，勾选确认，再点「绑定并开启」。同一来源的不同列表可分别绑定，每个列表一个账号，换绑只替换该列表的设置。同一来源的登录失败会阻止该站的其他列表自动尝试。已有会话不会被主动切换，需同时使用多个账号时建议分别使用浏览器配置。
4. 用「立即查询」核对。后台只在匹配所绑定列表和登录表单时尝试登录。必须稳定读到所有目标稿号及可识别状态才自动解除本次登录锁。若出现验证、失败、跳转异常或匹配冲突，先手动核对。需要重试时在设置里选择「允许再试一次」。若检查已暂停，应重新在编辑页勾选定时检查。

**适用范围**　仅支持顶层、同一 HTTPS 来源、单个账号框和当前密码框、明确登录按钮的普通 POST 表单。支持单一且匹配列表路径的返回参数。对单点登录、跨域认证、验证码、双因素验证、已自动填充的表单、内嵌框架及部分脚本驱动页面，请自行登录。不会代办投稿、修回、确认或付款。系统可读稿号和状态并不保证该站可自动登录。详见[逐站验证表](compatibility.md)。

**本机保存**　密码和配对密钥由扩展用本机不可导出的 Web Crypto 密钥加密后写入 IndexedDB。连接状态和稿件记录保存在本浏览器配置中，未单独加密。登录时目标网站会正常接收账号和密码。不要在共享配置中保存登录。能控制浏览器配置的人仍可能使用这些连接。扩展不读取 Cookie，不同步到开发者服务器，不把登录配置和配对密钥写入稿件备份、日历或报告。

在自动登录页选择「删除登录信息」可以移除绑定。删除或改掉使用所绑定列表的最后一条记录时，扩展也会删除其登录信息。撤销站点权限后须重新授权。不要把凭据、配对信息、投稿页面或真实稿件信息发到公开 issue。

## English quick start

**Desktop alerts** are enabled by default. Open Sign-in & alerts → Alert center to configure events, quiet hours and a test. The latest 50 generic events are stored locally. Upgrading in place clears the five old delivery settings, queued events and stored provider keys. Existing accounts at former providers are unaffected.

**Mobile** requires the optional [companion](https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/releases/download/v1.5.0/PaperWatch-Companion-1.5.0.zip) and Node.js 22+ on your computer. Run `node start.mjs --lan` on a trusted private network. Follow the printed URL on your phone, enter the single-use 10-digit code within 10 minutes, then enter the separate `pw1_` key in PaperWatch Mobile in your computer extension. Save and send a test. The phone page checks every four seconds while visible. No lock-screen push. The in-memory feed of up to 50 items clears on unpairing from the phone or restarting the companion. Plain HTTP is unencrypted. Keep ports private. [See connection details and optional TLS](../companion/START.txt).

**WeChat** stays off unless you have your own approved service account, matching message template and authorized recipient. Run `node start.mjs` without --lan for WeChat alone. Stop it to configure the private `wechat.json` file at the printed path. Match the fields to the approved template, set enabled to true and restart. Save the companion key in the WeChat option, send a test and confirm receipt. Only Tencent's official API receives WeChat requests. Protect the computer's plaintext configuration and key files.

**Sign-in** — Save and verify an approved read-only dashboard URL. When the session expires, click the extension icon on the site's normal sign-in page. Keep that tab open and bind it within ten minutes. Verify the HTTPS origin, form action and saved list before entering your account in the extension. Bind only if the site permits it. Bind each list separately, one account per list. A failed login blocks further attempts across the site. Existing sessions are never switched. Use Check now, compare the results and re-enable any paused schedules.

Automatic sign-in requires a matching top-level same-origin HTTPS POST form with one user field, one password field and a clear sign-in button. Complete SSO, challenges, MFA, changed forms and complex login flows manually. Each attempt locks until a stable matching read. Verify manually before allowing another attempt. Deleting the binding or the last record for that list removes the stored login.

**Privacy** — The extension encrypts optional credentials and pairing keys locally with a non-extractable Web Crypto key. They are excluded from backups, calendars and reports. Access to the browser profile can still allow their use. Manuscript records and connection metadata use ordinary local storage. No cookie access or developer relay. Use separate profiles for different accounts.
