/* =============================================================================
 * sims/rotary.js — จลนศาสตร์ของใบมีดจอบหมุน (rotary tiller): เส้นทางใบมีด ความยาวชิ้นดิน (bite) และ u/v
 * อ้างอิง: สไลด์ KMITL "Land Preparation (Calculating part)" สไลด์ 41–45 (รูป 8.11 ในเอกสารประกอบการสอน)
 *   x = v t + R cos ωt ,  y = R sin ωt                        (สมการ (1), (2) สไลด์ 41)
 *   l = 10 v·60 /(n z)   [dm, v ใน m/s]  ≡  l = (v/u)(2πR/z)    (สไลด์ 42)
 *   ความยาวชิ้นดินที่ยาวที่สุดที่ยอมรับในตัวอย่างการออกแบบ = 15 cm  (สไลด์ 45)
 *   Srivastava 8.1.1.7 (หน้า 178): เพลาใบมีดหมุนทิศเดียวกับการเคลื่อนที่ และหมุนเร็วกว่าความเร็วรถมาก
 * ตรวจสอบ: R = 0.25 m, n = 200 rpm, z = 3, v = 3 km/h → u = 5.24 m/s, u/v = 6.28, l = 83 mm
 * ========================================================================== */

(function (AM) {
  'use strict';

  function solve(S) {
    var v = S.v / 3.6;                              // m/s
    var w = 2 * Math.PI * S.n / 60;                 // rad/s
    var u = w * S.R;                                // ความเร็วปลายใบมีด m/s
    var l = v * 60 / (S.n * S.z);                   // m  (สไลด์ 42)
    return { v: v, w: w, u: u, lambda: u / v, l: l, vol: S.width * (S.d / 100) * v * 3600 };
  }
  AM._rotary = solve;

  AM.registerSim('rotary', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { v: 3, n: 200, z: 3, R: 0.25, d: 15, width: 1.8, run: true };
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) S.run = false;
      var cv = AM.simCanvas(0.55, 'เส้นทางปลายใบมีดจอบหมุนในดิน และความยาวชิ้นดินที่ถูกตัด');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roU = AM.readout('ความเร็วปลายใบมีด u');
      var roL = AM.readout('อัตราส่วน u/v (λ)');
      var roB = AM.readout('ความยาวชิ้นดิน l (bite)');
      var roV = AM.readout('ปริมาตรดินที่ย่อย');
      [roU, roL, roB, roV].forEach(function (r) { L.readouts.appendChild(r); });

      function sl(cfg) { L.controls.appendChild(AM.slider(cfg)); }
      sl({ label: 'ความเร็วแทรกเตอร์ v', unit: 'km/h', min: 0.5, max: 10, step: 0.1, value: S.v,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.v = v; update(); } });
      sl({ label: 'รอบเพลาใบมีด n', unit: 'rpm', min: 60, max: 400, step: 5, value: S.n,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.n = v; update(); } });
      L.controls.appendChild(AM.segmented({
        label: 'จำนวนใบมีดในระนาบเดียวกัน z', index: 1,
        options: [{ label: 'z = 2', value: 2 }, { label: 'z = 3', value: 3 }, { label: 'z = 4', value: 4 }, { label: 'z = 6', value: 6 }],
        onChange: function (v) { S.z = v; update(); },
      }));
      sl({ label: 'รัศมีปลายใบมีด R', unit: 'mm', min: 150, max: 350, step: 5, value: S.R * 1000,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.R = v / 1000; update(); } });
      sl({ label: 'ความลึกย่อยดิน d', unit: 'cm', min: 5, max: 25, step: 1, value: S.d,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.d = v; update(); } });
      sl({ label: 'ความกว้างจอบหมุน', unit: 'm', min: 0.5, max: 3, step: 0.1, value: S.width,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.width = v; update(); } });
      var runBtn = AM.el('button', {
        type: 'button',
        class: 'w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-brand-400 dark:border-slate-700 dark:text-slate-300',
        text: S.run ? 'หยุดภาพเคลื่อนไหว' : 'เล่นภาพเคลื่อนไหว',
        onclick: function () { S.run = !S.run; runBtn.textContent = S.run ? 'หยุดภาพเคลื่อนไหว' : 'เล่นภาพเคลื่อนไหว'; },
      });
      L.controls.appendChild(runBtn);

      var R, tau = 0, lastT = null;
      var c = AM.attachCanvas(cv, function (ctx, W, H, t) {
        var p = AM.draw.palette();
        if (lastT !== null && S.run) tau += (t - lastT) * 0.25;  // เวลาจำลองช้าลง 4 เท่าให้ตามองทัน
        lastT = t;
        // มาตราส่วน: หน้าต่างกว้าง ~ max(5 bite, 3 เส้นผ่านศูนย์กลาง)
        var span = Math.max(5 * R.l + 2 * S.R, 3.2 * 2 * S.R);
        var sc = (W - 40) / span;
        var groundY = H * 0.42, cy = groundY - (S.R - S.d / 100) * sc;
        // ดิน
        ctx.fillStyle = p.soilFill; ctx.fillRect(0, groundY, W, H - groundY);
        ctx.strokeStyle = p.soil; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, groundY); ctx.lineTo(W, groundY); ctx.stroke();
        AM.draw.dashed(ctx, 0, groundY + S.d / 100 * sc, W, groundY + S.d / 100 * sc, p.soil, [5, 4]);
        AM.draw.label(ctx, 'ความลึก ' + S.d + ' cm', 8, groundY + S.d / 100 * sc + 10, { size: 10, color: p.sub });
        AM.draw.label(ctx, 'ทิศการเคลื่อนที่ →', W - 10, 14, { size: 10.5, align: 'right', color: p.sub, weight: '600', bg: p.dark ? 'rgba(8,15,30,.85)' : 'rgba(255,255,255,.88)' });

        // เส้นทางของใบมีดแต่ละใบ (z ใบในระนาบเดียว) ช่วงเวลาที่ครอบหน้าต่าง
        var Ttot = span / R.v;                 // เวลาที่ใช้วิ่งผ่านหน้าต่าง
        var x0 = 20 + S.R * sc;                // ตำแหน่งเริ่มของแกนโรเตอร์
        var colors = [p.accent, p.accent2, p.blue, p.purple, p.danger, p.ok];
        for (var k = 0; k < S.z; k++) {
          var ph = k * 2 * Math.PI / S.z;
          ctx.strokeStyle = colors[k % colors.length]; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.85;
          ctx.beginPath();
          var steps = 900;
          for (var i = 0; i <= steps; i++) {
            var tt = Ttot * i / steps;
            var th = Math.PI / 2 + ph - R.w * tt;           // หมุนตามเข็มนาฬิกา (ทิศเดียวกับล้อ)
            var x = x0 + (R.v * tt + S.R * Math.cos(th)) * sc;
            var y = cy - S.R * Math.sin(th) * sc;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke(); ctx.globalAlpha = 1;
        }
        // ระยะ bite ระหว่างจุดต่ำสุดของใบมีดที่ต่อเนื่องกัน
        var tb = (Math.PI) / R.w;                            // เวลาที่ใบแรกถึงจุดต่ำสุดครั้งแรก
        var xb = x0 + R.v * tb * sc, yb = cy + S.R * sc + 12;
        AM.draw.dimension(ctx, xb, yb, xb + R.l * sc, yb, 'l = ' + (R.l * 1000).toFixed(0) + ' mm', p.ink);

        // โรเตอร์ที่เคลื่อนที่
        var cyc = (tau % Ttot);
        var rx = x0 + R.v * cyc * sc;
        ctx.strokeStyle = p.steel; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(rx, cy, S.R * sc, 0, Math.PI * 2); ctx.stroke();
        for (var b = 0; b < S.z; b++) {
          var thb = Math.PI / 2 + b * 2 * Math.PI / S.z - R.w * cyc;
          var bx = rx + S.R * Math.cos(thb) * sc, by = cy - S.R * Math.sin(thb) * sc;
          ctx.strokeStyle = colors[b % colors.length]; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(rx, cy); ctx.lineTo(bx, by); ctx.stroke();
          ctx.fillStyle = colors[b % colors.length]; ctx.beginPath(); ctx.arc(bx, by, 3.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = p.steel; ctx.beginPath(); ctx.arc(rx, cy, 4, 0, Math.PI * 2); ctx.fill();
        AM.draw.label(ctx, 'u/v = ' + R.lambda.toFixed(2), 10, 14, { size: 12, weight: '700', color: R.lambda <= 1 ? p.danger : p.ink, bg: p.dark ? 'rgba(8,15,30,.85)' : 'rgba(255,255,255,.88)' });
      }, { animate: true });

      function update() {
        R = solve(S);
        roU._set(R.u.toFixed(2) + ' m/s');
        roL._set(R.lambda.toFixed(2));
        roB._set((R.l * 1000).toFixed(0) + ' mm');
        roV._set(R.vol.toFixed(0) + ' m³/h');
        var msg, tone, lmm = R.l * 1000;
        if (R.lambda <= 1) {
          tone = 'danger';
          msg = '<strong>u/v ≤ 1:</strong> ปลายใบมีดที่ก้นร่องไม่ได้เคลื่อนถอยหลังเทียบกับดิน (v − u ≥ 0) ด้านหลังของใบมีดจะกดดินที่ยังไม่ถูกตัด ' +
            'แทนที่คมจะตัด — ต้องเพิ่มรอบใบมีดหรือลดความเร็วรถ';
        } else if (lmm > 150) {
          tone = 'warn';
          msg = 'ชิ้นดินยาว ' + lmm.toFixed(0) + ' mm เกิน 15 cm ซึ่งเป็นค่าสูงสุดที่ใช้ในตัวอย่างการออกแบบ (สไลด์ 45) ' +
            '— ก้อนดินใหญ่ แปลงปลูกหยาบ ลดความเร็วรถ เพิ่มรอบ หรือเพิ่มจำนวนใบมีดต่อระนาบ';
        } else if (lmm < 40) {
          tone = 'info';
          msg = 'ชิ้นดินสั้นมาก (' + lmm.toFixed(0) + ' mm) ดินถูกตีละเอียดกว่าที่จำเป็น — สิ้นเปลืองกำลังและทำลายโครงสร้างดิน ' +
            'ถ้าต้องการแปลงหยาบกว่านี้ ให้เพิ่มความเร็วรถแทนการลดรอบ เพื่อได้งานต่อชั่วโมงมากขึ้นด้วย';
        } else {
          tone = 'ok';
          msg = 'ชิ้นดิน ' + lmm.toFixed(0) + ' mm อยู่ในช่วงใช้งาน — l ∝ v/(n z): เร็วขึ้น 2 เท่า ชิ้นดินยาวขึ้น 2 เท่า; เพิ่มรอบหรือจำนวนใบมีด 2 เท่า ชิ้นดินสั้นลงครึ่งหนึ่ง';
        }
        note._set(tone, msg);
      }
      update();
    },
  });
})(window.AM);
