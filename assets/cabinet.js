/* Student cabinet: Профиль, Менің курстарым, Қатемен жұмыс, Прогресім - the same screens as in MagistPro.
   Everything comes from the database for a valid access code; the course is never a public file. */
(function () {
  "use strict";
  const { T, L, esc: E } = PBB, fmtDate = PBB.date, fmtTime = PBB.time;
  const pct = v => `${Math.round(Number(v) || 0)}%`;
  const isRetry = a => /:mistakes$/.test(a.test_code || "");
  const root = document.getElementById("cabinet");
  let ACCESS_SESSION = null; // {code, customer_name, expires_at, courses:[code], info:{code:{title,title_ru}}}
  const CACHE = { dash: {}, attempts: [], mistakes: [], courses: {} };
  const courseTitle = code => { const c = ACCESS_SESSION.info[code] || {}; return T(c.title, c.title_ru || c.title) || code; };

  const ICON = {
    profile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    courses: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg>',
    mistakes: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>',
    progress: '<svg viewBox="0 0 24 24"><path d="M4 19h16"/><path d="M5 15l4-4 4 3 6-7"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/></svg>',
    logout: '<svg viewBox="0 0 24 24"><path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/></svg>',
    menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'
  };


  /* ---------------- data ---------------- */
  // course JSON -> tests, topics and questions by id. A test key is the test_code of a saved attempt: "<book>:<test id>".
  function outline(json) {
    const c = { json, _tests: [], sections: [], byQ: {} };
    json.sections.forEach(s => {
      const keys = s.items.map(t => `${json.book_code}:${t.id}`);
      c.sections.push({ id: s.id, title: s.title, card: s.card, tests: keys, n: s.items.reduce((a, t) => a + t.questions.length, 0) });
      s.items.forEach(t => { c._tests.push({ key: `${json.book_code}:${t.id}`, n: t.questions.length }); t.questions.forEach(q => { c.byQ[q.id] = { q, test: t, section: s }; }); });
    });
    return c;
  }
  async function loadAll() {
    const me = PBB.me();
    const s = await PBB.rpc("get_session", me);
    if (!s || !s.success) return false;
    ACCESS_SESSION = { code: PBB.code, customer_name: s.name, expires_at: s.expires_at, courses: s.courses.map(c => c.code), info: Object.fromEntries(s.courses.map(c => [c.code, c])) };
    const [d, p, m] = await Promise.all([PBB.rpc("get_student_dashboard", me), PBB.rpc("get_student_progress", me), PBB.rpc("get_student_mistakes", me),
      ...ACCESS_SESSION.courses.map(async code => { const j = await PBB.course(code); if (j) CACHE.courses[code] = outline(j); })]);
    CACHE.dash = d; CACHE.attempts = p.attempts || []; CACHE.mistakes = m.mistakes || [];
    return true;
  }
  const doneKeys = code => new Set(CACHE.attempts.filter(a => a.course_code === code && !isRetry(a)).map(a => a.test_code));
  function courseProgress(code) {
    const c = CACHE.courses[code];
    if (!c) return null;
    const done = doneKeys(code), testsDone = c._tests.filter(t => done.has(t.key)).length;
    const last = CACHE.attempts.filter(a => a.course_code === code).slice(-1)[0];
    return { questions: c._tests.reduce((n, t) => n + t.n, 0), tests: c._tests.length, testsDone, topics: c.sections.length,
      topicsDone: c.sections.filter(s => s.tests.every(k => done.has(k))).length, percent: Math.round(testsDone / c._tests.length * 100), last: last ? last.date : null };
  }
  const topicName = kk => { for (const c of Object.values(CACHE.courses)) { const s = c.sections.find(x => x.title.kk === kk); if (s) return L(s.title); } return kk; };
  function accessInfo() {
    const exp = new Date(ACCESS_SESSION.expires_at), days = Math.ceil((exp - new Date()) / 86400000);
    return { date: fmtDate(exp), days, active: days > 0 };
  }
  // the last opened topic or exam on this device: {course, url, title, at}
  function lastOpened() { try { const x = JSON.parse(PBB.get("pbb_last_" + PBB.code) || "null"); return x && ACCESS_SESSION.courses.includes(x.course) ? x : null; } catch { return null; } }
  const continueCard = x => x ? `<section class="mpc-card mpc-continue">
        <div><small>${T("Соңғы ашылған", "Последнее открытое")}</small><b>${E(courseTitle(x.course))}: ${E(L(x.title))}</b><span>${fmtTime(x.at)}</span></div>
        <a class="mpc-btn" href="${E(x.url)}">${T("Жалғастыру", "Продолжить")} →</a>
      </section>` : "";

  /* ---------------- layout ---------------- */
  const langSeg = () => `<div class="mpc-seg mpc-lang"><button type="button" class="${PBB.lang !== "ru" ? "on" : ""}" data-lang="kk">ҚАЗ</button><button type="button" class="${PBB.lang === "ru" ? "on" : ""}" data-lang="ru">РУС</button></div>`;
  const initialsOf = name => name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
  function sidebar(active) {
    const name = ACCESS_SESSION.customer_name || T("Пайдаланушы", "Пользователь"), ai = accessInfo();
    const item = (key, label, badge) => `<button type="button" class="${active === key ? "on" : ""}" data-go="${key}"><i>${ICON[key]}</i><span>${label}</span>${badge ? `<b class="mpc-badge">${badge}</b>` : ""}</button>`;
    return `<aside class="magist-lms-side mpc-side">
      <div class="mpc-brand"><img src="assets/icon.svg" alt=""><span>ПББ <b>Информатика</b></span></div>
      <div class="mpc-me"><span class="mpc-ava">${E(initialsOf(name))}</span><span><b>${E(name)}</b><small>${T(`${ai.days} күн қалды`, `Осталось ${ai.days} дн.`)}</small></span></div>
      <nav class="mpc-nav">
        ${item("profile", T("Профиль", "Профиль"))}
        ${item("courses", T("Менің курстарым", "Мои курсы"))}
        ${item("mistakes", T("Қатемен жұмыс", "Работа над ошибками"), CACHE.mistakes.length)}
        ${item("progress", T("Прогресім", "Мой прогресс"))}
      </nav>
      <div class="mpc-nav-bottom">${langSeg()}</div>
      <nav class="mpc-nav">
        <button type="button" data-act="home"><i>${ICON.home}</i><span>${T("Басты бет", "Главная страница")}</span></button>
        <button type="button" data-act="logout"><i>${ICON.logout}</i><span>${T("Шығу", "Выйти")}</span></button>
      </nav>
    </aside>`;
  }
  const shell = (active, inner) => `<div class="magist-lms-shell mpc">${sidebar(active)}<div class="mpc-shade" data-act="menu"></div>
      <main class="magist-lms-main mpc-main">
        <div class="mpc-top"><button type="button" class="mpc-burger" data-act="menu" aria-label="${T("Мәзір", "Меню")}">${ICON.menu}</button><span class="mpc-top-brand">ПББ <b>Информатика</b></span>${langSeg()}</div>
        ${inner}
      </main></div>`;
  const head = (title, sub) => `<div class="mpc-head"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div>`;
  const bar = p => `<div class="mpc-bar"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`;

  /* ---------------- profile ---------------- */
  function pageProfile() {
    const d = CACHE.dash || {};
    const ai = accessInfo();
    const courses = ACCESS_SESSION.courses || [];
    const last = lastOpened();
    const real = CACHE.attempts.filter(a => !isRetry(a));
    const lastAct = CACHE.attempts.length ? CACHE.attempts[CACHE.attempts.length - 1].date : null;
    const progs = courses.map(courseProgress).filter(Boolean);
    const overall = progs.length ? Math.round(progs.reduce((a, p) => a + p.percent, 0) / progs.length) : null;
    const name = ACCESS_SESSION.customer_name || T("Пайдаланушы", "Пользователь");
    const initials = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase() || "M";
    // The dashboard gives two lists without a threshold: with few topics both hold the same ones.
    // Every topic goes to exactly one side: below 80% weak, from 80% strong.
    const topics = {};
    [...(d.weak_topics || []), ...(d.strong_topics || [])].forEach(t => { const k = t.topic_title; if (k && !topics[k]) topics[k] = t; });
    const allT = Object.values(topics), acc = t => Number(t.accuracy) || 0;
    const weak = allT.filter(t => acc(t) < 80).sort((a, b) => acc(a) - acc(b)).slice(0, 4);
    const strong = allT.filter(t => acc(t) >= 80).sort((a, b) => acc(b) - acc(a)).slice(0, 4);
    const topicRow = t => `<div class="mpc-trow"><span>${E(topicName(t.topic_title))}</span><b>${pct(t.accuracy)}</b></div>`;

    return head(T("Профиль", "Профиль"), "") + `
      <section class="mpc-card mpc-hero">
        <span class="mpc-ava big">${E(initials)}</span>
        <div class="mpc-hero-main">
          <h2>${E(name)}</h2>
          <div class="mpc-pills">
            <span class="mpc-pill ${ai.active ? "ok" : "bad"}">${ai.active ? T("Қолжетімділік белсенді", "Доступ активен") : T("Мерзімі аяқталды", "Срок доступа истёк")}</span>
            <span class="mpc-pill">${T("Мерзімі", "До")}: ${ai.date}${ai.days != null && ai.active ? ` · ${T(`${ai.days} күн қалды`, `осталось ${ai.days} дн.`)}` : ""}</span>
          </div>
        </div>
      </section>

      ${continueCard(last)}

      <section class="mpc-stats">
        <div class="mpc-stat"><small>${T("Курс прогресі", "Прогресс курсов")}</small><b>${overall == null ? "-" : overall + "%"}</b></div>
        <div class="mpc-stat"><small>${T("Орташа нәтиже", "Средний результат")}</small><b>${real.length ? pct(real.reduce((a, x) => a + Number(x.percentage || 0), 0) / real.length) : pct(d.average_percentage)}</b></div>
        <div class="mpc-stat"><small>${T("Өтілген тест", "Пройдено тестов")}</small><b>${real.length || d.total_attempts || 0}</b></div>
        <div class="mpc-stat ${CACHE.mistakes.length ? "warn" : ""}"><small>${T("Қатемен жұмыс", "Ошибки")}</small><b>${CACHE.mistakes.length}</b></div>
      </section>

      <section class="mpc-card">
        <div class="mpc-card-head"><h3>${T("Курстар бойынша прогресс", "Прогресс по курсам")}</h3><button type="button" class="mpc-link" data-go="courses">${T("Барлығы", "Все")} →</button></div>
        ${courses.length ? courses.map(code => { const p = courseProgress(code); return `<div class="mpc-crow">
          <div class="mpc-crow-t"><b>${E(courseTitle(code))}</b><span>${p ? `${p.topicsDone}/${p.topics} ${T("тақырып", "тем")} · ${p.percent}%` : T("Оқу материалдары", "Учебные материалы")}</span></div>
          ${p ? bar(p.percent) : ""}</div>`; }).join("") : `<div class="mpc-empty">${T("Курстар жоқ", "Нет курсов")}</div>`}
      </section>

      ${weak.length || strong.length ? `<section class="mpc-two">
        <div class="mpc-card"><h3>${T("Әлсіз тақырыптар", "Слабые темы")}</h3><p class="mpc-sub">${T("Нәтиже 80%-дан төмен", "Результат ниже 80%")}</p>${weak.length ? weak.map(topicRow).join("") : `<div class="mpc-empty sm">${T("Әлсіз тақырып жоқ", "Слабых тем нет")}</div>`}</div>
        <div class="mpc-card"><h3>${T("Күшті тақырыптар", "Сильные темы")}</h3><p class="mpc-sub">${T("Нәтиже 80% және жоғары", "Результат 80% и выше")}</p>${strong.length ? strong.map(topicRow).join("") : `<div class="mpc-empty sm">${T("Әзірге жоқ - 80%-ға жеткен тақырып осында шығады", "Пока нет - здесь появятся темы от 80%")}</div>`}</div>
      </section>` : ""}

      <section class="mpc-card">
        <h3>${T("Аккаунт", "Аккаунт")}</h3>
        <div class="mpc-info"><span>${T("Кіру коды", "Код доступа")}</span><b>${E(ACCESS_SESSION.code || "")}</b></div>
        <div class="mpc-info"><span>${T("Қолжетімді курстар", "Доступные курсы")}</span><b>${courses.length}</b></div>
        <div class="mpc-info"><span>${T("Құрылғылар", "Устройства")}</span><b>${d.devices_used || 0} / ${d.max_devices || 4}</b></div>
        <div class="mpc-info"><span>${T("Қолжетімділік мерзімі", "Срок доступа")}</span><b>${ai.date}</b></div>
        <div class="mpc-info"><span>${T("Соңғы белсенділік", "Последняя активность")}</span><b>${fmtTime(lastAct)}</b></div>
      </section>`;
  }

  /* ---------------- courses ---------------- */
  function pageCourses() {
    const courses = ACCESS_SESSION.courses;
    return head(T("Менің курстарым", "Мои курсы"), T("Сізге қолжетімді курстар", "Доступные вам курсы")) +
      (courses.length ? `<div class="mpc-courses">${courses.map(code => {
        const p = courseProgress(code), started = p && p.last;
        return `<article class="mpc-card mpc-course">
          <div class="mpc-course-ic">${E(courseTitle(code).charAt(0))}</div>
          <div class="mpc-course-main">
            <h3>${E(courseTitle(code))}</h3>
            <span>${p ? `${p.topics} ${T("тақырып", "тем")} · ${p.questions} ${T("сұрақ", "вопросов")}${p.last ? ` · ${T("соңғы рет", "последний раз")} ${fmtDate(p.last)}` : ""}` : ""}</span>
            ${p ? `<div class="mpc-course-p">${bar(p.percent)}<b>${p.percent}%</b></div>` : ""}
          </div>
          <button type="button" class="mpc-btn" data-go="course/${E(code)}">${started ? T("Жалғастыру", "Продолжить") : T("Ашу", "Открыть")} →</button>
        </article>`;
      }).join("")}</div>` : `<div class="mpc-empty">${T("Курстар жоқ", "Нет курсов")}</div>`);
  }

  /* ---------------- one course: topics and the mock exam ---------------- */
  let COURSE_GROUP = 0;
  function pageCourse(code) {
    const c = CACHE.courses[code], p = courseProgress(code), done = doneKeys(code), last = lastOpened();
    if (!c) return pageCourses();
    const q = encodeURIComponent(code), ex = c.json.exam, n = Object.values(ex.plan).reduce((a, b) => a + b, 0) + ex.contexts * 5;
    const exams = CACHE.attempts.filter(a => a.course_code === code && /:exam$/.test(a.test_code));
    const topics = c.sections.map((s, i) => {
      const d = s.tests.filter(k => done.has(k)).length, all = d === s.tests.length;
      return `<article class="mpc-card mpc-book${all ? " done" : ""}">
        <div class="mpc-book-n">${all ? "✓" : String(i + 1).padStart(2, "0")}</div>
        <div class="mpc-book-main"><h3>${E(L(s.title))}</h3><span>${s.tests.length} ${T("тест", "тест.")} · ${s.n} ${T("сұрақ", "вопросов")}</span>
          <div class="mpc-course-p">${bar(d / s.tests.length * 100)}<b>${d}/${s.tests.length}</b></div></div>
        <a class="mpc-btn ${d ? "" : "ghost"}" href="test.html?course=${q}&topic=${E(s.id)}">${d ? T("Жалғастыру", "Продолжить") : T("Ашу", "Открыть")} →</a>
      </article>`;
    }).join("");
    const exam = `<section class="mpc-card mpc-exam"><h3>${T("ПББ форматындағы сынақ", "Пробный тест в формате ОЗП")}</h3>
        <ul><li>${T(`${n} сұрақ, ${ex.minutes} минут - ресми ережедегідей`, `${n} вопросов, ${ex.minutes} минут - как в официальных правилах`)}</li>
        <li>${T("Әр жолы сұрақтар жаңадан іріктеледі", "Каждый раз вопросы подбираются заново")}</li>
        <li>${T("Соңында нәтижеңіз қай санатқа жететінін көресіз", "В конце увидите, на какую категорию хватает результата")}</li></ul>
        <a class="mpc-btn" href="exam.html?course=${q}">${PBB.get(`pbb_exam_${PBB.code}_${code}`) ? T("Сынақты жалғастыру", "Продолжить тест") : T("Сынақты бастау", "Начать тест")} →</a></section>
      ${exams.length ? `<section class="mpc-card"><h3>${T("Сынақ нәтижелері", "Результаты пробных тестов")}</h3>${exams.slice(-20).reverse().map(a => `<div class="mpc-hrow"><div><b>${fmtTime(a.date)}</b></div><div class="mpc-hscore ${a.percentage >= 70 ? "ok" : a.percentage < 50 ? "bad" : ""}">${a.score}/${a.max_score}<small>${pct(a.percentage)}</small></div></div>`).join("")}</section>` : ""}`;
    const groups = [[T("Тақырыптар", "Темы"), c.sections.length], [T("Сынақ тест", "Пробный тест"), exams.length]];
    return `<button type="button" class="mpc-back" data-go="courses">← ${T("Менің курстарым", "Мои курсы")}</button>
      <div class="mpc-head"><h1>${E(courseTitle(code))}</h1><p>${p.topics} ${T("тақырып", "тем")} · ${p.questions} ${T("сұрақ", "вопросов")}</p></div>
      <section class="mpc-card mpc-cprog"><div class="mpc-crow-t"><b>${T("Курс прогресі", "Прогресс курса")}</b><span>${p.topicsDone}/${p.topics} ${T("тақырып өтілді", "тем пройдено")} · ${p.percent}%</span></div>${bar(p.percent)}</section>
      ${continueCard(last && last.course === code ? last : null)}
      <div class="mpc-chips">${groups.map(([t, k], i) => `<button type="button" class="mpc-chip ${i === COURSE_GROUP ? "on" : ""}" data-group="${i}">${t}${k ? `<b>${k}</b>` : ""}</button>`).join("")}</div>
      ${COURSE_GROUP ? exam : `<div class="mpc-books">${topics}</div>`}`;
  }

  /* ---------------- mistakes ---------------- */
  let MIST_COURSE = null;
  const found = m => CACHE.courses[m.course_code] && CACHE.courses[m.course_code].byQ[m.question_id];
  function pageMistakes() {
    const courses = ACCESS_SESSION.courses;
    if (!courses.includes(MIST_COURSE)) MIST_COURSE = courses.find(c => CACHE.mistakes.some(m => m.course_code === c)) || courses[0];
    const chips = courses.map(c => `<button type="button" class="mpc-chip ${c === MIST_COURSE ? "on" : ""}" data-mist="${E(c)}">${E(courseTitle(c))}<b>${CACHE.mistakes.filter(m => m.course_code === c).length}</b></button>`).join("");
    const items = CACHE.mistakes.filter(m => m.course_code === MIST_COURSE && found(m)), groups = {};
    items.forEach(m => { const s = found(m).section; (groups[s.id] = groups[s.id] || { title: L(s.title), items: [] }).items.push(m); });
    const body = !items.length ? `<div class="mpc-empty good">${T("Қате жоқ. Тест тапсырған сайын қате жауаптар осында жиналады.", "Ошибок нет. Неверные ответы из тестов будут собираться здесь.")}</div>`
      : `<div class="mpc-m-how">${T(`${items.length} сұрақ. Әр сұрақты қайта шешіп көріңіз: дұрыс таңдасаңыз, ол тізімнен шығады. Қиын болса, «Дұрыс жауапты көрсету» батырмасын басыңыз.`, `Вопросов: ${items.length}. Попробуйте решить каждый ещё раз: если ответите верно, он уйдёт из списка. Если сложно, нажмите «Показать правильный ответ».`)}</div>` +
        Object.values(groups).map(g => `<div class="mpc-mgroup"><h3>${E(g.title)} <span>${g.items.length}</span></h3>${g.items.map(mistakeCard).join("")}</div>`).join("");
    return head(T("Қатемен жұмыс", "Работа над ошибками"), T("Қате жауап берген сұрақтарыңыз. Дұрыс шешсеңіз, тізімнен шығады.", "Вопросы, где вы ошиблись. Решите правильно, и вопрос уйдёт из списка.")) + `<div class="mpc-chips">${chips}</div>${body}`;
  }
  function mistakeCard(m) {
    const { q, test } = found(m), was = m.selected_answer, times = m.wrong_count;
    return `<div class="mpc-card mpc-m mpc-q" data-mk="${E(m.question_id)}">
      <div class="mpc-m-meta">${E(L(test.title))} · ${times > 1 ? T(`${times} рет қате`, `ошибок: ${times}`) : T("1 рет қате", "1 ошибка")} · ${fmtDate(m.date)}</div>
      ${test.ctx ? `<details class="mpc-ctx"><summary>${T("Тапсырма мәтіні", "Текст задания")}</summary>${test.ctx}</details>` : ""}
      <div class="mpc-m-q">${q.html}</div>${q.extra || ""}
      <div class="mpc-m-was">${T(`Сіз <b>${E(was)}</b> нұсқасын таңдадыңыз - бұл қате. Дұрыс жауапты тауып көріңіз.`, `Вы выбрали <b>${E(was)}</b> - это неверно. Попробуйте найти правильный ответ.`)}</div>
      <div class="mpc-m-opts">${q.options.map(o => `<button type="button" class="mpc-opt${was === o.v ? " was" : ""}" data-v="${E(o.v)}"><span class="l">${E(o.v)}</span><span class="o">${o.html}</span>${was === o.v ? `<em class="mpc-was-tag">${T("сіздің жауабыңыз", "ваш ответ")}</em>` : ""}</button>`).join("")}</div>
      <div class="mpc-m-act"><button type="button" class="mpc-btn ghost mpc-reveal">${T("Дұрыс жауапты көрсету", "Показать правильный ответ")}</button></div>
      <div class="mpc-m-res"></div>
    </div>`;
  }
  const cardMistake = card => CACHE.mistakes.find(m => m.course_code === MIST_COURSE && m.question_id === card.dataset.mk);
  function retry(btn) {
    const card = btn.closest(".mpc-q");
    if (!card.classList.contains("done")) finishRetry(card, [btn.dataset.v]);
  }
  // shows the answer without counting it: the question stays in the list for another try later
  function reveal(btn) {
    const card = btn.closest(".mpc-q");
    const m = cardMistake(card), f = m && found(m);
    if (!f || card.classList.contains("done")) return;
    card.classList.add("done");
    card.querySelector(".mpc-m-act").remove();
    card.querySelectorAll(".mpc-opt").forEach(b => { b.disabled = true; b.classList.remove("sel"); if (f.q.answer.includes(b.dataset.v)) b.classList.add("right"); });
    card.querySelector(".mpc-m-res").innerHTML = `<div class="mpc-verdict ok">${T("Дұрыс жауап", "Правильный ответ")}: ${E(f.q.answer.join(", "))}</div>${f.q.explain ? `<div class="mpc-expl">${f.q.explain}</div>` : ""}<div class="mpc-saving">${T("Сұрақ тізімде қалады. Келесі жолы өзіңіз шешіп көріңіз.", "Вопрос останется в списке. В следующий раз решите его сами.")}</div>`;
  }

  async function finishRetry(card, picked) {
    const m = cardMistake(card), f = m && found(m);
    if (!f) return;
    const ok = picked[0] === f.q.answer[0];
    card.classList.add("done");
    card.querySelector(".mpc-m-act").remove();
    card.querySelectorAll(".mpc-opt").forEach(b => { b.disabled = true; b.classList.remove("was"); if (f.q.answer.includes(b.dataset.v)) b.classList.add("right"); else if (picked.includes(b.dataset.v)) b.classList.add("wrong"); });
    card.querySelectorAll(".mpc-was-tag").forEach(x => x.remove());
    const res = card.querySelector(".mpc-m-res");
    res.innerHTML = `<div class="mpc-verdict ${ok ? "ok" : "bad"}">${ok ? T("Дұрыс! Сұрақ тізімнен шығады.", "Верно! Вопрос уйдёт из списка.") : T(`Тағы қате. Дұрыс жауап: ${f.q.answer[0]}. Түсіндірмені оқып шығыңыз.`, `Снова неверно. Правильный ответ: ${f.q.answer[0]}. Прочитайте объяснение.`)}</div>${f.q.explain ? `<div class="mpc-expl">${f.q.explain}</div>` : ""}<div class="mpc-saving">${T("Сақталуда…", "Сохраняем…")}</div>`;
    const line = res.querySelector(".mpc-saving"), book = CACHE.courses[m.course_code].json.book_code;
    try {
      const r = await PBB.rpc("save_test_result", { ...PBB.me(), p_course_code: m.course_code, p_book_code: book, p_section_code: f.section.id, p_section_title: f.section.title.kk,
        p_test_code: `${book}:mistakes`, p_test_title: "Қатемен жұмыс", p_seconds: null, p_answers: [{ id: f.q.id, s: picked[0] }] });
      if (!r || !r.success) throw new Error("save");
      line.textContent = T("Сақталды", "Сохранено");
      if (ok) CACHE.mistakes = CACHE.mistakes.filter(x => x !== m);
      else { m.wrong_count++; m.selected_answer = picked[0]; }
      const badge = root.querySelector(".mpc-badge");
      if (badge) badge.textContent = CACHE.mistakes.length || "";
    } catch { line.textContent = T("Сақталмады. Бетті жаңартып, қайталап көріңіз.", "Не сохранилось. Обновите страницу и попробуйте ещё раз."); }
  }

  /* ---------------- progress ---------------- */
  function chart(points) {
    if (points.length < 2) return `<div class="mpc-empty sm">${T("График екі тесттен кейін шығады.", "График появится после двух тестов.")}</div>`;
    const W = 640, H = 200, P = 28;
    const xs = i => P + (W - 2 * P) * (points.length === 1 ? 0.5 : i / (points.length - 1));
    const ys = v => H - P - (H - 2 * P) * (v / 100);
    const line = points.map((p, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)},${ys(p.v).toFixed(1)}`).join(" ");
    const area = `${line} L${xs(points.length - 1).toFixed(1)},${H - P} L${xs(0).toFixed(1)},${H - P} Z`;
    const grid = [0, 50, 100].map(v => `<line x1="${P}" x2="${W - P}" y1="${ys(v)}" y2="${ys(v)}" class="g"/><text x="4" y="${ys(v) + 4}" class="t">${v}%</text>`).join("");
    const dots = points.map((p, i) => `<circle cx="${xs(i).toFixed(1)}" cy="${ys(p.v).toFixed(1)}" r="3.5"><title>${E(p.label)}: ${Math.round(p.v)}%</title></circle>`).join("");
    return `<svg class="mpc-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}<path d="${area}" class="a"/><path d="${line}" class="l"/>${dots}</svg>
      <div class="mpc-chart-x"><span>${fmtDate(points[0].date)}</span><span>${fmtDate(points[points.length - 1].date)}</span></div>`;
  }

  function sectionName(a) {
    if (/:exam$/.test(a.test_code)) return T("Сынақ тест", "Пробный тест");
    const s = CACHE.courses[a.course_code] && CACHE.courses[a.course_code].sections.find(x => x.id === a.section_code);
    return s ? L(s.title) : a.section_title || "";
  }

  function pageProgress() {
    const real = CACHE.attempts.filter(a => !isRetry(a));
    if (!real.length) return head(T("Прогресім", "Мой прогресс"), "") + `<div class="mpc-empty">${T("Тест тапсырғаннан кейін мұнда нәтижелеріңіз бен прогресіңіз шығады.", "После первого теста здесь появятся ваши результаты и прогресс.")}</div>`;
    const points = real.slice(-30).map(a => ({ v: Number(a.percentage) || 0, date: a.date, label: a.test_title || "" }));
    const first = real.slice(0, 5), lastN = real.slice(-5);
    const avg = arr => arr.reduce((s, a) => s + Number(a.percentage || 0), 0) / arr.length;
    const delta = real.length >= 6 ? Math.round(avg(lastN) - avg(first)) : null;
    // by topic: last result per section
    const topics = {};
    real.forEach(a => { const k = (a.course_code || "") + "|" + (a.book_code || "") + "|" + (a.section_code || a.section_title || ""); const t = topics[k] = topics[k] || { title: sectionName(a), course: a.course_code, n: 0, best: 0, last: 0, date: null }; t.n++; t.best = Math.max(t.best, Number(a.percentage) || 0); t.last = Number(a.percentage) || 0; t.date = a.date; });
    const tlist = Object.values(topics).sort((a, b) => a.last - b.last);
    const week = real.filter(a => new Date(a.date) > new Date(Date.now() - 7 * 86400000)).length;
    return head(T("Прогресім", "Мой прогресс"), T("Нәтижелеріңіз уақыт бойынша", "Ваши результаты во времени")) + `
      <section class="mpc-stats">
        <div class="mpc-stat"><small>${T("Барлық тест", "Всего тестов")}</small><b>${real.length}</b></div>
        <div class="mpc-stat"><small>${T("Орташа нәтиже", "Средний результат")}</small><b>${pct(avg(real))}</b></div>
        <div class="mpc-stat"><small>${T("Ең жақсы", "Лучший")}</small><b>${pct(Math.max(...real.map(a => Number(a.percentage) || 0)))}</b></div>
        <div class="mpc-stat ${delta != null && delta < 0 ? "warn" : delta > 0 ? "good" : ""}"><small>${T("Өзгеріс", "Изменение")}</small><b>${delta == null ? "-" : (delta > 0 ? "+" : "") + delta + "%"}</b></div>
      </section>
      <section class="mpc-card"><div class="mpc-card-head"><h3>${T("Нәтиже динамикасы", "Динамика результатов")}</h3><span class="mpc-muted">${T(`Осы аптада: ${week} тест`, `На этой неделе: ${week} тест.`)}</span></div>${chart(points)}</section>
      <section class="mpc-card"><h3>${T("Тақырыптар бойынша", "По темам")}</h3>
        ${tlist.map(t => `<div class="mpc-topic"><div class="mpc-topic-t"><b>${E(t.title)}</b><span>${T("Соңғы", "Последний")}: ${Math.round(t.last)}% · ${T("ең жақсы", "лучший")}: ${Math.round(t.best)}% · ${t.n} ${T("рет", "раз")}</span></div>${bar(t.last)}</div>`).join("")}
      </section>
      <section class="mpc-card"><h3>${T("Тест тарихы", "История тестов")}</h3>
        <div class="mpc-hist">${real.slice().reverse().slice(0, 60).map(a => `<div class="mpc-hrow"><div><b>${E(/:exam$/.test(a.test_code) ? sectionName(a) : a.test_title || "-")}</b><span>${E(courseTitle(a.course_code))} · ${fmtTime(a.date)}</span></div><div class="mpc-hscore ${Number(a.percentage) >= 70 ? "ok" : Number(a.percentage) < 40 ? "bad" : ""}">${a.score}/${a.max_score}<small>${pct(a.percentage)}</small></div></div>`).join("")}</div>
      </section>`;
  }

  /* ---------------- render ---------------- */
  function render() {
    const [tab, arg] = location.hash.slice(1).split("/");
    const code = decodeURIComponent(arg || ""), isCourse = tab === "course" && ACCESS_SESSION.courses.includes(code);
    const pages = { profile: pageProfile, courses: pageCourses, mistakes: pageMistakes, progress: pageProgress };
    root.innerHTML = shell(isCourse ? "courses" : pages[tab] ? tab : "profile", isCourse ? pageCourse(code) : (pages[tab] || pageProfile)());
    document.title = `${root.querySelector("h1").textContent} - ПББ Информатика`;
    if (isCourse) PBB.log("course_open", { course: code, label: courseTitle(code) });
  }
  const errorCard = text => { root.innerHTML = `<div class="mpc-loading err"><div style="text-align:center;padding:20px">${text}<br><br><button type="button" class="mpc-btn" data-act="reload" style="background:#7a0e20;color:#fff">${T("Қайталау", "Повторить")}</button></div></div>`; };
  function loginForm(msg) {
    root.innerHTML = `<div class="login"><form><img src="assets/icon.svg" width="44" height="44" alt=""><h1>${T("Жеке кабинетке кіру", "Вход в личный кабинет")}</h1>
      <p>${T("Курсты сатып алғаннан кейін берілген кодты енгізіңіз.", "Введите код, который вы получили после покупки курса.")}</p>
      <input name="code" placeholder="PBB-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="${T("Кіру коды", "Код доступа")}">
      <button>${T("Кіру", "Войти")}</button><p class="msg" role="alert">${msg || ""}</p><a href="./">← ${T("Басты бет", "Главная страница")}</a></form></div>`;
    root.querySelector("form").onsubmit = async e => {
      e.preventDefault(); const f = e.target, b = f.querySelector("button"), m = f.querySelector(".msg");
      b.disabled = true; m.textContent = ""; const err = await PBB.login(f.code.value); b.disabled = false;
      if (err) m.textContent = err; else start();
    };
  }
  function nameForm() {
    root.innerHTML = `<div class="login"><form><h1>${T("Қош келдіңіз!", "Добро пожаловать!")}</h1><p>${T("Есіміңізді жазыңыз: кабинетте осылай көрінеді.", "Напишите ваше имя: так вы будете подписаны в кабинете.")}</p>
      <input name="n" maxlength="60" placeholder="${T("Есіміңіз", "Ваше имя")}" autocomplete="name" aria-label="${T("Есіміңіз", "Ваше имя")}"><button>${T("Жалғастыру", "Продолжить")}</button><p class="msg" role="alert"></p></form></div>`;
    root.querySelector("form").onsubmit = async e => {
      e.preventDefault(); const m = e.target.querySelector(".msg");
      try { const r = await PBB.rpc("set_access_name", { ...PBB.me(), p_name: e.target.n.value }); if (!r.success) { m.textContent = T("Есіміңізді толық жазыңыз.", "Напишите имя полностью."); return; } ACCESS_SESSION.customer_name = r.name; render(); }
      catch { m.textContent = T("Сақталмады. Қайталап көріңіз.", "Не сохранилось. Попробуйте ещё раз."); }
    };
  }
  async function start() {
    if (!PBB.code) return loginForm();
    root.innerHTML = '<div class="mpc-loading"><span></span></div>';
    let ok;
    try { ok = await loadAll(); } catch (e) { console.error(e); return errorCard(T("Деректер жүктелмеді. Интернетті тексеріңіз.", "Данные не загрузились. Проверьте интернет.")); }
    // blocked, expired or this device was removed: the code has to be entered again
    if (!ok) { PBB.logout(); return loginForm(T("Кодты қайта енгізіңіз.", "Введите код ещё раз.")); }
    if (!ACCESS_SESSION.customer_name) return nameForm();
    PBB.log("visit"); render();
  }
  const go = h => { if (location.hash === "#" + h) render(); else location.hash = h; };
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-go],[data-act],[data-lang],[data-group],[data-mist],.mpc-opt,.mpc-reveal");
    if (!b) return;
    const d = b.dataset;
    if (d.go) go(d.go);
    else if (d.lang) { PBB.setLang(d.lang); render(); }
    else if (d.group) { COURSE_GROUP = +d.group; render(); }
    else if (d.mist) { MIST_COURSE = d.mist; render(); }
    else if (d.act === "menu") root.querySelector(".magist-lms-shell").classList.toggle("side-open");
    else if (d.act === "home") location.href = "./";
    else if (d.act === "logout") { PBB.logout(); location.href = "./"; }
    else if (d.act === "reload") start();
    else if (b.classList.contains("mpc-opt")) retry(b);
    else if (b.classList.contains("mpc-reveal")) reveal(b);
  });
  addEventListener("hashchange", () => { if (ACCESS_SESSION && ACCESS_SESSION.customer_name) render(); });
  addEventListener("pageshow", e => { if (e.persisted) start(); }); // back from a test: fresh results
  start();
})();
