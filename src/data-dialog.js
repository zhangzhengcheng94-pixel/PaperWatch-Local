import { dateKey } from "./model.js";
import {
  encryptBackup,
  decryptBackup,
  maxBytes,
  planRestore,
} from "./transfer.js";
import { report } from "./agenda.js";

export function dataDialog({ $, t, tx, send, tell, selection, enabled }) {
  const dialog = $("dataDialog");
  const modes = ["backup", "restore", "report"];
  let mode,
    preview,
    iteration = 0;
  const note = (s) => {
    $("dataNote").textContent = s;
  };
  function reset(clear = true) {
    iteration++;
    preview = null;
    $("dataPreview").replaceChildren();
    if (clear) {
      $("phrase").value = $("again").value = $("backupFile").value = "";
      $("identified").checked = false;
    }
    $("dataRun").disabled = false;
    note("");
  }
  function switchMode(next, clear = true) {
    reset(clear);
    mode = next;
    for (const k of modes)
      $(k + "Mode").setAttribute("aria-pressed", String(mode === k));
    $("portable").hidden = mode === "report";
    $("againField").hidden = mode !== "backup";
    $("fileField").hidden = mode !== "restore";
    $("reportFields").hidden = mode !== "report";
    $("dataRun").textContent = t(
      { backup: "createFile", restore: "decodeFile", report: "saveReport" }[
        mode
      ],
    );
    const view = selection();
    if (mode === "backup" || mode === "report") {
      const n = mode === "backup" ? view.total : view.keys.length;
      note(
        n
          ? tx("共 " + n + " 篇", n + " paper" + (n === 1 ? "" : "s"))
          : t(mode === "backup" ? "noBackup" : "noReport"),
      );
      $("dataRun").disabled = !n;
    }
  }
  for (const k of modes) $(k + "Mode").onclick = () => switchMode(k);
  $("backupFile").onchange = $("phrase").oninput = () => {
    if (mode === "restore") switchMode(mode, false);
  };
  dialog.addEventListener("close", () => reset());
  $("dataTools").onclick = () => {
    if (!enabled()) return;
    switchMode(selection().total ? "backup" : "restore");
    dialog.showModal();
  };
  function download(body, suffix, type) {
    const a = document.createElement("a");
    const file = URL.createObjectURL(new Blob([body], { type }));
    a.href = file;
    a.download = "PaperWatch-" + dateKey() + suffix;
    a.click();
    setTimeout(() => URL.revokeObjectURL(file), 30000);
    dialog.close();
    tell(t("readyFile"));
  }
  $("dataRun").onclick = async () => {
    if (!enabled() || !dialog.open) return;
    const run = ++iteration;
    const active = () => run === iteration && dialog.open && enabled();
    const pass = $("phrase").value;
    const file = $("backupFile").files[0];
    if (
      mode !== "report" &&
      !preview &&
      (pass.trim().length < 12 ||
        (mode === "backup" && pass !== $("again").value))
    ) {
      note(t("wrongPhrase"));
      return;
    }
    $("dataRun").disabled = true;
    note(t("working"));
    let block = false;
    try {
      const { paperwatch: s } = await chrome.storage.local.get("paperwatch");
      if (!active() || s?.mask) return;
      const local = s?.papers || [];
      const view = selection();
      if (mode === "report") {
        const papers = new Map(local.map((p) => [p.key, p]));
        const list = view.keys.map((k) => papers.get(k));
        if (
          !list.length ||
          list.some((p, i) => !p || p.version !== view.versions[i])
        ) {
          note(t("stale"));
          return;
        }
        download(
          report(list, view.en, $("identified").checked),
          ".md",
          "text/markdown;charset=utf-8",
        );
      } else if (mode === "backup") {
        if (!local.length) {
          note(t("noBackup"));
          return;
        }
        const blob = await encryptBackup(local, pass);
        if (active()) download(blob, ".pwl", "application/octet-stream");
      } else if (!preview) {
        if (!file || !file.size || file.size > maxBytes)
          throw new Error("file");
        const records = await decryptBackup(
          new Uint8Array(await file.arrayBuffer()),
          pass,
        );
        if (!active()) return;
        $("phrase").value = "";
        const { additions, skipped } = planRestore(local, records);
        preview = additions;
        const a = additions.length,
          b = skipped.length;
        note(
          tx(
            "新增 " + a + " 篇，跳过 " + b + " 篇重复记录。",
            "Add " + a + ", skip " + b + " duplicates.",
          ),
        );
        const box = $("dataPreview");
        for (const p of [...additions, ...skipped].slice(0, 50)) {
          const row = document.createElement("div");
          row.textContent =
            (skipped.includes(p) ? tx("跳过", "Skip") : tx("新增", "Add")) +
            "  ·  " +
            p.journal +
            "  /  " +
            p.id;
          box.append(row);
        }
        if (a + b > 50)
          box.append(tx("仅预览前 50 篇", "Preview limited to 50 papers"));
        $("dataRun").textContent = t("addRecords");
        block = !a;
      } else {
        const result = await send("restore", { records: preview });
        if (!active()) return;
        if (result !== "restored") {
          switchMode("restore");
          note(t(result));
          return;
        }
        dialog.close();
        tell(t(result));
      }
    } catch {
      if (active()) note(t("badFile"));
    } finally {
      if (active()) $("dataRun").disabled = block;
    }
  };
}
