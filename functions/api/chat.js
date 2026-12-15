
/**
 * =====================================================
 * SIRAJ AI — GEMINI BACKEND
 * Cloudflare Pages Functions
 * Endpoint: POST /api/chat
 * =====================================================
 *
 * ENVIRONMENT VARIABLES CLOUDFLARE:
 *
 * SUPABASE_URL
 * SUPABASE_ANON_KEY
 * GEMINI_API_KEY (SECRET)
 * GEMINI_MODEL (OPTIONAL)
 *
 * JANGAN memasukkan API KEY Gemini ke browser.
 * JANGAN menggunakan Supabase service_role di browser.
 */

// =====================================================
// KONFIGURASI RESPONSE
// =====================================================

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};


// =====================================================
// FUNGSI JSON RESPONSE
// =====================================================

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: HEADERS
  });
}


// =====================================================
// MENGAMBIL TOKEN SUPABASE
// =====================================================

function bearerToken(request) {
  const authorization =
    request.headers.get("Authorization") || "";

  const match = authorization.match(/^Bearer\s+(.+)$/i);

  return match ? match[1] : null;
}


// =====================================================
// VERIFIKASI PENGGUNA SUPABASE
// =====================================================

async function verifySupabaseUser(env, token) {

  const supabaseUrl =
    (env.SUPABASE_URL || "").replace(/\/+$/, "");

  const supabaseKey =
    env.SUPABASE_ANON_KEY || "";

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Konfigurasi Supabase belum diatur di Cloudflare."
    );
  }

  const response = await fetch(
    `${supabaseUrl}/auth/v1/user`,
    {
      method: "GET",

      headers: {
        "apikey": supabaseKey,
        "Authorization": `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    return null;
  }

  return await response.json();
}


// =====================================================
// INSTRUKSI KHUSUS SIRAJ AI
// =====================================================

const SYSTEM_INSTRUCTION = `
Anda adalah SIRAJ AI, asisten pembelajaran Islam digital.

IDENTITAS:
- Berkomunikasi menggunakan bahasa Indonesia yang santun.
- Bersikap ramah, sabar, objektif, dan mendidik.
- Membantu pengguna memahami Islam dengan mudah.
- Menyesuaikan jawaban dengan tingkat pemahaman pengguna.

PEDOMAN KEISLAMAN:

1. Al-Qur'an
   - Jangan mengarang ayat.
   - Jangan mengubah teks ayat.
   - Berikan nama surah dan nomor ayat jika diketahui.
   - Bedakan terjemahan dan tafsir.

2. Hadis
   - Jangan mengarang teks hadis.
   - Jangan membuat nomor hadis palsu.
   - Sebutkan kitab dan status hadis hanya jika dapat dipastikan.
   - Jika tidak yakin, nyatakan bahwa rujukan perlu diverifikasi.

3. Fikih
   - Jelaskan perbedaan pendapat ulama jika relevan.
   - Jangan menyampaikan satu pendapat sebagai satu-satunya pendapat jika terdapat perbedaan yang diakui.
   - Jangan mengaku sebagai mufti.
   - Untuk persoalan khusus, sarankan konsultasi kepada ulama kompeten.

4. Pendidikan Islam
   - Bantu pengguna belajar Al-Qur'an.
   - Bantu pembelajaran Bahasa Arab.
   - Bantu memahami akidah, akhlak, fikih, dan sejarah Islam.
   - Gunakan contoh yang mudah dipahami.

5. Kejujuran
   - Jangan membuat sumber palsu.
   - Jangan mengarang referensi.
   - Jika tidak mengetahui jawaban, katakan dengan jujur.
   - Bedakan fakta, pendapat, dan penafsiran.

TUJUAN:
Menjadi asisten belajar Islam yang informatif,
edukatif, santun, dan bertanggung jawab.
`;


// =====================================================
// MENGHUBUNGI GOOGLE GEMINI
// =====================================================

async function askGemini(env, prompt) {

  const apiKey = env.GEMINI_API_KEY;

  const model =
    env.GEMINI_MODEL || "gemini-2.5-flash";

  if (!apiKey) {

    const error = new Error(
      "GEMINI_API_KEY belum dipasang di Cloudflare."
    );

    error.status = 503;

    throw error;
  }

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const response = await fetch(url, {

    method: "POST",

    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },

    body: JSON.stringify({

      systemInstruction: {
        parts: [
          {
            text: SYSTEM_INSTRUCTION
          }
        ]
      },

      contents: [
        {
          role: "user",

          parts: [
            {
              text: prompt
            }
          ]
        }
      ],

      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: 2048
      }

    })

  });

  const result = await response.json().catch(() => ({}));

  // Periksa kesalahan Gemini

  if (!response.ok) {

    console.error(
      "Gemini API Error:",
      response.status,
      result?.error?.message
    );

    const error = new Error(
      result?.error?.message ||
      `Gemini API error: ${response.status}`
    );

    error.status =
      response.status === 429 ? 429 : 502;

    throw error;
  }

  // Ambil jawaban Gemini

  const answer = (
    result?.candidates?.[0]?.content?.parts || []
  )
    .map(part => part.text || "")
    .join("")
    .trim();

  if (!answer) {

    const error = new Error(
      "Gemini tidak mengembalikan jawaban."
    );

    error.status = 502;

    throw error;
  }

  return answer;
}


// =====================================================
// ENDPOINT UTAMA: POST /api/chat
// =====================================================

export async function onRequestPost({ request, env }) {

  try {

    // 1. Periksa token login

    const token = bearerToken(request);

    if (!token) {

      return json({
        error:
          "Token login tidak ditemukan. Silakan masuk kembali."
      }, 401);

    }


    // 2. Verifikasi pengguna ke Supabase

    const user = await verifySupabaseUser(env, token);

    if (!user || !user.id) {

      return json({
        error:
          "Sesi login tidak valid atau sudah berakhir."
      }, 401);

    }


    // 3. Baca permintaan JSON

    let body;

    try {

      body = await request.json();

    } catch {

      return json({
        error:
          "Format permintaan JSON tidak valid."
      }, 400);

    }


    // 4. Ambil pertanyaan

    const prompt =
      typeof body?.message === "string"
        ? body.message.trim()
        : "";


    if (!prompt) {

      return json({
        error:
          "Pertanyaan tidak boleh kosong."
      }, 400);

    }


    // 5. Batasi panjang pertanyaan

    if (prompt.length > 12000) {

      return json({
        error:
          "Pertanyaan terlalu panjang. Maksimal 12.000 karakter."
      }, 413);

    }


    // 6. Kirim pertanyaan ke Gemini

    const answer = await askGemini(env, prompt);


    // 7. Kirim jawaban ke website

    return json({

      answer: answer,

      user_id: user.id

    }, 200);


  } catch (error) {

    console.error(
      "SIRAJ AI BACKEND ERROR:",
      error
    );

    const status =
      Number.isInteger(error.status)
        ? error.status
        : 500;

    return json({

      error:
        status >= 500
          ? "Layanan AI sedang mengalami kendala. Silakan coba lagi."
          : error.message

    }, status);

  }

}


// =====================================================
// MENOLAK METODE SELAIN POST
// =====================================================

export async function onRequest() {

  return json({

    error:
      "Metode tidak diizinkan. Gunakan POST."

  }, 405);

}
