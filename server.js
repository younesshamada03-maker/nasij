'use strict';
const express = require('express');
const path = require('node:path');
const { sessionMiddleware, csrfCheck } = require('./src/auth');
const { q, setting } = require('./src/db');
const { layout, h } = require('./src/ui');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (!req.path.startsWith('/files/')) res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});
app.use('/static', express.static(path.join(__dirname, 'public'), { maxAge: '1d' }));
app.get('/favicon.ico', (req, res) => res.redirect('/static/favicon.svg'));
app.get('/healthz', (req, res) => res.json({ ok: true }));

// صفحات الهبوط العامة والدومينات الخاصة بالمسوّقين (بدون جلسة)
app.use(require('./src/routes/landing').router);

// الطلبيات من السطورات وشركة التوصيل و Claude: JSON أو form، بدون جلسة
const machineBody = [express.json({ limit: '5mb', type: ['application/json', 'application/*+json', 'text/plain'] }), express.urlencoded({ extended: true, limit: '5mb' })];
app.use(['/hooks', '/mcp', '/api'], ...machineBody);
app.use(require('./src/routes/hooks'));
app.use(require('./src/routes/api').router);

// واجهة المستعملين
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(sessionMiddleware);
app.use(csrfCheck);
app.use(require('./src/routes/common').router);
app.use('/m', require('./src/routes/growth'));
app.use('/m', require('./src/routes/marketer'));
app.use('/f', require('./src/routes/factory'));
app.use(require('./src/routes/ops'));
app.use('/admin', require('./src/routes/admin'));

app.use((req, res) => res.status(404).send(layout(req, 'الصفحة غير موجودة', '<div class="card empty"><p>هذه الصفحة غير موجودة.</p><a class="btn" href="/">الرجوع</a></div>')));
app.use((err, req, res, next) => {
  console.error(err);
  if (req.path.startsWith('/hooks') || req.path.startsWith('/api') || req.path.startsWith('/mcp')) return res.status(500).json({ ok: false, error: err.message });
  res.status(500).send(layout(req, 'خطأ', `<div class="card empty"><p>وقع خطأ: ${h(err.message)}</p><a class="btn" href="javascript:history.back()">الرجوع</a></div>`));
});

// متابعة مهام توليد الصور والفيديو
require('./src/ai').startWorker();

// تنظيف الجلسات المنتهية
setInterval(() => q.run('DELETE FROM sessions WHERE expires_at < ?', new Date().toISOString()), 3600e3).unref();

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => console.log(`${setting('platform_name')} يعمل على http://localhost:${PORT}`));
