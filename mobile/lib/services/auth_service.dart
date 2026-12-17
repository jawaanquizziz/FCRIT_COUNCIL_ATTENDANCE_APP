import 'package:dio/dio.dart';
import '../core/network/api_client.dart';
import '../core/network/api_exception.dart';
import '../core/storage/secure_storage_service.dart';
import '../models/auth_models.dart';

class AuthService {
  AuthService({
    required ApiClient apiClient,
    required SecureStorageService storage,
  })  : _apiClient = apiClient,
        _storage = storage;

  final ApiClient _apiClient;
  final SecureStorageService _storage;

  Future<AuthSession> login({
    required String email,
    String password = '',
    String? totpCode,
  }) async {
    try {
      final res = await _apiClient.dio.post<Map<String, dynamic>>(
        '/auth/login',
        data: {
          'email': email.trim(),
          if (password.isNotEmpty) 'password': password,
          if (totpCode != null && totpCode.trim().isNotEmpty)
            'totpCode': totpCode.trim(),
        },
      );
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      final session = AuthSession.fromJson(data);
      await _storage.saveTokens(
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
      );
      return session;
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }

  Future<AuthUser?> restoreSession() async {
    final token = await _storage.getAccessToken();
    if (token == null || token.isEmpty) {
      return null;
    }
    try {
      final res = await _apiClient.dio.get<Map<String, dynamic>>('/auth/me');
      final data = (res.data?['data'] as Map<String, dynamic>?) ?? {};
      final userJson = (data['user'] as Map<String, dynamic>?) ?? {};
      return AuthUser.fromJson(userJson);
    } on DioException {
      await _storage.clearTokens();
      return null;
    }
  }

  Future<void> logout() async {
    final refreshToken = await _storage.getRefreshToken();
    try {
      await _apiClient.dio.post<dynamic>(
        '/auth/logout',
        data: refreshToken != null ? {'refreshToken': refreshToken} : {},
      );
    } catch (_) {
      // Always clear local tokens even if offline
    } finally {
      await _storage.clearTokens();
    }
  }

  Future<Map<String, dynamic>> checkHealth() async {
    try {
      final res = await _apiClient.dio.get<Map<String, dynamic>>('/health');
      return (res.data?['data'] as Map<String, dynamic>?) ?? {};
    } on DioException catch (err) {
      throw ApiException.fromDioError(err);
    }
  }
}
