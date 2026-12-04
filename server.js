// ============================================================================
// EVENT HORIZON — REALTIME COSMIC MULTIPLAYER SERVER
// Express + Socket.IO | 3 Modes: Orbit Classic, Singularity Relay, Co-op Escape
// ============================================================================
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const express = require("express");
const { Server } = require("socket.io");

// Direct Shared Database & Question Bank Link to Palung.io (../hmm)
const PALUNG_DIR = process.env.PALUNG_DIR || path.resolve(__dirname, "..", "hmm");
const hasPalungDir = fs.existsSync(path.join(PALUNG_DIR, "storage.js"));

const { CATEGORIES } = require(
  hasPalungDir ? path.join(PALUNG_DIR, "data", "categories.js") : "./data/categories-id"
);
const { CATEGORIES_EN } = require(
  hasPalungDir ? path.join(PALUNG_DIR, "data", "categories-en.js") : "./data/categories-en"
);
const { SPACE_PACK_ID, SPACE_PACK_EN } = require("./data/space-pack");
const { normalizeText, getTierInfo, matchCategoryAnswer } = require("./src/matcher");
const ai = require("./src/ai");

const storagePath = hasPalungDir
  ? path.join(PALUNG_DIR, "storage.js")
  : path.join(__dirname, "src", "storage.js");
const sharedStorage = require(storagePath);
let runtimeData = sharedStorage.load();

function seedCommunityMissionsIfNeeded(data) {
  try {
    const seedPath = path.join(__dirname, "data", "community-seed.json");
    if (!fs.existsSync(seedPath)) return;
    const seeds = JSON.parse(fs.readFileSync(seedPath, "utf8"));
    if (!Array.isArray(seeds) || !seeds.length) return;
    if (!Array.isArray(data.customCategories)) data.customCategories = [];
    const seen = new Set(data.customCategories.map((c) => String(c.id)));
    let added = 0;
    for (const s of seeds) {
      if (s && s.id && !seen.has(String(s.id))) {
        seen.add(String(s.id));
        data.customCategories.push(s);
        added++;
      }
    }
    if (added > 0) {
      sharedStorage.save(data);
      console.log(`[shared-db] Seeded ${added} community/AI missions from community-seed.json`);
    }
  } catch (err) {
    console.warn("[shared-db] Seed warning:", err.message);
  }
}

seedCommunityMissionsIfNeeded(runtimeData);
sharedStorage.initCloudAndHydrate(runtimeData).then(() => {
  seedCommunityMissionsIfNeeded(runtimeData);
});
console.log(
  `[shared-db] Storage ready (${sharedStorage.backend}) via ${hasPalungDir ? PALUNG_DIR : "standalone+Turso"}`
);

const PORT = process.env.PORT || 3001;
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

// ============================================================================
// CATEGORY BANK & THEME NORMALIZATION (SHARED WITH PALUNG.IO SQLITE/TURSO)
// ============================================================================
let lastDbRefreshAt = 0;

function refreshSharedDbIfNeeded(force = false) {
  if (!sharedStorage) return;
  const now = Date.now();
  if (!force && now - lastDbRefreshAt < 3000) return;
  lastDbRefreshAt = now;
  try {
    runtimeData = sharedStorage.load();
  } catch (err) {
    console.warn("[shared-db] Refresh warning:", err.message);
  }
}

function mapThemeBucket(rawTheme) {
  const t = String(rawTheme || "").toLowerCase();
  if (t === "space") return "space";
  if (t === "sains" || t === "science" || t === "alam") return "science";
  if (t === "geografi" || t === "geography") return "geography";
  if (t === "nusantara" || t === "culture" || t === "budaya") return "culture";
  return "general";
}

function sanitizeCategoryPresentation(cat, mergedAnswers, isEn) {
  const cleanTitle = String(cat.title || "")
    .replace(/^(Sebutkan|Name)\s+\d+\s+/i, "$1 ")
    .trim();
  let cleanHint = String(cat.hint || "").trim();
  if (cleanHint) {
    const paddedHint = ` ${normalizeText(cleanHint)} `;
    const hasLeak = mergedAnswers.some((a) => {
      const an = normalizeText(a && a.name);
      return an.length >= 4 && paddedHint.includes(` ${an} `);
    });
    if (hasLeak) {
      cleanHint = isEn
        ? "Pick the rarest valid answer you know!"
        : "Cari jawaban paling unik & langka yang valid!";
    }
  }
  return { title: cleanTitle, hint: cleanHint };
}

function getAllCategories(lang = "id") {
  refreshSharedDbIfNeeded();
  const isEn = lang === "en";
  const base = isEn ? [...SPACE_PACK_EN, ...CATEGORIES_EN] : [...SPACE_PACK_ID, ...CATEGORIES];
  const customs = (runtimeData.customCategories || []).filter(
    (c) => c && (c.lang || "id") === (isEn ? "en" : "id")
  );
  const learnedMap = runtimeData.aiLearnedAnswers || {};

  return [...customs, ...base].map((c) => {
    const learned = Array.isArray(learnedMap[c.id]) ? learnedMap[c.id] : [];
    let mergedAnswers = Array.isArray(c.answers) ? [...c.answers] : [];
    if (learned.length > 0) {
      const seen = new Set(mergedAnswers.map((a) => normalizeText(a.name)));
      for (const item of learned) {
        if (item && item.name && !seen.has(normalizeText(item.name))) {
          seen.add(normalizeText(item.name));
          mergedAnswers.push(item);
        }
      }
    }
    const { title, hint } = sanitizeCategoryPresentation(c, mergedAnswers, isEn);
    return {
      ...c,
      title,
      hint,
      answers: mergedAnswers,
      themeBucket: mapThemeBucket(c.theme)
    };
  });
}

