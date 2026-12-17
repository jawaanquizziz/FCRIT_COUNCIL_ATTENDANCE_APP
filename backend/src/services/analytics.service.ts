import { Attendance } from '../models/Attendance.model';
import { Student } from '../models/Student.model';
import {
  ATTENDANCE_TIMEZONE,
  enumerateDateKeys,
  getRelativeIstDateKey,
  getTodayIstDateKey,
} from '../utils/timezone';

export async function getDashboardAnalytics(options: {
  days?: number;
  date?: string;
  department?: string;
}) {
  const days = options.days ?? 14;
  const targetDate = options.date ?? getTodayIstDateKey();
  const startDate = getRelativeIstDateKey(-(days - 1), new Date(`${targetDate}T12:00:00+05:30`));

  const studentFilter: Record<string, unknown> = { status: 'active' };
  if (options.department) {
    studentFilter.department = options.department;
  }

  const activeStudents = await Student.find(studentFilter)
    .select('_id department')
    .lean();

  const totalActiveStudents = activeStudents.length;
  const studentIds = activeStudents.map((s) => s._id);

  const attendanceMatchBase: Record<string, unknown> = options.department
    ? { student: { $in: studentIds } }
    : {};

  // 1. Target date summary
  const [todayRecords, trendAgg, deptStudentsAgg, deptPresentAgg, recentScans] = await Promise.all([
    Attendance.find({ ...attendanceMatchBase, date: targetDate })
      .select('status durationMinutes checkInTimeIst')
      .lean(),

    // 2. Daily trend over the last N days
    Attendance.aggregate([
      {
        $match: {
          ...attendanceMatchBase,
          date: { $gte: startDate, $lte: targetDate },
        },
      },
      {
        $group: {
          _id: '$date',
          totalPresent: { $sum: 1 },
          checkedInOnly: {
            $sum: { $cond: [{ $eq: ['$status', 'IN'] }, 1, 0] },
          },
          checkedOut: {
            $sum: { $cond: [{ $eq: ['$status', 'OUT'] }, 1, 0] },
          },
          avgDurationMinutes: { $avg: '$durationMinutes' },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // 3. Department total active students
    Student.aggregate([
      { $match: studentFilter },
      { $group: { _id: '$department', totalStudents: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),

    // 4. Department attendance for targetDate
    Attendance.aggregate([
      { $match: { ...attendanceMatchBase, date: targetDate } },
      {
        $lookup: {
          from: 'students',
          localField: 'student',
          foreignField: '_id',
          as: 'studentDoc',
        },
      },
      { $unwind: '$studentDoc' },
      {
        $group: {
          _id: '$studentDoc.department',
          present: { $sum: 1 },
          checkedIn: { $sum: { $cond: [{ $eq: ['$status', 'IN'] }, 1, 0] } },
          checkedOut: { $sum: { $cond: [{ $eq: ['$status', 'OUT'] }, 1, 0] } },
        },
      },
    ]),

    // 5. Recent scans
    Attendance.find({ ...attendanceMatchBase, date: targetDate })
      .populate('student', 'studentId name department year barcodeValue')
      .populate('checkInBy', 'name role')
      .populate('checkOutBy', 'name role')
      .sort({ updatedAt: -1 })
      .limit(10)
      .lean(),
  ]);

  const checkedInOnly = todayRecords.filter((r) => r.status === 'IN').length;
  const checkedOut = todayRecords.filter((r) => r.status === 'OUT').length;
  const presentToday = todayRecords.length;
  const absentToday = Math.max(0, totalActiveStudents - presentToday);
  const attendanceRate =
    totalActiveStudents > 0 ? Math.round((presentToday / totalActiveStudents) * 1000) / 10 : 0;

  const durations = todayRecords
    .map((r) => r.durationMinutes)
    .filter((d): d is number => typeof d === 'number');
  const avgDurationMinutes =
    durations.length > 0
      ? Math.round(durations.reduce((acc, v) => acc + v, 0) / durations.length)
      : 0;

  // Hourly check-in distribution in Asia/Kolkata (06:00 to 21:00 or all hours with data)
  const hourlyCounts = new Map<number, number>();
  for (let h = 7; h <= 20; h++) {
    hourlyCounts.set(h, 0);
  }
  for (const rec of todayRecords) {
    // checkInTimeIst format: YYYY-MM-DDTHH:mm:ss.SSS+05:30
    const hourStr = rec.checkInTimeIst?.slice(11, 13);
    const hour = Number.parseInt(hourStr, 10);
    if (!Number.isNaN(hour)) {
      hourlyCounts.set(hour, (hourlyCounts.get(hour) ?? 0) + 1);
    }
  }
  const hourlyDistribution = Array.from(hourlyCounts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hour, count]) => ({
      hour: `${String(hour).padStart(2, '0')}:00`,
      checkIns: count,
    }));

  // Fill every date in the window for smooth Recharts series
  const trendMap = new Map(
    trendAgg.map((row) => [
      row._id as string,
      {
        totalPresent: row.totalPresent as number,
        checkedInOnly: row.checkedInOnly as number,
        checkedOut: row.checkedOut as number,
        avgDurationMinutes: row.avgDurationMinutes ? Math.round(row.avgDurationMinutes) : 0,
      },
    ])
  );

  const dateKeys = enumerateDateKeys(startDate, targetDate);
  const dailyTrend = dateKeys.map((dateKey) => {
    const entry = trendMap.get(dateKey);
    const present = entry?.totalPresent ?? 0;
    const absent = Math.max(0, totalActiveStudents - present);
    return {
      date: dateKey,
      present,
      checkedInOnly: entry?.checkedInOnly ?? 0,
      checkedOut: entry?.checkedOut ?? 0,
      absent,
      attendanceRate:
        totalActiveStudents > 0 ? Math.round((present / totalActiveStudents) * 1000) / 10 : 0,
      avgDurationMinutes: entry?.avgDurationMinutes ?? 0,
    };
  });

  // Merge department breakdown
  const deptPresentMap = new Map(
    deptPresentAgg.map((d) => [
      d._id as string,
      {
        present: d.present as number,
        checkedIn: d.checkedIn as number,
        checkedOut: d.checkedOut as number,
      },
    ])
  );

  const departmentBreakdown = deptStudentsAgg.map((d) => {
    const dept = d._id as string;
    const total = d.totalStudents as number;
    const stats = deptPresentMap.get(dept) ?? { present: 0, checkedIn: 0, checkedOut: 0 };
    return {
      department: dept,
      totalStudents: total,
      present: stats.present,
      checkedIn: stats.checkedIn,
      checkedOut: stats.checkedOut,
      absent: Math.max(0, total - stats.present),
      attendanceRate: total > 0 ? Math.round((stats.present / total) * 1000) / 10 : 0,
    };
  });

  return {
    timezone: ATTENDANCE_TIMEZONE,
    date: targetDate,
    summary: {
      totalActiveStudents,
      presentToday,
      checkedInOnly,
      checkedOut,
      absentToday,
      attendanceRate,
      avgDurationMinutes,
    },
    dailyTrend,
    departmentBreakdown,
    hourlyDistribution,
    recentScans,
  };
}
