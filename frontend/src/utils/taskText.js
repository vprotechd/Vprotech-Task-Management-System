/*
 * Helpers for the single-column "Task 1: ..., Task 2: ..." morning task entry.
 * All morning tasks of a person for a day are kept as ONE multi-line text,
 * one numbered task per line.
 */

/* Matches an existing "Task 3:" / "Task 3." / "Task 3)" / "Task 3 -" prefix. */
const TASK_PREFIX = /^\s*task\s*\d+\s*[:.)\-]\s*/i;

/* Cleans the text and (re)numbers every non-empty line as "Task N: ...". */
export function normalizeTaskText(text) {
  const items = String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(TASK_PREFIX, '').trim())
    .filter(Boolean);

  return items.map((item, i) => `Task ${i + 1}: ${item}`).join('\n');
}

/* Number of numbered tasks inside the text. */
export function countTasks(text) {
  const normalized = normalizeTaskText(text);
  return normalized ? normalized.split('\n').length : 0;
}

/* Joins several task texts into one correctly numbered text. */
export function joinTaskTexts(texts) {
  return normalizeTaskText((texts || []).filter(Boolean).join('\n'));
}

/*
 * Textarea helpers: pre-fill "Task 1: " on first focus and insert the next
 * "Task N: " prefix when Enter is pressed at the end of the text.
 * Shift+Enter keeps the normal new-line behaviour.
 */
export function handleTaskFocus(e, setText) {
  if (!e.target.readOnly && !String(e.target.value || '').trim()) {
    setText('Task 1: ');
  }
}

export function handleTaskKeyDown(e, setText) {
  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent?.isComposing) return;

  const el = e.target;
  if (el.readOnly) return;

  const value = String(el.value || '');
  const atEnd = el.selectionStart === value.length && el.selectionEnd === value.length;
  if (!atEnd) return;

  e.preventDefault();

  const lastLine = value.split('\n').pop() || '';
  /* Do not stack empty numbered lines. */
  if (!lastLine.replace(TASK_PREFIX, '').trim()) return;

  const next = `${value.replace(/\s+$/, '')}\nTask ${countTasks(value) + 1}: `;
  setText(next);

  requestAnimationFrame(() => {
    try {
      el.focus();
      el.setSelectionRange(next.length, next.length);
    } catch {
      /* ignore */
    }
  });
}
