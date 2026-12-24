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

// ================== СОСТОЯНИЕ ==================

const STORAGE_KEY = "moiio_mistakes_v1";

let mode = null;
let pool = [];
let current = 0;
let score = 0;
let answered = false;
let mistakes = loadMistakes();

// Для теста: массив ответов пользователя по индексам pool
let userAnswers = [];

function loadMistakes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveMistakes() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...mistakes]));
}

// ================== МЕНЮ ==================

function showMenu() {
  $("menu").hidden = false;
  $("quiz").hidden = true;
  $("result").hidden = true;
  $("progress").textContent = "";
  const n = mistakes.size;
  $("mistakes-info").textContent = n > 0
    ? `Вопросов для работы над ошибками: ${n}`
    : "Ошибок пока нет.";
}

function startMode(newMode) {
  mode = newMode;
  score = 0;
  current = 0;
  answered = false;
  userAnswers = [];

  if (mode === "learn") {
    pool = shuffle(QUESTIONS).map(prepareQuestion);
    $("learn-controls").hidden = false;
    $("test-controls").hidden = true;
  } else if (mode === "test") {
    pool = shuffle(QUESTIONS).slice(0, 24).map(prepareQuestion);
    userAnswers = new Array(pool.length).fill(null);
    $("learn-controls").hidden = true;
    $("test-controls").hidden = false;
  } else if (mode === "mistakes") {
    const list = QUESTIONS.filter(q => mistakes.has(q.id));
    if (list.length === 0) {
      alert("Ошибок пока нет — сначала пройдите тест или обучение.");
      return;
    }
    pool = shuffle(list).map(prepareQuestion);
    $("learn-controls").hidden = false;
    $("test-controls").hidden = true;
  }

  $("menu").hidden = true;
  $("result").hidden = true;
  $("quiz").hidden = false;
  render();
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

  if (mode === "test") {
    renderTestQuestion(q, box);
  } else {
    renderLearnQuestion(q, box);
  }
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

// ---------- ТЕСТ ----------

function renderTestQuestion(q, box) {
  // Восстанавливаем сохранённый ответ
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
        const inp = div.querySelector("input");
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

  // Навигация
  $("prev-btn").disabled = current === 0;
  $("next-test-btn").textContent = current === pool.length - 1 ? "Завершить тест" : "Следующий →";
}

// ================== ПРОВЕРКА (обучение/ошибки) ==================

function checkAnswer() {
  if (answered) return;
  const q = pool[current];
  let ok = false;

  if (q.type === "single") {
    const chosen = document.querySelector('input[name="ans"]:checked');
    ok = chosen && Number(chosen.value) === q.correct[0];
  }

  if (q.type === "multiple") {
    const chosen = [...document.querySelectorAll('#answers input:checked')]
      .map(i => Number(i.value)).sort();
    const correct = [...q.correct].sort();
    ok = JSON.stringify(chosen) === JSON.stringify(correct);
  }

  if (q.type === "number") {
    const val = $("number-input").value.replace(",", ".").trim();
    ok = val !== "" && Math.abs(Number(val) - Number(q.correct)) < 1e-6;
  }

  if (q.type === "match") {
    const selects = [...document.querySelectorAll(".match-row select")];
    ok = selects.length === q.correct.length &&
      selects.every((s, i) => Number(s.value) === q.correct[i]);
  }

  answered = true;
  highlightCorrect(q);
  showFeedback(ok, q);
  $("check-btn").disabled = true;
  $("next-btn").hidden = false;

  if (ok) score++;
  else { mistakes.add(q.id); saveMistakes(); }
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
  if (current >= pool.length) { finish(); return; }
  render();
}

function prevTest() {
  if (current > 0) { current--; render(); }
}

function nextTest() {
  if (current < pool.length - 1) {
    current++;
    render();
  } else {
    finishTest();
  }
}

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

// ================== ОБРАБОТЧИКИ ==================

$("mode-learn").onclick = () => startMode("learn");
$("mode-test").onclick = () => startMode("test");
$("mode-mistakes").onclick = () => startMode("mistakes");

$("check-btn").onclick = checkAnswer;
$("next-btn").onclick = nextQuestion;

$("prev-btn").onclick = prevTest;
$("next-test-btn").onclick = nextTest;

$("restart-btn").onclick = showMenu;

showMenu();
