import { newState, migrate, exportData, importData, reconcile, recordAnswer, shuffle, shuffleWords, nextQuestion, localDay, weakness, dailyGoalRemaining, dailyGoalDone, isPractice, currentAttempts } from './src/learning.js';
import { introductoryCards, relatedCards, lensStats } from './src/cards.js';
import { loadUnitNames, unitName } from './src/units.js';
import { progressLabel, sessionTotal } from './src/session.js';
import { createReport, formatReport, tokyoDay } from './src/report.js';
import { reportFile, canShareFile, shareFile, saveFile } from './src/share.js';

const root = document.querySelector('#app'), key = 'chu-anki-v1';
let currentPractice = false;
let shareSettings = {}, reportText = '', reportDate = '', reportOrigin = 'parent', finishMessage = '', pendingReport;
let state, questions, cards = [], unitNames = {}, session, current, isRetry = false, lastFeedback = '', selected = [], pool = [], answered = false, selectedChoice;
const names = { social: '社会', science: '理科', english: '英語' };
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button = (label, action, cls = '') => `<button class="${cls}" data-action="${action}">${esc(label)}</button>`;
const recordExplanation = '問題・選んだ答えや語順・正誤・日時を記録します。記録はこの端末の中に保存され、自分で送ったときだけ相手に届きます。報告にはこの端末のIDが入ります。送る前に全文を確認できます。';
function save(candidate = state) { localStorage.setItem(key, exportData(candidate)); }
function load() { const raw = localStorage.getItem(key); return raw ? migrate(JSON.parse(raw)) : newState(); }
function activeAttempts() { const ids = new Set(questions.filter(q => !q.retired).map(q => q.id)); return currentAttempts(state).filter(a => ids.has(a.questionId)); }
function showNotice(message) {
  const notice = document.querySelector('#notice');
  notice.textContent = message;
  clearTimeout(showNotice.timer);
  showNotice.timer = setTimeout(() => { notice.textContent = ''; }, 4000);
}
function home(message = '') {
  const today = localDay(), week = new Date(); week.setDate(week.getDate() - 6);
  const attempts = activeAttempts();
  const remaining = dailyGoalRemaining(questions, state, today);
  const goal = remaining ? `今日のノルマ：あと${remaining}問` : "今日のノルマ達成！";
  root.innerHTML = `<h2>今日も少しずつ</h2><div class="card"><p>${goal}</p><p>今日の回答：${attempts.filter(a => localDay(a.date) === today).length}問</p><p>この1週間：${attempts.filter(a => localDay(a.date) >= localDay(week)).length}問</p></div><label>科目<select id="subject"><option value="all">すべて</option>${Object.entries(names).map(([k,v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label>単元<select id="unit"><option value="all">すべて</option></select></label><div class="stack">${remaining ? button('始める', 'start', 'primary') : button('もっと解く（10問）', 'bonus', 'primary')}${button('保護者の方へ', 'parent')}${button('設定', 'settings')}</div>`;
  if (message) showNotice(message);
  const subject = root.querySelector('#subject'), unit = root.querySelector('#unit');
  subject.onchange = () => { const units = [...new Set(questions.filter(q => !q.retired && (subject.value === 'all' || q.subject === subject.value)).map(q => q.unit))]; unit.innerHTML = '<option value="all">すべて</option>' + units.map(u => `<option value="${esc(u)}">${esc(unitName(unitNames, u))}</option>`).join(''); };
  subject.onchange();
}
function start(bonus = false) {
  const subject = root.querySelector('#subject')?.value || session?.subject || 'all', unit = root.querySelector('#unit')?.value || session?.unit || 'all';
  if (bonus && !dailyGoalDone(questions, state, localDay())) return showNotice('今日のノルマを先に終えましょう。');
  session = { count: 0, seen: [], retried: [], bonus, subject, unit, day: localDay(), questions: questions.filter(q => (subject === 'all' || q.subject === subject) && (unit === 'all' || q.unit === unit)) };
  if (!nextQuestion(session.questions, { ...state, pending: state.pending.map(p => ({ ...p, after: 0 })) }, session, session.day)) return showNotice('この範囲には出せる問題がありません。');
  if (!shareSettings.confirmed) {
    root.innerHTML = `<h2>記録について</h2><p>${recordExplanation}</p>${button('わかった', bonus ? 'confirm-bonus' : 'confirm-start', 'primary')}${button('ホームへ', 'home')}`;
    return;
  }
  state.pending = state.pending.map(p => ({ ...p, after: 0 }));
  session.total = sessionTotal(session.questions, state, session.day, bonus);
  save();
  showNext();
}
function finish(message) {
  finishMessage = message;
  const bonusButton = dailyGoalDone(questions, state, localDay()) ? button('もっと解く（10問）', 'bonus') : '';
  root.innerHTML = `<h2>おつかれさま！</h2><p>${esc(message)}</p>${reportEntry(session?.lastAnswerDay, 'finish')}${bonusButton}${button('ホームへ', 'home', 'primary')}`;
}
function reportEntry(day, origin) {
  const has = day && state.attempts.some(a => tokyoDay(a.date) === day);
  return has ? button('今日の記録を送る', origin === 'parent' ? 'report-parent' : 'report-finish') : '<p>この日の記録はありません。</p>';
}
function reportPreview(day, origin) {
  if (!day || !state.attempts.some(a => tokyoDay(a.date) === day)) return showNotice('この日の記録はありません。');
  if (!shareSettings.confirmed) {
    pendingReport = { day, origin };
    root.innerHTML = `<h2>記録について</h2><p>${recordExplanation}</p>${button('わかった', 'confirm-report', 'primary')}${button('戻る', origin === 'parent' ? 'parent' : 'home')}`;
    return;
  }
  try {
    if (!shareSettings.learnerId) {
      const next = { ...shareSettings, learnerId: `lrn-${crypto.randomUUID()}` };
      localStorage.setItem('chu-anki-share-v1', JSON.stringify(next)); shareSettings = next;
    }
    const report = createReport({ attempts: state.attempts, questions, reportDate: day, generatedAt: new Date().toISOString(), reportId: `lr-${crypto.randomUUID()}`, learnerId: shareSettings.learnerId });
    if (!report.attempts.length) return showNotice('報告できる記録がありません。日時や問題を確認してください。');
    reportText = formatReport(report); reportDate = day; reportOrigin = origin;
    const file = reportFile(reportText, day);
    root.innerHTML = `<h2>送る内容</h2><p>宛先を確認してね</p><textarea id="report-text" aria-label="送る内容" readonly>${esc(reportText)}</textarea><div class="stack">${canShareFile(file) ? button('ファイルを添付して送る', 'report-share', 'primary') : '<p>この端末では添付できません。保存かコピーを使ってね。</p>'}${button('ファイルを保存', 'report-save')}${button('コピー', 'report-copy')}${button('戻る', 'report-back')}</div><p id="report-message" role="status" aria-live="polite"></p>`;
  } catch { showNotice('記録を確認してください。報告を作れませんでした。'); }
}
function showNext() {
  if (localDay() !== session.day) return finish('日付が変わりました');
  if (session.count >= 10) return finish('10問に取り組みました。');
  current = nextQuestion(session.questions, state, session, localDay());
  if (!current) return finish(session.bonus ? `${session.count}問に取り組みました。ここまでにしましょう。もう一度始めることもできます。` : `${session.count}問に取り組みました。今日の分は終わりです。`);
  const pending = state.pending.some(p => p.id === current.id);
  isRetry = pending;
  currentPractice = isPractice(current, state, session.day, session.bonus);
  session.total = sessionTotal(session.questions, state, session.day, session.bonus, session);
  session.seen.push(current.id); answered = false; selected = [];
  pool = current.type === 'order' ? shuffleWords(current.words, current.accept).map((word, id) => ({ word, id })) : shuffle(current.choices.map((word, id) => ({ word, id })));
  const intro = introductoryCards(current, questions, cards, state);
  if (intro.length) {
    state.seenCardUnits = [...(state.seenCardUnits || []), current.unit];
    save();
    return renderCards(intro, true);
  }
  renderQuestion(!state.settings.think);
}
function renderCards(items, intro = false) {
  const content = items.map(card => `<article class="card"><h3>${esc(card.title)}</h3><p>${esc(card.rule)}</p><p>${esc(card.example)}</p></article>`).join('');
  root.innerHTML = `<h2>見方カード</h2>${content}<div class="row">${intro ? button('始める', 'cards-start', 'primary') : button('閉じる', 'cards-close', 'primary')}</div>`;
}
// 単元名が科目名で始まる場合は、科目名を重ねて出さない。
function headingName(question) {
  const subject = names[question.subject], unit = unitName(unitNames, question.unit);
  return unit.startsWith(`${subject}：`) ? unit : `${subject}・${unit}`;
}
function renderQuestion(open = true, feedback = '') {
  root.innerHTML = `<p>${progressLabel(session.count, answered, session.total)}　${esc(headingName(current))}</p>${isRetry ? '<p class="retry-label">もう一度</p>' : ''}<h2>${esc(current.q)}</h2>${current.ja ? `<p>${esc(current.ja)}</p>` : ''}<div id="answers">${open ? answers() : button('候補を開く', 'open', 'primary')}</div>${feedback}<p>${button('ホームへ戻る', 'home')}</p>`;
}
function answers() {
  if (current.type === 'choice') {
    return `<div class="stack">${pool.map(x => {
      const correct = answered && x.id === current.answer;
      const wrong = answered && x.id === selectedChoice && !correct;
      const status = correct ? 'correct' : wrong ? 'wrong' : answered ? 'other' : '';
      const mark = correct ? '✓ ' : wrong ? '× ' : '';
      return `<button class="choice ${status}" data-choice="${x.id}" ${answered ? 'disabled' : ''}>${mark}${esc(x.word)}</button>`;
    }).join('')}</div>`;
  }
  return `<div class="selected-words">選んだ語：${selected.map(x => esc(x.word)).join(' ') || 'まだ選んでいません'}</div><div class="row word-pool">${pool.map(x => `<button data-word="${x.id}" ${answered ? 'disabled' : ''}>${esc(x.word)}</button>`).join('')}</div><div class="row"><button data-action="undo" ${answered ? 'disabled' : ''}>ひとつ戻す</button><button class="primary" data-action="submit" ${answered ? 'disabled' : ''}>答える</button></div>`;
}
function submit(correct) {
  if (answered) return; answered = true;
  const retry = isRetry;
  let candidate = recordAnswer(state, current, { id: crypto.randomUUID(), correct, date: new Date().toISOString(), bonus: session.bonus, practice: currentPractice, ...(shareSettings.confirmed ? (current.type === 'choice' ? { choice: selectedChoice } : { answerWords: selected.map(x => x.word) }) : {}) });
  if (retry) {
    session.retried.push(current.id);
    candidate.pending = candidate.pending.filter(p => p.id !== current.id);
  }
  if (!correct && !retry && !candidate.pending.some(p => p.id === current.id)) candidate.pending = [...candidate.pending, { id: current.id, after: session.count + 3, practice: currentPractice }];
  session.count++; try { save(candidate); state = candidate; session.lastAnswerDay = tokyoDay(candidate.attempts.at(-1).date); } catch { showNotice('保存できませんでした。'); }
  const correctText = current.type === 'choice' ? current.choices[current.answer] : current.accept.map(a => a.join(' ')).join(' / ');
  const links = relatedCards(current, cards, correct).map(card => `<button data-card="${esc(card.id)}">${esc(card.title)}</button>`).join('');
  lastFeedback = `<div class="card feedback"><strong>${correct ? '正解！' : 'もう一度確認しよう'}</strong><p>正解：${esc(correctText)}</p><p>${esc(current.why)}</p>${links ? `<p>この見方で考えよう</p><div class="stack">${links}</div>` : ''}</div>${button('次へ', 'next', 'primary next-action')}`;
  renderQuestion(true, lastFeedback);
}
function parent() {
  const attempts = activeAttempts().filter(a => a.first && !a.practice), units = [...new Set(questions.filter(q => !q.retired).map(q => q.unit))];
  const stats = units.map(u => { const ids = new Set(questions.filter(q => q.unit === u && !q.retired).map(q => q.id)), a = attempts.filter(x => ids.has(x.questionId)); return `<li>${esc(unitName(unitNames, u))}：${a.filter(x => x.correct).length} / ${a.length}問</li>`; }).join('');
  const lenses = lensStats(questions, cards, attempts).map(s => `<li>${esc(s.lens)}：${s.correct} / ${s.total}問</li>`).join('');
  const whyIds = new Set(questions.filter(q => !q.retired && q.kind === 'why').map(q => q.id));
  const whyAttempts = attempts.filter(a => whyIds.has(a.questionId));
  const whyCorrect = whyAttempts.filter(a => a.correct).length;
  const whyRate = whyAttempts.length ? `${Math.round(100 * whyCorrect / whyAttempts.length)}%` : '記録なし';
  const weak = questions.filter(q => !q.retired && state.progress[q.id]?.errors).sort((a,b) => weakness(state.progress[b.id], localDay()) - weakness(state.progress[a.id], localDay()));
  const due = questions.filter(q => !q.retired && state.progress[q.id]).sort((a,b) => state.progress[a.id].due.localeCompare(state.progress[b.id].due));
  root.innerHTML = `<h2>保護者の方へ</h2><div class="card"><p>今日もっと解いた数：${activeAttempts().filter(a => a.bonus && localDay(a.date) === localDay()).length}問</p><h3>単元ごとの初回正答数 / 出題数</h3><ul>${stats}</ul><h3>見方ごとの初回正答数 / 出題数</h3><ul>${lenses || '<li>まだありません</li>'}</ul><h3>「なぜ」問題の初回正答率</h3><p>${whyRate}（${whyCorrect} / ${whyAttempts.length}問）</p><h3>苦手な問題</h3><ul>${weak.map(q => `<li>${esc(q.q)}</li>`).join('') || '<li>まだありません</li>'}</ul><h3>次に復習する内容</h3><ul>${due.slice(0, 5).map(q => `<li>${esc(state.progress[q.id].due)}：${esc(q.q)}</li>`).join('') || '<li>まだありません</li>'}</ul></div><h3>記録をコピーして保存する</h3><p>この記録をコピーし、安全な場所に保存してください。</p><textarea id="backup" aria-label="保存する記録" readonly>${esc(exportData(state))}</textarea><div class="row">${button('コピー', 'copy')}</div><h3>保存した記録を戻す（貼り付け／ファイル）</h3><p>保存した記録を貼り付けるか、JSONファイルを選んでください。現在の記録は置き換わります。</p><label>保存した記録を貼り付ける<textarea id="restore"></textarea></label>${button('貼り付けた記録を読み込む', 'import')}<label>保存したファイルを読み込む<input type="file" id="file" accept="application/json,.json"></label><p id="message" role="status" aria-live="polite"></p>${button('ホームへ', 'home')}`;
  root.innerHTML = root.innerHTML.replace('<h2>保護者の方へ</h2>', `<h2>保護者の方へ</h2><label>報告する日（日本時間）<input type="date" id="report-date" value="${tokyoDay()}"></label><div id="report-entry">${reportEntry(tokyoDay(), 'parent')}</div>${shareSettings.learnerId ? `<p>学習者ID：${esc(shareSettings.learnerId)}</p>` : ''}`);
  root.querySelector('#report-date').onchange = e => { root.querySelector('#report-entry').innerHTML = reportEntry(e.target.value, 'parent'); };
  root.querySelector('[data-action="home"]').textContent = 'ホームへ戻る';
  root.querySelector('#file').onchange = async e => { try { const text = await e.target.files[0].text(); const candidate = reconcile(importData(text), questions); save(candidate); state = candidate; parent(); root.querySelector('#message').textContent = '読み込みました。'; } catch { root.querySelector('#message').textContent = '読み込めませんでした。'; } };
}
function settings() {
  root.innerHTML = `<h2>設定</h2><label>1日の新しい問題の上限（0〜20）<input type="number" id="limit" min="0" max="20" value="${state.settings.newLimit}"></label><label class="check-row"><input type="checkbox" id="quiet" ${state.settings.quiet ? 'checked' : ''}> 動き・音をオフ</label><label class="check-row"><input type="checkbox" id="think" ${state.settings.think ? 'checked' : ''}> 先に心の中で答える</label><div class="row">${button('保存', 'save-settings', 'primary')}${button('ホームへ戻る', 'home')}</div>`;
}
root.addEventListener('click', async e => {
  const target = e.target.closest('button'); if (!target) return;
  if (target.dataset.card !== undefined) {
    const card = cards.find(item => item.id === target.dataset.card);
    if (card) renderCards([card]);
    return;
  }
  if (target.dataset.choice !== undefined) {
    selectedChoice = Number(target.dataset.choice);
    return submit(selectedChoice === current.answer);
  }
  if (target.dataset.word !== undefined) { const index = pool.findIndex(x => x.id === Number(target.dataset.word)); selected.push(...pool.splice(index, 1)); return renderQuestion(); }
  switch (target.dataset.action) {
    case 'confirm-start': case 'confirm-bonus': try { const next = { ...shareSettings, confirmed: true }; localStorage.setItem('chu-anki-share-v1', JSON.stringify(next)); shareSettings = next; start(target.dataset.action === 'confirm-bonus'); } catch { showNotice('保存できませんでした。'); } break;
    case 'confirm-report': try { const next = { ...shareSettings, confirmed: true }; localStorage.setItem('chu-anki-share-v1', JSON.stringify(next)); shareSettings = next; reportPreview(pendingReport.day, pendingReport.origin); } catch { showNotice('保存できませんでした。'); } break;
    case 'report-parent': reportPreview(root.querySelector('#report-date').value, 'parent'); break;
    case 'report-finish': reportPreview(session?.lastAnswerDay, 'finish'); break;
    case 'report-back': reportOrigin === 'parent' ? parent() : finish(finishMessage); break;
    case 'report-share': try { await shareFile(reportFile(reportText, reportDate)); } catch (error) { if (error.name !== 'AbortError') root.querySelector('#report-message').textContent = '添付できませんでした。保存かコピーを使ってね。'; } break;
    case 'report-save': try { saveFile(reportFile(reportText, reportDate)); } catch { root.querySelector('#report-message').textContent = '保存できませんでした。コピーを使ってね。'; } break;
    case 'report-copy': try { await navigator.clipboard.writeText(reportText); root.querySelector('#report-message').textContent = 'コピーしました'; } catch { const text = root.querySelector('#report-text'); text.focus(); text.select(); root.querySelector('#report-message').textContent = '長押ししてコピーしてね。'; } break;
    case 'cards-start': renderQuestion(!state.settings.think); break;
    case 'cards-close': renderQuestion(true, lastFeedback); break;
    case 'home': home(); break; case 'start': start(); break; case 'bonus': start(true); break; case 'next': showNext(); break; case 'parent': parent(); break; case 'settings': settings(); break; case 'open': renderQuestion(); break;
    case 'undo': if (selected.length) pool.push(selected.pop()); renderQuestion(); break;
    case 'submit': if (selected.length === current.words.length) submit(current.accept.some(a => JSON.stringify(a) === JSON.stringify(selected.map(x => x.word)))); break;
    case 'save-settings': { const value = Number(root.querySelector('#limit').value); state.settings = { newLimit: Number.isInteger(value) ? Math.max(0, Math.min(20, value)) : 8, quiet: root.querySelector('#quiet').checked, think: root.querySelector('#think').checked }; save(); home('保存しました'); break; }
    case 'copy': try { await navigator.clipboard.writeText(root.querySelector('#backup').value); root.querySelector('#message').textContent = 'コピーしました'; } catch { root.querySelector('#backup').focus(); root.querySelector('#backup').select(); root.querySelector('#message').textContent = 'コピーできませんでした。テキストを長押ししてコピーしてください'; } break;
    case 'import': try { const candidate = reconcile(importData(root.querySelector('#restore').value), questions); save(candidate); state = candidate; parent(); root.querySelector('#message').textContent = '読み込みました。'; } catch { root.querySelector('#message').textContent = '読み込めませんでした。'; } break;
  }
});
try {
  state = load(); try { shareSettings = JSON.parse(localStorage.getItem('chu-anki-share-v1')) || {}; } catch { shareSettings = {}; } const manifest = await (await fetch('./data/manifest.json')).json();
  questions = (await Promise.all(manifest.map(async file => { const response = await fetch(`./${file}`); if (!response.ok) throw new Error(); return response.json(); }))).flat();
  try {
    const response = await fetch('./data/cards/index.json');
    if (response.ok) {
      const files = await response.json();
      if (Array.isArray(files)) {
        const groups = await Promise.all(files.map(async file => {
          const cardResponse = await fetch(`./${file}`);
          return cardResponse.ok ? cardResponse.json() : [];
        }));
        cards = groups.flat();
      }
    }
  } catch { cards = []; }
  unitNames = await loadUnitNames();
  state = reconcile(state, questions); save(); home();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
} catch { root.textContent = 'データまたは記録を読み込めませんでした。接続や保存状態を確認してください。'; }
