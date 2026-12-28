let dashboardRefreshTimer = null;
let dashboardRequestInProgress = false;
const DASHBOARD_REFRESH_INTERVAL = 10000;

function dashboardEscape(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
}

function dashboardRelativeTime(value) {
  const date = new Date(value);
  if (isNaN(date.getTime())) return 'Waktu tidak diketahui';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Baru saja';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' menit lalu';
  if (seconds < 86400) return Math.floor(seconds / 3600) + ' jam lalu';
  return date.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function renderDashboardData(data) {
  const stats = data.stats || {};
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (!element) return;
    if (value === null || value === undefined || value === '') { element.textContent = '—'; return; }
    const numeric = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)));
    element.textContent = numeric ? Number(value).toLocaleString('id-ID') : String(value);
  };

  const schoolPlan = String(data.school?.plan_type || JSON.parse(localStorage.getItem('smart_exam_user') || '{}').plan_type || 'free').toLowerCase().trim();
  const isFree = schoolPlan !== 'premium' && schoolPlan !== 'pro';
  const formatNumber = value => Number(value || 0).toLocaleString('id-ID');
  const card = (index, label, value, sub, icon) => {
    const labelEl = document.getElementById('dashboardCardLabel' + index);
    const valueEl = document.getElementById('dashboardCardValue' + index);
    const subEl = document.getElementById('dashboardCardSub' + index);
    const iconEl = document.getElementById('dashboardCardIcon' + index);
    const watermarkEl = document.getElementById('dashboardCardWatermark' + index);
    if (labelEl) labelEl.textContent = label;
    if (valueEl) valueEl.textContent = value;
    if (subEl) subEl.textContent = sub;
    if (iconEl) iconEl.setAttribute('data-lucide', icon);
    if (watermarkEl) watermarkEl.setAttribute('data-lucide', icon);
  };

  const planBadge = document.getElementById('planBadge');
  if (planBadge) planBadge.textContent = schoolPlan.toUpperCase() + ' PLAN';

  if (isFree) {
    card(1, 'SISWA TERDAFTAR', formatNumber(stats.total_students) + ' / 100', 'Kuota siswa terpakai', 'users');
    card(2, 'SESI TERSIMPAN', formatNumber(stats.active_sessions) + ' / 200', 'Kuota penyimpanan sesi', 'radio-tower');
    card(3, 'JADWAL TERSIMPAN', formatNumber(stats.total_exams) + ' / 1', 'Maksimal 1 jadwal ujian', 'calendar-days');
    card(4, 'PELANGGARAN', formatNumber(stats.total_violations), 'Total pelanggaran tercatat', 'shield-alert');
  } else {
    card(1, 'UJIAN HARI INI', formatNumber(stats.exams_today), formatNumber(stats.ongoing_exams) + ' sedang berlangsung', 'clipboard-check');
    card(2, 'SISWA ONLINE', formatNumber(stats.online_students), formatNumber(stats.active_sessions) + ' sesi tersimpan', 'users');
    card(3, 'PELANGGARAN', formatNumber(stats.total_violations), formatNumber(stats.today_violations) + ' tercatat hari ini', 'triangle-alert');
    card(4, 'TERBLOKIR', formatNumber(stats.blocked_students), 'Sesi berstatus dikeluarkan/terblokir', 'shield-x');
  }
  lucide.createIcons();

  const examContainer = document.getElementById('dashboardTodayExams');
  if (examContainer) {
    const exams = (data.all_exams || data.today_exams || []).slice().sort((a, b) =>
      String(a.exam_date || '').localeCompare(String(b.exam_date || '')) ||
      String(a.start_time || '').localeCompare(String(b.start_time || ''))
    );
    const visibleExams = exams.slice(0, 12);
    const dateLabel = value => {
      const parts = String(value || '').split('-').map(Number);
      if (parts.length !== 3 || !parts.every(Number.isFinite)) return { day: '--', month: '—', full: 'Tanggal tidak tersedia' };
      const date = new Date(parts[0], parts[1] - 1, parts[2]);
      return {
        day: String(parts[2]).padStart(2, '0'),
        month: date.toLocaleDateString('id-ID', { month: 'short' }).replace('.', ''),
        full: date.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      };
    };
    examContainer.innerHTML = visibleExams.length ? visibleExams.map(exam => {
      const ongoing = exam.status === 'Berlangsung';
      const finished = exam.status === 'Selesai';
      const badgeClass = ongoing ? 'bg-emerald-100 text-emerald-700' : (finished ? 'bg-slate-100 text-slate-500' : 'bg-blue-100 text-blue-700');
      const iconClass = ongoing ? 'bg-emerald-100 text-emerald-600' : 'bg-indigo-100 text-indigo-600';
      const date = dateLabel(exam.exam_date);
      return `
        <div class="dashboard-exam-row flex items-center gap-3 rounded-xl border border-slate-100 bg-white p-3">
          <div class="dashboard-date-tile flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl">
            <span class="text-base font-black leading-none">${date.day}</span>
            <span class="mt-1 text-[9px] font-bold uppercase">${dashboardEscape(date.month)}</span>
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-bold text-slate-800">${dashboardEscape(exam.subject)}</p>
            <p class="mt-1 truncate text-[10px] text-slate-500">${dashboardEscape(exam.target_class)} · ${dashboardEscape(exam.start_time)}–${dashboardEscape(exam.end_time)}</p>
            <p class="mt-0.5 text-[9px] text-slate-400">${dashboardEscape(date.full)}</p>
          </div>
          <span class="shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${badgeClass}">${dashboardEscape(exam.status)}</span>
        </div>`;
    }).join('') + (exams.length > visibleExams.length ? `<p class="pt-1 text-center text-[10px] font-semibold text-indigo-600">+${exams.length - visibleExams.length} jadwal lainnya · lihat Manajemen Ujian</p>` : '')
      : '<div class="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">Belum ada jadwal ujian yang tersimpan.</div>';
  }

  const activityContainer = document.getElementById('dashboardRecentActivities');
  if (activityContainer) {
    const activities = data.recent_activities || [];
    activityContainer.innerHTML = activities.length ? activities.map(activity => {
      const violation = activity.type === 'violation';
      const icon = violation ? 'triangle-alert' : 'activity';
      const color = violation ? 'bg-amber-50 text-amber-600' : 'bg-indigo-50 text-indigo-600';
      return `
        <div class="dashboard-activity-row flex gap-3 rounded-xl px-2 py-2">
          <div class="dashboard-activity-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${color}">
            <i data-lucide="${icon}" class="h-4 w-4"></i>
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-[11px] font-semibold leading-snug text-slate-700">${dashboardEscape(activity.title)}</p>
            <p class="mt-1 text-[9px] text-slate-400">${dashboardEscape(activity.detail)} ${activity.detail ? '· ' : ''}${dashboardRelativeTime(activity.timestamp)}</p>
          </div>
        </div>`;
    }).join('') : '<p class="py-6 text-center text-xs text-slate-400">Belum ada aktivitas terbaru.</p>';
  }

  const updatedAt = document.getElementById('dashboardUpdatedAt');
  if (updatedAt) updatedAt.textContent = 'Diperbarui ' + new Date(data.generated_at || Date.now()).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  if (window.lucide) lucide.createIcons();
}

