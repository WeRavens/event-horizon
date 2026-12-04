// ============================================================================
// EVENT HORIZON — LITE ECO GALAXY RACE RENDERER (PURE CSS — ZERO WEBGL)
// Clean horizontal racing lanes toward the Destination Planet!
// ============================================================================
window.LiteSpaceRenderer = class LiteSpaceRenderer {
  constructor(stageEl, overlayEl) {
    this.stageEl = stageEl;
    this.overlayEl = overlayEl;
    this.stageEl.innerHTML = `
      <div class="lite-race-bg">
        <div class="lite-finish-planet"></div>
      </div>
    `;
    this.overlayEl.innerHTML = "";
    this.players = [];
    this.mode = "classic";
    this.phase = "launchpad";
    this.activeTurnId = null;
    this.typingMap = new Map();
    this.emoteMap = new Map();
    this.revealMap = new Map();
  }

  syncState({ players = [], mode = "classic", phase = "launchpad", activeTurnId = null, roundsTotal = 5 } = {}) {
    this.players = players;
    this.mode = mode;
    this.phase = phase;
    this.activeTurnId = activeTurnId;
    this.roundsTotal = Number(roundsTotal) || 5;
    this._renderNodes();
  }

  _renderNodes() {
    this.overlayEl.innerHTML = "";
    if (this.phase === "launchpad" || !this.players.length) return;

    const w = window.innerWidth;
    const vv = window.visualViewport;
    const h = vv ? vv.height : window.innerHeight;
    const vvTop = vv ? vv.offsetTop : 0;
    const isPortrait = w < 640;
    const isKbOpen = document.body.classList.contains("kb-open");

    const promptEl = document.querySelector(".prompt-hud");
    const promptBottom = promptEl ? promptEl.getBoundingClientRect().bottom : 0;
    const minPromptClear = promptBottom > 0 ? promptBottom + 42 : vvTop + (isKbOpen ? 120 : isPortrait ? 185 : 165);
    const topSafe = Math.max(vvTop + (isKbOpen ? 108 : 152), minPromptClear);
    const bottomDock = document.querySelector("#debrief-dock:not(.hidden), #command-dock:not(.hidden)");
    const dockTop = bottomDock ? bottomDock.getBoundingClientRect().top : 0;
    const fallbackBot = vvTop + vvH - (isKbOpen ? 82 : isPortrait ? 142 : 122);
    const botSafe = dockTop > 0 ? Math.min(fallbackBot, dockTop - 26) : fallbackBot;
    const climbSpan = Math.max(75, botSafe - topSafe);
    const laneLeft = isPortrait ? 52 : Math.max(90, w * 0.18);
    const laneRight = isPortrait ? w - 52 : Math.min(w - 90, w * 0.82);

    const raceTarget = Math.max(100, (this.roundsTotal || 5) * 75, ...this.players.map((p) => p.score || 0));
    const shipIcons = { interceptor: "🚀", saucer: "🛸", orbiter: "🛰️", comet: "☄️" };

    this.players.forEach((p, idx) => {
      if (p.eliminated) return;
      const laneFrac = this.players.length === 1 ? 0.5 : (idx + 0.5) / this.players.length;
      const altFrac = Math.min(1, (p.score || 0) / raceTarget);
      const x = laneLeft + laneFrac * Math.max(60, laneRight - laneLeft);
      const y = botSafe - 16 - altFrac * Math.max(40, climbSpan - 42);

      const el = document.createElement("div");
      el.className = "ship-tag lite-tag";
      if (p.locked) el.classList.add("is-locked");
      if (this.activeTurnId === p.id) el.classList.add("is-turn");
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;

      const typed = this.typingMap.get(p.id) || "";
      const emote = this.emoteMap.get(p.id) || "";
      const rev = this.revealMap.get(p.id) || null;
      const revCls = rev ? (rev.valid ? (rev.points >= 65 ? "is-rare" : "") : "is-miss") : "";
      const revText = rev ? (rev.valid ? `${rev.answer} +${rev.points}` : "✕ TERTINGGAL") : "";
      const meta =
        this.mode === "relay"
          ? "♥".repeat(Math.max(0, p.lives || 0))
          : `${p.score || 0} km`;
      const metaColor = this.mode === "relay" ? "#f43f5e" : "#fbbf24";

      el.innerHTML = `
        <div class="ship-reveal ${revCls} ${rev ? "" : "hidden"}">${this._esc(revText)}</div>
        <div class="ship-typing ${typed ? "" : "hidden"}">${this._esc(typed)}</div>
        <div class="ship-emote ${emote ? "" : "hidden"}">${this._esc(emote)}</div>
        <div class="ship-pill">
          <span class="ship-dot" style="background:${p.color || "#22d3ee"}"></span>
          <span>${shipIcons[p.shipType] || "🚀"}</span>
          <span class="ship-name">${this._esc(p.name)}</span>
          <span class="ship-meta" style="color:${metaColor}">${meta}</span>
        </div>
      `;
      this.overlayEl.appendChild(el);
    });
  }

  _esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  setTension() {}

  setLiveTyping(playerId, text) {
    if (!text) this.typingMap.delete(playerId);
    else this.typingMap.set(playerId, text);
    this._renderNodes();
  }

  spawnEmote(playerId, emoji) {
    this.emoteMap.set(playerId, emoji);
    this._renderNodes();
    setTimeout(() => {
      if (this.emoteMap.get(playerId) === emoji) {
        this.emoteMap.delete(playerId);
        this._renderNodes();
      }
    }, 2000);
  }

  showShipReveal(entries = []) {
    this.revealMap.clear();
    for (const e of entries) this.revealMap.set(e.playerId, e);
    this._renderNodes();
  }

  clearShipReveals() {
    this.revealMap.clear();
    this._renderNodes();
  }

  triggerWarp() {}
  triggerExplosion() {}

  destroy() {
    this.stageEl.innerHTML = "";
    this.overlayEl.innerHTML = "";
  }
};
