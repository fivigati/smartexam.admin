let dashboardRefreshTimer = null;
let dashboardLoading = false;

function dashboardEscape(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function dashboardNumber(value) {
  return Number(value || 0).toLocaleString('id-ID');
}

function dashboardSetCard(index, label, value, subtitle, icon) {
  const labelEl = document.getElementById('dashboardCardLabel' + index);
  const valueEl = document.getElementById('dashboardCardValue' + index);
  const subEl = document.getElementById('dashboardCardSub' + index);
  const iconEl = document.getElementById('dashboardCardIcon' + index);
  const watermarkEl = document.getElementById('dashboardCardWatermark' + index);
  if (labelEl) labelEl.textContent = label;
  if (valueEl) valueEl.textContent = value;
  if (subEl) subEl.textContent = subtitle;
  if (iconEl) iconEl.setAttribute('data-lucide', icon);
  if (watermarkEl) watermarkEl.setAttribute('data-lucide', icon);
}

function dashboardFormatDate(value) {
  if (!value) return '-';
  const date = new Date(value + (String(value).length === 10 ? 'T00:00:00' : ''));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function dashboardRenderExams(exams) {
  const container = document.getElementById('dashboardTodayExams');
  if (!container) return;
  if (!exams.length) {
    container.innerHTML = '<div class="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-400">Belum ada jadwal ujian yang tersimpan.</div>';
    return;
  }
  const now = new Date();
  const upcoming = exams.slice().sort((a, b) => (a.exam_date + a.start_time).localeCompare(b.exam_date + b.start_time)).slice(0, 8);
  container.innerHTML = upcoming.map(exam => {
    const start = new Date(String(exam.exam_date || '') + 'T' + String(exam.start_time || '00:00'));
    const end = new Date(String(exam.exam_date || '') + 'T' + String(exam.end_time || '23:59'));
    const status = now >= start && now <= end ? 'Berlangsung' : now < start ? 'Akan Datang' : 'Selesai';
    const tone = status === 'Berlangsung' ? 'bg-emerald-50 text-emerald-700' : status === 'Akan Datang' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500';
    return `<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3">
      <div class="flex min-w-0 items-center gap-3"><div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><i data-lucide="book-open" class="h-5 w-5"></i></div>
      <div class="min-w-0"><p class="truncate text-xs font-bold text-slate-800">${dashboardEscape(exam.subject || 'Ujian')}</p><p class="mt-0.5 text-[10px] text-slate-400">${dashboardEscape(exam.start_time || '--:--')}–${dashboardEscape(exam.end_time || '--:--')} · ${dashboardEscape(exam.target_class || 'Semua kelas')} · ${dashboardEscape(dashboardFormatDate(exam.exam_date))}</p></div></div>
      <span class="rounded-full px-2.5 py-1 text-[9px] font-bold ${tone}">${status}</span>
    </div>`;
  }).join('');
}

function dashboardRenderActivities(sessions) {
  const container = document.getElementById('dashboardRecentActivities');
  if (!container) return;
  const latest = sessions.slice().sort((a, b) => new Date(b.last_seen || b.created_at || 0) - new Date(a.last_seen || a.created_at || 0)).slice(0, 6);
  if (!latest.length) {
    container.innerHTML = '<div class="py-8 text-center text-xs text-slate-400">Belum ada aktivitas sesi.</div>';
    return;
  }
  container.innerHTML = latest.map(session => {
    const name = session.student_name || session.full_name || session.student_nisn || 'Siswa';
    const subject = session.subject_name || session.subject || session.exam_id || 'Sesi ujian';
    const status = session.last_status || session.last_session || session.status || 'Aktivitas tercatat';
    const when = session.last_seen || session.created_at || '';
    const date = when ? new Date(when).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    return `<div class="flex items-start gap-3 py-1"><div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><i data-lucide="activity" class="h-4 w-4"></i></div><div class="min-w-0 flex-1"><p class="truncate text-[11px] font-semibold text-slate-700">${dashboardEscape(name)} · <span class="font-medium">${dashboardEscape(status)}</span></p><p class="mt-0.5 text-[9px] text-slate-400">${dashboardEscape(subject)} · ${dashboardEscape(session.student_class || session.class_name || '')} ${date ? '· ' + dashboardEscape(date) : ''}</p></div></div>`;
  }).join('');
}

async function loadDashboard(showLoading = false) {
  if (dashboardLoading) return;
  const user = JSON.parse(localStorage.getItem('smart_exam_user') || 'null');
  if (!user || !user.school_npsn) {
    window.location.href = 'index.html';
    return;
  }
  dashboardLoading = true;
  const connection = document.getElementById('dashboardConnectionStatus');
  if (showLoading && connection) connection.textContent = 'Memperbarui...';
  try {
    const [dashboardResult, sessionResult] = await Promise.all([
      apiRequest({ action: 'getDashboard', school_npsn: user.school_npsn }),
      apiRequest({ action: 'getLiveSessions', school_npsn: user.school_npsn })
    ]);
    if (!dashboardResult || !dashboardResult.success) throw new Error(dashboardResult?.message || 'Gagal memuat data dashboard');
    const data = dashboardResult.data || {};
    const stats = data.stats || {};
    const school = data.school || {};
    const sessions = sessionResult && sessionResult.success && Array.isArray(sessionResult.data) ? sessionResult.data : [];
    const plan = String(school.plan_type || user.plan_type || 'free').toLowerCase().trim();
    const isFree = plan !== 'premium' && plan !== 'pro';
    if (school.school_name) user.school_name = school.school_name;
    if (school.plan_type) user.plan_type = school.plan_type;
    localStorage.setItem('smart_exam_user', JSON.stringify(user));
    const badge = document.getElementById('planBadge');
    if (badge) badge.textContent = plan.toUpperCase() + ' PLAN';

    if (isFree) {
      dashboardSetCard(1, 'SISWA TERDAFTAR', dashboardNumber(stats.total_students) + ' / 100', 'Kuota siswa terpakai', 'users');
      dashboardSetCard(2, 'SESI TERSIMPAN', dashboardNumber(sessions.length) + ' / 200', 'Kuota penyimpanan sesi', 'radio-tower');
      dashboardSetCard(3, 'JADWAL TERSIMPAN', dashboardNumber(stats.total_exams) + ' / 1', 'Maksimal 1 jadwal ujian', 'calendar-days');
      dashboardSetCard(4, 'PELANGGARAN', dashboardNumber(stats.total_violations), 'Total pelanggaran tercatat', 'shield-alert');
    } else {
      dashboardSetCard(1, 'SISWA TERDAFTAR', dashboardNumber(stats.total_students), 'Total siswa sekolah', 'users');
      dashboardSetCard(2, 'SESI TERSIMPAN', dashboardNumber(sessions.length), 'Total sesi tersimpan', 'radio-tower');
      dashboardSetCard(3, 'JADWAL TERSIMPAN', dashboardNumber(stats.total_exams), 'Total jadwal ujian', 'calendar-days');
      dashboardSetCard(4, 'PELANGGARAN', dashboardNumber(stats.total_violations), 'Total pelanggaran tercatat', 'shield-alert');
    }

    dashboardRenderExams(Array.isArray(data.exams) ? data.exams : []);
    dashboardRenderActivities(sessions);
    if (connection) connection.textContent = 'Terhubung · pembaruan otomatis 10 detik';
    const updated = document.getElementById('dashboardUpdatedAt');
    if (updated) updated.textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (window.lucide) lucide.createIcons();
  } catch (error) {
    console.error('Dashboard:', error);
    if (connection) connection.textContent = 'Koneksi bermasalah';
  } finally {
    dashboardLoading = false;
  }
}

if (dashboardRefreshTimer) clearInterval(dashboardRefreshTimer);
dashboardRefreshTimer = setInterval(() => loadDashboard(false), 10000);
