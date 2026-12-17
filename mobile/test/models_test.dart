import 'package:flutter_test/flutter_test.dart';
import 'package:student_attendance_mobile/models/attendance_models.dart';
import 'package:student_attendance_mobile/models/auth_models.dart';

void main() {
  group('Attendance & Auth Model Deserialization', () {
    test('parses ScanResultModel for CHECK_IN with Asia/Kolkata timestamps', () {
      final json = <String, dynamic>{
        'action': 'CHECK_IN',
        'message': 'Aarav Sharma checked IN at 09:15:22 IST',
        'timezone': 'Asia/Kolkata',
        'serverTimeIst': '2026-12-17T09:15:22.100+05:30',
        'attendance': {
          '_id': 'att1',
          'date': '2026-12-17',
          'status': 'IN',
          'checkInTimeIst': '2026-12-17T09:15:22.100+05:30',
          'checkOutTimeIst': null,
          'durationMinutes': null,
          'scanCount': 1,
        },
        'student': {
          'id': 'stu1',
          'studentId': 'CS2026001',
          'name': 'Aarav Sharma',
          'department': 'Computer Science',
          'year': 2,
          'section': 'A',
          'barcodeValue': '*CS2026001*',
        },
      };

      final result = ScanResultModel.fromJson(json);
      expect(result.isCheckIn, isTrue);
      expect(result.timezone, 'Asia/Kolkata');
      expect(result.attendance.checkInClock, '09:15:22');
      expect(result.attendance.checkOutClock, isNull);
      expect(result.student.barcodeValue, '*CS2026001*');
    });

    test('parses AuthUser roles accurately', () {
      final admin = AuthUser.fromJson({
        'id': 'u1',
        'name': 'Admin',
        'email': 'admin@edu.in',
        'role': 'admin',
        'isActive': true,
      });
      final staff = AuthUser.fromJson({
        '_id': 'u2',
        'name': 'Staff',
        'email': 'staff@edu.in',
        'role': 'staff',
        'isActive': true,
      });

      expect(admin.isAdmin, isTrue);
      expect(staff.isAdmin, isFalse);
      expect(staff.id, 'u2');
    });
  });
}
