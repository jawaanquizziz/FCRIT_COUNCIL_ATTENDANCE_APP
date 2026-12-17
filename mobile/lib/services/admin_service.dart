import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import '../core/network/api_client.dart';
import '../core/network/api_exception.dart';
import '../models/auth_models.dart';

class CreateStaffResult {
  const CreateStaffResult({required this.user, this.totpSetup});
  final AuthUser user;
  final TotpSetupInfo? totpSetup;
}

class DateWiseReportRowModel {
  const DateWiseReportRowModel({
    required this.date,
    required this.studentId,
    required this.name,
    required this.branch,
    required this.sem,
    required this.yearOfStudy,
    required this.memberRole,
    required this.status,
    required this.checkInTimeIst,
    required this.checkOutTimeIst,
    this.durationMinutes,
  });

  final String date;
  final String studentId;
  final String name;
  final String branch;
  final String sem;
  final String yearOfStudy;
  final String memberRole;
  final String status; // 'IN' | 'OUT' | 'ABSENT'
  final String checkInTimeIst;
  final String checkOutTimeIst;
  final int? durationMinutes;

  String get checkInClock =>
      checkInTimeIst.length >= 19 ? checkInTimeIst.substring(11, 19) : '—';
  String get checkOutClock =>
      checkOutTimeIst.length >= 19 ? checkOutTimeIst.substring(11, 19) : '—';

