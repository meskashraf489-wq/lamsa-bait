// UI verification helper: drives headless Chrome over CDP to capture
// admin and storefront states. Local-only, never part of the deployed site.
import { spawn } from "node:child_process";
import { writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9333;
const BASE = "http://127.0.0.1:5173/";
const TOKEN = process.argv[2] || "";

const profile = await mkdtemp(join(tmpdir(), "misk-cdp-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    "--window-size=1440,900",
    "about:blank",
  ],
  { stdio: "ignore" },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let wsUrl = "";
for (let i = 0; i < 60; i += 1) {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
    wsUrl = (await res.json()).webSocketDebuggerUrl;
    break;
  } catch {
    await sleep(250);
  }
}
if (!wsUrl) throw new Error("chrome remote debugging unavailable");

const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

let nextId = 1;
const pending = new Map();
ws.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});

function send(method, params = {}, sessionId) {
  const id = nextId++;
  const payload = { id, method, params };
  if (sessionId) payload.sessionId = sessionId;
  ws.send(JSON.stringify(payload));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
const call = (method, params) => send(method, params, sessionId);

await call("Page.enable");
await call("Runtime.enable");

async function evaluate(expression) {
  const result = await call("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text + " " + (result.exceptionDetails.exception?.description || ""));
  }
  return result.result.value;
}

async function viewport(width, height, mobile = false) {
  await call("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile,
  });
}

async function goto(url) {
  await call("Page.navigate", { url });
  await sleep(1400);
  for (let i = 0; i < 40; i += 1) {
    const ready = await evaluate("document.readyState");
    if (ready === "complete") break;
    await sleep(250);
  }
  await sleep(900);
}

async function shot(name) {
  const metrics = await call("Page.getLayoutMetrics");
  const size = metrics.cssContentSize || metrics.contentSize;
  const width = Math.ceil(size.width);
  const height = Math.ceil(size.height);
  const result = await call("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width, height, scale: 1 },
  });
  await writeFile(`dev/${name}.png`, Buffer.from(result.data, "base64"));
  console.log(`${name}.png ${width}x${height}`);
}

async function login() {
  await goto(BASE);
  await evaluate(`localStorage.setItem("misk-admin-token", ${JSON.stringify(TOKEN)})`);
}

async function clickTab(label) {
  const clicked = await evaluate(`(() => {
    const btn = [...document.querySelectorAll(".admin-tabs [role=tab], .admin-tabs button")]
      .find((el) => el.textContent.includes(${JSON.stringify(label)}));
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`tab not found: ${label}`);
  await sleep(900);
}

// 1. storefront desktop
await viewport(1440, 900);
await goto(BASE);
await sleep(1200);
await shot("shot-store-desktop");

// 2. cart drawer desktop
const firstProduct = await evaluate(`(async () => {
  const res = await fetch("/functions/v1/app/api/store");
  const data = await res.json();
  const list = Array.isArray(data.products) ? data.products : [];
  return list[0] ? list[0].id : null;
})()`);
if (firstProduct) {
  await evaluate(`localStorage.setItem("misk-cart-v1", JSON.stringify([{ id: ${JSON.stringify(firstProduct)}, qty: 2 }]))`);
  await goto(BASE);
  await evaluate(`document.querySelector('.top-actions .icon-button').click()`);
  await sleep(900);
  await shot("shot-cart-desktop");
}

// 3. admin orders desktop
if (TOKEN) {
  await login();
  await goto(BASE + "#/admin");
  await sleep(1600);
  await shot("shot-admin-orders");
  await clickTab("المنتجات");
  await shot("shot-admin-products");
  await clickTab("الإعدادات");
  await shot("shot-admin-settings");
}

// 4. storefront mobile
await viewport(390, 844, true);
await evaluate(`localStorage.removeItem("misk-cart-v1")`);
await goto(BASE);
await shot("shot-store-mobile");

ws.close();
chrome.kill();
