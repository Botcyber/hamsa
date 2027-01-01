/*!
 * دورك — المقدمة + شريط التحميل
 * intro.js  |  v2.0   —  يعتمد على intro.css فقط
 *
 * ══════════════════════════════════════════════════════════════════════
 *  الدمج في التطبيق (٣ خطوات):
 *
 *  1) حطّ الملفات جنب index.html:   intro.css , intro.js , intro.mp4
 *  2) في <head>:  <link rel="stylesheet" href="intro.css">
 *     قبل </body>: <script src="intro.js"></script>
 *  3) بعد سطر boot() في app.js، اربط إشارة الجاهزية الحقيقية (اختياري بس مفضّل):
 *
 *        window.__dorakBoot = boot();     // boot() بترجّع Promise بعد تعديل بسيط
 *
 *     وابدأ المقدمة:
 *
 *        DorakIntro.start({ onDone: function(){ /* الصفحة الرئيسية *\/ } });
 *
 *  ── الفيديو ──
 *  مسار الفيديو في متغير واحد تحت: INTRO_VIDEO. لو الملف مش موجود أو فشل
 *  تحميله، المقدمة بتكمل بفولباك CSS (لوجو + زوم + توهج) ومش بتستنى حاجة.
 *
 *  ── التقدّم ──
 *  الشريط مش مؤقّت أعمى: كل مرحلة بتعمل فحص حقيقي (نسخة الملفات، تحميل
 *  أصول الصفحة، جاهزية الرسم، صلاحية الحساب) وبتبلّغ بنسبتها. لو مرحلة
 *  خلصت بسرعة، الشريط يستنى باقي وقتها عندها بدل ما يقفز.
 * ══════════════════════════════════════════════════════════════════════
 */
