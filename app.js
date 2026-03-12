const STORAGE_KEY = "guitar-repertoire-songs";
const API_URL = "/api/songs";

const modes = [
  {
    id: "not_learned",
    name: "Learn a new song",
    icon: "♪",
    description: "Browse songs you haven't started yet.",
    emptyTitle: "No new songs queued up",
    emptyCopy: "Add a song with tabs, a tutorial link, or notes to start learning it.",
  },
  {
    id: "learning",
    name: "Continue learning",
    icon: "↺",
    description: "Pick up where you left off on works in progress.",
    emptyTitle: "Nothing is currently in progress",
    emptyCopy: "Move a song into learning when you're actively working on it.",
  },
  {
    id: "learned",
    name: "Play an old song",
    icon: "✓",
    description: "Revisit something you've already learned.",
    emptyTitle: "You don't have any learned songs yet",
    emptyCopy: "Mark a song as learned once you can play it through.",
  },
];

const starterSongs = [
  {
    id: "starter-blackbird",
    title: "Blackbird",
    artist: "The Beatles",
    status: "learning",
    resourceLabel: "Fingerstyle lesson",
    resourceUrl: "https://www.youtube.com/watch?v=Man4Xw8Xypo",
    notes: "Slow practice on the verse transitions.",
    createdAt: "2026-03-12T00:00:00.000Z",
    lastPlayedAt: "",
  },
  {
    id: "starter-landslide",
    title: "Landslide",
    artist: "Fleetwood Mac",
    status: "not_learned",
    resourceLabel: "Tabs",
    resourceUrl: "https://tabs.ultimate-guitar.com/",
    notes: "Check capo position before starting.",
    createdAt: "2026-03-12T00:00:00.000Z",
    lastPlayedAt: "",
  },
];

const state = {
  songs: [],
  activeMode: null,
  selectedSongId: null,
  isLoading: true,
  isSaving: false,
};

const modeGrid = document.querySelector("#mode-grid");
const songList = document.querySelector("#song-list");
const listTitle = document.querySelector("#list-title");
const detailPanel = document.querySelector("#detail-panel");
const songDialog = document.querySelector("#song-dialog");
const songForm = document.querySelector("#song-form");
const addSongButton = document.querySelector("#open-add-song");
const cancelAddSongButton = document.querySelector("#cancel-add-song");
const modeTemplate = document.querySelector("#mode-card-template");

render();
initializeApp();

addSongButton.addEventListener("click", () => {
  if (state.isLoading || state.isSaving) {
    return;
  }

  songDialog.showModal();
});

cancelAddSongButton.addEventListener("click", () => {
  if (state.isSaving) {
    return;
  }

  songDialog.close();
});

songForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (state.isLoading || state.isSaving) {
    return;
  }

  const formData = new FormData(songForm);
  const status = String(formData.get("status"));
  const song = {
    id: crypto.randomUUID(),
    title: String(formData.get("title")).trim(),
    artist: String(formData.get("artist")).trim(),
    status,
    resourceLabel: String(formData.get("resourceLabel")).trim(),
    resourceUrl: String(formData.get("resourceUrl")).trim(),
    notes: String(formData.get("notes")).trim(),
    createdAt: new Date().toISOString(),
    lastPlayedAt: status === "learned" ? new Date().toISOString() : "",
  };

  const nextSongs = [song, ...state.songs];

  try {
    await commitSongs(nextSongs);
    state.activeMode = status;
    state.selectedSongId = song.id;
    songForm.reset();
    songDialog.close();
    render();
  } catch (error) {
    handlePersistenceError("Couldn't save your new song to the Node server.", error);
  }
});

async function initializeApp() {
  try {
    let songs = await fetchSongs();
    const localSongs = loadLocalSongs();

    if (localSongs.length > 0 && (songs.length === 0 || songsMatch(songs, starterSongs))) {
      await saveSongs(localSongs);
      songs = localSongs;
    } else if (songs.length === 0 && starterSongs.length > 0) {
      await saveSongs(starterSongs);
      songs = starterSongs;
    }

    state.songs = songs;
    persistLocalSongs(songs);
  } catch (error) {
    const localSongs = loadLocalSongs();

    if (localSongs.length > 0) {
      state.songs = localSongs;
      console.warn("Falling back to browser storage because the Node server is unavailable.", error);
      window.alert("The Node server was unavailable, so the app loaded your locally cached songs instead.");
    } else {
      console.error(error);
      window.alert("Couldn't load songs from the Node server.");
    }
  } finally {
    state.isLoading = false;
    render();
  }
}

