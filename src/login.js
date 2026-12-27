// Executed only in Chromium's isolated world in the top document. Registration
// checks structure, never reads an account or a password from a site.
export function loginForm(origin, pin = null, account = null) {
  if (
    top !== window ||
    location.protocol !== "https:" ||
    location.origin !== origin ||
    (navigator.userActivation.hasBeenActive && account)
  )
    return null;
  let returnPath = "";
  const safePath = (url) => {
    const u = new URL(url, location.href);
    if (
      u.origin !== origin ||
      u.username ||
      u.password ||
      u.hash ||
      !/^\/[a-z0-9_.~/-]{0,180}$/i.test(u.pathname) ||
      /(?:reset|register|change[-_]?pass|signup|forgot|oauth|sso\b|saml|ticket|token|verify|captcha|payment|submitrevision|[a-z0-9_-]{36})/i.test(
        u.pathname,
      )
    )
      return "";
    // Allow a single return-to argument only when it is a plain relative
    // list path. Binding verifies it against the user's saved URL.
    if (u.search) {
      const entries = [...u.searchParams];
      if (
        entries.length !== 1 ||
        !/^(?:next|returnurl|returnto|redirect_uri)$/i.test(entries[0][0])
      )
        return "";
      const back = entries[0][1];
      if (
        !/^\/(?!\/)[A-Za-z0-9_./~-]{0,180}$/.test(back) ||
        back.includes("..") ||
        (returnPath && returnPath !== back)
      )
        return "";
      returnPath = back;
    }
    return u.pathname + u.search;
  };
  const path = safePath(location.href);
  if (!path || (pin && pin.path !== path)) return null;
  const visible = (e) =>
    !!e?.getClientRects().length &&
    e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    !e.closest("[hidden],[aria-hidden=true],[inert]");
  const challenge =
    /captcha|one.time.code|verification code|security code|two.factor|authenticator|passkey|验证码|动态码|两步验证|二次验证|短信验证|扫码登录/i;
  if (
    challenge.test(document.title + " " + document.body?.innerText) ||
    document.querySelector(
      '[autocomplete="one-time-code"],[id*="captcha" i],[class*="captcha" i],[src*="captcha" i],[name*="captcha" i],[name*="otp" i],[id*="totp" i],input[autocomplete="new-password"],iframe,base[target]',
    )
  )
    return null;
  const passwords = document.querySelectorAll("input[type=password]");
  if (passwords.length !== 1) return null;
  const secret = passwords[0],
    form = secret.form;
  if (
    !form ||
    !visible(secret) ||
    !form.contains(secret) ||
    form.method !== "post" ||
    !["", "_self"].includes(form.target) ||
    !form.hasAttribute("action") ||
    form.querySelector('[type="file"]')
  )
    return null;
  const post = safePath(form.action);
  if (
    !post ||
    /(?:upload|revise|withdraw|submit|accept|delete|payment|approve|logout|signout)/i.test(
      post.split("?")[0],
    ) ||
    !/log[-_]?in|signin|sign-in|authenticate|session|\/auth\b/i.test(
      post.split("?")[0],
    )
  )
    return null;
  const fields = Array.from(form.elements);
  const users = fields.filter(
    (e) =>
      e.matches("input") && ["text", "email"].includes(e.type) && visible(e),
  );
  const submitters = fields.filter(
    (e) => e.type === "submit" || e.type === "image",
  );
  if (
    users.length !== 1 ||
    submitters.length !== 1 ||
    fields.some(
      (e) =>
        !form.contains(e) ||
        e.type === "image" ||
        e.hasAttribute("formaction") ||
        e.hasAttribute("formtarget") ||
        e.hasAttribute("formmethod"),
    )
  )
    return null;
  if (
    fields.some(
      (e) =>
        e !== users[0] &&
        e !== secret &&
        e !== submitters[0] &&
        visible(e) &&
        !["checkbox", "hidden", "button", "reset"].includes(e.type),
    )
  )
    return null;
  const user = users[0],
    submit = submitters[0];
  if (
    !visible(submit) ||
    !/user|email|login|account|identifier|author|用户名|账号|邮箱/i.test(
      [user.name, user.id, user.autocomplete, user.placeholder].join(" "),
    ) ||
    ![user, secret].every(
      (e) =>
        /^[\w.:[\]$-]{1,80}$/.test(e.name) &&
        !e.readOnly &&
        !e.matches(":disabled"),
    ) ||
    secret.name === user.name ||
    submit.matches(":disabled") ||
    fields.some(
      (e) =>
        e !== user && e !== secret && [user.name, secret.name].includes(e.name),
    )
  )
    return null;
  const caption =
    (submit.tagName === "INPUT"
      ? submit.getAttribute("value")
      : submit.innerText
    )
      ?.replace(/\s+/g, " ")
      .trim() || "";
  if (
    !/^(?:(?:author )?(?:log ?in|sign ?in)(?: as author)?|(?:作者)?登 ?[录陸])$/i.test(
      caption,
    )
  )
    return null;
  const signature = {
    path,
    post,
    usernameField: user.name,
    passwordField: secret.name,
    caption,
    returnPath,
  };
  if (!account) return signature;
  if (
    !pin ||
    Object.keys(signature).some((k) => signature[k] !== pin[k]) ||
    user.matches(":autofill") ||
    secret.matches(":autofill") ||
    user.value ||
    secret.value
  )
    return null;
  // No event handlers or await between the final checks and native submission.
  user.value = account.user;
  secret.value = account.password;
  if (!form.checkValidity()) {
    secret.value = user.value = "";
    return null;
  }
  HTMLFormElement.prototype.requestSubmit.call(form, submit);
  return true;
}

export async function inspect(tabId, origin, documentId) {
  try {
    const [frame] = await chrome.scripting.executeScript({
      target: documentId
        ? { tabId, documentIds: [documentId] }
        : { tabId, frameIds: [0] },
      func: loginForm,
      args: [origin],
    });
    if (frame?.frameId === 0 && frame.documentId && frame.result?.path)
      return {
        origin,
        documentId: frame.documentId,
        tabId,
        signature: frame.result,
      };
  } catch {}
  return null;
}
