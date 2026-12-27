// الطلب ديال ستور الوكالة: السلة فالتليفون (localStorage)، الفورمولير ديال الخلاص عند الاستلام، والأحداث ديال البيكسل.
(function () {
  'use strict';
  const W = window.WK; if (!W) return;
  const u = W.ui, KEY = 'wk-cart-' + W.slug, P = {};
  W.products.forEach(p => { P[p.id] = p; });
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Number(n).toLocaleString('fr-MA') + ' ' + W.cur;
  const ev = (name, data) => { try { if (window.fbq) fbq('track', name, data || {}); } catch (e) {} try { if (window.ttq) ttq.track(name === 'Purchase' ? 'CompletePayment' : name, data || {}); } catch (e) {} };
  let cart = []; try { cart = JSON.parse(localStorage.getItem(KEY) || '[]').filter(i => P[i.pid] && P[i.pid].sizes[i.size]); } catch (e) { cart = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} paint(); };
  const sub = () => cart.reduce((a, i) => a + P[i.pid].sizes[i.size].price * i.qty, 0);
  const fee = s => (W.free && s >= W.free) ? 0 : W.fee;
  function add(pid, size, qty) {
    if (!P[pid]) return;
    size = Math.max(0, Math.min(P[pid].sizes.length - 1, Number(size) || 0)); qty = Math.max(1, Math.min(50, Number(qty) || 1));
    const ex = cart.find(i => i.pid === pid && i.size === size);
    if (ex) ex.qty = Math.min(50, ex.qty + qty); else cart.push({ pid, size, qty });
    ev('AddToCart', { content_ids: [pid], content_type: 'product', value: P[pid].sizes[size].price * qty, currency: 'MAD' });
    save();
  }
  function paint() {
    const n = cart.reduce((a, i) => a + i.qty, 0);
    $$('[data-count]').forEach(e => { e.textContent = n; });
    const box = $('[data-lines]'), tot = $('[data-totals]'), form = $('[data-cod]');
    if (!box) return;
    if (sheet.dataset.sub && W.sub) form.hidden = false;
    else if (!cart.length) { box.innerHTML = `<p class="empty">${esc(u.empty)}</p>`; tot.innerHTML = ''; form.hidden = true; return; }
    form.hidden = false;
    box.innerHTML = cart.map((i, k) => { const p = P[i.pid], z = p.sizes[i.size];
      return `<div class="line">${p.img ? `<img class="im" src="${esc(p.img)}" alt="">` : '<span class="ph"></span>'}<div><b>${esc(p.name)}</b><small>${esc(z.l)} · ${money(z.price)}</small>
      <div class="lq"><button type="button" data-lq="${k}" data-d="-1" aria-label="-">−</button><span>${i.qty}</span><button type="button" data-lq="${k}" data-d="1" aria-label="+">+</button></div></div><b>${money(z.price * i.qty)}</b></div>`; }).join('');
    if (sheet.dataset.sub && W.sub) { box.innerHTML = `<div class="line">${P[W.sub.pid].img ? `<img class="im" src="${esc(P[W.sub.pid].img)}" alt="">` : '<span class="ph"></span>'}<div><b>${esc(P[W.sub.pid].name)}</b><small>${esc(u.sub2)}</small></div><b>${money(W.sub.price)}</b></div>`;
      tot.innerHTML = `<div><span>${esc(u.ship)}</span><b>${esc(u.free)}</b></div><div class="t"><span>${esc(u.total)}</span><b>${money(W.sub.price)}</b></div>`; return; }
    const s = sub(), f = fee(s), left = W.free ? W.free - s : 0;
    tot.innerHTML = (W.free ? `<div class="freebar">${left > 0 ? esc(u.freeLeft.replace('{x}', money(left))) : esc(u.freeOk)}<i><b style="width:${Math.min(100, Math.round(s / W.free * 100))}%"></b></i></div>` : '')
      + `<div><span>${esc(u.sub)}</span><b>${money(s)}</b></div><div><span>${esc(u.ship)}</span><b>${f ? money(f) : (W.feeNote && !cart.every(i => P[i.pid].pack) ? esc(W.feeNote) : esc(u.free))}</b></div><div class="t"><span>${esc(u.total)}</span><b>${money(s + f)}</b></div>`;
  }
  const sheet = $('#cart'); let lastFocus = null;
  function open() { if (!sheet) return; lastFocus = document.activeElement; sheet.hidden = false; document.body.style.overflow = 'hidden'; paint();
    if (cart.length) ev('InitiateCheckout', { value: sub(), currency: 'MAD', num_items: cart.length });
    const f = $('[data-cod] input', sheet); setTimeout(() => (cart.length && f ? f : $('.x', sheet)).focus(), 30); }
  function close() { delete sheet.dataset.sub; paint(); sheet.hidden = true; document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 1800); }

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-add]');
    if (a) { add(a.dataset.add, a.dataset.size, 1);
      if (a.hasAttribute('data-open')) open(); else { const t = a.textContent; a.textContent = u.added; a.classList.add('done'); setTimeout(() => { a.textContent = t; a.classList.remove('done'); }, 1300); }
      return; }
    if (e.target.closest('[data-open-cart]')) return open();
    if (e.target.closest('[data-close]')) return close();
    const lq = e.target.closest('[data-lq]');
    if (lq) { const i = cart[Number(lq.dataset.lq)]; if (!i) return; i.qty += Number(lq.dataset.d); if (i.qty < 1) cart.splice(Number(lq.dataset.lq), 1); save(); return; }
    const qb = e.target.closest('[data-q]');
    if (qb) { const inp = qb.parentElement.querySelector('input'); inp.value = Math.max(1, Math.min(50, (Number(inp.value) || 1) + Number(qb.dataset.q))); return; }
    if (e.target.closest('[data-addform]')) { const f = e.target.closest('form'); add(f.dataset.buy, (f.querySelector('[name=size]:checked') || f.querySelector('[name=size]')).value, f.qty.value); toast(u.added); return; }
    if (e.target.closest('[data-sub]')) { // الاشتراك: باك الفطور فالطلب، والملاحظة كتقول بلي اشتراك
      if (W.sub && P[W.sub.pid]) { sheet.dataset.sub = '1'; open(); } }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet && !sheet.hidden) close(); });
  const buy = $('[data-buy]');
  if (buy) buy.addEventListener('submit', e => { e.preventDefault(); add(buy.dataset.buy, (buy.querySelector('[name=size]:checked') || buy.querySelector('[name=size]')).value, buy.qty.value); open(); });

  async function send(form, body) {
    const err = $('[data-err]', form), btn = $('button[type=submit]', form);
    err.hidden = true; btn.disabled = true;
    try {
      const r = await fetch(`/wakala/s/${W.slug}/order`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || u.err);
      return j;
    } catch (x) { err.textContent = x.message || u.err; err.hidden = false; btn.disabled = false; return null; }
  }
  const cod = $('[data-cod]');
  if (cod) cod.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(cod).entries());
    const miss = ['name', 'phone', 'city'].find(k => !String(fd[k] || '').trim());
    if (miss) { const err = $('[data-err]', cod); err.textContent = u[miss]; err.hidden = false; cod[miss].focus(); return; }
    const isSub = !!sheet.dataset.sub;
    const j = await send(cod, Object.assign(fd, { lang: W.L, kind: isSub ? 'subscription' : 'order', items: isSub ? [] : cart }));
    if (j) { if (!isSub) { cart = []; save(); } location.href = j.url; }
  });
  const ws = $('[data-ws]');
  if (ws) ws.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(ws).entries());
    const j = await send(ws, Object.assign(fd, { lang: W.L, kind: 'wholesale' }));
    if (j) { ev('Lead'); location.href = j.url; }
  });
  $$('[data-ev]').forEach(a => a.addEventListener('click', () => ev(a.dataset.ev)));
  if (window.WKVC) ev('ViewContent', { content_ids: [WKVC.id], content_name: WKVC.name, content_type: 'product', value: WKVC.value, currency: 'MAD' });
  // Purchase: غير فصفحة الشكر، ومرة وحدة لكل طلب
  if (window.WKBUY) { const k = 'wk-buy-' + WKBUY.id; try { if (!sessionStorage.getItem(k)) { ev('Purchase', { value: WKBUY.value, currency: 'MAD', content_ids: WKBUY.ids, content_type: 'product' }); sessionStorage.setItem(k, '1'); } } catch (e) { ev('Purchase', { value: WKBUY.value, currency: 'MAD' }); } }
  W.repaint = paint;
  paint();
})();
