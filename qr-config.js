window.KSR_QR_CONFIG = {
  supabaseUrl: 'https://libuzjcdnldetrvfweet.supabase.co',
  publishableKey: 'sb_publishable_NptYVthaVFBAykMVcdc5_w_cJVEuogU'
};

(function initializeQrSupabase() {
  const config = window.KSR_QR_CONFIG;
  let client = null;
  let error = '';

  if (!config.supabaseUrl || !config.publishableKey) {
    error = 'Pembayaran QR demo belum dikonfigurasi. Isi URL Supabase dan publishable key di qr-config.js.';
  } else if (!config.publishableKey.startsWith('sb_publishable_')) {
    error = 'Gunakan publishable key Supabase yang diawali sb_publishable_.';
  } else if (!window.supabase || !window.supabase.createClient) {
    error = 'Pustaka Supabase belum termuat. Periksa koneksi internet lalu muat ulang halaman.';
  } else {
    try {
      const url = new URL(config.supabaseUrl);
      if (url.protocol != 'https:') throw new Error('URL proyek Supabase harus menggunakan HTTPS.');
      client = window.supabase.createClient(url.href, config.publishableKey, {
        auth: {
          persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
          storageKey: 'ksr-qr-demo-auth'
        }
      });
    } catch (e) {
      error = e.message || 'Konfigurasi Supabase tidak valid.';
    }
  }

  window.KSR_QR = { client, error };
})();
