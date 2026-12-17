import 'package:flutter/material.dart';
import '../core/network/api_exception.dart';
import '../models/attendance_models.dart';
import '../services/attendance_service.dart';

class TodayAttendanceScreen extends StatefulWidget {
  const TodayAttendanceScreen({
    super.key,
    required this.attendanceService,
  });

  final AttendanceService attendanceService;

  @override
  State<TodayAttendanceScreen> createState() => _TodayAttendanceScreenState();
}

class _TodayAttendanceScreenState extends State<TodayAttendanceScreen> {
  TodaySummaryModel? _summary;
  bool _loading = true;
  String? _error;
  String _statusFilter = '';
  String _search = '';

  @override
  void initState() {
    super.initState();
    _fetchToday();
  }

  Future<void> _fetchToday() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await widget.attendanceService.getTodayAttendance(
        status: _statusFilter.isEmpty ? null : _statusFilter,
        search: _search.isEmpty ? null : _search,
      );
      if (mounted) {
        setState(() => _summary = data);
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: Text('Today (${_summary?.date ?? "IST"})'),
        actions: [
          IconButton(
            onPressed: _fetchToday,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _fetchToday,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_summary != null) ...[
              Row(
                children: [
                  _StatBox(
                    label: 'Present',
                    value: '${_summary!.presentToday}',
                    color: Colors.indigo,
                  ),
                  const SizedBox(width: 8),
                  _StatBox(
                    label: 'Checked IN',
                    value: '${_summary!.checkedInOnly}',
                    color: Colors.green.shade700,
                  ),
                  const SizedBox(width: 8),
                  _StatBox(
                    label: 'Checked OUT',
                    value: '${_summary!.checkedOut}',
                    color: Colors.blue.shade700,
                  ),
                  const SizedBox(width: 8),
                  _StatBox(
                    label: 'Absent',
                    value: '${_summary!.absentToday}',
                    color: Colors.orange.shade800,
                  ),
                ],
              ),
              const SizedBox(height: 16),
            ],
            TextField(
              decoration: const InputDecoration(
                hintText: 'Search student name, ID, or barcode...',
                prefixIcon: Icon(Icons.search),
                border: OutlineInputBorder(),
                isDense: true,
              ),
              onChanged: (v) {
                _search = v;
                _fetchToday();
              },
            ),
            const SizedBox(height: 10),
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: '', label: Text('All')),
                ButtonSegment(value: 'IN', label: Text('IN Only')),
                ButtonSegment(value: 'OUT', label: Text('OUT')),
              ],
              selected: {_statusFilter},
              onSelectionChanged: (sel) {
                setState(() => _statusFilter = sel.first);
                _fetchToday();
              },
            ),
            const SizedBox(height: 16),
            if (_loading)
              const Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error != null)
              Card(
                color: colorScheme.errorContainer,
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    _error!,
                    style: TextStyle(color: colorScheme.onErrorContainer),
                  ),
                ),
              )
            else if (_summary == null || _summary!.records.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(
                  child: Text('No attendance scans recorded yet for today.'),
                ),
              )
            else
              ..._summary!.records.map((rec) {
                final isIn = rec.status == 'IN';
                return Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor:
                          isIn ? Colors.green.shade100 : Colors.indigo.shade100,
                      foregroundColor:
                          isIn ? Colors.green.shade800 : Colors.indigo.shade800,
                      child: Icon(isIn ? Icons.login : Icons.logout),
                    ),
                    title: Text(
                      rec.student?.name ?? 'Unknown Student',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    subtitle: Text(
                      '${rec.student?.studentId ?? ""}'
                      '${(rec.student?.subtitleInfo ?? "").isNotEmpty ? " • ${rec.student!.subtitleInfo}" : ""}\n'
                      'IN: ${rec.checkInClock}  |  OUT: ${rec.checkOutClock ?? "--:--:--"}'
                      '${rec.durationMinutes != null ? " (${rec.durationMinutes}m)" : ""}',
                    ),
                    isThreeLine: true,
                    trailing: Chip(
                      label: Text(rec.status),
                      visualDensity: VisualDensity.compact,
                    ),
                  ),
                );
              }),
          ],
        ),
      ),
    );
  }
}

class _StatBox extends StatelessWidget {
  const _StatBox({
    required this.label,
    required this.value,
    required this.color,
  });

  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: color.withValues(alpha: 0.25)),
        ),
        child: Column(
          children: [
            Text(
              value,
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
                color: color,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              label,
              style: const TextStyle(fontSize: 11),
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    );
  }
}
