// magpie speaks English by default. Keys are English source strings and missing
// translations fall back to the key. Only the active non-English dictionary is loaded.
const I18N = Object.create(null);
const i18nLoaded = Object.create(null);
i18nLoaded.en = true;
window.__magpieI18nWords = I18N;
window.__magpieI18n = (lang, words) => {
  const to = (I18N[lang] ||= {});
  for (const [k, v] of Object.entries(words)) to[k] = v;
  i18nLoaded[lang] = true;
};
;

// Every notice magpie's agents give after a change (Notices in
// internal/agent/notice.go), as tNotice matches them; each has its
// translation above. TestEveryNoticeIsTranslated keeps the two the same.
const NOTICES = [
  "Start Codex with codex -p magpie; plain codex keeps its own provider.",
  "Air runs magpie's models through OpenCode's ACP server, and OpenCode isn't installed here: install OpenCode (npm i -g --allow-scripts=@opencode/cli @opencode/cli), then pick Magpie in a new Air task.",
  "OpenCode's {file} turns on only the providers its enabled_providers lists, and magpie isn't one, so Air lists no models: add \"magpie\" to enabled_providers there.",
  "OpenCode's {file} turns magpie off (disabled_providers), so Air lists no models: take \"magpie\" out of disabled_providers there.",
  "magpie couldn't read OpenCode's {file}, whose enabled_providers can keep Air from listing magpie's models: if it has enabled_providers, add \"magpie\" to it.",
  "Air's Magpie agent starts {command}, which isn't on this computer; OpenCode is at {found}.",
  "Air's Magpie agent starts {command}, and OpenCode isn't installed here, so Air lists no models: install OpenCode (npm i -g --allow-scripts=@opencode/cli @opencode/cli), and magpie points Air at it when it next starts.",
  "Ante reads its catalog at start-up — restart open ante sessions to use this.",
  "AstrBot reads cmd_config.json at start-up and writes it back whole when its WebUI saves settings — restart AstrBot to use this, before saving anything in its WebUI.",
  "QwenPaw reads its providers at start-up — restart QwenPaw once after connecting it, and after magpie's models change; a model picked for an agent after that is used from its next message.",
  "AtomCode reads its settings at start-up — restart open atomcode sessions to use this.",
  "Claude Desktop reads this at start-up — quit and reopen it to run on magpie (Code and Cowork, no Anthropic sign-in).",
  "Claude Desktop reads this at start-up — quit and reopen it to sign in with Anthropic again.",
  "Chats and projects from your Anthropic sign-in stay in Desktop's own profile, not shown on magpie; nothing is deleted, and turning this off brings them back.",
  "Your chats and projects from before are back there.",
  "To go on with them on magpie, open Settings → Import in Desktop: it can copy in your Claude.ai chats and projects and this computer's earlier sessions, and leaves the originals as they are.",
  "Open Claude Magpie from Applications to use Claude Desktop on magpie. Your own Claude Desktop stays signed in with Anthropic.",
  "Quit Claude Magpie if it is open: it no longer runs on magpie.",
  "Claude Magpie is removed from Applications; its chats are kept.",
  "Cline reads its provider as a session starts — open sessions keep the model they have; new ones use this. Reload VS Code's window for its extension.",
  "Cline reads its provider as a session starts — open sessions keep the model they have; new ones use this. Reload VS Code's window for its extension; Cline's desktop app keeps the model picked in its own composer — pick magpie's there.",
  "Cline's desktop app keeps the model and effort picked in its own composer — pick magpie's there; this sets Cline's CLI and VS Code extension.",
  "CodeBuddy Code reads its model when a session starts — restart open codebuddy sessions, or run /clear in them, to use this.",
  "CodeBuddy lists the models in WorkBuddy's models.json here, so it is on magpie exactly while WorkBuddy is.",
  "Codex builds its model list at start-up — restart the Codex app, open codex sessions and the app-server they share ({command}) to see this.",
  "Codex builds its model list at start-up, and the app-server open codex sessions share started before this: restart it (Restart on magpie's Agents page, or {command}) and the Codex app to see this.",
  "Codex's own multi_agent_v2 is on in the config magpie routes, which takes over the multi-agent V1 magpie's models ask for; turn it off in Codex's config to run subagents on magpie's models.",
  "Codex's multi-agent V1 is on, but magpie couldn't read Codex's config to check its own multi_agent_v2.",
  "Command Code wants its own sign-in (cmd login) even for models through magpie.",
  "Devin reads its model at start-up — restart open Devin sessions to use this.",
  "Droid reads its settings at start-up — restart open droid sessions to use this.",
  "Empryo reads its config at start-up — restart open empryo sessions to use this.",
  "nanobot's gateway and WebUI take this at their next reply; restart an open `nanobot agent` chat to use it there.",
  "Craft Agents starts its new sessions on this; a session already open stays on the connection it started on.",
  "Pick magpie's model in Tuanjie Cowork's model menu; if it isn't there yet, restart Tuanjie Cowork.",
  "Restart miniQ to use this: its running daemon keeps the provider it started with.",
  "New Shelley conversations start on this; an open one keeps its model until you pick another in its model menu.",
  "Gemini CLI reads its settings at start-up — restart open gemini sessions to see this.",
  "Goose loads its providers at start-up — quit and reopen Goose (and open goose sessions) to use magpie's models.",
  "Grok Build reads its settings at start-up — restart open grok sessions to use this.",
  "Kigi reads its settings at start-up — restart open kigi sessions to use this.",
  "Hermes reads its settings at start-up — restart open Hermes sessions to use this.",
  "In Air, start a new task and pick Magpie in its agent menu: magpie's models and routing groups are in its model menu.",
  "In your JetBrains IDE (2026.3, or 2026.2 with the Air plugin), pick Magpie in Air's agent menu — restart the IDE if it isn't listed yet: magpie's models and routing groups are in its model menu.",
  "Install GitHub Copilot Chat in {agent} to see magpie's models in its Chat.",
  "It reads its settings at start-up — restart open Command Code sessions to use this.",
  "Kimi Code reads its settings at start-up — restart open kimi sessions to use this.",
  "Kimi Code reads this as it runs; in its web or desktop app, reopen Settings › Providers or reload the page to see new models.",
  "MothX reads its settings at start-up — restart open mothx sessions to use this.",
  "Zoo Code reads magpie's profile when it starts — run Developer: Reload Window in VS Code to use this.",
  "jcode reads its settings at start-up — restart open jcode sessions to use this.",
  "Vibe reads its settings at start-up — restart open vibe sessions to use this.",
  "Bub reads its settings at start-up — restart open bub sessions to use this.",
  "oi reads its config at start-up — restart open oi sessions to use this.",
  "Claude Code Haha reads its provider as a session starts — start a new session there to use this.",
  "Vibe Desktop reads its settings when a chat starts — start a new chat there to use this. Open vibe sessions need a restart too.",
  "OpenClaw takes this up without a restart. A chat that already has a model keeps it: send /model default in that chat to move it onto this one.",
  "Magpie is a custom provider in Grok App's Settings › Account. A chat can pick magpie's models in its model picker, and Grok App stays on its current route until you press Use on magpie there.",
  "MiniMax Code's desktop app keeps the model last picked in it: restart the app, then pick a magpie model once in its model menu (under magpie). Open mcode sessions need a restart too.",
  "MiniMax Code reads its settings at start-up — restart open mcode sessions to use this.",
  "Mister Morph's Console uses this for new tasks; restart open morph chats to use it there.",
  "Muse Code reads its settings at start-up — restart open muse sessions to use this.",
  "New dsh sessions start on this. A session made before keeps its model, open now or reopened later, until you pick another in it with /model or the model button by its message box. A dsh started with -p or in a terminal reads it at start-up.",
  "DeepSeek Harness Desktop hasn't been opened yet: it starts on this the first time it opens.",
  "OpenBot reads its custom endpoints at start-up — restart OpenBot to see magpie's models in its model picker, before adding or editing an endpoint there.",
  "Obsidian holds Copilot's settings while it runs — reload Copilot in Settings › Community plugins (or restart Obsidian) to see magpie's models, before changing Copilot's settings there.",
  "OpenChamber takes the new model for new sessions; sessions already open keep theirs.",
  "Kiro Crew takes the new harness for new sessions; sessions already open keep theirs.",
  "Kiro Crew runs on {harness}, so magpie connected {harness} too; turning Kiro Crew off disconnects it again.",
  "Orca's new sessions run on magpie; sessions already open keep what they had.",
  "Orca runs {agents} with their own settings, so magpie connected them too; turning Orca off disconnects them again.",
  "{app} runs {agent} on {agent}'s own settings, so {app} is on magpie too.",
  "{app} runs {agent} on {agent}'s own settings, so {app} is off magpie too.",
  "{app} runs {agent} on {agent}'s own settings, so turning {app} off took {agent} off magpie too.",
  "Kiro Crew runs {harness} through {adapter}, which magpie didn't find here: install it with {install}, then start a new session.",
  "Kiro Crew's config.local.json sets its harness (agent.acp_backend), and that wins over config.json, so magpie leaves it alone: set it there to a harness connected to magpie.",
  "OpenChamber's project {project} has a default model of its own ({model}), which it uses there instead.",
  "OpenPencil reads its settings when it starts and writes them all back when it quits — quit OpenPencil before changing this, then open it and pick a magpie model in its chat's model picker.",
  "NewMax keeps its settings in memory while it runs and writes them all back when one changes — quit NewMax before changing this, then open it and pick a magpie model in its model picker.",
  "PopAgent reads its providers when it starts and writes them all back when one changes in it — quit PopAgent before changing this, then open it and pick a magpie model in its model picker.",
  "AI is off in Tinycast — turn on Enable AI in its Settings › AI to chat with magpie's models.",
  "If Wox is open, restart it to use magpie's models in its AI chat.",
  "If Juggler is open, restart it to see magpie's models in its model picker.",
  "If NextAI Translator is open, restart it to use magpie's models.",
  "If Open DeepTutor is open, restart it to use magpie's models.",
  "magpie sets DeepTutor's chat model only. Knowledge bases also need an embedding model: set one in DeepTutor's Settings.",
  "LiveAgent keeps its settings in memory while it runs and writes them all back when one changes — quit LiveAgent before changing this, then open it and pick a magpie model in its model picker.",
  "OpenMausBot reads its engines when it starts and writes back the ones it holds when you change one in it — quit OpenMausBot before changing this, then open it and pick magpie as a bot's engine.",
  "Pencil reads its custom models at start-up — restart Pencil to see magpie's models in its model picker.",
  "PI-Desktop reads its providers at start-up — restart PI-Desktop to see magpie's models in its model picker.",
  "If GitHub Copilot is open, restart it to see magpie's models in its model picker.",
  "Paseo reads its model list when its daemon starts — restart Paseo's daemon to see magpie's models. Claude Code must be connected to magpie too.",
  "Antigravity reads its gateway at start-up — restart Antigravity to use magpie's models. On a gateway it uses no Google sign-in, so what Google turns on for your account (its experiments, and commands such as /boost, /teamwork, /plugin and /generative_ui) is gone while it's on magpie; turning it off here gives that back. agy reads the same file, so it goes through magpie too, without its Google sign-in.",
  "The models your own Google sign-in gives Antigravity leave its list too; install Antigravity (agy TUI) from Plugins and sign in with Google, and they come back beside magpie's, run by agy.",
  "Antigravity 2.30 and later take their gateway from ~/.gemini/config/config.json, which agy reads too, so magpie hasn't written it: agy keeps its Google sign-in, and Antigravity 2.30 or later isn't on magpie. Pick a model on this row again to put both on magpie.",
  "Antigravity's {path} sets a gateway of its own, which wins over ~/.antigravity/settings.json, so it doesn't reach magpie",
  "AGY_LLM_GATEWAY_URL is set to {url}, which wins over ~/.antigravity/settings.json, so Antigravity started with it doesn't reach magpie",
  "Qwen Code reads a session's model at start-up — start a new session, or /model anew, to use this.",
  "Reasonix Studio 2.x and the native 1.39.x/2.x CLI read global settings at startup. Start a new process to load changes. Project/session models can override Executor and Plan.",
  "Restart Zed if it still asks for an API key: magpie has configured its gateway credential in the system credential store.",
  "Snow CLI reads its profile at start-up — restart open snow sessions to use this.",
  "WSL {distro} is in {net} networking with localhostForwarding=false in %UserProfile%\\.wslconfig, so 127.0.0.1 there, where its {agent} was pointed, isn't relayed to Windows, where magpie listens. Remove localhostForwarding=false under [wsl2] (it is on by default) and run wsl --shutdown.",
  "WSL {distro} is in {net} networking, not mirrored, so its {agent} was pointed at Windows ({url}) rather than 127.0.0.1; magpie listens there for WSL, and it answers once Windows' firewall lets WSL in. For 127.0.0.1, set networkingMode=mirrored under [wsl2] in %UserProfile%\\.wslconfig and run wsl --shutdown, then pick the model again.",
  "WSL {distro} isn't running: magpie shows what it last saw there, and starts it only to change something.",
  "{agent} takes magpie's gateway and model only from how it is started — start it with {command}",
  "Type {bin} in a new terminal: magpie added it to {profiles}, to start {agent} on magpie's gateway and model (in a terminal open now: {command}).",
  "agy takes magpie's gateway and model only from how it is started — start it with {command}",
  "Type agy in a new terminal: magpie added it to {profiles}, to start agy on magpie's gateway and model (in a terminal open now: {command}).",
  "an open Claude Code session keeps the effort it started with — restart it to use this.",
  "an open Claude Code session keeps the ultracode it started with — restart it to use this.",
  "dsh reads its config at start-up — restart open dsh sessions to use this.",
  "dsh's web search goes through magpie, which has nothing to search with yet: set up a provider that searches by itself (DeepSeek, Claude, Codex, …) or a search API under Settings › Models › Web search.",
  "DS Bot hasn't been opened yet: it starts on this the first time it opens.",
  "New Bots in DS Bot start on this, unless a default model for Bots is set in DS Bot. A Bot made before keeps its own model until you pick another for it.",
  "DS Bot's web search goes through magpie, which has nothing to search with yet: set up a provider that searches by itself (DeepSeek, Claude, Codex, …) or a search API under Settings › Models › Web search.",
  "DSH Desktop hasn't been opened yet: it starts on this the first time it opens.",
  "New DSH Desktop sessions start on this. A session made before keeps its model, open now or reopened later, until you pick another in it with /model or the model button by its message box.",
  "DSH Desktop's web search goes through magpie, which has nothing to search with yet: set up a provider that searches by itself (DeepSeek, Claude, Codex, …) or a search API under Settings › Models › Web search.",
  "fx reads its settings at start-up — restart open fx sessions to use this.",
  "magpie couldn't ask WSL {distro} its networking mode (it has no wslinfo) and %UserProfile%\\.wslconfig doesn't set it to mirrored, so its {agent} was pointed at Windows ({url}) rather than 127.0.0.1; magpie listens there for WSL, and it answers once Windows' firewall lets WSL in. For 127.0.0.1, set networkingMode=mirrored under [wsl2] in %UserProfile%\\.wslconfig and run wsl --shutdown, then pick the model again.",
  "magpie restarted the app-server codex sessions share, which none was on, so new codex sessions have this; restart the Codex app, if it is open, to see it there.",
  "magpie's models are in Copilot Chat's model picker in your JetBrains IDE, under magpie, once the IDE restarts. They need Copilot signed in to GitHub on a plan with Bring Your Own Key: Copilot Free, Pro and Pro+ have it, Business and Enterprise when the organisation's policy allows it.",
  "magpie's models are in {agent}'s Chat model picker under magpie, from GitHub Copilot Chat {version}'s OpenAI Compatible provider, which it offers only while it is signed in to GitHub with a personal Copilot plan.",
  "magpie's models are in {agent}'s Chat model picker, under magpie, in each of its profiles (VS Code 1.122 or later). If they don't show, run Developer: Reload Window in {agent}.",
  "omp reads its settings at start-up — restart open omp sessions to use this.",
  "{agent} in WSL {distro} builds its model list at start-up — restart it, the app-server its sessions share ({command} there) and the Codex app's WSL connection to see this.",
  "{agent} in WSL {distro} loads its providers at start-up — restart open goose sessions to use magpie's models.",
  "{agent} in WSL {distro} takes this up without a restart. A chat that already has a model keeps it: send /model default in that chat to move it onto this one.",
  "{agent} in WSL {distro} reads a session's model at start-up — start a new session, or /model anew, to use this.",
  "{agent} in WSL {distro} reads its catalog at start-up — restart open ante sessions to use this.",
  "{agent} in WSL {distro} reads its config at start-up — restart open dsh sessions to use this.",
  "{agent} in WSL {distro} reads its config at start-up — restart open empryo sessions to use this.",
  "{agent} in WSL {distro}: its gateway and WebUI take this at their next reply; restart an open `nanobot agent` chat to use it there.",
  "Paimon reads its model at start-up — restart open paimon sessions to use this.",
  "{agent} in WSL {distro} reads its model at start-up — restart open paimon sessions there to use this.",
  "{agent} in WSL {distro}: magpie tells its running daemon; if it still answers with the old model, restart miniQ there.",
  "{agent} in WSL {distro} reads its config at start-up — restart open mimo sessions to use this.",
  "{agent} in WSL {distro} reads its config at start-up — restart open opencode sessions to use this.",
  "{agent} in WSL {distro} reads its model when a session starts — restart open codebuddy sessions, or run /clear in them, to use this.",
  "{agent} in WSL {distro} reads its profile at start-up — restart open snow sessions to use this.",
  "{agent} in WSL {distro} reads its provider as a session starts — open sessions keep the model they have; new ones use this. Reload VS Code's window for its extension.",
  "{agent} in WSL {distro} reads its settings as a session starts — open sessions keep the model they have; new ones use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open Hermes sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open atomcode sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open crush sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open droid sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open fx sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open gemini sessions to see this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open grok sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open kigi sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open kimi sessions to use this.",
  "{agent} in WSL {distro} reads this as it runs; in its web or desktop app, reopen Settings › Providers or reload the page to see new models.",
  "{agent} in WSL {distro} takes magpie's gateway and model only from how it is started — type agy in a new terminal there: magpie put it in the shell's profile.",
  "{agent} in WSL {distro} reads its gateway as its language server starts there — restart Antigravity, still in WSL mode, to use magpie's models.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open mothx sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open mcode sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open muse sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — restart open omp sessions to use this.",
  "{agent} in WSL {distro} reads its settings at start-up — start a new reasonix process to use this.",
  "{agent} in WSL {distro} uses this for new tasks in its Console — restart open morph chats to use it there.",
  "{agent} in WSL {distro} wants its own sign-in there (cmd login) even for models through magpie, and reads its settings at start-up — restart open Command Code sessions to use this.",
  "{agent} reads its settings as a session starts — open sessions keep the model they have; new ones use this.",
  "{agent} reads magpie's gateway from CURSOR_LOCAL_AGENT_BASE_URL and CURSOR_LOCAL_AGENT_API_KEY, now set for your user: quit it (the app, not only its window) and open it again, as it keeps the model list it was first given until it quits. A base URL or API key set in its Open configuration or a model's settings comes first, so leave both empty (or set the base URL to {url} and the key to {key}).",
  "{agent}'s Chat features must be enabled (chat.disableAIFeatures=false) and its product.json must include defaultChatAgent and trustedExtensionAuthAccess for GitHub.copilot-chat. Then run Developer: Reload Window in {agent}.",
  "{agent}'s GitHub Copilot Chat {version} has neither a Custom Endpoint nor an OpenAI Compatible provider, so it can't list magpie's models.",
  "{agent}'s daemon runs on magpie's gateway: open {agent} again (reload its window if it is open). It still needs you signed in with your Claude account, which magpie never sends on; pick a model of magpie's in its model menu.",
  "{file} sets {var}, so Claude Code sends its requests to {cloud}, not to magpie: take it out there to go through magpie.",
  "Claude Code's managed settings ({file}) set ANTHROPIC_BASE_URL to {url}, which wins over magpie's: take it out there to go through magpie.",
  "The ANTHROPIC_BASE_URL in the launch arguments of magpie's instance in T3 Code ({file}) is {url}, not magpie's gateway at {gateway}.",
  "{file} sets ANTHROPIC_BASE_URL to {url}, which Claude Code puts over magpie's instance in T3 Code: reconnect to have the instance's launch arguments name magpie, which win over it.",
  "{file} sets ANTHROPIC_BASE_URL to {url}, which Claude Code puts over magpie's instance in T3 Code, whose own --settings names a file magpie leaves alone: take it out there to go through magpie.",
  "{var} is set in your shell's environment, so Claude Code started there sends its requests to {cloud}, not to magpie: take it out of your shell's profile to go through magpie.",
  "~/.dsh/settings.yaml sets its own DeepSeek endpoint or key, which dsh puts over magpie's; clear it in dsh's Models page to go through magpie.",
  "magpie doesn't restart {agent} on this computer.",
  "{agent} isn't running on the old settings any more.",
  "magpie couldn't ask {agent} to quit. Quit it yourself, then open it again.",
  "{agent} is still open; it may be asking something in its window. Answer it there, or quit it, then open it again.",
  "{agent} is still running. Quit it, then open it again.",
  "{agent} quit, but didn't open again. Open it yourself.",
  "The {agent} app isn't running any more. It opens on the new account.",
  "magpie couldn't restart the {agent} app's app-server. Quit the app and open it again.",
  "The {agent} app's app-server ended, but the app didn't start another. Quit the app and open it again.",
  "magpie couldn't tell whether the {agent} app restarted. Quit the app and open it again.",
];

