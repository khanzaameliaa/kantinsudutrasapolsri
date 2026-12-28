const CLOUD_CONFIG = window.KSR_SUPABASE_CONFIG || {};
const CLOUD_CONFIGURED = typeof CLOUD_CONFIG.url == 'string' && CLOUD_CONFIG.url.startsWith('https://')
  && typeof CLOUD_CONFIG.anonKey == 'string' && CLOUD_CONFIG.anonKey.length > 20;
const CLOUD = CLOUD_CONFIGURED && window.supabase && window.supabase.createClient
  ? window.supabase.createClient(CLOUD_CONFIG.url, CLOUD_CONFIG.anonKey)
  : null;
let CLOUD_ADMIN = false;
function photoInputValue(value) {
  const name = String(value || '').trim();
  if (isLegacyPhoto(name)) return '';
  return /^img\//i.test(name) ? name.slice(4) : name;
}
function photoField(o, tid, i, className = '') {
  return `<div class="photo-file-control ${className}">${ph(o, 'photo-preview')}<input type="text" class="form-control form-control-sm photo-file-input" value="${esc(photoInputValue(o.img))}" placeholder="Nama file foto" title="Contoh: soto.jpg" aria-label="Nama file foto untuk ${esc(o.name)}" data-fallback-id="${esc(o.id)}" data-legacy-photo="${isLegacyPhoto(o.img)}" oninput="previewPhoto(this)" onchange="setPhoto('${tid}',${i},this.value)"></div>`;
}
function previewPhoto(input) {
  const preview = input.parentElement.querySelector('.photo-preview');
  const src = !input.value.trim() && input.dataset.legacyPhoto == 'true'
    ? ''
    : photoPath(input.value, input.dataset.fallbackId);
  let image = preview.querySelector('img');
  if (!src) {
    if (image) image.remove();
    return;
  }
  if (!image) {
    image = document.createElement('img');
    image.alt = '';
    image.onerror = () => image.remove();
    preview.appendChild(image);
  }
  image.src = src;
}
function setPhoto(tid, i, value) {
  const t = tn(tid);
  if (!t || (i >= 0 && !t.menu[i])) { alert('Tenant atau menu tidak ditemukan.'); return; }
  const record = i < 0 ? t : t.menu[i];
  if (!String(value || '').trim() && isLegacyPhoto(record.img)) { prender(); return; }
  record.img = photoPathValue(value);
  save();
  prender();
}
function photoPathValue(value) {
  const name = String(value || '').trim();
  if (!name) return '';
  return /^img\//i.test(name) ? `img/${name.slice(4)}` : `img/${name}`;
}
// ===== Dashboard Admin & Tenant =====
const DEMO_AUTH_KEY = 'ksr_demo_auth_v1';
let R = null, TAB = 'orders', MT = null;

