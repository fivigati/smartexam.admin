function doPost(e) {
  try {
    const body = getPostData(e);
    const action = body.action;

    switch (action) {
      case 'login': return login(body);
      case 'getSchoolConfig': return getSchoolConfig(body);
      case 'getSchoolSettings': return getSchoolSettings(body);
      case 'saveSchoolSettings': return saveSchoolSettings(body);
      case 'getDashboard': return getDashboard(body);

      case 'getStudents': return getStudents(body);
      case 'saveStudent': return saveStudent(body);
      case 'editStudent': return editStudent(body);
      case 'deleteStudent': return deleteStudent(body);
      case 'deleteBulkStudents': return deleteBulkStudents(body);
      case 'importStudents': return importStudents(body);

      case 'getExams': return getExams(body);
      case 'saveExams': return saveExams(body);
      case 'editExam': return editExam(body);
      case 'deleteExam': return deleteExam(body);
      case 'deleteBulkExams': return deleteBulkExams(body);

      case 'getLiveSessions': return getLiveSessions(body);
      case 'deleteSession': return deleteSession(body);
      case 'deleteAllSessions': return deleteAllSessions(body);

      case 'getViolations': return getViolations(body);
      case 'resetViolationStudent': return resetViolationStudent(body);
      case 'deleteAllViolations': return deleteAllViolations(body);

      default:
        return jsonResponse({ success: false, message: 'Invalid action' });
    }
  } catch (err) {
    return jsonResponse({
      success: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}
