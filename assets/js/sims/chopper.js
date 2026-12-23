/* =============================================================================
 * sims/chopper.js — เครื่องสับพืชอาหารสัตว์แบบหัวสับทรงกระบอก (cut-and-throw forage harvester)
 * อ้างอิง Srivastava et al. (2006) หัวข้อ 11.2 หน้า 360–369
 *   L_c = 60,000 v_f /(λ_k ω_c)                  (สมการ 11.33)  mm
 *   ṁ_max = ρ_f A_t L_c λ_k ω_c / (6×10^8)       (สมการ 11.34)  kg/s, A_t (cm²)
 *   P_c = E_sc ṁ / L_c                           (สมการ 11.37)  kW (E_sc J·m/kg, L_c mm)
 *   P_f = β μ ṁ v_p² / 1000                      (สมการ 11.38)
 *   P_accel = ṁ v_p² / 2000                      (สมการ 11.39)
 *   P_air = v_p³ / 16,600                        (สมการ 11.40)
 *   P_h = C_h0 + C_h1 ṁ                          (สมการ 11.41)
 *   ใบมีดทื่อ (รัศมีคม 0.1 → 0.3 mm) พลังงานตัด ≈ ×2 ; ทื่อ + ระยะห่าง 0.1 → 0.4 mm ≈ ×3 (หน้า 366)
 * ตรวจสอบ: ตัวอย่าง 11.5 — λk 8, 950 rpm, D 0.6 m, L_c 7 mm, A_t 900 cm², ρ 320, E_sc 15, μ 0.49, β 2.5, C_h 0.6/0.3
 *          → v_f 0.887 m/s, ṁ_max 25.5 kg/s, P = 54.6 + 27.9 + 11.4 + 1.6 + 8.3 = 103.8 kW
 * ========================================================================== */