function toHex(bytes) { return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''); }
async function passwordHash(password, saltHex) {
  if (!window.crypto || !window.crypto.subtle) throw new Error('Browser tidak mendukung Web Crypto.');
  const salt = new Uint8Array(saltHex.match(/.{2}/g).map(b => parseInt(b, 16)));
  const key = await window.crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await window.crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return toHex(new Uint8Array(bits));
}
function readDemoAuth() {
  const raw = localStorage.getItem(DEMO_AUTH_KEY);
  if (!raw) return {};
  try {
    const auth = JSON.parse(raw);
    if (!auth || typeof auth !== 'object' || Array.isArray(auth)) return false;
    for (const role of ['admin', 'tenant']) {
      if (auth[role] && (!/^[0-9a-f]{32}$/i.test(auth[role].salt) || !/^[0-9a-f]{64}$/i.test(auth[role].hash))) return false;
    }
    return auth;
  } catch (e) {
    return false;
  }
}
function updateLoginHint() {
  const selectedRole = $('#role').value;
  const emailField = $('#admin-email-wrap');
  if (emailField) emailField.hidden = !CLOUD_CONFIGURED || selectedRole != 'admin';
  if (CLOUD_CONFIGURED) {
    $('#login-hint').textContent = selectedRole == 'admin'
      ? 'Masuk dengan email dan password akun Admin Supabase.'
      : 'Login tenant ini hanya untuk demo lokal.';
    $('#login-button').textContent = 'Masuk';
    return;
  }
  const auth = readDemoAuth(), role = $('#role').value == 'admin' ? 'admin' : 'tenant';
  const firstLogin = auth !== false && !auth[role];
  $('#login-hint').textContent = firstLogin
    ? 'Login pertama kali: password yang dimasukkan akan disimpan untuk peran ini.'
    : 'Masukkan password untuk melanjutkan.';
  $('#login-button').textContent = firstLogin ? 'Simpan Password & Masuk' : 'Masuk';
}
async function login() {
  const error = $('#login-error');
  error.textContent = '';
  const role = $('#role').value, password = $('#password').value;
  if (role == 'admin' && CLOUD_CONFIGURED) {
    if (!CLOUD) { error.textContent = 'Supabase belum siap. Periksa supabase-config.js dan koneksi internet.'; return; }
    const email = $('#admin-email').value.trim();
    if (!email || !password) { error.textContent = 'Masukkan email dan password Admin Pusat.'; return; }
    try {
      const { data, error: loginError } = await CLOUD.auth.signInWithPassword({ email, password });
      if (loginError) { error.textContent = 'Login Supabase gagal: ' + loginError.message; return; }
      if (!data.user || !data.user.app_metadata || data.user.app_metadata.role != 'admin') {
        await CLOUD.auth.signOut();
        error.textContent = 'Akun ini belum diberi akses Admin Pusat di Supabase.';
        return;
      }
      CLOUD_ADMIN = true;
      R = 'admin'; TAB = 'orders';
      sessionStorage.setItem('ksr_role', R);
      prender();
    } catch (e) {
      error.textContent = 'Tidak dapat menghubungi Supabase. Periksa koneksi dan pengaturan proyek.';
    }
    return;
  }
  const auth = readDemoAuth();
  if (auth === false || (role !== 'admin' && !tn(role))) { error.textContent = 'Pengaturan login tidak valid. Atur ulang password demo.'; return; }
  if (password.length < 6) { error.textContent = 'Password minimal 6 karakter.'; return; }
  try {
    const key = role === 'admin' ? 'admin' : 'tenant';
    const record = auth[key];
    if (record) {
      if (await passwordHash(password, record.salt) !== record.hash) { error.textContent = 'Password salah.'; return; }
    } else {
      const salt = toHex(window.crypto.getRandomValues(new Uint8Array(16)));
      auth[key] = { salt, hash: await passwordHash(password, salt) };
      localStorage.setItem(DEMO_AUTH_KEY, JSON.stringify(auth));
    }
    R = role; TAB = 'orders';
    sessionStorage.setItem('ksr_role', R);
    prender();
  } catch (e) {
    error.textContent = 'Browser gagal menyimpan atau memeriksa password. Gunakan Chrome atau Edge terbaru.';
  }
}
async function logout() {
  if (CLOUD_ADMIN && CLOUD) {
    const { error } = await CLOUD.auth.signOut();
    if (error) { alert('Gagal keluar dari akun Supabase: ' + error.message); return; }
    CLOUD_ADMIN = false;
  }
  sessionStorage.removeItem('ksr_role');
  R = null;
  prender();
}
function resetDemoPasswords() {
  if (!confirm('Hapus password demo yang tersimpan di browser ini?')) return;
  localStorage.removeItem(DEMO_AUTH_KEY);
  sessionStorage.removeItem('ksr_role');
  R = null;
  prender();
}
const statusUpdatesInFlight = new Set();
const nextStatusLabels = {
  2: 'Terima pesanan',
  3: 'Mulai proses',
  4: 'Tandai siap diambil',
  5: 'Selesaikan pesanan'
};
function statusUpdateError(button, message) {
  const control = button && button.closest('.status-control');
  const error = control && control.querySelector('.status-save-error');
  if (error) {
    error.textContent = message;
    error.hidden = false;
  } else {
    console.error(message);
  }
}
function validateStatusAdvance(order, part, tid, nextStatus) {
  if (!order || !part) throw new Error('Pesanan atau tenant tidak ditemukan.');
  if (R != 'admin' && R != tid) throw new Error('Anda tidak berhak mengubah status tenant ini.');
  const currentStatus = Number(part.st);
  if (!order.paid || !Number.isInteger(currentStatus) || currentStatus < 1 || currentStatus >= 5
    || nextStatus !== currentStatus + 1) {
    throw new Error('Perubahan status ditolak: status hanya dapat maju satu langkah dan pesanan selesai tidak dapat diubah.');
  }
}
async function setSt(no, tid, nextStatus, button) {
  const updateKey = `${no}:${tid}`;
  if (statusUpdatesInFlight.has(updateKey)) return false;
  statusUpdatesInFlight.add(updateKey);

  const originalLabel = button ? button.textContent : '';
  const control = button && button.closest('.status-control');
  const error = control && control.querySelector('.status-save-error');
  try {
    DB = load();
    let order = DB.orders.find(o => o.no == no);
    let part = order && order.parts.find(p => p.tid == tid);
    validateStatusAdvance(order, part, tid, nextStatus);
    if (nextStatus === 5 && !confirm('Pesanan sudah diambil pembeli?')) return false;

    if (error) {
      error.textContent = '';
      error.hidden = true;
    }
    if (button) {
      button.disabled = true;
      button.textContent = 'Menyimpan...';
    }
    await new Promise(resolve => requestAnimationFrame(resolve));

    DB = load();
    order = DB.orders.find(o => o.no == no);
    part = order && order.parts.find(p => p.tid == tid);
    validateStatusAdvance(order, part, tid, nextStatus);
    part.st = nextStatus;
    save();
  } catch (e) {
    if (button) {
      button.disabled = false;
      button.textContent = originalLabel;
    }
    statusUpdateError(button, e.message || 'Gagal menyimpan status pesanan. Coba lagi.');
    return false;
  } finally {
    statusUpdatesInFlight.delete(updateKey);
  }
  await prender(false);
  return true;
}

