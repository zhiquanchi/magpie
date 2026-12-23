// Get started card, loaded on first render so it weighs nothing on core scripts.

export function guideCard(g) {
  const card = el("section", "guide");
  card.setAttribute("aria-label", t("Get started"));
  const head = el("div", "guide-head");
  const steps = [g.source, g.agent];
  head.append(el("b", "guide-h", t("Get started")), el("span", "guide-n", t("{n} of {m} done", { n: steps.filter(Boolean).length, m: steps.length })));
  const x = el("button", "guide-x");
  x.type = "button";
  x.title = t("Hide Get started");
  x.setAttribute("aria-label", x.title);
  x.append(svg(GUIDE_X, 12, 1.6));
  x.disabled = guideBusy === "hide";
  x.onclick = (e) => { e.stopPropagation(); guideDo("hideGuide"); };
  head.append(x);
  card.append(head);
  const list = el("ol", "guide-steps");

  // 1: a model source; a subscription first when that is what the user
  // came for (usefor.js)
  const [title, say] = self.useForSource?.() || ["Add a model source", "A subscription you already pay for, a provider, or an API key"];
  const one = guideStep(1, g.source, t(title), g.source ? t("{n} models ready to use", { n: state.served || 0 }) : t(say));
  one.li.dataset.step = "source";
  if (!g.source) {
    const add = el("button", "text primary guide-go", t("Add a provider"));
    add.type = "button";
    add.onclick = (e) => {
      e.stopPropagation();
      if (mode === "window") addProviderFromAgents();
      else api("window/main?view=providers", {}).catch(statusErr);
    };
    one.body.append(add);
  }
  list.append(one.li);

  // 2: an agent, those found here named, each connected in a click
  const found = state.agents.filter((a) => connectKind(a) === "ok" || connectKind(a) === "empty");
  const two = guideStep(2, g.agent, t("Connect an agent"),
    g.agent ? "" : found.length ? t("magpie found these on this computer. Click one to connect it:") : t("Install Claude Code, Codex, Gemini CLI, OpenCode… and magpie will list them here."));
  two.li.dataset.step = "agent";
  if (!g.agent && found.length) {
    const chips = el("div", "guide-agents");
    for (const a of found.slice(0, GUIDE_CHIPS)) {
      const b = el("button", "guide-agent");
      b.type = "button";
      b.dataset.id = a.id;
      b.append(icon(a.icon), el("span", "", a.name));
      const ready = connectKind(a) === "ok";
      b.disabled = !ready || !!guideBusy;
      b.classList.toggle("busy", guideBusy === a.id);
      b.title = ready ? t("Switch on and {agent}'s model list gets magpie's models", { agent: a.name }) : t("Add a key or a subscription first; then there are models to connect");
      b.onclick = (e) => { e.stopPropagation(); guideDo("guideConnect", a, e); };
      chips.append(b);
    }
    if (found.length > GUIDE_CHIPS) chips.append(el("span", "guide-more", t("+{n} more below", { n: found.length - GUIDE_CHIPS })));
    two.body.append(chips);
  }
  if (!g.agent) magpie.call("gateway", "guide", two.body, found.length > 0);
  list.append(two.li);

  // 3, optional: a routing group of the user's own models, unless the
  // picks left routing out; then the steps the picks add (usefor.js)
  if (self.useForSteps?.(list, 3, true)) {
    card.append(list);
    return card;
  }
  const three = guideStep(3, g.routing, t("Set up routing (optional)"),
    g.routing ? g.own.map((x) => x.name || x.id).join(", ") : t("A routing group sends each request to the right model, and to the next one when a model fails"));
  three.li.dataset.step = "routing";
  three.li.dataset.feature = "routing groups";
  three.li.classList.add("optional");
  if (!g.routing && g.source) {
    guideLoadGroups();
    const acts = el("div", "guide-acts");
    const open = el("button", "text guide-open", t("Open routing groups"));
    open.type = "button";
    open.dataset.feature = "routing";
    open.onclick = (e) => {
      e.stopPropagation();
      if (mode === "window") show("groups");
      else api("window/main?view=groups", {}).catch(statusErr);
    };
    acts.append(open);
    three.body.append(acts);
    // a template to start from, by the groups read (guideback.js)
    self.guideOffer?.(acts, three.body);
  }
  list.append(three.li);
  self.useForSteps?.(list, 4);
  card.append(list);
  return card;
}
