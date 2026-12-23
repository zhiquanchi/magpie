// Lazy page registration and first-visit import(), against the real Sessions
// page plus a controlled synthetic plugin. Chromium and WebKit.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { test } = require("node:test");
const { chromium, webkit } = require("playwright");

const assets = path.resolve(__dirname, "../assets");
const at = (min) => new Date(Date.now() - min * 60e3).toISOString();

function serve(opts, hits) {
  const sessions = [
    { agent: "claude", id: "s1", cwd: "/work/a", title: "first task", start: at(30), last: at(20), models: [], resume: "claude --resume s1", path: "~/.claude/s1.jsonl", size: 1024, messages: 4, files: 1, deletable: true },
    { agent: "claude", id: "s2", cwd: "/work/a", title: "second task", start: at(50), last: at(40), models: [], resume: "claude --resume s2", path: "~/.claude/s2.jsonl", size: 2048, messages: 5, files: 1, deletable: true },
  ];
  return async (route) => {
    const url = new URL(route.request().url());
    const json = (data) => route.fulfill({ json: data });
    if (url.pathname === "/plugins/sessions/client.js") {
      hits.push(url.search || "");
      if (opts.failNextImport) { opts.failNextImport = false; return route.fulfill({ status: 503, body: "injected module load failure" }); }
      return route.fulfill({ contentType: "text/javascript", body: await fs.readFile(path.join(assets, "plugins/sessions/client.js")) });
    }
    if (url.pathname === "/boot.js") return route.fulfill({ contentType: "text/javascript", body: 'window.bootPrefs = {lang:"en",theme:"light",web:true};' });
    if (url.pathname === "/wails/runtime.js") return route.fulfill({ contentType: "text/javascript", body: "export const Window = {};" });
    if (url.pathname === "/api/state") return json({ agents: [], profiles: [], settings: { lang: "en", theme: "light" } });
    if (url.pathname === "/api/sessions/manage") return json({ agents: [{ agent: "claude", count: sessions.length, deletable: true, name: "Claude Code", icon: "claudecode-color" }], agent: "claude", sessions, terminal: true, trash: [], trashDir: "/tmp" });
    if (url.pathname.startsWith("/api/sessions/")) return json({ hits: [] });
    if (url.pathname === "/api/providers") return json({ providers: [], presets: [], excluded: [], gateway: { running: true, window: true } });
    if (url.pathname === "/api/groups") return json({ groups: [] });
    if (url.pathname === "/api/plugins") return json({ plugins: [] });
    if (url.pathname.startsWith("/api/")) return json({});
    const file = path.join(assets, url.pathname === "/" ? "index.html" : url.pathname);
    const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" }[path.extname(file)] || "application/octet-stream";
    try { await route.fulfill({ body: await fs.readFile(file), contentType: mime }); } catch { await route.fulfill({ status: 404, body: "" }); }
  };
}

