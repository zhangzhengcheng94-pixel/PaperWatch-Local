import { contextURL } from "./portals.js";
import { sheet, inspectRows } from "./intake.js";
import { formatID, matching, dateKey } from "./model.js";
import { readCounts } from "./reviews.js";

export function intakeDialog({
  $,
  t,
  tx,
  node,
  send,
  tell,
  records,
  complete,
}) {
  const dialog = $("intakeDialog");
  let candidates = [],
    original = null;
  function clear() {
    candidates = [];
    original = null;
    $("sheet").value = $("commonJournal").value = $("commonDate").value = "";
    $("keepURL").checked = false;
    $("intakeRows").replaceChildren();
    $("intakeNote").textContent = "";
    $("intakeSave").disabled = true;
  }
  dialog.addEventListener("close", clear);
  function review() {
    const box = $("intakeRows");
    const selected = [];
    if (original) {
      [...box.children].forEach((line, i) => {
        if (!line.querySelector("input").checked) return;
        const [journal, submitted] = line.querySelectorAll(
          'input:not([type="checkbox"])',
        );
        selected.push({
          ...candidates[i],
          journal: journal.value,
          submitted: submitted.value,
          url: $("keepURL").checked ? original.url : "",
          origin: contextURL(original) || original.origin,
          fromPage: true,
        });
      });
    } else selected.push(...sheet($("sheet").value));
    const inspected = inspectRows(records(), selected);
    let n = 0;
    if (!original) box.replaceChildren();
    let index = 0;
    for (const result of inspected) {
      const { paper, status, problem } = result;
      const check = problem
        ? problem === "duplicate"
          ? tx("重复", "Duplicate")
          : tx("核对字段", "Check fields")
        : tx("可新增", "Ready");
      if (!problem) n++;
      if (original) {
        const line = [...box.children].filter(
          (r) => r.querySelector("input").checked,
        )[index];
        line.querySelector("small").textContent = check;
        line.classList.toggle("issue", !!problem);
      } else {
        const line = node("div", "", "pastedRow" + (problem ? " issue" : ""));
        line.append(
          node(
            "span",
            [
              index + 1,
              paper.journal,
              paper.id,
              status,
              paper.submitted,
              paper.due,
              paper.title,
            ]
              .filter(Boolean)
              .join(" · "),
          ),
          node("small", check),
        );
        box.append(line);
      }
      index++;
    }
    if (original)
      for (const line of box.children)
        if (!line.querySelector("input").checked) {
          line.querySelector("small").textContent = "";
          line.classList.remove("issue");
        }
    $("intakeSave").disabled = !n || n !== selected.length;
    $("intakeNote").textContent = selected.length
      ? tx(
          "可新增 " + n + " / " + selected.length + " 篇",
          n + " of " + selected.length + " ready",
        )
      : t(original ? "pickRows" : "pasteRows");
    return selected;
  }
  function open(capture = null) {
    clear();
    original = capture;
    $("fromTable").hidden = !original;
    $("fromSheet").hidden = !!original;
    $("keepField").hidden = !original?.url;
    if (original) {
      const seen = new Set();
      for (const r of original.rows) {
        const k = formatID(r.id);
        if (seen.has(k) || !matching(original.rows, r.id)) continue;
        seen.add(k);
        candidates.push({
          id: r.id,
          status: r.status,
          counts: readCounts(original.rows, formatID, r.id),
        });
        const row = node("div", "", "pickedRow");
        const select = node("input"),
          journal = node("input"),
          submitted = node("input");
        select.type = "checkbox";
        const identity = node("label", "", "inline");
        identity.append(select, node("span", r.id + " · " + r.status));
        journal.maxLength = 110;
        journal.placeholder = t("journal");
        journal.setAttribute("aria-label", r.id + " " + t("journal"));
        submitted.type = "date";
        submitted.max = dateKey();
        submitted.setAttribute("aria-label", r.id + " " + t("submitted"));
        row.append(identity, journal, submitted, node("small"));
        $("intakeRows").append(row);
        if (candidates.length === 100) break;
      }
    }
    $("commonDate").max = dateKey();
    review();
    dialog.showModal();
  }
  $("applyCommon").onclick = () => {
    for (const line of $("intakeRows").children) {
      const [pick, journal, submitted] = line.querySelectorAll("input");
      if (!pick.checked) continue;
      if (!journal.value) journal.value = $("commonJournal").value;
      if (!submitted.value) submitted.value = $("commonDate").value;
    }
    review();
  };
  $("sheet").oninput = $("intakeRows").oninput = $("keepURL").onchange = review;
  $("sheetDemo").onclick = () => {
    $("sheet").value =
      "Example Reports\tEX-151\tUnder Review\t2026-01-05\t\tProject A\nJournal B\tEX-152\tMinor Revision\t2026-02-10\t" +
      dateKey() +
      "\tProject B";
    review();
  };
  $("intakeSave").onclick = async () => {
    const records = review();
    if ($("intakeSave").disabled || !dialog.open) return;
    $("intakeSave").disabled = true;
    const result = await send("intake", { records });
    if (result !== "saved") {
      review();
      $("intakeNote").textContent = t(result);
      return;
    }
    const captured = !!original;
    dialog.close();
    complete(captured);
    tell(t(result));
  };
  $("bulk").onclick = () => open();
  return open;
}
