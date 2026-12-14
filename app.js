
/* SIRAJ AI CLIENT
   Gunakan Supabase Publishable Key.
   Jangan pernah memasukkan service_role atau secret key di browser.
*/

const SUPABASE_URL = "https://erqzbmurwjqaqdqvocpu.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_2FaHWFGd3C6ACuKLP8cdTg_WbcWDQSN";

const AI_ENDPOINT = "/api/chat";

// Helper mengambil elemen HTML
const $ = (id) => document.getElementById(id);

// Periksa konfigurasi
const configReady =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_ANON_KEY) &&
  !SUPABASE_URL.includes("YOUR_") &&
  !SUPABASE_ANON_KEY.includes("YOUR_");

// PENTING:
// Gunakan supabaseClient, bukan const supabase.
// window.supabase adalah library dari CDN.
const supabaseClient =
  configReady &&
  window.supabase &&
  typeof window.supabase.createClient === "function"
    ? window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
      )
    : null;

// Variabel aplikasi
let currentUser = null;
let currentChatId = null;
let busy = false;
let initialized = false;


// ========================================
// NOTIFIKASI
// ========================================

function toast(message) {
  const el = $("toast");
  if (!el) return;

  el.textContent = message;
  el.classList.add("show");

  window.setTimeout(() => {
    el.classList.remove("show");
  }, 2800);
}


// ========================================
// MODAL
// ========================================

function showModal(id) {
  const el = $(id);
  if (el) el.classList.remove("hidden");
}

function hideModal(id) {
  const el = $(id);
  if (el) el.classList.add("hidden");
}


// ========================================
// STATUS TOMBOL
// ========================================

function setBusy(value) {
  busy = value;

  const btn = $("sendBtn");

  if (btn) {
    btn.disabled = value;
    btn.textContent = value ? "…" : "➤";
  }
}


// ========================================
// MENAMPILKAN PESAN
// ========================================