// The active language: a ?locale= URL parameter wins, then the saved
// preference, then the system.
let locale = "en";
const i18nLoaders = {
  "zh": () => import("/js/i18n/zh.js"),
  "zh-TW": () => import("/js/i18n/zh-TW.js"),
  "ja": () => import("/js/i18n/ja.js"),
  "de": () => import("/js/i18n/de.js"),
  "ko": () => import("/js/i18n/ko.js"),
};
const i18nPending = Object.create(null);
function localeFor(pref) {
  const q = new URLSearchParams(location.search).get("locale");
  const p = q || pref || "system";
  return p === "system" ? sysLocale((navigator.language || "").toLowerCase()) : p;
}
function ensureLocale(target) {
  if (target === "en" || i18nLoaded[target]) return Promise.resolve(true);
  if (!i18nLoaders[target]) return Promise.resolve(false);
  return (i18nPending[target] ||= i18nLoaders[target]().then(() => !!i18nLoaded[target], (e) => {
    console.error("[magpie] i18n", target, e); delete i18nPending[target]; return false;
  }));
}
window.localeFor = localeFor;
window.ensureLocale = ensureLocale;
let localeSeq = 0;
function applyLocaleNow(next) {
  const was = locale;
  locale = next;
  const lang = LANG_TAGS[locale] || "en";
  if (document.documentElement.lang !== lang) document.documentElement.lang = lang;
  translateStatic();
  return was !== locale;
}
function setLocale(pref) {
  const next = localeFor(pref), seq = ++localeSeq;
  if (next !== "en" && !i18nLoaded[next]) {
    ensureLocale(next).then((ok) => {
      if (!ok || seq !== localeSeq) return;
      applyLocaleNow(next);
      const id = document.querySelector("main.view:not([hidden])")?.id?.slice(5);
      if (id) window.magpie?.call(id, "relang");
      window.renderSettings?.(); window.renderAgents?.();
    });
    return false;
  }
  return applyLocaleNow(next);
}

