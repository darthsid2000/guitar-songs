const http = require("node:http");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT || 3000);
const rootDir = __dirname;
const dataDir = path.join(rootDir, "data");
const songsFile = path.join(dataDir, "songs.json");

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", `http://${request.headers.host || `${HOST}:${PORT}`}`);

    if (url.pathname === "/api/songs") {
      await handleSongsApi(request, response);
      return;
    }

    serveStaticFile(url.pathname, response);
  } catch (error) {
    console.error(error);
    sendText(response, 500, "Server error");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Guitar app running at http://${HOST}:${PORT}`);
});

async function handleSongsApi(request, response) {
  if (request.method === "GET") {
    const songs = await readSongs();
    sendJson(response, 200, { songs });
    return;
  }

  if (request.method === "PUT") {
    const body = await readJsonBody(request);

    if (!Array.isArray(body.songs) || !body.songs.every(isSongRecord)) {
      sendJson(response, 400, { error: "Expected a songs array." });
      return;
    }

    await writeSongs(body.songs);
    sendJson(response, 200, { songs: body.songs });
    return;
  }

  response.setHeader("Allow", "GET, PUT");
  sendText(response, 405, "Method not allowed");
}

function serveStaticFile(pathname, response) {
  const resolvedPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(rootDir, `.${path.normalize(resolvedPath)}`);
  const safeRoot = `${rootDir}${path.sep}`;

  // Prevent directory traversal outside the project root.
  if (filePath !== rootDir && !filePath.startsWith(safeRoot)) {
    sendText(response, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, file) => {
    if (error) {
      const status = error.code === "ENOENT" ? 404 : 500;
      sendText(response, status, status === 404 ? "Not found" : "Server error");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": mimeTypes[extension] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    response.end(file);
  });
}

async function ensureSongsFile() {
  await fsp.mkdir(dataDir, { recursive: true });

  try {
    await fsp.access(songsFile);
  } catch {
    await fsp.writeFile(songsFile, "[]\n", "utf8");
  }
}

async function readSongs() {
  await ensureSongsFile();

  try {
    const file = await fsp.readFile(songsFile, "utf8");
    const parsed = JSON.parse(file);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Failed to read songs from disk.", error);
    return [];
  }
}

async function writeSongs(songs) {
  await ensureSongsFile();
  await fsp.writeFile(songsFile, `${JSON.stringify(songs, null, 2)}\n`, "utf8");
}

async function readJsonBody(request) {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  const rawBody = Buffer.concat(chunks).toString("utf8");

  if (!rawBody) {
    return {};
  }

  try {
    return JSON.parse(rawBody);
  } catch {
    return {};
  }
}

function isSongRecord(song) {
  return (
    typeof song === "object" &&
    song !== null &&
    typeof song.id === "string" &&
    typeof song.title === "string" &&
    typeof song.artist === "string" &&
    typeof song.status === "string" &&
    typeof song.resourceLabel === "string" &&
    typeof song.resourceUrl === "string" &&
    typeof song.notes === "string" &&
    typeof song.createdAt === "string" &&
    typeof song.lastPlayedAt === "string"
  );
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function sendText(response, status, message) {
  response.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(message);
}