function addMessage(role, content) {
  const welcome = $("welcome");
  const conversation = $("conversation");

  if (!welcome || !conversation) return null;

  welcome.classList.add("hidden");
  conversation.classList.remove("hidden");

  const row = document.createElement("div");
  row.className = `message ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "A" : "س";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = String(content ?? "");

  row.append(avatar, bubble);
  conversation.append(row);

  window.scrollTo({
    top: document.body.scrollHeight,
    behavior: "smooth"
  });

  return bubble;
}


// ========================================
// PERCAKAPAN BARU
// ========================================

function resetConversation() {
  currentChatId = null;

  const conversation = $("conversation");
  const welcome = $("welcome");

  if (conversation) {
    conversation.replaceChildren();
    conversation.classList.add("hidden");
  }

  if (welcome) {
    welcome.classList.remove("hidden");
  }

  document.querySelectorAll(".chat-item").forEach(item => {
    item.classList.remove("active");
  });
}


// ========================================
// INFORMASI AKUN
// ========================================

function setAccountDisplay() {
  const accountLabel = $("accountLabel");
  const authOpenBtn = $("authOpenBtn");

  if (accountLabel) {
    accountLabel.textContent = currentUser
      ? currentUser.email
      : "Belum masuk";
  }

  if (authOpenBtn) {
    authOpenBtn.textContent = currentUser
      ? "Keluar"
      : "Masuk";
  }
}


// ========================================
// MEMUAT RIWAYAT CHAT
// ========================================

async function refreshAccount() {
  setAccountDisplay();

  const chatList = $("chatList");
  if (!chatList) return;

  chatList.replaceChildren();

  if (!currentUser) {
    chatList.innerHTML =
      '<p class="muted">Masuk untuk menyimpan riwayat.</p>';
    return;
  }

  if (!supabaseClient) {
    chatList.innerHTML =
      '<p class="muted">Koneksi database belum tersedia.</p>';
    return;
  }

  const { data, error } = await supabaseClient
    .from("chats")
    .select("id,title,updated_at")
    .order("updated_at", { ascending: false })
    .limit(30);

  if (error) {
    console.error("Gagal mengambil riwayat:", error);

    chatList.innerHTML =
      '<p class="muted">Riwayat belum tersedia.</p>';

    return;
  }

  if (!data || data.length === 0) {
    chatList.innerHTML =
      '<p class="muted">Belum ada percakapan.</p>';

    return;
  }

  data.forEach(chat => {
    const button = document.createElement("button");

    button.className = "chat-item";
    button.textContent = chat.title || "Percakapan baru";

    button.addEventListener("click", () => {
      openChat(chat.id, button);
    });

    chatList.append(button);
  });
}


// ========================================
// MEMBUAT CHAT BARU DI DATABASE
// ========================================

async function createChat(firstMessage) {
  if (!supabaseClient || !currentUser) {
    throw new Error("Anda harus masuk terlebih dahulu.");
  }

  const title =
    firstMessage.trim().slice(0, 48) ||
    "Percakapan baru";

  const { data, error } = await supabaseClient
    .from("chats")
    .insert({
      user_id: currentUser.id,
      title
    })
    .select("id")
    .single();

  if (error) throw error;

  currentChatId = data.id;

  await refreshAccount();

  return data.id;
}


// ========================================
// MEMBUKA RIWAYAT CHAT
// ========================================

async function openChat(chatId, button) {
  if (!currentUser || !supabaseClient) return;

  currentChatId = chatId;

  document.querySelectorAll(".chat-item").forEach(item => {
    item.classList.remove("active");
  });

  if (button) {
    button.classList.add("active");
  }

  const conversation = $("conversation");
  const welcome = $("welcome");

  if (conversation) {
    conversation.replaceChildren();
    conversation.classList.remove("hidden");
  }

  if (welcome) {
    welcome.classList.add("hidden");
  }

  const { data, error } = await supabaseClient
    .from("messages")
    .select("role,content,created_at")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Gagal memuat percakapan:", error);
    toast("Gagal memuat percakapan.");
    return;
  }

  (data || []).forEach(message => {
    addMessage(message.role, message.content);
  });
}


// ========================================
// MENYIMPAN PESAN
// ========================================

async function saveMessage(chatId, role, content) {
  if (!supabaseClient || !currentUser) {
    throw new Error("Koneksi atau sesi pengguna tidak tersedia.");
  }

  const { error } = await supabaseClient
    .from("messages")
    .insert({
      chat_id: chatId,
      user_id: currentUser.id,
      role,
      content
    });

  if (error) throw error;

  const { error: updateError } = await supabaseClient
    .from("chats")
    .update({
      updated_at: new Date().toISOString()
    })
    .eq("id", chatId);

  if (updateError) {
    console.warn(
      "Waktu percakapan tidak berhasil diperbarui:",
      updateError
    );
  }
}


// ========================================
// MENGIRIM PESAN KE AI
// ========================================

async function sendMessage(text) {
  const prompt = String(text ?? "").trim();

  if (!prompt || busy) return;

  if (!supabaseClient || !currentUser) {
    showModal("authModal");

    const authMessage = $("authMessage");

    if (authMessage) {
      authMessage.textContent =
        "Silakan masuk atau daftar untuk menggunakan dan menyimpan percakapan.";
    }

    return;
  }

  setBusy(true);

  try {
    if (!currentChatId) {
      await createChat(prompt);
    }

    addMessage("user", prompt);

    const messageInput = $("messageInput");

    if (messageInput) {
      messageInput.value = "";
    }

    await saveMessage(
      currentChatId,
      "user",
      prompt
    );

    const placeholder = addMessage(
      "assistant",
      "SIRAJ AI sedang menyusun jawaban…"
    );

    const {
      data: sessionData,
      error: sessionError
    } = await supabaseClient.auth.getSession();

    if (sessionError) throw sessionError;

    const accessToken =
      sessionData?.session?.access_token;

    if (!accessToken) {
      throw new Error(
        "Sesi login tidak ditemukan. Silakan masuk kembali."
      );
    }

    const response = await fetch(AI_ENDPOINT, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${accessToken}`
      },

      body: JSON.stringify({
        chat_id: currentChatId,
        message: prompt
      })
    });

    if (!response.ok) {
      const detail = await response.text();

      throw new Error(
        `Layanan AI gagal (${response.status}). ${detail.slice(0, 180)}`
      );
    }

    const result = await response.json();

    const answer =
      result.answer ||
      result.reply ||
      "Maaf, jawaban belum tersedia.";

    if (placeholder) {
      placeholder.textContent = answer;
    }

    await saveMessage(
      currentChatId,
      "assistant",
      answer
    );

    await refreshAccount();

  } catch (error) {
    console.error("Kesalahan mengirim pesan:", error);

    addMessage(
      "assistant",
      `Maaf, terjadi kendala: ${error.message}`
    );

    toast("Pesan belum berhasil diproses.");

  } finally {
    setBusy(false);
  }
}


