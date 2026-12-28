const paymentId = new URLSearchParams(window.location.search).get('id');
const resultBox = document.querySelector('#qr-demo-result');
const title = document.querySelector('#qr-demo-title');
const message = document.querySelector('#qr-demo-message');
const successIcon = document.querySelector('#qr-demo-success-icon');
const paidLabel = document.querySelector('#qr-demo-paid-label');
const thanks = document.querySelector('#qr-demo-thanks');
const retryButton = document.querySelector('#qr-demo-retry');

function showResult(titleText, messageText, variant, canRetry = false) {
  resultBox.className = `alert alert-${variant} mb-3`;
  title.textContent = titleText;
  message.textContent = messageText;
  message.hidden = false;
  successIcon.hidden = true;
  paidLabel.hidden = true;
  thanks.hidden = true;
  retryButton.hidden = !canRetry;
}

function showPaidResult() {
  resultBox.className = 'alert alert-success mb-3 text-center';
  title.textContent = 'Pembayaran Berhasil';
  message.hidden = true;
  successIcon.hidden = false;
  paidLabel.hidden = false;
  thanks.hidden = false;
  retryButton.hidden = true;
}

async function scanPayment() {
  retryButton.hidden = true;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(paymentId || '')) {
    showResult('QR tidak valid', 'ID pembayaran tidak dikenali.', 'danger');
    return;
  }
  if (!window.KSR_QR || !window.KSR_QR.client) {
    showResult('Pembayaran belum tersedia', window.KSR_QR ? window.KSR_QR.error : 'Konfigurasi Supabase tidak tersedia.', 'warning');
    return;
  }

  showResult('Memeriksa pembayaran...', 'Menghubungi layanan pembayaran demo.', 'info');
  try {
    const { data, error } = await window.KSR_QR.client.rpc('scan_qr_demo_payment', {
      p_payment_id: paymentId
    });
    if (error) throw error;

    const payment = Array.isArray(data) ? data[0] : data;
    if (!payment) {
      showResult('QR tidak ditemukan', 'ID pembayaran ini tidak ditemukan.', 'danger');
      return;
    }

    if (payment.payment_status == 'paid') {
      showPaidResult();
    } else if (payment.payment_status == 'expired') {
      showResult('QR kedaluwarsa', 'Waktu pembayaran sudah habis. Minta pemesan membuat pesanan baru.', 'warning');
    } else if (payment.payment_status == 'pending') {
      showResult('Belum lunas', 'Status masih menunggu pembayaran. Coba pindai QR kembali.', 'warning', true);
    } else {
      showResult('QR tidak ditemukan', 'ID pembayaran ini tidak ditemukan.', 'danger');
    }
  } catch (e) {
    console.error('Gagal memperbarui status pembayaran QR demo.', e);
    showResult('Gagal menghubungi Supabase', 'Periksa koneksi internet, lalu coba lagi.', 'danger', true);
  }
}

retryButton.addEventListener('click', scanPayment);
scanPayment();
