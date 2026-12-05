const User = require('../models/User');

function isoDate(d) {
  return d ? new Date(d).toISOString().slice(0, 10) : '';
}

/**
 * Turns raw DailyTaskReport documents into a fully detailed, per-employee,
 * per-day structure used by the on-screen report and the PDF / Excel
 * exports: every morning task (with description, priority, estimate,
 * assignment), the matching evening update (status, time spent, work
 * details, remarks), late-submission info, remarks and review history.
 *
 * Returns: [{ employee, department, teamLead, days: [...], totals }]
 */
async function buildDetailedReport(reports) {
  // Resolve "assigned by" / "reviewed by" names in one query.
  const userIds = new Set();
  reports.forEach((r) => {
    (r.morning?.tasks || []).forEach((t) => t.assignedBy && userIds.add(String(t.assignedBy)));
    (r.reviewHistory || []).forEach((h) => h.reviewedBy && userIds.add(String(h.reviewedBy)));
  });
  const nameById = new Map();
  if (userIds.size > 0) {
    const users = await User.find({ _id: { $in: Array.from(userIds) } }).select('fullName');
    users.forEach((u) => nameById.set(String(u._id), u.fullName));
  }

  const byEmployee = new Map();
  const sorted = [...reports].sort((a, b) => new Date(a.taskDate) - new Date(b.taskDate));

  sorted.forEach((r) => {
    if (!r.employee) return;
    const key = String(r.employee._id || r.employee);
    if (!byEmployee.has(key)) {
      byEmployee.set(key, {
        employee: r.employee,
        department: r.department,
        teamLead: r.teamLead,
        days: [],
      });
    }

    const eveningByRef = new Map();
    (r.evening?.tasks || []).forEach((e) => eveningByRef.set(String(e.taskRef), e));

    const tasks = (r.morning?.tasks || []).map((t) => {
      const e = eveningByRef.get(String(t._id));
      return {
        title: t.title,
        description: t.description || '',
        priority: t.priority || '',
        priorityTask: t.priorityTask || '',
        expectedCompletion: t.expectedCompletion || '',
        estimatedMinutes: t.estimatedTimeMinutes || 0,
        remarks: t.remarks || '',
        assignmentType: t.assignmentType || 'self',
        assignedBy: t.assignedBy ? nameById.get(String(t.assignedBy)) || '' : '',
        evening: e
          ? {
              status: e.status,
              completionPercentage: e.completionPercentage,
              actualMinutes: e.actualTimeSpentMinutes || 0,
              completedTasksDetail: e.completedTasksDetail || '',
              remarks: e.remarks || '',
            }
          : null,
      };
    });

    byEmployee.get(key).days.push({
      date: isoDate(r.taskDate),
      reportId: r._id,
      status: r.status,
      morningSubmitted: !!r.morning?.submittedAt,
      morningSubmittedAt: r.morning?.submittedAt || null,
      eveningSubmitted: !!r.evening?.submittedAt,
      eveningSubmittedAt: r.evening?.submittedAt || null,
      isLateSubmission: !!r.isLateSubmission,
      lateSubmissionReason: r.lateSubmissionReason || '',
      morningRemarks: r.morning?.remarks || '',
      eveningRemarks: r.evening?.remarks || '',
      summary: {
        planned: r.summary?.totalPlanned || 0,
        completed: r.summary?.totalCompleted || 0,
        partial: r.summary?.totalPartial || 0,
        notCompleted: r.summary?.totalNotCompleted || 0,
        estimatedMinutes: r.summary?.totalEstimatedMinutes || 0,
        actualMinutes: r.summary?.totalActualMinutes || 0,
        completionPercentage: r.summary?.completionPercentage || 0,
      },
      tasks,
      reviews: (r.reviewHistory || []).map((h) => ({
        stage: h.stage,
        action: h.action,
        remark: h.remark || '',
        reviewedBy: nameById.get(String(h.reviewedBy)) || '',
        reviewedAt: h.reviewedAt,
      })),
    });
  });

  return Array.from(byEmployee.values());
}

module.exports = { buildDetailedReport };
