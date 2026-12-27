/* دورك — بورد الطاولة (باكجامون). الرسم والتفاعل هنا، والقواعد على السيرفر. */
(function () {
  "use strict";

  var host = null, state = null, mySeat = 0, pick = null, onMove = null, lastMatch = null;

  function own(st, seat, i) {
    var v = (st.points && st.points[i]) || 0;
    return seat === 0 ? Math.max(0, v) : Math.max(0, -v);
  }

  function foe(st, seat, i) {
    var v = (st.points && st.points[i]) || 0;
    return seat === 0 ? Math.max(0, -v) : Math.max(0, v);
  }

  function barOf(st, seat) { return Number((st.bar && st.bar[seat]) || 0); }
  function offOf(st, seat) { return Number((st.off && st.off[seat]) || 0); }

  function canOff(st, seat) {
    if (barOf(st, seat) > 0) return false;
    for (var i = 0; i < 24; i++) {
      if (own(st, seat, i) > 0) {
        if (seat === 0 && i > 5) return false;
        if (seat === 1 && i < 18) return false;
      }
    }
    return true;
  }

  // نفس منطق dorak_bg_legal على السيرفر (للتلوين بس — السيرفر هو الحكم)
  function legal(st, seat) {
    var out = [];
    var dice = (st.dice || []).map(Number);
    var used = (st.used || []).map(Number);
    var dir = seat === 0 ? -1 : 1;
    var bar = barOf(st, seat);
    var off = canOff(st, seat);

    for (var k = 0; k < dice.length; k++) {
      if (used.indexOf(k) >= 0) continue;
      var die = dice[k];

      if (bar > 0) {
        var t = (seat === 0 ? (25 - die) - 1 : die - 1);
        if (t >= 0 && t <= 23 && foe(st, seat, t) <= 1) out.push({ from: 0, to: t + 1, die: k });
        continue;
      }

      for (var i = 0; i < 24; i++) {
        if (own(st, seat, i) === 0) continue;
        var pt = i + 1;
        var tgt = pt + dir * die;

        if (tgt >= 1 && tgt <= 24) {
          if (foe(st, seat, tgt - 1) <= 1) out.push({ from: pt, to: tgt, die: k });
        } else if (off) {
          if (tgt === 0 || tgt === 25) {
            out.push({ from: pt, to: 25, die: k });
          } else if ((seat === 0 && tgt < 0) || (seat === 1 && tgt > 25)) {
            // زهر أكبر من اللازم: مسموح بس لو مفيش قطعة أبعد عن الخروج من القطعة دي
            // (يعني الزهرة الكبيرة بتخرج أبعد قطعة، مش أي قطعة)
            var blocked = false;
            var a = seat === 0 ? i + 1 : 18, b = seat === 0 ? 5 : i - 1;
            for (var g = a; g <= b; g++) if (own(st, seat, g) > 0) blocked = true;
            if (!blocked) out.push({ from: pt, to: 25, die: k });
          }
        }
      }
    }
    return out;
  }

  // نقطة العرض: 1..12 تحت (من اليمين للشمال)، 13..24 فوق (من الشمال لليمين)
  function order() {
    var list = [];
    for (var i = 12; i >= 1; i--) list.push({ pt: i, row: "bot", col: 12 - i });
    for (var j = 13; j <= 24; j++) list.push({ pt: j, row: "top", col: j - 13 });
    return list;
  }

  function checker(cls, n) {
    var dots = "";
    var show = Math.min(n, 5);
    for (var i = 0; i < show; i++) dots += '<i class="bg-ch"></i>';
    return '<span class="bg-stack ' + cls + '">' + dots +
           (n > 5 ? '<b class="bg-n">' + n + "</b>" : "") + "</span>";
  }

  function build() {
    var h = "";
    h += '<div class="bg-board">';

    // فوق
    h += '<div class="bg-row bg-top">';
    for (var c = 0; c < 12; c++) {
      var pt = 13 + c;
      h += '<button class="bg-pt' + (c % 2 === 0 ? " is-a" : " is-b") + '" type="button" data-pt="' + pt + '"></button>';
    }
    h += "</div>";

    // الوسط: البار + الخروج
    h += '<div class="bg-mid">' +
           '<button class="bg-bar" type="button" data-bar="1"><span class="bg-bar-lbl">البار</span><span class="bg-bar-c" data-barc="0"></span></button>' +
           '<button class="bg-off" type="button" data-off="1"><span class="bg-off-lbl">خارج</span><span class="bg-off-c" data-offc="0"></span></button>' +
         "</div>";

    // تحت
    h += '<div class="bg-row bg-bot">';
    for (var d = 0; d < 12; d++) {
      var pt2 = 12 - d;
      h += '<button class="bg-pt' + (d % 2 === 0 ? " is-a" : " is-b") + '" type="button" data-pt="' + pt2 + '"></button>';
    }
    h += "</div>";

    h += "</div>";
    host.innerHTML = h;
    host.classList.add("is-bg");
    host.addEventListener("click", tap);
  }

  function paint() {
    if (!host || !state) return;
    var nodes = host.querySelectorAll(".bg-pt");
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var pt = Number(n.getAttribute("data-pt"));
      var idx = pt - 1;
      var mine = own(state, mySeat, idx);
      var his = foe(state, mySeat, idx);
      var html = "";
      if (mine) html = checker("is-me", mine);
      else if (his) html = checker("is-foe", his);
      n.innerHTML = html;
      n.classList.toggle("is-pick", pick === pt);
      n.classList.toggle("is-target", isTarget(pt));
    }
    var bc = host.querySelector("[data-barc]");
    if (bc) bc.textContent = barOf(state, mySeat) || "";
    var oc = host.querySelector("[data-offc]");
    if (oc) oc.textContent = offOf(state, mySeat) || "";
    var barBtn = host.querySelector(".bg-bar");
    if (barBtn) barBtn.classList.toggle("is-live", barOf(state, mySeat) > 0);
    var offBtn = host.querySelector(".bg-off");
    if (offBtn) offBtn.classList.toggle("is-target", isTarget(25));
  }

  function isTarget(pt) {
    if (pick === null) return false;
    var moves = legal(state, mySeat);
    for (var i = 0; i < moves.length; i++) {
      if (moves[i].from === pick && moves[i].to === pt) return true;
    }
    return false;
  }

  function tap(e) {
    var b = e.target.closest ? e.target.closest("[data-pt],[data-bar],[data-off]") : null;
    if (!b || !state || !onMove) return;
    if (state.turn !== mySeat) return;

    var moves = legal(state, mySeat);
    var from, to;

    if (b.hasAttribute("data-bar")) {
      if (barOf(state, mySeat) === 0) return;
      pick = 0;
      paint();
      return;
    }
    if (b.hasAttribute("data-off")) {
      if (pick === null) return;
      var ok = false;
      for (var i = 0; i < moves.length; i++) if (moves[i].from === pick && moves[i].to === 25) ok = true;
      if (!ok) return;
      for (var j = 0; j < moves.length; j++) {
        if (moves[j].from === pick && moves[j].to === 25) { onMove(pick, 25, moves[j].die); pick = null; return; }
      }
      return;
    }

    var pt = Number(b.getAttribute("data-pt"));
    if (pick !== null) {
      for (var k = 0; k < moves.length; k++) {
        if (moves[k].from === pick && moves[k].to === pt) {
          onMove(pick, pt, moves[k].die);
          pick = null;
          return;
        }
      }
    }
    // اختيار قطعة جديدة
    if (own(state, mySeat, pt - 1) > 0) { pick = pt; paint(); return; }
    pick = null;
    paint();
  }

  window.BG = {
    mount: function (el, st, seat, cb) {
      host = el; state = st; mySeat = seat; onMove = cb; pick = null;
      build();
      paint();
    },
    sync: function (st, seat) {
      state = st;
      if (typeof seat === "number") mySeat = seat;
      if (!host || !host.querySelector(".bg-board")) { if (host) build(); }
      // لو القطعة المختارة اتلعب بها خلاص
      if (pick !== null) {
        var still = pick === 0 ? barOf(state, mySeat) > 0 : own(state, mySeat, pick - 1) > 0;
        if (!still) pick = null;
      }
      paint();
    },
    legal: function (st, seat) { return legal(st, seat); },
    clear: function () { pick = null; if (state) paint(); }
  };
})();