// sysLocale is the language a system tag reads in: Traditional Chinese for
// Taiwan, Hong Kong, Macau and any zh-Hant tag, Simplified for other Chinese.
function sysLocale(sys) {
  if (/^zh-(tw|hk|mo|hant)\b/.test(sys)) return "zh-TW";
  return /^(zh|ja|de|ko)/.test(sys) ? sys.slice(0, 2) : "en";
}

// intlLang is the tag every date, time and number the GUI shows is
// formatted in: the GUI's language, never the system's alone. English takes
// the system's own English (en-GB keeps its day-month order; so does the
// region a Mac is set to, boot.js "locale", over the webview's en-US) and is plain
// "en" on a system in another language, so a Chinese Mac set to English
// reads "Oct 11", not "10月11日" (#1843). Never format with no locale, [] or
// undefined: those follow the system, not the language picked here.
const LANG_TAGS = { zh: "zh-CN", "zh-TW": "zh-TW", ja: "ja-JP", de: "de-DE", ko: "ko-KR" };
function intlLang() {
  const sys = window.bootPrefs?.locale || navigator.language || "", hc = window.bootPrefs?.hourCycle;
  const base = LANG_TAGS[locale] || (/^en(-|$)/i.test(sys) ? sys : "en");
  return hc ? base.replace(/-u-.*/, "") + "-u-hc-" + hc : base;
}

