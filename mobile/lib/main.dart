import 'package:flutter/material.dart';
import 'core/network/api_client.dart';
import 'core/storage/secure_storage_service.dart';
import 'models/auth_models.dart';
import 'screens/home_shell.dart';
import 'screens/login_screen.dart';
import 'services/admin_service.dart';
import 'services/attendance_service.dart';
import 'services/auth_service.dart';
import 'services/barcode_service.dart';
import 'services/member_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const AttendanceApp());
}

class AttendanceApp extends StatefulWidget {
  const AttendanceApp({super.key});

  @override
  State<AttendanceApp> createState() => _AttendanceAppState();
}

class _AttendanceAppState extends State<AttendanceApp> {
  late final SecureStorageService _storage;
  late final ApiClient _apiClient;
  late final AuthService _authService;
  late final AttendanceService _attendanceService;
  late final BarcodeService _barcodeService;
  late final MemberService _memberService;
  late final AdminService _adminService;

  AuthUser? _currentUser;
  bool _bootstrapping = true;

  @override
  void initState() {
    super.initState();
    _storage = SecureStorageService();
    _apiClient = ApiClient(
      storage: _storage,
      onSessionExpired: () {
        if (mounted) {
          setState(() => _currentUser = null);
        }
      },
    );
    _authService = AuthService(apiClient: _apiClient, storage: _storage);
    _attendanceService = AttendanceService(apiClient: _apiClient);
    _barcodeService = BarcodeService(apiClient: _apiClient);
    _memberService = MemberService(apiClient: _apiClient);
    _adminService = AdminService(apiClient: _apiClient);

    _bootstrap();
  }

  Future<void> _bootstrap() async {
    await _apiClient.syncBaseUrl();
    final user = await _authService.restoreSession();
    if (mounted) {
      setState(() {
        _currentUser = user;
        _bootstrapping = false;
      });
    }
  }

  ThemeData _buildTheme(Brightness brightness) {
    final scheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF4338CA),
      brightness: brightness,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor:
          brightness == Brightness.light ? const Color(0xFFF8FAFC) : scheme.surface,
      appBarTheme: AppBarTheme(
        centerTitle: false,
        elevation: 0,
        scrolledUnderElevation: 1,
        backgroundColor:
            brightness == Brightness.light ? Colors.white : scheme.surface,
        titleTextStyle: TextStyle(
          fontSize: 19,
          fontWeight: FontWeight.w700,
          color: scheme.onSurface,
        ),
      ),
      cardTheme: CardThemeData(
        elevation: 0,
        color: brightness == Brightness.light ? Colors.white : scheme.surfaceContainer,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.55)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: brightness == Brightness.light
            ? const Color(0xFFF1F5F9)
            : scheme.surfaceContainerHighest.withValues(alpha: 0.5),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide.none,
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.5)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: scheme.primary, width: 1.6),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, 48),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(0, 46),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Council Attendance',
      debugShowCheckedModeBanner: false,
      theme: _buildTheme(Brightness.light),
      darkTheme: _buildTheme(Brightness.dark),
      themeMode: ThemeMode.system,
      home: _bootstrapping
          ? const Scaffold(
              body: Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    CircularProgressIndicator(),
                    SizedBox(height: 14),
                    Text('Starting Council Attendance...'),
                  ],
                ),
              ),
            )
          : _currentUser == null
              ? LoginScreen(
                  authService: _authService,
                  storage: _storage,
                  onLoginSuccess: (user) => setState(() => _currentUser = user),
                )
              : HomeShell(
                  user: _currentUser!,
                  authService: _authService,
                  attendanceService: _attendanceService,
                  barcodeService: _barcodeService,
                  memberService: _memberService,
                  adminService: _adminService,
                  storage: _storage,
                  onLogout: () => setState(() => _currentUser = null),
                ),
    );
  }
}
