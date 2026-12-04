// ============================================================================
// EVENT HORIZON — CLIENT ORCHESTRATOR
// Connects Socket.IO + SpaceEngine (3D/2D/Lite) + CosmicAudio + Cockpit HUD
// ============================================================================
(function () {
  const socket = io();

  // Local Preferences & State
  let lang = localStorage.getItem("eh_lang") === "en" ? "en" : "id";
  let selectedShip = localStorage.getItem("eh_ship") || "interceptor";
  let selectedColor = localStorage.getItem("eh_color") || "#22d3ee";
  let currentRoom = null;
  let activeTurnId = null;
  let countdownInterval = null;
  let timerEndsAt = 0;
  let timerDurationSec = 18;
  let lastTickSec = -1;
  let savedMissionsCache = [];

  // DOM References
  const $ = (id) => document.getElementById(id);
  const viewLaunchpad = $("view-launchpad");
  const viewLobby = $("view-lobby");
  const viewArena = $("view-arena");
  const commandDock = $("command-dock");
  const debriefDock = $("debrief-dock");
  const modalPodium = $("modal-podium");
  const urgentVignette = $("urgent-vignette");
  let debriefBarTimer = null;

  function hideDebriefDock() {
    if (debriefBarTimer) {
      clearInterval(debriefBarTimer);
      debriefBarTimer = null;
    }
    debriefDock.classList.add("hidden");
    commandDock.classList.remove("hidden");
    window.SpaceEngine.clearShipReveals();
  }

  const inputCallsign = $("input-callsign");
  const inputJoinCode = $("input-join-code");
  const inputAnswer = $("input-answer");
  const btnSubmitAnswer = $("btn-submit-answer");
  const answerStatusLine = $("answer-status-line");

  function t(key) {
    const dict = window.EH_I18N[lang] || window.EH_I18N.id;
    return dict[key] !== undefined ? dict[key] : key;
  }

  function showToast(msg) {
    const container = $("toast-container");
    while (container.children.length >= 2) {
      container.firstElementChild.remove();
    }
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function applyLanguage() {
    localStorage.setItem("eh_lang", lang);
    $("btn-lang-switch").textContent = lang === "en" ? "🇬🇧 EN" : "🇮🇩 ID";
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      const val = t(key);
      if (typeof val === "string") el.textContent = val;
    });
    $("input-ai-topic").placeholder = t("aiCreatorPlaceholder");
    $("input-join-code").placeholder = lang === "en" ? "CODE" : "KODE";
    updateEngineButtonLabel();
    if (currentRoom) renderLobby(currentRoom);
  }

  function updateEngineButtonLabel() {
    const eng = window.SpaceEngine.getEngine();
    const st = window.SpaceEngine.getStyle();
    const isNarrow = window.innerWidth <= 520;
    const styleIcons = { nebula: "🎨", synthwave: "🌆", astral: "👑" };
    if (isNarrow) {
      const shortNames = { three: "🌌 3D", pixi: "✨ 2D", lite: "⚡ Lite" };
      $("btn-engine-switch").textContent = shortNames[eng] || eng;
      $("btn-style-switch").textContent = styleIcons[st] || "🎨";
      return;
    }
    const names = t("engineNames");
    const sNames = t("styleNames");
    $("btn-engine-switch").textContent = (names && names[eng]) || eng;
    $("btn-style-switch").textContent = (sNames && sNames[st]) || st;
  }

  function setActiveView(viewName) {
    viewLaunchpad.classList.toggle("hidden", viewName !== "launchpad");
    viewLobby.classList.toggle("hidden", viewName !== "lobby");
    viewArena.classList.toggle("hidden", viewName !== "arena");
    document.body.classList.toggle("in-room", viewName !== "launchpad");
    $("btn-leave-room").classList.toggle("hidden", viewName === "launchpad");
    $("room-code-chip").classList.toggle("hidden", viewName === "launchpad");
    if (viewName !== "arena") {
      stopCountdown();
      urgentVignette.classList.remove("active");
      window.SpaceEngine.setTension(0);
    }
  }

  // Mobile Virtual Keyboard & visualViewport Sync (prevents Question Card scrolling off-screen!)
  const baseFullHeight = Math.max(window.innerHeight, window.screen?.height || 0);
  function syncVisualViewport() {
    const vv = window.visualViewport;
    const vh = vv ? vv.height : window.innerHeight;
    const vt = vv ? vv.offsetTop : 0;
    document.documentElement.style.setProperty("--vvh", `${Math.round(vh)}px`);
    document.documentElement.style.setProperty("--vvt", `${Math.round(vt)}px`);

    const isSmallDevice = window.innerWidth <= 780;
    const inputFocused =
      document.activeElement &&
      (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA");
    const keyboardLikelyOpen = isSmallDevice && (vh < baseFullHeight * 0.72 || (inputFocused && vh < 560));
    document.body.classList.toggle("kb-open", Boolean(keyboardLikelyOpen));
    updateEngineButtonLabel();
    if (keyboardLikelyOpen) {
      window.scrollTo(0, 0);
    }
    window.dispatchEvent(new Event("eh:viewport-resize"));
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncVisualViewport);
    window.visualViewport.addEventListener("scroll", syncVisualViewport);
  }
  window.addEventListener("resize", syncVisualViewport);
  document.addEventListener("focusin", () => setTimeout(syncVisualViewport, 80));
  document.addEventListener("focusout", () => setTimeout(syncVisualViewport, 120));
  syncVisualViewport();

  function stopCountdown() {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
  }

  function startCountdown(endsAt, durationSec) {
    stopCountdown();
    timerEndsAt = endsAt;
    timerDurationSec = Math.max(1, Number(durationSec) || 15);
    lastTickSec = -1;

    const timerText = $("arena-timer-text");
    const timerBar = $("arena-timer-bar");

    const update = () => {
      const remainMs = Math.max(0, timerEndsAt - Date.now());
      const remainSec = remainMs / 1000;
      const ratio = Math.max(0, Math.min(1, remainSec / timerDurationSec));
      const tension = 1 - ratio;

      timerBar.style.width = `${(ratio * 100).toFixed(1)}%`;
      timerBar.classList.toggle("warn", ratio <= 0.45 && ratio > 0.25);
      timerBar.classList.toggle("urgent", ratio <= 0.25);

      const whole = Math.ceil(remainSec);
      timerText.textContent = `00:${String(whole).padStart(2, "0")}`;

      const isMyActiveTurn =
        currentRoom?.settings?.mode === "relay" ? activeTurnId === socket.id : !inputAnswer.disabled;
      const isUrgent = isMyActiveTurn && remainSec > 0 && remainSec <= 4.8;

      timerText.classList.toggle("urgent", isMyActiveTurn && remainSec <= 5);
      urgentVignette.classList.toggle("active", isUrgent);
      window.SpaceEngine.setTension(isMyActiveTurn ? tension : 0);
      window.SpaceEngine.setRelayProgress(tension);

      if (isMyActiveTurn && whole !== lastTickSec && whole > 0 && whole <= 5) {
        lastTickSec = whole;
        window.CosmicAudio.tick(true);
      }

      if (remainMs <= 0) {
        stopCountdown();
      }
    };

    update();
    countdownInterval = setInterval(update, 90);
  }

  // ==========================================================================
  // INITIALIZE GRAPHICS ENGINE & PROFILE
  // ==========================================================================
  window.SpaceEngine.init($("bg-stage"), $("ship-overlay-layer"));
  window.addEventListener("eh:engine-changed", updateEngineButtonLabel);
  window.addEventListener("eh:style-changed", updateEngineButtonLabel);

  inputCallsign.value = localStorage.getItem("eh_callsign") || "NOVA-01";
  $("btn-audio-toggle").textContent = window.CosmicAudio.isMuted() ? "🔇" : "🔊";

  function syncLaunchpadSelections() {
    document.querySelectorAll("#ship-picker .ship-card").forEach((btn) => {
      const isAct = btn.dataset.ship === selectedShip;
      btn.classList.toggle("active", isAct);
      btn.style.color = isAct ? selectedColor : "";
    });
    document.querySelectorAll("#color-picker .color-dot").forEach((dot) => {
      dot.classList.toggle("active", dot.dataset.color === selectedColor);
    });
  }
  syncLaunchpadSelections();
  applyLanguage();

  // ==========================================================================
  // TOP BAR CONTROLS (GRAPHICS SWITCHER / LANG / AUDIO / LEAVE)
  // ==========================================================================
  $("btn-engine-switch").addEventListener("click", () => {
    const next = window.SpaceEngine.cycleEngine();
    window.CosmicAudio.click();
    const names = t("engineNames");
    showToast(`${names[next] || next}`);
  });

  $("btn-style-switch").addEventListener("click", () => {
    const next = window.SpaceEngine.cycleStyle();
    window.CosmicAudio.click();
    const sNames = t("styleNames");
    showToast(`${sNames[next] || next}`);
  });

  $("btn-lang-switch").addEventListener("click", () => {
    lang = lang === "id" ? "en" : "id";
    window.CosmicAudio.click();
    applyLanguage();
  });

  $("btn-audio-toggle").addEventListener("click", () => {
    const muted = window.CosmicAudio.toggleMute();
    $("btn-audio-toggle").textContent = muted ? "🔇" : "🔊";
  });

  function leaveMission() {
    window.CosmicAudio.click();
    socket.emit("room:leave");
    currentRoom = null;
    activeTurnId = null;
    hideDebriefDock();
    modalPodium.classList.add("hidden");
    setActiveView("launchpad");
    window.SpaceEngine.syncState({ players: [], phase: "launchpad", activeTurnId: null });
  }

  $("btn-leave-room").addEventListener("click", leaveMission);
  $("btn-podium-leave").addEventListener("click", leaveMission);

  // ==========================================================================
  // LAUNCHPAD EVENTS
  // ==========================================================================
  $("ship-picker").addEventListener("click", (e) => {
    const btn = e.target.closest(".ship-card");
    if (!btn) return;
    selectedShip = btn.dataset.ship;
    localStorage.setItem("eh_ship", selectedShip);
    window.CosmicAudio.click();
    syncLaunchpadSelections();
  });

  $("color-picker").addEventListener("click", (e) => {
    const dot = e.target.closest(".color-dot");
    if (!dot) return;
    selectedColor = dot.dataset.color;
    localStorage.setItem("eh_color", selectedColor);
    window.CosmicAudio.click();
    syncLaunchpadSelections();
  });

  function getProfilePayload() {
    const name = (inputCallsign.value || "").trim().slice(0, 16) || "NOVA-01";
    localStorage.setItem("eh_callsign", name);
    return { name, shipType: selectedShip, color: selectedColor, lang };
  }

  $("btn-create-room").addEventListener("click", () => {
    window.CosmicAudio.click();
    socket.emit("room:create", getProfilePayload(), (res) => {
      if (!res?.ok) return showToast(res?.error || "Gagal membuat misi.");
      currentRoom = res.room;
      setActiveView("lobby");
      renderLobby(currentRoom);
    });
  });

  $("btn-quick-solo").addEventListener("click", () => {
    window.CosmicAudio.warp(75);
    socket.emit("room:create", { ...getProfilePayload(), quickSolo: true }, (res) => {
      if (!res?.ok) return showToast(res?.error || "Gagal memulai misi cepat.");
      currentRoom = res.room;
      socket.emit("lobby:start");
    });
  });

  function joinByCode(code) {
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return showToast(lang === "en" ? "Enter a 4-letter code!" : "Masukkan kode 4 huruf!");
    window.CosmicAudio.click();
    socket.emit("room:join", { ...getProfilePayload(), code: clean }, (res) => {
      if (!res?.ok) {
        window.CosmicAudio.error();
        return showToast(res?.error || "Gagal bergabung.");
      }
      currentRoom = res.room;
      setActiveView("lobby");
      renderLobby(currentRoom);
    });
  }

  $("btn-join-room").addEventListener("click", () => joinByCode(inputJoinCode.value));
  inputJoinCode.addEventListener("keydown", (e) => {
    if (e.key === "Enter") joinByCode(inputJoinCode.value);
  });

  // ==========================================================================
  // LOBBY (BRIEFING DECK) EVENTS & RENDERING
  // ==========================================================================
  $("btn-copy-code").addEventListener("click", () => {
    if (!currentRoom) return;
    navigator.clipboard?.writeText(currentRoom.code).catch(() => {});
    window.CosmicAudio.click();
    showToast(`${t("copied")} (${currentRoom.code})`);
  });

  $("btn-add-bot").addEventListener("click", () => {
    window.CosmicAudio.click();
    socket.emit("lobby:addBot");
  });

  $("btn-toggle-ready").addEventListener("click", () => {
    window.CosmicAudio.lock();
    socket.emit("lobby:ready");
  });

  $("btn-launch-mission").addEventListener("click", () => {
    window.CosmicAudio.click();
    socket.emit("lobby:start", (res) => {
      if (res && !res.ok && res.error) {
        window.CosmicAudio.error();
        showToast(res.error);
      }
    });
  });

  $("btn-rematch").addEventListener("click", () => {
    window.CosmicAudio.click();
    modalPodium.classList.add("hidden");
    socket.emit("lobby:rematch");
  });

  // 3-Tab Config Switching
  $("config-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (!btn) return;
    window.CosmicAudio.click();
    const target = btn.dataset.tab;
    document.querySelectorAll("#config-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
    ["mission", "topics", "access"].forEach((name) => {
      $(`tab-${name}`).classList.toggle("hidden", name !== target);
    });
    if (target === "topics") loadSavedMissions();
  });

  // Host Setting Controls
  function patchSettings(patch) {
    if (!currentRoom || currentRoom.hostId !== socket.id) return;
    socket.emit("lobby:settings", patch);
  }

  $("mode-selector").addEventListener("click", (e) => {
    const card = e.target.closest(".mode-card");
    if (!card) return;
    window.CosmicAudio.click();
    patchSettings({ mode: card.dataset.mode });
  });

  document.querySelectorAll("[data-step]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!currentRoom || currentRoom.hostId !== socket.id) return;
      const key = btn.dataset.step;
      const delta = Number(btn.dataset.delta);
      const cur = Number(currentRoom.settings[key] || 0);
      window.CosmicAudio.click();
      patchSettings({ [key]: cur + delta });
    });
  });

  $("chk-relay-speedup").addEventListener("change", (e) => patchSettings({ relaySpeedUp: e.target.checked }));
  $("chk-relay-rotate").addEventListener("change", (e) => patchSettings({ relayRotateCat: e.target.checked }));

  $("theme-chips").addEventListener("click", (e) => {
    const chip = e.target.closest(".topic-chip");
    if (!chip) return;
    window.CosmicAudio.click();
    patchSettings({ theme: chip.dataset.theme });
  });

  $("room-lang-seg").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    window.CosmicAudio.click();
    patchSettings({ lang: btn.dataset.rlang });
  });

  $("room-vis-seg").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    window.CosmicAudio.click();
    patchSettings({ isPublic: btn.dataset.vis === "public" });
  });

  // Spoiler-Free AI Mission Creator
  $("btn-generate-ai").addEventListener("click", async () => {
    const topicInput = $("input-ai-topic");
    const topic = topicInput.value.trim();
    if (!topic) return showToast(lang === "en" ? "Enter a topic first!" : "Isi topik terlebih dahulu!");
    const btn = $("btn-generate-ai");
    btn.disabled = true;
    btn.textContent = "⏳ AI...";
    try {
      const res = await fetch("/api/ai/mission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          theme: currentRoom?.settings?.theme || "space",
          lang: currentRoom?.settings?.lang || lang
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "AI Error");

      topicInput.value = "";
      const nextIds = [data.mission.id, ...(currentRoom?.settings?.pinnedCategoryIds || [])]
        .filter((v, i, a) => a.indexOf(v) === i)
        .slice(0, 6);
      patchSettings({ pinnedCategoryIds: nextIds });
      await loadSavedMissions();
      window.CosmicAudio.lock();
      showToast(t("aiCreatedToast"));
    } catch (err) {
      window.CosmicAudio.error();
      showToast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = t("aiCreatorBtn");
    }
  });

  let lastLoadedMissionLang = null;
  async function loadSavedMissions(force = true) {
    const rLang = currentRoom?.settings?.lang || lang;
    if (!force && lastLoadedMissionLang === rLang && savedMissionsCache.length) {
      renderSavedAndPinnedMissions();
      return;
    }
    try {
      const res = await fetch(`/api/missions?lang=${encodeURIComponent(rLang)}`);
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.missions)) {
        savedMissionsCache = data.missions;
        lastLoadedMissionLang = rLang;
      }
    } catch (_) {}
    renderSavedAndPinnedMissions();
  }

  function renderSavedAndPinnedMissions() {
    const pinnedIds = new Set(currentRoom?.settings?.pinnedCategoryIds || []);
    const byId = new Map(savedMissionsCache.map((m) => [String(m.id), m]));

    // Pinned list (selected for this match)
    const pinnedEl = $("pinned-missions-list");
    pinnedEl.innerHTML = "";
    for (const pid of pinnedIds) {
      const m = byId.get(String(pid));
      if (!m) continue;
      const row = document.createElement("div");
      row.className = "pinned-item";
      row.innerHTML = `<span>📌 ${escapeHtml(m.title)}</span><span class="mono-badge">${m.answerCount} rahasia</span>`;
      pinnedEl.appendChild(row);
    }

    // All saved AI & Community missions (click to select/unselect!)
    const savedEl = $("saved-missions-list");
    $("saved-missions-count").textContent = savedMissionsCache.length;
    savedEl.innerHTML = "";
    if (!savedMissionsCache.length) {
      savedEl.innerHTML = `<div class="empty-radar">${lang === "en" ? "No saved missions yet." : "Belum ada misi AI tersimpan."}</div>`;
      return;
    }
    for (const m of savedMissionsCache) {
      const isPinned = pinnedIds.has(String(m.id));
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `saved-mission-row ${isPinned ? "is-pinned" : ""}`;
      btn.innerHTML = `
        <span class="saved-mission-title">${isPinned ? "✓" : "🔒"} ${escapeHtml(m.title)}</span>
        <span class="mono-badge">${m.answerCount}</span>
      `;
      btn.addEventListener("click", () => {
        if (!currentRoom || currentRoom.hostId !== socket.id) return;
        const cur = [...(currentRoom.settings.pinnedCategoryIds || [])].map(String);
        const idx = cur.indexOf(String(m.id));
        if (idx >= 0) cur.splice(idx, 1);
        else cur.unshift(String(m.id));
        window.CosmicAudio.click();
        patchSettings({ pinnedCategoryIds: cur.slice(0, 6) });
      });
      savedEl.appendChild(btn);
    }
  }

  function renderLobby(room) {
    const isHost = room.hostId === socket.id;
    const me = room.players.find((p) => p.id === socket.id);

    $("room-code-text").textContent = room.code;
    $("lobby-code").textContent = room.code;
    $("btn-add-bot").classList.toggle("hidden", !isHost);
    $("btn-launch-mission").classList.toggle("hidden", !isHost);
    $("lobby-wait-note").classList.toggle("hidden", isHost);

    // Ready button state
    const readyBtn = $("btn-toggle-ready");
    readyBtn.textContent = me?.ready ? t("readyDone") : t("readyBtn");
    readyBtn.classList.toggle("is-ready", Boolean(me?.ready));

    // Crew List
    const crewEl = $("crew-list");
    crewEl.innerHTML = "";
    for (const p of room.players) {
      const row = document.createElement("div");
      row.className = "crew-row";
      const roleTag = p.id === room.hostId ? "👑 HOST" : p.isBot ? "🤖 BOT" : p.shipType.toUpperCase();
      row.innerHTML = `
        <div class="crew-left">
          <span class="crew-swatch" style="background:${p.color}"></span>
          <div>
            <div class="crew-name">${escapeHtml(p.name)} ${p.id === socket.id ? "(Kamu)" : ""}</div>
            <div class="crew-sub">${roleTag}</div>
          </div>
        </div>
        <div class="crew-right">
          <span class="status-pill ${p.ready ? "ready" : "standby"}">${p.ready ? "READY" : "STANDBY"}</span>
          ${isHost && p.isBot ? `<button type="button" class="kick-bot-btn" data-remove-bot="${p.id}" title="Hapus Bot">×</button>` : ""}
        </div>
      `;
      crewEl.appendChild(row);
    }

    crewEl.querySelectorAll("[data-remove-bot]").forEach((btn) => {
      btn.addEventListener("click", () => socket.emit("lobby:removeBot", btn.dataset.removeBot));
    });

    // Config Panel State
    const s = room.settings;
    document.querySelectorAll(".tab-pane").forEach((pane) => pane.classList.toggle("config-locked", !isHost));
    document.querySelectorAll("#mode-selector .mode-card").forEach((c) => {
      c.classList.toggle("active", c.dataset.mode === s.mode);
    });
    $("settings-classic-box").classList.toggle("hidden", s.mode === "relay");
    $("settings-relay-box").classList.toggle("hidden", s.mode !== "relay");

    $("val-roundsTotal").textContent = s.roundsTotal;
    $("val-roundDuration").textContent = s.roundDuration;
    $("val-relayLives").textContent = s.relayLives;
    $("val-relayTurnTime").textContent = s.relayTurnTime;
    $("chk-relay-speedup").checked = Boolean(s.relaySpeedUp);
    $("chk-relay-rotate").checked = Boolean(s.relayRotateCat);

    document.querySelectorAll("#theme-chips .topic-chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.theme === s.theme);
    });
    document.querySelectorAll("#room-lang-seg .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.rlang === s.lang);
    });
    document.querySelectorAll("#room-vis-seg .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.vis === (s.isPublic ? "public" : "private"));
    });
    loadSavedMissions(false);
  }

  // ==========================================================================
  // IN-GAME INPUT, LIVE TYPING & EMOTES
  // ==========================================================================
  let lastTypedEmit = 0;
  inputAnswer.addEventListener("input", () => {
    const now = performance.now();
    if (now - lastTypedEmit < 90) return;
    lastTypedEmit = now;
    socket.emit("typing:live", inputAnswer.value);
    window.SpaceEngine.setLiveTyping(socket.id, inputAnswer.value.trim());
  });

  $("answer-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = inputAnswer.value.trim();
    if (!val || inputAnswer.disabled) return;

    btnSubmitAnswer.disabled = true;
    answerStatusLine.textContent = t("checkingAi");
    answerStatusLine.classList.remove("hidden");

    socket.emit("answer:submit", val, (res) => {
      if (!res) {
        btnSubmitAnswer.disabled = false;
        return;
      }

      if (currentRoom?.settings?.mode === "relay") {
        if (!res.ok) {
          window.CosmicAudio.error();
          answerStatusLine.textContent = `✕ ${res.error}`;
          btnSubmitAnswer.disabled = false;
          inputAnswer.select();
        } else {
          inputAnswer.value = "";
          answerStatusLine.classList.add("hidden");
        }
        return;
      }

      // Classic / Co-op
      if (res.ok) {
        inputAnswer.value = "";
        inputAnswer.disabled = true;
        btnSubmitAnswer.disabled = true;
        window.SpaceEngine.setLiveTyping(socket.id, "");
        if (res.valid) {
          window.CosmicAudio.warp(res.points || 50);
          window.SpaceEngine.triggerWarp(socket.id, res.points >= 65 ? "#f59e0b" : "#22d3ee");
          window.SpaceEngine.spawnFloatingPopup(`+${res.points} ${res.canonicalName}`, res.points >= 65 ? "#f59e0b" : "#22d3ee");
          answerStatusLine.textContent = `✓ ${res.canonicalName} (+${res.points}) — ${t("lockedStatus")}`;
        } else {
          window.CosmicAudio.error();
          answerStatusLine.textContent = `✕ ${lang === "en" ? "Not accepted — locked" : "Tidak cocok — terkunci"}`;
        }
      } else {
        btnSubmitAnswer.disabled = false;
        showToast(res.error || "Error");
      }
    });
  });

  $("emote-strip").addEventListener("click", (e) => {
    const btn = e.target.closest(".emote-btn");
    if (!btn) return;
    window.CosmicAudio.click();
    socket.emit("room:emote", btn.dataset.emote);
  });

  // ==========================================================================
  // SOCKET.IO EVENT LISTENERS
  // ==========================================================================
  socket.on("public:rooms", (list) => {
    $("public-count-badge").textContent = list.length;
    const el = $("public-rooms-list");
    el.innerHTML = "";
    if (!list.length) {
      el.innerHTML = `<div class="empty-radar">${escapeHtml(t("noPublicRooms"))}</div>`;
      return;
    }
    for (const r of list) {
      const item = document.createElement("div");
      item.className = "public-room-item";
      item.innerHTML = `
        <span><strong>${escapeHtml(r.hostName)}</strong> • ${r.mode.toUpperCase()} (${r.lang.toUpperCase()})</span>
        <span class="mono-badge">${r.code} • ${r.playerCount}/${r.maxPlayers}</span>
      `;
      item.addEventListener("click", () => joinByCode(r.code));
      el.appendChild(item);
    }
  });

  socket.on("room:update", (room) => {
    currentRoom = room;
    $("room-code-text").textContent = room.code;

    if (room.phase === "lobby") {
      activeTurnId = null;
      hideDebriefDock();
      modalPodium.classList.add("hidden");
      setActiveView("lobby");
      renderLobby(room);
    }

    window.SpaceEngine.syncState({
      players: room.players,
      mode: room.settings.mode,
      phase: room.phase,
      activeTurnId,
      roundsTotal: room.settings.roundsTotal || 5
    });
  });

  socket.on("lobby:blocked", ({ message }) => {
    window.CosmicAudio.error();
    showToast(message);
  });

  socket.on("round:start", (payload) => {
    activeTurnId = null;
    hideDebriefDock();
    modalPodium.classList.add("hidden");
    setActiveView("arena");

    $("arena-meta").textContent = `RONDE ${String(payload.roundNumber).padStart(2, "0")} / ${String(payload.roundsTotal).padStart(2, "0")} • ${(payload.category.theme || "SPACE").toUpperCase()}`;
    $("arena-turn-badge").classList.add("hidden");
    $("relay-used-strip").classList.add("hidden");
    $("arena-question").textContent = payload.category.title;
    $("arena-hint").textContent = payload.category.hint || "";

    const isCoop = payload.mode === "coop";
    $("coop-hull-wrap").classList.toggle("hidden", !isCoop);
    if (isCoop) {
      $("coop-hull-fill").style.width = `${payload.coopHull}%`;
      $("coop-hull-pct").textContent = `${payload.coopHull}%`;
    }

    inputAnswer.disabled = false;
    btnSubmitAnswer.disabled = false;
    inputAnswer.value = "";
    inputAnswer.placeholder = t("answerPlaceholder");
    answerStatusLine.classList.add("hidden");
    inputAnswer.focus();

    startCountdown(payload.endsAt, payload.durationSec);
    window.CosmicAudio.lock();
    if (currentRoom) {
      window.SpaceEngine.syncState({
        players: currentRoom.players,
        mode: payload.mode,
        phase: "playing",
        activeTurnId: null,
        roundsTotal: payload.roundsTotal || currentRoom.settings?.roundsTotal || 5
      });
    }
  });

  socket.on("player:locked", ({ playerId }) => {
    window.SpaceEngine.setLiveTyping(playerId, "");
  });

  socket.on("round:reveal", (payload) => {
    stopCountdown();
    urgentVignette.classList.remove("active");
    window.SpaceEngine.setTension(0);

    // Show each pilot's revealed answer directly on their live orbiting ship!
    window.SpaceEngine.showShipReveal(payload.entries || []);
    for (const e of payload.entries || []) {
      if (e.valid && e.points >= 55) {
        window.SpaceEngine.triggerWarp(e.playerId, e.tier?.color || "#22d3ee");
      }
    }

    // Co-op Banner (compact inline)
    const coopBanner = $("debrief-coop-banner");
    if (payload.coopOutcome) {
      coopBanner.classList.remove("hidden", "pass", "fail");
      coopBanner.classList.add(payload.coopOutcome.passed ? "pass" : "fail");
      coopBanner.textContent = payload.coopOutcome.passed
        ? `🛡️ DORONGAN BERHASIL (${payload.coopOutcome.teamRoundScore}/${payload.coopOutcome.targetThrust}) • Lambung ${payload.coopOutcome.hull}%`
        : `💥 GRAVITASI MENARIK (${payload.coopOutcome.teamRoundScore}/${payload.coopOutcome.targetThrust}) • Lambung ${payload.coopOutcome.hull}%`;
      if (!payload.coopOutcome.passed) {
        window.CosmicAudio.explode();
        window.SpaceEngine.triggerExplosion(socket.id);
      }
    } else {
      coopBanner.classList.add("hidden");
    }

    // Rarest Discovery Highlight (compact inline)
    const rarestBox = $("debrief-rarest-box");
    if (payload.rarestEntry) {
      rarestBox.classList.remove("hidden");
      $("debrief-rarest-word").textContent = `${payload.rarestEntry.answer} (${payload.rarestEntry.playerName})`;
      $("debrief-rarest-badge").textContent = `${payload.rarestEntry.tier.label} +${payload.rarestEntry.points}`;
      $("debrief-rarest-fact").textContent = payload.rarestEntry.fact || "";
      window.CosmicAudio.warp(payload.rarestEntry.points);
    } else {
      rarestBox.classList.add("hidden");
    }

    // Compact horizontal pilot chips at bottom (no center popup!)
    const listEl = $("debrief-entries");
    listEl.innerHTML = "";
    for (const e of payload.entries) {
      const chip = document.createElement("div");
      chip.className = "debrief-chip";
      const ansText = e.valid
        ? `${escapeHtml(e.answer)}${e.duplicate ? " (50%)" : ""}`
        : "✕";
      chip.innerHTML = `
        <span class="ship-dot" style="background:${e.color}"></span>
        <strong>${escapeHtml(e.playerName)}</strong>
        <span class="chip-ans">${ansText}</span>
        <span style="color:${e.tier.color};font-weight:700">${e.valid ? `+${e.points}` : "TERSERET"}</span>
      `;
      listEl.appendChild(chip);
    }

    // Swap bottom command bar with non-blocking Debrief Dock
    commandDock.classList.add("hidden");
    debriefDock.classList.remove("hidden");

    const nextBar = $("debrief-next-bar");
    const totalMs = Math.max(1000, (payload.nextAt || Date.now() + 5500) - Date.now());
    if (debriefBarTimer) clearInterval(debriefBarTimer);
    debriefBarTimer = setInterval(() => {
      const left = Math.max(0, (payload.nextAt || 0) - Date.now());
      nextBar.style.width = `${Math.max(0, Math.min(100, (left / totalMs) * 100)).toFixed(1)}%`;
      if (left <= 0) {
        clearInterval(debriefBarTimer);
        debriefBarTimer = null;
      }
    }, 80);
  });

  // Singularity Relay Events
  socket.on("relay:state", (payload) => {
    activeTurnId = payload.activePlayerId;
    hideDebriefDock();
    modalPodium.classList.add("hidden");
    setActiveView("arena");

    $("coop-hull-wrap").classList.add("hidden");
    $("arena-meta").textContent = `☄️ ASTEROID LOCK • GELOMBANG #${payload.turnsCompleted + 1}`;
    const turnBadge = $("arena-turn-badge");
    turnBadge.textContent = `${t("turnPrefix")}: ${payload.activePlayerName}`;
    turnBadge.classList.remove("hidden");

    $("arena-question").textContent = payload.category.title;
    $("arena-hint").textContent = payload.category.hint || "";

    const usedStrip = $("relay-used-strip");
    usedStrip.innerHTML = "";
    if (payload.usedWords && payload.usedWords.length) {
      usedStrip.classList.remove("hidden");
      for (const w of payload.usedWords) {
        const chip = document.createElement("span");
        chip.className = "used-chip";
        chip.textContent = w;
        usedStrip.appendChild(chip);
      }
    } else {
      usedStrip.classList.add("hidden");
    }

    const isMyTurn = payload.activePlayerId === socket.id;
    inputAnswer.disabled = !isMyTurn;
    btnSubmitAnswer.disabled = !isMyTurn;
    inputAnswer.value = "";
    inputAnswer.placeholder = isMyTurn ? t("answerPlaceholder") : t("relayWaitPlaceholder");
    answerStatusLine.classList.add("hidden");
    if (isMyTurn) inputAnswer.focus();

    startCountdown(payload.turnEndsAt, payload.turnDurationSec);
    if (currentRoom) {
      window.SpaceEngine.syncState({
        players: currentRoom.players,
        mode: "relay",
        phase: "playing",
        activeTurnId,
        relayTurnsCompleted: payload.turnsCompleted || 0
      });
    }
  });

  socket.on("relay:pass", (ev) => {
    window.SpaceEngine.triggerLaserDeflect(ev.playerId, ev.tier?.color || "#22d3ee");
    if (ev.playerId !== socket.id) return;
    window.CosmicAudio.warp(ev.points || 60);
    window.SpaceEngine.triggerWarp(ev.playerId, ev.tier?.color || "#22d3ee");
    window.SpaceEngine.spawnFloatingPopup(`${ev.word} (+${ev.points})`, ev.tier?.color || "#22d3ee");
  });

  socket.on("relay:explode", (ev) => {
    stopCountdown();
    urgentVignette.classList.remove("active");
    window.CosmicAudio.explode();
    window.SpaceEngine.triggerExplosion(ev.playerId);
    const msg = ev.eliminated
      ? `💀 Perisai ${ev.playerName} hancur terkena meteor!`
      : `☄️ Meteor menghantam roket ${ev.playerName}! Sisa ${ev.livesLeft} ♥`;
    showToast(msg);
  });

  socket.on("typing:live", ({ playerId, text }) => {
    window.SpaceEngine.setLiveTyping(playerId, text);
  });

  socket.on("room:emote", ({ playerId, emoji }) => {
    window.SpaceEngine.spawnEmote(playerId, emoji);
  });

  socket.on("game:over", (payload) => {
    stopCountdown();
    urgentVignette.classList.remove("active");
    hideDebriefDock();
    window.CosmicAudio.victory();

    const sub =
      payload.mode === "coop"
        ? payload.coopVictory
          ? "🛡️ ARMADA BERHASIL LOLOS DARI LUBANG HITAM!"
          : "💥 LAMBUNG HANCUR — TERSERET SINGULARITAS"
        : payload.mode === "relay"
        ? "🏆 PENYINTAS TERAKHIR ASTEROID LOCK"
        : "🏆 HASIL AKHIR ORBIT CLASSIC";
    $("podium-subtitle").textContent = sub;

    const listEl = $("podium-standings");
    listEl.innerHTML = "";
    const medals = ["🥇", "🥈", "🥉"];
    payload.standings.forEach((p, idx) => {
      const row = document.createElement("div");
      row.className = `podium-row ${idx === 0 ? "rank-1" : ""}`;
      row.innerHTML = `
        <div class="crew-left">
          <span style="font-size:1.25rem">${medals[idx] || `#${p.rank}`}</span>
          <span class="crew-swatch" style="background:${p.color}"></span>
          <div>
            <div class="crew-name">${escapeHtml(p.name)} ${p.isBot ? "🤖" : ""}</div>
            <div class="crew-sub">${payload.mode === "relay" ? (p.eliminated ? "Tersedot" : "♥".repeat(p.lives)) : `Orbit ${p.orbitLevel}%`}</div>
          </div>
        </div>
        <span class="tier-pill">${p.score} PTS</span>
      `;
      listEl.appendChild(row);
    });

    const isHost = currentRoom && currentRoom.hostId === socket.id;
    $("btn-rematch").classList.toggle("hidden", !isHost);
    modalPodium.classList.remove("hidden");
  });

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
})();
