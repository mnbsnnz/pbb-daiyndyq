/* Public page: language, login, price, free test. */
(() => {
  "use strict";
  const { T, L } = PBB, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const box = $("#loginBox"), form = box.querySelector("form"), quiz = $("#quiz"), buy = $$("[data-buy],[data-wa]");
  let price = 0, i = 0, picks = [];

  function draw() {
    $$("[data-lang]").forEach(b => { b.classList.toggle("active", b.dataset.lang === PBB.lang); b.setAttribute("aria-pressed", b.dataset.lang === PBB.lang); });
    $("#price").hidden = !price;
    $("#price").textContent = `${price.toLocaleString("ru-RU")} ₸`;
    drawQuiz();
  }
  function drawQuiz(next) {
    const n = DEMO.length;
    if (i >= n) {
      const ok = picks.filter((v, k) => v === DEMO[k].answer[0]).length;
      quiz.innerHTML = `<div class="demo-end"><b class="big">${ok}/${n}</b><p>${ok >= 9 ? T("Керемет нәтиже! Енді 50 сұрақтық сынақта осы деңгейді ұстап көріңіз.", "Отличный результат! Теперь попробуйте удержать его в тесте на 50 вопросов.") : ok >= 6 ? T("Жақсы бастама. Қате кеткен тақырыптарды қайталасаңыз, нәтиже тез өседі.", "Хорошее начало. Повторите темы, где ошиблись, и результат быстро вырастет.") : T("Қобалжымаңыз: тақырыптарды ретімен қайталасаңыз, бәрі орнына келеді.", "Не переживайте: если повторить темы по порядку, всё встанет на свои места.")}</p>
        <div class="mp-hero-actions"><a class="btn maroon" href="#course">${T("Курсты көру", "Посмотреть курс")}</a><button type="button" class="btn light" data-again>${T("Қайта өту", "Пройти ещё раз")}</button></div></div>`;
      return;
    }
    const q = DEMO[i], p = picks[i], a = q.answer[0];
    quiz.innerHTML = `<div class="demo-top"><span>Информатика · ${i + 1} / ${n}</span><span>${L(q.topic)}</span></div><div class="demo-bar"><i style="width:${(i + (p ? 1 : 0)) / n * 100}%"></i></div>
      <h3 lang="kk">${q.html}</h3>${q.extra || ""}
      <div class="opts" lang="kk">${q.options.map(o => `<button type="button" data-v="${o.v}" ${p ? "disabled" : ""} class="${p ? (o.v === a ? "right" : o.v === p ? "wrong" : "") : ""}"><b>${o.v}</b><span>${o.html}</span></button>`).join("")}</div>
      ${p ? `<div class="expl" role="status"><strong class="${p === a ? "ok" : "bad"}">${p === a ? T("Дұрыс", "Верно") : T("Қате", "Неверно")}</strong>${q.explain || ""}</div><button type="button" class="btn dark" data-next>${i < n - 1 ? T("Келесі сұрақ", "Следующий вопрос") : T("Нәтижені көру", "Посмотреть результат")}</button>` : ""}`;
    if (p) quiz.querySelector("[data-next]").focus({ preventScroll: true });
  }

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-lang],[data-login],[data-v],[data-next],[data-again],.close");
    if (!b) return;
    if (b.dataset.lang) { PBB.setLang(b.dataset.lang); draw(); }
    else if ("login" in b.dataset) { if (PBB.code) location.href = "kabinet.html"; else { form.querySelector(".msg").textContent = ""; box.showModal(); } }
    else if (b.dataset.v) { picks[i] = b.dataset.v; drawQuiz(); }
    else if ("next" in b.dataset) { i++; drawQuiz(); }
    else if ("again" in b.dataset) { i = 0; picks = []; drawQuiz(); }
    else box.close();
  });
  const menu = $(".menu");
  document.addEventListener("click", e => { if (menu.open && (e.target.closest(".menu a") || !menu.contains(e.target))) menu.open = false; });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const b = form.querySelector(".btn"), m = form.querySelector(".msg");
    b.disabled = true; m.textContent = "";
    const err = await PBB.login(form.code.value);
    b.disabled = false;
    if (err) m.textContent = err; else location.href = "kabinet.html";
  });
  buy.forEach(a => { if (PBB_CONFIG.whatsapp) a.href = PBB_CONFIG.whatsapp; else a.remove(); });
  draw();
  PBB.rpc("get_catalog").then(c => { price = Number(((c || []).find(x => x.code === "INFORMATICS") || {}).price) || 0; draw(); }).catch(() => {}); // no price shown without the database
})();
