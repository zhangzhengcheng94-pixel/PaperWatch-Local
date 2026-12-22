import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
const b = await chromium.launch(
  process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
);
const p = await b.newPage();
for (const size of [16, 32, 48, 128]) {
  const png = await p.evaluate((n) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = n;
    const c = canvas.getContext("2d");
    c.scale(n / 128, n / 128);
    c.fillStyle = "#2343a3";
    c.beginPath();
    c.roundRect(0, 0, 128, 128, 30);
    c.fill();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.roundRect(28, 20, 65, 86, 10);
    c.fill();
    c.lineCap = "round";
    c.strokeStyle = "#2343a3";
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(44, 43);
    c.lineTo(77, 43);
    c.moveTo(44, 60);
    c.lineTo(61, 60);
    c.stroke();
    c.fillStyle = "#97f5d0";
    c.beginPath();
    c.arc(87, 86, 28, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(87, 72);
    c.lineTo(87, 86);
    c.lineTo(98, 92);
    c.stroke();
    return canvas.toDataURL().split(",")[1];
  }, size);
  await writeFile("src/icons/" + size + ".png", Buffer.from(png, "base64"));
}
await b.close();
