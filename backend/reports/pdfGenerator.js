const PDFDocument = require('pdfkit');
const path = require('path');

const COMPANY_NAME = process.env.COMPANY_NAME || 'VproTech Digital';
const LOGO_PATH = path.join(__dirname, '..', 'assets', 'logo.png');

function drawHeader(doc, title, dateRangeLabel) {
  try {
    doc.image(LOGO_PATH, 40, 30, { width: 70 });
  } catch (_e) {
    // Logo missing shouldn't block report generation.
  }
  doc.fontSize(16).fillColor('#1E3A5F').font('Helvetica-Bold').text(COMPANY_NAME, 120, 35);
  doc.fontSize(12).fillColor('#000000').font('Helvetica-Bold').text(title, 120, 56);
  doc.fontSize(9).fillColor('#666666').font('Helvetica').text(`Date range: ${dateRangeLabel}`, 120, 74);
  doc.fontSize(9).fillColor('#666666').text(`Generated: ${new Date().toLocaleString()}`, 120, 88);
  doc.moveTo(40, 112).lineTo(555, 112).strokeColor('#1E3A5F').lineWidth(1).stroke();
  doc.y = 122;
}

function drawFooter(doc, pageNumber) {
  doc.fontSize(8).fillColor('#999999').text(`${COMPANY_NAME} - Confidential`, 40, 780, { continued: false });
  doc.text(`Page ${pageNumber}`, 500, 780);
}

const COLS = [
  { key: 'name', label: 'Employee', width: 90 },
  { key: 'dept', label: 'Department', width: 70 },
  { key: 'teamLead', label: 'Team Lead', width: 70 },
  { key: 'planned', label: 'Planned', width: 45 },
  { key: 'completed', label: 'Done', width: 40 },
  { key: 'partial', label: 'Partial', width: 40 },
  { key: 'notDone', label: 'Not Done', width: 45 },
  { key: 'pct', label: 'Completion', width: 65 },
];

function drawTableHeader(doc, y) {
  let x = 40;
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#FFFFFF');
  doc.rect(40, y, 515, 20).fill('#1E3A5F');
  doc.fillColor('#FFFFFF');
  COLS.forEach((col) => {
    doc.text(col.label, x + 4, y + 6, { width: col.width - 6 });
    x += col.width;
  });
  return y + 20;
}

function drawTableRow(doc, y, row, shaded) {
  let x = 40;
  if (shaded) doc.rect(40, y, 515, 18).fill('#F3F6FA');
  doc.fillColor('#000000').font('Helvetica').fontSize(8.5);
  COLS.forEach((col) => {
    doc.text(String(row[col.key] ?? ''), x + 4, y + 5, { width: col.width - 6 });
    x += col.width;
  });
  return y + 18;
}


/* ------------------------------------------------------------------
   DETAILED SECTION - every day, every task, evening update, remarks
   and review history for each employee.
------------------------------------------------------------------- */

const PAGE_BOTTOM = 760;

function ensureSpace(doc, needed) {
  if (doc.y + needed > PAGE_BOTTOM) {
    doc.addPage();
    doc.y = 40;
  }
}

function mins(m) {
  const v = Number(m) || 0;
  return `${Math.floor(v / 60)}h ${Math.round(v % 60)}m`;
}

function fmtDateTime(d) {
  return d ? new Date(d).toLocaleString() : '-';
}

function writeLine(doc, text, { x = 40, width = 515, size = 8.5, bold = false, color = '#000000', gap = 2 } = {}) {
  const font = bold ? 'Helvetica-Bold' : 'Helvetica';
  doc.font(font).fontSize(size).fillColor(color);
  const h = doc.heightOfString(String(text), { width });
  ensureSpace(doc, h + gap);
  doc.text(String(text), x, doc.y, { width });
  doc.y += gap;
}

