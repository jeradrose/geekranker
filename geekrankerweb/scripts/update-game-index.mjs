import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { buildGameIndexFromCsv } from "./game-index-builder.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUT_PATH = resolve(__dirname, "../public/bgg-game-index.json");
const BEEFSACK_TREE_URL =
  "https://api.github.com/repos/beefsack/bgg-ranking-historicals/git/trees/master";
const BEEFSACK_RAW_BASE =
  "https://raw.githubusercontent.com/beefsack/bgg-ranking-historicals/master";
const SNAPSHOT_FILE_REGEX = /^\d{4}-\d{2}-\d{2}\.csv$/;

function parseArgs(argv) {
  let filePath = null;
  let outPath = DEFAULT_OUT_PATH;
  let dateOverride = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--file" && argv[i + 1]) {
      filePath = resolve(process.cwd(), argv[++i]);
    } else if (arg === "--out" && argv[i + 1]) {
      outPath = resolve(process.cwd(), argv[++i]);
    } else if (arg === "--date" && argv[i + 1]) {
      dateOverride = argv[++i];
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/update-game-index.mjs [--file <csv>] [--out <json>] [--date <YYYY-MM-DD>]",
      );
      process.exit(0);
    }
  }

  return { filePath, outPath, dateOverride };
}

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

async function fetchLatestBeefsackCsv() {
  const headers = {
    "User-Agent": "geekranker-index-updater",
    Accept: "application/vnd.github+json",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const treeRes = await fetch(BEEFSACK_TREE_URL, { headers });
  if (!treeRes.ok) {
    throw new Error(
      `Failed to fetch beefsack/bgg-ranking-historicals tree: HTTP ${treeRes.status} ${treeRes.statusText}`,
    );
  }

  const treeData = await treeRes.json();
  const candidates = (Array.isArray(treeData.tree) ? treeData.tree : [])
    .filter((entry) => entry && entry.type === "blob" && SNAPSHOT_FILE_REGEX.test(entry.path))
    .map((entry) => entry.path)
    .sort();

  if (candidates.length === 0) {
    throw new Error("No YYYY-MM-DD.csv snapshot files found in beefsack/bgg-ranking-historicals.");
  }

  const latestFile = candidates[candidates.length - 1];
  const csvRes = await fetch(`${BEEFSACK_RAW_BASE}/${latestFile}`, {
    headers: { "User-Agent": "geekranker-index-updater" },
  });
  if (!csvRes.ok) {
    throw new Error(`Failed to download ${latestFile}: HTTP ${csvRes.status} ${csvRes.statusText}`);
  }

  const csvText = await csvRes.text();
  return {
    csvText,
    generatedAt: latestFile.replace(/\.csv$/, ""),
    source: `beefsack/bgg-ranking-historicals/${latestFile}`,
  };
}

async function main() {
  const { filePath, outPath, dateOverride } = parseArgs(process.argv.slice(2));

  let csvText;
  let generatedAt;
  let source;

  if (filePath) {
    csvText = await readFile(filePath, "utf8");
    const fileName = basename(filePath);
    const matchedDate = fileName.match(/^(\d{4}-\d{2}-\d{2})\.csv$/);
    generatedAt = dateOverride || matchedDate?.[1] || getTodayIsoDate();
    source = fileName;
  } else {
    const fetched = await fetchLatestBeefsackCsv();
    csvText = fetched.csvText;
    generatedAt = dateOverride || fetched.generatedAt;
    source = fetched.source;
  }

  const payload = buildGameIndexFromCsv(csvText, { generatedAt, source });
  const json = JSON.stringify(payload);
  const rawBytes = Buffer.byteLength(json, "utf8");
  const gzipBytes = gzipSync(json).byteLength;

  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, json, "utf8");

  console.log(
    `Wrote ${payload.games.length} ranked games to ${outPath} (${(rawBytes / 1024).toFixed(1)} KB raw, ${(gzipBytes / 1024).toFixed(1)} KB gzipped, date=${payload.generatedAt}, source=${payload.source})`,
  );
  const top = payload.games[0];
  if (top) {
    console.log(`Top ranked entry: #${top[3]} ${top[1]} (${top[2] || "n/a"}, avg ${top[4]}, id ${top[0]})`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
