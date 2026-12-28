// ===== Halaman pelanggan =====
let cart = JSON.parse(localStorage.getItem('ksr_cart') || '[]');
const validCart = cart.filter(c => c && item(c.tid, c.mid));
if (validCart.length !== cart.length) localStorage.setItem('ksr_cart', JSON.stringify(validCart));
cart = validCart;
let mine = JSON.parse(localStorage.getItem('ksr_mine') || '[]');
let V = { v: 'home' }, PM = 'qr', CK = { type: 'Dine In', name: '', phone: '' };
const sc = () => localStorage.setItem('ksr_cart', JSON.stringify(cart));
const total = () => cart.reduce((a, c) => a + item(c.tid, c.mid).price * c.qty, 0);
const hasUnavailableCartItems = () => cart.some(c => {
  const menu = item(c.tid, c.mid);
  return !menu || !menu.available;
});
function unavailableMenuInOrder(order) {
  for (const part of order.parts) {
    for (const orderItem of part.items) {
      const menu = item(part.tid, orderItem.mid);
      if (!menu || !menu.available) return orderItem.name;
    }
  }
  return '';
}

function nav(v, a) { V = { v, a }; render(); scrollTo(0, 0); }
function syncHomeOnly() {
  const visible = V.v == 'home';
  document.querySelectorAll('.home-only').forEach(section => { section.hidden = !visible; });
}
function syncCustomerNav() {
  $('#status-nav').hidden = false;
  $('#history-nav').hidden = false;
}
function sec(id) {
  nav('home');
  setTimeout(() => {
    const section = document.getElementById(id);
    if (!section) return;
    section.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    if (id == 'kontak' || id == 'tentang') popStep(section);
  }, 60);
}
function popStep(card) {
  card.classList.remove('step-pop');
  void card.offsetWidth;
  card.classList.add('step-pop');
  card.addEventListener('animationend', () => card.classList.remove('step-pop'), { once: true });
}

function grp(ed = true) {
  const g = {};
  cart.forEach((c, i) => (g[c.tid] = g[c.tid] || []).push([c, i]));
  return Object.keys(g).map(tid => `<div class="card p-3 mb-3"><b>${esc(tn(tid).name)}</b>${g[tid].map(([c, i]) => { const m = item(tid, c.mid);
    return `<div class="line cart-line ${ed ? 'cart-line-editable' : 'cart-line-readonly'}${m.available ? '' : ' menu-unavailable'}"><div class="cart-item-main">${ph(m, 'cart-thumb')}<div class="cart-item-details">${esc(m.name)}${m.available ? '' : ' <span class="badge bg-secondary">Habis</span>'}${c.opt ? ` <small>(${esc(c.opt)})</small>` : ''}${c.note ? `<div class="small text-muted">Catatan: ${esc(c.note)}</div>` : ''}<div class="cart-item-prices"><span class="price">${rp(m.price)}</span><small class="text-muted">/item</small><span class="item-subtotal">Subtotal: ${rp(m.price * c.qty)}</span></div></div></div>${ed ? `<div class="cart-item-actions"><div class="btn-group btn-group-sm"><button class="btn btn-outline-secondary" aria-label="Kurangi jumlah" onclick="qty(${i},-1)">−</button><span class="btn disabled">${c.qty}</span><button class="btn btn-outline-secondary" aria-label="Tambah jumlah" onclick="qty(${i},1)" ${m.available ? '' : 'disabled'}>+</button></div><button class="btn btn-sm btn-outline-danger" aria-label="Hapus item" title="Hapus item" onclick="del(${i})"><i class="bi bi-trash3" aria-hidden="true"></i></button></div>` : `<b class="cart-readonly-qty">${c.qty}×</b>`}</div>`; }).join('')}</div>`).join('');
}

const QR_POLL_INTERVAL_MS = 2000;
const PENDING_ORDER_KEY = 'ksr_pending_order_v1';
const qrSetupInFlight = new Set();
const qrSetupErrors = new Map();
const qrPaymentStatuses = new Map();
const qrPollErrors = new Map();
const qrPollsInFlight = new Set();
const customerOrderSyncs = new Set();
const customerOrderSyncErrors = new Map();
let activeQrOrderNo = '', qrPollTimer = null, qrCountdownTimer = null, qrServerOffsetMs = 0;
let orderSubmitInFlight = false;

