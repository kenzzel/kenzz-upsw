const $ = (id) => document.getElementById(id);
let password = localStorage.getItem("wsu_password") || "";
let poller = null;

async function api(url, options = {}) {
  const headers = { ...(options.headers || {}), "x-dashboard-password": password };
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Permintaan gagal.");
  return data;
}

function showApp() {
  $("loginView").hidden = true;
  $("appView").hidden = false;
  refreshState();
  clearInterval(poller);
  poller = setInterval(refreshState, 2500);
}

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  password = $("password").value;
  try {
    await api("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password })
    });
    localStorage.setItem("wsu_password", password);
    $("loginError").textContent = "";
    showApp();
  } catch (err) {
    $("loginError").textContent = err.message;
  }
});

async function refreshState() {
  try {
    const s = await api("/api/state");
    const pill = $("statePill");
    pill.className = "pill " + (s.connected ? "online" : "offline");
    pill.textContent = s.connected ? "● Terhubung" : "● " + (s.connecting ? "Menghubungkan" : "Terputus");
    $("connectedBox").hidden = !s.connected;
    $("pairBox").hidden = s.connected;
    $("connectedSince").textContent = s.lastConnectedAt
      ? "Terhubung sejak " + new Date(s.lastConnectedAt).toLocaleString("id-ID")
      : "Siap mengirim status";
    $("connectionError").textContent = s.lastError || "";
    if (s.pairingCode) {
      $("pairResult").hidden = false;
      $("pairCode").textContent = s.pairingCode;
    }
    renderHistory(s.history || []);
  } catch (err) {
    if (err.message.toLowerCase().includes("password")) {
      localStorage.removeItem("wsu_password");
      clearInterval(poller);
      $("appView").hidden = true;
      $("loginView").hidden = false;
      $("loginError").textContent = "Sesi berakhir. Silakan masuk kembali.";
    }
  }
}

$("pairForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.submitter;
  btn.disabled = true;
  btn.textContent = "Memproses...";
  $("connectionError").textContent = "";
  $("pairResult").hidden = true;
  try {
    const data = await api("/api/pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: $("phone").value })
    });
    if (data.pairingCode) {
      $("pairResult").hidden = false;
      $("pairCode").textContent = data.pairingCode;
    }
    refreshState();
  } catch (err) {
    $("connectionError").textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Buat pairing code <b>↗</b>';
  }
});

$("logoutBtn").addEventListener("click", async () => {
  if (!confirm("Putuskan WhatsApp dan hapus sesi pairing?")) return;
  try {
    await api("/api/logout", { method: "POST" });
    $("pairResult").hidden = true;
    refreshState();
  } catch (err) {
    $("connectionError").textContent = err.message;
  }
});

let selectedFile = null;
function updateSendBtn() {
  const hasText = $("caption").value.trim().length > 0;
  $("sendBtn").disabled = !selectedFile && !hasText;
}

$("media").addEventListener("change", () => {
  selectedFile = $("media").files[0] || null;
  updateSendBtn();
  if (!selectedFile) return;
  const url = URL.createObjectURL(selectedFile);
  $("dropContent").hidden = true;
  $("previewWrap").hidden = false;
  $("imagePreview").style.display = selectedFile.type.startsWith("image/") ? "block" : "none";
  $("videoPreview").style.display = selectedFile.type.startsWith("video/") ? "block" : "none";
  if (selectedFile.type.startsWith("image/")) $("imagePreview").src = url;
  else $("videoPreview").src = url;
  $("fileName").textContent = selectedFile.name;
});

$("caption").addEventListener("input", () => {
  $("charCount").textContent = `${$("caption").value.length} / 700`;
  updateSendBtn();
});

$("statusForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const hasText = $("caption").value.trim().length > 0;
  if (!selectedFile && !hasText) return;

  const btn = $("sendBtn");
  btn.disabled = true;
  btn.textContent = "Mengirim...";
  $("uploadMessage").textContent = "";
  $("uploadMessage").className = "message";

  const form = new FormData();
  if (selectedFile) form.append("media", selectedFile);
  form.append("caption", $("caption").value);

  try {
    const result = await api("/api/status", { method: "POST", body: form });
    $("uploadMessage").textContent = result.message;
    $("uploadMessage").classList.add("success");
    $("statusForm").reset();
    selectedFile = null;
    $("dropContent").hidden = false;
    $("previewWrap").hidden = true;
    $("imagePreview").src = "";
    $("videoPreview").src = "";
    $("imagePreview").style.display = "none";
    $("videoPreview").style.display = "none";
    $("charCount").textContent = "0 / 700";
    refreshState();
  } catch (err) {
    $("uploadMessage").textContent = err.message;
  } finally {
    btn.innerHTML = 'Kirim ke Status <b>↗</b>';
    updateSendBtn();
  }
});

function renderHistory(items) {
  const list = $("historyList");
  if (!items.length) {
    list.innerHTML = '<div class="empty">Belum ada status yang dikirim.</div>';
    return;
  }
  list.innerHTML = items.map(item => `
    <div class="history-item">
      <div class="history-icon">${item.type === "Video" ? "▶" : item.type === "Foto" ? "▧" : "✎"}</div>
      <div><b>${escapeHtml(item.filename)}</b><small>${new Date(item.sentAt).toLocaleString("id-ID")}${item.caption ? " · " + escapeHtml(item.caption) : ""}</small></div>
      <span class="history-status">TERKIRIM</span>
    </div>`).join("");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

if (password) {
  $("password").value = password;
  api("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password })
  }).then(showApp).catch(() => {
    localStorage.removeItem("wsu_password");
    password = "";
  });
}
