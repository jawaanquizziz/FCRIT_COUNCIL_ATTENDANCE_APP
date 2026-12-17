import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../core/network/api_exception.dart';
import '../core/storage/secure_storage_service.dart';
import '../models/attendance_models.dart';
import '../services/attendance_service.dart';
import '../services/barcode_service.dart';

class ScannerScreen extends StatefulWidget {
  const ScannerScreen({
    super.key,
    required this.attendanceService,
    required this.barcodeService,
    required this.storage,
    this.onUnregisteredBarcode,
    this.onLogout,
  });

  final AttendanceService attendanceService;
  final BarcodeService barcodeService;
  final SecureStorageService storage;
  final ValueChanged<String>? onUnregisteredBarcode;
  final VoidCallback? onLogout;

  @override
  State<ScannerScreen> createState() => _ScannerScreenState();
}

class _ScannerScreenState extends State<ScannerScreen> with WidgetsBindingObserver {
  late final MobileScannerController _scannerController;

  bool _isProcessing = false;
  bool _isPaused = false;
  String? _lastScannedRaw;
  DateTime? _lastScannedAt;
  int _cooldownSeconds = 3;

  ScanResultModel? _lastSuccess;
  ApiException? _lastError;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _scannerController = MobileScannerController(
      detectionSpeed: DetectionSpeed.normal,
      detectionTimeoutMs: 500,
      formats: const <BarcodeFormat>[],
    );
    _loadCooldown();
  }

  Future<void> _loadCooldown() async {
    final seconds = await widget.storage.getScanCooldownSeconds();
    if (mounted) {
      setState(() => _cooldownSeconds = seconds);
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (!_scannerController.value.hasCameraPermission) return;
    if (state == AppLifecycleState.paused || state == AppLifecycleState.inactive) {
      _scannerController.stop();
    } else if (state == AppLifecycleState.resumed && !_isPaused) {
      _scannerController.start();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _scannerController.dispose();
    super.dispose();
  }

  Future<void> _onBarcodeDetected(BarcodeCapture capture) async {
    if (_isProcessing || _isPaused || capture.barcodes.isEmpty) return;

    final barcode = capture.barcodes.first;
    final rawValue = barcode.rawValue;
    if (rawValue == null || rawValue.isEmpty) return;

    final now = DateTime.now();
    if (_lastScannedRaw == rawValue &&
        _lastScannedAt != null &&
        now.difference(_lastScannedAt!).inSeconds < _cooldownSeconds) {
      return;
    }

    await _submitScan(
      rawBarcode: rawValue,
      barcodeFormat: barcode.format.name,
    );
  }

  Future<void> _submitScan({
    required String rawBarcode,
    required String barcodeFormat,
  }) async {
    setState(() {
      _isProcessing = true;
      _lastScannedRaw = rawBarcode;
      _lastScannedAt = DateTime.now();
    });

    try {
      final result = await widget.attendanceService.scanBarcode(
        rawBarcode: rawBarcode,
        barcodeFormat: barcodeFormat,
      );
      if (mounted) {
        setState(() {
          _lastSuccess = result;
          _lastError = null;
        });
      }
    } on ApiException catch (err) {
      if (mounted) {
        if (err.isBarcodeNotFound && widget.onUnregisteredBarcode != null) {
          setState(() {
            _lastSuccess = null;
            _lastError = null;
          });
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('Roll No "$rawBarcode" not registered — complete details below'),
            ),
          );
          widget.onUnregisteredBarcode!(rawBarcode);
          return;
        }
        setState(() {
          _lastSuccess = null;
          _lastError = err;
        });
      }
    } finally {
      if (mounted) {
        setState(() => _isProcessing = false);
      }
    }
  }

  Future<void> _showManualEntryDialog() async {
    final controller = TextEditingController();
    final value = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Enter Roll No'),
        content: TextField(
          controller: controller,
          autofocus: true,
          decoration: const InputDecoration(
            labelText: 'Roll No / ID Card Number',
            hintText: 'e.g. 1023145',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, controller.text),
            child: const Text('Mark Attendance'),
          ),
        ],
      ),
    );
    controller.dispose();

    if (value != null && value.trim().isNotEmpty) {
      await _submitScan(rawBarcode: value.trim(), barcodeFormat: 'manual_entry');
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Scan ID Card'),
        actions: [
          ValueListenableBuilder<MobileScannerState>(
            valueListenable: _scannerController,
            builder: (context, state, _) {
              final torchOn = state.torchState == TorchState.on;
              return IconButton(
                tooltip: 'Flashlight',
                onPressed: () => _scannerController.toggleTorch(),
                icon: Icon(torchOn ? Icons.flash_on_rounded : Icons.flash_off_rounded),
              );
            },
          ),
          IconButton(
            tooltip: 'Flip Camera',
            onPressed: () => _scannerController.switchCamera(),
            icon: const Icon(Icons.cameraswitch_outlined),
          ),
          IconButton(
            tooltip: 'Enter Roll No Manually',
            onPressed: _showManualEntryDialog,
            icon: const Icon(Icons.keyboard_alt_outlined),
          ),
          if (widget.onLogout != null)
            IconButton(
              tooltip: 'Sign Out',
              onPressed: widget.onLogout,
              icon: const Icon(Icons.logout_rounded),
            ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            flex: 5,
            child: Stack(
              fit: StackFit.expand,
              children: [
                MobileScanner(
                  controller: _scannerController,
                  onDetect: _onBarcodeDetected,
                ),
                // Clean viewfinder box
                Center(
                  child: Container(
                    width: 280,
                    height: 165,
                    decoration: BoxDecoration(
                      border: Border.all(
                        color: _isProcessing
                            ? Colors.amberAccent
                            : (_isPaused ? Colors.white54 : Colors.white),
                        width: 2.5,
                      ),
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.2),
                          blurRadius: 12,
                        ),
                      ],
                    ),
                  ),
                ),
                Positioned(
                  bottom: 14,
                  left: 16,
                  right: 16,
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.7),
                          borderRadius: BorderRadius.circular(24),
                        ),
                        child: Text(
                          _isProcessing
                              ? 'Recording attendance...'
                              : _isPaused
                                  ? 'Camera paused'
                                  : 'Align ID card barcode inside frame',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12.5,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                      FilledButton.tonalIcon(
                        style: FilledButton.styleFrom(
                          minimumSize: const Size(0, 40),
                        ),
                        onPressed: () async {
                          if (_isPaused) {
                            await _scannerController.start();
                          } else {
                            await _scannerController.stop();
                          }
                          setState(() => _isPaused = !_isPaused);
                        },
                        icon: Icon(_isPaused ? Icons.play_arrow_rounded : Icons.pause_rounded),
                        label: Text(_isPaused ? 'Resume' : 'Pause'),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            flex: 4,
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: colorScheme.surface,
                borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
              ),
              child: _buildStatusPanel(colorScheme),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatusPanel(ColorScheme colorScheme) {
    if (_isProcessing) {
      return const Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircularProgressIndicator(),
            SizedBox(height: 12),
            Text('Marking attendance...', style: TextStyle(fontWeight: FontWeight.w500)),
          ],
        ),
      );
    }

    if (_lastSuccess != null) {
      final res = _lastSuccess!;
      final isCheckIn = res.isCheckIn;
      final accentColor = isCheckIn ? const Color(0xFF15803D) : const Color(0xFF4338CA);
      final bgColor = isCheckIn ? const Color(0xFFECFDF5) : const Color(0xFFEEF2FF);

      return SingleChildScrollView(
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: bgColor,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: accentColor.withValues(alpha: 0.3)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    radius: 18,
                    backgroundColor: accentColor,
                    foregroundColor: Colors.white,
                    child: Icon(
                      isCheckIn ? Icons.login_rounded : Icons.logout_rounded,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          isCheckIn ? 'Marked Present (IN)' : 'Checked Out (OUT)',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: accentColor,
                          ),
                        ),
                        Text(
                          res.student.name,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            color: Colors.black87,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                'Roll No: ${res.student.studentId}${res.student.subtitleInfo.isNotEmpty ? "  •  ${res.student.subtitleInfo}" : ""}',
                style: const TextStyle(fontSize: 13.5, color: Colors.black87),
              ),
              const Divider(height: 20),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'In Time: ${res.attendance.checkInClock} IST',
                    style: const TextStyle(fontWeight: FontWeight.w600, color: Colors.black87),
                  ),
                  Text(
                    'Out: ${res.attendance.checkOutClock ?? "--:--"}',
                    style: const TextStyle(fontWeight: FontWeight.w600, color: Colors.black87),
                  ),
                ],
              ),
              if (res.attendance.durationMinutes != null) ...[
                const SizedBox(height: 6),
                Text(
                  'Total Time: ${res.attendance.durationMinutes} minutes',
                  style: TextStyle(fontWeight: FontWeight.w700, color: accentColor),
                ),
              ],
            ],
          ),
        ),
      );
    }

    if (_lastError != null) {
      final err = _lastError!;
      final isRejected = err.isAlreadyCheckedOut;
      final isNotFound = err.isBarcodeNotFound;
      final accent = isRejected ? const Color(0xFFB45309) : colorScheme.error;
      final bg = isRejected ? const Color(0xFFFFFBEB) : colorScheme.errorContainer;

      return SingleChildScrollView(
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: accent.withValues(alpha: 0.35)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    isRejected
                        ? Icons.info_outline_rounded
                        : isNotFound
                            ? Icons.person_search_rounded
                            : Icons.error_outline_rounded,
                    color: accent,
                    size: 26,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      isRejected
                          ? 'Already Checked Out Today'
                          : isNotFound
                              ? 'Member Not Registered'
                              : 'Scan Could Not Be Recorded',
                      style: TextStyle(
                        fontSize: 15.5,
                        fontWeight: FontWeight.bold,
                        color: accent,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                isNotFound
                    ? 'No member found with Roll No "$_lastScannedRaw". Please register them first.'
                    : err.message,
                style: TextStyle(
                  fontSize: 13.5,
                  color: isRejected ? Colors.black87 : colorScheme.onErrorContainer,
                ),
              ),
              if (isNotFound && widget.onUnregisteredBarcode != null) ...[
                const SizedBox(height: 12),
                FilledButton.tonalIcon(
                  onPressed: () =>
                      widget.onUnregisteredBarcode!(_lastScannedRaw ?? ''),
                  icon: const Icon(Icons.person_add_alt_1_rounded, size: 18),
                  label: const Text('Go to Register Member'),
                ),
              ],
            ],
          ),
        ),
      );
    }

    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: colorScheme.primaryContainer.withValues(alpha: 0.5),
              shape: BoxShape.circle,
            ),
            child: Icon(Icons.badge_outlined, size: 34, color: colorScheme.primary),
          ),
          const SizedBox(height: 12),
          Text(
            'Ready to Scan ID Cards',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(
            '1st scan marks IN  •  2nd scan marks OUT',
            style: TextStyle(fontSize: 13, color: colorScheme.onSurfaceVariant),
          ),
        ],
      ),
    );
  }
}