function qrClient() { return window.KSR_QR && window.KSR_QR.client; }
function qrConfigError() {
  return window.KSR_QR && window.KSR_QR.error
    ? window.KSR_QR.error
    : 'Konfigurasi Supabase untuk pembayaran QR demo tidak tersedia.';
}
function qrPaymentUrl(id) {
  const url = new URL('qr-demo.html', window.location.href);
  url.searchParams.set('id', id);
  return url.href;
}
function createSecureUuid() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  if (!window.crypto || !window.crypto.getRandomValues) throw new Error('Browser tidak mendukung pembuatan ID pembayaran yang aman.');
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
function createQrPaymentId() { return createSecureUuid(); }
function qrRemainingMs(order) {
  const expiry = Date.parse(order.qrExpiresAt || '');
  return Number.isFinite(expiry) ? Math.max(0, expiry - (Date.now() + qrServerOffsetMs)) : null;
}
function qrCountdownText(order) {
  const remaining = qrRemainingMs(order);
  if (remaining === null) return '--:--';
  const seconds = Math.ceil(remaining / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
function qrPaymentPanel(order) {
  const status = qrPaymentStatuses.get(order.no) || 'pending';
  const client = qrClient();
  const setupError = qrSetupErrors.get(order.no) || (!client ? qrConfigError() : '');
  const showQr = !!(client && order.qrPaymentId && order.qrExpiresAt && status == 'pending');
  const statusText = status == 'paid' ? 'Pembayaran berhasil'
    : status == 'expired' ? 'Kedaluwarsa'
      : status == 'not_found' ? 'QR tidak ditemukan' : 'Menunggu pembayaran';
  const statusClass = status == 'paid' ? 'is-paid' : status == 'expired' || status == 'not_found' ? 'is-expired' : '';
  const feedback = setupError || qrPollErrors.get(order.no) || (showQr ? 'QR berlaku selama lima menit.' : 'Menyiapkan pembayaran QR demo...');
  return `<section class="card qr-payment-card p-3 mb-3 text-center"><div class="small fw-bold">KANTIN SUDUT RASA POLSRI</div><div class="mt-2">Nomor pesanan <b>${esc(order.no)}</b></div><div class="fs-4 price">${rp(order.total)}</div><span id="qr-payment-status" class="qr-payment-status ${statusClass}">${statusText}</span><div class="small mt-2">Waktu tersisa</div><div id="qr-countdown" class="qr-payment-countdown">${qrCountdownText(order)}</div>${showQr ? `<div class="qr-sample mx-auto my-3"><div id="qrCode" role="img" aria-label="Kode QR pembayaran demo"></div></div><p class="mb-2">Scan dengan kamera HP</p>` : ''}<div id="qr-feedback" class="small ${setupError || qrPollErrors.has(order.no) ? 'text-danger' : 'text-muted'}" role="status" aria-live="polite">${esc(feedback)}</div>${qrSetupErrors.has(order.no) && client ? `<button type="button" class="btn btn-outline-secondary btn-sm mt-2" onclick="retryQrPayment('${esc(order.no)}')">Coba lagi</button>` : ''}</section>`;
}
function setQrFeedback(orderNo, text, isError = false) {
  if (V.v != 'pay' || V.a != orderNo) return;
  const feedback = $('#qr-feedback');
  if (!feedback) return;
  feedback.textContent = text;
  feedback.className = `small ${isError ? 'text-danger' : 'text-muted'}`;
}
function setQrStatus(orderNo, status) {
  if (V.v != 'pay' || V.a != orderNo) return;
  const badge = $('#qr-payment-status');
  if (!badge) return;
  badge.textContent = status == 'paid' ? 'Pembayaran berhasil'
    : status == 'expired' ? 'Kedaluwarsa'
      : status == 'not_found' ? 'QR tidak ditemukan' : 'Menunggu pembayaran';
  badge.className = `qr-payment-status ${status == 'paid' ? 'is-paid' : status == 'expired' || status == 'not_found' ? 'is-expired' : ''}`;
}
function updateQrCountdown(orderNo) {
  if (V.v != 'pay' || V.a != orderNo) return;
  const countdown = $('#qr-countdown');
  const order = DB.orders.find(entry => entry.no == orderNo);
  if (countdown && order) countdown.textContent = qrCountdownText(order);
}
function stopQrMonitoring() {
  if (qrPollTimer) clearInterval(qrPollTimer);
  if (qrCountdownTimer) clearInterval(qrCountdownTimer);
  qrPollTimer = null;
  qrCountdownTimer = null;
  activeQrOrderNo = '';
}
function startQrMonitoring(orderNo) {
  if (activeQrOrderNo == orderNo && qrPollTimer) return;
  stopQrMonitoring();
  activeQrOrderNo = orderNo;
  updateQrCountdown(orderNo);
  qrCountdownTimer = setInterval(() => updateQrCountdown(orderNo), 1000);
  qrPollTimer = setInterval(() => pollQrPayment(orderNo), QR_POLL_INTERVAL_MS);
  pollQrPayment(orderNo);
}
function retryQrPayment(orderNo) {
  qrSetupErrors.delete(orderNo);
  ensureQrPayment(orderNo);
  render();
}
async function ensureQrPayment(orderNo) {
  const client = qrClient();
  if (!client || qrSetupInFlight.has(orderNo)) return;
  DB = load();
  let order = DB.orders.find(entry => entry.no == orderNo);
  if (!order || order.paid || (order.qrPaymentId && order.qrExpiresAt)) return;

  qrSetupInFlight.add(orderNo);
  try {
    if (!order.qrPaymentId) {
      order.qrPaymentId = createQrPaymentId();
      save();
    }
    const paymentId = order.qrPaymentId;
    const { data, error } = await client.rpc('create_qr_demo_payment', {
      p_payment_id: paymentId,
      p_order_no: order.no,
      p_amount: Math.round(Number(order.total))
    });
    if (error) throw error;
    const payment = Array.isArray(data) ? data[0] : data;
    if (!payment || !payment.expires_at) throw new Error('Supabase tidak mengembalikan waktu kedaluwarsa QR.');

    DB = load();
    order = DB.orders.find(entry => entry.no == orderNo);
    if (!order || order.paid || order.qrPaymentId != paymentId) return;
    order.qrExpiresAt = payment.expires_at;
    save();
    qrSetupErrors.delete(orderNo);
    qrPollErrors.delete(orderNo);
    qrPaymentStatuses.set(orderNo, 'pending');
    const serverNow = Date.parse(payment.server_now || '');
    if (Number.isFinite(serverNow)) qrServerOffsetMs = serverNow - Date.now();
  } catch (e) {
    console.error('Gagal menyiapkan pembayaran QR demo.', e);
    qrSetupErrors.set(orderNo, 'Gagal menyiapkan QR. Periksa koneksi Supabase lalu coba lagi.');
  } finally {
    qrSetupInFlight.delete(orderNo);
    if (V.v == 'pay' && V.a == orderNo) render();
  }
}
function markOrderPaid(order, paymentMethod) {
  if (order.paid) return false;
  order.paid = true;
  order.pay = order.pay || paymentMethod;
  order.paidAt = new Date().toISOString();
  DB.seq++;
  order.queue = 'A' + String(DB.seq).padStart(3, '0');
  order.estimatedReadyAt = new Date(Date.now() + ETA_MINUTES * 60 * 1000).toISOString();
  order.parts.forEach(part => { part.st = 1; });
  return true;
}
async function syncCustomerOrder(orderNo) {
  if (customerOrderSyncs.has(orderNo)) return false;
  DB = load();
  const currentOrder = DB.orders.find(entry => entry.no == orderNo);
  const client = qrClient();
  if (!currentOrder || !currentOrder.buyerToken || !client) return false;

  customerOrderSyncs.add(orderNo);
  try {
    const { data, error } = await client.rpc('get_customer_order', {
      p_order_no: orderNo,
      p_buyer_token: currentOrder.buyerToken
    });
    if (error) throw error;
    if (!data) throw new Error('Pesanan tidak ditemukan di Supabase.');

    DB = load();
    const localOrder = DB.orders.find(entry => entry.no == orderNo);
    if (!localOrder) throw new Error('Pesanan tidak ditemukan di penyimpanan lokal.');
    Object.assign(localOrder, normalizeCloudOrder(data));
    save();
    customerOrderSyncErrors.delete(orderNo);
    return true;
  } catch (e) {
    console.error('Gagal memperbarui status pesanan dari Supabase.', e);
    customerOrderSyncErrors.set(orderNo, 'Tidak dapat memuat status terbaru dari server. Akan mencoba lagi otomatis.');
    return false;
  } finally {
    customerOrderSyncs.delete(orderNo);
  }
}
async function applyQrPaymentOnce(orderNo) {
  const apply = async () => {
    DB = load();
    const order = DB.orders.find(entry => entry.no == orderNo);
    if (!order) throw new Error('Pesanan tidak ditemukan di penyimpanan lokal.');
    if (order.buyerToken) {
      const client = qrClient();
      if (!client || !order.qrPaymentId) throw new Error('Data pembayaran QR pesanan tidak lengkap.');
      const { data, error } = await client.rpc('settle_qr_demo_order', {
        p_order_no: order.no,
        p_buyer_token: order.buyerToken,
        p_payment_id: order.qrPaymentId
      });
      if (error) throw error;
      if (data !== true) throw new Error('Supabase belum mengonfirmasi pembayaran pesanan.');
      if (!await syncCustomerOrder(orderNo)) {
        throw new Error(customerOrderSyncErrors.get(orderNo) || 'Status pesanan belum dapat disinkronkan.');
      }
    } else if (!order.paid) {
      markOrderPaid(order, 'QR Code');
      save();
    }
  };
  if (navigator.locks && navigator.locks.request) {
    await navigator.locks.request(`ksr-qr-payment-${orderNo}`, apply);
  } else {
    await apply();
  }
  DB = load();
  if (!DB.orders.some(entry => entry.no == orderNo && entry.paid)) {
    throw new Error('Status pembayaran Lunas belum tersimpan pada pesanan.');
  }
  cart = [];
  sc();
}
async function pollQrPayment(orderNo) {
  if (activeQrOrderNo != orderNo || qrPollsInFlight.has(orderNo)) return;
  const client = qrClient();
  DB = load();
  const order = DB.orders.find(entry => entry.no == orderNo);
  if (!client || !order || order.paid || !order.qrPaymentId) {
    stopQrMonitoring();
    return;
  }

  qrPollsInFlight.add(orderNo);
  try {
    const { data, error } = await client.rpc('get_qr_demo_payment_status', {
      p_payment_id: order.qrPaymentId
    });
    if (error) throw error;
    const payment = Array.isArray(data) ? data[0] : data;
    if (!payment) {
      qrPaymentStatuses.set(orderNo, 'not_found');
      qrPollErrors.set(orderNo, 'ID pembayaran tidak ditemukan. Buat pesanan baru atau hubungi admin.');
      stopQrMonitoring();
      if (V.v == 'pay' && V.a == orderNo) {
        setQrStatus(orderNo, 'not_found');
        setQrFeedback(orderNo, 'ID pembayaran tidak ditemukan. Buat pesanan baru atau hubungi admin.', true);
      }
      return;
    }

    const serverNow = Date.parse(payment.server_now || '');
    if (Number.isFinite(serverNow)) qrServerOffsetMs = serverNow - Date.now();
    if (payment.expires_at) {
      DB = load();
      const currentOrder = DB.orders.find(entry => entry.no == orderNo);
      if (currentOrder && currentOrder.qrExpiresAt != payment.expires_at) {
        currentOrder.qrExpiresAt = payment.expires_at;
        save();
      }
    }

    if (payment.payment_status == 'paid') {
      qrPaymentStatuses.set(orderNo, 'paid');
      stopQrMonitoring();
      try {
        await applyQrPaymentOnce(orderNo);
        qrPollErrors.delete(orderNo);
        if (V.v == 'pay' && V.a == orderNo) render();
      } catch (e) {
        console.error('Pembayaran Lunas tetapi pesanan gagal disimpan.', e);
        qrPollErrors.set(orderNo, 'Supabase menyatakan Lunas, tetapi pesanan gagal disimpan. Muat ulang halaman untuk mencoba sinkronisasi lagi.');
        if (V.v == 'pay' && V.a == orderNo) render();
      }
    } else if (payment.payment_status == 'expired') {
      qrPaymentStatuses.set(orderNo, 'expired');
      qrPollErrors.delete(orderNo);
      stopQrMonitoring();
      if (V.v == 'pay' && V.a == orderNo) render();
    } else if (payment.payment_status == 'pending') {
      qrPaymentStatuses.set(orderNo, 'pending');
      qrPollErrors.delete(orderNo);
      setQrStatus(orderNo, 'pending');
      setQrFeedback(orderNo, 'Menunggu pembayaran. Status dicek otomatis.', false);
      updateQrCountdown(orderNo);
    }
  } catch (e) {
    console.error('Gagal memeriksa status pembayaran QR demo.', e);
    qrPollErrors.set(orderNo, 'Tidak dapat terhubung ke Supabase. Belum ada pembayaran yang dikonfirmasi; akan mencoba lagi.');
    setQrFeedback(orderNo, qrPollErrors.get(orderNo), true);
  } finally {
    qrPollsInFlight.delete(orderNo);
  }
}

const P = {
  home: () => `<section class="hero"><div class="container"><h1>Nikmati Beragam Rasa<br class="d-none d-md-block"> dalam Satu Tempat</h1><p class="lead">Pesan dari ${DB.tenants.length} tenant sekaligus, bayar, lalu pantau pesananmu.</p><button class="btn btn-light btn-lg" onclick="sec('tenants')">Mulai Pesan</button></div></section>
  <div class="container py-4"><h3 id="tenants">Daftar Tenant</h3><div class="row g-3">${DB.tenants.map(t => `<div class="col-6 col-md-3"><div class="card h-100 tc" onclick="nav('menu','${t.id}')">${ph(t, 'big')}<div class="p-2 text-center fw-semibold">${esc(t.name)}</div></div></div>`).join('')}</div></div>`,

  menu: () => { const t = tn(V.a); return `<div class="container py-4"><button class="btn btn-link px-0" onclick="nav('home')">← Semua tenant</button><h3>${esc(t.name)}</h3><div class="row g-3 mt-1">${t.menu.map(m => `<div class="col-12 col-md-6"><div class="card p-2 flex-row gap-3 align-items-center ${m.available ? '' : 'menu-unavailable'}">${ph(m)}<div class="flex-grow-1"><b>${esc(m.name)}</b><div class="small text-muted">${esc(m.desc)}</div><div class="price">${rp(m.price)}</div></div>${m.available ? `<button class="btn btn-maroon btn-sm" onclick="openItem('${t.id}','${m.id}')">Pilih</button>` : '<span class="badge bg-secondary">Habis</span>'}</div></div>`).join('')}</div></div>`; },

  cart: () => !cart.length ? `<div class="container py-5 text-center"><h4>Keranjang kosong</h4><button class="btn btn-maroon" onclick="nav('home')">Mulai Pesan</button></div>`
    : `<div class="container py-4 cart-page"><h3>Keranjang</h3>${hasUnavailableCartItems() ? '<div class="alert alert-warning">Ada menu Habis di keranjang. Hapus menu tersebut untuk melanjutkan checkout.</div>' : ''}${grp()}<div class="cart-checkout-bar"><div class="d-flex justify-content-between fs-5 fw-bold cart-total-row"><span>Total</span><span>${rp(total())}</span></div><button class="btn btn-maroon w-100" onclick="nav('checkout')" ${hasUnavailableCartItems() ? 'disabled' : ''}>Lanjut Checkout</button></div></div>`,

  checkout: () => `<div class="container py-4"><h3>Checkout</h3><div class="card p-3 mb-3"><div class="btn-group mb-3">${['Dine In', 'Take Away'].map(t => `<button class="btn ${CK.type == t ? 'btn-maroon' : 'btn-outline-secondary'}" onclick="CK.type='${t}';render()">${t}</button>`).join('')}</div>${CK.type == 'Dine In' ? `<input class="form-control" placeholder="Nama pelanggan" value="${esc(CK.name)}" oninput="CK.name=this.value">` : `<input class="form-control mb-2" placeholder="Nama pelanggan" value="${esc(CK.name)}" oninput="CK.name=this.value"><input class="form-control" placeholder="Nomor telepon" value="${esc(CK.phone)}" oninput="CK.phone=this.value">`}</div>${grp(false)}<div class="card p-3 mb-3"><div class="d-flex justify-content-between"><span>Subtotal</span><span>${rp(total())}</span></div><div class="d-flex justify-content-between fw-bold fs-5"><span>Total</span><span>${rp(total())}</span></div></div><div id="order-submit-error" class="alert alert-danger" role="alert" hidden></div><button id="order-submit-button" class="btn btn-maroon w-100" onclick="mkOrder()">Lanjut ke Pembayaran</button></div>`,

  pay: () => {
    const o = DB.orders.find(x => x.no == V.a);
    const unavailableMenu = !o.paid && unavailableMenuInOrder(o);
    const showQrPanel = PM == 'qr' && !o.paid && !unavailableMenu;
    const orderSummary = showQrPanel ? '' : `<div class="card p-3 mb-3">Pesanan <b>${esc(o.no)}</b><div class="fs-4 price">${rp(o.total)}</div></div>`;
    const paymentContent = unavailableMenu
      ? `<div class="alert alert-warning">Menu ${esc(unavailableMenu)} sudah Habis. Pembayaran pesanan ini tidak dapat dilanjutkan.</div>`
      : o.paid
        ? `<div class="alert alert-success">Pembayaran berhasil.</div><button class="btn btn-maroon w-100" onclick="nav('status','${o.no}')">Lihat Status Pesanan</button>`
        : PM == 'qr'
          ? qrPaymentPanel(o)
          : `<div class="alert alert-warning text-start">Silakan bayar tunai langsung ke kasir. Pesanan diproses setelah pembayaran diterima.</div><button class="btn btn-maroon w-100" onclick="selectCash('${o.no}')">Pilih Tunai ke Kasir</button>`;
    return `<div class="container py-4" style="max-width:560px"><h3>Pembayaran</h3>${orderSummary}<div class="btn-group w-100 mb-3"><button class="btn ${PM == 'qr' ? 'btn-maroon' : 'btn-outline-secondary'}" onclick="PM='qr';render()" ${unavailableMenu ? 'disabled' : ''}>QR Code</button><button class="btn ${PM == 'cash' ? 'btn-maroon' : 'btn-outline-secondary'}" onclick="PM='cash';render()" ${unavailableMenu ? 'disabled' : ''}>Tunai ke Kasir</button></div>${paymentContent}</div>`;
  },

  status: () => { const o = DB.orders.find(x => x.no == (V.a || mine[mine.length - 1])); if (!o) return '<div class="container py-5 text-center">Belum ada pesanan.</div>'; const s = stOf(o);
    return `<div class="container py-4"><h3>Status Pesanan ${o.no}</h3>${customerOrderSyncErrors.has(o.no) ? `<div class="alert alert-warning">${esc(customerOrderSyncErrors.get(o.no))}</div>` : ''}${!o.paid && o.pay == 'Tunai ke kasir' ? `<div class="alert alert-warning">Silakan selesaikan pembayaran tunai di kasir.<button class="btn btn-sm btn-maroon d-block mt-2" onclick="confirmPayment('${o.no}')">Saya sudah bayar di kasir</button></div>` : ''}<div class="card p-3 mb-3 text-center">Nomor antrean<div class="display-4 fw-bold price">${o.queue || '—'}</div><div class="small text-muted">${o.paid ? `Estimasi siap pukul ${etaOf(o)}` : 'Estimasi tersedia setelah pembayaran dikonfirmasi.'}</div></div><div class="card p-3 mb-3">${orderTracker(s)}</div>${o.parts.map(p => { const stage = o.paid ? p.st : 0; return `<div class="card p-2 mb-2 status-tenant-card"><div class="status-tenant-heading"><b>${esc(tname(p.tid))}</b><span class="badge ${stageBadgeClass(stage)}">${STAGES[stage]}</span></div>${tenantProgress(stage)}<small class="tenant-items">${p.items.map(i => i.qty + '× ' + esc(i.name)).join(', ')}</small></div>`; }).join('')}<p class="small text-muted">Halaman ini diperbarui otomatis saat tenant mengubah status.</p></div>`; },

  hist: () => `<div class="container py-4"><h3>Riwayat Pesanan</h3>${mine.length ? [...mine].reverse().map(n => DB.orders.find(x => x.no == n)).filter(Boolean).map(o => `<div class="card p-3 mb-2"><div class="d-flex justify-content-between"><b>${o.no}</b><span class="badge ${stageBadgeClass(stOf(o))}">${STAGES[stOf(o)]}</span></div><small>${o.date} · ${o.pay || 'Belum bayar'}</small><div class="small">${o.parts.map(p => esc(tname(p.tid)) + ': ' + p.items.map(i => i.qty + '× ' + esc(i.name)).join(', ')).join('<br>')}</div><div class="d-flex justify-content-between mt-2"><b class="price">${rp(o.total)}</b><button class="btn btn-sm btn-maroon" onclick="nav('${o.paid ? 'status' : 'pay'}','${o.no}')">${o.paid ? 'Detail' : 'Bayar'}</button></div></div>`).join('') : '<p>Belum ada riwayat.</p>'}</div>`
};

function render() {
  DB = load();
  syncHomeOnly();
  syncCustomerNav();
  cart = cart.filter(c => item(c.tid, c.mid));
  if (V.v == 'menu' && !tn(V.a)) V = { v: 'home' };
  if (V.v == 'checkout' && (!cart.length || hasUnavailableCartItems())) V = { v: 'cart' };
  if (V.v == 'pay' && !DB.orders.find(x => x.no == V.a)) V = { v: 'home' };
  $('#cc').textContent = cart.reduce((a, c) => a + c.qty, 0);
  $('#app').innerHTML = P[V.v]();
  const qrOrder = V.v == 'pay' && PM == 'qr' ? DB.orders.find(x => x.no == V.a) : null;
  const qrStatus = qrOrder && qrPaymentStatuses.get(qrOrder.no);
  if (!qrOrder || qrOrder.paid || qrStatus == 'paid' || qrStatus == 'expired' || qrStatus == 'not_found') {
    stopQrMonitoring();
  } else if (qrClient()) {
    if (qrOrder.qrPaymentId && qrOrder.qrExpiresAt) {
      const qr = $('#qrCode');
      if (qr && window.QRCode) {
        new window.QRCode(qr, {
          text: qrPaymentUrl(qrOrder.qrPaymentId),
          width: 200,
          height: 200,
          correctLevel: window.QRCode.CorrectLevel.M
        });
      } else if (qr) {
        setQrFeedback(qrOrder.no, 'Pustaka pembuat QR belum termuat. Muat ulang halaman untuk mencoba lagi.', true);
      }
      startQrMonitoring(qrOrder.no);
    } else if (!qrSetupErrors.has(qrOrder.no)) {
      ensureQrPayment(qrOrder.no);
    }
  } else {
    stopQrMonitoring();
  }
}

function openItem(tid, mid) {
  DB = load();
  const m = item(tid, mid);
  if (!m) return alert('Menu tidak ditemukan.');
  if (!m.available) return alert('Menu sedang Habis dan tidak dapat dipesan.');
  $('#mod').innerHTML = `<div class="modal-dialog modal-dialog-centered"><div class="modal-content"><button type="button" class="menu-modal-close" data-bs-dismiss="modal" aria-label="Tutup detail menu"><i class="bi bi-x-lg" aria-hidden="true"></i></button>${ph(m, 'wide')}<div class="modal-body"><h5>${esc(m.name)}</h5><div class="price">${rp(m.price)}</div><p>${esc(m.desc)}</p>${m.opt ? `<label>${m.opt == 'pedas' ? 'Level pedas' : 'Pilihan'}</label><select id="mo" class="form-select">${OPT[m.opt].map(o => `<option>${o}</option>`).join('')}</select>` : ''}<label class="mt-2">Jumlah pesanan</label><input id="mq" type="number" min="1" value="1" class="form-control"><label class="mt-2">Catatan untuk penjual</label><input id="mn" class="form-control" placeholder="mis. tanpa timun"><button class="btn btn-maroon w-100 mt-3" onclick="addCart('${tid}','${mid}')">Tambah ke Keranjang</button></div></div></div>`;
  bootstrap.Modal.getOrCreateInstance($('#mod')).show();
}
function addCart(tid, mid) {
  DB = load();
  const m = item(tid, mid);
  if (!m) return alert('Menu tidak ditemukan.');
  if (!m.available) return alert('Menu sedang Habis dan tidak dapat dipesan.');
  const q = Math.max(1, +$('#mq').value || 1), opt = $('#mo') ? $('#mo').value : '', note = $('#mn').value.trim();
  const ex = cart.find(c => c.tid == tid && c.mid == mid && c.opt == opt && c.note == note);
  ex ? ex.qty += q : cart.push({ tid, mid, qty: q, opt, note });
  sc(); bootstrap.Modal.getInstance($('#mod')).hide(); render();
}
function qty(i, d) {
  DB = load();
  const c = cart[i], m = c && item(c.tid, c.mid);
  if (!c || !m) return alert('Menu tidak ditemukan.');
  if (d > 0 && !m.available) return alert('Menu sedang Habis dan jumlahnya tidak dapat ditambah.');
  c.qty += d; if (c.qty < 1) cart.splice(i, 1); sc(); render();
}
function del(i) { cart.splice(i, 1); sc(); render(); }

function pendingOrderFor(payload) {
  let pending = null;
  const saved = localStorage.getItem(PENDING_ORDER_KEY);
  if (saved) {
    try {
      pending = JSON.parse(saved);
    } catch (e) {
      throw new Error('Draf pesanan tersimpan rusak. Hapus hanya data ksr_pending_order_v1 lalu coba lagi.');
    }
  }
  if (pending && JSON.stringify(pending.payload) == JSON.stringify(payload)
    && pending.clientOrderId && pending.buyerToken) return pending;

  pending = {
    clientOrderId: createSecureUuid(),
    buyerToken: createSecureUuid(),
    payload
  };
  localStorage.setItem(PENDING_ORDER_KEY, JSON.stringify(pending));
  return pending;
}
async function mkOrder() {
  if (orderSubmitInFlight) return;
  const feedback = $('#order-submit-error');
  const button = $('#order-submit-button');
  if (feedback) { feedback.hidden = true; feedback.textContent = ''; }
  if (CK.type == 'Dine In' ? !CK.name.trim() : !(CK.name.trim() && CK.phone.trim())) return alert('Lengkapi data pemesanan.');
  if (!cart.length) return alert('Keranjang kosong.');
  const client = qrClient();
  if (!client) {
    if (feedback) {
      feedback.textContent = qrConfigError();
      feedback.hidden = false;
    }
    return;
  }

  DB = load();
  const groupedParts = {};
  for (const c of cart) {
    const m = item(c.tid, c.mid);
    if (!m) return alert('Menu tidak ditemukan.');
    if (!m.available) return alert(m.name + ': menu sedang Habis dan tidak dapat dipesan.');
    (groupedParts[c.tid] = groupedParts[c.tid] || { tid: c.tid, st: 0, items: [] }).items.push({
      mid: c.mid, name: m.name, price: m.price, qty: c.qty, opt: c.opt, note: c.note
    });
  }

  const payload = { customer: { ...CK }, total: total(), parts: Object.values(groupedParts) };
  orderSubmitInFlight = true;
  if (button) { button.disabled = true; button.textContent = 'Mengirim pesanan...'; }
  try {
    const pending = pendingOrderFor(payload);
    const { data, error } = await client.rpc('create_customer_order', {
      p_client_order_id: pending.clientOrderId,
      p_buyer_token: pending.buyerToken,
      p_customer: payload.customer,
      p_total: payload.total,
      p_parts: payload.parts
    });
    if (error) throw error;
    const created = Array.isArray(data) ? data[0] : data;
    if (!created || !created.order_no || !created.order_id) {
      throw new Error('Supabase tidak mengembalikan nomor pesanan.');
    }

    const order = {
      id: created.order_id,
      clientOrderId: pending.clientOrderId,
      buyerToken: pending.buyerToken,
      no: created.order_no,
      date: new Date(created.created_at || Date.now()).toLocaleString('id-ID'),
      cust: payload.customer,
      total: payload.total,
      paid: false,
      pay: '',
      queue: '',
      parts: payload.parts
    };
    DB = load();
    if (!DB.orders.some(entry => entry.no == order.no)) {
      DB.orders.push(order);
      save();
    }
    mine = JSON.parse(localStorage.getItem('ksr_mine') || '[]');
    if (!mine.includes(order.no)) mine.push(order.no);
    localStorage.setItem('ksr_mine', JSON.stringify(mine));
    localStorage.removeItem(PENDING_ORDER_KEY);
    nav('pay', order.no);
  } catch (e) {
    console.error('Gagal mengirim pesanan ke Supabase.', e);
    if (feedback) {
      feedback.textContent = `Gagal mengirim pesanan: ${e.message || 'Periksa koneksi Supabase lalu coba lagi.'}`;
      feedback.hidden = false;
    } else {
      alert(`Gagal mengirim pesanan: ${e.message || 'Periksa koneksi Supabase lalu coba lagi.'}`);
    }
  } finally {
    orderSubmitInFlight = false;
    if (button) { button.disabled = false; button.textContent = 'Lanjut ke Pembayaran'; }
  }
}
async function selectCash(no) {
  DB = load();
  const o = DB.orders.find(x => x.no == no);
  if (!o) return alert('Pesanan tidak ditemukan.');
  const unavailableMenu = !o.paid && unavailableMenuInOrder(o);
  if (unavailableMenu) return alert(`Menu ${unavailableMenu} sudah Habis. Pembayaran pesanan ini tidak dapat dilanjutkan.`);
  if (o.buyerToken) {
    const client = qrClient();
    if (!client) return alert(qrConfigError());
    try {
      const { data, error } = await client.rpc('select_cash_order', {
        p_order_no: no,
        p_buyer_token: o.buyerToken
      });
      if (error) throw error;
      if (data !== true) return alert('Pembayaran tunai tidak dapat dipilih untuk pesanan ini.');
    } catch (e) {
      return alert(`Gagal memilih pembayaran tunai: ${e.message || 'periksa koneksi Supabase.'}`);
    }
  }
  o.pay = 'Tunai ke kasir';
  save();
  nav('status', no);
}
async function confirmPayment(no) {
  DB = load();
  const o = DB.orders.find(x => x.no == no);
  if (!o) return alert('Pesanan tidak ditemukan.');
  if (!o.paid) {
    const unavailableMenu = unavailableMenuInOrder(o);
    if (unavailableMenu) return alert(`Menu ${unavailableMenu} sudah Habis. Pembayaran pesanan ini tidak dapat dilanjutkan.`);
    if (o.buyerToken) {
      const client = qrClient();
      if (!client) return alert(qrConfigError());
      try {
        const { data, error } = await client.rpc('confirm_cash_order', {
          p_order_no: no,
          p_buyer_token: o.buyerToken
        });
        if (error) throw error;
        if (data !== true) return alert('Supabase tidak mengonfirmasi pembayaran tunai.');
        await syncCustomerOrder(no);
        DB = load();
      } catch (e) {
        return alert(`Gagal mengonfirmasi pembayaran tunai: ${e.message || 'periksa koneksi Supabase.'}`);
      }
    } else {
      markOrderPaid(o, o.pay == 'Tunai ke kasir' ? 'Tunai ke kasir' : 'QR Code');
    }
  }
  save(); cart = []; sc(); nav('status', no);
}

setInterval(() => {
  if (V.v == 'status') {
    const orderNo = V.a || mine[mine.length - 1];
    if (orderNo) syncCustomerOrder(orderNo).finally(() => { if (V.v == 'status') render(); });
    else render();
  }
}, 2000);
render();

