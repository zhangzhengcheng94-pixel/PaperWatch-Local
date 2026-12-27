import {
  channels,
  kinds,
  validKey,
  scope,
  defaults,
  textFor,
} from "./channels.js";
export function connections({
  $,
  button,
  node,
  send,
  tx,
  t,
  stamp,
  getCapture,
  records,
  enabled,
}) {
  const dialog = $("linkDialog"),
    pane = $("linkContent"),
    status = $("linkStatus");
  let current = "desktop",
    settings,
    busy = false,
    generation = 0;
  const actions = (...children) => {
    const group = node("div", "", "linkRow");
    group.append(...children);
    return group;
  };
  const label = (text, control) => {
    const el = node("label", "");
    el.append(node("span", text), control);
    return el;
  };
  const input = (id, type = "password") => {
    const el = node("input", "");
    el.id = id;
    el.type = type;
    el.autocomplete = "off";
    el.spellcheck = false;
    el.setAttribute("autocapitalize", "none");
    return el;
  };
  const valueText = (code) =>
    ({
      sent:
        current === "desktop"
          ? tx("已请求本机提醒。", "Desktop alert requested.")
          : current === "phone"
            ? tx(
                "已写入手机端，请在手机上核对。",
                "Added to your phone feed. Check the device.",
              )
            : tx(
                "微信接口已受理，请核对实际收信。",
                "WeChat accepted the request. Check receipt.",
              ),
      limit: tx("操作频繁，请稍后再试。", "Rate limited. Try again later."),
      network: tx(
        "未连接到本机 PaperWatch。请先启动配套程序。",
        "Cannot reach the local PaperWatch companion. Start it first.",
      ),
      notReady:
        current === "phone"
          ? tx(
              "请先开启手机端并完成手机配对。",
              "Enable mobile access and pair your phone first.",
            )
          : tx(
              "请先在本机程序配置有权限的微信服务号。",
              "Configure an eligible WeChat service account in the companion first.",
            ),
      badPair: tx(
        "配对密钥无效，请核对本机程序。",
        "Invalid pairing key. Check the local companion.",
      ),
      rejected: tx(
        "发送失败，请检查本机程序和账号配置。",
        "Request failed. Check your companion and account setup.",
      ),
      vault: tx(
        "无法读取本机密钥，请重新配置。",
        "Local key unavailable. Please pair again.",
      ),
      disabled: tx("请先保存并开启提醒。", "Save and enable alerts first."),
      form: tx(
        "登录页面已改变，请重新点击扩展图标。",
        "Page changed. Click the toolbar icon on the sign-in page again.",
      ),
      saved: tx("设置已保存。", "Settings saved."),
      invalid: tx(
        "请检查输入、提醒类型与时间。",
        "Check the fields, event types and times.",
      ),
    })[code] || t(code);
  function report(code) {
    status.textContent = valueText(code);
    status.className = ["saved", "sent"].includes(code) ? "good" : "bad";
  }
  async function run(action, extra = {}, origin = "") {
    if (busy || !enabled() || !dialog.open) return;
    const view = generation;
    status.className = "";
    status.textContent = tx("正在处理…", "Working…");
    busy = true;
    dialog.setAttribute("aria-busy", "true");
    pane.inert = true;
    let result = "error";
    try {
      if (
        origin &&
        !(await chrome.permissions.request({ origins: [origin + "/*"] }))
      )
        result = "permission";
      else if (view === generation && dialog.open && enabled())
        result = await send("connections", { action, id: current, ...extra });
      if (view !== generation || !dialog.open) return;
      if (action === "test" || result === "saved") await load();
      report(result);
    } catch {
      report("error");
    } finally {
      busy = false;
      pane.inert = false;
      dialog.removeAttribute("aria-busy");
    }
  }
  function logins() {
    const capture = getCapture();
    const site = capture?.login;
    const urls = [
      ...new Set(
        records()
          .filter(
            (p) =>
              !p.archived &&
              p.url &&
              new URL(p.url).origin === site?.origin &&
              (!site.signature.returnPath ||
                new URL(p.url).pathname === site.signature.returnPath),
          )
          .map((p) => p.url),
      ),
    ];
    const rows = Object.entries(settings.login);
    pane.append(
      node("h3", tx("自动登录", "Automatic sign-in")),
      node(
        "p",
        tx(
          "先保存可重复打开的作者列表。需要重新登录时，在同一网站的登录页点击扩展图标，回到这里绑定。只在你授权查询的后台标签页尝试一次。",
          "Save a repeatable author list first. When signed out, click the extension icon on its sign-in page to bind it here. Only one attempt in an approved background check.",
        ),
      ),
    );
    for (const [url, slot] of rows) {
      const box = node("section", "", "linkBox");
      box.append(
        node("strong", slot.origin),
        node("small", slot.url),
        node(
          "p",
          slot.locked
            ? tx(
                "已锁定，先手动核对登录和验证步骤。",
                "Locked. Check your sign-in and verification steps manually.",
              )
            : rows.some(([, s]) => s.origin === slot.origin && s.locked)
              ? tx(
                  "同站另一个列表已锁定，自动登录暂停。",
                  "Another list for this site is locked. Automatic sign-in is on hold.",
                )
              : tx(
                  "已启用，优先复用现有登录。",
                  "Enabled. Existing sessions are used first.",
                ),
        ),
      );
      if (slot.at)
        box.append(
          node("small", tx("上次尝试 ", "Last attempt ") + stamp(slot.at)),
        );
      const tools = actions(
        button(tx("删除登录信息", "Forget login"), () =>
          run("forget", { id: url }),
        ),
      );
      if (slot.locked)
        tools.append(
          button(tx("允许再试一次", "Allow one more attempt"), () =>
            run("unlock", { id: url }),
          ),
        );
      box.append(tools);
      pane.append(box);
    }
    if (!site || !urls.length || Date.now() - capture.at > 600000) {
      const note =
        site && !urls.length
          ? tx("此站还没有保存的作者列表。", "No saved list for this site.")
          : capture?.problem === "login"
            ? tx(
                "此登录页不符合条件。请手动登录。",
                "This sign-in page is ineligible. Sign in manually.",
              )
            : tx(
                "等你在登录页点击扩展图标。",
                "Waiting for a toolbar click on a sign-in page.",
              );
      pane.append(node("div", note, "linkBox"));
    } else {
      const select = node("select", "");
      select.id = "bindURL";
      for (const url of urls) select.append(new Option(url, url));
      const user = input("bindUser", "text"),
        password = input("bindPassword");
      const consent = input("bindConsent", "checkbox");
      const agree = node("label", "", "linkRow");
      agree.append(
        consent,
        tx(
          "已核对域名，网站允许使用自动登录。",
          "I checked the host and the site permits automatic sign-in.",
        ),
      );
      const box = node("section", "", "linkBox");
      const save = button(
        tx("绑定并开启", "Bind and enable"),
        () => {
          if (!consent.checked || !user.value.trim() || !password.value)
            return report("invalid");
          run(
            "bind",
            {
              site: { ...site, at: capture.at },
              url: select.value,
              user: user.value.trim(),
              password: password.value,
            },
            site.origin,
          );
          password.value = "";
        },
        "primary",
      );
      save.id = "bindSave";
      select.onchange = () => {
        save.textContent = settings.login[select.value]
          ? tx("替换此列表的绑定", "Replace list login")
          : tx("绑定并开启", "Bind and enable");
        user.value = password.value = "";
        consent.checked = false;
      };
      select.onchange();
      box.append(
        node("strong", site.origin),
        node("small", site.signature.path + " → " + site.signature.post),
        label(tx("仅用于此列表", "Only for this list"), select),
        label(tx("本站账号", "Site account"), user),
        label(tx("本站密码", "Site password"), password),
        agree,
        save,
      );
      pane.append(box);
    }
    pane.append(
      node(
        "small",
        tx(
          "每个列表单独绑定一个账号。不会切换已有会话。仅支持同源 HTTPS 普通登录表单。验证码、单点登录、多因素验证请手动完成。密码本机加密，能控制浏览器配置的人仍可能使用它。",
          "One account per list. Existing sessions are never switched. Only standard same-origin HTTPS forms. Complete SSO, MFA and challenges manually. Passwords are encrypted locally. Anyone controlling this profile may still use them.",
        ),
      ),
    );
  }
  const fmt = (n) =>
    [Math.floor(n / 60), n % 60]
      .map((x) => String(x).padStart(2, "0"))
      .join(":");
  const minutes = (el) => (el.value ? el.valueAsNumber / 60000 : NaN);
  function push(c) {
    const desktop = c.id === "desktop",
      phone = c.id === "phone";
    const config = (id) =>
      settings.push[id] || (id === "desktop" ? defaults() : null);
    const data = config(c.id);
    const picker = node("select", "");
    picker.id = "linkChannel";
    picker.setAttribute("aria-label", tx("提醒方式", "Alert destination"));
    for (const row of channels)
      picker.append(
        new Option(
          tx(...row.name) + (config(row.id)?.active ? "  ✓" : ""),
          row.id,
        ),
      );
    picker.value = c.id;
    picker.onchange = () => show(picker.value);
    const state = node(
      "strong",
      data?.active ? tx("已开启", "On") : tx("未开启", "Off"),
      data?.active ? "alertOn" : "alertOff",
    );
    const head = actions(picker, state);
    head.classList.add("alertPicker");
    pane.append(head);
    const key = input("pairKey");
    if (desktop) {
      pane.append(
        node(
          "p",
          tx(
            "直接使用浏览器通知。无需账号、手机配对或额外程序。",
            "Uses your browser's notifications. No account, pairing or companion required.",
          ),
        ),
      );
    } else {
      const intro = node("section", "", "linkBox");
      intro.append(
        node(
          "strong",
          tx("仅连接本机 PaperWatch", "Only connects to your own PaperWatch"),
        ),
        node(
          "p",
          phone
            ? tx(
                "在电脑上运行 PaperWatch 配套程序，打开手机端并配对。手机页面打开时接收实时更新，重新打开可查看保留的记录。",
                "Run the companion on your computer and pair the mobile page. Keep it open for live updates or return to read recent alerts.",
              )
            : tx(
                "需要你自己的微信服务号、模板消息权限和接收人授权。仅由配套程序直连腾讯官方接口。没有这些条件请保持关闭。",
                "Requires your own eligible WeChat service account, template and approved recipient. The companion connects directly to Tencent. Otherwise leave this off.",
              ),
        ),
        node(
          "small",
          tx(
            "配套程序只接收提醒类型，不接收稿件内容和投稿账号。",
            "The companion receives event types only, without manuscript or sign-in details.",
          ),
        ),
      );
      pane.append(intro);
      key.maxLength = 48;
      key.placeholder = data
        ? tx("留空保留已配对的密钥", "Leave blank to keep current key")
        : tx(
            "从本机配套程序复制 pw1_ 开头的密钥",
            "Copy the pw1_ key from your local companion",
          );
      pane.append(label(tx("本机配对密钥", "Local pairing key"), key));
      pane.append(
        button(
          tx("查看配对说明 ↗", "Open pairing guide ↗"),
          () =>
            chrome.tabs.create({
              url: "https://github.com/zhangzhengcheng94-pixel/PaperWatch-Local/blob/v1.5.0/docs/connections.md",
            }),
          "providerHelp",
        ),
      );
    }
    if (data?.last)
      pane.append(
        node(
          "small",
          stamp(data.last.at) + " · " + valueText(data.last.status),
        ),
      );
    if (data?.pending.length)
      pane.append(
        node(
          "small",
          tx("免打扰结束后合并发送。", "Digest queued until quiet hours end."),
        ),
      );
    const events = actions();
    const choices = kinds.map((k, i) => {
      const el = input("notify-" + k, "checkbox");
      el.checked = data ? data.events.includes(k) : true;
      const wrap = node("label", "", "linkRow");
      wrap.append(
        el,
        tx(
          ...[
            ["状态变化", "Updates"],
            ["返修期限", "Deadlines"],
            ["检查暂停", "Paused"],
          ][i],
        ),
      );
      events.append(wrap);
      return el;
    });
    const quiet = input("quietEnabled", "checkbox");
    const from = input("quietFrom", "time"),
      to = input("quietTo", "time");
    quiet.checked = !!data?.hours;
    from.value = fmt(data?.hours?.[0] ?? 1320);
    to.value = fmt(data?.hours?.[1] ?? 480);
    const caption = node("label", "", "linkRow");
    caption.append(quiet, tx("免打扰", "Quiet hours"));
    const times = actions(from, tx("至", "to"), to);
    from.setAttribute("aria-label", tx("开始", "From"));
    to.setAttribute("aria-label", tx("结束", "To"));
    quiet.onchange = () => {
      times.hidden = !quiet.checked;
    };
    quiet.onchange();
    pane.append(
      events,
      actions(caption, times),
      node(
        "small",
        tx(
          "按本机时间合并免打扰期间的提醒。测试会立即发出。",
          "Quiet hours use local time and queue one digest. Tests send immediately.",
        ),
      ),
    );
    const save = button(
      tx("保存并开启", "Save and enable"),
      () => {
        const value = key.value.trim();
        const picked = kinds.filter((k, i) => choices[i].checked);
        if (
          (!desktop && (value || !data) && !validKey(value)) ||
          !picked.length ||
          (quiet.checked &&
            (!from.value || !to.value || from.value === to.value))
        )
          return report("invalid");
        run(
          "save",
          {
            key: desktop ? "" : value,
            events: picked,
            hours: quiet.checked ? [minutes(from), minutes(to)] : null,
          },
          desktop ? "" : scope,
        );
        key.value = "";
      },
      "primary",
    );
    save.id = "pushSave";
    const controls = actions(save);
    if (data?.active) {
      const test = button(tx("发送测试", "Send test"), () => run("test"));
      test.id = "pushTest";
      controls.append(
        test,
        button(tx("停用", "Disable"), () => run("disable")),
      );
    }
    if (!desktop && data)
      controls.append(button(tx("解除配对", "Unpair"), () => run("drop")));
    pane.append(controls);
    if (desktop) {
      const list = node("section", "", "alertLog");
      const history = settings.history || [];
      list.append(
        actions(
          node("strong", tx("最近提醒", "Recent alerts")),
          node("small", tx("仅本机 · 最多 50 条", "Local · Latest 50")),
        ),
      );
      if (!history.length)
        list.append(
          node(
            "p",
            tx(
              "状态、期限和暂停提醒会保留在这里。",
              "Status, deadline and paused checks will appear here.",
            ),
          ),
        );
      for (const e of history) {
        const line = node("div", "", "alertLine");
        line.append(
          node("small", stamp(e.at)),
          node("p", textFor([e.kind], tx("zh", "en"))),
        );
        list.append(line);
      }
      pane.append(list);
      if (history.length)
        pane.append(
          button(
            tx("清空提醒记录", "Clear alert history"),
            () => run("clear"),
            "providerHelp",
          ),
        );
    }
  }
  function show(id) {
    current = id;
    pane.replaceChildren();
    status.textContent = "";
    const login = current === "login";
    $("tabLogin").setAttribute("aria-pressed", String(login));
    $("tabPush").setAttribute("aria-pressed", String(!login));
    if (login) logins();
    else push(channels.find((c) => c.id === id));
  }
  async function load() {
    const n = generation;
    const data = await send("connections", { action: "list" });
    if (n !== generation || !dialog.open || !enabled()) return;
    if (!data?.push) return report("error");
    settings = data;
    show(current);
  }
  function open(id) {
    if (!enabled()) return;
    current = id;
    generation++;
    $("tabLogin").onclick = () => {
      if (settings && !busy && current !== "login") show("login");
    };
    $("tabPush").onclick = () => {
      if (settings && !busy && current === "login") show("desktop");
    };
    dialog.showModal();
    load();
  }
  $("connections").onclick = () =>
    open(
      getCapture()?.login
        ? "login"
        : $("connections").dataset.target || "desktop",
    );
  dialog.addEventListener("close", () => {
    generation++;
    settings = null;
    pane.replaceChildren();
    status.textContent = "";
  });
  return open;
}
