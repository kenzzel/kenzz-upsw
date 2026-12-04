const { checkAuth } = require("./_wa");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const expected = process.env.DASHBOARD_PASSWORD || "";
  if (!expected) {
    return res.status(400).json({ error: "DASHBOARD_PASSWORD belum diatur di Environment Variables Vercel." });
  }
  const password = req.body?.password || "";
  if (password !== expected) {
    return res.status(401).json({ error: "Password salah." });
  }
  return res.status(200).json({ ok: true });
};
