/* =============================================================================
 * quiz.js — "Intuition Checker" แบบทดสอบเชิงสัญชาตญาณ
 *
 * แนวคิดการออกแบบเชิงการสอน:
 *   - เป็นคำถามเชิงคุณภาพแบบ "ถ้า...แล้วจะเกิดอะไรขึ้น" ไม่เน้นการคำนวณ
 *   - ตอบแล้วเห็นผลทันที พร้อมคำอธิบายเชิงวิศวกรรมที่บอก "เพราะอะไร"
 *   - ตัวเลือกที่ผิดถูกออกแบบให้ตรงกับความเข้าใจผิดที่พบบ่อยจริง ๆ
 *   - บันทึกผลไว้ใน localStorage เพื่อให้กลับมาดูความคืบหน้าได้
 * ========================================================================== */

(function (AM) {
  'use strict';

  var KEY = 'quiz-progress';
  var LETTERS = ['ก', 'ข', 'ค', 'ง', 'จ'];

  /** อ่าน/เขียนผลการตอบทั้งหมด : { 'm1-0': 1, 'm1-1': 0, ... } (1 = ถูก) */
  function readAll() { return AM.store.get(KEY, {}) || {}; }
  function writeAll(v) { AM.store.set(KEY, v); }

  /** จำนวนคำถามทั้งหมดในหลักสูตร */
  AM.quizTotal = function () {
    return (AM.MODULES || []).reduce(function (n, m) { return n + (m.quiz ? m.quiz.length : 0); }, 0);
  };

  /** จำนวนข้อที่ตอบถูก (ทั้งหมด หรือเฉพาะโมดูลเดียว) */
  AM.quizScore = function (moduleId) {
    var all = readAll(), n = 0;
    Object.keys(all).forEach(function (k) {
      if (moduleId && k.indexOf(moduleId + '-') !== 0) return;
      if (all[k] === 1) n++;
    });
    return n;
  };

  /** จำนวนข้อที่ตอบไปแล้วของโมดูลหนึ่ง */
  AM.quizAnswered = function (moduleId) {
    var all = readAll(), n = 0;
    Object.keys(all).forEach(function (k) {
      if (k.indexOf(moduleId + '-') === 0) n++;
    });
    return n;
  };

  AM.quizReset = function () {
    AM.store.remove(KEY);
    window.dispatchEvent(new CustomEvent('am:progress'));
  };

  /**
   * สร้างบล็อกแบบทดสอบของโมดูลหนึ่ง
   * @param {object} mod  ออบเจกต์โมดูลจาก AM.MODULES
   * @returns {HTMLElement}
   */
  AM.buildQuiz = function (mod) {
    var saved = readAll();

    var head = AM.el('div', { class: 'mb-4 flex flex-wrap items-center justify-between gap-3' }, [
      AM.el('div', {}, [
        AM.el('h3', { class: 'flex items-center gap-2 text-lg font-bold' }, [
          AM.el('i', { 'data-lucide': 'brain-circuit', class: 'h-5 w-5 text-brand-600 dark:text-brand-400' }),
          document.createTextNode('ตรวจสอบสัญชาตญาณ (Intuition Checker)'),
        ]),
        AM.el('p', { class: 'mt-1 text-sm text-slate-500 dark:text-slate-400',
          text: 'คำถามเชิงคุณภาพ — ตอบด้วยความเข้าใจทางกายภาพ ไม่ต้องใช้เครื่องคิดเลข' }),
      ]),
      AM.el('span', { class: 'shrink-0 rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-semibold dark:bg-slate-800', id: 'score-' + mod.id }),
    ]);

    var list = AM.el('div', { class: 'space-y-4' });

    var badge = head.querySelector('#score-' + mod.id);
    function updateBadge() {
      var s = AM.quizScore(mod.id), a = AM.quizAnswered(mod.id);
      badge.textContent = s + ' / ' + mod.quiz.length + (a < mod.quiz.length ? '  (ตอบแล้ว ' + a + ')' : '');
      badge.className = 'shrink-0 rounded-full px-3 py-1 font-mono text-xs font-semibold ' +
        (a === 0 ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
          : s === mod.quiz.length ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
          : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300');
    }

    mod.quiz.forEach(function (q, qi) {
      var key = mod.id + '-' + qi;
      var answered = saved[key] !== undefined;

      var feedback = AM.el('div', { class: 'mt-3 hidden rounded-xl border p-3 text-sm leading-relaxed' });
      var choiceBtns = [];

      var card = AM.el('div', {
        class: 'rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40',
      }, [
        AM.el('p', { class: 'mb-3 flex gap-2 text-sm font-semibold leading-relaxed' }, [
          AM.el('span', {
            class: 'grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand-100 font-mono text-xs text-brand-800 dark:bg-brand-950 dark:text-brand-300',
            text: String(qi + 1),
          }),
          AM.el('span', { html: q.q }),
        ]),
      ]);

      var opts = AM.el('div', { class: 'space-y-2' });

      q.choices.forEach(function (choice, ci) {
        var btn = AM.el('button', {
          type: 'button',
          class: 'choice',
          html: '<span class="key">' + LETTERS[ci] + '</span><span>' + choice + '</span>',
          onclick: function () { pick(ci); },
        });
        choiceBtns.push(btn);
        opts.appendChild(btn);
      });

      /** แสดงผลเมื่อเลือกคำตอบ */
      function reveal(picked, save) {
        choiceBtns.forEach(function (b, ci) {
          b.disabled = true;
          if (ci === q.answer) b.classList.add('correct');
          else if (ci === picked) b.classList.add('wrong');
          else b.classList.add('muted');
        });

        var ok = picked === q.answer;
        feedback.className = 'mt-3 rounded-xl border p-3 text-sm leading-relaxed ' + (ok
          ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
          : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100');
        feedback.innerHTML =
          '<span class="mb-1 flex items-center gap-1.5 font-bold">' +
          (ok ? '✓ ถูกต้อง — เหตุผลทางวิศวกรรม' : '✗ ยังไม่ใช่ — ลองคิดตามนี้') +
          '</span>' + q.why;
        AM.renderMath(feedback);

        if (save) {
          var all = readAll();
          all[key] = ok ? 1 : 0;
          writeAll(all);
          window.dispatchEvent(new CustomEvent('am:progress'));
        }
        updateBadge();
      }

      function pick(ci) {
        if (choiceBtns[0].disabled) return;
        reveal(ci, true);
      }

      card.appendChild(opts);
      card.appendChild(feedback);
      list.appendChild(card);

      /* ถ้าเคยตอบไว้แล้ว ให้แสดงผลเดิมกลับมา (เลือกให้ตรงกับผลถูก/ผิดที่บันทึกไว้) */
      if (answered) {
        var prev = saved[key] === 1 ? q.answer : (q.answer === 0 ? 1 : 0);
        reveal(prev, false);
      }
    });

    updateBadge();

    var wrap = AM.el('section', { class: 'mt-10', id: mod.id + '-quiz' }, [head, list]);
    return wrap;
  };

})(window.AM);
