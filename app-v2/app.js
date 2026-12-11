import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import * as XLSX from 'https://esm.sh/xlsx@0.18.5';
import jsQR from 'https://esm.sh/jsqr@1.4.0';
import QRCode from 'https://esm.sh/qrcode@1.5.4';

const CFG = window.TNTT_SUPABASE_CONFIG || {};
const root = document.getElementById('app');
const OWNER_GITHUB_LOGIN = 'pqtuan399-maker';
const OWNER_GITHUB_LABEL = '@' + OWNER_GITHUB_LOGIN;
const STAFF_LOGIN_DOMAIN = 'staff.dyhymhhfsgzwglhacqng.supabase.co';
const APP_NAME = 'ĐIỂM DANH THIẾU NHI THÁNH THỂ';
const DEFAULT_LOGO_URL = '../logoxd2017.png?v=20261211-1';
const BRANCH_PROFILES = [
  { name:'CHIÊN CON', age:'4–6 tuổi', motto:'HIỀN LÀNH', desc:'Làm quen với nhà thờ, sinh hoạt cộng đoàn và các việc đạo đức.', tone:'sheep', teamSize:'7–10 em / Đội', flagColor:'Hồng' },
  { name:'ẤU NHI', age:'7–9 tuổi', motto:'NGOAN', desc:'Đào luyện đời sống cầu nguyện, nhân bản và sinh hoạt cộng đoàn.', tone:'junior', teamSize:'7–10 em / Đội', flagColor:'Xanh lá mạ' },
  { name:'THIẾU NHI', age:'10–12 tuổi', motto:'HY SINH', desc:'Sống Lời Chúa và tập thực hành tinh thần hy sinh.', tone:'youth', teamSize:'7–10 em / Đội', flagColor:'Xanh dương' },
  { name:'NGHĨA SĨ', age:'13–15 tuổi', motto:'CHINH PHỤC', desc:'Đào luyện tinh thần dấn bước, trưởng thành và làm tông đồ.', tone:'senior', teamSize:'5–8 em / Đội', flagColor:'Vàng' },
  { name:'HIỆP SĨ', age:'16–18 tuổi', motto:'DẤN THÂN', desc:'Thăng tiến đời sống Kitô hữu và tinh thần dấn thân phục vụ.', tone:'knight', teamSize:'5–8 em / Đội', flagColor:'Nâu đất' }
];
const THEME_STORAGE_KEY = 'tntt-web-theme';
const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => Array.from(parent.querySelectorAll(selector));

const state = {
  client: null,
  session: null,
  context: null,
  unit: null,
  settings: {},
  members: [],
  attendance: [],
  activityRecords: [],
  liturgicalDays: [],
  logs: [],
  classes: [],
  branches: [],
  view: 'dashboard',
  day: dateInVietnam(),
  month: dateInVietnam().slice(0, 7),
  calendarMode: 'month',
  search: '',
  classFilter: 'ALL',
  editingMember: null,
  modal: '',
  busy: false,
  cameraStream: null,
  cameraFrame: 0,
  lastScan: '',
  toastTimer: 0,
  theme: readSavedTheme()
};

function readSavedTheme() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
}

function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, state.theme);
  } catch {
    // Theme still changes for the current page when storage is unavailable.
  }
  applyTheme();
  if (state.session && state.context && state.unit) render();
  else renderLogin();
}

applyTheme();

function dateInVietnam() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function text(value, fallback = '—') {
  const result = String(value ?? '').trim();
  return result ? escapeHtml(result) : fallback;
}

function isOwnerAdmin() {
  return state.context?.is_owner === true &&
    state.unitPermission?.role === 'ADMIN';
}

function roleLabel(role) {
  if (role === 'ADMIN') return 'Quản trị viên';
  if (role === 'PHỤ TRÁCH LỚP') return 'Phụ trách lớp';
  return 'Phụ huynh';
}

function permissionsForUnit() {
  const units = state.context?.units || [];
  return units.find((unit) => unit.unit_id === state.unit?.id) || null;
}

function canManage() {
  return state.unitPermission?.role === 'ADMIN';
}

function canAttend() {
  return ['ADMIN', 'PHỤ TRÁCH LỚP'].includes(state.unitPermission?.role);
}

function attendanceControls() {
  const controls = state.settings?.attendanceControls || {};
  return {
    manualEnabled: controls.manualEnabled !== false,
    qrImageEnabled: controls.qrImageEnabled !== false
  };
}

function notify(message, type = 'info') {
  let toast = $('#toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    document.body.appendChild(toast);
  }
  toast.className = 'toast ' + type;
  toast.textContent = message;
  toast.hidden = false;
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3800);
}

function showFatal(title, detail) {
  root.innerHTML = '<main class="setup-page"><section class="setup-card">' +
    '<img class="login-brand-logo" src="' + DEFAULT_LOGO_URL + '" alt="Logo Xứ đoàn" onerror="this.hidden=true"> <p class="eyebrow">THIẾT LẬP ỨNG DỤNG</p>' +
    '<h1>' + escapeHtml(title) + '</h1><p class="muted">' + escapeHtml(detail) + '</p>' +
    '<div class="setup-help"><b>Thông tin kết nối nằm trong app-v2/config.js.</b>' +
    '<p>Điền Supabase Project URL, publishable/anon key và UUID của xứ đoàn. Không điền service_role key.</p>' +
    '<a href="https://github.com/pqtuan399-maker/diem-danh-tntt/edit/main/app-v2/config.js" target="_blank" rel="noopener noreferrer">Mở file app-v2/config.js để thiết lập</a><p><a href="https://github.com/pqtuan399-maker/diem-danh-tntt/blob/main/app-v2/README.md" target="_blank" rel="noopener noreferrer">Xem hướng dẫn kết nối Supabase</a></p></div>' +
    '</section></main>';
}

function supabaseError(error) {
  const message = error?.message || String(error || 'Có lỗi không xác định.');
  if (/JWT|invalid claim|token/i.test(message)) return 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.';
  if (/permission denied|not allowed|42501/i.test(message)) return 'Tài khoản không có quyền thực hiện thao tác này.';
  if (/does not exist|schema cache/i.test(message)) return 'Cơ sở dữ liệu chưa chạy đủ migration SQL hoặc chưa cập nhật schema cache.';
  return message;
}

async function requireResult(promise) {
  const result = await promise;
  if (result.error) throw result.error;
  return result.data;
}

async function signIn() {
  const redirectTo = CFG.redirectTo || window.location.href.split('#')[0];
  const { error } = await state.client.auth.signInWithOAuth({
    provider: 'github',
    options: { redirectTo, scopes: 'read:user' }
  });
  if (error) throw error;
}

async function signInClassManager(form) {
  const data = new FormData(form);
  const username = String(data.get('username') || '').trim().toLowerCase();
  const password = String(data.get('password') || '');
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) {
    throw new Error('Tên đăng nhập không đúng định dạng.');
  }
  const { error } = await state.client.auth.signInWithPassword({
    email: username + '@' + STAFF_LOGIN_DOMAIN,
    password
  });
  if (error) throw new Error('Tên đăng nhập hoặc mật khẩu chưa chính xác.');
}

async function signOut() {
  stopScanner();
  if (state.realtime) { await state.client.removeChannel(state.realtime); state.realtime = null; }
  if (state.syncTimer) { window.clearInterval(state.syncTimer); state.syncTimer = null; }
  if (state.refreshHandler) { window.removeEventListener('focus', state.refreshHandler); state.refreshHandler = null; }
  await state.client.auth.signOut();
  state.session = null;
  state.context = null;
  state.unit = null;
  renderLogin();
}

async function resolveUser() {
  state.session = (await state.client.auth.getSession()).data.session;
  if (!state.session) {
    renderLogin();
    return;
  }

  try {
    if (state.session.user?.app_metadata?.provider === 'github') {
      await requireResult(state.client.rpc('claim_github_owner'));
    }
    const context = await requireResult(state.client.rpc('get_my_context'));
    state.context = context;
    const units = context.units || [];
    const configuredUnit = units.find((unit) => unit.unit_id === CFG.unitId);
    state.unitPermission = configuredUnit || units[0] || null;
    if (!state.unitPermission) throw new Error('Tài khoản chưa được cấp quyền trong xứ đoàn.');
    state.unit = { id: state.unitPermission.unit_id, name: state.unitPermission.unit_name };
    await loadData();
    bindRealtime();
    render();
  } catch (error) {
    state.context = null;
    root.innerHTML = '<main class="setup-page"><section class="setup-card">' +
      '<img class="login-brand-logo" src="' + DEFAULT_LOGO_URL + '" alt="Logo Xứ đoàn" onerror="this.hidden=true"> <p class="eyebrow">TÀI KHOẢN CHƯA ĐƯỢC CẤP QUYỀN</p>' +
      '<h1>Không thể vào xứ đoàn</h1><p class="muted">' + escapeHtml(supabaseError(error)) + '</p>' +
      '<p class="muted">Tên đăng nhập hoặc mật khẩu chưa đúng, hoặc tài khoản chưa được cấp quyền. Vui lòng liên hệ Quản trị viên.</p>' +
      '<button class="button secondary" data-action="logout">Đăng xuất</button></section></main>';
  }
}

async function fetchAllRows(queryFactory, pageSize = 1000) {
  const rows = [];
  let start = 0;
  while (true) {
    const result = await queryFactory().range(start, start + pageSize - 1);
    if (result.error) throw result.error;
    const page = result.data || [];
    rows.push(...page);
    if (page.length < pageSize) break;
    start += pageSize;
  }
  return rows;
}

async function loadData() {
  if (!state.client || !state.unit) return;
  const unitId = state.unit.id;
  const [year, month] = state.month.split('-').map(Number);
  const monthStart = state.month + '-01';
  const monthEnd = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);

  const requests = {
    members: () => state.client.from('members').select('*').eq('unit_id', unitId).order('sort_order').order('name').order('id'),
    attendance: () => state.client.from('attendance').select('*').eq('unit_id', unitId)
      .gte('attendance_day', monthStart).lt('attendance_day', monthEnd)
      .order('attendance_day', { ascending: false }).order('member_id'),
    activityRecords: () => state.client.from('member_activity_records').select('*').eq('unit_id', unitId)
      .gte('activity_date', monthStart).lt('activity_date', monthEnd)
      .order('activity_date', { ascending: false }).order('created_at', { ascending: false }),
    liturgicalDays: () => state.client.from('liturgical_days').select('*').gte('liturgical_day','2026-11-01').lte('liturgical_day','2027-12-31').order('liturgical_day'),
    classes: () => state.client.from('classes').select('*').eq('unit_id', unitId).order('sort_order').order('name'),
    branches: () => state.client.from('branches').select('*').eq('unit_id', unitId).order('sort_order').order('name'),
    logs: () => state.client.from('attendance_logs').select('*').eq('unit_id', unitId).order('recorded_at', { ascending: false }).order('id', { ascending: false })
  };
  if (!canManage()) delete requests.staff;
  else {
    requests.staff = () => state.client.from('staff_permissions').select('*').eq('unit_id', unitId).order('role').order('email');
  }

  const keys = Object.keys(requests);
  const values = await Promise.all(keys.map(async (key) => [key, await fetchAllRows(requests[key])]));
  const data = Object.fromEntries(values);
  const settingResult = await state.client.from('unit_settings').select('settings').eq('unit_id', unitId).maybeSingle();
  if (settingResult.error) throw settingResult.error;

  state.members = data.members || [];
  state.attendance = data.attendance || [];
  state.activityRecords = data.activityRecords || [];
  state.liturgicalDays = data.liturgicalDays || [];
  state.classes = data.classes || [];
  state.branches = data.branches || [];
  state.settings = settingResult.data?.settings || {};
  state.logs = state.unitPermission.role === 'PHỤ HUYNH' ? [] : (data.logs || []);
  state.staffPermissions = data.staff || [];

  await Promise.all(state.members.map(async (member) => {
    member.photo_url = null;
    if (member.photo_path) {
      const signed = await state.client.storage.from('tntt-private').createSignedUrl(member.photo_path, 3600);
      if (!signed.error) member.photo_url = signed.data.signedUrl;
    }
  }));
  state.logoUrl = null;
  if (state.settings.logoPath) {
    const signedLogo = await state.client.storage.from('tntt-private').createSignedUrl(state.settings.logoPath, 3600);
    if (!signedLogo.error) state.logoUrl = signedLogo.data.signedUrl;
  }
}
function pageTitle() {
  const titles = {
    dashboard: 'Tổng quan',
    calendar: 'Lịch sinh hoạt',
    attendance: 'Điểm danh',
    members: 'Đoàn sinh',
    formation: 'Rèn luyện & điểm số',
    reports: 'Báo cáo tháng',
    logs: 'Nhật ký điểm danh',
    organization: 'Cơ cấu Xứ đoàn',
    admin: 'Quản trị xứ đoàn'
  };
  return titles[state.view] || 'Tổng quan';
}

function navItems() {
  const items = [
    ['dashboard', '◫', 'Tổng quan'],
    ['calendar', '▦', 'Lịch sinh hoạt'],
    ['attendance', '▦', 'Điểm danh'],
    ['members', '♙', 'Đoàn sinh'],
    ['formation', '★', 'Rèn luyện & điểm số'],
    ['organization', '⌘', 'Cơ cấu Xứ đoàn'],
    ['reports', '▤', 'Báo cáo tháng']
  ];
  if (state.unitPermission?.role !== 'PHỤ HUYNH') items.push(['logs', '☷', 'Nhật ký']);
  if (canManage()) items.push(['admin', '⚙', 'Quản trị']);
  return items;
}