function ctl(o, p, showDoneBadge = false) {
  const nextStatus = Number(p.st) + 1;
  if (Number(p.st) === 5) return showDoneBadge ? '<span class="badge bg-success">Selesai</span>' : '';
  const label = nextStatusLabels[nextStatus];
  if (!label) return '';
  return `<div class="status-control"><button class="btn btn-maroon btn-sm status-advance-btn" onclick="setSt('${o.no}','${p.tid}',${nextStatus},this)">${label}</button><small class="status-save-error text-danger" role="alert" hidden></small></div>`;
}
function pOrders() {
  const tid = R == 'admin' ? null : R; let h = '';
  [...DB.orders].reverse().forEach(o => o.parts.filter(p => !tid || p.tid == tid).forEach(p => {
    h += `<div class="card p-3 mb-2"><div class="d-flex justify-content-between"><b>${o.no} · Antrean ${o.queue || '-'}</b><span class="badge ${stageBadgeClass(o.paid ? p.st : 0)}">${STAGES[o.paid ? p.st : 0]}</span></div><small>${o.date} · ${o.cust.type} · ${esc(o.cust.name)}${o.cust.type == 'Take Away' ? ' / ' + esc(o.cust.phone) : ''}${!tid ? ' · <b>' + esc(tname(p.tid)) + '</b>' : ''}</small><ul class="mb-2">${p.items.map(i => `<li>${i.qty}× ${esc(i.name)}${i.opt ? ' (' + esc(i.opt) + ')' : ''}${i.note ? ' — <i>' + esc(i.note) + '</i>' : ''}</li>`).join('')}</ul>${o.paid ? ctl(o, p) : '<small>Menunggu pembayaran pelanggan</small>'}</div>`;
  }));
  return h || '<p>Belum ada pesanan.</p>';
}

