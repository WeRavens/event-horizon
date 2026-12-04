// ============================================================================
// EVENT HORIZON — PIXIJS 2D VERTICAL ROCKET LAUNCH RENDERER
// Reverse-Palung Concept: Rockets launch UPWARD from Earth's Sky -> Clouds ->
// Stratosphere -> Orbit & Moon -> Colorful Deep Galaxy!
// Calm on the eyes, zero dizzying rotation, super intuitive vertical race!
// ============================================================================
window.PixiSpaceRenderer = class PixiSpaceRenderer {
  constructor(stageEl, overlayEl) {
    this.stageEl = stageEl;
    this.overlayEl = overlayEl;
    this.disposed = false;

    this.phase = "launchpad";
    this.mode = "classic";
    this.tension = 0;
    this.relayProgress = 0; // Always updates for Asteroid descent regardless of whose turn!
    this.warpBoost = 0;
    this.lasers = [];
    this.shakeTime = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.activeTurnId = null;
    this.roundsTotal = 5;
    this.cameraAlt = 0; // 0..1 altitude progress
    this.targetAlt = 0;
    this.stylePreset = localStorage.getItem("eh_style_preset") || "nebula";

    this.shipMap = new Map();
    this.particles = [];
    this.rings = [];

    this._initApp();
    this._bindEvents();
    this.applyStylePreset(this.stylePreset);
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

  _lerpColor(c1, c2, t) {
    const k = Math.max(0, Math.min(1, t));
    const r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255;
    const r2 = (c2 >> 16) & 255, g2 = (c2 >> 8) & 255, b2 = c2 & 255;
    const r = Math.round(r1 + (r2 - r1) * k);
    const g = Math.round(g1 + (g2 - g1) * k);
    const b = Math.round(b1 + (b2 - b1) * k);
    return (r << 16) | (g << 8) | b;
  }

  _initApp() {
    this.stageEl.innerHTML = "";
    this.app = new PIXI.Application({
      resizeTo: window,
      backgroundColor: 0x0b1d3a,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true
    });
    this.stageEl.appendChild(this.app.view);

    this.root = new PIXI.Container();
    this.app.stage.addChild(this.root);

    this.skyGfx = new PIXI.Graphics();
    this.bgLayer = new PIXI.Container();
    this.zoneGfx = new PIXI.Graphics();
    this.cloudLayer = new PIXI.Container();
    this.trailLayer = new PIXI.Graphics();
    this.shipLayer = new PIXI.Container();
    this.fxLayer = new PIXI.Container();

    this.root.addChild(
      this.skyGfx,
      this.bgLayer,
      this.zoneGfx,
      this.cloudLayer,
      this.trailLayer,
      this.shipLayer,
      this.fxLayer
    );

    this.glowTex = this._createRadialTexture(128, [
      [0, "rgba(255,255,255,1)"],
      [0.35, "rgba(255,200,90,0.45)"],
      [1, "rgba(0,0,0,0)"]
    ]);
    this.nebulaTex = this._createRadialTexture(256, [
      [0, "rgba(255,255,255,0.28)"],
      [0.5, "rgba(255,255,255,0.1)"],
      [1, "rgba(0,0,0,0)"]
    ]);

    this._buildSkyAndCosmos();
    this._buildAsteroidLock();

    this.app.ticker.add((delta) => this._tick(delta / 60));
  }

  _buildSkyAndCosmos() {
    // 1. Colorful Nebula Clouds (fade in above 35% altitude)
    this.nebula1 = new PIXI.Sprite(this.nebulaTex);
    this.nebula1.anchor.set(0.5);
    this.nebula1.blendMode = PIXI.BLEND_MODES.ADD;
    this.nebula1.tint = 0x22d3ee;
    this.nebula1.scale.set(3.4, 2.2);

    this.nebula2 = new PIXI.Sprite(this.nebulaTex);
    this.nebula2.anchor.set(0.5);
    this.nebula2.blendMode = PIXI.BLEND_MODES.ADD;
    this.nebula2.tint = 0xff4d9e;
    this.nebula2.scale.set(3.0, 2.5);

    this.bgLayer.addChild(this.nebula1, this.nebula2);

    // 2. Decorative Space Landmarks (Moon, Ringed Planet, Coral Moon)
    this.moonGfx = new PIXI.Graphics();
    this.moonGfx.beginFill(0xe2e8f0, 0.92);
    this.moonGfx.drawCircle(0, 0, 34);
    this.moonGfx.endFill();
    this.moonGfx.beginFill(0x94a3b8, 0.45);
    this.moonGfx.drawCircle(-10, -8, 7);
    this.moonGfx.drawCircle(11, 9, 5);
    this.moonGfx.endFill();

    this.planetGfx = new PIXI.Graphics();
    this.planetGfx.beginFill(0x22d3ee, 0.9);
    this.planetGfx.drawCircle(0, 0, 44);
    this.planetGfx.endFill();
    this.planetGfx.lineStyle(4, 0xffc83d, 0.75);
    this.planetGfx.drawEllipse(0, 0, 74, 18);

    this.coralMoonGfx = new PIXI.Graphics();
    this.coralMoonGfx.beginFill(0xff6b9d, 0.88);
    this.coralMoonGfx.drawCircle(0, 0, 22);
    this.coralMoonGfx.endFill();

    this.bgLayer.addChild(this.moonGfx, this.planetGfx, this.coralMoonGfx);

    // 3. Twinkling Stars + Vertical Hyperjump Streaks
    this.starStreakGfx = new PIXI.Graphics();
    this.bgLayer.addChild(this.starStreakGfx);

    this.stars = [];
    const starCols = [0xffffff, 0x22d3ee, 0xffc83d, 0xff4d9e, 0x2ee59d];
    for (let i = 0; i < 140; i++) {
      const layer = (i % 3) + 1;
      const col = starCols[i % starCols.length];
      const g = new PIXI.Graphics();
      g.beginFill(col, 0.45 + layer * 0.18);
      g.drawCircle(0, 0, layer === 3 ? 2.0 : layer === 2 ? 1.3 : 0.85);
      g.endFill();
      g.x = Math.random() * window.innerWidth;
      g.y = Math.random() * window.innerHeight;
      this.bgLayer.addChild(g);
      this.stars.push({ g, col, layer, phase: Math.random() * Math.PI * 2 });
    }

    // 4. Fluffy Troposphere Clouds (visible at low altitude 0..45%)
    this.clouds = [];
    for (let i = 0; i < 9; i++) {
      const cg = new PIXI.Graphics();
      cg.beginFill(0xffffff, 0.24);
      cg.drawEllipse(0, 0, 56 + (i % 3) * 20, 20);
      cg.drawEllipse(-26, -6, 30, 16);
      cg.drawEllipse(24, -4, 34, 15);
      cg.endFill();
      cg.x = Math.random() * window.innerWidth;
      cg.y = Math.random() * window.innerHeight;
      this.cloudLayer.addChild(cg);
      this.clouds.push({ g: cg, speedX: 8 + (i % 3) * 5, speedY: 22 + (i % 2) * 12 });
    }
  }

  _buildAsteroidLock() {
    // 1. Fiery Asteroid descending toward targeted rocket
    this.asteroidGroup = new PIXI.Container();
    const fireGlow = new PIXI.Sprite(this.glowTex);
    fireGlow.anchor.set(0.5);
    fireGlow.tint = 0xff6b35;
    fireGlow.scale.set(0.85);
    fireGlow.blendMode = PIXI.BLEND_MODES.ADD;

    const flameTail = new PIXI.Graphics();
    flameTail.beginFill(0xf97316, 0.72);
    flameTail.drawPolygon([-14, -4, 0, -42, 14, -4]);
    flameTail.endFill();

    const rock = new PIXI.Graphics();
    rock.lineStyle(2, 0xfbbf24, 0.9);
    rock.beginFill(0x57534e, 1);
    rock.drawPolygon([-15, -6, -6, -15, 9, -13, 16, -2, 11, 13, -4, 15, -15, 7]);
    rock.endFill();
    rock.beginFill(0x292524, 0.85);
    rock.drawCircle(-4, -3, 3.5);
    rock.drawCircle(5, 4, 2.5);
    rock.endFill();

    this.asteroidGroup.addChild(fireGlow, flameTail, rock);
    this.asteroidGroup.visible = false;
    this.asteroidFireGlow = fireGlow;

    // 2. Crisp Target Lock Reticle around the targeted rocket
    this.targetReticle = new PIXI.Graphics();
    this.targetReticle.lineStyle(2, 0xf43f5e, 0.92);
    this.targetReticle.drawCircle(0, 0, 28);
    this.targetReticle.moveTo(-35, 0); this.targetReticle.lineTo(-22, 0);
    this.targetReticle.moveTo(22, 0); this.targetReticle.lineTo(35, 0);
    this.targetReticle.moveTo(0, -35); this.targetReticle.lineTo(0, -22);
    this.targetReticle.moveTo(0, 22); this.targetReticle.lineTo(0, 35);
    this.targetReticle.visible = false;

    this.fxLayer.addChild(this.targetReticle, this.asteroidGroup);
  }

  _drawRocketGraphic(shipType, hexInt) {
    // Drawn pointing RIGHT (+X), then rotated -90 deg so it points UP!
    const g = new PIXI.Graphics();
    // Bright thruster flame
    g.beginFill(0xffc83d, 0.95);
    g.drawPolygon([-10, -4.5, -24, 0, -10, 4.5]);
    g.endFill();
    g.beginFill(0xffffff, 0.9);
    g.drawPolygon([-10, -2.2, -17, 0, -10, 2.2]);
    g.endFill();

    if (shipType === "saucer") {
      g.lineStyle(2, 0xffffff, 0.92);
      g.beginFill(hexInt, 0.98);
      g.drawEllipse(0, 0, 14, 17);
      g.endFill();
      g.beginFill(0xf8fafc, 0.95);
      g.drawCircle(3, 0, 6);
      g.endFill();
    } else if (shipType === "orbiter") {
      g.beginFill(hexInt, 0.98);
      g.drawRoundedRect(-5, -18, 10, 10, 2);
      g.drawRoundedRect(-5, 8, 10, 10, 2);
      g.endFill();
      g.beginFill(0xf8fafc, 1);
      g.drawRoundedRect(-8, -6, 18, 12, 4);
      g.endFill();
      g.beginFill(hexInt, 1);
      g.drawPolygon([10, -5, 19, 0, 10, 5]);
      g.endFill();
    } else if (shipType === "comet") {
      g.beginFill(hexInt, 1);
      g.moveTo(20, 0);
      g.lineTo(-4, -10);
      g.lineTo(-12, 0);
      g.lineTo(-4, 10);
      g.closePath();
      g.endFill();
      g.beginFill(0xffffff, 0.95);
      g.drawCircle(6, 0, 3);
      g.endFill();
    } else {
      // Classic Rocket / Interceptor pointing UP after -PI/2 rotation
      g.beginFill(hexInt, 1);
      g.moveTo(21, 0);
      g.lineTo(-10, -11);
      g.lineTo(-6, 0);
      g.lineTo(-10, 11);
      g.closePath();
      g.endFill();
      g.beginFill(0xffffff, 0.95);
      g.drawCircle(4, 0, 3.2);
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
      metaEl.textContent = `${player.score || 0} km`;
      metaEl.style.color = "#fbbf24";
    }
    el.classList.toggle("is-eliminated", Boolean(player.eliminated));
    el.classList.toggle("is-locked", Boolean(player.locked));
    el.classList.toggle("is-turn", this.activeTurnId === player.id);
    return el;
  }

  applyStylePreset(presetName) {
    this.stylePreset = presetName || "nebula";
    if (this.nebula1 && this.nebula2) {
      if (this.stylePreset === "synthwave") {
        this.nebula1.tint = 0xff2a85;
        this.nebula2.tint = 0x00f0ff;
      } else if (this.stylePreset === "astral") {
        this.nebula1.tint = 0xfbbf24;
        this.nebula2.tint = 0x818cf8;
      } else {
        this.nebula1.tint = 0x22d3ee;
        this.nebula2.tint = 0xff4d9e;
      }
    }
  }

  syncState({ players = [], mode = "classic", phase = "launchpad", activeTurnId = null, roundsTotal = 5, relayTurnsCompleted = 0 } = {}) {
    this.mode = mode;
    this.phase = phase;
    this.activeTurnId = activeTurnId;
    this.roundsTotal = Number(roundsTotal) || 5;

    const list =
      players.length > 0
        ? players
        : [
            { id: "demo-1", name: "NOVA-01", shipType: "interceptor", color: "#22d3ee", score: 140, lives: 2 },
            { id: "demo-2", name: "ORION", shipType: "saucer", color: "#f59e0b", score: 220, lives: 2 },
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
        ? Math.max(100, this.roundsTotal * 75, ...list.map((p) => p.score || 0))
        : 260;

    let highestFrac = 0;
    list.forEach((p, idx) => {
      const hexInt = parseInt((p.color || "#22d3ee").replace("#", ""), 16);
      const laneFrac = list.length === 1 ? 0.5 : (idx + 0.5) / list.length;
      const altFrac = Math.min(1, (p.score || 0) / raceTarget);
      if (altFrac > highestFrac) highestFrac = altFrac;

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

        const body = this._drawRocketGraphic(p.shipType, hexInt);
        body.rotation = -Math.PI * 0.5; // Point UP!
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
          altFrac,
          currentAltFrac: altFrac,
          hoverPhase: idx * 1.35,
          trail: [],
          eliminated: false,
          tagEl: null
        };
        this.shipMap.set(p.id, entry);
      }

      entry.laneFrac = laneFrac;
      entry.altFrac = altFrac;
      entry.eliminated = Boolean(p.eliminated);
      entry.container.visible = !p.eliminated;
      entry.tagEl = this._ensureOverlayTag(p);
      entry.tagEl.classList.toggle("hidden", phase === "launchpad" || Boolean(p.eliminated));
    });

    this.targetAlt =
      mode === "relay" && phase === "playing"
        ? Math.min(1, 0.05 + (Number(relayTurnsCompleted) || 0) / 10)
        : players.length > 0
        ? highestFrac
        : 0.48;
    document.body.classList.toggle("crowd-compact", list.length >= 5);
    const showAsteroid = mode === "relay" && phase === "playing" && Boolean(activeTurnId);
    if (this.asteroidGroup) this.asteroidGroup.visible = showAsteroid;
    if (this.targetReticle) this.targetReticle.visible = showAsteroid;
  }

  setTension(t) {
    this.tension = Math.max(0, Math.min(1, Number(t) || 0));
  }

  setRelayProgress(p) {
    this.relayProgress = Math.max(0, Math.min(1, Number(p) || 0));
  }

  triggerLaserDeflect(playerId, color = "#22d3ee") {
    const entry = this.shipMap.get(playerId);
    if (!entry) return;
    const rx = entry.container.x;
    const ry = entry.container.y - 14;
    const ax = this.asteroidGroup && this.asteroidGroup.visible ? this.asteroidGroup.x : rx;
    const ay = this.asteroidGroup && this.asteroidGroup.visible ? this.asteroidGroup.y : Math.max(80, ry - 150);
    const hexInt = parseInt(String(color || "#22d3ee").replace("#", ""), 16) || 0x22d3ee;

    this.lasers.push({ x1: rx, y1: ry, x2: ax, y2: ay, color: hexInt, life: 1.0 });
    this._spawnBurst(ax, ay, 0xf97316, 22, false);
    this._spawnBurst(ax, ay, hexInt, 14, false);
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
        rev.textContent = "✕ TERTINGGAL";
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
    this.warpBoost = Math.min(2.6, this.warpBoost + 1.45);
    const entry = this.shipMap.get(playerId);
    const hexInt = parseInt(color.replace("#", ""), 16);
    const x = entry ? entry.container.x : this.app.screen.width * 0.5;
    const y = entry ? entry.container.y : this.app.screen.height * 0.52;
    this._spawnBurst(x, y, hexInt, 20, false);
    this._spawnBurst(x, y, 0xffc83d, 10, false);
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

    this.cameraAlt += (this.targetAlt - this.cameraAlt) * 0.04;
    const alt = this.cameraAlt;

    // 1. Dynamic Altitude Sky Gradient (Troposphere Blue -> Stratosphere -> Deep Cosmos!)
    let topCol, botCol;
    if (alt < 0.35) {
      const k = alt / 0.35;
      topCol = this._lerpColor(0x0c4a6e, 0x1e1b4b, k);
      botCol = this._lerpColor(0x0284c7, 0x0f172a, k);
    } else {
      const k = (alt - 0.35) / 0.65;
      topCol = this._lerpColor(0x1e1b4b, 0x070a1b, k);
      botCol = this._lerpColor(0x0f172a, 0x0b1026, k);
    }
    this.skyGfx.clear();
    const bands = 10;
    const bandH = Math.ceil(h / bands);
    for (let b = 0; b < bands; b++) {
      this.skyGfx.beginFill(this._lerpColor(topCol, botCol, b / (bands - 1)), 1);
      this.skyGfx.drawRect(0, b * bandH, w, bandH + 1);
      this.skyGfx.endFill();
    }

    // 2. Stars & Nebulas fade in smoothly as rockets climb above atmosphere!
    const spaceVis = Math.max(0.15, Math.min(1, alt * 1.6));
    this.nebula1.alpha = spaceVis * 0.5;
    this.nebula2.alpha = spaceVis * 0.45;
    this.nebula1.x = w * 0.3;
    this.nebula1.y = vvTop + vvH * 0.35;
    this.nebula2.x = w * 0.75;
    this.nebula2.y = vvTop + vvH * 0.52;

    // Landmark positions rise & pass peacefully based on altitude
    this.moonGfx.x = w * 0.16;
    this.moonGfx.y = vvTop + vvH * 0.42 + (alt - 0.45) * 260;
    this.moonGfx.alpha = Math.max(0, Math.min(0.95, (alt - 0.15) * 2));

    this.planetGfx.x = w * 0.84;
    this.planetGfx.y = vvTop + vvH * 0.36 + (alt - 0.82) * 240;
    this.planetGfx.alpha = Math.max(0, Math.min(0.95, (alt - 0.42) * 2));

    this.coralMoonGfx.x = w * 0.88;
    this.coralMoonGfx.y = vvTop + vvH * 0.65 + (alt - 0.65) * 220;
    this.coralMoonGfx.alpha = Math.max(0, Math.min(0.9, (alt - 0.3) * 2));

    // Clouds fade out above 48% altitude and drift downward as rockets climb
    const cloudAlpha = Math.max(0, 1 - alt * 2.1);
    this.cloudLayer.visible = cloudAlpha > 0.02;
    if (this.cloudLayer.visible) {
      this.cloudLayer.alpha = cloudAlpha;
      for (const c of this.clouds) {
        c.g.x += c.speedX * dt;
        c.g.y += (c.speedY + this.warpBoost * 160) * dt;
        if (c.g.x > w + 90) c.g.x = -90;
        if (c.g.y > h + 50) {
          c.g.y = -40;
          c.g.x = Math.random() * w;
        }
      }
    }

    // Vertical downward-moving stars & Hyperjump streaks!
    this.starStreakGfx.clear();
    const showStreaks = this.warpBoost > 0.14;
    for (const s of this.stars) {
      s.phase += dt * 1.3;
      const moveY = s.layer * (14 + this.warpBoost * 240) * dt;
      s.g.y += moveY;
      if (s.g.y > h + 10) {
        s.g.y = -10;
        s.g.x = Math.random() * w;
      }
      s.g.alpha = spaceVis * (0.55 + 0.45 * Math.sin(s.phase));
      if (showStreaks && s.layer >= 2) {
        this.starStreakGfx.lineStyle(s.layer === 3 ? 2.2 : 1.3, s.col, Math.min(0.9, this.warpBoost * 0.6));
        this.starStreakGfx.moveTo(s.g.x, s.g.y);
        this.starStreakGfx.lineTo(s.g.x, s.g.y - this.warpBoost * 28 * s.layer);
      }
    }
    this.warpBoost *= 0.93;

    // 3. Vertical Rocket Lanes (Dynamically between .prompt-hud bottom and active bottom dock!)
    const promptEl = document.querySelector(".prompt-hud");
    const promptBottom = promptEl ? promptEl.getBoundingClientRect().bottom : 0;
    const minPromptClear = promptBottom > 0 ? promptBottom + 44 : vvTop + (isKbOpen ? 120 : isPortrait ? 185 : 165);
    const topSafe = Math.max(vvTop + (isKbOpen ? 108 : 152), minPromptClear);

    const bottomDock = document.querySelector("#debrief-dock:not(.hidden), #command-dock:not(.hidden)");
    const dockTop = bottomDock ? bottomDock.getBoundingClientRect().top : 0;
    const fallbackBot = vvTop + vvH - (isKbOpen ? 82 : isPortrait ? 142 : 122);
    const botSafe = dockTop > 0 ? Math.min(fallbackBot, dockTop - 26) : fallbackBot;

    const climbSpan = Math.max(45, botSafe - topSafe);
    const laneLeft = isPortrait ? 44 : Math.max(85, w * 0.16);
    const laneRight = isPortrait ? w - 44 : Math.min(w - 85, w * 0.84);

    this.zoneGfx.clear();
    this.trailLayer.clear();
    let activeEntry = null;
    const tSec = performance.now() * 0.001;
    const projectedTags = [];

    for (const entry of this.shipMap.values()) {
      if (entry.eliminated) continue;
      entry.currentAltFrac += (entry.altFrac - entry.currentAltFrac) * 0.07;

      const x = laneLeft + entry.laneFrac * Math.max(60, laneRight - laneLeft);
      // In Asteroid Lock (relay), keep rockets in calm lower-sky defense formation so Asteroid has plenty of room!
      const baseAltY =
        this.mode === "relay"
          ? botSafe - 16
          : botSafe - 10 - entry.currentAltFrac * Math.max(20, climbSpan - 16);
      const hoverX = Math.sin(tSec * 1.15 + entry.hoverPhase) * 2.5;
      const y = baseAltY + Math.cos(tSec * 1.4 + entry.hoverPhase) * 3.5;

      // Subtle vertical lane guide line
      this.zoneGfx.lineStyle(1, 0x38bdf8, 0.12);
      this.zoneGfx.moveTo(x, topSafe);
      this.zoneGfx.lineTo(x, botSafe);

      entry.container.x = x + hoverX;
      entry.container.y = y;

      // Vertical exhaust trail below rocket
      entry.trail.push({ x: entry.container.x, y: y + 18 });
      if (entry.trail.length > 14) entry.trail.shift();
      for (let i = 1; i < entry.trail.length; i++) {
        const alpha = (i / entry.trail.length) * 0.45;
        this.trailLayer.lineStyle(2.6, entry.hexInt, alpha);
        this.trailLayer.moveTo(entry.trail[i - 1].x, entry.trail[i - 1].y);
        this.trailLayer.lineTo(entry.trail[i].x, entry.trail[i].y);
      }

      if (entry.id === this.activeTurnId) activeEntry = entry;
      if (entry.tagEl && this.phase !== "launchpad") {
        projectedTags.push({ el: entry.tagEl, sx: entry.container.x, sy: y - 22 });
      }
    }

    // Anti-overlap decluttering for ship tags (especially 5-8 players on mobile!)
    const minTagX = isPortrait ? 52 : 66;
    const maxTagX = Math.max(minTagX, w - minTagX);
    const minTagY = Math.max(vvTop + 90, topSafe - 10);
    const maxTagY = Math.max(minTagY, botSafe + 4);
    const xThresh = isPortrait ? 92 : 122;
    const yStep = this.phase === "reveal" ? 44 : 28;

    projectedTags.sort((a, b) => a.sy - b.sy);
    for (let i = 0; i < projectedTags.length; i++) {
      projectedTags[i].sx = Math.max(minTagX, Math.min(maxTagX, projectedTags[i].sx));
      projectedTags[i].sy = Math.max(minTagY, Math.min(maxTagY, projectedTags[i].sy));
      for (let j = i + 1; j < projectedTags.length; j++) {
        const dx = Math.abs(projectedTags[i].sx - projectedTags[j].sx);
        const dy = projectedTags[j].sy - projectedTags[i].sy;
        if (dx < xThresh && dy < yStep) {
          const pushed = projectedTags[i].sy + yStep;
          if (pushed <= maxTagY) {
            projectedTags[j].sy = pushed;
          } else {
            projectedTags[i].sy = Math.max(minTagY, projectedTags[i].sy - yStep);
          }
        }
      }
      const tag = projectedTags[i];
      tag.el.style.transform = `translate3d(${tag.sx.toFixed(1)}px, ${tag.sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }

    if (this.asteroidGroup && this.asteroidGroup.visible && activeEntry) {
      const rx = activeEntry.container.x;
      const ry = activeEntry.container.y;

      // Reticle locks onto the targeted rocket
      this.targetReticle.x = rx;
      this.targetReticle.y = ry;
      const retScale = 0.92 + Math.sin(performance.now() * 0.01) * 0.1;
      this.targetReticle.scale.set(retScale);

      // Asteroid ALWAYS descends smoothly for whichever player is targeted (uses relayProgress!)
      const prog = Math.max(this.tension, this.relayProgress);
      const startY = topSafe + 8;
      const endY = Math.max(startY + 24, ry - 42);
      const targetAx = rx;
      const targetAy = startY + (endY - startY) * Math.min(1, prog);
      this.asteroidGroup.x += (targetAx - this.asteroidGroup.x) * 0.16;
      this.asteroidGroup.y += (targetAy - this.asteroidGroup.y) * 0.16;
      this.asteroidGroup.scale.set(0.95 + prog * 0.35);
      this.asteroidFireGlow.tint = prog > 0.65 ? 0xf43f5e : 0xff6b35;

      // Subtle targeting beam from asteroid to rocket
      this.trailLayer.lineStyle(1.5, prog > 0.65 ? 0xf43f5e : 0xfbbf24, 0.45);
      this.trailLayer.moveTo(this.asteroidGroup.x, this.asteroidGroup.y + 12);
      this.trailLayer.lineTo(rx, ry - 24);
    }

    // Active Laser Beams blasting the Asteroid!
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const lz = this.lasers[i];
      lz.life -= dt * 3.4;
      if (lz.life <= 0) {
        this.lasers.splice(i, 1);
        continue;
      }
      this.trailLayer.lineStyle(7 * lz.life, lz.color, 0.45 * lz.life);
      this.trailLayer.moveTo(lz.x1, lz.y1);
      this.trailLayer.lineTo(lz.x2, lz.y2);
      this.trailLayer.lineStyle(2.5 * lz.life, 0xffffff, 0.95 * lz.life);
      this.trailLayer.moveTo(lz.x1, lz.y1);
      this.trailLayer.lineTo(lz.x2, lz.y2);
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
