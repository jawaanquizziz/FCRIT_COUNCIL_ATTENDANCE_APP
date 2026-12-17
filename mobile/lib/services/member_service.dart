import 'package:dio/dio.dart';
import '../core/network/api_client.dart';
import '../core/network/api_exception.dart';
import '../models/attendance_models.dart';

class MemberService {
  MemberService({required ApiClient apiClient}) : _apiClient = apiClient;

  final ApiClient _apiClient;

  Future<StudentSummary> registerMember({
    required String name,
    required String branch,
    required String sem,
    required String yearOfStudy,
    required String rollNo,
    required String role,
    String? barcodeValue,
  }) async {
    try {
      final res = await _apiClient.dio.post<Map<String, dynamic>>(
        '/students',
        data: {
          'name': name.trim(),
          'branch': branch.trim(),
          'sem': sem.trim(),
          'yearOfStudy': yearOfStudy.trim(),
          'rollNo': rollNo.trim(),
          'role': role.trim(),
          'barcodeValue':
              (barcodeValue != null && barcodeValue.isNotEmpty) ? barcodeValue : rollNo.trim(),
        },
      );
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      final student = (data['student'] as Map<String, dynamic>?) ?? {};
      return StudentSummary.fromJson(student);
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  Future<List<StudentSummary>> listMembers({String? search}) async {
    try {
      final res = await _apiClient.dio.get<Map<String, dynamic>>(
        '/students',
        queryParameters: {
          'limit': 100,
          if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
        },
      );
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      final raw = (data['students'] as List<dynamic>?) ?? [];
      return raw
          .whereType<Map<String, dynamic>>()
          .map(StudentSummary.fromJson)
          .toList();
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  Future<void> deleteMember(String id) async {
    try {
      await _apiClient.dio.delete<dynamic>('/students/$id');
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }
}
