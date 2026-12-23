/* =============================================================================
 * sims/motor.js — มอเตอร์เหนี่ยวนำสามเฟส: กราฟแรงบิด–ความเร็ว จุดทำงาน และอินเวอร์เตอร์
 * อ้างอิง Srivastava et al. (2006) บทที่ 3
 *   n_s = 120 f / λ_p              (สมการ 3.1)
 *   s = (n_s − n_r)/n_s            (สมการ 3.2) ; n_r = 120 f (1−s)/λ_p (สมการ 3.3)
 *   P = 2π T n / 60000             (สมการ 2.13)
 *   สลิปที่ภาระพิกัด 4 % (ตัวอย่างในหน้า 49 ใช้ 4.17 %), service factor 1.15 (หน้า 57)
 * รูปร่างกราฟแรงบิด: ใช้สูตรประมาณของ Kloss  T = 2T_b / (s/s_b + s_b/s)  โดย T_b = 2.5 T_rated
 *   (สูตรนี้ "ไม่ได้" อยู่ใน Srivastava — เป็นค่าประมาณมาตรฐานของวิชาเครื่องกลไฟฟ้า
 *    ประเมินแรงบิดขณะล็อกโรเตอร์ต่ำกว่ามอเตอร์ NEMA design B จริง จึงไม่ใช้ตัดสินการสตาร์ต)
 * อินเวอร์เตอร์ (หน้า 59–60): ลดความถี่พร้อมลดแรงดัน (V/f คงที่) → กราฟเลื่อนซ้ายโดยแรงบิดสูงสุดคงเดิม
 * ภาระพัดลม/ปั๊ม: T ∝ n² → P ∝ n³ (กฎพัดลม — ดู Srivastava สมการ 11.40 หน้า 367)
 * ========================================================================== */

