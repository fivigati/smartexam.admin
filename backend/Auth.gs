function login(data) {
  const sheet = getSheet(CONFIG.SHEETS.USERS);
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) {
    return jsonResponse({ success: false, message: 'NPSN atau password salah' });
  }

  const headers = values[0].map(value => String(value).trim());
  const npsnIndex = headers.indexOf('school_npsn');
  const passwordIndex = headers.indexOf('password');
  const activeIndex = headers.indexOf('is_active');
  const schoolNameIndex = headers.indexOf('school_name');
  const planTypeIndex = headers.indexOf('plan_type');

  if (npsnIndex < 0 || passwordIndex < 0 || activeIndex < 0) {
    return jsonResponse({ success: false, message: 'Struktur sheet USERS belum sesuai.' });
  }

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const isActive = row[activeIndex];
    if (
      String(row[npsnIndex]).trim() === String(data.npsn).trim() &&
      String(row[passwordIndex]) === String(data.password) &&
      (isActive === true || String(isActive).toLowerCase() === 'true')
    ) {
      return jsonResponse({
        success: true,
        user: {
          id: row[0],
          school_npsn: row[npsnIndex],
          full_name: row[2],
          email: row[3],
          role: row[4],
          school_name: schoolNameIndex >= 0 ? row[schoolNameIndex] : 'Nama Sekolah',
          plan_type: planTypeIndex >= 0 ? row[planTypeIndex] : 'free'
        }
      });
    }
  }

  return jsonResponse({ success: false, message: 'NPSN atau password salah' });
}
