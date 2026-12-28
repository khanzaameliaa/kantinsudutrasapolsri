// ===== Data & penyimpanan bersama (dipakai pelanggan, admin, tenant) =====
const K = 'ksr_v1', ETA_MINUTES = 15;
const OPT = window.KSR_CATALOG.options;
const STAGES = ['Menunggu pembayaran', 'Pembayaran berhasil', 'Pesanan diterima', 'Sedang diproses', 'Siap diambil', 'Selesai'];
const D = window.KSR_CATALOG.tenants;
const REMOVED_TENANTS = window.KSR_CATALOG.removedTenantIds;
const CATALOG_VERSION = 10;
const MENU_VERSIONS = { t1: 5, t2: 6, t4: 3, t6: 3, t11: 4 };
const ADDED_TENANTS = ['t11'];
const REMOVED_T1_ITEMS = ['Pindang Salay', 'Pindang Tulang', 'Laksan', 'Lontong Sayur', 'Telur Asin', 'Sate Kerang', 'Kerupuk Emping', 'Sate Hati Ayam'];
const REMOVED_T2_ITEMS = ['Lumpia Beef/Mac Cheese', 'Wonton/Gyoza', 'Lumpia Pisang Coklat (Isi 3)', 'Seblak', 'Tela-Tela', 'Corndog Sosis Moza', 'Pangsit (Isi 3)', 'Salad Buah', 'Hotdog', 'Corndog Full Sosis', 'Tambahan Topping Seblak', 'Kuah Keju Cireng', 'Croffle'];
const REMOVED_T4_ITEMS = ['Paket Komplit Nila Saus Padang'];

function catalogMenu(id, items, version, previousMenu = []) {
  const prefix = version > 1 ? `${id}v${version}m` : `${id}m`;
  return items.map((s, i) => {
    const [name, price, desc, opt] = s.split('|');
    const previous = previousMenu.find(m => m.id == prefix + i)
      || previousMenu.find(m => m.name.trim().toLocaleLowerCase() == name.trim().toLocaleLowerCase());
    const defaultImage = (window.KSR_CATALOG.menuImages[id] || {})[name];
    return {
      id: prefix + i, name, price: +price, desc, opt: opt || '',
      available: previous && typeof previous.available == 'boolean'
        ? previous.available
        : previous && Object.prototype.hasOwnProperty.call(previous, 'stock')
          ? Number(previous.stock) !== 0
          : window.KSR_CATALOG.availableByDefault,
      img: previous && previous.img ? previous.img : defaultImage ? `img/${defaultImage}` : ''
    };
  });
}

function seed() {
  return {
    catalogVersion: CATALOG_VERSION, seq: 0, orders: [],
    tenants: D.map(([id, name, m]) => ({
      id, name, img: window.KSR_CATALOG.tenantImages[id] ? `img/${window.KSR_CATALOG.tenantImages[id]}` : '',
      menu: catalogMenu(id, m, MENU_VERSIONS[id] || 1)
    }))
  };
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(K));
    if (d && d.tenants) {
      let updated = false;
      const storedVersion = d.catalogVersion || 0;
      const activeTenants = d.tenants.filter(tenant => !REMOVED_TENANTS.includes(tenant.id));
      if (activeTenants.length != d.tenants.length) {
        d.tenants = activeTenants;
        updated = true;
      }
      D.forEach(([id, name, items]) => {
        const version = MENU_VERSIONS[id] || 1;
        const tenant = d.tenants.find(t => t.id == id);
        const hasRemovedT1Items = id == 't1' && tenant
          && tenant.menu.some(m => REMOVED_T1_ITEMS.includes(m.name));
        const hasRemovedT2Items = id == 't2' && tenant
          && tenant.menu.some(m => REMOVED_T2_ITEMS.includes(m.name));
        const hasRemovedT4Items = id == 't4' && tenant
          && tenant.menu.some(m => REMOVED_T4_ITEMS.includes(m.name));
        if (storedVersion >= version && !hasRemovedT1Items && !hasRemovedT2Items && !hasRemovedT4Items) return;
        if (!tenant) {
          if (ADDED_TENANTS.includes(id)) {
            d.tenants.push({ id, name, img: '', menu: catalogMenu(id, items, version) });
            updated = true;
          }
          return;
        }
        tenant.name = name;
        tenant.menu = catalogMenu(id, items, version, tenant.menu);
        updated = true;
      });
      d.tenants.forEach(tenant => {
        const defaultTenantImage = window.KSR_CATALOG.tenantImages[tenant.id];
        if (!String(tenant.img || '').trim() && defaultTenantImage) {
          tenant.img = `img/${defaultTenantImage}`;
          updated = true;
        }
        (tenant.menu || []).forEach(menu => {
          const defaultMenuImage = (window.KSR_CATALOG.menuImages[tenant.id] || {})[menu.name];
          if (!String(menu.img || '').trim() && defaultMenuImage) {
            menu.img = `img/${defaultMenuImage}`;
            updated = true;
          }
          if (typeof menu.available == 'boolean') return;
          menu.available = Object.prototype.hasOwnProperty.call(menu, 'stock')
            ? Number(menu.stock) !== 0
            : window.KSR_CATALOG.availableByDefault;
          updated = true;
        });
      });
      if (storedVersion < CATALOG_VERSION) {
        d.catalogVersion = CATALOG_VERSION;
        updated = true;
      }
      (d.orders || []).forEach(o => {
        if (o.paid && !o.paidAt) {
          o.paid = false;
          o.pay = '';
          o.queue = '';
          o.parts.forEach(p => { p.st = 0; });
          updated = true;
        }
      });
      if (updated) localStorage.setItem(K, JSON.stringify(d));
      return d;
    }
  } catch (e) {}
  const s = seed(); localStorage.setItem(K, JSON.stringify(s)); return s;
}
function save() { localStorage.setItem(K, JSON.stringify(DB)); }
let DB = load();

