// ============================================================================
// EVENT HORIZON — PRECISION ANSWER MATCHER & RARITY ENGINE
// Strict fuzzy matching: never silently converts different entities!
// ============================================================================

function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const OPTIONAL_PREFIXES = [
  "ikan ", "burung ", "buah ", "bunga ", "gunung ", "pulau ", "kota ",
  "negara ", "planet ", "bintang ", "satelit ", "teleskop ", "rover ",
  "the ", "a ", "an ", "mount ", "lake ", "river ", "planet ", "star "
];

function stripOptionalPrefix(norm) {
  for (const pre of OPTIONAL_PREFIXES) {
    if (norm.startsWith(pre) && norm.length > pre.length + 2) {
      return norm.slice(pre.length).trim();
    }
  }
  return norm;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function getTierInfo(score, lang = "id") {
  const s = Number(score) || 0;
  const isEn = lang === "en";
  if (s >= 88) {
    return {
      key: "singularity",
      label: isEn ? "SINGULARITY" : "SINGULARITAS",
      color: "#f59e0b",
      orbitBoost: 3
    };
  }
  if (s >= 65) {
    return {
      key: "rare",
      label: isEn ? "SUPER RARE" : "SANGAT LANGKA",
      color: "#a855f7",
      orbitBoost: 2
    };
  }
  if (s >= 35) {
    return {
      key: "uncommon",
      label: isEn ? "UNCOMMON" : "UNIK",
      color: "#22d3ee",
      orbitBoost: 1
    };
  }
  return {
    key: "common",
    label: isEn ? "COMMON" : "UMUM",
    color: "#94a3b8",
    orbitBoost: 0
  };
}

function matchCategoryAnswer(rawInput, category) {
  const normInput = normalizeText(rawInput);
  if (!normInput || !category || !Array.isArray(category.answers)) return null;
  const strippedInput = stripOptionalPrefix(normInput);

  // 1. Exact Match
  for (const ans of category.answers) {
    const candidates = [ans.name, ...(ans.aliases || [])];
    for (const cand of candidates) {
      const normCand = normalizeText(cand);
      const strippedCand = stripOptionalPrefix(normCand);
      if (
        normInput === normCand ||
        strippedInput === normCand ||
        normInput === strippedCand ||
        strippedInput === strippedCand
      ) {
        return { match: ans, matchType: "exact" };
      }
    }
  }

  // 2. Strict Fuzzy Match (same first letter, min length 6 target & 5 input, dist <= 2 only for 11+ chars)
  let bestMatch = null;
  let bestDist = 99;
  for (const ans of category.answers) {
    const candidates = [ans.name, ...(ans.aliases || [])];
    for (const cand of candidates) {
      const normCand = normalizeText(cand);
      const strippedCand = stripOptionalPrefix(normCand);
      for (const target of [normCand, strippedCand]) {
        if (target.length < 6 || strippedInput.length < 5) continue;
        if (strippedInput[0] !== target[0]) continue;
        const maxAllowed =
          target.length >= 11 && Math.abs(strippedInput.length - target.length) <= 1 ? 2 : 1;
        const dist = levenshtein(strippedInput, target);
        if (dist <= maxAllowed && dist < bestDist) {
          bestDist = dist;
          bestMatch = ans;
        }
      }
    }
  }

  if (bestMatch) {
    return { match: bestMatch, matchType: "fuzzy" };
  }
  return null;
}

module.exports = {
  normalizeText,
  stripOptionalPrefix,
  levenshtein,
  getTierInfo,
  matchCategoryAnswer
};