// hourClock: the GUI's 24-hour times, 12 when the system is (boot.js).
function hourClock() {
  return { hour12: window.bootPrefs?.hourCycle === "h12" };
}

// dateFmt is intlLang()'s date formatter for opts, made once: a
// toLocale*String call makes a new one each time, and a card of hundreds
// of accounts formats every account's resets on each render (#5310).
const dateFmts = new Map();
function dateFmt(opts) {
  const lang = intlLang(), key = lang + JSON.stringify(opts);
  let f = dateFmts.get(key);
  if (!f) dateFmts.set(key, (f = new Intl.DateTimeFormat(lang, opts)));
  return f;
}

function t(s, vars) {
  let out = I18N[locale]?.[s] ?? s;
  if (vars) for (const k in vars) out = out.split("{" + k + "}").join(vars[k]);
  return out;
}

// winWord is a window's name in the reader's language. A word with a
// window's sense of its own is kept as "window: <word>": "Daily" is a
// day's allowance (每日), not the update channel (每日版, Axel Burks on
// Discord), and "issuer" is a Remote magpie key's issuer-limit tag (#10969).
// Tail parts after " · " look up only "window: <part>", so model or pool
// names that happen to match general UI words stay untouched.
function winWord(s) {
  const dict = I18N[locale];
  if (dict && ("window: " + s) in dict) return dict["window: " + s];
  if (dict && s in dict) return dict[s];
  if (typeof s === "string" && s.includes(" · ")) {
    const parts = s.split(" · ");
    const out = parts.map((p, i) => (i === 0 ? dict?.["window: " + p] ?? dict?.[p] : dict?.["window: " + p]) ?? p);
    if (out.some((p, i) => p !== parts[i])) return out.join(" · ");
  }
  return t(s);
}

