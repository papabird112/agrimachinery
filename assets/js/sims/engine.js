/* =============================================================================
 * sims/engine.js — แผนที่แรงบิดเครื่องยนต์ดีเซลที่มีกัฟเวอร์เนอร์
 * อ้างอิง Srivastava et al. (2006) บทที่ 2
 *   P_b  = 2π T n / 60000                      (สมการ 2.13)
 *   p_fme = 139.3 − 0.0259 n + 22.97e-6 n²     (สมการ 2.19, kPa)
 *   P_f  = p_fme V_e n / 120000                 (จากสมการ 2.18)
 *   η_m = P_b/(P_b+P_f) ,  η_bt = η_it η_m      (สมการ 2.14, 2.16b) ; η_it = 0.45 (ค่าที่หนังสือให้สมมติในโจทย์ 2.6)
 *   ṁ_f = 3600 P_i /(η_it H_g)                  (จากสมการ 2.1, 2.12) ; H_g = 45,500 kJ/kg (ตาราง 2.1)
 *   แบบจำลองแผนที่แรงบิด: ช่วงกัฟเวอร์เนอร์และช่วงภาระเป็นเส้นตรง ตามคำอธิบาย Engine Simulator หน้า 33
 * ตรวจสอบ: 60 kW @2400 rpm → P_f = 16.8 kW, η_m = 0.78, BSFC ≈ 225 g/kWh
 * ========================================================================== */