// ========================================
// LOGIN DAN REGISTRASI
// ========================================

async function authAction(mode) {
  const authMessage = $("authMessage");

  if (!supabaseClient) {
    if (authMessage) {
      authMessage.textContent =
        "Koneksi Supabase belum tersedia. Periksa URL, Publishable Key, dan pemuatan library Supabase.";
    }

    return;
  }

  const emailInput = $("emailInput");
  const passwordInput = $("passwordInput");

  const email = emailInput?.value.trim() || "";
  const password = passwordInput?.value || "";

  if (!email || !password) {
    if (authMessage) {
      authMessage.textContent =
        "Email dan kata sandi wajib diisi.";
    }

    return;
  }

  if (authMessage) {
    authMessage.textContent = "Memproses…";
  }

  try {
    const result = mode === "signup"
      ? await supabaseClient.auth.signUp({
          email,
          password
        })
      : await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

    if (result.error) {
      if (authMessage) {
        authMessage.textContent = result.error.message;
      }

      return;
    }

    if (mode === "signup" && !result.data.session) {
      if (authMessage) {
        authMessage.textContent =
          "Pendaftaran berhasil. Periksa email untuk konfirmasi, lalu masuk.";
      }

      return;
    }

    currentUser =
      result.data.user ||
      result.data.session?.user ||
      null;

    hideModal("authModal");

    if (authMessage) {
      authMessage.textContent = "";
    }

    await refreshAccount();

    toast(
      mode === "signup"
        ? "Akun berhasil dibuat."
        : "Berhasil masuk."
    );

  } catch (error) {
    console.error("Kesalahan autentikasi:", error);

    if (authMessage) {
      authMessage.textContent =
        error.message || "Terjadi kesalahan saat autentikasi.";
    }
  }
}


// ========================================
// LOGOUT
// ========================================

async function handleLogout() {
  if (!supabaseClient) return;

  try {
    const { error } =
      await supabaseClient.auth.signOut();

    if (error) throw error;

    currentUser = null;

    resetConversation();

    await refreshAccount();

    toast("Anda telah keluar.");

  } catch (error) {
    console.error("Gagal logout:", error);
    toast("Gagal keluar. Silakan coba lagi.");
  }
}


// ========================================
// INISIALISASI APLIKASI
// ========================================

