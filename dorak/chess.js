/* دورك — بورد الشطرنج. الحالة من السيرفر، إحنا بنعرض ونبعت النقلات. */
(function () {
  "use strict";

  var SQ = 40;              // مقاس الخلية
  var BOARD = SQ * 8;       // 320
  var PAD = 14;             // هامش للإحداثيات
  var SIZE = BOARD + PAD * 2;

  var LIGHT = "#e8eef8";
  var DARK = "#8ea3c4";
  var WHITE_FILL = "#f7fafd";
  var WHITE_DARK = "#c3cedd";
  var BLACK_FILL = "#2b3448";
  var BLACK_LIGHT = "#4d5b76";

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
  var myColor = null;
  var onPick = null;
  var onDrop = null;
  var selected = -1;
  var moves = [];
  var lastBoard = null;

  function fileOf(i) { return i % 8; }
  function rankOf(i) { return Math.floor(i / 8); }

  function sqXY(i) {
    return [PAD + fileOf(i) * SQ, PAD + rankOf(i) * SQ];
  }

  function buildSvg() {
    var s = [];
    s.push('<svg viewBox="0 0 ' + SIZE + ' ' + SIZE + '" class="chess-svg" xmlns="http://www.w3.org/2000/svg">');
    s.push('<defs>' +
      '<linearGradient id="cw" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="' + WHITE_FILL + '"/><stop offset="1" stop-color="' + WHITE_DARK + '"/></linearGradient>' +
      '<linearGradient id="cb" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="' + BLACK_LIGHT + '"/><stop offset="1" stop-color="' + BLACK_FILL + '"/></linearGradient>' +
      '<linearGradient id="frame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#243252"/><stop offset="1" stop-color="#111a2e"/></linearGradient>' +
      '</defs>');
    s.push('<rect x="0" y="0" width="' + SIZE + '" height="' + SIZE + '" rx="16" fill="url(#frame)"/>');

    for (var i = 0; i < 64; i++) {
      var p = sqXY(i);
      var light = (fileOf(i) + rankOf(i)) % 2 === 0;
      s.push('<rect x="' + p[0] + '" y="' + p[1] + '" width="' + SQ + '" height="' + SQ +
             '" fill="' + (light ? LIGHT : DARK) + '"/>');
    }

    // إحداثيات
    for (var f = 0; f < 8; f++) {
      s.push('<text x="' + (PAD + f * SQ + SQ / 2) + '" y="' + (SIZE - 3) +
             '" font-size="9" text-anchor="middle" fill="#93a2c4" font-family="sans-serif">' + "abcdefgh"[f] + '</text>');
      s.push('<text x="' + (PAD / 2) + '" y="' + (PAD + f * SQ + SQ / 2 + 3) +
             '" font-size="9" text-anchor="middle" fill="#93a2c4" font-family="sans-serif">' + (8 - f) + '</text>');
    }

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

    var shadow = document.createElementNS(NS, "ellipse");
    shadow.setAttribute("cx", "50");
    shadow.setAttribute("cy", "90");
    shadow.setAttribute("rx", "17");
    shadow.setAttribute("ry", "3.2");
    shadow.setAttribute("fill", "#05090f");
    shadow.setAttribute("opacity", "0.42");
    g.appendChild(shadow);

    var path = document.createElementNS(NS, "path");
    path.setAttribute("d", SHAPES[type] || SHAPES.p);
    path.setAttribute("fill", white ? "url(#cw)" : "url(#cb)");
    path.setAttribute("stroke", white ? "#5a6a8f" : "#0a1020");
    path.setAttribute("stroke-width", "2");
    path.setAttribute("stroke-opacity", white ? "0.45" : "0.7");
    g.appendChild(path);

    var gloss = document.createElementNS(NS, "ellipse");
    gloss.setAttribute("cx", "42");
    gloss.setAttribute("cy", white ? "34" : "30");
    gloss.setAttribute("rx", "7");
    gloss.setAttribute("ry", "10");
    gloss.setAttribute("fill", "#ffffff");
    gloss.setAttribute("opacity", white ? "0.55" : "0.16");
    g.appendChild(gloss);

    var k = scale || (SQ / 100);
    // صندوق رسم القطع من y=6 لـ y=93.2 — نوسّطه ونملأ المربع بيه
    var s = k * (100 / 87.2) * 0.98;
    var tx = x + SQ / 2 - 50 * s;
    var ty = y + SQ - 0.4 - 93.2 * s;
    g.setAttribute("transform", "translate(" + tx.toFixed(3) + "," + ty.toFixed(3) + ") scale(" + s.toFixed(4) + ")");
    return g;
  }

  var svgSeq = 0;

  // قطعة لوحدها في SVG صغير (لاختيار الترقية)
  function pieceSvg(type, white, size) {
    svgSeq++;
    var w = "gw" + svgSeq, b = "gb" + svgSeq;
    var defs = '<defs>' +
      '<linearGradient id="' + w + '" x1="0.2" y1="0" x2="0.8" y2="1">' +
        '<stop offset="0" stop-color="' + WHITE_FILL + '"/><stop offset="1" stop-color="' + WHITE_DARK + '"/></linearGradient>' +
      '<linearGradient id="' + b + '" x1="0.2" y1="0" x2="0.8" y2="1">' +
        '<stop offset="0" stop-color="' + BLACK_LIGHT + '"/><stop offset="1" stop-color="' + BLACK_FILL + '"/></linearGradient>' +
      '</defs>';
    return '<svg viewBox="0 0 100 100" width="' + size + '" height="' + size + '" aria-hidden="true">' + defs +
      '<ellipse cx="50" cy="90" rx="15" ry="2.6" fill="#05090f" opacity="0.45"/>' +
      '<path d="' + (SHAPES[type] || SHAPES.p) + '" fill="url(#' + (white ? w : b) + ')" ' +
      'stroke="' + (white ? "#5a6a8f" : "#0a1020") + '" stroke-width="2" ' +
      'stroke-opacity="' + (white ? "0.45" : "0.7") + '"/>' +
      '</svg>';
  }

  function render(state, animate) {
    var layer = el.querySelector("#ch-pieces");
    layer.innerHTML = "";
    var last = state.last;

    for (var i = 0; i < 64; i++) {
      var code = state.board[i];
      if (!code) continue;
      var p = sqXY(i);
      var node = pieceNode(code, p[0], p[1], SQ / 100);

      // أنيميشن النقلة الأخيرة
      if (animate && last && last.to === i && last.from != null && last.from !== last.to) {
        var from = sqXY(last.from);
        var sAnim = (SQ / 100) * (100 / 87.2) * 0.98;
        var ftx = from[0] + SQ / 2 - 50 * sAnim, fty = from[1] + SQ - 0.4 - 93.2 * sAnim;
        var ttx = p[0] + SQ / 2 - 50 * sAnim, tty = p[1] + SQ - 0.4 - 93.2 * sAnim;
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

    // تلميحات
    var hints = el.querySelector("#ch-hints");
    hints.innerHTML = "";
    for (var m = 0; m < moves.length; m++) {
      var t = sqXY(moves[m].to);
      var c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("cx", String(t[0] + SQ / 2));
      c.setAttribute("cy", String(t[1] + SQ / 2));
      c.setAttribute("r", state.board[moves[m].to] ? "17" : "6");
      c.setAttribute("fill", state.board[moves[m].to] ? "none" : "#ffc53d");
      c.setAttribute("stroke", "#ffc53d");
      c.setAttribute("stroke-width", state.board[moves[m].to] ? "3" : "0");
      c.setAttribute("opacity", "0.85");
      c.setAttribute("class", "hint");
      hints.appendChild(c);
    }

    if (selected >= 0) {
      var sp = sqXY(selected);
      var r = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      r.setAttribute("x", String(sp[0] + 1));
      r.setAttribute("y", String(sp[1] + 1));
      r.setAttribute("width", String(SQ - 2));
      r.setAttribute("height", String(SQ - 2));
      r.setAttribute("fill", "none");
      r.setAttribute("stroke", "#ffc53d");
      r.setAttribute("stroke-width", "3");
      r.setAttribute("rx", "4");
      hints.appendChild(r);
    }

    lastBoard = state.board;
  }

  function mount(container, state, color, pick, drop) {
    el = container;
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
    if (el && lastBoard) render({ board: lastBoard, last: null }, false);
  }

  window.ChessBoard = {
    mount: mount,
    sync: sync,
    setSelection: setSelection,
    pieceSvg: pieceSvg
  };
})();
