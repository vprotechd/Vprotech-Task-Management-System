import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FiArrowLeft,
  FiCheck,
  FiClock,
  FiMessageSquare,
  FiX,
} from 'react-icons/fi';

import axiosClient from '../../api/axiosClient';
import ErrorState from '../../components/ErrorState';
import LoadingSpinner from '../../components/LoadingSpinner';
import Modal from '../../components/Modal';
import StatusBadge from '../../components/StatusBadge';
import { formatDateLabel, minutesToHours } from '../../utils/format';

function getReport(response) {
  const payload = response?.data?.data ?? response?.data ?? {};
  return payload?.report ?? payload;
}

function latestReviewForStage(history, stage) {
  return [...history]
    .reverse()
    .find((entry) => entry?.stage === stage);
}

export default function TaskReview({ reviewType }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [action, setAction] = useState(null);
  const [remark, setRemark] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await axiosClient.get(`/tasks/${id}`);
      const reportData = getReport(response);

      if (!reportData || typeof reportData !== 'object' || !reportData._id) {
        throw new Error('Report data was not found.');
      }

      setReport(reportData);
    } catch (err) {
      console.error('Team Lead Task Review Error:', err);
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.data?.message ||
        err?.message ||
        'Failed to load report.';
      setReport(null);
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  if (loading) {
    return <LoadingSpinner full label="Loading report..." />;
  }

  if (error || !report) {
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <button
          type="button"
          onClick={() => navigate('/team-lead/morning-updates')}
          className="inline-flex items-center gap-1 text-sm text-navy-500 hover:text-navy-800"
        >
          <FiArrowLeft className="h-4 w-4" />
          Back to Morning Updates
        </button>
        <div className="card">
          <ErrorState message={error || 'Report not found.'} onRetry={loadReport} />
        </div>
      </div>
    );
  }

  const stage =
    reviewType ||
    (report.status === 'evening_submitted' ? 'evening' : 'morning');
  const stageLabel = stage === 'morning' ? 'Morning' : 'Evening';
  const stageData = report[stage] || {};
  const tasks = Array.isArray(stageData.tasks) ? stageData.tasks : [];
  const history = Array.isArray(report.reviewHistory) ? report.reviewHistory : [];
  const latestReview = latestReviewForStage(history, stage);
  const submittedAt = stageData.submittedAt
    ? new Date(stageData.submittedAt).getTime()
    : 0;
  const lastReviewedAt = latestReview?.reviewedAt
    ? new Date(latestReview.reviewedAt).getTime()
    : 0;
  const awaitingReview =
    report.status === `${stage}_submitted` &&
    (!latestReview || lastReviewedAt < submittedAt);
  const backPath =
    stage === 'morning'
      ? '/team-lead/morning-updates'
      : '/team-lead/evening-updates';

  const submitReview = async () => {
    if (!action) return;
    if (action === 'needs_correction' && !remark.trim()) {
      toast.error('A remark is required when returning for correction.');
      return;
    }

    setSubmitting(true);
    try {
      await axiosClient.patch(`/tasks/${id}/review`, {
        action,
        remark: remark.trim(),
      });
      toast.success(
        action === 'approved'
          ? `${stageLabel} report approved.`
          : `${stageLabel} report returned for correction.`
      );
      setAction(null);
      setRemark('');
      await loadReport();
    } catch (err) {
      console.error('Submit Team Lead Review Error:', err);
      toast.error(
        err?.response?.data?.message ||
          err?.response?.data?.data?.message ||
          'Could not submit review.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <button
        type="button"
        onClick={() => navigate(backPath)}
        className="inline-flex items-center gap-1 text-sm text-navy-500 hover:text-navy-800"
      >
        <FiArrowLeft className="h-4 w-4" />
        Back to {stageLabel} Updates
      </button>

      <section className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-navy-800">
            {report.employee?.fullName || 'Employee'} —{' '}
            {report.taskDate ? formatDateLabel(report.taskDate) : '-'}
          </h1>
          <p className="mt-1 text-sm text-navy-400">
            {report.department?.name || '-'}
            {' · '}
            {stageLabel} update
          </p>
        </div>
        <StatusBadge status={latestReview?.action || report.status || 'pending'} />
      </section>

      {report.isLateSubmission && stage === 'morning' && (
        <section className="card border border-amber-200 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-900">
            Late submission reason
          </h2>
          <p className="mt-1 whitespace-pre-wrap text-sm text-amber-800">
            {report.lateSubmissionReason || 'Reason not recorded'}
          </p>
        </section>
      )}

      <section className="card p-5">
        <h2 className="mb-4 font-semibold text-navy-800">
          {stage === 'morning' ? 'Planned Tasks' : 'Evening Task Updates'}
        </h2>
        {tasks.length === 0 ? (
          <p className="text-sm text-navy-400">No {stage} tasks found.</p>
        ) : (
          <div className="space-y-3">
            {tasks.map((task, index) => (
              <article
                key={task?._id || task?.taskRef || `task-${index}`}
                className="rounded-lg border border-navy-100 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="whitespace-pre-wrap font-medium text-navy-800">
                    {task?.title || task?.priorityTask || `Task ${index + 1}`}
                  </h3>
                  {stage === 'evening' && task?.status && (
                    <StatusBadge status={task.status} />
                  )}
                  {stage === 'morning' && task?.priority && (
                    <StatusBadge status={task.priority} />
                  )}
                </div>

                {task?.description && (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-navy-500">
                    {task.description}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-navy-600">
                  {stage === 'morning' && (
                    <span className="inline-flex items-center gap-1">
                      <FiClock className="h-3.5 w-3.5" />
                      Estimated: {minutesToHours(task.estimatedTimeMinutes || 0)}
                    </span>
                  )}
                  {stage === 'evening' && (
                    <>
                      <span>
                        Completion: {task.completionPercentage ?? 0}%
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FiClock className="h-3.5 w-3.5" />
                        Actual: {minutesToHours(task.actualTimeSpentMinutes || 0)}
                      </span>
                    </>
                  )}
                </div>
                {task?.completedTasksDetail && (
                  <p className="mt-3 whitespace-pre-wrap rounded bg-blue-50 p-3 text-sm text-navy-700">
                    {task.completedTasksDetail}
                  </p>
                )}
                {task?.remarks && (
                  <p className="mt-3 whitespace-pre-wrap rounded bg-slate-50 p-3 text-sm text-navy-600">
                    {task.remarks}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
        {stageData.remarks && (
          <div className="mt-4 border-t border-navy-100 pt-4">
            <h3 className="text-sm font-semibold text-navy-700">Overall remarks</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-navy-500">
              {stageData.remarks}
            </p>
          </div>
        )}
      </section>

      {history.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-navy-800">
            <FiMessageSquare className="h-4 w-4" />
            Review History
          </h2>
          <div className="space-y-3">
            {history.map((entry, index) => (
              <div
                key={`${entry?.stage || 'review'}-${entry?.reviewedAt || index}`}
                className="flex items-start gap-3 text-sm"
              >
                <StatusBadge
                  status={entry?.action === 'approved' ? 'approved' : 'needs_correction'}
                />
                <div>
                  <p className="text-navy-700">
                    {entry?.remark || 'No remark provided.'}
                  </p>
                  <p className="mt-0.5 text-xs text-navy-400">
                    {entry?.stage || 'Review'} review
                    {entry?.reviewedBy?.fullName
                      ? ` · ${entry.reviewedBy.fullName}`
                      : ''}
                    {entry?.reviewedAt
                      ? ` · ${new Date(entry.reviewedAt).toLocaleString()}`
                      : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {awaitingReview ? (
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className="btn-danger inline-flex items-center gap-2"
            onClick={() => setAction('needs_correction')}
            disabled={submitting}
          >
            <FiX className="h-4 w-4" />
            Return for Correction
          </button>
          <button
            type="button"
            className="btn-primary inline-flex items-center gap-2"
            onClick={() => setAction('approved')}
            disabled={submitting}
          >
            <FiCheck className="h-4 w-4" />
            Approve {stageLabel}
          </button>
        </div>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          {latestReview?.action === 'approved'
            ? `${stageLabel} update approved${latestReview.reviewedBy?.fullName ? ` by ${latestReview.reviewedBy.fullName}` : ''}.`
            : `This ${stageLabel.toLowerCase()} update is not awaiting review.`}
        </p>
      )}

      <Modal
        open={!!action}
        onClose={() => {
          if (!submitting) {
            setAction(null);
            setRemark('');
          }
        }}
        title={action === 'approved' ? `Approve ${stageLabel} update?` : 'Return for correction'}
        footer={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                if (!submitting) {
                  setAction(null);
                  setRemark('');
                }
              }}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className={action === 'approved' ? 'btn-primary' : 'btn-danger'}
              onClick={submitReview}
              disabled={submitting}
            >
              {submitting
                ? 'Submitting...'
                : action === 'approved'
                  ? 'Approve'
                  : 'Return'}
            </button>
          </>
        }
      >
        <label className="label" htmlFor="review-remark">
          Remark {action === 'needs_correction' && <span className="text-red-500">(required)</span>}
        </label>
        <textarea
          id="review-remark"
          rows={3}
          className="input-field"
          value={remark}
          onChange={(event) => setRemark(event.target.value)}
          placeholder="Add a note for the employee..."
          disabled={submitting}
        />
      </Modal>
    </div>
  );
}