function header() {
  const exportButton = isOwnerAdmin()
    ? '<button class="button export-button" data-action="export-xlsx">↓ Xuất Excel dữ liệu</button>'
    : '';
  return '<header class="topbar"><div class="brand">' + (state.logoUrl ? '<img class="brand-logo" src="' + escapeHtml(state.logoUrl) + '" alt="Logo xứ đoàn">' : '<img class="brand-logo" src="' + DEFAULT_LOGO_URL + '" alt="Logo xứ đoàn mặc định" onerror="this.hidden=true">') + '<div><b>ĐIỂM DANH TNTT</b><small>' +
    text(state.unit?.name) + '</small></div></div><div class="top-actions">' + exportButton +
    '<button class="theme-toggle" type="button" data-action="toggle-theme" title="Đổi giao diện Sáng/Tối" aria-label="Đổi giao diện">' + (state.theme === 'dark' ? '☀' : '☾') + '</button>' +
    '<div class="user-chip"><span class="user-dot"></span><span>' + text(state.context?.github_login || state.context?.username || state.context?.email || 'Tài khoản') +
    '<small>' + roleLabel(state.unitPermission?.role) + '</small></span></div>' +
    '<button class="icon-button" title="Đăng xuất" data-action="logout">↪</button></div></header>';
}

function sidebar() {
  const links = navItems().map((item) =>
    '<button class="nav-link ' + (state.view === item[0] ? 'active' : '') +
    '" data-view="' + item[0] + '"><span class="nav-icon">' + item[1] +
    '</span><span>' + item[2] + '</span></button>'
  ).join('');
  return '<aside class="sidebar"><div class="sidebar-caption">MENU CHÍNH</div>' + links +
    '<div class="sidebar-foot"><span class="online-dot"></span> Kết nối cơ sở dữ liệu</div></aside>';
}

function pageDashboard() {
  const todayRows = state.attendance.filter((row) => row.attendance_day === state.day);
  const activeMembers = state.members.filter((member) => member.active);
  const uiText = state.settings?.uiText || {};
  const presentRows = todayRows.filter(row => (row.status || 'PRESENT') === 'PRESENT');
  const presentIds = new Set(presentRows.map((row) => row.member_id));
  const excusedCount = todayRows.filter(row => row.status === 'EXCUSED').length;
  const unexcusedCount = todayRows.filter(row => row.status === 'UNEXCUSED').length;
  const lateCount = todayRows.filter(row => Number(row.late_minutes || 0) > 0).length;
  const rate = activeMembers.length ? Math.round(presentIds.size / activeMembers.length * 100) : 0;
  const recent = todayRows.slice(0, 8).map((row) => {
    const member = state.members.find((item) => item.id === row.member_id);
    const status=row.status||'PRESENT';
    const tone=status==='PRESENT'?'success':status==='EXCUSED'?'warning':'danger';
    return '<tr><td><b>' + text(member?.name) + '</b><small>' + text(row.member_id) + '</small></td>' +
      '<td>' + text(member?.class_name) + '</td><td><span class="pill '+tone+'">' + text(attendanceStatusLabel(status)) + '</span>'+(row.late_minutes?'<small>Trễ '+row.late_minutes+' phút</small>':'')+'</td>' +
      '<td>' + text(new Date(row.recorded_at).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })) + '</td></tr>';
  }).join('');
  const branchCards = BRANCH_PROFILES.map((profile) => {
    const count = activeMembers.filter((member) => normalizeBranch(member.branch) === normalizeBranch(profile.name)).length;
    return '<article class="branch-card ' + profile.tone + '">' +
      '<div class="branch-card-top"><span class="branch-seal">' + branchInitial(profile.name) + '</span><span class="branch-age">' + profile.age + '</span></div>' +
      '<h3>' + profile.name + '</h3><p class="branch-motto">' + profile.motto + '</p>' +
      '<div class="branch-card-bottom"><strong>' + count + '</strong><span>đoàn sinh hoạt động</span></div><div class="branch-card-meta">Cờ Đội: ' + profile.flagColor + '</div></article>';
  }).join('');
  return '<section class="welcome-panel"><div class="welcome-copy"><p class="eyebrow">XỨ ĐOÀN GIOAN DON BOSCO · TRÌNH XUYÊN</p>' +
    '<h1>' + text(uiText.welcomeTitle || 'Chào mừng trở lại!') + '</h1><p>' + text(uiText.welcomeDescription || 'Quản lý sinh hoạt, điểm danh và hành trình thăng tiến của đoàn sinh trong một không gian thống nhất.') + '</p>' +
    '<div class="welcome-motto"><span>KHẨU HIỆU CHUNG</span><b>' + text(uiText.unitMotto || 'HY SINH') + '</b></div></div>' +
    '<div class="welcome-actions"><label class="date-field">Ngày xem <input type="date" id="dashboard-day" value="' + escapeHtml(state.day) + '"></label>' +
    (canAttend() ? '<button class="button primary" data-view="attendance">▦ Mở điểm danh</button>' : '') +
    '<button class="button welcome-secondary" data-view="organization">Xem cơ cấu xứ đoàn →</button></div></section>' +
    '<section class="metric-grid">' +
    metric('Đoàn sinh hoạt động', activeMembers.length, 'Hồ sơ đang sinh hoạt', 'blue') +
    metric('Có mặt', presentIds.size, 'Tỷ lệ hiện diện '+rate+'%', 'green') +
    metric('Vắng có phép · P', excusedCount, 'Có xin phép', 'amber') +
    metric('Vắng không phép · X', unexcusedCount, lateCount+' đoàn sinh đi trễ', 'purple') +
    '</section>' +
    '<section class="section-heading"><div><p class="eyebrow">NĂM NGÀNH TNTT</p><h2>Hành trình thăng tiến</h2><p class="muted">Độ tuổi và khẩu hiệu theo Nội quy Thiếu Nhi Thánh Thể Việt Nam.</p></div><button class="button secondary" data-view="organization">Xem cơ cấu đầy đủ</button></section>' +
    '<section class="branch-grid">' + branchCards + '</section>' +
    '<section class="panel"><div class="panel-heading"><div><p class="eyebrow">GHI NHẬN TRONG NGÀY</p><h2>Lượt điểm danh gần đây</h2><p class="muted">Các đoàn sinh đã được ghi nhận ngày ' + text(state.day) + '.</p></div>' +
    '<button class="button secondary" data-view="attendance">Mở danh sách →</button></div>' +
    '<div class="table-wrap"><table><thead><tr><th>Đoàn sinh</th><th>Lớp quản lý</th><th>Trạng thái</th><th>Giờ ghi nhận</th></tr></thead><tbody>' +
    (recent || '<tr><td colspan="4" class="empty-cell">Chưa có lượt điểm danh trong ngày.</td></tr>') +
    '</tbody></table></div></section>';
}

