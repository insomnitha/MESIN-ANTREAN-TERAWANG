import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { URL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DATA_FILE = path.join(__dirname, "queue.json");

function loadEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith("#")) continue;
    const i = s.indexOf("=");
    if (i < 0) continue;
    const k = s.slice(0, i).trim();
    const v = s.slice(i + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}
loadEnv();

const CFG = {
  apiKey: process.env.TIKTOOL_API_KEY || "",
  creator: (process.env.TIKTOK_USERNAME || "").replace(/^@/, ""),
  port: PORT,
  fast: Number(process.env.FAST_TRACK_DIAMONDS || 10),
  superFast: Number(process.env.SUPER_FAST_DIAMONDS || 30),
  roseName: (process.env.ROSE_NAME || "Rose").toLowerCase()
};

let state = {
  connected: false,
  creator: CFG.creator,
  current: null,
  queue: [],
  served: 0,
  lastEvent: null
};

const clients = new Set();
const seenTransactions = new Map();

function saveState() {
  try {
    fs.writeFileSync(
      DATA_FILE,
      JSON.stringify({ queue: state.queue, served: state.served }, null, 2)
    );
  } catch (e) {
    console.error("Gagal menyimpan queue.json:", e.message);
  }
}

function loadState() {
  if (!fs.existsSync(DATA_FILE)) return;
  try {
    const d = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    state.queue = Array.isArray(d.queue) ? d.queue : [];
    state.served = Number(d.served || 0);
  } catch {}
}
loadState();

function publicState() {
  return {
    connected: state.connected,
    creator: state.creator,
    current: state.current,
    queue: state.queue,
    served: state.served,
    lastEvent: state.lastEvent
  };
}

function broadcast(type = "state", extra = {}) {
  const payload = `event: ${type}\ndata: ${JSON.stringify({ ...publicState(), ...extra })}\n\n`;
  for (const res of clients) {
    try { res.write(payload); } catch {}
  }
}

function escapeText(s) {
  return String(s ?? "");
}

function classifyGift(d) {
  const name = String(d.giftName || "").trim();
  const total = Number(d.diamondCount || 0) * Math.max(1, Number(d.repeatCount || 1));

  // Rose selalu reguler sesuai aturan pengguna.
  if (name.toLowerCase() === CFG.roseName) {
    return { lane: "REGULER", priority: 1, emoji: "🌹", reason: `${name}` };
  }
  if (total >= CFG.superFast) {
    return { lane: "SUPER FAST TRACK", priority: 3, emoji: "🚀", reason: `${total} coin/diamond` };
  }
  if (total >= CFG.fast) {
    return { lane: "FAST TRACK", priority: 2, emoji: "⚡", reason: `${total} coin/diamond` };
  }
  return { lane: "REGULER", priority: 1, emoji: "🎁", reason: `${total} coin/diamond` };
}

function addToQueue({ username, displayName, lane, priority, emoji, reason, source }) {
  const item = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    username: username ? `@${String(username).replace(/^@/, "")}` : "@unknown",
    displayName: displayName || username || "Unknown",
    lane,
    priority,
    emoji,
    reason,
    source,
    createdAt: new Date().toISOString()
  };

  // Higher priority goes first; same priority remains FIFO.
  const idx = state.queue.findIndex(x => x.priority < priority);
  if (idx === -1) state.queue.push(item);
  else state.queue.splice(idx, 0, item);

  state.lastEvent = {
    kind: "queue_add",
    item,
    at: new Date().toISOString()
  };

  saveState();
  broadcast("queue", { flash: item });
}

function handleGift(d) {
  const tx = d.transactionId;
  if (tx) {
    const key = `${tx}:${d.repeatCount || 1}`;
    if (seenTransactions.has(key)) return;
    seenTransactions.set(key, Date.now());
  }

  // Streaks: count only the terminal frame when available.
  if (d.repeatEnd === false) return;

  const username = d.user?.uniqueId || d.user?.nickname || "unknown";
  const displayName = d.user?.nickname || username;
  const rule = classifyGift(d);

  addToQueue({
    username,
    displayName,
    lane: rule.lane,
    priority: rule.priority,
    emoji: rule.emoji,
    reason: `${d.giftName || "Gift"} ×${d.repeatCount || 1} (${rule.reason})`,
    source: "gift"
  });
}

function handleSuperFanJoin(d) {
  const username = d.user?.uniqueId || d.user?.nickname || "unknown";
  const displayName = d.user?.nickname || username;
  addToQueue({
    username,
    displayName,
    lane: "JALUR ORDAL",
    priority: 4,
    emoji: "👑",
    reason: "Join Fan / Super Fan",
    source: "superFanJoin"
  });
}