function pTenants() {
  const desktop = `<div class="table-responsive tenant-desktop-table"><table class="table align-middle"><tbody>${DB.tenants.map((t, i) => `<tr><td><div class="d-flex align-items-center gap-2">${ph(t)}<div>${esc(t.name)}<br><small class="text-muted">${t.menu.length} menu</small></div></div></td><td>${photoField(t, t.id, -1)}</td><td class="text-end"><button class="btn btn-sm btn-outline-secondary" onclick="edT(${i})">Ubah Nama</button> <button class="btn btn-sm btn-outline-danger" onclick="delT(${i})">Hapus</button></td></tr>`).join('')}</tbody></table></div>`;
  const mobile = `<div class="tenant-mobile-list">${DB.tenants.map((t, i) => `<div class="tenant-mobile-card"><div class="tenant-mobile-main">${ph(t, 'tenant-thumb')}<div class="tenant-mobile-meta"><b>${esc(t.name)}</b><small class="text-muted">${t.menu.length} menu</small></div></div><div class="tenant-mobile-actions">${photoField(t, t.id, -1, 'tenant-photo-field')}<button class="btn btn-sm btn-outline-secondary" onclick="edT(${i})">Ubah Nama</button><button class="btn btn-sm btn-outline-danger" onclick="delT(${i})">Hapus</button></div></div>`).join('')}</div>`;
  return `${desktop}${mobile}<div class="input-group"><input id="tn1" class="form-control" placeholder="Nama tenant baru"><button class="btn btn-maroon" onclick="addT()">Tambah Tenant</button></div>`;
}
function addT() { const n = $('#tn1').value.trim(); if (!n) return; DB.tenants.push({ id: 't' + Date.now(), name: n, img: '', menu: [] }); save(); prender(); }
function edT(i) { const t = DB.tenants[i], n = prompt('Nama tenant', t.name); if (!n) return; t.name = n; save(); prender(); }
function delT(i) { if (confirm('Hapus tenant ini beserta menunya?')) { DB.tenants.splice(i, 1); save(); prender(); } }

