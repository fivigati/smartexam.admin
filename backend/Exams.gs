function getExams(data) {
  const sheet = getSheet(CONFIG.SHEETS.EXAMS);
  const values = sheet.getDataRange().getValues();
  const timezone = Session.getScriptTimeZone();
  const result = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (String(row[1]).trim() !== String(data.school_npsn).trim()) continue;

    const formatTime = value => value instanceof Date
      ? Utilities.formatDate(value, timezone, 'HH:mm')
      : String(value || '').trim().slice(0, 5);
    const formatDate = value => value instanceof Date
      ? Utilities.formatDate(value, timezone, 'yyyy-MM-dd')
      : String(value || '').trim();

    result.push({
      id: row[0],
      subject: row[2],
      target_class: row[3],
      exam_date: formatDate(row[4]),
      start_time: formatTime(row[5]),
      end_time: formatTime(row[6]),
      duration: row[7],
      exam_link: row[8],
      entry_token: row[9],
      exit_token: row[10],
      status: row[11]
    });
  }
  return jsonResponse({ success: true, data: result });
}

function saveExams(data) {
  const sheet = getSheet(CONFIG.SHEETS.EXAMS);
  if (!data.school_npsn || !data.subject || !data.exam_date) {
    return jsonResponse({ success: false, message: 'Data jadwal belum lengkap.' });
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const quota = checkSchoolQuota(data.school_npsn, 'exams', 1);
    if (!quota.allowed) return jsonResponse({ success: false, code: 'PLAN_LIMIT', message: quota.message, current: quota.current, limit: quota.limit });
  sheet.appendRow([
    'EXM-' + new Date().getTime() + Math.floor(Math.random() * 1000),
    String(data.school_npsn).trim(),
    data.subject,
    data.target_class,
    data.exam_date,
    data.start_time,
    data.end_time,
    data.duration,
    data.exam_link,
    data.entry_token,
    data.exit_token,
    '',
    now()
  ]);
  return jsonResponse({ success: true, message: 'Jadwal berhasil ditambahkan' });
  } finally {
    lock.releaseLock();
  }
}

function editExam(data) {
  const sheet = getSheet(CONFIG.SHEETS.EXAMS);
  const values = sheet.getDataRange().getValues();
  const schoolNpsn = String(data.school_npsn).trim();
  const examId = String(data.id).trim();

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][1]).trim() === schoolNpsn && String(values[i][0]).trim() === examId) {
      sheet.getRange(i + 1, 3, 1, 9).setValues([[
        data.subject, data.target_class, data.exam_date, data.start_time,
        data.end_time, data.duration, data.exam_link, data.entry_token, data.exit_token
      ]]);
      return jsonResponse({ success: true, message: 'Jadwal berhasil diperbarui' });
    }
  }
  return jsonResponse({ success: false, message: 'Jadwal tidak ditemukan' });
}

function deleteExam(data) {
  const sheet = getSheet(CONFIG.SHEETS.EXAMS);
  const values = sheet.getDataRange().getValues();
  const schoolNpsn = String(data.school_npsn).trim();
  const examId = String(data.id).trim();

  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][1]).trim() === schoolNpsn && String(values[i][0]).trim() === examId) {
      sheet.deleteRow(i + 1);
      return jsonResponse({ success: true, message: 'Berhasil dihapus' });
    }
  }
  return jsonResponse({ success: false, message: 'Data tidak ditemukan' });
}

function deleteBulkExams(data) {
  const sheet = getSheet(CONFIG.SHEETS.EXAMS);
  const values = sheet.getDataRange().getValues();
  const ids = new Set((data.ids || []).map(id => String(id).trim()));
  const schoolNpsn = String(data.school_npsn).trim();
  let deletedCount = 0;

  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][1]).trim() === schoolNpsn && ids.has(String(values[i][0]).trim())) {
      sheet.deleteRow(i + 1);
      deletedCount++;
    }
  }
  return jsonResponse({ success: true, message: `${deletedCount} jadwal berhasil dihapus` });
}
