function getLiveSessions(data) {
  const schoolNpsn = String(data.school_npsn || '').trim();
  const sheet = getSheet(CONFIG.SHEETS.LIVE_SESSIONS);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return jsonResponse({ success: true, data: [] });

  const headers = values[0];
  const result = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (String(row[1]).trim() !== schoolNpsn) continue;
    const item = {};
    headers.forEach((header, index) => { item[header] = row[index]; });
    result.push(item);
  }
  return jsonResponse({ success: true, data: result });
}

function deleteSession(data) {
  const sheet = getSheet(CONFIG.SHEETS.LIVE_SESSIONS);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return jsonResponse({ success: false, message: 'Data sesi tidak ditemukan' });

  const headers = values[0].map(value => String(value).trim().toLowerCase().replace(/\\s+/g, '_'));
  const nisnIdx = headers.indexOf('student_nisn');
  const npsnIdx = headers.indexOf('school_npsn');
  if (nisnIdx < 0 || npsnIdx < 0) {
    return jsonResponse({ success: false, message: 'Kolom student_nisn atau school_npsn tidak ditemukan.' });
  }

  for (let i = values.length - 1; i >= 1; i--) {
    if (
      String(values[i][nisnIdx]).trim() === String(data.student_nisn).trim() &&
      String(values[i][npsnIdx]).trim() === String(data.school_npsn).trim()
    ) {
      sheet.deleteRow(i + 1);
      return jsonResponse({ success: true, message: 'Sesi siswa berhasil direset' });
    }
  }
  return jsonResponse({ success: false, message: 'Data sesi tidak ditemukan' });
}

function deleteAllSessions(data) {
  const sheet = getSheet(CONFIG.SHEETS.LIVE_SESSIONS);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return jsonResponse({ success: true, message: 'Tidak ada sesi aktif.' });
  const headers = values[0].map(value => String(value).trim().toLowerCase().replace(/\\s+/g, '_'));
  const npsnIdx = headers.indexOf('school_npsn');
  if (npsnIdx < 0) return jsonResponse({ success: false, message: 'Kolom school_npsn tidak ditemukan.' });

  let deletedCount = 0;
  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][npsnIdx]).trim() === String(data.school_npsn).trim()) {
      sheet.deleteRow(i + 1);
      deletedCount++;
    }
  }
  return jsonResponse({ success: true, message: `Berhasil mereset ${deletedCount} sesi aktif` });
}
