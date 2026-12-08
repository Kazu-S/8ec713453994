import { APP_VERSION } from './version.js';

export function tokyoDay(date) {
  if (arguments.length === 0) date = new Date();
  if (!(date instanceof Date) && (typeof date !== 'string' || !date.trim())) return null;
  const value = new Date(date);
  if (!Number.isFinite(value.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
}

export function createReport({ attempts, questions, reportDate, generatedAt, reportId, learnerId }) {
  const lookup = new Map(questions.map(q => [q.id, q]));
  const seen = new Set();
  const rows = attempts.filter(a => tokyoDay(a.date) === reportDate && lookup.has(a.questionId) && Date.parse(a.date) <= Date.parse(generatedAt)).map(a => {
    if (seen.has(a.id)) throw new Error('回答IDが重複しています');
    seen.add(a.id);
    return { id: a.id, questionId: a.questionId, rev: a.rev, answeredAt: a.date, correct: a.correct, first: a.first, practice: a.practice ?? null, bonus: a.bonus ?? null, choice: a.choice ?? null, answerWords: a.answerWords ?? null };
  }).sort((a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt) || a.id.localeCompare(b.id));
  const info = {}, bySubject = {};
  for (const a of rows) {
    const q = lookup.get(a.questionId);
    info[q.id] = { subject: q.subject, unit: q.unit, type: q.type, kind: q.kind ?? null, currentRev: q.rev, retired: !!q.retired };
    const s = bySubject[q.subject] ||= { attempts: 0, firstAttempts: 0, firstCorrect: 0 };
    s.attempts++; s.firstAttempts += Number(a.first); s.firstCorrect += Number(a.first && a.correct);
  }
  return { schemaVersion: 1, messageType: 'LEARNING_REPORT', reportId, learnerId, reportDate, timezone: 'Asia/Tokyo', generatedAt, appVersion: APP_VERSION, scope: { kind: 'daily-snapshot', basis: 'device-current' }, summary: { attemptCount: rows.length, distinctQuestionCount: Object.keys(info).length, firstAttemptCount: rows.filter(a => a.first).length, firstCorrectCount: rows.filter(a => a.first && a.correct).length, practiceCount: rows.filter(a => a.practice).length, bonusCount: rows.filter(a => a.bonus).length, firstAnsweredAt: rows[0]?.answeredAt ?? null, lastAnsweredAt: rows.at(-1)?.answeredAt ?? null, bySubject }, questions: info, attempts: rows };
}

export function formatReport(report) {
  const json = JSON.stringify(report, null, 2);
  return `まいにち暗記の記録（${report.reportDate}、日本時間）\n回答：${report.summary.attemptCount}問（問題は${report.summary.distinctQuestionCount}種類）\nその日最初の回答：${report.summary.firstAttemptCount}問中 ${report.summary.firstCorrectCount}問正解\n※ この端末に残っている記録だけをまとめています。\n\n----- MAINICHI-ANKI-JSON-BEGIN -----\n${json}\n----- MAINICHI-ANKI-JSON-END -----`;
}
