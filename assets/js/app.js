/* =============================================================================
 * app.js — ตัวควบคุมหลักของแอป
 *
 * หน้าที่:
 *   1) สร้างเมนูนำทางจากข้อมูลใน AM.MODULES
 *   2) เรนเดอร์หน้าต่าง ๆ ตาม hash ใน URL (#/home, #/m1 ... #/m15, #/refs)
 *   3) ติดตั้งเครื่องมือจำลองลงในตำแหน่งที่กำหนด
 *   4) จัดการความคืบหน้า แถบเลื่อน เมนูบนมือถือ และการเรนเดอร์สมการ
 * ========================================================================== */

(function (AM) {
  'use strict';

  var content = AM.$('#content');

  /* ===========================================================================
   * ตัวช่วยทั่วไป
   * ======================================================================== */

  /** สร้างไอคอน Lucide ใหม่ทั้งหมด (เรียกหลังแทรก DOM) */
  function icons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  /** ค้นหาโมดูลจาก id */
  function findModule(id) {
    return (AM.MODULES || []).filter(function (m) { return m.id === id; })[0];
  }

  /* ===========================================================================
   * แถบนำทางด้านข้าง
   * ======================================================================== */
  function buildNav() {
    var nav = AM.$('#module-nav');
    var extra = AM.$('#extra-nav');
    nav.innerHTML = '';
    extra.innerHTML = '';

    (AM.MODULES || []).forEach(function (m) {
      var a = AM.el('a', {
        href: '#/' + m.id,
        class: 'nav-item',
        'data-route': m.id,
      }, [
        AM.el('span', {
          class: 'grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-slate-100 font-mono text-xs font-bold dark:bg-slate-800',
          text: String(m.num),
        }),
        AM.el('span', { class: 'min-w-0 flex-1' }, [
          AM.el('span', { class: 'block truncate', text: m.title }),
          AM.el('span', { class: 'block truncate text-xs font-normal opacity-60', text: m.titleEn }),
        ]),
        AM.el('span', { class: 'shrink-0 font-mono text-xs opacity-70', 'data-score': m.id }),
      ]);
      nav.appendChild(a);
    });

    [
      { route: 'home', icon: 'home', label: 'หน้าแรก', sub: 'ภาพรวมรายวิชา' },
      { route: 'refs', icon: 'library', label: 'เอกสารอ้างอิง', sub: 'หนังสือและอภิธานศัพท์' },
    ].forEach(function (x) {
      extra.appendChild(AM.el('a', { href: '#/' + x.route, class: 'nav-item', 'data-route': x.route }, [
        AM.el('i', { 'data-lucide': x.icon, class: 'h-4 w-4 shrink-0' }),
        AM.el('span', { class: 'min-w-0 flex-1' }, [
          AM.el('span', { class: 'block truncate', text: x.label }),
          AM.el('span', { class: 'block truncate text-xs font-normal opacity-60', text: x.sub }),
        ]),
      ]));
    });
  }

  function markActive(route) {
    AM.$$('.nav-item').forEach(function (a) {
      a.classList.toggle('active', a.dataset.route === route);
    });
  }

  /* ===========================================================================
   * ความคืบหน้าของแบบทดสอบ
   * ======================================================================== */
  function refreshProgress() {
    var total = AM.quizTotal();
    var score = AM.quizScore();
    var pct = total ? (score / total) * 100 : 0;

    var g = AM.$('#global-score');
    if (g) g.textContent = score + '/' + total;
    var bar = AM.$('#score-bar');
    if (bar) bar.style.width = pct + '%';

    AM.$$('[data-score]').forEach(function (el) {
      var id = el.dataset.score;
      var m = findModule(id);
      if (!m || !m.quiz) return;
      var s = AM.quizScore(id);
      var a = AM.quizAnswered(id);
      el.textContent = a ? s + '/' + m.quiz.length : '';
      el.className = 'shrink-0 font-mono text-xs ' +
        (a && s === m.quiz.length ? 'text-emerald-600 dark:text-emerald-400' : 'opacity-70');
    });
  }

  /* ===========================================================================
   * ส่วนประกอบ UI ที่ใช้ซ้ำ
   * ======================================================================== */

  /** การ์ดกรณีศึกษา / การประยุกต์ใช้งานจริง */
  function caseCard(c) {
    var fail = c.kind === 'fail';
    var tone = fail
      ? { ring: 'border-rose-200 dark:border-rose-900/60', bg: 'bg-rose-50/60 dark:bg-rose-950/20',
          chip: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300', icon: 'triangle-alert',
          label: 'Failure Analysis' }
      : { ring: 'border-brand-200 dark:border-brand-900/60', bg: 'bg-brand-50/60 dark:bg-brand-950/20',
          chip: 'bg-brand-100 text-brand-800 dark:bg-brand-950 dark:text-brand-300', icon: 'tractor',
          label: 'Real-World Application' };

    return AM.el('article', {
      class: 'rounded-2xl border p-5 ' + tone.ring + ' ' + tone.bg,
    }, [
      AM.el('div', { class: 'mb-2 flex flex-wrap items-center gap-2' }, [
        AM.el('span', { class: 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide ' + tone.chip }, [
          AM.el('i', { 'data-lucide': tone.icon, class: 'h-3 w-3' }),
          document.createTextNode(tone.label),
        ]),
      ].concat((c.tags || []).map(function (t) {
        return AM.el('span', {
          class: 'rounded-full bg-white/70 px-2 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900/60 dark:text-slate-300 dark:ring-slate-700',
          text: t,
        });
      }))),
      AM.el('h4', { class: 'text-base font-bold leading-snug', text: c.title }),
      AM.el('p', { class: 'mb-2 text-sm text-slate-500 dark:text-slate-400', text: c.subtitle }),
      AM.el('div', { class: 'prose-am', html: c.html }),
    ]);
  }

  /** กล่องเครื่องมือจำลอง */
  function simBlock(spec) {
    var def = AM.sims[spec.key];
    var body = AM.el('div', { class: 'mt-4' });

    var box = AM.el('section', {
      class: 'my-8 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/50',
      id: 'sim-' + spec.key,
    }, [
      AM.el('div', { class: 'flex flex-wrap items-start justify-between gap-3' }, [
        AM.el('div', { class: 'min-w-0' }, [
          AM.el('h3', { class: 'flex items-center gap-2 text-base font-bold' }, [
            AM.el('i', { 'data-lucide': 'sliders-horizontal', class: 'h-4 w-4 text-brand-600 dark:text-brand-400' }),
            document.createTextNode(spec.title),
          ]),
          AM.el('p', { class: 'mt-1 max-w-3xl text-sm leading-relaxed text-slate-500 dark:text-slate-400', html: spec.caption }),
        ]),
        AM.el('span', {
          class: 'shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-brand-700 dark:bg-brand-950 dark:text-brand-300',
          text: 'Interactive',
        }),
      ]),
      body,
    ]);

    if (def && typeof def.mount === 'function') {
      try {
        def.mount(body);
      } catch (e) {
        body.appendChild(AM.el('p', { class: 'text-xs text-rose-600', text: 'ไม่สามารถโหลดเครื่องมือจำลองนี้ได้: ' + e.message }));
      }
    } else {
      body.appendChild(AM.el('p', { class: 'text-xs text-slate-500', text: 'ยังไม่พบเครื่องมือจำลองสำหรับหัวข้อนี้' }));
    }
    return box;
  }

  /* ===========================================================================
   * หน้าแรก
   * ======================================================================== */
  function renderHome() {
    var f = document.createDocumentFragment();

    /* ---- ส่วนหัว ---- */
    f.appendChild(AM.el('section', { class: 'fade-up rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white p-6 dark:border-brand-950 dark:from-brand-950/40 dark:via-slate-950 dark:to-slate-950 sm:p-9' }, [
      AM.el('span', { class: 'inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-brand-800 dark:bg-brand-950 dark:text-brand-300', html: '<span>วิศวกรรมเกษตร ชั้นปีที่ 2–3 &middot; 15 สัปดาห์</span>' }),
      AM.el('h1', { class: 'mt-3 text-2xl font-bold leading-tight sm:text-4xl', text: 'เครื่องจักรกลเกษตร' }),
      AM.el('p', { class: 'mt-1 text-sm font-medium text-brand-700 dark:text-brand-400', text: 'Agricultural Machinery — Engineering Principles, Design & Management' }),
      AM.el('p', { class: 'mt-4 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300', html:
        'บทเรียนเชิงโต้ตอบสำหรับนักศึกษาวิศวกรรมเกษตร ชั้นปีที่ 2–3 คณะวิศวกรรมศาสตร์ ' +
        'ออกแบบให้ใช้สอนตลอดภาคการศึกษา <strong>15 สัปดาห์ สัปดาห์ละ 1 โมดูล</strong> ' +
        'ไล่จากต้นกำลัง (เครื่องยนต์ มอเตอร์ การส่งกำลัง ไฮดรอลิก) → แทรกเตอร์และการฉุดลาก → ' +
        'เครื่องจักรตามฤดูกาลผลิต (เตรียมดิน ปลูก พ่นสาร เก็บเกี่ยว ลำเลียง) → การประเมินสมรรถนะและความคุ้มค่า ' +
        'ทุกโมดูล <strong>เริ่มจากสัญชาตญาณทางวิศวกรรมก่อนสมการ</strong> มีห้องทดลองเสมือน 1 ชุด ' +
        'กรณีศึกษาจากไร่นาไทย และคำถามตรวจความเข้าใจผิดที่พบบ่อย ' +
        'เนื้อหาอ้างอิง Srivastava et al., <em>Engineering Principles of Agricultural Machines</em> (2nd ed., ASABE 2006) ' +
        'และเอกสารประกอบการสอนภาษาไทยของ จรัสชัย เย็นพยับ (สจล.)' }),
      AM.el('div', { class: 'mt-6 flex flex-wrap gap-2.5' }, [
        AM.el('a', { href: '#/m1', class: 'inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700' }, [
          AM.el('i', { 'data-lucide': 'play', class: 'h-4 w-4' }),
          document.createTextNode('เริ่มเรียนสัปดาห์ที่ 1'),
        ]),
        AM.el('a', { href: '#/home#plan', class: 'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900' }, [
          AM.el('i', { 'data-lucide': 'calendar-days', class: 'h-4 w-4' }),
          document.createTextNode('แผนการสอน 15 สัปดาห์'),
        ]),
        AM.el('a', { href: '#/refs', class: 'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900' }, [
          AM.el('i', { 'data-lucide': 'book-open', class: 'h-4 w-4' }),
          document.createTextNode('เอกสารอ้างอิง'),
        ]),
      ]),
    ]));

    /* ---- แนวทางการเรียน ---- */
    var tips = AM.el('div', { class: 'mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4' });
    (AM.STUDY_TIPS || []).forEach(function (tp) {
      tips.appendChild(AM.el('div', { class: 'rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40' }, [
        AM.el('i', { 'data-lucide': tp.icon, class: 'h-5 w-5 text-brand-600 dark:text-brand-400' }),
        AM.el('h3', { class: 'mt-2 text-sm font-bold', text: tp.title }),
        AM.el('p', { class: 'mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400', text: tp.text }),
      ]));
    });
    f.appendChild(AM.el('h2', { class: 'mt-10 text-lg font-bold', text: 'เรียนวิชานี้อย่างไรให้เข้าใจจริง' }));
    f.appendChild(tips);

    /* ---- การ์ดโมดูล ---- */
    /* ---- แผนการสอน 15 สัปดาห์ ---- */
    var planRows = (AM.MODULES || []).map(function (m) {
      var sim = (m.sims && m.sims[0]) ? m.sims[0].title : '—';
      return '<tr class="plan-row"><td>' + m.num + '</td><td><a href="#/' + m.id + '">' + AM.escapeHtml(m.title) +
        '</a><div class="text-xs text-slate-400">' + AM.escapeHtml(m.titleEn) + '</div></td><td>' + AM.escapeHtml(sim) +
        '</td><td class="text-xs text-slate-500 dark:text-slate-400">' + AM.escapeHtml(m.pages) + '</td></tr>';
    }).join('');
    f.appendChild(AM.el('h2', { class: 'mt-10 flex items-center gap-2 text-lg font-bold', id: 'plan' }, [
      AM.el('i', { 'data-lucide': 'calendar-days', class: 'h-5 w-5 text-brand-600 dark:text-brand-400' }),
      document.createTextNode('แผนการสอน 15 สัปดาห์'),
    ]));
    f.appendChild(AM.el('p', { class: 'mt-1 max-w-3xl text-sm leading-relaxed text-slate-500 dark:text-slate-400',
      text: 'แนะนำให้นักศึกษาอ่านเนื้อหาและเล่นห้องทดลองเสมือนก่อนเข้าชั้นเรียน แล้วใช้เวลาในห้องเรียนอภิปรายกรณีศึกษาและแก้โจทย์ ' +
            'คอลัมน์ขวาสุดระบุหน้าที่ต้องอ่านในเอกสารต้นฉบับ (สอบกลางภาคและปลายภาคจัดนอก 15 สัปดาห์นี้)' }));
    f.appendChild(AM.el('div', { class: 'table-wrap mt-3 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40', html:
      '<table><thead><tr><th>สัปดาห์</th><th>หัวข้อ</th><th>ห้องทดลองเสมือน</th><th>อ่านประกอบ</th></tr></thead><tbody>' +
      planRows + '</tbody></table>' }));

    f.appendChild(AM.el('h2', { class: 'mt-10 text-lg font-bold', text: 'เนื้อหา 15 โมดูล' }));
    var grid = AM.el('div', { class: 'mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3' });
    (AM.MODULES || []).forEach(function (m) {
      grid.appendChild(AM.el('a', {
        href: '#/' + m.id,
        class: 'group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-brand-700',
      }, [
        AM.el('div', { class: 'mb-3 flex items-center gap-3' }, [
          AM.el('span', { class: 'grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-sm' }, [
            AM.el('i', { 'data-lucide': m.icon, class: 'h-5 w-5' }),
          ]),
          AM.el('div', { class: 'min-w-0' }, [
            AM.el('span', { class: 'block text-xs font-bold uppercase tracking-wide text-brand-600 dark:text-brand-400', text: 'สัปดาห์ที่ ' + m.num }),
            AM.el('span', { class: 'block truncate text-xs text-slate-400', text: m.pages }),
          ]),
        ]),
        AM.el('h3', { class: 'text-base font-bold leading-snug', text: m.title }),
        AM.el('p', { class: 'text-xs text-slate-400', text: m.titleEn }),
        AM.el('p', { class: 'mt-2 flex-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400', text: m.summary }),
        AM.el('div', { class: 'mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800' }, [
          AM.el('span', { class: 'flex items-center gap-3 text-slate-400' }, [
            AM.el('span', { class: 'inline-flex items-center gap-1' }, [
              AM.el('i', { 'data-lucide': 'sliders-horizontal', class: 'h-3 w-3' }),
              document.createTextNode((m.sims || []).length + ' เครื่องมือ'),
            ]),
            AM.el('span', { class: 'inline-flex items-center gap-1' }, [
              AM.el('i', { 'data-lucide': 'brain-circuit', class: 'h-3 w-3' }),
              document.createTextNode((m.quiz || []).length + ' คำถาม'),
            ]),
          ]),
          AM.el('span', { class: 'font-semibold text-brand-600 transition group-hover:translate-x-0.5 dark:text-brand-400', text: 'เข้าเรียน →' }),
        ]),
      ]));
    });
    f.appendChild(grid);

    content.appendChild(f);
  }

  /* ===========================================================================
   * หน้าโมดูล
   * ======================================================================== */
  function renderModule(m) {
    var f = document.createDocumentFragment();

    /* ---- หัวเรื่อง ---- */
    f.appendChild(AM.el('header', { class: 'fade-up' }, [
      AM.el('div', { class: 'flex flex-wrap items-center gap-2 text-xs' }, [
        AM.el('span', { class: 'rounded-full bg-brand-100 px-2.5 py-1 font-bold uppercase tracking-wide text-brand-800 dark:bg-brand-950 dark:text-brand-300', text: 'สัปดาห์ที่ ' + m.num }),
        AM.el('span', { class: 'rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400', text: m.pages }),
      ]),
      AM.el('h1', { class: 'mt-3 text-2xl font-bold leading-tight sm:text-3xl', text: m.title }),
      AM.el('p', { class: 'mt-1 text-sm font-medium text-slate-400', text: m.titleEn }),
      AM.el('p', { class: 'mt-3 max-w-4xl text-sm leading-relaxed text-slate-600 dark:text-slate-300', text: m.summary }),
    ]));

    /* ---- แก่นความเข้าใจประจำบท ---- */
    f.appendChild(AM.el('div', {
      class: 'mt-6 rounded-2xl border-l-4 border-brand-500 bg-brand-50/70 p-4 dark:bg-brand-950/30',
    }, [
      AM.el('p', { class: 'mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand-700 dark:text-brand-400' }, [
        AM.el('i', { 'data-lucide': 'lightbulb', class: 'h-3.5 w-3.5' }),
        document.createTextNode('แก่นความเข้าใจประจำบท'),
      ]),
      AM.el('p', { class: 'text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-200', text: m.bigIdea }),
    ]));

    /* ---- วัตถุประสงค์ ---- */
    var objs = AM.el('ol', { class: 'grid gap-2 sm:grid-cols-2' });
    (m.objectives || []).forEach(function (o, i) {
      objs.appendChild(AM.el('li', { class: 'flex gap-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300' }, [
        AM.el('span', { class: 'grid h-5 w-5 shrink-0 place-items-center rounded-md bg-slate-100 font-mono text-xs font-bold dark:bg-slate-800', text: String(i + 1) }),
        AM.el('span', { html: o }),
      ]));
    });
    f.appendChild(AM.el('section', { class: 'mt-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/40' }, [
      AM.el('h2', { class: 'mb-3 flex items-center gap-2 text-sm font-bold' }, [
        AM.el('i', { 'data-lucide': 'target', class: 'h-4 w-4 text-brand-600 dark:text-brand-400' }),
        document.createTextNode('เมื่อเรียนจบโมดูลนี้ นักศึกษาจะสามารถ'),
      ]),
      objs,
    ]));

    /* ---- สารบัญย่อยของโมดูล ---- */
    /* ใช้ปุ่มแทนลิงก์ #anchor เพื่อไม่ให้ไปรบกวน hash ที่ router ใช้อยู่ */
    var toc = AM.el('nav', { class: 'mt-6 flex flex-wrap gap-2' });
    (m.sections || []).forEach(function (s) {
      toc.appendChild(AM.el('button', {
        type: 'button',
        class: 'rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
        text: s.title,
        onclick: function () {
          var el = document.getElementById(s.id);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
      }));
    });
    f.appendChild(toc);

    /* ---- เนื้อหาหลัก ---- */
    (m.sections || []).forEach(function (s) {
      f.appendChild(AM.el('section', { class: 'mt-9', id: s.id }, [
        AM.el('h2', { class: 'mb-2 border-b border-slate-200 pb-2 text-lg font-bold dark:border-slate-800', text: s.title }),
        AM.el('div', { class: 'prose-am text-slate-700 dark:text-slate-300', html: s.html }),
      ]));
    });

    /* ---- เครื่องมือจำลอง ---- */
    if (m.sims && m.sims.length) {
      f.appendChild(AM.el('h2', { class: 'mt-12 flex items-center gap-2 text-lg font-bold' }, [
        AM.el('i', { 'data-lucide': 'flask-conical', class: 'h-5 w-5 text-brand-600 dark:text-brand-400' }),
        document.createTextNode('ห้องทดลองเสมือน'),
      ]));
      m.sims.forEach(function (spec) { f.appendChild(simBlock(spec)); });
    }

    /* ---- กรณีศึกษา ---- */
    if (m.cases && m.cases.length) {
      f.appendChild(AM.el('h2', { class: 'mt-12 flex items-center gap-2 text-lg font-bold' }, [
        AM.el('i', { 'data-lucide': 'hard-hat', class: 'h-5 w-5 text-brand-600 dark:text-brand-400' }),
        document.createTextNode('กรณีศึกษาและการใช้งานจริง'),
      ]));
      var cases = AM.el('div', { class: 'mt-3 grid gap-4 lg:grid-cols-2' });
      m.cases.forEach(function (c) { cases.appendChild(caseCard(c)); });
      f.appendChild(cases);
    }

    /* ---- แบบทดสอบ ---- */
    /* ห่อด้วย try/catch เพราะถ้าบล็อกนี้ error จะทำให้เนื้อหาทั้งหน้าไม่ถูกแสดงเลย */
    if (m.quiz && m.quiz.length) {
      try {
        f.appendChild(AM.buildQuiz(m));
      } catch (e) {
        f.appendChild(AM.el('p', {
          class: 'mt-10 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300',
          text: 'ไม่สามารถแสดงแบบทดสอบของโมดูลนี้ได้: ' + e.message,
        }));
      }
    }

    /* ---- นำทางไปโมดูลถัดไป ---- */
    var idx = AM.MODULES.indexOf(m);
    var prev = AM.MODULES[idx - 1], next = AM.MODULES[idx + 1];
    var navRow = AM.el('div', { class: 'mt-12 flex flex-col gap-3 border-t border-slate-200 pt-6 dark:border-slate-800 sm:flex-row sm:justify-between' });
    navRow.appendChild(prev
      ? AM.el('a', { href: '#/' + prev.id, class: 'group flex items-center gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-brand-300 dark:border-slate-800' }, [
          AM.el('i', { 'data-lucide': 'arrow-left', class: 'h-4 w-4 shrink-0 text-slate-400' }),
          AM.el('span', { class: 'min-w-0' }, [
            AM.el('span', { class: 'block text-xs uppercase tracking-wide text-slate-400', text: 'ย้อนกลับ' }),
            AM.el('span', { class: 'block truncate text-sm font-semibold', text: prev.title }),
          ]),
        ])
      : AM.el('span'));
    navRow.appendChild(next
      ? AM.el('a', { href: '#/' + next.id, class: 'group flex items-center justify-end gap-3 rounded-xl border border-slate-200 p-3 text-right transition hover:border-brand-300 dark:border-slate-800' }, [
          AM.el('span', { class: 'min-w-0' }, [
            AM.el('span', { class: 'block text-xs uppercase tracking-wide text-slate-400', text: 'ถัดไป' }),
            AM.el('span', { class: 'block truncate text-sm font-semibold', text: next.title }),
          ]),
          AM.el('i', { 'data-lucide': 'arrow-right', class: 'h-4 w-4 shrink-0 text-slate-400' }),
        ])
      : AM.el('a', { href: '#/refs', class: 'group flex items-center justify-end gap-3 rounded-xl border border-slate-200 p-3 text-right transition hover:border-brand-300 dark:border-slate-800' }, [
          AM.el('span', {}, [
            AM.el('span', { class: 'block text-xs uppercase tracking-wide text-slate-400', text: 'ถัดไป' }),
            AM.el('span', { class: 'block text-sm font-semibold', text: 'เอกสารอ้างอิงและอ่านเพิ่มเติม' }),
          ]),
          AM.el('i', { 'data-lucide': 'arrow-right', class: 'h-4 w-4 shrink-0 text-slate-400' }),
        ]));
    f.appendChild(navRow);

    content.appendChild(f);
  }

  /* ===========================================================================
   * หน้าเอกสารอ้างอิง + อภิธานศัพท์
   * ======================================================================== */
  function renderRefs() {
    var f = document.createDocumentFragment();

    f.appendChild(AM.el('header', { class: 'fade-up' }, [
      AM.el('h1', { class: 'text-2xl font-bold sm:text-3xl', text: 'เอกสารอ้างอิงและแหล่งอ่านเพิ่มเติม' }),
      AM.el('p', { class: 'mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300',
        text: 'เนื้อหาทั้งหมดในเว็บนี้เรียบเรียงจากเอกสารหลักด้านล่าง พร้อมเสริมมุมมองการประยุกต์ใช้ในไร่นาไทย ' +
              'แนะนำให้อ่านเอกสารต้นฉบับควบคู่กันเสมอ เพราะมีที่มาของสมการ ตาราง และตัวอย่างโจทย์ที่เว็บนี้ย่อไว้' }),
    ]));

    (AM.REFERENCES || []).forEach(function (grp) {
      var list = AM.el('div', { class: 'mt-3 grid gap-3 lg:grid-cols-2' });
      grp.items.forEach(function (it) {
        list.appendChild(AM.el('article', {
          class: 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/40',
        }, [
          AM.el('h3', { class: 'text-sm font-bold leading-snug', text: it.title }),
          AM.el('p', { class: 'mt-0.5 text-xs font-medium text-brand-700 dark:text-brand-400', text: it.author }),
          AM.el('p', { class: 'mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300', text: it.note }),
          AM.el('p', { class: 'mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300', text: it.map }),
        ]));
      });
      f.appendChild(AM.el('h2', { class: 'mt-9 flex items-center gap-2 text-lg font-bold' }, [
        AM.el('i', { 'data-lucide': grp.icon, class: 'h-5 w-5 text-brand-600 dark:text-brand-400' }),
        document.createTextNode(grp.group),
      ]));
      f.appendChild(list);
    });

    /* ---- อภิธานศัพท์ ---- */
    f.appendChild(AM.el('h2', { class: 'mt-12 flex items-center gap-2 text-lg font-bold' }, [
      AM.el('i', { 'data-lucide': 'languages', class: 'h-5 w-5 text-brand-600 dark:text-brand-400' }),
      document.createTextNode('อภิธานศัพท์ไทย–อังกฤษ'),
    ]));
    var rows = (AM.GLOSSARY || []).map(function (gl) {
      return '<tr><td class="font-medium">' + AM.escapeHtml(gl.en) + '</td><td>' + AM.escapeHtml(gl.th) +
        '</td><td class="font-mono text-xs">' + AM.escapeHtml(gl.unit) + '</td><td class="text-slate-500">' +
        AM.escapeHtml(gl.note) + '</td></tr>';
    }).join('');
    f.appendChild(AM.el('div', { class: 'table-wrap mt-3 rounded-2xl border border-slate-200 dark:border-slate-800', html:
      '<table><thead><tr><th>English</th><th>ภาษาไทย</th><th>หน่วย</th><th>หมายเหตุ</th></tr></thead><tbody>' +
      rows + '</tbody></table>' }));

    content.appendChild(f);
  }

  /* ===========================================================================
   * ตัวจัดการเส้นทาง (router)
   * ======================================================================== */
  function route() {
    /* ปิดลูปแอนิเมชันของหน้าเดิมก่อน เพื่อไม่ให้ทำงานค้างอยู่เบื้องหลัง */
    AM.destroyAllCanvases();

    var raw = (location.hash || '#/home');
    /* รองรับเฉพาะรูปแบบ "#/route" — รูปแบบอื่นให้กลับไปหน้าแรก */
    var hash = raw.indexOf('#/') === 0 ? raw.slice(2) : 'home';
    var anchor = null;
    if (hash.indexOf('#') > -1) { anchor = hash.split('#')[1]; hash = hash.split('#')[0]; }

    content.innerHTML = '';
    var m = findModule(hash);

    if (m) renderModule(m);
    else if (hash === 'refs') renderRefs();
    else { hash = 'home'; renderHome(); }

    markActive(hash);
    icons();
    AM.renderMath(content);
    refreshProgress();
    closeNav();

    if (anchor) {
      var el = document.getElementById(anchor);
      if (el) { el.scrollIntoView(); return; }
    }
    window.scrollTo(0, 0);
  }

  /* ===========================================================================
   * เมนูบนจอเล็ก / แถบเลื่อน / ปุ่มเสริม
   * ======================================================================== */
  var sidebar = AM.$('#sidebar');
  var backdrop = AM.$('#nav-backdrop');

  function openNav() {
    sidebar.classList.remove('-translate-x-full');
    backdrop.classList.remove('hidden');
    AM.$('#nav-toggle').setAttribute('aria-expanded', 'true');
  }
  function closeNav() {
    if (window.innerWidth >= 1024) return;
    sidebar.classList.add('-translate-x-full');
    backdrop.classList.add('hidden');
    var tg = AM.$('#nav-toggle');
    if (tg) tg.setAttribute('aria-expanded', 'false');
  }

  function initChrome() {
    AM.$('#nav-toggle').addEventListener('click', openNav);
    AM.$('#nav-close').addEventListener('click', closeNav);
    backdrop.addEventListener('click', closeNav);

    /* ปิดเมนูเมื่อคลิกลิงก์ในจอเล็ก */
    sidebar.addEventListener('click', function (e) {
      if (e.target.closest('a')) closeNav();
    });

    /* แถบแสดงความคืบหน้าการอ่าน + ปุ่มกลับขึ้นบน */
    var bar = AM.$('#read-progress');
    var toTop = AM.$('#to-top');
    window.addEventListener('scroll', function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var pct = h > 0 ? (window.scrollY / h) * 100 : 0;
      bar.style.width = pct + '%';
      toTop.classList.toggle('hidden', window.scrollY < 500);
    }, { passive: true });
    toTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });

    /* ล้างผลการตอบทั้งหมด */
    AM.$('#reset-progress').addEventListener('click', function () {
      if (confirm('ต้องการล้างผลการตอบแบบทดสอบทั้งหมดหรือไม่?')) {
        AM.quizReset();
        route();
      }
    });

    window.addEventListener('am:progress', refreshProgress);
    window.addEventListener('hashchange', route);
  }

  /* ===========================================================================
   * เริ่มทำงาน
   * ======================================================================== */
  function boot() {
    buildNav();
    initChrome();
    route();
    icons();

    /* KaTeX และ Lucide โหลดแบบ defer จึงเรนเดอร์ซ้ำอีกครั้งหลังหน้าโหลดเสร็จ
       (ถ้าปลดล็อกหลัง event load ไปแล้ว ไลบรารีก็พร้อมอยู่ก่อนแล้ว
       route() ด้านบนจึงเรนเดอร์ได้ครบตั้งแต่รอบแรก) */
    window.addEventListener('load', function () {
      icons();
      AM.renderMath(document.body);
    });
  }

  /* รอให้ผ่านหน้ายืนยันสิทธิ์ก่อน (ถ้าเครื่องนี้ยืนยันไว้แล้ว จะเริ่มทันที)
     เพื่อไม่ให้บทเรียนและภาพจำลองทำงานอยู่เบื้องหลังขณะที่ยังไม่ได้กรอกรหัส */
  document.addEventListener('DOMContentLoaded', function () {
    if (AM.access && typeof AM.access.onUnlocked === 'function') AM.access.onUnlocked(boot);
    else boot();
  });

})(window.AM);
