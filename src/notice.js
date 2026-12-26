// Only inspect explicitly pasted fields. No clipboard, inbox, attachments or URL handling.
import {
  cleanID,
  formatID,
  candidate,
  normalize,
  validDate,
  stage,
} from "./model.js";
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
export function noticeDate(value) {
  const s = normalize(value).toLowerCase();
  let y, m, d;
  const iso = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(s);
  const chinese = /^(\d{4})年(\d{1,2})月(\d{1,2})日?$/.exec(s);
  const english = /^(\d{1,2})[- ]([a-z]{3,9})[- ,]+(\d{4})$/.exec(s);
  const monthFirst = /^([a-z]{3,9}) (\d{1,2}),? (\d{4})$/.exec(s);
  if (iso) [, y, , m, d] = iso;
  else if (chinese) [, y, m, d] = chinese;
  else if (english || monthFirst) {
    const month = english ? english[2] : monthFirst[1];
    if (
      !/^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/.test(
        month,
      )
    )
      return "";
    m = months.indexOf(month.slice(0, 3)) + 1;
    d = english ? english[1] : monthFirst[2];
    y = (english || monthFirst)[3];
  } else return "";
  const date = [y, String(m).padStart(2, "0"), String(d).padStart(2, "0")].join(
    "-",
  );
  return validDate(date) ? date : "";
}
// An excerpt must supply a standalone status, not surrounding correspondence.
function statusField(v) {
  if (!candidate(v) || v.length > 54 || stage(v) === "other") return "";
  if (!/^[a-zA-Z -]+$/.test(v) && !/^[\u3400-\u9fff]{2,14}$/.test(v)) return "";
  if (
    /\b(?:by|dear|dr|professor|prof|you|we|sincerely|regards|name|for your|requesting|please|from|title|author is|at)\b|教授|先生|女士|尊敬|请您|老师|博士|作者姓名/i.test(
      v,
    )
  )
    return "";
  return v;
}
const keys = {
  id: /^(?:(?:manuscript|ms\.?|article|paper|submission|reference)\s*(?:number|no\.?|id|code|#)|manuscript reference|稿号|稿件编号|稿件号|论文编号|投稿编号|文章编号)$/i,
  status:
    /^(?:(?:(?:editorial|editor|manuscript|current|submission|final) )?(?:decision|status)|决定|处理决定|当前状态|稿件状态|审稿结果|编辑决定|状态|录用决定)$/i,
  due: /^(?:revision (?:due(?: date)?|deadline|due by)|due date|deadline for revision|revise by|修回截止(?:日|日期|时间)?|返修截止(?:日|日期|时间)?|修改截止(?:日|日期)?|截止日期)$/i,
  submitted:
    /^(?:submission date|date submitted|submitted on|投稿日期|投稿日|提交日期)$/i,
};
export function noticeFields(value) {
  if (typeof value !== "string" || value.length > 12000)
    return { error: "noticeInvalid" };
  const out = {};
  for (const raw of value.split(/\r\n?|\n/)) {
    const line = normalize(raw);
    if (
      /^>|^On .{1,100}wrote:|^-{2,}.*(?:original message|原始邮件)/i.test(line)
    )
      return { error: "noticeConflict" };
    const i = line.indexOf(":");
    if (i <= 0 || i > 45) continue;
    const k = Object.keys(keys).find((key) =>
      keys[key].test(line.slice(0, i).trim()),
    );
    if (!k) continue;
    const v = line.slice(i + 1).trim();
    const item =
      k === "id" ? cleanID(v) : k === "status" ? statusField(v) : noticeDate(v);
    if (!item) return { error: "noticeInvalid" };
    if (
      out[k] &&
      (k === "id" ? formatID(out[k]) !== formatID(item) : out[k] !== item)
    )
      return { error: "noticeConflict" };
    out[k] = item;
  }
  if (!out.id || !out.status) return { error: "noticeInvalid" };
  return out;
}
