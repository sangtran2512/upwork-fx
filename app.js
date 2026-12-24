'use strict';

/* ------------------------------------------------------------------
   Dữ liệu & hằng số
   ------------------------------------------------------------------ */

const API = 'https://open.er-api.com/v6/latest/USD';
const STORE_KEY = 'tygia.v1';
const CACHE_MS = 6 * 60 * 60 * 1000; // 6 giờ
const FALLBACK_BASE = 26100;

// Màu: brand = màu chính (dùng cho viền khung), accent = màu đối lập.
const PLATFORMS = [
  { id: 'paypal',   name: 'PayPal',   brand: '#0070BA', accent: '#FFC439', spread: 4.2 },
  { id: 'payoneer', name: 'Payoneer', brand: '#FF4800', accent: '#0B3B75', spread: 1.8 },
  { id: 'upwork',   name: 'Upwork',   brand: '#14A800', accent: '#C2185B', spread: 1.5 },
  { id: 'momo',     name: 'MoMo',     brand: '#A50064', accent: '#00875A', spread: 0.6 },
  { id: 'mbbank',   name: 'MB Bank',  brand: '#004A99', accent: '#C2410C', spread: 0.25 },
];

const DEFAULTS = {
  gross: '1000',
  feeUpwork: '15',
  feeCountry: '7.5',
  base: FALLBACK_BASE,
  baseManual: false,
  baseSource: 'Giá lưu sẵn',
  baseUpdated: null,
  fetchedAt: 0,
  manual: {},
  baseline: 'best',
};

/* ------------------------------------------------------------------
   Tiện ích
   ------------------------------------------------------------------ */

const $ = (sel, root = document) => root.querySelector(sel);

const nf0 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const rateFmt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdFmt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

const MINUS = '\u2212';

const TIP_RATE = 'Tỷ giá ước tính từ giá thị trường. Nên kiểm tra trong app trước khi rút.';
const TIP_BASE = 'Tỷ giá lưu sẵn, có thể đã cũ. Bấm “Làm mới tỷ giá” để cập nhật.';

function qMark(text) {
  return `<span class="q" tabindex="0" role="note" data-tip="${text}" aria-label="${text}">?</span>`;
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULTS, manual: {} };
    const saved = JSON.parse(raw);
    return {
      ...DEFAULTS,
      ...saved,
      manual: saved && typeof saved.manual === 'object' && saved.manual ? saved.manual : {},
    };
  } catch {
    return { ...DEFAULTS, manual: {} };
  }
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    /* chế độ riêng tư: bỏ qua */
  }
}

/** Đọc số kiểu Việt Nam: "1.000,5" → 1000.5, "1000.5" → 1000.5, "26.100" → 26100 */
function parseNum(raw) {
  if (raw == null) return NaN;
  let s = String(raw).replace(/[^\d.,-]/g, '');
  if (!s) return NaN;
  const neg = s.startsWith('-');
  s = s.replace(/-/g, '');

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = s.split(',');
    const thousands = parts.length > 2 || (parts[1] && parts[1].length === 3 && parts[0].length > 0);
    s = thousands ? parts.join('') : s.replace(',', '.');
  } else if (hasDot) {
    const parts = s.split('.');
    const thousands = parts.length > 2 || (parts[1] && parts[1].length === 3 && parts[0].length > 0);
    s = thousands ? parts.join('') : s;
  }

  const n = Number(s);
  return Number.isFinite(n) ? (neg ? -n : n) : NaN;
}

/** Số → chữ, chọn màu chữ tương phản cho nền màu. */
function inkFor(hex) {
  const c = String(hex).replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.42 ? '#15130f' : '#ffffff';
}

const vnd = (n) => nf0.format(Math.round(n));

/* ------------------------------------------------------------------
   Tính toán
   ------------------------------------------------------------------ */

function manualRate(id) {
  const m = state.manual[id];
  return typeof m === 'number' && Number.isFinite(m) && m > 0 ? m : null;
}

function autoRate(platform) {
  return state.base * (1 - platform.spread / 100);
}

function calc() {
  const gross = Math.max(0, parseNum(state.gross) || 0);
  const feeUpwork = Math.min(100, Math.max(0, parseNum(state.feeUpwork) || 0));
  const feeCountry = Math.min(100, Math.max(0, parseNum(state.feeCountry) || 0));
  const feePct = Math.min(100, feeUpwork + feeCountry);
  const net = gross * (1 - feePct / 100);

  const rows = PLATFORMS.map((p) => {
    const manual = manualRate(p.id);
    const rate = manual ?? autoRate(p);
    return { p, rate, auto: autoRate(p), manual, vnd: net * rate };
  }).sort((a, b) => b.vnd - a.vnd);

  return { gross, feeUpwork, feeCountry, feePct, net, rows };
}

