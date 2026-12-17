import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../core/network/api_exception.dart';
import '../core/storage/secure_storage_service.dart';
import '../models/auth_models.dart';
import '../services/admin_service.dart';
import '../services/auth_service.dart';

class AdminPanelScreen extends StatefulWidget {
  const AdminPanelScreen({
    super.key,
    required this.adminService,
    required this.authService,
    required this.storage,
    required this.onLogout,
  });

  final AdminService adminService;
  final AuthService authService;
  final SecureStorageService storage;
  final VoidCallback onLogout;

  @override
  State<AdminPanelScreen> createState() => _AdminPanelScreenState();
}

class _AdminPanelScreenState extends State<AdminPanelScreen> {
  List<AuthUser> _users = [];
  DateWiseReportModel? _report;

  bool _loadingUsers = true;
  bool _loadingReport = true;
  bool _downloadingExcel = false;
  bool _sharingExcel = false;
  String? _lastExcelPath;
  DateTime _selectedDate = DateTime.now();

  @override
  void initState() {
    super.initState();
    _loadReport();
    _loadUsers();
  }

  String _formatYmd(DateTime dt) {
    final y = dt.year.toString().padLeft(4, '0');
    final m = dt.month.toString().padLeft(2, '0');
    final d = dt.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  Future<void> _loadReport() async {
    setState(() => _loadingReport = true);
    try {
      final rep = await widget.adminService.getDateWiseReport(
        date: _formatYmd(_selectedDate),
      );
      if (mounted) setState(() => _report = rep);
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _loadingReport = false);
    }
  }

