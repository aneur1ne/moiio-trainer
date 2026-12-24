// ================== ОБЩЕЕ ==================

const $ = id => document.getElementById(id);

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function prepareQuestion(q) {
  if (q.type === "single" || q.type === "multiple") {
    const order = shuffle(q.options.map((_, i) => i));
    const newOptions = order.map(i => q.options[i]);
    const newCorrect = q.correct.map(c => order.indexOf(c));
    return { ...q, options: newOptions, correct: newCorrect };
  }
  if (q.type === "match") {
    const rightOrder = shuffle(q.right.map((_, i) => i));
    const newRight = rightOrder.map(i => q.right[i]);
    const newCorrect = q.correct.map(c => rightOrder.indexOf(c));
    return { ...q, right: newRight, correct: newCorrect };
  }
  return { ...q };
}

// ================== ХРАНИЛИЩА ==================

const MISTAKES_KEY = "moiio_mistakes_v1";
const DRAFT_KEY = "moiio_learn_draft_v1";

let mode = null;      // "learn" | "test" | "mistakes"
let pool = [];
let current = 0;
let score = 0;
let answered = false;
let mistakes = loadMistakes();
let userAnswers = [];

// черновик обучения:
// { ids: [...], current: number, answers: [...], answeredFlags: [...], score: number }
let draft = loadDraft();

