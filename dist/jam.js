// JaM Blocks language and narration controls. Ship this file with the game.
// No requests to the portal. Game links carry only the two display preferences.
const Jam = (() => {
  const params = new URLSearchParams(location.search);
  const preference = (key, valid, fallback) => {
    let saved;
    try {
      saved = localStorage.getItem("jam." + key);
    } catch {}
    const explicit = params.get(key);
    if (valid.includes(explicit)) {
      try {
        localStorage.setItem("jam." + key, explicit);
      } catch {}
      return explicit;
    }
    return valid.includes(saved) ? saved : fallback;
  };
  let lang = preference(
    "lang",
    ["en", "ru"],
    /^ru\b/i.test(navigator.language) ? "ru" : "en",
  );
  let reading = preference("read", ["0", "1"], "0") === "1";
  const voices = window.speechSynthesis;
  const supported =
    !!voices && typeof window.SpeechSynthesisUtterance === "function";
  const locale = () => (lang === "ru" ? "ru-RU" : "en-GB");
  let messages = {},
    change,
    describe,
    enabled = () => true;
  let unlocked = false,
    previous = "",
    lastAt = 0,
    current;
  document.documentElement.lang = lang;
  function t(key, args = {}) {
    const pair = messages[key];
    if (!pair) throw Error("Missing translation " + key);
    return pair[lang === "ru" ? 1 : 0].replace(
      /\{(\w+)\}/g,
      (_, field) => args[field] ?? "",
    );
  }
  function define(copy) {
    for (const [key, pair] of Object.entries(copy)) {
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        pair.some((line) => typeof line !== "string" || !line.trim())
      )
        throw Error("Both languages required for " + key);
    }
    messages = copy;
  }
  function remember(key, value) {
    try {
      localStorage.setItem("jam." + key, value);
    } catch {}
    // Replace stale settings on links opened from the portal, including on reload.
    try {
      const url = new URL(location.href);
      url.searchParams.set(key, value);
      window.history.replaceState(window.history.state, "", url.href);
    } catch {}
  }
  function stop() {
    previous = "";
    if (!current) return;
    current = null;
    try {
      voices.cancel();
    } catch {}
  }
  function say(line, force = false) {
    if (
      !reading ||
      !unlocked ||
      !supported ||
      !enabled() ||
      document.hidden ||
      !line
    )
      return;
    const now = Date.now();
    if (!force && previous === line && now - lastAt < 2000) return;
    stop();
    try {
      const voiceLine = new SpeechSynthesisUtterance(line);
      voiceLine.lang = locale();
      const local = voices
        .getVoices()
        .filter(
          (v) => v.localService && v.lang.toLowerCase().split("-")[0] === lang,
        );
      const preferred =
        local.find((v) => v.lang === voiceLine.lang) || local[0];
      if (preferred) voiceLine.voice = preferred;
      voiceLine.rate = 0.96;
      current = voiceLine;
      voiceLine.onend = voiceLine.onerror = () => {
        if (current === voiceLine) current = null;
      };
      voices.speak(voiceLine);
      previous = line;
      lastAt = now;
    } catch {
      current = null;
    }
  }
  function paint() {
    document.documentElement.lang = lang;
    document
      .querySelectorAll("[data-jam]")
      .forEach((n) => (n.textContent = t(n.dataset.jam)));
    document
      .querySelectorAll("[data-jam-label]")
      .forEach((n) => n.setAttribute("aria-label", t(n.dataset.jamLabel)));
    document.querySelectorAll(".jam-options").forEach((box) => {
      box.setAttribute(
        "aria-label",
        lang === "en" ? "Language and narration" : "Язык и озвучка",
      );
      box
        .querySelectorAll("[data-lang]")
        .forEach((b) =>
          b.setAttribute("aria-pressed", b.dataset.lang === lang),
        );
      const b = box.querySelector("[data-read]");
      b.setAttribute("aria-pressed", reading && supported);
      b.disabled = !supported;
      b.querySelector("span").textContent =
        lang === "en" ? "Read aloud" : "Озвучка";
      b.title = supported
        ? lang === "en"
          ? "Read instructions and prompts aloud"
          : "Читать правила и подсказки вслух"
        : lang === "en"
          ? "Speech unavailable in this browser"
          : "Браузер не поддерживает озвучку";
    });
  }
  function bind(options) {
    ({ change, describe, enabled = () => true } = options);
    for (const box of document.querySelectorAll(".jam-options")) {
      box.setAttribute("role", "group");
      box.innerHTML =
        '<div class="jam-languages"><button type="button" lang="en" aria-label="English" data-lang="en">EN</button><button type="button" lang="ru" aria-label="Русский" data-lang="ru">RU</button></div>' +
        '<button type="button" data-read><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg><span></span><i aria-hidden="true"></i></button>';
      box.addEventListener("click", (e) => {
        const button = e.target.closest("button");
        if (!button) return;
        stop();
        unlocked = true;
        if (button.dataset.lang) {
          lang = button.dataset.lang;
          remember("lang", lang);
        } else {
          reading = !reading;
          remember("read", reading ? "1" : "0");
        }
        paint();
        change();
        if (reading) say(describe(), true);
      });
    }
    paint();
    // Browsers may require a gesture on the game origin before allowing speech.
    const activate = (e) => {
      if (unlocked || e.target.closest?.(".jam-options") || e.key === "Tab")
        return;
      unlocked = true;
      if (reading) say(describe());
    };
    document.addEventListener("pointerdown", activate, true);
    document.addEventListener("keydown", activate, true);
    addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
    });
  }
  function link(url) {
    const to = new URL(url);
    to.searchParams.set("lang", lang);
    to.searchParams.set("read", reading ? "1" : "0");
    return to.href;
  }
  return {
    define,
    t,
    bind,
    say,
    stop,
    link,
    get language() {
      return lang;
    },
    get reading() {
      return reading && supported;
    },
  };
})();
