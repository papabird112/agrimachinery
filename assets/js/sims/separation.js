/* =============================================================================
 * sims/separation.js — การสูญเสียเมล็ดจากชุดแยก (straw walker) ของรถเกี่ยวนวด เทียบกับความเร็วและอัตราป้อน
 * อ้างอิง Srivastava et al. (2006) หัวข้อ 12.2.3.2 หน้า 419–425 และ 12.2.1.1 หน้า 411
 *   GL = e^(−b L)                                    (สมการ 12.9)  สัดส่วนเมล็ดที่หลุดออกท้ายชุดแยก
 *   b = 648.4 ṁ^(−1.296) (MOG/Grain)^(−0.662)        (สมการ 12.11) ṁ = อัตราป้อน MOG (kg/min)
 *   อัตราป้อนเมล็ด = v w Y / 10 (Mg/h)               (สมการ 15.2 ที่ η_f = 1)
 *   Reel index = v_r / v_c  แนะนำ 1.25–1.5            (สมการ 12.1)
 *   การแยกที่ลูกนวด/ตะแกรงเว้า 60–90 % (หน้า 418) — ตัวอย่าง 12.1 ใช้ 75 %
 * ตรวจสอบ: ตัวอย่าง 12.1 — ṁ = 150 kg/min (9 t/h), MOG/G = 0.8, L = 2.44 m → b = 1.137, GL = 6.2 %, สูญเสียรวม 1.5 %
 * ========================================================================== */

