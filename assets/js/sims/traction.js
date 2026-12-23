/* =============================================================================
 * sims/traction.js — แบบจำลองการฉุดลากของล้อยาง (Brixius) : แรงฉุดสุทธิและประสิทธิภาพการฉุดลากเทียบกับการลื่นไถล
 * อ้างอิง Srivastava et al. (2006) หัวข้อ 7.2.2 หน้า 149–153
 *   d = 25.4 (d_nr + 2 r_A b_nr) , r_L = 25.4 (d_nr/2 + 0.81 r_A b_nr)       (สมการ 7.5, 7.6) r_A = 0.85 (R-1/R-2)
 *   δ = d/2 − r_L , h = (d − 25.4 d_nr)/2                                    (สมการ 7.7, 7.8)
 *   B_n = (CI b d /(1000 R)) · (1 + 5δ/h)/(1 + 3b/d)                         (สมการ 7.4)
 *   C_g = 0.88 (1 − e^{−0.1 B_n})(1 − e^{−k1 S}) + k2                         (สมการ 7.3)
 *   ρ = k3/B_n + k2 + 0.5 S/√B_n                                             (สมการ 7.9)
 *   C_n = C_g − ρ  ,  η_t = (C_n/C_g)(1 − S)                                  (สมการ 7.10, 7.13)
 *   bias-ply: k1 = 7.5, k2 = 0.04, k3 = 1.0 ; radial: k1 = 8.5–10.5 (ใช้ 9.5), k2 = 0.03–0.035 (ใช้ 0.0325), k3 = 0.9
 *   ดัชนีกรวยประสิทธิผล 0.33 (ดินนุ่ม) – 1.75 N/mm² (ดินแน่น) (หน้า 153)
 * ตรวจสอบ: 18.4-30 bias, CI 1.0, R 20 kN, S 15 % → B_n ≈ 37.3, C_n ≈ 0.54, η_t ≈ 0.74
 * ========================================================================== */

