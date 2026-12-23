/* =============================================================================
 * sims/auger.js — เกลียวลำเลียง (screw conveyor / auger): ความสามารถ ประสิทธิภาพเชิงปริมาตร และกำลัง
 * อ้างอิง Srivastava et al. (2006) หัวข้อ 14.1 หน้า 491–499
 *   Q_t = (π/4)(d_sf² − d_ss²) l_p n                                         (สมการ 14.1)
 *   η_v = 4.332e-4 (2πn√(l_p/g))^−0.44 (l_i/l_p)^0.31 f1(θ)^1.35 μ1^−4.59 μ2^−3.72   (สมการ 14.6)
 *   (P/L)/(Q_a ρ_b g) = 3.54 (2πn√(l_p/g))^0.14 (d_sf/l_p)^−10.12 (l_i/l_p)^0.11 f2(θ) μ2^2.05   (สมการ 14.7)
 *   f1(θ) = 1 + cos²θ ,  f2(θ) = 6.94 (1.3 − cos²θ)                           (สมการ 14.8)
 *   แบบจำลองนี้กำหนดเกลียวพิตช์มาตรฐาน (l_p = d_sf) ท่อเพลา d_ss = d_sf/6 และช่วงรับวัสดุ l_i = 2 l_p ตามตัวอย่าง 14.1
 *   ความหนาแน่นรวมจากตาราง 14.2 ; μ1 = 0.414 (เมล็ด–โลหะ), μ2 = 0.466 (ภายในเมล็ด) ตามตัวอย่าง 14.1
 * ตรวจสอบ: ตัวอย่าง 14.1 (6 นิ้ว, 600 rpm, แนวนอน, ข้าวสาลี) → η_v = 0.53, Q_a = 0.014 m³/s (40.5 t/h)
 *   หมายเหตุ: ในตัวอย่าง หนังสือแทน f2 = 3.23 ซึ่งไม่ตรงกับสมการ 14.8 (f2(0°) = 2.082) จึงได้ P/L = 368 W/m
 *            แบบจำลองนี้ใช้สมการ 14.8 ตามที่พิมพ์ ได้ P/L ≈ 245 W/m (η_v ไม่ปัดเศษ = 0.543)
 * ========================================================================== */

