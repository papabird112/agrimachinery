/* =============================================================================
 * sims/planter.js — กลไกหยอดเมล็ดแบบเม็ดเดี่ยว: ระยะเมล็ด อัตราปลูก และผลของการลื่นไถลของล้อขับ
 * อ้างอิง Srivastava et al. (2006) หัวข้อ 9.2.1.2 หน้า 243
 *   R_st = 10,000 / (w x_s)                  (สมการ 9.4)  เมล็ด/ha
 *   x_s = 60 v / (λ_c n)                      (สมการ 9.5)  v (m/s), n (rpm)
 *   จานหยอดที่ขับด้วยล้อ (ground drive): n = i · 60 v (1 − s) / (π D_w)  → x_s = π D_w / (λ_c i (1 − s))
 *   (การลื่นไถล/ไถลไม่หมุนของล้อขับ s ทำให้จานหมุนน้อยกว่าระยะทางที่รถวิ่ง — โจทย์การบ้าน สไลด์ KMITL "เครื่องปลูกพืช" สไลด์ 26
 *    และผลทดสอบเครื่องปลูกกระเทียม: skid 23–34 % ทำให้อัตราหยอดต่ำกว่าเป้า)
 * ตรวจสอบ: โจทย์ 9.x ถั่วเหลือง λc = 54, w = 0.75 m, v = 7 km/h, ต้องการ 480,000 ต้น/ha (งอก 100 %)
 *          → x_s = 2.78 cm, n = 77.8 rpm
 * ========================================================================== */

