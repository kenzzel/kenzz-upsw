const fs = require("fs");
const path = require("path");
const { store, checkAuth, connectAndPair, AUTH_DIR } = require("./_wa");

module.exports = async (req, res) => {
  if (!checkAuth(req, res)) return;

  // Jika container sempat cold-start tapi file creds masih ada di /tmp, coba sambung ulang otomatis
  if (!store.connected && !store.connecting && fs.existsSync(path.join(AUTH_DIR, "creds.json"))) {
    connectAndPair().catch((err) => {
      store.lastError = err.message;
    });
  }

  return res.status(200).json({
    connected: store.connected,
    connecting: store.connecting,
    state: store.state,
    pairingCode: store.pairingCode,
    lastConnectedAt: store.lastConnectedAt,
    lastError: store.lastError,
    history: store.history.slice(0, 20)
  });
};