function drawDetailedSection(doc, detailed) {
  doc.addPage();
  doc.y = 40;
  writeLine(doc, 'Detailed Task Report', { size: 14, bold: true, color: '#1E3A5F', gap: 6 });
  writeLine(doc, 'Complete day-by-day breakdown of every task, evening update, remark and review.', {
    size: 9, color: '#666666', gap: 8,
  });

  if (!detailed || detailed.length === 0) {
    writeLine(doc, 'No task records found for this period.', { size: 10 });
    return;
  }

  detailed.forEach((emp) => {
    ensureSpace(doc, 60);
    const headY = doc.y;
    doc.rect(40, headY, 515, 22).fill('#1E3A5F');
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#FFFFFF').text(
      `${emp.employee?.fullName || '-'}${emp.employee?.employeeCode ? ` (${emp.employee.employeeCode})` : ''}   |   ${emp.department?.name || '-'}   |   Team Lead: ${emp.teamLead?.fullName || '-'}`,
      46, headY + 6, { width: 505 }
    );
    doc.y = headY + 30;

    emp.days.forEach((day) => {
      ensureSpace(doc, 70);
      const dayY = doc.y;
      doc.rect(40, dayY, 515, 18).fill('#E8EEF5');
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#1E3A5F').text(
        `Date: ${day.date}   |   Morning: ${day.morningSubmitted ? 'Submitted' : 'Missing'}   |   Evening: ${day.eveningSubmitted ? 'Submitted' : 'Missing'}   |   Completion: ${day.summary.completionPercentage}%`,
        46, dayY + 5, { width: 505 }
      );
      doc.y = dayY + 24;

      writeLine(doc,
        `Planned: ${day.summary.planned}   Completed: ${day.summary.completed}   Partial: ${day.summary.partial}   Not Completed: ${day.summary.notCompleted}   Estimated: ${mins(day.summary.estimatedMinutes)}   Actual: ${mins(day.summary.actualMinutes)}`,
        { size: 8.5, color: '#333333', gap: 2 });
      writeLine(doc,
        `Morning submitted at: ${fmtDateTime(day.morningSubmittedAt)}   |   Evening submitted at: ${fmtDateTime(day.eveningSubmittedAt)}`,
        { size: 8, color: '#666666', gap: 2 });
      if (day.isLateSubmission) {
        writeLine(doc, `Late submission${day.lateSubmissionReason ? ` - reason: ${day.lateSubmissionReason}` : ''}`, {
          size: 8, color: '#B45309', gap: 2,
        });
      }

      if (day.tasks.length === 0) {
        writeLine(doc, 'No tasks planned for this day.', { size: 8.5, color: '#666666', gap: 6 });
      }

      day.tasks.forEach((t, idx) => {
        writeLine(doc, `${idx + 1}. ${t.title}`, { x: 46, width: 509, size: 9, bold: true, gap: 1 });
        if (t.description) writeLine(doc, `Description: ${t.description}`, { x: 56, width: 499, size: 8.5, gap: 1 });
        writeLine(doc,
          `Priority: ${t.priority || '-'}${t.priorityTask ? ` (${t.priorityTask})` : ''}   Estimated: ${mins(t.estimatedMinutes)}${t.expectedCompletion ? `   Expected completion: ${t.expectedCompletion}` : ''}   Type: ${t.assignmentType}${t.assignedBy ? ` by ${t.assignedBy}` : ''}`,
          { x: 56, width: 499, size: 8, color: '#555555', gap: 1 });
        if (t.remarks) writeLine(doc, `Morning remarks: ${t.remarks}`, { x: 56, width: 499, size: 8, color: '#555555', gap: 1 });
        if (t.evening) {
          writeLine(doc,
            `Evening update: ${t.evening.status} (${t.evening.completionPercentage}%)   Actual time: ${mins(t.evening.actualMinutes)}`,
            { x: 56, width: 499, size: 8.5, bold: true, color: '#1E3A5F', gap: 1 });
          if (t.evening.completedTasksDetail) {
            writeLine(doc, `Work done: ${t.evening.completedTasksDetail}`, { x: 56, width: 499, size: 8.5, gap: 1 });
          }
          if (t.evening.remarks) writeLine(doc, `Evening remarks: ${t.evening.remarks}`, { x: 56, width: 499, size: 8, color: '#555555', gap: 1 });
        } else {
          writeLine(doc, 'Evening update: not submitted for this task', { x: 56, width: 499, size: 8, color: '#B91C1C', gap: 1 });
        }
        doc.y += 4;
      });

      if (day.morningRemarks) writeLine(doc, `Overall morning remarks: ${day.morningRemarks}`, { x: 46, width: 509, size: 8.5, gap: 2 });
      if (day.eveningRemarks) writeLine(doc, `Overall evening remarks: ${day.eveningRemarks}`, { x: 46, width: 509, size: 8.5, gap: 2 });

      day.reviews.forEach((rv) => {
        writeLine(doc,
          `Review (${rv.stage}): ${rv.action === 'approved' ? 'Approved' : 'Needs correction'}${rv.reviewedBy ? ` by ${rv.reviewedBy}` : ''} on ${fmtDateTime(rv.reviewedAt)}${rv.remark ? ` - ${rv.remark}` : ''}`,
          { x: 46, width: 509, size: 8, color: '#065F46', gap: 2 });
      });

      doc.y += 8;
    });

    doc.y += 6;
  });
}

// rows: per-employee summary array from reportAggregation.summarizeByEmployee
async function buildEmployeeSummaryPdf({ title, dateRangeLabel, rows, detailed = [] }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    drawHeader(doc, title, dateRangeLabel);
    let y = drawTableHeader(doc, doc.y);

    rows.forEach((r, i) => {
      if (y > 740) {
        doc.addPage();
        drawHeader(doc, title, dateRangeLabel);
        y = drawTableHeader(doc, doc.y);
      }
      y = drawTableRow(doc, y, {
        name: r.employee?.fullName || '-',
        dept: r.department?.name || '-',
        teamLead: r.teamLead?.fullName || '-',
        planned: r.totalPlannedTasks,
        completed: r.totalCompletedTasks,
        partial: r.totalPartialTasks,
        notDone: r.totalNotCompletedTasks,
        pct: `${r.overallCompletionPercentage}%`,
      }, i % 2 === 1);
    });

    // Summary section
    y += 20;
    if (y > 700) { doc.addPage(); drawHeader(doc, title, dateRangeLabel); y = doc.y; }
    const totalPlanned = rows.reduce((s, r) => s + r.totalPlannedTasks, 0);
    const totalCompleted = rows.reduce((s, r) => s + r.totalCompletedTasks, 0);
    const avgPct = rows.length
      ? Math.round((rows.reduce((s, r) => s + r.overallCompletionPercentage, 0) / rows.length) * 100) / 100
      : 0;

    doc.font('Helvetica-Bold').fontSize(10).fillColor('#1E3A5F').text('Summary', 40, y);
    doc.font('Helvetica').fontSize(9).fillColor('#000000');
    doc.text(`Employees: ${rows.length}`, 40, y + 16);
    doc.text(`Total Planned Tasks: ${totalPlanned}`, 40, y + 30);
    doc.text(`Total Completed Tasks: ${totalCompleted}`, 40, y + 44);
    doc.text(`Average Completion: ${avgPct}%`, 40, y + 58);

    drawDetailedSection(doc, detailed);

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      drawFooter(doc, i + 1);
    }

    doc.end();
  });
}

module.exports = { buildEmployeeSummaryPdf };
