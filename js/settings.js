let schoolSettingsPlan = 'free';

async function loadSchoolSettings() {
  const user = JSON.parse(localStorage.getItem('smart_exam_user') || 'null');
  if (!user || !user.school_npsn) return;

  const response = await apiRequest({ action: 'getSchoolSettings', school_npsn: user.school_npsn });
  const backendReady = Boolean(response && response.success);
  const fallbackSettings = {
    max_violation: 'UNLIMITED',
    min_exit_minutes: '0',
    auto_kick_enabled: 'FALSE',
    allow_multi_device: 'TRUE',
    heartbeat_enabled: 'TRUE'
  };

  schoolSettingsPlan = String(response?.plan?.plan_type || user.plan_type || 'free').toLowerCase();
  const isFree = schoolSettingsPlan === 'free';
  const settings = backendReady ? (response.settings || fallbackSettings) : fallbackSettings;
  const limits = response?.plan || (isFree ? { students: 100, sessions: 200, exams: 1 } : { students: null, sessions: null, exams: null });
  document.getElementById('settingsBackendNotice').classList.toggle('hidden', backendReady);
  document.getElementById('planLimitStudents').textContent = isFree ? '100' : (limits.students == null ? 'Sesuai paket' : limits.students);
  document.getElementById('planLimitSessions').textContent = isFree ? '200' : (limits.sessions == null ? 'Sesuai paket' : limits.sessions);
  document.getElementById('planLimitExams').textContent = isFree ? '1' : (limits.exams == null ? 'Sesuai paket' : limits.exams);

  document.getElementById('settingsPlanBadge').textContent = isFree ? 'FREE PLAN' : 'PREMIUM PLAN';
  document.getElementById('settingsLockBadge').classList.toggle('hidden', !isFree);
  document.getElementById('settingsLockDescription').textContent = isFree
    ? 'Pengaturan keamanan dikunci sesuai kebijakan paket Free.'
    : 'Pengaturan keamanan dapat disesuaikan oleh administrator Premium.';
  document.getElementById('settingsSaveHint').textContent = isFree
    ? 'Paket Free menggunakan konfigurasi keamanan tetap.'
    : 'Perubahan akan diterapkan pada konfigurasi keamanan sekolah.';
  document.querySelectorAll('.settings-lock-icon').forEach(icon => icon.classList.toggle('hidden', !isFree));

  const fields = [
    ['settingMaxViolation', settings.max_violation ?? 'UNLIMITED'],
    ['settingMinExit', settings.min_exit_minutes ?? '0']
  ];
  fields.forEach(([id, value]) => {
    const input = document.getElementById(id);
    input.value = value;
    input.disabled = isFree;
    input.classList.toggle('bg-slate-50', isFree);
    input.classList.toggle('bg-white', !isFree);
  });

  const toggles = [
    ['settingAutoKick', 'settingAutoKickText', settings.auto_kick_enabled],
    ['settingMultiDevice', 'settingMultiDeviceText', settings.allow_multi_device],
    ['settingHeartbeat', 'settingHeartbeatText', settings.heartbeat_enabled]
  ];
  toggles.forEach(([id, labelId, raw]) => {
    const enabled = String(raw).toUpperCase() === 'TRUE';
    const input = document.getElementById(id);
    input.checked = enabled;
    input.disabled = isFree;
    const label = document.getElementById(labelId);
    label.textContent = enabled ? 'ON' : 'OFF';
    label.className = 'text-[10px] font-bold ' + (enabled ? 'text-emerald-600' : 'text-slate-500');
  });

  document.getElementById('btnSaveSecuritySettings').disabled = isFree;
  lucide.createIcons();
}

function collectSecuritySettings() {
  return {
    max_violation: document.getElementById('settingMaxViolation').value.trim() || 'UNLIMITED',
    min_exit_minutes: String(Math.max(0, Number(document.getElementById('settingMinExit').value || 0))),
    auto_kick_enabled: String(document.getElementById('settingAutoKick').checked).toUpperCase(),
    allow_multi_device: String(document.getElementById('settingMultiDevice').checked).toUpperCase(),
    heartbeat_enabled: String(document.getElementById('settingHeartbeat').checked).toUpperCase()
  };
}

['settingAutoKick', 'settingMultiDevice', 'settingHeartbeat'].forEach(id => {
  document.addEventListener('change', event => {
    if (event.target && event.target.id === id) {
      const label = document.getElementById(id + 'Text');
      const enabled = event.target.checked;
      label.textContent = enabled ? 'ON' : 'OFF';
      label.className = 'text-[10px] font-bold ' + (enabled ? 'text-emerald-600' : 'text-slate-500');
    }
  });
});

async function saveSecuritySettings() {
  if (schoolSettingsPlan === 'free') {
    alert('Pengaturan keamanan terkunci pada paket Free.');
    return;
  }
  const user = JSON.parse(localStorage.getItem('smart_exam_user') || 'null');
  if (!user || !user.school_npsn) return;
  const button = document.getElementById('btnSaveSecuritySettings');
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<i data-lucide="loader-2" class="h-4 w-4 animate-spin"></i> Menyimpan...';
  lucide.createIcons();

  const response = await apiRequest({
    action: 'saveSchoolSettings',
    school_npsn: user.school_npsn,
    settings: collectSecuritySettings()
  });

  button.innerHTML = original;
  button.disabled = false;
  lucide.createIcons();

  if (response && response.success) {
    alert(response.message || 'Pengaturan berhasil disimpan.');
    await loadSchoolSettings();
  } else {
    alert('Gagal menyimpan pengaturan: ' + (response?.message || response?.error || 'Kesalahan server'));
  }
}
