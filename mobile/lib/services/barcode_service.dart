import 'package:dio/dio.dart';
import '../core/network/api_client.dart';
import '../core/network/api_exception.dart';
import '../models/attendance_models.dart';

class BarcodeService {
  BarcodeService({required ApiClient apiClient}) : _apiClient = apiClient;

  final ApiClient _apiClient;

  /// Submits an actual scanned physical ID card barcode to `/barcodes/inspect`
  /// without marking attendance so staff/admins can inspect exact raw bytes & formats.
  Future<BarcodeInspectionModel> inspectBarcode({
    required String rawValue,
    required String format,
    String notes = '',
    bool saveSample = true,
  }) async {
    try {
      final res = await _apiClient.dio.post<Map<String, dynamic>>(
        '/barcodes/inspect',
        data: {
          'rawValue': rawValue,
          'format': format,
          'deviceInfo': 'Flutter Barcode Inspector',
          'notes': notes,
          'saveSample': saveSample,
        },
      );
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      return BarcodeInspectionModel.fromJson(data);
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }
}
