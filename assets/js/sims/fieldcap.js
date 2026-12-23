/* =============================================================================
 * sims/fieldcap.js — ความสามารถในการทำงานและประสิทธิภาพเชิงไร่
 * สมการ: Srivastava et al. (2006) สมการ 15.1, 15.3, 15.4 (หน้า 525–526)
 *   C_at = v w / 10                (ha/h)
 *   τ_t = 1 / C_at                  (h/ha)  ,  τ_e = τ_t / K_w
 *   τ_h = (จำนวนเที่ยวต่อ ha) × เวลาเลี้ยวต่อครั้ง   — เที่ยวต่อ ha = 10000 / (L w K_w)
 *   η_f = τ_t / (τ_e + τ_a + τ_h) ,  C_a = C_at η_f
 * ตรวจสอบ: ตัวอย่าง 15.1 (w=9, v=5, τa=5.2 min/ha, เลี้ยว 0) → η_f = 0.72, C_a = 3.24 ha/h
 * ========================================================================== */

(function (AM) {
  'use strict';

  AM.registerSim('fieldcap', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = {
        w: 3.0,      // ความกว้างเครื่อง (m)
        v: 8.0,      // ความเร็ว (km/h)
        Kw: 0.95,    // สัดส่วนความกว้างที่ใช้จริง
        len: 200,    // ความยาวแปลง (m)
        turn: 20,    // เวลาเลี้ยวหัวแปลงต่อครั้ง (s)
        ta: 6,       // เวลาสูญเสียแปรตามพื้นที่ (นาที/ha)
        compare: false,
      };

      var cv = AM.simCanvas(0.62, 'ภาพแปลงจากมุมบน แสดงแนวการทำงาน และแท่งสัดส่วนเวลา');
      var note = AM.note();
      L.stage.appendChild(cv);
      L.stage.appendChild(note);

      var roCat = AM.readout('C<sub>at</sub> เชิงทฤษฎี');
      var roEta = AM.readout('η<sub>f</sub> ประสิทธิภาพเชิงไร่');
      var roCa = AM.readout('C<sub>a</sub> (ha/h)');
      var roRai = AM.readout('ไร่/วัน (8 h)');
      [roCat, roEta, roCa, roRai].forEach(function (r) { L.readouts.appendChild(r); });

      function sl(cfg) { L.controls.appendChild(AM.slider(cfg)); }
      sl({ label: 'ความกว้างเครื่อง w', unit: 'm', min: 0.6, max: 12, step: 0.1, value: S.w,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.w = v; update(); } });
      sl({ label: 'ความเร็ว v', unit: 'km/h', min: 1, max: 15, step: 0.5, value: S.v,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.v = v; update(); } });
      sl({ label: 'ใช้ความกว้างจริง K<sub>w</sub>', unit: '', min: 0.8, max: 1, step: 0.01, value: S.Kw,
        format: function (v) { return v.toFixed(2); }, onInput: function (v) { S.Kw = v; update(); } });
      sl({ label: 'ความยาวแปลง L', unit: 'm', min: 40, max: 800, step: 10, value: S.len,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.len = v; update(); } });
      sl({ label: 'เวลาเลี้ยวหัวแปลง/ครั้ง', unit: 's', min: 0, max: 60, step: 1, value: S.turn,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.turn = v; update(); } });
      sl({ label: 'เวลาเติม/ขนถ่าย τ<sub>a</sub>', unit: 'min/ha', min: 0, max: 20, step: 0.1, value: S.ta,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.ta = v; update(); } });

      var cmpBtn = AM.el('button', {
        type: 'button',
        class: 'w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-brand-400 dark:border-slate-700 dark:text-slate-300',
        text: 'เปรียบเทียบเมื่อกว้าง ×2 : ปิด',
        onclick: function () { S.compare = !S.compare; cmpBtn.textContent = 'เปรียบเทียบเมื่อกว้าง ×2 : ' + (S.compare ? 'เปิด' : 'ปิด'); update(); },
      });
      L.controls.appendChild(cmpBtn);

      /** คำนวณตามสมการ 15.1–15.4 (เวลาเป็นชั่วโมงต่อเฮกตาร์) */
      function solve(w) {
        var Cat = S.v * w / 10;                         // ha/h  (สมการ 15.1, η_f = 1)
        var tt = 1 / Cat;                               // h/ha  (สมการ 15.3)
        var te = tt / S.Kw;                             // h/ha
        var passes = 10000 / (S.len * w * S.Kw);        // เที่ยวต่อ ha
        var th = passes * S.turn / 3600;                // h/ha
        var ta = S.ta / 60;                             // h/ha
        var eta = tt / (te + ta + th);                  // สมการ 15.4
        return { Cat: Cat, tt: tt, te: te, th: th, ta: ta, eta: eta, Ca: Cat * eta, passes: passes };
      }

      var R, R2;
      var c = AM.attachCanvas(cv, function (ctx, W, H) {
        var p = AM.draw.palette();
        // ---- แปลงจากมุมบน ----
        var fx = 18, fy = 40, fw = W * 0.56, fh = H - 84;
        AM.draw.label(ctx, 'มุมบนของแปลง (สเกลตามจริงโดยประมาณ)', fx, 12, { size: 10.5, color: p.sub, weight: '600' });
        ctx.fillStyle = p.soilFill; ctx.fillRect(fx, fy, fw, fh);
        ctx.strokeStyle = p.soil; ctx.lineWidth = 1.5; ctx.strokeRect(fx, fy, fw, fh);
        // แสดงแนวทำงานในพื้นที่ 1 ha ที่ตัดตามความยาวแปลง
        var fieldWidth = 10000 / S.len;                 // ความกว้างที่ทำให้พื้นที่ = 1 ha (m)
        var swath = S.w * S.Kw;
        var n = Math.min(80, Math.ceil(fieldWidth / swath));
        var stripe = fw / Math.max(n, 1);
        for (var i = 0; i < n; i++) {
          ctx.fillStyle = i % 2 ? (p.dark ? 'rgba(165,215,120,.22)' : 'rgba(76,134,34,.18)') : 'transparent';
          ctx.fillRect(fx + i * stripe, fy, stripe, fh);
          // ส่วนเหลื่อมแนว
          if (S.Kw < 1 && stripe > 4) {
            ctx.fillStyle = p.dark ? 'rgba(251,191,36,.35)' : 'rgba(217,119,6,.3)';
            ctx.fillRect(fx + (i + 1) * stripe - stripe * (1 - S.Kw), fy, stripe * (1 - S.Kw), fh);
          }
          // เส้นโค้งเลี้ยวหัวแปลง
          if (stripe > 5 && i < n - 1) {
            ctx.strokeStyle = p.accent2; ctx.lineWidth = 1.2;
            ctx.beginPath();
            var cxx = fx + (i + 1) * stripe, top = i % 2 === 0;
            ctx.arc(cxx, top ? fy : fy + fh, stripe / 2, top ? Math.PI : 0, top ? 2 * Math.PI : Math.PI, !top);
            ctx.stroke();
          }
        }
        AM.draw.dimension(ctx, fx, fy + fh + 12, fx + fw, fy + fh + 12, '1 ha = ' + fieldWidth.toFixed(0) + ' m × ' + S.len + ' m', p.sub);
        AM.draw.label(ctx, n + ' เที่ยว/ha', fx + fw - 4, fy + 12, { align: 'right', size: 10.5, weight: '600', color: p.ink,
          bg: p.dark ? 'rgba(8,15,30,.8)' : 'rgba(255,255,255,.85)' });

        // ---- แท่งสัดส่วนเวลา ----
        var bx = fx + fw + 26, bw = W - bx - 16, by = fy + 6;
        AM.draw.label(ctx, 'เวลาที่ใช้ต่อ 1 ha', bx, 12, { size: 10.5, color: p.sub, weight: '600' });
        function bar(r, y, title) {
          var total = r.te + r.ta + r.th;
          var parts = [
            { v: r.tt, c: p.accent, t: 'ทำงานจริง' },
            { v: r.te - r.tt, c: p.accent2, t: 'เหลื่อมแนว' },
            { v: r.th, c: p.purple, t: 'เลี้ยว' },
            { v: r.ta, c: p.danger, t: 'เติม/ขนถ่าย' },
          ];
          AM.draw.label(ctx, title + ' — ' + (total * 60).toFixed(1) + ' นาที/ha', bx, y - 8, { size: 10, color: p.ink, weight: '600' });
          var x = bx;
          parts.forEach(function (pt) {
            var ww = bw * pt.v / total;
            ctx.fillStyle = pt.c; ctx.fillRect(x, y, Math.max(0, ww), 20);
            x += ww;
          });
          return parts;
        }
        var parts = bar(R, by + 18, 'w = ' + S.w.toFixed(1) + ' m');
        var ly = by + 52;
        if (S.compare) { bar(R2, by + 66, 'w = ' + (2 * S.w).toFixed(1) + ' m'); ly = by + 100; }
        parts.forEach(function (pt, k) {
          ctx.fillStyle = pt.c; ctx.fillRect(bx, ly + k * 16, 10, 10);
          AM.draw.label(ctx, pt.t, bx + 15, ly + k * 16 + 5, { size: 10, color: p.sub });
        });
        // ตัวเลขสรุป
        var sy = ly + 76;
        AM.draw.label(ctx, 'η_f = ' + (R.eta * 100).toFixed(0) + ' %', bx, sy, { size: 15, weight: '700', color: p.accent });
        AM.draw.label(ctx, 'C_a = ' + R.Ca.toFixed(2) + ' ha/h  (' + (R.Ca * 6.25).toFixed(1) + ' ไร่/h)', bx, sy + 20, { size: 11, color: p.ink });
        if (S.compare) {
          AM.draw.label(ctx, 'กว้าง ×2 → งาน ×' + (R2.Ca / R.Ca).toFixed(2), bx, sy + 40, { size: 12, weight: '700', color: p.accent2 });
        }
      }, { animate: false });

      function update() {
        R = solve(S.w);
        R2 = solve(2 * S.w);
        roCat._set(R.Cat.toFixed(2) + ' ha/h');
        roEta._set((R.eta * 100).toFixed(1) + ' %');
        roCa._set(R.Ca.toFixed(2));
        roRai._set((R.Ca * 6.25 * 8).toFixed(0) + ' ไร่');

        var lossShare = 1 - R.eta;
        var msg = 'เวลาที่ไม่ได้ทำงานเต็มหน้า (เหลื่อมแนว + เลี้ยว + เติม/ขนถ่าย) คิดเป็น <strong>' + (lossShare * 100).toFixed(0) +
          ' %</strong> ของเวลาทั้งหมด';
        if (S.compare) {
          msg += ' — ถ้าขยายความกว้างเป็น 2 เท่า งานจะเพิ่มเพียง <strong>' + (R2.Ca / R.Ca).toFixed(2) + ' เท่า</strong>' +
            ' (η<sub>f</sub> ตกจาก ' + (R.eta * 100).toFixed(0) + ' % เหลือ ' + (R2.eta * 100).toFixed(0) + ' %) เพราะ τ<sub>a</sub> ไม่ลดตามขนาดเครื่อง';
        }
        var tone = R.eta >= 0.75 ? 'ok' : R.eta >= 0.6 ? 'info' : R.eta >= 0.45 ? 'warn' : 'danger';
        if (R.eta < 0.45) msg += '<br/><strong>ต่ำกว่าช่วงปกติในตาราง 15.1 มาก</strong> — ควรลดเวลาเติม/ขนถ่ายหรือทำแปลงให้ยาวขึ้นก่อนคิดซื้อเครื่องใหญ่';
        note._set(tone, msg);
        c.redraw();
      }
      update();
    },
  });
})(window.AM);
