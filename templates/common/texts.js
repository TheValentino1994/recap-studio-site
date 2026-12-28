// Live text for story templates: draws Figma-styled text (Lota Grotesque) into images at run time,
// so the marketing team can change any line without a designer. `**word**` makes a word bold.
(function () {
  const base = new URL('../', document.currentScript.src).href; // templates/
  const FONT = 'LotaStory';
  let fontsReady = null;
  function init() {
    if (!fontsReady) {
      const faces = [
        new FontFace(FONT, `url(${base}fonts/LotaGrotesque-Regular.ttf)`, { weight: '400' }),
        new FontFace(FONT, `url(${base}fonts/LotaGrotesque-Bold.otf)`, { weight: '700' }),
        new FontFace(FONT, `url(${base}fonts/LotaGrotesqueAlt3-Black.otf)`, { weight: '900' }),
      ];
      const chip = new Image();
      chip.src = base + 'common/chip.png';
      fontsReady = Promise.all([...faces.map((f) => f.load().then((ff) => document.fonts.add(ff))), chip.decode().then(() => { TX.chipImg = chip; })]);
    }
    return fontsReady;
  }

  // "a **b** c" → [{t:'a ',b:false},{t:'b',b:true},{t:' c',b:false}]
  function runs(src) {
    const out = [];
    String(src).split(/(\*\*[^*]*\*\*)/).forEach((p) => {
      if (!p) return;
      if (p.startsWith('**') && p.endsWith('**')) out.push({ t: p.slice(2, -2), b: true });
      else out.push({ t: p, b: false });
    });
    return out;
  }

  // Lota Bold has no ₼, so the manat sign is drawn from Lota Regular (thickened when bold).
  function parts(t) { return t.split(/(₼)/).filter(Boolean); }
  function measure(ctx, s, t, bold) {
    let w = 0;
    for (const q of parts(t)) { font(ctx, s, bold, q === '₼'); w += ctx.measureText(q).width; }
    return w;
  }
  function drawWord(ctx, s, t, bold, x, y, color) {
    ctx.fillStyle = color;
    for (const q of parts(t)) {
      const m = q === '₼';
      font(ctx, s, bold, m);
      ctx.fillText(q, x, y);
      if (m && bold) { ctx.strokeStyle = color; ctx.lineWidth = s.fs * 0.045; ctx.strokeText(q, x, y); }
      x += ctx.measureText(q).width;
    }
  }
  function font(ctx, s, bold, regular) {
    ctx.font = `${!regular && (bold || s.bold) ? 700 : 400} ${s.fs}px ${FONT}`;
    ctx.letterSpacing = `${(s.ls || 0) * s.fs / 100}px`;
  }

  // Lays rich text into lines no wider than s.w. Hard line breaks are kept.
  function layout(ctx, s, text) {
    const lines = [];
    for (const para of String(text).split('\n')) {
      const words = [];
      runs(para).forEach((r) => r.t.split(/(\s+)/).forEach((w) => { if (w) words.push({ t: w, b: r.b }); }));
      let line = [], width = 0;
      const push = () => { while (line.length && /^\s+$/.test(line[line.length - 1].t)) { width -= line.pop().w; } lines.push({ items: line, width }); line = []; width = 0; };
      for (const w of words) {
        const ww = measure(ctx, s, w.t, w.b);
        const space = /^\s+$/.test(w.t);
        if (!space && line.length && width + ww > s.w + 0.5) push();
        if (space && !line.length) continue;
        line.push({ ...w, w: ww });
        width += ww;
      }
      push();
    }
    return lines;
  }

  // Draws one text block. Returns {url, x, y, w, h, lines} in story pixels; (x,y) is where the image goes.
  function block(s, text) {
    const P = s.glow ? 70 : 8; // room for the glow
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const lines = layout(ctx, s, text);
    const H = lines.length * s.lh;
    c.width = Math.ceil(s.w + 2 * P);
    c.height = Math.ceil(H + 2 * P);
    font(ctx, s, false);
    const m = ctx.measureText('Hg');
    const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
    ctx.textBaseline = 'alphabetic';
    const paint = () => {
      lines.forEach((ln, i) => {
        let x = P + (s.align === 'CENTER' ? (s.w - ln.width) / 2 : s.align === 'RIGHT' ? s.w - ln.width : 0);
        const y = P + i * s.lh + (s.lh - (asc + desc)) / 2 + asc;
        for (const it of ln.items) { drawWord(ctx, s, it.t, it.b || s.bold, x, y, it.b ? (s.boldColor || s.color || '#fff') : (s.color || '#fff')); x += it.w; }
      });
    };
    if (s.glow) { ctx.shadowColor = s.glow.c; ctx.shadowBlur = s.glow.r; paint(); ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; }
    paint();
    return { url: c.toDataURL('image/png'), x: s.x - P, y: s.y - P, w: c.width, h: c.height, lines: lines.length, pad: P, textH: H, lineW: Math.max(0, ...lines.map((l) => l.width)) };
  }

  // A pill button with centred bold text; grows with the text (3-slice of the Figma chip).
  function chip(s, text) {
    const img = TX.chipImg; const SH_X = 28.8, SH_Y = 20.2; // shadow margins in chip.png
    const c = document.createElement('canvas'); const ctx = c.getContext('2d');
    font(ctx, s, true);
    const tw = ctx.measureText(text).width;
    const w = Math.max(160, Math.round(tw + 2 * 48));
    c.width = Math.ceil(w + 2 * SH_X); c.height = img.height;
    font(ctx, s, true); // resizing the canvas resets the font
    const cap = 90, mid = img.width - 2 * cap;
    ctx.drawImage(img, 0, 0, cap, img.height, 0, 0, cap, img.height);
    ctx.drawImage(img, cap, 0, mid, img.height, cap, 0, c.width - 2 * cap, img.height);
    ctx.drawImage(img, img.width - cap, 0, cap, img.height, c.width - cap, 0, cap, img.height);
    const m = ctx.measureText('Hg');
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, SH_X + (w - tw) / 2, SH_Y + (96 - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent);
    return { url: c.toDataURL('image/png'), w: c.width, h: c.height, chipW: w, padX: SH_X, padY: SH_Y };
  }

  // Puts an image into a clip box: el = clip container, r = rendered block.
  function place(el, r, x, y, h, offY = 0) {
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = r.w + 'px'; el.style.height = (h ?? r.h) + 'px';
    el.innerHTML = `<img src="${r.url}" style="position:absolute;left:0;top:${-offY}px;width:${r.w}px">`;
  }

  function img(el, r) { el.src = r.url; el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.width = r.w + 'px'; }
  // Keeps the icon on the left of an exported row image and redraws only the text next to it.
  function withIcon(el, iconW, textDx, textDy, r) {
    if (!el.__orig) el.__orig = { src: el.src, left: parseFloat(el.style.left), top: parseFloat(el.style.top), width: parseFloat(el.style.width) };
    const o = el.__orig;
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        const k = im.naturalWidth / o.width;
        const oh = im.naturalHeight / k;
        // Find the icon's real vertical bounds in the exported row (it is centred on the original text block).
        if (o.iconTop == null) {
          const sc = document.createElement('canvas'); sc.width = Math.ceil(iconW * k); sc.height = im.naturalHeight;
          const sx = sc.getContext('2d'); sx.drawImage(im, 0, 0);
          const d = sx.getImageData(0, 0, sc.width, sc.height).data; let t0 = -1, t1 = -1;
          for (let y = 0; y < sc.height; y++) { let on = false; for (let x = 0; x < sc.width; x++) if (d[(y * sc.width + x) * 4 + 3] > 8) { on = true; break; } if (on) { if (t0 < 0) t0 = y; t1 = y; } }
          o.iconTop = t0 < 0 ? 0 : t0 / k; o.iconBot = t1 < 0 ? oh : (t1 + 1) / k;
        }
        const lh = r.lines ? r.textH / r.lines : r.textH;
        const origLines = Math.max(1, Math.round((oh - 2 * textDy) / lh));
        const off = (o.iconTop + o.iconBot) / 2 - (textDy + origLines * lh / 2);
        const icH = o.iconBot - o.iconTop;
        const icY = textDy + r.textH / 2 + off - icH / 2;
        const shift = Math.max(0, -icY);
        const c = document.createElement('canvas');
        const tx = textDx - r.pad, ty = textDy - r.pad + shift;
        c.width = Math.ceil(Math.max(tx + r.w, iconW)); c.height = Math.ceil(Math.max(icY + shift + icH, ty + r.h));
        const ctx = c.getContext('2d');
        ctx.drawImage(im, 0, o.iconTop * k, iconW * k, icH * k, 0, icY + shift, iconW, icH);
        const t = new Image();
        t.onload = () => { ctx.drawImage(t, tx, ty); el.src = c.toDataURL('image/png'); el.style.width = c.width + 'px'; el.__shift = shift; res(c.height); };
        t.src = r.url;
      };
      im.src = o.src;
    });
  }
  // One big display line (Black weight): gradient fill + hard edge shadow + glow, or an outline.
  // Shrinks to fit maxW. Returns per-letter spans (relative to the text's left edge) for letter animations.
  function line(s, text) {
    const t = String(text).replace(/\n/g, ' ');
    const c = document.createElement('canvas'); const ctx = c.getContext('2d');
    let fs = s.fs;
    const setF = () => { ctx.font = `900 ${fs}px ${FONT}`; ctx.letterSpacing = `${(s.ls || 0) * fs / 100}px`; };
    setF();
    while (ctx.measureText(t).width > s.maxW && fs > 20) { fs -= 2; setF(); }
    const tw = ctx.measureText(t).width;
    const P = s.pad ?? 70, lh = s.lh * fs / s.fs;
    c.width = Math.ceil(tw + 2 * P); c.height = Math.ceil(lh + 2 * P + (s.hard?.dy || 0));
    setF();
    const m = ctx.measureText('H');
    const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
    const by = P + (lh - (asc + desc)) / 2 + asc;
    const spans = [];
    for (let i = 0; i < t.length; i++) {
      if (/\s/.test(t[i])) continue;
      const a = ctx.measureText(t.slice(0, i)).width, b = ctx.measureText(t.slice(0, i + 1)).width;
      spans.push([Math.round(a), Math.round(b)]);
    }
    ctx.textBaseline = 'alphabetic';
    if (s.mode === 'outline') {
      ctx.lineJoin = 'round'; ctx.strokeStyle = s.stroke; ctx.lineWidth = (s.sw || 3) * 2;
      ctx.strokeText(t, P, by);
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fillText(t, P, by);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      const g = ctx.createLinearGradient(0, P, 0, P + lh);
      for (const [o, col] of s.grad) g.addColorStop(o, col);
      if (s.glow) { ctx.save(); ctx.shadowColor = s.glow.c; ctx.shadowBlur = s.glow.r; ctx.fillStyle = g; ctx.fillText(t, P, by); ctx.restore(); }
      if (s.hard) { ctx.fillStyle = s.hard.c; ctx.fillText(t, P, by + s.hard.dy); }
      ctx.fillStyle = g; ctx.fillText(t, P, by);
    }
    const x = Math.round(s.cx - tw / 2 - P), y = Math.round(s.y - P);
    return { url: c.toDataURL('image/png'), x, y, w: c.width, h: c.height, pad: P, fs, spans, textX: P };
  }
  // Headline split into two clips (first line / the rest). When the new text has fewer or more lines
  // than the design's, the block is re-centred on the same spot so the layout stays balanced.
  function head(el1, el2, spec, text, defText) {
    const h = block(spec, text);
    const d = defText != null ? block(spec, defText).lines : h.lines;
    const shift = (d - h.lines) * spec.lh / 2;
    const y = Math.max(120, h.y + shift);
    const L1 = h.pad + spec.lh;
    place(el1, h, h.x, y, L1, 0);
    place(el2, h, h.x, y + L1, h.h - L1, L1);
    return h;
  }

  // Stacks text blocks and chips vertically and anchors the stack: {bottom:y} | {center:y} | {top:y}.
  // items: {el, spec, text, gap} for text, {el, chip:true, text, gap} for a pill button.
  function stack(items, anchor) {
    const rows = items.map((it) => {
      const empty = !String(it.text ?? '').trim();
      if (empty) { it.el.style.display = 'none'; return null; }
      it.el.style.display = '';
      if (it.chip) return { it, h: 96, c: chip({ fs: 40 }, it.text) };
      const r = block({ ...it.spec, y: 0 }, it.text);
      return { it, h: r.textH, r };
    }).filter(Boolean);
    const total = rows.reduce((a, r, i) => a + r.h + (i ? (r.it.gap || 0) : 0), 0);
    let y = anchor.bottom != null ? anchor.bottom - total : anchor.center != null ? anchor.center - total / 2 : anchor.top;
    rows.forEach((row, i) => {
      if (i) y += row.it.gap || 0;
      if (row.c) place(row.it.el, row.c, 540 - row.c.chipW / 2 - row.c.padX, y - row.c.padY);
      else place(row.it.el, row.r, row.r.x, y - row.r.pad);
      row.top = y;
      y += row.h;
    });
    return rows;
  }
  // Instagram story header inside the phone ("you · now"): erases the baked words from the phone image
  // (row by row with the background colour next to them) and draws the edited ones. Story-space geometry.
  function storyUser(el, user, time) {
    if (!el.__orig) el.__orig = { src: el.src, left: parseFloat(el.style.left), top: parseFloat(el.style.top), width: parseFloat(el.style.width) };
    const o = el.__orig;
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        const k = im.naturalWidth / o.width;
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        const ctx = c.getContext('2d'); ctx.drawImage(im, 0, 0);
        const X0 = Math.round((441 - o.left) * k), X1 = Math.round((640 - o.left) * k);
        const Y0 = Math.round((720 - o.top) * k), Y1 = Math.round((750 - o.top) * k);
        // Fill each column with a vertical blend between the colours just above and below the words.
        const W = X1 - X0, H = Y1 - Y0;
        const T = ctx.getImageData(X0, Y0 - 2, W, 1).data, B = ctx.getImageData(X0, Y1 + 1, W, 1).data;
        const patch = ctx.createImageData(W, H);
        for (let y = 0; y < H; y++) { const f = (y + 2) / (H + 3); for (let x = 0; x < W; x++) for (let ch = 0; ch < 4; ch++) patch.data[(y * W + x) * 4 + ch] = T[x * 4 + ch] * (1 - f) + B[x * 4 + ch] * f; }
        ctx.putImageData(patch, X0, Y0);
        ctx.save(); ctx.scale(k, k); ctx.translate(-o.left, -o.top);
        const fs = 17.0177, lh = 20.1118, top = 724.32;
        const sp = { fs }; font(ctx, sp, true); const m = ctx.measureText('Hg');
        const base = top + (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
        ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff';
        const u = String(user ?? ''); ctx.fillText(u, 447.14, base); const uw = ctx.measureText(u).width;
        font(ctx, sp, false); ctx.globalAlpha = 0.6;
        const tt = String(time ?? '').trim(); if (tt) ctx.fillText('· ' + tt, 447.14 + uw + (u ? 9.3 : 0), base);
        ctx.restore();
        el.src = c.toDataURL('image/png'); res();
      };
      im.src = o.src;
    });
  }
  // Leader card on the Leaderboard: replaces the gold line ("Jazz is stealing the show!") in the exported card.
  // Card space: 792 px wide; the line sits at x 170, baseline 58.3, Lota Regular 32, gold.
  function leadLine(src, text) {
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        const k = im.naturalWidth / 792;
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        const ctx = c.getContext('2d'); ctx.drawImage(im, 0, 0);
        const bg = ctx.getImageData(Math.round(178 * k), Math.round(30 * k), 1, 1).data;
        ctx.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
        ctx.fillRect(Math.round(165 * k), Math.round(28 * k), Math.round(600 * k), Math.round(42 * k));
        ctx.save(); ctx.scale(k, k);
        let fs = 32; const s = { fs }; font(ctx, s, false);
        const t = String(text ?? '');
        while (ctx.measureText(t).width > 590 && fs > 20) { fs -= 1; s.fs = fs; font(ctx, s, false); }
        ctx.fillStyle = 'rgb(242,193,78)'; ctx.textBaseline = 'alphabetic'; ctx.fillText(t, 170, 58.3);
        ctx.restore();
        res(c.toDataURL('image/png'));
      };
      im.src = src;
    });
  }
  // Glass box behind the prize line on Last chance (Figma 589:7266): 900 px wide, radius 40, gradient border.
  function prizeBox(el, y, h) {
    const P = 60, W = 900;
    const c = document.createElement('canvas'); c.width = W + 2 * P; c.height = h + 2 * P;
    const x = c.getContext('2d');
    const path = () => { x.beginPath(); x.roundRect(P, P, W, h, 40); };
    const grad = (stops) => { const g = x.createLinearGradient(P, P, P + W * 0.5, P + h * 3); for (const [o, col] of stops) g.addColorStop(o, col); return g; };
    x.save(); x.shadowColor = 'rgba(15,5,41,.25)'; x.shadowBlur = 50; x.shadowOffsetY = 20; path(); x.fillStyle = 'rgba(24,18,60,.10)'; x.fill(); x.restore();
    path(); x.fillStyle = grad([[0, 'rgba(34,34,34,.12)'], [1, 'rgba(21,21,21,.04)']]); x.fill();
    path(); x.lineWidth = 1.5; x.strokeStyle = grad([[0, 'rgba(255,255,255,.45)'], [0.5, 'rgba(255,255,255,.08)'], [1, 'rgba(255,255,255,.25)']]); x.stroke();
    el.src = c.toDataURL('image/png');
    Object.assign(el.style, { left: (90 - P) + 'px', top: (y - P) + 'px', width: c.width + 'px' });
  }
  window.TX = { prizeBox, leadLine, storyUser, head, stack, line, img, withIcon, init, block, chip, place, runs, chipImg: null };
})();
