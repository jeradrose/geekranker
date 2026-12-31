/**
 * Pure CSV parsing and compact BGG ranked game index builder.
 * Zero external dependencies so it runs directly in Node 22 ESM and Vitest.
 */

/**
 * Parse RFC-4180 CSV text into an array of row string arrays.
 * Supports quoted fields with embedded commas, newlines, escaped `""` quotes,
 * CRLF/LF line endings, and strips a leading UTF-8 BOM if present.
 *
 * @param {string} csvText
 * @returns {string[][]}
 */
export function parseCsvRows(csvText) {
  const text = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") {
        rows.push(row);
      }
      row = [];
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") {
        i++;
      }
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== "") {
      rows.push(row);
    }
  }

  return rows;
}

/**
 * Find the first matching column index from a list of lowercase header names.
 * @param {Map<string, number>} headerMap
 * @param {string[]} candidates
 * @returns {number}
 */
function findHeaderIndex(headerMap, candidates) {
  for (const name of candidates) {
    const idx = headerMap.get(name);
    if (idx !== undefined) return idx;
  }
  return -1;
}

/**
 * Build a compact rank-sorted static game index payload from either:
 * - beefsack/bgg-ranking-historicals CSV (`ID,Name,Year,Rank,Average,...`)
 * - official BGG `boardgames_ranks.csv` (`id,name,yearpublished,rank,average,is_expansion,...`)
 *
 * Output tuple format: `[id, name, yearIntOr0, rankInt, roundedAvg2dpOr0]`
 *
 * @param {string} csvText
 * @param {{ generatedAt: string, source: string, minGames?: number }} options
 */
export function buildGameIndexFromCsv(csvText, options) {
  const { generatedAt, source, minGames = 10000 } = options;
  const rows = parseCsvRows(csvText);

  if (rows.length < 2) {
    throw new Error("CSV contains no data rows.");
  }

  const headerMap = new Map();
  rows[0].forEach((col, index) => {
    headerMap.set(col.trim().toLowerCase(), index);
  });

  const idIdx = findHeaderIndex(headerMap, ["id"]);
  const nameIdx = findHeaderIndex(headerMap, ["name"]);
  const yearIdx = findHeaderIndex(headerMap, ["year", "yearpublished"]);
  const rankIdx = findHeaderIndex(headerMap, ["rank"]);
  const avgIdx = findHeaderIndex(headerMap, ["average", "avg"]);
  const expansionIdx = findHeaderIndex(headerMap, ["is_expansion"]);

  if (idIdx < 0 || nameIdx < 0 || rankIdx < 0) {
    throw new Error(
      `CSV is missing required columns (found: ${rows[0].join(", ")}). Expected at least id, name, rank.`,
    );
  }

  /** @type {Map<number, [number, string, number, number, number]>} */
  const byId = new Map();

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    const id = parseInt((cols[idIdx] ?? "").trim(), 10);
    if (!Number.isFinite(id) || id <= 0) continue;

    const name = (cols[nameIdx] ?? "").trim();
    if (!name) continue;

    const rankRaw = (cols[rankIdx] ?? "").trim();
    const rank = parseInt(rankRaw, 10);
    if (!Number.isFinite(rank) || rank <= 0) {
      // Unranked rows (rank=0 or empty) are skipped; ranked entries stay included.
      continue;
    }

    if (expansionIdx >= 0 && (cols[expansionIdx] ?? "").trim() === "1" && rank <= 0) {
      continue;
    }

    const yearRaw = yearIdx >= 0 ? parseInt((cols[yearIdx] ?? "").trim(), 10) : NaN;
    const year = Number.isFinite(yearRaw) && yearRaw > 0 ? yearRaw : 0;

    const avgRaw = avgIdx >= 0 ? parseFloat((cols[avgIdx] ?? "").trim()) : NaN;
    const avg = Number.isFinite(avgRaw) && avgRaw > 0 ? Math.round(avgRaw * 100) / 100 : 0;

    const existing = byId.get(id);
    if (!existing || rank < existing[3]) {
      byId.set(id, [id, name, year, rank, avg]);
    }
  }

  const games = [...byId.values()].sort((a, b) => a[3] - b[3] || a[0] - b[0]);

  if (games.length < minGames) {
    throw new Error(
      `Parsed only ${games.length} ranked games, which is below the safety minimum of ${minGames}.`,
    );
  }

  return {
    v: 1,
    generatedAt,
    source,
    games,
  };
}
