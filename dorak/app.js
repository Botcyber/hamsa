/* دورك — واجهة التطبيق
   الخطوة ٣: اللوبي + الغرف + الشات
   كل حاجة بتتكلم مع السيرفر عن طريق دوال RPC، مفيش أي وصول مباشر للجداول. */
(function () {
  "use strict";

  var CFG = window.DORAK_CONFIG || {};
  var KEY = "dorak_token";
  var MUTE_KEY = "dorak_mute";
  var memToken = null;

  var state = {
    token: null,
    account: null,
    stats: null,
    screen: "boot",
    lobby: null,
    room: null,
    roomVersion: 0,
    createGame: "ludo",
    createMax: 2,
    photos: {},
    photoMiss: {}
  };

  var pollTimer = null;
  var wakeLock = null;
  var timerInt = null;
  var timeoutSent = {};
  var myMoves = [];
  var lastRoomsHtml = "";
  var lastGamesHtml = "";

  /* ------------------------------------------------------------------ أدوات */

  function el(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // أرقام لاتينية: أوضح في الجداول والعدادات من «٠» اللي بتتشبه بنقطة
  function ar(x) {
    return String(x == null ? "" : x);
  }

  // أرقام عربية-هندية لسطور النقاط
  var AR_D = ["٠","١","٢","٣","٤","٥","٦","٧","٨","٩"];
  function arN(x) {
    return String(x == null ? 0 : x).replace(/[0-9]/g, function (d) { return AR_D[+d]; });
  }

  function firstChar(s) {
    var arr = Array.from(String(s || "").trim());
    return arr.length ? arr[0] : "د";
  }

  // صورة الحساب: <img> لو فيه صورة محفوظة، وإلا الحرف/الإيموجي
  // هل المتصفح قادر يرسم الرمز ده؟ (بنقارن عرضه بعرض رمز غير موجود)
  var _glyphCache = {};
  function glyphOk(ch) {
    if (!ch) return false;
    if (_glyphCache[ch] != null) return _glyphCache[ch];
    var ok = true;
    try {
      var cv = document.createElement("canvas");
      cv.width = 40; cv.height = 40;
      var c2 = cv.getContext("2d");
      c2.font = "28px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
      c2.textBaseline = "top";
      c2.fillText("\uE000", 2, 2);
      var a = c2.measureText("\uE000").width;
      c2.clearRect(0, 0, 40, 40);
      c2.fillText(ch, 2, 2);
      var b = c2.measureText(ch).width;
      ok = (Math.abs(b - a) > 0.5) && b > 0;
    } catch (e) { ok = true; }
    _glyphCache[ch] = ok;
    return ok;
  }

  // أول حرف من الاسم — بديل آمن لأي رمز مش مدعوم
  function nameInitial(name) {
    var arr = Array.from(String(name || "").trim());
    for (var i = 0; i < arr.length; i++) {
      var ch = arr[i];
      if (/[\u0600-\u06FF\u0750-\u077F]/.test(ch)) return ch;          // عربي
      if (/[A-Za-z]/.test(ch)) return ch.toUpperCase();                     // لاتيني
    }
    return "د";
  }

  // بترجع رمز آمن: الصورة لو موجودة، وإلا الرمز اللي اختاره لو المتصفح بيرسمه،
  // وإلا أول حرف من اسمه (عشان مفيش مربع فاضي)
  function safeAv(txt, name) {
    var t = String(txt == null ? "" : txt).trim();
    if (!t) return nameInitial(name);
    var arr = Array.from(t);
    if (arr.length === 1 && !glyphOk(arr[0])) return nameInitial(name);
    if (arr.length > 1 && !glyphOk(arr[0])) return nameInitial(name);
    return t;
  }

  function avHtml(id, fallback, name) {
    var p = id && state.photos[id];
    if (p) return '<img src="' + esc(p) + '" alt="">';
    return esc(safeAv(fallback, name));
  }

  function fetchPhotos(ids) {
    if (!state.token || !ids || !ids.length) return Promise.resolve();
    var want = [];
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (id && !state.photos[id] && !state.photoMiss[id] && want.indexOf(id) < 0) want.push(id);
    }
    if (!want.length) return Promise.resolve();
    return rpc("dorak_photos", { p_token: state.token, p_ids: want })
      .then(function (res) {
        var got = res.photos || {};
        for (var k in got) {
          if (Object.prototype.hasOwnProperty.call(got, k)) state.photos[k] = got[k];
        }
        for (var j = 0; j < want.length; j++) if (!got[want[j]]) state.photoMiss[want[j]] = 1;
      })
      .catch(function () {
        for (var j = 0; j < want.length; j++) state.photoMiss[want[j]] = 1;
      });
  }

  var SCREENS = {
    boot: "screen-boot",
    auth: "screen-auth",
    lobby: "screen-lobby",
    room: "screen-room",
    home: "screen-home",
    bag: "screen-bag",
    chat: "screen-chat",
    rank: "screen-rank",
    fatal: "screen-fatal"
  };

  function showScreen(name) {
    var bootNode = el("screen-boot");
    var fadingBoot = !!(bootNode && !bootNode.hidden && name !== "boot");
    if (fadingBoot) {
      bootNode.classList.add("is-out");
      setTimeout(function () {
        bootNode.hidden = true;
        bootNode.classList.remove("is-out");
      }, 360);
    }
    Object.keys(SCREENS).forEach(function (k) {
      var n = el(SCREENS[k]);
      if (!n) return;
      if (fadingBoot && n === bootNode) return;
      n.hidden = true;
    });
    state.screen = name;
    var node = el(SCREENS[name]);
    if (node) node.hidden = false;

    var withNav = (name === "lobby" || name === "home" || name === "bag" || name === "chat");
    var nav = el("nav");
    if (nav) nav.hidden = !withNav;
    document.body.classList.toggle("has-nav", withNav);
    updateNav();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function updateNav() {
    var btns = document.querySelectorAll(".nav-btn");
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle("is-on", btns[i].getAttribute("data-go") === state.screen);
    }
  }

  var toastTimer = null;
  function toast(msg) {
    var t = el("toast");
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    t.classList.add("is-on");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove("is-on");
      t.hidden = true;
    }, 2600);
  }

  function setErr(id, msg) {
    var n = el(id);
    if (!n) return;
    if (!msg) { n.textContent = ""; n.hidden = true; return; }
    n.textContent = msg;
    n.hidden = false;
  }

  function busy(btn, on, label) {
    if (!btn) return;
    var isCtl = (btn.tagName === "BUTTON" || btn.tagName === "INPUT");
    if (on) {
      if (!btn.dataset.label) btn.dataset.label = btn.textContent;
      btn.textContent = label || "لحظة...";
      if (isCtl) btn.disabled = true; else btn.classList.add("is-busy");
    } else {
      if (btn.dataset.label) btn.textContent = btn.dataset.label;
      if (isCtl) btn.disabled = false;
      btn.classList.remove("is-busy");
    }
  }

  function hasArabic(s) { return /[\u0600-\u06FF]/.test(String(s || "")); }

  /* ------------------------------------------------------- رسم الألعاب */

  var ART = {
    ludo: '<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#0b1224"/>' +
      '<rect x="6" y="6" width="22" height="22" rx="6" fill="#ff5a5f"/>' +
      '<rect x="36" y="6" width="22" height="22" rx="6" fill="#3ddc97"/>' +
      '<rect x="6" y="36" width="22" height="22" rx="6" fill="#ffc53d"/>' +
      '<rect x="36" y="36" width="22" height="22" rx="6" fill="#4d8dff"/>' +
      '<circle cx="32" cy="32" r="9" fill="#e9eefb"/><circle cx="32" cy="32" r="3.6" fill="#0b1224"/></svg>',
    domino: '<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#0b1224"/>' +
      '<rect x="9" y="11" width="19" height="42" rx="5" fill="#e9eefb"/>' +
      '<circle cx="15" cy="20" r="2.4" fill="#0b1224"/><circle cx="22" cy="27" r="2.4" fill="#0b1224"/>' +
      '<circle cx="15" cy="34" r="2.4" fill="#0b1224"/><circle cx="22" cy="43" r="2.4" fill="#0b1224"/>' +
      '<rect x="36" y="11" width="19" height="42" rx="5" fill="#ffc53d"/>' +
      '<circle cx="42" cy="20" r="2.4" fill="#0b1224"/><circle cx="49" cy="28" r="2.4" fill="#0b1224"/>' +
      '<circle cx="42" cy="36" r="2.4" fill="#0b1224"/><circle cx="49" cy="44" r="2.4" fill="#0b1224"/></svg>',
    backgammon: '<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#0b1224"/>' +
      '<rect x="5" y="5" width="54" height="54" rx="7" fill="#243252"/>' +
      '<path d="M11 11 L17 26 L23 11 Z" fill="#ffc53d"/><path d="M23 11 L29 26 L35 11 Z" fill="#4d8dff"/>' +
      '<path d="M35 11 L41 26 L47 11 Z" fill="#ffc53d"/><path d="M47 11 L53 26 L53 11 Z" fill="#4d8dff"/>' +
      '<path d="M11 53 L17 38 L23 53 Z" fill="#4d8dff"/><path d="M23 53 L29 38 L35 53 Z" fill="#ffc53d"/>' +
      '<path d="M35 53 L41 38 L47 53 Z" fill="#4d8dff"/></svg>',
    chess: '<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#0b1224"/>' +
      '<rect x="6" y="6" width="52" height="52" rx="7" fill="#1b2740"/>' +
      '<circle cx="32" cy="21" r="7.5" fill="#e9eefb"/><path d="M25 29h14l-2.5 12h-9z" fill="#e9eefb"/>' +
      '<rect x="21" y="42" width="22" height="6" rx="3" fill="#e9eefb"/>' +
      '<rect x="18" y="50" width="28" height="4" rx="2" fill="#e9eefb"/></svg>',
    billiards: '<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#0b1224"/>' +
      '<circle cx="32" cy="32" r="21" fill="#10192c" stroke="#2b3959" stroke-width="2"/>' +
      '<circle cx="32" cy="32" r="10" fill="#e9eefb"/>' +
      '<text x="32" y="36.5" font-size="12" font-weight="bold" text-anchor="middle" fill="#0b1224" font-family="sans-serif">8</text></svg>'
  };

  function artOf(key) {
    if (window.DorakArt && typeof window.DorakArt.card === "function") {
      var c = window.DorakArt.card(key);
      if (c) return c;
    }
    return ART[key] || "";
  }

  function gameName(key) {
    var list = (state.lobby && state.lobby.games) || [];
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i].name;
    return key;
  }

  /* ------------------------------------------------------------------ صوت */

  var Sound = (function () {
    var ctx = null;
    var muted = false;
    try { muted = window.localStorage.getItem(MUTE_KEY) === "1"; } catch (e) {}

    function ensure() {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch (e) { return null; }
      }
      if (ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }

    function blip(freq, dur, vol, type) {
      if (muted) return;
      var c = ensure();
      if (!c) return;
      try {
        var o = c.createOscillator();
        var g = c.createGain();
        o.type = type || "sine";
        o.frequency.value = freq;
        g.gain.value = vol || 0.05;
        o.connect(g);
        g.connect(c.destination);
        var t = c.currentTime;
        g.gain.setValueAtTime(vol || 0.05, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.start(t);
        o.stop(t + dur + 0.02);
      } catch (e) {}
    }

    return {
      play: function (name) {
        if (muted) return;
        if (name === "msg") blip(660, 0.09, 0.04, "sine");
        else if (name === "join") { blip(520, 0.08, 0.04, "sine"); setTimeout(function () { blip(780, 0.09, 0.04, "sine"); }, 90); }
        else if (name === "tap") blip(440, 0.05, 0.03, "triangle");
        else if (name === "move") blip(300, 0.07, 0.05, "triangle");
        else if (name === "capture") { blip(210, 0.08, 0.06, "sawtooth"); setTimeout(function () { blip(150, 0.1, 0.05, "sawtooth"); }, 60); }
        else if (name === "win") { blip(523, 0.1, 0.05, "sine"); setTimeout(function () { blip(659, 0.1, 0.05, "sine"); }, 110); setTimeout(function () { blip(784, 0.18, 0.05, "sine"); }, 220); }
        else if (name === "lose") { blip(330, 0.14, 0.05, "sine"); setTimeout(function () { blip(247, 0.22, 0.05, "sine"); }, 150); }
      },
      isMuted: function () { return muted; },
      toggle: function () {
        muted = !muted;
        try { window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (e) {}
        if (!muted) blip(700, 0.08, 0.04, "sine");
        return muted;
      }
    };
  })();

  /* -------------------------------------------------------------- التخزين */

  var store = {
    get: function () {
      try { return window.localStorage.getItem(KEY) || memToken; }
      catch (e) { return memToken; }
    },
    set: function (v) {
      memToken = v;
      try { window.localStorage.setItem(KEY, v); } catch (e) {}
    },
    clear: function () {
      memToken = null;
      try { window.localStorage.removeItem(KEY); } catch (e) {}
    }
  };

  /* -------------------------------------------------------- الاتصال بالسيرفر */

  function ApiError(message, code, isAuth) {
    this.name = "ApiError";
    this.message = message;
    this.code = code;
    this.isAuth = !!isAuth;
  }
  ApiError.prototype = Object.create(Error.prototype);

  function rpc(fn, body, bearer) {
    var base = String(CFG.SUPABASE_URL || "").replace(/\/+$/, "");
    var url = base + "/rest/v1/rpc/" + fn;

    return fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": CFG.ANON_KEY,
        "Authorization": "Bearer " + (bearer || CFG.ANON_KEY)
      },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        if (txt) { try { data = JSON.parse(txt); } catch (e) { data = null; } }

        if (!res.ok) {
          var httpMsg = "";
          if (data && typeof data === "object") {
            httpMsg = data.message || data.hint || data.details || "";
          }
          if (!httpMsg || !hasArabic(httpMsg)) httpMsg = "حصلت مشكلة، جرب تاني";
          throw new ApiError(httpMsg, res.status);
        }
        if (!data || data.ok !== true) {
          var msg = (data && data.error) || "حصلت مشكلة، جرب تاني";
          var apiErr = new ApiError(msg, 200, /تسجل دخول|الجلسة|موقوف/.test(msg));
          apiErr.data = data || null;
          throw apiErr;
        }
        return data;
      });
    }, function () {
      throw new ApiError("مفيش نت، اتأكد من الاتصال وجرب تاني", 0);
    });
  }

  /* ------------------------------------------------------------ الـ polling */

  function stopPoll() {
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
  }

  function startPoll(fn, ms) {
    stopPoll();
    function tick() {
      var run;
      if (document.hidden) {
        run = Promise.resolve();
      } else {
        run = Promise.resolve().then(fn).catch(function () {});
      }
      run.then(function () {
        if (pollTimer !== null) pollTimer = setTimeout(tick, ms);
      });
    }
    pollTimer = setTimeout(tick, ms);
  }

  /* ------------------------------------------------------------- الشاشات */

  function applyMe(res) {
    state.account = (res && res.account) || state.account;
    state.stats = (res && res.stats) || state.stats;
  }

  function renderHome() {
    var a = state.account || {};
    var s = state.stats || {};
    var name = a.display_name || a.username || "لاعب";

    el("disp-name").textContent = name;
    el("disp-user").textContent = "@" + (a.username || "");
    var avTxt = (a.avatar && String(a.avatar).trim()) ? String(a.avatar).trim() : firstChar(name);
    el("avatar").innerHTML = avHtml(a.id, a.avatar, name);
    if (el("pf-photo-prev")) el("pf-photo-prev").innerHTML = avHtml(a.id, a.avatar, name);

    var hasStats = !!(state.stats && (state.stats.games_played != null || state.stats.wins != null));
    var dash = function (v) { return hasStats ? ar(v || 0) : "—"; };
    el("st-played").textContent = dash(s.games_played);
    el("st-wins").textContent = dash(s.wins);
    el("st-losses").textContent = dash(s.losses);
    el("st-draws").textContent = dash(s.draws);
    el("st-points").textContent = ar((state.lobby && state.lobby.my_points != null) ? state.lobby.my_points : (s.points_total || 0));
    if (el("st-coins")) el("st-coins").textContent = ar((state.lobby && state.lobby.coins != null) ? state.lobby.coins : (a.coins || 0));
    var played = Number(s.games_played || 0), won = Number(s.wins || 0);
    if (el("st-winrate")) el("st-winrate").textContent = (hasStats && played) ? (Math.round(won * 100 / played) + "%") : "—";
    if (el("st-best")) el("st-best").textContent = hasStats ? ar(s.best_streak || 0) : "—";
    if (el("st-rank")) el("st-rank").textContent = (boardData && boardData.my_rank) ? ar(boardData.my_rank) : "—";
    if (el("pf-tier")) {
      var tp = Number((state.lobby && state.lobby.my_points) || 0);
      var TN = [[0, "مبتدئ"], [150, "لاعب"], [500, "محترف"], [1200, "نجم"], [2500, "أسطورة"]];
      var ti2 = 0;
      for (var q2 = 0; q2 < TN.length; q2++) if (tp >= TN[q2][0]) ti2 = q2;
      el("pf-tier").textContent = TN[ti2][1];
    }
    if (el("pf-season")) {
      var sn = (state.lobby && state.lobby.season) || {};
      el("pf-season").textContent = (sn.name || "الموسم") + (sn.days_left != null ? (" · فاضل " + ar(sn.days_left) + " يوم") : "");
    }
    if (el("pf-sound-state")) {
      var muted = Sound.isMuted();
      el("pf-sound-state").textContent = muted ? "مقفول" : "شغال";
      if (el("pf-sound-sw")) el("pf-sound-sw").classList.toggle("is-off", muted);
    }
    el("st-best").textContent = ar(s.best_streak || 0);

    el("pf-name").value = a.display_name || "";
    el("pf-avatar").value = a.avatar || "";
  }

  /* ---------------------------------------------------------------- الدخول */

  function switchTab(which) {
    var isLogin = which === "login";
    el("tab-login").classList.toggle("is-on", isLogin);
    el("tab-signup").classList.toggle("is-on", !isLogin);
    el("tab-login").setAttribute("aria-selected", isLogin ? "true" : "false");
    el("tab-signup").setAttribute("aria-selected", isLogin ? "false" : "true");
    el("form-login").hidden = !isLogin;
    el("form-signup").hidden = isLogin;
    setErr("login-err", "");
    setErr("su-err", "");
  }

  function onLogin(ev) {
    ev.preventDefault();
    var user = el("login-user").value.trim();
    var pass = el("login-pass").value;
    var btn = el("login-btn");

    setErr("login-err", "");
    if (!user || !pass) { setErr("login-err", "اكتب اسم المستخدم وكلمة السر"); return; }

    busy(btn, true, "بندخل...");
    rpc("dorak_login", { p_username: user, p_password: pass })
      .then(function (res) {
        state.token = res.token;
        store.set(res.token);
        applyMe(res);
        el("login-pass").value = "";
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        renderHome();
        var myId = state.account && state.account.id;
        if (myId) fetchPhotos([myId]).then(function () { renderHome(); });
        loadBag();
        goLobby();
      })
      .catch(function (e) { setErr("login-err", e.message); })
      .then(function () { busy(btn, false); });
  }

  function onSignup(ev) {
    ev.preventDefault();
    var user = el("su-user").value.trim().toLowerCase();
    var mail = el("su-email").value.trim().toLowerCase();
    var name = el("su-name").value.trim();
    var pass = el("su-pass").value;
    var btn = el("su-btn");

    setErr("su-err", "");
    if (!/^[a-z0-9_]{3,16}$/.test(user)) { setErr("su-err", "اسم المستخدم لازم ٣ لـ ١٦ حرف إنجليزي صغير أو أرقام أو _"); return; }
    if (!/^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(mail)) { setErr("su-err", "الإيميل مش مكتوب صح"); return; }
    if (pass.length < 8) { setErr("su-err", "كلمة السر لازم ٨ حروف على الأقل"); return; }

    busy(btn, true, "بنعمل الحساب...");
    rpc("dorak_signup", { p_username: user, p_email: mail, p_password: pass, p_display_name: name || null })
      .then(function (res) {
        state.token = res.token;
        store.set(res.token);
        applyMe(res);
        el("su-pass").value = "";
        renderHome();
        goLobby();
        toast("حسابك اتعمل، أهلاً بيك");
      })
      .catch(function (e) { setErr("su-err", e.message); })
      .then(function () { busy(btn, false); });
  }

  function logout() {
    var t = state.token;
    var room = state.room;
    stopPoll();
    keepAwake(false);
    state.token = null;
    state.account = null;
    state.stats = null;
    state.room = null;
    state.lobby = null;
    store.clear();
    showScreen("auth");
    switchTab("login");
    if (t) {
      if (room) rpc("dorak_room_leave", { p_token: t, p_room_id: room.room.id }).catch(function () {});
      rpc("dorak_logout", { p_token: t }).catch(function () {});
    }
  }

  function onSaveProfile(ev) {
    ev.preventDefault();
    var name = el("pf-name").value.trim();
    var avatar = el("pf-avatar").value.trim();
    var btn = el("pf-btn");

    setErr("pf-err", "");
    if (!name) { setErr("pf-err", "الاسم مينفعش يكون فاضي"); return; }

    busy(btn, true, "بنحفظ...");
    rpc("dorak_update_profile", { p_token: state.token, p_display_name: name, p_avatar: avatar || null })
      .then(function (res) {
        applyMe(res);
        renderHome();
        toast("اتحفظ");
      })
      .catch(function (e) {
        setErr("pf-err", e.message);
        if (e.isAuth) setTimeout(logout, 900);
      })
      .then(function () { busy(btn, false); });
  }

  /* ---------------------------------------------------------------- اللوبي */

  function goLobby() {
    showScreen("lobby");
    boardData = null;          // الترتيب بيتحمّل من جديد بعد أي مباراة
    refreshLobby();
    startPoll(refreshLobby, 3000);
  }

  function refreshLobby() {
    invitesTimer++;
    if (invitesTimer % 2 === 1) setTimeout(checkInvites, 300);
    if (!state.token) return Promise.resolve();
    return rpc("dorak_lobby", { p_token: state.token })
      .then(function (res) {
        state.lobby = res;
        renderLobby(res);
      })
      .catch(function (e) {
        if (e.isAuth) { logout(); return; }
      });
  }

  /* ---------------------------------------------------- الرصيد والتحويل */

  var GEM_RATE = 60;
  var convGems = 1;

  function wallet() {
    var l = state.lobby || {};
    var a = state.account || {};
    return {
      coins: Number(l.coins != null ? l.coins : (a.coins || 0)) || 0,
      gems: Number(l.gems != null ? l.gems : (a.gems || 0)) || 0
    };
  }

  function renderWallet() {
    var w = wallet();
    if (state.lobby && state.lobby.gems_to_coins) GEM_RATE = Number(state.lobby.gems_to_coins) || 60;

    el("w-coins").textContent = ar(w.coins);
    el("w-gems").textContent = ar(w.gems);
    el("conv-rate").textContent = "كل جوهرة = " + ar(GEM_RATE) + " كوين";

    if (convGems > w.gems) convGems = w.gems;
    if (convGems < 1) convGems = 1;

    el("conv-gems").textContent = ar(convGems);
    el("conv-coins").textContent = ar(convGems * GEM_RATE);

    var none = w.gems < 1;
    el("conv-minus").disabled = none || convGems <= 1;
    el("conv-plus").disabled = none || convGems >= w.gems;
    el("conv-go").disabled = none;
  }

  function openWallet() {
    convGems = 1;
    setErr("wallet-err", "");
    renderWallet();
    el("need-sheet").hidden = true;
    el("wallet-sheet").hidden = false;
    document.body.classList.add("is-sheet");
    Sound.play("tap");
  }

  function closeWallet() {
    el("wallet-sheet").hidden = true;
    if (el("need-sheet").hidden) document.body.classList.remove("is-sheet");
  }

  function doConvert() {
    var w = wallet();
    if (w.gems < 1) { setErr("wallet-err", "معندكش جواهر كفاية"); return; }
    var btn = el("conv-go");
    btn.disabled = true;
    setErr("wallet-err", "");
    rpc("dorak_gem_convert", { p_token: state.token, p_gems: convGems })
      .then(function (res) {
        state.lobby = state.lobby || {};
        if (res.coins != null) { state.lobby.coins = res.coins; el("coins").textContent = ar(res.coins); }
        if (res.gems != null) { state.lobby.gems = res.gems; if (el("gems")) el("gems").textContent = ar(res.gems); }
        convGems = 1;
        renderWallet();
        Sound.play("join");
        toast("اتحوّلت — بقى معاك " + ar(state.lobby.coins) + " كوين");
      })
      .catch(function (e) { setErr("wallet-err", e.message); })
      .then(function () { btn.disabled = false; renderWallet(); });
  }

  function showNeedCoins(d) {
    var fee = Number((d && d.fee) || 0);
    var need = Number((d && d.need) || 0);
    var who = String((d && d.who) || "").trim();
    var me = (state.account && (state.account.display_name || state.account.username)) || "";
    var mine = !!who && who === me;
    var w = wallet();

    el("nc-title").textContent = mine ? "رصيدك مش كافي" : ("رصيد «" + who + "» مش كافي");
    if (mine) {
      el("nc-text").textContent = "الدخول بـ" + ar(fee) + " كوين ومعاك " + ar(w.coins) +
        ". محتاج " + ar(need > 0 ? need : Math.max(0, fee - w.coins)) + " كوين كمان — حوّل جواهر أو اشحن رصيدك.";
    } else {
      el("nc-text").textContent = "«" + who + "» محتاج " + ar(need > 0 ? need : fee) +
        " كوين عشان يدفع رسوم الدخول (" + ar(fee) + " كوين).";
    }
    el("nc-charge").hidden = !mine;
    el("wallet-sheet").hidden = true;
    el("need-sheet").hidden = false;
    document.body.classList.add("is-sheet");
  }

  function closeNeed() {
    el("need-sheet").hidden = true;
    document.body.classList.remove("is-sheet");
  }

  function needCoinsFrom(e) {
    return !!(e && e.data && e.data.code === "need_coins");
  }

  /* -------------------------------------------------------- المتجر والشحن */

  var shop = { packs: [], pack: null, shotId: null, shotData: null, tab: "coins", busy: false };

  function openShop() {
    el("wallet-sheet").hidden = true;
    el("need-sheet").hidden = true;
    el("shop-sheet").hidden = false;
    document.body.classList.add("is-sheet");
    shop.pack = null;
    shop.shotId = null;
    shop.shotData = null;
    el("shop-pay").hidden = true;
    el("shop-hist").hidden = true;
    setErr("shop-err", "");
    el("shot-file").value = "";
    el("shot-txt").textContent = "ارفع صورة التحويل";
    el("shot-label").classList.remove("is-on");
    el("shot-prev").hidden = true;
    el("topup-ref").value = "";
    el("shop-body").innerHTML = '<p class="muted small center">بنجهز الباقات...</p>';
    rpc("dorak_config", {})
      .then(function (r) {
        shop.packs = r.packs || [];
        el("shop-phone").textContent = r.wallet_phone || "";
        renderShop();
        loadTopupHistory();
      })
      .catch(function (e) {
        el("shop-body").innerHTML = '<p class="err">' + esc(e.message) + "</p>";
      });
  }

  function closeShop() {
    el("shop-sheet").hidden = true;
    document.body.classList.remove("is-sheet");
  }

  function renderShop() {
    var coins = shop.packs.filter(function (p) { return p.kind === "coins"; });
    var gems = shop.packs.filter(function (p) { return p.kind === "gems"; });
    var list = shop.tab === "gems" ? gems : coins;

    var html = '<div class="shop-tabs">' +
      '<button class="chip' + (shop.tab === "coins" ? " is-on" : "") + '" type="button" data-tab="coins">كوينز</button>' +
      '<button class="chip' + (shop.tab === "gems" ? " is-on" : "") + '" type="button" data-tab="gems">جواهر</button>' +
      "</div><div class=\"packs\">" +
      list.map(function (p) {
        var on = shop.pack && shop.pack.code === p.code ? " is-on" : "";
        var body = p.kind === "gems"
          ? '<span class="pk-gem"><span class="gem-ico"></span><b>' + ar(p.gems) + "</b></span>"
          : "<b>" + ar(p.coins + (p.bonus || 0)) + "</b><span>كوين</span>";
        return '<button class="pack' + on + '" type="button" data-pack="' + esc(p.code) + '">' +
               body + '<span class="pk-amt">' + ar(p.egp) + " جنيه</span></button>";
      }).join("") + "</div>";

    el("shop-body").innerHTML = html;
  }

  function pickPack(code) {
    var list = shop.packs || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].code === code) { shop.pack = list[i]; break; }
    }
    renderShop();
    if (shop.pack) {
      el("pay-amount").textContent = ar(shop.pack.egp);
      el("shop-pay").hidden = false;
      setErr("shop-err", "");
      Sound.play("tap");
    }
  }

  function loadTopupHistory() {
    rpc("dorak_topup_list", { p_token: state.token })
      .then(function (r) {
        var rows = (r.requests || []).slice(0, 4);
        if (!rows.length) { el("shop-hist").hidden = true; return; }
        var names = { pending: "مستني المراجعة", approved: "اتقبل", rejected: "مرفوض" };
        el("shop-hist").innerHTML = rows.map(function (x) {
          return '<div class="hist-row"><span>' + ar(x.coins || 0) + " كوين" +
                 (x.gems ? " + " + ar(x.gems) + " جوهرة" : "") + "</span>" +
                 '<span class="st st-' + esc(x.status) + '">' + esc(names[x.status] || x.status) + "</span></div>";
        }).join("");
        el("shop-hist").hidden = false;
      })
      .catch(function () {});
  }

  function compressShot(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("مش قادر أقرا الصورة")); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error("الصورة مش واضحة")); };
        img.onload = function () {
          var max = 900;
          var w = img.width, h = img.height;
          if (w > max || h > max) {
            var k = Math.min(max / w, max / h);
            w = Math.round(w * k); h = Math.round(h * k);
          }
          var cv = document.createElement("canvas");
          cv.width = w; cv.height = h;
          cv.getContext("2d").drawImage(img, 0, 0, w, h);
          resolve(cv.toDataURL("image/jpeg", 0.72));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function onShotPick(input) {
    var f = input.files && input.files[0];
    if (!f) return;
    shop.shotId = null;
    shop.shotData = null;
    el("shot-txt").textContent = "بنجهز الصورة...";
    compressShot(f)
      .then(function (dataUrl) {
        shop.shotData = dataUrl;
        el("shot-prev").src = dataUrl;
        el("shot-prev").hidden = false;
        el("shot-txt").textContent = "الصورة جاهزة — دوس ابعت";
        el("shot-label").classList.add("is-on");
      })
      .catch(function (e) {
        el("shot-txt").textContent = "ارفع صورة التحويل";
        setErr("shop-err", e.message);
      });
  }

  function uploadShot() {
    return rpc("dorak_shot_upload", { p_token: state.token, p_data: shop.shotData })
      .then(function (r) { shop.shotId = r.shot_id; return r.shot_id; });
  }

  function requestTopup(attempt) {
    return rpc("dorak_topup_request", {
      p_token: state.token,
      p_amount: Number(shop.pack.egp),
      p_shot_id: shop.shotId,
      p_pack: shop.pack.code,
      p_ref: (el("topup-ref").value || "").trim() || null
    }).catch(function (e) {
      // باج معروف: أول نداء بعد الرفع بيرجع «ارفع صورة التحويل الأول» — بنعيد مرة واحدة
      if (attempt < 1 && /ارفع صورة/.test(e.message || "")) {
        return new Promise(function (res) { setTimeout(res, 900); }).then(function () {
          return requestTopup(attempt + 1);
        });
      }
      throw e;
    });
  }

  function sendTopup() {
    if (shop.busy) return;
    if (!shop.pack) { setErr("shop-err", "اختار باقة الأول"); return; }
    if (!shop.shotData) { setErr("shop-err", "ارفع صورة التحويل الأول"); return; }

    shop.busy = true;
    var btn = el("shop-send");
    btn.disabled = true;
    btn.textContent = "بنبعت...";
    setErr("shop-err", "");

    var p = shop.shotId ? Promise.resolve(shop.shotId) : uploadShot();
    p.then(function () { return requestTopup(0); })
      .then(function (r) {
        var pending = r.status !== "approved";
        toast(pending ? "وصل الطلب — هنراجعه ونضيف الرصيد" : "الرصيد اتضاف");
        el("shop-pay").hidden = true;
        shop.pack = null;
        shop.shotId = null;
        shop.shotData = null;
        el("shot-file").value = "";
        el("shot-txt").textContent = "ارفع صورة التحويل";
        el("shot-label").classList.remove("is-on");
        el("shot-prev").hidden = true;
        el("topup-ref").value = "";
        renderShop();
        loadTopupHistory();
        Sound.play("join");
      })
      .catch(function (e) { setErr("shop-err", e.message); })
      .then(function () {
        shop.busy = false;
        btn.disabled = false;
        btn.textContent = "ابعت الطلب";
      });
  }

  /* -------------------------------------------------- الأصدقاء والدعوات */

  var invitesTimer = 0;
  var currentInvite = null;

  function openFriends() {
    el("friends-sheet").hidden = false;
    document.body.classList.add("is-sheet");
    setErr("friends-err", "");
    el("friends-body").innerHTML = '<p class="muted small center">بنجهز...</p>';
    rpc("dorak_friends_list", { p_token: state.token })
      .then(renderFriends)
      .catch(function (e) {
        el("friends-body").innerHTML = '<p class="err">' + esc(e.message) + "</p>";
      });
  }

  function closeFriends() {
    el("friends-sheet").hidden = true;
    if (el("wallet-sheet").hidden && el("need-sheet").hidden && el("shop-sheet").hidden) {
      document.body.classList.remove("is-sheet");
    }
  }

  function renderFriends(r) {
    var fr = r.friends || [];
    var inc = r.incoming || [];
    var inRoom = !!(state.room && state.room.room && state.room.room.status === "waiting");
    var html = "";

    if (inc.length) {
      html += '<div class="fr-head">طلبات صداقة</div>' + inc.map(function (f) {
        return '<div class="fr-row">' +
          '<span class="fr-av">' + esc(firstChar(f.name)) + "</span>" +
          '<span class="fr-name">' + esc(f.name) + "<small>@" + esc(f.username) + "</small></span>" +
          '<button class="btn fr-ok" type="button" data-acc="' + esc(f.id) + '">قبول</button>' +
          "</div>";
      }).join("");
    }

    if (!fr.length) {
      html += '<p class="muted small center">لسه مفيش أصدقاء — ضيف صاحبك باسم المستخدم تحت.</p>';
    } else {
      html += '<div class="fr-head">أصدقاؤك</div>' + fr.map(function (f) {
        return '<div class="fr-row">' +
          '<span class="fr-av' + (f.online ? " on" : "") + '">' + esc(firstChar(f.name)) + "</span>" +
          '<span class="fr-name">' + esc(f.name) +
            "<small>@" + esc(f.username) + (f.online ? " · متصل" : "") + "</small></span>" +
          (inRoom ? '<button class="btn fr-send" type="button" data-inv="' + esc(f.id) + '">إرسال</button>' : "") +
          "</div>";
      }).join("");
    }
    if (!inRoom && fr.length) {
      html += '<p class="fr-hint">افتح غرفة الأول عشان تبعتلهم دعوة.</p>';
    }
    el("friends-body").innerHTML = html;
  }

  function sendInvite(id, btn) {
    if (!state.room || !state.room.room) return;
    if (btn) { btn.disabled = true; btn.textContent = "بنبعت..."; }
    rpc("dorak_invite_send", {
      p_token: state.token, p_account_id: id, p_room_id: state.room.room.id
    }).then(function (r) {
      toast("اتبعتت لـ«" + r.to + "» — هيوصله كود الغرفة");
      Sound.play("join");
      if (btn) { btn.textContent = "اتبعتت ✓"; }
      setTimeout(function () { if (btn) { btn.disabled = false; btn.textContent = "إرسال"; } }, 2200);
    }).catch(function (e) {
      toast(e.message);
      if (btn) { btn.disabled = false; btn.textContent = "إرسال"; }
    });
  }

  function addFriend() {
    var u = (el("friend-user").value || "").trim().toLowerCase();
    setErr("friends-err", "");
    if (!u) { setErr("friends-err", "اكتب اسم المستخدم"); return; }
    var btn = el("friend-add");
    btn.disabled = true;
    rpc("dorak_friend_request", { p_token: state.token, p_username: u })
      .then(function (r) {
        el("friend-user").value = "";
        toast(r.status === "ok" ? "بقيتم أصحاب ✓" : "وصل الطلب — مستني موافقته");
        return rpc("dorak_friends_list", { p_token: state.token }).then(renderFriends);
      })
      .catch(function (e) { setErr("friends-err", e.message); })
      .then(function () { btn.disabled = false; });
  }

  function acceptFriend(id, btn) {
    if (btn) btn.disabled = true;
    rpc("dorak_friend_answer", { p_token: state.token, p_account_id: id, p_accept: true })
      .then(function () {
        toast("بقيتوا أصحاب ✓");
        return rpc("dorak_friends_list", { p_token: state.token }).then(renderFriends);
      })
      .catch(function (e) { toast(e.message); if (btn) btn.disabled = false; });
  }

  function showInviteBar(inv) {
    if (!inv) { el("invite-bar").hidden = true; currentInvite = null; return; }
    if (currentInvite && currentInvite.id === inv.id && !el("invite-bar").hidden) return;
    currentInvite = inv;
    el("ib-av").textContent = firstChar(inv.from_name);
    el("ib-name").textContent = inv.from_name + " بعتلك دعوة";
    el("ib-sub").textContent = gameName(inv.game) + " · " + ar(inv.players) + "/" + ar(inv.max_players) + " لاعبين";
    el("invite-bar").hidden = false;
  }

  function checkInvites() {
    if (!state.token || state.screen !== "lobby") return;
    rpc("dorak_invites_list", { p_token: state.token })
      .then(function (r) {
        var list = r.invites || [];
        showInviteBar(list.length ? list[0] : null);
      })
      .catch(function () {});
  }

  function closeInvite() {
    var inv = currentInvite;
    el("invite-bar").hidden = true;
    currentInvite = null;
    if (inv) rpc("dorak_invite_close", { p_token: state.token, p_invite_id: inv.id }).catch(function () {});
  }

  function joinFromInvite() {
    var inv = currentInvite;
    if (!inv) return;
    var btn = el("ib-go");
    btn.disabled = true;
    btn.textContent = "بندخل...";
    rpc("dorak_room_join", { p_token: state.token, p_code: inv.code })
      .then(function (res) {
        el("invite-bar").hidden = true;
        currentInvite = null;
        enterRoom(res.snapshot);
      })
      .catch(function (e) {
        el("invite-bar").hidden = true;
        currentInvite = null;
        if (e.data && e.data.code === "room_full") showRoomFull();
        else toast(e.message);
      })
      .then(function () { btn.disabled = false; btn.textContent = "ادخل الغرفة"; });
  }

  function showRoomFull() {
    el("full-text").textContent = "الغرفة بقت مليانة — حد تاني سبقك ودخل. جرب غرفة تانية أو اعمل واحدة.";
    el("full-sheet").hidden = false;
    document.body.classList.add("is-sheet");
  }

  function closeRoomFull() {
    el("full-sheet").hidden = true;
    document.body.classList.remove("is-sheet");
  }

  function renderLobby(res) {
    var a = state.account || {};
    el("hud-av").innerHTML = avHtml(a.id, a.avatar, a.display_name || a.username);
    el("hud-name").textContent = a.display_name || a.username || "لاعب";
    el("coins").textContent = ar(res.coins != null ? res.coins : (a.coins || 0));
    if (el("gems")) el("gems").textContent = ar(res.gems != null ? res.gems : (a.gems || 0));
    if (el("bag-coins")) el("bag-coins").textContent = ar(res.coins != null ? res.coins : (a.coins || 0));

    var s = res.season || {};
    el("season-name").textContent = s.name || "الموسم";
    el("season-left").textContent = s.days_left != null ? ("فاضل " + ar(s.days_left) + " يوم") : "";
    el("season-points").textContent = ar(res.my_points || 0);

    var pts = Number(res.my_points || 0);
    var TIERS = [[0, "مبتدئ"], [150, "لاعب"], [500, "محترف"], [1200, "نجم"], [2500, "أسطورة"]];
    var ti = 0;
    for (var q = 0; q < TIERS.length; q++) if (pts >= TIERS[q][0]) ti = q;
    var cur = TIERS[ti][0];
    var nxt = (ti + 1 < TIERS.length) ? TIERS[ti + 1][0] : null;
    var pct = nxt ? Math.max(4, Math.min(100, Math.round(((pts - cur) / (nxt - cur)) * 100))) : 100;
    if (el("season-fill")) el("season-fill").style.width = pct + "%";
    if (el("season-tier")) el("season-tier").textContent = "المستوى: " + TIERS[ti][1];
    if (el("season-next")) el("season-next").textContent = nxt ? ("فاضل " + ar(nxt - pts) + " نقطة للي بعده") : "أعلى مستوى";

    if (!boardData) loadBoard();
    else if (res.my_points != null && Number(boardData.my_points || 0) !== Number(res.my_points)) loadBoard();

    var resume = el("resume-btn");
    if (res.my_room) {
      resume.hidden = false;
      resume.textContent = "إنت في غرفة — دوس ترجع ليها";
    } else {
      resume.hidden = true;
    }

    var games = res.games || [];
    var gHtml = games.map(function (g) {
      var max = (g.max || [2]);
      var pl = max.length > 1 ? (ar(max[0]) + " أو " + ar(max[1]) + " لاعبين") : (ar(max[0]) + " لاعبين");
      return '<button class="game' + (g.playable ? "" : " is-locked") + '" type="button" ' +
             'data-game="' + esc(g.key) + '"' + (g.playable ? "" : " disabled") + '>' +
             '<span class="art">' + artOf(g.key) + "</span>" +
             "<b>" + esc(g.name) + "</b>" +
             '<small class="g-sub">' + pl + "</small>" +
             (g.playable ? '<span class="g-go" aria-hidden="true">‹</span>' : '<span class="tag">قريباً</span>') +
             "</button>";
    }).join("");
    if (gHtml !== lastGamesHtml) {
      el("games").innerHTML = gHtml;
      lastGamesHtml = gHtml;
    }

    var rooms = res.rooms || [];
    var rHtml = rooms.map(function (r) {
      return '<div class="room-row">' +
             '<span class="av' + frameAttr(null, r.host_frame_img).cls + '"' + frameAttr(null, r.host_frame_img).style + ">" + avHtml(r.host_id, r.host_avatar, r.host_name) + "</span>" +
             '<span class="who2"><b>' + esc(r.host_name) + vBadge(r.host_verified) + "</b>" +
             "<small>" + esc(gameName(r.game)) + " · " + r.players + "/" + r.max_players + " لاعب</small></span>" +
             '<button type="button" data-join="' + esc(r.code) + '">انضم</button>' +
             "</div>";
    }).join("");
    if (rHtml !== lastRoomsHtml) {
      el("rooms").innerHTML = rHtml;
      lastRoomsHtml = rHtml;
    }
    el("rooms-empty").hidden = rooms.length > 0;
  }

  function openCreatePanel(gameKey) {
    if (gameKey) state.createGame = gameKey;
    var key = state.createGame || "chess";
    el("gm-name").textContent = gameName(key);
    el("gm-art").innerHTML = artOf(key) || "";
    el("gm-sub").textContent = (key === "chess") ? "لاعبين اتنين" : "من 2 لـ4 لاعبين";
    el("gm-max-field").hidden = (key === "chess");
    el("join-panel").hidden = true;
    setErr("create-err", "");
    setErr("join-err", "");
    syncMaxChips();
    el("game-modal").hidden = false;
    document.body.classList.add("is-sheet");
  }

  function closeGameModal() {
    el("game-modal").hidden = true;
    document.body.classList.remove("is-sheet");
    el("join-panel").hidden = true;
    setErr("create-err", "");
    setErr("join-err", "");
  }

  function syncMaxChips() {
    var fourOk = (state.createGame === "ludo" || state.createGame === "domino");
    if (!fourOk && state.createMax === 4) state.createMax = 2;
    var chips = el("create-max").querySelectorAll(".chip");
    for (var i = 0; i < chips.length; i++) {
      var v = Number(chips[i].getAttribute("data-max"));
      chips[i].classList.toggle("is-on", v === state.createMax);
      chips[i].disabled = (!fourOk && v === 4);
    }
  }

  function createRoom() {
    var btn = el("create-go");
    setErr("create-err", "");
    busy(btn, true, "بنفتح...");
    var createFn = (state.createGame === "billiards") ? "dorak_billiards_room_create" : "dorak_room_create";
    var createBody = (state.createGame === "billiards")
      ? { p_token: state.token, p_private: false }
      : { p_token: state.token, p_game: state.createGame, p_max_players: state.createMax, p_private: false };
    rpc(createFn, createBody)
      .then(function (res) {
        closeGameModal();
        enterRoom(res.snapshot);
      })
      .catch(function (e) { setErr("create-err", e.message); })
      .then(function () { busy(btn, false); });
  }

  function joinByCode(code) {
    var btn = el("join-btn");
    var c = String(code || el("join-code").value || "").trim().toUpperCase();
    setErr("join-err", "");
    if (c.length !== 6) { setErr("join-err", "الكود ٦ حروف أو أرقام"); return; }
    busy(btn, true, "بندخل...");
    rpc("dorak_room_join", { p_token: state.token, p_code: c })
      .then(function (res) {
        closeGameModal();
        el("join-code").value = "";
        enterRoom(res.snapshot);
      })
      .catch(function (e) {
        if (e.data && e.data.code === "room_full") { closeGameModal(); showRoomFull(); return; }
        setErr("join-err", e.message);
      })
      .then(function () { busy(btn, false); });
  }

  /* ---------------------------------------------------------------- الغرفة */

  function enterRoom(snap) {
    if (!snap) return;
    var first = state.screen !== "room";
    myMoves = [];
    state.resultShown = false;
    state.finished = false;
    state.lastGame = null;
    state.ptsAtStart = (state.lobby && state.lobby.my_points != null) ? Number(state.lobby.my_points) : null;
    state.coinsAtStart = (state.lobby && state.lobby.coins != null) ? Number(state.lobby.coins) : null;
    setRoom(snap);
    if (first) { try { history.pushState({ dorak: "room" }, ""); } catch (e) {} }
    stopChatPoll();
    showScreen("room");
    renderRoom();
    keepAwake(true);
    stopPoll();
    startPoll(roomTick, 1200);
  }

  function exitRoom(force) {
    var snap = state.room;
    var rr = snap && snap.room;
    var mm = (snap && snap.me) || {};
    var hostNow = !!(rr && (rr.is_host || mm.is_host));
    if (!force && rr && hostNow && rr.status === "waiting") {
      el("leave-sheet").hidden = false;
      document.body.classList.add("is-sheet");
      return;
    }
    stopPoll();
    stopTimer();
    myMoves = [];
    state.resultShown = false;
    state.finished = false;
    state.lastGame = null;
    keepAwake(false);
    state.room = null;
    state.roomVersion = 0;
    if (snap && state.token) {
      rpc("dorak_room_leave", { p_token: state.token, p_room_id: snap.room.id }).catch(function () {});
    }
    goLobby();
  }

  function askLeave() {
    var snap = state.room;
    var r = snap && snap.room;
    var me = (snap && snap.me) || {};
    var isHost = !!(r && (r.is_host || me.is_host));
    if (r && isHost && r.status === "waiting") {
      el("leave-sheet").hidden = false;
      document.body.classList.add("is-sheet");
      return;
    }
    exitRoom();
  }

  function closeLeaveAsk() {
    el("leave-sheet").hidden = true;
    document.body.classList.remove("is-sheet");
  }

  function requestExitRoom() {
    if (state.screen === "room") {
      try { history.back(); } catch (e) { askLeave(); }
    } else {
      askLeave();
    }
  }

  function roomTick() {
    if (!state.room || !state.token) return Promise.resolve();
    var roomId = state.room.room.id;
    return rpc("dorak_room_sync", { p_token: state.token, p_room_id: roomId, p_version: state.roomVersion })
      .then(function (res) {
        if (res.same) return;
        if (!res.snapshot) return;

        var beforeLast = lastMsgId(state.room);
        setRoom(res.snapshot);

        if (res.snapshot.room.status === "closed") {
          stopPoll();
          state.room = null;
          keepAwake(false);
          goLobby();
          toast("الغرفة اتقفلت");
          return;
        }

        renderRoom();

        var afterLast = lastMsgId(state.room);
        if (afterLast > beforeLast) {
          var msgs = state.room.messages || [];
          var last = msgs[msgs.length - 1];
          if (last) {
            if (last.kind === "system") Sound.play("join");
            else if (last.account_id !== state.account.id) Sound.play("msg");
          }
        }
      })
      .catch(function (e) {
        if (e.isAuth) { logout(); return; }
        if (/مش في الغرفة|مش موجودة|اتقفلت/.test(e.message)) {
          stopPoll();
          state.room = null;
          keepAwake(false);
          goLobby();
          toast(e.message);
        }
      });
  }

  function lastMsgId(snap) {
    if (!snap || !snap.messages || !snap.messages.length) return 0;
    return snap.messages[snap.messages.length - 1].id || 0;
  }

  function seatColor(p) {
    var room = state.room && state.room.room;
    var g = state.room && state.room.game;
    if (room && room.game === "domino") {
      var turnSeat = (g && g.state) ? g.state.turn_seat : null;
      return (turnSeat === p.seat) ? "#ffc53d" : "#5b677d";
    }
    if (room && room.game === "chess") {
      if (g && g.state && g.state.seats) {
        if (g.state.seats.w === p.id) return "#f2f6fc";
        if (g.state.seats.b === p.id) return "#2b3448";
      }
      return "#d9a43a";   // محايد قبل ما اللعبة تبدأ
    }
    return LudoBoard.colors[p.seat] || "#666";
  }

  // الغرفة بترجع من السيرفر من غير البورد بعد ما المباراة تخلص،
  // فبنحتفظ بآخر بورد شافه اللاعب ونعرض عليه شاشة النتيجة
  function setRoom(snap) {
    if (!snap || !snap.room) return snap;
    if (snap.game && snap.game.state) {
      state.lastGame = snap.game;
    } else if (snap.room.status === "finished" && state.lastGame && state.lastGame.state) {
      snap.game = state.lastGame;
      snap.isFinished = true;
    }
    if (snap.room.status === "finished") state.finished = true;
    state.room = snap;
    state.roomVersion = snap.room.version;
    domMaybeJoinRematch(snap);
    return snap;
  }

  // علامة التوثيق — بتظهر بس لو السيرفر بعت verified:true
  function vBadge(v) {
    if (v !== true) return "";
    return '<svg class="v-badge" viewBox="0 0 24 24" width="13" height="13" role="img" aria-label="موثّق">' +
           '<circle cx="12" cy="12" r="10" fill="#3b9dff"/>' +
           '<path d="M7.2 12.4l3.1 3.1 6.4-6.6" fill="none" stroke="#fff" stroke-width="2.4" ' +
           'stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function playerNameById(snap, id) {
    if (!id) return null;
    var ps = (snap && snap.players) || [];
    for (var i = 0; i < ps.length; i++) {
      if (ps[i] && ps[i].id === id) return ps[i].name;
    }
    return null;
  }

  // الفايز بيتقرا من حالة اللعبة اللي جاية من السيرفر — مش من نص رسالة الشات
  // (نص الرسالة أي حد يقدر يكتبه، فمكانش أمان).
  function winnerFromState(snap) {
    // ١) الحقل الرسمي من السيرفر
    var r = snap && snap.room;
    if (r && r.winner_name) return r.winner_name;
    if (r && r.winner_id) return playerNameById(snap, r.winner_id) || null;

    // ٢) احتياطي: حالة اللعبة نفسها (جاية من السيرفر برضه)
    var st = snap && snap.game && snap.game.state;
    if (!st) return null;

    // شطرنج: الفايز لونه، والـseats بيربط اللون بالحساب
    if (st.winner && st.seats) {
      var id = st.seats[st.winner];
      if (id) return playerNameById(snap, id);
      return null;
    }
    // ليدّو / دومينو / طاولة: الفايز بالمقعد
    if (st.winner_seat != null) return nameOfSeat(st.winner_seat);
    return null;
  }

  function showFinishResult(snap) {
    var wname = winnerFromState(snap);
    var mine = nameOfSeat(mySeat());
    var won = wname ? (!!mine && wname === mine) : null;
    rpc("dorak_lobby", { p_token: state.token })
      .then(function (res) {
        state.lobby = res;
        var dp = (state.ptsAtStart != null && res.my_points != null)
          ? Math.max(0, Number(res.my_points) - state.ptsAtStart) : null;
        var dc = (state.coinsAtStart != null && res.coins != null)
          ? Math.max(0, Number(res.coins) - state.coinsAtStart) : null;
        renderFinishCard(won, wname, dp, dc);
      })
      .catch(function () { renderFinishCard(won, wname, null, null); });
  }

  function renderFinishCard(won, wname, dp, dc) {
    var wrap = document.createElement("div");
    wrap.className = "result";
    var title = won === true ? "كسبت!" : (won === false ? "خسرت" : "اللعبة خلصت");
    var sub;
    if (won === true) {
      sub = "+" + ar(dp != null ? dp : 10) + " نقطة و+" + ar(dc != null ? dc : 25) + " كوين";
    } else if (won === false) {
      sub = (wname ? ("«" + wname + "» كسب") : "الخصم كسب") +
            " · +" + ar(dc != null ? dc : 5) + " كوينز و+" + ar(dp != null ? dp : 3) + " نقاط";
    } else {
      sub = "المباراة خلصت";
    }
    wrap.innerHTML =
      '<div class="result-card">' +
        '<div class="result-ico' + (won === false ? " is-loss" : "") + '">' +
          (won === true ? "\u265b" : (won === false ? "\u265a" : "\u2713")) + "</div>" +
        "<h2>" + title + "</h2>" +
        "<p>" + esc(sub) + "</p>" +
        '<button class="btn" type="button">تمام</button>' +
      "</div>";
    wrap.querySelector("button").addEventListener("click", function () { wrap.remove(); exitRoom(); });
    document.body.appendChild(wrap);
    if (won === true) confetti();
  }

  function renderRoom() {
    var snap = state.room;
    if (!snap) return;
    var r = snap.room;
    var me = snap.me || {};

    el("room-code").innerHTML = esc(r.code) + "<small>كود الغرفة</small>";
    if (el("room-invite")) {
      var hostMe = !!(r.is_host || (me && me.is_host));
      el("room-invite").hidden = !(hostMe && r.status === "waiting");
    }

    var max = r.max_players || 2;
    var players = snap.players || [];

    if (el("room-game")) {
      el("room-game").textContent = gameName(r.game) + " · " +
        ar(players.length || 1) + "/" + ar(max) + " لاعبين";
    }
    var html = "";
    for (var i = 0; i < max; i++) {
      var p = null;
      for (var j = 0; j < players.length; j++) if (players[j].seat === i) p = players[j];

      if (p) {
        var mine = state.account && p.id === state.account.id;
        var tags = [];
        if (p.is_host) tags.push("الهوست");
        if (p.is_ready) tags.push("جاهز");
        if (!p.online) tags.push("مش متصل");
        var turnNow = snap.game && snap.game.state && snap.game.state.turn_seat === p.seat;
        html += '<div class="seat' + (mine ? " is-me" : "") + (turnNow ? " is-turn" : "") + '">' +
                '<span class="seat-color" style="background:' + seatColor(p) + '"></span>' +
                '<span class="av' + frameAttr(null, p.frame_img).cls + '"' + frameAttr(null, p.frame_img).style + ">" + avHtml(p.id, p.avatar, p.name) + "</span>" +
                '<span class="info"><b>' + esc(p.name) + vBadge(p.verified) + "</b><small>" + esc(tags.join(" · ")) + "</small></span>" +
                (r.is_host && !mine ? '<button class="kick" type="button" data-kick="' + esc(p.id) + '" aria-label="طرد">✕</button>' : "") +
                '<span class="dot' + (p.online ? " on" : "") + '"></span>' +
                "</div>";
      } else {
        html += '<div class="seat empty">مقعد فاضي</div>';
      }
    }
    var needPhotos = [];
    for (var pp = 0; pp < players.length; pp++) {
      var pid = players[pp].id;
      if (pid && !state.photos[pid] && !state.photoMiss[pid]) needPhotos.push(pid);
    }
    if (needPhotos.length) fetchPhotos(needPhotos).then(function () { renderRoom(); });

    el("room-players").classList.toggle("is-4", max > 2);
    el("room-players").innerHTML = html;

    el("room-ready").textContent = me.is_ready ? "إلغاء الجاهزية" : "أنا جاهز";

    // زرار بدء اللعبة: للهوست بس، ولما الكل يبقى جاهز
    var isHost = !!(r.is_host || me.is_host);
    var total = players.length;
    var readyAll = total > 0;
    for (var q = 0; q < players.length; q++) if (!players[q].is_ready) readyAll = false;
    var startBtn = el("room-start");
    var maxSeats = r.max_players || 2;
    if (isHost && r.status === "waiting") {
      startBtn.hidden = false;
      var canStart = (total >= 2) && readyAll;
      startBtn.disabled = !canStart;
      startBtn.textContent = "ابدأ اللعبة";
      startBtn.classList.toggle("is-ready", canStart);
    } else {
      startBtn.hidden = true;
      startBtn.disabled = true;
    }

    // سطر واحد بس بيقول الحالة الحقيقية — مفيش رسالتين متناقضتين
    if (r.status === "waiting") {
      var note;
      if (total < 2) {
        note = "مستني لاعب تاني — ابعت الكود «" + r.code + "» لصاحبك";
      } else if (!readyAll) {
        note = "مستني اللاعبين يجهزوا — دوس «أنا جاهز»";
      } else if (total < maxSeats) {
        var left = maxSeats - total;
        note = "فاضل " + ar(left) + (left === 1 ? " كرسي" : " كراسي") +
          " — مش لازم تكمّل العدد، تقدر تبدأ بـ2";
      } else if (isHost) {
        note = "الكل جاهز — دوس «ابدأ اللعبة»";
      } else {
        note = "الكل جاهز — مستنيين الهوست يبدأ";
      }
      el("room-note").textContent = note;
    }

    var playing = (r.status === "playing" || r.status === "finished") && snap.game && snap.game.state;
    el("play-area").hidden = !playing;
    el("room-mid").hidden = !!playing;
    el("room-note").hidden = !!playing;

    el("chat").classList.toggle("is-compact", !!playing);
    el("chat").classList.toggle("is-waiting", !playing);

    if (playing) {
      renderPlay();
    } else {
      stopTimer();
    }

    if (r.status === "finished") {
      el("room-note").textContent = "اللعبة خلصت";
      el("room-note").hidden = false;
    }

    renderChat();

    if (state.finished && !state.resultShown) {
      state.resultShown = true;
      // الدومينو عنده شاشته (الورق ينزل + العداد + إعادة المباراة) — مش محتاج الكارت العام
      // إلا لو مفيش كارت ظاهر خالص (زي خروج الخصم من غير winner_seat) → الكارت العام fallback
      if (r.game !== "domino") showFinishResult(snap);
      else if (!document.querySelector(".result")) showFinishResult(snap);
    }
  }

  /* ------------------------------------------------------------- البورد */

  function nameOfSeat(seat) {
    var list = (state.room && state.room.players) || [];
    for (var i = 0; i < list.length; i++) if (list[i].seat === seat) return list[i].name;
    return "لاعب";
  }

  function mySeat() {
    return state.room && state.room.me ? state.room.me.seat : null;
  }

  function renderPlay() {
    var g = state.room && state.room.game;
    var st = g && g.state;
    var rs0 = el("screen-room");
    if (rs0 && (!state.room || state.room.room.game !== "billiards")) rs0.classList.remove("bg-mode");
    if (!st) return;

    var seat = mySeat();
    var isChess = (state.room.room.game === "chess");
    var host = el("board");

    if (isChess) {
      renderChess(g, st, host);
      return;
    }
    if (state.room.room.game === "domino") {
      renderDomino(g, st, host);
      return;
    }
    if (state.room.room.game === "backgammon") {
      renderBackgammon(g, st, host);
      return;
    }
    if (state.room.room.game === "billiards") {
      renderBilliards(g, st, host);
      return;
    }

    var turnSeat = st.turn_seat;
    el("dice-row").hidden = false;
    el("timer-ring").hidden = false;
    var cmv = el("chess-moves");
    if (cmv) cmv.hidden = true;
    var dhd = el("domino-hand");
    if (dhd) dhd.hidden = true;
    var dsd = el("domino-side");
    if (dsd) dsd.hidden = true;
    var ddb = el("domino-draw");
    if (ddb) ddb.hidden = true;
    el("dice-btn").hidden = false;

    if (host.getAttribute("data-match") !== String(g.match_id)) {
      host.setAttribute("data-match", String(g.match_id));
      LudoBoard.mount(host, st, seat, onTokenTap);
    } else {
      LudoBoard.sync(st, false);
    }

    el("turn-name").textContent = (turnSeat === seat) ? "دورك" : ("دور " + nameOfSeat(turnSeat));
    el("turn-dot").style.background = LudoBoard.colors[turnSeat] || "#fff";
    el("turn-chip").classList.toggle("is-mine", turnSeat === seat);

    drawDice(st.dice || 0);

    var canRoll = (turnSeat === seat) && !st.rolled && st.winner_seat == null;
    el("dice-btn").disabled = !canRoll;

    var msg = el("play-msg");
    msg.classList.toggle("is-mine", turnSeat === seat);

    if (st.winner_seat != null) {
      msg.textContent = "اللعبة خلصت";
    } else if (turnSeat !== seat) {
      msg.textContent = "استنى دورك";
    } else if (st.rolled) {
      msg.textContent = myMoves.length ? "اختار توكن" : "مفيش نقلة";
    } else {
      msg.textContent = "ارم الزهر";
    }

    LudoBoard.setLegal((turnSeat === seat && st.rolled) ? myMoves : [], seat);

    if (st.winner_seat != null && !state.resultShown) {
      state.resultShown = true;
      showResult(st.winner_seat, seat);
    }

    startTimer();
  }

  var DICE_FACES = {
    1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]
  };

  function diceSvg(v) {
    var on = DICE_FACES[v] || DICE_FACES[6];
    var pips = "";
    for (var i = 0; i < 9; i++) {
      if (on.indexOf(i) < 0) continue;
      var c = i % 3, r = Math.floor(i / 3);
      pips += '<circle cx="' + (13 + c * 11) + '" cy="' + (21 + r * 11) + '" r="2.7" fill="#1b2438"/>' +
              '<circle cx="' + (13 + c * 11) + '" cy="' + (20.4 + r * 11) + '" r="1" fill="#5a6a8f" opacity="0.35"/>';
    }
    return '<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="dTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eef4fc"/></linearGradient>' +
        '<linearGradient id="dSide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9d5ea"/><stop offset="1" stop-color="#a7b7d6"/></linearGradient>' +
        '<linearGradient id="dFront" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="#fdfefe"/><stop offset="1" stop-color="#dbe4f5"/></linearGradient>' +
      '</defs>' +
      '<path d="M7 15 L19 4 L54 4 L42 15 Z" fill="url(#dTop)"/>' +
      '<path d="M42 15 L54 4 L54 39 L42 50 Z" fill="url(#dSide)"/>' +
      '<rect x="7" y="15" width="35" height="35" rx="8" fill="url(#dFront)"/>' +
      pips +
      '<rect x="7" y="15" width="35" height="35" rx="8" fill="none" stroke="#0b1224" stroke-opacity="0.12"/>' +
      '</svg>';
  }

  function diceHost() {
    var box = el("dice3d") || el("dice-face");
    if (box) {
      box.className = "dice3d";
      box.id = "dice3d";
      return box;
    }
    var btn = el("dice-btn");
    if (!btn) return null;
    box = document.createElement("span");
    box.className = "dice3d";
    box.id = "dice3d";
    btn.innerHTML = "";
    btn.appendChild(box);
    return box;
  }

  function chessColor() {
    var seats = state.room.game.state.seats || {};
    if (seats.w === (state.account && state.account.id)) return "w";
    if (seats.b === (state.account && state.account.id)) return "b";
    return null;
  }


  /* ---------------------------------------------------------- بلياردو */

  var BIL = { cv: null, ctx: null, match: null, aiming: false, ax: 0, ay: 0,
             power: 0, busy: false, st: null };

  function bgMM() { return (window.DorakPhysics && window.DorakPhysics.MM) || null; }

  function bgToTable(cv, ev) {
    var M = bgMM(); if (!M) return null;
    var VW = M.W + 120, VH = M.H + 120;
    var r = cv.getBoundingClientRect();
    // الترابيزة مرسومة مدوّرة ٩٠° في الوضع الرأسي
    var s = r.width / VH;
    var px = ev.clientX - r.left, py = ev.clientY - r.top;
    return { x: py / s - 60, y: (r.width - px) / s - 60 };
  }

  function bgDraw(st) {
    var P = window.DorakPhysics, cv = BIL.cv, ctx = BIL.ctx;
    if (!P || !cv || !ctx) return;
    var M = P.MM, VW = M.W + 120, VH = M.H + 120;
    var DPR = Math.min(2, window.devicePixelRatio || 1);
    var w = cv.parentElement ? cv.parentElement.clientWidth : 320;
    if (!w) w = 320;
    var h = Math.round(w * VW / VH);          // رأسي: الترابيزة الطويلة بالطول
    cv.style.aspectRatio = VH + " / " + VW;
    if (cv.width !== Math.round(w * DPR)) {
      cv.width = Math.round(w * DPR);
      cv.height = Math.round(h * DPR);
    }
    var s = cv.width / VH;                     // المقياس من ارتفاع المشهد
    ctx.setTransform(0, s, -s, 0, cv.width, 0);  // دوران ٩٠°
    ctx.clearRect(0, 0, VW, VH);

    ctx.fillStyle = "#0b1424"; ctx.fillRect(0, 0, VW, VH);
    ctx.fillStyle = "#6b4423"; bgRR(ctx, 20, 20, M.W + 80, M.H + 80, 26); ctx.fill();
    ctx.fillStyle = "#4a2f16"; bgRR(ctx, 38, 38, M.W + 44, M.H + 44, 18); ctx.fill();

    ctx.save(); ctx.translate(60, 60);
    ctx.fillStyle = "#1c6b47"; ctx.fillRect(0, 0, M.W, M.H);
    ctx.fillStyle = "#0f4630"; ctx.fillRect(M.EDGE, M.EDGE, M.W - 2 * M.EDGE, M.H - 2 * M.EDGE);

    ctx.save();
    ctx.beginPath(); ctx.rect(M.EDGE, M.EDGE, M.W - 2 * M.EDGE, M.H - 2 * M.EDGE); ctx.clip();
    ctx.fillStyle = "#04070d";
    for (var pi = 0; pi < P.POCKETS.length; pi++) {
      var p = P.POCKETS[pi];
      ctx.beginPath(); ctx.arc(p.x, p.y, M.POCKET, 0, 7); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.10)"; ctx.lineWidth = 2;
    ctx.strokeRect(M.EDGE, M.EDGE, M.W - 2 * M.EDGE, M.H - 2 * M.EDGE);

    var balls = (st && st.balls) || [];
    var cue = balls[0];
    if (BIL.aiming && cue && cue[3]) {
      ctx.strokeStyle = "rgba(255,197,61,.55)"; ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.beginPath(); ctx.moveTo(cue[1], cue[2]);
      var dx = cue[1] - BIL.ax, dy = cue[2] - BIL.ay, m = Math.hypot(dx, dy) || 1;
      ctx.lineTo(cue[1] + dx / m * 900, cue[2] + dy / m * 900);
      ctx.stroke(); ctx.setLineDash([]);
    }

    var COL = ["#f7fafc","#ffd400","#2b6cb0","#c53030","#6b46c1","#dd6b20","#2f855a","#b83280",
               "#1a202c","#4a5568","#ecc94b","#3182ce","#e53e3e","#805ad5","#ed8936","#38a169"];
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b[3]) continue;
      ctx.fillStyle = "rgba(0,0,0,.30)";
      ctx.beginPath(); ctx.ellipse(b[1], b[2] + M.R * 0.95, M.R * 0.95, M.R * 0.42, 0, 0, 7); ctx.fill();
      ctx.fillStyle = COL[b[0] % COL.length] || "#fff";
      ctx.beginPath(); ctx.arc(b[1], b[2], M.R, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 2; ctx.stroke();
      if (b[0] > 0) {
        ctx.save();
        ctx.translate(b[1], b[2]);
        ctx.rotate(-Math.PI / 2);          // الرقم يفضل مظبوط رغم دوران الترابيزة
        ctx.fillStyle = "rgba(255,255,255,.92)";
        ctx.font = "bold 26px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(String(b[0]), 0, 1);
        ctx.restore();
      }
    }
    ctx.restore();

    // شريط القوة — في مساحة الشاشة مش في مساحة الترابيزة
    if (BIL.aiming) {
      var cw = cv.width, ch = cv.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      var bh = Math.round(ch * 0.022), by = ch - bh - Math.round(ch * 0.012);
      var bx = Math.round(cw * 0.06), bw = Math.round(cw * 0.88);
      ctx.fillStyle = "rgba(255,255,255,.14)";
      bgRR(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
      var fw = Math.max(bh, Math.round(bw * BIL.power));
      var grd = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      grd.addColorStop(0, "#ffc53d"); grd.addColorStop(1, "#ff8a00");
      ctx.fillStyle = grd;
      bgRR(ctx, bx, by, fw, bh, bh / 2); ctx.fill();
    }
  }

  function bgRR(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function bgShoot(st, angle, power) {
    var P = window.DorakPhysics;
    if (!P || BIL.busy) return;
    var balls = [];
    for (var i = 0; i < st.balls.length; i++) {
      var b = st.balls[i];
      balls.push({ n: b[0], x: b[1], y: b[2], z: 0, vx: 0, vy: 0, vz: 0,
                   spin: 0, top: 0, on: !!b[3], color: "#fff", hit: false });
    }
    var cueFrom = [balls[0].x, balls[0].y];
    var t = { balls: balls, potted: (st.potted || []).slice(), foul: false, t: 0, shots: 0 };
    P.shoot(t, { angle: angle, power: power });
    P.simulate(t, 25);
    var nb = [];
    for (var j = 0; j < t.balls.length; j++) {
      var q = t.balls[j];
      nb.push([q.n, Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100, q.on]);
    }
    BIL.busy = true;
    bgDraw({ balls: nb, potted: t.potted });

    rpc("dorak_billiards_shot", {
      p_token: state.token,
      p_room_id: state.room.room.id,
      p_state: { balls: nb, potted: t.potted, cue_from: cueFrom },
      p_fp: P.hash(P.fingerprint(t)),
      p_angle: Math.round(angle * 10000) / 10000,
      p_power: Math.round(power * 1000) / 1000,
      p_version: state.room.game.version
    })
      .then(function (r) {
        state.room.game.state = r.state;
        state.room.game.version = (state.room.game.version || 0) + 1;
        BIL.busy = false;
        Sound.play(r.winner != null ? "win" : (r.potted ? "capture" : "move"));
        renderPlay();
      })
      .catch(function (e) {
        BIL.busy = false;
        toast(e.message);
        renderPlay();
      });
  }

  function bgAttach(cv) {
    cv.addEventListener("pointerdown", function (ev) {
      var st = BIL.st;
      if (!st || BIL.busy) return;
      if (st.turn !== mySeat() || st.status !== "playing") return;
      var p = bgToTable(cv, ev); if (!p) return;
      BIL.aiming = true; BIL.ax = p.x; BIL.ay = p.y; BIL.power = 0;
      try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
      bgDraw(st);
    });
    cv.addEventListener("pointermove", function (ev) {
      if (!BIL.aiming) return;
      var st = BIL.st, p = bgToTable(cv, ev);
      if (!st || !p) return;
      BIL.ax = p.x; BIL.ay = p.y;
      var cue = st.balls[0];
      var d = Math.hypot(cue[1] - BIL.ax, cue[2] - BIL.ay);
      BIL.power = Math.max(0, Math.min(1, d / 520));
      bgDraw(st);
    });
    cv.addEventListener("pointerup", function () {
      if (!BIL.aiming) return;
      BIL.aiming = false;
      var st = BIL.st;
      if (!st || BIL.power < 0.05) { bgDraw(st); return; }
      var cue = st.balls[0];
      var dx = cue[1] - BIL.ax, dy = cue[2] - BIL.ay, m = Math.hypot(dx, dy);
      if (m < 20) { bgDraw(st); return; }
      bgShoot(st, Math.atan2(dy, dx), BIL.power);
    });
  }

  function renderBilliards(g, st, host) {
    var rs = el("screen-room");
    if (rs) rs.classList.add("bg-mode");
    var d1 = el("dice-row"); if (d1) d1.hidden = true;
    var d2 = el("dice-btn"); if (d2) d2.hidden = true;
    var t1 = el("timer-ring"); if (t1) t1.hidden = false;
    var c1 = el("chess-moves"); if (c1) c1.hidden = true;
    var h1 = el("domino-hand"); if (h1) h1.hidden = true;
    var s1 = el("domino-side"); if (s1) s1.hidden = true;
    var w1 = el("domino-draw"); if (w1) w1.hidden = true;

    BIL.st = st;

    var cv = host.querySelector("canvas.bg-cv");
    if (!cv) {
      host.innerHTML = '<canvas class="bg-cv"></canvas>';
      cv = host.querySelector("canvas.bg-cv");
      BIL.cv = cv; BIL.ctx = cv.getContext("2d");
      BIL.aiming = false; BIL.power = 0; BIL.busy = false;
      bgAttach(cv);
    }
    if (cv.parentElement !== host) { BIL.cv = cv; BIL.ctx = cv.getContext("2d"); }

    var mine = (st.turn === mySeat()) && st.status === "playing";
    var tn = el("turn-name");
    if (tn) tn.textContent = st.status === "playing" ? (mine ? "دورك" : "دور الخصم") : "خلصت";
    var td = el("turn-dot");
    if (td) td.className = "turn-dot" + (mine ? "" : " is-off");

    // سطر الرسالة لازم يتبع نفس الدور اللي الشيب بيقوله
    var pm = el("play-msg");
    if (pm) {
      pm.classList.toggle("is-mine", mine);
      pm.textContent = (st.status !== "playing")
        ? "اللعبة خلصت"
        : (mine ? "دورك — صوّب واضرب" : "استنى دور الخصم");
    }

    bgDraw(st);
  }

  function renderChess(g, st, host) {
    el("dice-row").hidden = true;
    var dhd0 = el("domino-hand");
    if (dhd0) dhd0.hidden = true;
    var dsd0 = el("domino-side");
    if (dsd0) dsd0.hidden = true;
    el("timer-ring").hidden = false;
    startTimer();

    var color = chessColor();
    var turn = st.turn;
    var nameOf = { w: "الأبيض", b: "الأسود" };

    el("turn-name").textContent = (turn === color) ? "دورك" : ("دور " + (nameOf[turn] || ""));
    el("turn-dot").style.background = (turn === "w") ? "#f7fafd" : "#2b3448";
    el("turn-chip").classList.toggle("is-mine", turn === color);

    if (host.getAttribute("data-match") !== String(g.match_id)) {
      host.setAttribute("data-match", String(g.match_id));
      host.innerHTML = "";
      ChessBoard.mount(host, st, color, onChessPick, onChessDrop, equippedSkin("chess"));
    } else {
      ChessBoard.sync(st, true);
    }

    var msg = el("play-msg");
    msg.classList.toggle("is-mine", turn === color);

    if (state.finished) {
      msg.textContent = "اللعبة خلصت";
    } else if (st.status === "mate") {
      msg.textContent = "كش مات — " + (st.winner === color ? "كسبت!" : "خسرت");
      if (!state.resultShown) {
        state.resultShown = true;
        showChessResult(st.winner === color);
      }
    } else if (st.status === "timeout") {
      msg.textContent = (st.winner === color) ? "كسبت — وقت الخصم خلص" : "خسرت — وقتك خلص";
      if (!state.resultShown) {
        state.resultShown = true;
        showChessResult(st.winner === color, true);
      }
    } else if (st.status === "stale") {
      msg.textContent = "تعادل — الملك مش عنده نقلات";
    } else if (turn !== color) {
      msg.textContent = "استنى دور الخصم";
    } else {
      msg.textContent = "دوس على قطعة تنقلها";
    }

    renderChessMoves(st);
  }

  function renderChessMoves(st) {
    var box = el("chess-moves");
    if (!box) return;
    box.hidden = false;
    var list = st.moves || [];
    if (!list.length) {
      box.innerHTML = '<span class="mv-empty">لسه مفيش نقلات</span>';
      return;
    }
    var html = [];
    for (var i = 0; i < list.length; i += 2) {
      html.push('<span class="mv"><b>' + ((i / 2) + 1) + '.</b> ' + list[i] +
                (list[i + 1] ? ' <em>' + list[i + 1] + '</em>' : '') + '</span>');
    }
    box.innerHTML = html.join("");
    box.scrollTop = box.scrollHeight;
  }

  var dominoSel = -1;

  function renderBackgammon(g, st, host) {
    var seat = mySeat();
    startTimer();
    el("dice-row").hidden = false;
    el("timer-ring").hidden = false;     // ساعة الدور — لو عدّى السيرفر بيعدّي الدور
    var cmv = el("chess-moves");
    if (cmv) cmv.hidden = true;
    var dhd = el("domino-hand");
    if (dhd) dhd.hidden = true;
    var dsd = el("domino-side");
    if (dsd) dsd.hidden = true;
    var ddb = el("domino-draw");
    if (ddb) ddb.hidden = true;
    el("dice-btn").hidden = false;

    if (host.getAttribute("data-match") !== String(g.match_id)) {
      host.setAttribute("data-match", String(g.match_id));
      window.BG.mount(host, st, seat, onBgMove);
    } else {
      window.BG.sync(st, seat);
    }

    var myTurn = (st.turn === seat);
    var rolled = !!(st.dice && st.dice.length);
    el("dice-btn").disabled = !myTurn || rolled || st.winner != null;
    el("turn-name").textContent = myTurn ? "دورك" : ("دور " + nameOfSeat(st.turn));
    el("turn-chip").classList.toggle("is-mine", myTurn);

    var msg = el("play-msg");
    msg.classList.toggle("is-mine", myTurn);
    var used = st.used || [];
    var left = (st.dice || []).filter(function (d, i) { return used.indexOf(i) < 0; });
    if (rolled && st.dice && st.dice.length) drawDice(st.dice[0]);
    if (st.winner != null) {
      msg.textContent = "اللعبة خلصت";
    } else if (!myTurn) {
      msg.textContent = "استنى دور الخصم";
    } else if (!rolled) {
      msg.textContent = "ارم الزهر";
    } else if (!left.length) {
      msg.textContent = "الزهر خلص — الدور بيعدّي";
    } else {
      msg.textContent = "الزهر: " + left.join(" · ");
    }
  }

  function onBgMove(from, to, die) {
    if (!state.room || !state.room.game || state.finished) return;
    // التوقيع على السيرفر ٦ باراميتر — p_die فهرس الزهرة في مصفوفة dice (مش قيمة الزهر)
    rpc("dorak_bg_move", {
      p_token: state.token,
      p_room_id: state.room.room.id,
      p_from: from,
      p_to: to,
      p_die: (typeof die === "number" ? die : null),
      p_version: state.room.game.version
    })
      .then(function (r) {
        state.room.game.state = r.state;
        state.room.game.version = (state.room.game.version || 0) + 1;
        Sound.play("move");
        if (r.snapshot) { setRoom(r.snapshot); renderRoom(); }
        else { renderPlay(); }
      })
      .catch(function (e) {
        toast(e.message);
        window.BG.clear();
      });
  }

  function renderDomino(g, st, host) {
    var seat = mySeat();
    var turn = st.turn_seat;
    var cmv = el("chess-moves");
    if (cmv) cmv.hidden = true;

    // الخصم خرج والماتش مش هيكمل — مفيش winner_seat، فمفيش شاشة نهاية
    if (domFoeGone()) { renderDominoQuit(st, seat); return; }

    // الجولة خلصت: البورد يختفي والورق ينزل والعداد يعد
    if (st.winner_seat != null) { renderDominoEnd(g, st, host, seat); return; }

    domEndKey = null;
    domRematchBusy = false;
    var endBox = el("dom-end");
    if (endBox) endBox.hidden = true;
    host.hidden = false;

    el("dice-row").hidden = false;
    el("dice-btn").hidden = true;
    el("timer-ring").hidden = false;
    startTimer();

    el("turn-name").textContent = (turn === seat) ? "دورك" : ("دور " + nameOfSeat(turn));
    el("turn-dot").style.background = "#ffc53d";
    el("turn-chip").classList.toggle("is-mine", turn === seat);

    host.classList.add("is-domino");
    if (host.getAttribute("data-match") !== String(g.match_id)) {
      host.setAttribute("data-match", String(g.match_id));
      host.innerHTML = "";
      Domino.mount(host, st, seat, onDominoPick);
    } else {
      Domino.sync(st);
    }

    // شريط النقاط لحد ١٠٠ — بيبان بس لو السيرفر بيبعت scores
    renderDominoScore(st, seat);

    var handBox = el("domino-hand");
    handBox.hidden = false;
    Domino.hand(handBox, st, seat, onDominoPick);

    var msg = el("play-msg");
    msg.classList.toggle("is-mine", turn === seat);
    var drawBtn = el("domino-draw");
    var can = Domino.hasMove(st, seat);
    var boney = boneyardCount(st);

    if (turn !== seat) {
      msg.textContent = "استنى دور الخصم";
      drawBtn.hidden = true;
    } else if (can) {
      msg.textContent = "نزّل ورقة من إيدك";
      drawBtn.hidden = true;
    } else if (boney) {
      msg.textContent = "بتسحب…";
      drawBtn.hidden = true;
      autoDrawDomino();
      if (autoStopVer != null && autoStopVer === (state.room.game.version || 0)) {
        msg.textContent = "مفيش ورقة نزلت — اسحب بنفسك";
        drawBtn.hidden = false;
        drawBtn.textContent = "اسحب ورقة";
      }
    } else {
      msg.textContent = "مفيش ورقة تنزل — عدّي";
      drawBtn.hidden = false;
      drawBtn.textContent = "عدّي الدور";
    }
    el("domino-side").hidden = true;
  }

  /* ---- الدومينو: المقعد التاني والنقاط ---- */

  function dominoFoeSeat(st, seat) {
    var ss = (st && st.seats) || [];
    for (var i = 0; i < ss.length; i++) if (Number(ss[i]) !== seat) return Number(ss[i]);
    return null;
  }

  // الباوني ممكن يوصل مصفوفة كاملة أو {"count": N} بعد الإخفاء
  function boneyardCount(st) {
    var b = st && st.boneyard;
    if (Array.isArray(b)) return b.length;
    if (b && typeof b === "object" && typeof b.count === "number") return b.count;
    return 0;
  }

  function renderDominoScore(st, seat) {
    var box = el("dom-score");
    if (!box) return;
    var sc = st.scores;
    if (!sc || typeof sc !== "object") { box.hidden = true; return; }
    var foe = dominoFoeSeat(st, seat);
    box.hidden = false;
    el("dom-score-me-n").textContent = arN(Number(sc[String(seat)] || 0));
    el("dom-score-foe-n").textContent = arN(Number(sc[String(foe)] || 0));
    el("dom-score-foe").textContent = nameOfSeat(foe) || "الخصم";

    // رقم الجولة والهدف
    var rd = el("dom-score-round");
    if (rd) {
      var round = Number(st.round || 1);
      var target = Number(st.target || 100);
      rd.textContent = "الجولة " + arN(round) + " · لحد " + arN(target);
    }

    // الباوني: بيبانلك إنت بس (الخصم بيوصله {} فمفيش رقم)
    var bag = el("dom-bag");
    if (bag) {
      var bn = boneyardCount(st);
      var visible = Array.isArray(st.boneyard) && bn > 0;
      bag.hidden = !visible;
      if (visible) el("dom-bag-n").textContent = arN(bn);
    }
  }

  function dominoTiles(st, s) {
    if (s == null) return null;
    var rv = st.reveal && st.reveal[String(s)];
    if (Array.isArray(rv)) return rv;
    var h = st.hands && st.hands[String(s)];
    if (Array.isArray(h) && h.length && Array.isArray(h[0])) return h;
    if (Array.isArray(h) && !h.length && s === mySeat()) return [];
    return null;
  }

  /* ---- الدومينو: السحب الأوتوماتيك ---- */

  var autoDrawing = false, autoTries = 0, autoStopVer = null;

  function autoDrawDomino() {
    if (autoDrawing) return;
    var st = state.room && state.room.game && state.room.game.state;
    if (!st || state.finished) return;
    var seat = mySeat();
    if (st.turn_seat !== seat || st.winner_seat != null) return;
    if (Domino.hasMove(st, seat) || !boneyardCount(st)) return;
    // لو السحب فشل على النسخة دي، منفضلش نحاول في لوب — نسيبه بإيد اللاعب
    if (autoStopVer != null && autoStopVer === state.room.game.version) return;
    autoDrawing = true;
    autoTries = 0;
    setTimeout(domDrawStep, 240);
  }

  function domDrawStep() {
    var st = state.room && state.room.game && state.room.game.state;
    var seat = mySeat();
    if (!st || state.finished || st.turn_seat !== seat || st.winner_seat != null ||
        Domino.hasMove(st, seat) || !boneyardCount(st) || autoTries >= 14) {
      autoDrawing = false;
      renderPlay();
      return;
    }
    autoTries++;
    rpc("dorak_domino_draw", {
      p_token: state.token,
      p_room_id: state.room.room.id,
      p_version: state.room.game.version
    })
      .then(function (r) {
        state.room.game.state = r.state;
        state.room.game.version = (state.room.game.version || 0) + 1;
        Sound.play("tap");
        renderDomino(state.room.game, r.state, el("board"));
        setTimeout(domDrawStep, 260);
      })
      .catch(function (e) {
        autoDrawing = false;
        autoStopVer = state.room.game.version;
        toast(e.message);
        renderPlay();
      });
  }

  /* ---- الدومينو: نهاية الجولة ---- */

  var domEndKey = null, domEndTimer = null, domRematchBusy = false;

  function domTilesHtml(list, backN) {
    var out = "";
    if (list && list.length) {
      for (var i = 0; i < list.length; i++) out += Domino.tileHtml(list[i][0], list[i][1], 42);
    } else {
      var n = backN || 0;
      for (var j = 0; j < n; j++) out += Domino.backHtml(42);
    }
    return out || '<span class="dh-empty">مفيش ورق</span>';
  }

  // الخصم خرج؟ (أقل من لاعبين على المقاعد)
  function domFoeGone() {
    var ps = (state.room && state.room.players) || [];
    var n = 0;
    for (var i = 0; i < ps.length; i++) if (ps[i] && ps[i].seat != null) n++;
    return n < 2;
  }

  // كارت «الخصم خرج من الماتش» — مفيش إعادة مباراة، زرار خروج بس
  function renderDominoQuit(st, seat) {
    var host = el("board"); if (host) host.hidden = true;
    var hb = el("domino-hand"); if (hb) hb.hidden = true;
    var sb = el("domino-side"); if (sb) sb.hidden = true;
    var dr = el("dice-row"); if (dr) dr.hidden = true;
    var tr = el("timer-ring"); if (tr) tr.hidden = true;
    var sc0 = el("dom-score"); if (sc0) sc0.hidden = true;
    var endBox = el("dom-end"); if (endBox) endBox.hidden = true;
    stopTimer();
    domStopWait();
    domRematchBusy = false;
    var won = (st.winner_seat != null && st.winner_seat === seat);

    // الكارت موجود خلاص؟ لو السيرفر منح الفوز بعدين، بنكمّل سطر المكسب بس
    var existing = document.querySelector('.result[data-kind="quit"]');
    if (existing) { if (won) domQuitGain(existing); return; }
    if (document.querySelector(".result")) return;
    var wrap = document.createElement("div");
    wrap.className = "result";
    wrap.setAttribute("data-kind", "quit");
    wrap.innerHTML =
      '<div class="result-card">' +
        '<div class="result-ico' + (won ? "" : " is-loss") + '">' +
          '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><line x1="12" y1="6.5" x2="12" y2="17.5" stroke="currentColor" stroke-width="1.6"/><circle cx="7.2" cy="9.6" r="1.3" fill="currentColor"/><circle cx="7.2" cy="14.4" r="1.3" fill="currentColor"/><circle cx="16.8" cy="9.6" r="1.3" fill="currentColor"/><circle cx="16.8" cy="14.4" r="1.3" fill="currentColor"/></svg>' +
        "</div>" +
        "<h2>الخصم خرج من الماتش</h2>" +
        '<p id="rm-note" hidden></p>' +
        '<button class="btn" id="rm-no" type="button">خروج</button>' +
      "</div>";
    document.body.appendChild(wrap);
    wrap.querySelector("#rm-no").onclick = function () { wrap.remove(); exitRoom(); };

    if (won) domQuitGain(wrap);
  }

  // سطر المكسب في كارت الخروج — بيتقرا من اللوبي، وبيتحدّث لو الفوز جه متأخر
  function domQuitGain(wrap) {
    if (!wrap || wrap.getAttribute("data-gain") === "1") return;
    var note = wrap.querySelector("#rm-note");
    if (!note) return;
    rpc("dorak_lobby", { p_token: state.token })
      .then(function (res) {
        if (!document.body.contains(note)) return;
        var dp = (state.ptsAtStart != null && res.my_points != null)
          ? Math.max(0, Number(res.my_points) - state.ptsAtStart) : null;
        var dc = (state.coinsAtStart != null && res.coins != null)
          ? Math.max(0, Number(res.coins) - state.coinsAtStart) : null;
        var bits = [];
        if (dp != null && dp > 0) bits.push("+" + arN(dp) + " نقطة");
        if (dc != null && dc > 0) bits.push("+" + arN(dc) + " كوين");
        if (bits.length) {
          wrap.setAttribute("data-gain", "1");
          note.hidden = false;
          note.textContent = "كسبت " + bits.join(" و");
        }
      })
      .catch(function () {});
  }

  function renderDominoEnd(g, st, host, seat) {
    host.hidden = true;
    el("dice-row").hidden = true;
    el("timer-ring").hidden = true;
    var hb = el("domino-hand"); if (hb) hb.hidden = true;
    var sb = el("domino-side"); if (sb) sb.hidden = true;
    var sc0 = el("dom-score"); if (sc0) sc0.hidden = true;

    var box = el("dom-end");
    if (!box) return;
    box.hidden = false;

    domSyncCard(st, seat);

    var won = (st.winner_seat === seat);
    var pts = (st.result && Number(st.result.points)) || 0;

    // الورق بيتحدّث كل مرة (لو الـreveal وصل متأخر)، العدّاد بيتحرك مرة واحدة
    var mineT = dominoTiles(st, seat) || [];
    var mineLine = el("dom-end-mine").parentNode;
    if (mineT.length) {
      if (mineLine) mineLine.hidden = false;
      el("dom-end-mine").innerHTML = domTilesHtml(mineT, 0);
    } else {
      if (mineLine) mineLine.hidden = true;
      el("dom-end-mine").innerHTML = "";
    }

    // ورق الخصم بيظهر بس لما السيرفر يبعت reveal — مفيش أي عدّاد بيتسرّب
    var foe = dominoFoeSeat(st, seat);
    var foeTiles = (st.reveal && st.reveal[String(foe)]) || null;
    var foeLine = el("dom-end-foe-lbl") ? el("dom-end-foe-lbl").parentNode : null;
    if (foeTiles) {
      if (foeLine) foeLine.hidden = false;
      el("dom-end-foe-lbl").textContent = nameOfSeat(foe) || "ورق الخصم";
      el("dom-end-foe").innerHTML = domTilesHtml(foeTiles, 0);
    } else {
      if (foeLine) foeLine.hidden = true;
      el("dom-end-foe").innerHTML = "";
    }

    var key = String(g.match_id) + "|" + String(st.seq) + "|" + String(st.winner_seat);
    if (domEndKey === key) return;
    domEndKey = key;

    var tag = el("dom-end-tag");
    tag.textContent = won ? "كسبت الجولة" : "خسرت الجولة";
    tag.className = "dom-end-tag" + (won ? "" : " is-loss");

    var plus = el("dom-end-plus");
    plus.textContent = "+" + ar(0);
    el("dom-end-sum").textContent = "";
    if (domEndTimer) { clearInterval(domEndTimer); domEndTimer = null; }
    var t0 = Date.now(), dur = 900;
    domEndTimer = setInterval(function () {
      var k = Math.min(1, (Date.now() - t0) / dur);
      plus.textContent = "+" + ar(Math.round(pts * (1 - Math.pow(1 - k, 2))));
      if (k >= 1) {
        clearInterval(domEndTimer);
        domEndTimer = null;
        var sc = st.scores || null;
        var line = "نقاط الجولة: " + ar(pts);
        if (sc) {
          var a = Number(sc[String(seat)] || 0), b = Number(sc[String(dominoFoeSeat(st, seat))] || 0);
          line += "  ·  النتيجة: " + ar(a) + " – " + ar(b);
        }
        el("dom-end-sum").textContent = line;
        setTimeout(function () { showDominoRematch(st, seat); }, 420);
      }
    }, 40);
  }

  function dominoMatchOver(st) {
    // السيرفر الجديد بيقولها صريحة
    if (st.match_over === true) return true;
    if (st.match_over === false) return false;
    if (st.round_over === true && st.scores) return false;
    var sc = st.scores || null;
    if (sc) {
      for (var k in sc) {
        if (Object.prototype.hasOwnProperty.call(sc, k) && Number(sc[k]) >= 100) return true;
      }
      return false;
    }
    return true;   // السيرفر الحالي: كل جولة بتخلص الماتش
  }

  function domCard() {
    var c = document.querySelector(".result");
    return (c && c.querySelector("#rm-yes")) ? c : null;
  }

  function domSetPrimary(card, label, disabled) {
    var b = card.querySelector("#rm-yes");
    b.textContent = label;
    b.disabled = !!disabled;
    return b;
  }

  // كود غرفة الإعادة — بنتحوّل ليه مرة واحدة بس لكل كود
  var domRematchJoinCode = null, domRematchTimedOut = false, domRematchWaitTimer = null;

  function domStopWait() {
    if (domRematchWaitTimer) { clearTimeout(domRematchWaitTimer); domRematchWaitTimer = null; }
  }

  // السيرفر بيحط كود الغرفة الجديدة في state.rematch_room لما الطلب يتقبل
  // — الطرفين (اللي طلب واللي قبّل) بيتحوّلوا للغرفة الجديدة
  function domMaybeJoinRematch(snap) {
    if (!snap || !snap.room || snap.room.game !== "domino") return;
    var st = snap.game && snap.game.state;
    if (!st) return;
    var code = st.rematch_room;
    if (!code) return;
    code = String(code).toUpperCase();
    if (domRematchJoinCode === code) return;
    domRematchJoinCode = code;
    domRematchTimedOut = false;
    domRematchBusy = false;
    domStopWait();
    var c = domCard();
    if (c) c.remove();
    toast("الخصم وافق — بندخل المباراة الجديدة");
    rpc("dorak_room_join", { p_token: state.token, p_code: code })
      .then(function (res) {
        if (res && res.snapshot) enterRoom(res.snapshot);
        else domRematchJoinCode = null;
      })
      .catch(function (e) {
        domRematchJoinCode = null;
        toast((e && e.message) || "مش قادر أدخل المباراة الجديدة");
      });
  }

  // بيحدّث الكارت مع أي تغيير جاي من السيرفر (طلب الخصم / رفضه / قبوله)
  function domSyncCard(st, seat) {
    var card = domCard();
    if (!card) return;
    var note = card.querySelector("#rm-note");
    if (!note) return;
    var over = dominoMatchOver(st);

    // لو الكارت اتعمل على إنه «جولة خلصت» وبعدين الماتش خلص، نعيد بناءه
    var kind = over ? "match" : "round";
    if (card.getAttribute("data-kind") !== kind) {
      card.remove();
      domRematchBusy = false;
      domStopWait();
      showDominoRematch(st, seat);
      return;
    }
    if (!over) return;                       // شاشة الجولة مش الماتش

    var reqBy = (st.rematch_seat != null) ? Number(st.rematch_seat) : null;
    var decBy = (st.rematch_declined_by != null) ? Number(st.rematch_declined_by) : null;
    var mine = Number(seat);
    var yes = card.querySelector("#rm-yes");
    var no = card.querySelector("#rm-no");

    if (reqBy == null) { domRematchTimedOut = false; domStopWait(); }

    if (decBy != null && decBy === mine) {
      // أنا اللي رفضت → الكارت يرجع لحالته العادية
      domRematchTimedOut = false;
      domStopWait();
      domRematchBusy = false;
      note.hidden = true;
      note.textContent = "";
      domSetPrimary(card, "إعادة مباراة", false).onclick = domRequestRematch;
      if (no) { no.textContent = "خروج"; no.onclick = function () { card.remove(); exitRoom(); }; }
      return;
    }
    if (decBy != null && decBy !== mine) {
      domRematchTimedOut = false;
      domStopWait();
      note.hidden = false;
      note.textContent = "الخصم رفض إعادة المباراة";
      domSetPrimary(card, "إعادة مباراة", false).onclick = domRequestRematch;
      if (no) { no.textContent = "خروج"; no.onclick = function () { card.remove(); exitRoom(); }; }
      domRematchBusy = false;
      return;
    }
    if (reqBy != null && reqBy !== mine) {
      domRematchTimedOut = false;
      note.hidden = false;
      note.textContent = "الخصم طلب إعادة مباراة";
      domSetPrimary(card, "موافقة على إعادة المباراة", false).onclick = function () { domAnswer(true); };
      if (no) { no.textContent = "رفض"; no.onclick = function () { domAnswer(false); }; }
      return;
    }
    if (reqBy != null && reqBy === mine) {
      note.hidden = false;
      if (no) { no.textContent = "خروج"; no.onclick = function () { card.remove(); exitRoom(); }; }
      if (domRematchTimedOut) {
        note.textContent = "مفيش رد من الخصم — تقدر تخرج أو تجرّب تاني";
        domSetPrimary(card, "إعادة مباراة", false).onclick = domRequestRematch;
      } else {
        note.textContent = "مستني موافقة الخصم…";
        domSetPrimary(card, "إعادة مباراة", true);
      }
    }
  }

  // طلب إعادة المباراة — بسقف ٣٠ ثانية عشان مفيش حد يفضل معلّق
  function domRequestRematch() {
    var card = domCard();
    if (!card || domRematchBusy) return;
    var note = card.querySelector("#rm-note");
    var btn = card.querySelector("#rm-yes");
    domRematchTimedOut = false;
    domRematchBusy = true;
    btn.disabled = true;
    note.hidden = false;
    note.textContent = "مستني موافقة الخصم…";
    domStopWait();
    domRematchWaitTimer = setTimeout(function () {
      domRematchWaitTimer = null;
      if (domCard() !== card) return;
      domRematchBusy = false;
      domRematchTimedOut = true;
      var n2 = card.querySelector("#rm-note");
      var b2 = card.querySelector("#rm-yes");
      if (n2) { n2.hidden = false; n2.textContent = "مفيش رد من الخصم — تقدر تخرج أو تجرّب تاني"; }
      if (b2) { b2.disabled = false; b2.onclick = domRequestRematch; }
    }, 30000);
    rpc("dorak_rematch_request", { p_token: state.token, p_room_id: state.room.room.id })
      .then(function (r) {
        if (r && r.snapshot) { setRoom(r.snapshot); renderRoom(); }
      })
      .catch(function (e) {
        domRematchBusy = false;
        domStopWait();
        btn.disabled = false;
        note.hidden = false;
        note.textContent = (e && e.status === 404) ? "الإعادة لسه مش متاحة" : e.message;
      });
  }

  function domAnswer(accept) {
    var card = domCard();
    if (!card || domRematchBusy) return;
    domRematchBusy = true;
    var note = card.querySelector("#rm-note");
    note.hidden = false;
    note.textContent = accept ? "بنجهّز مباراة جديدة…" : "بترفض…";
    rpc("dorak_rematch_answer", {
      p_token: state.token, p_room_id: state.room.room.id, p_accept: !!accept
    })
      .then(function (r) {
        domRematchBusy = false;
        domStopWait();
        if (!r || !r.snapshot) return;
        var snap = r.snapshot;
        // لو الرد جاي بغرفة جديدة فعلاً، ادخلها
        if (snap.room && state.room && snap.room.id !== state.room.room.id) {
          card.remove();
          enterRoom(snap);
          return;
        }
        setRoom(snap);
        renderRoom();
      })
      .catch(function (e) {
        domRematchBusy = false;
        domStopWait();
        note.hidden = false;
        note.textContent = (e && e.status === 404) ? "الإعادة لسه مش متاحة" : e.message;
      });
  }

  function domFinalLine(st, seat) {
    var sc = st.scores || {};
    var foe = dominoFoeSeat(st, seat);
    var a = Number(sc[String(seat)] || 0), b = Number(sc[String(foe)] || 0);
    return "أنت " + arN(a) + " — " + (nameOfSeat(foe) || "الخصم") + " " + arN(b);
  }

  // «كسبت الجولة +٢٢ — أنت ٥٦ · سيف ١٢»
  function domRoundLine(st, seat) {
    var won = (st.winner_seat === seat);
    var pts = (st.result && Number(st.result.points)) || 0;
    var sc = st.scores || {};
    var foe = dominoFoeSeat(st, seat);
    var a = Number(sc[String(seat)] || 0), b = Number(sc[String(foe)] || 0);
    var head = won ? ("كسبت الجولة +" + arN(pts)) : ("الخصم كسب الجولة +" + arN(pts));
    return head + " — أنت " + arN(a) + " · " + (nameOfSeat(foe) || "الخصم") + " " + arN(b);
  }

  // صف الورق المكشوف (لو السيرفر بعت reveal)
  function domRevealHtml(st, seat) {
    var foe = dominoFoeSeat(st, seat);
    var mine = (st.reveal && st.reveal[String(seat)]) || null;
    var theirs = (st.reveal && st.reveal[String(foe)]) || null;
    if (!mine && !theirs) return "";
    var h = '<div class="rm-tiles">';
    if (theirs && theirs.length) {
      h += '<span class="rm-tl">' + esc(nameOfSeat(foe) || "الخصم") + "</span>";
      for (var i = 0; i < theirs.length; i++) h += Domino.tileHtml(theirs[i][0], theirs[i][1], 30);
    }
    if (mine && mine.length) {
      h += '<span class="rm-tl">ورقك</span>';
      for (var j = 0; j < mine.length; j++) h += Domino.tileHtml(mine[j][0], mine[j][1], 30);
    }
    return h + "</div>";
  }

  function showDominoRematch(st, seat) {
    if (domCard()) return;
    var won = (st.winner_seat === seat);
    var over = dominoMatchOver(st);
    var wrap = document.createElement("div");
    wrap.className = "result";
    wrap.innerHTML =
      '<div class="result-card">' +
        '<div class="result-ico' + (won ? "" : " is-loss") + '">' +
          '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><line x1="12" y1="6.5" x2="12" y2="17.5" stroke="currentColor" stroke-width="1.6"/><circle cx="7.2" cy="9.6" r="1.3" fill="currentColor"/><circle cx="7.2" cy="14.4" r="1.3" fill="currentColor"/><circle cx="16.8" cy="9.6" r="1.3" fill="currentColor"/><circle cx="16.8" cy="14.4" r="1.3" fill="currentColor"/></svg>' +
        "</div>" +
        "<h2>" + (over ? (won ? "كسبت الماتش!" : "خسرت الماتش") : "الجولة خلصت") + "</h2>" +
        '<p id="rm-note">' + (over ? (won ? "خدت النقاط والكوينز" : "الخصم خد النقاط") : "جاهز للجولة الجاية؟") + "</p>" +
        '<p class="rm-final">' + esc(over ? domFinalLine(st, seat) : domRoundLine(st, seat)) + "</p>" +
        domRevealHtml(st, seat) +
        '<button class="btn" id="rm-yes" type="button">' + (over ? "إعادة مباراة" : "الجولة الجاية") + "</button>" +
        '<button class="btn btn-ghost" id="rm-no" type="button" style="margin-top:8px">خروج</button>' +
      "</div>";
    wrap.setAttribute("data-kind", over ? "match" : "round");
    document.body.appendChild(wrap);
    if (won) confetti();

    wrap.querySelector("#rm-no").onclick = function () { wrap.remove(); exitRoom(); };

    if (over) {
      // النقاط والكوينز بتتحسب بعد نهاية الماتش بس — بنقراها من اللوبي
      rpc("dorak_lobby", { p_token: state.token })
        .then(function (res) {
          var note = wrap.querySelector("#rm-note");
          if (!note || domRematchBusy) return;
          var dp = (state.ptsAtStart != null && res.my_points != null)
            ? Math.max(0, Number(res.my_points) - state.ptsAtStart) : null;
          var dc = (state.coinsAtStart != null && res.coins != null)
            ? Math.max(0, Number(res.coins) - state.coinsAtStart) : null;
          var gain = (dp != null && dp > 0) || (dc != null && dc > 0);
          if (gain) {
            var bits = [];
            if (dp != null && dp > 0) bits.push("+" + arN(dp) + " نقطة");
            if (dc != null && dc > 0) bits.push("+" + arN(dc) + " كوين");
            note.hidden = false;
            note.textContent = bits.join(" و");
          } else {
            // مفيش مكسب → مفيش سطر مكرر مع العنوان
            note.hidden = true;
            note.textContent = "";
          }
        })
        .catch(function () {});

      wrap.querySelector("#rm-yes").onclick = domRequestRematch;
    } else {
      // جولة جديدة في نفس الغرفة — نفس عدّاد النقاط
      wrap.querySelector("#rm-yes").addEventListener("click", function () {
        if (domRematchBusy) return;
        var btn = this;
        var note = wrap.querySelector("#rm-note");
        domRematchBusy = true;
        btn.disabled = true;
        note.textContent = "بنجهّز الجولة الجاية…";
        rpc("dorak_domino_next_round", { p_token: state.token, p_room_id: state.room.room.id })
          .then(function (r) {
            domRematchBusy = false;
            wrap.remove();
            if (r && r.snapshot) { setRoom(r.snapshot); renderRoom(); }
            else { renderPlay(); }
          })
          .catch(function (e) {
            domRematchBusy = false;
            btn.disabled = false;
            note.textContent = (e && e.status === 404) ? "الجولة الجاية لسه مش متاحة" : e.message;
          });
      });
    }

    domSyncCard(st, seat);
  }

  function onDominoPick(idx, sides) {
    if (!state.room || !state.room.game || state.finished) return;
    var st = state.room.game.state;
    if (st.turn_seat !== mySeat()) return;
    if (!sides || !sides.length) { toast("الورقة دي مش بتنزل"); return; }
    if (sides.length === 1) { playDomino(idx, sides[0]); return; }

    dominoSel = idx;
    var box = el("domino-side");
    box.hidden = false;
    el("domino-left").onclick = function () { box.hidden = true; playDomino(idx, "l"); };
    el("domino-right").onclick = function () { box.hidden = true; playDomino(idx, "r"); };
    el("domino-cancel").onclick = function () { box.hidden = true; renderDomino(state.room.game, st, el("board")); };
    Sound.play("tap");
  }

  function playDomino(idx, side) {
    var st = state.room.game.state;
    var t = (st.hands[String(mySeat())] || [])[idx];
    rpc("dorak_domino_play", {
      p_token: state.token,
      p_room_id: state.room.room.id,
      p_i: idx,
      p_side: side,
      p_version: state.room.game.version
    })
      .then(function (r) {
        state.room.game.state = r.state;
        state.room.game.version = (state.room.game.version || 0) + 1;
        Domino.sync(r.state);
        Sound.play(r.winner != null ? "win" : "move");
        renderPlay();
      })
      .catch(function (e) { toast(e.message); renderPlay(); });
  }

  function drawDomino() {
    rpc("dorak_domino_draw", {
      p_token: state.token,
      p_room_id: state.room.room.id,
      p_version: state.room.game.version
    })
      .then(function (r) {
        state.room.game.state = r.state;
        state.room.game.version = (state.room.game.version || 0) + 1;
        Domino.sync(r.state);
        Sound.play("tap");
        renderPlay();
      })
      .catch(function (e) { toast(e.message); renderPlay(); });
  }

  function onChessPick(idx) {
    if (!state.room || !state.room.game || state.finished) return;
    var st = state.room.game.state;
    if (st.turn !== chessColor()) return;
    var code = st.board[idx];
    if (!code || (code === code.toUpperCase() ? "w" : "b") !== chessColor()) {
      ChessBoard.setSelection(-1, []);
      return;
    }
    rpc("dorak_chess_moves", { p_token: state.token, p_room_id: state.room.room.id, p_from: idx })
      .then(function (r) {
        ChessBoard.setSelection(idx, r.moves || []);
        Sound.play("tap");
      })
      .catch(function (e) { toast(e.message); });
  }

  function onChessDrop(from, to, move) {
    if (state.finished) return;
    if (move && move.promo) {
      askPromo(function (piece) { sendChessMove(from, to, piece); });
      return;
    }
    sendChessMove(from, to, "q");
  }

  var PROMO_NAME = { q: "وزير", r: "رخ", b: "فيل", n: "حصان" };

  function askPromo(cb) {
    var wrap = el("promo");
    var row = el("promo-row");
    var white = chessColor() === "w";
    row.innerHTML = "";
    ["q", "r", "b", "n"].forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "promo-btn";
      b.setAttribute("aria-label", PROMO_NAME[t]);
      b.innerHTML = ChessBoard.pieceSvg(t, white, 46, equippedSkin("chess")) +
                    '<span class="promo-lbl">' + PROMO_NAME[t] + "</span>";
      b.addEventListener("click", function () {
        wrap.hidden = true;
        Sound.play("tap");
        cb(t);
      });
      row.appendChild(b);
    });
    wrap.hidden = false;
    el("promo-cancel").onclick = function () {
      wrap.hidden = true;
      ChessBoard.setSelection(-1, []);
    };
  }

  function sendChessMove(from, to, promo) {
    if (state.finished) return;
    var st = state.room.game.state;
    var cap = !!(st.board && st.board[to]);
    ChessBoard.setSelection(-1, []);
    rpc("dorak_chess_move", {
      p_token: state.token,
      p_room_id: state.room.room.id,
      p_from: from,
      p_to: to,
      p_promo: promo,
      p_version: state.room.game.version
    })
      .then(function (r) {
        state.room.game.state = r.state;
        state.room.game.version = (state.room.game.version || 0) + 1;
        ChessBoard.setSelection(-1, []);
        ChessBoard.sync(r.state, true);
        Sound.play(r.mate ? "win" : (cap ? "capture" : "move"));
        renderPlay();
      })
      .catch(function (e) { toast(e.message); renderPlay(); });
  }

  function showChessResult(won, byTime) {
    var wrap = document.createElement("div");
    wrap.className = "result";
    wrap.innerHTML =
      '<div class="result-card">' +
        '<div style="width:56px;height:56px;margin:0 auto 10px;border-radius:18px;background:linear-gradient(160deg,#ffd76a,#ffab1f);display:flex;align-items:center;justify-content:center;font-size:26px">♚</div>' +
        "<h2>" + (byTime ? (won ? "كسبت — وقت الخصم خلص" : "خسرت — وقتك خلص")
                          : (won ? "كش مات — كسبت!" : "كش مات — خسرت")) + "</h2>" +
        "<p>" + (won ? "+25 كوين و+10 نقاط" : "+5 كوينز و+3 نقاط") + "</p>" +
        '<button class="btn" type="button">تمام</button>' +
      "</div>";
    wrap.querySelector("button").addEventListener("click", function () { wrap.remove(); exitRoom(); });
    wrap.setAttribute("data-kind", over ? "match" : "round");
    document.body.appendChild(wrap);
    if (won) confetti();
  }

  function drawDice(n, spin) {
    var box = diceHost();
    if (!box) return;
    var skin = equippedSkin("dice");
    box.innerHTML = (skin && window.DorakArt) ? DorakArt.diceSvg(n || 6, skin) : diceSvg(n || 6);
    if (spin) {
      box.classList.remove("is-roll");
      void box.offsetWidth;
      box.classList.add("is-roll");
    }
  }

  function rollDice() {
    if (!state.room || !state.room.game || state.finished) return;
    var st = state.room.game.state;

    if (state.room.room.game === "backgammon") {
      if (st.turn !== mySeat() || (st.dice && st.dice.length)) return;
      Sound.play("roll");
      rpc("dorak_bg_roll", {
        p_token: state.token,
        p_room_id: state.room.room.id,
        p_version: state.room.game.version
      })
        .then(function (r) {
          state.room.game.state = r.state;
          state.room.game.version = (state.room.game.version || 0) + 1;
          renderPlay();
        })
        .catch(function (e) { toast(e.message); });
      return;
    }

    if (st.turn_seat !== mySeat() || st.rolled) return;

    var btn = el("dice-btn");
    Sound.play("roll");
    drawDice(1 + Math.floor(Math.random() * 6), true);

    rpc("dorak_ludo_roll", { p_token: state.token, p_room_id: state.room.room.id, p_version: state.room.game.version })
      .then(function (r) {
        state.room.game.state = r.state;
        state.room.game.version = (state.room.game.version || 0) + 1;
        myMoves = r.moves || [];
        drawDice(r.dice);
        renderPlay();
        if (r.passed) {
          myMoves = [];
          toast("مفيش نقلة، الدور عدّى");
        }
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { });
  }

  function onTokenTap(idx) {
    if (!state.room || !state.room.game) return;
    if (myMoves.indexOf(idx) < 0) return;

    var btn = el("dice-btn");
    btn.disabled = true;

    rpc("dorak_ludo_move", {
      p_token: state.token,
      p_room_id: state.room.room.id,
      p_token_idx: idx,
      p_version: state.room.game.version
    })
      .then(function (r) {
        myMoves = [];
        state.room.game.state = r.state;
        state.room.game.version = (state.room.game.version || 0) + 1;
        LudoBoard.sync(r.state, false);
        Sound.play(r.captures && r.captures.length ? "capture" : "move");
        if (r.captures && r.captures.length) {
          var myS = state.room.me ? state.room.me.seat : 0;
          var tokSteps = r.state.tokens[String(myS)] ? r.state.tokens[String(myS)][idx] : null;
          var pos = (tokSteps != null && tokSteps >= 0) ? LudoBoard.cellOf(myS, tokSteps) : null;
          if (pos) LudoBoard.sparks(el("board"), pos[0], pos[1], "#ffd76a");
        }
        if (r.captures && r.captures.length) {
          var myS = state.room.me ? state.room.me.seat : 0;
          var tokSteps = r.state.tokens[String(myS)] ? r.state.tokens[String(myS)][idx] : null;
          var pos = (tokSteps != null && tokSteps >= 0) ? LudoBoard.cellOf(myS, tokSteps) : null;
          if (pos) LudoBoard.sparks(el("board"), pos[0], pos[1], "#ffd76a");
        }
        renderPlay();
        if (r.win) {
          Sound.play("win");
        }
      })
      .catch(function (e) { toast(e.message); });
  }

  function showResult(winnerSeat, seat) {
    var iWon = (winnerSeat === seat);
    var wrap = document.createElement("div");
    wrap.className = "result";
    wrap.innerHTML =
      '<div class="result-card">' +
        '<div class="brand-mark" style="width:56px;height:56px;margin:0 auto 10px;border-radius:18px;background:linear-gradient(160deg,#ffd76a,#ffab1f);display:flex;align-items:center;justify-content:center;font-size:26px">🏆</div>' +
        "<h2>" + (iWon ? "كسبت!" : "خسرت") + "</h2>" +
        "<p>" + (iWon ? "+25 كوين و+10 نقاط" : "«" + esc(nameOfSeat(winnerSeat)) + "» كسب · +5 كوينز و+3 نقاط") + "</p>" +
        '<button class="btn" type="button">تمام</button>' +
      "</div>";
    wrap.querySelector("button").addEventListener("click", function () {
      wrap.remove();
      exitRoom();
    });
    document.body.appendChild(wrap);
    Sound.play("win");
    confetti();
    confetti();
  }

  function confetti() {
    var colors = ["#ff5a5f", "#3ddc97", "#ffc53d", "#4d8dff", "#ffffff"];
    for (var i = 0; i < 34; i++) {
      var d = document.createElement("div");
      d.className = "confetti";
      d.style.left = (Math.random() * 100) + "vw";
      d.style.background = colors[i % colors.length];
      d.style.animationDuration = (1.4 + Math.random() * 1.2) + "s";
      d.style.animationDelay = (Math.random() * 0.5) + "s";
      d.style.transform = "rotate(" + (Math.random() * 360) + "deg)";
      document.body.appendChild(d);
      (function (node) {
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 3200);
      })(d);
    }
  }

  function confetti() {
    var colors = ["#ff5a5f", "#3ddc97", "#ffc53d", "#4d8dff", "#ffffff"];
    for (var i = 0; i < 34; i++) {
      var d = document.createElement("div");
      d.className = "confetti";
      d.style.left = (Math.random() * 100) + "vw";
      d.style.background = colors[i % colors.length];
      d.style.animationDuration = (1.4 + Math.random() * 1.2) + "s";
      d.style.animationDelay = (Math.random() * 0.5) + "s";
      document.body.appendChild(d);
      (function (node) {
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 3200);
      })(d);
    }
  }

  /* ------------------------------------------------------------- المؤقت */

  var RING_C = 2 * Math.PI * 19;

  function startTimer() {
    if (timerInt) return;
    var fg = el("ring-fg");
    fg.style.strokeDasharray = RING_C;
    timerInt = setInterval(tickTimer, 400);
    tickTimer();
  }

  function stopTimer() {
    if (timerInt) { clearInterval(timerInt); timerInt = null; }
  }

  // المهلة بتيجي من الغرفة نفسها (turn_seconds) — لو مش موجودة، fallback مشترك واحد
  var TURN_FALLBACK = { domino: 45, chess: 90, ludo: 45, backgammon: 45, billiards: 45 };
  function turnSecs(st, game) {
    var v = (st && st.turn_seconds != null) ? Number(st.turn_seconds) : null;
    if (v == null || !isFinite(v) || v <= 0) {
      var r = state.room && state.room.room;
      if (r && r.turn_seconds != null) v = Number(r.turn_seconds);
    }
    if (v == null || !isFinite(v) || v <= 0) {
      var g = game || (state.room && state.room.room && state.room.room.game);
      v = TURN_FALLBACK[g] || 45;
    }
    return v;
  }
  var bgTimeoutSent = {};

  // ساعة الطاولة: لو الدور عدّى، السيرفر هو اللي بيحكم — إحنا بننده بس
  function tickBgTimer() {
    var st = state.room && state.room.game && state.room.game.state;
    if (!st || st.winner != null) {
      el("ring-fg").style.strokeDashoffset = 0;
      el("timer-num").textContent = "—";
      el("timer-ring").classList.remove("is-low");
      return;
    }
    var started = Date.parse(st.turn_started || "");
    if (!started) started = Date.now();
    var lim = turnSecs(st, "backgammon");
    var left = lim - (Date.now() - started) / 1000;
    if (left < 0) left = 0;
    el("ring-fg").style.strokeDashoffset = RING_C * (1 - left / lim);
    el("timer-num").textContent = ar(Math.ceil(left));
    el("timer-ring").classList.toggle("is-low", left <= 10);

    if (left <= 0) {
      var key = "g" + String(st.turn_started);
      if (!bgTimeoutSent[key]) {
        bgTimeoutSent[key] = true;
        rpc("dorak_bg_timeout", { p_token: state.token, p_room_id: state.room.room.id, p_seconds: lim })
          .then(function (r) {
            if (r && r.snapshot) { setRoom(r.snapshot); renderRoom(); }
            else if (r && r.state && state.room && state.room.game) {
              state.room.game.state = r.state;
              state.room.game.version = (state.room.game.version || 0) + 1;
              renderPlay();
            }
          })
          .catch(function () {
            // منفضلش نضرب كل ٤٠٠ مللي لو السيرفر رفض
            setTimeout(function () { delete bgTimeoutSent[key]; }, 5000);
          });
      }
    }
  }

  function tickDominoTimer() {
    var st = state.room.game.state;
    if (!st || st.winner_seat != null) {
      el("ring-fg").style.strokeDashoffset = 0;
      el("timer-num").textContent = "—";
      el("timer-ring").classList.remove("is-low");
      return;
    }
    var started = Date.parse(st.turn_started || "");
    if (!started) started = Date.now();
    var lim = turnSecs(st, "domino");
    var left = lim - (Date.now() - started) / 1000;
    if (left < 0) left = 0;
    el("ring-fg").style.strokeDashoffset = RING_C * (1 - left / lim);
    el("timer-num").textContent = ar(Math.ceil(left));
    el("timer-ring").classList.toggle("is-low", left <= 10);

    if (left <= 0) {
      var key = "d" + String(st.turn_started);
      if (!timeoutSent[key]) {
        timeoutSent[key] = true;
        rpc("dorak_domino_timeout", { p_token: state.token, p_room_id: state.room.room.id, p_seconds: lim })
          .then(function (r) {
            if (r.passed && state.room && state.room.game) {
              state.room.game.state = r.state;
              state.room.game.version = (state.room.game.version || 0) + 1;
              renderPlay();
            }
          })
          .catch(function () {});
      }
    }
  }


  function tickChessTimer() {
    var st = state.room.game.state;
    if (!st || st.status !== "playing") {
      el("ring-fg").style.strokeDashoffset = 0;
      el("timer-num").textContent = "—";
      el("timer-ring").classList.remove("is-low");
      return;
    }
    var started = Date.parse(st.turn_started || "");
    if (!started) started = Date.now();
    var lim = turnSecs(st, "chess");
    var left = lim - (Date.now() - started) / 1000;
    if (left < 0) left = 0;
    el("ring-fg").style.strokeDashoffset = RING_C * (1 - left / lim);
    el("timer-num").textContent = ar(Math.ceil(left));
    el("timer-ring").classList.toggle("is-low", left <= 15);

    if (left <= 0) {
      var key = String(st.turn_started);
      if (!timeoutSent[key]) {
        timeoutSent[key] = true;
        rpc("dorak_chess_timeout", { p_token: state.token, p_room_id: state.room.room.id, p_seconds: lim })
          .then(function (r) {
            if (r.passed && state.room && state.room.game) {
              state.room.game.state = r.state;
              state.room.game.version = (state.room.game.version || 0) + 1;
              ChessBoard.setSelection(-1, []);
              renderPlay();
            }
          })
          .catch(function () {});
      }
    }
  }

  function tickTimer() {
    if (state.screen !== "room" || !state.room || !state.room.game) { stopTimer(); return; }
    if (state.room.room.game === "chess") { tickChessTimer(); return; }
    if (state.room.room.game === "domino") { tickDominoTimer(); return; }
    if (state.room.room.game === "backgammon") { tickBgTimer(); return; }
    var st = state.room.game.state;
    if (!st || st.winner_seat != null) {
      el("ring-fg").style.strokeDashoffset = 0;
      el("timer-num").textContent = "—";
      return;
    }

    var started = Date.parse(st.turn_started);
    if (!isFinite(started)) {
      // السيرفر مبعتش وقت بداية الدور — منعرضش NaN وبنستنى الـsnapshot الجاي
      el("ring-fg").style.strokeDashoffset = 0;
      el("timer-num").textContent = "—";
      return;
    }
    var lim = turnSecs(st, "ludo");
    var left = lim - (Date.now() - started) / 1000;
    if (left < 0) left = 0;

    var frac = left / lim;
    el("ring-fg").style.strokeDashoffset = RING_C * (1 - frac);
    el("timer-num").textContent = ar(Math.ceil(left));
    el("timer-ring").classList.toggle("is-low", left <= 10);

    if (left <= 0) {
      var key = String(st.turn_started);
      if (!timeoutSent[key]) {
        timeoutSent[key] = true;
        rpc("dorak_ludo_timeout", { p_token: state.token, p_room_id: state.room.room.id, p_seconds: lim })
          .then(function (r) {
            if (r.passed && state.room && state.room.game) {
              state.room.game.state = r.state;
              myMoves = [];
              renderPlay();
            }
          })
          .catch(function () {});
      }
    }
  }

  function renderChat() {
    var snap = state.room;
    if (!snap) return;
    var box = el("chat");
    var nearBottom = (box.scrollHeight - box.scrollTop - box.clientHeight) < 80;

    var msgs = snap.messages || [];
    box.innerHTML = msgs.map(function (m) {
      if (m.kind === "system") return '<div class="msg sys">' + esc(m.body) + "</div>";
      var mine = state.account && m.account_id === state.account.id;
      return '<div class="msg' + (mine ? " mine" : "") + '">' +
             (mine ? "" : '<span class="nm">' + esc(m.name) + "</span>") +
             esc(m.body) + "</div>";
    }).join("");

    if (nearBottom) box.scrollTop = box.scrollHeight;
  }

  function startGame() {
    if (!state.room || !state.room.room) return;
    var btn = el("room-start");
    btn.disabled = true;
    btn.textContent = "بنجهز البورد...";
    rpc(state.room.room.game === "billiards" ? "dorak_billiards_start" : "dorak_room_start",
        { p_token: state.token, p_room_id: state.room.room.id })
      .then(function (r) {
        if (r && r.snapshot) {
          setRoom(r.snapshot);
          renderRoom();
        }
        Sound.play("join");
      })
      .catch(function (e) {
        btn.textContent = "ابدأ اللعبة";
        renderRoom();
        if (needCoinsFrom(e)) { showNeedCoins(e.data); return; }
        toast(e.message);
      });
  }

  function toggleReady() {
    if (!state.room) return;
    var me = state.room.me || {};
    rpc("dorak_room_ready", {
      p_token: state.token,
      p_room_id: state.room.room.id,
      p_ready: !me.is_ready
    })
      .then(function (res) {
        if (res.snapshot) {
          setRoom(res.snapshot);
          renderRoom();
        }
      })
      .catch(function (e) { toast(e.message); });
  }

  function kickPlayer(id) {
    if (!state.room || !id) return;
    rpc("dorak_room_kick", { p_token: state.token, p_room_id: state.room.room.id, p_target: id })
      .then(function (res) {
        if (res.snapshot) {
          state.room = res.snapshot;
          state.roomVersion = res.snapshot.room.version;
          renderRoom();
        }
        toast("اتطرد");
      })
      .catch(function (e) { toast(e.message); });
  }

  function sendChat(ev) {
    ev.preventDefault();
    if (!state.room) return;
    var input = el("chat-input");
    var v = input.value.trim();
    var btn = el("chat-btn");
    if (!v) return;

    setErr("gchat-err", "");
    busy(btn, true, "...");
    rpc("dorak_room_send", { p_token: state.token, p_room_id: state.room.room.id, p_body: v })
      .then(function () {
        input.value = "";
        return roomTick();
      })
      .catch(function (e) { setErr("gchat-err", e.message); })
      .then(function () { busy(btn, false); });
  }

  function copyCode() {
    var code = state.room && state.room.room ? state.room.room.code : "";
    if (!code) return;
    var done = function () { toast("الكود اتنسخ"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done, function () { toast("الكود: " + code); });
    } else {
      toast("الكود: " + code);
    }
  }

  /* -------------------------------------------------- الشاشة صاحية والرجوع */

  function keepAwake(on) {
    if (!("wakeLock" in navigator)) return;
    if (on) {
      if (wakeLock) return;
      try {
        navigator.wakeLock.request("screen").then(function (l) { wakeLock = l; }, function () {});
      } catch (e) {}
    } else if (wakeLock) {
      try { wakeLock.release(); } catch (e) {}
      wakeLock = null;
    }
  }

  // مقاس اليد بيتحسب من عرض الحاوية — لازم نعيد الحساب لو المقاس اتغير
  var resizeT = null;
  window.addEventListener("resize", function () {
    if (resizeT) clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      if (state.screen === "room" && state.room && state.room.game) renderPlay();
    }, 180);
  });

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && state.screen === "room") keepAwake(true);
  });

  window.addEventListener("popstate", function () {
    if (state.screen === "room") exitRoom();
  });

  // للـ APK: الزرار بيرجع true لو التطبيق اتعامل مع الرجوع، وfalse معناها اقفل التطبيق
  window.DorakBack = function () {
    if (state.screen === "room") { requestExitRoom(); return true; }
    if (state.screen === "home") { goLobby(); return true; }
    if (state.screen === "lobby") return false;
    if (state.screen === "auth") return false;
    return false;
  };

  document.addEventListener("dorak:back", function () { window.DorakBack(); });

  // منع الزوم بالصباعين على مستوى الصفحة
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener("dblclick", function (e) {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    e.preventDefault();
  }, { passive: false });

  /* ---------------------------------------------------------- التشغيل */

  function googleLogin() {
    // على اللايف بنستخدم العنوان المسجّل في Supabase حرفيًا (بشرطة أخيرة)
    // عشان أي فتح لـ/dorak من غير سلاش أو من APK ما يخرّجناش على عنوان تاني
    var redirect = /(^|\.)hamsaapp\.duckdns\.org$/.test(location.host)
      ? "https://hamsaapp.duckdns.org/dorak/"
      : location.origin + location.pathname;
    var url = String(CFG.SUPABASE_URL).replace(/\/+$/, "") +
              "/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(redirect);
    location.href = url;
  }

  function handleOauthHash() {
    var h = location.hash || "";
    if (h.indexOf("access_token=") < 0) return false;

    var p = {};
    h.replace(/^#/, "").split("&").forEach(function (kv) {
      var i = kv.indexOf("=");
      if (i > 0) p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
    });

    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}

    if (!p.access_token) return false;

    showScreen("auth");
    switchTab("login");
    setErr("login-err", "بندخل بحساب جوجل...");

    state.googleToken = p.access_token;

    rpc("dorak_google_login", {}, p.access_token)
      .then(function (res) {
        if (res && res.needs_profile) {
          // حساب جوجل مش متسجّل — منعملوش حساب لوحدنا، بنسأله يكمّل بياناته
          setErr("login-err", "");
          showGoogleProfile(res.profile || res.google || {});
          return;
        }
        state.token = res.token;
        store.set(res.token);
        applyMe(res);
        renderHome();
        setErr("login-err", "");
        goLobby();
      })
      .catch(function (e) {
        setErr("login-err", e.message);
      });

    return true;
  }

  // شاشة إكمال بيانات حساب جوجل الجديد — الحساب بيتعمل بعد ما يكمّل، مش قبله
  function showGoogleProfile(gp) {
    if (document.querySelector("#gp-form")) return;
    var wrap = document.createElement("div");
    wrap.className = "result";
    wrap.innerHTML =
      '<div class="result-card" style="text-align:right">' +
        '<div class="result-ico" style="margin-bottom:10px">' +
          '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-4 0-7 2-7 4.5V21h14v-2.5C19 16 16 14 12 14z" fill="currentColor"/></svg>' +
        "</div>" +
        '<h2 style="text-align:center;margin-bottom:4px">كمّل بياناتك</h2>' +
        '<p style="text-align:center">حساب جوجل ده جديد في دورك — اختار اسمك ويوزرنيمك</p>' +
        '<form id="gp-form" novalidate style="display:flex;flex-direction:column;gap:9px">' +
          '<input id="gp-name" class="gp-in" type="text" autocomplete="name" placeholder="اسمك" value="' + esc(gp.name || "") + '">' +
          '<input id="gp-user" class="gp-in" type="text" autocomplete="username" placeholder="اسم المستخدم (إنجليزي وأرقام)" value="' + esc(gp.suggested_username || "") + '">' +
          '<input id="gp-pass" class="gp-in" type="password" autocomplete="new-password" placeholder="كلمة السر (٨ حروف على الأقل)">' +
          '<div class="err" id="gp-err"></div>' +
          '<button class="btn" id="gp-go" type="submit">إنشاء الحساب والدخول</button>' +
        "</form>" +
      "</div>";
    document.body.appendChild(wrap);

    wrap.querySelector("#gp-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var name = wrap.querySelector("#gp-name").value.trim();
      var user = wrap.querySelector("#gp-user").value.trim().toLowerCase();
      var pass = wrap.querySelector("#gp-pass").value;
      var btn = wrap.querySelector("#gp-go");
      setErr("gp-err", "");
      if (!/^[a-z0-9_]{3,16}$/.test(user)) { setErr("gp-err", "اسم المستخدم لازم ٣ لـ ١٦ حرف إنجليزي صغير أو أرقام أو _"); return; }
      if (pass.length < 8) { setErr("gp-err", "كلمة السر لازم ٨ حروف على الأقل"); return; }
      busy(btn, true, "بنعمل الحساب...");
      rpc("dorak_google_signup", { p_name: name, p_username: user, p_password: pass }, state.googleToken)
        .then(function (res) {
          busy(btn, false);
          wrap.remove();
          state.token = res.token;
          store.set(res.token);
          applyMe(res);
          renderHome();
          goLobby();
        })
        .catch(function (e) {
          busy(btn, false);
          var d = (e && e.data) || {};
          var msg = d.message || e.message;
          if (!msg || msg === "username_taken") msg = "اسم المستخدم ده محجوز — جرّب اسم تاني";
          if (msg === "name_reserved") msg = "الاسم ده محجوز — جرّب اسم تاني";
          setErr("gp-err", msg);
        });
    });
  }

  function boot() {
    if (!CFG.SUPABASE_URL || !CFG.ANON_KEY || String(CFG.ANON_KEY).indexOf("PUT_") === 0) {
      el("fatal-msg").textContent = "إعدادات التطبيق ناقصة: مفتاح الاتصال مش متظبط.";
      showScreen("fatal");
      return;
    }

    if (handleOauthHash()) return;

    var t = store.get();
    if (!t) { showScreen("auth"); switchTab("login"); return; }

    var p = rpc("dorak_me", { p_token: t })
      .then(function (res) {
        state.token = t;
        applyMe(res);
        renderHome();
        var myId = state.account && state.account.id;
        if (myId) fetchPhotos([myId]).then(function () { renderHome(); });
        loadBag();
        goLobby();
      })
      .catch(function () {
        store.clear();
        state.token = null;
        showScreen("auth");
        switchTab("login");
      });
    return p;
  }

  /* ------------------------------------------------------------ الأحداث */

  el("google-btn").addEventListener("click", googleLogin);
  el("tab-login").addEventListener("click", function () { switchTab("login"); });
  el("tab-signup").addEventListener("click", function () { switchTab("signup"); });
  el("form-login").addEventListener("submit", onLogin);
  el("form-signup").addEventListener("submit", onSignup);
  el("form-profile").addEventListener("submit", onSaveProfile);

  /* ---------------------------------------------------- تغيير كلمة السر */

  function openPw() {
    el("pw-err").hidden = true;
    el("pw-ok").hidden = true;
    el("pw-new").value = "";
    el("pw-conf").value = "";
    el("pw-sheet").hidden = false;
    document.body.classList.add("is-sheet");
    setTimeout(function () { try { el("pw-new").focus(); } catch (e) {} }, 60);
  }

  function closePw() {
    el("pw-sheet").hidden = true;
    document.body.classList.remove("is-sheet");
  }

  function onPwSubmit(ev) {
    ev.preventDefault();
    var a = el("pw-new").value;
    var b = el("pw-conf").value;
    var btn = el("pw-btn");

    setErr("pw-err", "");
    el("pw-ok").hidden = true;

    if (a.length < 8) { setErr("pw-err", "كلمة السر لازم ٨ حروف على الأقل"); return; }
    if (a !== b) { setErr("pw-err", "كلمتين السر مش متطابقتين"); return; }

    busy(btn, true, "بنغيّر...");
    rpc("dorak_set_password", { p_token: state.token, p_password: a })
      .then(function (res) {
        el("pw-new").value = "";
        el("pw-conf").value = "";
        var n = Number(res && res.sessions_closed) || 0;
        el("pw-ok").textContent = n > 0
          ? (n === 1
              ? "اتغيّرت ✓ وقفلنا جهاز تاني كان مفتوح."
              : "اتغيّرت ✓ وقفلنا " + arN(n) + " أجهزة تانية كانت مفتوحة.")
          : "اتغيّرت ✓ — مفيش أجهزة تانية كانت مفتوحة.";
        el("pw-ok").hidden = false;
        toast("كلمة السر اتغيّرت");
      })
      .catch(function (e) { setErr("pw-err", e.message); })
      .then(function () { busy(btn, false); });
  }

  el("logout-btn").addEventListener("click", logout);
  if (el("pf-go-pass")) el("pf-go-pass").addEventListener("click", openPw);
  if (el("pw-back")) el("pw-back").addEventListener("click", closePw);
  if (el("pw-x")) el("pw-x").addEventListener("click", closePw);
  if (el("pw-form")) el("pw-form").addEventListener("submit", onPwSubmit);

  if (el("pf-go-bag")) el("pf-go-bag").addEventListener("click", function () {
    stopPoll();
    showScreen("bag");
    loadBag();
  });
  if (el("pf-sound")) el("pf-sound").addEventListener("click", function () {
    var m = Sound.toggle();
    if (el("pf-sound-state")) el("pf-sound-state").textContent = m ? "مقفول" : "شغال";
    if (el("pf-sound-sw")) el("pf-sound-sw").classList.toggle("is-off", m);
    var mb = el("mute-btn");
    if (mb) mb.classList.toggle("is-off", m);
    toast(m ? "الصوت مقفول" : "الصوت شغال");
  });

  el("hud-user").addEventListener("click", function () {
    stopPoll();
    showScreen("home");
    renderHome();
  });

  el("mute-btn").classList.toggle("is-off", Sound.isMuted());
  el("mute-btn").addEventListener("click", function () {
    var m = Sound.toggle();
    el("mute-btn").classList.toggle("is-off", m);
    toast(m ? "الصوت مقفول" : "الصوت شغال");
  });

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest(".nav-btn") : null;
    if (!b) return;
    var go = b.getAttribute("data-go");
    if (go === "lobby") goLobby();
    else if (go === "home") { stopPoll(); showScreen("home"); renderHome(); }
    else if (go === "bag") { stopPoll(); stopChatPoll(); showScreen("bag"); loadBag(); }
    else if (go === "chat") { stopPoll(); showScreen("chat"); openChat(); }
  });

  el("games").addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest(".game") : null;
    if (!b || b.disabled) return;
    Sound.play("tap");
    openCreatePanel(b.getAttribute("data-game"));
  });

  el("rooms").addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-join]") : null;
    if (!b) return;
    Sound.play("tap");
    joinByCode(b.getAttribute("data-join"));
  });

  el("game-modal-close").addEventListener("click", closeGameModal);
  el("game-modal-back").addEventListener("click", closeGameModal);

  el("wallet-btn").addEventListener("click", openWallet);
  el("wallet-close").addEventListener("click", closeWallet);
  el("wallet-back").addEventListener("click", closeWallet);
  el("conv-minus").addEventListener("click", function () {
    if (convGems > 1) { convGems--; renderWallet(); }
  });
  el("conv-plus").addEventListener("click", function () {
    if (convGems < wallet().gems) { convGems++; renderWallet(); }
  });
  el("conv-quick").addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-q]") : null;
    if (!b) return;
    var q = b.getAttribute("data-q");
    var w = wallet();
    convGems = (q === "all") ? Math.max(1, w.gems) : Math.min(Number(q) || 1, Math.max(1, w.gems));
    renderWallet();
  });
  el("conv-go").addEventListener("click", doConvert);
  el("wallet-charge").addEventListener("click", openShop);
  el("shop-close").addEventListener("click", closeShop);
  el("shop-back").addEventListener("click", closeShop);
  el("shop-body").addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-tab]") : null;
    if (t) { shop.tab = t.getAttribute("data-tab"); renderShop(); return; }
    var p = e.target.closest ? e.target.closest("[data-pack]") : null;
    if (p) pickPack(p.getAttribute("data-pack"));
  });
  el("shot-file").addEventListener("change", function () { onShotPick(this); });
  el("bag-charge").addEventListener("click", openShop);
  el("leave-yes").addEventListener("click", function () { closeLeaveAsk(); exitRoom(true); });
  el("player-close").addEventListener("click", closePlayerCard);
  el("player-back").addEventListener("click", closePlayerCard);
  el("pl-add").addEventListener("click", function () {
    if (!playerId) return;
    var btn = el("pl-add");
    btn.disabled = true;
    rpc("dorak_friend_request", { p_token: state.token, p_username: (el("pl-user").textContent || "").replace("@", "") })
      .then(function (r) { toast(r.status === "ok" ? "بقيتم أصحاب ✓" : "وصل الطلب"); btn.hidden = true; })
      .catch(function (e) { setErr("pl-err", e.message); btn.disabled = false; });
  });
  el("leave-no").addEventListener("click", closeLeaveAsk);
  el("leave-back").addEventListener("click", closeLeaveAsk);
  el("room-invite").addEventListener("click", openFriends);
  el("friends-btn").addEventListener("click", openFriends);
  el("friends-close").addEventListener("click", closeFriends);
  el("friends-back").addEventListener("click", closeFriends);
  el("friend-add").addEventListener("click", addFriend);
  el("friend-user").addEventListener("keydown", function (e) { if (e.key === "Enter") addFriend(); });
  el("friends-body").addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("[data-inv]") : null;
    if (a) { sendInvite(a.getAttribute("data-inv"), a); return; }
    var b = e.target.closest ? e.target.closest("[data-acc]") : null;
    if (b) acceptFriend(b.getAttribute("data-acc"), b);
  });
  el("ib-go").addEventListener("click", joinFromInvite);
  el("ib-x").addEventListener("click", closeInvite);
  el("full-ok").addEventListener("click", closeRoomFull);
  el("full-back").addEventListener("click", closeRoomFull);
  el("shop-send").addEventListener("click", sendTopup);
  el("nc-ok").addEventListener("click", closeNeed);
  el("need-back").addEventListener("click", closeNeed);
  el("nc-charge").addEventListener("click", function () { closeNeed(); openWallet(); });

  el("join-toggle").addEventListener("click", function () {
    var panel = el("join-panel");
    panel.hidden = !panel.hidden;
    setErr("join-err", "");
    if (!panel.hidden) el("join-code").focus();
  });

  el("create-max").addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-max]") : null;
    if (!b || b.disabled) return;
    state.createMax = Number(b.getAttribute("data-max"));
    syncMaxChips();
  });

  el("create-go").addEventListener("click", createRoom);
  el("join-btn").addEventListener("click", function () { joinByCode(); });
  el("join-code").addEventListener("input", function (e) {
    e.target.value = String(e.target.value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  });

  el("resume-btn").addEventListener("click", function () {
    var id = state.lobby && state.lobby.my_room;
    if (!id) return;
    rpc("dorak_room_sync", { p_token: state.token, p_room_id: id, p_version: -1 })
      .then(function (res) { if (res.snapshot) enterRoom(res.snapshot); })
      .catch(function () { toast("الغرفة اتقفلت"); refreshLobby(); });
  });

  el("room-leave").addEventListener("click", requestExitRoom);
  el("dice-btn").addEventListener("click", rollDice);
  el("room-code").addEventListener("click", copyCode);
  el("room-ready").addEventListener("click", toggleReady);
  el("room-start").addEventListener("click", startGame);
  el("domino-draw").addEventListener("click", drawDomino);
  el("form-profile").addEventListener("submit", onSaveProfile);
  el("chat-form").addEventListener("submit", sendChat);

  el("room-players").addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-kick]") : null;
    if (!b) return;
    kickPlayer(b.getAttribute("data-kick"));
  });

  /* ------------------------------------------------- ترتيب الموسم */

  var boardData = null;

  function boardRow(r, cls) {
    var g = r.rank === 1 ? " g1" : (r.rank === 2 ? " g2" : (r.rank === 3 ? " g3" : ""));
    return '<div class="' + cls + (r.me ? " is-me" : "") + '">' +
           '<span class="rk' + g + '">' + ar(r.rank) + "</span>" +
           '<span class="nm">' + esc(r.name || "لاعب") + vBadge(r.verified) + "</span>" +
           '<span class="pt">' + ar(r.points || 0) + "</span>" +
           "</div>";
  }

  function rankRow(r) {
    var g = r.rank === 1 ? " g1" : (r.rank === 2 ? " g2" : (r.rank === 3 ? " g3" : ""));
    var fr = frameAttr(r.frame, r.frame_img);
    var av = r.avatar
      ? '<span class="av' + fr.cls + '"' + fr.style + '><img src="' + esc(r.avatar) + '" alt=""></span>'
      : '<span class="av' + fr.cls + '"' + fr.style + ">" + esc(firstChar(r.name)) + "</span>";
    return '<div class="board-row is-tap' + (r.me ? " is-me" : "") + '"' +
           (r.id ? ' data-acc="' + esc(String(r.id)) + '"' : "") + '>' +
           '<span class="rk' + g + '">' + ar(r.rank) + "</span>" +
           av +
           '<span class="nm">' + esc(r.name || "لاعب") + vBadge(r.verified) +
             (r.wins != null ? "<small>" + ar(r.wins) + " فوز</small>" : "") + "</span>" +
           '<span class="pt">' + ar(r.points || 0) + "</span>" +
           "</div>";
  }

  function fillRankMe(myRank, total) {
    var a = state.account || {};
    var l = state.lobby || {};
    var me = el("rm-av");
    if (!me) return;
    me.innerHTML = a.avatar ? '<img src="' + esc(a.avatar) + '" alt="">' : esc(firstChar(a.display_name || a.username));
    el("rm-name").textContent = a.display_name || a.username || "لاعب";
    el("rm-sub").textContent = "إنت — " + ar(l.my_points || 0) + " نقطة في الموسم";
    el("rm-rank").textContent = myRank ? ("#" + ar(myRank)) : "—";
    el("rs-rank").textContent = myRank ? ar(myRank) : "—";
    el("rs-points").textContent = ar(l.my_points || 0);
    el("rs-total").textContent = ar(total || 0);
  }

  function loadRank() {
    var list = el("rank-list");
    if (!list) return;
    if (!bagState.loaded) loadBag();
    list.innerHTML = '<p class="board-empty">بنجهز الترتيب...</p>';
    fillRankMe(0, 0);
    rpc("dorak_rank_board", { p_token: state.token, p_limit: 100 })
      .then(function (r) {
        var rows = r.rows || [];
        fillRankMe(r.my_rank || 0, r.total || rows.length);
        if (!rows.length) {
          list.innerHTML = '<p class="board-empty">لسه محدش جمع نقاط في الموسم ده — العب أول مباراة وكن الأول</p>';
          return;
        }
        var html = rows.map(rankRow).join("");
        if (r.my_rank > 100) {
          html += '<p class="board-more">مركزك ' + ar(r.my_rank) + ' — بتشوف أول 100 بس</p>';
        } else if (r.total > rows.length) {
          html += '<p class="board-more">وفي ' + ar(r.total - rows.length) + ' لاعب كمان بعد المية</p>';
        }
        list.innerHTML = html;
      })
      .catch(function (e) {
        list.innerHTML = '<p class="board-empty">' + esc((e && e.message) || "مش عارفين نجيب الترتيب") + "</p>";
      });
  }

  function renderBoard() {
    var b = boardData;
    if (!b) return;
    var mini = el("sb-open");
    if (!mini) return;
    var top = b.top || [];
    mini.hidden = false;
    if (!top.length) {
      // مفيش نقاط لسه: الكارت يفضل ظاهر برسالة تشجّع، مش فراغ
      mini.classList.add("is-empty");
      el("sbb-top").innerHTML = "";
      el("sbb-me").textContent = "لسه محدش جمع نقاط في الموسم ده — العب أول مباراة وكن الأول";
    } else {
      mini.classList.remove("is-empty");
      el("sbb-top").innerHTML = top.slice(0, 3).map(function (r) { return boardRow(r, "sbb-row"); }).join("");
      var me = null;
      for (var i = 0; i < top.length; i++) if (top[i].me) me = top[i];
      el("sbb-me").innerHTML = me
        ? ("إنت في المركز <b>" + ar(me.rank) + "</b> بـ<b>" + ar(me.points) + "</b> نقطة")
        : ("إنت في المركز <b>" + ar(b.my_rank || 0) + "</b> بـ<b>" + ar(b.my_points || 0) + "</b> نقطة");
    }
    var list = el("board-list");
    if (list) {
      list.innerHTML = top.map(function (r) { return boardRow(r, "board-row"); }).join("") ||
        '<p class="board-empty">لسه محدش جمع نقاط في الموسم ده</p>';
    }
    if (el("board-title")) {
      el("board-title").textContent = "ترتيب " + ((b.season && b.season.name) || "الموسم");
    }
  }

  function loadBoard() {
    if (!state.token) return;
    rpc("dorak_season_board", { p_token: state.token })
      .then(function (res) {
        boardData = res;
        if (res.season && el("season-name")) el("season-name").textContent = res.season.name || "الموسم";
        if (res.season && res.season.days_left != null && el("season-left")) {
          el("season-left").textContent = "فاضل " + ar(res.season.days_left) + " يوم";
        }
        renderBoard();
      })
      .catch(function () {
        if (el("sb-open")) el("sb-open").hidden = true;
      });
  }

  /* ------------------------------------------------ المطابقة العشوائية */

  var matchTimer = null;

  function stopMatchPoll() {
    if (matchTimer) { clearTimeout(matchTimer); matchTimer = null; }
  }

  function hideMatch() {
    stopMatchPoll();
    var ov = el("match-overlay");
    if (ov) ov.hidden = true;
  }

  function showMatch(game) {
    var ov = el("match-overlay");
    if (!ov) return;
    el("match-title").textContent = "بندور على خصم…";
    el("match-sub").textContent = gameName(game) + " · " + (state.createMax === 4 ? "٤ لاعبين" : "لاعبين اتنين");
    ov.hidden = false;
  }

  function autoStartIfReady() {
    var snap = state.room;
    if (!snap || !snap.room) return;
    var r = snap.room;
    var players = snap.players || [];
    var isHost = !!(r.is_host || (snap.me && snap.me.is_host));
    if (!isHost || r.status !== "waiting" || players.length < 2) return;
    for (var i = 0; i < players.length; i++) if (!players[i].is_ready) return;
    rpc(state.room && state.room.room && state.room.room.game === "billiards" ? "dorak_billiards_start" : "dorak_room_start",
        { p_token: state.token, p_room_id: r.id })
      .then(function (res) {
        if (res && res.snapshot) {
          setRoom(res.snapshot);
          renderRoom();
          Sound.play("join");
        }
      })
      .catch(function (e) { if (needCoinsFrom(e)) showNeedCoins(e.data); });
  }

  // ندخل الغرفة اللي السيرفر حطّنا فيها (نفس المسار للطرفين)
  function enterMatchedRoom(roomId) {
    hideMatch();
    return rpc("dorak_room_sync", { p_token: state.token, p_room_id: roomId, p_version: -1 })
      .then(function (r) {
        if (r && r.snapshot) {
          enterRoom(r.snapshot);
          setTimeout(autoStartIfReady, 800);
          return true;
        }
        return false;
      })
      .catch(function () { return false; });
  }

  // الطرف اللي كان مستني في الطابور: السيرفر بيدخّله الغرفة من غير ما find_match
  // ترجّعله matched (بترجع للي كمّل المطابقة بس)، فبنسأل اللوبي كل دورة.
  function checkMyRoom() {
    return rpc("dorak_lobby", { p_token: state.token })
      .then(function (res) {
        state.lobby = res;
        var mr = res && res.my_room;
        if (mr && mr.id) return enterMatchedRoom(mr.id);
        return false;
      })
      .catch(function () { return false; });
  }

  function pollMatch(game, max) {
    stopMatchPoll();
    var tick = function () {
      rpc("dorak_find_match", { p_token: state.token, p_game: game, p_max_players: max })
        .then(function (res) {
          if (res && res.matched && res.room_id) return enterMatchedRoom(res.room_id);
          return checkMyRoom();
        })
        .then(function (entered) {
          if (!entered) matchTimer = setTimeout(tick, 1600);
        })
        .catch(function (e) {
          hideMatch();
          toast((e && e.message) || "مش عارفين ندور دلوقتي");
        });
    };
    tick();
  }

  function startMatch() {
    if (!state.token) return;
    Sound.play("tap");
    closeGameModal();
    var game = state.createGame || "ludo";
    var max = state.createMax || 2;
    showMatch(game);
    pollMatch(game, max);
  }

  /* ---------------------------------------------------------- الشات */

  var chatState = { lastId: 0, timer: null, started: false };

  function chatMsgHtml(m) {
    var mine = !!m.mine;
    var av = avHtml(m.account_id, m.avatar, m.name);
    var t = "";
    try {
      var d = new Date(m.at);
      t = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    } catch (e) {}
    return '<div class="chat-msg' + (mine ? " is-mine" : "") + '" data-msg="' + esc(m.id) + '" data-acc="' + esc(m.account_id) + '">' +
             '<span class="chat-av' + frameAttr(null, m.frame_img).cls + '"' + frameAttr(null, m.frame_img).style + ">" + av + "</span>" +
             '<div class="chat-bub">' +
               '<span class="chat-who" dir="ltr">@' + esc(m.user || "") + vBadge(m.verified) + "</span>" +
               '<span class="chat-txt">' + esc(m.body) + "</span>" +
               '<span class="chat-time">' + esc(t) + "</span>" +
             "</div>" +
             (mine ? "" : '<button class="chat-report" type="button" data-report="' + esc(m.id) + '" aria-label="إبلاغ">!</button>') +
           "</div>";
  }

  function chatAppend(list) {
    var box = el("gchat-list");
    if (!box) return;
    var empty = el("gchat-empty");
    if (list && list.length && empty) empty.hidden = true;
    var nearBottom = (box.scrollHeight - box.scrollTop - box.clientHeight) < 90;
    for (var i = 0; i < list.length; i++) {
      box.insertAdjacentHTML("beforeend", chatMsgHtml(list[i]));
      var id = Number(list[i].id) || 0;
      if (id > chatState.lastId) chatState.lastId = id;
    }
    if (nearBottom) box.scrollTop = box.scrollHeight;
  }

  function loadChat() {
    if (!state.token) return Promise.resolve();
    return rpc("dorak_chat_list", { p_token: state.token, p_after_id: chatState.lastId, p_limit: 40 })
      .then(function (res) {
        var list = (res && res.messages) || [];
        if (!chatState.started) {
          chatState.started = true;
          var box = el("gchat-list");
          if (box) box.innerHTML = "";
          if (!list.length && el("gchat-empty")) el("gchat-empty").hidden = false;
          if (list.length && el("gchat-empty")) el("gchat-empty").hidden = true;
          var box2 = el("gchat-list");
          if (box2 && !list.length) box2.appendChild(el("gchat-empty"));
        }
        if (list.length) chatAppend(list);
        setErr("gchat-err", "");
      })
      .catch(function (e) {
        setErr("gchat-err", (e && e.message) || "مش عارفين نحمّل الشات");
        if (el("gchat-empty")) el("gchat-empty").hidden = true;
      });
  }

  function stopChatPoll() {
    if (chatState.timer) { clearTimeout(chatState.timer); chatState.timer = null; }
  }

  function startChatPoll() {
    stopChatPoll();
    var tick = function () {
      if (state.screen !== "chat") { chatState.timer = null; return; }
      loadChat().then(function () {
        if (state.screen === "chat") chatState.timer = setTimeout(tick, 1500);
      });
    };
    chatState.timer = setTimeout(tick, 1500);
  }

  function openChat() {
    if (!chatState.started) loadChat();
    else loadChat();
    startChatPoll();
  }

  function sendChatMsg(ev) {
    if (ev) ev.preventDefault();
    var input = el("gchat-body");
    var body = String(input.value || "").trim();
    if (!body) return;
    var btn = el("gchat-send");
    if (btn.disabled) return;
    btn.disabled = true;
    setErr("gchat-err", "");
    rpc("dorak_chat_send", { p_token: state.token, p_body: body, p_key: "global" })
      .then(function (res) {
        input.value = "";
        if (res && res.masked) toast("في كلام اتشال من رسالتك");
        return loadChat();
      })
      .catch(function (e) { setErr("gchat-err", (e && e.message) || "الرسالة مبعتتش"); })
      .then(function () { btn.disabled = false; });
  }

  function chatListClick(e) {
    var av = e.target.closest ? e.target.closest(".chat-av") : null;
    if (av) {
      var row = av.closest(".chat-msg");
      var aid = row && row.getAttribute("data-acc");
      if (aid) { openPlayerCard(aid); return; }
    }
    var rep = e.target.closest ? e.target.closest("[data-report]") : null;
    if (rep) {
      var mid = rep.getAttribute("data-report");
      rep.disabled = true;
      rpc("dorak_chat_report", { p_token: state.token, p_msg_id: Number(mid), p_reason: "user" })
        .then(function () { toast("تم الإبلاغ — شكرًا"); })
        .catch(function (err) { toast((err && err.message) || "مش عارفين نبلّغ"); rep.disabled = false; });
      return;
    }
    var msg = e.target.closest ? e.target.closest(".chat-msg") : null;
    if (msg) {
      var acc = msg.getAttribute("data-acc");
      if (!acc || msg.classList.contains("is-mine")) return;
      chatMsgTap(acc, msg);
    }
  }

  var chatTapTimer = null;
  function chatMsgTap(acc, node) {
    // ضغطة مطوّلة = بلوك
    if (chatTapTimer) clearTimeout(chatTapTimer);
    var start = Date.now();
    var up = function () {
      var held = Date.now() - start;
      document.removeEventListener("pointerup", up);
      if (held >= 550) {
        if (window.confirm("تعمل بلوك للحساب ده؟ رسايله هتختفي منك.")) {
          rpc("dorak_chat_block", { p_token: state.token, p_account_id: acc })
            .then(function () {
              toast("اتعمل بلوك");
              chatState.lastId = 0; chatState.started = false;
              loadChat();
            })
            .catch(function (e) { toast((e && e.message) || "مش عارفين نعمل بلوك"); });
        }
      }
    };
    document.addEventListener("pointerup", up);
  }

  /* ------------------------------------------------- كارت اللاعب */

  var playerId = null;

  function openPlayerCard(accountId) {
    if (!accountId) return;
    if (!bagState.loaded) loadBag();
    playerId = accountId;
    el("player-sheet").hidden = false;
    document.body.classList.add("is-sheet");
    setErr("pl-err", "");
    el("pl-add").hidden = true;
    rpc("dorak_player_card", { p_token: state.token, p_account_id: accountId })
      .then(function (c) {
        var fp = frameVars(c.frame);
        el("pl-av").className = "pl-av" + (fp && fp.c1 ? " av-frame" : "");
        el("pl-av").removeAttribute("style");
        if (fp && fp.c1) {
          el("pl-av").style.setProperty("--fr1", fp.c2 || fp.c1);
          el("pl-av").style.setProperty("--fr2", "rgba(0,0,0,0)");
        }
        el("pl-av").className = "pl-av" + (c.frame_img ? " av-frame av-frame-img" : "");
        if (c.frame_img) el("pl-av").style.setProperty("--fr-img", 'url("' + c.frame_img + '")');
        else el("pl-av").style.removeProperty("--fr-img");
        el("pl-av").innerHTML = c.avatar
          ? '<img src="' + esc(c.avatar) + '" alt="">'
          : esc(firstChar(c.name));
        el("pl-name").innerHTML = esc(c.name || "لاعب") + vBadge(c.verified);
        el("pl-user").textContent = "@" + (c.username || "");
        el("pl-state").textContent = c.online ? "متصل دلوقتي" : "مش متصل";
        el("pl-games").textContent = ar(c.games || 0);
        el("pl-wins").textContent = ar(c.wins || 0);
        el("pl-losses").textContent = ar(c.losses || 0);
        el("pl-rank").textContent = c.rank ? ("#" + ar(c.rank)) : "—";
        el("pl-season").textContent = ar(c.season_points || 0);
        el("pl-points").textContent = ar(c.points || 0);
        el("pl-add").hidden = !!(c.is_me || c.is_friend);
      })
      .catch(function (e) { setErr("pl-err", e.message); });
  }

  function closePlayerCard() {
    el("player-sheet").hidden = true;
    document.body.classList.remove("is-sheet");
    playerId = null;
  }

  /* ------------------------------------------------------ الحقيبة */

  var bagState = { items: [], equipped: {}, coins: 0, loaded: false };

  function equippedSkin(kind) {
    var code = bagState.equipped && bagState.equipped[kind];
    if (!code) return null;
    for (var i = 0; i < bagState.items.length; i++) {
      if (bagState.items[i].code === code) return bagState.items[i].payload || null;
    }
    return null;
  }

  function frameAttr(code, imgUrl) {
    // الإطار ممكن يوصل رابط صورة جاهز (frame_img) من السيرفر
    if (imgUrl) {
      return { cls: " av-frame av-frame-img", style: ' style="--fr-img:url(&quot;' + esc(imgUrl) + '&quot;)"' };
    }
    var p = frameVars(code);
    if (!p || !p.c1) return { cls: "", style: "" };
    return {
      cls: " av-frame",
      style: ' style="--fr1:' + esc(p.c2 || p.c1) + ";--fr2:rgba(0,0,0,0)" + '"'
    };
  }

  function frameVars(code) {
    var list = bagState.items || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].code === code && list[i].payload) return list[i].payload;
    }
    return null;
  }

  // الإطار ممكن يكون صورة متحركة (payload.img) أو لونين (payload.c1/c2)
  function applyFrame() {
    var p = frameVars(bagState.equipped && bagState.equipped.frame);
    var nodes = document.querySelectorAll("#hud-av, #avatar, #bag-av");
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (p && p.img) {
        // صورة: بتترسم فوق الأفاتار عن طريق ::after — الأنيميشن بيتحرك لوحده
        n.classList.add("av-frame", "av-frame-img");
        n.style.setProperty("--fr-img", 'url("' + p.img + '")');
        n.style.removeProperty("--fr1");
        n.style.removeProperty("--fr2");
      } else if (p && p.c1) {
        n.classList.add("av-frame");
        n.classList.remove("av-frame-img");
        n.style.removeProperty("--fr-img");
        n.style.setProperty("--fr1", p.c2 || p.c1);
        n.style.setProperty("--fr2", "rgba(0,0,0,0)");
      } else {
        n.classList.remove("av-frame", "av-frame-img");
        n.style.removeProperty("--fr1");
        n.style.removeProperty("--fr2");
        n.style.removeProperty("--fr-img");
      }
    }
  }

  function itemPreview(it) {
    if (it.kind === "dice") {
      return '<span class="prev prev-dice">' + (window.DorakArt ? window.DorakArt.diceSvg(5, it.payload) : "") + "</span>";
    }
    if (it.kind === "chess") {
      return '<span class="prev prev-chess">' + (window.ChessBoard
        ? window.ChessBoard.pieceSvg("p", true, 30, it.payload) + window.ChessBoard.pieceSvg("p", false, 30, it.payload)
        : "") + "</span>";
    }
    var p = it.payload || {};
    return '<span class="prev" style="background:radial-gradient(circle at 50% 35%,' + (p.c1 || "#444") + "," + (p.c3 || "#111") + ');">' +
           '<span style="width:34px;height:34px;border-radius:50%;background:linear-gradient(180deg,' + (p.c2 || "#888") + ',' + (p.c3 || "#111") + ');box-shadow:0 0 0 2px rgba(255,255,255,.25) inset;"></span></span>';
  }

  function renderBag() {
    var eq = bagState.equipped || {};
    el("bag-coins").textContent = ar(bagState.coins || 0);
    if (el("bag-gems")) el("bag-gems").textContent = ar(bagState.gems || 0);
    var a = state.account || {};
    el("bag-name").textContent = a.display_name || a.username || "لاعب";
    el("bag-av").innerHTML = avHtml(a.id, a.avatar, a.display_name || a.username);
    el("bag-sub").textContent = (bagState.points != null ? (ar(bagState.points) + " نقطة في الموسم") : "الحقيبة");

    var groups = { frame: "bag-frame", dice: "bag-dice", chess: "bag-chess" };
    Object.keys(groups).forEach(function (kind) {
      var box = el(groups[kind]);
      if (!box) return;
      var list = (bagState.items || []).filter(function (it) { return it.kind === kind; });
      box.innerHTML = list.map(function (it) {
        var on = eq[kind] === it.code;
        var owned = it.owned;
        var gem = Number(it.price_gems || 0);
        var coins = Number(it.price || 0);
        var byGem = gem > 0;
        var price = byGem ? (ar(gem) + " جوهرة") : (ar(coins) + " كوين");
        var free = (!byGem && coins <= 0);
        var label = on ? "مُجهّز"
          : (owned ? "جهّزه"
          : (byGem ? ("اشترِ بـ" + ar(gem) + " جوهرة")
          : (free ? "مجاني" : ("شراء · " + ar(coins) + " كوين"))));
        var cls = "act" + (on ? " is-on" : (owned ? "" : (byGem ? " is-buy is-gem" : " is-buy")));
        return '<div class="item' + (owned ? " is-owned" : "") + (on ? " is-on" : "") + '">' +
               itemPreview(it) +
               "<b>" + esc(it.name) + "</b>" +
               "<small>" + esc(it.rarity || "") + "</small>" +
               '<span class="pr muted small">' + (byGem ? '<span class="gem-ico" aria-hidden="true"></span>' : "") +
               (owned ? "معاك" : (free ? "مجاني" : price)) + "</span>" +
               '<button class="' + cls + '" type="button" data-item="' + esc(it.code) + '" data-kind="' + esc(it.kind) +
               '" data-owned="' + (owned ? "1" : "0") + '" data-gem="' + (byGem ? "1" : "0") + '"' +
               (on ? " disabled" : "") + ">" + label + "</button>" +
               "</div>";
      }).join("");
    });
    applyFrame();
  }

  function loadBag() {
    if (!state.token) return;
    rpc("dorak_shop", { p_token: state.token })
      .then(function (res) {
        bagState.items = res.items || [];
        bagState.equipped = res.equipped || {};
        bagState.coins = res.coins || 0;
        bagState.gems = res.gems || 0;
        bagState.points = (state.lobby && state.lobby.my_points) || 0;
        bagState.loaded = true;
        if (el("bag-note")) el("bag-note").hidden = true;
        renderBag();
      })
      .catch(function (e) {
        if (el("bag-note")) {
          el("bag-note").hidden = false;
          el("bag-note").textContent = (e && e.message) || "مش عارفين نحمّل الحقيبة دلوقتي";
        }
      });
  }

  function onBagClick(e) {
    var b = e.target.closest ? e.target.closest("[data-item]") : null;
    if (!b) return;
    var code = b.getAttribute("data-item");
    var owned = b.getAttribute("data-owned") === "1";
    b.disabled = true;
    Sound.play("tap");
    var byGem = b.getAttribute("data-gem") === "1";
    var call = owned
      ? rpc("dorak_equip", { p_token: state.token, p_code: code })
      : (byGem ? rpc("dorak_gem_buy", { p_token: state.token, p_code: code })
               : rpc("dorak_buy", { p_token: state.token, p_code: code }));
    call.then(function (res) {
      if (!owned && res && res.coins != null) bagState.coins = res.coins;
      if (!owned && res && res.gems != null) bagState.gems = res.gems;
      if (!owned) {
        var it = null;
        for (var i = 0; i < bagState.items.length; i++) if (bagState.items[i].code === code) it = bagState.items[i];
        if (it) it.owned = true;
        return rpc("dorak_equip", { p_token: state.token, p_code: code });
      }
    }).then(function () {
      toast(owned ? "اتجهّز" : "اشتريت وجهّزت");
      return loadBag();
    }).catch(function (err) {
      toast((err && err.message) || "مش عارفين نعمل كده دلوقتي");
      b.disabled = false;
    });
  }

  /* ------------------------------------------------- صورة البروفايل */

  function photoBusy(on, label) {
    var t = el("pf-photo-label");
    var b = el("pf-photo-btn");
    if (t) t.textContent = on ? (label || "لحظة...") : "اختار صورة من جهازك";
    if (b) b.classList.toggle("is-busy", !!on);
  }

  function savePhoto(data, btn) {
    rpc("dorak_photo_set", { p_token: state.token, p_data: data })
      .then(function () {
        var id = state.account && state.account.id;
        if (id) {
          if (data) state.photos[id] = data; else delete state.photos[id];
          delete state.photoMiss[id];
        }
        setErr("pf-err", "");
        renderHome();
        if (state.lobby) renderLobby(state.lobby);
        if (state.room) renderRoom();
        toast(data ? "صورتك اتظبطت" : "الصورة اتشالت");
      })
      .catch(function (e) { setErr("pf-err", e && e.message ? e.message : "مش عارفين نحفظ الصورة"); })
      .then(function () { photoNote(""); photoBusy(false); });
  }

  function photoNote(msg) {
    var n = el("pf-photo-note");
    if (!n) return;
    if (!msg) { n.hidden = true; n.textContent = ""; return; }
    n.hidden = false;
    n.textContent = msg;
  }

  // بنصغّر الصورة بالتدريج لحد ما تدخل في حد السيرفر (60 ألف حرف)
  function encodePhoto(img) {
    var sizes = [[192, 0.72], [192, 0.55], [160, 0.55], [160, 0.45], [128, 0.45], [128, 0.35]];
    for (var i = 0; i < sizes.length; i++) {
      var S = sizes[i][0], q = sizes[i][1];
      var cv = document.createElement("canvas");
      cv.width = S; cv.height = S;
      var c2 = cv.getContext("2d");
      var side = Math.min(img.width || S, img.height || S);
      var sx = ((img.width || S) - side) / 2;
      var sy = ((img.height || S) - side) / 2;
      c2.drawImage(img, sx, sy, side, side, 0, 0, S, S);
      var data = cv.toDataURL("image/jpeg", q);
      if (String(data).length <= 58000) return data;
    }
    return null;
  }

  function onPickPhoto(ev) {
    var f = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!f) return;
    if (!/^image\//.test(String(f.type || ""))) { setErr("pf-err", "اختار ملف صورة"); return; }
    if (f.size > 25 * 1024 * 1024) { setErr("pf-err", "الصورة كبيرة أوي (أكبر من ٢٥ ميجا)"); return; }
    setErr("pf-err", "");
    photoBusy(true, "بنجهز...");
    photoNote("بنجهز الصورة…");

    var done = function (data) {
      if (!data) {
        setErr("pf-err", "مقدرناش نجهز الصورة — جرّب صورة تانية، أو صوّر من الكاميرا مباشرة");
        photoNote("");
        photoBusy(false);
        return;
      }
      photoNote("بنرفع الصورة…");
      savePhoto(data, null);
    };

    var fr = new FileReader();
    fr.onload = function () {
      var raw = String(fr.result || "");
      var img = new Image();
      img.onload = function () {
        var data = null;
        try { data = encodePhoto(img); } catch (e) { data = null; }
        if (!data && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(raw) && raw.length <= 58000) data = raw;
        done(data);
      };
      img.onerror = function () {
        // بعض المتصفحات مش بترسم HEIC — لو الملف نفسه مقبول الحجم بنبعته زي ما هو
        if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(raw) && raw.length <= 58000) { done(raw); return; }
        setErr("pf-err", "الصورة دي بصيغة المتصفح مش قادر يفتحها (زي HEIC من آيفون). جرّب صورة JPG أو PNG، أو صوّر من الكاميرا.");
        photoNote("");
        photoBusy(false);
      };
      img.src = raw;
    };
    fr.onerror = function () {
      setErr("pf-err", "مقدرناش نقرا الملف من الجهاز — جرّب تختار الصورة تاني");
      photoNote("");
      photoBusy(false);
    };
    fr.readAsDataURL(f);
  }

  el("sb-open").addEventListener("click", function () {
    showScreen("rank");
    loadRank();
  });
  el("rank-back").addEventListener("click", function () { goLobby(); });
  // صفوف التصنيف بتفتح كارت اللاعب
  (function () {
    var rl = el("rank-list");
    if (!rl) return;
    rl.addEventListener("click", function (ev) {
      var row = ev.target.closest ? ev.target.closest(".board-row") : null;
      if (!row) return;
      var acc = row.getAttribute("data-acc");
      if (acc) openPlayerCard(acc);
    });
  })();
  el("board-close").addEventListener("click", function () { el("board-full").hidden = true; });
  el("board-full").addEventListener("click", function (e) {
    if (e.target === el("board-full")) el("board-full").hidden = true;
  });

  el("screen-bag").addEventListener("click", onBagClick);
  el("gchat-form").addEventListener("submit", sendChatMsg);
  el("gchat-list").addEventListener("click", chatListClick);

  el("match-go").addEventListener("click", startMatch);
  el("match-cancel").addEventListener("click", function () {
    hideMatch();
    rpc("dorak_cancel_match", { p_token: state.token }).catch(function () {});
    toast("البحث اتلغى");
  });

  // الزرار بقى <label for="pf-photo"> فبيفتح اختيار الصورة بنفسه على كل المتصفحات
  // (الضغط البرمجي على input مخفي كان بيترفض على سفاري الآيفون)
  el("pf-photo-btn").addEventListener("click", function (e) {
    if (el("pf-photo").disabled) e.preventDefault();
  });
  ["pf-photo", "pf-photo-av", "pf-photo-av2"].forEach(function (id) {
    var n = el(id);
    if (n) n.addEventListener("change", onPickPhoto);
  });
  el("pf-photo-clear").addEventListener("click", function () {
    photoBusy(true, "بنشيل...");
    savePhoto("", null);
  });

  window.__dorakBoot = boot();
})();
