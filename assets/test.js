/* Test player: the same as in MagistPro, the course comes from the database for a valid code. */
(() => {
  "use strict";
  const UI = {
    kk: {back:"Менің курстарым", close:"Жабу", errTitle:"Курс табылмады", errText:"Курсты жеке кабинеттен қайта ашыңыз.",
      test:"Тест", quiz:"Квиз", qs:"сұрақ", check:"Нәтижені тексеру", retry:"Қайта бастау", result:"Нәтиже", history:"Әрекеттер тарихы", attempt:"{n}-әрекет",
      answered:"жауап берілді", right:"Дұрыс", wrong:"Қате", noAns:"Жауап берілмеді", correctIs:"Дұрыс жауап", multiHint:"Дұрыс жауап саны: {n}. Барлығын белгілеңіз.",
      prev:"← Алдыңғы тақырып", next:"Келесі тақырып →", nextTest:"Келесі тест →", saving:"Сақталуда…", saved:"Нәтиже жеке кабинетке сақталды",
      notSaved:"Нәтиже сақталмады: бетті жаңартып, қайта тексеріп көріңіз",
      unanswered:"Жауап берілмеген сұрақтар бар. Нәтижені тексеру керек пе?", topics:"тақырып", topicsTitle:"Курс тақырыптары", topicsHint:"Тақырыпты таңдаңыз", done:"өтілді", passed:"Өтілді", lastScore:"соңғы нәтиже", testsWord:"тест",
      testNote:"<b>Тест режимі:</b> барлық сұраққа жауап беріп, соңында «Нәтижені тексеру» батырмасын басыңыз.",
      quizNote:"<b>Квиз режимі:</b> жауапты таңдаған бойда дұрыс-бұрысы мен түсіндірмесі шығады. Тақырып соңында нәтижені тексеріңіз."},
    ru: {back:"Мои курсы", close:"Закрыть", errTitle:"Курс не найден", errText:"Откройте курс заново из личного кабинета.",
      test:"Тест", quiz:"Квиз", qs:"вопросов", check:"Проверить результат", retry:"Начать заново", result:"Результат", history:"История попыток", attempt:"Попытка {n}",
      answered:"отвечено", right:"Верно", wrong:"Неверно", noAns:"Нет ответа", correctIs:"Правильный ответ", multiHint:"Верных ответов: {n}. Отметьте все.",
      prev:"← Предыдущая тема", next:"Следующая тема →", nextTest:"Следующий тест →", saving:"Сохраняем…", saved:"Результат сохранён в личном кабинете",
      notSaved:"Результат не сохранён: обновите страницу и проверьте ещё раз",
      unanswered:"Есть вопросы без ответа. Проверить результат?", topics:"тем", topicsTitle:"Темы курса", topicsHint:"Выберите тему", done:"пройдено", passed:"Пройдено", lastScore:"последний результат", testsWord:"тест.",
      testNote:"<b>Режим теста:</b> ответьте на все вопросы и в конце нажмите «Проверить результат».",
      quizNote:"<b>Режим квиза:</b> после выбора ответа сразу видно, верно или нет, и объяснение. В конце темы проверьте результат."}
  };

  const params = new URLSearchParams(location.search);
  const COURSE = params.get("course") || "";
  let LANG = PBB.lang, MODE = PBB.get("pbb_mode") === "quiz" ? "quiz" : "test", PART = null;
  let C = null, ACTIVE = null;
  const KEY = `pbb_test_${PBB.code}_${COURSE}`;
  let STATE = {answers: {}, locked: {}, checked: {}, saved: {}, doneAt: {}, tries: {}, active: null};
  try { STATE = Object.assign(STATE, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch {}
  if (!STATE.doneAt || typeof STATE.doneAt !== "object") STATE.doneAt = {};
  if (!STATE.tries || typeof STATE.tries !== "object") STATE.tries = {};
  // attempts saved on the server (any device): test id -> [{at, score, max}]
  let SERVER_TRIES = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(STATE)); } catch {} };
  const pad = n => String(n).padStart(2, "0");
  const fmtDate = ts => { const d = new Date(ts); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
  const fmtTime = ts => { const d = new Date(ts); return `${fmtDate(ts)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  // a topic counts as passed once every test in it was checked at least once
  function topicDone(sec) {
    const ts = sec.items.filter(i => i.type === "test");
    const done = ts.filter(t => STATE.doneAt[t.id]);
    return {total: ts.length, done: done.length, all: ts.length > 0 && done.length === ts.length,
      at: done.length ? Math.max(...done.map(t => STATE.doneAt[t.id].at)) : 0};
  }

  const $ = id => document.getElementById(id);
  const u = k => UI[LANG][k];
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const L = v => v == null ? "" : typeof v === "object" ? (v[LANG] ?? v.kk ?? v.ru ?? "") : String(v);
  // course HTML was produced by our converter from our own page; still strip anything active
  const clean = h => String(h ?? "").replace(/<\/?(script|style|iframe|object|embed|form|input|button|link|meta)[^>]*>/gi, "").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/javascript:/gi, "");

  const tests = sec => sec.items.filter(i => i.type === "test");
  const findTest = id => { for (const s of C.sections) for (const t of tests(s)) if (t.id === id) return {sec: s, t}; return null; };
  const isRight = (q, picked) => {
    if (!picked || !picked.length) return false;
    const a = [...q.answer].sort().join(","), p = [...picked].sort().join(",");
    return a === p;
  };
  const revealed = (t, q) => !!STATE.checked[t.id] || !!STATE.locked[q.id];
  const testScore = t => t.questions.reduce((n, q) => n + (isRight(q, STATE.answers[q.id]) ? 1 : 0), 0);

  /* ---------- render ---------- */
  function renderQ(t, q, idx) {
    const picked = STATE.answers[q.id] || [];
    const done = revealed(t, q);
    const opts = q.options.map(o => {
      const sel = picked.includes(o.v), right = q.answer.includes(o.v);
      let cls = sel ? " sel" : "";
      if (done) cls = right ? " right" : sel ? " wrong" : "";
      return `<button type="button" class="opt${cls}" data-q="${esc(q.id)}" data-v="${esc(o.v)}" ${done ? "disabled" : ""}><span class="l">${esc(o.v)}</span><span class="o">${clean(o.html)}</span></button>`;
    }).join("");
    let expl = "";
    if (done) {
      const ok = isRight(q, picked);
      const verdict = !picked.length ? `<span class="v vno">${u("noAns")}</span>` : ok ? `<span class="v vok">${u("right")}</span>` : `<span class="v vno">${u("wrong")}${q.explain ? "" : ` · ${u("correctIs")}: ${esc(q.answer.join(", "))}`}</span>`;
      expl = `<div class="expl">${verdict}${clean(q.explain)}</div>`;
    }
    const status = done ? (isRight(q, picked) ? " ok" : " no") : "";
    return `<div class="q${done ? " done" : ""}${status}" id="q-${esc(q.id)}">
      <div class="q-top"><div class="q-n">${idx + 1}</div><div class="q-text">${clean(q.html)}</div></div>
      ${q.extra ? `<div class="q-extra">${clean(q.extra)}</div>` : ""}
      ${q.answer.length > 1 && !done ? `<div class="q-hint">${u("multiHint").replace("{n}", q.answer.length)}</div>` : ""}
      <div class="opts">${opts}</div>${expl}</div>`;
  }

  // every check of a test is an attempt: from the server when logged in, plus this device's ones not saved there
  function triesOf(t) {
    const local = STATE.tries[t.id] || [];
    if (!SERVER_TRIES) return local.slice();
    const srv = SERVER_TRIES[t.id] || [];
    const extra = local.filter(l => !srv.some(s => s.score === l.score && Math.abs(s.at - l.at) < 5 * 60 * 1000));
    return [...srv, ...extra].sort((a, b) => a.at - b.at);
  }
  function historyBlock(t) {
    const list = triesOf(t);
    if (!list.length) return "";
    const rows = list.map((x, i) => ({ x, i })).slice(-10).reverse().map(({ x, i }) => {
      const p = x.max ? Math.round(x.score / x.max * 100) : 0;
      return `<div class="try"><span class="tn">${u("attempt").replace("{n}", i + 1)}</span><span class="td">${fmtTime(x.at)}</span><b class="${p >= 70 ? "good" : p < 40 ? "bad" : ""}">${x.score}/${x.max} · ${p}%</b></div>`;
    }).join("");
    return `<div class="tries"><div class="tries-h">${u("history")} <span>${list.length}</span></div>${rows}</div>`;
  }

  function nextPart(t) {
    const ts = tests(findTest(t.id).sec), n = ts[ts.indexOf(t) + 1];
    return n ? `<button type="button" class="btn" data-part="${esc(n.id)}" data-up="1">${u("nextTest")}</button>` : "";
  }
  function renderFoot(t) {
    const n = t.questions.length;
    const answered = t.questions.filter(q => (STATE.answers[q.id] || []).length).length;
    const sv = STATE.saved[t.id];
    const savedLine = sv === "ok" ? `<span class="saved ok">✓ ${u("saved")}</span>` : sv === "fail" ? `<span class="saved no">${u("notSaved")}</span>` : sv === "saving" ? `<span class="saved">${u("saving")}</span>` : "";
    const da = STATE.doneAt[t.id];
    if (STATE.checked[t.id]) {
      return `<div class="foot" id="f-${esc(t.id)}"><div><div class="score">${u("result")}: <span class="big">${testScore(t)}</span> / ${n}</div>${da ? `<div class="passed-line">${u("passed")} · ${fmtTime(da.at)}</div>` : ""}${savedLine}</div>
        <div class="pair"><button type="button" class="btn ghost" data-retry="${esc(t.id)}">${u("retry")}</button>${nextPart(t)}</div>${historyBlock(t)}</div>`;
    }
    return `<div class="foot" id="f-${esc(t.id)}"><div><span class="meta" style="margin:0">${answered} / ${n} ${u("answered")}</span>${da ? `<div class="passed-line">${u("passed")} · ${fmtTime(da.at)} · ${u("lastScore")} ${da.score}/${da.max}</div>` : ""}</div>
      <button type="button" class="btn maroon" data-check="${esc(t.id)}">${u("check")}</button>${historyBlock(t)}</div>`;
  }

  function renderTest(sec, t) {
    return `<div class="test" id="t-${esc(t.id)}">
      <div class="test-head"><h2>${esc(L(t.title))}</h2><span class="n">${t.questions.length} ${u("qs")}</span></div>
      ${t.ctx ? `<div class="ctx">${clean(t.ctx)}</div>` : ""}
      <div class="qs">${t.questions.map((q, i) => renderQ(t, q, i)).join("")}</div>
      ${renderFoot(t)}</div>`;
  }

  function secTitle(sec) {
    const i = C.sections.indexOf(sec), c = sec.card || {}, td = topicDone(sec);
    return `<div class="sec-title" id="secTop"><span class="ic">${esc(c.icon || i + 1)}</span><h2>${esc(L(sec.title))}</h2>${td.all ? `<span class="passed">${u("passed")} · ${fmtDate(td.at)}</span>` : ""}</div>`;
  }

  // a topic has several tests: the chosen one, else the first not passed
  const partOf = sec => tests(sec).find(t => t.id === PART) || tests(sec).find(t => !STATE.doneAt[t.id]) || tests(sec)[0];
  function partsBar(sec) {
    const ts = tests(sec), on = partOf(sec);
    return ts.length < 2 ? "" : `<div class="parts" id="parts">${ts.map((t, i) => `<button type="button" class="${t === on ? "on" : ""}${STATE.doneAt[t.id] ? " done" : ""}" data-part="${esc(t.id)}">${STATE.doneAt[t.id] ? "✓ " : ""}${i + 1}-${LANG === "ru" ? "й тест" : "тест"}</button>`).join("")}</div>`;
  }

  function renderSection() {
    const i = C.sections.findIndex(s => s.id === ACTIVE);
    const sec = C.sections[i];
    const prev = C.sections[i - 1], next = C.sections[i + 1];
    PART = partOf(sec).id; // stays open after it is passed
    $("section").innerHTML = `
      ${secTitle(sec)}
      ${partsBar(sec)}
      ${renderTest(sec, partOf(sec))}
      <div class="pager">${prev ? `<button type="button" class="btn ghost" data-go="${esc(prev.id)}">${u("prev")}</button>` : "<span></span>"}
        ${next ? `<button type="button" class="btn" data-go="${esc(next.id)}">${u("next")}</button>` : ""}</div>`;
  }

  function renderTopics() {
    $("topics").innerHTML = `<div class="topics-head"><h2>${u("topicsTitle")}</h2><span>${u("topicsHint")}</span></div>
      <div class="tgrid">${C.sections.map((s, i) => {
        const ts = tests(s), n = ts.reduce((a, t) => a + t.questions.length, 0);
        const td = topicDone(s);
        const c = s.card || {};
        return `<button type="button" class="tcard${ACTIVE === s.id ? " on" : ""}${td.all ? " done" : ""}" data-go="${esc(s.id)}" data-jump="1">
          <span class="ic">${esc(c.icon || i + 1)}</span>
          <span class="tx"><b>${esc(L(c.short) || L(s.title))}</b>${c.sub ? `<small>${esc(L(c.sub))}</small>` : ""}
            <span class="ft">${n ? `<span>${n} ${u("qs")}</span>` : ""}${td.all ? `<span class="ok">${u("passed")} · ${fmtDate(td.at)}</span>` : td.done ? `<span>${td.done}/${td.total} ${u("testsWord")}</span>` : ""}</span></span>
        </button>`;
      }).join("")}</div>`;
  }

  function renderTabs() {
    $("tabs").innerHTML = C.sections.map(s => {
      const ts = tests(s), n = ts.reduce((a, t) => a + t.questions.length, 0);
      const allDone = topicDone(s).all;
      return `<button type="button" class="tab${ACTIVE === s.id ? " on" : ""}" data-go="${esc(s.id)}">${esc(L((s.card && s.card.short) || s.title))}${n ? `<span class="cnt">${n}</span>` : ""}${allDone ? `<span class="dot"></span>` : ""}</button>`;
    }).join("");
    $("tabs").querySelector(".tab.on")?.scrollIntoView({block: "nearest", inline: "center"});
  }

  function render() {
    document.body.classList.toggle("ru", LANG === "ru");
    document.documentElement.lang = LANG === "ru" ? "ru" : "kk";
    document.querySelectorAll("[data-t]").forEach(el => { const v = u(el.dataset.t); if (typeof v === "string") el.textContent = v; });
    document.querySelectorAll("[data-lang]").forEach(b => b.classList.toggle("on", b.dataset.lang === LANG));
    document.querySelectorAll("[data-mode]").forEach(b => { b.textContent = u(b.dataset.mode); b.classList.toggle("on", b.dataset.mode === MODE); });
    if (!C) return;
    document.title = `${L(C.title)} - ПББ Информатика`;
    $("kicker").textContent = LANG === "ru" ? "Подготовка к ОЗП" : "ПББ-ға дайындық";
    $("title").textContent = L(C.title);
    const nq = C.sections.reduce((a, s) => a + tests(s).reduce((b, t) => b + t.questions.length, 0), 0);
    $("meta").textContent = `${C.sections.length} ${u("topics")} · ${nq} ${u("qs")}`;
    $("modeNote").innerHTML = MODE === "quiz" ? u("quizNote") : u("testNote");
    renderTopics(); renderTabs(); renderSection();
  }

  function rerenderTest(id) {
    const f = findTest(id); if (!f) return;
    const el = $("t-" + id); if (el) el.outerHTML = renderTest(f.sec, f.t);
    const pb = $("parts"); if (pb) pb.outerHTML = partsBar(f.sec);
    const st = $("secTop"); if (st) st.outerHTML = secTitle(f.sec);
    renderTabs(); renderTopics();
  }
  function rerenderFoot(id) {
    const f = findTest(id); if (!f) return;
    const el = $("f-" + id); if (el) el.outerHTML = renderFoot(f.t);
  }

  /* ---------- saving to the student's cabinet ---------- */
  async function saveResult(sec, t) {
    STATE.saved[t.id] = "saving"; rerenderFoot(t.id);
    try {
      const r = await PBB.rpc("save_test_result", {...PBB.me(), p_course_code: COURSE, p_book_code: C.book_code, p_section_code: sec.id, p_section_title: sec.title.kk,
        p_test_code: `${C.book_code}:${t.id}`, p_test_title: L(sec.title) + ": " + L(t.title), p_seconds: null, p_answers: t.questions.map(q => ({id: q.id, s: (STATE.answers[q.id] || [])[0] || ""}))});
      STATE.saved[t.id] = r && r.success ? "ok" : "fail";
    } catch { STATE.saved[t.id] = "fail"; }
    save(); rerenderFoot(t.id);
  }

  // attempts of this book saved in the student's account (works on any device they log in on)
  async function loadServerTries() {
    try {
      const j = await PBB.rpc("get_student_progress", PBB.me());
      if (!j || !j.success) return;
      const map = {}, pre = C.book_code + ":";
      (j.attempts || []).forEach(a => {
        const tc = String(a.test_code || "");
        if (a.book_code !== C.book_code || !tc.startsWith(pre) || /:(mistakes|exam)$/.test(tc) || a.course_code !== COURSE) return;
        const id = tc.slice(pre.length);
        (map[id] = map[id] || []).push({at: Date.parse(a.date), score: Number(a.score) || 0, max: Number(a.max_score) || 0});
      });
      SERVER_TRIES = map;
      // a topic passed on another device is shown as passed here too
      Object.entries(map).forEach(([id, list]) => {
        const last = list.reduce((x, y) => (y.at > x.at ? y : x));
        if (!STATE.doneAt[id] || STATE.doneAt[id].at < last.at) STATE.doneAt[id] = last;
      });
      save(); render();
    } catch {}
  }

  /* ---------- events ---------- */
  function opened() {
    const sec = C.sections.find(s => s.id === ACTIVE);
    PBB.set("pbb_last_" + PBB.code, JSON.stringify({course: COURSE, title: sec.title, url: `test.html?course=${encodeURIComponent(COURSE)}&topic=${ACTIVE}`, at: Date.now()}));
    PBB.log("topic_open", {course: COURSE, book: C.book_code, section: ACTIVE, label: L(sec.title)});
  }
  function toTopic() {
    const top = $("secTop");
    if (top) window.scrollTo({top: top.getBoundingClientRect().top + window.scrollY - (parseInt(getComputedStyle(document.documentElement).getPropertyValue("--hdr")) || 110) - 8, behavior: "instant"});
  }
  function go(id) {
    if (!C.sections.some(s => s.id === id)) return;
    ACTIVE = id; STATE.active = id; PART = null; save();
    render();
    opened();
    toTopic();
  }

  document.addEventListener("click", e => {
    const lb = e.target.closest("[data-lang]");
    if (lb) { LANG = lb.dataset.lang; PBB.setLang(LANG); render(); return; }
    const mb = e.target.closest("[data-mode]");
    if (mb) { MODE = mb.dataset.mode; PBB.set("pbb_mode", MODE); render(); return; }
    const opt = e.target.closest(".opt");
    if (opt && !opt.disabled) {
      const qid = opt.dataset.q, v = opt.dataset.v;
      const f = findTest(qid.split(":")[0]); if (!f) return;
      const q = f.t.questions.find(x => x.id === qid);
      let cur = STATE.answers[qid] || [];
      if (q.answer.length > 1) cur = cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v];
      else cur = cur[0] === v ? [] : [v];
      STATE.answers[qid] = cur;
      // quiz: the answer shows once as many options are picked as there are right answers
      if (MODE === "quiz" && cur.length >= q.answer.length) {
        STATE.locked[qid] = true; save();
        const el = $("q-" + qid), idx = f.t.questions.indexOf(q);
        if (el) el.outerHTML = renderQ(f.t, q, idx);
        rerenderFoot(f.t.id);
        return;
      }
      save();
      opt.closest(".q").querySelectorAll(".opt").forEach(b => b.classList.toggle("sel", cur.includes(b.dataset.v)));
      rerenderFoot(f.t.id);
      return;
    }
    const chk = e.target.closest("[data-check]");
    if (chk) {
      const f = findTest(chk.dataset.check); if (!f) return;
      const missing = f.t.questions.filter(q => !(STATE.answers[q.id] || []).length).length;
      if (missing && !confirm(u("unanswered"))) return;
      STATE.checked[f.t.id] = true;
      STATE.doneAt[f.t.id] = {at: Date.now(), score: testScore(f.t), max: f.t.questions.length};
      (STATE.tries[f.t.id] = STATE.tries[f.t.id] || []).push(STATE.doneAt[f.t.id]);
      save(); rerenderTest(f.t.id);
      $("f-" + f.t.id)?.scrollIntoView({behavior: "smooth", block: "center"});
      saveResult(f.sec, f.t);
      return;
    }
    const rt = e.target.closest("[data-retry]");
    if (rt) {
      const f = findTest(rt.dataset.retry); if (!f) return;
      for (const q of f.t.questions) { delete STATE.answers[q.id]; delete STATE.locked[q.id]; }
      delete STATE.checked[f.t.id]; delete STATE.saved[f.t.id]; save(); rerenderTest(f.t.id);
      $("t-" + f.t.id)?.scrollIntoView({behavior: "smooth", block: "start"});
      return;
    }
    if (e.target.closest("#toTop")) { window.scrollTo({top: 0, behavior: "smooth"}); return; }
    const pt = e.target.closest("[data-part]");
    if (pt) { PART = pt.dataset.part; renderSection(); if (pt.dataset.up) toTopic(); return; }
    const g = e.target.closest("[data-go]");
    if (g) { go(g.dataset.go); return; }
  });

  const toTop = $("toTop");
  addEventListener("scroll", () => toTop.classList.toggle("show", window.scrollY > 500), {passive: true});

  (async () => {
    render();
    try {
      C = PBB.code ? await PBB.course(COURSE) : null;
      if (!C) throw new Error("no access");
    } catch (e) { $("err").classList.remove("hidden"); return; }
    const want = (params.get("topic") || STATE.active || "").replace(/[^a-z0-9_-]/gi, "");
    ACTIVE = C.sections.some(s => s.id === want) ? want : C.sections[0].id;
    $("app").classList.remove("hidden");
    render();
    loadServerTries();
    opened();
  })();
})();