// windowWords is a model's window as its tooltips say it: n tokens in all,
// and, when smaller, prompt, the most a prompt may hold of them, which is
// what agents are told (GPT-5.4 on: 1,050,000, a prompt up to 922,000;
// plugins#2380). Here, not in app.js, so modelorder.js says it the same
function windowWords(n, prompt) {
  const at = (v) => v.toLocaleString(intlLang());
  return prompt > 0 && prompt < n ? t("holds {n} tokens, a prompt up to {m}", { n: at(n), m: at(prompt) }) : t("holds {n} tokens", { n: at(n) });
}

// tNotice is an agent's advice after a change (state.notice) in the
// reader's language (#1508). magpie writes it from the templates in
// NOTICES, with names, paths and commands in their {slots}, and may join
// several with a space: each is matched back to its template, the longest
// first, and translated. One that doesn't match whole (a plugin's own
// advice) reads as given.
let noticeRes;
function tNotice(s) {
  if (!s || !I18N[locale]) return s;
  if (I18N[locale][s]) return I18N[locale][s];
  noticeRes ??= NOTICES.map((en) => {
    const parts = en.split(/\{(\w+)\}/), names = [];
    let re = "";
    parts.forEach((p, i) => {
      if (i % 2 === 0) re += p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // a slot never holds a sentence's end, so it can't take in the
      // notice joined after it
      else names.push(p), (re += i === parts.length - 2 && parts[i + 1] === "" ? "((?:(?!\\. ).)+)" : "((?:(?!\\. ).)+?)");
    });
    return { en, names, re: new RegExp("^" + re + "(?= |$)"), fixed: parts.filter((_, i) => i % 2 === 0).join("").length };
  });
  const out = [];
  let rest = s;
  while (rest) {
    let hit = null;
    for (const n of noticeRes) {
      const m = n.re.exec(rest);
      if (m && (!hit || m[0].length > hit.m[0].length || (m[0].length === hit.m[0].length && n.fixed > hit.n.fixed))) hit = { n, m };
    }
    if (!hit) return s;
    const vars = {};
    hit.n.names.forEach((k, i) => (vars[k] ??= hit.m[i + 1]));
    out.push(t(hit.n.en, vars));
    rest = rest.slice(hit.m[0].length).replace(/^ /, "");
  }
  return out.join(/^(zh|ja)/.test(locale) ? "" : " ");
}