function normalizeBranch(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function branchInitial(name) {
  return String(name || '').split(/\s+/).map((part) => part[0] || '').join('').slice(0, 2);
}


function scarfRulesPanel() {
  const rows = [
    ['Chiên Con','Hồng','Không viền','Đỏ','Đội trưởng / Đội phó: 1 viền đỏ'],
    ['Ấu Nhi','Xanh lá mạ','Không viền','Vàng','Đội trưởng / Đội phó: 1 viền vàng'],
    ['Thiếu Nhi','Xanh dương','Không viền','Vàng','Đội trưởng / Đội phó: 1 viền vàng'],
    ['Nghĩa Sĩ','Vàng nghệ','Không viền','Đỏ','Đội trưởng / Đội phó: 1 viền đỏ'],
    ['Hiệp Sĩ','Nâu đất','Không viền','Vàng','Đội trưởng / Đội phó: 1 viền vàng'],
    ['Dự trưởng','Đỏ','Không viền','Vàng',''],
    ['Huynh trưởng','Đỏ','1 viền vàng','Vàng','Khăn Huynh trưởng'],
    ['Trợ tá','Đỏ','Viền xanh dương','Xanh dương',''],
    ['Huấn luyện viên','Tím','Viền vàng; thêm xanh dương (cấp II), xanh mạ non (cấp III)','Vàng',''],
    ['Trợ úy','Đỏ','Viền trắng','Trắng',''],
    ['Tuyên úy','Trắng','Viền vàng','Vàng','']
  ];
  return '<section class="panel"><div class="panel-heading"><div><p class="eyebrow">ĐIỀU 63 · NỘI QUY TNTT VIỆT NAM</p><h2>Quy chuẩn khăn quàng và Thánh Giá</h2><p class="muted">Màu khăn, màu Thánh Giá và viền khăn được ghi theo Nội quy; chức vụ đội trưởng/đội phó có quy định viền riêng.</p></div></div><div class="table-wrap"><table class="scarf-table"><thead><tr><th>Ngành / chức vụ</th><th>Màu khăn</th><th>Viền khăn</th><th>Thánh Giá</th><th>Ghi chú</th></tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map((v,i)=>'<td>'+(i===1||i===2||i===3?'<span class="scarf-chip '+String(v).toLowerCase().replace(/[^a-z0-9]+/g,'-')+'">'+v+'</span>':v)+'</td>').join('')+'</tr>').join('')+
    '</tbody></table></div><p class="hint-inline">Nguồn: Điều 63, Nội quy Thiếu Nhi Thánh Thể Việt Nam do TGP Hà Nội đăng tải.</p></section>';
}


function leadershipRolesPanel() {
  const groups = [
    ['BAN TUYÊN ÚY','Tổng Tuyên úy · Tuyên úy Miền · Tuyên úy Liên đoàn · Tuyên úy Hiệp đoàn · Tuyên úy Xứ đoàn','Đồng hành và hướng dẫn đời sống thiêng liêng theo cấp tổ chức.'],
    ['BAN ĐIỀU HÀNH XỨ ĐOÀN','Xứ đoàn trưởng · Phó đặc trách quản trị · Phó đặc trách huấn luyện · Thư ký · Thủ quỹ · Trưởng ngành · Ủy viên','Thành phần được nêu tại Điều 27 Nội quy.'],
    ['BAN ĐIỀU HÀNH HIỆP ĐOÀN','Hiệp đoàn trưởng · Phó quản trị · Phó huấn luyện · Thư ký · Thủ quỹ · Ủy viên · Các Xứ đoàn trưởng','Cơ cấu điều hành cấp Hiệp đoàn theo Điều 30.'],
    ['BAN ĐIỀU HÀNH LIÊN ĐOÀN','Liên đoàn trưởng · Phó quản trị · Phó Nghiên huấn · Thư ký · Thủ quỹ · Các Hiệp đoàn trưởng · Ủy viên','Cơ cấu điều hành cấp Liên đoàn theo Điều 33.'],
    ['ĐIỀU HÀNH NGÀNH VÀ PHÂN ĐOÀN','Ngành trưởng · Ngành phó · Phân đoàn trưởng · Phân đoàn phó','Điều hành, phối hợp và huấn luyện các đơn vị trực thuộc.'],
    ['ĐIỀU HÀNH CHI ĐOÀN VÀ ĐỘI','Chi đoàn trưởng · Huynh trưởng phụ tá · Đội trưởng · Đội phó','Đội là đơn vị căn bản; Chi đoàn gồm 3–5 Đội cùng ngành và cùng phái tính.'],
    ['CÁC THÀNH PHẦN PHỤC VỤ VÀ ĐÀO LUYỆN','Huynh trưởng cấp I–III · Dự trưởng · Trợ tá · Trợ úy · Huấn luyện viên','Khăn quàng và viền khăn áp dụng theo Điều 63; cấp hiệu Huynh trưởng/đoàn sinh theo Điều 65.']
  ];
  return '<section class="panel"><div class="panel-heading"><div><p class="eyebrow">ĐIỀU 14 · 22–33 · 63–65</p><h2>Danh mục chức vụ và vai trò trong Phong trào</h2><p class="muted">Danh mục được nhóm theo cấp tổ chức; chức danh thực tế được Xứ đoàn phân công và xác nhận theo thẩm quyền.</p></div></div><div class="leadership-grid">'+
    groups.map(([title,roles,desc])=>'<article class="leadership-card"><span>'+title+'</span><b>'+roles+'</b><small>'+desc+'</small></article>').join('')+
    '</div></section>';
}

function pageOrganization() {
  const total = state.members.filter((member) => member.active).length;
  const branchCards = BRANCH_PROFILES.map((profile) => {
    const members = state.members.filter((member) => member.active && normalizeBranch(member.branch) === normalizeBranch(profile.name));
    return '<article class="org-branch-card ' + profile.tone + '"><div class="org-branch-heading"><span class="branch-seal">' + branchInitial(profile.name) + '</span>' +
      '<div><p class="eyebrow">' + profile.age + '</p><h3>Ngành ' + profile.name.toLocaleLowerCase('vi') + '</h3></div><span class="org-count">' + members.length + '</span></div>' +
      '<p class="org-motto">“' + profile.motto + '”</p><p class="muted">' + profile.desc + '</p>' +
      '<div class="org-ranks"><span>CẤP I</span><span>CẤP II</span><span>CẤP III</span></div>' +
      '<div class="org-branch-foot"><span>' + profile.teamSize + '</span><span>Cờ Đội: ' + profile.flagColor + '</span><span>' + members.length + ' đoàn sinh</span></div></article>';
  }).join('');
  return '<section class="page-intro"><div><p class="eyebrow">TỔ CHỨC VÀ ĐIỀU HÀNH</p><h1>Cơ cấu Xứ đoàn</h1>' +
    '<p class="muted">Khung tổ chức được trình bày theo Nội quy Thiếu Nhi Thánh Thể Việt Nam.</p></div>' +
    '<button class="button secondary" data-view="admin">Quản trị danh mục</button></section>' +
    '<section class="org-overview panel"><div class="org-overview-copy"><p class="eyebrow">TRUNG TÂM VÀ NGUỒN SỐNG</p><h2>Chúa Giêsu Thánh Thể</h2>' +
    '<p class="muted">Trung tâm và nguồn động lực cho đời sống đức tin; Lời Chúa là nền tảng giáo dục, thánh hóa và hướng dẫn đời sống.</p></div>' +
    '<div class="org-stat"><strong>' + total + '</strong><span>đoàn sinh đang sinh hoạt</span></div></section>' +
    '<section class="section-heading"><div><p class="eyebrow">ĐIỀU 19 · ĐIỀU 21</p><h2>Năm ngành theo lứa tuổi</h2><p class="muted">Mỗi ngành có độ tuổi và khẩu hiệu riêng; khẩu hiệu chung của phong trào là “Hy sinh”.</p></div></section>' +
    '<section class="org-branch-grid">' + branchCards + '</section>' +
    '<section class="panel org-hierarchy-panel"><div class="panel-heading"><div><p class="eyebrow">ĐIỀU 22–27</p><h2>Hệ thống tổ chức hàng đội</h2><p class="muted">Các cấp tổ chức từ đoàn sinh đến Xứ đoàn.</p></div></div>' +
    '<div class="hierarchy-flow">' +
    '<div class="hierarchy-node highest"><span class="hierarchy-kicker">CẤP ĐƠN VỊ</span><strong>XỨ ĐOÀN</strong><small>Cha Tuyên úy · Ban Điều hành Xứ đoàn</small></div><div class="hierarchy-link"></div>' +
    '<div class="hierarchy-node"><span class="hierarchy-kicker">NGÀNH</span><strong>5 NGÀNH TNTT</strong><small>Chiên con · Ấu nhi · Thiếu nhi · Nghĩa sĩ · Hiệp sĩ</small></div><div class="hierarchy-link"></div>' +
    '<div class="hierarchy-node"><span class="hierarchy-kicker">PHÂN ĐOÀN</span><strong>PHÂN ĐOÀN</strong><small>Các Chi đoàn nam và nữ cùng ngành hợp thành Phân đoàn</small></div><div class="hierarchy-link"></div>' +
    '<div class="hierarchy-node"><span class="hierarchy-kicker">CHI ĐOÀN</span><strong>CHI ĐOÀN</strong><small>3–5 Đội cùng ngành và cùng phái tính</small></div><div class="hierarchy-link"></div>' +
    '<div class="hierarchy-node"><span class="hierarchy-kicker">ĐƠN VỊ CĂN BẢN</span><strong>ĐỘI</strong><small>Đội trưởng · Đội phó · Số đoàn sinh theo từng ngành</small></div><div class="hierarchy-link"></div>' +
    '<div class="hierarchy-node members"><span class="hierarchy-kicker">THÀNH VIÊN</span><strong>ĐOÀN SINH</strong><small>Hồ sơ cá nhân · Ngành · Ngày sinh · QR điểm danh</small></div></div>' +
    '<div class="notice org-note">Lưu ý: “Lớp quản lý” trong phần mềm hiện tại được giữ như một danh mục vận hành riêng. Không tự xem Lớp là Đội, Chi đoàn hay Phân đoàn. Việc khai báo danh sách các cấp tổ chức thực tế sẽ được thực hiện ở bước cấu hình cơ cấu dữ liệu.</div></section>' +
    scarfRulesPanel() + leadershipRolesPanel() + '<section class="panel bylaw-source-panel"><div><p class="eyebrow">TÀI LIỆU THAM CHIẾU</p><h2>Nội quy Thiếu Nhi Thánh Thể Việt Nam</h2><p class="muted">Tham chiếu Điều 1–4, 13–16, 19–29 và 66. Phần mềm quản lý dữ liệu và hỗ trợ vận hành; không thay thế Nội quy, Nghi thức hoặc thẩm quyền điều hành của Xứ đoàn.</p></div><a class="button secondary" href="https://thieunhithanhthevn.net/noi-quy-thieu-nhi-thanh-the-viet-nam" target="_blank" rel="noopener noreferrer">Đọc Nội quy chính thức ↗</a></section>' + '<section class="panel formation-panel"><div class="panel-heading"><div><p class="eyebrow">ĐIỀU 9–17</p><h2>Nếp sống và chương trình đào luyện</h2><p class="muted">Giao diện nhắc lại các trục sinh hoạt theo Nội quy; lịch sinh hoạt thực tế sẽ do Xứ đoàn cấu hình.</p></div></div>' +
    '<div class="formation-grid">' +
    '<article><span class="formation-icon">✦</span><b>Ngày Thánh Thể</b><p>Dâng ngày, dâng lễ, rước lễ, đọc Lời Chúa, lần chuỗi, viếng Chúa, hy sinh, bác ái và tông đồ.</p></article>' +
    '<article><span class="formation-icon">✚</span><b>Hoa thiêng</b><p>Kiểm điểm đời sống thiêng liêng hằng ngày cách chân thành và bền tâm.</p></article>' +
    '<article><span class="formation-icon">⌂</span><b>Họp Đội · Họp Chi đoàn</b><p>Hai hình thức hội họp chính để đoàn sinh được đào luyện theo Chương trình Thăng tiến của Ngành và cấp.</p></article>' +
    '<article><span class="formation-icon">↗</span><b>Chương trình thăng tiến</b><p>Giáo lý, nhân bản, phong trào TNTT và kỹ năng chuyên môn; các cấp I, II, III được trắc nghiệm hằng năm.</p></article>' +
    '<article><span class="formation-icon">◷</span><b>Hội đồng Huynh trưởng</b><p>Họp mỗi tháng một lần để kiểm điểm tình hình sinh hoạt và đặt chương trình cho tháng kế tiếp.</p></article>' +
    '</div></section>' +'<section class="panel"><div class="panel-heading"><div><p class="eyebrow">ĐIỀU 27–29</p><h2>Ban Điều hành Xứ đoàn</h2><p class="muted">Các chức vụ phong trào được tách biệt với quyền đăng nhập ứng dụng.</p></div></div>' +
    '<div class="leadership-grid"><div class="leadership-card"><span>LINH HƯỚNG</span><b>Cha Tuyên úy</b><small>Dẫn dắt Xứ đoàn</small></div>' +
    '<div class="leadership-card"><span>BAN THƯỜNG VỤ</span><b>Xứ đoàn trưởng</b><small>Điều hành chung</small></div>' +
    '<div class="leadership-card"><span>BAN THƯỜNG VỤ</span><b>Phó đặc trách quản trị</b><small>Phối hợp quản trị</small></div>' +
    '<div class="leadership-card"><span>BAN THƯỜNG VỤ</span><b>Phó đặc trách huấn luyện</b><small>Phối hợp huấn luyện</small></div>' +
    '<div class="leadership-card"><span>BAN THƯỜNG VỤ</span><b>Thư ký · Thủ quỹ</b><small>Hành chính và tài chính</small></div>' +
    '<div class="leadership-card"><span>THÀNH VIÊN</span><b>Trưởng ngành · Ủy viên</b><small>Cộng tác với Cha Tuyên úy và Ban Điều hành</small></div></div></section>';
}

function metric(label, value, note, color) {
  return '<article class="metric-card"><div class="metric-top"><span>' + label +
    '</span><i class="metric-symbol ' + color + '"></i></div><strong>' + value +
    '</strong><small>' + note + '</small></article>';
}

function attendanceStatusLabel(status) {
  return status === 'PRESENT' ? 'Có' : status === 'EXCUSED' ? 'P' : status === 'UNEXCUSED' ? 'X' : 'Chưa ghi nhận';
}

function memberRows(list, attendanceRows, canMark) {
  if (!list.length) return '<tr><td colspan="6" class="empty-cell">Không tìm thấy thành viên phù hợp.</td></tr>';
  const byMember = new Map(attendanceRows.map(row => [row.member_id,row]));
  return list.map((member) => {
    const row = byMember.get(member.id);
    const status = row?.status || '';
    const statusPill = '<span class="pill '+(status==='PRESENT'?'success':status==='EXCUSED'?'warning':status==='UNEXCUSED'?'danger':'neutral')+'">'+text(attendanceStatusLabel(status))+'</span>';
    const controls = canMark
      ? '<div class="attendance-edit"><select class="attendance-status" aria-label="Trạng thái điểm danh"><option value="PRESENT" '+(status==='PRESENT'?'selected':'')+'>Có</option><option value="EXCUSED" '+(status==='EXCUSED'?'selected':'')+'>P · Vắng có phép</option><option value="UNEXCUSED" '+(status==='UNEXCUSED'?'selected':'')+'>X · Vắng không phép</option></select><input class="attendance-late" type="number" min="0" max="600" step="1" value="'+(row?.late_minutes||0)+'" placeholder="Trễ (phút)" aria-label="Số phút đi trễ"><input class="attendance-note" maxlength="1000" value="'+escapeHtml(row?.note||'')+'" placeholder="Ghi chú…" aria-label="Ghi chú"><button class="button compact" data-action="save-attendance" data-id="'+escapeHtml(member.id)+'">Lưu</button></div>'
      : statusPill+(row?.late_minutes?'<small>Trễ '+row.late_minutes+' phút</small>':'')+(row?.note?'<small>'+text(row.note)+'</small>':'');
    const memberActions = canManage() ? ' <button class="button text-button" data-action="edit-member" data-id="'+escapeHtml(member.id)+'">Sửa hồ sơ</button>' : '';
    return '<tr><td><div class="member-line">'+(member.photo_url?'<img src="'+escapeHtml(member.photo_url)+'" alt="" class="member-avatar">':'<span class="avatar-fallback">'+escapeHtml(String(member.name||'T').slice(0,1).toUpperCase())+'</span>')+'<div><b>'+text(member.name)+'</b><small>'+text(member.id)+'</small></div></div></td><td>'+text(member.class_name)+'</td><td>'+text(member.branch)+'</td><td>'+controls+'</td><td>'+text(row?.method||'—')+'</td><td class="actions-cell">'+memberActions+'</td></tr>';
  }).join('');
}

function pageCalendar() {
  const [year, month] = state.month.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const labels = ['T2','T3','T4','T5','T6','T7','CN'];
  const monthNames = ['Tháng Một','Tháng Hai','Tháng Ba','Tháng Tư','Tháng Năm','Tháng Sáu','Tháng Bảy','Tháng Tám','Tháng Chín','Tháng Mười','Tháng Mười Một','Tháng Mười Hai'];
  const mode = state.calendarMode || 'month';
  const dayMap = new Map((state.liturgicalDays||[]).map(row=>[row.liturgical_day,row]));
  const selectedLiturgical = dayMap.get(state.day);
  const cells = [];
  for (let i=0;i<offset;i++) cells.push('<span class="calendar-empty"></span>');
  for (let d=1;d<=count;d++) {
    const iso=year+'-'+String(month).padStart(2,'0')+'-'+String(d).padStart(2,'0');
    const selected=iso===state.day, today=iso===dateInVietnam();
    const n=state.attendance.filter(row=>row.attendance_day===iso).length;
    const lit=dayMap.get(iso);
    const color=String(lit?.liturgical_color||'').toLocaleLowerCase('vi');
    const tone=color.includes('trắng')?'white':color.includes('tím')?'purple':color.includes('đỏ')?'red':color.includes('xanh')?'green':color.includes('hồng')?'pink':'';
    cells.push('<button class="calendar-day '+(selected?'selected ':'')+(today?'today ':'')+(lit?'has-liturgy ':'')+'" data-calendar-day="'+iso+'"><b>'+d+'</b>'+(lit?'<span class="liturgical-dot '+tone+'"></span><small>'+escapeHtml((lit.liturgical_title||'').slice(0,34))+'</small>':'')+(n?'<small>'+n+' lượt điểm danh</small>':'')+'</button>');
  }
  const grid='<div class="calendar-grid">'+labels.map(x=>'<span class="calendar-weekday">'+x+'</span>').join('')+cells.join('')+'</div>';
  const weekStart=(()=>{const d=new Date(state.day+'T00:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));return d;})();
  const week=Array.from({length:7},(_,i)=>{const d=new Date(weekStart);d.setDate(d.getDate()+i);const iso=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');const lit=dayMap.get(iso);return '<button class="calendar-day '+(iso===state.day?'selected':'')+'" data-calendar-day="'+iso+'"><b>'+d.getDate()+'</b><small>'+labels[i]+'</small>'+(lit?'<small>'+escapeHtml((lit.liturgical_title||'').slice(0,34))+'</small>':'')+'</button>';}).join('');
  const yearGrid=monthNames.map((n,i)=>'<button class="calendar-month-card" data-action="calendar-pick-month" data-month="'+year+'-'+String(i+1).padStart(2,'0')+'"><b>'+n+'</b><small>'+year+'</small></button>').join('');
  const detail='<div class="calendar-selected-day"><span>'+new Date(state.day+'T00:00:00').toLocaleDateString('vi-VN',{weekday:'long',day:'2-digit',month:'long',year:'numeric'})+'</span><strong>'+state.day+'</strong><p>Ngày được chọn để liên kết với điểm danh.</p></div>';
  const liturgicalDetail=selectedLiturgical
    ? '<section class="liturgical-detail"><div class="liturgical-detail-head"><div><p class="eyebrow">THÔNG TIN PHỤNG VỤ THAM KHẢO</p><h3>'+text(selectedLiturgical.liturgical_title,'Ngày phụng vụ')+'</h3></div><span class="liturgical-color-tag">'+text(selectedLiturgical.liturgical_color,'Chưa ghi màu')+'</span></div>' +
      (selectedLiturgical.liturgical_rank?'<p><b>Bậc lễ:</b> '+text(selectedLiturgical.liturgical_rank)+'</p>':'')+
      (selectedLiturgical.readings?'<p><b>Bài đọc:</b> '+text(selectedLiturgical.readings)+'</p>':'')+
      (selectedLiturgical.notes?'<details><summary>Ghi chú phụng vụ và mục vụ</summary><p class="liturgical-notes">'+escapeHtml(selectedLiturgical.notes).replace(/\n/g,'<br>')+'</p></details>':'')+
      '</section>'
    : '<section class="liturgical-detail empty"><b>Chưa có dữ liệu phụng vụ cho ngày này.</b><p>Ngày này chưa nằm trong phần lịch đã được TGP Hà Nội công bố hoặc chưa đồng bộ.</p></section>';
  const body=mode==='year'?'<div class="calendar-year-grid">'+yearGrid+'</div>':mode==='week'?'<div class="calendar-week-grid">'+week+'</div>':mode==='day'?detail:grid;
  const syncButton=canManage()?'<button class="button secondary" data-action="sync-liturgical-calendar">Đồng bộ dữ liệu lịch TGP</button>':'';
  return '<section class="page-intro"><div><p class="eyebrow">LỊCH SINH HOẠT XỨ ĐOÀN</p><h1>Lịch sinh hoạt</h1><p class="muted">Chọn ngày để xem lịch sinh hoạt và mở nhanh điểm danh. Thông tin phụng vụ chỉ hiển thị bổ trợ khi có dữ liệu.</p></div><div class="toolbar-actions"><button class="button secondary" data-action="calendar-today">Hôm nay</button>'+syncButton+'</div></section>'+
    '<section class="panel calendar-panel"><div class="calendar-toolbar"><button class="icon-button" data-action="calendar-prev">‹</button><div><h2>'+monthNames[month-1]+' '+year+'</h2><p class="muted">Ngày đang chọn: '+state.day+'</p></div><button class="icon-button" data-action="calendar-next">›</button></div>'+
    '<div class="calendar-modes">'+[['day','Ngày'],['week','Tuần'],['month','Tháng'],['year','Năm']].map(([k,v])=>'<button class="button '+(mode===k?'primary':'secondary')+'" data-action="calendar-mode" data-mode="'+k+'">'+v+'</button>').join('')+'</div>'+
    (mode==='year'?'<label class="calendar-month-select">Chọn năm <input id="calendar-year" type="number" min="2020" max="2100" value="'+year+'"></label>':'<label class="calendar-month-select">Chọn tháng <input id="calendar-month" type="month" value="'+state.month+'"></label>')+
    body+liturgicalDetail+'<div class="calendar-selection"><div><small>NGÀY ĐÃ CHỌN</small><strong>'+state.day+'</strong></div><button class="button primary" data-action="use-calendar-day">Điểm danh ngày này</button></div></section>'+
    '<section class="panel calendar-source"><p class="muted">Lịch ngày được dùng chung với chức năng điểm danh. Thông tin phụng vụ là dữ liệu tham khảo, không thay thế lịch sinh hoạt do Xứ đoàn thông báo.</p></section>';
}

function pageAttendance() {
  const controls = attendanceControls();
  const dayRows = state.attendance.filter((row) => row.attendance_day === state.day);
  const count = status => dayRows.filter(row => row.status === status).length;
  let list = state.members.filter((member) => member.active);
  if (state.classFilter !== 'ALL') list = list.filter((member) => member.class_name === state.classFilter);
  if (state.search) {
    const query = state.search.toLocaleLowerCase('vi');
    list = list.filter((member) => [member.id, member.name, member.class_name].join(' ').toLocaleLowerCase('vi').includes(query));
  }
  const tools = canAttend()
    ? '<button class="button primary" data-action="scan-camera">▣ Quét QR bằng camera</button>' +
      (controls.qrImageEnabled ? '<label class="button secondary file-button">Đọc ảnh QR<input type="file" id="qr-image" accept="image/*" hidden></label>' : '') +
      (controls.manualEnabled ? '<span class="hint-inline">Có thể ghi nhận Có / P / X, số phút trễ và ghi chú ngay trong danh sách.</span>' : '<span class="hint-inline">Điểm danh thủ công đang tắt.</span>')
    : '<span class="hint-inline">Chế độ xem, không có quyền điểm danh.</span>';
  return '<section class="page-intro"><div><p class="eyebrow">GHI NHẬN HIỆN DIỆN</p><h1>Điểm danh</h1><p class="muted">Quét QR hoặc ghi nhận thủ công. Mỗi đoàn sinh có trạng thái, số phút đi trễ và ghi chú riêng.</p></div>' +
    '<label class="date-field">Ngày điểm danh <input type="date" id="attendance-day" value="' + escapeHtml(state.day) + '"></label></section>' +
    '<section class="metric-grid">'+metric('Có mặt',count('PRESENT'),'Bao gồm người đi trễ','green')+metric('Vắng có phép · P',count('EXCUSED'),'Có lý do / xin phép','blue')+metric('Vắng không phép · X',count('UNEXCUSED'),'Không có phép','amber')+metric('Chưa ghi nhận',Math.max(0,list.length-dayRows.length),'Chưa chọn trạng thái','purple')+'</section>' +
    '<section class="panel attendance-toolbar"><div class="toolbar-actions">' + tools + '</div>' +
    '<div class="filter-row"><input id="member-search" class="search-input" type="search" placeholder="Tìm tên hoặc mã thành viên…" value="' + escapeHtml(state.search) + '">' +
    '<select id="class-filter"><option value="ALL">Tất cả lớp</option>' +
    state.classes.map((item) => '<option value="' + escapeHtml(item.name) + '" ' + (state.classFilter === item.name ? 'selected' : '') + '>' + text(item.name) + '</option>').join('') +
    '</select></div></section>' +
    '<section class="panel"><div class="panel-heading"><div><h2>Danh sách điểm danh</h2><p class="muted">' + dayRows.length + ' / ' + list.length + ' đoàn sinh đã được ghi trạng thái.</p></div><span class="pill info">' + text(state.day) + '</span></div><div class="table-wrap"><table><thead><tr><th>Đoàn sinh</th><th>Lớp</th><th>Ngành</th><th>Trạng thái · Đi trễ · Ghi chú</th><th>Phương thức</th><th>Hồ sơ</th></tr></thead><tbody>' +
    memberRows(list, dayRows, canAttend() && controls.manualEnabled) +
    '</tbody></table></div></section>';
}

function pageMembers() {
  let list = state.members.slice();
  if (state.search) {
    const q = state.search.toLocaleLowerCase('vi');
    list = list.filter((member) => [member.name, member.id, member.class_name, member.branch].join(' ').toLocaleLowerCase('vi').includes(q));
  }
  if (state.classFilter !== 'ALL') list = list.filter((member) => member.class_name === state.classFilter);
  const activeCount = state.members.filter((member) => member.active).length;
  const adminTools = canManage()
    ? '<button class="button primary" data-action="new-member">+ Thêm đoàn sinh</button><button class="button secondary" data-action="print-all-qr">In / lưu PDF QR hàng loạt</button>'
    : '<span class="hint-inline">Chỉ xem danh sách trong phạm vi được cấp.</span>';
  return '<section class="page-intro"><div><p class="eyebrow">HỒ SƠ XỨ ĐOÀN</p><h1>Đoàn sinh</h1><p class="muted">' + activeCount + ' đoàn sinh đang sinh hoạt.</p></div></section>' +
    '<section class="panel"><div class="panel-heading"><div><h2>Danh sách đoàn sinh</h2><p class="muted">Mã đoàn sinh ổn định dùng để đối chiếu QR.</p></div><div class="toolbar-actions">' + adminTools + '</div></div>' +
    (canManage() ? '<form id="member-import-form" class="inline-form"><input name="workbook" type="file" accept=".xlsx,.xls,.csv" required><button class="button secondary" type="submit">Nhập Excel hàng loạt</button></form><p class="hint-inline">Cột mẫu: name, dob, class_name, branch, parent_name, phone, gender, progression_level, id (không bắt buộc).</p>' : '') +
    (canManage() ? '<form id="member-photo-import-form" class="inline-form"><input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required><button class="button secondary" type="submit">Cập nhật ảnh hàng loạt</button></form><p class="hint-inline">Đặt tên ảnh trùng mã đoàn sinh, ví dụ MA_DOAN_SINH.jpg.</p>' : '') +
    '<div class="filter-row"><input id="member-search" class="search-input" type="search" placeholder="Tìm tên, mã, lớp…" value="' + escapeHtml(state.search) + '">' +
    '<select id="class-filter"><option value="ALL">Tất cả lớp</option>' + state.classes.map((item) => '<option value="' + escapeHtml(item.name) + '" ' + (state.classFilter === item.name ? 'selected' : '') + '>' + text(item.name) + '</option>').join('') + '</select></div>' +
    '<div class="table-wrap"><table><thead><tr><th>Thành viên</th><th>Lớp</th><th>Ngành</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>' +
    list.map((member) => '<tr><td><div class="member-line">' + (member.photo_url ? '<img src="' + escapeHtml(member.photo_url) + '" alt="" class="member-avatar">' : '<span class="avatar-fallback">' + escapeHtml(String(member.name || 'T').slice(0, 1).toUpperCase()) + '</span>') + '<div><b>' + text(member.name) + '</b><small>' + text(member.id) + '</small></div></div></td><td>' + text(member.class_name) +
      '</td><td>' + text(member.branch) + '</td><td><span class="pill ' + (member.active ? 'success' : 'neutral') + '">' + (member.active ? 'Đang sinh hoạt' : 'Đã ngừng') + '</span></td><td class="actions-cell">' +
      '<button class="button text-button" data-action="print-qr" data-id="' + escapeHtml(member.id) + '">In QR</button>' +
      (canManage() ? '<button class="button text-button" data-action="edit-member" data-id="' + escapeHtml(member.id) + '">Sửa</button>' +
        '<button class="button text-button danger-text" data-action="toggle-member" data-id="' + escapeHtml(member.id) + '" data-active="' + (!member.active) + '">' + (member.active ? 'Ngừng' : 'Khôi phục') + '</button>' : '') +
      '</td></tr>').join('') +
    '</tbody></table></div></section>';
}

function pageFormation() {
  const total = member => state.activityRecords.filter(row=>row.member_id===member.id).reduce((sum,row)=>sum+Number(row.points||0),0);
  const ranking = state.members.filter(m=>m.active).map(m=>({member:m,points:total(m)})).sort((a,b)=>b.points-a.points||a.member.name.localeCompare(b.member.name,'vi'));
  const rows = ranking.map((item,index)=>'<tr><td><b>#'+(index+1)+'</b></td><td><b>'+text(item.member.name)+'</b><small>'+text(item.member.class_name)+'</small></td><td class="number-cell"><b>'+item.points.toFixed(2)+'</b></td><td>'+state.activityRecords.filter(r=>r.member_id===item.member.id).length+' lượt</td></tr>').join('');
  const recordRows=state.activityRecords.slice(0,100).map(row=>{
    const member=state.members.find(m=>m.id===row.member_id);
    const label={CHECK:'Kiểm tra',MASS:'Đi lễ',CATECHISM:'Học giáo lý',OTHER:'Khác'}[row.category]||row.category;
    return '<tr><td>'+text(row.activity_date)+'</td><td><b>'+text(member?.name,row.member_id)+'</b></td><td>'+label+'</td><td>'+text(row.title)+'</td><td class="number-cell">'+Number(row.points||0).toFixed(2)+'</td><td>'+text(row.note)+'</td></tr>';
  }).join('');
  const memberOptions=state.members.filter(m=>m.active).map(m=>'<option value="'+escapeHtml(m.id)+'">'+text(m.name)+' · '+text(m.class_name)+'</option>').join('');
  const form=canAttend()?'<section class="panel"><div class="panel-heading"><div><p class="eyebrow">GHI NHẬN THÀNH TÍCH</p><h2>Thêm điểm rèn luyện</h2><p class="muted">Mỗi lần ghi nhận được lưu thành một dòng lịch sử; điểm có thể cộng hoặc trừ.</p></div></div><form id="activity-record-form" class="form-grid"><label>Đoàn sinh<select name="member_id" required><option value="">Chọn đoàn sinh</option>'+memberOptions+'</select></label><label>Ngày ghi nhận<input type="date" name="activity_date" value="'+state.day+'" required></label><label>Loại hoạt động<select name="category" required><option value="CHECK">Kiểm tra</option><option value="MASS">Đi lễ</option><option value="CATECHISM">Học giáo lý</option><option value="OTHER">Hoạt động khác</option></select></label><label>Tên bài kiểm tra / hoạt động<input name="title" maxlength="160" placeholder="Ví dụ: Kiểm tra giáo lý tháng 12" required></label><label>Điểm cộng / trừ<input name="points" type="number" min="-1000" max="1000" step="0.25" value="0" required></label><label>Ghi chú<textarea name="note" maxlength="1000" rows="2" placeholder="Nhận xét hoặc nội dung bổ sung…"></textarea></label><div class="form-footer"><button class="button primary" type="submit">Lưu kết quả</button></div></form></section>':'';
  return '<section class="page-intro"><div><p class="eyebrow">HÀNH TRÌNH RÈN LUYỆN</p><h1>Rèn luyện & điểm số</h1><p class="muted">Theo dõi kiểm tra, tham dự Thánh lễ, học giáo lý và các hoạt động; tổng hợp điểm theo tháng đang chọn.</p></div><label class="date-field">Tháng xếp hạng<input type="month" id="report-month" value="'+escapeHtml(state.month)+'"></label></section>'+form+
    '<section class="metric-grid">'+metric('Lượt ghi nhận',state.activityRecords.length,'Trong tháng '+state.month,'blue')+metric('Tổng điểm',state.activityRecords.reduce((s,r)=>s+Number(r.points||0),0).toFixed(2),'Điểm cộng / trừ trong tháng','green')+metric('Đoàn sinh được ghi nhận',new Set(state.activityRecords.map(r=>r.member_id)).size,'Có hoạt động trong tháng','purple')+metric('Hạng mục',4,'Kiểm tra · Đi lễ · Giáo lý · Khác','amber')+'</section>'+
    '<section class="panel"><div class="panel-heading"><div><p class="eyebrow">THI ĐUA THÁNG</p><h2>Bảng xếp hạng đoàn sinh</h2><p class="muted">Xếp theo tổng điểm ghi nhận trong tháng. Đồng điểm sẽ xếp cùng thứ tự theo số điểm.</p></div></div><div class="table-wrap"><table><thead><tr><th>Hạng</th><th>Đoàn sinh</th><th>Tổng điểm</th><th>Lượt</th></tr></thead><tbody>'+(rows||'<tr><td colspan="4" class="empty-cell">Chưa có dữ liệu xếp hạng.</td></tr>')+'</tbody></table></div></section>'+
    '<section class="panel"><div class="panel-heading"><div><p class="eyebrow">NHẬT KÝ RÈN LUYỆN</p><h2>Kết quả đã ghi nhận</h2></div></div><div class="table-wrap"><table><thead><tr><th>Ngày</th><th>Đoàn sinh</th><th>Hạng mục</th><th>Nội dung</th><th>Điểm</th><th>Ghi chú</th></tr></thead><tbody>'+(recordRows||'<tr><td colspan="6" class="empty-cell">Chưa có ghi nhận trong tháng.</td></tr>')+'</tbody></table></div></section>';
}

async function saveActivityRecord(form) {
  if (!canAttend()) throw new Error('Tài khoản không có quyền ghi điểm.');
  const data=new FormData(form);
  await requireResult(state.client.rpc('record_member_activity',{
    p_unit_id:state.unit.id,p_member_id:String(data.get('member_id')||''),
    p_activity_date:String(data.get('activity_date')||state.day),
    p_category:String(data.get('category')||'OTHER'),
    p_title:String(data.get('title')||'').trim(),
    p_points:Number(data.get('points')||0),
    p_note:String(data.get('note')||'').trim()||null
  }));
  await loadData();render();notify('Đã lưu kết quả rèn luyện.','success');
}

function pageReports() {
  const monthAttendance = state.attendance.filter((row) => row.attendance_day.startsWith(state.month));
  const active = state.members.filter((member) => member.active);
  const days = Array.from(new Set(monthAttendance.map((row) => row.attendance_day))).sort();
  const present=monthAttendance.filter(row=>(row.status||'PRESENT')==='PRESENT');
  const excused=monthAttendance.filter(row=>row.status==='EXCUSED');
  const unexcused=monthAttendance.filter(row=>row.status==='UNEXCUSED');
  const late=present.filter(row=>Number(row.late_minutes||0)>0);
  const rows = active.map((member) => {
    const memberRows=monthAttendance.filter(row=>row.member_id===member.id);
    const count=memberRows.filter(row=>(row.status||'PRESENT')==='PRESENT').length;
    const p=memberRows.filter(row=>row.status==='EXCUSED').length;
    const x=memberRows.filter(row=>row.status==='UNEXCUSED').length;
    const l=memberRows.filter(row=>Number(row.late_minutes||0)>0).length;
    return '<tr><td><b>' + text(member.name) + '</b><small>' + text(member.id) + '</small></td><td>' + text(member.class_name) +
      '</td><td class="number-cell">' + count + '</td><td class="number-cell">' + p + '</td><td class="number-cell">' + x + '</td><td class="number-cell">' + l + '</td></tr>';
  }).join('');
  return '<section class="page-intro"><div><p class="eyebrow">TỔNG HỢP DỮ LIỆU</p><h1>Báo cáo chuyên cần</h1><p class="muted">Tổng hợp Có / P / X và số lượt đi trễ theo tháng.</p></div>' +
    '<label class="date-field">Chọn tháng <input type="month" id="report-month" value="' + escapeHtml(state.month) + '"></label></section>' +
    '<section class="metric-grid">' + metric('Có mặt', present.length, 'Gồm cả lượt đi trễ', 'green') +
    metric('Vắng có phép · P', excused.length, 'Có xin phép', 'blue') +
    metric('Vắng không phép · X', unexcused.length, 'Không có phép', 'amber') +
    metric('Đi trễ', late.length, 'Lượt có ghi số phút trễ', 'purple') +
    '</section><section class="panel"><div class="panel-heading"><div><h2>Chi tiết theo đoàn sinh</h2><p class="muted">Dữ liệu tháng ' + text(state.month) + '. Có ' + days.length + ' ngày có ghi nhận.</p></div></div>' +
    '<div class="table-wrap"><table><thead><tr><th>Đoàn sinh</th><th>Lớp</th><th>Có</th><th>P</th><th>X</th><th>Đi trễ</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="6" class="empty-cell">Chưa có thành viên.</td></tr>') +
    '</tbody></table></div></section>';
}

function pageLogs() {
  const rows = state.logs.slice(0, 500).map((log) => {
    const member = state.members.find((item) => item.id === log.member_id);
    const status=log.details?.status;
    const action = log.action === 'UNDO' ? '<span class="pill warning">Hủy điểm danh</span>' : log.action === 'UPDATE' ? '<span class="pill info">Cập nhật '+text(attendanceStatusLabel(status))+'</span>' : '<span class="pill success">Ghi nhận '+text(attendanceStatusLabel(status||'PRESENT'))+'</span>';
    return '<tr><td>' + text(log.attendance_day) + '</td><td><b>' + text(member?.name, text(log.member_id)) + '</b><small>' + text(log.member_id) + '</small></td>' +
      '<td>' + action + '</td><td>' + text(log.method) + '</td><td>' +
      text(new Date(log.recorded_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })) + '</td></tr>';
  }).join('');
  return '<section class="page-intro"><div><p class="eyebrow">LỊCH SỬ THAO TÁC</p><h1>Nhật ký điểm danh</h1><p class="muted">Lịch sử ghi nhận và điều chỉnh gần đây.</p></div></section>' +
    '<section class="panel"><div class="panel-heading"><div><h2>Nhật ký</h2><p class="muted">' + state.logs.length + ' sự kiện trong khoảng dữ liệu đã tải.</p></div></div>' +
    '<div class="table-wrap"><table><thead><tr><th>Ngày</th><th>Thành viên</th><th>Thao tác</th><th>Phương thức</th><th>Thời điểm</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="5" class="empty-cell">Chưa có nhật ký trong khoảng thời gian này.</td></tr>') +
    '</tbody></table></div></section>';
}

function pageAdmin() {
  if (!canManage()) return '<section class="panel"><h2>Không có quyền truy cập</h2></section>';
  const ownerOnly = isOwnerAdmin();
  const controls = attendanceControls();
  const staffRows = state.staffPermissions.map((staff) => {
    const isOwner = isOwnerAdmin() && staff.user_id === state.context?.user_id;
    const loginName = staff.username || staff.email;
    const actions = ownerOnly && !isOwner
      ? (staff.role === 'PHỤ TRÁCH LỚP'
        ? '<button class="button text-button" data-action="reset-staff-password" data-username="' + escapeHtml(staff.username || '') + '">Đặt lại mật khẩu</button> '
        : '') +
        '<button class="button text-button ' + (staff.active ? 'danger-text' : '') + '" data-action="toggle-staff" data-id="' + escapeHtml(staff.user_id) + '" data-active="' + (!staff.active) + '">' + (staff.active ? 'Thu hồi quyền' : 'Khôi phục quyền') + '</button>'
      : '—';
    return '<tr><td><b>' + text(loginName) + '</b><small>' + (staff.username ? 'Tài khoản nội bộ · không cần tài khoản Google hoặc GitHub' : text(staff.email)) + '</small></td>' +
      '<td>' + roleLabel(staff.role) + '</td><td>' + text(staff.class_name) + '</td>' +
      '<td><span class="pill ' + (staff.active ? 'success' : 'neutral') + '">' + (staff.active ? 'Đang hoạt động' : 'Đã khóa') + '</span></td>' +
      '<td>' + actions + '</td></tr>';
  }).join('');
  const catalogRows = (rows, type) => rows.map((item) =>
    '<tr><td>' + text(item.name) + '</td><td>' + item.sort_order + '</td><td>' +
    (ownerOnly ? '<button class="button text-button danger-text" data-action="delete-catalog" data-type="' + type + '" data-id="' + escapeHtml(item.id) + '">Xóa</button>' : '—') + '</td></tr>'
  ).join('');
  return '<section class="page-intro"><div><p class="eyebrow">THIẾT LẬP HỆ THỐNG</p><h1>Quản trị xứ đoàn</h1><p class="muted">Quản lý quyền truy cập, lớp, ngành và phương thức điểm danh.</p></div></section>' +
    '<div class="admin-grid"><section class="panel"><div class="panel-heading"><div><h2>Quyền điểm danh</h2><p class="muted">Bật hoặc tắt phương thức sử dụng trong xứ đoàn.</p></div></div>' +
    '<form id="settings-form" class="stack-form"><label>Tiêu đề trang tổng quan<input name="welcomeTitle" maxlength="100" value="' + escapeHtml(state.settings.uiText?.welcomeTitle || 'Chào mừng trở lại!') + '"></label><label>Mô tả trang tổng quan<textarea name="welcomeDescription" rows="3" maxlength="400">' + escapeHtml(state.settings.uiText?.welcomeDescription || 'Quản lý sinh hoạt, điểm danh và hành trình thăng tiến của đoàn sinh trong một không gian thống nhất.') + '</textarea></label><label>Khẩu hiệu chung<input name="unitMotto" maxlength="60" value="' + escapeHtml(state.settings.uiText?.unitMotto || 'HY SINH') + '"></label><label class="switch-row"><span><b>Điểm danh thủ công</b><small>Cho phép người có quyền ghi nhận trực tiếp.</small></span><input type="checkbox" name="manualEnabled" ' + (controls.manualEnabled ? 'checked' : '') + '></label>' +
    '<label class="switch-row"><span><b>Đọc QR từ hình ảnh</b><small>Cho phép tải ảnh QR để giải mã.</small></span><input type="checkbox" name="qrImageEnabled" ' + (controls.qrImageEnabled ? 'checked' : '') + '></label>' +
    '<button class="button primary" type="submit">Lưu cấu hình</button></form></section>' +
    '<section class="panel"><div class="panel-heading"><div><h2>Cấp tài khoản phụ trách lớp</h2><p class="muted">Không cần Gmail hoặc GitHub. Bạn tự đặt tên đăng nhập và mật khẩu cho từng người.</p></div></div>' +
    (ownerOnly ? '<form id="staff-form" class="stack-form"><label>Tên đăng nhập<input name="username" type="text" minlength="3" maxlength="30" pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{2,29}" placeholder="vi-du: phutrach-usi" autocomplete="off" required></label>' +
      '<label>Mật khẩu ban đầu<input name="password" type="password" minlength="12" maxlength="72" autocomplete="new-password" placeholder="Tối thiểu 12 ký tự" required></label>' +
      '<label>Lớp phụ trách<select name="class_name" required><option value="">Chọn lớp được giao</option>' +
      state.classes.map((item) => '<option value="' + escapeHtml(item.name) + '">' + text(item.name) + '</option>').join('') +
      '</select></label><button class="button primary" type="submit">Tạo tài khoản và cấp quyền</button><p class="muted">Mật khẩu được lưu dưới dạng mã hóa bởi Supabase Auth; không lưu trong bảng thành viên hay nhật ký.</p></form>'
      : '<p class="notice">Chỉ tài khoản chủ sở hữu ' + OWNER_GITHUB_LABEL + ' mới được tạo hoặc quản lý tài khoản phụ trách lớp.</p>') +
    '</section></div>' +
    '<section class="panel"><div class="panel-heading"><div><h2>Logo hiển thị trong ứng dụng</h2><p class="muted">Logo mặc định ở màn hình đăng nhập lấy từ file logoxd2017.png trên GitHub. Logo tải ở đây được lưu riêng trong Supabase Storage và ưu tiên hiển thị sau đăng nhập; thao tác này không thay file gốc.</p></div></div>' +
    '<form id="logo-form" class="inline-form"><input name="logo" type="file" accept="image/jpeg,image/png,image/webp" required><button class="button secondary" type="submit">Cập nhật logo hiển thị</button></form>' +
    (state.logoUrl ? '<img class="admin-logo-preview" src="' + escapeHtml(state.logoUrl) + '" alt="Logo xứ đoàn tùy chỉnh">' : '<div class="logo-source-preview"><img class="admin-logo-preview" src="' + DEFAULT_LOGO_URL + '" alt="Logo mặc định từ GitHub" onerror="this.hidden=true"><p class="muted">Đang dùng logo gốc <b>logoxd2017.png</b> từ GitHub.</p><a href="https://github.com/pqtuan399-maker/diem-danh-tntt/blob/main/logoxd2017.png" target="_blank" rel="noopener noreferrer">Mở file logo gốc trên GitHub</a></div>') + '</section>' +
    '<div class="admin-grid"><section class="panel"><div class="panel-heading"><div><h2>Danh sách lớp</h2><p class="muted">Quản lý nhóm lớp của xứ đoàn.</p></div></div>' +
    (ownerOnly ? '<form id="class-form" class="inline-form"><input name="name" placeholder="Tên lớp mới" required><button class="button secondary" type="submit">Thêm lớp</button></form>' : '') +
    '<div class="table-wrap"><table><thead><tr><th>Lớp</th><th>Thứ tự</th><th></th></tr></thead><tbody>' +
    (catalogRows(state.classes, 'classes') || '<tr><td colspan="3" class="empty-cell">Chưa có lớp.</td></tr>') +
    '</tbody></table></div></section>' +
    '<section class="panel"><div class="panel-heading"><div><h2>Danh sách ngành</h2><p class="muted">Quản lý các ngành sinh hoạt.</p></div></div>' +
    (ownerOnly ? '<form id="branch-form" class="inline-form"><input name="name" placeholder="Tên ngành mới" required><button class="button secondary" type="submit">Thêm ngành</button></form>' : '') +
    '<div class="table-wrap"><table><thead><tr><th>Ngành</th><th>Thứ tự</th><th></th></tr></thead><tbody>' +
    (catalogRows(state.branches, 'branches') || '<tr><td colspan="3" class="empty-cell">Chưa có ngành.</td></tr>') +
    '</tbody></table></div></section></div>' +
    (ownerOnly ? '<section class="panel"><div class="panel-heading"><div><h2>Tài khoản ADMIN</h2><p class="muted">Tên đăng nhập cố định: admin. Đặt mật khẩu riêng tại đây; màn hình đăng nhập bên ngoài chỉ yêu cầu tên đăng nhập và mật khẩu.</p></div></div>' +
      '<form id="admin-password-form" class="stack-form"><label>Tên đăng nhập<input value="admin" readonly></label><label>Mật khẩu mới<input name="password" type="password" minlength="12" maxlength="72" autocomplete="new-password" placeholder="Ít nhất 12 ký tự" required></label><button class="button primary" type="submit">Lưu mật khẩu ADMIN</button></form></section>' +
      '<section class="panel"><div class="panel-heading"><div><h2>Tài khoản được cấp quyền</h2><p class="muted">Chỉ có một tài khoản ADMIN; người phụ trách lớp dùng tên đăng nhập và mật khẩu do bạn cấp.</p></div></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Tên đăng nhập</th><th>Vai trò</th><th>Lớp được giao</th><th>Trạng thái</th><th></th></tr></thead><tbody>' +
      (staffRows || '<tr><td colspan="5" class="empty-cell">Chưa có tài khoản được cấp quyền.</td></tr>') +
      '</tbody></table></div></section>' : '') +
    '<section class="panel"><div class="panel-heading"><div><h2>Quy tắc dữ liệu</h2><p class="muted">Các quy tắc được kiểm tra tại PostgreSQL, không chỉ ở giao diện.</p></div></div>' +
    '<ul class="rule-list"><li>Chỉ tài khoản ADMIN duy nhất do chủ sở hữu thiết lập mới có quyền quản trị.</li><li>Mọi tài khoản đăng nhập bằng tên đăng nhập và mật khẩu; không cần Google hoặc GitHub ở màn hình bên ngoài.</li><li>Phụ trách lớp chỉ xem và điểm danh trong lớp được giao.</li><li>Phụ huynh chỉ có quyền xem dữ liệu.</li><li>Một thành viên chỉ có một lượt điểm danh trong một ngày.</li><li>Hủy điểm danh được ghi lại trong nhật ký kiểm toán.</li><li>Chỉ ' + OWNER_GITHUB_LABEL + ' có quyền xuất toàn bộ dữ liệu Excel.</li></ul></section>';
}
function memberModal() {
  if (state.modal !== 'member') return '';
  const member = state.editingMember || {};
  const input = (label, name, value, type = 'text', required = false) =>
    '<label>' + label + '<input name="' + name + '" type="' + type + '" value="' + escapeHtml(value || '') + '" ' + (required ? 'required' : '') + '></label>';
  return '<div class="modal-backdrop"><section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="member-modal-title">' +
    '<div class="modal-heading"><div><p class="eyebrow">HỒ SƠ THÀNH VIÊN</p><h2 id="member-modal-title">' + (member.id ? 'Cập nhật thành viên' : 'Thêm thành viên mới') + '</h2></div>' +
    '<button class="icon-button" type="button" data-action="close-modal">×</button></div>' +
    '<form id="member-form" class="form-grid">' +
    input('Họ tên','name',member.name,'text',true) +
    input('Ngày sinh','dob',member.dob,'date') +
    '<label>Lớp / nhóm quản lý<select name="class_name"><option value="">Chọn lớp quản lý</option>' + state.classes.map((item) => '<option value="' + escapeHtml(item.name) + '" ' + (member.class_name === item.name ? 'selected' : '') + '>' + text(item.name) + '</option>').join('') + '</select><small class="field-hint">Danh mục quản lý riêng, không tự đồng nhất với Đội hoặc Chi đoàn.</small></label>' +
    '<label>Ngành TNTT<select name="branch"><option value="">Chọn Ngành</option>' + state.branches.map((item) => '<option value="' + escapeHtml(item.name) + '" ' + (member.branch === item.name ? 'selected' : '') + '>' + text(item.name) + '</option>').join('') + '</select></label>' +
    '<label>Phái tính<select name="gender"><option value="">Chưa khai báo</option><option value="NAM" ' + (member.extra?.gender === 'NAM' ? 'selected' : '') + '>Nam</option><option value="NU" ' + (member.extra?.gender === 'NU' ? 'selected' : '') + '>Nữ</option></select><small class="field-hint">Dùng khi sắp xếp Chi đoàn theo ngành và phái tính.</small></label>' +
    input('Tên phụ huynh','parent_name',member.parent_name) +
    input('Số điện thoại','phone',member.phone,'tel') +
    '<label>Cấp thăng tiến theo Ngành<select name="progression_level"><option value="">Chưa ghi nhận</option>' +
    ['Cấp I','Cấp II','Cấp III'].map((level, index) => '<option value="' + (index + 1) + '" ' + (Number(member.extra?.progression_level) === index + 1 ? 'selected' : '') + '>' + level + '</option>').join('') +
    '</select><small class="field-hint">Theo Điều 20; cập nhật sau khi được trắc nghiệm và thăng tiến.</small></label>' +
    input('Cấp Huynh trưởng','ht_level',member.ht_level,'number') +
    input('Ngành phụ trách (HT)','ht_branch',member.ht_branch) +
    '<label class="photo-field">Ảnh thành viên' + (member.photo_url ? '<img class="photo-preview" src="' + escapeHtml(member.photo_url) + '" alt="Ảnh thành viên hiện tại">' : '') + '<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>' +
    '<div class="form-footer"><button type="button" class="button secondary" data-action="close-modal">Hủy</button><button class="button primary" type="submit">Lưu thành viên</button></div></form></section></div>';
}

function cameraModal() {
  if (state.modal !== 'camera') return '';
  return '<div class="modal-backdrop camera-backdrop"><section class="modal-card scanner-card"><div class="modal-heading"><div><p class="eyebrow">QUÉT MÃ QR</p><h2>Đưa mã QR vào khung hình</h2></div><button class="icon-button" data-action="stop-camera">×</button></div>' +
    '<div class="video-wrap"><video id="qr-video" autoplay muted playsinline></video><div class="scan-frame"></div></div>' +
    '<p id="scanner-status" class="muted">Đang kết nối camera…</p><div class="form-footer"><button class="button secondary" data-action="stop-camera">Đóng camera</button></div></section></div>';
}

function renderLogin() {
  if (new URLSearchParams(window.location.search).get('admin-legacy') === '1') {
    root.innerHTML = '<main class="login-page"><section class="login-card"><img class="login-brand-logo" src="' + DEFAULT_LOGO_URL + '" alt="Logo Xứ đoàn"><p class="eyebrow">TRUY CẬP QUẢN TRỊ DỰ PHÒNG</p><h1>Đăng nhập ADMIN</h1><button class="button primary" data-action="login">Tiếp tục bằng tài khoản quản trị đã liên kết</button></section></main>';
    return;
  }
  root.innerHTML = '<main class="login-page"><section class="login-card"><img class="login-brand-logo" src="' + DEFAULT_LOGO_URL + '" alt="Logo Xứ đoàn" onerror="this.hidden=true">' +
    '<p class="eyebrow">XỨ ĐOÀN GIOAN DON BOSCO · TRÌNH XUYÊN</p><h1>ĐIỂM DANH THIẾU NHI THÁNH THỂ</h1>' +
    '<form id="login-form" class="stack-form"><label>Tên đăng nhập<input name="username" type="text" minlength="3" maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Nhập tên đăng nhập" required></label>' +
    '<label>Mật khẩu<input name="password" type="password" autocomplete="current-password" placeholder="Nhập mật khẩu" required></label>' +
    '<button class="button primary" type="submit">Đăng nhập</button></form>' +
    '<div class="login-note">Tài khoản truy cập do Quản trị viên cấp.</div></section></main>';
}

function render() {
  if (!state.session || !state.context || !state.unit) return renderLogin();
  let content = '';
  if (state.view === 'dashboard') content = pageDashboard();
  else if (state.view === 'calendar') content = pageCalendar();
  else if (state.view === 'attendance') content = pageAttendance();
  else if (state.view === 'members') content = pageMembers();
  else if (state.view === 'formation') content = pageFormation();
  else if (state.view === 'organization') content = pageOrganization();
  else if (state.view === 'reports') content = pageReports();
  else if (state.view === 'logs') content = pageLogs();
  else if (state.view === 'admin') content = pageAdmin();
  else content = pageDashboard();

  root.innerHTML = '<div class="app-shell">' + header() + sidebar() +
    '<main class="main-content"><div class="mobile-page-title"><span>' + pageTitle() + '</span>' +
    '<button class="icon-button" data-action="mobile-menu">☰</button></div>' + content +
    '<footer class="app-footer">THIẾU NHI THÁNH THỂ · DỮ LIỆU ĐỒNG BỘ TRỰC TIẾP</footer></main></div>' +
    memberModal() + cameraModal();
}

async function markAttendance(ids, method) {
  if (!canAttend()) throw new Error('Tài khoản chỉ có quyền xem.');
  if (method === 'MANUAL' && !attendanceControls().manualEnabled) throw new Error('Điểm danh thủ công đang bị tắt.');
  if (method === 'QR_IMAGE' && !attendanceControls().qrImageEnabled) throw new Error('Đọc QR từ ảnh đang bị tắt.');
  const result = await requireResult(state.client.rpc('mark_attendance', {
    p_unit_id: state.unit.id,
    p_member_ids: ids,
    p_day: state.day,
    p_method: method
  }));
  await loadData();
  render();
  if (result.added > 0) notify('Đã ghi nhận ' + result.added + ' thành viên. ' + (result.duplicates ? result.duplicates + ' lượt đã tồn tại.' : ''), 'success');
  else notify('Thành viên đã được điểm danh trong ngày.', 'info');
}

function parseQrId(value) {
  const raw = String(value || '').trim();
  const tagged = raw.match(/TNTT-([A-F0-9]+)/i);
  return tagged ? tagged[1].toUpperCase() : raw.toUpperCase();
}

async function handleQrValue(value, method) {
  const id = parseQrId(value);
  const member = state.members.find((item) => item.id.toUpperCase() === id && item.active);
  if (!member) {
    notify('Không tìm thấy thành viên đang hoạt động có mã QR này.', 'error');
    return;
  }
  if (member.class_name && state.unitPermission.role === 'PHỤ TRÁCH LỚP' && member.class_name !== state.unitPermission.class_name) {
    notify('Mã QR nằm ngoài lớp được phân công.', 'error');
    return;
  }
  await markAttendance([member.id], method);
}

async function startScanner() {
  if (!canAttend()) return;
  state.lastScan = '';
  state.modal = 'camera';
  render();
  const video = $('#qr-video');
  const status = $('#scanner-status');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Trình duyệt không hỗ trợ camera hoặc trang chưa dùng HTTPS.');
    state.cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    video.srcObject = state.cameraStream;
    await video.play();
    status.textContent = 'Đang quét. Giữ mã QR trong khung hình.';
    scanFrame();
  } catch (error) {
    status.textContent = supabaseError(error);
    notify(supabaseError(error), 'error');
  }
}

function scanFrame() {
  if (state.modal !== 'camera') return;
  const video = $('#qr-video');
  if (video && video.readyState >= 2) {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
    if (code?.data && code.data !== state.lastScan) {
      state.lastScan = code.data;
      stopScanner(false);
      state.modal = '';
      handleQrValue(code.data, 'QR_CAMERA').catch((error) => notify(supabaseError(error), 'error'));
      return;
    }
  }
  state.cameraFrame = window.requestAnimationFrame(scanFrame);
}

function stopScanner(closeModal = true) {
  if (state.cameraFrame) window.cancelAnimationFrame(state.cameraFrame);
  state.cameraFrame = 0;
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach((track) => track.stop());
    state.cameraStream = null;
  }
  if (closeModal) {
    state.modal = '';
    render();
  }
}

async function decodeQrImage(file) {
  if (!file || !canAttend() || !attendanceControls().qrImageEnabled) return;
  if (!file.type.startsWith('image/')) return notify('Vui lòng chọn tệp hình ảnh.', 'error');
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
    if (!code?.data) throw new Error('Không tìm thấy mã QR trong ảnh.');
    await handleQrValue(code.data, 'QR_IMAGE');
  } catch (error) {
    notify(supabaseError(error), 'error');
  }
}