function init() {
  if (initialized) return;

  initialized = true;

  if (!configReady) {
    toast("Konfigurasi Supabase belum diisi pada app.js.");

  } else if (!supabaseClient) {
    toast("Library Supabase tidak termuat. Muat ulang halaman.");

  } else {

    // Memeriksa sesi login yang sudah ada
    supabaseClient.auth.getSession()

      .then(({ data, error }) => {
        if (error) throw error;

        currentUser = data.session?.user || null;

        return refreshAccount();
      })

      .catch(error => {
        console.error(
          "Gagal memeriksa sesi Supabase:",
          error
        );

        toast("Tidak dapat memeriksa sesi login.");
      });

    // Memantau perubahan status autentikasi
    supabaseClient.auth.onAuthStateChange(
      (_event, session) => {
        currentUser = session?.user || null;

        refreshAccount();

        if (!currentUser) {
          resetConversation();
        }
      }
    );
  }


  // FORM CHAT
  const chatForm = $("chatForm");

  if (chatForm) {
    chatForm.addEventListener("submit", event => {
      event.preventDefault();

      sendMessage(
        $("messageInput")?.value || ""
      );
    });
  }


  // ENTER UNTUK MENGIRIM PESAN
  const messageInput = $("messageInput");

  if (messageInput) {
    messageInput.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();

        chatForm?.requestSubmit();
      }
    });
  }


  // PERCAKAPAN BARU
  $("newChatBtn")?.addEventListener(
    "click",
    resetConversation
  );


  // TOMBOL MASUK DAN KELUAR
  $("authOpenBtn")?.addEventListener(
    "click",
    async () => {
      if (currentUser) {
        await handleLogout();
      } else {
        showModal("authModal");
      }
    }
  );


  // TOMBOL LOGIN
  $("loginBtn")?.addEventListener(
    "click",
    event => {
      event.preventDefault();
      authAction("login");
    }
  );


  // TOMBOL DAFTAR
  $("signupBtn")?.addEventListener(
    "click",
    () => authAction("signup")
  );


  // FORM AUTENTIKASI
  $("authForm")?.addEventListener(
    "submit",
    event => {
      event.preventDefault();
      authAction("login");
    }
  );


  // TOMBOL TUTUP MODAL
  document.querySelectorAll("[data-close]").forEach(
    button => {
      button.addEventListener("click", () => {
        hideModal(button.dataset.close);
      });
    }
  );


  // SARAN PERTANYAAN
  document.querySelectorAll(".suggestion").forEach(
    button => {
      button.addEventListener("click", () => {
        sendMessage(button.dataset.prompt);
      });
    }
  );


  // MENU DONASI
  $("donationBtn")?.addEventListener(
    "click",
    () => {
      $("infoEyebrow").textContent = "DUKUNG SIRAJ AI";
      $("infoTitle").textContent = "Donasi";

      $("infoBody").textContent =
        "Dukungan Anda bersifat sukarela untuk pengembangan konten pendidikan Islam, operasional platform, dan program sosial. Donasi tidak membuka akses jawaban agama dan tidak memengaruhi isi panduan. Tambahkan tautan/payment gateway resmi setelah diverifikasi oleh pengelola.";

      showModal("infoModal");
    }
  );


  // MENU TENTANG SIRAJ AI
  $("aboutBtn")?.addEventListener(
    "click",
    () => {
      $("infoEyebrow").textContent = "TENTANG KAMI";
      $("infoTitle").textContent = "SIRAJ AI";

      $("infoBody").textContent =
        "SIRAJ AI adalah asisten digital untuk membantu belajar dan memahami pengetahuan Islam. Jawaban perlu disertai sumber yang dapat diperiksa. Untuk persoalan hukum agama yang khusus, konsultasikan kepada ustadz atau ulama yang kompeten.";

      showModal("infoModal");
    }
  );


  // MENU MOBILE
  $("menuBtn")?.addEventListener(
    "click",
    () => {
      document.querySelector(".sidebar")
        ?.classList.toggle("open");
    }
  );


  // TAMPILAN AKUN
  setAccountDisplay();
}


// ========================================
// MENJALANKAN APLIKASI
// ========================================

if (document.readyState === "loading") {

  document.addEventListener(
    "DOMContentLoaded",
    init,
    { once: true }
  );

} else {

  init();

}
