const fs = require("fs");
const os = require("os");
const path = require("path");

const AUTH_DIR = path.join(os.tmpdir(), "wa_auth_v2");

if (!globalThis.__waStore) {
  globalThis.__waStore = {
    sock: null,
    connecting: false,
    connected: false,
    state: "disconnected",
    pairingCode: "",
    lastConnectedAt: null,
    lastError: "",
    history: []
  };
}

const store = globalThis.__waStore;

const silentLogger = {
  level: "silent",
  trace: () => {},
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: console.error,
  fatal: console.error,
  child: () => silentLogger
};

function ensureAuthDir() {
  if (!fs.existsSync(AUTH_DIR)) {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
  }
}

async function getBaileys() {
  const mod = await import("@whiskeysockets/baileys");
  return {
    makeWASocket: mod.default?.default || mod.default || mod.makeWASocket,
    useMultiFileAuthState: mod.useMultiFileAuthState || mod.default?.useMultiFileAuthState,
    DisconnectReason: mod.DisconnectReason || mod.default?.DisconnectReason,
    fetchLatestBaileysVersion: mod.fetchLatestBaileysVersion || mod.default?.fetchLatestBaileysVersion,
    Browsers: mod.Browsers || mod.default?.Browsers
  };
}

function checkAuth(req, res) {
  const expected = process.env.DASHBOARD_PASSWORD || "";
  if (!expected) {
    res.status(400).json({ error: "DASHBOARD_PASSWORD belum diatur di Environment Variables Vercel." });
    return false;
  }
  const supplied = req.headers["x-dashboard-password"] || "";
  if (supplied !== expected) {
    res.status(401).json({ error: "Password dashboard salah." });
    return false;
  }
  return true;
}

async function connectAndPair(phoneDigits = "") {
  if (store.connected && store.sock) return store;
  if (store.sock) {
    try { store.sock.end(undefined); } catch {}
    store.sock = null;
  }

  // Bersihkan sesi lama yang gagal agar pairing baru bersih
  if (phoneDigits) {
    try { fs.rmSync(AUTH_DIR, { recursive: true, force: true }); } catch {}
  }
  ensureAuthDir();

  store.connecting = true;
  store.state = "connecting";
  store.lastError = "";
  store.pairingCode = "";

  const {
    makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    Browsers
  } = await getBaileys();

  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  let version;
  try {
    const latest = await fetchLatestBaileysVersion();
    version = latest.version;
  } catch {}

  let socketStarted = false;

  const sock = makeWASocket({
    version,
    auth: state,
    logger: silentLogger,
    printQRInTerminal: false,
    browser: Browsers ? Browsers.macOS("Chrome") : ["Mac OS", "Chrome", "121.0.0"],
    markOnlineOnConnect: false,
    syncFullHistory: false,
    connectTimeoutMs: 25000
  });

  store.sock = sock;
  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === "connecting") {
      socketStarted = true;
      store.state = "connecting";
    }
    if (connection === "open") {
      store.connected = true;
      store.connecting = false;
      store.state = "connected";
      store.pairingCode = "";
      store.lastConnectedAt = new Date().toISOString();
      store.lastError = "";
    }
    if (connection === "close") {
      store.connected = false;
      store.connecting = false;
      store.state = "disconnected";
      const err = lastDisconnect?.error;
      const code = err?.output?.statusCode || err?.statusCode || null;
      store.lastError = `${err?.message || "Koneksi terputus"}${code ? ` (${code})` : ""}`;
      store.sock = null;
      if (code === DisconnectReason?.loggedOut) {
        store.state = "logged_out";
      }
    }
  });

  if (!state.creds.registered && phoneDigits) {
    await new Promise((resolve, reject) => {
      const start = Date.now();
      const timer = setInterval(() => {
        if (socketStarted) {
          clearInterval(timer);
          resolve();
        } else if (Date.now() - start > 12000) {
          clearInterval(timer);
          reject(new Error("Timeout menunggu koneksi ke server WhatsApp."));
        }
      }, 100);
    });

    await new Promise((r) => setTimeout(r, 1500));
    const rawCode = await sock.requestPairingCode(phoneDigits);
    store.pairingCode = String(rawCode).match(/.{1,4}/g)?.join("-") || String(rawCode);
  }

  return store;
}

async function logoutWA() {
  try {
    if (store.sock) {
      try { await store.sock.logout(); } catch { try { store.sock.end(undefined); } catch {} }
    }
  } catch {}
  store.sock = null;
  store.connected = false;
  store.connecting = false;
  store.state = "logged_out";
  store.pairingCode = "";
  try {
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    ensureAuthDir();
  } catch {}
}

module.exports = {
  store,
  checkAuth,
  connectAndPair,
  logoutWA,
  AUTH_DIR
};
