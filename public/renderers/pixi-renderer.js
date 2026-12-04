// ============================================================================
// EVENT HORIZON — PIXIJS 2D WEBGL GALAXY HYPERDRIVE RACE RENDERER
// Calm horizontal racing lanes from Left -> Right toward the Destination Planet!
// Zero dizzying rotation; ships advance forward with score & Hyperjump streaks.
// ============================================================================
window.PixiSpaceRenderer = class PixiSpaceRenderer {
  constructor(stageEl, overlayEl) {
    this.stageEl = stageEl;
    this.overlayEl = overlayEl;
    this.disposed = false;

    this.phase = "launchpad";
    this.mode = "classic";
    this.tension = 0;
    this.warpBoost = 0;
    this.shakeTime = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.activeTurnId = null;
    this.stylePreset = localStorage.getItem("eh_style_preset") || "nebula";

    this.shipMap = new Map();
    this.particles = [];
    this.rings = [];

    this._initApp();
    this._bindEvents();
    this.applyStylePreset(this.stylePreset);
  }

  _getPresetColors(name) {
    if (name === "synthwave") {
      return { bg: 0x090414, accentA: 0xff2a85, accentB: 0x22d3ee, nebA: 0xd946ef, nebB: 0x0ea5e9, planet: 0xa855f7 };
    }
    if (name === "astral") {
      return { bg: 0x07060d, accentA: 0xfbbf24, accentB: 0xfef08a, nebA: 0xd97706, nebB: 0x6366f1, planet: 0xf59e0b };
    }
    return { bg: 0x050814, accentA: 0x22d3ee, accentB: 0xf59e0b, nebA: 0x0ea5e9, nebB: 0x7c3aed, planet: 0x38bdf8 };
  }

  _createRadialTexture(size, stops) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const r = size * 0.5;
    const g = ctx.createRadialGradient(r, r, 1, r, r, r);
    for (const [stop, color] of stops) g.addColorStop(stop, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return PIXI.Texture.from(c);
  }

  _initApp() {
    this.stageEl.innerHTML = "";
    this.app = new PIXI.Application({
      resizeTo: window,
      backgroundColor: 0x050814,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true
    });
    this.stageEl.appendChild(this.app.view);

    this.root = new PIXI.Container();
    this.app.stage.addChild(this.root);

    this.bgLayer = new PIXI.Container();
    this.laneLayer = new PIXI.Graphics();
    this.planetLayer = new PIXI.Container();
    this.trailLayer = new PIXI.Graphics();
    this.shipLayer = new PIXI.Container();
    this.fxLayer = new PIXI.Container();
    this.root.addChild(this.bgLayer, this.laneLayer, this.planetLayer, this.trailLayer, this.shipLayer, this.fxLayer);

    this.glowTex = this._createRadialTexture(128, [
      [0, "rgba(255,255,255,1)"],
      [0.32, "rgba(245,158,11,0.45)"],
      [1, "rgba(0,0,0,0)"]
    ]);
    this.nebulaTex = this._createRadialTexture(256, [
      [0, "rgba(255,255,255,0.28)"],
      [0.45, "rgba(255,255,255,0.12)"],
      [1, "rgba(0,0,0,0)"]
    ]);

    this._buildBackground();
    this._buildDestinationPlanet();
    this._buildPlasmaOrb();

    this.app.ticker.add((delta) => this._tick(delta / 60));
  }

  _buildBackground() {
    this.nebula1 = new PIXI.Sprite(this.nebulaTex);
    this.nebula1.anchor.set(0.5);
    this.nebula1.blendMode = PIXI.BLEND_MODES.ADD;
    this.nebula1.scale.set(3.8, 2.3);
    this.nebula1.alpha = 0.6;

    this.nebula2 = new PIXI.Sprite(this.nebulaTex);
    this.nebula2.anchor.set(0.5);
    this.nebula2.blendMode = PIXI.BLEND_MODES.ADD;
    this.nebula2.scale.set(3.1, 2.8);
    this.nebula2.alpha = 0.5;

    this.starStreakGfx = new PIXI.Graphics();
    this.bgLayer.addChild(this.nebula1, this.nebula2, this.starStreakGfx);

    this.stars = [];
    for (let i = 0; i < 160; i++) {
      const layer = (i % 3) + 1;
      const rad = layer === 3 ? 1.9 : layer === 2 ? 1.25 : 0.8;
      const col = i % 8 === 0 ? 0x22d3ee : i % 13 === 0 ? 0xfde68a : 0xe2e8f0;
      const g = new PIXI.Graphics();
      g.beginFill(col, 0.35 + layer * 0.2);
      g.drawCircle(0, 0, rad);
      g.endFill();
      g.x = Math.random() * window.innerWidth;
      g.y = Math.random() * window.innerHeight;
      this.bgLayer.addChild(g);
      this.stars.push({ g, col, layer, baseAlpha: 0.35 + layer * 0.2, phase: Math.random() * Math.PI * 2 });
    }
  }

  _buildDestinationPlanet() {
    this.planetHalo = new PIXI.Sprite(this.glowTex);
    this.planetHalo.anchor.set(0.5);
    this.planetHalo.blendMode = PIXI.BLEND_MODES.ADD;
    this.planetHalo.scale.set(2.2);

    this.planetBody = new PIXI.Graphics();
    this.planetLayer.addChild(this.planetHalo, this.planetBody);
  }

  _drawPlanet(colorHex, ringHex) {
    this.planetBody.clear();
    this.planetBody.beginFill(colorHex, 0.92);
    this.planetBody.drawCircle(0, 0, 56);
    this.planetBody.endFill();
    this.planetBody.lineStyle(3, ringHex, 0.55);
    this.planetBody.drawEllipse(0, 0, 94, 24);
  }

  _buildPlasmaOrb() {
    this.plasmaOrb = new PIXI.Container();
    const glow = new PIXI.Sprite(this.glowTex);
    glow.anchor.set(0.5);
    glow.tint = 0xf43f5e;
    glow.scale.set(0.7);
    glow.blendMode = PIXI.BLEND_MODES.ADD;

    const core = new PIXI.Graphics();
    core.lineStyle(2.5, 0xfde047, 0.95);
    core.beginFill(0xf43f5e, 1);
    core.drawCircle(0, 0, 11);
    core.endFill();

    this.plasmaOrb.addChild(glow, core);
    this.plasmaOrb.visible = false;
    this.fxLayer.addChild(this.plasmaOrb);
  }

  _drawShipGraphic(shipType, hexInt) {
    const g = new PIXI.Graphics();
    g.beginFill(0xffffff, 0.85);
    g.drawPolygon([-9, -3.5, -20, 0, -9, 3.5]);
    g.endFill();

    if (shipType === "saucer") {
      g.lineStyle(1.8, 0xffffff, 0.92);
      g.beginFill(hexInt, 0.95);
      g.drawEllipse(0, 0, 15, 8.5);
      g.endFill();
      g.beginFill(0xe2e8f0, 0.95);
      g.drawCircle(0, -3, 5.5);
      g.endFill();
    } else if (shipType === "orbiter") {
      g.beginFill(hexInt, 0.95);
      g.drawRect(-5, -15, 10, 8.5);
      g.drawRect(-5, 6.5, 10, 8.5);
      g.endFill();
      g.beginFill(0xf1f5f9, 1);
      g.drawRoundedRect(-7, -5.5, 15, 11, 3);
      g.endFill();
    } else if (shipType === "comet") {
      g.beginFill(hexInt, 1);
      g.moveTo(18, 0);
      g.lineTo(-4, -9.5);
      g.lineTo(-12, 0);
      g.lineTo(-4, 9.5);
      g.closePath();
      g.endFill();
      g.beginFill(0xffffff, 0.9);
      g.drawCircle(5, 0, 2.8);
      g.endFill();
    } else {
      g.beginFill(hexInt, 1);
      g.moveTo(18, 0);
      g.lineTo(-11, -10.5);
      g.lineTo(-6, 0);
      g.lineTo(-11, 10.5);
      g.closePath();
      g.endFill();
      g.beginFill(0xffffff, 0.92);
      g.drawCircle(3, 0, 3);
      g.endFill();
    }
    return g;
  }

  _ensureOverlayTag(player) {
    let el = this.overlayEl.querySelector(`[data-ship-tag="${CSS.escape(player.id)}"]`);
    if (!el) {
      el = document.createElement("div");
      el.className = "ship-tag";
      el.dataset.shipTag = player.id;
      el.innerHTML = `
        <div class="ship-reveal hidden"></div>
        <div class="ship-typing hidden"></div>
        <div class="ship-emote hidden"></div>
        <div class="ship-pill">
          <span class="ship-dot"></span>
          <span class="ship-name"></span>
          <span class="ship-meta"></span>
        </div>
      `;
      this.overlayEl.appendChild(el);
    }
    el.querySelector(".ship-dot").style.background = player.color || "#22d3ee";
    el.querySelector(".ship-name").textContent = player.name;
    const metaEl = el.querySelector(".ship-meta");
    if (this.mode === "relay") {
      metaEl.textContent = player.eliminated ? "💀" : "♥".repeat(Math.max(0, player.lives || 0));
      metaEl.style.color = "#f43f5e";
    } else {
      metaEl.textContent = `${player.score || 0} LY`;
      metaEl.style.color = "#fbbf24";
    }
    el.classList.toggle("is-eliminated", Boolean(player.eliminated));
    el.classList.toggle("is-locked", Boolean(player.locked));
    el.classList.toggle("is-turn", this.activeTurnId === player.id);
    return el;
  }

  applyStylePreset(presetName) {
    this.stylePreset = presetName || "nebula";
    const pal = this._getPresetColors(this.stylePreset);
    if (this.app?.renderer) this.app.renderer.background.color = pal.bg;
    if (this.nebula1) this.nebula1.tint = pal.nebA;
    if (this.nebula2) this.nebula2.tint = pal.nebB;
    if (this.planetHalo) this.planetHalo.tint = pal.planet;
    this._drawPlanet(pal.planet, pal.accentB);
  }

  syncState({ players = [], mode = "classic", phase = "launchpad", activeTurnId = null, roundsTotal = 5 } = {}) {
    this.mode = mode;
    this.phase = phase;
    this.activeTurnId = activeTurnId;

    const list =
      players.length > 0
        ? players
        : [
            { id: "demo-1", name: "NOVA-01", shipType: "interceptor", color: "#22d3ee", score: 140, lives: 2 },
            { id: "demo-2", name: "ORION", shipType: "saucer", color: "#f59e0b", score: 210, lives: 2 },
            { id: "demo-3", name: "VEGA", shipType: "orbiter", color: "#10b981", score: 95, lives: 2 },
            { id: "demo-4", name: "LYRA", shipType: "comet", color: "#a855f7", score: 65, lives: 2 }
          ];

    const keep = new Set(list.map((p) => p.id));
    for (const [id, entry] of this.shipMap.entries()) {
      if (!keep.has(id)) {
        this.shipLayer.removeChild(entry.container);
        entry.container.destroy({ children: true });
        if (entry.tagEl) entry.tagEl.remove();
        this.shipMap.delete(id);
      }
    }

    const raceTarget =
      players.length > 0
        ? Math.max(100, (Number(roundsTotal) || 5) * 75, ...list.map((p) => p.score || 0))
        : 260;
    list.forEach((p, idx) => {
      const hexInt = parseInt((p.color || "#22d3ee").replace("#", ""), 16);
      const laneFrac = list.length === 1 ? 0.5 : (idx + 0.5) / list.length;
      const progressFrac = Math.min(1, (p.score || 0) / raceTarget);
      let entry = this.shipMap.get(p.id);

      if (!entry || entry.shipType !== p.shipType || entry.color !== p.color) {
        if (entry) {
          this.shipLayer.removeChild(entry.container);
          entry.container.destroy({ children: true });
        }
        const container = new PIXI.Container();
        const halo = new PIXI.Sprite(this.glowTex);
        halo.anchor.set(0.5);
        halo.tint = hexInt;
        halo.scale.set(0.45);
        halo.alpha = 0.55;
        halo.blendMode = PIXI.BLEND_MODES.ADD;

        const body = this._drawShipGraphic(p.shipType, hexInt);
        container.addChild(halo, body);
        this.shipLayer.addChild(container);

        entry = {
          id: p.id,
          shipType: p.shipType,
          color: p.color,
          hexInt,
          container,
          body,
          laneFrac,
          progressFrac,
          currentFrac: progressFrac,
          hoverPhase: idx * 1.35,
          trail: [],
          eliminated: false,
          tagEl: null
        };
        this.shipMap.set(p.id, entry);
      }

      entry.laneFrac = laneFrac;
      entry.progressFrac = progressFrac;
      entry.eliminated = Boolean(p.eliminated);
      entry.container.visible = !p.eliminated;
      entry.tagEl = this._ensureOverlayTag(p);
      entry.tagEl.classList.toggle("hidden", phase === "launchpad" || Boolean(p.eliminated));
    });

    this.plasmaOrb.visible = mode === "relay" && phase === "playing" && Boolean(activeTurnId);
  }

  setTension(t) {
    this.tension = Math.max(0, Math.min(1, Number(t) || 0));
  }

  setLiveTyping(playerId, text) {
    const entry = this.shipMap.get(playerId);
    if (!entry || !entry.tagEl) return;
    const bubble = entry.tagEl.querySelector(".ship-typing");
    if (!bubble) return;
    if (text) {
      bubble.textContent = text;
      bubble.classList.remove("hidden");
    } else {
      bubble.classList.add("hidden");
    }
  }

  spawnEmote(playerId, emoji) {
    const entry = this.shipMap.get(playerId);
    if (!entry || !entry.tagEl) return;
    const el = entry.tagEl.querySelector(".ship-emote");
    if (!el) return;
    el.textContent = emoji;
    el.classList.remove("hidden");
    clearTimeout(entry._emoteTimer);
    entry._emoteTimer = setTimeout(() => el.classList.add("hidden"), 2200);
  }

  showShipReveal(entries = []) {
    for (const e of entries) {
      const entry = this.shipMap.get(e.playerId);
      if (!entry || !entry.tagEl) continue;
      const rev = entry.tagEl.querySelector(".ship-reveal");
      if (!rev) continue;
      rev.classList.remove("hidden", "is-miss", "is-rare");
      if (e.valid) {
        rev.textContent = `${e.answer} +${e.points}`;
        if (e.points >= 65) rev.classList.add("is-rare");
      } else {
        rev.textContent = "✕ TERSERET";
        rev.classList.add("is-miss");
      }
    }
  }

  clearShipReveals() {
    for (const entry of this.shipMap.values()) {
      const rev = entry.tagEl?.querySelector(".ship-reveal");
      if (rev) rev.classList.add("hidden");
    }
  }

  _spawnBurst(x, y, hexInt, count = 26, isBig = false) {
    const ring = new PIXI.Graphics();
    ring.blendMode = PIXI.BLEND_MODES.ADD;
    ring.lineStyle(isBig ? 4 : 2.5, hexInt, 0.95);
    ring.drawCircle(0, 0, 16);
    ring.x = x;
    ring.y = y;
    this.fxLayer.addChild(ring);
    this.rings.push({ g: ring, scale: 1, alpha: 0.95, speed: isBig ? 16 : 10 });

    for (let i = 0; i < count; i++) {
      const p = new PIXI.Graphics();
      p.blendMode = PIXI.BLEND_MODES.ADD;
      p.beginFill(hexInt, 1);
      p.drawCircle(0, 0, (isBig ? 2.5 : 1.8) + Math.random() * 2.5);
      p.endFill();
      p.x = x;
      p.y = y;
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = (isBig ? 3.8 : 2.2) + Math.random() * (isBig ? 6 : 4);
      this.fxLayer.addChild(p);
      this.particles.push({ g: p, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, alpha: 1 });
    }
  }

  triggerWarp(playerId, color = "#22d3ee") {
    this.warpBoost = Math.min(2.6, this.warpBoost + 1.4);
    const entry = this.shipMap.get(playerId);
    const hexInt = parseInt(color.replace("#", ""), 16);
    const x = entry ? entry.container.x : this.app.screen.width * 0.5;
    const y = entry ? entry.container.y : this.app.screen.height * 0.52;
    this._spawnBurst(x, y, hexInt, 24, false);
  }

  triggerExplosion(playerId) {
    this.shakeTime = 0.52;
    const entry = this.shipMap.get(playerId);
    const x = entry ? entry.container.x : this.app.screen.width * 0.5;
    const y = entry ? entry.container.y : this.app.screen.height * 0.52;
    this._spawnBurst(x, y, 0xf43f5e, 44, true);
    this._spawnBurst(x, y, 0xfde047, 18, true);
  }

  _bindEvents() {
    this._onPointer = (e) => {
      this.pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
      this.pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", this._onPointer, { passive: true });
  }

  _tick(dt) {
    if (this.disposed || document.hidden) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const vvH = window.visualViewport ? window.visualViewport.height : h;
    const vvTop = window.visualViewport ? window.visualViewport.offsetTop : 0;
    const isPortrait = w < 640;
    const isKbOpen = document.body.classList.contains("kb-open");

    const topSafe = vvTop + (isKbOpen ? 102 : isPortrait ? 168 : 138);
    const botSafe = vvTop + vvH - (isKbOpen ? 76 : isPortrait ? 132 : 116);
    const laneTop = topSafe + 26;
    const laneH = Math.max(90, botSafe - laneTop);

    const startX = isPortrait ? 64 : 130;
    const finishX = w - (isPortrait ? 78 : 165);

    this.nebula1.x = w * 0.35;
    this.nebula1.y = vvTop + vvH * 0.45;
    this.nebula2.x = w * 0.72;
    this.nebula2.y = vvTop + vvH * 0.58;

    // Destination Planet anchored peacefully on the right horizon
    this.planetLayer.x = w - (isPortrait ? 26 : 58);
    this.planetLayer.y = vvTop + vvH * 0.5;
    this.planetLayer.scale.set(isPortrait ? 0.65 : 1);

    // Calm star drift (leftward so ships feel like they fly rightward)
    this.starStreakGfx.clear();
    const showStreaks = this.warpBoost > 0.14;
    for (const s of this.stars) {
      s.phase += dt * 1.2;
      s.g.x -= s.layer * (0.14 + this.warpBoost * 7.5) * dt * 24;
      if (s.g.x < -5) s.g.x = w + 5;
      s.g.alpha = s.baseAlpha * (0.6 + 0.4 * Math.sin(s.phase));
      if (showStreaks && s.layer >= 2) {
        this.starStreakGfx.lineStyle(s.layer === 3 ? 2 : 1.2, s.col, Math.min(0.85, this.warpBoost * 0.55));
        this.starStreakGfx.moveTo(s.g.x, s.g.y);
        this.starStreakGfx.lineTo(s.g.x + this.warpBoost * 24 * s.layer, s.g.y);
      }
    }
    this.warpBoost *= 0.93;

    // Draw subtle racing lanes & update ships
    this.laneLayer.clear();
    this.trailLayer.clear();
    let activeEntry = null;
    const tSec = performance.now() * 0.001;

    for (const entry of this.shipMap.values()) {
      if (entry.eliminated) continue;
      entry.currentFrac += (entry.progressFrac - entry.currentFrac) * 0.07;

      const laneY = laneTop + entry.laneFrac * laneH;
      const hoverY = Math.sin(tSec * 1.25 + entry.hoverPhase) * 4;
      const x = startX + entry.currentFrac * Math.max(80, finishX - startX);
      const y = laneY + hoverY;

      this.laneLayer.lineStyle(1, 0x38bdf8, 0.1);
      this.laneLayer.moveTo(startX - 20, laneY);
      this.laneLayer.lineTo(finishX + 20, laneY);

      entry.container.x = x;
      entry.container.y = y;
      entry.body.rotation = 0;

      // Ion thruster trail
      entry.trail.push({ x: x - 14, y });
      if (entry.trail.length > 14) entry.trail.shift();
      for (let i = 1; i < entry.trail.length; i++) {
        const alpha = (i / entry.trail.length) * 0.45;
        this.trailLayer.lineStyle(2.4, entry.hexInt, alpha);
        this.trailLayer.moveTo(entry.trail[i - 1].x, entry.trail[i - 1].y);
        this.trailLayer.lineTo(entry.trail[i].x, entry.trail[i].y);
      }

      if (entry.id === this.activeTurnId) activeEntry = entry;
      if (entry.tagEl && this.phase !== "launchpad") {
        entry.tagEl.style.transform = `translate3d(${x.toFixed(1)}px, ${(y - 20).toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    }

    if (this.plasmaOrb.visible && activeEntry) {
      const tx = activeEntry.container.x + 24;
      const ty = activeEntry.container.y - 4;
      this.plasmaOrb.x += (tx - this.plasmaOrb.x) * 0.18;
      this.plasmaOrb.y += (ty - this.plasmaOrb.y) * 0.18;
      const s = 0.85 + this.tension * 0.8 + Math.sin(performance.now() * (0.008 + this.tension * 0.02)) * 0.14;
      this.plasmaOrb.scale.set(s);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.scale += r.speed * dt;
      r.alpha -= dt * 1.65;
      r.g.scale.set(r.scale);
      r.g.alpha = Math.max(0, r.alpha);
      if (r.alpha <= 0) {
        this.fxLayer.removeChild(r.g);
        r.g.destroy();
        this.rings.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.g.x += p.vx;
      p.g.y += p.vy;
      p.vx *= 0.95;
      p.vy *= 0.95;
      p.alpha -= dt * 1.45;
      p.g.alpha = Math.max(0, p.alpha);
      if (p.alpha <= 0) {
        this.fxLayer.removeChild(p.g);
        p.g.destroy();
        this.particles.splice(i, 1);
      }
    }

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      this.root.x = (Math.random() - 0.5) * 10;
      this.root.y = (Math.random() - 0.5) * 10;
    } else {
      this.root.x = 0;
      this.root.y = 0;
    }
  }

  destroy() {
    this.disposed = true;
    window.removeEventListener("pointermove", this._onPointer);
    this.overlayEl.innerHTML = "";
    if (this.app) {
      this.app.destroy(true, { children: true, texture: true, baseTexture: true });
    }
  }
};
