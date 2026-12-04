const fs = require("fs");
const path = require("path");
const Busboy = require("busboy");
const { store, checkAuth, connectAndPair, AUTH_DIR } = require("./_wa");

function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const busboy = Busboy({
      headers: req.headers,
      limits: { fileSize: 4 * 1024 * 1024 } // Maks 4MB sesuai limit payload Vercel
    });

    let caption = "";
    let fileBuffer = null;
    let fileMime = "";
    let fileName = "media";
    let fileTooLarge = false;

    busboy.on("field", (name, val) => {
      if (name === "caption") caption = String(val || "").slice(0, 700);
    });

    busboy.on("file", (_name, file, info) => {
      fileName = info.filename || "media";
      fileMime = info.mimeType || "";
      const chunks = [];
      file.on("data", (chunk) => chunks.push(chunk));
      file.on("limit", () => { fileTooLarge = true; });
      file.on("end", () => {
        fileBuffer = Buffer.concat(chunks);
      });
    });

    busboy.on("finish", () => {
      if (fileTooLarge) return reject(new Error("Ukuran file melebihi batas 4 MB di Vercel."));
      resolve({ caption, fileBuffer, fileMime, fileName });
    });

    busboy.on("error", reject);
    req.pipe(busboy);
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!checkAuth(req, res)) return;

  try {
    const { caption, fileBuffer, fileMime, fileName } = await parseMultipart(req);

    // Dukung status teks mandiri jika tidak ada file, atau media jika ada file
    if (!fileBuffer && !caption.trim()) {
      return res.status(400).json({ error: "Pilih foto/video atau isi caption teks terlebih dahulu." });
    }

    if (!store.connected || !store.sock) {
      if (fs.existsSync(path.join(AUTH_DIR, "creds.json"))) {
        await connectAndPair();
        await new Promise((r) => setTimeout(r, 3000));
      }
    }

    if (!store.connected || !store.sock) {
      return res.status(400).json({
        error: "WhatsApp terputus (Vercel menghentikan fungsi saat idle). Silakan pairing ulang terlebih dahulu."
      });
    }

    let payload;
    let mediaType = "Teks";

    if (fileBuffer && fileBuffer.length > 0) {
      if (fileMime.startsWith("image/")) {
        payload = { image: fileBuffer, caption };
        mediaType = "Foto";
      } else if (fileMime.startsWith("video/")) {
        payload = { video: fileBuffer, caption, mimetype: fileMime };
        mediaType = "Video";
      } else {
        return res.status(400).json({ error: "Format file harus gambar atau video." });
      }
    } else {
      payload = { text: caption };
    }

    await store.sock.sendMessage("status@broadcast", payload);

    store.history.unshift({
      id: Date.now(),
      type: mediaType,
      filename: fileBuffer ? fileName : "Status Teks",
      caption,
      sentAt: new Date().toISOString()
    });
    store.history = store.history.slice(0, 30);

    return res.status(200).json({ ok: true, message: "Status berhasil dikirim ke WhatsApp!" });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Gagal mengirim status." });
  }
};
