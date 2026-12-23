/* =============================================================================
 * sims/sprayer.js — การสอบเทียบเครื่องพ่นสารแบบบูม: อัตราไหลหัวฉีด ความดัน ขนาดละออง และการปลิว
 * อ้างอิง Srivastava et al. (2006) บทที่ 10
 *   Q_n = AR · d_n · S / 600                     (สมการ 10.22) Q_n (L/min), AR (L/ha), d_n (m), S (km/h)
 *   p = p_r (Q_n / Q_r)²                         (สมการ 10.23)
 *   D_vm1/D_vm2 = (p2/p1)^(1/3)                   (สมการ 10.19)
 *   D_vm1/D_vm2 = (d1/d2)^(2/3)                   (สมการ 10.20) ; ที่ความดันเท่ากัน Q ∝ d² → D_vm ∝ Q_r^(1/3)
 *   หัวฉีดอ้างอิงจากตัวอย่าง 10.4 (หน้า 321): รู 0.787 mm, 0.473 L/min ที่ 275 kPa, VMD 200 µm ที่ 1000 kPa
 *   ระยะปลิว: ตาราง 10.5 (หน้า 320) — ตก 3.04 m ในลม 4.82 km/h ; ช่วงความดันงานยาฆ่าหญ้า 100–200 kPa (หน้า 297)
 * ตรวจสอบ: AR = 200 L/ha, d_n = 0.5 m, Q_n = 1.24 L/min → p = 1889 kPa (ตัวอย่าง 10.4)
 * ========================================================================== */