(function (win, doc) {
  'use strict';

  /* ====== مسار فيديو المقدمة (غيّره من هنا وبس) ====== */
  var INTRO_VIDEO = 'intro.mp4';

  var DEFAULTS = {
    video: INTRO_VIDEO,
    holdMs: 320,        /* ثبات على ١٠٠٪ قبل الخروج */
    exitMs: 420,        /* مدة الاختفاء */
    maxMs: 12000,       /* سقف أمان: مهما حصل، التطبيق يفتح */
    taskTimeout: 2600,  /* أقصى انتظار لمهمة واحدة */
    freezeAt: null,     /* لقطة ثابتة عند لحظة معينة (للديمو/السكرين شوت) */
    onDone: null,
    onProgress: null
  };

  /* المراحل: min = أقل وقت تقف عنده (ms)، weight = نسبة الشريط */
  var STAGES = [
    { key: 'version', label: 'بنتحقق من النسخة…', min: 1200, weight: 22 },
    { key: 'data',    label: 'بنحمّل بياناتك…',   min: 1650, weight: 36 },
    { key: 'page',    label: 'بنجهّز الصفحة…',    min: 1200, weight: 28 },
    { key: 'account', label: 'بنراجع حسابك…',     min: 950,  weight: 14 }
  ];

  var ICON =
    '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<rect width="64" height="64" rx="15" fill="#132033"/>' +
    '<rect x="16" y="16" width="32" height="32" rx="9" fill="#ffc53d"/>' +
    '<circle cx="26" cy="26" r="3.4" fill="#3a2600"/>' +
    '<circle cx="38" cy="38" r="3.4" fill="#3a2600"/>' +
    '<circle cx="32" cy="32" r="3.4" fill="#3a2600"/>' +
    '</svg>';

  var CUBE =
    '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<defs>' +
    '<linearGradient id="dkG1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".5" stop-color="#ffc53d"/><stop offset="1" stop-color="#ff8a00"/></linearGradient>' +
    '<linearGradient id="dkG2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#ffab1f"/></linearGradient>' +
    '<linearGradient id="dkG3" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d98500"/><stop offset="1" stop-color="#a35f00"/></linearGradient>' +
    '</defs>' +
    '<path d="M50 8 L86 27 L50 46 L14 27 Z" fill="url(#dkG2)"/>' +
    '<path d="M14 27 L50 46 L50 90 L14 71 Z" fill="url(#dkG1)"/>' +
    '<path d="M86 27 L86 71 L50 90 L50 46 Z" fill="url(#dkG3)"/>' +
    '<circle cx="50" cy="27" r="4.6" fill="#7a4400" opacity=".85"/>' +
    '<circle cx="32" cy="36" r="4.6" fill="#7a4400" opacity=".55"/>' +
    '<circle cx="68" cy="36" r="4.6" fill="#5c3200" opacity=".55"/>' +
    '<circle cx="32" cy="57" r="4.6" fill="#7a4400" opacity=".45"/>' +
    '<circle cx="32" cy="72" r="4.6" fill="#7a4400" opacity=".35"/>' +
    '<circle cx="68" cy="57" r="4.6" fill="#4a2800" opacity=".45"/>' +
    '</svg>';

  var DOTS = (function () {
    var out = '', xs = [8, 18, 27, 38, 47, 58, 67, 76, 86, 93];
    for (var i = 0; i < xs.length; i++) {
      out += '<i style="--x:' + xs[i] + '%;--s:' + (2 + (i % 3)) + 'px;' +
             '--t:' + (6.5 + (i % 4) * 1.4) + 's;--d:' + (i * 0.75).toFixed(2) + 's;' +
             '--dx:' + ((i % 2 ? 1 : -1) * (10 + i * 3)) + 'px"></i>';
    }
    return out;
  })();

  /* ============================================================ الحالة */

  var cfg = {}, root = null, els = null, raf = 0;
  var t0 = 0, running = false, finished = false, freezing = false;
  var cur = 0, stageStart = 0, base = 0, taskDone = false, taskP = 0;
  var resolvedAt = 0, shown = 0, exitAt = 0, exiting = false;

  /* ========================================================= المساعدات */

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOut(k) { return 1 - (1 - k) * (1 - k); }

  function safeGet(k) { try { return win.localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { win.localStorage.setItem(k, v); } catch (e) {} }

  function now() { return win.performance && win.performance.now ? win.performance.now() : Date.now(); }

  /* ======================================== المهام الحقيقية لكل مرحلة */

  /* ١) النسخة: نقارن بصمة ملفات الصفحة مع آخر بصمة محفوظة + نتأكد إن السيرفر رد */
  function taskVersion(report) {
    var parts = [];
    var nodes = doc.querySelectorAll('script[src],link[rel="stylesheet"]');
    for (var i = 0; i < nodes.length; i++) {
      parts.push(nodes[i].getAttribute('src') || nodes[i].getAttribute('href') || '');
    }
    var sig = parts.join('|');
    var h = 0;
    for (var j = 0; j < sig.length; j++) h = (h * 31 + sig.charCodeAt(j)) | 0;
    var stamp = String(h);
    var old = safeGet('dorak.intro.build');
    safeSet('dorak.intro.build', stamp);
    var changed = !!old && old !== stamp;
    report(0.5);

    // دايمًا '?' — version.json والـpathname مش معاهم query، فـ'&' كان بيكسر الطلب
    var bust = '?_=' + Date.now();
    var head = function () {
      return fetch(location.pathname + bust, { method: 'HEAD', cache: 'no-store' })
        .then(function () { report(1); })
        .catch(function () { report(1); });
    };
    var v = fetch('version.json' + bust, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (json) {
        var ver = json && (json.v || json.version);
        if (ver) {
          var seen = safeGet('dorak.intro.version');
          changed = changed || (!!seen && seen !== String(ver));
          safeSet('dorak.intro.version', String(ver));
        }
        return head();
      })
      .catch(head);

    return v.then(function () {
      return { versionChanged: changed };
    });
  }

  /* ٢) البيانات: بنعدّ أصول الصفحة الحقيقية (استايلات/سكربتات/صور) لحد ما تخلص */
  function taskData(report) {
    var nodes = doc.querySelectorAll('script[src],link[rel="stylesheet"],img[src]');
    var total = nodes.length || 1;
    var start = now();

    function doneCount() {
      var n = 0;
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i], tag = el.tagName;
        if (tag === 'LINK') { if (el.sheet) n++; }
        else if (tag === 'IMG') { if (el.complete) n++; }
        else {
          var e = win.performance && win.performance.getEntriesByName ?
                  win.performance.getEntriesByName(el.src) : null;
          if (!e || !e.length || e[e.length - 1].responseEnd > 0) n++;
        }
      }
      return n;
    }

    return new Promise(function (resolve) {
      var tick = function () {
        var n = doneCount();
        report(clamp(n / total, 0, 1));
        if (n >= total || now() - start > 1800) { resolve({ assets: total }); return; }
        setTimeout(tick, 70);
      };
      if (doc.readyState === 'complete') { resolve({ assets: total }); return; }
      tick();
    });
  }

  /* ٣) الصفحة: خطوط + رسم أول إطار فعلي */
  function taskPage(report) {
    report(0.35);
    var fonts = (doc.fonts && doc.fonts.ready) ? doc.fonts.ready : Promise.resolve();
    var fontsCap = new Promise(function (r) { setTimeout(r, 400); });
    return Promise.race([fonts, fontsCap]).then(function () {
      report(0.7);
      return new Promise(function (resolve) {
        var fin = function () { report(1); resolve(); };
        if (win.requestIdleCallback) {
          win.requestIdleCallback(function () {
            win.requestAnimationFrame(function () { win.requestAnimationFrame(fin); });
          }, { timeout: 320 });
        } else {
          setTimeout(fin, 260);
        }
      });
    });
  }

  /* ٤) الحساب: بنستنى إشارة التطبيق الحقيقية لو موجودة، وإلا نفحص الجلسة المحلية */
  function taskAccount(report) {
    report(0.3);
    var boot = win.__dorakBoot;
    if (boot && typeof boot.then === 'function') {
      return boot.then(function () { report(1); return { account: 'boot' }; },
                       function () { report(1); return { account: 'boot-failed' }; });
    }
    var token = safeGet('dorak_token') || safeGet('dorak.session');
    report(1);
    return Promise.resolve({ account: token ? 'signed-in' : 'guest' });
  }

  var TASKS = {
    version: taskVersion,
    data: taskData,
    page: taskPage,
    account: taskAccount
  };

  /* ============================================================= البناء */

  function build() {
    root = doc.createElement('div');
    root.className = 'dk-intro';
    root.setAttribute('aria-hidden', 'true');

    var html = '';

    html += '<div class="dk-media">';
    html += '<div class="dk-fb">' +
              '<div class="dk-fb-zoom"></div>' +
              '<div class="dk-fb-ring"></div>' +
              '<div class="dk-fb-dots">' + DOTS + '</div>' +
              '<div class="dk-fb-logo">' +
                '<div class="dk-fb-mark">' + CUBE + '</div>' +
                '<div class="dk-fb-word">دورك</div>' +
                '<div class="dk-fb-sub">العابك مع صحابك، أونلاين</div>' +
              '</div>' +
            '</div>';
    if (cfg.video) {
      html += '<video class="dk-video" src="' + cfg.video + '" poster="intro-poster.jpg" ' +
              'autoplay muted playsinline preload="auto" ' +
              'disablepictureinpicture aria-hidden="true"></video>';
    }
    html += '</div>';

    html += '<div class="dk-fx">' +
              '<div class="dk-vignette"></div>' +
              '<div class="dk-scrim"></div>' +
              '<div class="dk-grain"></div>' +
            '</div>';

    html += '<div class="dk-hud">' +
              '<div class="dk-stage">' + ICON + '<span class="dk-stage-txt">' + STAGES[0].label + '</span></div>' +
              '<div class="dk-track"><div class="dk-fill"></div></div>' +
              '<div class="dk-pct" dir="ltr">0%</div>' +
            '</div>';

    root.innerHTML = html;
    doc.body.appendChild(root);

    els = {
      video: root.querySelector('.dk-video'),
      fb: root.querySelector('.dk-fb'),
      stage: root.querySelector('.dk-stage'),
      stageTxt: root.querySelector('.dk-stage-txt'),
      fill: root.querySelector('.dk-fill'),
      pct: root.querySelector('.dk-pct')
    };
    els.curLabel = STAGES[0].label;

    /* الفيديو: مجرد خلفية — لو ظهر يبان، ولو فشل الفولباك بيفضل مكانه */
    if (els.video) {
      var v = els.video;
      hasVideo = true;
      var ok = function () { root && root.classList.add('has-video'); };
      v.addEventListener('ended', function () { videoEnded = true; });
      v.addEventListener('playing', ok);
      v.addEventListener('canplay', ok);
      // لو الفيديو فشل: نعتبره خلص فورًا عشان الفولباك يشتغل والتطبيق يفتح
      v.addEventListener('error', function () { videoEnded = true; });
      try {
        var p = v.play();
        if (p && p.catch) p.catch(function () { videoEnded = true; });
      } catch (e) {}
    }
  }

  /* ================================================== الشريط والمراحل */

  function simulate(t) {
    /* نفس منحنى الشريط لو كل المهام خلصت في وقتها — بيستخدم للقطات الثابتة */
    var acc = 0, bs = 0;
    for (var i = 0; i < STAGES.length; i++) {
      if (t >= acc + STAGES[i].min) { bs += STAGES[i].weight; acc += STAGES[i].min; }
      else {
        var p = clamp((t - acc) / STAGES[i].min, 0, 1);
        return { pct: bs + STAGES[i].weight * easeOut(p), stage: i };
      }
    }
    return { pct: 100, stage: STAGES.length - 1 };
  }

  function totalMin() {
    var s = 0;
    for (var i = 0; i < STAGES.length; i++) s += STAGES[i].min;
    return s;
  }

  function setStage(i) {
    if (els.curLabel === STAGES[i].label) return;
    els.curLabel = STAGES[i].label;
    if (freezing) { els.stageTxt.textContent = STAGES[i].label; return; }
    els.stage.classList.add('dk-swap');
    (function (txt) {
      setTimeout(function () {
        if (!els) return;
        els.stageTxt.textContent = txt;
        els.stage.classList.remove('dk-swap');
      }, 140);
    })(STAGES[i].label);
  }

  function paint(pct, stageIdx) {
    els.fill.style.width = pct.toFixed(2) + '%';
    els.pct.textContent = (pct >= 99.6 ? 100 : Math.floor(pct)) + '%';
    if (typeof stageIdx === 'number') setStage(stageIdx);
    if (cfg.onProgress) cfg.onProgress(Math.round(pct));
  }

  /* تشغيل مهمة المرحلة */
  function runTask(i) {
    taskDone = false;
    taskP = 0;
    var task = TASKS[STAGES[i].key];
    if (!task) { taskDone = true; return; }

    var settled = false;
    var report = function (x) {
      if (settled) return;
      taskP = clamp(typeof x === 'number' ? x : 0, 0, 1);
    };
    var finish = function () {
      if (settled) return;
      settled = true;
      taskDone = true;
      resolvedAt = now();
    };

    var guard = setTimeout(finish, cfg.taskTimeout);
    try {
      var r = task(report);
      if (r && typeof r.then === 'function') {
        r.then(function () { clearTimeout(guard); finish(); },
               function () { clearTimeout(guard); finish(); });
      } else {
        clearTimeout(guard);
        finish();
      }
    } catch (e) {
      clearTimeout(guard);
      finish();
    }
  }

  /* ========================================================== الحلقة */

  var videoEnded = false, hasVideo = false;

  function step(t) {
    if (!running) return;

    /* ---- لو وقفنا على سقف الأمان، نخرج فورًا ---- */
    if (t >= cfg.maxMs && !exiting) { beginExit(); }

    if (exiting) {
      if (t >= exitAt + cfg.exitMs) { finish(); return; }
      raf = win.requestAnimationFrame(step);
      return;
    }

    var stage = STAGES[cur];
    var elapsed = t - stageStart;
    var timeP = clamp(elapsed / stage.min, 0, 1);
    var local;

    var e = easeOut(timeP);   /* ٠ ← ١ على مدة المرحلة */

    if (!taskDone) {
      /* المهمة لسه شغالة: نمشي بالوقت أو بالنسبة الحقيقية (أيهما أعلى) ونسقّف عند ٩٠٪ */
      local = Math.min(Math.max(e, taskP), 0.9);
    } else if (timeP < 1) {
      /* خلصت بدري: نكمل بنفس منحنى الوقت لحد ١٠٠٪ بالظبط في آخر المرحلة */
      local = e;
    } else {
      /* خلصت متأخرة: نطلع آخر ١٠٪ في ربع ثانية عشان مايحصلش قفزة */
      local = 0.9 + 0.1 * clamp((t - resolvedAt) / 240, 0, 1);
    }

    shown = base + stage.weight * local;
    paint(shown, cur);

    var stageOver = taskDone && timeP >= 1 &&
                    (resolvedAt <= stageStart + stage.min || t >= resolvedAt + 240);

    if (stageOver) {
      base += stage.weight;
      if (cur < STAGES.length - 1) {
        cur++;
        stageStart = t;
        runTask(cur);
      } else {
        paint(100, STAGES.length - 1);
        // لو فيه فيديو لسه شغال، نستناه يخلص (بس السقف ١٢ ثانية بيحكم في الأول)
        if (hasVideo && !videoEnded && t < cfg.maxMs) {
          raf = win.requestAnimationFrame(step);
          return;
        }
        beginExit();
      }
    }

    raf = win.requestAnimationFrame(step);
  }

  function beginExit() {
    exiting = true;
    exitAt = now() - t0;
    root.classList.add('dk-out');
  }

  function finish() {
    if (finished) return;
    finished = true;
    running = false;
    if (raf) win.cancelAnimationFrame(raf);
    if (els && els.video) { try { els.video.pause(); els.video.removeAttribute('src'); } catch (e) {} }
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null; els = null;
    if (cfg.onDone) cfg.onDone();
  }

  /* ============================================================ الواجهة */

  function start(opts) {
    if (running || root) return;
    cfg = {};
    for (var k in DEFAULTS) cfg[k] = DEFAULTS[k];
    if (opts) for (var o in opts) if (opts.hasOwnProperty(o) && opts[o] !== undefined) cfg[o] = opts[o];

    /* احترام تقليل الحركة: منشغّلش الفيديو */
    if (win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches) cfg.video = null;
    if (opts && opts.tasks) for (var tk in opts.tasks) if (opts.tasks[tk]) TASKS[tk] = opts.tasks[tk];

    build();

    /* وضع اللقطة الثابتة (للديمو والسكرين شوت) */
    if (cfg.freezeAt !== null && cfg.freezeAt !== undefined) {
      freezing = true;
      var s = simulate(cfg.freezeAt);
      paint(s.pct, s.stage);
      return;
    }

    t0 = now();
    stageStart = 0;
    base = 0;
    cur = 0;
    shown = 0;
    running = true;
    paint(0, 0);
    runTask(0);
    raf = win.requestAnimationFrame(step);
  }

  function stop() {
    running = false;
    if (raf) win.cancelAnimationFrame(raf);
    if (els && els.video) { try { els.video.pause(); } catch (e) {} }
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null; els = null; finished = true;
  }

  win.DorakIntro = {
    start: start,
    stop: stop,
    version: '2.0',
    video: INTRO_VIDEO,
    totalMs: totalMin() + DEFAULTS.holdMs + DEFAULTS.exitMs
  };
})(window, document);
