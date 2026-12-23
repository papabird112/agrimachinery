/* =============================================================================
 * sims/hydraulic.js — วงจรไฮดรอลิกแบบ open-center: ปั๊มเฟือง วาล์วระบายความดัน กระบอกสูบสองทาง
 * อ้างอิง Srivastava et al. (2006) บทที่ 5
 *   Q_p = V_p n_p η_vp / 1000          (L/min)     สมการ 5.1
 *   P_fl = Δp Q / 60                    (kW)        สมการ 5.7 (Δp ใน MPa)
 *   P_sp = P_fl / (η_vp η_tp)           (kW)        สมการ 5.8
 *   F = (p1 A1 − p2 A2)/10              (kN, A ใน cm², p ใน MPa)  สมการ 5.13 (ฝั่งกลับต่อถัง p2 = 0)
 *   v = Q / (6 A_i)                     (m/s)       สมการ 5.14
 *   Q_cr = 6 A_j v                      (L/min)     สมการ 5.15
 *   P_L = Δp Q / 60  เมื่อน้ำมันไหลผ่านวาล์วระบายโดยไม่ทำงาน      สมการ 5.16
 * ตรวจสอบ: V_p=16 cm³, n=2000 rpm, η_vp=0.92 → Q=29.4 L/min ; D=80, F=50 kN → p=9.95 MPa, v=0.098 m/s
 * ========================================================================== */