(function (AM) {
  'use strict';

  var MU = 0.49, BETA = 2.5, CH0 = 0.6, CH1 = 0.3, AT = 900;
  var KNIFE = [{ label: 'คม', f: 1 }, { label: 'ทื่อ', f: 2 }, { label: 'ทื่อ+ห่าง', f: 3 }];
  var CROP = [
    { label: 'ข้าวโพดหมัก', rho: 320, Esc: 15 },
    { label: 'หญ้าเนเปียร์สด', rho: 250, Esc: 15 },
    { label: 'หญ้าแห้ง', rho: 56, Esc: 15 },
  ];

  function solve(S) {
    var cr = CROP[S.crop];
    var vp = Math.PI * S.D * S.rpm / 60;                                 // m/s
    var vf = S.Lc * S.knives * S.rpm / 60000;                            // สมการ 11.33
    var mmax = cr.rho * AT * S.Lc * S.knives * S.rpm / 6e8;              // สมการ 11.34
    var m = Math.min(S.feed, mmax);
    var Esc = cr.Esc * KNIFE[S.knife].f;
    var Pc = Esc * m / S.Lc;
    var Pf = BETA * MU * m * vp * vp / 1000;
    var Pa = m * vp * vp / 2000;
    var Pair = Math.pow(vp, 3) / 16600;
    var Ph = CH0 + CH1 * m;
    var P = Pc + Pf + Pa + Pair + Ph;
    return { vp: vp, vf: vf, mmax: mmax, m: m, plug: S.feed > mmax, Pc: Pc, Pf: Pf, Pa: Pa, Pair: Pair, Ph: Ph, P: P,
      spec: m > 0 ? P / (m * 3.6) : 0 };
  }
  AM._chopper = solve;

  AM.registerSim('chopper', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { knives: 8, rpm: 950, D: 0.6, Lc: 7, feed: 20, knife: 0, crop: 0 };
      var cv = AM.simCanvas(0.55, 'ภาพหัวสับและแท่งแสดงกำลังแต่ละส่วนของเครื่องสับพืชอาหารสัตว์');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roVf = AM.readout('ความเร็วป้อน v<sub>f</sub>');
      var roCap = AM.readout('ความสามารถสูงสุด ṁ<sub>max</sub>');
      var roP = AM.readout('กำลัง PTO รวม');
      var roSp = AM.readout('พลังงานจำเพาะ');
      [roVf, roCap, roP, roSp].forEach(function (r) { L.readouts.appendChild(r); });

      L.controls.appendChild(AM.segmented({
        label: 'พืช', options: CROP.map(function (c, i) { return { label: c.label, value: i }; }),
        onChange: function (v) { S.crop = v; update(); },
      }));
      function sl(cfg) { L.controls.appendChild(AM.slider(cfg)); }
      sl({ label: 'ความยาวชิ้นสับเชิงทฤษฎี L<sub>c</sub>', unit: 'mm', min: 3, max: 40, step: 0.5, value: S.Lc,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.Lc = v; update(); } });
      sl({ label: 'อัตราป้อนพืช ṁ', unit: 'kg/s', min: 1, max: 60, step: 0.5, value: S.feed,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.feed = v; update(); } });
      sl({ label: 'จำนวนใบมีดบนหัวสับ λ<sub>k</sub>', unit: 'ใบ', min: 2, max: 16, step: 1, value: S.knives,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.knives = v; update(); } });
      sl({ label: 'รอบหัวสับ ω<sub>c</sub>', unit: 'rpm', min: 500, max: 1300, step: 10, value: S.rpm,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.rpm = v; update(); } });
      sl({ label: 'เส้นผ่านศูนย์กลางหัวสับ', unit: 'm', min: 0.4, max: 0.8, step: 0.02, value: S.D,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.D = v; update(); } });
      L.controls.appendChild(AM.segmented({
        label: 'สภาพใบมีด', options: KNIFE.map(function (k, i) { return { label: k.label, value: i }; }),
        onChange: function (v) { S.knife = v; update(); },
      }));

      var R, ang = 0, lastT = null;
      var c = AM.attachCanvas(cv, function (ctx, W, H, t) {
        var p = AM.draw.palette();
        var dt = lastT === null ? 0 : Math.min(0.05, t - lastT); lastT = t;
        ang += dt * (R.plug ? 0.4 : 1) * (S.rpm / 950) * 4;
        // ---- หัวสับ ----
        var r = Math.min(H * 0.32, W * 0.13), cx = Math.max(W * 0.25, r + 140), cy = H * 0.48;
        ctx.fillStyle = p.solidFill; ctx.strokeStyle = p.steel; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, r + 8, Math.PI * 0.85, Math.PI * 2.35); ctx.stroke();
        for (var k = 0; k < S.knives; k++) {
          var a = ang + k * 2 * Math.PI / S.knives;
          ctx.strokeStyle = KNIFE[S.knife].f > 1 ? p.sub : p.accent; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke();
        }
        ctx.fillStyle = p.steel; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
        // ลูกกลิ้งป้อนและแผ่นพืช
        var fx = cx - r - 70;
        ctx.fillStyle = R.plug ? p.danger : p.crop;
        ctx.fillRect(fx - 40, cy - 10, 70 + 40, 20);
        AM.draw.wheel(ctx, fx + 10, cy - 22, 11, -ang * 0.3, p.steel, 6);
        AM.draw.wheel(ctx, fx + 10, cy + 22, 11, ang * 0.3, p.steel, 6);
        AM.draw.label(ctx, 'ลูกกลิ้งป้อน v_f = ' + R.vf.toFixed(2) + ' m/s', fx - 40, cy + 48, { size: 10, color: p.sub });
        // ชิ้นที่ถูกสับพุ่งออก
        for (var j = 0; j < 10; j++) {
          var ph = ((t * 1.3 + j / 10) % 1);
          var px = cx + r * 0.3 + ph * W * 0.12, py = cy - r - ph * H * 0.25;
          ctx.fillStyle = p.crop; ctx.fillRect(px, py, Math.max(2, S.Lc / 3), 3);
        }
        AM.draw.label(ctx, 'v_p = ' + R.vp.toFixed(1) + ' m/s', cx, cy + r + 22, { align: 'center', size: 10.5, weight: '600', color: p.ink });
        if (R.plug) AM.draw.label(ctx, 'ป้อนเกินความสามารถ — ช่องป้อนอุดตัน', 12, 16, { size: 11.5, weight: '700', color: p.danger });

        // ---- แท่งกำลัง ----
        var bx = W * 0.52, bw = W - bx - 16, by = 34, bh = 24;
        var parts = [
          { v: R.Pc, c: p.accent, t: 'ตัด (∝ 1/L_c)' },
          { v: R.Pf, c: p.accent2, t: 'แรงเสียดทานเรือน (∝ v_p²)' },
          { v: R.Pa, c: p.blue, t: 'เร่งชิ้นพืช (∝ v_p²)' },
          { v: R.Pair, c: p.purple, t: 'ลม (∝ v_p³)' },
          { v: R.Ph, c: p.sub, t: 'ชุดป้อน/หัวรับ' },
        ];
        var scale = Math.max(R.P, 50);
        AM.draw.label(ctx, 'กำลัง PTO รวม ' + R.P.toFixed(1) + ' kW', bx, by - 14, { size: 11, weight: '700', color: p.ink });
        var x = bx;
        parts.forEach(function (pt) {
          var ww = bw * pt.v / scale;
          ctx.fillStyle = pt.c; ctx.fillRect(x, by, Math.max(0, ww), bh);
          x += ww;
        });
        parts.forEach(function (pt, i) {
          var yy = by + bh + 22 + i * 19;
          ctx.fillStyle = pt.c; ctx.fillRect(bx, yy - 5, 10, 10);
          AM.draw.label(ctx, pt.t, bx + 16, yy, { size: 10.5, color: p.sub });
          AM.draw.label(ctx, pt.v.toFixed(1) + ' kW', bx + bw, yy, { size: 10.5, align: 'right', weight: '600', color: p.ink });
        });
      }, { animate: true });

      function update() {
        R = solve(S);
        roVf._set(R.vf.toFixed(3) + ' m/s');
        roCap._set(R.mmax.toFixed(1) + ' kg/s (' + (R.mmax * 3.6).toFixed(0) + ' Mg/h)');
        roP._set(R.P.toFixed(1) + ' kW');
        roSp._set(R.spec.toFixed(2) + ' kWh/Mg');
        var msg, tone;
        if (R.plug) {
          tone = 'danger';
          msg = '<strong>ป้อนเกินความสามารถของช่องป้อน:</strong> ต้องการ ' + S.feed.toFixed(1) + ' kg/s แต่ ṁ<sub>max</sub> = ' + R.mmax.toFixed(1) +
            ' kg/s (สมการ 11.34) ลูกกลิ้งป้อนยกตัวจนสุด พืชอัดแน่นจนอุดตัน — ต้องลดความเร็วรถหรือตั้งความยาวชิ้นสับให้ยาวขึ้น';
        } else if (S.knife > 0) {
          tone = 'warn';
          msg = 'ใบมีด' + KNIFE[S.knife].label + ': พลังงานตัด ×' + KNIFE[S.knife].f + ' (หน้า 366) กำลังตัด ' + R.Pc.toFixed(1) + ' kW จากทั้งหมด ' +
            R.P.toFixed(1) + ' kW — พืชถูกฉีกแทนที่จะถูกเฉือน ลับใบมีดและตั้งระยะห่างใบมีด–แท่นรองตัดใหม่';
        } else {
          tone = 'ok';
          msg = 'กำลังตัดแปรผกผันกับความยาวชิ้นสับ: สับสั้นลงครึ่งหนึ่ง กำลังตัดเพิ่ม 2 เท่า (' + R.Pc.toFixed(1) + ' kW ที่ ' + S.Lc + ' mm) ' +
            'ขณะที่กำลังลมเพิ่มตามกำลังสามของความเร็วปลายใบ (' + R.Pair.toFixed(2) + ' kW)';
        }
        note._set(tone, msg);
      }
      update();
    },
  });
})(window.AM);
