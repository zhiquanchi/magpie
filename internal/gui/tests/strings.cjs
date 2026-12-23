// The window's words in each language, as the page has them: assembled from
// the four runtime dictionary files (js/i18n/<lang>.js) plus each plugin's
// words (magpie.strings). Core dictionaries stay out of plugins' I18N merge
// in English until a language is active, so here they are read per file.
const fs = require("node:fs");
const path = require("node:path");

const assets = path.resolve(__dirname, "../assets");
const langs = fs.readdirSync(path.join(assets, "js", "i18n")).filter((f) => f.endsWith(".js") && f !== "core.js").map((f) => f.slice(0, -3));

function strings() {
  const I18N = {};
  const blocks = [];
  for (const lang of langs) {
    const file = path.join(assets, "js", "i18n", `${lang}.js`);
    const code = fs.readFileSync(file, "utf8");
    new Function("window", code)({ __magpieI18n: (l, words) => { if (l !== lang) throw new Error(`${file} registered ${l}`); I18N[l] = words; } });
    if (!I18N[lang]) throw new Error(`${file} did not register ${lang}`);
    const inner = code.slice(code.indexOf("{") + 1, code.lastIndexOf("});"));
    const key = lang.includes("-") ? JSON.stringify(lang) : lang;
    blocks.push(`  ${key}: {${inner}  },`);
  }
  const src = `const I18N = {\n${blocks.join("\n")}\n};\n`;
  const files = [{ file: "js/i18n", src, dict: structuredClone(I18N) }];
  const twice = [];
  const dir = path.join(assets, "plugins");
  for (const id of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, id, "i18n.js");
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, "utf8");
    let dict;
    new Function("magpie", src)({ strings: (d) => { dict = d; } });
    files.push({ file: path.relative(assets, file), src, dict });
    for (const [lang, words] of Object.entries(dict)) {
      const to = (I18N[lang] ||= {});
      for (const [k, v] of Object.entries(words)) {
        if (k in to) twice.push(`${lang} ${JSON.stringify(k)} in ${path.relative(assets, file)}`);
        else to[k] = v;
      }
    }
  }
  return { I18N, files, twice };
}

module.exports = { strings };
