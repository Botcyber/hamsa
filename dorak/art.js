/* دورك — نظام الشكل المشترك بين كل الألعاب.
   الألوان، الزهر، الشرارات، الكونفيتي، وتدرّجات القطع.
   كل حاجة SVG/CSS، مفيش صور خارجية ولا مكتبات. */
(function () {
  "use strict";

  var PALETTE = {
    board0: "#1a2440",
    board1: "#080e1a",
    cellTop: "#243252",
    cellBottom: "#16203a",
    gold1: "#ffd76a",
    gold2: "#ffab1f",
    goldInk: "#2a1c00",
    text: "#eef3ff",
    muted: "#93a2c4"
  };

  // ٤ ألوان اللاعبين: أساسي / فاتح / غامق
  var SEATS = [
    { base: "#ff5a5f", light: "#ffc2c4", dark: "#8f2430" },
    { base: "#3ddc97", light: "#b6f5e0", dark: "#127a56" },
    { base: "#ffc53d", light: "#fff0bf", dark: "#9a6400" },
    { base: "#4d8dff", light: "#c3d7ff", dark: "#1e458f" }
  ];

  var DICE_FACES = {
    1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]
  };

  /* مكعب isometric: وش أمامي بالنقط + وش فوق أفتح + وش جنب أغمق */
  var diceSeq = 0;

  function diceSvg(v, skin) {
    diceSeq++;
    var U = "dz" + diceSeq;
    var sk = skin || {};
    var cTop = sk.top || "#ffffff", cFront = sk.front || "#fdfefe", cSide = sk.side || "#c9d5ea";
    var cTop2 = sk.top || "#eef4fc", cFront2 = sk.side || "#dbe4f5", cSide2 = sk.side || "#a7b7d6";
    var on = DICE_FACES[v] || DICE_FACES[6];
    var pips = "";
    for (var i = 0; i < 9; i++) {
      if (on.indexOf(i) < 0) continue;
      var c = i % 3, r = Math.floor(i / 3);
      var cx = 13 + c * 11, cy = 21 + r * 11;
      pips += '<circle cx="' + cx + '" cy="' + cy + '" r="2.7" fill="#1b2438"/>' +
              '<circle cx="' + cx + '" cy="' + (cy - 0.6) + '" r="1" fill="#5a6a8f" opacity="0.35"/>';
    }
    return '<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="' + U + 'Top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + cTop + '"/><stop offset="1" stop-color="' + cTop2 + '"/></linearGradient>' +
        '<linearGradient id="' + U + 'Side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + cSide + '"/><stop offset="1" stop-color="' + cSide2 + '"/></linearGradient>' +
        '<linearGradient id="' + U + 'Front" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="' + cFront + '"/><stop offset="1" stop-color="' + cFront2 + '"/></linearGradient>' +
      '</defs>' +
      '<path d="M7 15 L19 4 L54 4 L42 15 Z" fill="url(#' + U + 'Top)"/>' +
      '<path d="M42 15 L54 4 L54 39 L42 50 Z" fill="url(#' + U + 'Side)"/>' +
      '<rect x="7" y="15" width="35" height="35" rx="8" fill="url(#' + U + 'Front)"/>' +
      pips +
      '<rect x="7" y="15" width="35" height="35" rx="8" fill="none" stroke="#0b1224" stroke-opacity="0.12"/>' +
      '</svg>';
  }

  /* شرارات عند الأكل */
  function sparks(container, x, y, color) {
    if (!container) return;
    var layer = container.querySelector("#ludo-tokens") || container;
    for (var i = 0; i < 6; i++) {
      var c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      var a = (Math.PI * 2 * i) / 6;
      c.setAttribute("cx", x);
      c.setAttribute("cy", y);
      c.setAttribute("r", 2.4);
      c.setAttribute("fill", color || "#fff");
      c.setAttribute("class", "spark");
      layer.appendChild(c);
      (function (node, ang) {
        var t0 = Date.now();
        function frame() {
          var t = Math.min(1, (Date.now() - t0) / 420);
          node.setAttribute("cx", x + Math.cos(ang) * 16 * t);
          node.setAttribute("cy", y + Math.sin(ang) * 16 * t - 6 * t);
          node.setAttribute("opacity", String(1 - t));
          if (t < 1) requestAnimationFrame(frame);
          else if (node.parentNode) node.parentNode.removeChild(node);
        }
        requestAnimationFrame(frame);
      })(c, a);
    }
  }

  /* كونفيتي عند الفوز */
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

  /* تدرّج قطعة: فاتح في النص، غامق على الأطراف */
  function pieceGradient(id, seatIndex) {
    var s = SEATS[seatIndex % 4];
    return '<linearGradient id="' + id + '" x1="0.25" y1="0" x2="0.75" y2="1">' +
           '<stop offset="0" stop-color="' + s.light + '"/>' +
           '<stop offset="0.45" stop-color="' + s.base + '"/>' +
           '<stop offset="1" stop-color="' + s.dark + '"/></linearGradient>';
  }


  /* --------------------------------------------------------- صور الألعاب
     كل لعبة ليها صورة مصغّرة لبوردها الحقيقي (SVG) — مش أيقونة مسطحة. */

  var VB = '0 0 160 110';

  function defs(id, stops, x1, y1, x2, y2) {
    var s = '<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">';
    for (var i = 0; i < stops.length; i++) s += '<stop offset="' + stops[i][0] + '" stop-color="' + stops[i][1] + '"/>';
    return s + '</linearGradient>';
  }

  function cardChess() {
    var s = '<svg viewBox="' + VB + '" xmlns="http://www.w3.org/2000/svg">';
    s += '<defs>' + defs('cf', [[0, '#7c5128'], [0.5, '#5c3a1c'], [1, '#3a2411']], 0, 0, 0.3, 1);
    s += defs('cw', [[0, '#ffffff'], [0.45, '#f3ead9'], [1, '#c9b998']], 0.15, 0, 0.85, 1);
    s += defs('cb', [[0, '#43464f'], [0.45, '#23262e'], [1, '#0b0c10']], 0.15, 0, 0.85, 1) + '</defs>';
    s += '<rect width="160" height="110" fill="#0b1220"/>';
    s += '<rect x="28" y="5" width="104" height="100" rx="8" fill="url(#cf)"/>';
    var x0 = 34, y0 = 11, q = 11.5;
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
      var light = (r + c) % 2 === 0;
      s += '<rect x="' + (x0 + c * q) + '" y="' + (y0 + r * q) + '" width="' + q + '" height="' + q + '" fill="' +
           (light ? '#f2e0c2' : '#b07a4f') + '"/>';
    }
    function pawn(cx, cy, white) {
      var f = white ? 'url(#cw)' : 'url(#cb)';
      var st = white ? '#8b7a5c' : '#05060a';
      var g = '<ellipse cx="' + cx + '" cy="' + (cy + 6.4) + '" rx="6" ry="1.9" fill="#1a0f06" opacity="0.4"/>';
      g += '<path d="M' + (cx - 4.6) + ' ' + (cy + 5.6) + ' h9.2 l-1.5 -6.6 h-6.2 z" fill="' + f + '" stroke="' + st + '" stroke-width="0.7" stroke-linejoin="round"/>';
      g += '<circle cx="' + cx + '" cy="' + (cy - 3.4) + '" r="3.9" fill="' + f + '" stroke="' + st + '" stroke-width="0.7"/>';
      g += '<ellipse cx="' + (cx - 1.3) + '" cy="' + (cy - 4.8) + '" rx="1.4" ry="1.7" fill="#fff" opacity="' + (white ? 0.85 : 0.28) + '"/>';
      return g;
    }
    function king(cx, cy, white) {
      var f = white ? 'url(#cw)' : 'url(#cb)';
      var st = white ? '#8b7a5c' : '#05060a';
      var g = '<ellipse cx="' + cx + '" cy="' + (cy + 7) + '" rx="6.4" ry="2" fill="#1a0f06" opacity="0.42"/>';
      g += '<path d="M' + (cx - 5) + ' ' + (cy + 6.2) + ' h10 l-1.4 -5 h-7.2 z" fill="' + f + '" stroke="' + st + '" stroke-width="0.7" stroke-linejoin="round"/>';
      g += '<path d="M' + (cx - 3.6) + ' ' + (cy + 1) + ' c3.6 -1.6 7.2 -1.6 7.2 0 c0 2.2 -1.4 3.6 -1.4 5.2 h-4.4 c0 -1.6 -1.4 -3 -1.4 -5.2 z" fill="' + f + '" stroke="' + st + '" stroke-width="0.7"/>';
      g += '<path d="M' + (cx - 0.9) + ' ' + (cy - 5.6) + ' h1.8 v2 h2 v1.8 h-2 v2 h-1.8 v-2 h-2 v-1.8 h2 z" fill="' + f + '" stroke="' + st + '" stroke-width="0.6"/>';
      g += '<ellipse cx="' + (cx - 1.5) + '" cy="' + (cy - 0.4) + '" rx="1.3" ry="2" fill="#fff" opacity="' + (white ? 0.7 : 0.22) + '"/>';
      return g;
    }
    s += pawn(57.5, 74, true);
    s += pawn(80.5, 74, true);
    s += pawn(57.5, 40, false);
    s += king(103.5, 28, false);
    s += '</svg>';
    return s;
  }


  function cardLudo() {
    var s = '<svg viewBox="' + VB + '" xmlns="http://www.w3.org/2000/svg">';
    s += '<rect width="160" height="110" fill="#0b1220"/>';
    s += '<rect x="31" y="5" width="98" height="100" rx="8" fill="#e9e2d2" stroke="#cfc7b4" stroke-width="1"/>';
    var C = ['#ef4b5b', '#2fbf7a', '#f5b820', '#3a7bf0'];
    var x0 = 32, y0 = 6, q = 6.4;
    function gx(c) { return x0 + c * q; }
    function gy(r) { return y0 + r * q; }

    // البيوت الأربعة
    var homes = [[0, 0, 0], [9, 0, 1], [9, 9, 2], [0, 9, 3]];
    for (var h = 0; h < 4; h++) {
      var hc = homes[h][0], hr = homes[h][1], col = C[homes[h][2]];
      s += '<rect x="' + gx(hc) + '" y="' + gy(hr) + '" width="' + (6 * q) + '" height="' + (6 * q) + '" fill="' + col + '"/>';
      s += '<rect x="' + (gx(hc) + q * 0.9) + '" y="' + (gy(hr) + q * 0.9) + '" width="' + (4.2 * q) + '" height="' + (4.2 * q) + '" rx="2" fill="#fff"/>';
      var pts = [[1.75, 1.75], [4.25, 1.75], [1.75, 4.25], [4.25, 4.25]];
      for (var k = 0; k < 4; k++) {
        s += '<circle cx="' + (gx(hc) + pts[k][0] * q) + '" cy="' + (gy(hr) + pts[k][1] * q) + '" r="' + (q * 0.5) + '" fill="' + col + '" stroke="#ffffff" stroke-width="0.5"/>';
      }
    }

    // خلايا المسار المتقاطع
    var STARTS = { '1,6': 0, '8,1': 1, '8,13': 2, '1,8': 3 };
    var HOME_COL = { '1,7': 0, '2,7': 0, '3,7': 0, '4,7': 0, '5,7': 0,
                     '7,1': 1, '7,2': 1, '7,3': 1, '7,4': 1, '7,5': 1,
                     '13,7': 2, '12,7': 2, '11,7': 2, '10,7': 2, '9,7': 2,
                     '7,13': 3, '7,12': 3, '7,11': 3, '7,10': 3, '7,9': 3 };
    for (var c = 0; c < 15; c++) for (var r = 0; r < 15; r++) {
      var inArm = (c >= 6 && c <= 8) || (r >= 6 && r <= 8);
      if (!inArm) continue;
      if (c >= 6 && c <= 8 && r >= 6 && r <= 8) continue; // المركز
      var key = c + ',' + r;
      var fill = '#ffffff';
      if (STARTS[key] !== undefined) fill = C[STARTS[key]];
      else if (HOME_COL[key] !== undefined) fill = C[HOME_COL[key]];
      s += '<rect x="' + (gx(c) + 0.35) + '" y="' + (gy(r) + 0.35) + '" width="' + (q - 0.7) + '" height="' + (q - 0.7) +
           '" fill="' + fill + '" stroke="#b8b0a0" stroke-width="0.55"/>';
    }

    // المركز
    var cx = gx(7.5), cy = gy(7.5);
    s += '<path d="M' + gx(6) + ' ' + gy(6) + ' L' + gx(9) + ' ' + gy(6) + ' L' + cx + ' ' + cy + ' Z" fill="' + C[1] + '"/>';
    s += '<path d="M' + gx(9) + ' ' + gy(6) + ' L' + gx(9) + ' ' + gy(9) + ' L' + cx + ' ' + cy + ' Z" fill="' + C[2] + '"/>';
    s += '<path d="M' + gx(9) + ' ' + gy(9) + ' L' + gx(6) + ' ' + gy(9) + ' L' + cx + ' ' + cy + ' Z" fill="' + C[3] + '"/>';
    s += '<path d="M' + gx(6) + ' ' + gy(9) + ' L' + gx(6) + ' ' + gy(6) + ' L' + cx + ' ' + cy + ' Z" fill="' + C[0] + '"/>';

    // قطع
    var tok = [[1, 6, 0], [8, 1, 1], [8, 13, 2], [1, 8, 3], [3, 7, 0], [7, 3, 1]];
    for (var t = 0; t < tok.length; t++) {
      var tx = gx(tok[t][0] + 0.5), ty = gy(tok[t][1] + 0.5);
      s += '<ellipse cx="' + tx + '" cy="' + (ty + 2.4) + '" rx="2.6" ry="0.9" fill="#000" opacity="0.28"/>';
      s += '<circle cx="' + tx + '" cy="' + ty + '" r="2.7" fill="' + C[tok[t][2]] + '"/>';
      s += '<circle cx="' + (tx - 0.8) + '" cy="' + (ty - 0.9) + '" r="0.9" fill="#fff" opacity="0.6"/>';
    }
    s += '</svg>';
    return s;
  }


  function cardDomino() {
    var s = '<svg viewBox="' + VB + '" xmlns="http://www.w3.org/2000/svg">';
    s += '<defs>' + defs('dfelt', [[0, '#1a6a47'], [1, '#0a3a26']], 0, 0, 0.4, 1);
    s += defs('divory', [[0, '#fffdf6'], [0.55, '#f3e9d4'], [1, '#d9c9a8']], 0.1, 0, 0.9, 1) + '</defs>';
    s += '<rect width="160" height="110" fill="#0b1220"/>';
    s += '<rect x="10" y="8" width="140" height="94" rx="12" fill="url(#dfelt)"/>';
    s += '<rect x="11.5" y="9.5" width="137" height="91" rx="11" fill="none" stroke="#fff" stroke-opacity="0.12"/>';
    function tile(x, y, w, h, a, b, vert) {
      var g = '<rect x="' + (x + 1) + '" y="' + (y + 2) + '" width="' + w + '" height="' + h + '" rx="4" fill="#04170f" opacity="0.45"/>';
      g += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="4" fill="url(#divory)" stroke="#a08c64" stroke-width="0.9"/>';
      var P = { 0: [], 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] };
      function pips(cx, cy, ww, hh, v) {
        var out = '', L = P[v] || [];
        for (var i = 0; i < L.length; i++) {
          out += '<circle cx="' + (cx + 0.24 * ww + L[i][0] * 0.26 * ww) + '" cy="' + (cy + 0.24 * hh + L[i][1] * 0.26 * hh) +
                 '" r="' + Math.max(1.3, Math.min(ww, hh) * 0.07) + '" fill="#2a2114"/>';
        }
        return out;
      }
      if (vert) {
        g += '<line x1="' + (x + 3) + '" y1="' + (y + h / 2) + '" x2="' + (x + w - 3) + '" y2="' + (y + h / 2) + '" stroke="#a08c64" stroke-width="1"/>';
        g += pips(x, y, w, h / 2, a) + pips(x, y + h / 2, w, h / 2, b);
      } else {
        g += '<line x1="' + (x + w / 2) + '" y1="' + (y + 3) + '" x2="' + (x + w / 2) + '" y2="' + (y + h - 3) + '" stroke="#a08c64" stroke-width="1"/>';
        g += pips(x, y, w / 2, h, a) + pips(x + w / 2, y, w / 2, h, b);
      }
      return g;
    }
    s += '<g transform="rotate(-9 80 55)">' + tile(24, 20, 48, 26, 5, 3, false) + '</g>';
    s += '<g transform="rotate(7 80 55)">' + tile(66, 42, 26, 48, 2, 6, true) + '</g>';
    s += '<g transform="rotate(-3 80 55)">' + tile(100, 26, 48, 26, 4, 4, false) + '</g>';
    s += '</svg>';
    return s;
  }

  function cardBackgammon() {
    var s = '<svg viewBox="' + VB + '" xmlns="http://www.w3.org/2000/svg">';
    s += '<defs>' + defs('bgwood', [[0, '#8a5a2b'], [1, '#4a2c12']], 0, 0, 0.3, 1);
    s += defs('bgfelt', [[0, '#2a5c8a'], [1, '#123c60']], 0, 0, 0, 1) + '</defs>';
    s += '<rect width="160" height="110" fill="#0b1220"/>';
    s += '<rect x="26" y="6" width="108" height="98" rx="8" fill="url(#bgwood)"/>';
    s += '<rect x="32" y="12" width="96" height="86" rx="4" fill="url(#bgfelt)"/>';
    var i, x;
    for (i = 0; i < 6; i++) {
      x = 33 + i * 16;
      s += '<path d="M' + x + ' 13 L' + (x + 7.5) + ' 34 L' + (x + 15) + ' 13 Z" fill="' + (i % 2 ? '#d8c39a' : '#b8342f') + '" opacity="0.92"/>';
      s += '<path d="M' + x + ' 97 L' + (x + 7.5) + ' 76 L' + (x + 15) + ' 97 Z" fill="' + (i % 2 ? '#b8342f' : '#d8c39a') + '" opacity="0.92"/>';
    }
    s += '<rect x="79" y="12" width="2.4" height="86" fill="#0d2c46" opacity="0.8"/>';
    var ch = [[40, 22, '#f6efe0'], [40, 32, '#f6efe0'], [40, 42, '#f6efe0'], [56, 22, '#2b2b33'], [72, 22, '#2b2b33'],
              [104, 88, '#f6efe0'], [104, 78, '#f6efe0'], [120, 88, '#2b2b33']];
    for (i = 0; i < ch.length; i++) {
      s += '<ellipse cx="' + ch[i][0] + '" cy="' + (ch[i][1] + 2.6) + '" rx="6.4" ry="2.2" fill="#000" opacity="0.35"/>';
      s += '<circle cx="' + ch[i][0] + '" cy="' + ch[i][1] + '" r="6.2" fill="' + ch[i][2] + '" stroke="#00000055" stroke-width="0.7"/>';
      s += '<circle cx="' + (ch[i][0] - 1.6) + '" cy="' + (ch[i][1] - 1.8) + '" r="2" fill="#fff" opacity="0.45"/>';
    }
    s += '</svg>';
    return s;
  }

  function cardBilliards() {
    var s = '<svg viewBox="' + VB + '" xmlns="http://www.w3.org/2000/svg">';
    s += '<defs>' + defs('blfelt', [[0, '#1f7a52'], [1, '#0b3f29']], 0, 0, 0.4, 1) + '</defs>';
    s += '<rect width="160" height="110" fill="#0b1220"/>';
    s += '<rect x="8" y="6" width="144" height="98" rx="10" fill="#5a3a1c"/>';
    s += '<rect x="14" y="12" width="132" height="86" rx="6" fill="url(#blfelt)"/>';
    var holes = [[22, 20], [80, 16], [138, 20], [22, 90], [80, 94], [138, 90]];
    for (var i = 0; i < holes.length; i++) {
      s += '<circle cx="' + holes[i][0] + '" cy="' + holes[i][1] + '" r="4.6" fill="#06120c"/>';
    }
    function ball(x, y, r, col, num, stripe) {
      var g = '<ellipse cx="' + x + '" cy="' + (y + r * 0.85) + '" rx="' + (r * 0.95) + '" ry="' + (r * 0.36) + '" fill="#03150d" opacity="0.5"/>';
      g += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + col + '"/>';
      if (stripe) g += '<path d="M' + (x - r) + ' ' + y + ' a' + r + ' ' + r + ' 0 0 1 ' + (2 * r) + ' 0" fill="#fff" opacity="0.9"/>';
      if (num) g += '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.46) + '" fill="#fff"/><text x="' + x + '" y="' + (y + r * 0.28) + '" font-size="' + (r * 0.72) + '" font-weight="bold" text-anchor="middle" fill="#111" font-family="sans-serif">' + num + '</text>';
      g += '<circle cx="' + (x - r * 0.32) + '" cy="' + (y - r * 0.36) + '" r="' + (r * 0.3) + '" fill="#fff" opacity="0.65"/>';
      return g;
    }
    s += ball(52, 56, 11, '#f6f6f2', 0, false);
    s += ball(84, 44, 11, '#f2c400', 1, false);
    s += ball(96, 62, 11, '#1b1b1b', 8, false);
    s += ball(112, 48, 11, '#c0392b', 0, true);
    s += '<rect x="128" y="70" width="26" height="3.4" rx="1.7" transform="rotate(-24 141 72)" fill="#e8d9b0"/>';
    s += '</svg>';
    return s;
  }

  function card(key) {
    if (key === 'chess') return cardChess();
    if (key === 'ludo') return cardLudo();
    if (key === 'domino') return cardDomino();
    if (key === 'backgammon') return cardBackgammon();
    if (key === 'billiards') return cardBilliards();
    return '';
  }

  window.DorakArt = {
    palette: PALETTE,
    seats: SEATS,
    diceSvg: diceSvg,
    sparks: sparks,
    confetti: confetti,
    pieceGradient: pieceGradient,
    card: card
  };
})();