  factory DateWiseReportRowModel.fromJson(Map<String, dynamic> json) {
    return DateWiseReportRowModel(
      date: (json['date'] ?? '').toString(),
      studentId: (json['studentId'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      branch: (json['branch'] ?? '').toString(),
      sem: (json['sem'] ?? '').toString(),
      yearOfStudy: (json['yearOfStudy'] ?? '').toString(),
      memberRole: (json['memberRole'] ?? '').toString(),
      status: (json['status'] ?? 'ABSENT').toString(),
      checkInTimeIst: (json['checkInTimeIst'] ?? '').toString(),
      checkOutTimeIst: (json['checkOutTimeIst'] ?? '').toString(),
      durationMinutes: (json['durationMinutes'] as num?)?.toInt(),
    );
  }
}

class DateWiseReportModel {
  const DateWiseReportModel({
    required this.date,
    required this.totalMembers,
    required this.present,
    required this.checkedInOnly,
    required this.checkedOut,
    required this.absent,
    required this.rows,
  });

  final String date;
  final int totalMembers;
  final int present;
  final int checkedInOnly;
  final int checkedOut;
  final int absent;
  final List<DateWiseReportRowModel> rows;

  factory DateWiseReportModel.fromJson(Map<String, dynamic> json) {
    final summary = (json['summary'] as Map<String, dynamic>?) ?? {};
    final rawRows = (json['rows'] as List<dynamic>?) ?? [];
    return DateWiseReportModel(
      date: (json['date'] ?? '').toString(),
      totalMembers: (summary['totalMembers'] as num?)?.toInt() ?? 0,
      present: (summary['present'] as num?)?.toInt() ?? 0,
      checkedInOnly: (summary['checkedInOnly'] as num?)?.toInt() ?? 0,
      checkedOut: (summary['checkedOut'] as num?)?.toInt() ?? 0,
      absent: (summary['absent'] as num?)?.toInt() ?? 0,
      rows: rawRows
          .whereType<Map<String, dynamic>>()
          .map(DateWiseReportRowModel.fromJson)
          .toList(),
    );
  }
}

class AdminService {
  AdminService({required ApiClient apiClient}) : _apiClient = apiClient;

  final ApiClient _apiClient;
  static const _shareChannel = MethodChannel('com.attendance.system/share');

  Future<List<AuthUser>> listUsers() async {
    try {
      final res = await _apiClient.dio.get<Map<String, dynamic>>('/users');
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      final raw = (data['users'] as List<dynamic>?) ?? [];
      return raw.whereType<Map<String, dynamic>>().map(AuthUser.fromJson).toList();
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  Future<CreateStaffResult> createUser({
    required String name,
    required String email,
    String password = '',
    required String role,
    bool enableTotp = true,
  }) async {
    try {
      final res = await _apiClient.dio.post<Map<String, dynamic>>(
        '/users',
        data: {
          'name': name.trim(),
          'email': email.trim(),
          if (password.isNotEmpty) 'password': password,
          'role': role,
          'enableTotp': enableTotp,
        },
      );
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      final user = AuthUser.fromJson((data['user'] as Map<String, dynamic>?) ?? {});
      final totpRaw = data['totpSetup'] as Map<String, dynamic>?;
      return CreateStaffResult(
        user: user,
        totpSetup: totpRaw != null ? TotpSetupInfo.fromJson(totpRaw) : null,
      );
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  Future<TotpSetupInfo> resetUserTotp(String userId) async {
    try {
      final res = await _apiClient.dio.post<Map<String, dynamic>>(
        '/users/$userId/totp-reset',
      );
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      final totpRaw = (data['totpSetup'] as Map<String, dynamic>?) ?? {};
      return TotpSetupInfo.fromJson(totpRaw);
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  Future<void> toggleUserActive(String userId, bool isActive) async {
    try {
      await _apiClient.dio.patch<dynamic>(
        '/users/$userId',
        data: {'isActive': isActive},
      );
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  Future<DateWiseReportModel> getDateWiseReport({String? date}) async {
    try {
      final res = await _apiClient.dio.get<Map<String, dynamic>>(
        '/attendance/report',
        queryParameters: {
          if (date != null && date.isNotEmpty) 'date': date,
        },
      );
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      return DateWiseReportModel.fromJson(data);
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  Future<List<int>> _fetchExcelBytes({String? date}) async {
    try {
      final res = await _apiClient.dio.get<List<int>>(
        '/attendance/export-excel',
        queryParameters: {
          if (date != null && date.isNotEmpty) 'date': date,
        },
        options: Options(responseType: ResponseType.bytes),
      );
      return res.data ?? <int>[];
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  /// Downloads the Excel (.xlsx) attendance sheet and saves it into the phone's
  /// public Downloads folder (visible in Files / Downloads app).
  Future<String> downloadAttendanceExcel({String? date}) async {
    final bytes = Uint8List.fromList(await _fetchExcelBytes(date: date));
    final stamp = DateTime.now().millisecondsSinceEpoch;
    final filename =
        'council_attendance_${date != null && date.isNotEmpty ? date : "all"}_$stamp.xlsx';

    if (Platform.isAndroid) {
      final saved = await _shareChannel.invokeMethod<String>('saveToDownloads', {
        'bytes': bytes,
        'filename': filename,
        'mimeType':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      return saved ?? 'Downloads/$filename';
    }

    final fallback = File('${Directory.systemTemp.path}/$filename');
    await fallback.writeAsBytes(bytes, flush: true);
    return fallback.path;
  }

  /// Sends the .xlsx bytes to native Android cacheDir + FileProvider so WhatsApp
  /// (and WhatsApp Business / Share Sheet) can attach and send the file reliably.
  Future<void> shareExcel({
    String? date,
    bool whatsappDirect = false,
  }) async {
    final bytes = Uint8List.fromList(await _fetchExcelBytes(date: date));
    final labelDate = (date != null && date.isNotEmpty) ? date : 'All Dates';
    final filename =
        'council_attendance_${date != null && date.isNotEmpty ? date : "all"}.xlsx';

    await _shareChannel.invokeMethod<String>('shareBytes', {
      'bytes': bytes,
      'filename': filename,
      'mimeType':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text': 'Council Attendance Report ($labelDate)',
      if (whatsappDirect) 'targetPackage': 'com.whatsapp',
    });
  }
}
