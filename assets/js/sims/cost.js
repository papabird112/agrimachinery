/* =============================================================================
 * sims/cost.js — ต้นทุนการใช้เครื่องจักรต่อไร่ เทียบกับค่าจ้างเหมา และจุดคุ้มทุน
 * อ้างอิง Srivastava et al. (2006) หัวข้อ 15.3 หน้า 535–545
 *   I_r = (I_p − I_g)/(1 + I_g)                                   (สมการ 15.10)
 *   C_os = (1 − S_v)[I_r(1+I_r)^L / ((1+I_r)^L − 1)] + K_tis/100    (สมการ 15.9)  K_tis = 2 %
 *   C_rm = P_u RF1 (t/1000)^RF2                                     (สมการ 15.14) ค่าซ่อมสะสมเมื่อใช้งาน t ชั่วโมง
 *   ค่าน้ำมันต่อพื้นที่ = p_L Q_i / C_a                              (สมการ 15.11)
 *   RF1, RF2 และอายุใช้งาน (ชั่วโมง) จากตาราง 15.1 (หน้า 527)
 * ตรวจสอบ: ตัวอย่าง 15.4 — P_u = 100,000, L = 10 ปี, S_v = 0.1, I_p = 6 %, I_g = 3 % → I_r = 2.9 %, C_os = 0.125
 * ราคาเครื่องและอัตราค่าจ้างในชุดค่าตัวอย่างเป็นค่าสมมติเพื่อการเรียน (ปรับได้) ยกเว้นราคาเครื่องปลูก 15,000 บาท จากโจทย์ในสไลด์ KMITL
 * ========================================================================== */

