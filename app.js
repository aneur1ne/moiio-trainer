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

// Перемешиваем варианты и пересчитываем правильные индексы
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
    // q.correct — массив индексов в исходном right
    const newCorrect = q.correct.map(c => rightOrder.indexOf(c));
    return { ...q, right: newRight, correct: newCorrect };
  }
  return { ...q };
}

// ================== СОСТОЯНИЕ ==================

const STORAGE_KEY = "moiio_mistakes_v1";

let mode = null;          // "learn" | "test" | "mistakes"
let pool = [];            // вопросы текущей сессии
let current = 0;
let score = 0;
let answered = false;
let mistakes = loadMistakes();  // Set id вопросов, где ошибались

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

  if (mode === "learn") {
    pool = shuffle(QUESTIONS).map(prepareQuestion);
  } else if (mode === "test") {
    pool = shuffle(QUESTIONS).slice(0, 24).map(prepareQuestion);
  } else if (mode === "mistakes") {
    const list = QUESTIONS.filter(q => mistakes.has(q.id));
    if (list.length === 0) {
      alert("Ошибок пока нет — сначала пройдите тест или обучение.");
      return;
    }
    pool = shuffle(list).map(prepareQuestion);
  }

  $("menu").hidden = true;
  $("result").hidden = true;
  $("quiz").hidden = false;
  render();
}

// ================== РЕНДЕР ВОПРОСА ==================

function render() {
  answered = false;
  const q = pool[current];

  $("progress").textContent = `Вопрос ${current + 1} из ${pool.length}`;
  $("question-text").textContent = q.text;
  $("feedback").textContent = "";
  $("feedback").className = "";
  $("next-btn").hidden = true;
  $("check-btn").disabled = false;
  $("check-btn").hidden = false;

  const box = $("answers");
  box.innerHTML = "";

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

// ================== ПРОВЕРКА ==================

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

  // В обучении показываем правильный ответ сразу; в тесте — только в конце
  if (mode === "learn" || mode === "mistakes") {
    highlightCorrect(q);
    showFeedback(ok, q);
    $("check-btn").disabled = true;
    $("next-btn").hidden = false;
  } else {
    // тест: без подсветки, просто запоминаем
    if (ok) score++;
    else mistakes.add(q.id);
    $("check-btn").disabled = true;
    $("next-btn").hidden = false;
  }

  if (ok && mode !== "test") {
    score++;
  } else if (!ok && mode !== "test") {
    mistakes.add(q.id);
    saveMistakes();
  }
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

// ================== ПЕРЕХОД ==================

function nextQuestion() {
  current++;
  if (current >= pool.length) {
    finish();
    return;
  }
  render();
}

function finish() {
  $("quiz").hidden = true;
  $("result").hidden = false;
  $("progress").textContent = "";

  if (mode === "test") {
    const total = pool.length; // 24
    const percent = Math.round(score / total * 100);
    const passed = score >= 15;
    $("result-text").innerHTML =
      `Правильных ответов: <b>${score}</b> из ${total} (${percent}%).<br>` +
      (passed
        ? "✅ Зачёт (порог 15)."
        : "❌ Не зачёт. Порог — 15 правильных ответов.") +
      `<br><br>Вопросов для работы над ошибками: ${mistakes.size}`;
  } else {
    $("result-text").textContent =
      `Правильных: ${score} из ${pool.length}. Ошибок в базе: ${mistakes.size}.`;
  }
}

// ================== ОБРАБОТЧИКИ ==================

$("mode-learn").onclick = () => startMode("learn");
$("mode-test").onclick = () => startMode("test");
$("mode-mistakes").onclick = () => startMode("mistakes");

$("check-btn").onclick = checkAnswer;
$("next-btn").onclick = nextQuestion;
$("restart-btn").onclick = showMenu;

showMenu();
