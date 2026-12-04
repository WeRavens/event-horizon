// ============================================================================
// EVENT HORIZON — AI REFEREE & SPOILER-FREE MISSION GENERATOR
// ============================================================================

const DEFAULT_PROXY_URL = "https://recall-ai-proxy.dev-weravens.workers.dev";

let lastUsedModel = null;
let totalSuccess = 0;
let totalError = 0;

function getProxyUrl() {
  return (process.env.AI_PROXY_URL || DEFAULT_PROXY_URL).trim();
}

function isEnabled() {
  return Boolean(getProxyUrl());
}

function extractJsonObject(text) {
  if (!text) return null;
  const cleaned = String(text)
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1) return null;

  const slice =
    lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned.slice(firstBrace);

  try {
    return JSON.parse(slice);
  } catch (_) {
    try {
      return JSON.parse(slice.replace(/,\s*([\]}])/g, "$1"));
    } catch (__) {
      const answersMatch = slice.match(/"answers"\s*:\s*\[([\s\S]*)/);
      if (answersMatch) {
        const items = [];
        const regex = /\{\s*"name"\s*:\s*"([^"]+)"\s*,\s*"score"\s*:\s*(\d+)\s*,\s*"fact"\s*:\s*"([^"]*)"\s*\}/g;
        let m;
        while ((m = regex.exec(answersMatch[1])) !== null) {
          items.push({ name: m[1], score: Number(m[2]), fact: m[3] });
        }
        if (items.length >= 4) return { answers: items };
      }
      return null;
    }
  }
}