// HINTS are the hints magpie writes after " — " in an error with a name
// in a {slot} (host.js closedSaid); tHinted says one in the reader's
// language, and any other as t() does. Each has its translation above.
const HINTS = [
  "{host} or something on the way there (a proxy, VPN or firewall) closed the connection before it answered",
  "{host} or something on the way there (a proxy, VPN or firewall) closed the connection partway through its reply",
  "the proxy {proxy} hung up when asked for {host}: it may block that site, need a login, or not be an HTTP proxy. Test it, or sign in through another proxy",
  "the proxy {proxy} refused to connect to {host}: it may block that site or need a login. Test it, or sign in through another proxy",
];
let hintRes;
function tHinted(s) {
  const w = t(s);
  if (w !== s || !I18N[locale]) return w;
  hintRes ??= HINTS.map((en) => {
    const names = [];
    const re = en.split(/\{(\w+)\}/).map((p, i) => (i % 2 ? (names.push(p), "(.+?)") : p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("");
    return { en, names, re: new RegExp("^" + re + "$") };
  });
  for (const h of hintRes) {
    const m = h.re.exec(s);
    if (m) return t(h.en, Object.fromEntries(h.names.map((k, i) => [k, m[i + 1]])));
  }
  return s;
}

// tHeading is a release's section heading in the GUI's language (Wei He
// on Discord: past versions' headings switched between Chinese and
// English). The Chinese notes are a model's translation, which keeps the
// English headings in some releases and words them its own way in others
// (功能 or 新功能; 错误修复, 缺陷修复 or Bug 修复), and a release without
// Chinese, or a GUI in a language the notes don't come in, has English
// ones. A heading said either way is the GUI's own word for it; one it
// doesn't know reads as written.
const NOTE_HEADINGS = {
  "Features": ["features", "new features", "功能", "新功能", "新特性", "特性"],
  "Bug Fixes": ["bug fixes", "bug fix", "bugfixes", "fixes", "错误修复", "缺陷修复", "bug 修复", "bug修复", "问题修复", "修复", "錯誤修正", "錯誤修復"],
  "Improvements": ["improvements", "改进", "优化", "改進"],
  "Changes": ["changes", "更新", "变更", "變更"],
  "Documentation": ["documentation", "docs", "文档"],
  "Performance Improvements": ["performance improvements", "performance", "性能改进", "性能优化", "效能改進"],
  "Security": ["security", "安全", "安全性"],
  "Provider Changes": ["provider changes", "提供商变更", "供应商变更", "供應商變更"],
};
let noteHeadingKeys;
function tHeading(s) {
  noteHeadingKeys ??= new Map(Object.entries(NOTE_HEADINGS).flatMap(([k, ws]) => ws.map((w) => [w, k])));
  const k = noteHeadingKeys.get(s.trim().replace(/[:：]$/, "").replace(/\s+/g, " ").toLowerCase());
  return k ? t(k) : s;
}

// withNotice is a status line followed by the agent's advice, as the
// language ends a sentence.
function withNotice(msg, notice) {
  return msg + (/^(zh|ja)/.test(locale) ? "。" : ". ") + tNotice(notice);
}

// Static text in index.html: elements marked data-t (text) or data-tt
// (title) keep their English in a data attribute and are re-rendered on a
// language change. A data-tt with a value is the title's English itself
// (#653: the Hide accounts buttons had no title, so no tooltip showed).
function translateStatic() {
  for (const e of document.querySelectorAll("[data-t]")) {
    if (e.dataset.en === undefined) e.dataset.en = e.textContent;
    // written only where it differs: every load sets the language again,
    // and rewriting each label's text laid the whole page out anew each
    // time a window was shown (Fishking Li on Discord)
    const text = t(e.dataset.en);
    if (e.textContent !== text) e.textContent = text;
  }
  for (const e of document.querySelectorAll("[data-tt]")) {
    if (e.dataset.enTitle === undefined) e.dataset.enTitle = e.dataset.tt || e.title;
    let title = t(e.dataset.enTitle);
    // data-keys: its shortcut, the Mac's before the | and the others' after
    // (Settings' ⌘, #670); a browser tab keeps its own
    const keys = e.dataset.keys?.split("|")[/^Mac/.test(navigator.platform) ? 0 : 1];
    if (keys && !window.bootPrefs?.web) title += " (" + keys + ")";
    if (e.title !== title) e.title = title;
  }
  for (const e of document.querySelectorAll("[data-tp]")) {
    if (e.dataset.enPlaceholder === undefined) e.dataset.enPlaceholder = e.placeholder;
    const placeholder = t(e.dataset.enPlaceholder);
    if (e.placeholder !== placeholder) e.placeholder = placeholder;
  }
  // another language makes the tabs wider in the header as it was fitted, and
  // they ran under the magpie and the window's buttons (kiwiflysky on X)
  window.fitTop?.();
}

// Dev or unmarked HTML fallback: parser-blocking so t() is sync before app.js.
{
  const first = localeFor(window.bootPrefs?.lang || "system");
  if (first !== "en" && !i18nLoaded[first] && document.currentScript?.dataset.i18nDict !== first) document.write('<script src="js/i18n/' + first + '.js"><\/script>');
}
