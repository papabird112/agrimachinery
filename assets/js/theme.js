/* =============================================================================
 * theme.js — การตั้งค่าการแสดงผล : สีพื้นหลัง (ธีม) และขนาดตัวอักษร
 *
 * ธีมมี 3 ตัวเลือก
 *   light  — พื้นหลังสว่างเสมอ
 *   dark   — พื้นหลังมืดเสมอ (ถนอมสายตาเวลาอ่านตอนกลางคืน)
 *   system — ตามการตั้งค่าของเครื่อง และเปลี่ยนตามทันทีเมื่อเครื่องเปลี่ยน
 *
 * ขนาดตัวอักษรมี 4 ระดับ (คลาส fs-1 ถึง fs-4 บน <html>)
 * เนื่องจากทุกขนาดในเว็บใช้หน่วย rem การปรับค่า font-size ของ <html>
 * จึงขยายทั้งตัวอักษร ระยะห่าง และองค์ประกอบทั้งหมดไปพร้อมกันอย่างได้สัดส่วน
 *
 * ค่าที่เลือกถูกบันทึกไว้ใน localStorage และถูกใช้ตั้งแต่ก่อนเรนเดอร์เนื้อหา
 * เพื่อไม่ให้เกิดอาการ "จอขาวแวบ" หรือข้อความกระโดดขนาดตอนเปิดหน้า
 * ========================================================================== */