(function (AM) {
  'use strict';

  var PRESET = [
    { label: 'รถเกี่ยวนวดข้าว (ขับเคลื่อนเอง)', Pu: 1800000, life: 10, RF1: 0.14, RF2: 2.1, hLife: 3000, Ca: 4, fuel: 8, labor: 200, custom: 550, A: 1500 },
    { label: 'เครื่องปลูกพ่วงรถไถเดินตาม', Pu: 15000, life: 5, RF1: 0.32, RF2: 2.1, hLife: 1500, Ca: 1.2, fuel: 0.8, labor: 60, custom: 150, A: 150 },
    { label: 'บูมพ่นสารพ่วงแทรกเตอร์', Pu: 180000, life: 8, RF1: 0.41, RF2: 1.3, hLife: 1500, Ca: 12, fuel: 6, labor: 120, custom: 60, A: 2000 },
  ];

  function costAt(S, A) {
    var hYear = A / S.Ca;
    // อายุทางเศรษฐศาสตร์ = อายุที่ตั้ง หรือปีที่ใช้ครบชั่วโมงสึกหรอ (ตาราง 15.1) แล้วแต่อย่างใดถึงก่อน (หัวข้อ 15.3.1.2)
    var life = Math.max(1, Math.min(S.life, S.hLife / hYear));
    var Ir = Math.max(0, (S.Ip - S.Ig) / (1 + S.Ig));                      // สมการ 15.10
    var crf = Ir > 0 ? Ir * Math.pow(1 + Ir, life) / (Math.pow(1 + Ir, life) - 1) : 1 / life;
    var Cos = (1 - S.Sv) * crf + 0.02;                                    // สมการ 15.9
    var Coa = S.Pu * Cos;                                                 // บาท/ปี
    var H = Math.min(hYear * life, S.hLife);                              // ชั่วโมงตลอดอายุ (ไม่เกินอายุสึกหรอ)
    var Crm = S.Pu * S.RF1 * Math.pow(H / 1000, S.RF2);                   // สมการ 15.14
    var repairPerH = H > 0 ? Crm / H : 0;
    var fuelPerH = S.fuel * S.fuelPrice;
    var own = Coa / A;                                                    // บาท/ไร่
    var oper = (fuelPerH + S.labor + repairPerH) / S.Ca;                  // บาท/ไร่ (สมการ 15.11 สำหรับน้ำมัน)
    return { Ir: Ir, Cos: Cos, Coa: Coa, own: own, oper: oper, total: own + oper, repairPerH: repairPerH,
      fuelPerRai: fuelPerH / S.Ca, laborPerRai: S.labor / S.Ca, repairPerRai: repairPerH / S.Ca, hYear: hYear, life: life, wornOut: hYear * S.life > S.hLife };
  }
  /** พื้นที่ต่อปีที่น้อยที่สุดที่ต้นทุนเมื่อซื้อเอง ≤ ค่าจ้างเหมา (สแกนแบบลอการิทึมแล้วแบ่งครึ่ง) — null ถ้าไม่มี */
  function breakEven(S) {
    var prev = 5, found = null;
    for (var i = 0; i <= 400; i++) {
      var a = 5 * Math.pow(10, i / 100);                                  // 5 ถึง 50,000 ไร่/ปี
      if (costAt(S, a).total <= S.custom) { found = a; break; }
      prev = a;
    }
    if (found === null) return null;
    var lo = prev, hi = found;
    for (var k = 0; k < 50; k++) { var mid = (lo + hi) / 2; if (costAt(S, mid).total > S.custom) lo = mid; else hi = mid; }
    return hi;
  }
  AM._cost = { costAt: costAt, breakEven: breakEven };

  AM.registerSim('cost', {
    mount: function (host) {
      var L = AM.simLayout(host);
      var S = Object.assign({ Sv: 0.1, Ip: 0.06, Ig: 0.03, fuelPrice: 32 }, PRESET[0]);
      var sliders = {};
      var cv = AM.simCanvas(0.6, 'กราฟต้นทุนต่อไร่เทียบกับพื้นที่ทำงานต่อปี เส้นค่าจ้างเหมา และจุดคุ้มทุน');
      var note = AM.note();
      L.stage.appendChild(cv); L.stage.appendChild(note);

      var roOwn = AM.readout('ค่าความเป็นเจ้าของ/ปี');
      var roTot = AM.readout('ต้นทุนรวมต่อไร่');
      var roBE = AM.readout('พื้นที่คุ้มทุน (ไร่/ปี)');
      var roH = AM.readout('ชั่วโมงทำงาน/ปี');
      [roOwn, roTot, roBE, roH].forEach(function (r) { L.readouts.appendChild(r); });

      L.controls.appendChild(AM.segmented({
        label: 'ชุดค่าตัวอย่าง', options: PRESET.map(function (p, i) { return { label: p.label.split(' (')[0], value: i }; }),
        onChange: function (v) {
          Object.assign(S, PRESET[v]);
          Object.keys(sliders).forEach(function (k) { sliders[k]._input.value = S[k]; sliders[k]._show(S[k]); });
          update();
        },
      }));
      function sl(key, cfg) {
        cfg.value = S[key];
        cfg.onInput = function (v) { S[key] = v; update(); };
        var s = AM.slider(cfg); sliders[key] = s; L.controls.appendChild(s);
      }
      sl('A', { label: 'พื้นที่ทำงานต่อปี', unit: 'ไร่', min: 20, max: 6000, step: 10, format: function (v) { return v.toFixed(0); } });
      sl('custom', { label: 'ค่าจ้างเหมาในพื้นที่', unit: 'บาท/ไร่', min: 20, max: 1200, step: 10, format: function (v) { return v.toFixed(0); } });
      sl('Pu', { label: 'ราคาซื้อ P<sub>u</sub>', unit: 'บาท', min: 5000, max: 4000000, step: 5000, format: function (v) { return v.toLocaleString('th-TH'); } });
      sl('life', { label: 'อายุใช้งานทางเศรษฐศาสตร์', unit: 'ปี', min: 3, max: 15, step: 1, format: function (v) { return v.toFixed(0); } });
      sl('Ca', { label: 'ความสามารถทำงานจริง C<sub>a</sub>', unit: 'ไร่/h', min: 0.5, max: 20, step: 0.1, format: function (v) { return v.toFixed(1); } });
      sl('fuel', { label: 'อัตราใช้น้ำมัน', unit: 'L/h', min: 0.2, max: 25, step: 0.1, format: function (v) { return v.toFixed(1); } });
      sl('labor', { label: 'ค่าแรงคนขับ/ผู้ช่วย', unit: 'บาท/h', min: 0, max: 500, step: 10, format: function (v) { return v.toFixed(0); } });
      sl('Ip', { label: 'อัตราดอกเบี้ย I<sub>p</sub>', unit: '', min: 0, max: 0.15, step: 0.005, format: function (v) { return (v * 100).toFixed(1) + ' %'; } });

      var R, BE;
      var c = AM.attachCanvas(cv, function (ctx, W, H) {
        var p = AM.draw.palette();
        var box = { x: 58, y: 28, w: W - 80, h: H - 66 };
        var xMax = Math.max(S.A * 2, (BE || 0) * 1.6, 100);
        var tot = [], own = [], ymax = S.custom * 2.2;
        for (var i = 1; i <= 200; i++) {
          var a = xMax * i / 200;
          var q = costAt(S, a);
          tot.push([a, q.total]); own.push([a, q.own]);
        }
        AM.draw.chart(ctx, box, {
          xMin: 0, xMax: xMax, yMin: 0, yMax: ymax, xTicks: 5, yTicks: 4,
          xLabel: 'พื้นที่ทำงานต่อปี (ไร่)', yLabel: 'บาท/ไร่',
          series: [
            { pts: tot, color: p.accent, width: 2.6, label: 'ต้นทุนรวมเมื่อซื้อเครื่องเอง' },
            { pts: own, color: p.sub, width: 1.4, dash: [5, 4], label: 'เฉพาะค่าความเป็นเจ้าของ (∝ 1/A)' },
          ],
          hlines: [{ y: S.custom, color: p.accent2, label: 'ค่าจ้างเหมา ' + S.custom + ' บาท/ไร่' }],
          vlines: BE ? [{ x: BE, color: p.ok, label: 'คุ้มทุน ' + Math.round(BE).toLocaleString('th-TH') + ' ไร่' }] : [],
          marks: [{ x: S.A, y: R.total, color: R.total <= S.custom ? p.ok : p.danger, label: Math.round(R.total) + ' บาท/ไร่' }],
        });
      }, { animate: false });

      function update() {
        R = costAt(S, S.A);
        BE = breakEven(S);
        roOwn._set(AM.fmtBaht(R.Coa));
        roTot._set(AM.fmtBaht(R.total));
        roBE._set(BE ? Math.round(BE).toLocaleString('th-TH') : 'ไม่คุ้มที่ทุกขนาด');
        roH._set(R.hYear.toFixed(0) + ' h');
        var msg = 'ต่อไร่: ความเป็นเจ้าของ ' + R.own.toFixed(0) + ' + น้ำมัน ' + R.fuelPerRai.toFixed(0) + ' + ค่าแรง ' + R.laborPerRai.toFixed(0) +
          ' + ซ่อมบำรุง ' + R.repairPerRai.toFixed(0) + ' = <strong>' + R.total.toFixed(0) + ' บาท/ไร่</strong> (C<sub>os</sub> = ' + R.Cos.toFixed(3) +
          ', I<sub>r</sub> = ' + (R.Ir * 100).toFixed(1) + ' %)';
        var tone;
        if (!BE) { tone = 'danger'; msg += '<br/>ค่าใช้จ่ายผันแปรต่อไร่สูงกว่าค่าจ้างเหมาแล้ว — ซื้อมาใช้เองไม่คุ้มไม่ว่าใช้งานมากเท่าใด'; }
        else if (S.A < BE) { tone = 'warn'; msg += '<br/>พื้นที่ ' + S.A + ' ไร่/ปี <strong>น้อยกว่าจุดคุ้มทุน ' + Math.round(BE) + ' ไร่</strong> — จ้างเหมาถูกกว่า หรือต้องรับจ้างพื้นที่อื่นเพิ่ม'; }
        else { tone = 'ok'; msg += '<br/>พื้นที่เกินจุดคุ้มทุน — ซื้อเครื่องใช้เอง (หรือรับจ้าง) ถูกกว่าจ้างเหมา ' + (S.custom - R.total).toFixed(0) + ' บาท/ไร่'; }
        if (R.wornOut) msg += '<br/>ชั่วโมงใช้งานตลอดอายุเกินอายุสึกหรอในตาราง 15.1 (' + S.hLife + ' h) — เครื่องจะสึกหมดก่อนครบ ' + S.life + ' ปี ต้องวางแผนเปลี่ยนเร็วขึ้น';
        note._set(tone, msg);
        c.redraw();
      }
      update();
    },
  });
})(window.AM);