(function (AM) {
  'use strict';

  var TIRES = [
    { label: '9.5-24 (แทรกเตอร์เล็ก)', b: 9.5, rim: 24 },
    { label: '13.6-28', b: 13.6, rim: 28 },
    { label: '16.9-30', b: 16.9, rim: 30 },
    { label: '18.4-30', b: 18.4, rim: 30 },
    { label: '18.4-38', b: 18.4, rim: 38 },
  ];

  function geom(t) {
    var rA = 0.85;
    var d = 25.4 * (t.rim + 2 * rA * t.b);
    var rL = 25.4 * (t.rim / 2 + 0.81 * rA * t.b);
    return { b: 25.4 * t.b, d: d, rL: rL, delta: d / 2 - rL, h: (d - 25.4 * t.rim) / 2 };
  }

  function model(S) {
    var g = geom(TIRES[S.tire]);
    var k = S.radial ? { k1: 9.5, k2: 0.0325, k3: 0.9 } : { k1: 7.5, k2: 0.04, k3: 1.0 };
    var Bn = (S.CI * g.b * g.d / (1000 * S.R)) * (1 + 5 * g.delta / g.h) / (1 + 3 * g.b / g.d);
    function at(s) {
      var Cg = 0.88 * (1 - Math.exp(-0.1 * Bn)) * (1 - Math.exp(-k.k1 * s)) + k.k2;
      var rho = k.k3 / Bn + k.k2 + 0.5 * s / Math.sqrt(Bn);
      var Cn = Cg - rho;
      return { Cg: Cg, rho: rho, Cn: Cn, eta: Cn > 0 ? (Cn / Cg) * (1 - s) : 0 };
    }
    // หาการลื่นไถลที่ให้ประสิทธิภาพสูงสุด
    var best = { s: 0, eta: 0 };
    for (var s = 0.005; s <= 0.5; s += 0.0025) { var q = at(s); if (q.eta > best.eta) best = { s: s, eta: q.eta }; }
    return { g: g, Bn: Bn, at: at, best: best, now: at(S.slip / 100) };
  }
  AM._traction = model;

  AM.registerSim('traction', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { tire: 3, R: 20, CI: 1.0, slip: 15, radial: false };
      var cv = AM.simCanvas(0.6, 'กราฟอัตราส่วนแรงฉุดและประสิทธิภาพการฉุดลากเทียบกับการลื่นไถลของล้อ');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roBn = AM.readout('เลขล้อ B<sub>n</sub>');
      var roCn = AM.readout('C<sub>n</sub> (แรงฉุดสุทธิ/น้ำหนัก)');
      var roPull = AM.readout('แรงฉุดสุทธิต่อล้อ');
      var roEta = AM.readout('η<sub>t</sub> ประสิทธิภาพฉุดลาก');
      var roBest = AM.readout('ลื่นไถลที่ η<sub>t</sub> สูงสุด');
      var roRho = AM.readout('ρ แรงต้านการหมุน');
      [roBn, roCn, roPull, roEta, roBest, roRho].forEach(function (r) { L.readouts.appendChild(r); });

      var tireSel = AM.el('select', {
        class: 'mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900',
        'aria-label': 'ขนาดยาง',
        onchange: function () { S.tire = parseInt(tireSel.value, 10); update(); },
      });
      TIRES.forEach(function (t, i) { var o = AM.el('option', { value: i, text: t.label }); if (i === S.tire) o.selected = true; tireSel.appendChild(o); });
      L.controls.appendChild(AM.el('label', { class: 'block' }, [
        AM.el('span', { class: 'text-xs font-medium text-slate-600 dark:text-slate-300', text: 'ขนาดยางล้อขับ (นิ้ว, R-1/R-2)' }), tireSel,
      ]));
      L.controls.appendChild(AM.segmented({
        label: 'โครงสร้างยาง',
        options: [{ label: 'Bias-ply', value: false }, { label: 'Radial', value: true }],
        onChange: function (v) { S.radial = v; update(); },
      }));
      var sCI = AM.slider({ label: 'ดัชนีกรวยของดิน CI', unit: 'MPa', min: 0.2, max: 1.8, step: 0.05, value: S.CI,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.CI = v; update(); } });
      L.controls.appendChild(AM.segmented({
        label: 'สภาพดิน',
        options: [{ label: 'นาเหลว 0.3', value: 0.3 }, { label: 'ดินไถแล้ว 0.8', value: 0.8 }, { label: 'ดินแน่น 1.75', value: 1.75 }],
        index: 1,
        onChange: function (v) { S.CI = v; sCI._input.value = v; sCI._show(v); update(); },
      }));
      L.controls.appendChild(sCI);
      L.controls.appendChild(AM.slider({ label: 'น้ำหนักพลวัตบนล้อ R', unit: 'kN', min: 3, max: 40, step: 0.5, value: S.R,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.R = v; update(); } }));
      L.controls.appendChild(AM.slider({ label: 'การลื่นไถล S', unit: '%', min: 1, max: 45, step: 0.5, value: S.slip,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.slip = v; update(); } }));

      var R;
      var c = AM.attachCanvas(cv, function (ctx, W, H) {
        var p = AM.draw.palette();
        var box = { x: 46, y: 28, w: W - 66, h: H - 64 };
        var cg = [], cn = [], et = [];
        for (var s = 0; s <= 0.45; s += 0.005) {
          var q = R.at(s);
          cg.push([s * 100, q.Cg]); cn.push([s * 100, q.Cn]); et.push([s * 100, q.eta]);
        }
        AM.draw.chart(ctx, box, {
          xMin: 0, xMax: 45, yMin: 0, yMax: 1, xTicks: 9, yTicks: 5,
          xLabel: 'การลื่นไถล S (%)', yLabel: 'อัตราส่วน (ไร้มิติ)',
          bands: [{ x1: R.best.s * 100 - 3, x2: R.best.s * 100 + 3, color: p.dark ? 'rgba(16,185,129,.12)' : 'rgba(16,185,129,.12)' }],
          series: [
            { pts: et, color: p.ok, width: 2.5, label: 'η_t ประสิทธิภาพการฉุดลาก' },
            { pts: cn, color: p.accent, width: 2.5, label: 'C_n แรงฉุดสุทธิ / น้ำหนัก' },
            { pts: cg, color: p.sub, width: 1.5, dash: [5, 4], label: 'C_g แรงฉุดรวม / น้ำหนัก' },
          ],
          vlines: [{ x: R.best.s * 100, label: 'η_t สูงสุด', color: p.ok }],
          marks: [{ x: S.slip, y: R.now.eta, color: p.ok }, { x: S.slip, y: Math.max(0, R.now.Cn), color: p.accent2, label: 'S = ' + S.slip + ' %' }],
        });
      }, { animate: false });

      function update() {
        R = model(S);
        var q = R.now;
        roBn._set(R.Bn.toFixed(1));
        roCn._set(q.Cn.toFixed(3));
        roPull._set((Math.max(0, q.Cn) * S.R).toFixed(2) + ' kN');
        roEta._set((q.eta * 100).toFixed(1) + ' %');
        roBest._set((R.best.s * 100).toFixed(1) + ' % (η ' + (R.best.eta * 100).toFixed(0) + ' %)');
        roRho._set(q.rho.toFixed(3));
        var msg, tone, sb = R.best.s * 100;
        if (S.slip > sb + 8) {
          tone = 'danger';
          msg = 'ลื่นไถลเกินจุดเหมาะสมมาก แรงฉุดเพิ่มขึ้นน้อยมาก (C<sub>g</sub> อิ่มตัว) แต่ความเร็วจริงหายไป ' + S.slip.toFixed(0) +
            ' % — η<sub>t</sub> เหลือ ' + (q.eta * 100).toFixed(0) + ' % ดินถูกขัดผิวและอัดแน่น ควรเพิ่มน้ำหนักถ่วงหรือลดขนาดเครื่องมือ';
        } else if (S.slip < sb - 6) {
          tone = 'warn';
          msg = 'ลื่นไถลน้อยกว่าจุดเหมาะสม — ล้อยังดึงได้อีกมาก แทรกเตอร์อาจถ่วงน้ำหนักมากเกินไป (สิ้นเปลืองแรงต้านการหมุนและอัดดินโดยไม่จำเป็น) ' +
            'หรือใช้เครื่องมือเล็กไปสำหรับแทรกเตอร์คันนี้';
        } else {
          tone = 'ok';
          msg = 'อยู่ใกล้ช่วงประสิทธิภาพสูงสุด (≈ ' + sb.toFixed(0) + ' %) — การลื่นไถลเล็กน้อยจำเป็นเพื่อให้ดินถูกอัดจนรับแรงเฉือนได้ (หน้า 144)';
        }
        if (R.Bn < 15) msg += '<br/>B<sub>n</sub> = ' + R.Bn.toFixed(1) + ' ต่ำ (ดินอ่อนเทียบกับน้ำหนักล้อ) แรงต้านการหมุน ρ สูงถึง ' + q.rho.toFixed(2) +
          ' — นี่คือเหตุผลที่นาเหลวต้องใช้ยาง R-2 ดอกลึกหรือล้อเหล็ก/ล้อกระทะ';
        note._set(tone, msg);
        c.redraw();
      }
      update();
    },
  });
})(window.AM);
