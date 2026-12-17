import 'package:flutter/material.dart';
import '../core/storage/secure_storage_service.dart';
import '../models/auth_models.dart';
import '../services/admin_service.dart';
import '../services/attendance_service.dart';
import '../services/auth_service.dart';
import '../services/barcode_service.dart';
import '../services/member_service.dart';
import 'admin_panel_screen.dart';
import 'member_registration_screen.dart';
import 'scanner_screen.dart';
import 'today_attendance_screen.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({
    super.key,
    required this.user,
    required this.authService,
    required this.attendanceService,
    required this.barcodeService,
    required this.memberService,
    required this.adminService,
    required this.storage,
    required this.onLogout,
  });

  final AuthUser user;
  final AuthService authService;
  final AttendanceService attendanceService;
  final BarcodeService barcodeService;
  final MemberService memberService;
  final AdminService adminService;
  final SecureStorageService storage;
  final VoidCallback onLogout;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _selectedIndex = 0;
  String? _prefilledRollNo;

  Future<void> _handleLogout() async {
    await widget.authService.logout();
    widget.onLogout();
  }

  @override
  Widget build(BuildContext context) {
    final screens = <Widget>[
      ScannerScreen(
        attendanceService: widget.attendanceService,
        barcodeService: widget.barcodeService,
        storage: widget.storage,
        onUnregisteredBarcode: (rollNo) {
          setState(() {
            _prefilledRollNo = rollNo;
            _selectedIndex = 1; // Directly jump to Register tab
          });
        },
        onLogout: widget.user.isAdmin ? null : _handleLogout,
      ),
      MemberRegistrationScreen(
        memberService: widget.memberService,
        attendanceService: widget.attendanceService,
        prefilledRollNo: _prefilledRollNo,
        onPrefillConsumed: () => _prefilledRollNo = null,
      ),
      TodayAttendanceScreen(
        attendanceService: widget.attendanceService,
      ),
      if (widget.user.isAdmin)
        AdminPanelScreen(
          adminService: widget.adminService,
          authService: widget.authService,
          storage: widget.storage,
          onLogout: widget.onLogout,
        ),
    ];

    final destinations = <NavigationDestination>[
      const NavigationDestination(
        icon: Icon(Icons.qr_code_scanner_outlined),
        selectedIcon: Icon(Icons.qr_code_scanner_rounded),
        label: 'Scan',
      ),
      const NavigationDestination(
        icon: Icon(Icons.person_add_outlined),
        selectedIcon: Icon(Icons.person_add_rounded),
        label: 'Register',
      ),
      const NavigationDestination(
        icon: Icon(Icons.fact_check_outlined),
        selectedIcon: Icon(Icons.fact_check_rounded),
        label: 'Today',
      ),
      if (widget.user.isAdmin)
        const NavigationDestination(
          icon: Icon(Icons.admin_panel_settings_outlined),
          selectedIcon: Icon(Icons.admin_panel_settings_rounded),
          label: 'Admin',
        ),
    ];

    final safeIndex = _selectedIndex >= screens.length ? 0 : _selectedIndex;

    return Scaffold(
      body: screens[safeIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: safeIndex,
        onDestinationSelected: (idx) => setState(() => _selectedIndex = idx),
        destinations: destinations,
      ),
    );
  }
}