function baselineOf(data) {
  if (state.baseline === 'market') {
    return { name: 'giá thị trường', vnd: data.net * state.base, isMarket: true };
  }
  if (state.baseline !== 'best') {
    const found = data.rows.find((r) => r.p.id === state.baseline);
    if (found) return found;
  }
  return data.rows[0];
}

/* ------------------------------------------------------------------
   Render
   ------------------------------------------------------------------ */

function render() {
  const data = calc();
  const hasValue = data.gross > 0 && data.net > 0;
  const baseline = baselineOf(data);
  const best = data.rows[0];

  renderSummary(data);
  renderNotes(data, best, hasValue);
  renderCards(data, baseline, best, hasValue);
  renderMatrix(data, hasValue);
  renderMeta(data);
}

function renderSummary(d) {
  $('#s-gross').textContent = '$' + usdFmt.format(d.gross);
  $('#s-fee').textContent = MINUS + '$' + usdFmt.format(d.gross - d.net);
  $('#s-net').textContent = '$' + usdFmt.format(d.net);
  $('#s-feepct').textContent = nf2.format(d.feePct) + '%';
  $('#fee-total').textContent = nf2.format(d.feePct) + '%';
}

function renderNotes(d, best, hasValue) {
  const marketVnd = d.net * state.base;
  const uncertain = !state.baseManual && !state.baseUpdated;
  const tip = uncertain ? ' ' + qMark(TIP_BASE) : '';
  $('#market-note').innerHTML =
    `Giá thị trường <b>${rateFmt.format(state.base)} ₫</b>${tip} — giá dự án ` +
    `<b>${vnd(d.gross * state.base)} ₫</b>, thực nhận <b>${vnd(marketVnd)} ₫</b> sau phí.`;

  const el = $('#insight');
  if (!hasValue || d.rows.length < 2) {
    el.innerHTML = '';
    return;
  }
  const worst = d.rows[d.rows.length - 1];
  const gap = best.vnd - worst.vnd;
  const pct = best.vnd ? (gap / best.vnd) * 100 : 0;
  el.innerHTML =
    `<strong>${best.p.name}</strong> thực nhận nhiều nhất: <strong>${vnd(best.vnd)} ₫</strong>. ` +
    `Nhận qua ${worst.p.name} thay vì ${best.p.name} mất thêm ` +
    `<strong>${vnd(gap)} ₫</strong> (${MINUS}${nf2.format(pct)}%).`;
}

function renderCards(d, baseline, best, hasValue) {
  const html = d.rows
    .map((row, i) => {
      const p = row.p;
      const isBest = hasValue && i === 0;
      const diff = row.vnd - baseline.vnd;
      const pct = baseline.vnd ? (Math.abs(diff) / baseline.vnd) * 100 : 0;

      let delta = '—';
      let deltaClass = '';
      if (hasValue && Math.abs(diff) >= 0.5) {
        delta =
          `${diff > 0 ? '+' : MINUS}${vnd(Math.abs(diff))} ₫ ` +
          `<span class="delta__pct">(${diff > 0 ? '+' : MINUS}${nf2.format(pct)}%)</span>`;
        deltaClass = diff > 0 ? 'delta--up' : 'delta--down';
      }

      const baselineName =
        baseline.isMarket ? 'giá thị trường' : state.baseline === 'best' ? 'tốt nhất' : baseline.p.name;
      const value = vnd(row.vnd);
      const grossVnd = d.gross * row.rate;
      const tip = row.manual ? '' : ' ' + qMark(TIP_RATE);

      return `
        <article class="card" style="--brand:${p.brand};--accent:${p.accent};--accent-ink:${inkFor(p.accent)}">
          <div class="card__head">
            <img class="logo" src="./assets/logos/${p.id}.png" alt="" width="26" height="26" decoding="async" />
            <h3 class="card__name">${p.name}</h3>
            ${isBest ? '<span class="tag">Tốt nhất</span>' : ''}
          </div>
          <div class="card__amount">
            <p class="card__k">Thực nhận</p>
            <p class="card__value${value.length > 11 ? ' is-long' : ''}">${value}<span class="card__cur">₫</span></p>
          </div>
          <dl class="card__meta">
            <div><dt title="Giá dự án quy đổi, chưa trừ phí">Giá dự án</dt><dd>${vnd(grossVnd)} ₫</dd></div>
            <div><dt>Tỷ giá${tip}</dt><dd>${rateFmt.format(row.rate)} ₫</dd></div>
            <div><dt>So với ${baselineName}</dt><dd class="${deltaClass}">${delta}</dd></div>
          </dl>
        </article>`;
    })
    .join('');

  $('#cards').innerHTML = html;
}

