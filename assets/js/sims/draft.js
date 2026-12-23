/* =============================================================================
 * sims/draft.js — แรงฉุดลากของเครื่องมือเตรียมดิน (ASABE D497) และขนาดแทรกเตอร์ที่ต้องใช้
 * อ้างอิง Srivastava et al. (2006) หัวข้อ 15.2 หน้า 529–532 (+ ใบแก้คำผิด: D_I มีหน่วยเป็น N)
 *   D_I = F_i [A + B v + C v²] w d          (สมการ 15.6)  D_I (N), v (km/h), d (cm), w (m หรือจำนวนตัว/แถว ตามตาราง 15.2)
 *   P_db = D_I v / 3.6                       (สมการ 15.7)  P_db (kW) เมื่อ D_I เป็น kN
 *   P_PTO = P_db / (อัตราส่วนคานลาก/PTO จากรูป 15.1)
 * ตรวจสอบ: ตัวอย่าง 15.2 พรวนจานแบบ tandem งานไถดะ ดินปานกลาง w=6 m v=10 km/h d=20 cm
 *          → D = 49.5 kN, P_db = 138 kW, P_PTO (MFWD ดินแน่น 0.77) = 179 kW
 * ========================================================================== */

(function (AM) {
  'use strict';

  // พารามิเตอร์จากตาราง 15.2 (หน้า 530–531)
  var IMPL = [
    { name: 'ไถหัวหมู (moldboard plow)', unit: 'm', A: 652, B: 0, C: 5.1, F: [1, 0.70, 0.45], range: 40, w: 1.05, d: 20, v: 6 },
    { name: 'ไถสิ่ว ผาลกว้าง 7.5 cm (chisel plow)', unit: 'ตัว', A: 107, B: 6.3, C: 0, F: [1, 0.85, 0.65], range: 50, w: 7, d: 20, v: 7 },
    { name: 'พรวนจาน tandem งานไถดะ', unit: 'm', A: 309, B: 16.0, C: 0, F: [1, 0.88, 0.78], range: 50, w: 2.5, d: 15, v: 7 },
    { name: 'พรวนจาน tandem งานไถแปร', unit: 'm', A: 216, B: 11.2, C: 0, F: [1, 0.88, 0.78], range: 30, w: 2.5, d: 10, v: 8 },
    { name: 'คราดสปริง/ไถพรวน (field cultivator)', unit: 'ตัว', A: 46, B: 2.8, C: 0, F: [1, 0.85, 0.65], range: 30, w: 15, d: 10, v: 9 },
    { name: 'ไถระเบิดดินดาน (subsoiler, narrow point)', unit: 'ตัว', A: 226, B: 0, C: 1.8, F: [1, 0.70, 0.45], range: 50, w: 2, d: 40, v: 5 },
  ];
  var SOIL = ['ดินละเอียด (ดินเหนียว)', 'ดินปานกลาง (ร่วน)', 'ดินหยาบ (ทราย)'];
  // อัตราส่วนกำลังคานลาก/PTO จากรูป 15.1
  var RATIO = { '2WD': [0.72, 0.67, 0.55], 'MFWD': [0.77, 0.73, 0.65], '4WD': [0.78, 0.75, 0.70] };
  var SURF = ['ดินแน่น', 'ดินไถแล้ว', 'ดินนุ่ม'];

  function solve(S) {
    var im = IMPL[S.impl];
    var Fi = im.F[S.soil];
    var D = Fi * (im.A + im.B * S.v + im.C * S.v * S.v) * S.w * S.d;     // N
    var Pdb = (D / 1000) * S.v / 3.6;                                     // kW
    var r = RATIO[S.tractor][S.surf];
    var Ppto = Pdb / r;
    return { im: im, Fi: Fi, D: D, Pdb: Pdb, ratio: r, Ppto: Ppto, load: Ppto / S.Ptr, lo: D * (1 - im.range / 100), hi: D * (1 + im.range / 100) };
  }
  AM._draft = { solve: solve, IMPL: IMPL };

  AM.registerSim('draft', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { impl: 0, soil: 0, v: 6, w: 1.05, d: 20, tractor: 'MFWD', surf: 0, Ptr: 45 };
      var cv = AM.simCanvas(0.6, 'กราฟแรงฉุดลากและกำลังที่ต้องการเทียบกับความเร็ว พร้อมแถบความไม่แน่นอนของข้อมูล');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roD = AM.readout('แรงฉุดลาก D<sub>I</sub>');
      var roR = AM.readout('ช่วงที่เป็นไปได้ (±)');
      var roPdb = AM.readout('กำลังที่คานลาก');
      var roPto = AM.readout('กำลัง PTO ที่ต้องมี');
      var roLoad = AM.readout('ภาระของแทรกเตอร์');
      var roSpec = AM.readout('แรงฉุดต่อหน่วยความกว้าง');
      [roD, roR, roPdb, roPto, roLoad, roSpec].forEach(function (r) { L.readouts.appendChild(r); });

      var sel = AM.el('select', {
        class: 'mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900',
        'aria-label': 'เครื่องมือเตรียมดิน',
        onchange: function () {
          S.impl = parseInt(sel.value, 10);
          var im = IMPL[S.impl];
          S.w = im.w; S.d = im.d; S.v = im.v;
          sW._input.value = S.w; sW._show(S.w); sD._input.value = S.d; sD._show(S.d); sV._input.value = S.v; sV._show(S.v);
          sW.querySelector('span span').innerHTML = 'ความกว้าง/จำนวน w (' + im.unit + ')';
          update();
        },
      });
      IMPL.forEach(function (im, i) { sel.appendChild(AM.el('option', { value: i, text: im.name })); });
      L.controls.appendChild(AM.el('label', { class: 'block' }, [
        AM.el('span', { class: 'text-xs font-medium text-slate-600 dark:text-slate-300', text: 'เครื่องมือ (ตาราง 15.2)' }), sel,
      ]));
      L.controls.appendChild(AM.segmented({
        label: 'เนื้อดิน', options: SOIL.map(function (s, i) { return { label: s.split(' ')[0], value: i }; }),
        onChange: function (v) { S.soil = v; update(); },
      }));
      var sV = AM.slider({ label: 'ความเร็ว v', unit: 'km/h', min: 2, max: 14, step: 0.5, value: S.v,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.v = v; update(); } });
      var sW = AM.slider({ label: 'ความกว้าง/จำนวน w (m)', unit: '', min: 0.5, max: 20, step: 0.05, value: S.w,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.w = v; update(); } });
      var sD = AM.slider({ label: 'ความลึกไถ d', unit: 'cm', min: 5, max: 50, step: 1, value: S.d,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.d = v; update(); } });
      [sV, sW, sD].forEach(function (s) { L.controls.appendChild(s); });
      L.controls.appendChild(AM.segmented({
        label: 'ชนิดแทรกเตอร์', index: 1,
        options: [{ label: '2WD', value: '2WD' }, { label: 'MFWD', value: 'MFWD' }, { label: '4WD', value: '4WD' }],
        onChange: function (v) { S.tractor = v; update(); },
      }));
      L.controls.appendChild(AM.segmented({
        label: 'สภาพพื้นใต้ล้อ', options: SURF.map(function (s, i) { return { label: s, value: i }; }),
        onChange: function (v) { S.surf = v; update(); },
      }));
      L.controls.appendChild(AM.slider({ label: 'กำลัง PTO ของแทรกเตอร์ที่มี', unit: 'kW', min: 10, max: 200, step: 1, value: S.Ptr,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.Ptr = v; update(); } }));

      var R;
      var c = AM.attachCanvas(cv, function (ctx, W, H) {
        var p = AM.draw.palette();
        var gap = 54, bw = (W - 60 - gap) / 2;
        var b1 = { x: 48, y: 28, w: bw, h: H - 66 }, b2 = { x: 48 + bw + gap, y: 28, w: bw, h: H - 66 };
        var dr = [], lo = [], hi = [], pw = [];
        var Dmax = 0, Pmax = 0;
        for (var v = 2; v <= 14; v += 0.25) {
          var q = solve({ impl: S.impl, soil: S.soil, v: v, w: S.w, d: S.d, tractor: S.tractor, surf: S.surf, Ptr: S.Ptr });
          dr.push([v, q.D / 1000]); lo.push([v, q.lo / 1000]); hi.push([v, q.hi / 1000]); pw.push([v, q.Ppto]);
          Dmax = Math.max(Dmax, q.hi / 1000); Pmax = Math.max(Pmax, q.Ppto);
        }
        AM.draw.chart(ctx, b1, {
          xMin: 2, xMax: 14, yMin: 0, yMax: Dmax * 1.05 || 1, xTicks: 6, yTicks: 4,
          xLabel: 'v (km/h)', yLabel: 'แรงฉุดลาก (kN)',
          series: [
            { pts: hi, color: p.sub, width: 1, dash: [3, 4], label: 'ช่วง ±' + R.im.range + ' %' },
            { pts: dr, color: p.accent, width: 2.5, label: 'ค่าเฉลี่ย D497' },
            { pts: lo, color: p.sub, width: 1, dash: [3, 4] },
          ],
          marks: [{ x: S.v, y: R.D / 1000, color: p.accent2, label: (R.D / 1000).toFixed(1) + ' kN' }],
        });
        AM.draw.chart(ctx, b2, {
          xMin: 2, xMax: 14, yMin: 0, yMax: Math.max(Pmax, S.Ptr) * 1.1, xTicks: 6, yTicks: 4,
          xLabel: 'v (km/h)', yLabel: 'กำลัง PTO ที่ต้องการ (kW)',
          series: [{ pts: pw, color: p.accent2, width: 2.5, label: 'P_PTO = P_db / ' + R.ratio.toFixed(2) }],
          hlines: [{ y: S.Ptr, label: 'แทรกเตอร์ ' + S.Ptr + ' kW', color: p.danger }, { y: 0.85 * S.Ptr, label: '85 %', color: p.warn }],
          marks: [{ x: S.v, y: R.Ppto, color: R.load > 1 ? p.danger : R.load > 0.85 ? p.warn : p.ok, label: R.Ppto.toFixed(1) + ' kW' }],
        });
      }, { animate: false });

      function update() {
        R = solve(S);
        roD._set((R.D / 1000).toFixed(2) + ' kN');
        roR._set((R.lo / 1000).toFixed(1) + '–' + (R.hi / 1000).toFixed(1) + ' kN');
        roPdb._set(R.Pdb.toFixed(1) + ' kW');
        roPto._set(R.Ppto.toFixed(1) + ' kW');
        roLoad._set((R.load * 100).toFixed(0) + ' %');
        roSpec._set((R.D / 1000 / S.w).toFixed(2) + ' kN/' + R.im.unit);
        var msg, tone;
        if (R.load > 1) {
          tone = 'danger';
          msg = '<strong>แทรกเตอร์เล็กเกินไป:</strong> ต้องการ ' + R.Ppto.toFixed(0) + ' kW ที่ PTO แต่มีเพียง ' + S.Ptr +
            ' kW ลดความเร็ว ความลึก หรือความกว้างลง — ' + (R.im.C > 0 ? 'เครื่องมือนี้มีพจน์ C v² แรงฉุดจึงลดลงมากเมื่อลดความเร็ว' : 'เครื่องมือนี้แรงฉุดแปรเกือบเชิงเส้นกับความเร็ว');
        } else if (R.load > 0.85) {
          tone = 'warn';
          msg = 'ใช้กำลัง ' + (R.load * 100).toFixed(0) + ' % ของแทรกเตอร์ — สูงกว่าระดับที่หนังสือระบุว่าเป็นค่าทั่วไปของงานไถดะ (≈ 0.85, หน้า 539) ' +
            'และข้อมูล D497 อาจคลาดได้ถึง ±' + R.im.range + ' % ดินแข็งเป็นหย่อมจะทำให้เครื่องดับ';
        } else {
          tone = 'ok';
          msg = 'แทรกเตอร์มีกำลังเพียงพอ (ภาระ ' + (R.load * 100).toFixed(0) + ' %) — กำลังที่คานลากเพียง ' + (R.ratio * 100).toFixed(0) +
            ' % ของกำลัง PTO ถูกส่งเป็นแรงดึงได้ เพราะ' + SURF[S.surf] + 'ใต้ล้อ';
        }
        if (R.im.C > 0) msg += '<br/>พจน์ C v² ทำให้แรงฉุดโตตามกำลังสองของความเร็ว และกำลังโตเร็วกว่านั้นอีก (∝ v·D)';
        note._set(tone, msg);
        c.redraw();
      }
      update();
    },
  });
})(window.AM);
