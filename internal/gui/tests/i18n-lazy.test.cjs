// No frontend network or backend needed: checks real index/core/dictionary
// execution and network requests in Chromium and WebKit.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { test } = require("node:test");
const { chromium, webkit } = require("playwright");
const { strings } = require("./strings.cjs");

const assets = path.resolve(__dirname, "../assets");
const { I18N } = strings();
const coreDicts = new Set(["/js/i18n/zh.js", "/js/i18n/zh-TW.js", "/js/i18n/ja.js", "/js/i18n/de.js", "/js/i18n/ko.js"]);
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };

function serve(lang, inject, dictHits, extraState = {}) {
  let settings = { lang, theme: "light" };
  return async (route) => {
    const req = route.request(), url = new URL(req.url());
    const json = (data) => route.fulfill({ json: data });
    if (coreDicts.has(url.pathname)) dictHits.push(url.pathname.slice("/js/i18n/".length, -3));
    if (url.pathname === "/boot.js") return route.fulfill({ contentType: "text/javascript", body: `window.bootPrefs = {lang:${JSON.stringify(lang)},theme:"light",web:true};` });
    if (url.pathname === "/wails/runtime.js") return route.fulfill({ contentType: "text/javascript", body: "export const Window = {};" });
    if (url.pathname === "/api/state") return json({ agents: [], profiles: [], settings: { ...settings, ...extraState }, ...extraState });
    if (url.pathname === "/api/settings") {
      if (req.method() === "POST") settings = { ...settings, ...JSON.parse(req.postData() || "{}") };
      return json(settings);
    }
    if (url.pathname === "/api/providers") return json({ providers: [], presets: [], excluded: [], gateway: { running: true, window: true } });
    if (url.pathname === "/api/groups") return json({ groups: [] });
    if (url.pathname === "/api/plugins") return json({ plugins: [] });
    if (url.pathname.startsWith("/api/")) return json({});
    const file = path.join(assets, url.pathname === "/" ? "index.html" : url.pathname);
    let body = await fs.readFile(file);
    if (url.pathname === "/" || url.pathname === "/index.html") {
      let html = body.toString();
      if (inject && lang !== "en") {
        // Production api.go injects this exact tag after versionedPage; here
        // paths are unversioned and served from disk.
        html = html.replace('<script src="js/i18n/core.js"></script>',
          `<script src="js/i18n/core.js"></script><script src="js/i18n/${lang}.js"></script>`);
      }
      body = Buffer.from(html);
    }
    await route.fulfill({ body, contentType: mime[path.extname(file)] || "text/plain" });
  };
}

for (const [engine, browserType, launch] of [["chromium", chromium, { channel: "chromium" }], ["webkit", webkit, {}]]) {
  for (const lang of ["en", "zh", "zh-TW", "ja", "de", "ko"]) {
    test(`${engine} ${lang}: startup loads only its dictionary and t() is synchronous`, async (t) => {
      const hits = [];
      const browser = await browserType.launch(launch);
      t.after(() => browser.close());
      const page = await browser.newPage();
      await page.route("**/*", serve(lang, true, hits));
      await page.goto("http://i18n.test/");
      await page.waitForFunction((l) => document.documentElement.lang === ({ zh: "zh-CN", "zh-TW": "zh-TW", ja: "ja-JP", de: "de-DE", ko: "ko-KR" }[l] || "en"), lang);
      const probe = await page.evaluate(() => ({ translated: t("disabled"), fallback: t("Missing probe 7f3a"), sync: typeof t("disabled") === "string" }));
      assert.equal(probe.translated, I18N[lang]?.["disabled"] ?? "disabled");
      assert.equal(probe.fallback, "Missing probe 7f3a");
      assert.ok(probe.sync);
      assert.deepEqual(hits, lang === "en" ? [] : [lang], `${lang} dictionary requests`);
    });
  }

  test(`${engine}: dev/uninjected non-English HTML still has dictionary before app.js`, async (t) => {
    const hits = [];
    const browser = await browserType.launch(launch);
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.route("**/*", serve("zh", false, hits));
    await page.goto("http://i18n.test/");
    await page.waitForFunction(() => document.documentElement.lang === "zh-CN");
    assert.deepEqual(hits, ["zh"]);
    assert.equal(await page.evaluate(() => t("disabled")), I18N.zh["disabled"]);
  });

  test(`${engine}: language menu dynamically imports target once and updates UI/plugin strings`, async (t) => {
    const hits = [];
    const browser = await browserType.launch(launch);
    t.after(() => browser.close());
    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await page.route("**/*", serve("en", true, hits));
    await page.goto("http://i18n.test/");
    await page.waitForFunction(() => window.load?.done);
    await page.evaluate(() => show("settings"));
    const pick = async (nativeName, id) => {
      await page.locator("#langPick").click();
      await page.getByText(nativeName, { exact: true }).last().click();
      await page.waitForFunction((code) => {
        const tag = ({ zh: "zh-CN", "zh-TW": "zh-TW", ja: "ja-JP", de: "de-DE", ko: "ko-KR" })[code] || "en";
        return document.documentElement.lang === tag;
      }, id);
    };
    await pick("日本語", "ja");
    assert.deepEqual(hits, ["ja"], "ja dynamically imported once on first switch");
    const jaState = await page.evaluate(() => ({
      sync: t("disabled"), label: document.querySelector("#langPick").getAttribute("aria-label"),
      plugin: t("Other model"), missing: t("Missing probe 9b2c"),
    }));
    assert.equal(jaState.sync, I18N.ja["disabled"]);
    assert.equal(jaState.label, I18N.ja["Language"]);
    assert.equal(jaState.plugin, I18N.ja["Other model"]);
    assert.equal(jaState.missing, "Missing probe 9b2c");

    await page.evaluate(() => ensureLocale("ko").then(() => setLocale("ko")));
    await page.waitForFunction(() => document.documentElement.lang === "ko-KR");
    assert.equal(await page.evaluate(() => t("disabled")), I18N.ko["disabled"]);
    assert.deepEqual(hits, ["ja", "ko"], "ko dynamically loaded once on demand");

    await pick("简体中文", "zh");
    assert.deepEqual(hits, ["ja", "ko", "zh"]);
    assert.equal(await page.evaluate(() => t("disabled")), I18N.zh["disabled"]);

    await page.evaluate(() => ensureLocale("ja").then(() => setLocale("ja")));
    await page.waitForFunction(() => document.documentElement.lang === "ja-JP");
    assert.deepEqual(hits, ["ja", "ko", "zh"], "returning to loaded ja makes no new request");

    await page.evaluate(() => ensureLocale("en").then(() => setLocale("en")));
    await page.waitForFunction(() => document.documentElement.lang === "en");
    assert.equal(await page.evaluate(() => t("disabled")), "disabled");
    assert.deepEqual(pageErrors, [], "no page errors during language switches");

  });
}