function renderMatrix(d, hasValue) {
  const head =
    '<thead><tr><th scope="col">Nền tảng</th>' +
    d.rows
      .map(
        (r) =>
          `<th scope="col"><span class="dot" style="background:${r.p.brand}"></span>${r.p.name}</th>`
      )
      .join('') +
    '</tr></thead>';

  const body =
    '<tbody>' +
    d.rows
      .map((row) => {
        const cells = d.rows
          .map((col) => {
            if (col === row) return '<td class="mirror">—</td>';
            const diff = row.vnd - col.vnd;
            if (!hasValue || Math.abs(diff) < 0.5) return '<td class="mirror">—</td>';
            const cls = diff > 0 ? 'pos' : 'neg';
            const label = (diff > 0 ? '+' : MINUS) + nf0.format(Math.abs(diff));
            return `<td class="${cls}" title="${vnd(diff)} ₫">${label}</td>`;
          })
          .join('');
        return `<tr><th scope="row"><span class="dot" style="background:${row.p.brand}"></span>${row.p.name}</th>${cells}</tr>`;
      })
      .join('') +
    '</tbody>';

  $('#matrix').innerHTML =
    '<caption class="sr-only">Chênh lệch số tiền nhận được giữa từng cặp nền tảng</caption>' + head + body;
}

function renderMeta() {
  const stamp = $('#stamp');
  const footDate = $('#foot-date');
  let label = 'USD → VND';

  if (state.baseManual) {
    label = 'Tỷ giá nhập tay';
    footDate.textContent = 'nhập tay';
  } else if (state.baseUpdated) {
    const day = dateFmt.format(new Date(state.baseUpdated));
    label = 'Tỷ giá ' + day;
    footDate.textContent = day;
  } else {
    footDate.textContent = 'giá lưu sẵn';
  }

  stamp.textContent = label;
  $('#rates-stamp').textContent = `${rateFmt.format(state.base)} ₫/USD`;
  $('#base-q').innerHTML = !state.baseManual && !state.baseUpdated ? qMark(TIP_BASE) : '';
  $('#base-src').textContent = state.baseManual
    ? 'Bạn đang nhập tay tỷ giá thị trường.'
    : state.baseUpdated
      ? `Nguồn: open.er-api.com · ${dateFmt.format(new Date(state.baseUpdated))}`
      : 'Chưa kết nối được tỷ giá trực tuyến, đang dùng giá lưu sẵn.';
}

/* ------------------------------------------------------------------
   Bảng tỷ giá (nhập tay)
   ------------------------------------------------------------------ */

function buildRatesTable() {
  $('#rates-body').innerHTML = PLATFORMS.map(
    (p) => `
      <tr>
        <th scope="row"><span class="dot" style="background:${p.brand}"></span>${p.name}</th>
        <td>
          <input id="rate-${p.id}" data-id="${p.id}" type="text" inputmode="decimal"
                 autocomplete="off" spellcheck="false" aria-label="Tỷ giá ${p.name}" />
        </td>
        <td><span class="spread">${MINUS}${nf2.format(p.spread)}%</span></td>
      </tr>`
  ).join('');
}

function syncRateInputs() {
  const baseEl = $('#base-rate');
  if (document.activeElement !== baseEl) baseEl.value = rateFmt.format(state.base);

  for (const p of PLATFORMS) {
    const el = document.getElementById('rate-' + p.id);
    if (!el || document.activeElement === el) continue;
    const manual = manualRate(p.id);
    el.value = rateFmt.format(manual ?? autoRate(p));
    el.classList.toggle('is-manual', manual != null);
  }
}

/* ------------------------------------------------------------------
   Tỷ giá trực tuyến
   ------------------------------------------------------------------ */

