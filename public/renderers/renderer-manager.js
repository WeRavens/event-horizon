// ============================================================================
// EVENT HORIZON — PLUGGABLE RENDERER MANAGER (3D Three.js <-> 2D PixiJS <-> Lite)
// Hot-swaps graphics engine seamlessly with clean GPU memory disposal!
// ============================================================================
(function () {
  const ENGINES = ["pixi", "lite"];
  const STYLES = ["nebula", "synthwave", "astral"];
  const STORAGE_KEY = "eh_graphics_engine";
  const STYLE_KEY = "eh_style_preset";

  function detectDefaultEngine() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (ENGINES.includes(saved)) return saved;
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return reduced ? "lite" : "pixi";
  }

  let activeMode = detectDefaultEngine();
  let activeStyle = STYLES.includes(localStorage.getItem(STYLE_KEY)) ? localStorage.getItem(STYLE_KEY) : "nebula";
  let renderer = null;
  let stageEl = null;
  let overlayEl = null;
  let lastState = { players: [], mode: "classic", phase: "launchpad", activeTurnId: null, roundsTotal: 5 };
  let lastTension = 0;

  function mountEngine(mode) {
    if (!stageEl || !overlayEl) return;
    if (renderer && typeof renderer.destroy === "function") {
      try {
        renderer.destroy();
      } catch (e) {
        console.warn("[SpaceEngine] destroy warning:", e);
      }
      renderer = null;
    }

    activeMode = ENGINES.includes(mode) ? mode : "pixi";
    localStorage.setItem(STORAGE_KEY, activeMode);
    document.body.classList.toggle("engine-lite", activeMode === "lite");
    document.body.dataset.engine = activeMode;

    try {
      if (activeMode === "three" && window.THREE && window.ThreeSpaceRenderer) {
        renderer = new window.ThreeSpaceRenderer(stageEl, overlayEl);
      } else if (activeMode === "pixi" && window.PIXI && window.PixiSpaceRenderer) {
        renderer = new window.PixiSpaceRenderer(stageEl, overlayEl);
      } else {
        activeMode = "lite";
        document.body.classList.add("engine-lite");
        document.body.dataset.engine = "lite";
        renderer = new window.LiteSpaceRenderer(stageEl, overlayEl);
      }
    } catch (err) {
      console.warn(`[SpaceEngine] Fallback from ${activeMode} to lite:`, err);
      activeMode = "lite";
      document.body.classList.add("engine-lite");
      document.body.dataset.engine = "lite";
      renderer = new window.LiteSpaceRenderer(stageEl, overlayEl);
    }

    renderer.syncState(lastState);
    renderer.setTension(lastTension);
    if (typeof renderer.applyStylePreset === "function") renderer.applyStylePreset(activeStyle);
    document.body.dataset.stylePreset = activeStyle;
    window.dispatchEvent(new CustomEvent("eh:engine-changed", { detail: { engine: activeMode, style: activeStyle } }));
  }

  window.SpaceEngine = {
    init(stageContainer, overlayContainer) {
      stageEl = stageContainer;
      overlayEl = overlayContainer;
      mountEngine(activeMode);
    },
    getEngine() {
      return activeMode;
    },
    getStyle() {
      return activeStyle;
    },
    setStyle(styleName) {
      activeStyle = STYLES.includes(styleName) ? styleName : "nebula";
      localStorage.setItem(STYLE_KEY, activeStyle);
      document.body.dataset.stylePreset = activeStyle;
      if (renderer && typeof renderer.applyStylePreset === "function") {
        renderer.applyStylePreset(activeStyle);
      }
      window.dispatchEvent(new CustomEvent("eh:style-changed", { detail: { style: activeStyle } }));
      return activeStyle;
    },
    cycleStyle() {
      const next = STYLES[(STYLES.indexOf(activeStyle) + 1) % STYLES.length];
      return this.setStyle(next);
    },
    setEngine(mode) {
      mountEngine(mode);
    },
    cycleEngine() {
      const next = ENGINES[(ENGINES.indexOf(activeMode) + 1) % ENGINES.length];
      mountEngine(next);
      return activeMode;
    },
    syncState(state) {
      lastState = { ...lastState, ...state };
      if (renderer) renderer.syncState(lastState);
    },
    setTension(t) {
      lastTension = t;
      if (renderer) renderer.setTension(t);
    },
    setRelayProgress(p) {
      if (renderer && typeof renderer.setRelayProgress === "function") renderer.setRelayProgress(p);
    },
    triggerLaserDeflect(playerId, color) {
      if (renderer && typeof renderer.triggerLaserDeflect === "function") renderer.triggerLaserDeflect(playerId, color);
    },
    setLiveTyping(playerId, text) {
      if (renderer) renderer.setLiveTyping(playerId, text);
    },
    spawnEmote(playerId, emoji) {
      if (renderer) renderer.spawnEmote(playerId, emoji);
    },
    triggerWarp(playerId, color) {
      if (renderer) renderer.triggerWarp(playerId, color);
    },
    triggerExplosion(playerId) {
      if (renderer) renderer.triggerExplosion(playerId);
    },
    showShipReveal(entries) {
      if (renderer && typeof renderer.showShipReveal === "function") renderer.showShipReveal(entries);
    },
    clearShipReveals() {
      if (renderer && typeof renderer.clearShipReveals === "function") renderer.clearShipReveals();
    },
    spawnFloatingPopup(text, color = "#22d3ee") {
      if (activeMode === "lite") return;
      const el = document.createElement("div");
      el.className = "cosmic-float-popup";
      el.textContent = text;
      el.style.color = color;
      el.style.left = `${45 + Math.random() * 10}%`;
      el.style.top = "38%";
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1250);
    }
  };
})();
