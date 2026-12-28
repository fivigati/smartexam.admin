function getStudents(data) {
  const schoolNpsn = String(data.school_npsn || '').trim();
  const sheet = getSheet(CONFIG.SHEETS.STUDENTS);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return jsonResponse({ success: true, data: [] });

  const headers = values[0];
  const result = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (String(row[1]).trim() !== schoolNpsn) continue;
    const item = {};
    headers.forEach((header, index) => {
      const key = String(header).trim().toLowerCase().replace(/\s+/g, '_');
      item[key] = row[index];
    });
    result.push(item);
  }
  return jsonResponse({ success: true, data: result });
}

function saveStudent(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const quota = checkSchoolQuota(data.school_npsn, 'students', 1);
    if (!quota.allowed) return jsonResponse({ success: false, code: 'PLAN_LIMIT', message: quota.message, current: quota.current, limit: quota.limit });
    const sheet = getSheet(CONFIG.SHEETS.STUDENTS);
    sheet.appendRow([
      data.nisn, data.school_npsn, data.grade_level, data.full_name,
      data.class_name, data.description, data.room_name, 'active', '', '', now()
    ]);
    return jsonResponse({ success: true, message: 'Siswa berhasil ditambahkan' });
  } finally {
    lock.releaseLock();
  }
}

function deleteStudent(data) {
  const sheet = getSheet(CONFIG.SHEETS.STUDENTS);
  const values = sheet.getDataRange().getValues();
  const nisn = String(data.nisn).trim();
  const schoolNpsn = String(data.school_npsn).trim();
  let deleted = 0;

  for (let i = values.length - 1; i >= 1; i--) {
    if (
      String(values[i][0]).trim() === nisn &&
      String(values[i][1]).trim() === schoolNpsn
    ) {
      sheet.deleteRow(i + 1);
      deleted++;
    }
  }
  return jsonResponse({
    success: deleted > 0,
    message: deleted > 0 ? 'Siswa berhasil dihapus' : 'Data siswa tidak ditemukan'
  });
}

function editStudent(data) {
  const sheet = getSheet(CONFIG.SHEETS.STUDENTS);
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(value => String(value).trim().toLowerCase().replace(/\s+/g, '_'));
  const nisnIdx = headers.indexOf('nisn');
  const npsnIdx = headers.indexOf('school_npsn');
  const picIdx = headers.indexOf('pic_url');
  if (nisnIdx < 0 || npsnIdx < 0) {
    return jsonResponse({ success: false, message: 'Kolom NISN/NPSN tidak ditemukan.' });
  }

  let targetRow = -1;
  for (let i = 1; i < values.length; i++) {
    if (
      String(values[i][nisnIdx]).trim() === String(data.old_nisn).trim() &&
      String(values[i][npsnIdx]).trim() === String(data.school_npsn).trim()
    ) {
      targetRow = i + 1;
      break;
    }
  }
  if (targetRow < 0) return jsonResponse({ success: false, message: 'Data siswa tidak ditemukan' });

  let picUrl = data.old_pic_url || '';
  if (data.new_photo_base64) {
    try {
      const folder = DriveApp.getFolderById('1CM62kJOdyM-u55gKJrDENq97jPf73sO_');
      const contentType = data.new_photo_base64.substring(5, data.new_photo_base64.indexOf(';'));
      const base64 = data.new_photo_base64.split(',')[1];
      if (!base64) throw new Error('Format foto tidak valid.');
      const blob = Utilities.newBlob(
        Utilities.base64Decode(base64),
        contentType,
        `FOTO_${data.nisn}_${data.full_name}`
      );
      const file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      picUrl = file.getUrl();
    } catch (error) {
      return jsonResponse({ success: false, message: 'Gagal mengunggah foto: ' + error.message });
    }
  }

  const setByHeader = (name, value) => {
    const index = headers.indexOf(name);
    if (index >= 0) sheet.getRange(targetRow, index + 1).setValue(value);
  };
  setByHeader('nisn', data.nisn);
  setByHeader('grade_level', data.grade_level);
  setByHeader('full_name', data.full_name);
  setByHeader('class_name', data.class_name);
  setByHeader('description', data.description);
  setByHeader('room_name', data.room_name);
  if (picIdx >= 0) sheet.getRange(targetRow, picIdx + 1).setValue(picUrl);

  return jsonResponse({ success: true, message: 'Data siswa berhasil diperbarui', new_pic_url: picUrl });
}

function deleteBulkStudents(data) {
  const sheet = getSheet(CONFIG.SHEETS.STUDENTS);
  const values = sheet.getDataRange().getValues();
  const nisnList = new Set((data.nisn_list || []).map(value => String(value).trim()));
  const schoolNpsn = String(data.school_npsn).trim();
  let deletedCount = 0;

  for (let i = values.length - 1; i >= 1; i--) {
    if (
      String(values[i][1]).trim() === schoolNpsn &&
      nisnList.has(String(values[i][0]).trim())
    ) {
      sheet.deleteRow(i + 1);
      deletedCount++;
    }
  }
  return jsonResponse({ success: true, message: `${deletedCount} siswa berhasil dihapus` });
}

function importStudents(data) {
  const sheet = getSheet(CONFIG.SHEETS.STUDENTS);
  const students = Array.isArray(data.students) ? data.students : [];
  if (!students.length) return jsonResponse({ success: false, message: 'Tidak ada data siswa untuk diimpor.' });

  const schoolNpsn = String(data.school_npsn).trim();
  const gradeLevel = String(data.grade_level).trim();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const quota = checkSchoolQuota(schoolNpsn, 'students', students.length);
    if (!quota.allowed) return jsonResponse({ success: false, code: 'PLAN_LIMIT', message: quota.message, current: quota.current, limit: quota.limit });
  const timestamp = now();
  const rows = students.map(student => [
    String(student.nisn || '').trim(),
    schoolNpsn,
    gradeLevel,
    String(student.full_name || '').trim(),
    String(student.class_name || '').trim(),
    String(student.description || '').trim(),
    String(student.room_name || '').trim(),
    'active', 0, '', timestamp
  ]);

  if (rows.some(row => !row[0] || !row[3])) {
    return jsonResponse({ success: false, message: 'Setiap siswa harus memiliki NISN dan nama lengkap.' });
  }

  const lastRow = Math.max(sheet.getLastRow(), 1);
  sheet.getRange(lastRow + 1, 1, rows.length, 11).setValues(rows);
  return jsonResponse({ success: true, message: `${rows.length} data siswa berhasil diimpor` });
  } finally {
    lock.releaseLock();
  }
}
