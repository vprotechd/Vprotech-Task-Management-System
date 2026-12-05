// Works out which page a notification should open, based on who is
// reading it (role) and what the notification is about (type + record).
// Returns null when the notification has no page of its own (e.g. an
// announcement, which is opened in a pop-up on the notifications page).

const ROLE_BASE = {
  admin: '/admin',
  team_lead: '/team-lead',
  employee: '/employee',
};

export function getNotificationLink(notification, role) {
  const base = ROLE_BASE[role];
  if (!base || !notification) return null;

  const { type, relatedRecord, relatedModel } = notification;

  if (type === 'announcement') return null;

  // Leave notifications
  if (relatedModel === 'Leave' || String(type).startsWith('leave_')) {
    if (role === 'admin') return '/admin/leaves';
    return `${base}/my-leaves`;
  }

  // Reviewers (team lead / admin) opening a submitted update.
  if (type === 'morning_submitted' || type === 'evening_submitted') {
    if (role === 'employee') return null;
    if (!relatedRecord) return role === 'admin' ? '/admin/morning-updates' : '/team-lead/morning-updates';
    return `${base}/${type === 'morning_submitted' ? 'morning' : 'evening'}-review/${relatedRecord}`;
  }

  // Reminders / missing updates
  if (type === 'morning_reminder') {
    return role === 'team_lead' ? '/team-lead/my-morning-task' : `${base}/morning-update`;
  }
  if (type === 'evening_reminder') {
    return role === 'team_lead' ? '/team-lead/my-evening-task' : `${base}/evening-update`;
  }
  if (type === 'missing_update') {
    if (role === 'admin') return '/admin/morning-updates';
    if (role === 'team_lead') return '/team-lead/morning-updates';
    return '/employee/my-tasks';
  }

  // Task related (approved / returned / assigned / reassigned): the person's own task page.
  if (relatedModel === 'DailyTaskReport' && relatedRecord) {
    if (role === 'employee') return `/employee/my-tasks/${relatedRecord}`;
    if (role === 'team_lead') return `/team-lead/my-task-history/${relatedRecord}`;
    return `/admin/review/${relatedRecord}`;
  }

  return null;
}