(function (AM) {
  'use strict';

  function solve(S) {
    var grain = S.v * S.w * S.Y / 10;                  // Mg/h (เชิงทฤษฎี)
    var mog = grain * S.ratio;                         // Mg/h
    var mdot = mog * 1000 / 60;                        // kg/min
    var b = 648.4 * Math.pow(mdot, -1.296) * Math.pow(S.ratio, -0.662);
    var walkerLoss = Math.exp(-b * S.L);
    var loss = (1 - S.cyl / 100) * walkerLoss;         // เทียบเมล็ดทั้งหมด
    var lossKgHa = loss * S.Y * 1000;
    var vr = Math.PI * S.Dreel * S.reel / 60;          // m/s
    return { grain: grain, mog: mog, mdot: mdot, b: b, walkerLoss: walkerLoss, loss: loss, lossKgHa: lossKgHa,
      lossBahtRai: lossKgHa / 6.25 * S.price, reelIndex: vr / (S.v / 3.6) };
  }
  AM._separation = solve;

  AM.registerSim('separation', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { v: 5, w: 4.5, Y: 5, ratio: 0.8, L: 2.44, cyl: 75, price: 9, reel: 36, Dreel: 1.0 };
      var cv = AM.simCanvas(0.6, 'กราฟการสูญเสียเมล็ดจากชุดแยกเทียบกับความเร็วรถเกี่ยว และการกระจายการแยกตามความยาวชุดแยก');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roM = AM.readout('อัตราป้อน MOG');
      var roB = AM.readout('ค่า b');
      var roW = AM.readout('สูญเสียท้ายชุดแยก (ของเมล็ดที่เข้า)');
      var roT = AM.readout('สูญเสียเทียบเมล็ดทั้งหมด');
      var roK = AM.readout('เงินที่หล่นท้ายรถ');
      var roR = AM.readout('Reel index');
      [roM, roB, roW, roT, roK, roR].forEach(function (r) { L.readouts.appendChild(r); });

      function sl(cfg) { L.controls.appendChild(AM.slider(cfg)); }
      sl({ label: 'ความเร็วรถเกี่ยว v', unit: 'km/h', min: 1, max: 8, step: 0.1, value: S.v,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.v = v; update(); } });
      sl({ label: 'หน้ากว้างหัวเกี่ยว w', unit: 'm', min: 1.2, max: 9, step: 0.1, value: S.w,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.w = v; update(); } });
      sl({ label: 'ผลผลิตเมล็ด Y', unit: 't/ha', min: 1, max: 10, step: 0.1, value: S.Y,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.Y = v; update(); } });
      sl({ label: 'อัตราส่วน MOG/เมล็ด', unit: '', min: 0.5, max: 2.5, step: 0.05, value: S.ratio,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.ratio = v; update(); } });
      sl({ label: 'ความยาวชุดแยก L', unit: 'm', min: 1, max: 5, step: 0.02, value: S.L,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.L = v; update(); } });
      sl({ label: 'แยกได้ที่ลูกนวด/ตะแกรงเว้า', unit: '%', min: 60, max: 90, step: 1, value: S.cyl,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.cyl = v; update(); } });
      sl({ label: 'ราคาเมล็ด', unit: 'บาท/kg', min: 5, max: 20, step: 0.5, value: S.price,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.price = v; update(); } });
      sl({ label: 'รอบรีล (Ø 1.0 m)', unit: 'rpm', min: 5, max: 60, step: 1, value: S.reel,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.reel = v; update(); } });

      var R;
      var c = AM.attachCanvas(cv, function (ctx, W, H) {
        var p = AM.draw.palette();
        var gap = 56, bw = (W - 64 - gap) / 2;
        var b1 = { x: 46, y: 28, w: bw, h: H - 66 }, b2 = { x: 46 + bw + gap, y: 28, w: bw, h: H - 66 };
        // ---- กราฟ 1: สูญเสียรวมเทียบความเร็ว ----
        var pts = [], ymax = 0;
        for (var v = 1; v <= 8; v += 0.1) {
          var q = solve({ v: v, w: S.w, Y: S.Y, ratio: S.ratio, L: S.L, cyl: S.cyl, price: S.price, reel: S.reel, Dreel: S.Dreel });
          pts.push([v, q.loss * 100]); ymax = Math.max(ymax, q.loss * 100);
        }
        AM.draw.chart(ctx, b1, {
          xMin: 1, xMax: 8, yMin: 0, yMax: Math.max(3, Math.min(15, ymax * 1.05)), xTicks: 7, yTicks: 5,
          xLabel: 'v (km/h)', yLabel: 'สูญเสียจากชุดแยก (% ของเมล็ดทั้งหมด)',
          bands: [],
          series: [{ pts: pts, color: p.danger, width: 2.5, label: 'GL × (1 − แยกที่ลูกนวด)' }],
          hlines: [{ y: 1, color: p.ok, label: '1 %' }, { y: 2, color: p.warn, label: '2 %' }],
          marks: [{ x: S.v, y: R.loss * 100, color: p.accent2, label: (R.loss * 100).toFixed(2) + ' %' }],
        });
        // ---- กราฟ 2: เมล็ดที่ยังค้างในฟางตามความยาวชุดแยก ----
        var curve = [];
        for (var x = 0; x <= 5; x += 0.05) curve.push([x, Math.exp(-R.b * x) * 100]);
        AM.draw.chart(ctx, b2, {
          xMin: 0, xMax: 5, yMin: 0, yMax: 100, xTicks: 5, yTicks: 4,
          xLabel: 'ระยะบนชุดแยก (m)', yLabel: 'เมล็ดที่ยังค้างในฟาง (%)',
          series: [{ pts: curve, color: p.accent, width: 2.5, label: 'e^(−b x), b = ' + R.b.toFixed(2) + ' 1/m' }],
          vlines: [{ x: S.L, label: 'ท้ายชุดแยก', color: p.danger }],
          marks: [{ x: S.L, y: R.walkerLoss * 100, color: p.danger, label: (R.walkerLoss * 100).toFixed(1) + ' %' }],
        });
      }, { animate: false });

      function update() {
        R = solve(S);
        roM._set(R.mdot.toFixed(0) + ' kg/min (' + R.mog.toFixed(1) + ' t/h)');
        roB._set(R.b.toFixed(3) + ' 1/m');
        roW._set((R.walkerLoss * 100).toFixed(1) + ' %');
        roT._set((R.loss * 100).toFixed(2) + ' %');
        roK._set(AM.fmtBaht(R.lossBahtRai) + '/ไร่');
        roR._set(R.reelIndex.toFixed(2));
        var msg, tone;
        if (R.loss > 0.02) {
          tone = 'danger';
          msg = 'สูญเสียจากชุดแยก ' + (R.loss * 100).toFixed(1) + ' % เกินระดับที่ใช้นิยามความสามารถของชุดแยก (1–2 %, หน้า 425) ' +
            '— อัตราป้อน MOG สูงทำให้ b ลดลงตามกำลัง −1.3 และการสูญเสียเพิ่มแบบเอกซ์โพเนนเชียล ลดความเร็วรถหรือหน้ากว้างที่เกี่ยว';
        } else if (R.loss > 0.01) {
          tone = 'warn';
          msg = 'สูญเสีย ' + (R.loss * 100).toFixed(2) + ' % อยู่ในช่วง 1–2 % ที่ใช้กำหนดความสามารถของชุดแยก — ใกล้ขีดจำกัดแล้ว';
        } else {
          tone = 'ok';
          msg = 'สูญเสียต่ำกว่า 1 % — ยังเร่งความเร็วได้อีก แต่ระวังการสูญเสียที่หัวเกี่ยวและตะแกรงทำความสะอาดซึ่งไม่ได้อยู่ในแบบจำลองนี้';
        }
        if (R.reelIndex < 1.25 || R.reelIndex > 1.5) {
          msg += '<br/>Reel index = ' + R.reelIndex.toFixed(2) + ' อยู่นอกช่วงแนะนำ 1.25–1.5 (สมการ 12.1) — ' +
            (R.reelIndex > 1.5 ? 'รีลหมุนเร็วเกิน ตีรวงจนเมล็ดร่วง (shatter loss)' : 'รีลช้าเกิน รวงที่ถูกตัดตกหน้าใบมีด (cutterbar loss)') +
            ' ควรปรับรอบรีลเป็น ' + (1.25 * S.v / 3.6 * 60 / (Math.PI * S.Dreel)).toFixed(0) + '–' + (1.5 * S.v / 3.6 * 60 / (Math.PI * S.Dreel)).toFixed(0) + ' rpm';
          if (tone === 'ok') tone = 'warn';
        }
        note._set(tone, msg);
        c.redraw();
      }
      update();
    },
  });
})(window.AM);