(function (AM) {
  'use strict';

  var E = {
    Ve: 4.0,          // L
    nR: 2400,         // รอบพิกัด (governor's max ที่คันเร่งสุด) rev/min
    TR: 238.7,        // แรงบิดพิกัด N·m  (60 kW ที่ 2400 rpm)
    nPk: 1500,        // รอบที่แรงบิดสูงสุด
    TPk: 298.4,       // แรงบิดสูงสุด = 1.25 TR (torque reserve 25 %)
    droop: 200 / 2400, // high idle สูงกว่า governor's max 200 rpm
    etaIt: 0.45,
    Hg: 45500, rho: 0.834,
  };

  /** เส้นแรงบิดเต็มกำลัง (full-load / load-control curve) */
  function Tfl(n) {
    if (n >= E.nPk) return E.TPk + (E.TR - E.TPk) * (n - E.nPk) / (E.nR - E.nPk);
    return E.TPk - (E.TPk * 0.1) * (E.nPk - n) / 500;       // ลดลงเล็กน้อยที่รอบต่ำกว่า peak
  }
  function pfme(n) { return 139.3 - 0.0259 * n + 22.97e-6 * n * n; }

  /** รอบเครื่องเมื่อรับแรงบิด T ที่ตั้งคันเร่งไว้ที่ nGM — คืน null ถ้าเครื่องดับ */
  function speedAt(T, nGM) {
    var Tg = Tfl(nGM), nHI = nGM * (1 + E.droop);
    if (T <= Tg) return nHI - (nHI - nGM) * T / Tg;           // ช่วงกัฟเวอร์เนอร์
    if (T > E.TPk) return null;                               // เกินแรงบิดสูงสุด → ดับ
    return E.nPk + (E.TPk - T) / (E.TPk - E.TR) * (E.nR - E.nPk); // ช่วงภาระ (บนเส้นเต็มกำลัง)
  }

  function solve(T, nGM) {
    var n = speedAt(T, nGM);
    if (n === null) return { stall: true, T: T };
    var Pb = 2 * Math.PI * T * n / 60000;
    var Pf = pfme(n) * E.Ve * n / 120000;
    var Pi = Pb + Pf;
    var etaM = Pb / Pi;
    var etaBt = E.etaIt * etaM;
    var mf = 3600 * Pi / (E.etaIt * E.Hg);     // kg/h
    var Pfe = E.Hg * mf / 3600;
    return {
      stall: false, n: n, T: T, Pb: Pb, Pf: Pf, Pi: Pi, Pfe: Pfe, etaM: etaM, etaBt: etaBt,
      mf: mf, Lph: mf / E.rho, bsfc: Pb > 0.05 ? mf / Pb * 1000 : Infinity,
      governed: T <= Tfl(nGM),
    };
  }
  AM._engineSolve = solve;   // เปิดไว้ให้ตรวจสอบตัวเลขจากคอนโซล

  AM.registerSim('engine', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { mode: 'T', T: 180, P: 30, nGM: 2400 };

      var cv = AM.simCanvas(0.72, 'กราฟแรงบิดกับความเร็วรอบ พร้อมจุดทำงาน และแท่งแสดงการไหลของพลังงาน');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roN = AM.readout('รอบเครื่อง n');
      var roPb = AM.readout('กำลังเบรก P<sub>b</sub>');
      var roPf = AM.readout('กำลังเสียดทาน P<sub>f</sub>');
      var roEm = AM.readout('η<sub>m</sub> / η<sub>bt</sub>');
      var roFuel = AM.readout('เชื้อเพลิง');
      var roB = AM.readout('BSFC');
      [roN, roPb, roPf, roEm, roFuel, roB].forEach(function (r) { L.readouts.appendChild(r); });

      var sT = AM.slider({ label: 'แรงบิดภาระ T', unit: 'N·m', min: 0, max: 330, step: 1, value: S.T,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.T = v; update(); } });
      var sP = AM.slider({ label: 'กำลังที่งานต้องการ P', unit: 'kW', min: 2, max: 62, step: 1, value: S.P,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.P = v; update(); } });
      L.controls.appendChild(AM.segmented({
        label: 'โหมดภาระ',
        options: [{ label: 'กำหนดแรงบิด', value: 'T' }, { label: 'กำหนดกำลัง', value: 'P' }],
        onChange: function (v) { S.mode = v; sT.style.display = v === 'T' ? '' : 'none'; sP.style.display = v === 'P' ? '' : 'none'; update(); },
      }));
      L.controls.appendChild(sT); L.controls.appendChild(sP); sP.style.display = 'none';
      L.controls.appendChild(AM.slider({ label: 'ตั้งคันเร่ง (รอบ governor\'s max)', unit: 'rpm', min: 1500, max: 2400, step: 50, value: S.nGM,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.nGM = v; update(); } }));

      /** โหมดกำหนดกำลัง: หาแรงบิดที่ทำให้ได้กำลังตามต้องการ (วนซ้ำแบบ fixed point) */
      function torqueForPower(P, nGM) {
        var T = P * 60000 / (2 * Math.PI * nGM);
        for (var k = 0; k < 60; k++) {
          var n = speedAt(T, nGM);
          if (n === null) return T;
          var Tn = P * 60000 / (2 * Math.PI * n);
          if (Math.abs(Tn - T) < 1e-4) break;
          T = 0.5 * T + 0.5 * Tn;
        }
        return T;
      }

      var R;
      var c = AM.attachCanvas(cv, function (ctx, W, H) {
        var p = AM.draw.palette();
        var box = { x: 48, y: 26, w: W - 70, h: H * 0.62 - 30 };
        var full = [], gov = [], pw = [];
        for (var n = 1000; n <= E.nR; n += 20) full.push([n, Tfl(n)]);
        var nHI = S.nGM * (1 + E.droop);
        gov.push([S.nGM, Tfl(S.nGM)]); gov.push([nHI, 0]);
        if (!R.stall && R.Pb > 1) {
          for (var m = 1000; m <= 2800; m += 20) pw.push([m, R.Pb * 60000 / (2 * Math.PI * m)]);
        }
        AM.draw.chart(ctx, box, {
          xMin: 1000, xMax: 2800, yMin: 0, yMax: 320, xTicks: 9, yTicks: 4,
          xLabel: 'ความเร็วรอบ (rev/min)', yLabel: 'แรงบิด (N·m)',
          series: [
            { pts: full, color: p.danger, width: 2.5, label: 'เส้นเต็มกำลัง (load control)' },
            { pts: gov, color: p.accent, width: 2.5, label: 'เส้นกัฟเวอร์เนอร์ (คันเร่งที่ตั้ง)' },
            { pts: pw, color: p.sub, width: 1.2, dash: [5, 4], label: pw.length ? 'กำลังคงที่ ' + R.Pb.toFixed(1) + ' kW' : '' },
          ],
          vlines: [{ x: E.nPk, label: 'peak torque', color: p.sub }],
          marks: R.stall ? [] : [{ x: R.n, y: R.T, color: R.governed ? p.accent2 : p.danger, label: R.n.toFixed(0) + ' rpm' }],
        });
        if (R.stall) {
          AM.draw.label(ctx, 'เครื่องดับ — แรงบิดภาระเกิน peak torque', box.x + box.w / 2, box.y + box.h / 2,
            { align: 'center', size: 14, weight: '700', color: p.danger, bg: p.dark ? 'rgba(8,15,30,.9)' : 'rgba(255,255,255,.92)' });
          return;
        }
        // ---- แท่งการไหลของพลังงาน ----
        var by = H * 0.62 + 34, bx = 48, bw = W - 70;
        AM.draw.label(ctx, 'พลังงานจากเชื้อเพลิง ' + R.Pfe.toFixed(1) + ' kW ไปไหนบ้าง', bx, by - 12, { size: 10.5, weight: '600', color: p.sub });
        var parts = [
          { v: R.Pb, c: p.accent, t: 'กำลังเบรก (ใช้งานได้)' },
          { v: R.Pf, c: p.accent2, t: 'แรงเสียดทาน+อุปกรณ์' },
          { v: R.Pfe - R.Pi, c: p.danger, t: 'ความร้อนทิ้ง' },
        ];
        var x = bx;
        parts.forEach(function (pt) {
          var ww = bw * pt.v / R.Pfe;
          ctx.fillStyle = pt.c; ctx.fillRect(x, by, Math.max(0, ww), 18);
          if (ww > 60) AM.draw.label(ctx, (pt.v / R.Pfe * 100).toFixed(0) + ' %', x + ww / 2, by + 9, { align: 'center', size: 10, weight: '700', color: '#fff' });
          x += ww;
        });
        parts.forEach(function (pt, k) {
          var lx = bx + k * (bw / 3);
          ctx.fillStyle = pt.c; ctx.fillRect(lx, by + 28, 10, 10);
          AM.draw.label(ctx, pt.t, lx + 14, by + 33, { size: 10, color: p.sub });
        });
      }, { animate: false });

      function update() {
        var T = S.mode === 'T' ? S.T : torqueForPower(S.P, S.nGM);
        R = solve(T, S.nGM);
        if (R.stall) {
          ['—', '0 kW', '—', '—', '—', '—'].forEach(function (t, i) { [roN, roPb, roPf, roEm, roFuel, roB][i]._set(t); });
          note._set('danger', S.mode === 'T'
            ? '<strong>เครื่องดับ:</strong> แรงบิดที่ต้องการ ' + T.toFixed(0) + ' N·m เกินแรงบิดสูงสุด ' + E.TPk.toFixed(0) +
              ' N·m (torque reserve 25 % หมดแล้ว) — ต้องลดเกียร์หรือลดภาระ'
            : '<strong>ให้กำลังนี้ไม่ได้:</strong> ที่คันเร่งตำแหน่งนี้ เครื่องให้กำลังสูงสุดได้ราว ' +
              (2 * Math.PI * Tfl(S.nGM) * S.nGM / 60000).toFixed(1) + ' kW เมื่อเลยจุด governor\'s max รอบตกเร็วกว่าแรงบิดที่เพิ่ม กำลังจึงลดลง — ต้องเพิ่มคันเร่ง');
          c.redraw(); return;
        }
        roN._set(R.n.toFixed(0) + ' rpm');
        roPb._set(R.Pb.toFixed(1) + ' kW');
        roPf._set(R.Pf.toFixed(1) + ' kW');
        roEm._set(R.etaM.toFixed(2) + ' / ' + R.etaBt.toFixed(2));
        roFuel._set(R.Lph.toFixed(1) + ' L/h');
        roB._set(isFinite(R.bsfc) ? R.bsfc.toFixed(0) + ' g/kWh' : '∞');

        var load = R.Pb / 60 * 100, msg, tone;
        if (!R.governed) {
          tone = 'warn';
          msg = '<strong>เลยจุด governor\'s maximum แล้ว</strong> — กัฟเวอร์เนอร์ให้น้ำมันเต็มที่ รอบตกตามภาระ (ช่วง load control) ' +
            'เหลือแรงบิดสำรองอีก ' + (E.TPk - R.T).toFixed(0) + ' N·m ก่อนเครื่องดับ';
        } else if (R.etaM < 0.6) {
          tone = 'warn';
          msg = 'ภาระเพียง ' + load.toFixed(0) + ' % ของพิกัด แต่กำลังเสียดทานยังสูงถึง ' + R.Pf.toFixed(1) +
            ' kW เพราะขึ้นกับรอบ ไม่ขึ้นกับภาระ (สมการ 2.19) → η<sub>m</sub> เพียง ' + R.etaM.toFixed(2) +
            ' ลองลดคันเร่งลง (เกียร์สูง–คันเร่งต่ำ) แล้วดู BSFC';
        } else {
          tone = 'ok';
          msg = 'ทำงานในช่วงกัฟเวอร์เนอร์ รอบเปลี่ยนน้อย (governor regulation ≈ 8 %) กำลังเสียดทาน ' + (R.Pf / R.Pi * 100).toFixed(0) +
            ' % ของกำลังบ่งชี้ — BSFC ' + R.bsfc.toFixed(0) + ' g/kWh';
        }
        note._set(tone, msg);
        c.redraw();
      }
      update();
    },
  });
})(window.AM);
