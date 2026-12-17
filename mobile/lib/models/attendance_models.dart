class StudentSummary {
  const StudentSummary({
    required this.id,
    required this.studentId,
    required this.name,
    this.branch = '',
    this.department = '',
    this.sem = '',
    this.yearOfStudy = '',
    this.memberRole = '',
    required this.year,
    required this.section,
    required this.barcodeValue,
  });

  final String id;
  final String studentId;
  final String name;
  final String branch;
  final String department;
  final String sem;
  final String yearOfStudy;
  final String memberRole;
  final int year;
  final String section;
  final String barcodeValue;

  String get subtitleInfo {
    final parts = <String>[
      if (branch.isNotEmpty) branch,
      if (sem.isNotEmpty) 'Sem $sem',
      if (yearOfStudy.isNotEmpty) yearOfStudy,
      if (branch.isEmpty && sem.isEmpty && yearOfStudy.isEmpty && department.isNotEmpty)
        department,
    ];
    return parts.join(' • ');
  }

  factory StudentSummary.fromJson(Map<String, dynamic> json) {
    return StudentSummary(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      studentId: (json['studentId'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      branch: (json['branch'] ?? '').toString(),
      department: (json['department'] ?? '').toString(),
      sem: (json['sem'] ?? '').toString(),
      yearOfStudy: (json['yearOfStudy'] ?? '').toString(),
      memberRole: (json['memberRole'] ?? '').toString(),
      year: (json['year'] as num?)?.toInt() ?? 1,
      section: (json['section'] ?? '').toString(),
      barcodeValue: (json['barcodeValue'] ?? '').toString(),
    );
  }
}

class AttendanceRecordModel {
  const AttendanceRecordModel({
    required this.id,
    required this.date,
    required this.status,
    required this.checkInTimeIst,
    this.checkOutTimeIst,
    this.durationMinutes,
    required this.scanCount,
    this.student,
  });

  final String id;
  final String date;
  final String status;
  final String checkInTimeIst;
  final String? checkOutTimeIst;
  final int? durationMinutes;
  final int scanCount;
  final StudentSummary? student;

  String get checkInClock => _extractClock(checkInTimeIst);
  String? get checkOutClock =>
      checkOutTimeIst != null ? _extractClock(checkOutTimeIst!) : null;

  static String _extractClock(String isoIst) {
    if (isoIst.length >= 19) {
      return isoIst.substring(11, 19);
    }
    return isoIst;
  }

  factory AttendanceRecordModel.fromJson(Map<String, dynamic> json) {
    final studentField = json['student'];
    return AttendanceRecordModel(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      date: (json['date'] ?? '').toString(),
      status: (json['status'] ?? 'IN').toString(),
      checkInTimeIst: (json['checkInTimeIst'] ?? '').toString(),
      checkOutTimeIst: json['checkOutTimeIst'] as String?,
      durationMinutes: (json['durationMinutes'] as num?)?.toInt(),
      scanCount: (json['scanCount'] as num?)?.toInt() ?? 1,
      student: studentField is Map<String, dynamic>
          ? StudentSummary.fromJson(studentField)
          : null,
    );
  }
}

class ScanResultModel {
  const ScanResultModel({
    required this.action,
    required this.message,
    required this.timezone,
    required this.serverTimeIst,
    required this.attendance,
    required this.student,
  });

  final String action; // 'CHECK_IN' | 'CHECK_OUT'
  final String message;
  final String timezone;
  final String serverTimeIst;
  final AttendanceRecordModel attendance;
  final StudentSummary student;

  bool get isCheckIn => action == 'CHECK_IN';
  bool get isCheckOut => action == 'CHECK_OUT';

  factory ScanResultModel.fromJson(Map<String, dynamic> json) {
    return ScanResultModel(
      action: (json['action'] ?? '').toString(),
      message: (json['message'] ?? '').toString(),
      timezone: (json['timezone'] ?? 'Asia/Kolkata').toString(),
      serverTimeIst: (json['serverTimeIst'] ?? '').toString(),
      attendance: AttendanceRecordModel.fromJson(
        (json['attendance'] as Map<String, dynamic>?) ?? {},
      ),
      student: StudentSummary.fromJson(
        (json['student'] as Map<String, dynamic>?) ?? {},
      ),
    );
  }
}

class TodaySummaryModel {
  const TodaySummaryModel({
    required this.date,
    required this.totalActiveStudents,
    required this.presentToday,
    required this.checkedInOnly,
    required this.checkedOut,
    required this.absentToday,
    required this.records,
  });

  final String date;
  final int totalActiveStudents;
  final int presentToday;
  final int checkedInOnly;
  final int checkedOut;
  final int absentToday;
  final List<AttendanceRecordModel> records;

  factory TodaySummaryModel.fromJson(Map<String, dynamic> json) {
    final summary = (json['summary'] as Map<String, dynamic>?) ?? {};
    final rawRecords = (json['records'] as List<dynamic>?) ?? [];
    return TodaySummaryModel(
      date: (json['date'] ?? '').toString(),
      totalActiveStudents: (summary['totalActiveStudents'] as num?)?.toInt() ?? 0,
      presentToday: (summary['presentToday'] as num?)?.toInt() ?? 0,
      checkedInOnly: (summary['checkedInOnly'] as num?)?.toInt() ?? 0,
      checkedOut: (summary['checkedOut'] as num?)?.toInt() ?? 0,
      absentToday: (summary['absentToday'] as num?)?.toInt() ?? 0,
      records: rawRecords
          .whereType<Map<String, dynamic>>()
          .map(AttendanceRecordModel.fromJson)
          .toList(),
    );
  }
}

class BarcodeInspectionModel {
  const BarcodeInspectionModel({
    required this.rawValue,
    required this.length,
    required this.byteLength,
    required this.hexPreview,
    required this.printablePreview,
    required this.hasLeadingWhitespace,
    required this.hasTrailingWhitespace,
    required this.hasControlChars,
    required this.activeMode,
    required this.extractedValue,
    this.matchedStudentName,
    this.matchedStudentId,
  });

  final String rawValue;
  final int length;
  final int byteLength;
  final String hexPreview;
  final String printablePreview;
  final bool hasLeadingWhitespace;
  final bool hasTrailingWhitespace;
  final bool hasControlChars;
  final String activeMode;
  final String extractedValue;
  final String? matchedStudentName;
  final String? matchedStudentId;

  factory BarcodeInspectionModel.fromJson(Map<String, dynamic> json) {
    final insp = (json['inspection'] as Map<String, dynamic>?) ?? {};
    final parse = (json['parseResult'] as Map<String, dynamic>?) ?? {};
    final config = (json['activeConfig'] as Map<String, dynamic>?) ?? {};
    final matched = json['matchedStudent'] as Map<String, dynamic>?;

    return BarcodeInspectionModel(
      rawValue: (insp['rawValue'] ?? '').toString(),
      length: (insp['length'] as num?)?.toInt() ?? 0,
      byteLength: (insp['byteLength'] as num?)?.toInt() ?? 0,
      hexPreview: (insp['hexPreview'] ?? '').toString(),
      printablePreview: (insp['printablePreview'] ?? '').toString(),
      hasLeadingWhitespace: insp['hasLeadingWhitespace'] == true,
      hasTrailingWhitespace: insp['hasTrailingWhitespace'] == true,
      hasControlChars: insp['hasControlChars'] == true,
      activeMode: (config['mode'] ?? 'raw_exact').toString(),
      extractedValue: (parse['extractedValue'] ?? '').toString(),
      matchedStudentName: matched?['name'] as String?,
      matchedStudentId: matched?['studentId'] as String?,
    );
  }
}
