/* دورك — بورد الشطرنج. الحالة من السيرفر، إحنا بنعرض ونبعت النقلات. */
(function () {
  "use strict";

  var SQ = 40;              // مقاس الخلية
  var BOARD = SQ * 8;       // 320
  var PAD = 14;             // هامش للإحداثيات
  var SIZE = BOARD + PAD * 2;

  // خشب حقيقي: مربعات فاتحة وغامقة دافية
  var LIGHT_1 = "#f4e2c4";
  var LIGHT_2 = "#e3cba6";
  var DARK_1 = "#bb8557";
  var DARK_2 = "#9a6540";

  var WHITE_1 = "#ffffff";
  var WHITE_2 = "#f2e9d8";
  var WHITE_3 = "#c9b998";
  var BLACK_1 = "#3f434e";
  var BLACK_2 = "#1f222a";
  var BLACK_3 = "#07080b";

  // قطع: مسارات في مربع 100x100، القاعدة عند y≈86
  var SHAPES = {
    p: 'M50 16 a13 13 0 1 1 -0.2 0 z ' +
       'M37 40 h26 c0 11 7 15 11 27 a7 7 0 0 1 -7 9 h-34 a7 7 0 0 1 -7 -9 c4 -12 11 -16 11 -27 z ' +
       'M24 76 h52 a5 5 0 0 1 0 10 h-52 a5 5 0 0 1 0 -10 z',
    r: 'M28 18 h11 v9 h8 v-9 h6 v9 h8 v-9 h11 v22 l-7 7 v24 h7 v11 h-44 v-11 h7 v-24 l-7 -7 z',
    n: 'M38 86 C38 70 40 60 36 50 C30 47 24 46 18 43 L12 40 L13 34 L24 32 L36 28 L44 14 L51 27 ' +
       'C58 32 62 40 63 52 C64 66 61 76 60 86 Z ' +
       'M52 19 L57 29 L47 26 Z ' +
       'M40 35 a2.4 2.4 0 1 1 -0.2 0 z ' +
       'M18 37 a1.7 1.7 0 1 1 -0.2 0 z ',
    b: 'M50 6 a6 6 0 1 1 -0.2 0 z ' +
       'M50 18 C61 27 69 36 69 45 A19 19 0 0 1 31 45 C31 36 39 27 50 18 Z ' +
       'M56 34 L44 52 ' +
       'M38 66 h24 v8 h-24 z ' +
       'M26 77 h48 a5.5 5.5 0 0 1 0 11 h-48 a5.5 5.5 0 0 1 0 -11 z',
    q: 'M26 30 l7 18 9 -24 8 24 8 -24 9 24 7 -18 5 38 h-58 z ' +
       'M50 12 a6 6 0 1 1 -0.2 0 z ' +
       'M24 70 h52 a5 5 0 0 1 0 10 h-52 a5 5 0 0 1 0 -10 z',
    k: 'M46 6 h8 v8 h8 v8 h-8 v8 h-8 v-8 h-8 v-8 h8 z ' +
       'M50 34 c11 6 17 14 17 24 0 8 -4 13 -4 18 h-26 c0 -5 -4 -10 -4 -18 0 -10 6 -18 17 -24 z ' +
       'M24 78 h52 a5 5 0 0 1 0 10 h-52 a5 5 0 0 1 0 -10 z'
  };

  var el = null;
  var pieceSkin = null;   // شكل القطع المتجهّز من الحقيبة {w,b}
  var myColor = null;
  var onPick = null;
  var onDrop = null;
  var selected = -1;
  var moves = [];
  var lastBoard = null;
  var lastMove = null;
  var uid = 0;
  var ids = null;   // معرّفات تدرّجات فريدة لكل بورد (مفيش تعارض مع كروت اللوبي)

  function fileOf(i) { return i % 8; }
  function rankOf(i) { return Math.floor(i / 8); }

  function sqXY(i) {
    return [PAD + fileOf(i) * SQ, PAD + rankOf(i) * SQ];
  }

  function buildSvg() {
    var s = [];
    uid++;
    ids = {
      w: "chw" + uid, b: "chb" + uid, wl: "chwl" + uid, bl: "chbl" + uid,
      sh: "chsh" + uid, lt: "chlt" + uid, dk: "chdk" + uid, fr: "chfr" + uid
    };
    s.push('<svg viewBox="0 0 ' + SIZE + ' ' + SIZE + '" class="chess-svg" xmlns="http://www.w3.org/2000/svg">');
    s.push('<defs>' +
      '<linearGradient id="' + ids.w + '" x1="0.15" y1="0" x2="0.85" y2="1">' +
        '<stop offset="0" stop-color="' + WHITE_1 + '"/><stop offset="0.45" stop-color="' + WHITE_2 + '"/><stop offset="1" stop-color="' + WHITE_3 + '"/></linearGradient>' +
      '<linearGradient id="' + ids.b + '" x1="0.15" y1="0" x2="0.85" y2="1">' +
        '<stop offset="0" stop-color="' + BLACK_1 + '"/><stop offset="0.45" stop-color="' + BLACK_2 + '"/><stop offset="1" stop-color="' + BLACK_3 + '"/></linearGradient>' +
      '<linearGradient id="' + ids.wl + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + ids.bl + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#ffffff" stop-opacity="0.35"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + ids.fr + '" x1="0" y1="0" x2="0.3" y2="1">' +
        '<stop offset="0" stop-color="#7c5128"/><stop offset="0.5" stop-color="#5c3a1c"/><stop offset="1" stop-color="#3a2411"/></linearGradient>' +
      '<linearGradient id="' + ids.lt + '" x1="0" y1="0" x2="0.2" y2="1">' +
        '<stop offset="0" stop-color="' + LIGHT_1 + '"/><stop offset="1" stop-color="' + LIGHT_2 + '"/></linearGradient>' +
      '<linearGradient id="' + ids.dk + '" x1="0" y1="0" x2="0.2" y2="1">' +
        '<stop offset="0" stop-color="' + DARK_1 + '"/><stop offset="1" stop-color="' + DARK_2 + '"/></linearGradient>' +
      '<filter id="' + ids.sh + '" x="-30%" y="-30%" width="160%" height="170%">' +
        '<feDropShadow dx="0" dy="1.1" stdDeviation="1.1" flood-color="#1a0f06" flood-opacity="0.55"/></filter>' +
      '</defs>');

    // الإطار الخشبي
    s.push('<rect x="0" y="0" width="' + SIZE + '" height="' + SIZE + '" rx="16" fill="url(#' + ids.fr + ')"/>');
    s.push('<rect x="3.5" y="3.5" width="' + (SIZE - 7) + '" height="' + (SIZE - 7) + '" rx="13" fill="none" stroke="#000" stroke-opacity="0.35" stroke-width="1.6"/>');
    s.push('<rect x="6" y="6" width="' + (SIZE - 12) + '" height="' + (SIZE - 12) + '" rx="11" fill="none" stroke="#e8cfa0" stroke-opacity="0.16" stroke-width="1"/>');

    // المربعات
    for (var i = 0; i < 64; i++) {
      var p = sqXY(i);
      var light = (fileOf(i) + rankOf(i)) % 2 === 0;
      s.push('<rect x="' + p[0] + '" y="' + p[1] + '" width="' + SQ + '" height="' + SQ +
             '" fill="url(#' + (light ? ids.lt : ids.dk) + ')"/>');
    }

    // إحداثيات على الإطار
    for (var f = 0; f < 8; f++) {
      s.push('<text x="' + (PAD + f * SQ + SQ / 2) + '" y="' + (SIZE - 4) +
             '" font-size="9.5" text-anchor="middle" fill="#f0dcb4" fill-opacity="0.72" font-family="sans-serif" font-weight="600">' + "abcdefgh"[f] + '</text>');
      s.push('<text x="' + (PAD / 2 + 0.5) + '" y="' + (PAD + f * SQ + SQ / 2 + 3.4) +
             '" font-size="9.5" text-anchor="middle" fill="#f0dcb4" fill-opacity="0.72" font-family="sans-serif" font-weight="600">' + (8 - f) + '</text>');
    }

    s.push('<g id="ch-last"></g>');
    s.push('<g id="ch-hints"></g>');
    s.push('<g id="ch-pieces"></g>');
    s.push('</svg>');
    return s.join("");
  }

  function pieceNode(code, x, y, scale) {
    var NS = "http://www.w3.org/2000/svg";
    var g = document.createElementNS(NS, "g");
    g.setAttribute("class", "cp");
    var white = code === code.toUpperCase();
    var type = code.toLowerCase();
    var d = SHAPES[type] || SHAPES.p;
    var sk = pieceSkin ? (white ? pieceSkin.w : pieceSkin.b) : null;

    // ظل ناعم تحت القطعة
    var shadow = document.createElementNS(NS, "ellipse");
    shadow.setAttribute("cx", "50");
    shadow.setAttribute("cy", "88.5");
    shadow.setAttribute("rx", "20");
    shadow.setAttribute("ry", "4");
    shadow.setAttribute("fill", "#1a0f06");
    shadow.setAttribute("opacity", "0.42");
    g.appendChild(shadow);

    var group = document.createElementNS(NS, "g");
    group.setAttribute("filter", "url(#" + (ids ? ids.sh : "") + ")");

    var path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", sk || (white ? "url(#" + ids.w + ")" : "url(#" + ids.b + ")"));
    path.setAttribute("stroke", white ? "#8b7a5c" : "#05060a");
    path.setAttribute("stroke-width", "1.15");
    path.setAttribute("stroke-opacity", white ? "0.42" : "0.55");
    path.setAttribute("stroke-linejoin", "round");
    group.appendChild(path);

    // لمعة علوية بنفس شكل القطعة
    var gloss = document.createElementNS(NS, "path");
    gloss.setAttribute("d", d);
    gloss.setAttribute("fill", white ? "url(#" + ids.wl + ")" : "url(#" + ids.bl + ")");
    gloss.setAttribute("opacity", white ? "0.5" : "0.26");
    group.appendChild(gloss);

    g.appendChild(group);

    var k = scale || (SQ / 100);
    var s = k * (100 / 87.2) * 0.98;
    var tx = x + SQ / 2 - 50 * s;
    var ty = y + SQ - 0.4 - 93.2 * s;
    g.setAttribute("transform", "translate(" + tx.toFixed(3) + "," + ty.toFixed(3) + ") scale(" + s.toFixed(4) + ")");
    return g;
  }

  var svgSeq = 0;

  // قطعة لوحدها في SVG صغير (لاختيار الترقية)
  function pieceSvg(type, white, size, skin) {
    svgSeq++;
    if (skin && (skin.w || skin.b)) {
      var col = white ? (skin.w || WHITE_2) : (skin.b || BLACK_2);
      return '<svg viewBox="0 0 100 100" width="' + size + '" height="' + size + '" aria-hidden="true">' +
        '<ellipse cx="50" cy="89" rx="18" ry="3.4" fill="#1a0f06" opacity="0.28"/>' +
        '<path d="' + (SHAPES[type] || SHAPES.p) + '" fill="' + col + '" stroke="' + (white ? "#8b7a5c" : "#05060a") +
        '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="' + (SHAPES[type] || SHAPES.p) + '" fill="#ffffff" opacity="' + (white ? 0.28 : 0.1) + '"/>' +
        '</svg>';
    }
    var w = "gw" + svgSeq, b = "gb" + svgSeq, wl = "gwl" + svgSeq, bl = "gbl" + svgSeq;
    var defs = '<defs>' +
      '<linearGradient id="' + w + '" x1="0.15" y1="0" x2="0.85" y2="1">' +
        '<stop offset="0" stop-color="' + WHITE_1 + '"/><stop offset="0.45" stop-color="' + WHITE_2 + '"/><stop offset="1" stop-color="' + WHITE_3 + '"/></linearGradient>' +
      '<linearGradient id="' + b + '" x1="0.15" y1="0" x2="0.85" y2="1">' +
        '<stop offset="0" stop-color="' + BLACK_1 + '"/><stop offset="0.45" stop-color="' + BLACK_2 + '"/><stop offset="1" stop-color="' + BLACK_3 + '"/></linearGradient>' +
      '<linearGradient id="' + wl + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + bl + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#ffffff" stop-opacity="0.35"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/></linearGradient>' +
      '</defs>';
    return '<svg viewBox="0 0 100 100" width="' + size + '" height="' + size + '" aria-hidden="true">' + defs +
      '<ellipse cx="50" cy="89" rx="18" ry="3.4" fill="#1a0f06" opacity="0.4"/>' +
      '<path d="' + (SHAPES[type] || SHAPES.p) + '" fill="url(#' + (white ? w : b) + ')" ' +
      'stroke="' + (white ? "#8b7a5c" : "#05060a") + '" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<path d="' + (SHAPES[type] || SHAPES.p) + '" fill="url(#' + (white ? wl : bl) + ')" opacity="0.55"/>' +
      '</svg>';
  }

  function render(state, animate) {
    var layer = el.querySelector("#ch-pieces");
    layer.innerHTML = "";
    var last = state.last;

    // تظليل النقلة الأخيرة
    var lm = el.querySelector("#ch-last");
    if (lm) {
      lm.innerHTML = "";
      if (last && last.from != null && last.from !== last.to) {
        [last.from, last.to].forEach(function (sq) {
          if (sq == null || sq < 0 || sq > 63) return;
          var p = sqXY(sq);
          var r = document.createElementNS("http://www.w3.org/2000/svg", "rect");
          r.setAttribute("x", String(p[0]));
          r.setAttribute("y", String(p[1]));
          r.setAttribute("width", String(SQ));
          r.setAttribute("height", String(SQ));
          r.setAttribute("fill", "#ffc53d");
          r.setAttribute("opacity", "0.28");
          lm.appendChild(r);
        });
      }
    }

    for (var i = 0; i < 64; i++) {
      var code = state.board[i];
      if (!code) continue;
      var p2 = sqXY(i);
      var node = pieceNode(code, p2[0], p2[1], SQ / 100);

      // أنيميشن النقلة الأخيرة
      if (animate && last && last.to === i && last.from != null && last.from !== last.to) {
        var from = sqXY(last.from);
        var sAnim = (SQ / 100) * (100 / 87.2) * 0.98;
        var ftx = from[0] + SQ / 2 - 50 * sAnim, fty = from[1] + SQ - 0.4 - 93.2 * sAnim;
        var ttx = p2[0] + SQ / 2 - 50 * sAnim, tty = p2[1] + SQ - 0.4 - 93.2 * sAnim;
        node.setAttribute("transform", "translate(" + ftx.toFixed(3) + "," + fty.toFixed(3) + ") scale(" + sAnim.toFixed(4) + ")");
        (function (n) {
          requestAnimationFrame(function () {
            requestAnimationFrame(function () {
              n.style.transition = "transform 0.22s ease-out";
              n.setAttribute("transform", "translate(" + ttx.toFixed(3) + "," + tty.toFixed(3) + ") scale(" + sAnim.toFixed(4) + ")");
            });
          });
        })(node);
      }

      layer.appendChild(node);
    }

    // كش: هالة حمرا تحت الملك
    if (last && last.check) {
      var kingSq = -1;
      var kingCode = state.turn === "w" ? "K" : "k";
      if (state.turn) {
        for (var q = 0; q < 64; q++) if (state.board[q] === kingCode) kingSq = q;
      }
      if (kingSq >= 0) {
        var kp = sqXY(kingSq);
        var c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        c.setAttribute("cx", String(kp[0] + SQ / 2));
        c.setAttribute("cy", String(kp[1] + SQ / 2));
        c.setAttribute("r", String(SQ * 0.46));
        c.setAttribute("fill", "#ff2d3f");
        c.setAttribute("opacity", "0.42");
        layer.insertBefore(c, layer.firstChild);
      }
    }

    // تلميحات
    var hints = el.querySelector("#ch-hints");
    hints.innerHTML = "";
    for (var m = 0; m < moves.length; m++) {
      var t = sqXY(moves[m].to);
      var c2 = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c2.setAttribute("cx", String(t[0] + SQ / 2));
      c2.setAttribute("cy", String(t[1] + SQ / 2));
      c2.setAttribute("r", state.board[moves[m].to] ? "17" : "6");
      c2.setAttribute("fill", state.board[moves[m].to] ? "none" : "#ffc53d");
      c2.setAttribute("stroke", "#ffc53d");
      c2.setAttribute("stroke-width", state.board[moves[m].to] ? "3" : "0");
      c2.setAttribute("opacity", "0.85");
      c2.setAttribute("class", "hint");
      hints.appendChild(c2);
    }

    if (selected >= 0) {
      var sp = sqXY(selected);
      var r2 = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      r2.setAttribute("x", String(sp[0] + 1));
      r2.setAttribute("y", String(sp[1] + 1));
      r2.setAttribute("width", String(SQ - 2));
      r2.setAttribute("height", String(SQ - 2));
      r2.setAttribute("fill", "#ffc53d");
      r2.setAttribute("fill-opacity", "0.18");
      r2.setAttribute("stroke", "#ffc53d");
      r2.setAttribute("stroke-width", "2.6");
      r2.setAttribute("rx", "4");
      hints.appendChild(r2);
    }

    lastBoard = state.board;
    lastMove = last || null;
  }

  function mount(container, state, color, pick, drop, skinArg) {
    el = container;
    pieceSkin = skinArg || null;
    myColor = color;
    onPick = pick;
    onDrop = drop;
    selected = -1;
    moves = [];
    el.innerHTML = buildSvg();
    render(state, false);

    el.querySelector("svg").addEventListener("click", function (e) {
      var rect = el.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var y = e.clientY - rect.top;
      var scale = SIZE / rect.width;
      var f = Math.floor((x * scale - PAD) / SQ);
      var r = Math.floor((y * scale - PAD) / SQ);
      if (f < 0 || f > 7 || r < 0 || r > 7) return;
      var idx = r * 8 + f;

      for (var i = 0; i < moves.length; i++) {
        if (moves[i].to === idx) {
          if (onDrop) onDrop(selected, idx, moves[i]);
          return;
        }
      }
      if (onPick) onPick(idx);
    });
  }

  function sync(state, animate) {
    if (!el) return;
    render(state, animate);
  }

  function setSelection(sq, list) {
    selected = sq;
    moves = list || [];
    if (el && lastBoard) render({ board: lastBoard, last: lastMove, turn: null }, false);
  }

  window.ChessBoard = {
    mount: mount,
    sync: sync,
    setSelection: setSelection,
    pieceSvg: pieceSvg
  };
})();
