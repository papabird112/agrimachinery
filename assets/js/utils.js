/* =============================================================================
 * utils.js — เครื่องมือพื้นฐานที่ใช้ร่วมกันทั้งแอป
 *
 * ทุกไฟล์ในโปรเจกต์นี้เป็น "classic script" (ไม่ใช่ ES module) โดยตั้งใจ
 * เพื่อให้เปิดไฟล์ index.html จากเครื่องได้โดยตรง (โปรโตคอล file://)
 * ไม่ต้องรันเว็บเซิร์ฟเวอร์ — สะดวกสำหรับนักศึกษาที่ดาวน์โหลดไปอ่านออฟไลน์
 *
 * ทุกอย่างผูกไว้ใต้ namespace เดียวคือ window.AM (Agricultural Machinery)
 * ========================================================================== */

window.AM = window.AM || {};

(function (AM) {
  'use strict';

  /* ===========================================================================
   * 1) ค่าคงที่และตัวแปลงหน่วยที่ใช้บ่อยในงานเครื่องจักรกลเกษตร
   * ======================================================================== */
  AM.CONST = {
    g: 9.81,            // ความเร่งโน้มถ่วง (m/s^2)
    raiPerHa: 6.25,     // 1 ha = 6.25 ไร่  (1 ไร่ = 1,600 m^2)
    HgDiesel: 45500,    // ค่าความร้อนสูงของดีเซล No.2 (kJ/kg) — Srivastava ตาราง 2.1 หน้า 17
    rhoDiesel: 0.834,   // ความหนาแน่นดีเซล No.2 (kg/L) — ตาราง 2.1
  };

  /* ===========================================================================
   * 2) ตัวช่วยทั่วไป
   * ======================================================================== */

  /** จำกัดค่าให้อยู่ในช่วง [lo, hi] */
  AM.clamp = function (v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  };

  /** แปลงค่าเชิงเส้นจากช่วงหนึ่งไปอีกช่วงหนึ่ง */
  AM.mapRange = function (v, a1, a2, b1, b2) {
    if (a2 === a1) return b1;
    return b1 + ((v - a1) * (b2 - b1)) / (a2 - a1);
  };

  /** จัดรูปตัวเลขให้อ่านง่าย : ตัดทศนิยมตามขนาดของค่า */
  AM.fmt = function (v, digits) {
    if (!isFinite(v)) return '—';
    if (digits !== undefined) return v.toFixed(digits);
    var a = Math.abs(v);
    if (a >= 1000) return v.toFixed(0);
    if (a >= 100) return v.toFixed(1);
    if (a >= 1) return v.toFixed(2);
    if (a >= 0.01) return v.toFixed(3);
    if (a === 0) return '0';
    return v.toExponential(2);
  };

  /** จัดรูปเป็นสัญกรณ์วิศวกรรม เช่น 12.4 kPa, 3.20 MN */
  AM.fmtUnit = function (v, unit, digits) {
    var a = Math.abs(v), s = 1, p = '';
    if (a >= 1e6) { s = 1e6; p = 'M'; }
    else if (a >= 1e3) { s = 1e3; p = 'k'; }
    else if (a > 0 && a < 1e-2) { s = 1e-3; p = 'm'; }
    return AM.fmt(v / s, digits) + ' ' + p + unit;
  };

  /** จัดรูปจำนวนเงินบาทพร้อมตัวคั่นหลักพัน เช่น 12,500 บาท */
  AM.fmtBaht = function (v, digits) {
    if (!isFinite(v)) return '—';
    return v.toLocaleString('th-TH', { maximumFractionDigits: digits || 0, minimumFractionDigits: digits || 0 }) + ' บาท';
  };

  /** ป้องกัน HTML injection เวลาแทรกข้อความจากข้อมูล */
  AM.escapeHtml = function (str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /** สร้าง element แบบสั้น : AM.el('div', {class:'x'}, [child|'text']) */
  AM.el = function (tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  };

  /** $ / $$ แบบย่อ */
  AM.$ = function (sel, root) { return (root || document).querySelector(sel); };
  AM.$$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  /** หน่วงการเรียกฟังก์ชัน (ใช้กับ resize) */
  AM.debounce = function (fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 120);
    };
  };

  /* ===========================================================================
   * 3) ที่เก็บข้อมูลถาวร (คะแนนแบบทดสอบ / ธีม)
   *    ห่อด้วย try-catch เพราะ localStorage อาจถูกปิดในโหมดส่วนตัว
   * ======================================================================== */
  AM.store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem('agmac:' + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem('agmac:' + key, JSON.stringify(value)); }
      catch (e) { /* เก็บไม่ได้ก็ไม่เป็นไร — แอปยังทำงานได้ปกติ */ }
    },
    remove: function (key) {
      try { localStorage.removeItem('agmac:' + key); } catch (e) {}
    },
  };

  /* ===========================================================================
   * 4) การเรนเดอร์สมการด้วย KaTeX
   * ======================================================================== */

  /** เรนเดอร์สมการทั้งหมดภายใน element ที่กำหนด */
  AM.renderMath = function (root) {
    if (typeof renderMathInElement !== 'function') return;
    try {
      renderMathInElement(root || document.body, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false },
        ],
        throwOnError: false,
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'canvas'],
      });
    } catch (e) { /* ถ้า KaTeX โหลดไม่ทัน ให้แสดงเป็นข้อความดิบไปก่อน */ }
  };

  /* ===========================================================================
   * 5) ตัวช่วยสำหรับ <canvas>
   * ======================================================================== */

  /**
   * ผูก canvas เข้ากับฟังก์ชันวาด พร้อมจัดการ:
   *  - ความละเอียดจอ HiDPI (devicePixelRatio)
   *  - การปรับขนาดเมื่อหน้าต่างเปลี่ยน
   *  - ลูปแอนิเมชันที่หยุดเองเมื่อ canvas หลุดจากหน้าจอ (ประหยัดแบตมือถือ)
   *
   * @param {HTMLCanvasElement} cv
   * @param {(ctx, w, h, t) => void} draw  ฟังก์ชันวาด (w,h เป็นหน่วย CSS pixel)
   * @param {{animate?: boolean}} opts
   * @returns {{ redraw: Function, destroy: Function }}
   */
  AM.attachCanvas = function (cv, draw, opts) {
    opts = opts || {};
    var ctx = cv.getContext('2d');
    var raf = null, visible = true, t0 = performance.now();

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var rect = cv.getBoundingClientRect();
      // ใช้ค่า aspect ratio จาก attribute width/height เดิมถ้าวัดความกว้างไม่ได้
      var w = rect.width || cv.clientWidth || 600;
      var h = w * (cv.dataset.ratio ? parseFloat(cv.dataset.ratio) : 0.6);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cv._w = w;
      cv._h = h;
    }

    function paint() {
      if (!cv._w) resize();
      ctx.clearRect(0, 0, cv._w, cv._h);
      draw(ctx, cv._w, cv._h, (performance.now() - t0) / 1000);
    }

    function loop() {
      if (!visible) { raf = null; return; }
      paint();
      raf = requestAnimationFrame(loop);
    }

    function start() {
      if (opts.animate && raf === null && visible) raf = requestAnimationFrame(loop);
    }

    var onResize = AM.debounce(function () { resize(); paint(); }, 100);
    window.addEventListener('resize', onResize);

    // วาดใหม่เมื่อสลับธีม เพราะชุดสีที่ใช้วาดเปลี่ยนไป
    var onTheme = function () { paint(); };
    window.addEventListener('am:theme', onTheme);

    // หยุดวาดเมื่อเลื่อนพ้นจอ เพื่อไม่ให้เปลืองทรัพยากรบนมือถือ
    var io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) { start(); paint(); }
      }, { threshold: 0.01 });
      io.observe(cv);
    }

    resize();
    // วาดครั้งแรกในเฟรมถัดไป เพื่อให้ภาพจำลองคำนวณสถานะเริ่มต้น (update()) เสร็จก่อน
    // — ภาพจำลองทุกตัวเรียก attachCanvas ก่อน update() จึงยังไม่มีผลลัพธ์ให้วาด ณ ขณะนี้
    if (opts.animate) start(); else requestAnimationFrame(function () { if (visible) paint(); });

    var handle = {
      redraw: function () { if (!opts.animate) paint(); },
      destroy: function () {
        visible = false;
        window.removeEventListener('resize', onResize);
        window.removeEventListener('am:theme', onTheme);
        if (io) io.disconnect();
        if (raf) { cancelAnimationFrame(raf); raf = null; }
      },
    };

    // ลงทะเบียนไว้ส่วนกลาง เพื่อให้ปิดลูปแอนิเมชันทั้งหมดได้เมื่อเปลี่ยนหน้า
    AM._canvases.push(handle);
    return handle;
  };

  /** ทะเบียน canvas ที่ยังทำงานอยู่ (ใช้โดย app.js ตอนเปลี่ยนหน้า) */
  AM._canvases = [];
  AM.destroyAllCanvases = function () {
    AM._canvases.forEach(function (c) { try { c.destroy(); } catch (e) {} });
    AM._canvases = [];
  };

  /* ---- ชุดคำสั่งวาดที่ใช้ซ้ำในหลายภาพจำลอง ---- */
  AM.draw = {
    /** สีที่ปรับตามธีมสว่าง/มืดอัตโนมัติ */
    palette: function () {
      var dark = document.documentElement.classList.contains('dark');
      return {
        dark: dark,
        ink: dark ? '#e2e8f0' : '#1e293b',       // ตัวอักษรหลัก
        sub: dark ? '#94a3b8' : '#64748b',       // ตัวอักษรรอง
        line: dark ? '#334155' : '#cbd5e1',      // เส้นโครงสร้าง
        solid: dark ? '#475569' : '#94a3b8',     // วัสดุแข็ง เช่น ท่อ/ประตู
        solidFill: dark ? '#1e293b' : '#e2e8f0',
        water: dark ? '#0ea5e9' : '#38bdf8',     // น้ำ/ของเหลว
        waterFill: dark ? 'rgba(14,165,233,.30)' : 'rgba(56,189,248,.35)',
        soil: dark ? '#8b6a48' : '#a47148',      // ดิน
        soilFill: dark ? 'rgba(139,106,72,.40)' : 'rgba(164,113,72,.28)',
        crop: dark ? '#4ade80' : '#16a34a',      // พืช
        steel: dark ? '#94a3b8' : '#475569',     // ชิ้นส่วนโลหะ
        accent: dark ? '#a5d778' : '#4c8622',    // สีหลักของรายวิชา (เขียวไร่นา)
        accent2: dark ? '#fbbf24' : '#d97706',   // สีรอง (ส้มเก็บเกี่ยว)
        warn: '#f59e0b',
        danger: '#f43f5e',
        ok: '#10b981',
        purple: '#a855f7',
        blue: dark ? '#60a5fa' : '#2563eb',
      };
    },

    /** ลูกศรพร้อมหัวลูกศร */
    arrow: function (ctx, x1, y1, x2, y2, color, width, headSize) {
      var dx = x2 - x1, dy = y2 - y1;
      var len = Math.hypot(dx, dy);
      if (len < 0.5) return;
      var head = Math.min(headSize || 9, len * 0.45);
      var a = Math.atan2(dy, dx);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width || 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2 - Math.cos(a) * head * 0.8, y2 - Math.sin(a) * head * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - head * Math.cos(a - 0.4), y2 - head * Math.sin(a - 0.4));
      ctx.lineTo(x2 - head * Math.cos(a + 0.4), y2 - head * Math.sin(a + 0.4));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },

    /** ข้อความพร้อมกำหนดจุดอ้างอิง */
    label: function (ctx, text, x, y, opts) {
      opts = opts || {};
      ctx.save();
      ctx.font = (opts.weight || '500') + ' ' + (opts.size || 11) + 'px Inter, system-ui, sans-serif';
      ctx.fillStyle = opts.color || AM.draw.palette().ink;
      ctx.textAlign = opts.align || 'left';
      ctx.textBaseline = opts.baseline || 'middle';
      if (opts.bg) {
        var m = ctx.measureText(text);
        var pad = 4;
        var w = m.width + pad * 2;
        var h = (opts.size || 11) + pad * 2;
        var bx = opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x - pad;
        ctx.fillStyle = opts.bg;
        AM.draw.roundRect(ctx, bx, y - h / 2, w, h, 4);
        ctx.fill();
        ctx.fillStyle = opts.color || AM.draw.palette().ink;
      }
      ctx.fillText(text, x, y);
      ctx.restore();
    },

    /** สี่เหลี่ยมมุมมน (รองรับเบราว์เซอร์ที่ยังไม่มี ctx.roundRect) */
    roundRect: function (ctx, x, y, w, h, r) {
      r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
      ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },

    /** เส้นประ */
    dashed: function (ctx, x1, y1, x2, y2, color, dash) {
      ctx.save();
      ctx.setLineDash(dash || [4, 4]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    },

    /** เส้นบอกระยะ (dimension line) พร้อมขีดปลายทั้งสองข้าง */
    dimension: function (ctx, x1, y1, x2, y2, text, color) {
      var p = AM.draw.palette();
      color = color || p.sub;
      AM.draw.arrow(ctx, x1, y1, x2, y2, color, 1, 6);
      AM.draw.arrow(ctx, x2, y2, x1, y1, color, 1, 6);
      if (text) {
        AM.draw.label(ctx, text, (x1 + x2) / 2, (y1 + y2) / 2, {
          align: 'center', color: color, size: 10,
          bg: p.dark ? 'rgba(8,15,30,.9)' : 'rgba(248,250,252,.92)',
        });
      }
    },

    /**
     * กราฟเส้นแบบง่ายที่ใช้ร่วมกันในหลายภาพจำลอง
     * box = {x, y, w, h} พื้นที่วาด (CSS px)
     * o = { xMin, xMax, yMin, yMax, xLabel, yLabel, xTicks, yTicks, xFmt, yFmt,
     *       series: [{ pts:[[x,y],...], color, width, dash, label }],
     *       marks:  [{ x, y, color, label }], vlines: [{x,color,label}], hlines: [{y,color,label}],
     *       bands:  [{ x1, x2, color }] }
     * คืนค่า { X(x), Y(y) } สำหรับแปลงพิกัดไปวาดเพิ่มเอง
     */
    chart: function (ctx, box, o) {
      var p = AM.draw.palette();
      var X = function (v) { return box.x + (v - o.xMin) / (o.xMax - o.xMin) * box.w; };
      var Y = function (v) { return box.y + box.h - (v - o.yMin) / (o.yMax - o.yMin) * box.h; };
      ctx.save();
      (o.bands || []).forEach(function (b) {
        ctx.fillStyle = b.color;
        var x1 = Math.max(box.x, X(b.x1)), x2 = Math.min(box.x + box.w, X(b.x2));
        if (x2 > x1) ctx.fillRect(x1, box.y, x2 - x1, box.h);
      });
      ctx.strokeStyle = p.line; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x, box.y); ctx.lineTo(box.x, box.y + box.h); ctx.lineTo(box.x + box.w, box.y + box.h);
      ctx.stroke();
      var nx = o.xTicks || 5, ny = o.yTicks || 4, i, v;
      /** จำนวนทศนิยมตามขนาดช่วงระหว่างขีด (ไม่ให้เกิด 340.0 หรือ 0.250000) */
      function autoFmt(step) {
        var dp = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3;
        return function (val) { return (Math.abs(val) < 1e-9 ? 0 : val).toFixed(dp); };
      }
      var fx = o.xFmt || autoFmt((o.xMax - o.xMin) / nx), fy = o.yFmt || autoFmt((o.yMax - o.yMin) / ny);
      for (i = 0; i <= nx; i++) {
        v = o.xMin + (o.xMax - o.xMin) * i / nx;
        AM.draw.label(ctx, fx(v), X(v), box.y + box.h + 9, { align: 'center', size: 9.5, color: p.sub });
      }
      for (i = 0; i <= ny; i++) {
        v = o.yMin + (o.yMax - o.yMin) * i / ny;
        if (i > 0) AM.draw.dashed(ctx, box.x, Y(v), box.x + box.w, Y(v), p.dark ? 'rgba(148,163,184,.15)' : 'rgba(100,116,139,.15)', [2, 4]);
        AM.draw.label(ctx, fy(v), box.x - 5, Y(v), { align: 'right', size: 9.5, color: p.sub });
      }
      if (o.xLabel) AM.draw.label(ctx, o.xLabel, box.x + box.w, box.y + box.h + 22, { align: 'right', size: 10, color: p.sub, weight: '600' });
      if (o.yLabel) AM.draw.label(ctx, o.yLabel, box.x, box.y - 10, { align: 'left', size: 10, color: p.sub, weight: '600' });
      // ป้ายเส้นแนวตั้งวางใต้กล่องคำอธิบายเส้น เพื่อไม่ให้ทับกัน
      var nLeg = o.legend === false ? 0 : (o.series || []).filter(function (s) { return s.label; }).length;
      var vy = box.y + (nLeg ? nLeg * 15 + 16 : 8);
      (o.vlines || []).forEach(function (l) {
        if (l.x < o.xMin || l.x > o.xMax) return;
        AM.draw.dashed(ctx, X(l.x), box.y, X(l.x), box.y + box.h, l.color || p.sub, [4, 4]);
        if (l.label) {
          var right = X(l.x) > box.x + box.w * 0.75;
          AM.draw.label(ctx, l.label, right ? X(l.x) - 4 : X(l.x) + 4, vy, { size: 9.5, align: right ? 'right' : 'left', color: l.color || p.sub,
            bg: p.dark ? 'rgba(8,15,30,.8)' : 'rgba(255,255,255,.85)' });
        }
      });
      (o.hlines || []).forEach(function (l) {
        if (l.y < o.yMin || l.y > o.yMax) return;
        AM.draw.dashed(ctx, box.x, Y(l.y), box.x + box.w, Y(l.y), l.color || p.sub, [4, 4]);
        if (l.label) AM.draw.label(ctx, l.label, box.x + box.w - 4, Y(l.y) - 8, { size: 9.5, align: 'right', color: l.color || p.sub });
      });
      ctx.save();
      ctx.beginPath(); ctx.rect(box.x, box.y - 2, box.w + 2, box.h + 4); ctx.clip();
      (o.series || []).forEach(function (s) {
        ctx.strokeStyle = s.color || p.accent; ctx.lineWidth = s.width || 2;
        ctx.setLineDash(s.dash || []);
        ctx.beginPath();
        var started = false;
        s.pts.forEach(function (pt) {
          if (!isFinite(pt[1])) { started = false; return; }
          if (!started) { ctx.moveTo(X(pt[0]), Y(pt[1])); started = true; } else ctx.lineTo(X(pt[0]), Y(pt[1]));
        });
        ctx.stroke();
      });
      ctx.restore();
      var ly = box.y + 4;
      // พื้นหลังโปร่งแสงของคำอธิบายเส้น เพื่อไม่ให้กลืนกับเส้นกราฟ
      var labelled = (o.series || []).filter(function (s) { return s.label; });
      if (labelled.length && o.legend !== false) {
        ctx.save();
        ctx.font = '500 10px Inter, system-ui, sans-serif';
        var lw = 0;
        labelled.forEach(function (s) { lw = Math.max(lw, ctx.measureText(s.label).width); });
        ctx.fillStyle = p.dark ? 'rgba(8,15,30,.78)' : 'rgba(255,255,255,.82)';
        AM.draw.roundRect(ctx, box.x + 5, box.y - 1, lw + 30, labelled.length * 15 + 6, 5);
        ctx.fill();
        ctx.restore();
      }
      (o.series || []).forEach(function (s) {
        if (!s.label || o.legend === false) return;
        ctx.fillStyle = s.color || p.accent;
        ctx.fillRect(box.x + 10, ly + 2, 12, 3);
        AM.draw.label(ctx, s.label, box.x + 27, ly + 4, { size: 10, color: p.ink });
        ly += 15;
      });
      (o.marks || []).forEach(function (m) {
        if (!isFinite(m.x) || !isFinite(m.y)) return;
        var mx = X(Math.min(o.xMax, Math.max(o.xMin, m.x))), my = Y(Math.min(o.yMax, Math.max(o.yMin, m.y)));
        ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2);
        ctx.fillStyle = m.color || p.accent2; ctx.fill();
        ctx.strokeStyle = p.dark ? '#0f172a' : '#fff'; ctx.lineWidth = 2; ctx.stroke();
        if (m.label) {
          var right = mx > box.x + box.w * 0.7;
          AM.draw.label(ctx, m.label, right ? mx - 8 : mx + 8, my - 11, {
            size: 10, weight: '600', color: m.color || p.accent2, align: right ? 'right' : 'left',
            bg: p.dark ? 'rgba(8,15,30,.85)' : 'rgba(255,255,255,.88)',
          });
        }
      });
      ctx.restore();
      return { X: X, Y: Y };
    },

    /** ล้อ/วงกลมพร้อมซี่ (ใช้วาดล้อ พูลเลย์ เฟือง) */
    wheel: function (ctx, cx, cy, r, angle, color, spokes) {
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      var n = spokes || 4;
      for (var i = 0; i < n; i++) {
        var a = angle + i * Math.PI * 2 / n;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke();
      }
      ctx.restore();
    },

    /** ผิวน้ำแบบมีคลื่นเล็กน้อย (ใช้ t เพื่อให้ขยับ) */
    waterSurface: function (ctx, x1, x2, y, t, amp) {
      amp = amp === undefined ? 1.5 : amp;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      for (var x = x1; x <= x2; x += 4) {
        ctx.lineTo(x, y + Math.sin(x * 0.06 + t * 2) * amp);
      }
      return y;
    },
  };

  /* ===========================================================================
   * 6) ทะเบียนเครื่องมือจำลอง (Simulator registry)
   *    ไฟล์ใน assets/js/sims/* จะลงทะเบียนตัวเองไว้ที่นี่
   *    แล้ว app.js จะนำไป mount ลงใน <div data-sim="key"> ที่พบในเนื้อหา
   * ======================================================================== */
  AM.sims = {};
  AM.registerSim = function (key, def) { AM.sims[key] = def; };

  /* ===========================================================================
   * 7) ตัวช่วยสร้าง UI ของแผงควบคุมภาพจำลอง
   * ======================================================================== */

  /**
   * สร้างสไลเดอร์พร้อมป้ายชื่อและค่าที่แสดงผล
   * @param {{label, unit, min, max, step, value, format, onInput}} cfg
   */
  AM.slider = function (cfg) {
    var valueEl = AM.el('span', {
      class: 'font-mono text-xs font-semibold text-brand-700 dark:text-brand-300',
    });

    var input = AM.el('input', {
      type: 'range',
      class: 'sim-slider mt-1.5',
      min: cfg.min, max: cfg.max, step: cfg.step, value: cfg.value,
      'aria-label': cfg.label,
    });

    function show(v) {
      valueEl.textContent = (cfg.format ? cfg.format(v) : AM.fmt(v)) + (cfg.unit ? ' ' + cfg.unit : '');
    }
    show(parseFloat(cfg.value));

    input.addEventListener('input', function () {
      var v = parseFloat(input.value);
      show(v);
      if (cfg.onInput) cfg.onInput(v);
    });

    var wrap = AM.el('label', { class: 'block' }, [
      AM.el('span', { class: 'flex items-baseline justify-between gap-2' }, [
        AM.el('span', { class: 'text-xs font-medium text-slate-600 dark:text-slate-300', html: cfg.label }),
        valueEl,
      ]),
      input,
    ]);
    wrap._input = input;
    wrap._show = show;
    return wrap;
  };

  /** กลุ่มปุ่มเลือกตัวเลือกเดียว (segmented control) */
  AM.segmented = function (cfg) {
    var buttons = [];
    var box = AM.el('div', {
      class: 'flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800',
      role: 'radiogroup', 'aria-label': cfg.label || '',
    });

    cfg.options.forEach(function (opt, i) {
      var b = AM.el('button', {
        type: 'button',
        role: 'radio',
        class: 'flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition',
        text: opt.label,
        onclick: function () { select(i); if (cfg.onChange) cfg.onChange(opt.value, opt); },
      });
      buttons.push(b);
      box.appendChild(b);
    });

    function select(i) {
      buttons.forEach(function (b, j) {
        var on = i === j;
        b.className = 'flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition ' +
          (on ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-950 dark:text-brand-300'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100');
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    }
    select(cfg.index || 0);
    box._select = select;
    return box;
  };

  /** กล่องแสดงค่าที่คำนวณได้ (readout) */
  AM.readout = function (label, initial, colorClass) {
    var v = AM.el('span', { class: 'value ' + (colorClass || ''), text: initial || '—' });
    var box = AM.el('div', { class: 'readout' }, [
      AM.el('span', { class: 'label', html: label }),
      v,
    ]);
    box._set = function (text) { v.textContent = text; };
    box._color = function (cls) { v.className = 'value ' + cls; };
    return box;
  };

  /**
   * โครงหน้าตามาตรฐานของเครื่องมือจำลองทุกตัว
   * ซ้าย = ภาพวาด (canvas) + ข้อสังเกต, ขวา = แผงควบคุม + ค่าที่อ่านได้
   * บนจอแคบจะเรียงลงมาเป็นคอลัมน์เดียวโดยอัตโนมัติ
   */
  AM.simLayout = function (host) {
    var stage = AM.el('div', { class: 'min-w-0' });
    var controls = AM.el('div', { class: 'space-y-3.5' });
    var readouts = AM.el('div', { class: 'grid grid-cols-2 gap-2' });

    var panel = AM.el('div', {
      class: 'rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/40',
    }, [
      AM.el('p', {
        class: 'mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400',
        html: '<span>แผงควบคุม</span>',
      }),
      controls,
      AM.el('div', { class: 'my-3 border-t border-slate-200 dark:border-slate-800' }),
      AM.el('p', {
        class: 'mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400',
        text: 'ค่าที่คำนวณได้',
      }),
      readouts,
    ]);

    var grid = AM.el('div', { class: 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]' }, [stage, panel]);
    host.appendChild(grid);
    return { stage: stage, controls: controls, readouts: readouts };
  };

  /** สร้าง <canvas> สำหรับภาพจำลอง (ratio = สูง/กว้าง) */
  AM.simCanvas = function (ratio, label) {
    var cv = AM.el('canvas', {
      class: 'sim-canvas',
      role: 'img',
      'aria-label': label || 'ภาพจำลองเชิงโต้ตอบ',
    });
    cv.dataset.ratio = ratio;
    return cv;
  };

  /** แถบเตือน/ข้อสังเกตใต้ภาพจำลอง */
  AM.note = function () {
    var el = AM.el('div', { class: 'mt-3 rounded-xl border px-3 py-2 text-sm leading-relaxed' });
    el._set = function (tone, html) {
      var map = {
        info: 'border-brand-200 bg-brand-50 text-brand-900 dark:border-brand-900 dark:bg-brand-950/40 dark:text-brand-200',
        ok: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200',
        warn: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200',
        danger: 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200',
      };
      el.className = 'mt-3 rounded-xl border px-3 py-2 text-sm leading-relaxed ' + (map[tone] || map.info);
      el.innerHTML = html;
    };
    el._set('info', '');
    return el;
  };

})(window.AM);