async function fetchSongs() {
  const response = await fetch(API_URL);

  if (!response.ok) {
    throw new Error(`Failed to load songs (${response.status}).`);
  }

  const payload = await response.json();
  return Array.isArray(payload.songs) ? payload.songs : [];
}

async function saveSongs(songs) {
  const response = await fetch(API_URL, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ songs }),
  });

  if (!response.ok) {
    throw new Error(`Failed to save songs (${response.status}).`);
  }

  const payload = await response.json();
  return Array.isArray(payload.songs) ? payload.songs : songs;
}

async function commitSongs(nextSongs) {
  state.isSaving = true;
  render();

  try {
    const savedSongs = await saveSongs(nextSongs);
    state.songs = savedSongs;
    persistLocalSongs(savedSongs);
  } finally {
    state.isSaving = false;
  }
}

function loadLocalSongs() {
  const saved = localStorage.getItem(STORAGE_KEY);

  if (!saved) {
    return [];
  }

  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistLocalSongs(songs) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(songs));
}

function songsMatch(firstSongs, secondSongs) {
  return JSON.stringify(firstSongs) === JSON.stringify(secondSongs);
}

function render() {
  addSongButton.disabled = state.isLoading || state.isSaving;
  cancelAddSongButton.disabled = state.isSaving;
  renderModes();
  renderSongList();
  renderSongDetail();
}

function renderModes() {
  modeGrid.innerHTML = "";

  if (state.isLoading) {
    modeGrid.innerHTML = `
      <div class="empty-state">
        <h3>Loading songs...</h3>
        <p>Pulling your saved repertoire from the Node server.</p>
      </div>
    `;
    return;
  }

  for (const mode of modes) {
    const songsForMode = getSongsForMode(mode.id);
    const fragment = modeTemplate.content.cloneNode(true);
    const button = fragment.querySelector(".mode-card");
    button.classList.toggle("is-active", state.activeMode === mode.id);
    button.disabled = state.isSaving;
    fragment.querySelector(".mode-icon").textContent = mode.icon;
    fragment.querySelector(".mode-name").textContent = mode.name;
    fragment.querySelector(".mode-description").textContent = mode.description;
    fragment.querySelector(".mode-count").textContent = `${songsForMode.length} song${songsForMode.length === 1 ? "" : "s"}`;

    button.addEventListener("click", () => {
      if (state.isSaving) {
        return;
      }

      state.activeMode = mode.id;
      const firstSong = getSongsForMode(mode.id)[0];
      state.selectedSongId = firstSong ? firstSong.id : null;
      render();
    });

    modeGrid.appendChild(fragment);
  }
}

function renderSongList() {
  songList.innerHTML = "";

  if (state.isLoading) {
    listTitle.textContent = "Loading songs";
    songList.innerHTML = `
      <div class="empty-state">
        <h3>Loading your repertoire</h3>
        <p>The app is syncing with the Node server.</p>
      </div>
    `;
    return;
  }

  if (!state.activeMode) {
    listTitle.textContent = "Choose a practice mode";
    songList.innerHTML = `
      <div class="empty-state">
        <h3>Pick a direction for this session</h3>
        <p>Start by choosing whether you want to learn, continue, or review.</p>
      </div>
    `;
    return;
  }

  const mode = modes.find((item) => item.id === state.activeMode);
  const songs = getSongsForMode(state.activeMode);
  listTitle.textContent = mode.name;

  if (songs.length === 0) {
    state.selectedSongId = null;
    songList.innerHTML = `
      <div class="empty-state">
        <h3>${mode.emptyTitle}</h3>
        <p>${mode.emptyCopy}</p>
      </div>
    `;
    return;
  }

  for (const song of songs) {
    const article = document.createElement("article");
    article.className = "song-card";
    if (song.id === state.selectedSongId) {
      article.classList.add("is-selected");
    }

    article.innerHTML = `
      <div class="song-card-top">
        <div>
          <h3 class="song-card-title">${escapeHtml(song.title)}</h3>
          <p class="song-subtitle">${escapeHtml(song.artist || "No artist or extra note yet")}</p>
        </div>
        <span class="status-pill status-${song.status}">${formatStatus(song.status)}</span>
      </div>
      <p class="detail-meta">${buildSongPreview(song)}</p>
    `;

    article.addEventListener("click", () => {
      if (state.isSaving) {
        return;
      }

      state.selectedSongId = song.id;
      renderSongList();
      renderSongDetail();
    });

    songList.appendChild(article);
  }

  if (!songs.some((song) => song.id === state.selectedSongId)) {
    state.selectedSongId = songs[0].id;
    renderSongList();
  }
}

