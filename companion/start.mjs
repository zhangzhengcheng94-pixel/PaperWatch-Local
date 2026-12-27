import { networkInterfaces, homedir } from "node:os";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  chmodSync,
} from "node:fs";
import { join } from "node:path";
import { start, newKey } from "./server.mjs";

const path =
  process.env.PAPERWATCH_DATA ||
  join(
    process.env.LOCALAPPDATA ||
      (process.platform === "darwin"
        ? join(homedir(), "Library", "Application Support")
        : join(homedir(), ".local", "share")),
    "PaperWatch-Companion",
  );
function lan() {
  const networks = Object.values(networkInterfaces())
    .flat()
    .filter(
      (x) =>
        !x.internal &&
        x.family === "IPv4" &&
        /^(10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(x.address),
    )
    .map((x) => x.address);
  if (
    process.env.PAPERWATCH_LAN &&
    networks.includes(process.env.PAPERWATCH_LAN)
  )
    return process.env.PAPERWATCH_LAN;
  if (networks.length === 1 && !process.env.PAPERWATCH_LAN) return networks[0];
  console.error(
    "请选择当前可信私网的电脑 IPv4 地址，把 PAPERWATCH_LAN 设为其中一个地址后重启。",
    networks.join("  "),
  );
  throw new Error("lan");
}
async function run() {
  if (Number(process.versions.node.split(".")[0]) < 22) throw new Error("node");
  const mobile = process.argv.includes("--lan");
  const phoneAddress = mobile ? lan() : null;
  mkdirSync(path, { recursive: true, mode: 0o700 });
  const keyFile = join(path, "extension.key"),
    configFile = join(path, "wechat.json");
  if (!existsSync(keyFile) || process.argv.includes("--rotate"))
    writeFileSync(keyFile, newKey(), { mode: 0o600 });
  if (!existsSync(configFile))
    writeFileSync(
      configFile,
      readFileSync(new URL("./wechat.example.json", import.meta.url)),
      { mode: 0o600 },
    );
  if (process.platform !== "win32") {
    chmodSync(path, 0o700);
    chmodSync(keyFile, 0o600);
    chmodSync(configFile, 0o600);
  }
  const key = readFileSync(keyFile, "utf8").trim();
  const wechatConfig = JSON.parse(readFileSync(configFile, "utf8"));
  let cert;
  if (
    mobile &&
    (process.env.PAPERWATCH_TLS_CERT ||
      process.env.PAPERWATCH_TLS_KEY ||
      process.env.PAPERWATCH_TLS_HOST)
  ) {
    if (!process.env.PAPERWATCH_TLS_CERT || !process.env.PAPERWATCH_TLS_KEY)
      throw new Error("tls");
    cert = {
      cert: readFileSync(process.env.PAPERWATCH_TLS_CERT),
      key: readFileSync(process.env.PAPERWATCH_TLS_KEY),
      host: process.env.PAPERWATCH_TLS_HOST?.toLowerCase(),
    };
    if (cert.host && !/^[a-z0-9.-]+$/i.test(cert.host)) throw new Error("tls");
  }
  const service = await start({ key, phoneAddress, cert, wechatConfig });
  console.log("\nPaperWatch · 提醒配套程序\n");
  console.log("电脑扩展配对密钥（只复制到本机扩展，请勿分享或截图）\n" + key);
  if (mobile) {
    if (!cert)
      console.warn(
        "\n当前为未加密的局域网模式，仅限可信私网，请勿把端口开放到互联网。",
      );
    console.log(
      "\n在同一网络的手机浏览器中打开 " +
        (cert ? "https" : "http") +
        "://" +
        (cert?.host || phoneAddress) +
        ":" +
        service.phonePort +
        "/",
    );
    console.log("手机一次性配对码（10 分钟有效） " + service.code);
  } else console.log("手机访问已关闭。需要时在可信私网中用 --lan 启动。");
  console.log(
    "微信服务号 " +
      (wechatConfig.enabled === true
        ? "已配置，请在扩展内按需测试"
        : "未启用") +
      "\n本机配置 " +
      configFile,
  );
  console.log("\n关闭窗口或按 Ctrl+C 停止。");
  const stop = async () => {
    await service.close();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
run().catch((e) => {
  console.error(
    e.code === "EADDRINUSE"
      ? "端口已被使用，请检查是否已启动。"
      : e.message === "node"
        ? "需要 Node.js 22 或更新版本。"
        : "无法启动，请检查网络与配置文件。没有发送消息。",
  );
  process.exitCode = 1;
});