(function (AM) {
  'use strict';

  var REF = { Qr: 0.473, pr: 275, vmdAt1000: 200 };
  var VMD_REF = REF.vmdAt1000 * Math.pow(1000 / REF.pr, 1 / 3);   // VMD ของหัวอ้างอิงที่ 275 kPa ≈ 308 µm
  var NOZ = [
    { label: 'หัวอ้างอิง 0.47', Qr: 0.473 },
    { label: '0.8 L/min', Qr: 0.8 },
    { label: '1.2 L/min', Qr: 1.2 },
    { label: '1.6 L/min', Qr: 1.6 },
  ];
  // ตาราง 10.5: เส้นผ่านศูนย์กลาง (µm) → ระยะปลิวเมื่อตก 3.04 m ในลม 4.82 km/h (m)
  var DRIFT = [[5, 4815], [10, 1372], [20, 338], [50, 54.25], [100, 14.63], [150, 7.62], [200, 4.57], [500, 2.13], [1000, 1.52]];
  function drift(d) {
    if (d <= DRIFT[0][0]) return DRIFT[0][1];
    for (var i = 1; i < DRIFT.length; i++) {
      if (d <= DRIFT[i][0]) {
        var a = DRIFT[i - 1], b = DRIFT[i];
        var f = Math.log(d / a[0]) / Math.log(b[0] / a[0]);
        return Math.exp(Math.log(a[1]) + f * (Math.log(b[1]) - Math.log(a[1])));
      }
    }
    return DRIFT[DRIFT.length - 1][1];
  }

  function solve(S) {
    var noz = NOZ[S.noz];
    var Qn = S.AR * S.dn * S.S / 600;                         // สมการ 10.22
    var p = REF.pr * Math.pow(Qn / noz.Qr, 2);                // สมการ 10.23
    var vmdRated = VMD_REF * Math.pow(noz.Qr / REF.Qr, 1 / 3); // สมการ 10.20 (ผ่าน Q ∝ d²)
    var vmd = vmdRated * Math.pow(REF.pr / p, 1 / 3);         // สมการ 10.19
    var Sact = S.S * (1 + S.dev / 100);
    var ARact = 600 * Qn / (S.dn * Sact);                     // ถ้าไม่ปรับความดันตามความเร็วจริง
    return { Qn: Qn, p: p, vmd: vmd, drift: drift(vmd), Sact: Sact, ARact: ARact, Qtot: Qn * S.nozzles };
  }
  AM._sprayer = { solve: solve, drift: drift, VMD_REF: VMD_REF };

  AM.registerSim('sprayer', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { AR: 150, S: 6, dn: 0.5, noz: 1, dev: 0, nozzles: 24 };
      var cv = AM.simCanvas(0.56, 'ภาพบูมพ่นสาร ละอองที่ปลิวตามลม และกราฟความดันที่ต้องใช้เทียบกับความเร็ว');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roQ = AM.readout('อัตราไหลต่อหัว Q<sub>n</sub>');
      var roP = AM.readout('ความดันที่ต้องตั้ง');
      var roV = AM.readout('ขนาดละออง VMD');
      var roD = AM.readout('ระยะปลิวของละออง VMD');
      var roA = AM.readout('อัตราพ่นจริง');
      var roT = AM.readout('อัตราไหลทั้งบูม');
      [roQ, roP, roV, roD, roA, roT].forEach(function (r) { L.readouts.appendChild(r); });

      function sl(cfg) { L.controls.appendChild(AM.slider(cfg)); }
      sl({ label: 'อัตราพ่นเป้าหมาย AR', unit: 'L/ha', min: 50, max: 500, step: 10, value: S.AR,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.AR = v; update(); } });
      sl({ label: 'ความเร็วที่ใช้สอบเทียบ S', unit: 'km/h', min: 2, max: 16, step: 0.5, value: S.S,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.S = v; update(); } });
      sl({ label: 'ระยะห่างหัวฉีด d<sub>n</sub>', unit: 'm', min: 0.25, max: 1, step: 0.05, value: S.dn,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.dn = v; update(); } });
      L.controls.appendChild(AM.segmented({
        label: 'ขนาดหัวฉีด (อัตราไหลพิกัดที่ 275 kPa)', index: 1,
        options: NOZ.map(function (n, i) { return { label: n.label, value: i }; }),
        onChange: function (v) { S.noz = v; update(); },
      }));
      sl({ label: 'ขับจริงเร็ว/ช้ากว่าที่สอบเทียบ', unit: '%', min: -40, max: 60, step: 5, value: S.dev,
        format: function (v) { return (v > 0 ? '+' : '') + v.toFixed(0); }, onInput: function (v) { S.dev = v; update(); } });

      var R;
      var c = AM.attachCanvas(cv, function (ctx, W, H, t) {
        var p = AM.draw.palette();
        // ---- บูมและละออง ----
        var bw = W * 0.52, bx = 20, by = 40;
        ctx.strokeStyle = p.steel; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by); ctx.stroke();
        AM.draw.label(ctx, 'บูม (ลม 4.82 km/h →)', bx, by - 14, { size: 10, color: p.sub, weight: '600' });
        var gy = H * 0.62, n = 5, pitch = bw / n;
        var windShift = Math.min(pitch * 1.6, R.drift * 2.2);   // ภาพเชิงคุณภาพ
        var dropR = Math.max(1, Math.min(4.5, R.vmd / 90));
        for (var i = 0; i < n; i++) {
          var nx = bx + pitch * (i + 0.5);
          ctx.fillStyle = p.steel; ctx.fillRect(nx - 3, by, 6, 8);
          ctx.fillStyle = p.dark ? 'rgba(96,165,250,.18)' : 'rgba(37,99,235,.12)';
          ctx.beginPath(); ctx.moveTo(nx, by + 8); ctx.lineTo(nx - pitch * 0.62 + windShift * 0.3, gy); ctx.lineTo(nx + pitch * 0.62 + windShift, gy); ctx.closePath(); ctx.fill();
          for (var k = 0; k < 14; k++) {
            var ph = ((t * 0.9 + k / 14 + i * 0.13) % 1);
            var spread = ((k * 37) % 13) / 12 - 0.5;
            var dx = spread * pitch * 1.1 * ph + windShift * ph * ph;
            ctx.fillStyle = p.blue;
            ctx.beginPath(); ctx.arc(nx + dx, by + 8 + ph * (gy - by - 8), dropR, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.fillStyle = p.soilFill; ctx.fillRect(bx - 10, gy, bw + 20, 10);
        ctx.fillStyle = p.crop;
        for (var cx = bx; cx < bx + bw; cx += 14) { ctx.fillRect(cx, gy - 8, 2, 8); }
        AM.draw.label(ctx, 'VMD ≈ ' + R.vmd.toFixed(0) + ' µm', bx, gy + 26, { size: 11, weight: '700', color: p.ink });
        AM.draw.label(ctx, 'ละอองขนาดนี้ปลิว ≈ ' + R.drift.toFixed(1) + ' m เมื่อตก 3 m (ตาราง 10.5)', bx, gy + 44, { size: 10, color: p.sub });

        // ---- กราฟ p กับ S ----
        var box = { x: bx + bw + 52, y: 26, w: W - (bx + bw + 52) - 12, h: H - 62 };
        var pts = [], pmax = 0;
        for (var s = 2; s <= 16; s += 0.25) {
          var q = solve({ AR: S.AR, S: s, dn: S.dn, noz: S.noz, dev: 0, nozzles: S.nozzles });
          pts.push([s, q.p]); pmax = Math.max(pmax, q.p);
        }
        AM.draw.chart(ctx, box, {
          xMin: 2, xMax: 16, yMin: 0, yMax: Math.min(1200, Math.max(500, pmax)), xTicks: 7, yTicks: 4,
          xLabel: 'S (km/h)', yLabel: 'p ที่ต้องตั้ง (kPa)',
          series: [{ pts: pts, color: p.accent, width: 2.5, label: 'p ∝ S²' }],
          hlines: [{ y: 100, color: p.ok, label: '100' }, { y: 200, color: p.ok, label: '200 kPa' }, { y: 413, color: p.warn, label: '413' }],
          marks: [{ x: S.S, y: R.p, color: p.accent2, label: R.p.toFixed(0) + ' kPa' }],
        });
      }, { animate: true });

      function update() {
        R = solve(S);
        roQ._set(R.Qn.toFixed(3) + ' L/min');
        roP._set(R.p.toFixed(0) + ' kPa');
        roV._set(R.vmd.toFixed(0) + ' µm');
        roD._set(R.drift.toFixed(1) + ' m');
        roA._set(R.ARact.toFixed(0) + ' L/ha');
        roT._set(R.Qtot.toFixed(1) + ' L/min (24 หัว)');
        var msg = '', tone = 'ok';
        if (R.p > 413) {
          tone = 'danger';
          msg = 'ต้องตั้งความดัน ' + R.p.toFixed(0) + ' kPa — สูงกว่าช่วงใช้งานยาฆ่าหญ้า (100–200 kPa) และสูงกว่า 275–413 kPa ที่ใช้เมื่อต้องการละอองละเอียด (หน้า 297) ' +
            'ละอองเล็กลงเหลือ ' + R.vmd.toFixed(0) + ' µm ปลิวมาก <strong>ให้เปลี่ยนเป็นหัวฉีดขนาดใหญ่ขึ้นแทนการเพิ่มความดัน</strong> — ' +
            'อัตราไหลแปรตาม √p เพิ่มความดัน 4 เท่าได้อัตราไหลเพียง 2 เท่า';
        } else if (R.p < 69) {
          tone = 'warn';
          msg = 'ความดันต่ำเพียง ' + R.p.toFixed(0) + ' kPa แม้หัวฉีดแรงดันต่ำ (LP flat-fan) ยังต้องการ 69–172 kPa เพื่อให้รูปการพ่นสมบูรณ์ (หน้า 297) ' +
            'ใช้หัวฉีดเล็กลงหรือขับเร็วขึ้น';
        } else if (R.p > 200) {
          tone = 'warn';
          msg = 'ความดัน ' + R.p.toFixed(0) + ' kPa เหมาะกับงานที่ต้องการละอองละเอียด (ยาฆ่าแมลง/สารสัมผัส) แต่สูงกว่าช่วงยาฆ่าหญ้าที่ต้องการลดการปลิว';
        } else {
          msg = 'ความดัน ' + R.p.toFixed(0) + ' kPa อยู่ในช่วง 100–200 kPa ที่ให้ละอองขนาดกลาง–หยาบ ปลิวน้อย (หน้า 297)';
        }
        if (Math.abs(S.dev) >= 5) {
          var err = (R.ARact / S.AR - 1) * 100;
          tone = Math.abs(err) > 10 ? 'danger' : tone;
          msg += '<br/><strong>ความเร็วจริง ' + R.Sact.toFixed(1) + ' km/h ต่างจากที่สอบเทียบ:</strong> อัตราพ่นกลายเป็น ' + R.ARact.toFixed(0) +
            ' L/ha (' + (err > 0 ? '+' : '') + err.toFixed(0) + ' %) — AR ∝ 1/S ถ้าจะชดเชยด้วยความดัน ต้องเปลี่ยนความดันเป็น ×' +
            Math.pow(1 + S.dev / 100, 2).toFixed(2) + ' (ยกกำลังสอง)';
        }
        note._set(tone, msg);
      }
      update();
    },
  });
})(window.AM);
