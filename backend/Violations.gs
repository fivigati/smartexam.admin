function getViolations(data) {
  const schoolNpsn = String(data.school_npsn || '').trim();
  const filterDate = String(data.date || '').trim();
  const sheet = getSheet(CONFIG.SHEETS.VIOLATIONS);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return jsonResponse({ success: true, data: [] });

  const headers = values[0].map(value => String(value).trim());
  const examSheet = getSheet(CONFIG.SHEETS.EXAMS);
  const examValues = examSheet.getDataRange().getValues();
  const examHeaders = examValues.length ? examValues[0].map(value => String(value).trim()) : [];
  const examIdIdx = examHeaders.indexOf('id');
  const subjectIdx = examHeaders.indexOf('subject');
  const examMap = {};
  if (examIdIdx >= 0 && subjectIdx >= 0) {
    for (let i = 1; i < examValues.length; i++) {
      examMap[String(examValues[i][examIdIdx]).trim()] = examValues[i][subjectIdx];
    }
  }
  const npsnIdx = headers.indexOf('school_npsn');
  const dateIdx = headers.indexOf('created_at');
  if (npsnIdx < 0) return jsonResponse({ success: false, message: 'Kolom school_npsn tidak ditemukan.' });

  const result = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (String(row[npsnIdx]).trim() !== schoolNpsn) continue;

    const createdAt = row[dateIdx];
    if (filterDate && dateIdx >= 0) {
      const date = createdAt instanceof Date
        ? Utilities.formatDate(createdAt, Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(createdAt || '').slice(0, 10);
      if (date !== filterDate) continue;
    }

    const item = {};
    headers.forEach((header, index) => { item[header] = row[index]; });
    item.subject_name = examMap[String(item.exam_id || '').trim()] || item.exam_id || '-';
    result.push(item);
  }
  result.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return jsonResponse({ success: true, data: result });
}

function updateStudentStatus(nisn, schoolNpsn, status) {
  const sheet = getSheet(CONFIG.SHEETS.STUDENTS);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return;
  const headers = values[0].map(value => String(value).trim().toLowerCase().replace(/\\s+/g, '_'));
  const nisnIdx = headers.indexOf('nisn');
  const npsnIdx = headers.indexOf('school_npsn');
  const statusIdx = headers.indexOf('account_status');
  if (nisnIdx < 0 || npsnIdx < 0 || statusIdx < 0) return;

  for (let i = 1; i < values.length; i++) {
    if (
      String(values[i][nisnIdx]).trim() === String(nisn).trim() &&
      String(values[i][npsnIdx]).trim() === String(schoolNpsn).trim()
    ) {
      sheet.getRange(i + 1, statusIdx + 1).setValue(status);
      break;
    }
  }
}

function updateLiveSessionViolation(nisn, schoolNpsn, count) {
  const sheet = getSheet(CONFIG.SHEETS.LIVE_SESSIONS);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return;
  const headers = values[0].map(value => String(value).trim().toLowerCase().replace(/\\s+/g, '_'));
  const nisnIdx = headers.indexOf('student_nisn');
  const npsnIdx = headers.indexOf('school_npsn');
  const countIdx = headers.indexOf('violation_count');
  if (nisnIdx < 0 || npsnIdx < 0 || countIdx < 0) return;

  for (let i = 1; i < values.length; i++) {
    if (
      String(values[i][nisnIdx]).trim() === String(nisn).trim() &&
      String(values[i][npsnIdx]).trim() === String(schoolNpsn).trim()
    ) {
      sheet.getRange(i + 1, countIdx + 1).setValue(count);
    }
  }
}

