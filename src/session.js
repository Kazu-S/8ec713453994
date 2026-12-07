import { nextQuestion, recordAnswer, selectBonus } from './learning.js';

export function progressLabel(count, answered, total) {
  const number = count + (answered ? 0 : 1);
  return total === null ? `${number}問目` : `${number} / ${total}`;
}

export function sessionTotal(questions, state, day, bonus = false, currentSession = null) {
  const session = currentSession ? { ...currentSession, seen: [...currentSession.seen], retried: [...currentSession.retried] } : { count: 0, seen: [], retried: [], bonus };
  let simulated = {
    ...state,
    pending: state.pending.map(item => ({ ...item, after: currentSession ? item.after : 0 }))
  };
  while (session.count < 10) {
    const question = nextQuestion(questions, simulated, session, day);
    if (!question) return session.count;
    const pending = simulated.pending.find(item => item.id === question.id);
    const practice = pending ? !!pending.practice : !!(session.bonus && selectBonus([question], simulated, day)?.practice);
    if (pending) {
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
      date: `${day}T12:00:00`,
      practice,
      bonus: !!session.bonus
    });
    session.count++;
  }
  return 10;
}
