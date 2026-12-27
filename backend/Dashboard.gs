function getDashboard(data) {
  const schoolNpsn = String(data.school_npsn || '').trim();
  if (!schoolNpsn) {
    return jsonResponse({ success: false, message: 'NPSN sekolah tidak ditemukan.' });
  }

  const schoolValues = getSheet(CONFIG.SHEETS.SCHOOLS).getDataRange().getValues();
  const studentValues = getSheet(CONFIG.SHEETS.STUDENTS).getDataRange().getValues();
  const examValues = getSheet(CONFIG.SHEETS.EXAMS).getDataRange().getValues();
  const sessionValues = getSheet(CONFIG.SHEETS.LIVE_SESSIONS).getDataRange().getValues();
  const violationValues = getSheet(CONFIG.SHEETS.VIOLATIONS).getDataRange().getValues();

  const schoolRow = schoolValues.slice(1).find(row => String(row[0]).trim() === schoolNpsn);
  let schoolData = null;
  if (schoolRow) {
    schoolData = {
      npsn: schoolRow[0], school_name: schoolRow[1],
      education_department: schoolRow[2], address: schoolRow[3],
      email: schoolRow[4], website: schoolRow[5],
      principal_name: schoolRow[6], operator_name: schoolRow[7],
      whatsapp_number: schoolRow[8], alternate_whatsapp: schoolRow[9],
      city: schoolRow[10], province: schoolRow[11], logo_url: schoolRow[12],
      plan_type: schoolRow[13], subscription_expired_at: schoolRow[14],
      notes: schoolRow[15], is_active: schoolRow[16]
    };
  }

  const toDate = value => {
    if (value instanceof Date && !isNaN(value.getTime())) return value;
    if (value === null || value === undefined || value === '') return null;
    const parsed = new Date(value);
    return isNaN(parsed.getTime()) ? null : parsed;
  };
  const toObject = (headers, row) => {
    const item = {};
    headers.forEach((header, index) => { if (header) item[String(header).trim()] = row[index]; });
    return item;
  };
  const formatDate = value => {
    const date = toDate(value);
    return date ? Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(value || '');
  };
  const formatTime = value => {
    if (value instanceof Date && !isNaN(value.getTime())) {
      return Utilities.formatDate(value, Session.getScriptTimeZone(), 'HH:mm');
    }
    return String(value || '').trim().slice(0, 5);
  };

  const nowDate = new Date();
  const todayKey = Utilities.formatDate(nowDate, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const students = studentValues.slice(1).filter(row => String(row[1]).trim() === schoolNpsn);
  const exams = examValues.length > 1
    ? examValues.slice(1).filter(row => String(row[1]).trim() === schoolNpsn)
    : [];
  const sessions = sessionValues.length > 1
    ? sessionValues.slice(1).filter(row => String(row[1]).trim() === schoolNpsn)
    : [];
  const violations = violationValues.length > 1
    ? violationValues.slice(1).filter(row => String(row[1]).trim() === schoolNpsn)
    : [];

  const allExams = exams.map(row => {
    const exam = toObject(examValues[0], row);
    const examDate = formatDate(exam.exam_date);
    const startTime = formatTime(exam.start_time);
    const endTime = formatTime(exam.end_time);
    let status = 'Akan Datang';
    if (examDate < todayKey) status = 'Selesai';
    else if (examDate === todayKey) {
      const currentTime = Utilities.formatDate(nowDate, Session.getScriptTimeZone(), 'HH:mm');
      if (currentTime >= endTime) status = 'Selesai';
      else if (currentTime >= startTime) status = 'Berlangsung';
    }
    return {
      id: exam.id || '',
      subject: exam.subject || 'Ujian',
      target_class: exam.target_class || '-',
      exam_date: examDate,
      start_time: startTime,
      end_time: endTime,
      status: status
    };
  }).filter(exam => /^\\d{4}-\\d{2}-\\d{2}$/.test(exam.exam_date))
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date) || a.start_time.localeCompare(b.start_time));
  const todayExams = allExams.filter(exam => exam.exam_date === todayKey);

  const recentOnlineWindowMs = 90 * 1000;
  const onlineSessions = sessions.filter(row => {
    const session = toObject(sessionValues[0], row);
    const status = String(session.last_status || session.last_session || '').toLowerCase();
    if (!status.includes('online')) return false;
    const lastSeen = toDate(session.last_seen);
    return !lastSeen || (nowDate.getTime() - lastSeen.getTime() <= recentOnlineWindowMs);
  });
  const blockedSessions = sessions.filter(row => {
    const session = toObject(sessionValues[0], row);
    const status = String(session.last_status || session.last_session || '').toLowerCase();
    return status.includes('dikeluarkan') || status.includes('blocked') || status.includes('terblokir');
  });

  const violationObjects = violations.map(row => toObject(violationValues[0], row));
  const todayViolationCount = violationObjects.filter(item => formatDate(item.created_at) === todayKey).length;

  const activities = [];
  sessions.forEach(row => {
    const item = toObject(sessionValues[0], row);
    const timestamp = toDate(item.last_seen);
    if (!timestamp) return;
    const status = String(item.last_status || item.last_session || 'memperbarui sesi');
    activities.push({
      type: 'session',
      title: (item.student_name || 'Siswa') + ' · ' + status,
      detail: [item.subject_name || item.exam_id, item.student_class].filter(Boolean).join(' • '),
      timestamp: timestamp.toISOString()
    });
  });
  violationObjects.forEach(item => {
    const timestamp = toDate(item.created_at);
    if (!timestamp) return;
    activities.push({
      type: 'violation',
      title: (item.student_name || item.full_name || 'Siswa') + ' · ' + (item.violation_type || item.violation || item.type || 'Pelanggaran tercatat'),
      detail: item.subject || item.subject_name || '',
      timestamp: timestamp.toISOString()
    });
  });
  activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return jsonResponse({
    success: true,
    data: {
      school: schoolData,
      stats: {
        total_students: students.length,
        total_exams: exams.length,
        total_violations: violations.length,
        today_violations: todayViolationCount,
        exams_today: todayExams.length,
        ongoing_exams: todayExams.filter(exam => exam.status === 'Berlangsung').length,
        online_students: onlineSessions.length,
        blocked_students: blockedSessions.length,
        active_sessions: sessions.length
      },
      today_exams: todayExams,
      all_exams: allExams,
      recent_activities: activities.slice(0, 6),
      generated_at: nowDate.toISOString()
    }
  });
}