function resetViolationStudent(data) {
  const nisn = String(data.student_nisn || '').trim();
  const npsn = String(data.school_npsn || '').trim();
  const sheet = getSheet(CONFIG.SHEETS.VIOLATIONS);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return jsonResponse({ success: true, message: 'Tidak ada log pelanggaran.' });

  const headers = values[0].map(value => String(value).trim().toLowerCase().replace(/\\s+/g, '_'));
  const nisnIdx = headers.indexOf('student_nisn');
  const npsnIdx = headers.indexOf('school_npsn');
  if (nisnIdx < 0 || npsnIdx < 0) {
    return jsonResponse({ success: false, message: 'Kolom student_nisn atau school_npsn tidak ditemukan.' });
  }

  let deleted = 0;
  for (let i = values.length - 1; i >= 1; i--) {
    if (
      String(values[i][nisnIdx]).trim() === nisn &&
      String(values[i][npsnIdx]).trim() === npsn
    ) {
      sheet.deleteRow(i + 1);
      deleted++;
    }
  }
  updateLiveSessionViolation(nisn, npsn, 0);
  updateStudentStatus(nisn, npsn, 'active');
  return jsonResponse({ success: true, message: `${deleted} log pelanggaran dihapus, sesi direset, dan status siswa diaktifkan kembali.` });
}

function deleteAllViolations(data) {
  const schoolNpsn = String(data.school_npsn || '').trim();

  const violationSheet = getSheet(CONFIG.SHEETS.VIOLATIONS);
  const violationValues = violationSheet.getDataRange().getValues();
  if (violationValues.length > 0) {
    const violationHeaders = violationValues[0].map(value =>
      String(value).trim().toLowerCase().replace(/\\s+/g, '_')
    );
    const violationNpsnIdx = violationHeaders.indexOf('school_npsn');
    if (violationNpsnIdx < 0) {
      return jsonResponse({ success: false, message: 'Kolom school_npsn tidak ditemukan pada VIOLATIONS.' });
    }

    for (let i = violationValues.length - 1; i >= 1; i--) {
      if (String(violationValues[i][violationNpsnIdx]).trim() === schoolNpsn) {
        violationSheet.deleteRow(i + 1);
      }
    }
  }

  // Reset semua siswa milik sekolah ini, bukan hanya siswa yang kebetulan tercatat di log.
  const studentSheet = getSheet(CONFIG.SHEETS.STUDENTS);
  const studentValues = studentSheet.getDataRange().getValues();
  if (studentValues.length > 0) {
    const studentHeaders = studentValues[0].map(value =>
      String(value).trim().toLowerCase().replace(/\\s+/g, '_')
    );
    const studentNisnIdx = studentHeaders.indexOf('nisn');
    const studentNpsnIdx = studentHeaders.indexOf('school_npsn');
    const statusIdx = studentHeaders.indexOf('account_status');
    if (studentNisnIdx < 0 || studentNpsnIdx < 0) {
      return jsonResponse({ success: false, message: 'Kolom nisn atau school_npsn tidak ditemukan pada STUDENTS.' });
    }

    for (let i = 1; i < studentValues.length; i++) {
      if (String(studentValues[i][studentNpsnIdx]).trim() !== schoolNpsn) continue;
      const nisn = String(studentValues[i][studentNisnIdx]).trim();
      if (statusIdx >= 0) studentSheet.getRange(i + 1, statusIdx + 1).setValue('active');
      updateLiveSessionViolation(nisn, schoolNpsn, 0);
    }
  }

  return jsonResponse({ success: true, message: 'Log pelanggaran dibersihkan dan status seluruh siswa sekolah direset.' });
}

function getSchoolConfig(data) {
  const schoolNpsn = String(data.school_npsn || '').trim();
  const sheet = getSheet(CONFIG.SHEETS.SCHOOLS);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return jsonResponse({ success: false, message: 'Data sekolah tidak ditemukan.' });
  const headers = values[0];
  const npsnIdx = headers.indexOf('npsn');
  if (npsnIdx < 0) return jsonResponse({ success: false, message: 'Kolom npsn tidak ditemukan.' });
  const schoolRow = values.slice(1).find(row => String(row[npsnIdx]).trim() === schoolNpsn);
  if (!schoolRow) return jsonResponse({ success: false, message: 'Sekolah tidak ditemukan.' });
  const config = {};
  headers.forEach((header, index) => { config[header] = schoolRow[index]; });
  return jsonResponse({ success: true, data: config });
}
