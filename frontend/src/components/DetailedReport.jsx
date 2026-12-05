import { useState } from 'react';
import { FiChevronDown, FiChevronUp } from 'react-icons/fi';
import { formatCalendarDate } from './SubmissionDatesModal';

const mins = (m) => `${Math.floor((Number(m) || 0) / 60)}h ${Math.round((Number(m) || 0) % 60)}m`;

const STATUS_STYLE = {
  Completed: 'bg-emerald-50 text-emerald-700',
  'Partially Completed': 'bg-amber-50 text-amber-700',
  'Not Completed': 'bg-red-50 text-red-700',
};

function Field({ label, children }) {
  if (!children) return null;
  return (
    <p className="text-xs text-navy-600 mt-1 whitespace-pre-wrap">
      <span className="font-semibold text-navy-700">{label}: </span>
      {children}
    </p>
  );
}

function DayBlock({ day, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-navy-100 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-navy-50 text-left"
      >
        <span className="text-sm font-semibold text-navy-800">{formatCalendarDate(day.date)}</span>
        <span className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`rounded px-2 py-0.5 ${day.morningSubmitted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
            Morning: {day.morningSubmitted ? 'Submitted' : 'Missing'}
          </span>
          <span className={`rounded px-2 py-0.5 ${day.eveningSubmitted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
            Evening: {day.eveningSubmitted ? 'Submitted' : 'Missing'}
          </span>
          <span className="rounded bg-sky-50 text-sky-700 px-2 py-0.5">{day.summary.completionPercentage}%</span>
          {open ? <FiChevronUp /> : <FiChevronDown />}
        </span>
      </button>

      {open && (
        <div className="p-3 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div>Planned: <b>{day.summary.planned}</b></div>
            <div>Completed: <b>{day.summary.completed}</b></div>
            <div>Partial: <b>{day.summary.partial}</b></div>
            <div>Not completed: <b>{day.summary.notCompleted}</b></div>
            <div>Estimated: <b>{mins(day.summary.estimatedMinutes)}</b></div>
            <div>Actual: <b>{mins(day.summary.actualMinutes)}</b></div>
            <div className="col-span-2">
              Morning at: <b>{day.morningSubmittedAt ? new Date(day.morningSubmittedAt).toLocaleString() : '-'}</b>
              {' · '}Evening at: <b>{day.eveningSubmittedAt ? new Date(day.eveningSubmittedAt).toLocaleString() : '-'}</b>
            </div>
          </div>

          {day.isLateSubmission && (
            <p className="text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">
              Late submission{day.lateSubmissionReason ? ` - ${day.lateSubmissionReason}` : ''}
            </p>
          )}

          {day.tasks.length === 0 ? (
            <p className="text-xs text-navy-400">No tasks planned for this day.</p>
          ) : (
            <div className="space-y-2">
              {day.tasks.map((t, i) => (
                <div key={i} className="rounded-lg border border-navy-100 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-navy-800">{i + 1}. {t.title}</p>
                    {t.evening ? (
                      <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[t.evening.status] || 'bg-slate-100 text-slate-600'}`}>
                        {t.evening.status} ({t.evening.completionPercentage}%)
                      </span>
                    ) : (
                      <span className="rounded px-2 py-0.5 text-xs font-medium bg-slate-100 text-slate-500">Not updated</span>
                    )}
                  </div>
                  <Field label="Description">{t.description}</Field>
                  <p className="text-xs text-navy-500 mt-1">
                    Priority: {t.priority || '-'}{t.priorityTask ? ` (${t.priorityTask})` : ''} · Estimated: {mins(t.estimatedMinutes)}
                    {t.expectedCompletion ? ` · Expected: ${t.expectedCompletion}` : ''}
                    {' · '}{t.assignmentType}{t.assignedBy ? ` by ${t.assignedBy}` : ''}
                  </p>
                  <Field label="Morning remarks">{t.remarks}</Field>
                  {t.evening && (
                    <>
                      <p className="text-xs text-navy-500 mt-1">Actual time: {mins(t.evening.actualMinutes)}</p>
                      <Field label="Work done">{t.evening.completedTasksDetail}</Field>
                      <Field label="Evening remarks">{t.evening.remarks}</Field>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}

          <Field label="Overall morning remarks">{day.morningRemarks}</Field>
          <Field label="Overall evening remarks">{day.eveningRemarks}</Field>

          {day.reviews.length > 0 && (
            <div className="text-xs text-emerald-800 bg-emerald-50 rounded p-2 space-y-1">
              {day.reviews.map((r, i) => (
                <p key={i}>
                  <b>Review ({r.stage}):</b> {r.action === 'approved' ? 'Approved' : 'Needs correction'}
                  {r.reviewedBy ? ` by ${r.reviewedBy}` : ''}
                  {r.reviewedAt ? ` on ${new Date(r.reviewedAt).toLocaleString()}` : ''}
                  {r.remark ? ` - ${r.remark}` : ''}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// detailed: [{ employee, department, teamLead, days: [...] }] from the reports API.
export default function DetailedReport({ detailed = [] }) {
  if (!detailed.length) return null;
  const single = detailed.reduce((n, e) => n + e.days.length, 0) <= 1;

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-navy-800">Detailed Task Report</h3>
      {detailed.map((emp) => (
        <div key={emp.employee?._id || emp.employee?.fullName} className="space-y-2">
          <p className="text-sm font-semibold text-navy-700">
            {emp.employee?.fullName}
            {emp.employee?.employeeCode ? ` (${emp.employee.employeeCode})` : ''}
            <span className="font-normal text-navy-400"> · {emp.department?.name || '-'} · {emp.days.length} day{emp.days.length === 1 ? '' : 's'}</span>
          </p>
          {emp.days.map((day, i) => (
            <DayBlock key={day.date + i} day={day} defaultOpen={single || i === 0} />
          ))}
        </div>
      ))}
    </div>
  );
}
