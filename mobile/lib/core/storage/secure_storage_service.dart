import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../config/app_config.dart';

class SecureStorageService {
  SecureStorageService({FlutterSecureStorage? storage})
      : _storage = storage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(resetOnError: true),
              iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock),
            );

  final FlutterSecureStorage _storage;

  static const _keyAccessToken = 'sams_access_token';
  static const _keyRefreshToken = 'sams_refresh_token';
  static const _keyApiBaseUrl = 'sams_api_base_url';
  static const _keyCooldownSeconds = 'sams_cooldown_seconds';

  Future<String?> getAccessToken() => _storage.read(key: _keyAccessToken);

  Future<String?> getRefreshToken() => _storage.read(key: _keyRefreshToken);

  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    await Future.wait([
      _storage.write(key: _keyAccessToken, value: accessToken),
      _storage.write(key: _keyRefreshToken, value: refreshToken),
    ]);
  }

  Future<void> clearTokens() async {
    await Future.wait([
      _storage.delete(key: _keyAccessToken),
      _storage.delete(key: _keyRefreshToken),
    ]);
  }

  Future<String> getApiBaseUrl() async {
    final stored = await _storage.read(key: _keyApiBaseUrl);
    if (stored != null && stored.trim().isNotEmpty) {
      return stored.trim().replaceAll(RegExp(r'/+$'), '');
    }
    return AppConfig.defaultApiBaseUrl;
  }

  Future<void> setApiBaseUrl(String url) async {
    final normalized = url.trim().replaceAll(RegExp(r'/+$'), '');
    await _storage.write(key: _keyApiBaseUrl, value: normalized);
  }

  Future<int> getScanCooldownSeconds() async {
    final raw = await _storage.read(key: _keyCooldownSeconds);
    final parsed = int.tryParse(raw ?? '');
    if (parsed != null && parsed >= 1 && parsed <= 15) {
      return parsed;
    }
    return AppConfig.defaultScanCooldownSeconds;
  }

  Future<void> setScanCooldownSeconds(int seconds) async {
    await _storage.write(key: _keyCooldownSeconds, value: seconds.toString());
  }
}
