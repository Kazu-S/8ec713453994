export const newState = () => ({ version: 1, attempts: [], progress: {}, pending: [], settings: { newLimit: 8, quiet: false, think: false } });
export function migrate(data) {
  if (!data || ![0, 1].includes(data.version) || !Array.isArray(data.attempts)) throw new Error('記録の形式が正しくありません');
  const ids = new Set();
  for (const a of data.attempts) { if (!a || typeof a.id !== "string" || !a.id || ids.has(a.id)) throw new Error("記録の形式が正しくありません"); ids.add(a.id); }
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
  if (attempt.practice) {
    const tomorrow = addDays(day, 1);
    if (!attempt.correct && old && old.due > tomorrow) progress.due = tomorrow;
  } else if (first) {
    const box = attempt.correct ? Math.min(5, old ? old.box + 1 : 1) : 0;
    progress = { ...progress, box, due: addDays(day, [0, 1, 3, 7, 14, 30][box]), lastDay: day, firstAnswers: progress.firstAnswers + 1, errors: progress.errors + Number(!attempt.correct), lastError: attempt.correct ? (progress.lastError || '') : day, rev: question.rev };
  }
  return { ...state, progress: { ...state.progress, [question.id]: progress }, attempts: [...state.attempts, { ...attempt, questionId: question.id, rev: question.rev, first: !attempt.practice && first }] };
}
export function reconcile(state, questions) {
  const reset = new Set(questions.filter(q => q.resetProgress && state.progress[q.id] && state.progress[q.id].rev < q.rev).map(q => q.id));
  const progress = Object.fromEntries(Object.entries(state.progress).filter(([id]) => !reset.has(id)));
  const resetRevs = { ...state.resetRevs };
  for (const q of questions) if (reset.has(q.id)) resetRevs[q.id] = q.rev;
  return { ...state, progress, resetRevs, pending: state.pending.filter(p => !reset.has(p.id)) };
}
export function currentAttempts(state) { return state.attempts.filter(a => typeof a.date === 'string' && a.date.trim() && Number.isFinite(Date.parse(a.date)) && (!state.resetRevs?.[a.questionId] || (a.rev || 0) >= state.resetRevs[a.questionId])); }
export function weakness(p, day) {
  const recent = p.lastError ? Math.max(0, 1 - (Date.parse(day) - Date.parse(p.lastError)) / 86400000 / 30) : 0;
  return (p.errors + 1) / (p.firstAnswers + 2) + recent * 0.2;
}
function dueQuestions(questions, progress, day) {
  return questions.filter(q => progress[q.id] && progress[q.id].lastDay !== day && progress[q.id].due <= day)
    .sort((a, b) => progress[a.id].due.localeCompare(progress[b.id].due) || (progress[b.id].lastError || '').localeCompare(progress[a.id].lastError || ''));
}
export function selectQuestion(questions, state, day, newLimit = state.settings.newLimit) {
  const available = questions.filter(q => !q.retired), p = state.progress;
  const due = dueQuestions(available, p, day);
  if (due.length) return due[0];
  const introduced = introducedToday(state, day);
  return introduced.size < newLimit ? available.find(q => !p[q.id]) || null : null;
}
export function introducedToday(state, day) {
  const attempts = currentAttempts(state);
  return new Set(attempts.filter(a => a.first && localDay(a.date) === day &&
    !attempts.some(b => b.questionId === a.questionId && b.date < a.date)).map(a => a.questionId));
}
export function dailyGoalRemaining(questions, state, day) {
  const active = new Set(questions.filter(q => !q.retired).map(q => q.id));
  return Math.max(0, 10 - currentAttempts(state).filter(a => active.has(a.questionId) && localDay(a.date) === day).length);
}
export function dailyGoalDone(questions, state, day) {
  return dailyGoalRemaining(questions, state, day) === 0;
}
export function selectBonus(questions, state, day) {
  const available = questions.filter(q => !q.retired);
  const today = currentAttempts(state).filter(a => localDay(a.date) === day);
  const unresolved = available.find(q => today.some(a => a.questionId === q.id && !a.correct && !a.practice) &&
    !today.some(a => a.questionId === q.id && a.correct));
  if (unresolved) return { question: unresolved, practice: false };
  const untouched = q => state.progress[q.id]?.lastDay !== day && !today.some(a => a.questionId === q.id);
  const due = dueQuestions(available, state.progress, day);
  if (due.length) return { question: due[0], practice: false };
  if (introducedToday(state, day).size < state.settings.newLimit * 2) {
    const fresh = available.find(q => !state.progress[q.id]);
    if (fresh) return { question: fresh, practice: false };
  }
  const learned = available.filter(q => state.progress[q.id] && untouched(q))
    .sort((a, b) => (state.progress[a.id].lastDay || "").localeCompare(state.progress[b.id].lastDay || ""));
  if (learned.length) return { question: learned[0], practice: true };
  if (state.settings.newLimit > 0) {
    const fresh = available.find(q => !state.progress[q.id]);
    if (fresh) return { question: fresh, practice: false };
  }
  const lastAnswer = q => today.filter(a => a.questionId === q.id).reduce((latest, a) => a.date > latest ? a.date : latest, "");
  const answered = available.filter(q => state.progress[q.id] && today.some(a => a.questionId === q.id))
    .sort((a, b) => lastAnswer(a).localeCompare(lastAnswer(b)));
  return answered.length ? { question: answered[0], practice: true } : null;
}
export function isPractice(question, state, day, bonus) {
  const pending = state.pending.find(p => p.id === question.id);
  if (pending) {
    const progress = state.progress[question.id];
    return !!pending.practice && !(progress && progress.due <= day && progress.lastDay !== day);
  }
  return !!((bonus || !selectQuestion([question], state, day)) && selectBonus([question], state, day)?.practice);
}
export function nextQuestion(questions, state, session, day) {
  const retry = state.pending.find(p => p.after <= session.count && !session.retried.includes(p.id) && questions.some(q => q.id === p.id && !q.retired));
  if (retry) return questions.find(q => q.id === retry.id);
  const available = questions.filter(q => !session.seen.includes(q.id) && !state.pending.some(p => p.id === q.id));
  if (session.bonus) return selectBonus(available, state, day)?.question || null;
  return selectQuestion(available, state, day) || selectBonus(available, state, day)?.question || null;
}
