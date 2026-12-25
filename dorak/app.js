/* دورك — واجهة التطبيق
   الخطوة ٢: الحسابات والبروفايل
   كل حاجة بتتكلم مع السيرفر عن طريق دوال RPC، مفيش أي وصول مباشر للجداول. */
(function () {
  "use strict";

  var CFG = window.DORAK_CONFIG || {};
  var KEY = "dorak_token";
  var memToken = null;
  var state = { token: null, account: null, stats: null };

  /* ------------------------------------------------------------------ أدوات */

  function el(id) {
    return document.getElementById(id);
  }

  function showScreen(id) {
    ["screen-boot", "screen-auth", "screen-home", "screen-fatal"].forEach(function (s) {
      var n = el(s);
      if (n) n.hidden = true;
    });
    var target = el(id);
    if (target) target.hidden = false;
    try { window.scrollTo(0, 0); } catch (e) {}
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
    }, 2800);
  }

  function setErr(id, msg) {
    var n = el(id);
    if (!n) return;
    if (!msg) {
      n.textContent = "";
      n.hidden = true;
      return;
    }
    n.textContent = msg;
    n.hidden = false;
  }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) {
      if (!btn.dataset.label) btn.dataset.label = btn.textContent;
      btn.textContent = label || "لحظة...";
      btn.disabled = true;
    } else {
      if (btn.dataset.label) btn.textContent = btn.dataset.label;
      btn.disabled = false;
    }
  }

  function hasArabic(s) {
    return /[\u0600-\u06FF]/.test(String(s || ""));
  }

  function firstChar(s) {
    var arr = Array.from(String(s || "").trim());
    return arr.length ? arr[0] : "د";
  }

  /* -------------------------------------------------------------- التخزين */

  var store = {
    get: function () {
      try {
        return window.localStorage.getItem(KEY) || memToken;
      } catch (e) {
        return memToken;
      }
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

  function rpc(fn, body) {
    var base = String(CFG.SUPABASE_URL || "").replace(/\/+$/, "");
    var url = base + "/rest/v1/rpc/" + fn;

    return fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": CFG.ANON_KEY,
        "Authorization": "Bearer " + CFG.ANON_KEY
      },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        if (txt) {
          try { data = JSON.parse(txt); } catch (e) { data = null; }
        }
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
          throw new ApiError(msg, 200, /تسجل دخول|الجلسة|موقوف/.test(msg));
        }
        return data;
      });
    }, function () {
      throw new ApiError("مفيش نت، اتأكد من الاتصال وجرب تاني", 0);
    });
  }

  /* -------------------------------------------------------------- العرض */

  function applyMe(res) {
    state.account = (res && res.account) || null;
    state.stats = (res && res.stats) || null;
  }

  function renderHome() {
    var a = state.account || {};
    var s = state.stats || {};
    var name = a.display_name || a.username || "لاعب";

    el("disp-name").textContent = name;
    el("disp-user").textContent = "@" + (a.username || "");
    el("avatar").textContent = (a.avatar && String(a.avatar).trim()) ? String(a.avatar).trim() : firstChar(name);

    el("st-played").textContent = s.games_played || 0;
    el("st-wins").textContent = s.wins || 0;
    el("st-losses").textContent = s.losses || 0;
    el("st-draws").textContent = s.draws || 0;
    el("st-points").textContent = s.points_total || 0;
    el("st-best").textContent = s.best_streak || 0;

    el("pf-name").value = a.display_name || "";
    el("pf-avatar").value = a.avatar || "";
  }

  /* ---------------------------------------------------------- الأحداث */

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
    if (!user || !pass) {
      setErr("login-err", "اكتب اسم المستخدم وكلمة السر");
      return;
    }

    busy(btn, true, "بندخل...");
    rpc("dorak_login", { p_username: user, p_password: pass })
      .then(function (res) {
        state.token = res.token;
        store.set(res.token);
        applyMe(res);
        el("login-pass").value = "";
        renderHome();
        showScreen("screen-home");
        toast("أهلاً بيك " + (state.account && state.account.display_name ? state.account.display_name : ""));
      })
      .catch(function (e) {
        setErr("login-err", e.message);
      })
      .then(function () {
        busy(btn, false);
      });
  }

  function onSignup(ev) {
    ev.preventDefault();
    var user = el("su-user").value.trim().toLowerCase();
    var mail = el("su-email").value.trim().toLowerCase();
    var name = el("su-name").value.trim();
    var pass = el("su-pass").value;
    var btn = el("su-btn");

    setErr("su-err", "");

    if (!/^[a-z0-9_]{3,16}$/.test(user)) {
      setErr("su-err", "اسم المستخدم لازم ٣ لـ ١٦ حرف إنجليزي صغير أو أرقام أو _");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(mail)) {
      setErr("su-err", "الإيميل مش مكتوب صح");
      return;
    }
    if (pass.length < 8) {
      setErr("su-err", "كلمة السر لازم ٨ حروف على الأقل");
      return;
    }

    busy(btn, true, "بنعمل الحساب...");
    rpc("dorak_signup", {
      p_username: user,
      p_email: mail,
      p_password: pass,
      p_display_name: name || null
    })
      .then(function (res) {
        state.token = res.token;
        store.set(res.token);
        applyMe(res);
        el("su-pass").value = "";
        renderHome();
        showScreen("screen-home");
        toast("حسابك اتعمل، أهلاً بيك");
      })
      .catch(function (e) {
        setErr("su-err", e.message);
      })
      .then(function () {
        busy(btn, false);
      });
  }

  function onLogout() {
    var t = state.token;
    state.token = null;
    state.account = null;
    state.stats = null;
    store.clear();
    showScreen("screen-auth");
    switchTab("login");
    toast("خرجت، نستناك تاني");
    if (t) {
      rpc("dorak_logout", { p_token: t }).catch(function () {});
    }
  }

  function onSaveProfile(ev) {
    ev.preventDefault();
    var name = el("pf-name").value.trim();
    var avatar = el("pf-avatar").value.trim();
    var btn = el("pf-btn");

    setErr("pf-err", "");
    if (!name) {
      setErr("pf-err", "الاسم مينفعش يكون فاضي");
      return;
    }

    busy(btn, true, "بنحفظ...");
    rpc("dorak_update_profile", {
      p_token: state.token,
      p_display_name: name,
      p_avatar: avatar || null
    })
      .then(function (res) {
        applyMe(res);
        renderHome();
        toast("اتحفظ");
      })
      .catch(function (e) {
        setErr("pf-err", e.message);
        if (e.isAuth) {
          setTimeout(onLogout, 900);
        }
      })
      .then(function () {
        busy(btn, false);
      });
  }

  /* ---------------------------------------------------------- التشغيل */

  function boot() {
    if (!CFG.SUPABASE_URL || !CFG.ANON_KEY || String(CFG.ANON_KEY).indexOf("PUT_") === 0) {
      el("fatal-msg").textContent = "إعدادات التطبيق ناقصة: مفتاح الاتصال مش متظبط.";
      showScreen("screen-fatal");
      return;
    }

    var t = store.get();
    if (!t) {
      showScreen("screen-auth");
      switchTab("login");
      return;
    }

    rpc("dorak_me", { p_token: t })
      .then(function (res) {
        state.token = t;
        applyMe(res);
        renderHome();
        showScreen("screen-home");
      })
      .catch(function () {
        store.clear();
        state.token = null;
        showScreen("screen-auth");
        switchTab("login");
      });
  }

  el("tab-login").addEventListener("click", function () { switchTab("login"); });
  el("tab-signup").addEventListener("click", function () { switchTab("signup"); });
  el("form-login").addEventListener("submit", onLogin);
  el("form-signup").addEventListener("submit", onSignup);
  el("form-profile").addEventListener("submit", onSaveProfile);
  el("logout-btn").addEventListener("click", onLogout);

  boot();
})();