async function getJwt(creator) {
  const url = `https://api.tik.tools/authentication/jwt?apiKey=${encodeURIComponent(CFG.apiKey)}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      allowed_creators: [creator],
      expire_after: 600,
      max_websockets: 1
    })
  });
  const j = await r.json();
  if (!r.ok || !j?.data?.token) throw new Error(`JWT gagal: ${JSON.stringify(j)}`);
  return j.data.token;
}

let liveSocket = null;
let reconnectTimer = null;

async function connectTikTok() {
  if (!CFG.apiKey || !CFG.creator) {
    console.log("Isi TIKTOOL_API_KEY dan TIKTOK_USERNAME di .env terlebih dahulu.");
    return;
  }

  if (liveSocket && (liveSocket.readyState === WebSocket.OPEN || liveSocket.readyState === WebSocket.CONNECTING)) {
    return;
  }

  try {
    const token = await getJwt(CFG.creator);
    const wsUrl =
      `wss://api.tik.tools?uniqueId=${encodeURIComponent(CFG.creator)}` +
      `&jwtKey=${encodeURIComponent(token)}`;

    liveSocket = new WebSocket(wsUrl);

    liveSocket.onopen = () => {
      state.connected = true;
      broadcast("status");
      console.log(`LIVE terhubung ke @${CFG.creator}`);
    };

    liveSocket.onmessage = ev => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.event === "gift") handleGift(msg.data || {});
        else if (msg.event === "superFanJoin") handleSuperFanJoin(msg.data || {});
        else if (msg.event === "control" && msg.data?.action === 3) {
          state.connected = false;
          broadcast("status");
        }
      } catch (e) {
        console.error("Event parse error:", e.message);
      }
    };

    liveSocket.onerror = () => {
      state.connected = false;
      broadcast("status");
    };

    liveSocket.onclose = () => {
      state.connected = false;
      broadcast("status");
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(connectTikTok, 5000);
    };
  } catch (e) {
    state.connected = false;
    broadcast("status", { error: e.message });
    console.error(e.message);
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectTikTok, 7000);
  }
}

// Cleanup dedupe cache.
setInterval(() => {
  const cutoff = Date.now() - 120000;
  for (const [k, t] of seenTransactions) if (t < cutoff) seenTransactions.delete(k);
}, 30000).unref();

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(body);
}

function serveFile(res, filePath, contentType) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": contentType });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "Access-Control-Allow-Origin": "*"
    });
    res.write(`event: state\ndata: ${JSON.stringify(publicState())}\n\n`);
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

  if (url.pathname === "/api/state") {
    return sendJson(res, 200, publicState());
  }

  if (url.pathname === "/api/next" && req.method === "POST") {
    state.current = state.queue.shift() || null;
    if (state.current) state.served += 1;
    saveState();
    broadcast("state");
    return sendJson(res, 200, publicState());
  }

  if (url.pathname === "/api/finish" && req.method === "POST") {
    state.current = null;
    broadcast("state");
    return sendJson(res, 200, publicState());
  }

  if (url.pathname === "/api/remove" && req.method === "POST") {
    let raw = "";
    req.on("data", c => raw += c);
    req.on("end", () => {
      try {
        const { id } = JSON.parse(raw || "{}");
        state.queue = state.queue.filter(x => x.id !== id);
        saveState();
        broadcast("state");
        sendJson(res, 200, publicState());
      } catch {
        sendJson(res, 400, { error: "JSON tidak valid" });
      }
    });
    return;
  }

  if (url.pathname === "/api/reset" && req.method === "POST") {
    state.queue = [];
    state.current = null;
    state.served = 0;
    saveState();
    broadcast("state");
    return sendJson(res, 200, publicState());
  }

  if (url.pathname === "/api/config") {
    return sendJson(res, 200, {
      creator: CFG.creator,
      fast: CFG.fast,
      superFast: CFG.superFast,
      roseName: CFG.roseName
    });
  }

  if (url.pathname === "/" || url.pathname === "/index.html") {
    return serveFile(res, path.join(__dirname, "public", "index.html"), "text/html; charset=utf-8");
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(CFG.port, "0.0.0.0", () => {
  console.log(`Dashboard: http://localhost:${CFG.port}`);
  console.log(`Creator: @${CFG.creator || "(belum diatur)"}`);
  connectTikTok();
});
