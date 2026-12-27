function getSpreadsheet() {
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
}

function getSheet(name) {
  return getSpreadsheet().getSheetByName(name);
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function getPostData(e) {

  return JSON.parse(
    e.parameter.data
  );

}

function generateId(prefix = '') {
  return prefix + Utilities.getUuid();
}

function now() {
  return new Date();
}


function getSchoolPlan(schoolNpsn) {
  const npsn = String(schoolNpsn || '').trim();
  const users = getSheet(CONFIG.SHEETS.USERS).getDataRange().getValues();
  if (users.length) {
    const headers = users[0].map(value => String(value).trim().toLowerCase());
    const npsnIndex = headers.indexOf('school_npsn');
    const planIndex = headers.indexOf('plan_type');
    if (npsnIndex >= 0 && planIndex >= 0) {
      for (let i = 1; i < users.length; i++) {
        if (String(users[i][npsnIndex]).trim() === npsn && users[i][planIndex]) {
          return String(users[i][planIndex]).trim().toLowerCase();
        }
      }
    }
  }

  // Registrasi awal menyimpan plan_type pada sheet schools.
  const schools = getSheet(CONFIG.SHEETS.SCHOOLS).getDataRange().getValues();
  if (schools.length) {
    const headers = schools[0].map(value => String(value).trim().toLowerCase());
    const npsnIndex = headers.indexOf('npsn') >= 0 ? headers.indexOf('npsn') : headers.indexOf('school_npsn');
    const planIndex = headers.indexOf('plan_type');
    if (npsnIndex >= 0 && planIndex >= 0) {
      for (let i = 1; i < schools.length; i++) {
        if (String(schools[i][npsnIndex]).trim() === npsn && schools[i][planIndex]) {
          return String(schools[i][planIndex]).trim().toLowerCase();
        }
      }
    }
  }
  return 'free';
}
function getPlanLimits(planType) {
  const normalizedPlan = String(planType || '').toLowerCase();
  const premium = normalizedPlan.indexOf('premium') >= 0 || normalizedPlan === 'pro';
  return premium
    ? { plan_type: 'premium', students: null, sessions: null, exams: null }
    : { plan_type: 'free', students: 100, sessions: 200, exams: 1 };
}

function countSchoolRows(sheetName, schoolNpsn) {
  const sheet = getSheet(sheetName);
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return 0;
  const headers = values[0].map(value => String(value).trim().toLowerCase().replace(/\s+/g, '_'));
  const schoolIndex = headers.indexOf('school_npsn');
  if (schoolIndex < 0) throw new Error('Kolom school_npsn tidak ditemukan pada sheet ' + sheetName);
  let count = 0;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][schoolIndex]).trim() === String(schoolNpsn).trim()) count++;
  }
  return count;
}

function checkSchoolQuota(schoolNpsn, resource, incomingCount) {
  const plan = getSchoolPlan(schoolNpsn);
  const limits = getPlanLimits(plan);
  const limit = limits[resource];
  if (limit === null || limit === undefined) return { allowed: true, plan: limits };
  const sheetNames = {
    students: CONFIG.SHEETS.STUDENTS,
    exams: CONFIG.SHEETS.EXAMS,
    sessions: CONFIG.SHEETS.LIVE_SESSIONS
  };
  const labels = { students: 'siswa', exams: 'jadwal ujian', sessions: 'sesi tersimpan' };
  if (!sheetNames[resource]) throw new Error('Jenis kuota tidak dikenal: ' + resource);
  const sheetName = sheetNames[resource];
  const current = countSchoolRows(sheetName, schoolNpsn);
  if (current + Number(incomingCount || 1) > limit) {
    return {
      allowed: false,
      current: current,
      limit: limit,
      message: 'Paket Free maksimal ' + limit + ' ' + labels[resource] +
        '. Saat ini sudah tersimpan ' + current + '. Hapus data lama atau tingkatkan ke Premium.'
    };
  }
  return { allowed: true, current: current, limit: limit, plan: limits };
}

function getSchoolSettings(data) {
  const schoolNpsn = String(data.school_npsn || '').trim();
  if (!schoolNpsn) return jsonResponse({ success: false, message: 'NPSN sekolah wajib diisi.' });
  const sheet = getSheet(CONFIG.SHEETS.CONFIG);
  const values = sheet.getDataRange().getValues();
  const settings = {
    max_violation: 'UNLIMITED',
    min_exit_minutes: '0',
    auto_kick_enabled: 'FALSE',
    allow_multi_device: 'TRUE',
    heartbeat_enabled: 'TRUE'
  };
  const globalValues = {};
  const schoolValues = {};
  for (let i = 1; i < values.length; i++) {
    const scope = String(values[i][0] || '').trim();
    const key = String(values[i][1] || '').trim();
    if (!key) continue;
    if (scope === 'GLOBAL') globalValues[key] = values[i][2];
    if (scope === schoolNpsn) schoolValues[key] = values[i][2];
  }
  Object.keys(settings).forEach(key => {
    if (globalValues[key] !== undefined && globalValues[key] !== '') settings[key] = String(globalValues[key]);
    if (schoolValues[key] !== undefined && schoolValues[key] !== '') settings[key] = String(schoolValues[key]);
  });
  const plan = getPlanLimits(getSchoolPlan(schoolNpsn));
  if (plan.plan_type === 'free') {
    settings.max_violation = 'UNLIMITED';
    settings.min_exit_minutes = '0';
    settings.allow_multi_device = 'TRUE';
    settings.auto_kick_enabled = 'FALSE';
    settings.heartbeat_enabled = 'TRUE';
  }
  return jsonResponse({ success: true, plan: plan, settings: settings });
}

function saveSchoolSettings(data) {
  const schoolNpsn = String(data.school_npsn || '').trim();
  if (!schoolNpsn) return jsonResponse({ success: false, message: 'NPSN sekolah wajib diisi.' });
  if (getPlanLimits(getSchoolPlan(schoolNpsn)).plan_type === 'free') {
    return jsonResponse({ success: false, message: 'Pengaturan keamanan terkunci pada paket Free.' });
  }
  const allowedKeys = ['max_violation', 'min_exit_minutes', 'auto_kick_enabled', 'allow_multi_device', 'heartbeat_enabled'];
  const sheet = getSheet(CONFIG.SHEETS.CONFIG);
  const values = sheet.getDataRange().getValues();
  const updates = data.settings || {};
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    allowedKeys.forEach(key => {
      if (updates[key] === undefined) return;
      const value = String(updates[key]);
      let rowIndex = -1;
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][0]).trim() === schoolNpsn && String(values[i][1]).trim() === key) {
          rowIndex = i + 1;
          break;
        }
      }
      if (rowIndex > 0) sheet.getRange(rowIndex, 3).setValue(value);
      else sheet.appendRow([schoolNpsn, key, value]);
    });
  } finally {
    lock.releaseLock();
  }
  return jsonResponse({ success: true, message: 'Pengaturan keamanan berhasil disimpan.' });
}
