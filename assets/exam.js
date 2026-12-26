/* Mock exam in the ПББ format: questions by the course plan, 125 minutes, result by category. */
(() => {
  "use strict";
  const { T, L, esc } = PBB, COURSE = new URLSearchParams(location.search).get("course") || "";
  const KEY = `pbb_exam_${PBB.code}_${COURSE}`, RKEY = `pbb_examres_${PBB.code}_${COURSE}`;
  const app = document.getElementById("app"), top_ = document.getElementById("topRight");
  // thresholds from the attestation rules (order 83 of 27.01.2016), percent of right answers
  const LEVELS = [[50, "Педагог", "Педагог"], [60, "Педагог-модератор", "Педагог-модератор"], [70, "Педагог-сарапшы", "Педагог-эксперт"], [80, "Педагог-зерттеуші", "Педагог-исследователь"], [90, "Педагог-шебер", "Педагог-мастер"]];
  let C, byQ, S = null, R = null, tick = null; // S: {start, end, i, items:[{id, s, f}]}, R: the last result
  const load = k => { try { return JSON.parse(PBB.get(k) || "null"); } catch { return null; } };
  const save = () => PBB.set(KEY, S && JSON.stringify(S)), saveR = () => PBB.set(RKEY, JSON.stringify(R));
  const clock = s => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(x => String(x).padStart(2, "0")).join(":");
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const right = it => it.s === byQ[it.id].q.answer[0];

  // at most one question of each template while there is a choice
  function pick(qs, n) {
    const seen = new Set(), a = [], b = [];
    for (const q of shuffle(qs)) (seen.has(q.g) ? b : (seen.add(q.g), a)).push(q);
    return [...a, ...b].slice(0, n);
  }
  function begin() {
    const sec = id => C.sections.find(s => s.id === id).items, qs = [];
    for (const [t, n] of Object.entries(C.exam.plan)) qs.push(...pick(sec(t).flatMap(x => x.questions), n));
    shuffle(sec("context")).slice(0, C.exam.contexts).forEach(t => qs.push(...t.questions));
    const now = Date.now();
    S = { start: now, end: now + C.exam.minutes * 60000, i: 0, items: qs.map(q => ({ id: q.id, s: "", f: false })) };
    save(); draw(true);
  }

  const optsHtml = (it, done) => `<div class="opts">${byQ[it.id].q.options.map(o => {
    const r = o.v === byQ[it.id].q.answer[0], cls = done ? (r ? " right" : o.v === it.s ? " wrong" : "") : o.v === it.s ? " sel" : "";
    return `<button type="button" class="opt${cls}" data-v="${o.v}" ${done ? "disabled" : `aria-pressed="${o.v === it.s}"`}><span class="l">${o.v}</span><span class="o">${o.html}</span></button>`; }).join("")}</div>`;
  const body = (it, i) => `<div class="q-top"><div class="q-n">${i + 1}</div><div class="q-text">${byQ[it.id].q.html}</div></div>${byQ[it.id].q.extra || ""}`;
  const ctx = it => { const t = byQ[it.id].test; return t.ctx ? `<div class="ctx"><b>${esc(L(t.title).replace(/^\d+\.\s*/, ""))}</b>${t.ctx}</div>` : ""; };

  /* ---------- exam ---------- */
  function draw(scroll) {
    const n = S.items.length, it = S.items[S.i], answered = S.items.filter(x => x.s).length;
    app.innerHTML = `<div class="ex"><section>${ctx(it)}
      <div class="q"><p class="meta" style="margin:0 0 10px">${T(`${S.i + 1}-сұрақ, барлығы ${n}`, `Вопрос ${S.i + 1} из ${n}`)} · ${esc(L(byQ[it.id].section.title))}</p>${body(it, S.i)}${optsHtml(it)}</div>
      <div class="ex-nav"><button type="button" class="btn ghost" data-to="${S.i - 1}" ${S.i ? "" : "disabled"}>← ${T("Алдыңғы", "Назад")}</button>
        <button type="button" class="btn ghost" data-act="flag">${it.f ? T("Белгіні алу", "Снять метку") : T("Кейін қарау", "Вернуться позже")}</button>
        ${S.i < n - 1 ? `<button type="button" class="btn" data-to="${S.i + 1}">${T("Келесі", "Дальше")} →</button>` : `<button type="button" class="btn maroon" data-act="ask">${T("Аяқтау", "Завершить")}</button>`}</div></section>
      <aside class="ex-side"><b>${T("Жауап берілді", "Отвечено")}: ${answered} / ${n}</b>
        <div class="ex-grid">${S.items.map((x, i) => `<button type="button" data-to="${i}" class="${x.f ? "flag" : x.s ? "done" : ""}${i === S.i ? " cur" : ""}" aria-label="${T(`${i + 1}-сұрақ`, `Вопрос ${i + 1}`)}">${i + 1}</button>`).join("")}</div>
        <button type="button" class="btn ghost" style="width:100%" data-act="ask">${T("Сынақты аяқтау", "Завершить тест")}</button></aside></div>`;
    if (scroll) scrollTo(0, 0);
    if (!tick) { tick = setInterval(timer, 500); timer(); }
  }
  function timer() {
    const left = Math.ceil((S.end - Date.now()) / 1000);
    if (left <= 0) return finish();
    top_.innerHTML = `<span class="timer${left < 600 ? " low" : ""}" role="timer">${clock(left)}</span>`;
  }
  function ask() {
    const left = S.items.filter(x => !x.s).length, d = document.createElement("dialog");
    d.innerHTML = `<h2>${T("Сынақты аяқтайсыз ба?", "Завершить тест?")}</h2><p>${left ? T(`${left} сұраққа жауап берілмеген. Олар қате деп есептеледі.`, `Без ответа: ${left}. Они будут засчитаны как неверные.`) : T("Барлық сұраққа жауап бердіңіз.", "Вы ответили на все вопросы.")}</p>
      <div class="ex-nav"><button type="button" class="btn ghost" data-act="close">${T("Қайту", "Вернуться")}</button><button type="button" class="btn maroon" data-act="finish">${T("Аяқтау", "Завершить")}</button></div>`;
    d.onclose = () => d.remove(); document.body.append(d); d.showModal();
  }
  function finish() {
    if (!S) return;
    document.querySelector("dialog")?.close(); clearInterval(tick); tick = null;
    R = { at: Date.now(), sec: Math.max(0, Math.round((Math.min(Date.now(), S.end) - S.start) / 1000)), items: S.items.map(({ id, s }) => ({ id, s })), saved: false };
    saveR(); S = null; save(); result(); scrollTo(0, 0); send();
  }
  async function send() {
    try {
      const r = await PBB.rpc("save_test_result", { ...PBB.me(), p_course_code: COURSE, p_book_code: C.book_code, p_section_code: "exam", p_section_title: "Сынақ тест",
        p_test_code: C.book_code + ":exam", p_test_title: "Сынақ тест", p_seconds: R.sec, p_answers: R.items });
      R.saved = !!(r && r.success); R.err = !R.saved;
    } catch { R.err = true; }
    saveR(); result();
  }

  /* ---------- result ---------- */
  let ALL = false;
  function result() {
    const n = R.items.length, ok = R.items.filter(right).length, p = Math.round(ok / n * 1000) / 10;
    const best = LEVELS.filter(l => p >= l[0]).pop();
    top_.innerHTML = `<div class="seg lsw"><button type="button" data-lang="kk" class="${PBB.lang !== "ru" ? "on" : ""}">ҚАЗ</button><button type="button" data-lang="ru" class="${PBB.lang === "ru" ? "on" : ""}">РУС</button></div>`;
    const topics = C.sections.map(s => { const a = R.items.filter(it => byQ[it.id].section === s); return { s, n: a.length, ok: a.filter(right).length }; }).filter(x => x.n).sort((a, b) => a.ok / a.n - b.ok / b.n);
    let prev = null;
    const shown = R.items.map((it, i) => [it, i]).filter(([it]) => ALL || !right(it));
    app.innerHTML = `<span class="kicker">${T("Сынақ тест", "Пробный тест")}</span><h1>${T("Сынақ нәтижесі", "Результат")}</h1>
      <div class="big-score">${ok}/${n}</div><p class="meta" style="margin-top:10px">${p}% · ${T("жұмсалған уақыт", "время")}: ${clock(R.sec)} · ${R.saved ? T("нәтиже кабинетке сақталды", "результат сохранён в кабинете") : R.err ? T("нәтиже сақталмады", "результат не сохранён") : T("сақталуда…", "сохраняем…")}</p>
      <div class="ex-nav" style="justify-content:flex-start">${R.err ? `<button type="button" class="btn" data-act="send">${T("Қайта сақтау", "Сохранить ещё раз")}</button>` : ""}
        <button type="button" class="btn maroon" data-act="begin">${T("Жаңа сынақ", "Новый тест")}</button><a class="btn ghost" href="kabinet.html#mistakes">${T("Қатемен жұмыс", "Работа над ошибками")}</a></div>
      <div class="two"><div class="card"><h2>${T("Санат бойынша", "По категориям")}</h2><p class="meta">${best ? T(`Бұл нәтиже «${best[1]}» деңгейіне жетеді.`, `Этого результата хватает на уровень «${best[2]}».`) : T("Шекті деңгей - 50%, әзірге жетпей тұр.", "Порог - 50%, пока его не хватает.")}</p>
          ${LEVELS.map(l => { const need = Math.ceil(n * l[0] / 100); return `<div class="lvl${ok >= need ? " yes" : ""}"><span>${T(l[1], l[2])} · ${l[0]}%</span><b>${ok >= need ? "✓ " + T("жетеді", "хватает") : T(`тағы ${need - ok}`, `ещё ${need - ok}`)}</b></div>`; }).join("")}</div>
        <div class="card"><h2>${T("Тақырыптар бойынша", "По темам")}</h2>${topics.map(x => `<div style="padding:7px 0"><div class="lvl" style="border:0;padding:0;font-size:14px"><span>${esc(L((x.s.card || {}).short || x.s.title))}</span><b>${x.ok}/${x.n}</b></div><div class="bar"><i style="width:${x.ok / x.n * 100}%"></i></div></div>`).join("")}</div></div>
      <div class="test-head"><h2>${T("Жауаптарды талдау", "Разбор ответов")}</h2><button type="button" class="btn ghost" data-act="all">${ALL ? T("Тек қателер", "Только ошибки") : T("Барлық сұрақ", "Все вопросы")}</button></div>
      <div class="qs">${shown.length ? shown.map(([it, i]) => { const t = byQ[it.id].test, c = t !== prev ? ctx(it) : ""; prev = t; const r = right(it);
        return `${c}<div class="q done ${r ? "ok" : "no"}">${body(it, i)}${optsHtml(it, true)}<div class="expl"><span class="v ${r ? "vok" : "vno"}">${r ? T("Дұрыс", "Верно") : it.s ? T("Қате", "Неверно") : T("Жауап берілмеді", "Нет ответа")}</span>${byQ[it.id].q.explain || ""}</div></div>`; }).join("") : `<div class="card">${T("Қате жоқ. Барлық жауап дұрыс!", "Ошибок нет. Все ответы верные!")}</div>`}</div>`;
  }

  function intro() {
    const n = Object.values(C.exam.plan).reduce((a, b) => a + b, 0) + C.exam.contexts * 5;
    app.innerHTML = `<span class="kicker">${T("Сынақ тест", "Пробный тест")}</span><h1>${T("ПББ форматындағы сынақ", "Пробный тест в формате ОЗП")}</h1>
      <div class="card"><p style="margin-top:0">${T(`Сізге ${n} сұрақ пен ${C.exam.minutes} минут беріледі. Сұрақтар арасында еркін жүріп, күмәндісін белгілеп қоюға болады.`, `У вас будет ${n} вопросов и ${C.exam.minutes} минут. Между вопросами можно свободно переходить, а сомнительные - помечать.`)}</p>
      <p>${T("Бетті жауып қойсаңыз да жауаптар сақталады, бірақ уақыт жүре береді.", "Если закрыть страницу, ответы сохранятся, но время будет идти.")}</p>
      <button type="button" class="btn maroon" data-act="begin">${T("Бастау", "Начать")}</button></div>`;
  }

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-act],[data-to],[data-lang],.opt");
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.lang) { PBB.setLang(d.lang); result(); }
    else if (d.to) { S.i = +d.to; save(); draw(true); }
    else if (d.act === "flag") { const it = S.items[S.i]; it.f = !it.f; save(); draw(); }
    else if (d.act === "ask") ask();
    else if (d.act === "close") b.closest("dialog").close();
    else if (d.act === "finish") finish();
    else if (d.act === "begin") begin();
    else if (d.act === "send") send();
    else if (d.act === "all") { ALL = !ALL; result(); }
    else if (S && d.v) { const it = S.items[S.i]; it.s = it.s === d.v ? "" : d.v; save(); draw(); }
  });

  (async () => {
    app.innerHTML = `<p class="meta">${T("Жүктелуде…", "Загружаем…")}</p>`;
    document.getElementById("back").href = "kabinet.html#course/" + encodeURIComponent(COURSE);
    try { C = PBB.code ? await PBB.course(COURSE) : null; } catch { C = undefined; }
    if (!C) {
      app.innerHTML = `<div class="card"><h2>${C === null ? T("Курсқа қолжетімділік жоқ", "Нет доступа к курсу") : T("Деректер жүктелмеді", "Данные не загрузились")}</h2><p class="meta">${T("Жеке кабинеттен қайта ашып көріңіз.", "Откройте тест заново из личного кабинета.")}</p><a class="btn" href="kabinet.html">${T("Жеке кабинет", "Личный кабинет")}</a></div>`;
      return;
    }
    byQ = {}; C.sections.forEach(s => s.items.forEach(t => t.questions.forEach(q => { byQ[q.id] = { q, test: t, section: s }; })));
    PBB.set("pbb_last_" + PBB.code, JSON.stringify({ course: COURSE, title: { kk: "Сынақ тест", ru: "Пробный тест" }, url: "exam.html?course=" + encodeURIComponent(COURSE), at: Date.now() }));
    PBB.log("topic_open", { course: COURSE, book: C.book_code, section: "exam", label: "Сынақ тест" });
    const known = x => x && Array.isArray(x.items) && x.items.every(i => byQ[i.id]) ? x : null;
    S = known(load(KEY)); R = known(load(RKEY));
    if (S) draw(); else if (R && !R.saved) { result(); send(); } else intro();
  })();
})();