function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const TITLE_STOP_WORDS = new Set([
  "sebutkan", "nama", "di", "yang", "atau", "dan", "dari", "dalam", "pada",
  "terkenal", "dunia", "indonesia", "nusantara", "berbagai", "jenis", "macam",
  "negara", "name", "a", "an", "the", "of", "in", "on", "or", "and", "famous",
  "world", "popular", "kimia", "hasil", "minuman"
]);

function extractTopicKeywords(title) {
  const tokens = normalizeText(title).split(" ").filter((w) => w.length >= 3 && !TITLE_STOP_WORDS.has(w));
  return new Set(tokens);
}

function isTopicDuplicate(candSet, seenSets) {
  if (!candSet.size) return false;
  for (const prev of seenSets) {
    let overlap = 0;
    for (const w of candSet) {
      if (prev.has(w)) overlap++;
    }
    const minLen = Math.min(candSet.size, prev.size);
    if (minLen > 0 && overlap / minLen >= 0.68) return true;
  }
  return false;
}

function selectCategoriesForRoom(room, countNeeded) {
  const lang = room.settings.lang === "en" ? "en" : "id";
  const all = getAllCategories(lang);
  const byId = new Map(all.map((c) => [String(c.id), c]));

  const selected = [];
  const seenIds = new Set();
  const seenTitles = new Set();
  const seenKeywordSets = [];

  const tryPush = (cat) => {
    if (!cat || seenIds.has(cat.id)) return false;
    const normTitle = normalizeText(cat.title || "");
    if (normTitle && seenTitles.has(normTitle)) return false;
    const kwSet = extractTopicKeywords(cat.title || "");
    if (isTopicDuplicate(kwSet, seenKeywordSets)) return false;
    seenIds.add(cat.id);
    if (normTitle) seenTitles.add(normTitle);
    if (kwSet.size) seenKeywordSets.push(kwSet);
    selected.push(cat);
    return true;
  };

  // 1. Pinned custom AI missions first
  for (const pid of room.settings.pinnedCategoryIds || []) {
    if (selected.length >= countNeeded) break;
    tryPush(byId.get(String(pid)));
  }

  // 2. Filtered by chosen theme (prioritizing space pack on round 1 if "all" or "space")
  const theme = room.settings.theme || "all";
  let pool = theme === "all" ? all : all.filter((c) => c.themeBucket === theme);
  if (theme === "all") {
    const spaceOnes = shuffle(pool.filter((c) => c.themeBucket === "space"));
    const otherOnes = shuffle(pool.filter((c) => c.themeBucket !== "space"));
    // Put 2 space missions up front so the cosmic theme shines right away, then mix!
    pool = [...spaceOnes.slice(0, 2), ...shuffle([...spaceOnes.slice(2), ...otherOnes])];
  } else {
    pool = shuffle(pool);
  }

  for (const c of pool) {
    if (selected.length >= countNeeded) break;
    tryPush(c);
  }

  // 3. Top-up from full bank if selected theme had fewer categories than rounds
  if (selected.length < countNeeded) {
    for (const c of shuffle(all)) {
      if (selected.length >= countNeeded) break;
      tryPush(c);
    }
  }

  return selected;
}

// ============================================================================
// REST API (Status & Spoiler-Free AI Mission Generator)
// ============================================================================
app.get("/api/status", (req, res) => {
  refreshSharedDbIfNeeded(true);
  res.json({
    ok: true,
    name: "EVENT HORIZON",
    sharedDatabase: {
      connected: Boolean(sharedStorage),
      backend: sharedStorage ? sharedStorage.backend : "memory",
      palungDir: hasPalungDir ? PALUNG_DIR : null
    },
    counts: {
      id: getAllCategories("id").length,
      en: getAllCategories("en").length,
      custom: (runtimeData.customCategories || []).length,
      learnedCategories: Object.keys(runtimeData.aiLearnedAnswers || {}).length
    },
    ai: ai.getAiStatus()
  });
});

app.get("/api/missions", (req, res) => {
  refreshSharedDbIfNeeded(true);
  const reqLang = req.query.lang === "en" ? "en" : req.query.lang === "id" ? "id" : null;
  const list = (runtimeData.customCategories || [])
    .filter((c) => c && c.id && c.title && (!reqLang || (c.lang || "id") === reqLang))
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map((c) => ({
      id: c.id,
      title: c.title,
      hint: c.hint || "",
      theme: mapThemeBucket(c.theme),
      lang: c.lang || "id",
      source: c.source || (c.isAiCustom ? "ai" : "workshop"),
      createdAt: c.createdAt || 0,
      answerCount: Array.isArray(c.answers) ? c.answers.length : 0
    }));
  res.json({ ok: true, missions: list });
});

