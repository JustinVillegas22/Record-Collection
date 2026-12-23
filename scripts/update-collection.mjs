// Saves the Discogs collection and its track lists to data/collection.json.
// The site reads that file, so the Discogs token never reaches the browser.
import { readFile, writeFile, mkdir } from "node:fs/promises";

const USERNAME = "JustinVillegas";
const FILE = "data/collection.json";
const DELAY_MS = 1100; // Discogs allows 60 requests a minute
const REFRESH_DAYS = 30; // write at least this often so GitHub keeps the schedule active

const token = (process.env.DISCOGS_TOKEN || "").trim();
if (!token) {
  console.error("DISCOGS_TOKEN is not set. Add it under Settings > Secrets and variables > Actions.");
  process.exit(1);
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function discogs(path) {
  for (let attempt = 1; ; attempt++) {
    await sleep(DELAY_MS);
    const res = await fetch(`https://api.discogs.com${path}`, {
      headers: {
        Authorization: `Discogs token=${token}`,
        "User-Agent": "RecordCollection/1.0 +https://github.com/JustinVillegas22/Record-Collection"
      }
    });
    if (res.ok) return res.json();
    const retry = res.status === 429 || res.status >= 500;
    if (!retry || attempt === 4) {
      const err = new Error(`Discogs returned ${res.status} for ${path}`);
      err.status = res.status;
      throw err;
    }
    await sleep(attempt * 15000);
  }
}

async function loadPrevious() {
  try {
    return JSON.parse(await readFile(FILE, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

const previous = await loadPrevious();
const savedTracks = new Map((previous?.releases || []).filter(r => r.tracklist).map(r => [r.id, r.tracklist]));

const items = [];
for (let page = 1, pages = 1; page <= pages; page++) {
  const data = await discogs(`/users/${USERNAME}/collection/folders/0/releases?per_page=100&page=${page}`);
  items.push(...data.releases);
  pages = data.pagination.pages;
}
if (items.length === 0) throw new Error("Discogs returned an empty collection, so the saved file was left alone.");

const releases = [];
let fetched = 0;
let failed = 0;
for (const { id, basic_information: info } of items) {
  let tracklist = savedTracks.get(id);
  if (!tracklist) {
    try {
      const data = await discogs(`/releases/${id}`);
      tracklist = (data.tracklist || []).map(({ position, title, duration }) => ({ position, title, duration }));
      savedTracks.set(id, tracklist);
      fetched++;
    } catch (err) {
      if (err.status === 401 || err.status === 403) throw err;
      console.warn(`Skipped a track list, will retry next run: ${err.message}`);
      tracklist = null;
      failed++;
    }
  }
  releases.push({
    id,
    title: info.title,
    cover_image: info.cover_image,
    artists: info.artists.map(({ name }) => ({ name })),
    tracklist
  });
}
// A fixed order keeps the file unchanged when the collection hasn't changed
releases.sort((a, b) => a.id - b.id);

const changed = JSON.stringify(releases) !== JSON.stringify(previous?.releases);
const age = previous ? (Date.now() - Date.parse(previous.updated)) / 86400000 : Infinity;
console.log(`${releases.length} records, ${fetched} new track lists, ${failed} failed.`);
if (changed || age > REFRESH_DAYS) {
  await mkdir("data", { recursive: true });
  const rows = releases.map(r => JSON.stringify(r)).join(",\n");
  await writeFile(FILE, `{"updated":"${new Date().toISOString()}","releases":[\n${rows}\n]}\n`);
  console.log(`Saved ${FILE}.`);
} else {
  console.log("No changes.");
}