  Future<void> _loadUsers() async {
    setState(() => _loadingUsers = true);
    try {
      final list = await widget.adminService.listUsers();
      if (mounted) setState(() => _users = list);
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _loadingUsers = false);
    }
  }

  void _shiftDate(int deltaDays) {
    setState(() {
      _selectedDate = _selectedDate.add(Duration(days: deltaDays));
    });
    _loadReport();
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime(2024),
      lastDate: DateTime(2030),
    );
    if (picked != null) {
      setState(() => _selectedDate = picked);
      _loadReport();
    }
  }

  Future<void> _downloadExcel() async {
    setState(() => _downloadingExcel = true);
    try {
      final path = await widget.adminService.downloadAttendanceExcel(
        date: _formatYmd(_selectedDate),
      );
      if (mounted) {
        setState(() => _lastExcelPath = path);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Excel saved: $path')),
        );
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _downloadingExcel = false);
    }
  }

  Future<void> _shareExcel({required bool whatsappDirect}) async {
    setState(() => _sharingExcel = true);
    try {
      await widget.adminService.shareExcel(
        date: _formatYmd(_selectedDate),
        whatsappDirect: whatsappDirect,
      );
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Share failed: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _sharingExcel = false);
    }
  }

  Future<void> _showCreateStaffDialog() async {
    final nameCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final passCtrl = TextEditingController();
    String role = 'staff';
    bool enableTotp = true;

    final created = await showDialog<CreateStaffResult>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Create Staff / Admin'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(labelText: 'Full Name'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: emailCtrl,
                  keyboardType: TextInputType.text,
                  decoration: const InputDecoration(labelText: 'Username (e.g., staff4)'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: role,
                  decoration: const InputDecoration(labelText: 'Role'),
                  items: const [
                    DropdownMenuItem(value: 'staff', child: Text('Staff (Google Authenticator)')),
                    DropdownMenuItem(value: 'admin', child: Text('Admin (Password)')),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      setDialogState(() {
                        role = v;
                        enableTotp = v == 'staff';
                      });
                    }
                  },
                ),
                if (role == 'admin' || !enableTotp) ...[
                  const SizedBox(height: 10),
                  TextField(
                    controller: passCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'Password (min 4 chars)'),
                  ),
                ],
                const SizedBox(height: 10),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Google Authenticator (2FA)'),
                  subtitle: const Text('Generate TOTP setup key'),
                  value: enableTotp,
                  onChanged: (v) => setDialogState(() => enableTotp = v),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () async {
                try {
                  final res = await widget.adminService.createUser(
                    name: nameCtrl.text,
                    email: emailCtrl.text,
                    password: passCtrl.text,
                    role: role,
                    enableTotp: enableTotp,
                  );
                  if (ctx.mounted) Navigator.pop(ctx, res);
                } on ApiException catch (e) {
                  if (ctx.mounted) {
                    ScaffoldMessenger.of(ctx).showSnackBar(
                      SnackBar(content: Text(e.message)),
                    );
                  }
                }
              },
              child: const Text('Create'),
            ),
          ],
        ),
      ),
    );

    nameCtrl.dispose();
    emailCtrl.dispose();
    passCtrl.dispose();

    if (created != null) {
      _loadUsers();
      if (created.totpSetup != null && mounted) {
        await _showTotpSetupDialog(created.user.email, created.totpSetup!);
      }
    }
  }

  Future<void> _showTotpSetupDialog(String email, TotpSetupInfo setup) async {
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Google Authenticator Setup'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Account: $email'),
            const SizedBox(height: 10),
            const Text(
              'Open Google Authenticator → Tap "+" → "Enter a setup key" and paste this key (Time-based):',
              style: TextStyle(fontSize: 13),
            ),
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Theme.of(ctx).colorScheme.surfaceContainerHighest,
                borderRadius: BorderRadius.circular(10),
              ),
              child: SelectableText(
                setup.secret,
                style: const TextStyle(
                  fontFamily: 'monospace',
                  fontSize: 15,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.2,
                ),
              ),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: () {
                Clipboard.setData(ClipboardData(text: setup.secret));
                ScaffoldMessenger.of(ctx).showSnackBar(
                  const SnackBar(content: Text('Setup key copied!')),
                );
              },
              icon: const Icon(Icons.copy_rounded, size: 18),
              label: const Text('Copy Setup Key'),
            ),
          ],
        ),
        actions: [
          FilledButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Done'),
          ),
        ],
      ),
    );
  }

  Future<void> _showServerSettingsDialog() async {
    final current = await widget.storage.getApiBaseUrl();
    final ctrl = TextEditingController(text: current);
    if (!mounted) return;
    final updated = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Server Settings'),
        content: TextField(
          controller: ctrl,
          keyboardType: TextInputType.url,
          decoration: const InputDecoration(labelText: 'Backend Server URL'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    ctrl.dispose();
    if (updated != null && updated.isNotEmpty) {
      await widget.storage.setApiBaseUrl(updated);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Server URL updated')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final dateLabel = _formatYmd(_selectedDate);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Admin Console'),
        actions: [
          IconButton(
            tooltip: 'Server Settings',
            onPressed: _showServerSettingsDialog,
            icon: const Icon(Icons.settings_outlined),
          ),
          IconButton(
            tooltip: 'Refresh',
            onPressed: () {
              _loadReport();
              _loadUsers();
            },
            icon: const Icon(Icons.refresh_rounded),
          ),
          IconButton(
            tooltip: 'Sign Out',
            onPressed: () async {
              await widget.authService.logout();
              widget.onLogout();
            },
            icon: const Icon(Icons.logout_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await Future.wait([_loadReport(), _loadUsers()]);
        },
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Date-Wise Excel Data & WhatsApp Share Card
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.table_chart_rounded, color: colorScheme.primary),
                        const SizedBox(width: 8),
                        const Expanded(
                          child: Text(
                            'Date-Wise Attendance Sheet',
                            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),

                    // Date selector bar
                    Container(
                      decoration: BoxDecoration(
                        color: colorScheme.surfaceContainerHighest.withValues(alpha: 0.45),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        children: [
                          IconButton(
                            tooltip: 'Previous Day',
                            onPressed: () => _shiftDate(-1),
                            icon: const Icon(Icons.chevron_left_rounded),
                          ),
                          Expanded(
                            child: InkWell(
                              onTap: _pickDate,
                              child: Padding(
                                padding: const EdgeInsets.symmetric(vertical: 10),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    const Icon(Icons.calendar_today, size: 16),
                                    const SizedBox(width: 8),
                                    Text(
                                      dateLabel,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 15,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                          IconButton(
                            tooltip: 'Next Day',
                            onPressed: () => _shiftDate(1),
                            icon: const Icon(Icons.chevron_right_rounded),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),

                    // Summary pills
                    if (_report != null) ...[
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        children: [
                          _SummaryPill('Total', _report!.totalMembers, Colors.blueGrey.shade700),
                          _SummaryPill('IN', _report!.checkedInOnly, Colors.green.shade700),
                          _SummaryPill('OUT', _report!.checkedOut, Colors.indigo),
                          _SummaryPill('Absent', _report!.absent, Colors.orange.shade800),
                        ],
                      ),
                      const SizedBox(height: 12),
                    ],

                    // Export & WhatsApp Share Buttons
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton.icon(
                            style: FilledButton.styleFrom(
                              backgroundColor: const Color(0xFF16A34A),
                              foregroundColor: Colors.white,
                            ),
                            onPressed: _sharingExcel
                                ? null
                                : () => _shareExcel(whatsappDirect: true),
                            icon: _sharingExcel
                                ? const SizedBox(
                                    width: 16,
                                    height: 16,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Icon(Icons.share_rounded, size: 18),
                            label: const Text('WhatsApp'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: FilledButton.tonalIcon(
                            onPressed: _downloadingExcel ? null : _downloadExcel,
                            icon: _downloadingExcel
                                ? const SizedBox(
                                    width: 16,
                                    height: 16,
                                    child: CircularProgressIndicator(strokeWidth: 2),
                                  )
                                : const Icon(Icons.download_rounded, size: 18),
                            label: const Text('Excel'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        IconButton.outlined(
                          tooltip: 'More Share Options',
                          onPressed: _sharingExcel
                              ? null
                              : () => _shareExcel(whatsappDirect: false),
                          icon: const Icon(Icons.ios_share_rounded),
                        ),
                      ],
                    ),
                    if (_lastExcelPath != null) ...[
                      const SizedBox(height: 8),
                      SelectableText(
                        'Saved: $_lastExcelPath',
                        style: const TextStyle(fontSize: 11.5, fontFamily: 'monospace'),
                      ),
                    ],
                    const SizedBox(height: 14),

                    // Date-wise Excel Data Table
                    if (_loadingReport)
                      const Padding(
                        padding: EdgeInsets.all(24),
                        child: Center(child: CircularProgressIndicator()),
                      )
                    else if (_report == null || _report!.rows.isEmpty)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 20),
                        child: Center(
                          child: Text('No registered members found for this date.'),
                        ),
                      )
                    else
                      SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: DataTable(
                          columnSpacing: 16,
                          headingRowHeight: 40,
                          dataRowMinHeight: 42,
                          dataRowMaxHeight: 52,
                          headingRowColor: WidgetStateProperty.all(
                            colorScheme.primaryContainer.withValues(alpha: 0.45),
                          ),
                          columns: const [
                            DataColumn(label: Text('Roll No', style: TextStyle(fontWeight: FontWeight.bold))),
                            DataColumn(label: Text('Name', style: TextStyle(fontWeight: FontWeight.bold))),
                            DataColumn(label: Text('Status', style: TextStyle(fontWeight: FontWeight.bold))),
                            DataColumn(label: Text('In (IST)', style: TextStyle(fontWeight: FontWeight.bold))),
                            DataColumn(label: Text('Out (IST)', style: TextStyle(fontWeight: FontWeight.bold))),
                            DataColumn(label: Text('Branch', style: TextStyle(fontWeight: FontWeight.bold))),
                            DataColumn(label: Text('Sem', style: TextStyle(fontWeight: FontWeight.bold))),
                            DataColumn(label: Text('Year of Study', style: TextStyle(fontWeight: FontWeight.bold))),
                            DataColumn(label: Text('Role', style: TextStyle(fontWeight: FontWeight.bold))),
                          ],
                          rows: _report!.rows.map((row) {
                            final statusColor = row.status == 'IN'
                                ? Colors.green.shade700
                                : row.status == 'OUT'
                                    ? Colors.indigo
                                    : Colors.orange.shade800;
                            return DataRow(
                              cells: [
                                DataCell(Text(row.studentId, style: const TextStyle(fontWeight: FontWeight.w600))),
                                DataCell(Text(row.name)),
                                DataCell(
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                    decoration: BoxDecoration(
                                      color: statusColor.withValues(alpha: 0.14),
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: Text(
                                      row.status,
                                      style: TextStyle(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w700,
                                        color: statusColor,
                                      ),
                                    ),
                                  ),
                                ),
                                DataCell(Text(row.checkInClock)),
                                DataCell(Text(row.checkOutClock)),
                                DataCell(Text(row.branch.isEmpty ? '—' : row.branch)),
                                DataCell(Text(row.sem.isEmpty ? '—' : row.sem)),
                                DataCell(Text(row.yearOfStudy.isEmpty ? '—' : row.yearOfStudy)),
                                DataCell(Text(row.memberRole)),
                              ],
                            );
                          }).toList(),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),

            // Staff & Google Authenticator Management
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Staff & Admin Accounts (${_users.length})',
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.bold),
                ),
                FilledButton.icon(
                  onPressed: _showCreateStaffDialog,
                  icon: const Icon(Icons.person_add_rounded, size: 18),
                  label: const Text('Add Staff'),
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (_loadingUsers)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Center(child: CircularProgressIndicator()),
              )
            else
              ..._users.map(
                (u) => Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: u.isAdmin
                          ? colorScheme.tertiaryContainer
                          : colorScheme.primaryContainer,
                      child: Icon(u.isAdmin ? Icons.admin_panel_settings : Icons.badge),
                    ),
                    title: Text(u.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text(
                      '${u.email}\nRole: ${u.role.toUpperCase()} • 2FA: ${u.totpEnabled ? "ON" : "OFF"}',
                    ),
                    isThreeLine: true,
                    trailing: PopupMenuButton<String>(
                      onSelected: (action) async {
                        if (action == 'view_totp' && u.totpSecret != null) {
                          await _showTotpSetupDialog(
                            u.email,
                            TotpSetupInfo(
                              secret: u.totpSecret!,
                              otpauthUri: '',
                              issuer: 'AttendSync',
                            ),
                          );
                        } else if (action == 'reset_totp') {
                          final setup = await widget.adminService.resetUserTotp(u.id);
                          if (mounted) {
                            _loadUsers();
                            await _showTotpSetupDialog(u.email, setup);
                          }
                        } else if (action == 'toggle_active') {
                          await widget.adminService.toggleUserActive(u.id, !u.isActive);
                          _loadUsers();
                        }
                      },
                      itemBuilder: (_) => [
                        if (u.totpEnabled && u.totpSecret != null)
                          const PopupMenuItem(
                            value: 'view_totp',
                            child: Text('View Google Authenticator Key'),
                          ),
                        const PopupMenuItem(
                          value: 'reset_totp',
                          child: Text('New Google Authenticator Key'),
                        ),
                        PopupMenuItem(
                          value: 'toggle_active',
                          child: Text(u.isActive ? 'Disable Account' : 'Enable Account'),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _SummaryPill extends StatelessWidget {
  const _SummaryPill(this.label, this.count, this.color);

  final String label;
  final int count;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Text(
        '$label: $count',
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          color: color,
        ),
      ),
    );
  }
}
