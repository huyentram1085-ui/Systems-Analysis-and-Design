const app = document.getElementById('app');
const $ = id => document.getElementById(id);

const read = (key, fallback = null) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
// Chuẩn hóa các phiếu từ bản V3 (tiếng Việt) về trạng thái trong SRS và MySQL.
const statusMap = { 'Đã xác nhận':'CONFIRMED','Đang sử dụng':'CHECKED_IN','Đã hủy':'CANCELLED','Không đến':'NO_SHOW','Đã hoàn tất':'COMPLETED' };
const statusName = { CONFIRMED:'Đã xác nhận', CHECKED_IN:'Đã nhận bàn', CANCELLED:'Đã hủy', NO_SHOW:'Khách không đến', COMPLETED:'Đã hoàn tất' };
const statusCode = value => statusMap[value] || value || 'CONFIRMED';
const statusLabel = value => statusName[statusCode(value)] || String(value || 'Không rõ');
// V8: Token QR mới gọn: SQ- + 12 ký tự base32 (~60-bit ngẫu nhiên).
// Đây là mức tiện dụng cho bản demo; Backend cần cấp token đủ mạnh,
// kiểm soát tốc độ thử mã, kiểm tra trạng thái và thời gian để bảo vệ QR.
const QR_ALPHABET_V8 = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const QR_TOKEN_FORMAT_V8 = /^SQ-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/;
const issuedQrTokensV8 = new Set();
const isCompactQrToken = value => QR_TOKEN_FORMAT_V8.test(String(value || ''));
function generateQrToken() {
  const existing = read('demoBookings', []);
  const used = new Set(Array.isArray(existing) ? existing.map(b => b && b.qrToken).filter(Boolean) : []);
  const latest = read('lastBooking');
  if (latest?.qrToken) used.add(latest.qrToken);
  for (let trial = 0; trial < 30; trial++) {
    const bytes = new Uint8Array(12);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      // Fallback chỉ cho demo ở môi trường không hỗ trợ Web Crypto.
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    const token = 'SQ-' + Array.from(bytes, value => QR_ALPHABET_V8[value & 31]).join('');
    if (!used.has(token) && !issuedQrTokensV8.has(token)) {
      issuedQrTokensV8.add(token);
      return token;
    }
  }
  throw new Error('Không thể cấp token QR không trùng. Vui lòng thử lại.');
}
const bookings = () => read('demoBookings', []).map(item => ({ ...item, status: statusCode(item.status) }));
const setBookings = data => write('demoBookings', data.map(item => ({ ...item, status: statusCode(item.status) })));
// Tự nâng cấp các phiếu demo đã tạo ở V3 để vẫn dùng được sau khi cập nhật.
const legacyBookings = read('demoBookings', []);
if (Array.isArray(legacyBookings) && legacyBookings.some(b => !b.qrToken || statusMap[b.status])) {
  setBookings(legacyBookings.map(b => ({ ...b, qrToken: b.qrToken || generateQrToken() })));
}
// V5: tách đọc trạng thái màn hình thành công theo từng tab; tránh mở lại phiếu cũ từ URL.
const readSession = (key, fallback = null) => {
  try { return JSON.parse(sessionStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
};
const writeSession = (key, data) => sessionStorage.setItem(key, JSON.stringify(data));
const localISODate = (daysFromToday = 0) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysFromToday);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
// Kiểm tra ngày thực sự tồn tại (ví dụ 30/02 không hợp lệ), theo múi giờ máy người dùng.
const parseReservationTimestamp = (date, time) => {
  if (typeof date !== 'string' || typeof time !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return NaN;
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || day < 1 || day > 31) return NaN;
  const d = new Date(year, month - 1, day, hour, minute);
  if (d.getFullYear() !== year || d.getMonth()+1 !== month || d.getDate() !== day ||
      d.getHours() !== hour || d.getMinutes() !== minute) return NaN;
  return d.getTime();
};
const HOUR = 60*60*1000;
const BOOKING_LENGTH = 120*60*1000;
const MIN_LEAD = 2*HOUR;
const MAX_LEAD = 30*24*HOUR;
const SELF_SERVICE_CUTOFF = HOUR;
const CHECKIN_WINDOW = 15*60*1000;
const NO_SHOW_GRACE = 15*60*1000;
const appointmentOf = booking => new Date(parseReservationTimestamp(booking.date, booking.time));
const validReservationTime = (date,time) => {
  const t = parseReservationTimestamp(date,time);
  return Number.isFinite(t) && t >= Date.now()+MIN_LEAD && t <= Date.now()+MAX_LEAD;
};
const isConfirmed = booking => !!booking && statusCode(booking.status)==='CONFIRMED';
const selfServiceError = booking => {
  if (!booking) return 'Vui lòng tra cứu đúng mã phiếu và số điện thoại trước.';
  if (!isConfirmed(booking)) return 'Chỉ phiếu đã xác nhận mới được tự đổi hoặc hủy.';
  const t = appointmentOf(booking).getTime();
  if (!Number.isFinite(t)) return 'Ngày giờ của phiếu không hợp lệ.';
  if (t-Date.now() < SELF_SERVICE_CUTOFF) return 'Đã quá thời hạn tự đổi/hủy (còn dưới 60 phút). Vui lòng liên hệ trực tiếp nhà hàng.';
  return '';
};
// V9: Bản QR CÔNG KHAI mã hóa chính xác mã đặt bàn đã in trên phiếu.
// Ví dụ SORA-T1-0003. Không còn hiển thị token SQ-... cho khách.
// Dữ liệu token cũ vẫn được GIỮ để các QR đã lưu từ V4–V8 có thể check-in trong demo.
// Cảnh báo: mã đặt bàn tuần tự dễ đoán; đây là nhận diện phiếu, KHÔNG phải chứng thực bí mật.
const qrPayloadForBooking = booking => String(booking?.id || '').trim().toUpperCase();
const qrHtml = code => {
  const payload = String(code || '').trim().toUpperCase();
  if (!payload || typeof SoraQR === 'undefined') return '<p class="small">Chưa có mã QR cho phiếu này.</p>';
  return `<div class="sora-qr-code-block"><div class="qr-actual" role="img" aria-label="Mã QR đặt bàn ${escapeHtml(payload)}">${SoraQR.svg(payload)}</div><p class="sora-qr-code-caption">Mã khi quét QR: <strong>${escapeHtml(payload)}</strong></p></div>`;
};

const current = () => read('currentUser');
// Ghi chú: phân quyền ở đây chỉ để MÔ PHỎNG UI. Backend phải xác thực và phân quyền thật.
const isManager = () => current()?.role === 'manager';
const isInternal = () => ['staff', 'manager'].includes(current()?.role);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const defaultAreas = [
  { name: 'Tầng 1', description: 'Không gian tiếp khách tại tầng 1', status: 'ACTIVE' },
  { name: 'Tầng 2', description: 'Không gian dùng bữa tại tầng 2', status: 'ACTIVE' },
  { name: 'Sân thượng', description: 'Khu vực sân thượng', status: 'ACTIVE' }
];
// Chuyển dữ liệu V3/V4/V5 sang tên khu vực đã thống nhất theo UC08.
// KHÔNG xóa phiếu và KHÔNG đổi mã bàn/phiếu cũ; thao tác idempotent.
const legacyAreaMapV6 = { 'Trong nhà':'Tầng 1', 'Ngoài trời':'Tầng 2', 'Phòng riêng':'Sân thượng' };
const migrateAreaNameV6 = area => legacyAreaMapV6[area] || area;
function migrateAreaDataV6() {
  const oldAreas = read('soraAreasV3');
  if (Array.isArray(oldAreas)) {
    const updated = [];
    oldAreas.forEach(a => {
      if (!a || typeof a.name !== 'string') return;
      const next = { ...a, name:migrateAreaNameV6(a.name) };
      const exists = updated.find(x=>x.name===next.name);
      if (!exists) updated.push(next);
      // Giữ bản ghi theo tên mới nếu đã tồn tại, tránh tạo hai khu vực trùng tên.
      else if (a.name === next.name) Object.assign(exists,next);
    });
    if (JSON.stringify(updated)!==JSON.stringify(oldAreas)) write('soraAreasV3',updated);
  }
  const oldTables = read('soraTablesV3');
  if (Array.isArray(oldTables)) {
    const updated = oldTables.map(t => t && ({...t,area:migrateAreaNameV6(t.area)}));
    if (JSON.stringify(updated)!==JSON.stringify(oldTables)) write('soraTablesV3',updated);
  }
  for (const key of ['demoBookings','lastBooking','bookingSearch']) {
    const data = read(key);
    if (Array.isArray(data)) {
      const next = data.map(b=>b && typeof b === 'object' ? {...b,area:migrateAreaNameV6(b.area)} : b);
      if (JSON.stringify(next)!==JSON.stringify(data)) write(key,next);
    } else if (data && typeof data === 'object' && data.area) {
      const newArea = migrateAreaNameV6(data.area);
      if (data.area !== newArea) write(key,{...data,area:newArea});
    }
  }
  const layoutArea = read('layoutArea');
  if (typeof layoutArea==='string' && layoutArea!==migrateAreaNameV6(layoutArea)) write('layoutArea',migrateAreaNameV6(layoutArea));
}
migrateAreaDataV6();
// V7: Mã TRA CỨU có định dạng SORA-T1-0001 / SORA-T2-0001 / SORA-ST-0001.
// 0001 là số thứ tự PHIẾU ĐẶT ở khu vực khi tạo, KHÔNG phải mã/số của bàn vật lý.
// Giữ mã không đổi khi đổi bàn, kể cả đổi tầng, để khách vẫn tra cứu bằng mã đã nhận.
// V9: QR hiển thị chính mã phiếu; token ngẫu nhiên cũ chỉ giữ để hỗ trợ check-in legacy.
// Mã tuần tự không bảo mật: Backend phải xác thực và bổ sung kiểm tra chống giả mạo.
const BOOKING_SEQ_KEY_V7 = 'soraBookingSequencesV7';
const bookingAreaPrefix = area => ({'Tầng 1':'T1','Tầng 2':'T2','Sân thượng':'ST'})[area] || 'KV';
function generateBookingCode(area) {
  const prefix = bookingAreaPrefix(area);
  const counters = read(BOOKING_SEQ_KEY_V7, {});
  const seqs = counters && typeof counters === 'object' && !Array.isArray(counters) ? counters : {};
  const used = new Set(bookings().map(b=>String(b.id || '').toUpperCase()));
  const last = read('lastBooking');
  if (last?.id) used.add(String(last.id).toUpperCase());
  // Khôi phục tiếp dãy khi mở một trình duyệt đã có phiếu theo định dạng V7.
  let maximum = Number.isSafeInteger(seqs[prefix]) && seqs[prefix] >= 0 ? seqs[prefix] : 0;
  const pattern = new RegExp('^SORA-' + prefix + '-(\\d{4})$', 'i');
  for (const id of used) {
    const match = id.match(pattern);
    if (match) maximum = Math.max(maximum, Number(match[1]));
  }
  for (let value=maximum+1; value<=9999; value++) {
    const code = `SORA-${prefix}-${String(value).padStart(4, '0')}`;
    if (used.has(code)) continue;
    write(BOOKING_SEQ_KEY_V7, {...seqs, [prefix]:value});
    return code;
  }
  throw new Error(`Dãy số phiếu khu vực ${prefix} đã hết (9999). Cần Backend cấp mã mới.`);
}
// Chỉ hiện mã nhập tay nếu khách chủ động mở phần dự phòng; mặc định đóng.
const qrTestTokenDetails = token => `<details class="sora-qr-test-details"><summary>Mã QR dự phòng · Nhấn để xem khi cần</summary>
  <p>Dùng để nhân viên nhập thủ công khi không quét được QR. Mã này khác mã đặt bàn.</p>
  <code>${escapeHtml(token || '—')}</code></details>`;
// Phiếu V7 và trước đó giữ QR cũ để tránh âm thầm vô hiệu hóa mã đã lưu.
// Chỉ cấp lại QR gọn khi khách chủ động nhấn nút sau xác minh phiếu.
const compactQrRenewAction = booking => booking && isConfirmed(booking) && !isCompactQrToken(booking.qrToken)
  ? `<button type="button" class="sora-qr-renew" onclick="renewCompactQrToken('${escapeHtml(booking.id)}')">ĐỔI SANG MÃ QR NGẮN (DEMO)</button>` : '';
function renewCompactQrToken(id) {
  const booking = bookings().find(b => b.id === id);
  if (!booking || !isConfirmed(booking)) { alert('Không thể đổi QR của phiếu không hợp lệ hoặc đã xử lý.'); return; }
  const ticket = readSession('soraSuccessTicket');
  const isRecentSuccess = ticket && ticket.id === id && Number.isFinite(ticket.at) &&
    Date.now() >= ticket.at && Date.now()-ticket.at < 20*60*1000;
  const verified = getLookupBooking();
  const isVerifiedLookup = !!verified && verified.id === id;
  if (!isRecentSuccess && !isVerifiedLookup) { alert('Vui lòng tra cứu bằng mã đặt bàn và số điện thoại trước khi đổi QR.'); return; }
  if (isCompactQrToken(booking.qrToken)) { alert('Phiếu đã sử dụng mã QR ngắn.'); return; }
  if (!confirm('Cấp QR mới ngắn hơn? QR cũ sẽ KHÔNG CÒN DÙNG ĐƯỢC. Mã đặt bàn và thông tin phiếu vẫn giữ nguyên.')) return;
  const updated = {...booking, qrToken:generateQrToken()};
  setBookings(bookings().map(b => b.id===id ? updated : b));
  const last=read('lastBooking');
  if (last?.id===id) write('lastBooking',updated);
  if (isRecentSuccess && location.pathname.endsWith('/success.html')) render();
  else if (isVerifiedLookup && $('lookup-result')) lookupBookingAfterCancel(id);
}
const getAreas = () => read('soraAreasV3', defaultAreas);
const saveAreas = list => write('soraAreasV3', list);
const activeAreaNames = () => getAreas().filter(a => a.status === 'ACTIVE').map(a => a.name);
const isTableActive = t => !!t && (t.status || 'ACTIVE') === 'ACTIVE' && activeAreaNames().includes(t.area);
const areaOptions = (selected = '') => activeAreaNames().map(name =>
  `<option value="${escapeHtml(name)}" ${name === selected ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('');

let selectedBookingId = null;
let layoutSelectedTables = read('layoutSelectedTables', []);

// Mỗi khu vực có 12 bàn riêng; giữ N/T/R để không làm hỏng tham chiếu trong phiếu cũ.
const tableCapacities = [2, 2, 2, 4, 4, 4, 6, 6, 6, 8, 8, 8];
const defaultTables = [
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `N${String(i + 1).padStart(2, '0')}`,
    capacity: tableCapacities[i], area: 'Tầng 1'
  })),
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `T${String(i + 1).padStart(2, '0')}`,
    capacity: tableCapacities[i], area: 'Tầng 2'
  })),
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `R${String(i + 1).padStart(2, '0')}`,
    capacity: tableCapacities[i], area: 'Sân thượng'
  }))
];

// Danh mục bàn có thể chỉnh trong giao diện Quản lý; lưu cục bộ để demo.
const savedTablesV3 = read('soraTablesV3');
const initialTables = Array.isArray(savedTablesV3) && savedTablesV3.length
  ? savedTablesV3.map(t => ({ ...t, status: t.status || 'ACTIVE' }))
  : defaultTables.map(t => ({ ...t, status: 'ACTIVE' }));
const saveTablesCatalog = () => write('soraTablesV3', initialTables);

const pageFiles = {
  home: 'home.html', login: 'login.html', search: 'booking.html',
  tables: 'table-map.html', form: 'reservation.html', success: 'success.html',
  lookup: 'lookup.html', staff: 'management.html', checkin: 'checkin.html', layout: 'layout.html',
  admin: 'admin.html', catalog: 'catalog.html'
};

// Chuyển trang trong cùng thư mục pages, không phụ thuộc trang hiện tại.
const go = page => {
  const file = pageFiles[page] || pageFiles.home;
  location.href = new URL(file, location.href).href;
};

const button = (text, action, cls = 'btn') =>
  `<button class="${cls}" type="button" onclick="${String(action).replace(/&/g, '&amp;').replace(/\"/g, '&quot;')}">${text}</button>`;

const brandHeader = (dark = false) => `
  <header class="sora-header ${dark ? 'on-dark' : ''}">
    <div class="sora-nav-wrap">
      <a class="sora-brand" href="home.html" aria-label="SORA SUSHI - Trang chủ"><span class="sora-brand-symbol">空</span><span class="sora-brand-copy"><strong>SORA</strong><small>SUSHI · JAPANESE DINING</small></span></a>
      <nav class="sora-navigation" id="sora-menu" aria-label="Điều hướng chính">
        <a href="home.html">Trang chủ</a>
        <a href="home.html#story">Câu chuyện</a>
        <a href="home.html#signature">Món đặc trưng</a>
        <a href="home.html#space">Không gian</a>
        <button type="button" onclick="go('lookup')">Tra cứu</button>
        <button type="button" onclick="go('login')">Đăng nhập nội bộ</button>
      </nav>
      <div class="sora-nav-actions">
        <button type="button" class="sora-nav-reserve" onclick="go('search')">Đặt bàn <span aria-hidden="true">↗</span></button>
        <button class="sora-menu-toggle" aria-label="Mở menu" aria-expanded="false" aria-controls="sora-menu" onclick="toggleSoraMenu(this)"><span></span><span></span><span></span></button>
      </div>
    </div>
  </header>`;

const brandFooter = () => `
  <footer class="sora-footer">
    <div class="sora-footer-inner">
      <div><div class="sora-footer-logo">空 <b>SORA SUSHI</b></div><p>Ẩm thực Nhật Bản trong một không gian tinh giản. Mỗi cuộc hẹn bắt đầu bằng một chỗ ngồi được chuẩn bị chu đáo.</p></div>
      <div><h3>Khám phá</h3><a href="home.html#story">Giới thiệu</a><a href="home.html#signature">Món nổi bật</a><a href="home.html#space">Không gian</a></div>
      <div><h3>Hỗ trợ đặt bàn</h3><button onclick="go('search')">Tìm bàn</button><button onclick="go('lookup')">Tra cứu / đổi / hủy</button><button onclick="go('login')">Đăng nhập nội bộ</button></div>
    </div>
    <div class="sora-footer-bottom"><span>© SORA SUSHI · Đồ án mô phỏng SAD 2026</span><span>Website demo · Không tiếp nhận đặt bàn thực tế</span></div>
  </footer>`;

function toggleSoraMenu(button) {
  const menu = document.getElementById('sora-menu');
  if (!menu) return;
  const open = menu.classList.toggle('is-open');
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
}

const customerShell = content => `
  ${brandHeader()}
  <main class="customer-page">
    <div class="customer-screen">${content}</div>
  </main>
  ${brandFooter()}
`;


function render() {
  const filename = location.pathname.split('/').pop() || 'home.html';
  let page = filename.replace(/\.html?$/i, '') || 'home';
  const aliases = {
    index: 'home', booking: 'search', 'table-map': 'tables',
    reservation: 'form', management: 'staff'
  };
  page = aliases[page] || page;

  const user = current();

  // Chặn điều hướng giao diện; quyền thật phải được kiểm tra ở Backend.
  if (['staff', 'layout', 'checkin', 'admin', 'catalog'].includes(page) && !isInternal()) {
    go('login');
    return;
  }
  if (['admin', 'catalog'].includes(page) && !isManager()) {
    go('staff');
    return;
  }

  // Đường dẫn /pages/admin.html cũ được chuyển về danh mục; không còn Dashboard riêng.
  if (page === 'admin') { go('catalog'); return; }

  const views = {
    home: homePage, login: loginPage, search: searchPage,
    tables: tablesPage, form: formPage, success: successPage,
    lookup: lookupPage, staff: staffPage, checkin: checkinPage, layout: layoutPage,
    catalog: catalogPage
  };

  app.innerHTML = (views[page] || homePage)();
}

/* TRANG CHỦ */
function homePage() {
  const dishes = [
    { name: 'Sushi tuyển chọn', jp: 'SIGNATURE NIGIRI', desc: 'Vị biển tươi mới trên từng phần cơm sushi vừa vặn.', img: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=900&q=85' },
    { name: 'Sashimi tinh tuyển', jp: 'FRESH SASHIMI', desc: 'Tinh giản trong cách trình bày, trọn vẹn trong hương vị.', img: 'https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&w=900&q=85' },
    { name: 'Maki đặc trưng', jp: 'CHEF’S ROLL', desc: 'Sự cân bằng giữa nguyên liệu, kết cấu và cảm xúc.', img: 'https://images.unsplash.com/photo-1611143669185-af224c5e3252?auto=format&fit=crop&w=900&q=85' }
  ];
  return `
    ${brandHeader(true)}
    <main class="sora-home">
      <section class="sora-hero" id="top">
        <div class="sora-hero-visual" role="img" aria-label="Đĩa sushi Nhật Bản được trình bày tinh tế"></div>
        <div class="sora-hero-shade"></div>
        <div class="sora-hero-inner">
          <div class="sora-eyebrow sora-eyebrow-light"><span class="sora-eyebrow-line"></span> THE ART OF JAPANESE DINING</div>
          <h1>Hương vị Nhật Bản.<br><em>Khoảnh khắc của bạn.</em></h1>
          <p>Mỗi bữa ăn là một câu chuyện. Hãy để SORA chuẩn bị không gian và chỗ ngồi lý tưởng cho lần gặp gỡ tiếp theo.</p>
          <div class="sora-hero-actions">
            <button class="sora-btn sora-btn-accent" onclick="go('search')">Khám phá bàn trống <span aria-hidden="true">↗</span></button>
            <a class="sora-hero-link" href="#story">Tìm hiểu SORA <span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <div class="sora-hero-side">静けさ · HƯƠNG VỊ TRONG SỰ TINH TẾ</div>
        <div class="sora-hero-bottom"><span>01 / 04 · SORA EXPERIENCE</span><span>Cuộn để khám phá <span aria-hidden="true">↓</span></span></div>
      </section>

      <section class="sora-intro sora-section" id="story">
        <div class="sora-intro-label"><span class="sora-mini-jp">私たちの物語</span><span class="sora-section-index">01 — OUR STORY</span></div>
        <div class="sora-intro-content">
          <span class="sora-overline">TỪ SỰ TINH GIẢN ĐẾN TRẢI NGHIỆM</span>
          <h2>Một khoảng lặng giữa<br><em>nhịp sống thường ngày.</em></h2>
          <p>SORA SUSHI được hình dung như một không gian ẩm thực Nhật hiện đại, nơi chất lượng bữa ăn hòa cùng cảm giác thư thái. Thiết kế tinh giản để mỗi cuộc gặp gỡ đều trở nên đáng nhớ.</p>
          <div class="sora-facts"><div><strong>01</strong><span>Trải nghiệm đặt bàn trực tuyến</span></div><div><strong>03</strong><span>Khu vực chỗ ngồi lựa chọn</span></div><div><strong>36</strong><span>Bàn mẫu trong hệ thống</span></div></div>
          <button class="sora-text-link" onclick="go('search')">Chọn chỗ ngồi phù hợp <span aria-hidden="true">↗</span></button>
        </div>
        <div class="sora-intro-photo" aria-label="Không gian nhà hàng phong cách Nhật"><span class="sora-photo-label">SORA / THE DINING SPACE</span></div>
      </section>

      <section class="sora-menu-section sora-section" id="signature">
        <div class="sora-section-head"><div><span class="sora-overline">02 — SIGNATURE SELECTION</span><h2>Nghệ thuật trên <em>từng đĩa nhỏ.</em></h2></div><p>Một vài cảm hứng ẩm thực tạo nên tinh thần SORA. Đây là nội dung giới thiệu minh họa cho nhà hàng giả định của đồ án.</p></div>
        <div class="sora-dishes">
          ${dishes.map((dish, i) => `<article class="sora-dish"><div class="sora-dish-photo"><img src="${dish.img}" alt="${dish.name}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'"><span>0${i + 1}</span></div><div class="sora-dish-details"><span>${dish.jp}</span><h3>${dish.name}</h3><p>${dish.desc}</p></div></article>`).join('')}
        </div>
      </section>

      <section class="sora-space sora-section" id="space">
        <div class="sora-space-art"><div class="sora-space-caption">SPACE / WARMTH / STILLNESS</div></div>
        <div class="sora-space-content"><span class="sora-overline">03 — OUR ATMOSPHERE</span><h2>Gặp gỡ trong<br><em>không gian của riêng bạn.</em></h2><p>Khám phá Tầng 1, Tầng 2 và Sân thượng; xem sức chứa và tình trạng bàn theo thời điểm mong muốn trước khi xác nhận.</p><div class="sora-space-tags"><span>Tầng 1</span><span>Tầng 2</span><span>Sân thượng</span></div><button class="sora-btn sora-btn-dark" onclick="go('search')">Xem sơ đồ bàn <span aria-hidden="true">↗</span></button></div>
      </section>

      <section class="sora-how sora-section" id="how"><div class="sora-section-head"><div><span class="sora-overline">04 — RESERVATION JOURNEY</span><h2>Một chỗ ngồi, <em>ba bước đơn giản.</em></h2></div></div><div class="sora-steps"><article><b>01</b><h3>Chọn thời điểm</h3><p>Nhập ngày, giờ đến, số lượng khách và khu vực mong muốn.</p></article><article><b>02</b><h3>Khám phá bàn</h3><p>Xem các bàn phù hợp với sức chứa và chọn vị trí ưng ý.</p></article><article><b>03</b><h3>Nhận xác nhận</h3><p>Nhập thông tin liên hệ và lưu mã đặt bàn để tra cứu.</p></article></div></section>

      <section class="sora-last-cta"><span class="sora-overline">YOUR TABLE AWAITS</span><h2>Hẹn một buổi tối<br><em>thật đáng nhớ.</em></h2><p>Bắt đầu hành trình trải nghiệm ẩm thực Nhật Bản của bạn ngay hôm nay.</p><div><button class="sora-btn sora-btn-light" onclick="go('search')">Đặt bàn ngay <span aria-hidden="true">↗</span></button><button class="sora-link-ghost" onclick="go('lookup')">Tra cứu đặt bàn</button></div></section>
      <section class="sora-disclaimer" aria-label="Thông tin đồ án">SORA SUSHI là thương hiệu giả định phục vụ bài tiểu luận Phân tích thiết kế hệ thống (SAD). Hình ảnh ẩm thực và không gian chỉ mang tính minh họa; website chưa nhận đặt bàn thực tế.</section>
    </main>
    ${brandFooter()}
  `;
}

/* ĐĂNG NHẬP */
function loginPage() {
  return `
    <main class="login-page">
      <section class="login-card">
        <div class="sora-login-mark"><span>空</span><strong>SORA SUSHI</strong></div>
        <span class="login-caption">KHU VỰC NỘI BỘ · INTERNAL ACCESS</span>
        <h1>ĐĂNG NHẬP</h1>
        <p class="login-description">Dành cho <strong>Nhân viên</strong> và <strong>Quản lý</strong> nhà hàng.</p>
        <form onsubmit="login(event)">
          <div class="field">
            <label for="username">Tên đăng nhập</label>
            <input id="username" placeholder="Nhập tên đăng nhập" autocomplete="username" required>
          </div>
          <div class="field">
            <label for="password">Mật khẩu</label>
            <input id="password" type="password" placeholder="Nhập mật khẩu" autocomplete="current-password" required>
          </div>
          <p id="login-error" class="error" role="alert" aria-live="polite"></p>
          <button class="btn login-submit" type="submit">ĐĂNG NHẬP</button>
          <button class="back-link" type="button" onclick="go('home')">VỀ TRANG CHỦ</button>
        </form>
      </section>
    </main>
  `;
}

function login(event) {
  event.preventDefault();
  const username = $('username').value.trim();
  const role = username === 'nhanvien' ? 'staff' : username === 'quanly' ? 'manager' : null;
  const password = $('password').value;
  const valid = !!role && password === '123456';

  if (!valid) {
    $('login-error').textContent = 'Tên đăng nhập hoặc mật khẩu không chính xác.';
    return;
  }
  write('currentUser', { role, username });
  go(role === 'staff' ? 'staff' : 'catalog');
}

/* UI-01 - TÌM BÀN */
function searchPage() {
  return customerShell(`
    <div class="sora-booking-intro"><span class="sora-overline">YOUR RESERVATION</span><h2>Một chỗ ngồi dành riêng cho <em>bạn.</em></h2><p>Chọn thời gian và khu vực phù hợp. Những chỗ ngồi còn trống sẽ được hiển thị ở bước tiếp theo.</p><div class="sora-booking-photo" aria-hidden="true"></div></div>
    <div class="sora-booking-fields">
    <div class="page-kicker">BẮT ĐẦU ĐẶT BÀN · BƯỚC 1/4</div>
    <h1 class="screen-title">ĐẶT BÀN NHÀ HÀNG</h1>
    <p class="screen-subtitle">Vui lòng chọn thông tin đặt bàn</p>
    <div class="figma-form">
      <div class="field"><label for="date">Chọn ngày</label><input id="date" type="date" min="${localISODate()}" max="${localISODate(30)}"></div>
      <div class="field"><label for="time">Chọn giờ</label><input id="time" type="time" value="18:00"></div>
      <div class="field"><label for="guests">Số người</label><input id="guests" type="number" min="1" max="50" step="1" placeholder="Nhập số người"></div>
      <div class="field"><label for="area">Chọn khu vực</label><select id="area"><option value="Tất cả khu vực">Tất cả khu vực</option>${areaOptions()}</select></div>
      <p id="search-error" class="error"></p>
      ${button('TÌM BÀN', 'saveSearch()', 'btn btn-full')}
    </div>
    <p class="sora-booking-note">Đặt trước ít nhất 2 giờ và tối đa 30 ngày. Mỗi lượt giữ bàn 120 phút. Khách tự chọn một bàn; nhóm đông cần nhân viên hỗ trợ bố trí/ghép bàn, hiện chưa có chức năng gửi yêu cầu nhóm đông trực tuyến.</p>
    <button class="back-link" type="button" onclick="go('home')">VỀ TRANG CHỦ</button>
    </div>
  `);
}

function saveSearch() {
  const data = {
    date: $('date').value, time: $('time').value,
    guests: Number($('guests').value), area: $('area').value
  };
  if (!data.date || !data.time || !Number.isInteger(data.guests) || data.guests < 1 || data.guests > 50) {
    $('search-error').textContent = 'Vui lòng nhập đầy đủ thông tin và số khách từ 1 đến 50. Với đoàn đông, nhân viên sẽ cần hỗ trợ ghép bàn.';
    return;
  }
  if (!validReservationTime(data.date,data.time)) {
    $('search-error').textContent = 'Theo quy định của nhà hàng, bạn cần đặt trước ít nhất 2 giờ và không quá 30 ngày.';
    return;
  }
  write('bookingSearch', data);
  localStorage.removeItem('selectedTable');
  go('tables');
}

/* UI-02 - SƠ ĐỒ BÀN */
function tablesPage() {
  const search = read('bookingSearch', {});
  if (!validReservationTime(search.date, search.time) || !Number.isInteger(Number(search.guests)) || Number(search.guests) < 1) {
    go('search'); return '';
  }
  const selected = read('selectedTable');
  const rows = initialTables.filter(table => activeAreaNames().includes(table.area) && (search.area === 'Tất cả khu vực' || !search.area || table.area === search.area)).map(table => ({
    ...table,
    taken: isTableConflicted(table.id, { date: search.date, time: search.time }),
    tooSmall: table.capacity < Number(search.guests), unavailable: !isTableActive(table)
  }));
  const freeCount = rows.filter(t => !t.taken && !t.tooSmall && !t.unavailable).length;
  const maxSingleTable = Math.max(0, ...rows.filter(isTableActive).map(t => t.capacity));
  return customerShell(`
    <div class="page-kicker">BƯỚC 2 / 4</div><h1 class="screen-title">CHỌN BÀN</h1>
    <p class="screen-subtitle">${escapeHtml(search.date)} · ${escapeHtml(search.time)} · ${Number(search.guests)} khách · ${escapeHtml(search.area || 'Tất cả khu vực')}</p>
    <div class="sora-table-legend" aria-label="Chú thích trạng thái"><span><i class="legend-available"></i>Có thể chọn</span><span><i class="legend-selected"></i>Đang chọn</span><span><i class="legend-reserved"></i>Đã đặt</span><span><i class="legend-disabled"></i>Bảo trì / Không phù hợp</span></div>
    ${freeCount === 0 ? `<div class="sora-empty-state" role="status"><strong>Hiện không có bàn đơn phù hợp.</strong><p>${Number(search.guests) > maxSingleTable ? 'Số khách vượt sức chứa của các bàn đơn trong khu vực này. Theo FR06, nhân viên có thể hỗ trợ bố trí/ghép nhiều bàn; bản demo chưa hỗ trợ khách tạo phiếu chờ ghép bàn trực tuyến.' : 'Vui lòng thay đổi thời gian, số khách hoặc khu vực.'}</p><button class="btn btn-outline" type="button" onclick="go('search')">THAY ĐỔI TÌM KIẾM</button></div>` : `<p class="sora-find-count">Có <strong>${freeCount}</strong> bàn phù hợp để lựa chọn.</p>`}
    <div class="table-map-figma">
      ${rows.map(table => `<button type="button" class="table-figma ${table.taken ? 'reserved' : ''} ${table.tooSmall ? 'too-small' : ''} ${table.unavailable ? 'unavailable' : ''} ${selected === table.id ? 'selected' : ''}" ${(table.taken || table.tooSmall || table.unavailable) ? 'disabled' : `onclick="chooseTable('${table.id}')"`} aria-pressed="${selected === table.id}"><strong>${escapeHtml(table.id)}</strong><small>${table.capacity} người</small><small>${table.unavailable ? (table.status === 'MAINTENANCE' ? 'Bảo trì' : 'Tạm ngưng') : table.taken ? 'Đã đặt' : table.tooSmall ? 'Không đủ chỗ' : 'Có thể chọn'}</small></button>`).join('')}
    </div>
    <section class="figma-info table-detail"><h3>THÔNG TIN BÀN ĐÃ CHỌN</h3><p>Mã bàn: <b>${escapeHtml(selected || 'Chưa chọn')}</b></p><p>Sức chứa: <b>${selected ? (initialTables.find(t => t.id === selected)?.capacity || '—') + ' người' : '—'}</b></p><p>Khu vực: <b>${selected ? escapeHtml(initialTables.find(t => t.id === selected)?.area || '—') : '—'}</b></p></section>
    ${button('TIẾP TỤC', 'goForm()', 'btn btn-full')}
    <button class="back-link" type="button" onclick="go('search')">QUAY LẠI</button>
  `);
}

function chooseTable(id) {
  const table = initialTables.find(item => item.id === id);
  const search = read('bookingSearch', {});
  if (!isTableActive(table) || table.capacity < Number(search.guests) || isTableConflicted(id, { date: search.date, time: search.time })) return;
  write('selectedTable', id);
  render();
}

function goForm() {
  const table = initialTables.find(t => t.id === read('selectedTable'));
  const search = read('bookingSearch', {});
  if (!table || !isTableActive(table) || table.capacity < Number(search.guests) ||
      !validReservationTime(search.date, search.time) || isTableConflicted(table.id, search)) {
    alert('Bàn đã chọn không còn phù hợp hoặc thời gian không hợp lệ. Vui lòng chọn lại bàn.');
    go('tables'); return;
  }
  go('form');
}

/* UI-03 - THÔNG TIN ĐẶT BÀN */
function formPage() {
  const search = read('bookingSearch', {});
  const table = read('selectedTable');
  const tableData = initialTables.find(item => item.id === table);
  if (!table || !validReservationTime(search.date, search.time) ||
      !Number.isInteger(Number(search.guests)) || Number(search.guests) < 1 ||
      !isTableActive(tableData) || tableData.capacity < Number(search.guests) ||
      (search.area !== 'Tất cả khu vực' && search.area !== tableData.area) ||
      isTableConflicted(table, search)) {
    go('tables');
    return '';
  }
  return customerShell(`
    <div class="page-kicker">BƯỚC 3 / 4</div>
    <h1 class="screen-title">THÔNG TIN ĐẶT BÀN</h1>
    <section class="figma-info"><h3>THÔNG TIN BÀN ĐÃ CHỌN</h3><p>Mã bàn: <b>${escapeHtml(table)}</b></p><p>Số khách: <b>${Number(search.guests)}</b></p><p>Khu vực: <b>${escapeHtml(tableData.area)}</b></p><p>Thời gian: <b>${escapeHtml(search.date)} - ${escapeHtml(search.time)}</b></p></section>
    <section class="figma-form-section"><h3>THÔNG TIN KHÁCH HÀNG</h3>
      <div class="field"><label for="customer">Họ và tên</label><input id="customer" placeholder="Nhập họ và tên" required></div>
      <div class="field"><label for="phone">Số điện thoại</label><input id="phone" inputmode="tel" maxlength="10" placeholder="Nhập số điện thoại" required></div>
      <div class="field"><label for="email">Email</label><input id="email" type="email" placeholder="Nhập email"></div>
      <div class="field"><label for="note">Yêu cầu đặc biệt</label><textarea id="note" rows="3" placeholder="Nhập ghi chú (nếu có)"></textarea></div>
      <p id="form-error" class="error" role="alert" aria-live="polite"></p>
    </section>
    ${button('XÁC NHẬN ĐẶT BÀN', 'confirmBooking()', 'btn btn-full')}
    <button class="back-link" type="button" onclick="go('tables')">QUAY LẠI CHỌN BÀN</button>
  `);
}

function confirmBooking() {
  const name = $('customer').value.trim(), phone = $('phone').value.trim();
  const email = $('email').value.trim(), note = $('note').value.trim();
  const search = read('bookingSearch', {}), selectedId = read('selectedTable');
  if (!name || !/^0[0-9]{9}$/.test(phone)) {
    $('form-error').textContent = 'Vui lòng nhập họ tên và số điện thoại Việt Nam gồm 10 chữ số.'; return;
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    $('form-error').textContent = 'Địa chỉ email không đúng định dạng.'; return;
  }
  if (!Number.isInteger(Number(search.guests)) || Number(search.guests) < 1 || Number(search.guests) > 50 || !validReservationTime(search.date, search.time)) {
    $('form-error').textContent = 'Thời gian hoặc số khách không hợp lệ. Vui lòng tìm bàn lại.'; return;
  }
  const table = initialTables.find(t => t.id === selectedId);
  if (!isTableActive(table) || table.capacity < Number(search.guests)) {
    $('form-error').textContent = 'Bàn không còn hoạt động hoặc không đủ sức chứa. Vui lòng chọn lại.'; return;
  }
  if (isTableConflicted(selectedId, search)) {
    $('form-error').textContent = 'Bàn vừa có phiếu khác trong khoảng 120 phút này. Vui lòng chọn lại.'; return;
  }
  let id;
  try { id = generateBookingCode(table.area); }
  catch (error) { $('form-error').textContent = error.message; return; }
  const booking = { id, tables: [selectedId], table: selectedId, name, phone, email, note,
    date: search.date, time: search.time, guests: Number(search.guests),
    area: table.area, status: 'CONFIRMED', qrToken: generateQrToken() };
  setBookings([...bookings(), booking]);
  write('lastBooking', booking);
  writeSession('soraSuccessTicket', { id, at: Date.now() });
  // Mã và SĐT đều cần để truy cập phiếu trong phần khách hàng.
  // Tra cứu luôn yêu cầu xác minh lại mã đặt bàn + số điện thoại.
  sessionStorage.removeItem('soraVerifiedLookup');
  go('success');
}

/* UI-04 - ĐẶT BÀN THÀNH CÔNG */
function successPage() {
  const ticket = readSession('soraSuccessTicket', {});
  const validTicket = ticket && typeof ticket.id === 'string' &&
    Number.isFinite(ticket.at) && Date.now() >= ticket.at && Date.now() - ticket.at < 20*60*1000;
  const booking = validTicket ? bookings().find(b => b.id === ticket.id && statusCode(b.status) === 'CONFIRMED') : null;
  if (!booking) return customerShell(`
    <div class="page-kicker">SORA SUSHI · ĐẶT BÀN</div>
    <h1 class="screen-title">CHƯA CÓ PHIẾU VỪA XÁC NHẬN</h1>
    <p class="screen-subtitle">Trang này chỉ hiển thị phiếu vừa được tạo trong phiên làm việc hiện tại. Nếu đã đặt trước đó, hãy tra cứu bằng mã đặt bàn và số điện thoại.</p>
    ${button('TRA CỨU PHIẾU', 'go("lookup")', 'btn btn-full')}
    ${button('TÌM BÀN', 'go("search")', 'btn btn-outline btn-full')}
  `);
  return customerShell(`
    <div class="page-kicker">BƯỚC 4 / 4 · ĐẶT BÀN THÀNH CÔNG</div>
    <h1 class="screen-title">ĐẶT BÀN THÀNH CÔNG!</h1>
    <p class="screen-subtitle">Mã trong hình QR chính là mã đặt bàn bên dưới. Hãy lưu lại để nhân viên kiểm tra khi bạn đến.</p>
    <section class="figma-info"><h3>THÔNG TIN ĐẶT BÀN</h3>
      <p>Mã đặt bàn: <b class="sora-booking-code">${escapeHtml(booking.id || '—')}</b></p>
      <p>Họ và tên: <b>${escapeHtml(booking.name || '—')}</b></p>
      <p>Ngày hẹn: <b>${escapeHtml(booking.date || '—')}</b></p>
      <p>Giờ hẹn: <b>${escapeHtml(booking.time || '—')}</b></p>
      <p>Số lượng khách: <b>${escapeHtml(booking.guests || '—')}</b></p>
      <p>Bàn: <b>${escapeHtml(booking.table || '—')}</b></p>
    </section>
    ${qrHtml(qrPayloadForBooking(booking))}
    <p class="sora-booking-note">QR chứa đúng mã đặt bàn trên phiếu. Check-in chỉ được xác nhận trong khoảng ±15 phút quanh giờ hẹn và chỉ một lần. Đây là bản demo; khi vận hành thật cần xác thực bổ sung tại máy chủ.</p>
    ${button('TRA CỨU PHIẾU ĐẶT', 'go("lookup")', 'btn btn-full')}
    ${button('VỀ TRANG CHỦ', 'go("home")', 'btn btn-outline btn-full')}
  `);
}

/* UI-05 - TRA CỨU ĐẶT BÀN */
function lookupPage() {
  // Mở lại trang tra cứu không tự giữ quyền sửa/hủy một phiếu cũ trong trình duyệt.
  sessionStorage.removeItem('soraVerifiedLookup');
  return customerShell(`
    <div class="page-kicker">THÔNG TIN CỦA BẠN</div>
    <h1 class="screen-title">TRA CỨU ĐẶT BÀN</h1>
    <p class="screen-subtitle">Nhập đúng mã đặt bàn và số điện thoại đã sử dụng.</p>
    <section class="figma-form-section">
      <div class="field"><label for="lookup-id">Mã đặt bàn</label><input id="lookup-id" placeholder="Ví dụ: SORA-T1-0001"></div>
      <div class="field"><label for="lookup-phone">Số điện thoại</label><input id="lookup-phone" inputmode="tel" maxlength="10" placeholder="Số điện thoại đã đăng ký"></div>
      ${button('TRA CỨU', 'lookupBooking()', 'btn btn-full')}
    </section>
    <section class="figma-info lookup-result"><div class="result-heading"><h3>THÔNG TIN ĐẶT BÀN</h3><span id="lookup-status" class="status-pill">CHƯA TRA CỨU</span></div>
      <div id="lookup-result"><p>Chưa có phiếu nào được tra cứu.</p></div>
    </section>
    <div class="sora-inline-actions">
      ${button('ĐỔI NGÀY/GIỜ/BÀN', 'openEditModal()', 'btn btn-outline btn-full')}
      ${button('HỦY PHIẾU ĐẶT', 'openCancelModal()', 'btn btn-danger btn-full')}
    </div>
    <div id="booking-modal-root"></div>
    <p class="sora-booking-note">* Chỉ phiếu Đã xác nhận được tự đổi/hủy khi còn ít nhất 60 phút trước giờ hẹn. Đổi lịch mới vẫn phải đáp ứng BR01 và BR02.</p>
    <button class="back-link" type="button" onclick="go('home')">VỀ TRANG CHỦ</button>
  `);
}

function lookupResultMarkup(booking) {
  return `<p>Mã đặt bàn: <b class="sora-booking-code">${escapeHtml(booking.id)}</b></p>
    <p>Họ và tên: <b>${escapeHtml(booking.name)}</b></p>
    <p>Ngày hẹn: <b>${escapeHtml(booking.date)}</b></p>
    <p>Giờ hẹn: <b>${escapeHtml(booking.time)}</b></p>
    <p>Bàn đã chọn: <b>${escapeHtml(booking.table)}</b></p>
    <p>Trạng thái: <b>${statusLabel(booking.status)}</b></p>
    ${statusCode(booking.status)==='CONFIRMED' ? qrHtml(qrPayloadForBooking(booking)) : ''}`;
}
function lookupBooking() {
  const id = $('lookup-id').value.trim().toUpperCase(), phone = $('lookup-phone').value.trim();
  const booking = bookings().find(item => String(item.id || '').toUpperCase() === id && item.phone === phone);
  if (!booking) {
    sessionStorage.removeItem('soraVerifiedLookup');
    $('lookup-status').textContent = 'KHÔNG TÌM THẤY';
    $('lookup-result').innerHTML = '<p class="error">Không tìm thấy phiếu khớp mã đặt bàn và số điện thoại.</p>';
    return;
  }
  writeSession('soraVerifiedLookup', { id, phone, at: Date.now() });
  lookupBookingAfterCancel(id);
}

function getLookupBooking() {
  const key = readSession('soraVerifiedLookup');
  if (!key || typeof key !== 'object' || !key.id || !key.phone ||
      !Number.isFinite(key.at) || Date.now() - key.at > 30 * 60 * 1000 || Date.now() < key.at) return null;
  return bookings().find(b => b.id===key.id && b.phone===key.phone) || null;
}

function openCancelModal() {
  const target = getLookupBooking();
  const error = selfServiceError(target);
  if (error) { alert(error); return; }
  $('booking-modal-root').innerHTML = `<div class="modal-backdrop" onclick="closeBookingModal(event)">
    <section class="booking-modal" role="dialog" aria-modal="true" aria-label="Xác nhận hủy phiếu" onclick="event.stopPropagation()">
    <h2>HỦY PHIẾU ĐẶT</h2><p>Hủy phiếu <b>${escapeHtml(target.id)}</b> lúc ${escapeHtml(target.time)} ngày ${escapeHtml(target.date)}?</p>
    <p>Hành động này không thể hoàn tác trực tuyến.</p><div class="modal-actions">
    <button class="btn btn-outline" onclick="closeBookingModal()">QUAY LẠI</button>
    <button class="btn btn-danger" onclick="confirmCancelBooking()">XÁC NHẬN HỦY</button></div></section></div>`;
}

function confirmCancelBooking() {
  const target = getLookupBooking();
  const error = selfServiceError(target);
  if (error) { alert(error); closeBookingModal(); return; }
  setBookings(bookings().map(item => item.id===target.id ? {...item,status:'CANCELLED'} : item));
  lookupBookingAfterCancel(target.id);
  closeBookingModal();
}

function openEditModal() {
  const target = getLookupBooking();
  const error = selfServiceError(target);
  if (error) { alert(error); return; }
  const oldTables = bookingTableIds(target);
  const tableOptions = initialTables.filter(isTableActive).filter(t => t.capacity >= Number(target.guests)).map(t =>
    `<option value="${escapeHtml(t.id)}" ${oldTables.length===1 && oldTables[0]===t.id ? 'selected' : ''}>${escapeHtml(t.id)} · ${escapeHtml(t.area)} · ${t.capacity} khách</option>`).join('');
  $('booking-modal-root').innerHTML = `<div class="modal-backdrop" onclick="closeBookingModal(event)">
    <section class="booking-modal" role="dialog" aria-modal="true" aria-label="Đổi đặt bàn" onclick="event.stopPropagation()">
    <h2>ĐỔI ĐẶT BÀN</h2><p>Phiếu <b>${escapeHtml(target.id)}</b> · Hiện tại: ${escapeHtml(target.table)} · ${escapeHtml(target.date)} ${escapeHtml(target.time)}</p>
    <div class="field"><label for="edit-date">Ngày mới</label><input id="edit-date" type="date" value="${escapeHtml(target.date)}"></div>
    <div class="field"><label for="edit-time">Giờ mới</label><input id="edit-time" type="time" value="${escapeHtml(target.time)}"></div>
    <div class="field"><label for="edit-guests">Số khách</label><input id="edit-guests" type="number" min="1" max="50" step="1" value="${Number(target.guests)}"></div>
    <div class="field"><label for="edit-table">Bàn mới (chọn 1 bàn)</label><select id="edit-table"><option value="">Giữ bố trí hiện tại${oldTables.length>1 ? ' (nhiều bàn)' : ''}</option>${tableOptions}</select></div>
    ${oldTables.length>1 ? '<p class="sora-booking-note">Phiếu đang được ghép nhiều bàn. Nếu cần đổi tổ hợp bàn, liên hệ nhân viên.</p>' : ''}
    <p class="sora-booking-note">Giờ mới phải còn tối thiểu 2 giờ và tối đa 30 ngày. Không được chồng lịch 120 phút.</p>
    <p id="edit-error" class="error" role="alert"></p>
    <div class="modal-actions"><button class="btn btn-outline" onclick="closeBookingModal()">QUAY LẠI</button><button class="btn" onclick="saveBookingChanges()">LƯU THAY ĐỔI</button></div>
    </section></div>`;
}

function saveBookingChanges() {
  const target = getLookupBooking(), error = selfServiceError(target);
  if (error) { alert(error); closeBookingModal(); return; }
  const date = $('edit-date').value, time = $('edit-time').value;
  const guests = Number($('edit-guests').value), selectedTable = $('edit-table').value;
  if (!Number.isInteger(guests) || guests < 1 || guests > 50 || !validReservationTime(date,time)) {
    $('edit-error').textContent = 'Ngày/giờ mới phải cách hiện tại 2 giờ đến 30 ngày, số khách từ 1 đến 50.'; return;
  }
  const selected = selectedTable ? [selectedTable] : bookingTableIds(target);
  const tables = initialTables.filter(t => selected.includes(t.id));
  const area = tables[0]?.area;
  if (tables.length !== selected.length || !area || tables.some(t => !isTableActive(t) || t.area!==area) ||
      tables.reduce((sum,t)=>sum+t.capacity,0) < guests) {
    $('edit-error').textContent = 'Bàn chọn không còn hoạt động, không cùng khu vực hoặc không đủ sức chứa.'; return;
  }
  const newBooking = {...target, date,time,guests,tables:selected,table:selected.join(', '),area};
  const conflicting = selected.filter(id => isTableConflicted(id,newBooking));
  if (conflicting.length) {
    $('edit-error').textContent = 'Bàn ' + conflicting.join(', ') + ' đã có phiếu khác trong khoảng 120 phút đã chọn.'; return;
  }
  // Giữ QR V9 (booking.id) không đổi khi sửa lịch/bàn.
  // Token cũ được xoay để những QR legacy trước V9 không còn hợp lệ.
  newBooking.qrToken = generateQrToken();
  setBookings(bookings().map(item=>item.id===target.id?newBooking:item));
  const last=read('lastBooking');if(last?.id===target.id)write('lastBooking',newBooking);
  lookupBookingAfterCancel(target.id);
  closeBookingModal();
}

function closeBookingModal(event) {
  if (event && event.target !== event.currentTarget) return;
  const root = $('booking-modal-root');
  if (root) root.innerHTML = '';
}

function lookupBookingAfterCancel(id) {
  const booking = getLookupBooking();
  if (!booking || booking.id!==id) return;
  $('lookup-status').textContent = statusLabel(booking.status).toUpperCase();
  $('lookup-result').innerHTML = lookupResultMarkup(booking);
}

/* KHUNG QUẢN TRỊ — dùng chung, hiển thị quyền theo vai trò */
function side(active) {
  const manager = isManager();
  const operationView = !manager || ['staff','layout','checkin'].includes(active);
  const roleName = manager ? 'QUẢN LÝ' : 'NHÂN VIÊN';
  const internalNav = operationView ? `
        <button class="${active === 'staff' ? 'active' : ''}" onclick="go('staff')">DANH SÁCH ĐẶT BÀN</button>
        <button class="${active === 'layout' ? 'active' : ''}" onclick="go('layout')">BỐ TRÍ / GHÉP BÀN</button>
        <button class="${active === 'checkin' ? 'active' : ''}" onclick="go('checkin')">QR CHECK-IN (DEMO)</button>
        ${manager ? `<button class="internal-switch" onclick="go('catalog')">← QUAY LẠI QUẢN LÝ</button>` : ''}` : `
        <button class="${active === 'catalog' ? 'active' : ''}" onclick="go('catalog')">QUẢN LÝ BÀN & KHU VỰC</button>
        <button onclick="go('staff')">DANH SÁCH ĐẶT BÀN</button>`;
  return `
    <aside class="sidebar sora-internal-sidebar">
      <div class="internal-brand"><span class="internal-brand-symbol">空</span><span><b>SORA SUSHI</b><small>HỆ THỐNG NỘI BỘ</small></span></div>
      <div class="internal-role-label">${roleName} · ${escapeHtml(current()?.username || '')}${manager && operationView ? ' · CHẾ ĐỘ VẬN HÀNH' : ''}</div>
      <nav aria-label="Chức năng nội bộ">${internalNav}</nav>
      <button class="internal-home" onclick="go('home')">← VỀ TRANG CHỦ</button>
      <button class="logout" onclick="logout()">ĐĂNG XUẤT</button>
    </aside>`;
}

function adminShell(active, title, body) {
  return `<main class="admin-layout">${side(active)}<section class="admin-main">
    <div class="internal-heading"><div><p class="internal-overline">SORA SUSHI · QUẢN TRỊ NỘI BỘ</p><h1 class="admin-title">${title}</h1></div><span class="internal-role-badge">${isManager() ? 'QUẢN LÝ' : 'NHÂN VIÊN'}</span></div>
    ${body}<p class="internal-demo-disclaimer">Phiên bản minh họa: dữ liệu chỉ lưu trong trình duyệt này, chưa xác thực bằng Backend C++ / MySQL.</p>
    </section></main>`;
}

function hasActiveFutureReservation(tableId) {
  return bookings().some(item => bookingIsActive(item) && bookingTableIds(item).includes(tableId)
    && !!timeRange(item) && timeRange(item).end.getTime() > Date.now());
}

function catalogPage() {
  const areas = getAreas();
  return adminShell('catalog', 'QUẢN LÝ BÀN & KHU VỰC', `
    <p class="internal-lead">Danh mục áp dụng cho sơ đồ tìm bàn và bố trí bàn trong bản demo. Các bàn bảo trì/ngưng sử dụng không cho khách đặt mới. <button class="catalog-to-operations" type="button" onclick="go('staff')">Sang vận hành Nhân viên →</button></p>
    <div class="catalog-grid">
      <section class="catalog-panel"><div class="catalog-panel-heading"><h2>KHU VỰC</h2><span>${areas.length} khu vực</span></div>
        <div class="catalog-list" id="catalog-area-list">${areas.map(a => `
          <div class="catalog-entry"><div><strong>${escapeHtml(a.name)}</strong><span>${escapeHtml(a.description || 'Không có mô tả')}</span></div>
            <span class="catalog-status ${a.status === 'ACTIVE' ? 'on' : 'off'}">${a.status === 'ACTIVE' ? 'Hoạt động' : 'Tạm ngưng'}</span>
            <button class="catalog-edit-btn" data-name="${escapeHtml(a.name)}" onclick="editCatalogArea(this.dataset.name)">Sửa</button></div>`).join('')}</div>
        <form id="catalog-area-form" onsubmit="saveCatalogArea(event)" class="catalog-form">
          <h3>Thêm / cập nhật khu vực</h3><input type="hidden" id="catalog-area-old">
          <label for="catalog-area-name">Tên khu vực</label><input id="catalog-area-name" maxlength="50" required placeholder="Ví dụ: Tầng 1">
          <label for="catalog-area-desc">Mô tả</label><input id="catalog-area-desc" maxlength="160" placeholder="Mô tả ngắn">
          <label for="catalog-area-status">Trạng thái</label><select id="catalog-area-status"><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Ngưng sử dụng</option></select>
          <div class="catalog-actions"><button class="btn" type="submit">LƯU KHU VỰC</button><button class="btn btn-outline" type="button" onclick="resetCatalogArea()">NHẬP MỚI</button></div>
          <p class="catalog-feedback" id="catalog-area-feedback" role="status" aria-live="polite"></p>
        </form>
      </section>
      <section class="catalog-panel"><div class="catalog-panel-heading"><h2>DANH SÁCH BÀN</h2><span>${initialTables.length} bàn</span></div>
        <div class="catalog-table-wrap"><table class="catalog-table"><thead><tr><th>Mã bàn</th><th>Khu vực</th><th>Sức chứa</th><th>Trạng thái</th><th></th></tr></thead><tbody>
          ${initialTables.map(t => `<tr><td><b>${escapeHtml(t.id)}</b></td><td>${escapeHtml(t.area)}</td><td>${Number(t.capacity)} người</td>
          <td><span class="catalog-status ${(t.status || 'ACTIVE') === 'ACTIVE' ? 'on' : 'off'}">${(t.status || 'ACTIVE') === 'ACTIVE' ? 'Hoạt động' : t.status === 'MAINTENANCE' ? 'Bảo trì' : 'Tạm ngưng'}</span></td>
          <td><button class="catalog-edit-btn" data-id="${escapeHtml(t.id)}" onclick="editCatalogTable(this.dataset.id)">Sửa</button></td></tr>`).join('')}</tbody></table></div>
        <form id="catalog-table-form" onsubmit="saveCatalogTable(event)" class="catalog-form">
          <h3>Thêm / cập nhật bàn</h3><input type="hidden" id="catalog-table-old">
          <label for="catalog-table-id">Mã bàn</label><input id="catalog-table-id" maxlength="12" required placeholder="Ví dụ: N13">
          <label for="catalog-table-area">Khu vực</label><select id="catalog-table-area" required>${areas.map(a=>`<option value="${escapeHtml(a.name)}">${escapeHtml(a.name)}</option>`).join('')}</select>
          <label for="catalog-table-capacity">Sức chứa (người)</label><input id="catalog-table-capacity" type="number" min="1" max="100" step="1" required placeholder="4">
          <label for="catalog-table-status">Trạng thái vận hành</label><select id="catalog-table-status"><option value="ACTIVE">Hoạt động</option><option value="MAINTENANCE">Bảo trì</option><option value="INACTIVE">Ngưng sử dụng</option></select>
          <div class="catalog-actions"><button type="submit" class="btn">LƯU BÀN</button><button class="btn btn-outline" type="button" onclick="resetCatalogTable()">NHẬP MỚI</button></div>
          <p class="catalog-feedback" id="catalog-table-feedback" role="status" aria-live="polite"></p>
        </form>
      </section>
    </div>
    <p class="catalog-note">Không có chức năng xóa cứng. Khi còn phiếu đặt hiệu lực trong tương lai, hệ thống không cho ngưng sử dụng bàn/khu vực liên quan. Phần này là mô phỏng phía trình duyệt, cần kiểm tra lại trong Backend khi tích hợp.</p>
  `);
}

function editCatalogArea(name) {
  if (!isManager()) return;
  const a = getAreas().find(item => item.name === name); if (!a) return;
  $('catalog-area-old').value = a.name; $('catalog-area-name').value = a.name;
  $('catalog-area-desc').value = a.description || ''; $('catalog-area-status').value = a.status;
  $('catalog-area-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function resetCatalogArea() {
  if (!isManager()) return;
  $('catalog-area-form').reset(); $('catalog-area-old').value = '';
  $('catalog-area-feedback').textContent = '';
}
function saveCatalogArea(event) {
  event.preventDefault(); if (!isManager()) return;
  const oldName = $('catalog-area-old').value;
  const name = $('catalog-area-name').value.trim().replace(/\s+/g,' ');
  const description = $('catalog-area-desc').value.trim();
  const status = $('catalog-area-status').value;
  const all = getAreas();
  if (!name || !['ACTIVE','INACTIVE'].includes(status)) { alert('Thông tin khu vực không hợp lệ.'); return; }
  if (all.some(a => a.name.toLowerCase() === name.toLowerCase() && a.name !== oldName)) {
    alert('Tên khu vực đã tồn tại.'); return;
  }
  if (status === 'INACTIVE') {
    const reserved = initialTables.some(t => t.area === (oldName || name) && hasActiveFutureReservation(t.id));
    if (reserved) { alert('Khu vực có bàn đang giữ cho phiếu hiệu lực. Chưa thể ngưng sử dụng.'); return; }
  }
  if (oldName) {
    const index = all.findIndex(a => a.name === oldName); if (index < 0) return;
    all[index] = { name, description, status };
    if (name !== oldName) {
      initialTables.forEach(t => { if (t.area === oldName) t.area = name; });
      setBookings(bookings().map(b => b.area === oldName ? { ...b, area: name } : b));
      const search = read('bookingSearch'); if (search?.area === oldName) write('bookingSearch', { ...search, area: name });
      if (read('layoutArea') === oldName) write('layoutArea', name);
      saveTablesCatalog();
    }
  } else all.push({ name, description, status });
  saveAreas(all); alert('Đã lưu khu vực trong dữ liệu demo.'); render();
}

function editCatalogTable(id) {
  if (!isManager()) return;
  const t = initialTables.find(item => item.id === id); if (!t) return;
  $('catalog-table-old').value = t.id; $('catalog-table-id').value = t.id;
  $('catalog-table-area').value = t.area; $('catalog-table-capacity').value = String(t.capacity);
  $('catalog-table-status').value = t.status || 'ACTIVE';
  $('catalog-table-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function resetCatalogTable() {
  if (!isManager()) return;
  $('catalog-table-form').reset(); $('catalog-table-old').value = '';
  $('catalog-table-feedback').textContent = '';
}
function saveCatalogTable(event) {
  event.preventDefault(); if (!isManager()) return;
  const oldId = $('catalog-table-old').value;
  const id = $('catalog-table-id').value.trim().toUpperCase();
  const area = $('catalog-table-area').value;
  const capacity = Number($('catalog-table-capacity').value);
  const status = $('catalog-table-status').value;
  if (!/^[A-Z0-9_-]{1,12}$/.test(id) || !Number.isInteger(capacity) || capacity < 1 || capacity > 100
      || !getAreas().some(a => a.name === area) || !['ACTIVE', 'MAINTENANCE', 'INACTIVE'].includes(status)) {
    alert('Mã bàn chỉ gồm chữ/số, sức chứa 1–100 và phải thuộc khu vực hợp lệ.'); return;
  }
  if (initialTables.some(t => t.id === id && t.id !== oldId)) { alert('Mã bàn đã tồn tại.'); return; }
  const old = initialTables.find(t => t.id === oldId);
  if (oldId && !old) { alert('Không tìm thấy bàn cần sửa.'); return; }
  const allRefs = bookings().some(b => bookingTableIds(b).includes(oldId));
  if (old && allRefs && id !== oldId) { alert('Mã bàn đang được phiếu đặt tham chiếu, không được thay đổi.'); return; }
  if (old && hasActiveFutureReservation(oldId) && (status !== 'ACTIVE' || area !== old.area || capacity < old.capacity)) {
    alert('Bàn đang được đặt trong tương lai; không thể ngưng sử dụng, chuyển khu vực hoặc giảm sức chứa lúc này.'); return;
  }
  if (old) Object.assign(old, { id, area, capacity, status });
  else initialTables.push({ id, area, capacity, status });
  saveTablesCatalog(); alert('Đã lưu bàn trong dữ liệu demo.'); render();
}

/* UI-06 - QUẢN LÝ ĐẶT BÀN */
function staffPage() {
  const data = bookings();
  const count = status => data.filter(item => statusCode(item.status) === status).length;
  return adminShell('staff', 'QUẢN LÝ ĐẶT BÀN', `
    <div class="stats"><div class="stat">TỔNG ĐẶT BÀN<strong>${data.length}</strong></div><div class="stat">ĐÃ XÁC NHẬN<strong>${count('CONFIRMED')}</strong></div><div class="stat">ĐANG SỬ DỤNG<strong>${count('CHECKED_IN')}</strong></div><div class="stat">ĐÃ HOÀN TẤT<strong>${count('COMPLETED')}</strong></div></div>
    <div class="filters">
      <select id="filter-date" aria-label="Lọc ngày"><option value="">Tất cả ngày</option>${[...new Set(data.map(item => item.date))].filter(Boolean).map(date => `<option value="${date}">${date}</option>`).join('')}</select>
      <select id="filter-status" aria-label="Lọc trạng thái"><option value="">Tất cả trạng thái</option>${Object.keys(statusName).map(key=>`<option value="${key}">${statusName[key]}</option>`).join('')}</select>
      <select id="filter-area" aria-label="Lọc khu vực"><option value="">Tất cả khu vực</option>${areaOptions()}</select>
      ${button('TÌM', 'filterBookings()')}
    </div>
    <p class="selection-hint">Chọn một dòng thông tin khách hàng, sau đó bấm nút cập nhật trạng thái.</p>
    <div id="booking-list">${bookingTable(data)}</div>
    <div class="table-actions">${button('HOÀN TẤT', 'finishBookings()', 'btn btn-small')}${button('KHÔNG ĐẾN', 'markNoShow()', 'btn btn-small btn-outline')}</div>
  `);
}

function bookingTable(data) {
  return `<div class="table-wrap"><table><thead><tr><th>MÃ ĐẶT</th><th>NGÀY HẸN</th><th>KHÁCH HÀNG</th><th>SỐ ĐIỆN THOẠI</th><th>GIỜ</th><th>SỐ NGƯỜI</th><th>KHU VỰC</th><th>BÀN</th><th>TRẠNG THÁI</th></tr></thead><tbody>
    ${data.map(item => `<tr class="booking-row ${selectedBookingId === item.id ? 'selected-booking' : ''}" onclick="selectBooking('${item.id}')"><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.date)}</td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.phone)}</td><td>${escapeHtml(item.time)}</td><td>${Number(item.guests)}</td><td>${escapeHtml(item.area)}</td><td>${escapeHtml(item.table)}</td><td>${statusLabel(item.status)}</td></tr>`).join('') || '<tr><td colspan="9" class="empty-cell">Chưa có phiếu đặt bàn</td></tr>'}
    ${Array.from({ length: Math.max(0, 4 - data.length) }, () => '<tr class="empty-row">' + '<td></td>'.repeat(9) + '</tr>').join('')}
  </tbody></table></div>`;
}

function selectBooking(id) {
  selectedBookingId = id;
  document.querySelectorAll('.booking-row').forEach(row => row.classList.remove('selected-booking'));
  const selected = [...document.querySelectorAll('.booking-row')].find(row => row.getAttribute('onclick') === `selectBooking('${id}')`);
  if (selected) selected.classList.add('selected-booking');
}

function filterBookings() {
  selectedBookingId = null;
  const date = $('filter-date').value;
  const status = $('filter-status').value;
  const area = $('filter-area').value;
  const result = bookings().filter(item => (!date || item.date === date) && (!status || item.status === status) && (!area || item.area === area));
  $('booking-list').innerHTML = bookingTable(result);
}

function changeStatus(id,status) {
  if (!isInternal()) return;
  const code=statusCode(status);
  if (!['COMPLETED','NO_SHOW'].includes(code)) return;
  selectedBookingId=id;
  updateSelectedBooking(code);
}
function updateSelectedBooking(status) {
  if (!isInternal()) { alert('Bạn cần đăng nhập nội bộ.'); return; }
  if (!selectedBookingId) { alert('Vui lòng chọn một phiếu trong danh sách trước.'); return; }
  const selected = bookings().find(item=>item.id===selectedBookingId);
  if (!selected) { alert('Không tìm thấy phiếu đã chọn.'); selectedBookingId=null; return; }
  const code=statusCode(status);
  if (code==='NO_SHOW') {
    if (!isConfirmed(selected)) { alert('Chỉ phiếu đã xác nhận và chưa check-in mới có thể đánh dấu không đến.'); return; }
    if (Date.now() <= appointmentOf(selected).getTime()+NO_SHOW_GRACE) {
      alert('Theo BR03, chỉ được chuyển NO_SHOW khi đã quá giờ hẹn HƠN 15 phút.'); return;
    }
  } else if (code==='COMPLETED') {
    if (statusCode(selected.status)!=='CHECKED_IN') {
      alert('Chỉ phiếu đã nhận bàn (CHECKED_IN) mới được chuyển sang Đã hoàn tất.'); return;
    }
    if (!confirm('Xác nhận khách đã hoàn tất bữa ăn và rời bàn?')) return;
  } else return;
  setBookings(bookings().map(item => item.id===selectedBookingId ? {...item,status:code} : item));
  alert(`Đã cập nhật phiếu ${selected.id}: ${statusLabel(code)}.`);
  render();
}
function finishBookings() { updateSelectedBooking('COMPLETED'); }
function markNoShow() { updateSelectedBooking('NO_SHOW'); }

/* BỐ TRÍ BÀN - GÁN / ĐỔI / GHÉP BÀN CHO PHIẾU */
function bookingTableIds(item) {
  if (Array.isArray(item?.tables) && item.tables.length) return item.tables;
  if (Array.isArray(item?.table)) return item.table;
  return item?.table ? String(item.table).split(',').map(value => value.trim()).filter(Boolean) : [];
}

function bookingIsActive(item) {
  return ['CONFIRMED','CHECKED_IN'].includes(statusCode(item.status));
}

function getLayoutTarget() {
  const id = read('layoutTarget');
  return id ? bookings().find(item => item.id === id) : null;
}

function layoutPage() {
  const availableBookings = bookings().filter(bookingIsActive);
  let target = getLayoutTarget();
  if (!target && availableBookings.length) {
    target = availableBookings[0];
    write('layoutTarget', target.id);
    write('layoutArea', target.area || 'Tầng 1');
    layoutSelectedTables = bookingTableIds(target);
    write('layoutSelectedTables', layoutSelectedTables);
  }
  if (!target) layoutSelectedTables = [];
  const area = read('layoutArea', target?.area || 'Tầng 1');
  const chosen = layoutSelectedTables;
  const selectedCapacity = initialTables.filter(table => chosen.includes(table.id)).reduce((sum, table) => sum + table.capacity, 0);
  const sameAreaTables = initialTables.filter(table => table.area === area && activeAreaNames().includes(table.area));
  const conflictIds = target ? sameAreaTables.filter(table => isTableConflicted(table.id, target)).map(table => table.id) : [];
  const guests = Number(target?.guests || 0);
  const enough = selectedCapacity >= guests && chosen.length > 0;
  const conflict = chosen.some(id => conflictIds.includes(id));
  const canSave = !!target && enough && !conflict && chosen.every(id => { const t = initialTables.find(table => table.id === id); return t?.area === area && isTableActive(t); });
  return adminShell('layout', 'BỐ TRÍ BÀN', `
    <div class="layout-instructions"><p>Chọn phiếu đặt bàn, sau đó chọn một hoặc nhiều bàn trong cùng khu vực. Hệ thống sẽ kiểm tra sức chứa và thời gian trước khi lưu.</p></div>
    <section class="layout-panel">
      <div class="field"><label for="layout-booking">Phiếu đặt bàn</label>
        <select id="layout-booking" onchange="selectLayoutBooking(this.value)">
          ${availableBookings.map(item => `<option value="${escapeHtml(item.id)}" ${target?.id === item.id ? 'selected' : ''}>${escapeHtml(item.id)} · ${escapeHtml(item.name)} · ${Number(item.guests)} khách · ${escapeHtml(item.date || 'Chưa có ngày')} ${escapeHtml(item.time || '')}</option>`).join('')}
        </select>
      </div>
      ${target ? `<div class="layout-booking-info"><div><span>Mã phiếu</span><b>${escapeHtml(target.id)}</b></div><div><span>Khách hàng</span><b>${escapeHtml(target.name)}</b></div><div><span>Số khách</span><b>${Number(target.guests)} người</b></div><div><span>Thời gian</span><b>${escapeHtml(target.date)} · ${escapeHtml(target.time)}</b></div><div><span>Bàn hiện tại</span><b>${escapeHtml(bookingTableIds(target).join(', ') || 'Chưa gán bàn')}</b></div></div>` : '<p class="empty-layout">Hiện không có phiếu đặt bàn cần bố trí.</p>'}
      <div class="field"><label for="layout-area">Khu vực bố trí</label><select id="layout-area" onchange="changeLayoutArea(this.value)" ${!target ? 'disabled' : ''}>${areaOptions(area)}</select></div>
      <h2 class="layout-subtitle">CHỌN BÀN</h2>
      <p class="layout-help">Bấm vào các bàn để chọn hoặc bỏ chọn. Bàn đang có phiếu khác trong cùng khung giờ sẽ bị khóa.</p>
      <div class="layout-table-grid">
        ${sameAreaTables.map(table => {
          const busy = conflictIds.includes(table.id) || !isTableActive(table);
          const isChosen = chosen.includes(table.id);
          return `<button type="button" class="layout-table ${busy ? 'busy' : ''} ${isChosen ? 'chosen' : ''}" ${busy || !target ? 'disabled' : `onclick="toggleLayoutTable('${table.id}')"`}><b>${table.id}</b><small>${table.capacity} người</small><em>${!isTableActive(table) ? 'Tạm ngưng' : busy ? 'Đã có khách' : isChosen ? 'Đang chọn' : 'Còn trống'}</em></button>`;
        }).join('')}
      </div>
      <div class="layout-summary"><div><span>Bàn đang chọn</span><b>${chosen.join(', ') || 'Chưa chọn'}</b></div><div><span>Tổng sức chứa</span><b>${selectedCapacity} / ${guests} khách</b></div></div>
      <p class="${conflict ? 'error' : enough ? 'success' : 'layout-warning'}" id="layout-validation">${!target ? 'Chưa có phiếu để bố trí.' : conflict ? 'Có bàn bị trùng thời gian. Vui lòng chọn lại.' : !chosen.length ? 'Vui lòng chọn ít nhất một bàn.' : !enough ? `Tổng sức chứa chưa đủ. Cần ít nhất ${guests} chỗ.` : 'Tổ hợp bàn hợp lệ, có thể lưu bố trí.'}</p>
      <div class="layout-actions">${button('LƯU BỐ TRÍ', 'saveTableLayout()', 'btn')}${button('BỎ CHỌN', 'clearLayoutTables()', 'btn btn-outline')}</div>
    </section>
  `);
}

function selectLayoutBooking(id) {
  const target = bookings().find(item => item.id === id);
  write('layoutTarget', id);
  write('layoutArea', target?.area || 'Tầng 1');
  layoutSelectedTables = target ? bookingTableIds(target) : [];
  write('layoutSelectedTables', layoutSelectedTables);
  render();
}

function changeLayoutArea(area) {
  write('layoutArea', area);
  layoutSelectedTables = [];
  write('layoutSelectedTables', layoutSelectedTables);
  render();
}

function toggleLayoutTable(id) {
  const target = getLayoutTarget();
  if (!target) return;
  const area = $('layout-area').value;
  const table = initialTables.find(item => item.id === id);
  if (!isTableActive(table) || table.area !== area || isTableConflicted(id, target)) return;
  layoutSelectedTables = layoutSelectedTables.includes(id)
    ? layoutSelectedTables.filter(value => value !== id)
    : [...layoutSelectedTables, id];
  write('layoutSelectedTables', layoutSelectedTables);
  render();
}

function timeRange(item) {
  const timestamp = parseReservationTimestamp(item.date, item.time);
  if (!Number.isFinite(timestamp)) return null;
  const start = new Date(timestamp);
  // Mỗi lượt đặt giữ bàn 120 phút theo mục 2.3 và BR02 của tiểu luận.
  const end = new Date(start.getTime() + BOOKING_LENGTH);
  return { start, end };
}

function isTableConflicted(tableId, target) {
  const targetRange = timeRange(target);
  if (!targetRange) return false;
  return bookings().some(item => {
    if (item.id === target.id || !bookingIsActive(item) || !bookingTableIds(item).includes(tableId)) return false;
    const range = timeRange(item);
    if (!range) return false;
    return targetRange.start < range.end && range.start < targetRange.end;
  });
}

function clearLayoutTables() {
  layoutSelectedTables = [];
  write('layoutSelectedTables', layoutSelectedTables);
  render();
}

function saveTableLayout() {
  const target = getLayoutTarget();
  if (!target || !bookingIsActive(target)) { alert('Chỉ có thể bố trí cho phiếu còn hiệu lực.'); return; }
  const area = $('layout-area').value;
  const selected = initialTables.filter(table => layoutSelectedTables.includes(table.id));
  if (!selected.length) { alert('Vui lòng chọn ít nhất một bàn.'); return; }
  if (selected.some(table => table.area !== area || !isTableActive(table))) { alert('Các bàn phải thuộc cùng một khu vực.'); return; }
  const capacity = selected.reduce((sum, table) => sum + table.capacity, 0);
  if (capacity < Number(target.guests)) { alert(`Tổng sức chứa ${capacity} chỗ chưa đủ cho ${target.guests} khách.`); return; }
  const conflicts = selected.filter(table => isTableConflicted(table.id, target));
  if (conflicts.length) { alert(`Các bàn ${conflicts.map(table => table.id).join(', ')} bị trùng thời gian. Vui lòng chọn lại.`); return; }
  const ids = selected.map(table => table.id);
  setBookings(bookings().map(item => item.id === target.id ? { ...item, tables: ids, table: ids.join(', '), area } : item));
  layoutSelectedTables = ids;
  write('layoutSelectedTables', layoutSelectedTables);
  alert(`Đã lưu bố trí ${ids.join(', ')} cho phiếu ${target.id}.`);
  render();
}

/* UI-07 - QUÉT MÃ QR */
function checkinPage() {
  return adminShell('checkin', 'QR CHECK-IN', `
    <div class="checkin-layout">
      <section class="checkin-left">
        <div class="sora-qr-intro"><strong>QUÉT MÃ QR CỦA KHÁCH</strong><p>Sử dụng camera quét QR hoặc nhập mã đặt bàn trên phiếu (ví dụ: SORA-T1-0003). Chỉ hiệu lực trong ±15 phút quanh giờ hẹn.</p></div>
        <div class="scan-box"><div class="scan-frame" id="scan-frame"><span>CAMERA QR (TÙY THIẾT BỊ)</span></div></div>
        <div class="sora-inline-actions">${button('BẬT CAMERA', 'startQrScanner()', 'btn btn-outline')}${button('TẮT CAMERA', 'stopQrScanner()', 'btn btn-outline')}</div>
        <p id="camera-status" class="sora-booking-note" role="status">Trên máy không có camera, bạn có thể nhập mã đặt bàn thủ công.</p>
        <div class="field check-code-field"><label for="check-code">Mã QR / Mã đặt bàn</label><input id="check-code" placeholder="Ví dụ: SORA-T1-0003" autocomplete="off" spellcheck="false"></div>
        ${button('KIỂM TRA MÃ', 'checkCode()', 'btn btn-full')}<div id="check-result" aria-live="polite"></div>
      </section>
      <section class="checkin-info"><h2>THÔNG TIN ĐẶT BÀN</h2><div id="check-info"><p>Mã đặt bàn: —</p><p>Khách hàng: —</p><p>Số lượng khách: —</p><p>Khu vực: —</p><p>Bàn: —</p><p>Trạng thái: —</p></div>
      <div id="check-confirm">${button('XÁC NHẬN KHÁCH ĐẾN', 'confirmCheckin()', 'btn btn-full')}</div></section>
    </div>
  `);
}

// V9: Mã QR trên phiếu là booking.id. Để không phá dữ liệu đã tạo,
// check-in vẫn đọc qrToken legacy từ các bản trước. Mã mới ưu tiên khớp id.
// Không kiểm tra chỉ bằng dữ liệu trình duyệt khi đưa vào vận hành thực.
function findBookingByCheckinCode(value) {
  const code = String(value || '').trim().toUpperCase();
  if (!code) return null;
  const all = bookings();
  return all.find(item => String(item.id || '').trim().toUpperCase() === code) ||
    all.find(item => String(item.qrToken || '').trim().toUpperCase() === code) || null;
}
function checkCode() {
  if (!isInternal()) return;
  const code = $('check-code').value.trim().toUpperCase();
  const booking = findBookingByCheckinCode(code);
  if (!booking) {
    localStorage.removeItem('checkinTarget');
    $('check-result').innerHTML = '<p class="error">Không tìm thấy mã QR / mã đặt bàn hợp lệ.</p>';
    $('check-info').innerHTML = '<p>Không có thông tin hợp lệ.</p>';
    return;
  }
  write('checkinTarget', booking.id);
  const now = Date.now(), t = appointmentOf(booking).getTime();
  const validTime = Number.isFinite(t) && Math.abs(now-t)<=CHECKIN_WINDOW;
  const valid = isConfirmed(booking) && validTime;
  $('check-result').innerHTML = valid ? '<p class="success">Mã hợp lệ, có thể xác nhận khách đến.</p>' :
    `<p class="error">${!isConfirmed(booking) ? 'Phiếu không còn ở trạng thái Đã xác nhận hoặc mã đã sử dụng.' : 'Mã QR ngoài khung check-in ±15 phút. Vui lòng xử lý tại quầy.'}</p>`;
  $('check-info').innerHTML = `<p>Mã đặt bàn: <b class="sora-booking-code">${escapeHtml(booking.id)}</b></p><p>Khách hàng: <b>${escapeHtml(booking.name)}</b></p>
    <p>Số khách: <b>${Number(booking.guests)}</b></p><p>Khu vực: <b>${escapeHtml(booking.area)}</b></p>
    <p>Vị trí bàn: <b>${escapeHtml(booking.table)}</b></p><p>Trạng thái: <b>${statusLabel(booking.status)}</b></p>`;
}

function confirmCheckin() {
  if (!isInternal()) return;
  const id=read('checkinTarget'), code=$('check-code')?.value.trim().toUpperCase();
  const booking=findBookingByCheckinCode(code);
  if (!booking || booking.id!==id) { alert('Cần kiểm tra mã QR / mã đặt bàn hợp lệ trước.'); return; }
  const time=appointmentOf(booking).getTime();
  if (!isConfirmed(booking) || !Number.isFinite(time) || Math.abs(Date.now()-time)>CHECKIN_WINDOW) {
    alert('Không thể check-in: phiếu đã xử lý hoặc ngoài khung ±15 phút theo BR05.'); return;
  }
  setBookings(bookings().map(item=>item.id===id?{...item,status:'CHECKED_IN',checkedInAt:new Date().toISOString()}:item));
  localStorage.removeItem('checkinTarget');
  alert('Check-in thành công. Mã QR / mã đặt bàn không thể check-in lần thứ hai.');
  render();
}

let qrCameraStream=null, qrCameraTimer=null;
function stopQrScanner() {
  if (qrCameraTimer) { clearInterval(qrCameraTimer);qrCameraTimer=null; }
  if (qrCameraStream) {qrCameraStream.getTracks().forEach(t=>t.stop());qrCameraStream=null;}
  const el=$('scan-frame'); if(el)el.innerHTML='<span>CAMERA QR (TÙY THIẾT BỊ)</span>';
  const feedback=$('camera-status');if(feedback)feedback.textContent='Đã tắt camera. Có thể nhập mã đặt bàn thủ công.';
}
async function startQrScanner() {
  if (!isInternal()) return;
  const feedback=$('camera-status');
  if (typeof BarcodeDetector==='undefined' || !navigator.mediaDevices?.getUserMedia) {
    if(feedback)feedback.textContent='Trình duyệt/thiết bị chưa hỗ trợ quét QR qua camera. Vui lòng nhập mã đặt bàn thủ công.';return;
  }
  try {
    stopQrScanner();
    const detector=new BarcodeDetector({formats:['qr_code']});
    qrCameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
    if(!$('scan-frame')){stopQrScanner();return;}
    const video=document.createElement('video');video.autoplay=true;video.muted=true;video.playsInline=true;video.srcObject=qrCameraStream;
    $('scan-frame').replaceChildren(video);
    await video.play();
    if(feedback)feedback.textContent='Đang quét mã QR…';
    qrCameraTimer=setInterval(async()=>{
      if(video.readyState<2)return;
      try {
        const codes=await detector.detect(video);
        if(codes.length && codes[0].rawValue) {
          const bookingCode=codes[0].rawValue.trim();stopQrScanner();
          if($('check-code')){$('check-code').value=bookingCode;checkCode();}
        }
      } catch(_e) { /* camera frame chưa sẵn sàng */ }
    },450);
  } catch(e) {
    stopQrScanner();if(feedback)feedback.textContent='Không thể dùng camera: '+String(e.message||e)+'. Hãy nhập mã đặt bàn thủ công.';
  }
}
window.addEventListener('pagehide',stopQrScanner);
function logout() {
  stopQrScanner();
  localStorage.removeItem('currentUser');
  go('login');
}

/* KẾT NỐI HÀM */
Object.assign(window, {
  go, login, toggleSoraMenu, saveSearch, chooseTable, goForm, confirmBooking,
  lookupBooking, openEditModal, openCancelModal, confirmCancelBooking,
  saveBookingChanges, closeBookingModal, filterBookings, selectBooking, changeStatus,
  finishBookings, markNoShow, checkCode, confirmCheckin, logout, selectLayoutBooking, changeLayoutArea, toggleLayoutTable, clearLayoutTables, saveTableLayout,
  editCatalogArea, resetCatalogArea, saveCatalogArea, editCatalogTable, resetCatalogTable, saveCatalogTable,
  startQrScanner, stopQrScanner
});

render();
