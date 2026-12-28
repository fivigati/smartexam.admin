function getDashboard(data) {

  const schoolNpsn =
    String(data.school_npsn).trim();

  // SHEETS
  const schoolsSheet =
    getSheet(CONFIG.SHEETS.SCHOOLS);

  const studentsSheet =
    getSheet(CONFIG.SHEETS.STUDENTS);

  const examsSheet =
    getSheet(CONFIG.SHEETS.EXAMS);

  const violationsSheet =
    getSheet(CONFIG.SHEETS.VIOLATIONS);

  // VALUES
  const schools =
    schoolsSheet.getDataRange().getValues();

  const students =
    studentsSheet.getDataRange().getValues();

  const exams =
    examsSheet.getDataRange().getValues();

  const violations =
    violationsSheet.getDataRange().getValues();

  // SCHOOL DATA
  let schoolData = null;

  for(let i = 1; i < schools.length; i++) {

    const npsn =
      String(schools[i][0]).trim();

    if(npsn === schoolNpsn) {

      schoolData = {

        npsn: schools[i][0],
        school_name: schools[i][1],
        education_department: schools[i][2],
        address: schools[i][3],
        email: schools[i][4],
        website: schools[i][5],
        principal_name: schools[i][6],
        operator_name: schools[i][7],
        whatsapp_number: schools[i][8],
        alternate_whatsapp: schools[i][9],
        city: schools[i][10],
        province: schools[i][11],
        logo_url: schools[i][12],
        plan_type: schools[i][13],
        subscription_expired_at: schools[i][14],
        notes: schools[i][15],
        is_active: schools[i][16]

      };

      break;

    }

  }

  // TOTALS
  const schoolStudents = students.slice(1).filter(r => String(r[1]).trim() === schoolNpsn);
  const schoolExams = exams.slice(1).filter(r => String(r[1]).trim() === schoolNpsn);
  const schoolViolations = violations.slice(1).filter(r => String(r[1]).trim() === schoolNpsn);

  const examList = schoolExams.map(row => ({
    id: row[0],
    subject: row[2] || 'Ujian',
    target_class: row[3] || '',
    exam_date: row[4] instanceof Date
      ? Utilities.formatDate(row[4], Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(row[4] || ''),
    start_time: row[5] instanceof Date
      ? Utilities.formatDate(row[5], Session.getScriptTimeZone(), 'HH:mm')
      : String(row[5] || '').slice(0, 5),
    end_time: row[6] instanceof Date
      ? Utilities.formatDate(row[6], Session.getScriptTimeZone(), 'HH:mm')
      : String(row[6] || '').slice(0, 5),
    status: row[11] || ''
  })).sort((a, b) => (a.exam_date + a.start_time).localeCompare(b.exam_date + b.start_time));

  return jsonResponse({
    success: true,
    data: {
      school: schoolData,
      exams: examList,
      stats: {
        total_students: schoolStudents.length,
        total_exams: schoolExams.length,
        total_violations: schoolViolations.length
      }
    }
  });

}