async function callCloudWorkerAI(messages, { temperature = 0.25, maxTokens = 800, timeoutMs = 15000 } = {}) {
  const endpoint = getProxyUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, temperature, max_tokens: maxTokens }),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) {
      totalError += 1;
      const errText = await res.text().catch(() => "");
      throw new Error(`Worker HTTP ${res.status}: ${errText.slice(0, 120)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";
    const model = data?.model || "cloudflare-worker-auto";
    lastUsedModel = model;
    totalSuccess += 1;
    return { model, content };
  } catch (err) {
    clearTimeout(timer);
    totalError += 1;
    throw err;
  }
}

async function validateAnswerWithAI(categoryTitle, rawAnswer, lang = "id") {
  const isEn = lang === "en";
  const systemPrompt = isEn
    ? "You are the EVENT HORIZON rarity trivia referee. " +
      "Judge whether the player's answer is FACTUALLY VALID for the given category. " +
      "CRITICAL: Never alter or replace the player's answer with a different entity (for example, never turn 'Austria' into 'Australia', or 'Iran' into 'Iraq'). Only fix minor spelling/capitalization of the exact same entity; if the player's entity does not fit the category, return valid: false. " +
      "Reply ONLY with valid JSON: " +
      '{"valid": true/false, "canonicalName": "Clean Standard Name", "score": integer_10_to_100, "fact": "1 short interesting fact in English"}. ' +
      "Rarity score guide: 10-34 = common, 35-64 = uncommon, 65-87 = rare, 88-100 = ultra-rare singularity."
    : "Kamu adalah wasit kuis trivia kelangkaan EVENT HORIZON berbahasa Indonesia. " +
      "Nilai apakah jawaban pemain BENAR dan SAH secara faktual untuk kategori yang diberikan. " +
      "PENTING: Jangan pernah mengubah atau mengganti jawaban pemain menjadi entitas/kata lain yang berbeda (misalnya jangan pernah mengubah 'Austria' menjadi 'Australia', atau 'Iran' menjadi 'Irak'). Hanya perbaiki ejaan/kapitalisasi dari entitas yang sama persis; jika entitas yang dimaksud pemain tidak cocok, balas valid: false. " +
      "Balas HANYA JSON valid: " +
      '{"valid": true/false, "canonicalName": "Nama Baku Rapi", "score": angka_10_sampai_100, "fact": "1 kalimat fakta singkat menarik dalam bahasa Indonesia"}. ' +
      "Panduan skor kelangkaan: 10-34 = umum, 35-64 = unik, 65-87 = langka, 88-100 = singularitas sangat langka.";

  const userPrompt = isEn
    ? `Category: "${categoryTitle}"\nPlayer answer: "${rawAnswer}"`
    : `Kategori: "${categoryTitle}"\nJawaban pemain: "${rawAnswer}"`;

  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { model, content } = await callCloudWorkerAI(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        { temperature: 0.15, maxTokens: 420, timeoutMs: 12000 }
      );
      const parsed = extractJsonObject(content);
      if (!parsed || typeof parsed.valid !== "boolean") {
        throw new Error("Format respons AI tidak valid");
      }
      return {
        valid: parsed.valid,
        canonicalName: String(parsed.canonicalName || rawAnswer).trim(),
        score: Math.min(100, Math.max(10, Math.round(Number(parsed.score) || 55))),
        fact: String(
          parsed.fact || (isEn ? "Verified by Cosmic AI Referee!" : "Terverifikasi oleh Wasit AI Kosmik!")
        ).trim(),
        modelUsed: model
      };
    } catch (err) {
      lastErr = err;
      if (err && err.name === "AbortError") break;
    }
  }
  throw lastErr;
}

async function generateCategoryWithAI(topic, theme = "space", lang = "id") {
  const isEn = lang === "en";
  const systemPrompt = isEn
    ? "You are a trivia mission curator for EVENT HORIZON in English. " +
      "Create an open-ended trivia category with 12 factual answers evenly spread across 4 rarity tiers: " +
      "3 common (12-32), 3 uncommon (36-62), 3 rare (66-86), 3 ultra-rare (89-99). " +
      'The "title" must be a concise natural question starting with "Name ..." (without numbers). The "hint" must NEVER contain any example answers. ' +
      "Reply ONLY with valid JSON: " +
      '{"title": "Name ...", "hint": "Short hint", "answers": [{"name": "...", "score": 15, "fact": "1 short fact"}]}.'
    : "Kamu adalah kurator misi trivia EVENT HORIZON berbahasa Indonesia. " +
      "Buatlah kategori trivia terbuka dengan 12 jawaban faktual tersebar di 4 tingkat kelangkaan: " +
      "3 umum (12-32), 3 unik (36-62), 3 langka (66-86), 3 singularitas (89-99). " +
      'Judul "title" harus berupa pertanyaan singkat alami dimulai dengan "Sebutkan ..." (tanpa angka). "hint" DILARANG menyebut contoh jawaban apa pun. ' +
      "Balas HANYA JSON valid: " +
      '{"title": "Sebutkan ...", "hint": "Petunjuk singkat", "answers": [{"name": "...", "score": 15, "fact": "1 kalimat fakta singkat"}]}.';

  const userPrompt = isEn
    ? `Create a trivia category about: "${topic}" (theme: ${theme}).`
    : `Buat kategori kuis tentang topik: "${topic}" (tema: ${theme}).`;

  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { model, content } = await callCloudWorkerAI(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        { temperature: 0.3, maxTokens: 2600, timeoutMs: 22000 }
      );
      const parsed = extractJsonObject(content);
      if (!parsed || !Array.isArray(parsed.answers) || parsed.answers.length < 4) {
        throw new Error("Format kategori AI tidak valid");
      }
      const cleanTitle = String(parsed.title || (isEn ? `Name ${topic}` : `Sebutkan ${topic}`))
        .replace(/^(Sebutkan|Name)\s+\d+\s+/i, "$1 ")
        .trim();
      return {
        modelUsed: model,
        title: cleanTitle,
        hint: String(parsed.hint || topic).trim(),
        theme,
        lang: isEn ? "en" : "id",
        answers: parsed.answers
          .filter((a) => a && a.name)
          .map((a) => ({
            name: String(a.name).trim(),
            aliases: [],
            score: Math.min(100, Math.max(10, Math.round(Number(a.score) || 55))),
            fact: String(a.fact || "").trim()
          }))
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function getAiStatus() {
  return { enabled: isEnabled(), lastUsedModel, totalSuccess, totalError };
}

module.exports = {
  isEnabled,
  validateAnswerWithAI,
  generateCategoryWithAI,
  getAiStatus
};
