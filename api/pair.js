const { checkAuth, connectAndPair, store } = require("./_wa");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!checkAuth(req, res)) return;

  try {
    const digits = String(req.body?.phone || "").replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) {
      return res.status(400).json({ error: "Nomor tidak valid. Gunakan format internasional, contoh 628123456789." });
    }
    if (store.connected) {
      return res.status(409).json({ error: "WhatsApp sudah terhubung." });
    }

    await connectAndPair(digits);

    // Kirim pairing code segera, dan tahan proses sementara di latar belakang jika didukung
    res.status(200).json({
      ok: true,
      pairingCode: store.pairingCode,
      message: "Segera masukkan kode ini di WhatsApp dalam 15 detik."
    });
  } catch (err) {
    store.connecting = false;
    store.lastError = err.message || "Gagal membuat pairing code.";
    return res.status(500).json({ error: store.lastError });
  }
};
