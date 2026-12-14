/* SIRAJ AI client
   Isi URL dan anon key Supabase di bawah. Jangan pernah menaruh service_role key di browser.
*/
const SUPABASE_URL = "https://erqzbmurwjqaqdqvocpu.supabase.co/rest/v1/";
const SUPABASE_ANON_KEY = "sb_publishable_2FaHWFGd3C6ACuKLP8cdTg_WbcWDQSN";
const AI_ENDPOINT = "/api/chat"; // Cloudflare Worker/Pages Function yang memanggil model AI di server.

const $ = (id) => document.getElementById(id);
const configReady = !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
const supabase = configReady && window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

let currentUser = null;
let currentChatId = null;
let busy = false;

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2800);
}
function showModal(id) { $(id).classList.remove("hidden"); }
function hideModal(id) { $(id).classList.add("hidden"); }
function setBusy(value) {
  busy = value; $("sendBtn").disabled = value;
  $("sendBtn").textContent = value ? "…" : "➤";
}
function safeText(text) { return String(text ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }

function addMessage(role, content) {
  $("welcome").classList.add("hidden");
  $("conversation").classList.remove("hidden");
  const row = document.createElement("div");
  row.className = `message ${role}`;
  const avatar = document.createElement("div"); avatar.className = "avatar";
  avatar.textContent = role === "user" ? "A" : "س";
  const bubble = document.createElement("div"); bubble.className = "bubble";
  bubble.textContent = content;
  row.append(avatar, bubble); $("conversation").append(row);
  window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  return bubble;
}
function resetConversation() {
  currentChatId = null; $("conversation").replaceChildren();
  $("conversation").classList.add("hidden"); $("welcome").classList.remove("hidden");
  document.querySelectorAll(".chat-item").forEach(x => x.classList.remove("active"));
}
async function refreshAccount() {
  $("accountLabel").textContent = currentUser ? currentUser.email : "Belum masuk";
  $("authOpenBtn").textContent = currentUser ? "Keluar" : "Masuk";
  $("chatList").innerHTML = "";
  if (!currentUser) { $("chatList").innerHTML = '<p class="muted">Masuk untuk menyimpan riwayat.</p>'; return; }
  const { data, error } = await supabase.from("chats").select("id,title,updated_at").order("updated_at", { ascending:false }).limit(30);
  if (error) { console.error(error); $("chatList").innerHTML = '<p class="muted">Riwayat belum tersedia.</p>'; return; }
  if (!data.length) { $("chatList").innerHTML = '<p class="muted">Belum ada percakapan.</p>'; return; }
  data.forEach(chat => {
    const btn = document.createElement("button"); btn.className = "chat-item";
    btn.textContent = chat.title || "Percakapan baru";
    btn.addEventListener("click", () => openChat(chat.id, btn));
    $("chatList").append(btn);
  });
}
async function createChat(firstMessage) {
  const title = firstMessage.trim().slice(0, 48) || "Percakapan baru";
  const { data, error } = await supabase.from("chats").insert({ user_id: currentUser.id, title }).select("id").single();
  if (error) throw error;
  currentChatId = data.id; await refreshAccount(); return data.id;
}
async function openChat(chatId, button) {
  if (!currentUser) return;
  currentChatId = chatId;
  document.querySelectorAll(".chat-item").forEach(x => x.classList.remove("active"));
  if (button) button.classList.add("active");
  $("conversation").replaceChildren(); $("welcome").classList.add("hidden"); $("conversation").classList.remove("hidden");
  const { data, error } = await supabase.from("messages").select("role,content,created_at").eq("chat_id", chatId).order("created_at");
  if (error) { toast("Gagal memuat percakapan."); console.error(error); return; }
  data.forEach(m => addMessage(m.role, m.content));
}
async function saveMessage(chatId, role, content) {
  const { error } = await supabase.from("messages").insert({ chat_id: chatId, user_id: currentUser.id, role, content });
  if (error) throw error;
  await supabase.from("chats").update({ updated_at: new Date().toISOString() }).eq("id", chatId);
}
async function sendMessage(text) {
  const prompt = text.trim();
  if (!prompt || busy) return;
  if (!supabase || !currentUser) {
    showModal("authModal"); $("authMessage").textContent = "Silakan masuk atau daftar untuk menggunakan dan menyimpan percakapan.";
    return;
  }
  setBusy(true);
  try {
    if (!currentChatId) await createChat(prompt);
    addMessage("user", prompt);
    $("messageInput").value = "";
    await saveMessage(currentChatId, "user", prompt);
    const placeholder = addMessage("assistant", "SIRAJ AI sedang menyusun jawaban…");
    const { data: sessionData } = await supabase.auth.getSession();
    const response = await fetch(AI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${sessionData.session.access_token}`
      },
      body: JSON.stringify({ chat_id: currentChatId, message: prompt })
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Layanan AI gagal (${response.status}). ${detail.slice(0,180)}`);
    }
    const result = await response.json();
    const answer = result.answer || result.reply || "Maaf, jawaban belum tersedia.";
    placeholder.textContent = answer;
    await saveMessage(currentChatId, "assistant", answer);
    await refreshAccount();
  } catch (err) {
    console.error(err);
    addMessage("assistant", `Maaf, terjadi kendala: ${err.message}`);
    toast("Pesan belum berhasil diproses.");
  } finally { setBusy(false); }
}