const $ = s => document.querySelector(s);
const rp = n => 'Rp' + Number(n).toLocaleString('id-ID');
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tn = id => DB.tenants.find(t => t.id == id);
const tname = id => (tn(id) ? tn(id).name : 'Tenant');
const item = (tid, mid) => tn(tid) && tn(tid).menu.find(m => m.id == mid);
const isLegacyPhoto = value => /^(data:|https?:\/\/)/i.test(String(value || '').trim());
function photoPath(value, id) {
  const name = String(value || '').trim();
  if (isLegacyPhoto(name)) return '';
  if (!name) return id ? `img/${id}.jpg` : '';
  return /^img\//i.test(name) ? `img/${name.slice(4)}` : `img/${name}`;
}
const ph = (o, c = '') => {
  const src = photoPath(o.img, o.id);
  return `<div class="ph ${c}"><span>${esc(o.name.slice(0, 2).toUpperCase())}</span>${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`;
};
const stOf = o => o.paid ? Math.min(...o.parts.map(p => p.st)) : 0;
const stageBadgeClass = stage => ['bg-warning text-dark', 'bg-success', 'bg-primary', 'bg-warning text-dark', 'bg-info text-dark', 'bg-success'][Math.max(0, Math.min(STAGES.length - 1, Number(stage) || 0))];
function orderTracker(active) {
  return `<div class="order-tracker" role="list">${STAGES.map((stage, i) => {
    const complete = i < active, current = i == active;
    return `<div class="tracker-step${complete ? ' is-complete' : ''}${current ? ' is-current' : ''}" role="listitem"${current ? ' aria-current="step"' : ''}><span class="tracker-marker" aria-hidden="true">${complete ? '✓' : ''}</span><span class="tracker-label">${stage}</span></div>`;
  }).join('')}</div>`;
}
function tenantProgress(active) {
  return `<div class="tenant-tracker" role="img" aria-label="Status: ${STAGES[active]}">${STAGES.map((stage, i) => `<span class="${i <= active ? 'on' : ''}"></span>`).join('')}</div>`;
}
const etaOf = o => o.estimatedReadyAt
  ? new Date(o.estimatedReadyAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  : `sekitar ${ETA_MINUTES} menit`;
function normalizeCloudOrder(order) {
  const createdAt = new Date(order.date);
  return {
    ...order,
    date: Number.isNaN(createdAt.getTime()) ? String(order.date || '') : createdAt.toLocaleString('id-ID'),
    paidAt: order.paidAt || null,
    estimatedReadyAt: order.estimatedReadyAt || null,
    parts: (order.parts || []).map(part => ({
      ...part,
      st: Number(part.st),
      items: Array.isArray(part.items) ? part.items : []
    }))
  };
}