function pMenu() {
  const t = R == 'admin' ? (tn(MT) || DB.tenants[0]) : tn(R); if (!t) return '<p>Belum ada tenant.</p>'; MT = t.id;
  const availabilityButton = (m, i) => `<button type="button" class="btn btn-sm w-100 ${m.available ? 'btn-success' : 'btn-secondary'}" aria-pressed="${m.available}" onclick="toggleMenuAvailability('${t.id}',${i})">${m.available ? 'Tersedia' : 'Habis'}</button>`;
  const photoCell = (m, i) => `<div class="d-flex align-items-center gap-2">${CLOUD && R != 'admin'
    ? `${ph(m)}<small class="text-muted">Foto dikelola Admin Pusat.</small>`
    : photoField(m, t.id, i)}</div>`;
  const mobilePhoto = (m, i) => `<div class="menu-mobile-photo">${CLOUD && R != 'admin'
    ? `${ph(m, 'menu-photo-thumb')}<small class="text-muted">Foto dikelola Admin Pusat.</small>`
    : photoField(m, t.id, i, 'menu-photo-field')}</div>`;
  return (R == 'admin' ? `<select class="form-select w-auto mb-3 menu-tenant-select" onchange="MT=this.value;prender()">${DB.tenants.map(x => `<option value="${x.id}" ${x.id == t.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : '') +
    `<div class="table-responsive menu-desktop-table"><table class="table align-middle"><thead><tr><th>Nama menu</th><th>Harga</th><th>Ketersediaan</th><th>Foto</th><th></th></tr></thead><tbody>${t.menu.map((m, i) => `<tr><td><input class="form-control" value="${esc(m.name)}" aria-label="Nama menu" onchange="ed('${t.id}',${i},'name',this.value)"></td><td><input type="number" class="form-control" value="${m.price}" onchange="ed('${t.id}',${i},'price',+this.value)"></td><td>${availabilityButton(m, i)}</td><td>${photoCell(m, i)}</td><td><button class="btn btn-sm btn-outline-danger" onclick="delM('${t.id}',${i})">Hapus</button></td></tr>`).join('')}</tbody></table></div>
    <div class="menu-mobile-grid">${t.menu.map((m, i) => `<article class="card menu-mobile-card"><label class="small fw-semibold" for="mobile-menu-name-${t.id}-${i}">Nama menu</label><input id="mobile-menu-name-${t.id}-${i}" class="form-control" value="${esc(m.name)}" onchange="ed('${t.id}',${i},'name',this.value)"><div class="menu-mobile-fields"><div><label class="small fw-semibold" for="mobile-menu-price-${t.id}-${i}">Harga</label><input id="mobile-menu-price-${t.id}-${i}" type="number" class="form-control" value="${m.price}" onchange="ed('${t.id}',${i},'price',+this.value)"></div><div><label class="small fw-semibold" for="mobile-menu-availability-${t.id}-${i}">Ketersediaan</label>${availabilityButton(m, i)}</div></div>${mobilePhoto(m, i)}<button class="btn btn-sm btn-outline-danger menu-mobile-delete" onclick="delM('${t.id}',${i})">Hapus</button></article>`).join('')}</div>
    <button type="button" class="btn btn-maroon mt-3" onclick="saveMenuChanges('${t.id}')">Simpan perubahan</button><div class="input-group mt-3"><input id="nn" class="form-control" placeholder="Nama menu baru"><input id="np" type="number" class="form-control" placeholder="Harga"><button class="btn btn-maroon" onclick="addM('${t.id}')">Tambah Menu</button></div>`;
}
function ed(tid, i, k, v) {
  if (k == 'name') {
    v = String(v).trim();
    if (!v) { alert('Nama menu tidak boleh kosong.'); prender(); return; }
  }
  tn(tid).menu[i][k] = v; save();
}
function toggleMenuAvailability(tid, i) {
  DB = load();
  const tenant = tn(tid);
  const menu = tenant && tenant.menu[i];
  if (!menu) { alert('Menu tidak ditemukan.'); return; }
  menu.available = !menu.available;
  save();
  prender();
}
function saveMenuChanges(tid) {
  if (!tn(tid)) return alert('Tenant tidak ditemukan.');
  save();
  alert('Perubahan menu berhasil disimpan.');
}
function delM(tid, i) {
  if (!confirm('Hapus menu ini? Tindakan ini tidak dapat dibatalkan.')) return;
  tn(tid).menu.splice(i, 1); save(); prender();
}
function addM(tid) { const n = $('#nn').value.trim(), p = +$('#np').value; if (!n || !p) return alert('Isi nama dan harga.'); const t = tn(tid); t.menu.push({ id: tid + 'm' + Date.now(), name: n, price: p, desc: 'Menu baru', opt: '', available: window.KSR_CATALOG.availableByDefault, img: '' }); save(); prender(); }

function pPay() {
  const L = DB.orders.filter(o => o.paid);
  if (!L.length) return '<p>Belum ada transaksi.</p>';
  const dateShort = value => {
    const match = String(value).match(/^(\d{1,2})\/(\d{1,2})\/\d{4},?\s+(\d{1,2})[.:](\d{2})/);
    return match
      ? `${match[1].padStart(2, '0')}/${match[2].padStart(2, '0')} ${match[3].padStart(2, '0')}.${match[4]}`
      : String(value);
  };
  const rows = [...L].reverse();
  return `<div class="table-responsive payment-desktop-table"><table class="table"><thead><tr><th>No</th><th>Tanggal</th><th>Metode</th><th>Total</th><th>Status</th></tr></thead><tbody>${rows.map(o => `<tr><td>${o.no}</td><td>${o.date}</td><td>${o.pay}</td><td>${rp(o.total)}</td><td>${STAGES[stOf(o)]}</td></tr>`).join('')}</tbody></table></div><div class="payment-mobile-list">${rows.map(o => `<article class="card payment-card"><div class="payment-card-top"><b class="payment-order-no">${esc(o.no)}</b><b class="price">${rp(o.total)}</b></div><div class="payment-card-meta"><time>${esc(dateShort(o.date))}</time><span class="payment-method">${esc(o.pay)}</span><span class="badge payment-status ${stageBadgeClass(stOf(o))}">${STAGES[stOf(o)]}</span></div></article>`).join('')}</div><b>Total pemasukan: ${rp(L.reduce((a, o) => a + o.total, 0))}</b>`;
}
function pQueue() {
  const L = DB.orders.filter(o => o.queue);
  return `<button class="btn btn-sm btn-outline-danger mb-3" onclick="if(confirm('Reset nomor antrean ke A001?')){DB.seq=0;save();prender()}">Reset Antrean</button><div class="row g-2">${L.map(o => `<div class="col-6 col-md-3"><div class="card p-2 text-center"><div class="fs-3 fw-bold price">${o.queue}</div><small>${o.no}<br>${STAGES[stOf(o)]}</small>${o.parts.map(p => `<div class="queue-status-control mt-2"><small class="d-block">${esc(tname(p.tid))}${Number(p.st) === 5 ? '' : `: ${STAGES[p.st]}`}</small>${ctl(o, p, true)}</div>`).join('')}</div></div>`).join('') || '<p>Belum ada antrean.</p>'}</div>`;
}

function syncDashboardTabs(ensureActiveTab, previousScroll) {
  const wrap = document.querySelector('.dashboard-tabs-wrap');
  if (!wrap) return;
  const tabs = wrap.querySelector('.dashboard-tabs');
  if (!tabs) return;
  const updateFade = () => {
    wrap.classList.toggle('has-more-tabs', tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 1);
  };
  tabs.addEventListener('scroll', updateFade, { passive: true });
  tabs.addEventListener('wheel', event => {
    if (tabs.scrollWidth <= tabs.clientWidth) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    tabs.scrollLeft += delta;
    event.preventDefault();
  }, { passive: false });
  const activeTab = tabs.querySelector('.nav-link.active');
  if (ensureActiveTab && activeTab) activeTab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  else tabs.scrollLeft = previousScroll;
  updateFade();
}

async function prender(ensureActiveTab = true) {
  DB = load(); const a = $('#papp');
  if (CLOUD) {
    try {
      const { data, error } = await CLOUD.auth.getSession();
      if (error) throw error;
      const session = data.session;
      CLOUD_ADMIN = !!(session && session.user.app_metadata && session.user.app_metadata.role == 'admin');
      if (session && !CLOUD_ADMIN) await CLOUD.auth.signOut();
      if (CLOUD_ADMIN) R = 'admin';
      else if (R == 'admin' || sessionStorage.getItem('ksr_role') == 'admin') {
        R = null;
        sessionStorage.removeItem('ksr_role');
      }
    } catch (e) {
      R = null;
      a.innerHTML = `<div class="container py-5" style="max-width:420px"><div class="card p-4"><h4>Gagal menghubungi Supabase</h4><p class="mb-0">Periksa koneksi internet dan pengaturan Supabase, lalu muat ulang halaman.</p></div></div>`;
      return;
    }
  } else if (CLOUD_CONFIGURED) {
    a.innerHTML = `<div class="container py-5" style="max-width:420px"><div class="card p-4"><h4>Supabase belum siap</h4><p>Pastikan pustaka Supabase berhasil dimuat dan pengaturan di <code>supabase-config.js</code> benar.</p><button class="btn btn-outline-secondary" onclick="location.href='index.html'">Kembali ke Beranda</button></div></div>`;
    return;
  }
  const auth = CLOUD ? null : readDemoAuth();
  if (!CLOUD && auth === false) {
    a.innerHTML = `<div class="container py-5" style="max-width:420px"><div class="card p-4"><h4>Pengaturan password rusak</h4><p>Atur ulang password demo di browser ini.</p><button class="btn btn-outline-danger" onclick="resetDemoPasswords()">Atur Ulang Password</button><button class="btn btn-outline-secondary mt-2" onclick="location.href='index.html'">Kembali ke Beranda</button></div></div>`;
    return;
  }
  if (!R) R = sessionStorage.getItem('ksr_role');
  if (!R || (R != 'admin' && !tn(R))) {
    R = null;
    sessionStorage.removeItem('ksr_role');
    a.innerHTML = `<div class="container py-5" style="max-width:420px"><div class="card p-4"><h4>Login Dashboard</h4><select id="role" class="form-select mb-3" onchange="updateLoginHint()"><option value="admin">Admin Pusat</option>${DB.tenants.map(t => `<option value="${t.id}">Tenant: ${esc(t.name)}</option>`).join('')}</select><div id="admin-email-wrap" hidden><input id="admin-email" type="email" class="form-control mb-3" placeholder="Email Admin Pusat" autocomplete="username"></div><input id="password" type="password" class="form-control mb-3" placeholder="Password" autocomplete="current-password"><p id="login-hint" class="small text-muted mb-2"></p><p id="login-error" class="text-danger small mb-2" role="alert"></p><button id="login-button" class="btn btn-maroon" onclick="login()">Masuk</button><button class="btn btn-outline-secondary w-100 mt-2" onclick="location.href='index.html'">Kembali ke Beranda</button>${CLOUD ? '' : '<button class="btn btn-link btn-sm mt-2" onclick="resetDemoPasswords()">Atur Ulang Password Demo</button>'}</div></div>`;
    updateLoginHint();
    return;
  }
  const tabs = R == 'admin' ? [['orders', 'Pesanan'], ['tenants', 'Tenant'], ['menu', 'Menu & Ketersediaan'], ['pay', 'Pembayaran'], ['queue', 'Antrean']] : [['orders', 'Pesanan Masuk'], ['menu', 'Menu & Harga']];
  if (!tabs.some(t => t[0] == TAB)) TAB = 'orders';
  const oldTabs = a.querySelector('.dashboard-tabs');
  const previousTabScroll = oldTabs ? oldTabs.scrollLeft : 0;
  a.innerHTML = `<div class="container py-3 dashboard-content"><div class="dashboard-header mb-3"><h4>${R == 'admin' ? 'Dashboard Admin' : 'Dashboard ' + esc(tname(R))}</h4><div class="dashboard-actions"><button class="btn btn-outline-secondary btn-sm" onclick="location.href='index.html'">Ke Website</button><button class="btn btn-sm btn-maroon" onclick="logout()">Keluar</button></div></div><div class="dashboard-tabs-wrap"><ul class="nav nav-pills mb-3 dashboard-tabs">${tabs.map(([k, l]) => `<li class="nav-item"><button class="nav-link ${TAB == k ? 'active' : ''}" onclick="TAB='${k}';prender()">${l}</button></li>`).join('')}</ul></div>${({ orders: pOrders, tenants: pTenants, menu: pMenu, pay: pPay, queue: pQueue })[TAB]()}</div>`;
  syncDashboardTabs(ensureActiveTab, previousTabScroll);
}

// Segarkan pesanan masuk otomatis (tidak mengganggu saat sedang mengisi form)
setInterval(() => { if (R && TAB == 'orders' && !/SELECT|INPUT/.test(document.activeElement.tagName)) prender(false); }, 3000);

prender();