function newMemberId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}

async function saveMember(form) {
  const data = new FormData(form);
  const member = {
    id: state.editingMember?.id || newMemberId(),
    name: String(data.get('name') || '').trim(),
    dob: data.get('dob') || null,
    class_name: data.get('class_name') || null,
    branch: data.get('branch') || null,
    parent_name: data.get('parent_name') || null,
    phone: data.get('phone') || null,
    ht_level: data.get('ht_level') ? Number(data.get('ht_level')) : null,
    ht_branch: data.get('ht_branch') || null,
    active: state.editingMember?.active !== false,
    photo_path: state.editingMember?.photo_path || null,
    extra: Object.assign({}, state.editingMember?.extra || {}, {
      gender: data.get('gender') || null,
      progression_level: data.get('progression_level') ? Number(data.get('progression_level')) : null
    })
  };
  if (!member.name) throw new Error('Vui lòng nhập họ tên thành viên.');
  const photoFile = data.get('photo');
  if (photoFile && photoFile.size) {
    if (photoFile.size > 5 * 1024 * 1024) throw new Error('Ảnh thành viên tối đa 5 MB.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(photoFile.type)) throw new Error('Ảnh chỉ nhận JPG, PNG hoặc WEBP.');
    const extension = photoFile.type === 'image/png' ? 'png' : (photoFile.type === 'image/webp' ? 'webp' : 'jpg');
    const photoPath = state.unit.id + '/members/' + member.id + '/' + Date.now() + '.' + extension;
    const uploaded = await state.client.storage.from('tntt-private').upload(photoPath, photoFile, { upsert: false, contentType: photoFile.type });
    if (uploaded.error) throw uploaded.error;
    member.photo_path = photoPath;
  }
  await requireResult(state.client.rpc('upsert_member', { p_unit_id: state.unit.id, p_member: member }));
  state.modal = '';
  state.editingMember = null;
  await loadData();
  render();
  notify('Đã lưu thông tin thành viên vào PostgreSQL.', 'success');
}

async function setMemberActive(memberId, active) {
  await requireResult(state.client.rpc('set_member_active', {
    p_unit_id: state.unit.id,
    p_member_id: memberId,
    p_active: active
  }));
  await loadData();
  render();
  notify(active ? 'Đã khôi phục thành viên.' : 'Đã chuyển thành viên sang trạng thái ngừng sinh hoạt.', 'success');
}

async function saveSettings(form) {
  const data = new FormData(form);
  const settings = Object.assign({}, state.settings, {
    uiText: {
      welcomeTitle: String(data.get('welcomeTitle') || '').trim(),
      welcomeDescription: String(data.get('welcomeDescription') || '').trim(),
      unitMotto: String(data.get('unitMotto') || '').trim()
    },
    attendanceControls: {
      manualEnabled: data.has('manualEnabled'),
      qrImageEnabled: data.has('qrImageEnabled')
    }
  });
  await requireResult(state.client.rpc('save_unit_settings', {
    p_unit_id: state.unit.id,
    p_settings: settings
  }));
  await loadData();
  render();
  notify('Đã cập nhật cấu hình xứ đoàn.', 'success');
}

async function saveStaff(form) {
  if (!isOwnerAdmin()) throw new Error('Chỉ chủ sở hữu ADMIN mới được tạo tài khoản phụ trách lớp.');
  const data = new FormData(form);
  const username = String(data.get('username') || '').trim().toLowerCase();
  const password = String(data.get('password') || '');
  const className = String(data.get('class_name') || '').trim();
  const result = await state.client.functions.invoke('manage-class-manager', {
    body: {
      action: 'create',
      unit_id: state.unit.id,
      username,
      password,
      class_name: className
    }
  });
  if (result.error) {
    let message = result.error.message || 'Không thể tạo tài khoản.';
    try {
      const payload = await result.error.context?.json?.();
      if (payload?.error) message = payload.error;
    } catch { /* Keep the SDK error when no JSON body is available. */ }
    throw new Error(message);
  }
  await loadData();
  render();
  notify('Đã tạo tài khoản ' + result.data.username + ' cho lớp ' + result.data.class_name + '. Hãy gửi riêng tên đăng nhập và mật khẩu cho người phụ trách.', 'success');
}

async function resetClassManagerPassword(username) {
  if (!isOwnerAdmin()) throw new Error('Chỉ chủ sở hữu ADMIN mới được đặt lại mật khẩu.');
  const password = window.prompt('Nhập mật khẩu mới (tối thiểu 12 ký tự) cho ' + username + ':');
  if (password === null) return;
  if (password.length < 12 || new TextEncoder().encode(password).length > 72) throw new Error('Mật khẩu mới phải có ít nhất 12 ký tự và không quá 72 byte UTF-8.');
  const result = await state.client.functions.invoke('manage-class-manager', {
    body: {
      action: 'reset_password',
      unit_id: state.unit.id,
      username,
      password
    }
  });
  if (result.error) {
    let message = result.error.message || 'Không thể đặt lại mật khẩu.';
    try {
      const payload = await result.error.context?.json?.();
      if (payload?.error) message = payload.error;
    } catch { /* Keep the SDK error when no JSON body is available. */ }
    throw new Error(message);
  }
  notify('Đã đặt lại mật khẩu cho ' + username + '. Hãy gửi mật khẩu mới riêng cho người đó.', 'success');
}


async function saveAdminPassword(form) {
  if (!isOwnerAdmin()) throw new Error('Chỉ ADMIN hiện tại mới được đặt mật khẩu ADMIN.');
  const password = String(new FormData(form).get('password') || '');
  if (password.length < 12 || new TextEncoder().encode(password).length > 72) throw new Error('Mật khẩu phải có ít nhất 12 ký tự và không quá 72 byte UTF-8.');
  const result = await state.client.functions.invoke('manage-class-manager', {
    body: { action: 'set_admin_password', unit_id: state.unit.id, username: 'admin', password }
  });
  if (result.error) {
    let message = result.error.message || 'Không thể cập nhật mật khẩu ADMIN.';
    try { const payload = await result.error.context?.json?.(); if (payload?.error) message = payload.error; } catch {}
    throw new Error(message);
  }
  await loadData(); render();
  notify('Đã đặt mật khẩu cho tài khoản ADMIN. Tên đăng nhập: admin.', 'success');
}

async function importMembersFromExcel(form) {
  if (!canManage()) throw new Error('Chỉ ADMIN mới được nhập danh sách hàng loạt.');
  const file = new FormData(form).get('workbook');
  if (!file || !file.size) throw new Error('Chọn tệp Excel hoặc CSV.');
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (!rows.length) throw new Error('Tệp không có dòng dữ liệu.');
  const aliases = { 'Họ tên':'name','Họ và tên':'name','Ngày sinh':'dob','Lớp':'class_name','Ngành':'branch','Phụ huynh':'parent_name','Điện thoại':'phone','Giới tính':'gender','Cấp':'progression_level','Mã':'id' };
  let saved=0;
  for (const row of rows) {
    const item={};
    for (const [key,value] of Object.entries(row)) item[aliases[String(key).trim()] || String(key).trim()] = value;
    const name=String(item.name || item.full_name || item.ho_ten || '').trim();
    if(!name) continue;
    const rawDob=item.dob;
    const dob=rawDob instanceof Date ? rawDob.toISOString().slice(0,10) : (String(rawDob || '').trim() || null);
    const member={
      id:String(item.id || '').trim() || newMemberId(), name, dob,
      class_name:String(item.class_name || item.class || '').trim() || null,
      branch:String(item.branch || '').trim() || null,
      parent_name:String(item.parent_name || '').trim() || null,
      phone:String(item.phone || '').trim() || null,
      ht_level:item.ht_level ? Number(item.ht_level) : null,
      ht_branch:String(item.ht_branch || '').trim() || null,
      active:true, photo_path:null,
      extra:{gender:String(item.gender || '').trim().toUpperCase() || null,progression_level:item.progression_level ? Number(item.progression_level) : null}
    };
    await requireResult(state.client.rpc('upsert_member',{p_unit_id:state.unit.id,p_member:member}));
    saved++;
  }
  if(!saved) throw new Error('Không tìm thấy dòng có cột name hoặc Họ tên.');
  await loadData(); render();
  notify('Đã nhập/cập nhật '+saved+' hồ sơ đoàn sinh từ tệp.', 'success');
}


async function importMemberPhotos(form) {
  if (!canManage()) throw new Error('Chỉ ADMIN mới được cập nhật ảnh hàng loạt.');
  const files = Array.from(new FormData(form).getAll('photos')).filter(file => file && file.size);
  if (!files.length) throw new Error('Chọn ít nhất một ảnh.');
  let updated=0, unmatched=0;
  for (const file of files) {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Chỉ nhận ảnh JPG, PNG hoặc WEBP.');
    if (file.size > 5*1024*1024) throw new Error('Mỗi ảnh tối đa 5 MB: '+file.name);
    const id=file.name.replace(/\.[^.]+$/,'').trim();
    const member=state.members.find(item=>String(item.id).toLowerCase()===id.toLowerCase());
    if(!member){unmatched++;continue;}
    const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
    const path=state.unit.id+'/members/'+member.id+'/'+Date.now()+'-'+updated+'.'+ext;
    const upload=await state.client.storage.from('tntt-private').upload(path,file,{upsert:false,contentType:file.type});
    if(upload.error) throw upload.error;
    const next={...member,photo_path:path};
    await requireResult(state.client.rpc('upsert_member',{p_unit_id:state.unit.id,p_member:next}));
    updated++;
  }
  await loadData(); render();
  notify('Đã cập nhật '+updated+' ảnh đoàn sinh.'+(unmatched?' Bỏ qua '+unmatched+' ảnh không khớp mã đoàn sinh.':''),'success');
}

async function saveLogo(form) {
  if (!canManage()) throw new Error('Chỉ ADMIN mới được cập nhật logo.');
  const file = new FormData(form).get('logo');
  if (!file || !file.size) throw new Error('Chọn một ảnh logo.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Logo tối đa 5 MB.');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Logo chỉ nhận JPG, PNG hoặc WEBP.');
  const extension = file.type === 'image/png' ? 'png' : (file.type === 'image/webp' ? 'webp' : 'jpg');
  const path = state.unit.id + '/logo/' + Date.now() + '.' + extension;
  const uploaded = await state.client.storage.from('tntt-private').upload(path, file, { upsert: false, contentType: file.type });
  if (uploaded.error) throw uploaded.error;
  const settings = Object.assign({}, state.settings, { logoPath: path });
  await requireResult(state.client.rpc('save_unit_settings', { p_unit_id: state.unit.id, p_settings: settings }));
  await loadData();
  render();
  notify('Đã cập nhật logo xứ đoàn.', 'success');
}

async function saveCatalog(form, catalog) {
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  if (!name) throw new Error('Vui lòng nhập tên danh mục.');
  await requireResult(state.client.rpc('upsert_catalog_item', {
    p_unit_id: state.unit.id,
    p_catalog: catalog,
    p_name: name,
    p_sort_order: catalog === 'classes' ? state.classes.length + 1 : state.branches.length + 1
  }));
  await loadData();
  render();
  notify(catalog === 'classes' ? 'Đã thêm lớp.' : 'Đã thêm ngành.', 'success');
}

async function deleteCatalog(catalog, id) {
  await requireResult(state.client.rpc('delete_catalog_item', {
    p_unit_id: state.unit.id,
    p_catalog: catalog,
    p_id: id
  }));
  await loadData();
  render();
  notify('Đã xóa danh mục.', 'success');
}

async function toggleStaffPermission(userId, active) {
  await requireResult(state.client.rpc('set_staff_permission_active', {
    p_unit_id: state.unit.id,
    p_user_id: userId,
    p_active: active
  }));
  await loadData();
  render();
  notify(active ? 'Đã khôi phục quyền truy cập.' : 'Đã thu hồi quyền truy cập.', 'success');
}

async function exportWorkbook() {
  if (!isOwnerAdmin()) throw new Error('Chỉ chủ sở hữu ADMIN mới được xuất dữ liệu.');
  const payload = await requireResult(state.client.rpc('export_unit_data', { p_unit_id: state.unit.id }));
  const book = XLSX.utils.book_new();
  const addSheet = (name, data) => {
    const rows = Array.isArray(data) ? data : (data ? [data] : []);
    const sheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(book, sheet, name);
  };
  addSheet('XU_DOAN', payload.unit);
  addSheet('THANH_VIEN', payload.members);
  addSheet('DIEM_DANH', payload.attendance);
  addSheet('NHAT_KY', payload.attendance_logs);
  addSheet('PHAN_QUYEN', payload.staff_permissions);
  addSheet('LOP', payload.classes);
  addSheet('NGANH', payload.branches);
  addSheet('CAU_HINH', payload.unit_settings);
  const stamp = dateInVietnam().replaceAll('-', '');
  XLSX.writeFile(book, 'Du_lieu_diem_danh_TNTT_' + stamp + '.xlsx');
  notify('Đã tạo file Excel từ dữ liệu PostgreSQL.', 'success');
}

async function printMemberQr(memberId) {
  const member = state.members.find((item) => item.id === memberId);
  if (!member) return;
  const dataUrl = await QRCode.toDataURL('TNTT-' + member.id, { width: 480, margin: 2, errorCorrectionLevel: 'H' });
  const popup = window.open('', '_blank', 'width=520,height=640');
  if (!popup) throw new Error('Trình duyệt đã chặn cửa sổ in. Hãy cho phép pop-up.');
  popup.document.write('<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Thẻ QR TNTT</title>' +
    '<style>body{font-family:Arial,sans-serif;text-align:center;padding:30px;color:#122744}.card{border:2px solid #122744;border-radius:18px;padding:24px;max-width:360px;margin:20px auto}img{width:260px;height:260px}h2{font-size:20px;margin:8px 0}p{margin:6px 0;color:#53657b}@media print{button{display:none}}</style></head><body>' +
    '<div class="card"><p>XỨ ĐOÀN GIOAN DON BOSCO · TRÌNH XUYÊN</p><h2>' + escapeHtml(member.name) + '</h2><img src="' + dataUrl + '"><p>' + escapeHtml(member.id) + '</p></div><button onclick="window.print()">In thẻ QR</button></body></html>');
  popup.document.close();
}

async function printAllQr() {
  const members = state.members.filter((member) => member.active);
  if (!members.length) return;
  const cards = await Promise.all(members.map(async (member) => {
    const dataUrl = await QRCode.toDataURL('TNTT-' + member.id, { width: 320, margin: 1 });
    return '<article><img src="' + dataUrl + '"><b>' + escapeHtml(member.name) + '</b><small>' + escapeHtml(member.id) + '</small></article>';
  }));
  const popup = window.open('', '_blank', 'width=900,height=700');
  if (!popup) throw new Error('Trình duyệt đã chặn cửa sổ in.');
  popup.document.write('<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Thẻ QR thành viên</title>' +
    '<style>body{font-family:Arial;color:#122744}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}article{border:1px solid #ccd5df;border-radius:10px;padding:10px;text-align:center;break-inside:avoid}img{width:130px;height:130px;display:block;margin:auto}b,small{display:block;margin-top:5px}@media print{button{display:none}@page{size:A4;margin:10mm}}</style></head><body><button onclick="window.print()">In toàn bộ thẻ QR</button><div class="grid">' +
    cards.join('') + '</div></body></html>');
  popup.document.close();
}

async function handleClick(event) {
  const button = event.target.closest('[data-action], [data-view], [data-calendar-day]');
  if (!button) {
    if (event.target.classList?.contains('modal-backdrop')) { stopScanner(false); state.modal = ''; render(); }
    return;
  }
  if (button.dataset.calendarDay) {
    state.day = button.dataset.calendarDay;
    state.month = state.day.slice(0, 7);
    state.view = 'calendar';
    loadData().then(render).catch((error) => notify(supabaseError(error), 'error'));
    return;
  }
  if (button.dataset.view) {
    state.view = button.dataset.view;
    state.modal = '';
    stopScanner(false);
    render();
    return;
  }
  const action = button.dataset.action;
  try {
    if (action === 'calendar-prev' || action === 'calendar-next') {
      const direction = action === 'calendar-prev' ? -1 : 1;
      if (state.calendarMode === 'day' || state.calendarMode === 'week') {
        const selected = new Date(state.day + 'T00:00:00');
        selected.setDate(selected.getDate() + direction * (state.calendarMode === 'week' ? 7 : 1));
        state.day = [selected.getFullYear(),String(selected.getMonth()+1).padStart(2,'0'),String(selected.getDate()).padStart(2,'0')].join('-');
        state.month = state.day.slice(0,7);
      } else {
        const [year, month] = state.month.split('-').map(Number);
        const shift = direction * (state.calendarMode === 'year' ? 12 : 1);
        state.month = new Date(Date.UTC(year, month - 1 + shift, 1)).toISOString().slice(0, 7);
      }
      render();
    }
    else if (action === 'calendar-mode') { state.calendarMode = button.dataset.mode; render(); }
    else if (action === 'calendar-pick-month') { state.month = button.dataset.month; state.calendarMode = 'month'; render(); }
    else if (action === 'calendar-today') { state.day = dateInVietnam(); state.month = state.day.slice(0,7); render(); }
    else if (action === 'sync-liturgical-calendar') {
      if (!canManage()) throw new Error('Chỉ ADMIN mới được đồng bộ lịch.');
      button.disabled = true; button.textContent = 'Đang lấy dữ liệu chính thức…';
      const result = await state.client.functions.invoke('sync-liturgical-calendar',{body:{unit_id:state.unit.id}});
      if(result.error) throw result.error;
      await loadData(); render();
      const imported=result.data?.imported??0;
      const failed=(result.data?.failures||[]).length;
      notify('Đã cập nhật '+imported+' ngày phụng vụ vào ứng dụng.'+(failed?' Có '+failed+' tháng cần kiểm tra.':''),'success');
    }
    else if (action === 'use-calendar-day') { state.view = 'attendance'; render(); }
    else if (action === 'login') await signIn();
    else if (action === 'toggle-theme') toggleTheme();
    else if (action === 'logout') await signOut();
    else if (action === 'mobile-menu') $('#app').classList.toggle('menu-open');
    else if (action === 'scan-camera') await startScanner();
    else if (action === 'stop-camera' || action === 'close-modal') {
      stopScanner(false);
      state.modal = '';
      render();
    }
    else if (action === 'mark-one') await markAttendance([button.dataset.id], 'MANUAL');
    else if (action === 'save-attendance') {
      if (!canAttend() || !attendanceControls().manualEnabled) throw new Error('Không có quyền ghi nhận thủ công.');
      const row=button.closest('tr');
      const status=row.querySelector('.attendance-status').value;
      const late=status==='PRESENT'?Number(row.querySelector('.attendance-late').value||0):0;
      const note=row.querySelector('.attendance-note').value.trim()||null;
      await requireResult(state.client.rpc('set_attendance_status',{p_unit_id:state.unit.id,p_member_id:button.dataset.id,p_day:state.day,p_status:status,p_late_minutes:late,p_note:note}));
      await loadData();render();notify('Đã lưu trạng thái điểm danh.','success');
    }
    else if (action === 'undo-one') {
      if (!canManage()) throw new Error('Chỉ ADMIN mới được hủy điểm danh.');
      if (window.confirm('Hủy lượt điểm danh của thành viên này trong ngày đã chọn?')) {
        await requireResult(state.client.rpc('undo_attendance', { p_unit_id: state.unit.id, p_member_id: button.dataset.id, p_day: state.day }));
        await loadData(); render(); notify('Đã hủy điểm danh và ghi nhật ký điều chỉnh.', 'success');
      }
    }
    else if (action === 'new-member') {
      state.editingMember = null;
      state.modal = 'member';
      render();
    }
    else if (action === 'edit-member') {
      state.editingMember = state.members.find((member) => member.id === button.dataset.id) || null;
      state.modal = 'member';
      render();
    }
    else if (action === 'reset-staff-password') {
      if (!isOwnerAdmin()) throw new Error('Chỉ chủ sở hữu ADMIN mới được quản lý tài khoản.');
      await resetClassManagerPassword(button.dataset.username);
    }
    else if (action === 'toggle-staff') {
      if (!isOwnerAdmin()) throw new Error('Chỉ chủ sở hữu ADMIN mới được quản lý tài khoản.');
      const active = button.dataset.active === 'true';
      if (window.confirm(active ? 'Khôi phục quyền tài khoản này?' : 'Thu hồi quyền truy cập tài khoản này?')) await toggleStaffPermission(button.dataset.id, active);
    }
    else if (action === 'delete-catalog') {
      if (!isOwnerAdmin()) throw new Error('Chỉ chủ sở hữu ADMIN mới được sửa danh mục.');
      const catalog = button.dataset.type;
      if (window.confirm('Xóa mục danh mục này? Nếu đang có thành viên sử dụng, hệ thống sẽ từ chối.')) await deleteCatalog(catalog, button.dataset.id);
    }
    else if (action === 'toggle-member') {
      const active = button.dataset.active === 'true';
      if (window.confirm(active ? 'Khôi phục thành viên này?' : 'Ngừng sinh hoạt thành viên này?')) {
        await setMemberActive(button.dataset.id, active);
      }
    }
    else if (action === 'export-xlsx') {
      button.disabled = true;
      await exportWorkbook();
    }
    else if (action === 'print-qr') await printMemberQr(button.dataset.id);
    else if (action === 'print-all-qr') await printAllQr();
  } catch (error) {
    notify(supabaseError(error), 'error');
  } finally {
    if (button.isConnected) button.disabled = false;
  }
}

async function handleSubmit(event) {
  const form = event.target;
  if (!form.matches('form')) return;
  event.preventDefault();
  const submit = $('button[type="submit"]', form);
  if (submit) submit.disabled = true;
  try {
    if (form.id === 'login-form') await signInClassManager(form);
    else if (form.id === 'activity-record-form') await saveActivityRecord(form);
    else if (form.id === 'member-import-form') await importMembersFromExcel(form);
    else if (form.id === 'member-photo-import-form') await importMemberPhotos(form);
    else if (form.id === 'admin-password-form') await saveAdminPassword(form);
    else if (form.id === 'member-form') await saveMember(form);
    else if (form.id === 'settings-form') await saveSettings(form);
    else if (form.id === 'staff-form') await saveStaff(form);
    else if (form.id === 'class-form') await saveCatalog(form, 'classes');
    else if (form.id === 'branch-form') await saveCatalog(form, 'branches');
    else if (form.id === 'logo-form') await saveLogo(form);
  } catch (error) {
    notify(supabaseError(error), 'error');
  } finally {
    if (submit?.isConnected) submit.disabled = false;
  }
}

async function handleChange(event) {
  const target = event.target;
  try {
    if (target.id === 'calendar-month') { state.month = target.value; render(); }
    else if (target.id === 'calendar-year') { const m=state.month.slice(5,7); state.month=String(Math.max(2020,Math.min(2100,Number(target.value)||2026)))+'-'+m; render(); }
    else if (target.id === 'attendance-day' || target.id === 'dashboard-day') {
      state.day = target.value;
      state.month = target.value.slice(0, 7);
      await loadData();
      render();
    } else if (target.id === 'report-month') {
      state.month = target.value;
      await loadData();
      render();
    } else if (target.id === 'class-filter') {
      state.classFilter = target.value;
      render();
    } else if (target.id === 'member-search') {
      state.search = target.value;
      const cursor = target.selectionStart;
      render();
      const next = $('#member-search');
      next?.focus();
      next?.setSelectionRange(cursor, cursor);
    } else if (target.id === 'qr-image') {
      await decodeQrImage(target.files?.[0]);
      target.value = '';
    }
  } catch (error) {
    notify(supabaseError(error), 'error');
  }
}

function bindRealtime() {
  if (state.realtime) state.client.removeChannel(state.realtime);
  if (state.syncTimer) window.clearInterval(state.syncTimer);
  if (state.refreshHandler) window.removeEventListener('focus', state.refreshHandler);
  let channel = state.client.channel('attendance-unit-' + state.unit.id);
  const tables = ['members', 'classes', 'branches', 'staff_permissions', 'unit_settings', 'attendance', 'attendance_logs'];
  for (const table of tables) {
    channel = channel.on('postgres_changes', {
      event: '*',
      schema: 'public',
      table,
      filter: 'unit_id=eq.' + state.unit.id
    }, async () => {
      try {
        await loadData();
        render();
      } catch (error) {
        notify(supabaseError(error), 'error');
      }
    });
  }
  state.realtime = channel.subscribe();
  state.refreshHandler = async () => {
    if (!state.session || document.visibilityState !== 'visible') return;
    try { await loadData(); render(); } catch (error) { notify(supabaseError(error), 'error'); }
  };
  window.addEventListener('focus', state.refreshHandler);
  state.syncTimer = window.setInterval(state.refreshHandler, 45000);
}
async function start() {
  if (!CFG.url || !CFG.anonKey || !CFG.unitId) {
    showFatal('Chưa cấu hình kết nối Supabase', 'Ứng dụng đã có mã nguồn nhưng cần Project URL, publishable/anon key và Unit UUID để kết nối cơ sở dữ liệu.');
    return;
  }
  state.client = createClient(CFG.url, CFG.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  root.addEventListener('click', handleClick);
  root.addEventListener('submit', handleSubmit);
  root.addEventListener('change', handleChange);
  root.addEventListener('input', (event) => {
    if (event.target.id === 'member-search') {
      state.search = event.target.value;
      const cursor = event.target.selectionStart;
      render();
      const next = $('#member-search');
      next?.focus();
      next?.setSelectionRange(cursor, cursor);
    }
  });
  state.client.auth.onAuthStateChange((event, session) => {
    state.session = session;
    if (event === 'SIGNED_OUT') {
      if (state.realtime) { state.client.removeChannel(state.realtime); state.realtime = null; }
      if (state.syncTimer) { window.clearInterval(state.syncTimer); state.syncTimer = null; }
      if (state.refreshHandler) { window.removeEventListener('focus', state.refreshHandler); state.refreshHandler = null; }
      state.context = null;
      state.unit = null;
      renderLogin();
    } else if (session && ['SIGNED_IN', 'TOKEN_REFRESHED', 'INITIAL_SESSION'].includes(event)) {
      window.setTimeout(() => resolveUser().catch((error) => notify(supabaseError(error), 'error')), 0);
    }
  });
  const session = (await state.client.auth.getSession()).data.session;
  if (session) await resolveUser();
  else renderLogin();
}

start().catch((error) => showFatal('Không thể khởi động Web App', supabaseError(error)));