app.post("/api/ai/mission", async (req, res) => {
  try {
    const topic = String(req.body?.topic || "").trim().slice(0, 80);
    const theme = mapThemeBucket(req.body?.theme || "space");
    const lang = req.body?.lang === "en" ? "en" : "id";
    if (!topic) {
      return res.status(400).json({ error: lang === "en" ? "Topic is required." : "Topik tidak boleh kosong." });
    }
    const generated = await ai.generateCategoryWithAI(topic, theme, lang);
    const mission = {
      id: `ai-mission-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: generated.title,
      hint: generated.hint,
      theme: generated.theme,
      lang: generated.lang,
      source: "ai",
      isAiCustom: true,
      createdAt: Date.now(),
      answers: generated.answers
    };
    refreshSharedDbIfNeeded(true);
    if (!Array.isArray(runtimeData.customCategories)) runtimeData.customCategories = [];
    runtimeData.customCategories.unshift(mission);
    if (runtimeData.customCategories.length > 500) runtimeData.customCategories.pop();
    if (sharedStorage) sharedStorage.save(runtimeData);

    // SPOILER-FREE: Never send mission.answers back to the creator!
    res.json({
      ok: true,
      mission: {
        id: mission.id,
        title: mission.title,
        hint: mission.hint,
        theme: mission.theme,
        lang: mission.lang,
        answerCount: mission.answers.length
      }
    });
  } catch (err) {
    res.status(502).json({ error: err.message || "Gagal membuat misi AI." });
  }
});

// ============================================================================
// ROOM MANAGEMENT & BOT PILOTS
// ============================================================================
const rooms = new Map();

const SHIP_TYPES = ["interceptor", "saucer", "orbiter", "comet"];
const SHIP_COLORS = ["#22d3ee", "#f59e0b", "#a855f7", "#10b981", "#f43f5e", "#38bdf8", "#fb7185", "#eab308"];
const BOT_PROFILES = [
  { name: "ORION-AI", shipType: "interceptor", color: "#f59e0b" },
  { name: "VEGA-BOT", shipType: "saucer", color: "#a855f7" },
  { name: "LYRA-X", shipType: "orbiter", color: "#10b981" },
  { name: "PULSAR-9", shipType: "comet", color: "#f43f5e" },
  { name: "TITAN-AI", shipType: "interceptor", color: "#38bdf8" }
];

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let tries = 0; tries < 20; tries++) {
    let code = "";
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    if (!rooms.has(code)) return code;
  }
  return `E${Date.now().toString().slice(-3)}`;
}

function createRoom(hostSocket, { name, shipType, color, lang }) {
  const code = generateRoomCode();
  const hostPlayer = {
    id: hostSocket.id,
    name: sanitizeName(name, "NOVA-01"),
    shipType: SHIP_TYPES.includes(shipType) ? shipType : "interceptor",
    color: /^#[0-9a-fA-F]{6}$/.test(color || "") ? color : "#22d3ee",
    isBot: false,
    ready: true, // Host starts ready; others start standby
    score: 0,
    orbitLevel: 55,
    lives: 2,
    eliminated: false,
    streak: 0,
    locked: false
  };

  const room = {
    code,
    hostId: hostSocket.id,
    phase: "lobby", // lobby | playing | reveal | gameover
    settings: {
      mode: "classic", // classic | relay | coop
      roundsTotal: 5,
      roundDuration: 18,
      lang: lang === "en" ? "en" : "id",
      theme: "all",
      isPublic: true,
      relayLives: 2,
      relayTurnTime: 12,
      relaySpeedUp: true,
      relayRotateCat: true,
      pinnedCategoryIds: []
    },
    players: [hostPlayer],
    categories: [],
    currentRoundIndex: 0,
    currentCategory: null,
    roundSubmissions: new Map(),
    roundTimer: null,
    nextRoundTimer: null,
    botTimers: [],
    coopHull: 100,
    relay: null
  };

  rooms.set(code, room);
  hostSocket.join(code);
  hostSocket.data.roomCode = code;
  return room;
}

function sanitizeName(raw, fallback = "PILOT") {
  const cleaned = String(raw || "").trim().replace(/\s+/g, " ").slice(0, 16);
  return cleaned || fallback;
}

function clearRoomTimers(room) {
  if (room.roundTimer) {
    clearTimeout(room.roundTimer);
    room.roundTimer = null;
  }
  if (room.nextRoundTimer) {
    clearTimeout(room.nextRoundTimer);
    room.nextRoundTimer = null;
  }
  for (const t of room.botTimers) clearTimeout(t);
  room.botTimers = [];
}

function serializeRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    coopHull: room.coopHull,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      shipType: p.shipType,
      color: p.color,
      isBot: p.isBot,
      ready: p.ready,
      score: p.score,
      orbitLevel: p.orbitLevel,
      lives: p.lives,
      eliminated: p.eliminated,
      streak: p.streak,
      locked: p.locked
    }))
  };
}

function broadcastRoom(room) {
  io.to(room.code).emit("room:update", serializeRoom(room));
  broadcastPublicRooms();
}

function getPublicRoomsList() {
  const list = [];
  for (const r of rooms.values()) {
    if (!r.settings.isPublic || r.phase !== "lobby") continue;
    const humans = r.players.filter((p) => !p.isBot).length;
    if (humans === 0) continue;
    list.push({
      code: r.code,
      hostName: r.players.find((p) => p.id === r.hostId)?.name || "PILOT",
      mode: r.settings.mode,
      lang: r.settings.lang,
      playerCount: r.players.length,
      maxPlayers: 8
    });
  }
  return list.slice(0, 12);
}

function broadcastPublicRooms() {
  io.emit("public:rooms", getPublicRoomsList());
}

// ============================================================================
// CLASSIC & CO-OP GAMEPLAY ENGINE
// ============================================================================
function startClassicOrCoopRound(room) {
  clearRoomTimers(room);
  const cat = room.categories[room.currentRoundIndex];
  if (!cat) {
    finishGame(room);
    return;
  }

  room.phase = "playing";
  room.currentCategory = cat;
  room.roundSubmissions = new Map();
  for (const p of room.players) {
    p.locked = false;
  }

  const durationSec = room.settings.roundDuration;
  const endsAt = Date.now() + durationSec * 1000;

  io.to(room.code).emit("round:start", {
    roundNumber: room.currentRoundIndex + 1,
    roundsTotal: room.categories.length,
    mode: room.settings.mode,
    coopHull: room.coopHull,
    durationSec,
    endsAt,
    category: {
      id: cat.id,
      title: cat.title,
      hint: cat.hint || "",
      theme: cat.themeBucket || cat.theme || "space"
    }
  });
  broadcastRoom(room);

  // Schedule realistic AI Bot answers
  for (const bot of room.players.filter((p) => p.isBot)) {
    const delayMs = 2400 + Math.random() * Math.max(2500, (durationSec - 4) * 700);
    const t = setTimeout(() => {
      if (room.phase !== "playing" || room.currentCategory !== cat) return;
      const pool = cat.answers || [];
      if (!pool.length) return;
      // Pick an answer weighted across tiers
      const picked = pool[Math.floor(Math.random() * pool.length)];
      // Brief live typing simulation before lock-in
      const typed = picked.name;
      const partial = typed.slice(0, Math.max(2, Math.floor(typed.length * 0.55)));
      io.to(room.code).emit("typing:live", { playerId: bot.id, text: partial });

      const lockT = setTimeout(() => {
        if (room.phase !== "playing" || room.currentCategory !== cat) return;
        io.to(room.code).emit("typing:live", { playerId: bot.id, text: "" });
        recordClassicSubmission(room, bot, {
          raw: picked.name,
          valid: true,
          canonicalName: picked.name,
          baseScore: picked.score,
          fact: picked.fact || ""
        });
      }, 650 + Math.random() * 650);
      room.botTimers.push(lockT);
    }, delayMs);
    room.botTimers.push(t);
  }

  room.roundTimer = setTimeout(() => {
    resolveClassicOrCoopRound(room);
  }, durationSec * 1000 + 250);
}

function recordClassicSubmission(room, player, result) {
  if (room.phase !== "playing" || room.roundSubmissions.has(player.id)) return;
  room.roundSubmissions.set(player.id, result);
  player.locked = true;

  io.to(room.code).emit("player:locked", {
    playerId: player.id,
    playerName: player.name
  });

  // Check if all players have submitted
  const allDone = room.players.every((p) => room.roundSubmissions.has(p.id));
  if (allDone) {
    clearRoomTimers(room);
    room.roundTimer = setTimeout(() => resolveClassicOrCoopRound(room), 550);
  }
}

function resolveClassicOrCoopRound(room) {
  if (room.phase !== "playing") return;
  clearRoomTimers(room);
  room.phase = "reveal";

  const lang = room.settings.lang === "en" ? "en" : "id";
  const freq = new Map();
  for (const sub of room.roundSubmissions.values()) {
    if (sub.valid) {
      const key = normalizeText(sub.canonicalName);
      freq.set(key, (freq.get(key) || 0) + 1);
    }
  }

  const entries = [];
  let teamRoundScore = 0;

  for (const p of room.players) {
    const sub = room.roundSubmissions.get(p.id);
    if (!sub || !sub.valid) {
      p.streak = 0;
      p.orbitLevel = Math.max(12, p.orbitLevel - 14);
      entries.push({
        playerId: p.id,
        playerName: p.name,
        color: p.color,
        shipType: p.shipType,
        valid: false,
        answer: sub ? sub.raw : "",
        points: 0,
        orbitDelta: -14,
        tier: { key: "miss", label: lang === "en" ? "PULLED IN" : "TERSERET", color: "#f43f5e" },
        duplicate: false,
        fact: ""
      });
      continue;
    }

    const key = normalizeText(sub.canonicalName);
    const dupCount = freq.get(key) || 1;
    const isDuplicate = dupCount > 1;
    const finalPoints = isDuplicate ? Math.max(8, Math.round(sub.baseScore * 0.55)) : sub.baseScore;
    const tier = getTierInfo(finalPoints, lang);
    const orbitDelta = finalPoints >= 85 ? 20 : finalPoints >= 65 ? 14 : finalPoints >= 35 ? 8 : 3;

    p.score += finalPoints;
    p.streak += 1;
    p.orbitLevel = Math.min(96, p.orbitLevel + orbitDelta);
    teamRoundScore += finalPoints;

    entries.push({
      playerId: p.id,
      playerName: p.name,
      color: p.color,
      shipType: p.shipType,
      valid: true,
      answer: sub.canonicalName,
      points: finalPoints,
      orbitDelta,
      tier,
      duplicate: isDuplicate,
      fact: sub.fact || ""
    });
  }

  entries.sort((a, b) => b.points - a.points);
  const rarestEntry = entries.find((e) => e.valid) || null;

  let coopOutcome = null;
  if (room.settings.mode === "coop") {
    const targetThrust = Math.max(40, room.players.length * 42);
    const passed = teamRoundScore >= targetThrust;
    if (!passed) {
      room.coopHull = Math.max(0, room.coopHull - 25);
    } else {
      room.coopHull = Math.min(100, room.coopHull + 5);
    }
    coopOutcome = { passed, teamRoundScore, targetThrust, hull: room.coopHull };
  }

  const isLastRound =
    room.currentRoundIndex + 1 >= room.categories.length ||
    (room.settings.mode === "coop" && room.coopHull <= 0);
  const revealDurationMs = 5800;

  io.to(room.code).emit("round:reveal", {
    roundNumber: room.currentRoundIndex + 1,
    roundsTotal: room.categories.length,
    categoryTitle: room.currentCategory?.title || "",
    entries,
    rarestEntry,
    coopOutcome,
    isLastRound,
    nextAt: Date.now() + revealDurationMs
  });
  broadcastRoom(room);

  room.nextRoundTimer = setTimeout(() => {
    if (isLastRound) {
      finishGame(room);
    } else {
      room.currentRoundIndex += 1;
      startClassicOrCoopRound(room);
    }
  }, revealDurationMs);
}

// ============================================================================
// SINGULARITY RELAY MODE (SURVIVAL ESTAFET NYAWA)
// ============================================================================
function startSingularityRelay(room) {
  clearRoomTimers(room);
  const startLives = Math.min(5, Math.max(1, Number(room.settings.relayLives) || 2));
  for (const p of room.players) {
    p.lives = startLives;
    p.eliminated = false;
    p.score = 0;
    p.orbitLevel = 62;
    p.locked = false;
  }

  const cat = room.categories[0];
  room.phase = "playing";
  room.currentCategory = cat;
  room.relay = {
    categoryIndex: 0,
    turnIndex: Math.floor(Math.random() * room.players.length),
    turnsCompleted: 0,
    turnsOnCurrentCat: 0,
    usedWords: [],
    usedSet: new Set(),
    baseTurnSec: Math.min(25, Math.max(6, Number(room.settings.relayTurnTime) || 12))
  };

  launchRelayTurn(room);
}

function getNextAliveIndex(room, startIdx) {
  const n = room.players.length;
  for (let step = 0; step < n; step++) {
    const idx = (startIdx + step) % n;
    if (!room.players[idx].eliminated) return idx;
  }
  return -1;
}

function launchRelayTurn(room) {
  clearRoomTimers(room);
  const alive = room.players.filter((p) => !p.eliminated);
  const stopThreshold = room.players.length > 1 ? 1 : 0;
  if (alive.length <= stopThreshold) {
    finishGame(room);
    return;
  }

  const activeIdx = getNextAliveIndex(room, room.relay.turnIndex);
  if (activeIdx === -1) {
    finishGame(room);
    return;
  }
  room.relay.turnIndex = activeIdx;
  const activePlayer = room.players[activeIdx];

  // Rotate category only after all alive players have had a turn on the current question!
  if (
    room.settings.relayRotateCat &&
    room.relay.turnsOnCurrentCat >= alive.length &&
    room.categories.length > 1
  ) {
    room.relay.categoryIndex = (room.relay.categoryIndex + 1) % room.categories.length;
    room.currentCategory = room.categories[room.relay.categoryIndex];
    room.relay.turnsOnCurrentCat = 0;
    room.relay.usedWords = [];
    room.relay.usedSet = new Set();
  }

  const speedupReduction = room.settings.relaySpeedUp
    ? Math.min(room.relay.baseTurnSec - 5, Math.floor(room.relay.turnsCompleted / 3) * 0.8)
    : 0;
  const turnDurationSec = Math.max(5, Number((room.relay.baseTurnSec - speedupReduction).toFixed(1)));
  const turnEndsAt = Date.now() + turnDurationSec * 1000;

  const payload = {
    activePlayerId: activePlayer.id,
    activePlayerName: activePlayer.name,
    turnDurationSec,
    turnEndsAt,
    turnsCompleted: room.relay.turnsCompleted,
    usedWords: room.relay.usedWords.slice(-14),
    category: {
      id: room.currentCategory.id,
      title: room.currentCategory.title,
      hint: room.currentCategory.hint || "",
      theme: room.currentCategory.themeBucket || "space"
    }
  };

  io.to(room.code).emit("relay:state", payload);
  broadcastRoom(room);

  // Bot turn simulation (with live typing!)
  if (activePlayer.isBot) {
    const pool = (room.currentCategory.answers || []).filter(
      (a) => !room.relay.usedSet.has(normalizeText(a.name))
    );
    const willFail = pool.length === 0 || Math.random() < 0.14;
    if (!willFail) {
      const picked = pool[Math.floor(Math.random() * pool.length)];
      const word = picked.name;
      const startDelay = 700 + Math.random() * 900;
      const charInterval = Math.min(180, Math.max(70, ((turnDurationSec * 550) / Math.max(4, word.length))));

      for (let i = 1; i <= word.length; i++) {
        const t = setTimeout(() => {
          if (room.phase !== "playing" || room.players[room.relay.turnIndex]?.id !== activePlayer.id) return;
          io.to(room.code).emit("typing:live", { playerId: activePlayer.id, text: word.slice(0, i) });
        }, startDelay + i * charInterval);
        room.botTimers.push(t);
      }

      const submitT = setTimeout(() => {
        if (room.phase !== "playing" || room.players[room.relay.turnIndex]?.id !== activePlayer.id) return;
        completeRelayPass(room, activePlayer, picked.name, picked.score, picked.fact || "");
      }, startDelay + (word.length + 2) * charInterval);
      room.botTimers.push(submitT);
    } else {
      // Bot panics typing "..." until detonation
      const panicT = setTimeout(() => {
        if (room.phase !== "playing" || room.players[room.relay.turnIndex]?.id !== activePlayer.id) return;
        io.to(room.code).emit("typing:live", { playerId: activePlayer.id, text: "hmm..." });
      }, 1500);
      room.botTimers.push(panicT);
    }
  }

  room.roundTimer = setTimeout(() => {
    detonateRelayCore(room, activePlayer);
  }, turnDurationSec * 1000 + 180);
}

function completeRelayPass(room, player, canonicalName, baseScore, fact) {
  clearRoomTimers(room);
  const norm = normalizeText(canonicalName);
  room.relay.usedSet.add(norm);
  room.relay.usedWords.push(canonicalName);
  room.relay.turnsCompleted += 1;
  room.relay.turnsOnCurrentCat = (room.relay.turnsOnCurrentCat || 0) + 1;

  const lang = room.settings.lang === "en" ? "en" : "id";
  const tier = getTierInfo(baseScore, lang);
  player.score += baseScore;
  player.orbitLevel = Math.min(94, player.orbitLevel + 6);

  io.to(room.code).emit("typing:live", { playerId: player.id, text: "" });
  io.to(room.code).emit("relay:pass", {
    playerId: player.id,
    playerName: player.name,
    word: canonicalName,
    points: baseScore,
    tier,
    fact
  });

  room.relay.turnIndex = (room.relay.turnIndex + 1) % room.players.length;
  room.nextRoundTimer = setTimeout(() => launchRelayTurn(room), 620);
}

function detonateRelayCore(room, player) {
  clearRoomTimers(room);
  player.lives = Math.max(0, player.lives - 1);
  player.orbitLevel = Math.max(10, player.orbitLevel - 26);
  if (player.lives <= 0) {
    player.eliminated = true;
    player.orbitLevel = 6;
  }

  io.to(room.code).emit("typing:live", { playerId: player.id, text: "" });
  io.to(room.code).emit("relay:explode", {
    playerId: player.id,
    playerName: player.name,
    livesLeft: player.lives,
    eliminated: player.eliminated
  });
  broadcastRoom(room);

  // Rotate category on detonation so players get fresh oxygen!
  if (room.categories.length > 1) {
    room.relay.categoryIndex = (room.relay.categoryIndex + 1) % room.categories.length;
    room.currentCategory = room.categories[room.relay.categoryIndex];
    room.relay.turnsOnCurrentCat = 0;
    room.relay.usedWords = [];
    room.relay.usedSet = new Set();
  }

  room.relay.turnIndex = (room.relay.turnIndex + 1) % room.players.length;
  room.nextRoundTimer = setTimeout(() => launchRelayTurn(room), 2100);
}

function finishGame(room) {
  clearRoomTimers(room);
  room.phase = "gameover";

  const standings = [...room.players]
    .sort((a, b) => {
      if (room.settings.mode === "relay") {
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        if (b.lives !== a.lives) return b.lives - a.lives;
      }
      return b.score - a.score;
    })
    .map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      name: p.name,
      shipType: p.shipType,
      color: p.color,
      isBot: p.isBot,
      score: p.score,
      lives: p.lives,
      eliminated: p.eliminated,
      orbitLevel: p.orbitLevel
    }));

  io.to(room.code).emit("game:over", {
    mode: room.settings.mode,
    coopHull: room.coopHull,
    coopVictory: room.settings.mode === "coop" ? room.coopHull > 0 : null,
    standings
  });
  broadcastRoom(room);
}

// ============================================================================
// VALIDATION PIPELINE (LOCAL MATCH -> AI REFEREE FALLBACK)
// ============================================================================
async function validateSubmission(rawAnswer, category, lang) {
  const local = matchCategoryAnswer(rawAnswer, category);
  if (local) {
    return {
      valid: true,
      canonicalName: local.match.name,
      baseScore: local.match.score,
      fact: local.match.fact || "",
      via: "bank"
    };
  }

  if (ai.isEnabled()) {
    try {
      const verdict = await ai.validateAnswerWithAI(category.title, rawAnswer, lang);
      if (verdict.valid) {
        // Persist learned answer into shared Palung.io SQLite/Turso database!
        const newEntry = {
          name: verdict.canonicalName,
          aliases: [normalizeText(rawAnswer)],
          score: verdict.score,
          fact: verdict.fact
        };
        if (Array.isArray(category.answers)) {
          const normCanon = normalizeText(verdict.canonicalName);
          if (!category.answers.some((a) => normalizeText(a.name) === normCanon)) {
            category.answers.push(newEntry);
          }
        }
        if (sharedStorage && category.id) {
          refreshSharedDbIfNeeded(true);
          if (!runtimeData.aiLearnedAnswers) runtimeData.aiLearnedAnswers = {};
          if (!Array.isArray(runtimeData.aiLearnedAnswers[category.id])) {
            runtimeData.aiLearnedAnswers[category.id] = [];
          }
          const normCanon = normalizeText(verdict.canonicalName);
          if (!runtimeData.aiLearnedAnswers[category.id].some((a) => normalizeText(a.name) === normCanon)) {
            runtimeData.aiLearnedAnswers[category.id].push(newEntry);
            sharedStorage.save(runtimeData);
          }
        }
        return {
          valid: true,
          canonicalName: verdict.canonicalName,
          baseScore: verdict.score,
          fact: verdict.fact,
          via: "ai"
        };
      }
      return { valid: false, raw: rawAnswer, via: "ai" };
    } catch (err) {
      console.warn("[AI Referee fallback error]", err.message);
    }
  }

  return { valid: false, raw: rawAnswer, via: "bank" };
}

// ============================================================================
// SOCKET.IO HANDLERS
// ============================================================================
io.on("connection", (socket) => {
  socket.emit("public:rooms", getPublicRoomsList());

  socket.on("room:create", (payload = {}, cb) => {
    leaveCurrentRoom(socket);
    const room = createRoom(socket, payload);
    if (payload.quickSolo) {
      // Auto-add 3 bot pilots & start immediately for instant wow experience!
      for (let i = 0; i < 3; i++) {
        const bp = BOT_PROFILES[i];
        room.players.push({
          id: `bot-${Date.now()}-${i}`,
          name: bp.name,
          shipType: bp.shipType,
          color: bp.color,
          isBot: true,
          ready: true,
          score: 0,
          orbitLevel: 52 + i * 3,
          lives: room.settings.relayLives,
          eliminated: false,
          streak: 0,
          locked: false
        });
      }
      if (payload.mode && ["classic", "relay", "coop"].includes(payload.mode)) {
        room.settings.mode = payload.mode;
      }
    }
    broadcastRoom(room);
    if (typeof cb === "function") cb({ ok: true, room: serializeRoom(room) });
  });

  socket.on("room:join", (payload = {}, cb) => {
    const code = String(payload.code || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      if (typeof cb === "function") cb({ ok: false, error: "Kode misi tidak ditemukan." });
      return;
    }
    if (room.phase !== "lobby") {
      if (typeof cb === "function") cb({ ok: false, error: "Misi sedang berlangsung." });
      return;
    }
    if (room.players.length >= 8) {
      if (typeof cb === "function") cb({ ok: false, error: "Armada penuh (maks. 8 pilot)." });
      return;
    }
    leaveCurrentRoom(socket);
    const usedColors = new Set(room.players.map((p) => p.color));
    const fallbackColor = SHIP_COLORS.find((c) => !usedColors.has(c)) || SHIP_COLORS[0];

    room.players.push({
      id: socket.id,
      name: sanitizeName(payload.name, `PILOT-${room.players.length + 1}`),
      shipType: SHIP_TYPES.includes(payload.shipType) ? payload.shipType : "saucer",
      color: /^#[0-9a-fA-F]{6}$/.test(payload.color || "") ? payload.color : fallbackColor,
      isBot: false,
      ready: false,
      score: 0,
      orbitLevel: 55,
      lives: room.settings.relayLives,
      eliminated: false,
      streak: 0,
      locked: false
    });

    socket.join(code);
    socket.data.roomCode = code;
    broadcastRoom(room);
    if (typeof cb === "function") cb({ ok: true, room: serializeRoom(room) });
  });

  socket.on("lobby:ready", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.phase !== "lobby") return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player) return;
    player.ready = !player.ready;
    broadcastRoom(room);
  });

  socket.on("lobby:settings", (patch = {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.phase !== "lobby") return;

    if (["classic", "relay", "coop"].includes(patch.mode)) room.settings.mode = patch.mode;
    if (["id", "en"].includes(patch.lang)) room.settings.lang = patch.lang;
    if (["all", "space", "science", "geography", "culture", "general"].includes(patch.theme)) {
      room.settings.theme = patch.theme;
    }
    if (typeof patch.isPublic === "boolean") room.settings.isPublic = patch.isPublic;
    if (patch.roundsTotal !== undefined) {
      room.settings.roundsTotal = Math.min(15, Math.max(3, Math.round(Number(patch.roundsTotal) || 5)));
    }
    if (patch.roundDuration !== undefined) {
      room.settings.roundDuration = Math.min(35, Math.max(10, Math.round(Number(patch.roundDuration) || 18)));
    }
    if (patch.relayLives !== undefined) {
      room.settings.relayLives = Math.min(5, Math.max(1, Math.round(Number(patch.relayLives) || 2)));
    }
    if (patch.relayTurnTime !== undefined) {
      room.settings.relayTurnTime = Math.min(25, Math.max(6, Math.round(Number(patch.relayTurnTime) || 12)));
    }
    if (typeof patch.relaySpeedUp === "boolean") room.settings.relaySpeedUp = patch.relaySpeedUp;
    if (typeof patch.relayRotateCat === "boolean") room.settings.relayRotateCat = patch.relayRotateCat;
    if (Array.isArray(patch.pinnedCategoryIds)) {
      room.settings.pinnedCategoryIds = patch.pinnedCategoryIds.slice(0, 6).map(String);
    }

    broadcastRoom(room);
  });

  socket.on("lobby:addBot", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.phase !== "lobby") return;
    if (room.players.length >= 8) return;
    const existingNames = new Set(room.players.map((p) => p.name));
    const profile =
      BOT_PROFILES.find((b) => !existingNames.has(b.name)) || {
        name: `DROID-${room.players.length + 1}`,
        shipType: SHIP_TYPES[room.players.length % SHIP_TYPES.length],
        color: SHIP_COLORS[room.players.length % SHIP_COLORS.length]
      };
    room.players.push({
      id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: profile.name,
      shipType: profile.shipType,
      color: profile.color,
      isBot: true,
      ready: true,
      score: 0,
      orbitLevel: 55,
      lives: room.settings.relayLives,
      eliminated: false,
      streak: 0,
      locked: false
    });
    broadcastRoom(room);
  });

  socket.on("lobby:removeBot", (botId) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.phase !== "lobby") return;
    room.players = room.players.filter((p) => !(p.isBot && p.id === botId));
    broadcastRoom(room);
  });

  socket.on("lobby:start", (cb) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id || room.phase !== "lobby") return;

    // STRICT READY CHECK: All human players must be READY!
    const notReady = room.players.filter((p) => !p.isBot && !p.ready);
    if (notReady.length > 0) {
      const names = notReady.map((p) => p.name).join(", ");
      const msg =
        room.settings.lang === "en"
          ? `Cannot launch yet — waiting for READY: ${names}`
          : `Belum bisa meluncur — menunggu SIAP: ${names}`;
      socket.emit("lobby:blocked", { message: msg });
      if (typeof cb === "function") cb({ ok: false, error: msg });
      return;
    }

    // Reset player stats
    room.coopHull = 100;
    for (const p of room.players) {
      p.score = 0;
      p.orbitLevel = 55;
      p.lives = room.settings.relayLives;
      p.eliminated = false;
      p.streak = 0;
      p.locked = false;
    }

    const needed = room.settings.mode === "relay" ? 12 : room.settings.roundsTotal;
    room.categories = selectCategoriesForRoom(room, needed);
    room.currentRoundIndex = 0;

    if (room.settings.mode === "relay") {
      startSingularityRelay(room);
    } else {
      startClassicOrCoopRound(room);
    }
    if (typeof cb === "function") cb({ ok: true });
  });

  socket.on("lobby:rematch", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id) return;
    clearRoomTimers(room);
    room.phase = "lobby";
    for (const p of room.players) {
      p.score = 0;
      p.orbitLevel = 55;
      p.eliminated = false;
      p.locked = false;
      if (!p.isBot && p.id !== room.hostId) p.ready = false;
    }
    broadcastRoom(room);
  });

  socket.on("typing:live", (text) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.phase !== "playing") return;
    const clean = String(text || "").slice(0, 36);
    socket.to(room.code).emit("typing:live", { playerId: socket.id, text: clean });
  });

  socket.on("answer:submit", async (rawInput, cb) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.phase !== "playing" || !room.currentCategory) return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player || player.eliminated) return;

    const text = String(rawInput || "").trim().slice(0, 64);
    if (!text) return;

    const lang = room.settings.lang === "en" ? "en" : "id";

    // Mode 1: Singularity Relay
    if (room.settings.mode === "relay") {
      const active = room.players[room.relay?.turnIndex];
      if (!active || active.id !== player.id) {
        if (typeof cb === "function") cb({ ok: false, error: lang === "en" ? "Not your turn!" : "Bukan giliranmu!" });
        return;
      }
      const normRaw = normalizeText(text);
      if (room.relay.usedSet.has(normRaw)) {
        if (typeof cb === "function") {
          cb({ ok: false, error: lang === "en" ? "Already used!" : "Jawaban sudah dipakai!" });
        }
        return;
      }
      const res = await validateSubmission(text, room.currentCategory, lang);
      // Re-check turn didn't expire while awaiting AI
      if (room.phase !== "playing" || room.players[room.relay?.turnIndex]?.id !== player.id) return;

      if (!res.valid) {
        if (typeof cb === "function") {
          cb({ ok: false, error: lang === "en" ? "Invalid answer! Try another!" : "Jawaban tidak cocok! Coba lagi!" });
        }
        return;
      }
      const normCanon = normalizeText(res.canonicalName);
      if (room.relay.usedSet.has(normCanon)) {
        if (typeof cb === "function") {
          cb({ ok: false, error: lang === "en" ? "Already used!" : "Sudah disebut sebelumnya!" });
        }
        return;
      }
      if (typeof cb === "function") cb({ ok: true, accepted: res.canonicalName });
      completeRelayPass(room, player, res.canonicalName, res.baseScore, res.fact);
      return;
    }

    // Mode 2: Orbit Classic / Co-op Escape
    if (room.roundSubmissions.has(player.id)) {
      if (typeof cb === "function") cb({ ok: false, error: lang === "en" ? "Already locked!" : "Sudah terkunci!" });
      return;
    }
    const categoryAtSubmit = room.currentCategory;
    const res = await validateSubmission(text, categoryAtSubmit, lang);
    if (room.phase !== "playing" || room.currentCategory !== categoryAtSubmit) return;

    io.to(room.code).emit("typing:live", { playerId: player.id, text: "" });
    recordClassicSubmission(room, player, res);
    if (typeof cb === "function") {
      cb({
        ok: true,
        valid: res.valid,
        canonicalName: res.canonicalName || text,
        points: res.valid ? res.baseScore : 0
      });
    }
  });

  socket.on("room:emote", (emoji) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    const allowed = ["🚀", "🔥", "🧠", "😱", "💥", "👏"];
    if (!allowed.includes(emoji)) return;
    const p = room.players.find((x) => x.id === socket.id);
    if (!p) return;
    io.to(room.code).emit("room:emote", { playerId: p.id, playerName: p.name, emoji });
  });

  socket.on("room:leave", () => {
    leaveCurrentRoom(socket);
  });

  socket.on("disconnect", () => {
    leaveCurrentRoom(socket);
  });
});

function leaveCurrentRoom(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  socket.leave(code);
  socket.data.roomCode = null;
  if (!room) return;

  room.players = room.players.filter((p) => p.id !== socket.id);
  const remainingHumans = room.players.filter((p) => !p.isBot);
  if (remainingHumans.length === 0) {
    clearRoomTimers(room);
    rooms.delete(code);
    broadcastPublicRooms();
    return;
  }

  if (room.hostId === socket.id) {
    room.hostId = remainingHumans[0].id;
    remainingHumans[0].ready = true;
  }
  broadcastRoom(room);
}

server.listen(PORT, "0.0.0.0", () => {
  console.log(`🌌 EVENT HORIZON Local:   http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(nets)) {
    for (const a of addrs || []) {
      if (a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")) {
        console.log(`📡 EVENT HORIZON Jaringan (${name}): http://${a.address}:${PORT}`);
      }
    }
  }
});
