export const newState = () => ({ version: 1, attempts: [], progress: {}, pending: [], settings: { newLimit: 8, quiet: false, think: false } });
export function migrate(data) {
  if (!data || ![0, 1].includes(data.version) || !Array.isArray(data.attempts)) throw new Error('記録の形式が正しくありません');
  const s = { ...newState(), ...data, version: 1, settings: { ...newState().settings, ...data.settings } };
  if (!s.progress || typeof s.progress !== 'object' || !Array.isArray(s.pending)) throw new Error('記録の形式が正しくありません');
  return s;
}
export const exportData = s => JSON.stringify(s, null, 2);
export const importData = text => migrate(JSON.parse(text));
export function localDay(date = new Date()) {
  const d = new Date(date); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDays(day, n) { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return localDay(d); }
export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}
export function shuffleWords(words, accept, random = Math.random) {
  const same = a => accept.some(b => JSON.stringify(a) === JSON.stringify(b));
  for (let i = 0; i < 20; i++) { const result = shuffle(words, random); if (!same(result)) return result; }
  for (let i = 0; i < words.length; i++) for (let j = i + 1; j < words.length; j++) {
    const result = [...words]; [result[i], result[j]] = [result[j], result[i]]; if (!same(result)) return result;
  }
  return [...words];
}
export function recordAnswer(state, question, attempt) {
  if (state.attempts.some(a => a.id === attempt.id)) return state;
  const day = localDay(attempt.date), old = state.progress[question.id];
  const first = !old || old.lastDay !== day;
  let progress = old ? { ...old } : { box: 0, firstAnswers: 0, errors: 0 };
  if (first) {
    const box = attempt.correct ? Math.min(5, old ? old.box + 1 : 1) : 0;
    progress = { ...progress, box, due: addDays(day, [0, 1, 3, 7, 14, 30][box]), lastDay: day, firstAnswers: progress.firstAnswers + 1, errors: progress.errors + Number(!attempt.correct), lastError: attempt.correct ? (progress.lastError || '') : day, rev: question.rev };
  }
  return { ...state, progress: { ...state.progress, [question.id]: progress }, attempts: [...state.attempts, { ...attempt, questionId: question.id, rev: question.rev, first }] };
}
export function reconcile(state, questions) {
  const reset = new Set(questions.filter(q => q.resetProgress && state.progress[q.id] && state.progress[q.id].rev < q.rev).map(q => q.id));
  const progress = Object.fromEntries(Object.entries(state.progress).filter(([id]) => !reset.has(id)));
  return { ...state, progress, attempts: state.attempts.filter(a => !reset.has(a.questionId)), pending: state.pending.filter(p => !reset.has(p.id)) };
}
export function weakness(p, day) {
  const recent = p.lastError ? Math.max(0, 1 - (Date.parse(day) - Date.parse(p.lastError)) / 86400000 / 30) : 0;
  return (p.errors + 1) / (p.firstAnswers + 2) + recent * 0.2;
}
export function selectQuestion(questions, state, day, newLimit = state.settings.newLimit) {
  const available = questions.filter(q => !q.retired), p = state.progress;
  const due = available.filter(q => p[q.id] && p[q.id].due <= day).sort((a, b) => p[a.id].due.localeCompare(p[b.id].due) || (p[b.id].lastError || '').localeCompare(p[a.id].lastError || ''));
  if (due.length) return due[0];
  const weak = available.filter(q => p[q.id] && p[q.id].errors > 0 && p[q.id].lastDay !== day).sort((a, b) => weakness(p[b.id], day) - weakness(p[a.id], day));
  if (weak.length) return weak[0];
  const introduced = new Set(state.attempts.filter(a => localDay(a.date) === day && a.first && !state.attempts.some(b => b.questionId === a.questionId && b.date < a.date)).map(a => a.questionId));
  return introduced.size < newLimit ? available.find(q => !p[q.id]) || null : null;
}
export function nextQuestion(questions, state, session, day) {
  const retry = state.pending.find(p => p.after <= session.count && !session.retried.includes(p.id) && questions.some(q => q.id === p.id && !q.retired));
  if (retry) return questions.find(q => q.id === retry.id);
  return selectQuestion(questions.filter(q => !session.seen.includes(q.id)), state, day);
}
