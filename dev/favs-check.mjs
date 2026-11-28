// فحص المفضلة محليًا (سكرين شوت فقط)
import { spawn } from "node:child_process";
import { writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9337;
const profile = await mkdtemp(join(tmpdir(), "misk-favs-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = "";
for (let i = 0; i < 60; i += 1) {
  try {
    wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl;
    break;
  } catch {
    await sleep(250);
  }
}
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => {
  ws.addEventListener("open", res, { once: true });
  ws.addEventListener("error", rej, { once: true });
});
let nextId = 1;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
  }
});
const send = (method, params = {}, sid) => {
  const id = nextId++;
  const payload = { id, method, params };
  if (sid) payload.sessionId = sid;
  ws.send(JSON.stringify(payload));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
};
const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
const call = (m, p) => send(m, p, sessionId);
await call("Page.enable");
await call("Runtime.enable");
async function evaluate(expression) {
  const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function shot(name) {
  const result = await call("Page.captureScreenshot", { format: "png" });
  await writeFile(`dev/${name}.png`, Buffer.from(result.data, "base64"));
  console.log(`${name}.png`);
}

await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await call("Page.navigate", { url: "http://127.0.0.1:5173/" });
await sleep(3000);
await evaluate(`localStorage.removeItem("misk-favs-v1"); location.reload()`);
await sleep(3000);

console.log(
  "favs:",
  await evaluate(`(() => {
    const btns = [...document.querySelectorAll(".fav-btn")];
    btns[0].click();
    btns[1].click();
    return btns.length;
  })()`),
);
await sleep(500);
await evaluate(`document.querySelector('.top-actions button[title="المفضلة"]').click()`);
await sleep(700);
await shot("favs-1-list");
console.log(
  "drawer items:",
  await evaluate(`document.querySelectorAll(".drawer .cart-item").length`),
);
await evaluate(`document.querySelector(".drawer .cart-item .btn-gold").click()`);
await sleep(500);
console.log(
  "cart after add:",
  await evaluate(`JSON.parse(localStorage.getItem("misk-cart-v1") || "[]").length`),
);
await evaluate(`document.querySelector(".drawer .cart-item .icon-action.danger").click()`);
await sleep(500);
await shot("favs-2-after-remove");
console.log(
  "favs stored:",
  await evaluate(`localStorage.getItem("misk-favs-v1")`),
);

ws.close();
chrome.kill();
