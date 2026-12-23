/* =============================================================================
 * sims/ujoint.js — เพลา PTO ที่มีข้อต่ออ่อนแบบคาร์แดน 2 ตัว
 * อ้างอิง Srivastava et al. (2006) หัวข้อ 4.3 หน้า 85–86 (สมการ 4.26 แก้ไขตามใบแก้คำผิด insert leaf)
 *   tan φ_jo = cos α · tan φ_ji                         (สมการ 4.26)
 *   n_jo / n_ji = cos α / (1 − sin²α · sin²φ_ji)          (สมการ 4.27)
 *   → อัตราส่วนสูงสุด = 1/cos α  ต่ำสุด = cos α
 * ข้อต่อสองตัว: ถ้ามุมเท่ากันและแอกของเพลากลางอยู่แนวเดียวกัน (ถูกเฟส) ความผันผวนที่เพลาขาออกหักล้างกันหมด
 * ตรวจสอบ: α = 30° → 1.1547 / 0.8660 (±15 %) ; α = 10° → 1.0154 / 0.9848
 * ========================================================================== */

(function (AM) {
  'use strict';

  var D2R = Math.PI / 180;

  /** มุมเพลาขาออกของข้อต่อเดียว (รักษา quadrant ให้ต่อเนื่อง) */
  function joint(phi, a) { return Math.atan2(Math.cos(a) * Math.sin(phi), Math.cos(phi)); }
  /** ข้อต่อตัวที่สองเมื่อถูกเฟส = ฟังก์ชันผกผันของข้อต่อแรก */
  function jointInv(phi, a) { return Math.atan2(Math.sin(phi), Math.cos(a) * Math.cos(phi)); }

  function angles(phi, S) {
    var a1 = S.a1 * D2R, a2 = S.a2 * D2R;
    var pm = joint(phi, a1);
    var po = S.phased ? jointInv(pm, a2) : joint(pm, a2);
    return { pm: pm, po: po };
  }
  function unwrap(d) { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
  /** อัตราส่วนความเร็ว (อนุพันธ์เชิงตัวเลข) */
  function ratios(phi, S) {
    var h = 1e-4, A = angles(phi - h, S), B = angles(phi + h, S);
    return { rm: unwrap(B.pm - A.pm) / (2 * h), ro: unwrap(B.po - A.po) / (2 * h) };
  }
  AM._ujoint = { ratios: ratios, single: function (phiDeg, aDeg) {
    var a = aDeg * D2R, p = phiDeg * D2R;
    return Math.cos(a) / (1 - Math.pow(Math.sin(a) * Math.sin(p), 2));
  } };

  AM.registerSim('ujoint', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { a1: 25, a2: 25, phased: true, n: 540, run: true };
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) S.run = false;

      var cv = AM.simCanvas(0.7, 'แผนภาพเพลา PTO ข้อต่อคาร์แดนสองตัว หน้าปัดมุมของแต่ละเพลา และกราฟอัตราส่วนความเร็ว');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roM = AM.readout('เพลากลาง: ต่ำสุด–สูงสุด');
      var roO = AM.readout('เพลาขาออก: ต่ำสุด–สูงสุด');
      var roOrpm = AM.readout('รอบขาออก (rpm)');
      var roFl = AM.readout('ความผันผวนขาออก');
      [roM, roO, roOrpm, roFl].forEach(function (r) { L.readouts.appendChild(r); });

      L.controls.appendChild(AM.slider({ label: 'มุมข้อต่อตัวที่ 1 (α₁, ฝั่งแทรกเตอร์)', unit: '°', min: 0, max: 45, step: 1, value: S.a1,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.a1 = v; update(); } }));
      L.controls.appendChild(AM.slider({ label: 'มุมข้อต่อตัวที่ 2 (α₂, ฝั่งเครื่องมือ)', unit: '°', min: 0, max: 45, step: 1, value: S.a2,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.a2 = v; update(); } }));
      L.controls.appendChild(AM.segmented({
        label: 'การจัดเฟสแอกเพลากลาง',
        options: [{ label: 'แอกแนวเดียวกัน (ถูก)', value: true }, { label: 'แอกเยื้อง 90° (ผิด)', value: false }],
        onChange: function (v) { S.phased = v; update(); },
      }));
      L.controls.appendChild(AM.segmented({
        label: 'รอบ PTO',
        options: [{ label: '540 rpm', value: 540 }, { label: '1000 rpm', value: 1000 }],
        onChange: function (v) { S.n = v; update(); },
      }));
      var runBtn = AM.el('button', {
        type: 'button',
        class: 'w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-brand-400 dark:border-slate-700 dark:text-slate-300',
        text: S.run ? 'หยุดภาพเคลื่อนไหว' : 'เล่นภาพเคลื่อนไหว',
        onclick: function () { S.run = !S.run; runBtn.textContent = S.run ? 'หยุดภาพเคลื่อนไหว' : 'เล่นภาพเคลื่อนไหว'; },
      });
      L.controls.appendChild(runBtn);

      var stats, phiNow = 0.6, lastT = null;

      function computeStats() {
        var mn = { m: 9, o: 9 }, mx = { m: 0, o: 0 }, curveM = [], curveO = [];
        for (var d = 0; d <= 360; d += 2) {
          var r = ratios(d * D2R, S);
          curveM.push([d, r.rm]); curveO.push([d, r.ro]);
          mn.m = Math.min(mn.m, r.rm); mx.m = Math.max(mx.m, r.rm);
          mn.o = Math.min(mn.o, r.ro); mx.o = Math.max(mx.o, r.ro);
        }
        return { mn: mn, mx: mx, curveM: curveM, curveO: curveO };
      }

      function dial(ctx, cx, cy, r, ang, ref, title, color, p) {
        ctx.save();
        ctx.strokeStyle = p.line; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        if (ref !== null) {
          ctx.strokeStyle = p.sub; ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ref) * r, cy + Math.sin(ref) * r); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r); ctx.stroke();
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        AM.draw.label(ctx, title, cx, cy + r + 12, { align: 'center', size: 10, color: p.sub, weight: '600' });
      }

      var c = AM.attachCanvas(cv, function (ctx, W, H, t) {
        var p = AM.draw.palette();
        if (lastT !== null && S.run) phiNow += (t - lastT) * 1.2;   // หมุนช้า ๆ ให้ตามองทัน (ไม่ใช่รอบจริง)
        lastT = t;
        // ---- แผนภาพด้านข้าง: แทรกเตอร์ — เพลา — เครื่องมือ ----
        var y0 = 50, x0 = 30, seg = (W - 60) / 3;
        var a1 = S.a1 * D2R, a2 = S.a2 * D2R;
        var j1 = { x: x0 + seg * 0.7, y: y0 };
        var mid = { x: j1.x + Math.cos(a1) * seg * 1.6, y: j1.y + Math.sin(a1) * seg * 0.55 };
        var j2 = mid;
        var outEnd = { x: W - 30, y: j2.y + (S.phased ? 0 : 0) };
        ctx.fillStyle = p.solidFill; ctx.strokeStyle = p.steel; ctx.lineWidth = 1.5;
        AM.draw.roundRect(ctx, x0 - 10, y0 - 22, seg * 0.55, 44, 6); ctx.fill(); ctx.stroke();
        AM.draw.label(ctx, 'แทรกเตอร์ (PTO)', x0 - 4, y0 - 30, { size: 10, color: p.sub });
        ctx.strokeStyle = p.steel; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x0 + seg * 0.45, y0); ctx.lineTo(j1.x, j1.y); ctx.stroke();
        ctx.strokeStyle = p.accent; ctx.beginPath(); ctx.moveTo(j1.x, j1.y); ctx.lineTo(j2.x, j2.y); ctx.stroke();
        ctx.strokeStyle = p.accent2; ctx.beginPath(); ctx.moveTo(j2.x, j2.y); ctx.lineTo(outEnd.x - seg * 0.45, outEnd.y); ctx.stroke();
        ctx.fillStyle = p.solidFill; ctx.strokeStyle = p.steel; ctx.lineWidth = 1.5;
        AM.draw.roundRect(ctx, outEnd.x - seg * 0.45, outEnd.y - 20, seg * 0.45, 40, 6); ctx.fill(); ctx.stroke();
        AM.draw.label(ctx, 'เครื่องมือ (เช่น จอบหมุน)', outEnd.x, outEnd.y - 28, { size: 10, color: p.sub, align: 'right' });
        [j1, j2].forEach(function (j, k) {
          ctx.fillStyle = p.danger; ctx.beginPath(); ctx.arc(j.x, j.y, 5, 0, Math.PI * 2); ctx.fill();
          AM.draw.label(ctx, 'α' + (k + 1) + ' = ' + (k ? S.a2 : S.a1) + '°', j.x, j.y + 16, { size: 10, align: 'center', weight: '600', color: p.danger });
        });

        // ---- หน้าปัดมุม ----
        var A = angles(phiNow, S);
        var dy = H * 0.36, dr = Math.min(28, W * 0.045);
        dial(ctx, W * 0.16, dy, dr, phiNow, null, 'เพลาขาเข้า', p.steel, p);
        dial(ctx, W * 0.36, dy, dr, A.pm, phiNow, 'เพลากลาง', p.accent, p);
        dial(ctx, W * 0.56, dy, dr, A.po, phiNow, 'เพลาขาออก', p.accent2, p);
        var lead = unwrap(A.po - phiNow) / D2R;
        AM.draw.label(ctx, 'ขาออกนำ/ตาม ' + (lead >= 0 ? '+' : '') + lead.toFixed(1) + '°', W * 0.68, dy, { size: 11, weight: '600', color: p.accent2 });
        AM.draw.label(ctx, 'เส้นประ = ตำแหน่งถ้าหมุนสม่ำเสมอ', W * 0.68, dy + 16, { size: 9.5, color: p.sub });

        // ---- กราฟอัตราส่วนความเร็ว ----
        var box = { x: 46, y: H * 0.52, w: W - 66, h: H * 0.40 };
        var deg = ((phiNow / D2R) % 360 + 360) % 360;
        var rNow = ratios(phiNow, S);
        var lo = Math.min(stats.mn.m, stats.mn.o), hi = Math.max(stats.mx.m, stats.mx.o);
        var pad = Math.max(0.02, (hi - lo) * 0.15);
        AM.draw.chart(ctx, box, {
          xMin: 0, xMax: 360, yMin: Math.min(0.97, lo - pad), yMax: Math.max(1.03, hi + pad), xTicks: 8, yTicks: 4,
          xFmt: function (v) { return v.toFixed(0) + '°'; }, yFmt: function (v) { return v.toFixed(2); },
          xLabel: 'มุมเพลาขาเข้า', yLabel: 'n / n_PTO',
          series: [
            { pts: stats.curveM, color: p.accent, width: 2, label: 'เพลากลาง' },
            { pts: stats.curveO, color: p.accent2, width: 2.5, label: 'เพลาขาออก (เครื่องมือ)' },
          ],
          hlines: [{ y: 1, color: p.sub }],
          marks: [{ x: deg, y: rNow.ro, color: p.accent2 }],
        });
      }, { animate: true });

      function update() {
        stats = computeStats();
        roM._set(stats.mn.m.toFixed(3) + '–' + stats.mx.m.toFixed(3));
        roO._set(stats.mn.o.toFixed(3) + '–' + stats.mx.o.toFixed(3));
        roOrpm._set((S.n * stats.mn.o).toFixed(0) + '–' + (S.n * stats.mx.o).toFixed(0));
        var fl = (stats.mx.o - stats.mn.o) / 2 * 100;
        roFl._set('±' + fl.toFixed(1) + ' %');
        var msg, tone;
        if (fl < 0.3) {
          tone = 'ok';
          msg = 'มุมทั้งสองเท่ากันและจัดเฟสถูก ความผันผวนของเพลากลางหักล้างกันหมด เครื่องมือหมุนสม่ำเสมอ ' +
            '— แต่ <strong>เพลากลางยังกระตุกอยู่</strong> (±' + ((stats.mx.m - stats.mn.m) / 2 * 100).toFixed(1) + ' %) ตามที่หนังสือระบุ (หน้า 86)';
        } else {
          tone = fl > 10 ? 'danger' : fl > 3 ? 'warn' : 'info';
          msg = 'เพลาเครื่องมือหมุนไม่สม่ำเสมอ ±' + fl.toFixed(1) + ' % (' + (S.n * stats.mn.o).toFixed(0) + '–' + (S.n * stats.mx.o).toFixed(0) +
            ' rpm) 2 รอบกระตุกต่อ 1 รอบเพลา — เทียบกับเฟืองโซ่ 10 ฟันที่หนังสือระบุว่าผันผวนเพียง ~5 % (หน้า 80) ' +
            (S.phased ? 'สาเหตุ: มุมสองข้อต่อไม่เท่ากัน' : '<strong>สาเหตุ: แอกเยื้อง 90° ความผันผวนจึงบวกกันแทนที่จะหักล้าง</strong>') +
            ' ภาระที่มีความเฉื่อยสูงจะทำให้เกิดแรงบิดกระชากซ้ำ ๆ → เพลาและแบริ่งล้า';
        }
        note._set(tone, msg);
      }
      update();
    },
  });
})(window.AM);
