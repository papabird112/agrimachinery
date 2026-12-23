/* =============================================================================
 * sims/guidance.js — ความคลาดเคลื่อนของการขับตามแนว: พื้นที่ซ้อนทับ (overlap) กับพื้นที่ตกหล่น (skip)
 * อ้างอิง Srivastava et al. (2006) บทที่ 6
 *   ความคลาดเคลื่อนตำแหน่งแจกแจงแบบปกติ (สมการ 6.1 หน้า 126)
 *   68 % อยู่ใน ±1σ (= RMS), 95 % อยู่ใน ±2σ (2SD) ; RTK แบบ carrier-phase แม่นถึง ~5 cm (หน้า 126)
 *   การนำทางอัตโนมัติช่วยลดการซ้อนทับและการตกหล่นในงานพ่นสาร (หน้า 135)
 * แบบจำลอง: ระยะเลื่อนระหว่างแนว (pass-to-pass) X ~ N(m, σ²) โดย m = ระยะซ้อนทับที่ตั้งใจเผื่อ
 *   E[overlap] = m Φ(m/σ) + σ φ(m/σ) ,  E[skip] = σ φ(m/σ) − m Φ(−m/σ) ,  P(skip) = Φ(−m/σ)
 * ========================================================================== */

(function (AM) {
  'use strict';

  function phi(z) { return Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); }
  /** CDF ของการแจกแจงปกติมาตรฐาน (Abramowitz–Stegun 7.1.26) */
  function Phi(z) {
    var t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
    return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
  }

  function solve(S) {
    var m = S.m / 100, s = Math.max(S.sigma, 0.1) / 100;    // m
    var z = m / s;
    var ov = m * Phi(z) + s * phi(z);
    var sk = s * phi(z) - m * Phi(-z);
    var spacing = S.w - m;                                   // ระยะห่างระหว่างแนวที่วางแผน (m)
    var fOv = ov / spacing, fSk = sk / spacing;
    var ha = S.rai / 6.25;
    return {
      pSkip: Phi(-z), ov: ov, sk: sk, fOv: fOv, fSk: fSk, spacing: spacing,
      waste: fOv * S.cost * ha, missedArea: fSk * S.rai,
    };
  }
  AM._guidance = { solve: solve, Phi: Phi };

  /** ตัวสุ่มที่กำหนดเมล็ดได้ (ให้ภาพเดิมเมื่อวาดซ้ำ) */
  function rng(seed) {
    return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  }
  function gauss(r) { var u = Math.max(r(), 1e-9), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  AM.registerSim('guidance', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = { w: 12, sigma: 15, m: 20, rai: 500, cost: 3000, seed: 7 };
      var cv = AM.simCanvas(0.6, 'ภาพมุมบนของแนวพ่นสารที่คลาดเคลื่อน และกราฟเปอร์เซ็นต์ซ้อนทับกับตกหล่นเทียบกับระยะเผื่อ');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roP = AM.readout('โอกาสตกหล่นต่อรอยต่อ');
      var roOv = AM.readout('พื้นที่ซ้อนทับ');
      var roSk = AM.readout('พื้นที่ตกหล่น');
      var roW = AM.readout('ค่าปัจจัยที่ซ้อนทับ (ต่อ 1 เที่ยวงาน)');
      [roP, roOv, roSk, roW].forEach(function (r) { L.readouts.appendChild(r); });

      var sSig = AM.slider({ label: 'ความคลาดเคลื่อนระหว่างแนว σ', unit: 'cm', min: 1, max: 60, step: 0.5, value: S.sigma,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.sigma = v; update(); } });
      L.controls.appendChild(AM.segmented({
        label: 'ค่าตัวอย่าง',
        options: [{ label: 'RTK (σ≈2.5)', value: 2.5 }, { label: 'σ 15 cm', value: 15 }, { label: 'σ 40 cm', value: 40 }],
        index: 1,
        onChange: function (v) { S.sigma = v; sSig._input.value = v; sSig._show(v); update(); },
      }));
      L.controls.appendChild(sSig);
      L.controls.appendChild(AM.slider({ label: 'ระยะซ้อนทับที่เผื่อไว้ m', unit: 'cm', min: 0, max: 100, step: 1, value: S.m,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.m = v; update(); } }));
      L.controls.appendChild(AM.slider({ label: 'ความกว้างบูม/เครื่องมือ w', unit: 'm', min: 2, max: 30, step: 0.5, value: S.w,
        format: function (v) { return v.toFixed(1); }, onInput: function (v) { S.w = v; update(); } }));
      L.controls.appendChild(AM.slider({ label: 'ค่าปัจจัยการผลิตต่อเที่ยวงาน', unit: 'บาท/ha', min: 200, max: 10000, step: 100, value: S.cost,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.cost = v; update(); } }));
      L.controls.appendChild(AM.slider({ label: 'พื้นที่ที่ทำงาน', unit: 'ไร่', min: 50, max: 5000, step: 50, value: S.rai,
        format: function (v) { return v.toFixed(0); }, onInput: function (v) { S.rai = v; update(); } }));
      L.controls.appendChild(AM.el('button', {
        type: 'button',
        class: 'w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-brand-400 dark:border-slate-700 dark:text-slate-300',
        text: 'สุ่มแนวขับใหม่', onclick: function () { S.seed = Math.floor(Math.random() * 1e6); c.redraw(); },
      }));

      var R;
      var c = AM.attachCanvas(cv, function (ctx, W, H) {
        var p = AM.draw.palette();
        // ---- ภาพมุมบน 8 แนว ----
        var fx = 16, fy = 24, fw = W * 0.46, fh = H - 56;
        AM.draw.label(ctx, 'มุมบน: 8 แนวที่ขับจริง (ตัวอย่างสุ่ม)', fx, 11, { size: 10.5, color: p.sub, weight: '600' });
        ctx.fillStyle = p.soilFill; ctx.fillRect(fx, fy, fw, fh);
        var n = 8, r = rng(S.seed), scale = fw / (n * R.spacing + S.m / 100);
        var edges = [];
        for (var i = 0; i < n; i++) {
          var off = i === 0 ? 0 : gauss(r) * S.sigma / 100;
          var x0 = i * R.spacing + off;
          edges.push([x0, x0 + S.w]);
        }
        edges.forEach(function (e, i) {
          ctx.fillStyle = p.dark ? 'rgba(165,215,120,.35)' : 'rgba(76,134,34,.30)';
          ctx.fillRect(fx + e[0] * scale, fy, S.w * scale, fh);
          if (i > 0) {
            var prev = edges[i - 1][1], cur = e[0];
            if (cur < prev) {             // ซ้อนทับ
              ctx.fillStyle = p.dark ? 'rgba(251,191,36,.75)' : 'rgba(217,119,6,.7)';
              ctx.fillRect(fx + cur * scale, fy, Math.max(1.5, (prev - cur) * scale), fh);
            } else {                      // ตกหล่น
              ctx.fillStyle = p.danger;
              ctx.fillRect(fx + prev * scale, fy, Math.max(2, (cur - prev) * scale), fh);
            }
          }
        });
        ctx.strokeStyle = p.line; ctx.strokeRect(fx, fy, fw, fh);
        ctx.fillStyle = p.accent2; ctx.fillRect(fx, fy + fh + 10, 10, 8);
        AM.draw.label(ctx, 'ซ้อนทับ', fx + 14, fy + fh + 14, { size: 10, color: p.sub });
        ctx.fillStyle = p.danger; ctx.fillRect(fx + 70, fy + fh + 10, 10, 8);
        AM.draw.label(ctx, 'ตกหล่น (ไม่ได้รับสาร/ปุ๋ย)', fx + 84, fy + fh + 14, { size: 10, color: p.sub });

        // ---- กราฟเทียบระยะเผื่อ ----
        var box = { x: fx + fw + 50, y: 28, w: W - (fx + fw + 50) - 14, h: H - 70 };
        var ovs = [], sks = [], yMax = 0;
        for (var mm = 0; mm <= 100; mm += 2) {
          var q = solve({ w: S.w, sigma: S.sigma, m: mm, rai: S.rai, cost: S.cost });
          ovs.push([mm, q.fOv * 100]); sks.push([mm, q.pSkip * 100]);
          yMax = Math.max(yMax, q.fOv * 100);
        }
        AM.draw.chart(ctx, box, {
          xMin: 0, xMax: 100, yMin: 0, yMax: Math.max(10, Math.min(60, yMax * 1.1)), xTicks: 5, yTicks: 4,
          xLabel: 'ระยะเผื่อ m (cm)', yLabel: '%',
          series: [
            { pts: sks, color: p.danger, width: 2.2, label: 'โอกาสตกหล่นต่อรอยต่อ' },
            { pts: ovs, color: p.accent2, width: 2.2, label: 'พื้นที่ซ้อนทับ' },
          ],
          vlines: [{ x: 2 * S.sigma, label: '2σ', color: p.sub }],
          marks: [{ x: S.m, y: R.pSkip * 100, color: p.danger }, { x: S.m, y: R.fOv * 100, color: p.accent2 }],
        });
      }, { animate: false });

      function update() {
        R = solve(S);
        roP._set((R.pSkip * 100).toFixed(1) + ' %');
        roOv._set((R.fOv * 100).toFixed(2) + ' %');
        roSk._set((R.fSk * 100).toFixed(2) + ' %');
        roW._set(AM.fmtBaht(R.waste));
        var ratio = S.m / S.sigma, msg, tone;
        if (ratio < 1) {
          tone = 'danger';
          msg = 'ระยะเผื่อน้อยกว่า 1σ — รอยต่อเกือบ ' + (R.pSkip * 100).toFixed(0) + ' % จะมีแถบที่ไม่ได้รับสาร ' +
            'ในงานพ่นยาฆ่าหญ้า แถบนี้จะกลายเป็นแนววัชพืชที่เห็นชัดทั้งแปลง';
        } else if (ratio < 2) {
          tone = 'warn';
          msg = 'ระยะเผื่อ ' + ratio.toFixed(1) + 'σ — ยังตกหล่น ' + (R.pSkip * 100).toFixed(1) + ' % ของรอยต่อ ' +
            'ถ้าเผื่อถึง 2σ (ระดับความเชื่อมั่น 2SD ของหนังสือ) โอกาสตกหล่นเหลือ ≈ 2.3 %';
        } else {
          tone = 'ok';
          msg = 'ระยะเผื่อ ≥ 2σ ตกหล่นเหลือ ' + (R.pSkip * 100).toFixed(1) + ' % แต่จ่ายค่าซ้อนทับ ' + (R.fOv * 100).toFixed(1) +
            ' % ของปัจจัยการผลิต = ' + AM.fmtBaht(R.waste) + ' ต่อการทำงาน 1 เที่ยวทั้งพื้นที่ — ระบบนำทางที่แม่นขึ้น (σ เล็กลง) ลดได้ทั้งสองอย่างพร้อมกัน';
        }
        note._set(tone, msg);
        c.redraw();
      }
      update();
    },
  });
})(window.AM);
