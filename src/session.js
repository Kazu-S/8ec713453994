import { nextQuestion, recordAnswer } from './learning.js';

export function progressLabel(count, answered, total) {
  const number = count + (answered ? 0 : 1);
  return total === null ? `${number}問目` : `${number} / ${total}`;
}

export function sessionTotal(questions, state, day) {
  const session = { count: 0, seen: [], retried: [] };
  let simulated = {
    ...state,
    pending: state.pending.map(item => ({ ...item, after: 0 }))
  };
  while (session.count < 10) {
    const question = nextQuestion(questions, simulated, session, day);
    if (!question) return null;
    if (simulated.pending.some(item => item.id === question.id)) {
      session.retried.push(question.id);
      simulated = {
        ...simulated,
        pending: simulated.pending.filter(item => item.id !== question.id)
      };
    }
    session.seen.push(question.id);
    simulated = recordAnswer(simulated, question, {
      id: Symbol('simulation'),
      correct: true,
      date: `${day}T12:00:00`
    });
    session.count++;
  }
  return 10;
}
