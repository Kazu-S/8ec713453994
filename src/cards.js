import { currentAttempts } from './learning.js';
export function introductoryCards(question, questions, cards, state) {
  if ((state.seenCardUnits || []).includes(question.unit)) return [];
  const unitIds = new Set(questions.filter(q => q.unit === question.unit).map(q => q.id));
  if (currentAttempts(state).some(a => unitIds.has(a.questionId))) return [];
  return cards.filter(card => card.unit === question.unit).slice(0, 2);
}

export function relatedCards(question, cards, correct) {
  if (correct || !Array.isArray(question.cards)) return [];
  return cards.filter(card => question.cards.includes(card.id));
}

export function lensStats(questions, cards, attempts) {
  const byId = new Map(cards.map(card => [card.id, card]));
  const byQuestion = new Map(questions.filter(q => !q.retired).map(q => [q.id, q]));
  const stats = new Map();
  for (const attempt of attempts.filter(a => a.first)) {
    const question = byQuestion.get(attempt.questionId);
    const lenses = new Set((question?.cards || []).map(id => byId.get(id)?.lens).filter(Boolean));
    for (const lens of lenses) {
      const stat = stats.get(lens) || { lens, correct: 0, total: 0 };
      stat.total++;
      stat.correct += Number(attempt.correct);
      stats.set(lens, stat);
    }
  }
  return [...stats.values()];
}