function renderSongDetail() {
  if (state.isLoading) {
    detailPanel.innerHTML = `
      <div class="empty-detail">
        <p class="eyebrow">Song details</p>
        <h2>Loading...</h2>
        <p>Your saved song details will appear here once the server responds.</p>
      </div>
    `;
    return;
  }

  const song = state.songs.find((entry) => entry.id === state.selectedSongId);

  if (!song) {
    detailPanel.innerHTML = `
      <div class="empty-detail">
        <p class="eyebrow">Song details</p>
        <h2>Select a song</h2>
        <p>You’ll see its learning material, notes, and practice history here.</p>
      </div>
    `;
    return;
  }

  detailPanel.innerHTML = `
    <div class="detail-body">
      <div class="detail-top">
        <div>
          <p class="eyebrow">Song details</p>
          <h2 class="detail-title">${escapeHtml(song.title)}</h2>
          <p class="song-subtitle">${escapeHtml(song.artist || "No artist or extra note yet")}</p>
        </div>
        <span class="status-pill status-${song.status}">${formatStatus(song.status)}</span>
      </div>

      <div class="detail-meta">
        <span>Added ${formatDate(song.createdAt)}</span>
        <span>Last full playthrough: ${song.lastPlayedAt ? formatDate(song.lastPlayedAt) : "Not logged yet"}</span>
      </div>

      <div class="detail-block">
        <h3>Status</h3>
        <div class="status-actions">
          ${modes
            .map(
              (mode) => `
                <button
                  class="status-button ${song.status === mode.id ? "is-current" : ""}"
                  data-status="${mode.id}"
                  type="button"
                  ${state.isSaving ? "disabled" : ""}
                >
                  ${mode.name}
                </button>
              `,
            )
            .join("")}
        </div>
      </div>

      <div class="resource-block">
        <div class="resource-row">
          <h3>Learning resource</h3>
          ${
            song.resourceUrl
              ? `<a class="resource-link" href="${escapeAttribute(song.resourceUrl)}" target="_blank" rel="noreferrer">Open</a>`
              : ""
          }
        </div>
        ${
          song.resourceUrl
            ? `<p>${escapeHtml(song.resourceLabel || song.resourceUrl)}</p>`
            : `<p class="resource-empty">No tabs or tutorial linked yet.</p>`
        }
      </div>

      <div class="notes-block">
        <h3>Notes</h3>
        <p>${escapeHtml(song.notes || "No notes yet.")}</p>
      </div>

      <div class="detail-actions">
        <button class="inline-button" id="log-playthrough" type="button" ${state.isSaving ? "disabled" : ""}>
          Log full playthrough
        </button>
      </div>
    </div>
  `;

  detailPanel.querySelectorAll("[data-status]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (state.isSaving) {
        return;
      }

      try {
        await updateSong(song.id, {
          status: button.dataset.status,
        });
      } catch (error) {
        handlePersistenceError("Couldn't update the song status on the Node server.", error);
      }
    });
  });

  detailPanel.querySelector("#log-playthrough").addEventListener("click", async () => {
    if (state.isSaving) {
      return;
    }

    try {
      await updateSong(song.id, {
        status: "learned",
        lastPlayedAt: new Date().toISOString(),
      });
    } catch (error) {
      handlePersistenceError("Couldn't log the playthrough on the Node server.", error);
    }
  });
}

function getSongsForMode(modeId) {
  const filtered = state.songs.filter((song) => song.status === modeId);

  return filtered.sort((a, b) => {
    if (modeId === "learned") {
      const firstDate = a.lastPlayedAt || "";
      const secondDate = b.lastPlayedAt || "";
      return firstDate.localeCompare(secondDate);
    }

    return b.createdAt.localeCompare(a.createdAt);
  });
}

async function updateSong(songId, updates) {
  const nextSongs = state.songs.map((song) => {
    if (song.id !== songId) {
      return song;
    }

    const nextSong = { ...song, ...updates };
    if (nextSong.status !== "learned" && updates.status && !updates.lastPlayedAt) {
      nextSong.lastPlayedAt = song.lastPlayedAt;
    }
    return nextSong;
  });

  await commitSongs(nextSongs);

  if (updates.status) {
    state.activeMode = updates.status;
  }

  render();
}

function handlePersistenceError(message, error) {
  console.error(error);
  window.alert(message);
  render();
}

function formatStatus(status) {
  return status.replace("_", " ");
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function buildSongPreview(song) {
  if (song.status === "learned") {
    return song.lastPlayedAt
      ? `Last full playthrough ${formatDate(song.lastPlayedAt)}`
      : "Learned, but no full playthrough logged yet";
  }

  if (song.resourceLabel) {
    return `Resource: ${song.resourceLabel}`;
  }

  return song.notes || "Add a learning link or notes for this song.";
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}