async function authAction(mode) {
  if (!supabase) { $("authMessage").textContent = "Konfigurasi Supabase belum diisi di app.js."; return; }
  const email = $("emailInput").value.trim(), password = $("passwordInput").value;
  $("authMessage").textContent = "Memproses…";
  const result = mode === "signup"
    ? await supabase.auth.signUp({ email, password })
    : await supabase.auth.signInWithPassword({ email, password });
  if (result.error) { $("authMessage").textContent = result.error.message; return; }
  if (mode === "signup" && !result.data.session) {
    $("authMessage").textContent = "Pendaftaran berhasil. Periksa email untuk konfirmasi, lalu masuk."; return;
  }
  currentUser = result.data.user;
  hideModal("authModal"); $("authMessage").textContent = "";
  await refreshAccount(); toast(mode === "signup" ? "Akun berhasil dibuat." : "Berhasil masuk.");
}
async function init() {
  if (!configReady) {
    toast("Isi konfigurasi Supabase pada app.js terlebih dahulu.");
  } else {
    const { data } = await supabase.auth.getSession();
    currentUser = data.session?.user || null;
    supabase.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null; refreshAccount();
      if (!currentUser) resetConversation();
    });
    await refreshAccount();
  }
  $("chatForm").addEventListener("submit", e => { e.preventDefault(); sendMessage($("messageInput").value); });
  $("messageInput").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("chatForm").requestSubmit(); }
  });
  $("newChatBtn").addEventListener("click", resetConversation);
  $("authOpenBtn").addEventListener("click", async () => {
    if (currentUser) { await supabase.auth.signOut(); currentUser = null; resetConversation(); await refreshAccount(); toast("Anda telah keluar."); }
    else showModal("authModal");
  });
  $("loginBtn").addEventListener("click", e => { e.preventDefault(); authAction("login"); });
  $("signupBtn").addEventListener("click", () => authAction("signup"));
  $("authForm").addEventListener("submit", e => { e.preventDefault(); authAction("login"); });
  document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => hideModal(b.dataset.close)));
  document.querySelectorAll(".suggestion").forEach(b => b.addEventListener("click", () => sendMessage(b.dataset.prompt)));
  $("donationBtn").addEventListener("click", () => {
    $("infoEyebrow").textContent = "DUKUNG SIRAJ AI"; $("infoTitle").textContent = "Donasi";
    $("infoBody").textContent = "Dukungan Anda bersifat sukarela untuk pengembangan konten pendidikan Islam, operasional platform, dan program sosial. Donasi tidak membuka akses jawaban agama dan tidak memengaruhi isi panduan. Tambahkan tautan/payment gateway resmi setelah diverifikasi oleh pengelola.";
    showModal("infoModal");
  });
  $("aboutBtn").addEventListener("click", () => {
    $("infoEyebrow").textContent = "TENTANG KAMI"; $("infoTitle").textContent = "SIRAJ AI";
    $("infoBody").textContent = "SIRAJ AI adalah asisten digital untuk membantu belajar dan memahami pengetahuan Islam. Jawaban perlu disertai sumber yang dapat diperiksa. Untuk persoalan hukum agama yang khusus, konsultasikan kepada ustadz atau ulama yang kompeten.";
    showModal("infoModal");
  });
  $("menuBtn").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("open"));
}
document.addEventListener("DOMContentLoaded", init);
