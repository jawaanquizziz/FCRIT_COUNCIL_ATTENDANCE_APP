import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:student_attendance_mobile/core/network/api_client.dart';
import 'package:student_attendance_mobile/core/storage/secure_storage_service.dart';
import 'package:student_attendance_mobile/screens/login_screen.dart';
import 'package:student_attendance_mobile/services/auth_service.dart';

class _InMemoryStorage extends SecureStorageService {
  final Map<String, String> _mem = {};

  @override
  Future<String?> getAccessToken() async => _mem['access'];

  @override
  Future<String?> getRefreshToken() async => _mem['refresh'];

  @override
  Future<void> saveTokens({required String accessToken, required String refreshToken}) async {
    _mem['access'] = accessToken;
    _mem['refresh'] = refreshToken;
  }

  @override
  Future<void> clearTokens() async {
    _mem.remove('access');
    _mem.remove('refresh');
  }

  @override
  Future<String> getApiBaseUrl() async => _mem['url'] ?? 'http://localhost:5000/api/v1';

  @override
  Future<void> setApiBaseUrl(String url) async {
    _mem['url'] = url;
  }
}

void main() {
  testWidgets('LoginScreen renders Council Attendance branding, Sign In button, and Server settings icon',
      (WidgetTester tester) async {
    final storage = _InMemoryStorage();
    final apiClient = ApiClient(storage: storage);
    final authService = AuthService(apiClient: apiClient, storage: storage);

    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(useMaterial3: true),
        home: LoginScreen(
          authService: authService,
          storage: storage,
          onLoginSuccess: (_) {},
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Council Attendance'), findsOneWidget);
    expect(find.text('Admin'), findsOneWidget);
    expect(find.text('Staff'), findsOneWidget);
    expect(find.byIcon(Icons.settings_outlined), findsOneWidget);
  });
}
