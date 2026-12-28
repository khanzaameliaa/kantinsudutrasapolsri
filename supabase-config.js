const QR_CONFIG = window.KSR_QR_CONFIG || {};
window.KSR_SUPABASE_CONFIG = {
  url: QR_CONFIG.supabaseUrl || '',
  anonKey: QR_CONFIG.publishableKey || ''
};