function loadMistakes() {
  try {
    const raw = localStorage.getItem(MISTAKES_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch { return new Set(); }
}
function saveMistakes() {
  localStorage.setItem(MISTAKES_KEY, JSON.stringify([...mistakes]));
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function saveDraft() {
  if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  else localStorage.removeItem(DRAFT_KEY);
}

// ================== МЕНЮ ==================

function showMenu() {
  $("menu").hidden = false;
  $("learn-setup").hidden = true;
  $("quiz").hidden = true;
  $("result").hidden = true;
  $("progress").textContent = "";

  const n = mistakes.size;
  $("mistakes-info").textContent = n > 0
    ? `Вопросов для работы над ошибками: ${n}`
    : "Ошибок пока нет.";

  // Кнопка «Продолжить обучение»
  if (draft) {
    $("continue-learn").hidden = false;
    $("continue-learn").textContent =
      `Продолжить обучение (вопрос ${draft.current + 1} из ${draft.ids.length})`;
  } else {
    $("continue-learn").hidden = true;
  }
}

// ================== ОБУЧЕНИЕ ==================

function openLearnSetup() {
  $("menu").hidden = true;
  $("learn-setup").hidden = false;
  $("quiz").hidden = true;
  $("result").hidden = true;
  $("progress").textContent = "";
}

function isYesNo(q) {
  return q.type === "single" &&
    Array.isArray(q.options) &&
    q.options.length === 2 &&
    q.options.includes("Да") &&
    q.options.includes("Нет");
}

function startLearn() {
  const type = $("learn-type").value;         // all | yesno | other
  let count = Number($("learn-count").value) || 10;

  let list = [...QUESTIONS];
  if (type === "yesno") list = list.filter(isYesNo);
  if (type === "other") list = list.filter(q => !isYesNo(q));

  if (list.length === 0) {
    alert("Нет вопросов выбранного типа.");
    return;
  }
  if (count > list.length) count = list.length;
  if (count < 1) count = 1;

  list = shuffle(list).slice(0, count);

  pool = list.map(prepareQuestion);
  current = 0;
  score = 0;
  answered = false;
  userAnswers = new Array(pool.length).fill(null);

  draft = {
    ids: pool.map(q => q.id),
    current: 0,
    answers: new Array(pool.length).fill(null),
    answeredFlags: new Array(pool.length).fill(false),
    score: 0
  };
  saveDraft();

  mode = "learn";
  $("learn-setup").hidden = true;
  $("menu").hidden = true;
  $("quiz").hidden = false;
  $("result").hidden = true;
  $("learn-controls").hidden = false;
  $("test-controls").hidden = true;
  render();
}

function continueLearn() {
  if (!draft) return;

  // Восстанавливаем вопросы по id
  const byId = new Map(QUESTIONS.map(q => [q.id, q]));
  pool = draft.ids.map(id => byId.get(id)).filter(Boolean).map(prepareQuestion);
  current = draft.current;
  score = draft.score || 0;
  answered = false;
  userAnswers = draft.answers || new Array(pool.length).fill(null);

  mode = "learn";
  $("menu").hidden = true;
  $("learn-setup").hidden = true;
  $("result").hidden = true;
  $("quiz").hidden = false;
  $("learn-controls").hidden = false;
  $("test-controls").hidden = true;

  render();

  // если вопрос уже был отвечен в черновике — восстановим состояние
  if (draft.answeredFlags && draft.answeredFlags[current]) {
    answered = true;
    highlightCorrect(pool[current]);
    showFeedback(
      isCorrectForLearn(pool[current], userAnswers[current]),
      pool[current]
    );
    $("check-btn").disabled = true;
    $("next-btn").hidden = false;
  }
}

function saveLearnProgress() {
  if (!draft) return;
  draft.current = current;
  draft.answers = userAnswers;
  draft.score = score;
  // answeredFlags
  draft.answeredFlags = draft.answeredFlags || new Array(pool.length).fill(false);
  draft.answeredFlags[current] = answered;
  saveDraft();
}

// ================== РЕНДЕР ==================

function render() {
  const q = pool[current];
  $("progress").textContent = `Вопрос ${current + 1} из ${pool.length}`;
  $("question-text").textContent = q.text;
  $("feedback").textContent = "";
  $("feedback").className = "";

  const box = $("answers");
  box.innerHTML = "";

  if (mode === "test") renderTestQuestion(q, box);
  else renderLearnQuestion(q, box);
}

function renderLearnQuestion(q, box) {
  answered = false;
  $("next-btn").hidden = true;
  $("check-btn").disabled = false;

  if (q.type === "single") {
    q.options.forEach((opt, i) => {
      const div = document.createElement("label");
      div.className = "option";
      div.innerHTML = `<input type="radio" name="ans" value="${i}"> ${opt}`;
      div.onclick = () => {
        box.querySelectorAll(".option").forEach(o => o.classList.remove("selected"));
        div.classList.add("selected");
      };
      box.appendChild(div);
    });
  }

  if (q.type === "multiple") {
    q.options.forEach((opt, i) => {
      const div = document.createElement("label");
      div.className = "option";
      div.innerHTML = `<input type="checkbox" value="${i}"> ${opt}`;
      div.onclick = () => div.classList.toggle("selected");
      box.appendChild(div);
    });
  }

  if (q.type === "number") {
    const inp = document.createElement("input");
    inp.type = "text";
    inp.id = "number-input";
    inp.placeholder = "Введите число";
    box.appendChild(inp);
  }

  if (q.type === "match") {
    q.left.forEach((item, i) => {
      const row = document.createElement("div");
      row.className = "match-row";
      const label = document.createElement("span");
      label.textContent = `${item} →`;
      const sel = document.createElement("select");
      sel.dataset.index = i;
      sel.innerHTML = `<option value="">— выберите —</option>` +
        q.right.map((r, j) => `<option value="${j}">${r}</option>`).join("");
      row.appendChild(label);
      row.appendChild(sel);
      box.appendChild(row);
    });
  }
}

function renderTestQuestion(q, box) {
  const saved = userAnswers[current];

  if (q.type === "single") {
    q.options.forEach((opt, i) => {
      const div = document.createElement("label");
      div.className = "option";
      const checked = saved === i ? "checked" : "";
      div.innerHTML = `<input type="radio" name="ans" value="${i}" ${checked}> ${opt}`;
      if (saved === i) div.classList.add("selected");
      div.onclick = () => {
        userAnswers[current] = i;
        box.querySelectorAll(".option").forEach(o => o.classList.remove("selected"));
        div.classList.add("selected");
      };
      box.appendChild(div);
    });
  }

  if (q.type === "multiple") {
    const savedArr = Array.isArray(saved) ? saved : [];
    q.options.forEach((opt, i) => {
      const div = document.createElement("label");
      div.className = "option";
      const checked = savedArr.includes(i) ? "checked" : "";
      div.innerHTML = `<input type="checkbox" value="${i}" ${checked}> ${opt}`;
      if (savedArr.includes(i)) div.classList.add("selected");
      div.onclick = () => {
        setTimeout(() => {
          const chosen = [...box.querySelectorAll("input:checked")].map(x => Number(x.value));
          userAnswers[current] = chosen;
          box.querySelectorAll(".option").forEach(o => {
            o.classList.toggle("selected", o.querySelector("input").checked);
          });
        }, 0);
      };
      box.appendChild(div);
    });
  }

  if (q.type === "number") {
    const inp = document.createElement("input");
    inp.type = "text";
    inp.id = "number-input";
    inp.placeholder = "Введите число";
    inp.value = saved !== null && saved !== undefined ? saved : "";
    inp.oninput = () => { userAnswers[current] = inp.value; };
    box.appendChild(inp);
  }

  if (q.type === "match") {
    q.left.forEach((item, i) => {
      const row = document.createElement("div");
      row.className = "match-row";
      const label = document.createElement("span");
      label.textContent = `${item} →`;
      const sel = document.createElement("select");
      sel.dataset.index = i;
      sel.innerHTML = `<option value="">— выберите —</option>` +
        q.right.map((r, j) => `<option value="${j}">${r}</option>`).join("");
      if (Array.isArray(saved) && saved[i] !== undefined && saved[i] !== null) {
        sel.value = saved[i];
      }
      sel.onchange = () => {
        const selects = [...box.querySelectorAll(".match-row select")];
        userAnswers[current] = selects.map(s => s.value === "" ? null : Number(s.value));
      };
      row.appendChild(label);
      row.appendChild(sel);
      box.appendChild(row);
    });
  }

  $("prev-btn").disabled = current === 0;
  $("next-test-btn").textContent =
    current === pool.length - 1 ? "Завершить тест" : "Следующий →";
}

// ================== ПРОВЕРКА ==================

function readLearnAnswer(q) {
  if (q.type === "single") {
    const chosen = document.querySelector('input[name="ans"]:checked');
    return chosen ? Number(chosen.value) : null;
  }
  if (q.type === "multiple") {
    return [...document.querySelectorAll('#answers input:checked')].map(i => Number(i.value)).sort();
  }
  if (q.type === "number") {
    const val = $("number-input").value.replace(",", ".").trim();
    return val === "" ? null : Number(val);
  }
  if (q.type === "match") {
    const selects = [...document.querySelectorAll(".match-row select")];
    return selects.map(s => s.value === "" ? null : Number(s.value));
  }
  return null;
}

function isCorrectForLearn(q, ans) {
  if (ans === null || ans === undefined) return false;
  if (q.type === "single") return Number(ans) === q.correct[0];
  if (q.type === "multiple") {
    const a = [...ans].map(Number).sort();
    const c = [...q.correct].map(Number).sort();
    return JSON.stringify(a) === JSON.stringify(c);
  }
  if (q.type === "number") return Math.abs(Number(ans) - Number(q.correct)) < 1e-6;
  if (q.type === "match") return q.correct.every((c, i) => Number(ans[i]) === Number(c));
  return false;
}

function checkAnswer() {
  if (answered) return;
  const q = pool[current];
  const ans = readLearnAnswer(q);
  const ok = isCorrectForLearn(q, ans);

  answered = true;
  userAnswers[current] = ans;
  highlightCorrect(q);
  showFeedback(ok, q);
  $("check-btn").disabled = true;
  $("next-btn").hidden = false;

  if (ok) score++;
  else { mistakes.add(q.id); saveMistakes(); }

  saveLearnProgress();
}

function highlightCorrect(q) {
  const box = $("answers");
  if (q.type === "single" || q.type === "multiple") {
    const inputs = [...box.querySelectorAll("input")];
    inputs.forEach((inp, i) => {
      const parent = inp.closest(".option");
      if (q.correct.includes(i)) parent.classList.add("correct");
      else if (inp.checked) parent.classList.add("wrong");
    });
  }
}

function showFeedback(ok, q) {
  const fb = $("feedback");
  if (ok) {
    fb.textContent = "✅ Верно! " + (q.explain || "");
    fb.className = "ok";
  } else {
    fb.textContent = "❌ Неверно. " + (q.explain || "");
    fb.className = "bad";
  }
}

// ================== НАВИГАЦИЯ ==================

function nextQuestion() {
  current++;
  if (current >= pool.length) {
    // Обучение завершено — черновик больше не нужен
    draft = null;
    saveDraft();
    finish();
    return;
  }
  if (mode === "learn") {
    draft.current = current;
    saveDraft();
  }
  render();
}

function prevTest() { if (current > 0) { current--; render(); } }
function nextTest() {
  if (current < pool.length - 1) { current++; render(); }
  else finishTest();
}

// ================== ВЫХОД В МЕНЮ ==================

function exitToMenu() {
  if (mode === "learn") {
    // Показать модалку
    $("modal").hidden = false;
    return;
  }
  // для теста/ошибок — без сохранения
  showMenu();
}

$("modal-yes").onclick = () => {
  saveLearnProgress();
  $("modal").hidden = true;
  showMenu();
};
$("modal-no").onclick = () => {
  draft = null;
  saveDraft();
  $("modal").hidden = true;
  showMenu();
};
$("modal-cancel").onclick = () => {
  $("modal").hidden = true;
};

// ================== ЗАВЕРШЕНИЕ ==================

function finish() {
  $("quiz").hidden = true;
  $("result").hidden = false;
  $("progress").textContent = "";
  $("result-list").innerHTML = "";
  $("result-text").textContent =
    `Правильных: ${score} из ${pool.length}. Ошибок в базе: ${mistakes.size}.`;
}

function answerToString(q, ans) {
  if (ans === null || ans === undefined || ans === "") return "— не отвечено —";
  if (q.type === "single") return q.options[ans] ?? "—";
  if (q.type === "multiple") {
    if (!Array.isArray(ans) || ans.length === 0) return "— не отвечено —";
    return ans.map(i => q.options[i]).join("; ");
  }
  if (q.type === "number") return String(ans);
  if (q.type === "match") {
    if (!Array.isArray(ans)) return "— не отвечено —";
    return q.left.map((l, i) => {
      const r = ans[i] === null || ans[i] === undefined ? "—" : q.right[ans[i]];
      return `${l} → ${r}`;
    }).join("; ");
  }
  return "—";
}

function correctToString(q) {
  if (q.type === "single") return q.options[q.correct[0]];
  if (q.type === "multiple") return q.correct.map(i => q.options[i]).join("; ");
  if (q.type === "number") return String(q.correct);
  if (q.type === "match") {
    return q.left.map((l, i) => `${l} → ${q.right[q.correct[i]]}`).join("; ");
  }
  return "";
}

function isCorrect(q, ans) {
  if (ans === null || ans === undefined || ans === "") return false;
  if (q.type === "single") return Number(ans) === q.correct[0];
  if (q.type === "multiple") {
    if (!Array.isArray(ans)) return false;
    const a = [...ans].map(Number).sort();
    const c = [...q.correct].map(Number).sort();
    return JSON.stringify(a) === JSON.stringify(c);
  }
  if (q.type === "number") {
    const v = String(ans).replace(",", ".").trim();
    if (v === "") return false;
    return Math.abs(Number(v) - Number(q.correct)) < 1e-6;
  }
  if (q.type === "match") {
    if (!Array.isArray(ans)) return false;
    return q.correct.every((c, i) => Number(ans[i]) === Number(c));
  }
  return false;
}

function finishTest() {
  $("quiz").hidden = true;
  $("result").hidden = false;
  $("progress").textContent = "";

  score = 0;
  const listEl = $("result-list");
  listEl.innerHTML = "";

  pool.forEach((q, idx) => {
    const ans = userAnswers[idx];
    const ok = isCorrect(q, ans);
    if (ok) score++;
    else mistakes.add(q.id);

    const item = document.createElement("div");
    item.className = "result-item " + (ok ? "ok" : "bad");

    const qDiv = document.createElement("div");
    qDiv.className = "q";
    qDiv.textContent = `${idx + 1}. ${q.text}`;

    const yourAns = document.createElement("div");
    yourAns.className = "ans " + (ok ? "good" : "bad");
    yourAns.textContent = "Ваш ответ: " + answerToString(q, ans);

    const correctAns = document.createElement("div");
    correctAns.className = "ans good";
    correctAns.textContent = "Правильный ответ: " + correctToString(q);

    const explain = document.createElement("div");
    explain.className = "explain";
    explain.textContent = q.explain || "";

    item.appendChild(qDiv);
    item.appendChild(yourAns);
    item.appendChild(correctAns);
    if (q.explain) item.appendChild(explain);

    listEl.appendChild(item);
  });

  saveMistakes();

  const total = pool.length;
  const percent = Math.round(score / total * 100);
  const passed = score >= 15;

  $("result-text").innerHTML =
    `Правильных ответов: <b>${score}</b> из ${total} (${percent}%).<br>` +
    (passed
      ? "✅ <b>Зачёт</b> (порог 15)."
      : "❌ <b>Не зачёт</b>. Порог — 15 правильных ответов.") +
    `<br>Вопросов для работы над ошибками: ${mistakes.size}.`;
}

// ================== ТЕСТ И ОШИБКИ ==================

function startTest() {
  mode = "test";
  score = 0;
  current = 0;
  answered = false;
  pool = shuffle(QUESTIONS).slice(0, 24).map(prepareQuestion);
  userAnswers = new Array(pool.length).fill(null);

  $("menu").hidden = true;
  $("learn-setup").hidden = true;
  $("result").hidden = true;
  $("quiz").hidden = false;
  $("learn-controls").hidden = true;
  $("test-controls").hidden = false;
  render();
}

function startMistakes() {
  const list = QUESTIONS.filter(q => mistakes.has(q.id));
  if (list.length === 0) {
    alert("Ошибок пока нет — сначала пройдите тест или обучение.");
    return;
  }
  mode = "mistakes";
  score = 0;
  current = 0;
  answered = false;
  pool = shuffle(list).map(prepareQuestion);
  userAnswers = new Array(pool.length).fill(null);

  $("menu").hidden = true;
  $("learn-setup").hidden = true;
  $("result").hidden = true;
  $("quiz").hidden = false;
  $("learn-controls").hidden = false;
  $("test-controls").hidden = true;
  render();
}

// ================== ОБРАБОТЧИКИ ==================

$("mode-learn").onclick = openLearnSetup;
$("continue-learn").onclick = continueLearn;
$("learn-start").onclick = startLearn;
$("learn-back").onclick = showMenu;

$("mode-test").onclick = startTest;
$("mode-mistakes").onclick = startMistakes;

$("check-btn").onclick = checkAnswer;
$("next-btn").onclick = nextQuestion;

$("prev-btn").onclick = prevTest;
$("next-test-btn").onclick = nextTest;

$("exit-btn").onclick = exitToMenu;

$("restart-btn").onclick = showMenu;

showMenu();