(function (AM) {
  'use strict';

  var SR = 0.04, KB = 2.5, SF = 1.15;
  var SB = SR * (KB + Math.sqrt(KB * KB - 1));   // สลิปที่แรงบิดสูงสุด จากการแก้สมการ Kloss

  function model(S) {
    var ns50 = 120 * 50 / S.poles;
    var ns = 120 * S.f / S.poles;
    var nr = ns50 * (1 - SR);                         // รอบพิกัดที่ 50 Hz
    var Tr = S.P * 60000 / (2 * Math.PI * nr);        // แรงบิดพิกัด
    var Tb = KB * Tr;
    var dnb = SB * ns50;                              // ความเร็วสลิปที่แรงบิดสูงสุด (คงที่เมื่อ V/f คงที่)
    function Tm(n) {
      var dn = ns - n;
      if (dn <= 0) return 0;
      return 2 * Tb / (dn / dnb + dnb / dn);
    }
    function TL(n) {
      var base = S.load * Tr;
      return S.type === 'fan' ? base * Math.pow(Math.max(n, 0) / nr, 2) : base;
    }
    // หาจุดทำงานบนกิ่งที่เสถียร (ระหว่างจุดแรงบิดสูงสุดกับความเร็วซิงโครนัส)
    var nB = Math.max(0, ns - dnb);
    var stall = Tm(nB) < TL(nB);
    var n = null;
    if (!stall) {
      var lo = nB, hi = ns;
      for (var k = 0; k < 60; k++) {
        var mid = (lo + hi) / 2;
        if (Tm(mid) - TL(mid) > 0) lo = mid; else hi = mid;
      }
      n = (lo + hi) / 2;
    }
    var T = n === null ? null : TL(n);
    return {
      ns: ns, ns50: ns50, nr: nr, Tr: Tr, Tb: Tb, dnb: dnb, Tm: Tm, TL: TL, stall: stall,
      n: n, T: T, s: n === null ? 1 : (ns - n) / ns,
      Pout: n === null ? 0 : 2 * Math.PI * T * n / 60000,
      loadPct: n === null ? Infinity : T / Tr,
    };
  }
  AM._motorModel = model;

  AM.registerSim('motor', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { poles: 4, f: 50, P: 7.5, load: 1.0, type: 'const' };

      var cv = AM.simCanvas(0.62, 'กราฟแรงบิดกับความเร็วรอบของมอเตอร์และของภาระ พร้อมจุดทำงาน');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roNs = AM.readout('ความเร็วซิงโครนัส n<sub>s</sub>');
      var roN = AM.readout('รอบเพลา n<sub>r</sub>');
      var roS = AM.readout('สลิป s');
      var roT = AM.readout('แรงบิด / พิกัด');
      var roP = AM.readout('กำลังขาออก');
      var roL = AM.readout('ภาระเทียบพิกัด');
      [roNs, roN, roS, roT, roP, roL].forEach(function (r) { L.readouts.appendChild(r); });

      L.controls.appendChild(AM.segmented({
        label: 'จำนวนขั้ว', index: 1,
        options: [{ label: '2 ขั้ว', value: 2 }, { label: '4 ขั้ว', value: 4 }, { label: '6 ขั้ว', value: 6 }],
        onChange: function (v) { S.poles = v; update(); },
      }));
      L.controls.appendChild(AM.segmented({
        label: 'ชนิดภาระ',
        options: [{ label: 'แรงบิดคงที่ (สายพาน/เกลียวลำเลียง)', value: 'const' }, { label: 'พัดลม/ปั๊ม (T∝n²)', value: 'fan' }],
        onChange: function (v) { S.type = v; update(); },
      }));
      L.controls.appendChild(AM.slider({ label: 'ภาระ (เทียบแรงบิดพิกัดที่รอบพิกัด)', unit: '×', min: 0, max: 3, step: 0.05, value: S.load,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.load = v; update(); } }));
      L.controls.appendChild(AM.slider({ label: 'ความถี่จากอินเวอร์เตอร์ f', unit: 'Hz', min: 15, max: 50, step: 1, value: S.f,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.f = v; update(); } }));
      L.controls.appendChild(AM.slider({ label: 'กำลังพิกัดมอเตอร์', unit: 'kW', min: 0.75, max: 30, step: 0.25, value: S.P,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.P = v; update(); } }));

      var R;
      var c = AM.attachCanvas(cv, function (ctx, W, H) {
        var p = AM.draw.palette();
        var box = { x: 52, y: 26, w: W - 74, h: H - 64 };
        var mot = [], lod = [];
        var xMax = R.ns50 * 1.05;
        for (var i = 0; i <= 240; i++) {
          var n = xMax * i / 240;
          mot.push([n, n < R.ns ? R.Tm(n) : NaN]);
          lod.push([n, R.TL(n)]);
        }
        var yMax = Math.max(R.Tb * 1.15, R.TL(R.ns) * 1.1);
        AM.draw.chart(ctx, box, {
          xMin: 0, xMax: xMax, yMin: 0, yMax: yMax, xTicks: 6, yTicks: 4,
          xLabel: 'ความเร็วรอบ (rev/min)', yLabel: 'แรงบิด (N·m)',
          series: [
            { pts: mot, color: p.accent, width: 2.5, label: 'มอเตอร์ที่ ' + S.f + ' Hz (ประมาณแบบ Kloss)' },
            { pts: lod, color: p.accent2, width: 2, label: S.type === 'fan' ? 'ภาระพัดลม/ปั๊ม' : 'ภาระแรงบิดคงที่' },
          ],
          hlines: [
            { y: R.Tr, label: 'แรงบิดพิกัด', color: p.sub },
            { y: R.Tr * SF, label: '× SF 1.15', color: p.warn },
            { y: R.Tb, label: 'breakdown torque', color: p.danger },
          ],
          vlines: [{ x: R.ns, label: 'n_s', color: p.sub }],
          marks: R.stall ? [] : [{ x: R.n, y: R.T, color: R.loadPct > SF ? p.danger : p.ok, label: R.n.toFixed(0) + ' rpm' }],
        });
        if (R.stall) {
          AM.draw.label(ctx, 'มอเตอร์หยุดหมุน (stall) — ภาระเกิน breakdown torque', box.x + box.w / 2, box.y + box.h * 0.45,
            { align: 'center', size: 13, weight: '700', color: p.danger, bg: p.dark ? 'rgba(8,15,30,.9)' : 'rgba(255,255,255,.92)' });
        }
      }, { animate: false });

      function update() {
        R = model(S);
        roNs._set(R.ns.toFixed(0) + ' rpm');
        if (R.stall) {
          roN._set('0 rpm'); roS._set('100 %'); roT._set('—'); roP._set('0 kW'); roL._set('เกิน');
          note._set('danger', '<strong>Stall:</strong> ภาระต้องการแรงบิดมากกว่า breakdown torque (' + R.Tb.toFixed(0) +
            ' N·m) มอเตอร์หยุดหมุนแต่ <em>ยังดึงกระแสต่อไป</em> (ต่างจากเครื่องยนต์ที่ดับเอง — Srivastava หน้า 45) ' +
            'กระแสขณะล็อกโรเตอร์อาจสูงถึง ~7 เท่าของกระแสพิกัด (หน้า 59) ขดลวดจะไหม้ถ้าอุปกรณ์ป้องกันโหลดเกินไม่ตัด');
          c.redraw(); return;
        }
        roN._set(R.n.toFixed(0) + ' rpm');
        roS._set((R.s * 100).toFixed(1) + ' %');
        roT._set(R.T.toFixed(1) + ' / ' + R.Tr.toFixed(1));
        roP._set(R.Pout.toFixed(2) + ' kW');
        roL._set((R.loadPct * 100).toFixed(0) + ' %');

        var msg, tone;
        if (R.loadPct > SF) {
          tone = 'danger';
          msg = 'ภาระ ' + (R.loadPct * 100).toFixed(0) + ' % ของแรงบิดพิกัด — <strong>เกิน service factor 1.15</strong> ' +
            'มอเตอร์ยังหมุนได้ (สลิป ' + (R.s * 100).toFixed(1) + ' %) แต่กระแสสูงเกินพิกัดต่อเนื่อง ขดลวดร้อนเกินคลาสฉนวน อายุมอเตอร์สั้นลงมาก';
        } else if (R.loadPct > 1) {
          tone = 'warn';
          msg = 'ภาระเกินพิกัดเล็กน้อย แต่ยังอยู่ในขอบเขต service factor (ใช้ได้เป็นครั้งคราว ไม่ควรต่อเนื่อง)';
        } else {
          tone = 'ok';
          msg = 'รอบลดลงจาก n<sub>s</sub> เพียง ' + (R.s * 100).toFixed(1) + ' % เพราะช่วงใกล้รอบพิกัดกราฟชันมาก ' +
            'ภาระเปลี่ยนมากแต่รอบเปลี่ยนน้อย (Srivastava หน้า 55)';
        }
        if (S.f < 50) {
          var r50 = model({ poles: S.poles, f: 50, P: S.P, load: S.load, type: S.type });
          if (!r50.stall && r50.Pout > 0) {
            msg += '<br/>อินเวอร์เตอร์ลดความถี่เหลือ ' + S.f + ' Hz: รอบ ×' + (R.n / r50.n).toFixed(2) +
              ' → กำลัง ×' + (R.Pout / r50.Pout).toFixed(2) +
              (S.type === 'fan' ? ' <strong>(≈ กำลังสามของรอบ — กฎพัดลม)</strong>' : ' (แปรตรงกับรอบ เพราะแรงบิดคงที่)');
          }
        }
        note._set(tone, msg);
        c.redraw();
      }
      update();
    },
  });
})(window.AM);
