import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../core/network/api_exception.dart';
import '../models/attendance_models.dart';
import '../services/attendance_service.dart';
import '../services/member_service.dart';

class MemberRegistrationScreen extends StatefulWidget {
  const MemberRegistrationScreen({
    super.key,
    required this.memberService,
    required this.attendanceService,
    this.prefilledRollNo,
    this.onPrefillConsumed,
  });

  final MemberService memberService;
  final AttendanceService attendanceService;
  final String? prefilledRollNo;
  final VoidCallback? onPrefillConsumed;

  @override
  State<MemberRegistrationScreen> createState() =>
      _MemberRegistrationScreenState();
}

class _MemberRegistrationScreenState extends State<MemberRegistrationScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _branchController = TextEditingController();
  final _semController = TextEditingController();
  final _yearOfStudyController = TextEditingController();
  final _rollNoController = TextEditingController();
  final _roleController = TextEditingController();

  bool _submitting = false;
  bool _autoCheckInAfterRegister = false;
  bool _loadingList = true;
  List<StudentSummary> _members = [];
  String _search = '';

  @override
  void initState() {
    super.initState();
    _applyPrefill();
    _loadMembers();
  }

  @override
  void didUpdateWidget(covariant MemberRegistrationScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.prefilledRollNo != null &&
        widget.prefilledRollNo != oldWidget.prefilledRollNo) {
      _applyPrefill();
    }
  }

  void _applyPrefill() {
    final roll = widget.prefilledRollNo;
    if (roll != null && roll.isNotEmpty) {
      _rollNoController.text = roll;
      _autoCheckInAfterRegister = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        widget.onPrefillConsumed?.call();
      });
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    _branchController.dispose();
    _semController.dispose();
    _yearOfStudyController.dispose();
    _rollNoController.dispose();
    _roleController.dispose();
    super.dispose();
  }

  Future<void> _loadMembers() async {
    setState(() => _loadingList = true);
    try {
      final list = await widget.memberService.listMembers(search: _search);
      if (mounted) {
        setState(() => _members = list);
      }
    } catch (_) {
      // Non-blocking
    } finally {
      if (mounted) setState(() => _loadingList = false);
    }
  }

  Future<void> _scanRollNoFromCard() async {
    final scanned = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => SizedBox(
        height: 360,
        child: Column(
          children: [
            AppBar(
              title: const Text('Scan ID Card Barcode'),
              automaticallyImplyLeading: false,
              actions: [
                IconButton(
                  onPressed: () => Navigator.pop(ctx),
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
            Expanded(
              child: MobileScanner(
                onDetect: (capture) {
                  if (capture.barcodes.isEmpty) return;
                  final raw = capture.barcodes.first.rawValue;
                  if (raw != null && raw.trim().isNotEmpty) {
                    Navigator.pop(ctx, raw.trim());
                  }
                },
              ),
            ),
          ],
        ),
      ),
    );

    if (scanned != null && scanned.isNotEmpty) {
      setState(() => _rollNoController.text = scanned);
    }
  }

  Future<void> _confirmAndDeleteMember(StudentSummary member) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete Member?'),
        content: Text(
          'Delete ${member.name} (Roll No: ${member.studentId})?\n\n'
          'This will permanently remove the member and all of their attendance records.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: Theme.of(ctx).colorScheme.error,
              foregroundColor: Theme.of(ctx).colorScheme.onError,
            ),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    try {
      await widget.memberService.deleteMember(member.id);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Deleted ${member.name} and all attendance records')),
        );
        _loadMembers();
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  Future<void> _submitMember() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);

    try {
      final created = await widget.memberService.registerMember(
        name: _nameController.text,
        branch: _branchController.text,
        sem: _semController.text,
        yearOfStudy: _yearOfStudyController.text,
        rollNo: _rollNoController.text,
        role: _roleController.text,
      );

      String feedbackMsg =
          'Added ${created.name} (Roll No: ${created.studentId}).';

      if (_autoCheckInAfterRegister) {
        try {
          final scanRes = await widget.attendanceService.scanBarcode(
            rawBarcode: created.barcodeValue,
            barcodeFormat: 'auto_checkin_on_register',
          );
          feedbackMsg =
              'Added ${created.name} & Marked IN at ${scanRes.attendance.checkInClock} IST!';
        } on ApiException catch (scanErr) {
          feedbackMsg =
              'Added ${created.name}, but auto check-in failed: ${scanErr.message}';
        } finally {
          _autoCheckInAfterRegister = false;
        }
      }

      if (mounted) {
        _nameController.clear();
        _branchController.clear();
        _semController.clear();
        _yearOfStudyController.clear();
        _rollNoController.clear();
        _roleController.clear();
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(feedbackMsg)),
        );
        _loadMembers();
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.message)),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: const Text('New Member Registration'),
        actions: [
          IconButton(
            onPressed: _loadMembers,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Register Member',
                      style: Theme.of(context)
                          .textTheme
                          .titleMedium
                          ?.copyWith(fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: _nameController,
                      decoration: const InputDecoration(
                        labelText: 'Full Name *',
                        prefixIcon: Icon(Icons.person_outline),
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 2) ? 'Enter full name' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _branchController,
                      decoration: const InputDecoration(
                        labelText: 'Branch *',
                        prefixIcon: Icon(Icons.account_tree_outlined),
                      ),
                      validator: (v) =>
                          (v == null || v.trim().isEmpty) ? 'Enter branch' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _semController,
                      decoration: const InputDecoration(
                        labelText: 'Sem *',
                        prefixIcon: Icon(Icons.menu_book_outlined),
                      ),
                      validator: (v) =>
                          (v == null || v.trim().isEmpty) ? 'Enter Sem' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _yearOfStudyController,
                      decoration: const InputDecoration(
                        labelText: 'Year of Study *',
                        prefixIcon: Icon(Icons.calendar_month_outlined),
                      ),
                      validator: (v) =>
                          (v == null || v.trim().isEmpty) ? 'Enter Year of Study' : null,
                    ),
                    const SizedBox(height: 12),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: TextFormField(
                            controller: _rollNoController,
                            decoration: const InputDecoration(
                              labelText: 'Roll No *',
                              prefixIcon: Icon(Icons.badge_outlined),
                            ),
                            validator: (v) =>
                                (v == null || v.trim().isEmpty) ? 'Enter Roll No' : null,
                          ),
                        ),
                        const SizedBox(width: 8),
                        SizedBox(
                          height: 54,
                          child: FilledButton.tonalIcon(
                            onPressed: _scanRollNoFromCard,
                            icon: const Icon(Icons.qr_code_scanner_rounded),
                            label: const Text('Scan'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _roleController,
                      decoration: const InputDecoration(
                        labelText: 'Role *',
                        prefixIcon: Icon(Icons.work_outline),
                      ),
                      validator: (v) =>
                          (v == null || v.trim().isEmpty) ? 'Enter role' : null,
                    ),
                    const SizedBox(height: 18),
                    FilledButton.icon(
                      onPressed: _submitting ? null : _submitMember,
                      icon: _submitting
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.person_add_alt_1_rounded),
                      label: Text(_submitting ? 'Adding Member...' : 'Add Member'),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 20),
          Text(
            'Registered Members (${_members.length})',
            style: Theme.of(context)
                .textTheme
                .titleMedium
                ?.copyWith(fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 8),
          TextField(
            decoration: const InputDecoration(
              hintText: 'Search by name or Roll No...',
              prefixIcon: Icon(Icons.search),
              isDense: true,
            ),
            onChanged: (v) {
              _search = v;
              _loadMembers();
            },
          ),
          const SizedBox(height: 10),
          if (_loadingList)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (_members.isEmpty)
            Padding(
              padding: const EdgeInsets.all(24),
              child: Center(
                child: Text(
                  'No members registered yet.',
                  style: TextStyle(color: colorScheme.onSurfaceVariant),
                ),
              ),
            )
          else
            ..._members.map(
              (m) => Card(
                margin: const EdgeInsets.only(bottom: 8),
                child: ListTile(
                  leading: CircleAvatar(
                    child: Text(m.name.isNotEmpty ? m.name[0].toUpperCase() : '?'),
                  ),
                  title: Text(
                    m.name,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  subtitle: Text(
                    'Roll No: ${m.studentId}${m.subtitleInfo.isNotEmpty ? " • ${m.subtitleInfo}" : ""}',
                  ),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Chip(
                        label: Text(m.barcodeValue),
                        visualDensity: VisualDensity.compact,
                      ),
                      IconButton(
                        tooltip: 'Delete member & records',
                        onPressed: () => _confirmAndDeleteMember(m),
                        icon: Icon(
                          Icons.delete_outline_rounded,
                          color: colorScheme.error,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
