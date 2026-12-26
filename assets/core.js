/* Shared by all pages: language, access code of this browser, calls to the database, activity log. */
(function () {
  "use strict";
  const CFG = window.PBB_CONFIG, base = CFG.url || location.origin;
  const get = k => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
  const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
  const pad = n => String(n).padStart(2, "0");
  const P = window.PBB = {
    lang: get("pbb_lang") === "ru" ? "ru" : "kk", get, set,
    T: (kk, ru) => (P.lang === "ru" ? ru : kk),
    L: v => (v && typeof v === "object" ? v[P.lang] || v.kk : v) || "",
    esc: s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
    date: v => { const d = new Date(v); return !v || isNaN(d) ? "-" : `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; },
    time: v => { const d = new Date(v); return !v || isNaN(d) ? "-" : `${P.date(v)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; },
    setLang(l) { P.lang = l === "ru" ? "ru" : "kk"; set("pbb_lang", P.lang); document.documentElement.lang = P.lang; },
    async rpc(name, args = {}, opt = {}) {
      const h = { "Content-Type": "application/json" };
      if (CFG.key) h.apikey = CFG.key;
      const r = await fetch(`${base}/rest/v1/rpc/${name}`, { method: "POST", headers: h, body: JSON.stringify(args), ...opt });
      const t = await r.text();
      if (!r.ok) { const e = new Error(`${name}: ${r.status} ${t}`); e.status = r.status; throw e; }
      return t ? JSON.parse(t) : null;
    },
    get code() { return get("pbb_code"); },
    device() {
      let d = get("pbb_device");
      if (!d) { d = crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, "0")).join(""); set("pbb_device", d); }
      return d;
    },
    me: () => ({ p_code: P.code, p_device_id: P.device() }),
    // "" when logged in, else the text to show
    async login(code) {
      code = String(code || "").trim().toUpperCase();
      if (!code) return P.T("Кодты енгізіңіз.", "Введите код.");
      let r;
      try { r = await P.rpc("login_with_access_code", { p_code: code, p_device_id: P.device(), p_device_fingerprint: `${navigator.platform || ""} ${screen.width}x${screen.height}` }); }
      catch { return P.T("Байланыс болмады. Интернетті тексеріп, қайталап көріңіз.", "Нет связи. Проверьте интернет и попробуйте ещё раз."); }
      if (r && r.success) { set("pbb_code", code); P.log("login"); return ""; }
      return ({
        wrong_code: P.T("Мұндай код табылмады. Қатесіз көшіргеніңізді тексеріңіз.", "Такой код не найден. Проверьте, верно ли он скопирован."),
        blocked: P.T("Бұл код уақытша жабылған. Бізге жазыңыз.", "Этот код закрыт. Напишите нам."),
        expired: P.T("Қолжетімділік мерзімі аяқталды. Ұзарту үшін бізге жазыңыз.", "Срок доступа закончился. Чтобы продлить, напишите нам."),
        devices: P.T("Код барлық рұқсат етілген құрылғыда ашылып қойған. Бізге жазыңыз, ескілерін босатамыз.", "Код уже открыт на всех разрешённых устройствах. Напишите нам, мы освободим старые.")
      })[r && r.reason] || P.T("Кіру мүмкін болмады.", "Не удалось войти.");
    },
    logout() { set("pbb_code", null); },
    log(event, d = {}) {
      if (!P.code) return;
      P.rpc("log_student_activity", { ...P.me(), p_event: event, p_course_code: d.course || null, p_book_code: d.book || null, p_section_code: d.section || null, p_label: d.label ? String(d.label).slice(0, 200) : null }, { keepalive: true }).catch(() => {});
    },
    // the course for a logged-in buyer; null when there is no access
    async course(code) { const r = await P.rpc("get_course_content", { ...P.me(), p_course_code: code }); return r && r.success ? r.content : null; }
  };
  document.documentElement.lang = P.lang;

  // a minute counts while the page is on screen and the person did something in the last 2 minutes
  let last = Date.now();
  ["click", "scroll", "keydown", "touchstart", "mousemove"].forEach(ev => addEventListener(ev, () => { last = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => { if (document.visibilityState === "visible" && Date.now() - last < 120000) P.log("ping"); }, 60000);
})();
