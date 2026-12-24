// النسخة 3: العسل الذايب (WebGL)، الـ 3D مع الماوس، الكتبة اللي كتطلع، البوطونات المغناطيسية، الفئات والفيديوهات.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;

  // ── العسل الذايب: shader صغير، كيوقف ملي ما كيبانش ──
  function honey(cv) {
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) { cv.style.background = 'radial-gradient(circle at 70% 40%,#5a3206,#0b0805 70%)'; return; }
    const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const fs = `precision mediump float;uniform vec2 r;uniform float t;uniform vec2 m;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){vec2 uv=gl_FragCoord.xy/r.y;uv+=m*.08;
vec2 q=vec2(fbm(uv*1.3+t*.05),fbm(uv*1.3+vec2(5.2,1.3)-t*.04));
vec2 w=vec2(fbm(uv*1.3+2.*q+vec2(1.7,9.2)+t*.03),fbm(uv*1.3+2.*q+vec2(8.3,2.8)));
float f=fbm(uv*1.2+2.6*w);
vec3 c=mix(vec3(.035,.022,.01),vec3(.42,.2,.02),smoothstep(.25,.75,f));
c=mix(c,vec3(.95,.58,.1),smoothstep(.55,.9,f)*.9);
c+=pow(smoothstep(.72,1.,f),4.)*vec3(1.,.9,.6)*1.2;
c+=vec3(.9,.6,.2)*pow(max(0.,1.-length(gl_FragCoord.xy/r-vec2(.25,.55))*1.6),3.)*.25;
vec2 v=gl_FragCoord.xy/r-.5;c*=1.-dot(v,v)*1.1;gl_FragColor=vec4(c,1.);}`;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    const ur = gl.getUniformLocation(pr, 'r'), ut = gl.getUniformLocation(pr, 't'), um = gl.getUniformLocation(pr, 'm');
    let on = true, mx = 0, my = 0, tx = 0, ty = 0, t0 = performance.now();
    const k = Math.min(window.devicePixelRatio || 1, 1.5) * (innerWidth < 780 ? .45 : .5);
    const size = () => { cv.width = Math.max(2, cv.clientWidth * k | 0); cv.height = Math.max(2, cv.clientHeight * k | 0); gl.viewport(0, 0, cv.width, cv.height); };
    size(); addEventListener('resize', size);
    if (fine) addEventListener('pointermove', e => { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; }, { passive: true });
    new IntersectionObserver(es => { on = es[0].isIntersecting; if (on && !calm) requestAnimationFrame(draw); }).observe(cv);
    function draw(now) {
      mx += (tx - mx) * .04; my += (ty - my) * .04;
      gl.uniform2f(ur, cv.width, cv.height); gl.uniform1f(ut, calm ? 20 : (now - t0) / 1000); gl.uniform2f(um, mx, -my);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (on && !calm) requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }
  $$('canvas.honey').forEach(honey);

  // ── الكتبة والكادرات كيبانو ملي كتوصل ليهم ──
  const rv = $$('[data-rv],.split:not(.in)');
  if (calm || !('IntersectionObserver' in window)) rv.forEach(e => e.classList.add('in'));
  else { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: .12 }); rv.forEach(e => io.observe(e)); }

  // ── الأرقام كيتحسبو ──
  $$('[data-num]').forEach(el => {
    const n = parseInt(el.dataset.num, 10); if (!n || calm) return;
    el.textContent = '0';
    new IntersectionObserver((es, o) => { if (!es[0].isIntersecting) return; o.disconnect();
      const t0 = performance.now(), d = 1600;
      const step = now => { const p = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - p, 4); el.textContent = Math.round(n * e); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step); }).observe(el);
  });

  // ── 3D مع الماوس: البطاقات، الكادرات، والبوكال الكبير ──
  if (fine && !calm) {
    $$('[data-tilt]').forEach(el => {
      el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.setProperty('--ry', ((x - .5) * 14).toFixed(2) + 'deg'); el.style.setProperty('--rx', ((.5 - y) * 12).toFixed(2) + 'deg');
        el.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--my', (y * 100).toFixed(1) + '%'); });
      el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
    });
    $$('[data-stage]').forEach(st => {
      addEventListener('pointermove', e => { const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
        st.style.setProperty('--ry', (x * -22).toFixed(2) + 'deg'); st.style.setProperty('--rx', (y * 14).toFixed(2) + 'deg'); }, { passive: true });
    });
    // البوطونات المغناطيسية
    $$('.mag').forEach(b => {
      b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * .22).toFixed(1)}px,${((e.clientY - r.top - r.height / 2) * .3).toFixed(1)}px)`; });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  } else if (!calm && window.DeviceOrientationEvent && !fine) {
    // فالتليفون: البوكال كيتحرك شوية مع الميلان
    const st = $$('[data-stage]');
    addEventListener('deviceorientation', e => { if (e.gamma == null) return; st.forEach(s => { s.style.setProperty('--ry', (Math.max(-20, Math.min(20, e.gamma)) * -.8).toFixed(1) + 'deg'); s.style.setProperty('--rx', ((Math.max(10, Math.min(70, e.beta)) - 40) * .3).toFixed(1) + 'deg'); }); }, { passive: true });
  }

  // ── الرأس، شريط التقدم، والـ parallax ديال أزيلال ──
  const hd = $('.hd'), prog = $('.prog i'), par = $$('[data-par] .origin-v');
  let tick = false;
  const onScroll = () => { tick = false; const y = scrollY, H = document.documentElement.scrollHeight - innerHeight;
    if (hd) hd.classList.toggle('solid', y > 30); if (prog) prog.style.setProperty('--p', H > 0 ? (y / H).toFixed(4) : 0);
    if (!calm) par.forEach(v => { const r = v.parentElement.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) v.style.setProperty('--py', ((r.top + r.height / 2 - innerHeight / 2) * -.12).toFixed(1) + 'px'); }); };
  addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(onScroll); } }, { passive: true }); onScroll();

  // ── الفئات مع المؤشر اللي كيتزلق ──
  const grid = $('[data-grid]'), note = $('[data-catnote]'), tabs = $('.tabs'), ind = $('.tab-ind');
  const cats = {}; (window.WKCATS || []).forEach(c => { cats[c.id] = c.short; });
  function moveInd() { const b = tabs && $('[aria-selected=true]', tabs); if (!b || !ind) return; ind.style.left = b.offsetLeft + 'px'; ind.style.width = b.offsetWidth + 'px'; }
  function show(id, push) {
    if (!grid) return;
    $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === id ? 'true' : 'false')); moveInd();
    let i = 0; $$('.pc', grid).forEach(c => { const on = id === 'all' || c.dataset.cat === id; c.hidden = !on; if (on) c.style.setProperty('--i', i++ % 12); });
    if (note) note.textContent = id === 'all' ? '' : (cats[id] || '');
    grid.classList.remove('anim'); void grid.offsetWidth; if (!calm) grid.classList.add('anim');
    const sel = $('[aria-selected=true]', tabs); if (sel && sel.scrollIntoView && push) sel.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' });
    if (push) { const u = new URL(location.href); if (id === 'all') u.searchParams.delete('c'); else u.searchParams.set('c', id); history.replaceState(null, '', u.pathname + u.search + '#shop'); }
  }
  $$('[data-tab]').forEach(b => b.addEventListener('click', () => show(b.dataset.tab, true)));
  if (grid && grid.dataset.cur) show(grid.dataset.cur, false);
  addEventListener('resize', moveInd); if (document.fonts) document.fonts.ready.then(moveInd);

  // ── السلة: العداد كينطّ ملي كتزيد ──
  document.addEventListener('click', e => { if (e.target.closest('[data-add],[data-addform]')) { const c = $('.cartbtn'); if (c) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } } });

  // ── الباقات: كتجرها بالماوس ──
  $$('[data-drag]').forEach(el => { let x0 = 0, s0 = 0, on = false;
    el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; on = true; x0 = e.clientX; s0 = el.scrollLeft; el.classList.add('drag'); });
    addEventListener('pointerup', () => { on = false; el.classList.remove('drag'); });
    el.addEventListener('pointermove', e => { if (on) el.scrollLeft = s0 - (e.clientX - x0); }); });

  // ── الفيديوهات: كيخدمو غير ملي كيبانو ──
  const vids = $$('video[data-src]');
  if (!calm && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { const v = e.target;
      if (e.isIntersecting) { if (!v.src) v.src = v.dataset.src; const p = v.play(); if (p && p.catch) p.catch(() => {}); } else if (!v.paused) v.pause(); }), { rootMargin: '150px 0px', threshold: .1 });
    vids.forEach(v => io.observe(v));
  }
})();
