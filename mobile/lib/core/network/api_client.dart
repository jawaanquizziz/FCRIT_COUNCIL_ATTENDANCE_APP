import 'dart:async';
import 'package:dio/dio.dart';
import '../config/app_config.dart';
import '../storage/secure_storage_service.dart';

typedef SessionExpiredCallback = void Function();

class ApiClient {
  ApiClient({
    required SecureStorageService storage,
    this.onSessionExpired,
  }) : _storage = storage {
    _dio = Dio(
      BaseOptions(
        baseUrl: AppConfig.defaultApiBaseUrl,
        connectTimeout: AppConfig.connectTimeout,
        receiveTimeout: AppConfig.receiveTimeout,
        headers: {'Content-Type': 'application/json'},
      ),
    );

    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: _onRequest,
        onError: _onError,
      ),
    );
  }

  final SecureStorageService _storage;
  final SessionExpiredCallback? onSessionExpired;
  late final Dio _dio;

  bool _isRefreshing = false;
  final List<Completer<String?>> _refreshWaiters = [];

  Dio get dio => _dio;

  Future<void> syncBaseUrl() async {
    final url = await _storage.getApiBaseUrl();
    _dio.options.baseUrl = url;
  }

  Future<void> _onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final baseUrl = await _storage.getApiBaseUrl();
    options.baseUrl = baseUrl;

    final token = await _storage.getAccessToken();
    if (token != null &&
        token.isNotEmpty &&
        !options.path.contains('/auth/login') &&
        !options.path.contains('/auth/refresh')) {
      options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  Future<void> _onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final requestOptions = err.requestOptions;
    final statusCode = err.response?.statusCode;

    final isAuthEndpoint = requestOptions.path.contains('/auth/login') ||
        requestOptions.path.contains('/auth/refresh');
    final alreadyRetried = requestOptions.extra['_retried'] == true;

    if (statusCode == 401 && !isAuthEndpoint && !alreadyRetried) {
      final newAccessToken = await _refreshTokens();
      if (newAccessToken != null) {
        requestOptions.extra['_retried'] = true;
        requestOptions.headers['Authorization'] = 'Bearer $newAccessToken';
        try {
          final response = await _dio.fetch<dynamic>(requestOptions);
          handler.resolve(response);
          return;
        } on DioException catch (retryErr) {
          handler.next(retryErr);
          return;
        }
      } else {
        await _storage.clearTokens();
        onSessionExpired?.call();
      }
    }

    handler.next(err);
  }

  Future<String?> _refreshTokens() async {
    if (_isRefreshing) {
      final completer = Completer<String?>();
      _refreshWaiters.add(completer);
      return completer.future;
    }

    _isRefreshing = true;
    try {
      final refreshToken = await _storage.getRefreshToken();
      if (refreshToken == null || refreshToken.isEmpty) {
        _completeWaiters(null);
        return null;
      }

      final baseUrl = await _storage.getApiBaseUrl();
      final refreshDio = Dio(
        BaseOptions(
          baseUrl: baseUrl,
          connectTimeout: AppConfig.connectTimeout,
          receiveTimeout: AppConfig.receiveTimeout,
          headers: {'Content-Type': 'application/json'},
        ),
      );

      final res = await refreshDio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
      );

      final data = res.data?['data'] as Map<String, dynamic>?;
      final newAccess = data?['accessToken'] as String?;
      final newRefresh = data?['refreshToken'] as String?;

      if (newAccess != null && newRefresh != null) {
        await _storage.saveTokens(
          accessToken: newAccess,
          refreshToken: newRefresh,
        );
        _completeWaiters(newAccess);
        return newAccess;
      }

      _completeWaiters(null);
      return null;
    } catch (_) {
      _completeWaiters(null);
      return null;
    } finally {
      _isRefreshing = false;
    }
  }

  void _completeWaiters(String? token) {
    for (final waiter in _refreshWaiters) {
      if (!waiter.isCompleted) {
        waiter.complete(token);
      }
    }
    _refreshWaiters.clear();
  }
}