async function loadDashboard(showLoading = false) {
  const user = JSON.parse(localStorage.getItem('smart_exam_user') || 'null');
  if (!user || !user.school_npsn) {
    window.location.href = 'index.html';
    return;
  }
  if (dashboardRequestInProgress) return;
  dashboardRequestInProgress = true;

  if (user.school_name) {
    const schoolNameEl = document.getElementById('schoolName');
    if (schoolNameEl) schoolNameEl.innerText = user.school_name;
  }
  if (user.plan_type) {
    const planBadgeEl = document.getElementById('planBadge');
    if (planBadgeEl) planBadgeEl.innerText = user.plan_type.toUpperCase() + ' PLAN';
    if (user.plan_type.toLowerCase().trim() === 'premium') {
      document.getElementById('upgradeCard')?.remove();
      document.getElementById('liveLock')?.remove();
      document.getElementById('violationLock')?.remove();
      document.getElementById('liveSessionMenu')?.classList.remove('text-slate-500');
      document.getElementById('liveSessionMenu')?.classList.add('text-slate-700');
      document.getElementById('violationMenu')?.classList.remove('text-slate-500');
      document.getElementById('violationMenu')?.classList.add('text-slate-700');
    }
  }

  try {
    const result = await apiRequest({ action: 'getDashboard', school_npsn: user.school_npsn });
    if (!result || !result.success) {
      console.warn((result && result.message) || 'Gagal memuat data dashboard.');
      const status = document.getElementById('dashboardConnectionStatus');
      if (status) status.textContent = 'Gagal memperbarui';
      return;
    }

    const data = result.data || {};
    const school = data.school || {};
    if (school.school_name) {
      user.school_name = school.school_name;
      const schoolNameEl = document.getElementById('schoolName');
      if (schoolNameEl) schoolNameEl.textContent = school.school_name;
    }
    if (school.plan_type) {
      user.plan_type = school.plan_type;
      localStorage.setItem('smart_exam_user', JSON.stringify(user));
    }
    renderDashboardData(data);
    const status = document.getElementById('dashboardConnectionStatus');
    if (status) status.textContent = 'Terhubung · pembaruan otomatis 10 detik';
  } catch (err) {
    console.error('Dashboard refresh error:', err);
    const status = document.getElementById('dashboardConnectionStatus');
    if (status) status.textContent = 'Koneksi terganggu';
  } finally {
    dashboardRequestInProgress = false;
  }
}

function startDashboardAutoRefresh() {
  if (dashboardRefreshTimer) clearInterval(dashboardRefreshTimer);
  loadDashboard(true);
  dashboardRefreshTimer = setInterval(() => {
    if (!document.hidden) loadDashboard(false);
  }, DASHBOARD_REFRESH_INTERVAL);
}

function stopDashboardAutoRefresh() {
  if (dashboardRefreshTimer) {
    clearInterval(dashboardRefreshTimer);
    dashboardRefreshTimer = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && document.getElementById('view-dashboard')) loadDashboard(false);
});

startDashboardAutoRefresh();
