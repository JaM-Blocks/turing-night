// Adapt original Russian game output at the display boundary. Keep game state,
// timers, saves and controls intact, including when switching mid-round.
const GameUI = (() => {
  let translate, config;
  const originals = new WeakMap();
  const attributes = ["aria-label", "title", "alt", "placeholder", "content"];
  const cyrillic = /[А-Яа-яЁё]/;
  const text = (value) =>
    Jam.language === "en" && cyrillic.test(value)
      ? translate(String(value))
      : value;

  function setup(pairs, options) {
    config = options;
    const phrases = new Map(pairs.map(([en, ru]) => [ru, en]));
    // Prefer whole messages over reusable fragments in scores and level names.
    const keys = [...phrases.keys()].sort((a, b) => b.length - a.length);
    const pattern = new RegExp(
      keys.map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
      "g",
    );
    translate = (source) =>
      source
        .replace(pattern, (match) => phrases.get(match))
        .replaceAll("«", "“")
        .replaceAll("»", "”")
        .replace(/(\d),(\d)/g, "$1.$2");
    Jam.define({ guide: config.guide });
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  }

  function paint(node, key) {
    const value = key ? node.getAttribute(key) : node.data;
    const record = originals.get(node);
    const saved = record?.[key];
    const source = saved && saved.last === value ? saved.source : value;
    if (!source || !cyrillic.test(source)) {
      if (saved) delete record[key];
      return;
    }
    const last = text(source);
    if (!record) originals.set(node, {});
    originals.get(node)[key] = { source, last };
    if (value === last) return;
    if (key) node.setAttribute(key, last);
    else node.data = last;
  }

  function visit(node) {
    if (node.nodeType === 3) return paint(node, "");
    if (node.nodeType !== 1 || node.matches("script,style,noscript,#jam-tools"))
      return;
    for (const key of attributes) if (node.hasAttribute(key)) paint(node, key);
    for (const child of node.childNodes) visit(child);
  }

  function mount() {
    const $ = (selector) => document.querySelector(selector);
    const tools = document.createElement("div");
    tools.id = "jam-tools";
    tools.innerHTML =
      '<button type="button" id="jam-open" aria-controls="jam-settings" aria-expanded="false"></button><div class="jam-options" id="jam-settings" hidden></div>';
    document.body.append(tools);
    const trigger = $("#jam-open"),
      menu = $("#jam-settings");
    const sound = $(config.sound || "#sound");
    const enabled = () =>
      !sound ||
      !(
        sound.textContent.includes("🔇") ||
        sound.getAttribute("aria-pressed") === "false"
      );
    const groups = config.prompts.map((s) => s.split(","));
    const prompt = () => {
      for (const group of groups) {
        const first = $(group[0]);
        if (!first?.getClientRects().length || !first.textContent.trim())
          continue;
        const line = group
          .map((s) => $(s))
          .filter((n) => n?.getClientRects().length)
          .map((n) => n.innerText.trim())
          .filter(Boolean)
          .join(". ");
        if (line) return line.replace(/([!?.])\./g, "$1");
      }
      return "";
    };
    let lastPrompt = "",
      frame,
      language;
    const describe = () => prompt() || Jam.t("guide");
    function refresh() {
      const lang = Jam.language;
      trigger.textContent = lang.toUpperCase();
      trigger.setAttribute(
        "aria-label",
        lang === "en" ? "Language and narration" : "Язык и озвучка",
      );
      trigger.setAttribute("data-speaking", String(Jam.reading));
      if (language === lang) return;
      language = lang;
      visit(document.documentElement);
      window.dispatchEvent(new Event("jam-language"));
      lastPrompt = prompt();
    }

    // Only process newly rendered text and accessibility labels. Never rewrite
    // markup or replace interactive nodes. Ignore the language controls themselves.
    const watch = new MutationObserver((changes) => {
      let checkPrompt = false;
      for (const change of changes) {
        const node = change.target;
        if (tools.contains(node)) continue;
        if (change.type === "attributes") {
          if (attributes.includes(change.attributeName))
            paint(node, change.attributeName);
        } else if (change.type === "characterData") {
          if (!node.parentElement?.matches("script,style")) paint(node, "");
        } else {
          for (const child of change.addedNodes) visit(child);
        }
        if (Jam.reading && !frame) checkPrompt = true;
      }
      if (checkPrompt)
        frame = requestAnimationFrame(() => {
          frame = null;
          if (!enabled()) Jam.stop();
          const line = prompt();
          if (line && line !== lastPrompt) Jam.say(line);
          lastPrompt = line;
        });
    });
    Jam.bind({ change: refresh, describe, enabled });
    refresh();
    watch.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...attributes, "hidden", "class", "aria-pressed"],
    });

    function expand(open) {
      trigger.setAttribute("aria-expanded", String(open));
      menu.hidden = !open;
    }
    trigger.onclick = () => expand(menu.hidden);
    tools.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        expand(false);
        trigger.focus();
      }
      if (e.key !== "Tab") e.stopPropagation();
    });
    for (const event of [
      "pointerdown",
      "touchstart",
      "touchend",
      "click",
      "keyup",
    ])
      tools.addEventListener(event, (e) => e.stopPropagation());
    document.addEventListener(
      "pointerdown",
      (e) => {
        if (!tools.contains(e.target)) expand(false);
      },
      true,
    );
    tools.addEventListener("focusout", (e) => {
      if (e.relatedTarget && !tools.contains(e.relatedTarget)) expand(false);
    });
  }
  return { setup, text };
})();
