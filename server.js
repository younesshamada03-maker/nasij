'use strict';
const express = require('express');
const path = require('node:path');
const { sessionMiddleware, csrfCheck } = require('./src/auth');
const { q, setting } = require('./src/db');
const { layout, h } = require('./src/ui');

const app = express();
app.disable('x-powered-by');
// Render puts Cloudflare in front of its own proxy, so the visitor is two hops back.
// With 1, req.ip was Cloudflare's address and the order and login limits counted per Cloudflare server, not per visitor.
app.set('trust proxy', 2);

// أي ملف كيخرج من مجلد الرفع: ما كيتنفذ فيه حتى كود، وإلا ماشي تصويرة/فيديو/صوت كيتحمل بلا ما يتفتح
const UPLOADS_DIR = path.join(require('./src/db').DATA_DIR, 'uploads');
const { SAFE_EXT } = require('./src/safefile');
app.use((req, res, next) => {
  const sendFile = res.sendFile.bind(res);
  res.sendFile = function (fp, ...rest) {
    const abs = path.resolve(String(fp));
    if (abs.startsWith(UPLOADS_DIR + path.sep)) {
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'");
      if (!SAFE_EXT.has(path.extname(abs).toLowerCase())) { res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('Content-Disposition', 'attachment'); }
    }
    return sendFile(fp, ...rest);
  };
  next();
});
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (!req.path.startsWith('/files/')) res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});
// اللغة (العربية، الدارجة، الإنجليزية)
app.use(require('./src/i18n').middleware);
require('./src/i18n').route(app);
app.use('/static', express.static(path.join(__dirname, 'public'), { maxAge: '1d' }));
app.get('/favicon.ico', (req, res) => res.redirect('/static/favicon.svg'));
app.get('/healthz', (req, res) => res.json({ ok: true }));

// صفحات الهبوط العامة والدومينات الخاصة بالمسوّقين (بدون جلسة)
app.use(require('./src/routes/landing').router);
app.use(require('./src/routes/store').pub);
app.use(require('./src/routes/agency').files);
// ستورات الكليان ديال الوكالة (عمومية، الطلب بلا حساب)
// مواقع الصالونات (data.kind === 'salon'): حجز موعد، قبل ستورات الوكالة
app.use(require('./src/routes/wakala-dash').designInject);
app.use(require('./src/routes/wakala-cars').router);
app.use(require('./src/routes/wakala-salon').router);
app.use(require('./src/routes/wakala-store').router);
// Webhook واتساب من Meta (جسم خام للتحقق من التوقيع)
app.use(require('./src/routes/wa').hook);
app.use(require('./src/wakala/dash-wa').hook);

// الطلبيات من السطورات وشركة التوصيل و Claude: JSON أو form، بدون جلسة
const machineBody = [express.json({ limit: '5mb', type: ['application/json', 'application/*+json', 'text/plain'] }), express.urlencoded({ extended: true, limit: '5mb' })];
app.use(['/hooks', '/mcp', '/api'], ...machineBody);
app.use(require('./src/routes/hooks'));
// موصل Claude لكل مسوّق (/mcp/m/...) قبل موصل الإدارة (/mcp/:token)
app.use(require('./src/mcp-marketer').router);
app.use(require('./src/routes/api').router);