(function (AM) {
  'use strict';

  function solve(S) {
    var v = S.v / 3.6;
    var xs, n;
    if (S.mode === 'ground') {
      xs = Math.PI * S.Dw / (S.cells * S.ratio * (1 - S.skid / 100));
      n = S.ratio * 60 * v * (1 - S.skid / 100) / (Math.PI * S.Dw);
    } else {
      n = S.n;
      xs = 60 * v / (S.cells * n);                       // สมการ 9.5
    }
    var Rst = 10000 / (S.w * xs);                         // สมการ 9.4 เมล็ด/ha
    var plants = Rst * S.emerge / 100;
    var cellSpeed = Math.PI * S.plateD * n / 60;          // ความเร็วขอบจานหยอด m/s
    return { xs: xs, n: n, Rst: Rst, plants: plants, perRai: plants / 6.25, perM: 1 / xs, cellSpeed: cellSpeed };
  }
  AM._planter = solve;

  AM.registerSim('planter', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { mode: 'ground', w: 0.75, cells: 24, ratio: 0.26, Dw: 0.5, skid: 5, v: 6, n: 40, emerge: 90, target: 45000, plateD: 0.2 };
      var cv = AM.simCanvas(0.56, 'ภาพด้านข้างของเครื่องปลูก ล้อขับ จานหยอด และเมล็ดที่ตกในร่องปลูก');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roX = AM.readout('ระยะเมล็ดในแถว x<sub>s</sub>');
      var roN = AM.readout('รอบจานหยอด');
      var roR = AM.readout('อัตราหยอด (เมล็ด/ha)');
      var roP = AM.readout('ต้นที่คาดว่าได้/ไร่');
      var roT = AM.readout('เทียบเป้าหมาย');
      var roM = AM.readout('เมล็ดต่อเมตร');
      [roX, roN, roR, roP, roT, roM].forEach(function (r) { L.readouts.appendChild(r); });

      var groundBox = AM.el('div', { class: 'space-y-3.5' });
      var motorBox = AM.el('div', { class: 'space-y-3.5', style: 'display:none' });
      L.controls.appendChild(AM.segmented({
        label: 'การขับจานหยอด',
        options: [{ label: 'ขับด้วยล้อ (ground drive)', value: 'ground' }, { label: 'มอเตอร์ไฟฟ้า (รอบคงที่)', value: 'motor' }],
        onChange: function (v) { S.mode = v; groundBox.style.display = v === 'ground' ? '' : 'none'; motorBox.style.display = v === 'motor' ? '' : 'none'; update(); },
      }));
      function sl(box, cfg) { box.appendChild(AM.slider(cfg)); }
      L.controls.appendChild(groundBox); L.controls.appendChild(motorBox);
      sl(L.controls, { label: 'ความเร็วรถ v', unit: 'km/h', min: 1, max: 12, step: 0.5, value: S.v,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.v = v; update(); } });
      sl(groundBox, { label: 'อัตราทด จานหยอด : ล้อขับ (i)', unit: '', min: 0.1, max: 2, step: 0.01, value: S.ratio,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.ratio = v; update(); } });
      sl(groundBox, { label: 'การลื่นไถลของล้อขับ s', unit: '%', min: 0, max: 40, step: 1, value: S.skid,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.skid = v; update(); } });
      sl(groundBox, { label: 'เส้นผ่านศูนย์กลางล้อขับ D<sub>w</sub>', unit: 'm', min: 0.3, max: 0.8, step: 0.01, value: S.Dw,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.Dw = v; update(); } });
      sl(motorBox, { label: 'รอบจานหยอด n (มอเตอร์)', unit: 'rpm', min: 5, max: 120, step: 1, value: S.n,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.n = v; update(); } });
      sl(L.controls, { label: 'จำนวนช่องบนจานหยอด λ<sub>c</sub>', unit: 'ช่อง', min: 4, max: 60, step: 1, value: S.cells,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.cells = v; update(); } });
      sl(L.controls, { label: 'ระยะแถว w', unit: 'm', min: 0.1, max: 1.5, step: 0.05, value: S.w,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.w = v; update(); } });
      sl(L.controls, { label: 'อัตราการงอก/รอดเป็นต้น', unit: '%', min: 50, max: 100, step: 1, value: S.emerge,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.emerge = v; update(); } });
      sl(L.controls, { label: 'เป้าหมายจำนวนต้น', unit: 'ต้น/ha', min: 20000, max: 600000, step: 1000, value: S.target,
        format: function (v) { return v.toLocaleString('th-TH'); }, onInput: function (v) { S.target = v; update(); } });

      var R, dist = 0, lastT = null;
      var c = AM.attachCanvas(cv, function (ctx, W, H, t) {
        var p = AM.draw.palette();
        var dt = lastT === null ? 0 : Math.min(0.05, t - lastT); lastT = t;
        var vis = 0.35;                                   // ความเร็วภาพ = 35 % ของความเร็วจริง
        dist += dt * (S.v / 3.6) * vis;
        var sc = W / 2.2;                                 // หน้าต่างยาว 2.2 m
        var gy = H * 0.66;
        var ks = Math.min(1, gy / 170);                    // ย่อชิ้นส่วนเครื่องเมื่อภาพเตี้ย (จอมือถือ)
        ctx.fillStyle = p.soilFill; ctx.fillRect(0, gy, W, H - gy);
        ctx.strokeStyle = p.soil; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
        // ร่องปลูก
        AM.draw.dashed(ctx, 0, gy + 18, W, gy + 18, p.soil, [6, 5]);
        // เครื่องปลูกอยู่กลางภาพ ดินเลื่อนไปทางซ้าย
        var mx = W * 0.62;
        // เมล็ดที่ตกแล้ว: ตำแหน่ง = จุดปล่อย - (ระยะที่รถเคลื่อน − k xs)
        var xs = R.xs;
        var k0 = Math.floor(dist / xs);
        for (var k = k0; k > k0 - 60; k--) {
          var sx = mx - (dist - k * xs) * sc;
          if (sx < -10) break;
          ctx.fillStyle = p.accent2; ctx.beginPath(); ctx.ellipse(sx, gy + 18, 4.5, 3, 0, 0, Math.PI * 2); ctx.fill();
          if (S.emerge < 100 && ((k * 7919) % 100) >= S.emerge) {     // เมล็ดที่ไม่งอก (กำหนดแบบสุ่มเทียม)
            ctx.strokeStyle = p.danger; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(sx - 4, gy + 14); ctx.lineTo(sx + 4, gy + 22); ctx.moveTo(sx + 4, gy + 14); ctx.lineTo(sx - 4, gy + 22); ctx.stroke();
          } else {
            ctx.strokeStyle = p.crop; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(sx, gy + 14); ctx.lineTo(sx, gy - 10); ctx.stroke();
            ctx.beginPath(); ctx.ellipse(sx - 4, gy - 10, 4, 2, -0.6, 0, Math.PI * 2); ctx.ellipse(sx + 4, gy - 12, 4, 2, 0.6, 0, Math.PI * 2); ctx.fillStyle = p.crop; ctx.fill();
          }
        }
        // โครงเครื่องปลูก
        ctx.fillStyle = p.solidFill; ctx.strokeStyle = p.steel; ctx.lineWidth = 1.5;
        AM.draw.roundRect(ctx, mx - 30 * ks, gy - 120 * ks, 60 * ks, 44 * ks, 6); ctx.fill(); ctx.stroke();
        AM.draw.label(ctx, 'ถังเมล็ด', mx, gy - 98 * ks, { align: 'center', size: 10, color: p.sub });
        ctx.strokeStyle = p.steel; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(mx, gy - 76 * ks); ctx.lineTo(mx, gy + 12); ctx.stroke();
        // จานหยอด
        var plateAng = (dist / xs) * 2 * Math.PI / S.cells;
        AM.draw.wheel(ctx, mx, gy - 62 * ks, 14 * ks + 2, plateAng, p.accent, Math.min(S.cells, 12));
        // ล้อขับ
        var wr = Math.min(S.Dw / 2 * sc, gy * 0.42), wx = mx + wr + 30 * ks + 20;
        var wheelAng = S.mode === 'ground' ? dist * (1 - S.skid / 100) / (S.Dw / 2) : dist / (S.Dw / 2);
        AM.draw.wheel(ctx, wx, gy - wr, wr, wheelAng, p.steel, 6);
        if (S.mode === 'ground') {
          ctx.strokeStyle = p.accent2; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(wx, gy - wr); ctx.lineTo(mx, gy - 62 * ks); ctx.stroke(); ctx.setLineDash([]);
          AM.draw.label(ctx, 'โซ่ขับ i = ' + S.ratio.toFixed(2), mx - 18, gy - 62 * ks - 22 * ks - 4, { align: 'right', size: 10, color: p.accent2, bg: p.dark ? 'rgba(8,15,30,.85)' : 'rgba(255,255,255,.88)' });
          if (S.skid > 0) AM.draw.label(ctx, 'ล้อไถล ' + S.skid + ' %', wx, Math.max(30, gy - 2 * wr - 10), { align: 'center', size: 10.5, weight: '700', color: S.skid > 10 ? p.danger : p.sub });
        } else {
          AM.draw.label(ctx, 'มอเตอร์ ' + S.n + ' rpm', mx + 22, gy - 62 * ks, { size: 10, color: p.accent });
        }
        AM.draw.arrow(ctx, 70, 14, 110, 14, p.sub, 1.5, 8);
        AM.draw.label(ctx, 'ทิศการเคลื่อนที่', 10, 14, { size: 10, color: p.sub });
        // ระยะเมล็ด
        var sx1 = mx - (dist - k0 * xs) * sc - xs * sc;
        if (xs * sc > 20) AM.draw.dimension(ctx, sx1, gy + 36, sx1 + xs * sc, gy + 36, (xs * 100).toFixed(1) + ' cm', p.ink);
      }, { animate: true });

      function update() {
        R = solve(S);
        roX._set((R.xs * 100).toFixed(2) + ' cm');
        roN._set(R.n.toFixed(1) + ' rpm');
        roR._set(Math.round(R.Rst).toLocaleString('th-TH'));
        roP._set(Math.round(R.perRai).toLocaleString('th-TH'));
        var dev = (R.plants / S.target - 1) * 100;
        roT._set((dev >= 0 ? '+' : '') + dev.toFixed(0) + ' %');
        roM._set(R.perM.toFixed(2));
        var msg, tone;
        if (Math.abs(dev) <= 10) { tone = 'ok'; msg = 'จำนวนต้นที่คาดว่าได้อยู่ภายใน ±10 % ของเป้าหมาย'; }
        else if (dev < 0) { tone = dev < -25 ? 'danger' : 'warn'; msg = 'ได้ต้นน้อยกว่าเป้าหมาย ' + (-dev).toFixed(0) + ' %'; }
        else { tone = dev > 25 ? 'danger' : 'warn'; msg = 'ได้ต้นมากกว่าเป้าหมาย ' + dev.toFixed(0) + ' % — เปลืองเมล็ดและต้นแย่งกันเติบโต'; }
        if (S.mode === 'ground') {
          msg += '<br/>ขับด้วยล้อ: ระยะเมล็ด = πD<sub>w</sub>/(λ<sub>c</sub> i (1−s)) <strong>ไม่ขึ้นกับความเร็วรถ</strong> แต่ขึ้นกับการลื่นไถลของล้อ ' +
            (S.skid > 0 ? '— ล้อไถล ' + S.skid + ' % ทำให้เมล็ดน้อยลง ' + S.skid + ' % ต่อพื้นที่ ชดเชยได้ด้วยการเพิ่มอัตราทดเป็น ' + (S.ratio / (1 - S.skid / 100)).toFixed(2) : '');
        } else {
          msg += '<br/>ขับด้วยมอเตอร์รอบคงที่: x<sub>s</sub> = 60v/(λ<sub>c</sub>n) <strong>แปรตามความเร็วรถ</strong> — ' +
            'ขับเร็วขึ้น 20 % เมล็ดห่างขึ้น 20 % ระบบจริงจึงต้องวัดความเร็ว (GPS/เรดาร์) แล้วปรับรอบตาม (สัปดาห์ที่ 6)';
        }
        note._set(tone, msg);
      }
      update();
    },
  });
})(window.AM);