for (const [engine, type, launch] of [["chromium", chromium, { channel: "chromium" }], ["webkit", webkit, {}]]) {
  test(`${engine} Sessions lazy: no startup request, loading state, open, repeat and leave cleanup`, async (t) => {
    const hits = [], errors = [];
    const opts = {};
    const browser = await type.launch(launch);
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(60000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", serve(opts, hits));
    await page.goto("http://lazy.test/");
    await page.waitForFunction(() => window.load?.done);
    const bootState = await page.evaluate(() => ({
      hasShell: !!document.getElementById("view-sessions"), inPages: magpie.pages().includes("sessions"), title: magpie.page("sessions")?.title,
    }));
    assert.deepEqual(bootState, { hasShell: true, inPages: true, title: "Sessions" });
    assert.deepEqual(hits, [], "Sessions client requested at startup");

    // Re-register broad route last? Playwright matches newest first, so unregister broad and add a
    // specific delayed client route AFTER re-registering broad.
    await page.unroute("**/*");
    await page.route("**/*", serve(opts, [])); // broad fallback does not serve client.js (handled below)
    await page.route("**/plugins/sessions/client.js*", async (route) => {
      hits.push(new URL(route.request().url()).search || "");
      await new Promise((r) => setTimeout(r, 120)); // enough real time for the loading DOM to paint
      return route.fulfill({ contentType: "text/javascript", body: await fs.readFile(path.join(assets, "plugins/sessions/client.js")) });
    });
    const opened = page.evaluate(() => show("sessions"));
    await page.locator("#view-sessions .lazy-loading").waitFor({ state: "attached" });
    assert.equal(await page.locator("#view-sessions").getAttribute("aria-busy"), "true");
    assert.equal(await page.locator("#view-sessions").isVisible(), true);
    await opened;
    await page.locator("#view-sessions .sm-filter").waitFor();
    assert.equal(await page.locator("#view-sessions").getAttribute("aria-busy"), null);
    assert.deepEqual(hits, [""], "first entry imports client once");

    await page.unroute("**/plugins/sessions/client.js*");
    await page.unroute("**/*");
    await page.route("**/*", serve(opts, hits));
    await page.evaluate(() => { const p = magpie.page("sessions"); window.__disposes = 0; const d = p.dispose; p.dispose = (...a) => { window.__disposes++; return d.apply(p, a); }; });
    await page.evaluate(() => show("agents"));
    await page.waitForFunction(() => document.getElementById("view-agents") && !document.getElementById("view-agents").hidden);
    assert.equal(await page.evaluate(() => window.__disposes), 1, "part.dispose ran on leave");
    await page.evaluate(() => show("sessions"));
    await page.locator("#view-sessions .sm-filter").waitFor();
    await page.evaluate(() => magpie.call("sessions", "relang"));
    assert.deepEqual(hits, [""], "repeat visit and relang reused the imported module");
    assert.deepEqual(errors, []);
  });

  test(`${engine} Sessions lazy: failed import enters error boundary and Try again re-imports`, async (t) => {
    const hits = [], opts = { failNextImport: true };
    const browser = await type.launch(launch);
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(60000);
    await page.route("**/*", serve(opts, hits));
    await page.goto("http://lazy.test/");
    await page.waitForFunction(() => window.load?.done);
    assert.deepEqual(hits, []);
    await page.evaluate(() => show("sessions"));
    await page.locator("#view-sessions .slot-again").waitFor({ timeout: 10000 });
    assert.equal(await page.locator("#view-sessions").getAttribute("aria-busy"), null, "error card clears aria-busy");
    await page.locator("#view-sessions .slot-again").click({ timeout: 10000 });
    await page.locator("#view-sessions .sm-filter").waitFor();
    assert.equal(hits.length, 2, "two module requests: initial failed, retry fresh");
    assert.ok(hits[1].startsWith("?r="), "retry uses a fresh cache-busting URL: " + hits.join(", "));
  });

  test(`${engine} lazyPage API: lazy-only load, config kept, sync dirty, dispose cleans timer/listener/fetch`, async (t) => {
    const browser = await type.launch(launch);
    t.after(() => browser.close());
    const page = await browser.newPage();
    let moduleReqs = 0, failModule = true, releaseHang, hangSeen;
    const hangArrived = new Promise((r) => { hangSeen = r; });
    const hangPromise = new Promise((r) => { releaseHang = r; });
    // Specific routes must be registered AFTER the broad "**/*" route because Playwright matches newest first.
    await page.route("**/*", serve({}, []));
    await page.route("**/virtual-lazy-probe.js*", async (route) => {
      moduleReqs++;
      if (failModule) { failModule = false; return route.fulfill({ status: 503, body: "fail once" }); }
      return route.fulfill({ contentType: "text/javascript", body: `
        window.__probeModuleRuns = (window.__probeModuleRuns || 0) + 1;
        magpie.plugin("lazyprobe", (ctx) => {
          window.__probeConfig = ctx.config.mode || "";
          let timer, ctl, onPing, pings = 0;
          ctx.slots.add("page", {
            key: "lazyprobe", title: "Lazy Probe",
            mount(main) { main.innerHTML = '<div class="probe-ready">ready</div>'; },
            open() {
              window.__probeOpened = (window.__probeOpened || 0) + 1;
              window.__probeTick = 0; window.__probePings = 0;
              timer = setInterval(() => window.__probeTick++, 15);
              onPing = () => { window.__probePings++; }; window.addEventListener("probe-ping", onPing);
              ctl = new AbortController();
              window.__probeSignal = ctl.signal;
              fetch("/virtual-hang", { signal: ctl.signal }).then(() => window.__probeFetch = "resolved", (e) => window.__probeFetch = e.name);
            },
            dirty() { return true; },
            dispose() {
              window.__probeDisposed = (window.__probeDisposed || 0) + 1;
              clearInterval(timer); window.removeEventListener("probe-ping", onPing); ctl?.abort();
            },
          });
        });
      ` });
    });
    await page.route("**/virtual-hang", async (route) => { hangSeen(); await hangPromise; await route.fulfill({ body: "late" }).catch(() => {}); });

    await page.goto("http://lazy.test/");
    await page.waitForFunction(() => window.load?.done);
    await page.evaluate(() => {
      magpie.lazyPage({ id: "lazyprobe", key: "lazyprobe", title: "Lazy Probe", src: "virtual-lazy-probe.js" }, () => import("/virtual-lazy-probe.js"));
      magpie.configure("lazyprobe", { mode: "preloaded" });
      magpie.call("lazyprobe", "render"); magpie.call("lazyprobe", "relang");
      magpie.call("lazyprobe", "dirty"); magpie.call("lazyprobe", "leave");
    });
    assert.equal(moduleReqs, 0, "background hooks imported a lazy module");
    await page.evaluate(() => magpie.call("lazyprobe", "open"));
    await page.evaluate(() => { document.getElementById("view-lazyprobe").hidden = false; });
    await page.locator("#view-lazyprobe .slot-again").waitFor({ timeout: 10000 });
    assert.equal(moduleReqs, 1);

    await page.locator("#view-lazyprobe .slot-again").click({ timeout: 10000 });
    await page.locator("#view-lazyprobe .probe-ready").waitFor({ timeout: 10000 });
    await hangArrived;
    const state = await page.evaluate(() => ({
      runs: window.__probeModuleRuns, cfg: window.__probeConfig, opened: window.__probeOpened,
      dirtySync: magpie.call("lazyprobe", "dirty"), isPromise: !!magpie.call("lazyprobe", "dirty")?.then,
    }));
    assert.deepEqual(state, { runs: 1, cfg: "preloaded", opened: 1, dirtySync: true, isPromise: false });

    // Prove listener and timer are active before leaving, then inert after dispose.
    const active = await page.evaluate(async () => {
      const t0 = window.__probeTick; window.dispatchEvent(new Event("probe-ping"));
      await new Promise((r) => setTimeout(r, 60));
      return { ticked: window.__probeTick > t0, heard: window.__probePings };
    });
    assert.ok(active.ticked && active.heard === 1, "synthetic page resources were live before leave");

    await page.evaluate(() => { magpie.call("lazyprobe", "leave"); });
    await page.waitForFunction(() => window.__probeFetch === "AbortError");
    const cleaned = await page.evaluate(async () => {
      const t0 = window.__probeTick, p0 = window.__probePings;
      window.dispatchEvent(new Event("probe-ping"));
      await new Promise((r) => setTimeout(r, 70));
      return { disposed: window.__probeDisposed, aborted: window.__probeSignal.aborted, sameTick: window.__probeTick === t0, samePings: window.__probePings === p0 };
    });
    assert.deepEqual(cleaned, { disposed: 1, aborted: true, sameTick: true, samePings: true }, "timer, listener and in-flight fetch all stopped");

    releaseHang();
    await page.evaluate(() => magpie.call("lazyprobe", "open"));
    await page.waitForFunction(() => window.__probeOpened === 2);
    assert.equal(moduleReqs, 2, "second visit reused already-loaded implementation");
  });
}