(function (AM) {
  'use strict';

  var KEY_THEME = 'theme';       // 'light' | 'dark' | 'system'
  var KEY_FS = 'fontsize';       // 1..4
  var root = document.documentElement;

  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  /* ===========================================================================
   * ธีม (สีพื้นหลัง)
   * ======================================================================== */

  /** ธีมที่ผู้ใช้เลือกไว้ (ค่าเริ่มต้น = ตามระบบ) */
  function savedTheme() {
    var v = AM.store.get(KEY_THEME, 'system');
    return (v === 'light' || v === 'dark' || v === 'system') ? v : 'system';
  }

  /** แปลงตัวเลือกให้เป็นธีมที่ใช้จริง ณ ขณะนี้ */
  function resolve(choice) {
    if (choice === 'system') return (mq && mq.matches) ? 'dark' : 'light';
    return choice;
  }

  /** ใส่/ถอดคลาส dark ที่ <html> แล้วแจ้งให้ภาพจำลองวาดใหม่ด้วยชุดสีใหม่ */
  function applyTheme(choice, persist) {
    var eff = resolve(choice);
    root.classList.toggle('dark', eff === 'dark');
    if (persist) AM.store.set(KEY_THEME, choice);
    syncThemeButtons(choice);
    // ภาพจำลองทุกตัวฟัง event นี้เพื่อเปลี่ยนชุดสี (ดู AM.attachCanvas ใน utils.js)
    window.dispatchEvent(new CustomEvent('am:theme', { detail: { theme: eff, choice: choice } }));
  }

  /* ===========================================================================
   * ขนาดตัวอักษร
   * ======================================================================== */

  function savedFs() {
    var v = parseInt(AM.store.get(KEY_FS, 2), 10);
    return (v >= 1 && v <= 4) ? v : 2;
  }

  function applyFs(level, persist) {
    level = AM.clamp(parseInt(level, 10) || 2, 1, 4);
    root.classList.remove('fs-1', 'fs-2', 'fs-3', 'fs-4');
    root.classList.add('fs-' + level);
    if (persist) AM.store.set(KEY_FS, level);
    syncFsButtons(level);
    measureHeader();
    // แจ้งให้ canvas วัดขนาดใหม่ เพราะความกว้างของคอลัมน์เปลี่ยนไปตามขนาดตัวอักษร
    window.dispatchEvent(new Event('resize'));
  }

  /* ===========================================================================
   * วัดความสูงจริงของแถบบนสุด แล้วเก็บไว้ในตัวแปร CSS --hdr
   * เพื่อให้เมนูด้านข้างและการเลื่อนไปยังหัวข้อยังวางตัวถูกต้องทุกขนาดตัวอักษร
   * ======================================================================== */
  function measureHeader() {
    var hdr = document.querySelector('header');
    if (!hdr) return;
    // รอให้เบราว์เซอร์จัดวางใหม่เสร็จก่อนค่อยวัด
    requestAnimationFrame(function () {
      var h = hdr.getBoundingClientRect().height;
      if (h > 0) root.style.setProperty('--hdr', h + 'px');
    });
  }

  /* ===========================================================================
   * เชื่อมปุ่มในแผงตั้งค่า
   * ======================================================================== */
  function syncThemeButtons(choice) {
    var box = document.getElementById('theme-picker');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('[data-theme]'), function (b) {
      b.setAttribute('aria-checked', String(b.dataset.theme === choice));
    });
  }

  function syncFsButtons(level) {
    var box = document.getElementById('fontsize-picker');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('[data-fs]'), function (b) {
      b.setAttribute('aria-checked', String(parseInt(b.dataset.fs, 10) === level));
    });
  }

  /* ===========================================================================
   * API สาธารณะ
   * ======================================================================== */
  AM.display = {
    theme: function () { return savedTheme(); },
    effectiveTheme: function () { return root.classList.contains('dark') ? 'dark' : 'light'; },
    setTheme: function (c) { applyTheme(c, true); },
    /** สลับสว่าง/มืดแบบเร็ว (ปุ่มบนแถบบนสุด) — ยึดจากธีมที่เห็นอยู่จริง */
    toggleTheme: function () {
      applyTheme(AM.display.effectiveTheme() === 'dark' ? 'light' : 'dark', true);
    },
    fontSize: function () { return savedFs(); },
    setFontSize: function (n) { applyFs(n, true); },
    /** กดวนขนาดตัวอักษร 1 → 2 → 3 → 4 → 1 (ปุ่มลัดบนแถบบนสุด) */
    cycleFontSize: function () { applyFs((savedFs() % 4) + 1, true); },
  };

  /* เผื่อโค้ดเดิมที่เรียก AM.theme.* ไว้ */
  AM.theme = {
    current: AM.display.effectiveTheme,
    set: AM.display.setTheme,
    toggle: AM.display.toggleTheme,
  };

  /* ===========================================================================
   * เริ่มทำงาน — ใช้ค่าที่บันทึกไว้ทันทีตั้งแต่ตอนโหลดสคริปต์
   * ======================================================================== */
  applyTheme(savedTheme(), false);
  applyFs(savedFs(), false);

  document.addEventListener('DOMContentLoaded', function () {
    var tg = document.getElementById('theme-toggle');
    if (tg) tg.addEventListener('click', AM.display.toggleTheme);

    var fc = document.getElementById('font-cycle');
    if (fc) fc.addEventListener('click', AM.display.cycleFontSize);

    var tp = document.getElementById('theme-picker');
    if (tp) tp.addEventListener('click', function (e) {
      var b = e.target.closest('[data-theme]');
      if (b) applyTheme(b.dataset.theme, true);
    });

    var fp = document.getElementById('fontsize-picker');
    if (fp) fp.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fs]');
      if (b) applyFs(b.dataset.fs, true);
    });

    /* ตั้งค่าปุ่มให้ตรงกับสถานะปัจจุบัน แล้ววัดความสูงของ header */
    syncThemeButtons(savedTheme());
    syncFsButtons(savedFs());
    measureHeader();
    window.addEventListener('resize', AM.debounce(measureHeader, 150));
  });

  /* ถ้าเลือก "ตามระบบ" ให้เปลี่ยนตามเครื่องทันทีโดยไม่ต้องรีเฟรช */
  if (mq) {
    var onSystemChange = function () {
      if (savedTheme() === 'system') applyTheme('system', false);
    };
    if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
    else if (mq.addListener) mq.addListener(onSystemChange);
  }

})(window.AM);
