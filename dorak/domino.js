/* دورك — بورد الدومينو. الرسم والتفاعل هنا، والقواعد على السيرفر. */
(function () {
  "use strict";

  var W = 320, PAD = 7, ROWH = 52, GAP = 4;
  var uid = 0;

  var PIPS = {
    0: [],
    1: [[1, 1]],
    2: [[0, 0], [2, 2]],
    3: [[0, 0], [1, 1], [2, 2]],
    4: [[0, 0], [2, 0], [0, 2], [2, 2]],
    5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]]
  };
  var GX = [0.27, 0.5, 0.73];

  function pips(cx, cy, w, h, v, r, color) {
    var out = "", list = PIPS[v] || [];
    for (var i = 0; i < list.length; i++) {
      out += '<circle cx="' + (cx + GX[list[i][0]] * w).toFixed(2) + '" cy="' + (cy + GX[list[i][1]] * h).toFixed(2) +
             '" r="' + r + '" fill="' + color + '"/>';
    }
    return out;
  }

  // ورقة واحدة. vert = طولية (دبل)
  function tile(x, y, w, h, a, b, vert, opt) {
    opt = opt || {};
    uid++;
    var gid = "dg" + uid, sid = "ds" + uid;
    var r = Math.min(w, h) * 0.16;
    var s = "";
    s += '<defs><linearGradient id="' + gid + '" x1="0.1" y1="0" x2="0.9" y2="1">' +
         '<stop offset="0" stop-color="#fffdf4"/><stop offset="0.55" stop-color="#f2e8d2"/><stop offset="1" stop-color="#d8c9ab"/></linearGradient>' +
         '<linearGradient id="' + sid + '" x1="0" y1="0" x2="0" y2="1">' +
         '<stop offset="0" stop-color="#3a2f1f" stop-opacity="0.42"/><stop offset="1" stop-color="#3a2f1f" stop-opacity="0"/></linearGradient></defs>';
    s += '<rect x="' + (x + 1) + '" y="' + (y + 2.5) + '" width="' + w + '" height="' + h + '" rx="' + r +
         '" fill="#05090f" opacity="0.34"/>';
    s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r +
         '" fill="url(#' + gid + ')" stroke="' + (opt.stroke || "#8d7b57") + '" stroke-width="' + (opt.sw || 1.1) + '"/>';
    s += '<rect x="' + (x + 1.4) + '" y="' + (y + 1.2) + '" width="' + (w - 2.8) + '" height="' + (h * 0.42) +
         '" rx="' + (r * 0.8) + '" fill="#ffffff" opacity="0.45"/>';
    if (vert) {
      s += '<line x1="' + (x + 3) + '" y1="' + (y + h / 2) + '" x2="' + (x + w - 3) + '" y2="' + (y + h / 2) +
           '" stroke="#8d7b57" stroke-width="1.3" stroke-linecap="round"/>';
      s += pips(x, y, w, h / 2 - 1.5, a, Math.max(1.7, w * 0.115), "#2b2114");
      s += pips(x, y + h / 2 + 1.5, w, h / 2 - 1.5, b, Math.max(1.7, w * 0.115), "#2b2114");
    } else {
      s += '<line x1="' + (x + w / 2) + '" y1="' + (y + 3) + '" x2="' + (x + w / 2) + '" y2="' + (y + h - 3) +
           '" stroke="#8d7b57" stroke-width="1.3" stroke-linecap="round"/>';
      s += pips(x, y, w / 2 - 1.5, h, a, Math.max(1.7, h * 0.12), "#2b2114");
      s += pips(x + w / 2 + 1.5, y, w / 2 - 1.5, h, b, Math.max(1.7, h * 0.12), "#2b2114");
    }
    return s;
  }

  function hasMove(state, seat) {
    var hand = (state.hands && state.hands[String(seat)]) || [];
    if (!state.board || !state.board.length) return hand.length > 0;
    for (var i = 0; i < hand.length; i++) {
      if (hand[i][0] === state.left || hand[i][1] === state.left) return true;
      if (hand[i][0] === state.right || hand[i][1] === state.right) return true;
    }
    return false;
  }

  function sidesFor(state, seat, i) {
    var hand = (state.hands && state.hands[String(seat)]) || [];
    var t = hand[i];
    if (!t) return [];
    if (!state.board || !state.board.length) return ["r"];
    var out = [];
    if (t[0] === state.left || t[1] === state.left) out.push("l");
    if (t[0] === state.right || t[1] === state.right) out.push("r");
    return out;
  }

  var hostEl = null, lastState = null, cbPlay = null, cbPick = null, sel = -1;

  function layout(board) {
    // صفوف ثابتة المقاس: حجم الورقة ما بيتغيّرش مهما كان عدد الورق،
    // وكل صف بيتوسّط في البورد
    var rows = [], cur = [], x = PAD;
    for (var i = 0; i < board.length; i++) {
      var t = board[i];
      var vert = (t.a === t.b);
      var w = vert ? 26 : 46, h = vert ? 46 : 24;
      if (cur.length && x + w > W - PAD) { rows.push(cur); cur = []; x = PAD; }
      cur.push({ t: t, vert: vert, w: w, h: h });
      x += w + GAP;
    }
    if (cur.length) rows.push(cur);
    var pos = [];
    // لو الصف واحد بس، نوسّطه رأسيًا في البورد
    var y = (rows.length === 1) ? Math.max(PAD, Math.round((104 - ROWH) / 2)) : PAD;
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r], cw = 0;
      for (var k = 0; k < row.length; k++) cw += row[k].w + (k ? GAP : 0);
      var sx = (W - cw) / 2;
      for (var j = 0; j < row.length; j++) {
        pos.push({ x: sx, y: y + (ROWH - row[j].h) / 2, w: row[j].w, h: row[j].h, vert: row[j].vert, t: row[j].t });
        sx += row[j].w + GAP;
      }
      y += ROWH;
    }
    return { pos: pos, h: Math.max(104, y + PAD) };
  }

  function drawTable(state) {
    var board = state.board || [];
    var L = layout(board);
    var Wd = W;                       // العرض ثابت دايمًا — البورد مش بيكبّر على المحتوى
    var H = board.length ? L.h : 104;
    var s = '<svg viewBox="0 0 ' + Wd + ' ' + H + '" width="' + Wd + '" height="' + H +
            '" class="domino-svg" xmlns="http://www.w3.org/2000/svg">';
    s += '<defs><linearGradient id="felt" x1="0" y1="0" x2="0.4" y2="1">' +
         '<stop offset="0" stop-color="#175a3c"/><stop offset="0.55" stop-color="#0f4630"/><stop offset="1" stop-color="#0a3324"/></linearGradient></defs>';
    s += '<rect x="0" y="0" width="' + Wd + '" height="' + H + '" rx="14" fill="url(#felt)"/>';
    s += '<rect x="1.5" y="1.5" width="' + (Wd - 3) + '" height="' + (H - 3) + '" rx="13" fill="none" stroke="#ffffff" stroke-opacity="0.09" stroke-width="2"/>';

    if (!board.length) {
      s += '<rect x="' + (Wd / 2 - 46) + '" y="' + (H / 2 - 17) + '" width="92" height="34" rx="8" fill="#0b3323" stroke="#ffffff" stroke-opacity="0.18" stroke-dasharray="4 4"/>';
      s += '<text x="' + (Wd / 2) + '" y="' + (H / 2 + 4) + '" text-anchor="middle" font-size="12" font-weight="700" fill="#9fc4b3" font-family="sans-serif">نزّل أول ورقة</text>';
      return s + '</svg>';
    }

    for (var i = 0; i < L.pos.length; i++) {
      var q = L.pos[i];
      s += tile(q.x, q.y, q.w, q.h, q.t.a, q.t.b, q.vert, {});
    }
    return s + '</svg>';
  }

  function mount(container, state, seat, onPlay) {
    hostEl = container;
    cbPlay = onPlay;
    sel = -1;
    lastState = state;
    container.innerHTML = drawTable(state);
  }

  function sync(state) {
    if (!hostEl) return;
    lastState = state;
    hostEl.innerHTML = drawTable(state);
  }

  function hand(container, state, seat, onPick) {
    cbPick = onPick;
    var list = (state.hands && state.hands[String(seat)]) || [];
    var can = (state.turn_seat === seat) && state.winner_seat === null;
    var n = Math.max(list.length, 1);
    var avail = container.clientWidth || 332;
    var gap = 8;                       // نفس gap بتاع الـCSS
    var pad = 10;                      // border 1 + padding 4 في كل ناحية
    var tw = Math.floor((avail - (n - 1) * gap - 10) / n) - pad;
    if (tw > 52) tw = 52;
    if (tw < 22) tw = 22;
    var th = Math.round(tw * 28 / 52);
    var html = "";
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var ok = can && sidesFor(state, seat, i).length > 0;
      var isSel = (sel === i);
      html += '<button type="button" class="dh-tile' + (ok ? " is-ok" : "") + (isSel ? " is-sel" : "") +
              '" data-i="' + i + '" aria-label="' + t[0] + '-' + t[1] + '" style="width:' + (tw + pad) + 'px">' +
              '<svg viewBox="0 0 52 28" width="' + tw + '" height="' + th + '">' +
              tile(1, 1, 50, 26, t[0], t[1], false, {}) +
              "</svg></button>";
    }
    if (!list.length) html = '<span class="dh-empty">إيدك فاضية</span>';
    // نحافظ على مكان السحب في اليد بعد كل إعادة رسم (الرسم بيحصل كل ثانية ونص)
    var prevScroll = container.scrollLeft || 0;
    container.innerHTML = html;
    container.scrollLeft = prevScroll;
    // لو الورقة اللي تنزل برة الشاشة، نزوّح لها عشان التوهّج يبان
    var okEl = container.querySelector(".dh-tile.is-ok");
    if (okEl && okEl.getBoundingClientRect) {
      var cb = container.getBoundingClientRect(), tb = okEl.getBoundingClientRect();
      if (tb.left < cb.left + 2 || tb.right > cb.right - 2) {
        try { okEl.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
      }
    }
    var btns = container.querySelectorAll(".dh-tile");
    for (var k = 0; k < btns.length; k++) {
      btns[k].addEventListener("click", function () {
        var idx = parseInt(this.getAttribute("data-i"), 10);
        if (!can) return;
        var sides = sidesFor(state, seat, idx);
        if (!sides.length) { if (onPick) onPick(idx, []); return; }
        sel = idx;
        if (onPick) onPick(idx, sides);
      });
    }
  }

  // ورقة جاهزة للعرض برة البورد (شاشة نهاية الجولة)
  function tileHtml(a, b, w) {
    w = w || 44;
    var h = Math.round(w * 28 / 52);
    return '<span class="dh-tile is-plain"><svg viewBox="0 0 52 28" width="' + w + '" height="' + h + '">' +
           tile(1, 1, 50, 26, a, b, false, {}) + "</svg></span>";
  }

  // ورقة مقلوبة (ورق الخصم لما ميكونش مكشوف)
  function backHtml(w) {
    w = w || 44;
    var h = Math.round(w * 28 / 52);
    return '<span class="dh-tile is-back"><svg viewBox="0 0 52 28" width="' + w + '" height="' + h + '">' +
           '<rect x="1" y="1" width="50" height="26" rx="6" fill="#123c2b" stroke="#8d7b57" stroke-width="1.2"/>' +
           '<circle cx="26" cy="14" r="6" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2"/>' +
           "</svg></span>";
  }

  window.Domino = {
    mount: mount,
    sync: sync,
    hand: hand,
    hasMove: hasMove,
    sidesFor: sidesFor,
    tileHtml: tileHtml,
    backHtml: backHtml
  };
})();
