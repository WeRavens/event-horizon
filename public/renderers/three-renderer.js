// ============================================================================
// EVENT HORIZON — THREE.JS 3D GALAXY HYPERDRIVE RACE RENDERER
// Calm, zero-eye-strain chase-cam fleet formation racing toward a distant
// luminous Planet & Warp Gate! Higher rarity = faster Hyperjump ahead!
// ============================================================================
window.ThreeSpaceRenderer = class ThreeSpaceRenderer {
  constructor(stageEl, overlayEl) {
    this.stageEl = stageEl;
    this.overlayEl = overlayEl;
    this.disposed = false;
    this.rafId = null;

    this.phase = "launchpad";
    this.mode = "classic";
    this.tension = 0;
    this.warpBoost = 0;
    this.fovKick = 0;
    this.shakeTime = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.activeTurnId = null;
    this.stylePreset = localStorage.getItem("eh_style_preset") || "nebula";

    this.liveTyping = new Map();
    this.shipMap = new Map();
    this.bursts = [];
    this.shockwaves = [];

    this._initScene();
    this._bindEvents();
    this.applyStylePreset(this.stylePreset);
    this.lastTime = performance.now();
    this._loop(this.lastTime);
  }

  _getPresetColors(name) {
    if (name === "synthwave") {
      return { bg: 0x120624, accentA: 0xff2a85, accentB: 0x00f0ff, nebA: 0xff2a85, nebB: 0x00f0ff, planet: 0xc026d3 };
    }
    if (name === "astral") {
      return { bg: 0x0e0b1d, accentA: 0xfbbf24, accentB: 0x38bdf8, nebA: 0xf59e0b, nebB: 0x818cf8, planet: 0xfbbf24 };
    }
    return { bg: 0x0b1026, accentA: 0x22d3ee, accentB: 0xffc83d, nebA: 0x00e5ff, nebB: 0xff4d9e, planet: 0x22d3ee };
  }

  _makeGlowTexture(innerRgba, midRgba, outerRgba) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.35, midRgba);
    g.addColorStop(1, outerRgba);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  _makeNebulaTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    for (let i = 0; i < 8; i++) {
      const x = 64 + Math.random() * 128;
      const y = 64 + Math.random() * 128;
      const r = 45 + Math.random() * 65;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,0.22)");
      g.addColorStop(0.55, "rgba(255,255,255,0.07)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    return new THREE.CanvasTexture(c);
  }

  _initScene() {
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x050814, 0.015);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / Math.max(1, vh), 0.1, 260);
    this.camera.position.set(0, 4.2, 10.5);
    this.camera.lookAt(0, 0.5, -18);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setSize(window.innerWidth, vh);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x050814, 1);
    this.stageEl.innerHTML = "";
    this.stageEl.appendChild(this.renderer.domElement);

    const amb = new THREE.AmbientLight(0x94a3b8, 0.85);
    const keyLight = new THREE.PointLight(0x38bdf8, 2.6, 65);
    keyLight.position.set(8, 12, 10);
    const goalLight = new THREE.PointLight(0xf59e0b, 3.0, 75);
    goalLight.position.set(0, 5, -36);
    this.scene.add(amb, keyLight, goalLight);
    this.keyLight = keyLight;
    this.goalLight = goalLight;

    this.glowTex = this._makeGlowTexture("rgba(255,255,255,1)", "rgba(255,205,120,0.45)", "rgba(0,0,0,0)");
    this.cyanGlowTex = this._makeGlowTexture("rgba(210,252,255,1)", "rgba(34,211,238,0.42)", "rgba(0,0,0,0)");
    this.nebulaTex = this._makeNebulaTexture();

    this._buildNebulaBackdrop();
    this._buildStarfield();
    this._buildDestinationPlanet();
    this._buildPlasmaCoreAndTether();
  }

  _buildNebulaBackdrop() {
    this.nebulaGroup = new THREE.Group();
    const specs = [
      { pos: [-16, 7, -42], scale: [38, 22, 1], color: 0x00e5ff, op: 0.34 },
      { pos: [16, -3, -46], scale: [40, 24, 1], color: 0xff4d9e, op: 0.32 },
      { pos: [0, 9, -54], scale: [48, 26, 1], color: 0x9d4edd, op: 0.36 },
      { pos: [-9, -7, -40], scale: [30, 18, 1], color: 0x2ee59d, op: 0.22 },
      { pos: [10, 8, -44], scale: [32, 18, 1], color: 0xffc83d, op: 0.22 }
    ];
    this.nebulaSprites = specs.map((s) => {
      const mat = new THREE.SpriteMaterial({
        map: this.nebulaTex,
        color: s.color,
        transparent: true,
        opacity: s.op,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(...s.pos);
      sp.scale.set(...s.scale);
      this.nebulaGroup.add(sp);
      return sp;
    });
    this.scene.add(this.nebulaGroup);
  }

  _buildStarfield() {
    const count = 1000;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0x22d3ee),
      new THREE.Color(0xffc83d),
      new THREE.Color(0xff4d9e),
      new THREE.Color(0x2ee59d),
      new THREE.Color(0xc084fc)
    ];

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 62;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 38;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90 - 25;
      const c = palette[i % palette.length];
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }

    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    this.starPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.32,
        map: this.cyanGlowTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.scene.add(this.starPoints);

    // Hyperspace Star-Streaks (shown during Hyperjump!)
    const streakCount = 110;
    const sGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(streakCount * 6);
    this.streakSeeds = [];
    for (let i = 0; i < streakCount; i++) {
      const x = (Math.random() - 0.5) * 40;
      const y = (Math.random() - 0.5) * 26;
      const z = (Math.random() - 0.5) * 70 - 20;
      this.streakSeeds.push({ x, y, z });
      sPos[i * 6] = x;
      sPos[i * 6 + 1] = y;
      sPos[i * 6 + 2] = z;
      sPos[i * 6 + 3] = x;
      sPos[i * 6 + 4] = y;
      sPos[i * 6 + 5] = z - 0.2;
    }
    sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
    this.streakMat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending
    });
    this.hyperspaceLines = new THREE.LineSegments(sGeo, this.streakMat);
    this.scene.add(this.hyperspaceLines);
  }

  _buildDestinationPlanet() {
    // Distant luminous Destination Planet + Ringed Warp Gate at the horizon
    this.destGroup = new THREE.Group();
    this.destGroup.position.set(0, 3.2, -38);

    this.planetMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      roughness: 0.55,
      metalness: 0.15
    });
    this.destPlanet = new THREE.Mesh(new THREE.SphereGeometry(5.2, 36, 36), this.planetMat);
    this.destGroup.add(this.destPlanet);

    // Atmosphere halo
    this.planetHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.cyanGlowTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.planetHalo.scale.set(17, 17, 1);
    this.destGroup.add(this.planetHalo);

    // Tilted planetary ring (colorful double ring!)
    this.planetRing = new THREE.Mesh(
      new THREE.RingGeometry(6.6, 8.8, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffc83d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending
      })
    );
    this.planetRing.rotation.x = Math.PI * 0.42;
    this.planetRing.rotation.y = 0.22;
    this.destGroup.add(this.planetRing);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(9.2, 10.2, 64),
      new THREE.MeshBasicMaterial({
        color: 0xff4d9e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending
      })
    );
    outerRing.rotation.x = Math.PI * 0.42;
    outerRing.rotation.y = 0.22;
    this.destGroup.add(outerRing);

    // Playful companion moons (Coral & Mint)
    const moonCoral = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xff6b9d, emissive: 0xff2a85, emissiveIntensity: 0.3, roughness: 0.4 })
    );
    moonCoral.position.set(-13.5, 4.5, 4);
    const moonMint = new THREE.Mesh(
      new THREE.SphereGeometry(1.2, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0x2ee59d, emissive: 0x10b981, emissiveIntensity: 0.3, roughness: 0.4 })
    );
    moonMint.position.set(13.0, -2.5, 6);
    this.destGroup.add(moonCoral, moonMint);

    // Floating colorful low-poly cosmic crystals along the race sides
    this.playfulProps = [];
    const propColors = [0x22d3ee, 0xff4d9e, 0xffc83d, 0x2ee59d, 0xa855f7];
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const col = propColors[i % propColors.length];
      const geo = i % 3 === 0 ? new THREE.OctahedronGeometry(0.48, 0) : new THREE.IcosahedronGeometry(0.42, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.35
      });
      const mesh = new THREE.Mesh(geo, mat);
      const baseY = -0.8 + Math.random() * 4.5;
      mesh.position.set(
        side * (7.2 + Math.random() * 5.8),
        baseY,
        4 - i * 2.3
      );
      this.scene.add(mesh);
      this.playfulProps.push({ mesh, baseY, phase: i * 0.9 });
    }

    // Cheerful colorful racing lane guide lines
    this.laneGuides = new THREE.Group();
    const laneCols = [0x22d3ee, 0xa855f7, 0x2ee59d, 0xffc83d, 0xff4d9e];
    [-6, -3, 0, 3, 6].forEach((lx, idx) => {
      const lGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(lx, -1.2, 8),
        new THREE.Vector3(lx, -1.2, -30)
      ]);
      const line = new THREE.Line(
        lGeo,
        new THREE.LineBasicMaterial({ color: laneCols[idx % laneCols.length], transparent: true, opacity: 0.24 })
      );
      this.laneGuides.add(line);
    });
    this.scene.add(this.destGroup, this.laneGuides);
  }

  _buildPlasmaCoreAndTether() {
    this.plasmaGroup = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.32, 1),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    const cage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.45, 1),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        wireframe: true,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending
      })
    );
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    glow.scale.set(2.0, 2.0, 1);
    this.plasmaGroup.add(core, cage, glow);
    this.plasmaCoreMesh = core;
    this.plasmaCageMesh = cage;
    this.plasmaGlow = glow;
    this.plasmaGroup.visible = false;
    this.scene.add(this.plasmaGroup);
  }

  _buildShipMesh(shipType, hexColor) {
    const group = new THREE.Group();
    const color = new THREE.Color(hexColor || "#22d3ee");
    const matMain = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.42,
      metalness: 0.6,
      roughness: 0.22
    });
    const matDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
    const matCockpit = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

    if (shipType === "saucer") {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.15, 20), matMain);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        matCockpit
      );
      dome.position.y = 0.06;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.52, 0.032, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending })
      );
      ring.rotation.x = Math.PI * 0.5;
      group.add(disc, dome, ring);
    } else if (shipType === "orbiter") {
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.68, 12), matCockpit);
      hull.rotation.x = Math.PI * 0.5;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.08), matDark);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.28), matMain);
      wingL.position.x = -0.48;
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.28), matMain);
      wingR.position.x = 0.48;
      group.add(hull, arm, wingL, wingR);
    } else if (shipType === "comet") {
      const dart = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), matMain);
      dart.scale.set(0.75, 0.52, 1.85);
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.6, 3), matDark);
      wing.rotation.x = Math.PI * 0.5;
      wing.scale.set(1.2, 1, 0.2);
      wing.position.z = -0.1;
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), matCockpit);
      nose.position.set(0, 0.08, 0.14);
      group.add(dart, wing, nose);
    } else {
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.92, 6), matMain);
      body.rotation.x = Math.PI * 0.5;
      const deltaWing = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.04, 0.36), matMain);
      deltaWing.position.z = -0.15;
      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.24), matDark);
      tailFin.position.set(0, 0.14, -0.26);
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), matCockpit);
      cockpit.scale.set(0.85, 0.7, 1.6);
      cockpit.position.set(0, 0.09, 0.1);
      group.add(body, deltaWing, tailFin, cockpit);
    }

    // Thruster flame pointing toward camera (+Z) since ship faces forward (-Z)!
    const thrusterCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.5, 10),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending
      })
    );
    thrusterCone.rotation.x = -Math.PI * 0.5;
    thrusterCone.position.z = -0.58;

    const engineGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.cyanGlowTex,
        color,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    engineGlow.scale.set(1.05, 1.05, 1);
    engineGlow.position.z = -0.48;
    group.add(thrusterCone, engineGlow);
    group.userData.thruster = thrusterCone;

    // Face forward (-Z toward destination planet)
    group.rotation.y = Math.PI;
    return group;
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
    this.renderer.setClearColor(pal.bg, 1);
    this.scene.fog.color.setHex(pal.bg);
    if (this.nebulaSprites && this.nebulaSprites.length >= 2) {
      this.nebulaSprites[0].material.color.setHex(pal.nebA);
      this.nebulaSprites[1].material.color.setHex(pal.nebB);
    }
    if (this.planetMat) {
      this.planetMat.color.setHex(pal.planet);
      this.planetMat.emissive.setHex(pal.planet);
    }
    if (this.planetHalo) this.planetHalo.material.color.setHex(pal.planet);
    if (this.planetRing) this.planetRing.material.color.setHex(pal.accentB);
    if (this.keyLight) this.keyLight.color.setHex(pal.accentA);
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

    const keepIds = new Set(list.map((p) => p.id));
    for (const [id, entry] of this.shipMap.entries()) {
      if (!keepIds.has(id)) {
        this.scene.remove(entry.mesh);
        if (entry.tagEl) entry.tagEl.remove();
        this.shipMap.delete(id);
      }
    }

    const total = list.length;
    const raceTarget =
      players.length > 0
        ? Math.max(100, (Number(roundsTotal) || 5) * 75, ...list.map((p) => p.score || 0))
        : 260;
    const isPortrait = window.innerWidth < 640;
    const spreadWidth = isPortrait ? Math.min(6.2, total * 1.45) : Math.min(11.5, total * 2.4);

    list.forEach((p, idx) => {
      const laneX = total === 1 ? 0 : -spreadWidth * 0.5 + (idx / (total - 1)) * spreadWidth;
      // Progress forward toward destination planet (-Z) scaled by total rounds!
      const progressRatio = Math.min(1, (p.score || 0) / raceTarget);
      const targetZ = 2.5 - progressRatio * 10.5;

      let entry = this.shipMap.get(p.id);
      if (!entry || entry.shipType !== p.shipType || entry.color !== p.color) {
        if (entry) this.scene.remove(entry.mesh);
        const mesh = this._buildShipMesh(p.shipType, p.color);
        mesh.position.set(laneX, 0, targetZ);
        this.scene.add(mesh);
        entry = {
          id: p.id,
          shipType: p.shipType,
          color: p.color,
          mesh,
          laneX,
          targetZ,
          hoverPhase: idx * 1.35,
          eliminated: false,
          tagEl: null
        };
        this.shipMap.set(p.id, entry);
      }

      entry.laneX = laneX;
      entry.targetZ = targetZ;
      entry.eliminated = Boolean(p.eliminated);
      entry.mesh.visible = !p.eliminated;
      entry.tagEl = this._ensureOverlayTag(p);
      entry.tagEl.classList.toggle("hidden", phase === "launchpad" || Boolean(p.eliminated));
    });

    this.plasmaGroup.visible = mode === "relay" && phase === "playing" && Boolean(activeTurnId);
  }

  setTension(t) {
    this.tension = Math.max(0, Math.min(1, Number(t) || 0));
  }

  setLiveTyping(playerId, text) {
    if (!text) this.liveTyping.delete(playerId);
    else this.liveTyping.set(playerId, text);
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

  _spawn3DBurst(originVec, hexColor, count = 36, isHuge = false) {
    const color = new THREE.Color(hexColor);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, isHuge ? 0.09 : 0.045, 10, 40),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending
      })
    );
    ring.position.copy(originVec);
    ring.lookAt(this.camera.position);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, scale: 1, alpha: 0.95, grow: isHuge ? 16 : 9 });

    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      sp.position.copy(originVec);
      const s = isHuge ? 0.42 : 0.25;
      sp.scale.set(s, s, 1);
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const spd = (isHuge ? 5.5 : 3.2) * (0.4 + Math.random() * 0.9);
      this.scene.add(sp);
      this.bursts.push({ sprite: sp, vel: dir.multiplyScalar(spd), alpha: 1 });
    }
  }

  triggerWarp(playerId, color = "#22d3ee") {
    this.warpBoost = Math.min(2.6, this.warpBoost + 1.45);
    this.fovKick = 5.5;
    const entry = this.shipMap.get(playerId);
    const pos = entry ? entry.mesh.position.clone() : new THREE.Vector3(0, 0, -2);
    this._spawn3DBurst(pos, color, 26, false);
    this._spawn3DBurst(pos, "#ff4d9e", 14, false);
    this._spawn3DBurst(pos, "#ffc83d", 14, false);
  }

  triggerExplosion(playerId) {
    this.shakeTime = 0.55;
    const entry = this.shipMap.get(playerId);
    const pos = entry ? entry.mesh.position.clone() : new THREE.Vector3(0, 0, -2);
    this._spawn3DBurst(pos, "#f43f5e", 68, true);
    this._spawn3DBurst(pos, "#fde047", 26, true);
  }

  _bindEvents() {
    this._onResize = () => {
      if (this.disposed) return;
      const w = window.innerWidth;
      const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    this._onPointer = (e) => {
      this.pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
      this.pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("resize", this._onResize);
    window.addEventListener("eh:viewport-resize", this._onResize);
    window.addEventListener("pointermove", this._onPointer, { passive: true });
  }

  _loop(now) {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame((t) => this._loop(t));
    if (document.hidden) return;

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const tSec = now * 0.001;

    const isPortrait = window.innerWidth < 640;
    const targetZ = (this.phase === "launchpad" ? 9.5 : 11.2) + (isPortrait ? 3.8 : 0);
    const targetY = isPortrait ? 5.2 : 4.2;
    const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * 0.42 : 0;
    const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * 0.42 : 0;
    if (this.shakeTime > 0) this.shakeTime -= dt;

    this.camera.position.x += (this.pointerX * 0.9 - this.camera.position.x) * 0.04 + shakeX;
    this.camera.position.y += (targetY - this.pointerY * 0.55 - this.camera.position.y) * 0.04 + shakeY;
    this.camera.position.z += (targetZ - this.camera.position.z) * 0.05;
    this.camera.lookAt(0, 0.6, -16);

    this.fovKick *= 0.91;
    const desiredFov = 56 + this.fovKick;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }

    // Gentle floating animation for colorful cosmic crystals
    if (this.playfulProps) {
      for (const prop of this.playfulProps) {
        prop.mesh.position.y = prop.baseY + Math.sin(tSec * 1.1 + prop.phase) * 0.28;
      }
    }

    // Gentle starfield forward travel (speeds up during Hyperjump!)
    const sPos = this.starPoints.geometry.attributes.position.array;
    const zSpd = (1.1 + this.warpBoost * 26) * dt;
    for (let i = 0; i < sPos.length; i += 3) {
      sPos[i + 2] += zSpd;
      if (sPos[i + 2] > 16) sPos[i + 2] = -68;
    }
    this.starPoints.geometry.attributes.position.needsUpdate = true;

    const streakArr = this.hyperspaceLines.geometry.attributes.position.array;
    const streakLen = Math.max(0.2, this.warpBoost * 10);
    this.streakMat.opacity = Math.min(0.88, Math.max(0, (this.warpBoost - 0.12) * 0.7));
    if (this.streakMat.opacity > 0.02) {
      for (let i = 0; i < this.streakSeeds.length; i++) {
        const sd = this.streakSeeds[i];
        sd.z += zSpd * 1.4;
        if (sd.z > 16) sd.z = -56;
        streakArr[i * 6] = sd.x;
        streakArr[i * 6 + 1] = sd.y;
        streakArr[i * 6 + 2] = sd.z;
        streakArr[i * 6 + 3] = sd.x;
        streakArr[i * 6 + 4] = sd.y;
        streakArr[i * 6 + 5] = sd.z - streakLen;
      }
      this.hyperspaceLines.geometry.attributes.position.needsUpdate = true;
    }
    this.warpBoost *= 0.93;

    // Update Ships in calm straight lanes!
    const proj = new THREE.Vector3();
    const w = window.innerWidth;
    const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    let activeShipPos = null;
    const projectedTags = [];

    for (const entry of this.shipMap.values()) {
      if (entry.eliminated) continue;
      entry.mesh.position.x += (entry.laneX - entry.mesh.position.x) * 0.08;
      entry.mesh.position.z += (entry.targetZ - entry.mesh.position.z) * 0.06;
      const y = Math.sin(tSec * 1.15 + entry.hoverPhase) * 0.14;
      entry.mesh.position.y = y;

      if (entry.mesh.userData.thruster) {
        const flameLen = 0.8 + Math.sin(now * 0.018 + entry.hoverPhase) * 0.15 + this.warpBoost * 1.1;
        entry.mesh.userData.thruster.scale.set(1, flameLen, 1);
      }

      if (entry.id === this.activeTurnId) activeShipPos = entry.mesh.position;

      if (entry.tagEl && this.phase !== "launchpad") {
        proj.set(entry.mesh.position.x, y + 0.8, entry.mesh.position.z).project(this.camera);
        projectedTags.push({
          el: entry.tagEl,
          sx: (proj.x * 0.5 + 0.5) * w,
          sy: (-proj.y * 0.5 + 0.5) * h
        });
      }
    }

    const vvTop = window.visualViewport ? window.visualViewport.offsetTop : 0;
    const isKbOpen = document.body.classList.contains("kb-open");
    const minY = vvTop + (isKbOpen ? 105 : isPortrait ? 168 : 135);
    const maxY = vvTop + h - (isKbOpen ? 76 : isPortrait ? 140 : 120);
    const minX = 62;
    const maxX = Math.max(minX, w - 62);

    projectedTags.sort((a, b) => a.sy - b.sy);
    for (let i = 0; i < projectedTags.length; i++) {
      projectedTags[i].sx = Math.max(minX, Math.min(maxX, projectedTags[i].sx));
      projectedTags[i].sy = Math.max(minY, Math.min(maxY, projectedTags[i].sy));
      for (let j = i + 1; j < projectedTags.length; j++) {
        const dx = Math.abs(projectedTags[i].sx - projectedTags[j].sx);
        const dy = projectedTags[j].sy - projectedTags[i].sy;
        if (dx < 110 && dy < 28) {
          projectedTags[j].sy = Math.min(maxY, projectedTags[i].sy + 28);
        }
      }
      const tag = projectedTags[i];
      tag.el.style.transform = `translate3d(${tag.sx.toFixed(1)}px, ${tag.sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }

    // Plasma Core tracking active ship in Singularity Relay
    if (this.plasmaGroup.visible && activeShipPos) {
      const targetPos = activeShipPos.clone().add(new THREE.Vector3(0, 1.05, 0));
      this.plasmaGroup.position.lerp(targetPos, 0.16);
      const pScale = 0.85 + this.tension * 0.85 + Math.sin(now * (0.008 + this.tension * 0.025)) * 0.14;
      this.plasmaGroup.scale.setScalar(pScale);
      this.plasmaCageMesh.rotation.y += dt * (2.2 + this.tension * 4.5);
      const pColor = this.tension > 0.65 ? 0xf43f5e : this.tension > 0.35 ? 0xf59e0b : 0x22d3ee;
      this.plasmaCoreMesh.material.color.setHex(pColor);
      this.plasmaGlow.material.color.setHex(pColor);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.scale += sw.grow * dt;
      sw.alpha -= dt * 1.5;
      sw.mesh.scale.setScalar(sw.scale);
      sw.mesh.material.opacity = Math.max(0, sw.alpha);
      if (sw.alpha <= 0) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.sprite.position.addScaledVector(b.vel, dt);
      b.vel.multiplyScalar(0.95);
      b.alpha -= dt * 1.35;
      b.sprite.material.opacity = Math.max(0, b.alpha);
      if (b.alpha <= 0) {
        this.scene.remove(b.sprite);
        b.sprite.material.dispose();
        this.bursts.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("eh:viewport-resize", this._onResize);
    window.removeEventListener("pointermove", this._onPointer);
    this.overlayEl.innerHTML = "";
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }
  }
};
