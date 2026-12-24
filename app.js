// Логика тренажёра
let pool = [];        // перемешанные вопросы
let current = 0;
let score = 0;
let answered = false;

const $ = id => document.getElementById(id);

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function start() {
  pool = shuffle([...QUESTIONS]);
  current = 0;
  score = 0;
  answered = false;
  $("score").textContent = "";
  render();
}

function render() {
  answered = false;
  const q = pool[current];
  $("progress").textContent = `Вопрос ${current + 1} из ${pool.length}`;
  $("question-text").textContent = q.text;
  $("feedback").textContent = "";
  $("feedback").className = "";
  $("next-btn").hidden = true;
  $("check-btn").disabled = false;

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

function check() {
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
    ok = selects.every((s, i) => Number(s.value) === q.correct[i]);
  }

  answered = true;
  $("check-btn").disabled = true;
  $("next-btn").hidden = false;

  const fb = $("feedback");
  if (ok) {
    score++;
    fb.textContent = "✅ Верно! " + (q.explain || "");
    fb.className = "ok";
  } else {
    fb.textContent = "❌ Неверно. " + (q.explain || "");
    fb.className = "bad";
  }
  $("score").textContent = `Правильных: ${score} из ${current + 1}`;
}

function next() {
  current++;
  if (current >= pool.length) {
    $("question-text").textContent = "Тест завершён!";
    $("answers").innerHTML = "";
    $("check-btn").hidden = true;
    $("next-btn").hidden = true;
    $("feedback").textContent = `Итог: ${score} из ${pool.length}`;
    $("feedback").className = "ok";
    return;
  }
  render();
}

$("check-btn").onclick = check;
$("next-btn").onclick = next;
$("restart-btn").onclick = start;

start();
