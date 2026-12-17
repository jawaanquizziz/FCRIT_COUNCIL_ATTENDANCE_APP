class AppConfig {
  /// Default backend URL — override at build time using:
  /// `flutter run --dart-define=API_BASE_URL=http://<LAN_IP>:5000/api/v1`
  /// or configure dynamically inside the app's Server Settings screen.
  static const String defaultApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:5000/api/v1',
  );

  static const Duration connectTimeout = Duration(seconds: 12);
  static const Duration receiveTimeout = Duration(seconds: 15);
  static const int defaultScanCooldownSeconds = 3;
}
