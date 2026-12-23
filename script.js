const artistList = document.getElementById("artist-list");
const albumList = document.getElementById("album-list");
const randomContainer = document.getElementById("random-albums");

let releases = [];
let artistMap = {};

// data/collection.json is refreshed daily by .github/workflows/update-collection.yml
async function fetchCollection() {
  try {
    const res = await fetch("data/collection.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`Collection file returned ${res.status}`);
    releases = (await res.json()).releases;
  } catch (err) {
    console.error("Collection failed to load:", err);
    randomContainer.textContent = "Couldn't load the collection. Try again in a minute.";
    return;
  }

  buildArtistMap();
  displayArtists();
  displayRandomAlbums();
}

function cleanArtistName(name) {
  name = name.replace(/\s*\(\d+\)$/, "");
  if (name.toLowerCase().startsWith("the ")) name = name.slice(4);
  return name.trim();
}


function buildArtistMap() {
  const COMBINE = {
    "jason isbell and the 400 unit": "Jason Isbell"
  };
  const IGNORE = ["night tripper", "orchestra"];

  artistMap = {};
  releases.forEach(release => {
    release.artists.forEach(artist => {
      let name = cleanArtistName(artist.name);
      const merged = COMBINE[name.toLowerCase()];
      if (merged) name = merged;
      if (IGNORE.includes(name.toLowerCase())) return;
      if (!artistMap[name]) artistMap[name] = [];
      artistMap[name].push(release);
      artistMap[name].sort((a, b) => a.title.localeCompare(b.title));
    });
  });
}

function displayArtists(filter = "") {
  artistList.innerHTML = "";
  const filtered = Object.keys(artistMap)
    .filter(name => name.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => a.localeCompare(b));

  const colSize = 4;
  const columns = [];

  for (let i = 0; i < filtered.length; i++) {
    const name = filtered[i];
    const columnIndex = Math.floor(i / colSize);
    if (!columns[columnIndex]) columns[columnIndex] = [];
    columns[columnIndex].push({ name, albums: artistMap[name] });
  }

  columns.forEach(col => {
    const colDiv = document.createElement("div");
    colDiv.className = "artist-column";
    col.forEach(({ name, albums }) => {
      const a = document.createElement("a");
      a.textContent = name.length > 25 ? name.slice(0, 22) + "..." : name;
      a.href = "#";
      a.onclick = () => {
        document.getElementById("daily-highlight").style.display = "none";
        showAlbums(name, albums);
      };
      colDiv.appendChild(a);
    });
    artistList.appendChild(colDiv);
  });
}

function toggleTracklist(album, tracklist) {
  if (!tracklist.hidden) {
    tracklist.hidden = true;
    return;
  }

  const tracks = album.tracklist || [];
  tracklist.innerHTML = "";
  tracks.forEach(track => {
    const li = document.createElement("li");
    const position = track.position ? `${track.position} — ` : "";
    li.textContent = `${position}${track.title}${track.duration ? " (" + track.duration + ")" : ""}`;
    tracklist.appendChild(li);
  });
  if (tracks.length === 0) tracklist.innerHTML = "<li>No track list available for this release.</li>";

  tracklist.hidden = false;
  const y = tracklist.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2;
  window.scrollTo({ top: y, behavior: "smooth" });
}

// Album card: cover art, title and a "Track list" cue. Tapping anywhere on it toggles the tracks.
function createAlbumCard(album, name) {
  const card = document.createElement("div");
  card.className = "album";

  const img = document.createElement("img");
  img.src = album.cover_image;
  img.alt = "";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "album-toggle";
  toggle.setAttribute("aria-expanded", "false");
  toggle.innerHTML = `
    <span class="album-name"></span>
    <span class="track-cue">Track list
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
    </span>`;
  toggle.querySelector(".album-name").textContent = name;

  const tracklist = document.createElement("ul");
  tracklist.hidden = true;

  card.append(img, toggle, tracklist);
  card.addEventListener("click", () => {
    toggleTracklist(album, tracklist);
    toggle.setAttribute("aria-expanded", String(!tracklist.hidden));
  });
  tracklist.addEventListener("click", e => e.stopPropagation());
  return card;
}

function showAlbums(artistName, albums) {
  albumList.innerHTML = "";
  const banner = document.createElement("h2");
  banner.innerHTML = `<strong>${artistName}</strong>`;
  albumList.appendChild(banner);

  albums.forEach(album => albumList.appendChild(createAlbumCard(album, album.title)));
}

function displayRandomAlbums() {
  const shuffled = [...releases].sort(() => 0.5 - Math.random());
  const selected = shuffled.slice(0, 3);
  randomContainer.innerHTML = "";

  selected.forEach(album => {
    const artist = album.artists?.[0]?.name || "Unknown";
    randomContainer.appendChild(createAlbumCard(album, `${cleanArtistName(artist)} – ${album.title}`));
  });
}



document.addEventListener("DOMContentLoaded", function () {

  // Auto-scroll artist list slowly until user interacts
  let userInteracted = false;
  const artistList = document.getElementById("artist-list");

  const scrollInterval = setInterval(() => {
    if (!userInteracted) {
      artistList.scrollBy({ left: 48, behavior: "smooth" }); // 3rem = 48px
    }
  }, 750);

  function stopScrollOnInteraction() {
    userInteracted = true;
    clearInterval(scrollInterval);
    window.removeEventListener("scroll", stopScrollOnInteraction);
    window.removeEventListener("click", stopScrollOnInteraction);
    window.removeEventListener("keydown", stopScrollOnInteraction);
    window.removeEventListener("touchstart", stopScrollOnInteraction);
  }

  window.addEventListener("scroll", stopScrollOnInteraction);
  window.addEventListener("click", stopScrollOnInteraction);
  window.addEventListener("keydown", stopScrollOnInteraction);
  window.addEventListener("touchstart", stopScrollOnInteraction);

  const title = document.querySelector("h1");
  if (title) title.style.cursor = "pointer";
  title?.addEventListener("click", () => location.reload());
  document.getElementById("search-bar").addEventListener("input", function (e) {
    displayArtists(e.target.value);
  });
  fetchCollection();
});