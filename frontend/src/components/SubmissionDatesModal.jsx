import Modal from './Modal';
import EmptyState from './EmptyState';
import { FiCalendar } from 'react-icons/fi';

// Formats a YYYY-MM-DD (or ISO) string without any timezone shifting.
export function formatCalendarDate(value) {
  if (!value) return '-';
  const d = new Date(String(value).length === 10 ? `${value}T00:00:00.000Z` : value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: String(value).length === 10 ? 'UTC' : undefined,
  });
}

// items: [{ _id, fullName?, employeeCode?, date, submittedAt? }]
// Shows who/which day a morning or evening update was submitted or missing.
export default function SubmissionDatesModal({ open, onClose, title, subtitle, items = [], showEmployee = true, tone = 'missing' }) {
  const showTime = items.some((i) => i.submittedAt);
  const showStatus = items.some((i) => i.status);
  const badge = tone === 'missing' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="lg"
      footer={<button className="btn-secondary" onClick={onClose}>Close</button>}
    >
      {subtitle && <p className="text-xs text-navy-400 mb-3">{subtitle}</p>}
      {items.length === 0 ? (
        <EmptyState icon={FiCalendar} title="Nothing to show" description="No records for this selection." />
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-navy-100 bg-navy-50 text-left text-xs font-semibold uppercase tracking-wide text-navy-500">
                {showEmployee && <th className="px-4 py-2">Employee</th>}
                <th className="px-4 py-2">Date</th>
                {showStatus && <th className="px-4 py-2">Status</th>}
                {showTime && <th className="px-4 py-2">Submitted At</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => (
                <tr key={`${item._id || 'row'}-${item.date}-${i}`} className="border-b border-navy-50">
                  {showEmployee && (
                    <td className="px-4 py-2">
                      <p className="font-medium text-navy-800">{item.fullName || '-'}</p>
                      {item.employeeCode && <p className="text-xs text-navy-400">{item.employeeCode}</p>}
                    </td>
                  )}
                  <td className="px-4 py-2">
                    <span className={`inline-block rounded-md px-2 py-1 text-xs font-medium ${badge}`}>
                      {formatCalendarDate(item.date)}
                    </span>
                  </td>
                  {showStatus && (
                    <td className="px-4 py-2">
                      <span className={`inline-block rounded-md px-2 py-1 text-xs font-medium ${
                        item.status === 'Missing' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                      }`}>
                        {item.status}
                      </span>
                    </td>
                  )}
                  {showTime && (
                    <td className="px-4 py-2 text-navy-600">
                      {item.submittedAt ? new Date(item.submittedAt).toLocaleTimeString() : '-'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
