import 'package:dio/dio.dart';

class ApiException implements Exception {
  const ApiException({
    required this.code,
    required this.message,
    this.statusCode,
    this.details,
  });

  final String code;
  final String message;
  final int? statusCode;
  final dynamic details;

  bool get isAlreadyCheckedOut => code == 'ALREADY_CHECKED_OUT';
  bool get isBarcodeNotFound => code == 'STUDENT_BARCODE_NOT_FOUND';
  bool get isTotpRequired => code == 'TOTP_REQUIRED';
  bool get isInvalidTotp => code == 'INVALID_TOTP_CODE';
  bool get isUnauthorized => statusCode == 401;
  bool get isForbidden => statusCode == 403;

  factory ApiException.fromDioError(DioException err) {
    final status = err.response?.statusCode;
    final data = err.response?.data;

    if (data is Map<String, dynamic> && data['error'] is Map<String, dynamic>) {
      final errMap = data['error'] as Map<String, dynamic>;
      return ApiException(
        code: (errMap['code'] as String?) ?? 'API_ERROR',
        message: (errMap['message'] as String?) ?? 'Request failed',
        statusCode: status,
        details: errMap['details'],
      );
    }

    if (err.type == DioExceptionType.connectionTimeout ||
        err.type == DioExceptionType.receiveTimeout) {
      return const ApiException(
        code: 'TIMEOUT',
        message: 'Connection timed out. Check your network and backend URL.',
      );
    }

    if (err.type == DioExceptionType.connectionError) {
      return const ApiException(
        code: 'NETWORK_ERROR',
        message: 'Cannot reach the attendance server. Verify server URL & connectivity.',
      );
    }

    return ApiException(
      code: 'HTTP_ERROR',
      message: err.message ?? 'An unexpected network error occurred.',
      statusCode: status,
    );
  }

  @override
  String toString() => 'ApiException($code, status=$statusCode): $message';
}
