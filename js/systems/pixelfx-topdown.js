(function (RPG) {
  'use strict';

  // 俯視角／3/4 立體視角（Top-Down ARPG）專用 PixelFX 程序化特效模組庫
  // 直接建構於 patch-gg/pixelfx Core（雙緩衝 color + light、4x4 Bayer 抖動、p.disc 真半透明煙霧、確定性 Rng）
  // 徹底解決 2.5D 橫向視角特效在 360° 轉向翻轉（如向左重擊倒置）與圓形範圍被壓扁的問題

  function buildTopDownModules(lib) {
    const C = lib.core;
    const {
      fit, hex, mix, scale, clamp, smooth, ease, lerp,
      Rng, rng, rand, tileNoise, TAU, WHITE, sparkle, flare, band
    } = C;

    const DUST_C = hex('#9a8f88');
    const SMOKE_C = hex('#524c5c');
    const SOOT_C = hex('#14101a');
    const CRACK_DARK = hex('#181320');

    // 共用：俯視角圓形地面焦痕與放射裂紋
    function drawRadialCracks(p, R, radius, branches, hotCol, coolCol, alpha, tHeat) {
      for (let i = 0; i < branches; i++) {
        const a0 = (TAU * i) / branches + R.range(-0.22, 0.22);
        const len = radius * R.range(0.55, 0.96);
        let x = Math.cos(a0) * 3, y = Math.sin(a0) * 3;
        let a = a0;
        const segs = 5;
        for (let s = 1; s <= segs; s++) {
          a += R.range(-0.32, 0.32);
          const step = len / segs;
          const nx = x + Math.cos(a) * step;
          const ny = y + Math.sin(a) * step;
          const u = s / segs;
          p.line(x, y, nx, ny, tHeat > 0.15 ? mix(coolCol, hotCol, tHeat * (1 - u * 0.5)) : coolCol, alpha * (1 - u * 0.3));
          if (tHeat > 0.2 && s <= 3) {
            p.glow(nx, ny, 5, hotCol, 0.28 * tHeat * alpha);
          }
          x = nx; y = ny;
        }
      }
    }

    // 1. 俯視角 360° 輕斬（普攻 1-2 段）：完全以角色為中心沿任意角度揮砍，正反手對稱、絕不上下倒置
    const tdSwordSlash = {
      meta: {
        name: 'Top-Down Sword Slash',
        duration: 0.42,
        loop: false,
        options: {
          palette: ['#3b1c06', '#92400e', '#f59e0b', '#fde047', '#fef9c3', '#ffffff'],
          radius: 34,
          seed: 3
        }
      },
      create(o) {
        const pal = fit(o.palette, 6);
        const rad = o.radius || 34;
        const R = new Rng(o.seed || 3);
        const dir = o.flip ? -1 : 1; // 連擊 1 段順時針、2 段逆時針（永遠不翻轉 Y 軸！）
        const sparks = [];
        for (let i = 0; i < 14; i++) {
          const a = R.range(-1.15, 1.15);
          const rr = rad * R.range(0.72, 1.05);
          const sp = R.range(45, 135);
          const ta = a + dir * 1.15 + R.range(-0.35, 0.35);
          sparks.push({
            x: Math.cos(a) * rr,
            y: Math.sin(a) * rr,
            vx: Math.cos(ta) * sp,
            vy: Math.sin(ta) * sp,
            born: R.range(0.02, 0.10),
            life: R.range(0.14, 0.28),
            c: R.pick([pal[5], pal[4], pal[3], pal[2]])
          });
        }
        return {
          draw(p, t) {
            // 解除 Painter.place 的 flip，統一由 dir 控制順／逆時針，避免任意角度翻轉異常
            const savedFx = p.fx;
            p.fx = 1;
            const sw = ease.outCubic(clamp(t / 0.11));
            const fade = 1 - smooth(0.12, 0.40, t);
            if (fade > 0.01) {
              const span = 2.25;
              const startA = -dir * 1.15;
              const headA = startA + dir * span * sw;
              const tailLag = Math.min(span * 0.92, span * sw * (1 - smooth(0.08, 0.34, t) * 0.72));
              const maxW = (rad * 0.34) * (1 - smooth(0.10, 0.36, t) * 0.55);
              const box = rad + 6;

              p.shade(-box, -box, box, box, (x, y, out) => {
                const r = Math.hypot(x, y);
                if (r > rad + 1.5 || r < rad - maxW - 3) return;
                const a = Math.atan2(y, x);
                let behind = dir * (headA - a);
                while (behind < -Math.PI) behind += TAU;
                while (behind > Math.PI) behind -= TAU;
                if (behind < 0 || behind > tailLag) return;

                const u = 1 - behind / Math.max(0.05, tailLag); // 1 = 刀鋒前沿, 0 = 刀尾
                const wHere = maxW * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.5)), 0.58);
                if (wHere < 0.45) return;
                const q = (rad - r) / wHere; // 0 = 外緣利刃, 1 = 內側
                if (q < 0 || q > 1) return;

                // 外緣白熱利刃，向內與向尾部冷卻
                const heat = (1 - q * 0.82) * (0.45 + 0.55 * u) * (0.4 + 0.6 * fade);
                const ci = clamp(Math.floor(heat * 6.2), 0, 5);
                out.c = (q < 0.18 && u > 0.45 && t < 0.16) ? WHITE : pal[ci];
                out.a = Math.min(1, u * 1.8) * fade;
                if (q < 0.32 && u > 0.35) {
                  out.l = pal[4];
                  out.k = 0.26 * u * fade;
                }
              });

              // 刀鋒光帶與前端閃星
              for (let s = 0; s <= 10; s++) {
                const u = s / 10;
                const a = headA - dir * tailLag * (1 - u);
                const gx = Math.cos(a) * (rad - maxW * 0.25);
                const gy = Math.sin(a) * (rad - maxW * 0.25);
                p.glow(gx, gy, 7 + maxW * 0.5, pal[3], 0.22 * u * fade);
              }
              if (t < 0.18) {
                const tx = Math.cos(headA) * rad, ty = Math.sin(headA) * rad;
                sparkle(p, tx, ty, Math.round(7 * (1 - t / 0.18)) + 2, WHITE, pal[3]);
                p.glow(tx, ty, 14, pal[4], 0.55 * (1 - t / 0.18));
              }
            }

            // 切線飛濺火花（帶空氣阻力）
            for (const sp of sparks) {
              const age = t - sp.born;
              if (age < 0 || age > sp.life) continue;
              const u = age / sp.life;
              const drag = (1 - Math.exp(-5.5 * age)) / 5.5;
              const sx = sp.x + sp.vx * drag;
              const sy = sp.y + sp.vy * drag;
              const spd = Math.exp(-5.5 * age);
              const lx = sx - sp.vx * spd * 0.022;
              const ly = sy - sp.vy * spd * 0.022;
              p.line(lx, ly, sx, sy, u < 0.35 ? WHITE : sp.c, 1 - u);
              p.glow(sx, sy, 3.5, sp.c, 0.38 * (1 - u));
            }
            p.fx = savedFx;
          }
        };
      }
    };

    // 2. 俯視角 360° 重擊第 3 段（揮擊＋前方地面 360° 烈焰砸地裂紋震波）：任意朝向皆自然立體、絕不倒置
    const tdHeavyCleave = {
      meta: {
        name: 'Top-Down Heavy Cleave & Ground Slam',
        duration: 0.92,
        loop: false,
        options: {
          palette: ['#280908', '#6b140e', '#c92a14', '#f97316', '#facc15', '#fef08a', '#ffffff'],
          reach: 38,
          seed: 5
        }
      },
      create(o) {
        const pal = fit(o.palette, 7);
        const reach = o.reach || 38;
        const R = new Rng(o.seed || 5);
        const impactX = reach * 0.72; // 在局部 +X 前方（隨 angle 旋轉至玩家面朝的任意方向）
        const crackSeed = o.seed || 5;
        const rocks = [];
        for (let i = 0; i < 14; i++) {
          const a = R.range(0, TAU);
          const sp = R.range(48, 125);
          rocks.push({
            a, sp,
            sz: R.range(1.2, 2.5),
            life: R.range(0.35, 0.72),
            c: R.pick([pal[2], pal[3], pal[4], DUST_C]),
            ember: R.chance(0.55)
          });
        }
        const puffs = [];
        for (let i = 0; i < 10; i++) {
          const a = (TAU * i) / 10 + R.range(-0.2, 0.2);
          puffs.push({ a, sp: R.range(26, 56), r0: R.range(4, 7), life: R.range(0.35, 0.65) });
        }

        return {
          draw(p, t) {
            const savedFx = p.fx;
            p.fx = 1;
            const HIT = 0.08;

            // Phase 1：厚重烈焰大弧度揮斬（0..0.28s）
            if (t < 0.28) {
              const sw = ease.outQuad(clamp(t / 0.10));
              const fade = 1 - smooth(0.10, 0.28, t);
              const span = 2.65;
              const headA = -1.32 + span * sw;
              const tail = Math.min(span * 0.95, span * sw * (1 - smooth(0.08, 0.26, t) * 0.6));
              const maxW = reach * 0.42;
              const B = reach + 6;
              p.shade(-B, -B, B, B, (x, y, out) => {
                const r = Math.hypot(x, y);
                if (r > reach + 2 || r < reach - maxW - 2) return;
                let behind = headA - Math.atan2(y, x);
                while (behind < -Math.PI) behind += TAU;
                while (behind > Math.PI) behind -= TAU;
                if (behind < 0 || behind > tail) return;
                const u = 1 - behind / Math.max(0.05, tail);
                const wHere = maxW * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.4)), 0.55);
                if (wHere < 0.5) return;
                const q = (reach - r) / wHere;
                if (q < 0 || q > 1) return;
                const heat = (1 - q * 0.78) * (0.45 + 0.55 * u) * fade;
                out.c = (q < 0.22 && u > 0.4 && t < 0.14) ? WHITE : pal[clamp(Math.floor(heat * 7), 0, 6)];
                out.a = Math.min(1, u * 1.6) * fade;
                if (q < 0.4) { out.l = pal[4]; out.k = 0.35 * u * fade; }
              });
            }

            // Phase 2：前方地面 360° 砸地裂紋、震波、半透明煙塵與飛石（0.07s..0.92s）
            if (t >= HIT) {
              const dt = t - HIT;
              const impFade = 1 - smooth(0.45, 0.84, dt);
              const heat = 1 - smooth(0.05, 0.58, dt);

              // 1) 砸地瞬間白閃＋圓形衝擊環
              if (dt < 0.18) {
                const k = 1 - dt / 0.18;
                const rr = 6 + ease.outCubic(dt / 0.18) * (reach * 0.75);
                p.ring(impactX, 0, rr, 2.5 * k + 0.8, dt < 0.05 ? WHITE : pal[5], k);
                p.glow(impactX, 0, rr * 1.4, pal[4], 0.75 * k);
                if (dt < 0.09) sparkle(p, impactX, 0, Math.round(11 * k) + 3, WHITE, pal[4]);
              }

              // 2) 360° 放射裂地灼熱縫（繞 impactX 呈完整圓形，絕無橫向地面線）
              if (impFade > 0.02) {
                const crackR = new Rng(crackSeed + 77);
                p.disc(impactX, 0, reach * 0.52, SOOT_C, 0.32 * impFade);
                // 暫時以 impactX 繪製裂紋
                const ox = impactX;
                for (let i = 0; i < 7; i++) {
                  const a0 = (TAU * i) / 7 + crackR.range(-0.2, 0.2);
                  const len = reach * 0.62 * crackR.range(0.65, 1.0);
                  let x = ox + Math.cos(a0) * 2, y = Math.sin(a0) * 2, a = a0;
                  for (let s = 1; s <= 4; s++) {
                    a += crackR.range(-0.35, 0.35);
                    const nx = x + Math.cos(a) * (len / 4), ny = y + Math.sin(a) * (len / 4);
                    const col = heat > 0.2 ? mix(CRACK_DARK, pal[4], heat * (1 - s * 0.18)) : CRACK_DARK;
                    p.line(x, y, nx, ny, col, impFade);
                    if (heat > 0.25 && s <= 2) p.glow(nx, ny, 5, pal[3], 0.32 * heat);
                    x = nx; y = ny;
                  }
                }
              }

              // 3) 360° 翻滾半透明塵煙（p.disc）
              for (const pf of puffs) {
                if (dt > pf.life) continue;
                const u = dt / pf.life;
                const d = (1 - Math.exp(-4.5 * dt)) / 4.5 * pf.sp;
                const px = impactX + Math.cos(pf.a) * d;
                const py = Math.sin(pf.a) * d;
                const r = pf.r0 * (0.7 + u * 1.15);
                const a = Math.min(1, u * 6) * (1 - u) * 0.48;
                p.disc(px, py, r, mix(SMOKE_C, pal[3], Math.max(0, 0.45 - u)), a);
              }

              // 4) 360° 四散火星與碎石
              for (const rk of rocks) {
                if (dt > rk.life) continue;
                const u = dt / rk.life;
                const d = (1 - Math.exp(-4.2 * dt)) / 4.2 * rk.sp;
                const rx = impactX + Math.cos(rk.a) * d;
                const ry = Math.sin(rk.a) * d;
                if (rk.ember) {
                  p.dot(rx, ry, u < 0.4 ? pal[5] : pal[3], 1 - u);
                  p.glow(rx, ry, 4, pal[3], 0.45 * (1 - u));
                } else {
                  p.circle(rx, ry, rk.sz * (1 - u * 0.4), rk.c, 1 - u * 0.7);
                }
              }
            }
            p.fx = savedFx;
          }
        };
      }
    };

    // 3. 俯視角 360° 圓形旋風斬（Whirlwind）：完整正圓雙層旋刃氣流（非 2.5D 壓扁橢圓）
    const tdSpinSlash = {
      meta: {
        name: 'Top-Down Spin Slash',
        duration: 0.56,
        loop: false,
        options: {
          palette: ['#0c2d48', '#0369a1', '#38bdf8', '#7dd3fc', '#e0f2fe', '#ffffff'],
          radius: 48,
          seed: 3
        }
      },
      create(o) {
        const pal = fit(o.palette, 6);
        const rad = o.radius || 48;
        const R = new Rng(o.seed || 3);
        const sparks = [];
        for (let i = 0; i < 20; i++) {
          const a = (TAU * i) / 20 + R.range(-0.15, 0.15);
          sparks.push({
            a,
            r0: rad * R.range(0.75, 1.02),
            sp: R.range(40, 110),
            born: R.range(0.02, 0.22),
            life: R.range(0.18, 0.34),
            c: R.pick([pal[5], pal[4], pal[3], hex('#fde047')])
          });
        }
        return {
          draw(p, t) {
            const fade = 1 - smooth(0.28, 0.55, t);
            const rot = t * 21.0;
            if (fade > 0.02) {
              const B = rad + 6;
              const innerMin = rad * 0.44;
              p.shade(-B, -B, B, B, (x, y, out) => {
                const r = Math.hypot(x, y);
                if (r > rad + 1.5 || r < innerMin) return;
                const a = Math.atan2(y, x);
                const q = (r - innerMin) / (rad - innerMin); // 0 內 -> 1 外緣
                // 兩道交錯高速旋刃弧
                const s1 = Math.sin(a * 2 - rot + q * 1.1);
                const s2 = Math.sin(a * 2 - rot - 1.9 + q * 0.7);
                const blade = Math.max(s1, s2 * 0.78);
                if (blade < -0.05) return;
                const intensity = (0.35 + 0.65 * q) * (0.45 + 0.55 * blade) * fade;
                if (intensity < 0.12) return;
                const isRim = q > 0.86 && blade > 0.35;
                out.c = (isRim && t < 0.30) ? WHITE : pal[clamp(Math.floor(intensity * 6.4), 0, 5)];
                out.a = Math.min(1, (blade + 0.15) * 1.45) * fade;
                if (q > 0.72 && blade > 0.3) {
                  out.l = pal[3];
                  out.k = 0.28 * fade;
                }
              });

              // 兩端刀尖閃光
              for (let k = 0; k < 2; k++) {
                const ta = rot * 0.5 + k * Math.PI;
                const tx = Math.cos(ta) * rad, ty = Math.sin(ta) * rad;
                p.glow(tx, ty, 12, pal[3], 0.45 * fade);
                if (t < 0.32) sparkle(p, tx, ty, 5, WHITE, pal[3]);
              }
              // 關閉白閃環
              if (t > 0.12 && t < 0.24) {
                const fk = 1 - Math.abs(t - 0.18) / 0.06;
                p.ring(0, 0, rad, 1.5, WHITE, 0.75 * fk);
              }
            }
            // 切線離心火花
            for (const sp of sparks) {
              const age = t - sp.born;
              if (age < 0 || age > sp.life) continue;
              const u = age / sp.life;
              const d = (1 - Math.exp(-4.5 * age)) / 4.5 * sp.sp;
              const ta = sp.a + 1.1;
              const sx = Math.cos(sp.a) * sp.r0 + Math.cos(ta) * d;
              const sy = Math.sin(sp.a) * sp.r0 + Math.sin(ta) * d;
              const lx = sx - Math.cos(ta) * (4 * (1 - u));
              const ly = sy - Math.sin(ta) * (4 * (1 - u));
              p.line(lx, ly, sx, sy, u < 0.35 ? WHITE : sp.c, 1 - u);
              p.glow(sx, sy, 3.5, sp.c, 0.35 * (1 - u));
            }
          }
        };
      }
    };

    // 4. 俯視角 360° 冰霜新星／絕對零度（完整正圓冰晶陣＋六芒雪花陣＋3/4 立體放射冰稜＋飄雪融解）
    const tdFrostNova = {
      meta: {
        name: 'Top-Down Frost Nova',
        duration: 2.2,
        loop: false,
        options: {
          palette: ['#0a1936', '#113a73', '#0284c7', '#38bdf8', '#7dd3fc', '#dcfbff', '#ffffff'],
          reach: 58,
          charge: 0.06,
          seed: 4
        }
      },
      create(o) {
        const pal = fit(o.palette, 7);
        const reach = o.reach || 58;
        const CHARGE = o.charge !== undefined ? o.charge : 0.06;
        const R = new Rng(o.seed || 4);

        // 雙圈 360° 放射立體冰晶（內圈粗高、外圈密銳，每個晶體帶真實 3/4 立體雙面高光與放射傾斜）
        const crystals = [];
        const rings = [
          { n: 8, rMin: 0.34, rMax: 0.54, lenMin: 12, lenMax: 18, wMin: 3.2, wMax: 4.8, delay: 0.02 },
          { n: 14, rMin: 0.68, rMax: 0.94, lenMin: 9, lenMax: 15, wMin: 2.4, wMax: 3.8, delay: 0.10 }
        ];
        for (const rg of rings) {
          for (let i = 0; i < rg.n; i++) {
            const a = (TAU * i) / rg.n + R.range(-0.14, 0.14);
            const dist = reach * R.range(rg.rMin, rg.rMax);
            crystals.push({
              x: Math.cos(a) * dist,
              y: Math.sin(a) * dist,
              a,
              len: R.range(rg.lenMin, rg.lenMax),
              w: R.range(rg.wMin, rg.wMax),
              delay: rg.delay + R.range(0, 0.08),
              glintAt: R.range(0.35, 1.25)
            });
          }
        }
        // 飄雪與冰霧微粒
        const flakes = [];
        for (let i = 0; i < 24; i++) {
          const a = R.range(0, TAU);
          const dist = reach * R.range(0.2, 1.05);
          flakes.push({
            x: Math.cos(a) * dist,
            y: Math.sin(a) * dist,
            vx: Math.cos(a) * R.range(8, 28),
            vy: Math.sin(a) * R.range(8, 28) - R.range(6, 16),
            born: CHARGE + R.range(0, 0.25),
            life: R.range(0.7, 1.5),
            big: R.chance(0.35)
          });
        }

        function drawCrystal3D(p, cx, cy, a, len, w, grow, melt, glint) {
          if (grow <= 0.02 || melt <= 0.02) return;
          const L = len * grow * melt;
          const W = w * (0.65 + 0.35 * grow) * melt;
          // 3/4 立體方向：沿外輻射方向並略帶向上 (-y) 抬升感，讓俯視角下有真實 3D 結晶錐體感
          const dx = Math.cos(a) * 0.72;
          const dy = Math.sin(a) * 0.72 - 0.58;
          const nl = Math.hypot(dx, dy) || 1;
          const ux = dx / nl, uy = dy / nl;
          const px = -uy, py = ux;
          const tipX = cx + ux * L, tipY = cy + uy * L;
          const midX = cx + ux * (L * 0.32), midY = cy + uy * (L * 0.32);

          // 底部冰影
          p.disc(cx, cy, W * 0.95, pal[1], 0.38 * melt);

          // 逐段掃描雙棱面（亮面／暗面＋白色脊線）
          const steps = Math.max(4, Math.ceil(L * 1.4));
          for (let s = 0; s <= steps; s++) {
            const u = s / steps; // 0 根部 -> 1 尖端
            const halfW = W * (u < 0.25 ? (0.5 + u * 2) : (1 - (u - 0.25) / 0.75));
            const bx = cx + ux * (L * u), by = cy + uy * (L * u);
            const nw = Math.ceil(halfW);
            for (let k = -nw; k <= nw; k++) {
              const x = bx + px * k, y = by + py * k;
              let col;
              if (Math.abs(k) === nw) col = pal[1]; // 深藍外框
              else if (k === 0) col = (glint > 0.5 || u > 0.75) ? WHITE : pal[5]; // 中央亮脊
              else if (k < 0) col = u > 0.5 ? pal[5] : pal[4]; // 受光亮面
              else col = u > 0.55 ? pal[3] : pal[2]; // 背光暗面
              p.dot(x, y, col, melt);
            }
          }
          p.px(tipX, tipY, WHITE);
          p.glow(midX, midY, W * 2.2, pal[3], 0.26 * melt * (1 + glint));
          if (glint > 0.55) sparkle(p, tipX, tipY, 4, WHITE, pal[4]);
        }

        return {
          drawBack(p, t) {
            if (t < CHARGE) {
              // 蓄能階段：旋轉六芒雪花陣
              const u = t / Math.max(0.01, CHARGE);
              const r = reach * (0.25 + 0.75 * ease.outQuad(u));
              p.ring(0, 0, r, 1.5, pal[4], 0.75 * u);
              const rot = t * 3.5;
              for (let i = 0; i < 6; i++) {
                const a = rot + (TAU * i) / 6;
                p.line(0, 0, Math.cos(a) * r, Math.sin(a) * r, pal[5], 0.65 * u);
              }
              p.glow(0, 0, r * 0.9, pal[3], 0.35 * u);
              return;
            }
            const dt = t - CHARGE;
            const groundFade = 1 - smooth(1.25, 2.05, dt);
            if (groundFade <= 0.01) return;
            const waveR = reach * ease.outCubic(clamp(dt / 0.24));

            // 地面半透明霜凍圓盤＋六芒冰紋＋外緣霜圈
            p.disc(0, 0, waveR, pal[2], 0.22 * groundFade);
            p.ring(0, 0, waveR, 2.2, dt < 0.14 ? WHITE : pal[4], 0.85 * groundFade);
            if (dt < 0.35) {
              const r2 = reach * ease.outQuad(dt / 0.35);
              p.ring(0, 0, r2, 1.4, pal[5], (1 - dt / 0.35) * 0.7);
            }
            for (let i = 0; i < 6; i++) {
              const a = (TAU * i) / 6 + 0.15;
              const x1 = Math.cos(a) * waveR * 0.92, y1 = Math.sin(a) * waveR * 0.92;
              p.line(0, 0, x1, y1, pal[4], 0.45 * groundFade);
              // 雪花側枝
              const mx = x1 * 0.58, my = y1 * 0.58;
              p.line(mx, my, mx + Math.cos(a + 0.6) * waveR * 0.2, my + Math.sin(a + 0.6) * waveR * 0.2, pal[5], 0.38 * groundFade);
              p.line(mx, my, mx + Math.cos(a - 0.6) * waveR * 0.2, my + Math.sin(a - 0.6) * waveR * 0.2, pal[5], 0.38 * groundFade);
            }
            p.glow(0, 0, waveR * 1.15, pal[3], 0.32 * groundFade);
          },
          draw(p, t) {
            if (t < CHARGE) return;
            const dt = t - CHARGE;
            if (dt < 0.10) {
              const fk = 1 - dt / 0.10;
              p.glow(0, 0, reach * 1.1, WHITE, 0.55 * fk);
            }
            // 依 Y 排序繪製 360° 環狀立體冰晶（近景蓋遠景，呈現真實 3D 層次）
            const sorted = crystals.slice().sort((a, b) => a.y - b.y);
            for (const cr of sorted) {
              const ct = dt - cr.delay;
              if (ct < 0) continue;
              const grow = ease.outBack(clamp(ct / 0.12));
              const melt = 1 - smooth(1.2, 1.95, ct);
              const glint = Math.max(0, 1 - Math.abs(ct - cr.glintAt) / 0.12);
              drawCrystal3D(p, cr.x, cr.y, cr.a, cr.len, cr.w, Math.min(1.12, grow), melt, glint);
            }
            // 飄浮六芒雪花與寒霧微粒
            for (const fl of flakes) {
              const age = t - fl.born;
              if (age < 0 || age > fl.life) continue;
              const u = age / fl.life;
              const fx = fl.x + fl.vx * age * (1 - u * 0.4);
              const fy = fl.y + fl.vy * age * (1 - u * 0.4);
              if (fl.big) {
                sparkle(p, fx, fy, 3, u < 0.5 ? WHITE : pal[5], pal[4]);
              } else {
                p.dot(fx, fy, pal[5], 1 - u);
              }
              p.glow(fx, fy, 4, pal[4], 0.25 * (1 - u));
            }
          }
        };
      }
    };

    // 5. 俯視角 360° 碎冰斬／碎冰巨爆（全方向放射炸裂冰晶碎片與寒霧）
    const tdIceShatter = {
      meta: {
        name: 'Top-Down Ice Shatter',
        duration: 1.05,
        loop: false,
        options: {
          palette: ['#0a1936', '#113a73', '#0284c7', '#38bdf8', '#7dd3fc', '#dcfbff', '#ffffff'],
          radius: 42,
          seed: 6
        }
      },
      create(o) {
        const pal = fit(o.palette, 7);
        const rad = o.radius || 42;
        const R = new Rng(o.seed || 6);
        const shards = [];
        for (let i = 0; i < 18; i++) {
          const a = (TAU * i) / 18 + R.range(-0.18, 0.18);
          shards.push({
            a,
            sp: R.range(55, 165),
            len: R.range(3.5, 7.5),
            rot0: R.range(0, TAU),
            rotV: R.sign() * R.range(8, 18),
            life: R.range(0.45, 0.95),
            c1: R.pick([WHITE, pal[5], pal[4]]),
            c2: R.pick([pal[3], pal[2]])
          });
        }
        return {
          draw(p, t) {
            if (t < 0.18) {
              const k = 1 - t / 0.18;
              const r = 4 + ease.outCubic(t / 0.18) * rad;
              p.ring(0, 0, r, 2.2 * k + 0.6, t < 0.06 ? WHITE : pal[5], k);
              sparkle(p, 0, 0, Math.round(12 * k) + 3, WHITE, pal[4]);
              p.glow(0, 0, rad * 1.1, pal[4], 0.75 * k);
            }
            if (t < 0.55) {
              const u = t / 0.55;
              p.disc(0, 0, rad * (0.25 + u * 0.55), pal[5], (1 - u) * 0.25);
            }
            for (const sh of shards) {
              if (t > sh.life) continue;
              const u = t / sh.life;
              const d = (1 - Math.exp(-3.8 * t)) / 3.8 * sh.sp;
              const sx = Math.cos(sh.a) * d;
              const sy = Math.sin(sh.a) * d;
              const ra = sh.rot0 + sh.rotV * t;
              const hl = sh.len * (1.2 - u * 0.4) * 0.55;
              const ca = Math.cos(ra), sa = Math.sin(ra);
              // 粗立體菱面冰片（白熱脊＋亮面＋深藍邊）
              p.line(sx - ca * hl, sy - sa * hl, sx + ca * hl, sy + sa * hl, WHITE, 1 - u * 0.75);
              p.line(sx - ca * hl + sa, sy - sa * hl - ca, sx + ca * hl + sa, sy + sa * hl - ca, sh.c1, 1 - u * 0.85);
              p.line(sx - ca * hl - sa, sy - sa * hl + ca, sx + ca * hl - sa, sy + sa * hl + ca, sh.c2, 1 - u);
              if (u < 0.7) p.glow(sx, sy, 6, pal[4], 0.36 * (1 - u));
            }
          }
        };
      }
    };

    // 6. 俯視角 360° 熔岩炎環／火環爆發（正圓擴散烈焰舌＋焦痕＋翻滾煙霧＋火星）
    const tdFireRing = {
      meta: {
        name: 'Top-Down Fire Ring',
        duration: 1.75,
        loop: false,
        options: {
          palette: ['#280908', '#6b140e', '#c92a14', '#f97316', '#facc15', '#fef08a', '#ffffff'],
          reach: 66,
          seed: 7
        }
      },
      create(o) {
        const pal = fit(o.palette, 7);
        const reach = o.reach || 66;
        const R = new Rng(o.seed || 7);
        const tongues = [];
        const N = 36;
        for (let i = 0; i < N; i++) {
          const a = (TAU * i) / N + R.range(-0.08, 0.08);
          tongues.push({
            a,
            rScale: R.range(0.84, 1.04),
            hMax: R.range(13, 22),
            wMax: R.range(5.2, 8.2),
            phase: R.range(0, TAU),
            delay: R.range(0, 0.07)
          });
        }
        const embers = [];
        for (let i = 0; i < 26; i++) {
          const a = R.range(0, TAU);
          embers.push({
            a,
            r0: reach * R.range(0.25, 0.95),
            sp: R.range(24, 72),
            rise: R.range(12, 34),
            born: R.range(0.05, 0.35),
            life: R.range(0.55, 1.25),
            c: R.pick([pal[6], pal[5], pal[4], pal[3]])
          });
        }
        return {
          drawBack(p, t) {
            const fade = 1 - smooth(0.85, 1.70, t);
            if (fade <= 0.01) return;
            const ringR = reach * ease.outCubic(clamp(t / 0.32));
            const heat = 1 - smooth(0.15, 1.2, t);
            p.disc(0, 0, ringR * 0.96, SOOT_C, 0.28 * fade);
            p.ring(0, 0, ringR, 3.0, t < 0.12 ? WHITE : pal[4], 0.85 * fade);
            if (heat > 0.1) {
              const rCr = new Rng((o.seed || 7) + 19);
              drawRadialCracks(p, rCr, ringR * 0.85, 8, pal[4], pal[1], 0.75 * fade, heat);
            }
            p.glow(0, 0, ringR * 1.15, pal[3], 0.38 * fade);
          },
          draw(p, t) {
            const ringProgress = ease.outCubic(clamp(t / 0.32));
            const ringR = reach * ringProgress;
            const burnLife = 1 - smooth(0.45, 1.35, t);

            if (t < 0.14) {
              const fk = 1 - t / 0.14;
              p.ring(0, 0, ringR, 3.5 * fk + 1, WHITE, fk);
              p.glow(0, 0, reach * 1.1, pal[5], 0.7 * fk);
            }

            // 沿 360° 圓周燃起帶 3/4 立體高度的火焰舌（外擴＋向上躍動）
            if (burnLife > 0.02) {
              const sorted = tongues.slice().sort((a, b) => Math.sin(a.a) - Math.sin(b.a));
              for (const tg of sorted) {
                const lt = t - tg.delay;
                if (lt < 0) continue;
                const rr = ringR * tg.rScale;
                const bx = Math.cos(tg.a) * rr;
                const by = Math.sin(tg.a) * rr;
                const flick = 0.75 + 0.25 * Math.sin(t * 22 + tg.phase);
                const h = tg.hMax * flick * Math.min(1, lt / 0.09) * burnLife;
                const w = tg.wMax * burnLife;

                // 3 層立體躍動火舌（底部深紅橘擴散 -> 中段金橘 -> 上竄尖端金黃＋核心白熱）
                const sway = Math.sin(t * 16 + tg.phase) * 2.4;
                p.disc(bx, by - h * 0.20, w * 0.92, pal[2], (d) => (1 - d * d) * 0.78 * burnLife);
                p.circle(bx + sway * 0.35, by - h * 0.42, w * 0.62, pal[3], burnLife);
                p.circle(bx + sway * 0.7, by - h * 0.70, w * 0.38, pal[4], burnLife);
                p.dot(bx + sway * 0.95, by - h * 0.95, pal[5], burnLife);
                p.circle(bx, by - h * 0.18, w * 0.34, lt < 0.18 ? WHITE : pal[5], burnLife);
                p.glow(bx, by - h * 0.35, w * 2.5, pal[3], 0.30 * burnLife);
              }
            }

            // 煙霧與飄升火星
            for (const em of embers) {
              const age = t - em.born;
              if (age < 0 || age > em.life) continue;
              const u = age / em.life;
              const d = em.r0 + (1 - Math.exp(-3.2 * age)) / 3.2 * em.sp;
              const ex = Math.cos(em.a) * d;
              const ey = Math.sin(em.a) * d - em.rise * u;
              if (u > 0.55) {
                p.disc(ex, ey, 3.2 * u, SMOKE_C, (1 - u) * 0.42);
              } else {
                p.dot(ex, ey, em.c, 1 - u);
                p.glow(ex, ey, 4, pal[3], 0.35 * (1 - u));
              }
            }
          }
        };
      }
    };

    // 7. 俯視角 360° 灼燒焦土（Fire Zone 循環場地）：正圓熔岩裂隙＋隨機竄火舌＋上升火星（無營火木頭！）
    const tdFireZone = {
      meta: {
        name: 'Top-Down Scorched Fire Zone',
        duration: 2.4,
        loop: true,
        options: {
          palette: ['#280908', '#6b140e', '#c92a14', '#f97316', '#facc15', '#fef08a', '#ffffff'],
          radius: 42,
          seed: 9
        }
      },
      create(o) {
        const pal = fit(o.palette, 7);
        const rad = o.radius || 42;
        const R = new Rng(o.seed || 9);
        const spots = [];
        for (let i = 0; i < 12; i++) {
          const a = R.range(0, TAU);
          const d = rad * Math.sqrt(R.next()) * 0.82;
          spots.push({
            x: Math.cos(a) * d,
            y: Math.sin(a) * d,
            h: R.range(6, 12),
            w: R.range(2.6, 4.4),
            ph: R.range(0, TAU),
            rate: R.range(10, 17)
          });
        }
        return {
          drawBack(p, t) {
            const pulse = 0.72 + 0.28 * Math.sin(t * 5.2);
            // 焦黑圓形焦土底層＋紅橘熱裂紋
            p.disc(0, 0, rad, SOOT_C, 0.46);
            p.ring(0, 0, rad, 1.8, pal[2], 0.65 * pulse);
            const rCr = new Rng((o.seed || 9) + 33);
            drawRadialCracks(p, rCr, rad * 0.9, 9, pal[4], pal[1], 0.85, 0.55 + 0.35 * pulse);
            p.glow(0, 0, rad * 1.1, pal[3], 0.32 * pulse);
          },
          draw(p, t) {
            for (const sp of spots) {
              const f = 0.55 + 0.45 * Math.sin(t * sp.rate + sp.ph);
              const h = sp.h * f;
              const sw = Math.sin(t * (sp.rate * 0.8) + sp.ph) * 1.6;
              p.circle(sp.x, sp.y - h * 0.25, sp.w * 0.75, pal[2], 0.85);
              p.circle(sp.x + sw * 0.5, sp.y - h * 0.55, sp.w * 0.48, pal[3], 0.9);
              p.dot(sp.x + sw, sp.y - h * 0.82, pal[5], f);
              p.glow(sp.x, sp.y - h * 0.3, sp.w * 2.3, pal[3], 0.28 * f);
              // 上升火星
              const eu = ((t * 0.9 + sp.ph / TAU) % 1);
              p.dot(sp.x + Math.sin(eu * 6 + sp.ph) * 3, sp.y - eu * 18, eu < 0.4 ? pal[5] : pal[3], 1 - eu);
            }
          }
        };
      }
    };

    // 8. 俯視角 360° 劇毒沼池（Toxic Puddle 循環場地）：有機波浪圓形沼面＋螢光毒脈＋立體冒泡破裂漣漪＋毒氣縷
    const tdToxicPuddle = {
      meta: {
        name: 'Top-Down Toxic Puddle',
        duration: 3.2,
        loop: true,
        options: {
          palette: ['#051f10', '#0f4c24', '#16a34a', '#4ade80', '#bbf7d0', '#ecfccb', '#ffffff'],
          sheen: ['#2a1648', '#5a2e8e', '#1e7a86', '#6adccc'],
          radius: 44,
          seed: 2
        }
      },
      create(o) {
        const pal = fit(o.palette, 7);
        const sheen = fit(o.sheen || ['#2a1648', '#5a2e8e', '#1e7a86', '#6adccc'], 4);
        const rad = o.radius || 44;
        const R = new Rng(o.seed || 2);
        const bubbles = [];
        for (let i = 0; i < 11; i++) {
          const a = R.range(0, TAU);
          const d = rad * Math.sqrt(R.next()) * 0.78;
          bubbles.push({
            x: Math.cos(a) * d,
            y: Math.sin(a) * d,
            rMax: R.range(2.6, 5.2),
            period: R.range(1.1, 2.0),
            off: R.range(0, 3.2)
          });
        }
        return {
          drawBack(p, t) {
            const ph = t * 1.6;
            const B = rad + 4;
            // 逐像素繪製俯視有機圓形毒沼（帶外發光酸緣、深綠瀝青毒脈、油膜反光）
            p.shade(-B, -B, B, B, (x, y, out) => {
              const r = Math.hypot(x, y);
              const a = Math.atan2(y, x);
              const rim = rad * (0.93 + 0.05 * Math.sin(a * 4 + ph) + 0.04 * Math.cos(a * 3 - ph * 0.7));
              if (r > rim) return;
              const q = r / rim; // 0 中心 -> 1 邊緣
              // 亮綠發光外邊緣
              if (q > 0.90) {
                out.c = q > 0.95 ? pal[4] : pal[3];
                out.a = 0.92;
                out.l = pal[3];
                out.k = 0.24;
                return;
              }
              // 內部有機流動的螢光毒脈與虹彩油膜（使用 tileNoise 避免規則斜紋）
              const n1 = tileNoise(x * 0.08 + ph * 0.35, y * 0.08 - ph * 0.25, 16, 16, o.seed || 2);
              const n2 = tileNoise(x * 0.12 - ph * 0.4, y * 0.12 + ph * 0.3, 16, 16, (o.seed || 2) + 7);
              if (n1 > 0.42) {
                out.c = pal[3];
                out.a = 0.92;
                out.l = pal[3];
                out.k = 0.16;
              } else if (n2 > 0.48 && q > 0.2) {
                out.c = sheen[2];
                out.a = 0.82;
              } else {
                out.c = (n1 > 0.05 || q < 0.42) ? pal[1] : pal[0];
                out.a = 0.88;
              }
            });
            p.glow(0, 0, rad * 1.12, pal[3], 0.26);
          },
          draw(p, t) {
            // 3D 毒泡鼓起 → 白色反光點 → 爆裂漣漪環 ＋ 柔和毒氣縷
            for (const b of bubbles) {
              const u = ((t + b.off) % b.period) / b.period;
              if (u < 0.68) {
                const g = ease.outQuad(u / 0.68);
                const br = b.rMax * g;
                p.circle(b.x, b.y, br, pal[2], 0.9);
                p.ring(b.x, b.y, br, 1.0, pal[4], 0.9);
                p.px(b.x - br * 0.35, b.y - br * 0.35, WHITE);
                p.glow(b.x, b.y, br * 2.2, pal[3], 0.22 * g);
              } else {
                const pu = (u - 0.68) / 0.32;
                const rr = b.rMax * (1 + pu * 1.5);
                p.ring(b.x, b.y, rr, 1.0, pal[4], 1 - pu);
                // 破裂逸出柔和毒霧
                p.disc(b.x, b.y - pu * 7, b.rMax * (0.7 + pu * 0.8), pal[3], (1 - pu) * 0.35);
              }
            }
          }
        };
      }
    };

    // 9. 俯視角 360° 蒸氣迷霧（Steam Fog 循環場地）：正圓翻滾真半透明蒸氣雲團（絕無橫條與棋盤格）
    const tdSteamFog = {
      meta: {
        name: 'Top-Down Steam Fog',
        duration: 4.0,
        loop: true,
        options: {
          palette: ['#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f8fafc'],
          radius: 58,
          seed: 11
        }
      },
      create(o) {
        const pal = fit(o.palette, 6);
        const rad = o.radius || 58;
        const R = new Rng(o.seed || 11);
        const clouds = [];
        for (let i = 0; i < 16; i++) {
          const a = (TAU * i) / 16 + R.range(-0.2, 0.2);
          const dist = rad * R.range(0.12, 0.68);
          clouds.push({
            a,
            dist,
            r: rad * R.range(0.24, 0.42),
            angV: R.sign() * R.range(0.25, 0.55),
            ph: R.range(0, TAU),
            bright: R.chance(0.5)
          });
        }
        return {
          drawBack(p, t) {
            p.disc(0, 0, rad * 0.96, pal[2], (d) => (1 - d * d) * 0.28);
          },
          draw(p, t) {
            for (const cl of clouds) {
              const a = cl.a + t * cl.angV;
              const cx = Math.cos(a) * cl.dist;
              const cy = Math.sin(a) * cl.dist;
              const breathe = 0.90 + 0.14 * Math.sin(t * 2.2 + cl.ph);
              const r = cl.r * breathe;
              // 柔和徑向漸層蒸氣雲團（邊緣完全羽化無硬圓框，上緣亮白高光、下緣冷灰立體陰影）
              p.disc(cx, cy + 2.0, r * 1.15, pal[2], (d) => (1 - d * d) * 0.34);
              p.disc(cx - 1.5, cy - 2.2, r * 0.88, cl.bright ? pal[5] : pal[4], (d) => (1 - d * d) * 0.42);
              if (cl.bright) p.glow(cx, cy - 2, r * 0.85, pal[5], 0.10);
            }
          }
        };
      }
    };

    // 10. 俯視角 360° 震地裂地／碎柱濺射（放射裂縫＋圓形震波＋四散彈跳像素岩塊與塵雲）
    const tdGroundSlam = {
      meta: {
        name: 'Top-Down Ground Slam & Shatter',
        duration: 1.35,
        loop: false,
        options: {
          palette: ['#1c1917', '#44403c', '#78716c', '#a8a29e', '#d6d3d1', '#f5f5f4'],
          radius: 56,
          hotColor: '#f59e0b',
          seed: 13
        }
      },
      create(o) {
        const pal = fit(o.palette, 6);
        const rad = o.radius || 56;
        const hotC = hex(o.hotColor || '#f59e0b');
        const R = new Rng(o.seed || 13);
        const rocks = [];
        for (let i = 0; i < 18; i++) {
          const a = (TAU * i) / 18 + R.range(-0.18, 0.18);
          rocks.push({
            a,
            sp: R.range(52, 145),
            r: R.range(1.5, 3.4),
            life: R.range(0.45, 1.05),
            c1: R.pick([pal[4], pal[3], pal[2]]),
            c2: pal[1]
          });
        }
        const dust = [];
        for (let i = 0; i < 14; i++) {
          const a = (TAU * i) / 14 + R.range(-0.18, 0.18);
          dust.push({ a, sp: R.range(38, 86), r0: R.range(5, 9), life: R.range(0.42, 0.88) });
        }
        return {
          drawBack(p, t) {
            const fade = 1 - smooth(0.55, 1.30, t);
            if (fade <= 0.01) return;
            const ringR = rad * ease.outCubic(clamp(t / 0.24));
            p.disc(0, 0, ringR * 0.55, SOOT_C, 0.30 * fade);
            const rCr = new Rng((o.seed || 13) + 51);
            drawRadialCracks(p, rCr, ringR * 0.92, 9, hotC, pal[0], fade, 1 - smooth(0.05, 0.45, t));
            if (t < 0.30) {
              const k = 1 - t / 0.30;
              p.ring(0, 0, ringR, 3.0 * k + 0.8, t < 0.08 ? WHITE : pal[4], k);
              p.ring(0, 0, ringR * 0.72, 1.6 * k + 0.5, pal[5], k * 0.8);
            }
          },
          draw(p, t) {
            if (t < 0.12) {
              const fk = 1 - t / 0.12;
              sparkle(p, 0, 0, Math.round(11 * fk) + 3, WHITE, hotC);
              p.glow(0, 0, rad * 0.9, hotC, 0.65 * fk);
            }
            for (const d of dust) {
              if (t > d.life) continue;
              const u = t / d.life;
              const dist = (1 - Math.exp(-4.0 * t)) / 4.0 * d.sp;
              const dx = Math.cos(d.a) * dist;
              const dy = Math.sin(d.a) * dist;
              p.disc(dx, dy, d.r0 * (0.65 + u * 1.15), mix(pal[2], pal[4], 0.35), Math.min(1, u * 5) * (1 - u) * 0.45);
            }
            for (const rk of rocks) {
              if (t > rk.life) continue;
              const u = t / rk.life;
              const dist = (1 - Math.exp(-3.6 * t)) / 3.6 * rk.sp;
              // 模擬 3/4 視角拋物彈跳弧線（-y 為起跳高度）
              const hop = Math.abs(Math.sin(u * Math.PI * 1.8)) * 11 * (1 - u);
              const rx = Math.cos(rk.a) * dist;
              const ry = Math.sin(rk.a) * dist;
              p.disc(rx, ry + 1, rk.r * 0.85, SOOT_C, 0.35 * (1 - u));
              p.circle(rx, ry - hop, rk.r, rk.c1, 1 - u * 0.75);
              p.px(rx - 0.8, ry - hop - 0.8, pal[5]);
            }
          }
        };
      }
    };

    // 11. 俯視角 360° 超導 EMP 掃描破甲環（完整正圓電網波＋掃描線＋短路電弧）
    const tdEmpRing = {
      meta: {
        name: 'Top-Down Superconduct EMP',
        duration: 1.15,
        loop: false,
        options: {
          palette: ['#121238', '#312e81', '#0284c7', '#38bdf8', '#c084fc', '#e0f2fe', '#ffffff'],
          radius: 48,
          seed: 17
        }
      },
      create(o) {
        const pal = fit(o.palette, 7);
        const rad = o.radius || 48;
        const R = new Rng(o.seed || 17);
        const sparks = [];
        for (let i = 0; i < 16; i++) {
          sparks.push({ a: (TAU * i) / 16 + R.range(-0.15, 0.15), rOff: R.range(-3, 4), ph: R.range(0, TAU) });
        }
        return {
          draw(p, t) {
            const u = clamp(t / 0.42);
            const fade = 1 - smooth(0.45, 1.12, t);
            if (fade <= 0.01) return;
            const r = rad * ease.outCubic(u);
            // 掃描線圓形電場
            p.shade(-r - 2, -r - 2, r + 2, r + 2, (x, y, out) => {
              const d = Math.hypot(x, y);
              if (d > r || d < r * 0.72) return;
              const scan = ((Math.floor(y) + Math.floor(t * 28)) & 1) === 0;
              if (!scan) return;
              const edge = (d - r * 0.72) / (r * 0.28);
              out.c = edge > 0.8 ? pal[5] : pal[4];
              out.a = (0.3 + 0.55 * edge) * fade;
            });
            p.ring(0, 0, r, 2.2, t < 0.12 ? WHITE : pal[3], fade);
            p.ring(0, 0, r * 0.84, 1.2, pal[4], fade * 0.8);
            p.glow(0, 0, r * 1.15, pal[3], 0.42 * fade);
            // 圓周躍動短電弧
            for (const sp of sparks) {
              const a = sp.a + t * 1.5;
              const rr = r + sp.rOff;
              const x1 = Math.cos(a) * rr, y1 = Math.sin(a) * rr;
              const a2 = a + 0.24;
              const x2 = Math.cos(a2) * (rr + Math.sin(t * 40 + sp.ph) * 3);
              const y2 = Math.sin(a2) * (rr + Math.cos(t * 40 + sp.ph) * 3);
              if (((Math.floor(t * 24 + sp.ph * 5)) & 1) === 0) {
                p.line(x1, y1, x2, y2, pal[6], fade);
                p.glow(x1, y1, 5, pal[4], 0.35 * fade);
              }
            }
          }
        };
      }
    };

    // 12. 俯視角 360° 熾焰融化（冰火對撞蒸騰閃爆＋放射融水滴＋熱蒸氣圈）
    const tdMeltBurst = {
      meta: {
        name: 'Top-Down Melt Burst',
        duration: 0.95,
        loop: false,
        options: {
          palette: ['#3b1509', '#c2410c', '#fb923c', '#bae6fd', '#fef3c7', '#ffffff'],
          radius: 40,
          seed: 21
        }
      },
      create(o) {
        const pal = fit(o.palette, 6);
        const rad = o.radius || 40;
        const R = new Rng(o.seed || 21);
        const drops = [];
        for (let i = 0; i < 16; i++) {
          const a = (TAU * i) / 16 + R.range(-0.2, 0.2);
          drops.push({ a, sp: R.range(42, 115), hot: i % 2 === 0, life: R.range(0.35, 0.78) });
        }
        return {
          draw(p, t) {
            const fade = 1 - smooth(0.35, 0.92, t);
            const r = rad * ease.outCubic(clamp(t / 0.26));
            if (t < 0.25) {
              const k = 1 - t / 0.25;
              p.ring(0, 0, r, 2.6 * k + 0.6, WHITE, k);
              p.ring(0, 0, r * 0.7, 2.0 * k, pal[2], k);
              sparkle(p, 0, 0, Math.round(9 * k) + 2, WHITE, pal[4]);
            }
            p.disc(0, 0, r * 0.72, pal[4], 0.32 * fade);
            p.glow(0, 0, r * 1.2, pal[2], 0.45 * fade);
            for (const dr of drops) {
              if (t > dr.life) continue;
              const u = t / dr.life;
              const d = (1 - Math.exp(-4.5 * t)) / 4.5 * dr.sp;
              const x = Math.cos(dr.a) * d, y = Math.sin(dr.a) * d;
              if (dr.hot) {
                p.dot(x, y, u < 0.4 ? WHITE : pal[2], 1 - u);
                p.glow(x, y, 4, pal[2], 0.35 * (1 - u));
              } else {
                p.disc(x, y - u * 4, 2.5 + u * 3.5, pal[3], (1 - u) * 0.45);
              }
            }
          }
        };
      }
    };

    // 13. 俯視角 360° 龍捲地面旋風氣流底環（與原本立體 3D 龍捲漏斗疊合，讓牽引範圍呈現真實正圓渦流）
    const tdVortexBase = {
      meta: {
        name: 'Top-Down Vortex Ground Swirl',
        duration: 2.0,
        loop: true,
        options: {
          palette: ['#042628', '#0d4f4f', '#0d9488', '#2dd4bf', '#99f6e4', '#f0fdfa', '#ffffff'],
          radius: 56,
          seed: 23
        }
      },
      create(o) {
        const pal = fit(o.palette, 7);
        const rad = o.radius || 56;
        return {
          drawBack(p, t) {
            const rot = t * 5.8;
            // 3 條向內捲入的俯視螺旋風帶（視覺上明確傳達「聚怪牽引範圍」）
            for (let arm = 0; arm < 3; arm++) {
              const a0 = rot + (TAU * arm) / 3;
              let px = null, py = null;
              for (let s = 0; s <= 14; s++) {
                const u = s / 14; // 0 內 -> 1 外緣
                const r = rad * (0.22 + 0.78 * u);
                const a = a0 - u * 2.2;
                const x = Math.cos(a) * r, y = Math.sin(a) * r;
                if (px !== null) {
                  const col = u < 0.35 ? pal[5] : (u < 0.7 ? pal[3] : pal[2]);
                  p.line(px, py, x, y, col, (1 - Math.abs(u - 0.5) * 1.4) * 0.8);
                }
                px = x; py = y;
              }
            }
            p.ring(0, 0, rad, 1.3, pal[3], (v, ang) => (Math.sin(ang * 10 - rot * 2) > 0.05 ? 0.65 : 0.15));
            p.glow(0, 0, rad * 0.9, pal[3], 0.22);
          },
          draw() {}
        };
      }
    };

    // 共用：繪製 3/4 立體銳利尖刺岩柱（帶亮面、暗面、亮脊、黑框，絕非方圓塊）
    function drawJaggedSpike(p, cx, cy, halfW, height, leanX, pal, opts) {
      const o = opts || {};
      const crackHot = o.crackHot || 0;
      const crackCol = o.crackCol || pal[4];
      const outline = pal[0];
      const steps = Math.max(8, Math.ceil(height * 1.4));
      for (let s = 0; s <= steps; s++) {
        const u = s / steps; // 0 底部 -> 1 尖端
        // 銳利不規則岩錐輪廓（底部寬、中段微折角、頂端收成銳尖或火山口）
        const craterFlat = o.crater && u > 0.84;
        const taper = craterFlat ? 0.34 : Math.pow(1 - u, 0.78);
        const jag = Math.sin(u * 13 + (o.seed || 1)) * 0.65 * (1 - u * 0.5);
        const hw = Math.max(craterFlat ? 2.6 : 0.6, halfW * taper + jag);
        const bx = cx + leanX * u;
        const by = cy - height * u;
        const nw = Math.ceil(hw);
        // 中央稜脊偏移（讓左右受光面不對稱更立體）
        const ridge = Math.round(-hw * 0.18 + Math.sin(u * 5 + (o.seed || 1)) * 0.8);
        for (let k = -nw; k <= nw; k++) {
          const x = bx + k;
          const y = by;
          const isEdge = (Math.abs(k) === nw || s === 0 || (!o.crater && s === steps));
          let col;
          if (isEdge) {
            col = outline;
          } else if (o.crater && u > 0.82 && Math.abs(k) < nw - 1) {
            // 火山口灼熱岩漿槽
            col = Math.abs(k) <= 1 ? WHITE : crackCol;
          } else if (k === ridge) {
            col = pal[5] || pal[4]; // 受光銳脊
          } else if (k < ridge) {
            col = u > 0.55 ? pal[4] : pal[3]; // 左側受光亮面
          } else {
            col = u > 0.65 ? pal[2] : pal[1]; // 右側背光暗面
          }
          // 岩縫發光脈絡（熔岩流／雷電符紋）
          if (crackHot > 0.05 && !isEdge && u > 0.1 && u < 0.86) {
            const vein = Math.sin(k * 0.85 + u * 11 + (o.seed || 1) * 2.1);
            const vein2 = Math.cos(k * 0.6 - u * 8.5 + (o.seed || 1));
            if (Math.abs(k - ridge * 0.5 - Math.sin(u * 9) * 1.6) < 0.85 || (vein > 0.86 && vein2 > 0.35)) {
              col = (crackHot > 0.78 && u > 0.45) ? WHITE : crackCol;
            }
          }
          p.px(x, y, col);
        }
      }
    }

    // 14. 銳利尖刺大地石柱（Rock Mode）：主尖岩＋左右護衛碎刺岩＋裂地碎石座（取代方圓石塊）
    const tdPillarRock = {
      meta: {
        name: 'Top-Down Spiky Earth Pillar',
        duration: 2.4,
        loop: true,
        options: {
          palette: ['#181514', '#383330', '#57534e', '#78716c', '#a8a29e', '#e7e5e4'],
          radius: 13,
          seed: 31
        }
      },
      create(o) {
        const pal = fit(o.palette, 6);
        const rad = o.radius || 13;
        const R = new Rng(o.seed || 31);
        const pebbles = [];
        for (let i = 0; i < 7; i++) {
          const a = (TAU * i) / 7 + R.range(-0.2, 0.2);
          pebbles.push({ x: Math.cos(a) * rad * R.range(0.85, 1.25), y: Math.sin(a) * rad * 0.55 + 3, r: R.range(1.2, 2.2) });
        }
        return {
          drawBack(p) {
            p.disc(1, 5, rad * 1.25, SOOT_C, (d) => (1 - d * d) * 0.48);
            const crR = new Rng((o.seed || 31) + 9);
            drawRadialCracks(p, crR, rad * 1.45, 5, pal[3], pal[0], 0.72, 0);
          },
          draw(p) {
            // 後方小岩刺
            drawJaggedSpike(p, -rad * 0.48, 2, rad * 0.48, rad * 1.65, -4.2, pal, { seed: 2 });
            drawJaggedSpike(p, rad * 0.50, 2, rad * 0.46, rad * 1.52, 4.4, pal, { seed: 5 });
            // 中央最高銳利主石刺（銜接 earth-spike 破土高度，尖銳挺拔）
            drawJaggedSpike(p, 0, 5, rad * 0.80, rad * 2.85, -1.0, pal, { seed: 1 });
            // 前方斜出護衛岩刺
            drawJaggedSpike(p, -rad * 0.62, 6, rad * 0.36, rad * 1.15, -5.0, pal, { seed: 7 });
            drawJaggedSpike(p, rad * 0.58, 7, rad * 0.34, rad * 1.05, 4.8, pal, { seed: 11 });
            // 底座散落小碎岩
            for (const pb of pebbles) {
              p.circle(pb.x, pb.y, pb.r, pal[2], 0.95);
              p.px(pb.x - 0.5, pb.y - 0.5, pal[4]);
            }
          }
        };
      }
    };

    // 15. 熔岩噴柱（Volcano Mode）：黑曜石火山岩錐＋滾燙熔岩裂縫＋火山口噴發烈焰、熔漿火星與火山濃煙（絕不是鍋子！）
    const tdPillarVolcano = {
      meta: {
        name: 'Top-Down Volcano Magma Pillar',
        duration: 2.0,
        loop: true,
        options: {
          palette: ['#1a0b09', '#3b1510', '#5c2318', '#7f3322', '#c2410c', '#fb923c'],
          lava: ['#7f1d1d', '#dc2626', '#f97316', '#facc15', '#fef08a', '#ffffff'],
          radius: 13,
          seed: 37
        }
      },
      create(o) {
        const rockPal = fit(o.palette, 6);
        const lava = fit(o.lava || ['#7f1d1d', '#dc2626', '#f97316', '#facc15', '#fef08a', '#ffffff'], 6);
        const rad = o.radius || 13;
        const R = new Rng(o.seed || 37);
        const ejecta = [];
        for (let i = 0; i < 14; i++) {
          ejecta.push({
            vx: R.range(-22, 22),
            vy0: -R.range(36, 68),
            period: R.range(0.65, 1.15),
            off: R.range(0, 2.0),
            smoke: i % 3 === 0,
            sz: R.range(1.2, 2.4)
          });
        }
        return {
          drawBack(p, t) {
            const pulse = 0.72 + 0.28 * Math.sin(t * 7.5);
            // 底部焦黑火山基座＋灼熱熔岩裂地滲流
            p.disc(0, 5, rad * 1.45, SOOT_C, (d) => (1 - d * d) * 0.55);
            const crR = new Rng((o.seed || 37) + 13);
            drawRadialCracks(p, crR, rad * 1.8, 6, lava[3], rockPal[1], 0.9, 0.65 + 0.35 * pulse);
            p.glow(0, 3, rad * 2.4, lava[2], 0.34 * pulse);
          },
          draw(p, t) {
            const pulse = 0.70 + 0.30 * Math.sin(t * 8.5);
            const peakY = 6 - rad * 2.25;

            // 火山煙羽（在火山口上方翻滾上升）
            for (let i = 0; i < 5; i++) {
              const u = ((t * 0.65 + i / 5) % 1);
              const sx = Math.sin(u * 5 + i * 1.7) * (3 + u * 6);
              const sy = peakY - 4 - u * 26;
              const sr = 3.2 + u * 6.5;
              p.disc(sx, sy, sr, mix(lava[1], SMOKE_C, clamp(u * 1.5)), (d) => (1 - d * d) * (1 - u) * 0.45);
            }

            // 寬底座黑曜石火山錐體（明確呈現迷你火山剪影＋垂流熔岩脈）
            drawJaggedSpike(p, -rad * 0.72, 6, rad * 0.56, rad * 1.38, -2.5, rockPal, { seed: 3, crackHot: pulse, crackCol: lava[2] });
            drawJaggedSpike(p, rad * 0.72, 6, rad * 0.56, rad * 1.34, 2.5, rockPal, { seed: 8, crackHot: pulse, crackCol: lava[2] });
            drawJaggedSpike(p, 0, 6, rad * 1.18, rad * 2.25, 0, rockPal, { seed: 1, crater: true, crackHot: 0.78 + 0.22 * pulse, crackCol: lava[3] });
            drawJaggedSpike(p, -rad * 0.76, 8, rad * 0.38, rad * 0.85, -3.5, rockPal, { seed: 12, crackHot: pulse * 0.8, crackCol: lava[2] });
            drawJaggedSpike(p, rad * 0.74, 8, rad * 0.38, rad * 0.82, 3.5, rockPal, { seed: 15, crackHot: pulse * 0.8, crackCol: lava[2] });

            // 火山口湧出躍動烈焰柱（多股火舌往上噴射）
            for (let k = -1; k <= 1; k++) {
              const flick = 0.72 + 0.28 * Math.sin(t * 21 + k * 2.3);
              const fh = (k === 0 ? 15 : 10) * flick;
              const fw = (k === 0 ? 4.8 : 3.2);
              const fx = k * 2.8 + Math.sin(t * 17 + k) * 1.4;
              p.disc(fx, peakY - fh * 0.25, fw * 1.05, lava[1], (d) => (1 - d * d) * 0.82);
              p.circle(fx, peakY - fh * 0.45, fw * 0.65, lava[2], 0.95);
              p.circle(fx * 1.15, peakY - fh * 0.72, fw * 0.38, lava[3], 0.95);
              p.circle(k * 1.2, peakY - 1, fw * 0.45, k === 0 ? WHITE : lava[4], 1);
            }
            p.glow(0, peakY - 4, rad * 2.8, lava[2], 0.58 * pulse);
            p.glow(0, peakY - 2, rad * 1.2, lava[4], 0.50 * pulse);

            // 噴飛拋物線熔岩滴與灼熱火星
            for (const ej of ejecta) {
              const u = ((t + ej.off) % ej.period) / ej.period;
              const age = u * ej.period;
              const ex = ej.vx * age;
              const ey = peakY - 2 + ej.vy0 * age + 95 * age * age;
              if (ey > 9) continue;
              if (ej.smoke) {
                p.disc(ex, ey, 2.0 + u * 3.5, SMOKE_C, (d) => (1 - d * d) * (1 - u) * 0.4);
              } else {
                p.circle(ex, ey, ej.sz * (1 - u * 0.45), u < 0.35 ? lava[5] : (u < 0.68 ? lava[3] : lava[2]), 1 - u * 0.75);
                p.glow(ex, ey, 4.5, lava[2], 0.42 * (1 - u));
              }
            }
          }
        };
      }
    };

    // 16. 避雷晶柱（Storm Crystal Spire Mode）：玄黑符文尖刺巨岩＋懸浮發光雷晶棱柱＋環繞躍動高壓閃電（取代醜陋銅線圈！）
    const tdPillarStorm = {
      meta: {
        name: 'Top-Down Runic Storm Crystal Spire',
        duration: 2.0,
        loop: true,
        options: {
          palette: ['#0c1226', '#1e2948', '#334168', '#475988', '#7dd3fc', '#e0f2fe'],
          bolt: ['#120a33', '#1e3a8a', '#0284c7', '#38bdf8', '#7dd3fc', '#fde047', '#fef9c3', '#ffffff'],
          radius: 13,
          seed: 43
        }
      },
      create(o) {
        const rockPal = fit(o.palette, 6);
        const boltPal = fit(o.bolt || ['#120a33', '#1e3a8a', '#0284c7', '#38bdf8', '#7dd3fc', '#fde047', '#fef9c3', '#ffffff'], 8);
        const rad = o.radius || 13;
        const L = lib.lightningLib;
        return {
          drawBack(p, t) {
            const pulse = 0.65 + 0.35 * Math.sin(t * 9.5);
            // 底部靜電符文光環＋地面放電裂縫
            p.disc(0, 5, rad * 1.4, SOOT_C, (d) => (1 - d * d) * 0.45);
            p.ring(0, 4, rad * 1.65, 1.4, boltPal[3], (v, ang) => (Math.sin(ang * 8 + t * 5) > -0.1 ? 0.68 * pulse : 0.12));
            const crR = new Rng((o.seed || 43) + 19);
            drawRadialCracks(p, crR, rad * 1.6, 6, boltPal[4], rockPal[1], 0.85, 0.55 + 0.4 * pulse);
            p.glow(0, 3, rad * 2.5, boltPal[3], 0.36 * pulse);
          },
          draw(p, t) {
            const pulse = 0.68 + 0.32 * Math.sin(t * 11.0);
            const bob = Math.sin(t * 4.5) * 2.2;
            const cryY = 5 - rad * 2.55 + bob;

            // 外圍兩對向內拱衛的尖刺符文玄岩（形成神殿晶塔造型）
            drawJaggedSpike(p, -rad * 0.62, 5, rad * 0.45, rad * 1.62, -2.5, rockPal, { seed: 4, crackHot: pulse, crackCol: boltPal[4] });
            drawJaggedSpike(p, rad * 0.62, 5, rad * 0.45, rad * 1.56, 2.5, rockPal, { seed: 9, crackHot: pulse, crackCol: boltPal[4] });
            // 中央帶雷光刻紋的尖頂玄石座柱
            drawJaggedSpike(p, 0, 6, rad * 0.72, rad * 1.85, 0, rockPal, { seed: 2, crackHot: 0.7 + 0.3 * pulse, crackCol: boltPal[5] });

            // 柱頂懸浮旋轉的雙尖菱形雷晶核心（多棱面反光＋白色脊線）
            const ch = 9.5, cw = 4.6;
            for (let dy = -ch; dy <= ch; dy++) {
              const u = 1 - Math.abs(dy) / ch;
              const hw = Math.max(0.5, cw * u);
              const nw = Math.ceil(hw);
              for (let dx = -nw; dx <= nw; dx++) {
                let col;
                if (Math.abs(dx) === nw) col = boltPal[2];
                else if (dx === 0) col = WHITE;
                else if (dx < 0) col = dy < 0 ? boltPal[6] : boltPal[5];
                else col = dy < 0 ? boltPal[4] : boltPal[3];
                p.px(dx, cryY + dy, col);
              }
            }
            p.glow(0, cryY, rad * 2.6, boltPal[3], 0.62 * pulse);
            p.glow(0, cryY, rad * 1.1, boltPal[5], 0.55 * pulse);
            sparkle(p, 0, cryY, Math.round(4 + 3 * pulse), WHITE, boltPal[5]);

            // 使用 patch-gg/pixelfx lightningLib 在雷晶與左右岩尖／地面之間躍動真實分支電弧！
            if (L) {
              const f = Math.floor(t * 22);
              const R = L.frameRng(o.seed || 43, f, 29);
              // 1) 雷晶 -> 左岩尖電弧
              const a1 = L.bowed(R, 0, cryY + 2, -rad * 0.72, 5 - rad * 1.55, R.range(-5, 5), 0.25, 0.35);
              L.crackle(p, a1, 0.85 * pulse, boltPal, 0.45);
              // 2) 雷晶 -> 右岩尖電弧
              const a2 = L.bowed(R, 0, cryY + 2, rad * 0.72, 5 - rad * 1.50, R.range(-5, 5), 0.25, 0.35);
              L.crackle(p, a2, 0.85 * pulse, boltPal, 0.45);
              // 3) 週期性從雷晶向地面放電一閃
              if ((f % 4) < 2) {
                const ang = R.range(0, TAU);
                const gx = Math.cos(ang) * rad * 1.55, gy = 4 + Math.sin(ang) * rad * 0.7;
                const a3 = L.zigzag(R, 0, cryY + 3, gx, gy, 0.30, 0.40);
                L.crackle(p, a3, 0.95, boltPal, 0.5);
                sparkle(p, gx, gy, 4, WHITE, boltPal[5]);
              }
            }
          }
        };
      }
    };

    return {
      'td/sword-slash': tdSwordSlash,
      'td/heavy-cleave': tdHeavyCleave,
      'td/spin-slash': tdSpinSlash,
      'td/frost-nova': tdFrostNova,
      'td/ice-shatter': tdIceShatter,
      'td/fire-ring': tdFireRing,
      'td/fire-zone': tdFireZone,
      'td/toxic-puddle': tdToxicPuddle,
      'td/steam-fog': tdSteamFog,
      'td/ground-slam': tdGroundSlam,
      'td/emp-ring': tdEmpRing,
      'td/melt-burst': tdMeltBurst,
      'td/vortex-base': tdVortexBase,
      'td/pillar-rock': tdPillarRock,
      'td/pillar-volcano': tdPillarVolcano,
      'td/pillar-storm': tdPillarStorm
    };
  }

  // 自動註冊進全域 PixelFXLib.fx（載入順序在 pixelfx-bundle.js 之後、pixelfx.js 之前）
  if (typeof window !== 'undefined' && window.PixelFXLib && window.PixelFXLib.fx) {
    const tdMods = buildTopDownModules(window.PixelFXLib);
    Object.assign(window.PixelFXLib.fx, tdMods);
    window.PixelFXLib.effectIds = Object.keys(window.PixelFXLib.fx);
  }

  RPG.pixelfxTopDown = { buildTopDownModules };
})(window.RPG = window.RPG || {});
