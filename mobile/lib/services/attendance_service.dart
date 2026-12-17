import 'package:dio/dio.dart';
import '../core/network/api_client.dart';
import '../core/network/api_exception.dart';
import '../models/attendance_models.dart';

class AttendanceService {
  AttendanceService({required ApiClient apiClient}) : _apiClient = apiClient;

  final ApiClient _apiClient;

  /// Sends the EXACT raw barcode payload captured by `mobile_scanner` to the backend.
  /// Never modifies, trims, or assumes any barcode format on the client side (Rule #4).
  Future<ScanResultModel> scanBarcode({
    required String rawBarcode,
    required String barcodeFormat,
    String deviceInfo = 'Flutter Mobile Scanner',
  }) async {
    try {
      final res = await _apiClient.dio.post<Map<String, dynamic>>(
        '/attendance/scan',
        data: {
          'rawBarcode': rawBarcode,
          'barcodeFormat': barcodeFormat,
          'deviceInfo': deviceInfo,
        },
      );
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      return ScanResultModel.fromJson(data);
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  Future<TodaySummaryModel> getTodayAttendance({
    String? status,
    String? search,
  }) async {
    try {
      final queryParams = <String, dynamic>{
        'limit': 100,
        if (status != null && status.isNotEmpty) 'status': status,
        if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
      };
      final res = await _apiClient.dio.get<Map<String, dynamic>>(
        '/attendance/today',
        queryParameters: queryParams,
      );
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      return TodaySummaryModel.fromJson(data);
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }
}
