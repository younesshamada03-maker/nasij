// ستورات الوكالة، النسخة 5 («ليل الأركان»): الزيت السايل فـ WebGL، الحلقة 3D، الشريط اللي كيكبر فالوسط،
// الكتبة والكادرات، الفئات، الصور ديال المنتوج.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(pointer: fine)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let mx = .5, my = .4;
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth; my = e.clientY / innerHeight; }, { passive: true });

  // 1) الخلفية: زيت ذهبي سايل فوق خضرة الأركان، وحبات ضو كتطير بثلاث طبقات (كيتحركو مع السكرول)
  (function oil() {
    const cv = $('canvas.oil'); if (!cv) return;
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl) return;
    const vs = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
    const fs = `precision mediump float;uniform vec2 r;uniform float t;uniform vec2 m;uniform float s;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){vec2 uv=gl_FragCoord.xy/r;vec2 p=(gl_FragCoord.xy-.5*r)/r.y;p.y+=s*.25;float T=t*.045;
vec2 q=vec2(fbm(p*1.5+T),fbm(p*1.5+vec2(5.2,1.3)-T));
vec2 w=vec2(fbm(p*1.3+2.*q+vec2(1.7,9.2)+T*1.4),fbm(p*1.3+2.*q+vec2(8.3,2.8)-T));
float f=fbm(p*1.15+2.4*w);
float vein=clamp(pow(1.-abs(f-.56)*3.,7.),0.,1.);
vec3 bg=mix(vec3(.016,.05,.03),vec3(.075,.16,.1),smoothstep(.25,.95,f));
vec2 mm=(m-.5)*vec2(r.x/r.y,1.);mm.y=-mm.y;float md=length(p-mm);float light=.22+.78*exp(-md*md*2.6);
vec3 gold=mix(vec3(.62,.34,.06),vec3(1.,.86,.52),vein);
vec3 col=mix(bg,gold,vein*.34*light);
col+=vec3(1.,.82,.45)*pow(vein,5.)*.16*light;
for(int L=0;L<3;L++){float z=1.+float(L)*.9;vec2 g=p*z*2.6+vec2(sin(t*.05+float(L))*.4,t*.03*z+s*float(L+1)*.55);
vec2 id=floor(g);vec2 gv=fract(g)-.5;float rn=h(id+float(L)*13.1);
if(rn>.84){vec2 o=vec2(h(id+3.),h(id+7.))-.5;float d=length(gv-o*.55);float sz=.035+.05*h(id+5.);
col+=vec3(1.,.8,.42)*smoothstep(sz,0.,d)*(.22/z)*(.55+.45*sin(t*1.3+rn*50.));}}
col*=1.-.32*length(uv-.5);gl_FragColor=vec4(col,1.);}`;
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return gl.getShaderParameter(x, gl.COMPILE_STATUS) ? x : null; };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs); if (!v || !f) return;
    const pg = gl.createProgram(); gl.attachShader(pg, v); gl.attachShader(pg, f); gl.linkProgram(pg); if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) return;
    gl.useProgram(pg);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const al = gl.getAttribLocation(pg, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(pg, 'r'), uT = gl.getUniformLocation(pg, 't'), uM = gl.getUniformLocation(pg, 'm'), uS = gl.getUniformLocation(pg, 's');
    const q = innerWidth < 780 ? .42 : .55;
    const size = () => { cv.width = Math.round(innerWidth * q); cv.height = Math.round(innerHeight * q); gl.viewport(0, 0, cv.width, cv.height); };
    size(); addEventListener('resize', size);
    let last = 0, sm = .5, smy = .4, ss = 0; const t0 = performance.now();
    const frame = n => {
      requestAnimationFrame(frame);
      if (document.hidden || n - last < 33) return; last = n;
      sm += (mx - sm) * .05; smy += (my - smy) * .05; ss += (scrollY / innerHeight - ss) * .08;
      gl.uniform2f(uR, cv.width, cv.height); gl.uniform1f(uT, reduce ? 20 : (n - t0) / 1000); gl.uniform2f(uM, sm, smy); gl.uniform1f(uS, ss);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    requestAnimationFrame(frame);
  })();

  // 2) الظهور ملي كيبان العنصر (3D)، والأرقام كيحسبو
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: .1 });
  $$('[data-rv],.split:not(.in)').forEach(el => io.observe(el));
  $$('[data-num]').forEach(el => {
    const t = Number(el.dataset.num); if (!t || reduce) return;
    const o = new IntersectionObserver(es => { if (!es[0].isIntersecting) return; o.disconnect(); const t0 = performance.now();
      (function f(n) { const k = Math.min(1, (n - t0) / 1400); el.textContent = Math.round(t * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0); });
    o.observe(el);
  });

  // 3) الفيديوهات: كيتحملو وكيخدمو غير ملي كيبانو
  const vo = new IntersectionObserver(es => es.forEach(e => { const v = e.target;
    if (e.isIntersecting) { if (v.dataset.src && !v.src) v.src = v.dataset.src; const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); }), { rootMargin: '160px' });
  $$('video').forEach(v => vo.observe(v));

  // 4) الهيدر، شريط التقدم، والكادرات كيدورو فـ 3D مع السكرول
  const hd = $('.hd'), pr = $('.prog'), scs = $$('[data-sc]');
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const y = scrollY, h = document.documentElement.scrollHeight - innerHeight;
    if (hd) hd.classList.toggle('solid', y > 20); if (pr) pr.style.setProperty('--p', h > 0 ? (y / h).toFixed(4) : 0);
    if (reduce) return;
    scs.forEach(sec => { const r = sec.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 200) return;
      const k = clamp(((r.top + r.height / 2) - innerHeight / 2) / innerHeight, -1, 1);
      $$('.frame', sec).forEach((fr, i) => { fr.style.setProperty('--sy', (k * (i % 2 ? 14 : -16)).toFixed(2) + 'deg'); const v = $('.fv', fr); if (v) v.style.setProperty('--py', (k * 40).toFixed(1)); });
      const sp = $('.spin', sec); if (sp) sp.style.marginTop = (k * 40).toFixed(1) + 'px';
    });
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true }); onScroll();

  // 5) الحلقة ديال المنتوجات فـ 3D فالهيرو
  (function orbit() {
    const st = $('[data-orbit]'); if (!st) return;
    const ob = $('.orbit', st), it = $$('.orb', st), n = it.length; if (!n) return;
    let a = 0, v = .34, vt = .34, last = performance.now(), drag = null, tx = 0, tz = 0, gx = 0, gy = 0;
    const R = () => { const w = st.clientWidth, x = w < 600 ? w * .37 : Math.min(w * .44, 300); return { x, z: x * .6 }; };
    let rr = R(); addEventListener('resize', () => { rr = R(); });
    const vis = { on: true }; new IntersectionObserver(es => { vis.on = es[0].isIntersecting; }).observe(st);
    st.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') vt = .06; });
    st.addEventListener('pointerleave', () => { vt = .34; });
    st.addEventListener('pointerdown', e => { drag = { x: e.clientX, a, moved: false }; vt = 0; });
    addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 6) drag.moved = true; a = drag.a + dx / 160; });
    addEventListener('pointerup', () => { if (drag) { st._moved = drag.moved; drag = null; vt = .34; } });
    st.addEventListener('click', e => { if (st._moved) { e.preventDefault(); st._moved = false; } }, true);
    if (!fine && window.DeviceOrientationEvent) addEventListener('deviceorientation', e => { if (e.gamma == null) return; gx = clamp(e.gamma / 30, -1, 1); gy = clamp((e.beta - 45) / 40, -1, 1); }, { passive: true });
    const tick = n2 => {
      requestAnimationFrame(tick);
      const dt = Math.min(.05, (n2 - last) / 1000); last = n2;
      if (!vis.on || document.hidden) return;
      v += (vt - v) * .06; if (!reduce && !drag) a += v * dt;
      const ex = fine ? mx - .5 : gx / 2, ey = fine ? my - .5 : gy / 2;
      tx += ((-6 - ey * 10) - tx) * .06; tz += ((ex * 4) - tz) * .06;
      ob.style.setProperty('--tx', tx.toFixed(2) + 'deg'); ob.style.setProperty('--tz', tz.toFixed(2) + 'deg');
      let fi = 0, fz = -1e9; const t = n2 / 1000;
      it.forEach((el, k) => {
        const th = a + k * Math.PI * 2 / n, x = Math.sin(th) * rr.x, z = Math.cos(th) * rr.z, y = Math.sin(t * 1.2 + k * 1.7) * 9 - z * .32;
        const sc = .78 + .32 * (z / rr.z + 1) / 2; el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) scale(${sc.toFixed(3)})`;
        el.style.zIndex = String(Math.round(z + 1000)); el.style.opacity = (.28 + .72 * Math.pow((z / rr.z + 1) / 2, 1.4)).toFixed(3);
        if (z > fz) { fz = z; fi = k; }
      });
      it.forEach((el, k) => el.classList.toggle('front', k === fi));
    };
    requestAnimationFrame(tick);
  })();

  // 6) الشريط: كيدوز من ليمن لليسر بلا توقف، اللي وصل للوسط كيكبر شوية ويرجع، وملي الكليان يبرك عليه كيحبس ويكبر
  $$('[data-flow]').forEach(fl => {
    const tr = $('.flow-t', fl); const base = $$('.fi', tr); if (!base.length) return;
    const sp0 = Number(fl.dataset.speed) || 46;
    let items = [], step = 0, W = 0, fw = 0, cw = 0, o = 0, v = sp0, vt = sp0, held = null, hover = false, drag = null, rel, last = performance.now(), on = true;
    const layout = () => {
      fw = base[0].offsetWidth || 240; const gap = innerWidth < 780 ? 16 : 26; step = fw + gap; cw = fl.clientWidth;
      items.forEach(x => { if (!base.includes(x.el)) x.el.remove(); });
      const els = base.slice();
      while (els.length * step < cw + step * 3 || els.length < base.length * 2) base.forEach(b => { const c = b.cloneNode(true); c.setAttribute('aria-hidden', 'true'); $$('a,button', c).forEach(z => z.setAttribute('tabindex', '-1')); tr.appendChild(c); els.push(c); });
      W = els.length * step; items = els.map((el, k) => ({ el, k, s: 1 }));
      $$('video', tr).forEach(x => vo.observe(x));
    };
    layout(); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 250); });
    new IntersectionObserver(es => { on = es[0].isIntersecting; }).observe(fl);
    const pause = () => { vt = 0; }, resume = () => { if (!hover && !held && !drag) vt = sp0; };
    const release = () => { clearTimeout(rel); rel = setTimeout(() => { held = null; resume(); }, 2600); };
    fl.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; hover = true; pause(); const f = e.target.closest('.fi'); held = f || null; });
    fl.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; hover = false; held = null; resume(); });
    fl.addEventListener('pointerdown', e => { clearTimeout(rel); drag = { x: e.clientX, y: e.clientY, o, moved: false }; held = e.target.closest('.fi'); pause(); });
    addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; if (!drag.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - drag.y)) { drag.moved = true; fl.classList.add('drag'); held = null; } if (drag.moved) o = drag.o - dx; });
    addEventListener('pointerup', e => { if (!drag) return; fl._moved = drag.moved; drag = null; fl.classList.remove('drag'); if (e.pointerType !== 'mouse') release(); else if (!hover) resume(); });
    addEventListener('pointercancel', () => { if (drag) { drag = null; fl.classList.remove('drag'); release(); } });
    fl.addEventListener('click', e => { if (fl._moved) { e.preventDefault(); e.stopPropagation(); fl._moved = false; } }, true);
    fl.addEventListener('focusin', e => { held = e.target.closest('.fi'); pause(); });
    fl.addEventListener('focusout', () => { held = null; resume(); });
    const tick = n => {
      requestAnimationFrame(tick);
      const dt = Math.min(.05, (n - last) / 1000); last = n;
      if (!on || document.hidden || !W) return;
      v += (vt - v) * .08; if (!reduce) o += v * dt;
      const mid = cw / 2;
      items.forEach(x => {
        let px = ((x.k * step - o) % W + W) % W - step;
        const d = (px + fw / 2 - mid) / step;
        const isH = held === x.el;
        const target = isH ? 1.3 : 1 + .2 * Math.exp(-d * d * 2.2);
        x.s += (target - x.s) * .12;
        const ry = clamp(d * -16, -38, 38), tz = -Math.min(2.2, Math.abs(d)) * 50 + (isH ? 60 : 0);
        x.el.style.transform = `translate3d(${px.toFixed(1)}px,0,${tz.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) scale(${x.s.toFixed(3)})`;
        x.el.style.zIndex = String(isH ? 999 : Math.round(200 - Math.abs(d) * 20));
        x.el.classList.toggle('mid', Math.abs(d) < .5 && !held);
        x.el.classList.toggle('on', isH);
      });
    };
    requestAnimationFrame(tick);
  });

  // 7) الآراء: الأسطوانة كتحبس ملي الكليان يحط صبعو
  $$('[data-ring]').forEach(m => { let tm;
    m.addEventListener('touchstart', () => { clearTimeout(tm); m.classList.add('hold'); }, { passive: true });
    m.addEventListener('touchend', () => { clearTimeout(tm); tm = setTimeout(() => m.classList.remove('hold'), 2600); }, { passive: true });
  });

  // 8) الكارطات والكادرات كيتميلو مع الماوس، والبوطونات المغناطيسية
  if (fine && !reduce) $$('[data-tilt]').forEach(el => {
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.style.setProperty('--ry', (x * 12).toFixed(2) + 'deg'); el.style.setProperty('--rx', (-y * 10).toFixed(2) + 'deg'); });
    el.addEventListener('pointerleave', () => { el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg'); });
  });
  if (fine && !reduce) $$('.mag').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.translate = `${((e.clientX - r.left) / r.width - .5) * 10}px ${((e.clientY - r.top) / r.height - .5) * 8}px`; });
    b.addEventListener('pointerleave', () => { b.style.translate = ''; });
  });

  // 9) الفئات: الزر كيتزلق، والمنتوجات كيتفلترو بلا ما الصفحة تتحمل
  const tabs = $('.tabs'), grid = $('[data-grid]');
  if (tabs && grid) {
    const ind = $('.tab-ind', tabs), note = $('[data-catnote]');
    const place = b => { if (!ind || !b) return; ind.style.left = b.offsetLeft + 'px'; ind.style.width = b.offsetWidth + 'px'; };
    const pick = (id, push) => {
      $$('button', tabs).forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
      const cur = $(`button[data-tab="${id}"]`, tabs); place(cur);
      let i = 0; $$('.pc', grid).forEach(c => { const on = !id || c.dataset.cat === id; c.hidden = !on; if (on) { c.style.setProperty('--i', i++ % 12); c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; } });
      if (note) note.textContent = (cur && cur.dataset.note) || '';
      if (push) { const u = new URL(location.href); if (id) u.searchParams.set('c', id); else u.searchParams.delete('c'); history.replaceState(null, '', u); }
    };
    $$('button', tabs).forEach(b => b.addEventListener('click', () => pick(b.dataset.tab, true)));
    const notes = window.WKNOTES || {};
    $$('button', tabs).forEach(b => { b.dataset.note = notes[b.dataset.tab] || ''; });
    pick(grid.dataset.cur || '', false);
    addEventListener('resize', () => place($('button[aria-selected=true]', tabs)));
    document.fonts && document.fonts.ready.then(() => place($('button[aria-selected=true]', tabs)));
  }

  // 10) الصور ديال المنتوج: كيتقلبو فـ 3D
  const gal = $('[data-gal]');
  if (gal) {
    const fs = $$('.gal-f', gal), ths = $$('[data-g]', gal); let cur = 0, auto;
    const show = i => { cur = (i + fs.length) % fs.length; fs.forEach((f, k) => f.classList.toggle('on', k === cur)); ths.forEach((b, k) => b.setAttribute('aria-selected', String(k === cur))); };
    ths.forEach(b => b.addEventListener('click', () => { clearInterval(auto); show(Number(b.dataset.g)); }));
    let x0 = null; const main = $('.gal-main', gal);
    main.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    main.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { clearInterval(auto); show(cur + (dx > 0 ? 1 : -1)); } x0 = null; }, { passive: true });
    if (fs.length > 1 && !reduce) auto = setInterval(() => show(cur + 1), 4500);
  }

  // 11) السلة كتقفز ملي كتزيد منتوج
  document.addEventListener('click', e => { if (e.target.closest('[data-add],[data-addform]')) { const c = $('.cartbtn'); if (c) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } } });
})();