(function (AM) {
  'use strict';

  var G = 9.81, MU1 = 0.414, MU2 = 0.466;
  var GRAIN = [
    { label: 'ข้าวสาลี', rho: 769 },
    { label: 'ข้าวโพด', rho: 718 },
    { label: 'ถั่วเหลือง', rho: 769 },
    { label: 'ข้าวบาร์เลย์', rho: 615 },
  ];

  function solve(S) {
    var dsf = S.d / 1000, dss = dsf / 6, lp = dsf, li = 2 * lp;
    var n = S.n / 60;                                   // rev/s
    var th = S.angle * Math.PI / 180, c2 = Math.cos(th) * Math.cos(th);
    var f1 = 1 + c2, f2 = 6.94 * (1.3 - c2);
    var Nn = 2 * Math.PI * n * Math.sqrt(lp / G);
    var etaRaw = 4.332e-4 * Math.pow(Nn, -0.44) * Math.pow(li / lp, 0.31) * Math.pow(f1, 1.35) * Math.pow(MU1, -4.59) * Math.pow(MU2, -3.72);
    var eta = Math.min(1, etaRaw);
    var Qt = Math.PI / 4 * (dsf * dsf - dss * dss) * lp * n;   // m³/s
    var Qa = eta * Qt;
    var rho = GRAIN[S.grain].rho;
    var spec = 3.54 * Math.pow(Nn, 0.14) * Math.pow(dsf / lp, -10.12) * Math.pow(li / lp, 0.11) * f2 * Math.pow(MU2, 2.05);
    var PperL = spec * Qa * rho * G;                    // W/m
    return { Qt: Qt, Qa: Qa, eta: eta, capped: etaRaw > 1, tph: Qa * rho * 3.6, PperL: PperL, P: PperL * S.L / 1000, spec: spec, Nn: Nn,
      kWhPerT: Qa > 0 ? (PperL * S.L / 1000) / (Qa * rho * 3.6) : 0 };
  }
  AM._auger = solve;

  AM.registerSim('auger', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { d: 152.4, n: 600, angle: 0, L: 10, grain: 0 };
      var cv = AM.simCanvas(0.6, 'ภาพเกลียวลำเลียงเอียง และกราฟความสามารถเทียบกับรอบที่มุมเอียงต่าง ๆ');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roE = AM.readout('ประสิทธิภาพเชิงปริมาตร η<sub>v</sub>');
      var roQ = AM.readout('ความสามารถจริง');
      var roPL = AM.readout('กำลังต่อความยาว P/L');
      var roP = AM.readout('กำลังรวม');
      [roE, roQ, roPL, roP].forEach(function (r) { L.readouts.appendChild(r); });

      L.controls.appendChild(AM.segmented({
        label: 'วัสดุ (ตาราง 14.2)', options: GRAIN.map(function (g, i) { return { label: g.label, value: i }; }),
        onChange: function (v) { S.grain = v; update(); },
      }));
      function sl(cfg) { L.controls.appendChild(AM.slider(cfg)); }
      sl({ label: 'มุมเอียงของเกลียว θ', unit: '°', min: 0, max: 90, step: 1, value: S.angle,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.angle = v; update(); } });
      sl({ label: 'รอบเกลียว n', unit: 'rpm', min: 100, max: 1200, step: 10, value: S.n,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.n = v; update(); } });
      sl({ label: 'เส้นผ่านศูนย์กลางเกลียว d<sub>sf</sub> (= พิตช์)', unit: 'mm', min: 100, max: 300, step: 0.2, value: S.d,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.d = v; update(); } });
      sl({ label: 'ความยาวเกลียว L', unit: 'm', min: 2, max: 20, step: 0.5, value: S.L,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.L = v; update(); } });

      var R, phase = 0, lastT = null;
      var c = AM.attachCanvas(cv, function (ctx, W, H, t) {
        var p = AM.draw.palette();
        var dt = lastT === null ? 0 : Math.min(0.05, t - lastT); lastT = t;
        phase += dt * S.n / 600 * 3;
        // ---- เกลียวเอียง ----
        var x0 = 24, y0 = H - 30, len = Math.min(W * 0.42, H * 0.95), th = S.angle * Math.PI / 180;
        var x1 = x0 + Math.cos(th) * len, y1 = y0 - Math.sin(th) * len;
        var tube = 13;
        var nx = -Math.sin(th), ny = -Math.cos(th);
        ctx.fillStyle = p.solidFill; ctx.strokeStyle = p.steel; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x0 + nx * tube, y0 + ny * tube); ctx.lineTo(x1 + nx * tube, y1 + ny * tube);
        ctx.lineTo(x1 - nx * tube, y1 - ny * tube); ctx.lineTo(x0 - nx * tube, y0 - ny * tube); ctx.closePath(); ctx.fill(); ctx.stroke();
        var turns = 14;
        for (var i = 0; i < turns; i++) {
          var f = ((i + (phase % 1)) / turns);
          var cx = x0 + (x1 - x0) * f, cy = y0 + (y1 - y0) * f;
          ctx.strokeStyle = p.accent; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(cx + nx * tube * 0.9, cy + ny * tube * 0.9); ctx.lineTo(cx - nx * tube * 0.9 + Math.cos(th) * 8, cy - ny * tube * 0.9 - Math.sin(th) * 8); ctx.stroke();
          // เมล็ดในเกลียว — ความหนาแน่นแสดง η_v
          if (((i * 13) % 10) / 10 < R.eta) {
            ctx.fillStyle = p.accent2; ctx.beginPath(); ctx.arc(cx - nx * tube * 0.4, cy - ny * tube * 0.4, 3, 0, Math.PI * 2); ctx.fill();
          }
        }
        AM.draw.label(ctx, 'θ = ' + S.angle + '°', x0 + 30, y0 - 8, { size: 11, weight: '600', color: p.ink });
        AM.draw.label(ctx, 'η_v = ' + (R.eta * 100).toFixed(0) + ' %', x0, 16, { size: 12, weight: '700', color: p.accent });

        // ---- กราฟ Q กับ n ----
        var box = { x: W * 0.5 + 30, y: 26, w: W * 0.5 - 44, h: H - 62 };
        var angles = [0, 30, 60, 90], cols = [p.accent, p.blue, p.purple, p.danger], series = [], ymax = 0;
        angles.forEach(function (a, k) {
          var pts = [];
          for (var n = 100; n <= 1200; n += 20) {
            var q = solve({ d: S.d, n: n, angle: a, L: S.L, grain: S.grain });
            pts.push([n, q.tph]); ymax = Math.max(ymax, q.tph);
          }
          series.push({ pts: pts, color: cols[k], width: a === S.angle ? 3 : 1.6, label: a + '°' });
        });
        AM.draw.chart(ctx, box, {
          xMin: 100, xMax: 1200, yMin: 0, yMax: ymax * 1.08, xTicks: 5, yTicks: 4,
          xLabel: 'n (rpm)', yLabel: 'ความสามารถ (t/h)', series: series,
          marks: [{ x: S.n, y: R.tph, color: p.accent2, label: R.tph.toFixed(1) + ' t/h' }],
        });
      }, { animate: true });

      function update() {
        R = solve(S);
        roE._set((R.eta * 100).toFixed(1) + ' %' + (R.capped ? ' (จำกัด 100 %)' : ''));
        roQ._set(R.tph.toFixed(1) + ' t/h');
        roPL._set(R.PperL.toFixed(0) + ' W/m');
        roP._set(R.P.toFixed(2) + ' kW');
        var h = solve({ d: S.d, n: S.n, angle: 0, L: S.L, grain: S.grain });
        var msg, tone;
        if (S.angle >= 20 && S.angle < 90) {
          tone = 'warn';
          msg = 'เอียง ' + S.angle + '° ความสามารถเหลือ ' + (R.tph / h.tph * 100).toFixed(0) + ' % ของแนวนอน — เกลียวพิตช์มาตรฐานใช้ได้ถึง 20° เท่านั้น ' +
            'มุมที่มากกว่านี้ควรใช้เกลียวพิตช์ครึ่งหนึ่ง (หน้า 492)';
        } else if (S.angle >= 90) {
          tone = 'warn';
          msg = 'แนวดิ่ง: ความสามารถเหลือ ' + (R.tph / h.tph * 100).toFixed(0) + ' % ของแนวนอน (ข้อมูลทดลองหนังสือ ≈ 30 % หน้า 495) — งานยกแนวดิ่งในโรงสีจึงนิยมใช้กระพ้อลำเลียง (bucket elevator)';
        } else {
          tone = 'ok';
          msg = 'ประสิทธิภาพเชิงปริมาตรลดลงเมื่อรอบสูงขึ้น (η<sub>v</sub> ∝ n<sup>−0.44</sup>) ความสามารถจึงโตช้ากว่ารอบ: ' +
            'เพิ่มรอบ 2 เท่า ได้ความสามารถเพิ่มเพียง ' + Math.pow(2, 0.56).toFixed(2) + ' เท่า';
        }
        msg += '<br/>พลังงานจำเพาะ ' + (R.kWhPerT * 1000).toFixed(1) + ' Wh/t — ความยาวเกลียวไม่มีผลต่อความสามารถ แต่กำลังแปรตรงกับความยาว';
        note._set(tone, msg);
      }
      update();
    },
  });
})(window.AM);
