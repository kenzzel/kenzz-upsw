const { checkAuth, logoutWA } = require("./_wa");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!checkAuth(req, res)) return;
  await logoutWA();
  return res.status(200).json({ ok: true });
};
