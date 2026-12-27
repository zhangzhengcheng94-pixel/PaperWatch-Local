import { channels, kinds, validKeys } from "./channels.js";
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
  let current = "server",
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
      sent: tx(
        "服务端已接收，请在设备上核对。",
        "Accepted by the provider. Verify receipt on your device.",
      ),
      limit: tx("服务端限流，请稍后再试。", "Rate limited. Try again later."),
      network: tx(
        "连接失败或超时，请检查网络。",
        "Connection failed or timed out.",
      ),
      rejected: tx(
        "服务未接收，请核对密钥和订阅。",
        "Request rejected. Check keys and subscription.",
      ),
      vault: tx(
        "无法读取本机密钥，请重新配置。",
        "Local key unavailable. Configure again.",
      ),
      disabled: tx(
        "请先保存并开启通道。",
        "Save and enable this channel first.",
      ),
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
      if (!["permission", "invalid", "form", "error"].includes(result))
        await load();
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
    const data = settings.push[c.id];
    const keys = [];
    const picker = node("select", "");
    picker.id = "linkChannel";
    picker.setAttribute("aria-label", tx("推送服务", "Provider"));
    for (const row of channels)
      picker.append(
        new Option(
          row.name +
            " · " +
            tx(...row.devices) +
            (settings.push[row.id]?.active ? " ✓" : ""),
          row.id,
        ),
      );
    picker.value = c.id;
    picker.onchange = () => show(picker.value);
    pane.append(
      picker,
      node(
        "small",
        c.origin +
          "  ·  " +
          (data?.active ? tx("已开启", "Enabled") : tx("已关闭", "Off")),
      ),
    );
    pane.append(
      button(
        tx("打开服务商官网或说明 ↗", "Open provider site or guide ↗"),
        () => chrome.tabs.create({ url: c.guide }),
        "providerHelp",
      ),
    );
    if (data?.last)
      pane.append(
        node(
          "p",
          stamp(data.last.at) + " · " + valueText(data.last.status),
          "linkBox",
        ),
      );
    if (data?.pending.length)
      pane.append(
        node(
          "small",
          tx("免打扰结束后合并发送。", "Digest queued until quiet hours end."),
        ),
      );
    if (c.id === "ntfy")
      pane.append(
        node(
          "p",
          tx(
            "公开主题知道名字就能订阅。请使用随机主题，在手机订阅同名主题。访问令牌选填。",
            "Anyone with a public topic name can subscribe. Use a random topic and subscribe to it on your phone. Access token optional.",
          ),
        ),
      );
    if (c.id === "server" || c.id === "plus")
      pane.append(
        node(
          "p",
          tx(
            "先在服务商处绑定微信，再填写个人密钥。",
            "Link your WeChat account with the provider, then enter your personal key.",
          ),
        ),
      );
    for (const [i, name] of c.fields.entries()) {
      const el = input("pushKey" + i);
      el.maxLength = 160;
      if (data)
        el.placeholder = tx(
          "全部留空可沿用已保存配置",
          "Leave all fields empty to keep saved keys",
        );
      keys.push(el);
      pane.append(label(name, el));
      if (c.id === "ntfy" && i === 0)
        pane.append(
          button(
            tx("生成并显示新随机主题", "Generate and show new topic"),
            () => {
              el.type = "text";
              el.value = "pw-" + crypto.randomUUID().replaceAll("-", "");
              el.select();
            },
          ),
        );
    }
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
          "仅向所选服务发送通用提示，不含稿件信息。按本机时间，静默期结束后合并提醒。测试会立即发送。",
          "Only generic alerts go to the selected provider. Quiet hours use local time and queue one digest. Tests send immediately.",
        ),
      ),
    );
    const save = button(
      tx("保存并开启", "Save and enable"),
      () => {
        const values = keys.map((el) => el.value.trim());
        const reuse = data && values.every((v) => !v);
        const picked = kinds.filter((k, i) => choices[i].checked);
        if (
          (!reuse && !validKeys(c.id, values)) ||
          !picked.length ||
          (quiet.checked &&
            (!from.value || !to.value || from.value === to.value))
        )
          return report("invalid");
        run(
          "save",
          {
            keys: reuse ? null : values,
            events: picked,
            hours: quiet.checked ? [minutes(from), minutes(to)] : null,
          },
          c.origin,
        );
        keys.forEach((el) => (el.value = ""));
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
    if (data)
      controls.append(button(tx("删除密钥", "Delete keys"), () => run("drop")));
    pane.append(controls);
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
      if (settings && !busy && current === "login") show("server");
    };
    dialog.showModal();
    load();
  }
  $("connections").onclick = () =>
    open(
      getCapture()?.login
        ? "login"
        : $("connections").dataset.target || "server",
    );
  dialog.addEventListener("close", () => {
    generation++;
    settings = null;
    pane.replaceChildren();
    status.textContent = "";
  });
  return open;
}
