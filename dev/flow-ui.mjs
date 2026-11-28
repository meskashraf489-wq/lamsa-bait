// UI flow check: add to cart -> checkout form -> submit -> success (mobile viewport).
import { spawn } from "node:child_process";
import { writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9336;
const profile = await mkdtemp(join(tmpdir(), "misk-flow-"));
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
await sleep(3500);
await evaluate(`localStorage.removeItem("misk-cart-v1"); location.reload()`);
await sleep(3500);

// 1. add first product
const added = await evaluate(`(() => { const b = document.querySelector(".add-btn"); if (!b) return "no-add-btn"; b.click(); return "ok"; })()`);
console.log("add:", added);
await sleep(700);
await evaluate(`document.querySelector('.top-actions button[title="السلة"]').click()`);
await sleep(900);
await shot("flow-1-cart");

// 2. continue to form
console.log("to-form:", await evaluate(`(() => {
  const b = [...document.querySelectorAll(".drawer .btn")].find((x) => x.textContent.includes("إتمام الطلب"));
  if (!b) return "no-btn";
  b.click();
  return "ok";
})()`));
await sleep(800);
await shot("flow-2-form");

// 3. fill and submit
const filled = await evaluate(`(() => {
  const setVal = (el, val) => {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, val);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  setVal(document.querySelector("#co-name"), "عميل تجربة");
  setVal(document.querySelector("#co-phone"), "01098765432");
  setVal(document.querySelector("#co-address"), "الجيزة، الهرم، شارع العريش، عمارة 12، الدور 3");
  setVal(document.querySelector("#co-notes"), "يتصل قبل التوصيل");
  return "ok";
})()`);
console.log("fill:", filled);
await sleep(400);
await shot("flow-3-form-filled");

console.log("submit:", await evaluate(`(() => {
  const form = document.querySelector(".drawer form");
  const b = form && form.querySelector('button[type="submit"]');
  if (!b) return "no-submit";
  b.click();
  return "ok";
})()`));
await sleep(2200);
await shot("flow-4-success");
console.log("success text:", await evaluate(`document.querySelector(".order-success")?.innerText || document.querySelector(".form-error")?.innerText || "none"`));

ws.close();
chrome.kill();