// واجهة المستعملين
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(sessionMiddleware);
app.use(csrfCheck);
// الأفيلييت بوحدو دابا: الأجنحة الأخرى مخبيين (ماشي ممسوحين). WINGS=all كيرجعهم.
// وكيل واتساب (/wa، /admin/wa، /m/agents) ولا باين: طلب المستعمل 28/12.
if (process.env.WINGS !== 'all') {
  const HIDE = [/^\/m\/(studio|test|claude|own|stores|import|welcome|ai)(\/|$)/, /^\/mystore(\/|$)/, /^\/c(\/|$)/,
    /^\/admin\/(lab|dropship|clients|agency|markets|transfer)(\/|$)/, /^\/f\/lab(\/|$)/, /^\/(for|join)\/(coop|business)(\/|$)/];
  const HOMES = { admin: '/admin', marketer: '/m/home', factory: '/f/products', agent: '/agent', warehouse: '/warehouse', client: '/wakala#app' };
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    if (req.path === '/m' || req.path === '/m/') return res.redirect(HOMES.marketer);
    if (req.path === '/f' || req.path === '/f/') return res.redirect(HOMES.factory);
    if (HIDE.some(re => re.test(req.path))) return res.redirect((req.user && HOMES[req.user.role]) || '/');
    next();
  });
}
// وكالة AI: واجهة بوحدها فـ /wakala، والإدارة ديالها فـ /admin/wakala
// جناح الكوسميتيك: /beauty، /beauty/app و /admin/beauty
require('./src/beauty').init();
require('./src/beauty').start();
require('./src/backup').start();
try { const r = require('./src/cities-ma').seed(require('./src/db').q); if (r.added || r.priced) console.log('cities', r); } catch (e) { console.error('cities seed', e.message); }
app.use(require('./src/routes/beauty'));
app.use(require('./src/routes/wakala').router);
app.use(require('./src/routes/wakala-dash').router);
app.use(require('./src/routes/hub').router);
app.use(require('./src/routes/runs'));
app.use(require('./src/routes/waauth').router);
app.use(require('./src/routes/common').router);
app.use(require('./src/routes/agency').pub);
app.use('/mystore', require('./src/routes/store').me);
app.use('/c', require('./src/routes/agency').client);
app.use('/wa', require('./src/routes/wa').team);
app.use('/m/agents', require('./src/routes/wa').mk);
app.use('/m/test', require('./src/auth').requireRole('marketer'), require('./src/routes/testlab'));
app.use('/m/ads', require('./src/routes/adeliads'));
app.use('/m', require('./src/routes/mhome'));
app.use('/m', require('./src/routes/launch'));
app.use('/m', require('./src/routes/studio'));
app.use('/m', require('./src/routes/assistant'));
app.use('/m', require('./src/routes/growth'));
app.use('/m', require('./src/routes/claude'));
app.use('/m', require('./src/routes/marketer'));
app.use('/f/lab', require('./src/routes/lab').factory);
app.use('/f', require('./src/routes/factory'));
app.use(require('./src/routes/ops'));
app.use('/admin/wa', require('./src/routes/wa').admin);
app.use('/admin/lab', require('./src/routes/lab').admin);
app.use('/admin/radar', require('./src/routes/radar'));
app.use('/admin/health', require('./src/routes/radar').health);
app.use('/admin/clients', require('./src/routes/agency').admin);
app.use('/admin/wakala/store', require('./src/routes/wakala-store').admin);
app.use('/admin/wakala/dash', require('./src/routes/wakala-dash').admin);
app.use('/admin/wakala', require('./src/routes/wakala').admin);
app.use('/admin', require('./src/routes/expand'));
app.use('/admin', require('./src/routes/admin'));

app.use((req, res) => res.status(404).send(layout(req, 'الصفحة غير موجودة', '<div class="card empty"><p>هذه الصفحة غير موجودة.</p><a class="btn" href="/">الرجوع</a></div>')));
app.use((err, req, res, next) => {
  console.error(err);
  if (req.path.startsWith('/hooks') || req.path.startsWith('/api') || req.path.startsWith('/mcp')) return res.status(500).json({ ok: false, error: err.message });
  res.status(500).send(layout(req, 'خطأ', `<div class="card empty"><p>وقع خطأ: ${h(err.message)}</p><a class="btn" href="javascript:history.back()">الرجوع</a></div>`));
});

// متابعة مهام توليد الصور والفيديو
require('./src/ai').startWorker();
require('./src/launch');
require('./src/research');
require('./src/engine').startWorker();
require('./src/lab').startDaily();
require('./src/radar').startDaily();
// وكيل واتساب (لا يرسل إلا إذا فُعّل وربطت الإدارة WhatsApp Business API) و Autopilot الإعلانات
require('./src/waagent').start();
require('./src/autopilot').start();

// ملخص واتساب كل ساعة للمسوّقين الذين فعّلوه (يعمل فقط إذا أُضيف WhatsApp Business API)
setInterval(() => require('./src/logic').runHourlyDigests().catch(e => console.error('wa digest', e)), 10 * 60e3).unref();

// تنظيف الجلسات المنتهية
setInterval(() => q.run('DELETE FROM sessions WHERE expires_at < ?', new Date().toISOString()), 3600e3).unref();
// الخلاص كل 48 ساعة (payout_interval_days): كل ساعة كتتصاوب فاتورة السحب لأي حساب حان الموعد ديالو، والإدارة كتحول الفلوس.
// الطلبيات اللي كتسنى المخزون كترجع للتأكيد ملي المعمل يزيد الستوك
setInterval(() => { try { require('./src/logic').releaseWaiting(); } catch (e) { console.error('stock release', e.message); } }, 60e3).unref();
setInterval(() => { try { require('./src/logic').runDuePayouts(null); } catch (e) { console.error('payouts', e.message); } }, 3600e3).unref();

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => console.log(`${setting('platform_name')} يعمل على http://localhost:${PORT}`));