(function (AM) {
  'use strict';

  var ETA_V = 0.92, ETA_T = 0.90, STROKE = 0.25; // m

  function solve(S) {
    var Q = S.Vp * S.np * ETA_V / 1000;                       // L/min
    var A1 = Math.PI * S.D * S.D / 4 / 100;                   // cm²
    var A2 = A1 - Math.PI * S.d * S.d / 4 / 100;              // cm²
    var Ai = S.dir === 'ext' ? A1 : A2, Aj = S.dir === 'ext' ? A2 : A1;
    var p = 10 * S.F / Ai;                                    // MPa ที่ต้องการ
    var stall = p > S.pr;
    var v = stall ? 0 : Q / (6 * Ai);
    var pOp = stall ? S.pr : p;
    var Pfl = pOp * Q / 60;
    return {
      Q: Q, A1: A1, A2: A2, Ai: Ai, p: p, stall: stall, v: v,
      Qcr: 6 * Aj * v, Pfl: Pfl, Psp: Pfl / (ETA_V * ETA_T),
      Pmech: S.F * v, heat: stall ? S.pr * Q / 60 : Pfl / (ETA_V * ETA_T) - S.F * v,
      Fmax: S.pr * Ai / 10, t: v > 0 ? STROKE / v : Infinity,
    };
  }
  AM._hydSolve = solve;

  AM.registerSim('hydraulic', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { Vp: 16, np: 2000, pr: 17, D: 80, d: 40, F: 50, dir: 'ext' };
      var cv = AM.simCanvas(0.58, 'แผนภาพวงจร ปั๊ม วาล์วระบายความดัน และกระบอกสูบที่ยกภาระ');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roQ = AM.readout('อัตราไหลปั๊ม Q<sub>p</sub>');
      var roP = AM.readout('ความดันที่ต้องการ');
      var roV = AM.readout('ความเร็วก้านสูบ');
      var roT = AM.readout('เวลายกเต็มช่วงชัก 25 cm');
      var roF = AM.readout('แรงสูงสุดที่ความดันตัด');
      var roH = AM.readout('กำลังกลายเป็นความร้อน');
      [roQ, roP, roV, roT, roF, roH].forEach(function (r) { L.readouts.appendChild(r); });

      function sl(cfg) { L.controls.appendChild(AM.slider(cfg)); }
      sl({ label: 'ภาระบนก้านสูบ F', unit: 'kN', min: 0, max: 150, step: 1, value: S.F,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.F = v; update(); } });
      sl({ label: 'เส้นผ่านศูนย์กลางกระบอกสูบ D', unit: 'mm', min: 40, max: 140, step: 5, value: S.D,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.D = v; S.d = Math.min(S.d, v - 10); update(); } });
      sl({ label: 'เส้นผ่านศูนย์กลางก้านสูบ d', unit: 'mm', min: 20, max: 90, step: 5, value: S.d,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.d = Math.min(v, S.D - 10); update(); } });
      sl({ label: 'ปริมาตรกระบอกปั๊ม V<sub>p</sub>', unit: 'cm³/rev', min: 4, max: 40, step: 1, value: S.Vp,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.Vp = v; update(); } });
      sl({ label: 'รอบปั๊ม n<sub>p</sub>', unit: 'rpm', min: 800, max: 2600, step: 50, value: S.np,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.np = v; update(); } });
      sl({ label: 'ความดันตั้งวาล์วระบาย', unit: 'MPa', min: 8, max: 25, step: 0.5, value: S.pr,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.pr = v; update(); } });
      L.controls.appendChild(AM.segmented({
        label: 'ทิศทาง',
        options: [{ label: 'ยืดออก (A₁)', value: 'ext' }, { label: 'หดเข้า (A₂)', value: 'ret' }],
        onChange: function (v) { S.dir = v; update(); },
      }));

      var R, pos = 0, lastT = null;
      var c = AM.attachCanvas(cv, function (ctx, W, H, t) {
        var p = AM.draw.palette();
        var dt = lastT === null ? 0 : Math.min(0.05, t - lastT); lastT = t;
        if (!R.stall && R.v > 0) { pos += dt * R.v / STROKE; if (pos > 1) pos = 0; }
        var ext = S.dir === 'ext' ? pos : 1 - pos;

        // ---- ถังน้ำมันและปั๊ม ----
        var tx = 30, ty = H - 60;
        ctx.fillStyle = p.waterFill; ctx.strokeStyle = p.steel; ctx.lineWidth = 1.5;
        ctx.fillRect(tx, ty, 90, 40); ctx.strokeRect(tx, ty, 90, 40);
        AM.draw.label(ctx, 'ถังน้ำมัน', tx + 45, ty + 52, { align: 'center', size: 10, color: p.sub });
        var px = tx + 45, py = ty - 50;
        ctx.beginPath(); ctx.arc(px, py, 18, 0, Math.PI * 2); ctx.fillStyle = p.solidFill; ctx.fill(); ctx.stroke();
        AM.draw.label(ctx, 'P', px, py, { align: 'center', size: 12, weight: '700', color: p.ink });
        AM.draw.label(ctx, 'ปั๊มเฟือง ' + R.Q.toFixed(1) + ' L/min', px - 10, py - 30, { size: 10, color: p.sub });
        ctx.strokeStyle = p.water; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(px, ty); ctx.lineTo(px, py + 18); ctx.stroke();

        // ---- ท่อแรงดันไปกระบอกสูบ + วาล์วระบาย ----
        var lineY = py, cylX = W * 0.45, cylY = H * 0.30, cylW = W * 0.40, cylH = 46;
        ctx.strokeStyle = R.stall ? p.danger : p.water; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(px + 18, lineY); ctx.lineTo(cylX - 20, lineY); ctx.lineTo(cylX - 20, cylY + cylH / 2); ctx.lineTo(cylX, cylY + cylH / 2); ctx.stroke();
        // วาล์วระบาย
        var rvx = W * 0.27, rvy = lineY;
        ctx.fillStyle = p.solidFill; ctx.strokeStyle = R.stall ? p.danger : p.steel; ctx.lineWidth = 1.5;
        ctx.fillRect(rvx - 14, rvy + 8, 28, 34); ctx.strokeRect(rvx - 14, rvy + 8, 28, 34);
        ctx.strokeStyle = R.stall ? p.danger : p.line; ctx.lineWidth = R.stall ? 3 : 1.5;
        ctx.beginPath(); ctx.moveTo(rvx, lineY); ctx.lineTo(rvx, rvy + 8); ctx.moveTo(rvx, rvy + 42); ctx.lineTo(rvx, ty); ctx.stroke();
        AM.draw.label(ctx, 'วาล์วระบาย ' + S.pr.toFixed(1) + ' MPa', rvx + 20, rvy + 25, { size: 10, color: R.stall ? p.danger : p.sub, weight: R.stall ? '700' : '500' });
        if (R.stall) AM.draw.arrow(ctx, rvx - 26, rvy + 12, rvx - 26, ty - 4, p.danger, 2.5, 9);

        // ---- กระบอกสูบ ----
        ctx.fillStyle = p.solidFill; ctx.strokeStyle = p.steel; ctx.lineWidth = 2;
        ctx.fillRect(cylX, cylY, cylW, cylH); ctx.strokeRect(cylX, cylY, cylW, cylH);
        var pistX = cylX + 10 + ext * (cylW - 30);
        ctx.fillStyle = p.waterFill; ctx.fillRect(cylX + 2, cylY + 2, pistX - cylX - 2, cylH - 4);
        ctx.fillStyle = p.steel; ctx.fillRect(pistX, cylY + 3, 10, cylH - 6);
        var rodH = Math.max(6, cylH * S.d / S.D);
        var rodEnd = pistX + 10 + cylW * 0.75;
        ctx.fillRect(pistX + 10, cylY + cylH / 2 - rodH / 2, rodEnd - pistX - 10, rodH);
        // ภาระ
        ctx.fillStyle = p.accent2; AM.draw.roundRect(ctx, rodEnd, cylY - 6, 40, cylH + 12, 6); ctx.fill();
        AM.draw.label(ctx, S.F.toFixed(0) + ' kN', rodEnd + 20, cylY + cylH / 2, { align: 'center', size: 11, weight: '700', color: '#fff' });
        AM.draw.dimension(ctx, cylX, cylY + cylH + 14, cylX + cylW, cylY + cylH + 14, 'D = ' + S.D + ' mm, d = ' + S.d + ' mm', p.sub);

        // ---- เกจวัดความดัน ----
        var gx = W * 0.62, gy = H * 0.74, gr = Math.min(40, W * 0.07);
        ctx.strokeStyle = p.line; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(gx, gy, gr, Math.PI, 2 * Math.PI); ctx.stroke();
        var frac = Math.min(1, (R.stall ? S.pr : R.p) / 25);
        ctx.strokeStyle = R.stall ? p.danger : R.p > 0.85 * S.pr ? p.warn : p.ok;
        ctx.beginPath(); ctx.arc(gx, gy, gr, Math.PI, Math.PI + frac * Math.PI); ctx.stroke();
        var ra = Math.PI + (S.pr / 25) * Math.PI;
        ctx.strokeStyle = p.danger; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(gx + Math.cos(ra) * (gr - 8), gy + Math.sin(ra) * (gr - 8)); ctx.lineTo(gx + Math.cos(ra) * (gr + 8), gy + Math.sin(ra) * (gr + 8)); ctx.stroke();
        AM.draw.label(ctx, (R.stall ? S.pr : R.p).toFixed(1) + ' MPa', gx, gy - 8, { align: 'center', size: 13, weight: '700', color: p.ink });
        AM.draw.label(ctx, 'เกจความดัน (0–25 MPa)', gx, gy + 12, { align: 'center', size: 9.5, color: p.sub });
        if (R.stall) AM.draw.label(ctx, 'กระบอกสูบหยุด — น้ำมันทั้งหมดไหลผ่านวาล์วระบาย', cylX, cylY - 16, { size: 11, weight: '700', color: p.danger });
      }, { animate: true });

      function update() {
        R = solve(S);
        roQ._set(R.Q.toFixed(1) + ' L/min');
        roP._set(R.p.toFixed(2) + ' MPa');
        roV._set(R.stall ? '0 (หยุด)' : (R.v * 1000).toFixed(0) + ' mm/s');
        roT._set(isFinite(R.t) ? R.t.toFixed(1) + ' s' : '—');
        roF._set(R.Fmax.toFixed(1) + ' kN');
        roH._set(R.heat.toFixed(2) + ' kW');
        var msg, tone;
        if (R.stall) {
          tone = 'danger';
          msg = '<strong>เกินความดันตั้งวาล์วระบาย:</strong> ต้องการ ' + R.p.toFixed(1) + ' MPa แต่วาล์วเปิดที่ ' + S.pr.toFixed(1) +
            ' MPa กระบอกสูบยกได้สูงสุด ' + R.Fmax.toFixed(1) + ' kN น้ำมันทั้ง ' + R.Q.toFixed(1) + ' L/min ไหลกลับถัง ' +
            '→ กำลัง <strong>' + R.heat.toFixed(1) + ' kW กลายเป็นความร้อนทั้งหมด</strong> (สมการ 5.16) น้ำมันจะร้อนเร็วมากถ้าค้างคันโยกไว้';
        } else if (R.p > 0.85 * S.pr) {
          tone = 'warn';
          msg = 'ความดันใกล้ค่าตั้งวาล์วระบาย (' + (R.p / S.pr * 100).toFixed(0) + ' %) — วาล์วอาจเริ่มรั่ว (pressure override) ' +
            'ความเร็วจะลดลงกว่าที่คำนวณ ถ้าต้องยกหนักกว่านี้ให้ใช้กระบอกสูบโตขึ้น: แรง ∝ D² ' +
            '(D ×1.2 → แรง ×1.44 แต่ความเร็ว ×0.69)';
        } else {
          tone = 'ok';
          msg = 'กำลังของไหล ' + R.Pfl.toFixed(2) + ' kW = งานกล F·v ' + R.Pmech.toFixed(2) + ' kW (ทุกจูลที่ปั๊มอัดไปถูกใช้ยกภาระ) ' +
            'ปั๊มต้องการกำลังเพลา ' + R.Psp.toFixed(2) + ' kW (η<sub>vp</sub>·η<sub>tp</sub> = ' + (ETA_V * ETA_T).toFixed(2) + ') ' +
            'น้ำมันไหลกลับถัง ' + R.Qcr.toFixed(1) + ' L/min ' + (S.dir === 'ext' ? '(น้อยกว่าที่ป้อน เพราะก้านสูบกินพื้นที่)' : '(มากกว่าที่ป้อน)');
        }
        note._set(tone, msg);
      }
      update();
    },
  });
})(window.AM);