async function refresh({ force = false, announce = false } = {}) {
  const cached = Date.now() - (state.fetchedAt || 0) < CACHE_MS;
  if (!force && (state.baseManual || cached)) {
    render();
    return;
  }

  const btn = $('#refresh');
  const original = btn.textContent;
  if (announce) {
    btn.disabled = true;
    btn.textContent = 'Đang lấy…';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(API, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const rate = Number(data && data.rates && data.rates.VND);
    if (!Number.isFinite(rate) || rate < 1000 || rate > 1000000) throw new Error('bad rate');

    state.base = Math.round(rate * 100) / 100;
    state.baseManual = false;
    state.baseSource = 'open.er-api.com';
    state.baseUpdated = data.time_last_update_unix
      ? data.time_last_update_unix * 1000
      : Date.now();
    state.fetchedAt = Date.now();
    save();
    syncRateInputs();
    render();
  } catch {
    render();
  } finally {
    clearTimeout(timer);
    btn.disabled = false;
    btn.textContent = original;
  }
}

/* ------------------------------------------------------------------
   Sự kiện
   ------------------------------------------------------------------ */

function bind() {
  // Giá dự án + phí: cập nhật trực tiếp khi gõ.
  const bindText = (id, key) => {
    const el = $('#' + id);
    const initial = parseNum(state[key]);
    el.value = Number.isFinite(initial) ? nf2.format(initial) : '';
    el.addEventListener('input', () => {
      state[key] = el.value;
      const raw = el.value.trim();
      el.setAttribute('aria-invalid', raw && !Number.isFinite(parseNum(raw)) ? 'true' : 'false');
      save();
      render();
    });
    el.addEventListener('blur', () => {
      const n = parseNum(el.value);
      if (Number.isFinite(n)) {
        const safe = key === 'gross' ? Math.max(0, n) : Math.min(100, Math.max(0, n));
        el.value = nf2.format(safe);
        state[key] = el.value;
        save();
        render();
      }
    });
    el.addEventListener('focus', () => el.select());
  };

  bindText('gross', 'gross');
  bindText('fee-upwork', 'feeUpwork');
  bindText('fee-country', 'feeCountry');

  // Chọn mốc so sánh.
  const select = $('#baseline');
  const options = [
    { value: 'best', label: 'tốt nhất' },
    ...PLATFORMS.map((p) => ({ value: p.id, label: p.name })),
    { value: 'market', label: 'giá thị trường' },
  ];
  select.innerHTML = options
    .map((o) => `<option value="${o.value}">${o.label}</option>`)
    .join('');
  select.value = options.some((o) => o.value === state.baseline) ? state.baseline : 'best';
  state.baseline = select.value;
  select.addEventListener('change', () => {
    state.baseline = select.value;
    save();
    render();
  });

  // Tỷ giá nhập tay.
  $('#rates-body').addEventListener('input', (event) => {
    const el = event.target.closest('input[data-id]');
    if (!el) return;
    const id = el.dataset.id;
    const raw = el.value.trim();
    const n = parseNum(raw);
    if (!raw || !Number.isFinite(n) || n <= 0) {
      delete state.manual[id];
      save();
      syncRateInputs();
    } else {
      state.manual[id] = n;
      save();
    }
    el.classList.toggle('is-manual', Boolean(raw) && Number.isFinite(n) && n > 0);
    render();
  });

  $('#rates-body').addEventListener('focusin', (event) => {
    if (event.target.matches('input[data-id]')) event.target.select();
  });

  $('#rates-body').addEventListener('focusout', (event) => {
    const el = event.target.closest('input[data-id]');
    if (!el) return;
    const id = el.dataset.id;
    const platform = PLATFORMS.find((p) => p.id === id);
    if (!platform) return;
    if (!el.value.trim()) {
      el.value = rateFmt.format(manualRate(id) ?? autoRate(platform));
    } else {
      const n = parseNum(el.value);
      if (Number.isFinite(n) && n > 0) el.value = rateFmt.format(n);
    }
  });

  $('#base-rate').addEventListener('input', (event) => {
    const n = parseNum(event.target.value);
    if (!Number.isFinite(n) || n < 100) return;
    state.base = n;
    state.baseManual = true;
    state.baseUpdated = null;
    save();
    syncRateInputs();
    render();
  });
  $('#base-rate').addEventListener('focus', (event) => event.target.select());
  $('#base-rate').addEventListener('blur', (event) => {
    const n = parseNum(event.target.value);
    if (Number.isFinite(n) && n >= 100) {
      event.target.value = rateFmt.format(n);
      state.base = n;
      save();
      render();
    }
  });

  $('#refresh').addEventListener('click', () => refresh({ force: true, announce: true }));

  $('#reset-rates').addEventListener('click', () => {
    state.manual = {};
    state.baseManual = false;
    state.baseUpdated = null;
    save();
    syncRateInputs();
    refresh({ force: true, announce: true });
  });

  // Enter không làm tải lại trang.
  $('#calc').addEventListener('submit', (event) => event.preventDefault());
}

/* ------------------------------------------------------------------
   Khởi động
   ------------------------------------------------------------------ */

function init() {
  buildRatesTable();
  bind();
  syncRateInputs();
  render();
  refresh();
}

init();
