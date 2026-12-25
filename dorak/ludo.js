/* دورك — بورد الليدّو (رسم + حركة). الحالة بتيجي من السيرفر، إحنا بنعرضها بس. */
(function () {
  "use strict";

  var CELL = 20;
  var SIZE = 15 * CELL; // 300

  var TRACK = [
    [1,6],[2,6],[3,6],[4,6],[5,6],
    [6,5],[6,4],[6,3],[6,2],[6,1],[6,0],
    [7,0],[8,0],
    [8,1],[8,2],[8,3],[8,4],[8,5],
    [9,6],[10,6],[11,6],[12,6],[13,6],[14,6],
    [14,7],[14,8],
    [13,8],[12,8],[11,8],[10,8],[9,8],
    [8,9],[8,10],[8,11],[8,12],[8,13],[8,14],
    [7,14],[6,14],
    [6,13],[6,12],[6,11],[6,10],[6,9],
    [5,8],[4,8],[3,8],[2,8],[1,8],[0,8],
    [0,7],[0,6]
  ];

  var SAFE = [0, 8, 13, 21, 26, 34, 39, 47];

  var HOME = [
    [[1,7],[2,7],[3,7],[4,7],[5,7]],
    [[7,1],[7,2],[7,3],[7,4],[7,5]],
    [[13,7],[12,7],[11,7],[10,7],[9,7]],
    [[7,13],[7,12],[7,11],[7,10],[7,9]]
  ];

  var BASE = [
    [[1.7,1.7],[4,1.7],[1.7,4],[4,4]],
    [[10.7,1.7],[13,1.7],[10.7,4],[13,4]],
    [[10.7,10.7],[13,10.7],[10.7,13],[13,13]],
    [[1.7,10.7],[4,10.7],[1.7,13],[4,13]]
  ];

  var BASE_ORIGIN = [[0,0],[9,0],[9,9],[0,9]];

  var COLORS = ["#ff5a5f", "#3ddc97", "#ffc53d", "#4d8dff"];
  var DARKS  = ["#8f2430", "#127a56", "#9a6400", "#1e458f"];
  var LIGHTS = ["#ffc2c4", "#b6f5e0", "#fff0bf", "#c3d7ff"];

  function px(c, r) { return [c * CELL + CELL / 2, r * CELL + CELL / 2]; }

  function cellXY(seat, steps) {
    if (steps < 0) return null;
    if (steps <= 50) {
      var idx = (seat * 13 + steps) % 52;
      return px(TRACK[idx][0], TRACK[idx][1]);
    }
    if (steps <= 55) {
      var h = HOME[seat][steps - 51];
      return px(h[0], h[1]);
    }
    return px(7, 7);
  }

  function baseXY(seat, i) {
    var b = BASE[seat][i];
    return px(b[0], b[1]);
  }

  function starPath(cx, cy, r) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var rad = (i % 2 === 0) ? r : r * 0.44;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      pts.push((cx + rad * Math.cos(a)).toFixed(1) + "," + (cy + rad * Math.sin(a)).toFixed(1));
    }
    return "M" + pts.join(" L") + " Z";
  }

  function buildSvg() {
    var s = [];
    s.push('<svg viewBox="0 0 ' + SIZE + ' ' + SIZE + '" class="ludo-svg" xmlns="http://www.w3.org/2000/svg">');

    s.push('<defs>');
    s.push('<linearGradient id="frameG" x1="0" y1="0" x2="0.4" y2="1">' +
           '<stop offset="0" stop-color="#3a2a1a"/><stop offset="0.5" stop-color="#22170d"/><stop offset="1" stop-color="#120c06"/></linearGradient>');
    s.push('<linearGradient id="boardG" x1="0" y1="0" x2="0.2" y2="1">' +
           '<stop offset="0" stop-color="#fbf7ec"/><stop offset="1" stop-color="#efe7d4"/></linearGradient>');
    s.push('<radialGradient id="cellShine" cx="30%" cy="20%" r="80%">' +
           '<stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f3ecdc"/></radialGradient>');
    for (var d = 0; d < 4; d++) {
      s.push('<linearGradient id="pc' + d + '" x1="0.25" y1="0" x2="0.75" y2="1">' +
             '<stop offset="0" stop-color="' + LIGHTS[d] + '"/>' +
             '<stop offset="0.42" stop-color="' + COLORS[d] + '"/>' +
             '<stop offset="1" stop-color="' + DARKS[d] + '"/></linearGradient>');
      s.push('<linearGradient id="hm' + d + '" x1="0" y1="0" x2="0.3" y2="1">' +
             '<stop offset="0" stop-color="' + COLORS[d] + '"/>' +
             '<stop offset="1" stop-color="' + DARKS[d] + '"/></linearGradient>');
    }
    s.push('</defs>');

    // إطار خشبي + سطح البورد
    s.push('<rect x="0" y="0" width="' + SIZE + '" height="' + SIZE + '" rx="18" fill="url(#frameG)"/>');
    s.push('<rect x="5" y="5" width="' + (SIZE - 10) + '" height="' + (SIZE - 10) + '" rx="14" fill="url(#boardG)"/>');
    s.push('<rect x="5.5" y="5.5" width="' + (SIZE - 11) + '" height="' + (SIZE - 11) + '" rx="13.5" fill="none" stroke="#000" stroke-opacity="0.18"/>');

    // البيوت الأربعة
    for (var b = 0; b < 4; b++) {
      var ox = BASE_ORIGIN[b][0] * CELL, oy = BASE_ORIGIN[b][1] * CELL;
      var w = 6 * CELL;
      s.push('<rect x="' + (ox + 1) + '" y="' + (oy + 1) + '" width="' + (w - 2) + '" height="' + (w - 2) +
             '" rx="13" fill="url(#hm' + b + ')"/>');
      s.push('<rect x="' + (ox + CELL) + '" y="' + (oy + CELL) + '" width="' + (4 * CELL) + '" height="' + (4 * CELL) +
             '" rx="9" fill="#fffdf7"/>');
      for (var k = 0; k < 4; k++) {
        var p = px(BASE[b][k][0], BASE[b][k][1]);
        s.push('<circle cx="' + p[0] + '" cy="' + p[1] + '" r="7.4" fill="' + COLORS[b] + '" opacity="0.16"/>');
        s.push('<circle cx="' + p[0] + '" cy="' + p[1] + '" r="6.4" fill="none" stroke="' + COLORS[b] + '" stroke-width="1.3" stroke-opacity="0.55"/>');
      }
    }

    // خلايا المسار
    for (var i = 0; i < TRACK.length; i++) {
      var t = TRACK[i];
      var x = t[0] * CELL, y = t[1] * CELL;
      var isStart = (i % 13 === 0);
      var seat = i / 13;

      if (isStart) {
        s.push('<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (CELL - 2) + '" height="' + (CELL - 2) +
               '" rx="4" fill="url(#hm' + seat + ')"/>');
        s.push('<path d="' + starPath(x + CELL / 2, y + CELL / 2, 5.4) + '" fill="#ffffff" opacity="0.9"/>');
      } else {
        s.push('<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (CELL - 2) + '" height="' + (CELL - 2) +
               '" rx="4" fill="url(#cellShine)" stroke="#cfc5b0" stroke-width="0.9"/>');
        if (SAFE.indexOf(i) >= 0) {
          s.push('<path d="' + starPath(x + CELL / 2, y + CELL / 2, 5.6) + '" fill="#b3a892" opacity="0.75"/>');
        }
      }
    }

    // مدرج البيت (الخلايا الملونة المؤدية للمركز)
    for (var hm = 0; hm < 4; hm++) {
      for (var j = 0; j < 5; j++) {
        var c = HOME[hm][j];
        s.push('<rect x="' + (c[0] * CELL + 1) + '" y="' + (c[1] * CELL + 1) + '" width="' + (CELL - 2) +
               '" height="' + (CELL - 2) + '" rx="4" fill="url(#hm' + hm + ')"/>');
        s.push('<rect x="' + (c[0] * CELL + 1.6) + '" y="' + (c[1] * CELL + 1.6) + '" width="' + (CELL - 3.2) +
               '" height="1.1" rx="0.5" fill="#ffffff" opacity="0.28"/>');
      }
    }

    // المركز: ٤ مثلثات
    var c0 = 6 * CELL, c1 = 9 * CELL, cx = 7.5 * CELL, cy = 7.5 * CELL;
    s.push('<rect x="' + c0 + '" y="' + c0 + '" width="' + (3 * CELL) + '" height="' + (3 * CELL) + '" fill="#fffdf7"/>');
    s.push('<path d="M' + c0 + ' ' + c0 + ' L' + c1 + ' ' + c0 + ' L' + cx + ' ' + cy + ' Z" fill="' + COLORS[1] + '"/>');
    s.push('<path d="M' + c1 + ' ' + c0 + ' L' + c1 + ' ' + c1 + ' L' + cx + ' ' + cy + ' Z" fill="' + COLORS[2] + '"/>');
    s.push('<path d="M' + c1 + ' ' + c1 + ' L' + c0 + ' ' + c1 + ' L' + cx + ' ' + cy + ' Z" fill="' + COLORS[3] + '"/>');
    s.push('<path d="M' + c0 + ' ' + c1 + ' L' + c0 + ' ' + c0 + ' L' + cx + ' ' + cy + ' Z" fill="' + COLORS[0] + '"/>');
    s.push('<rect x="' + c0 + '" y="' + c0 + '" width="' + (3 * CELL) + '" height="' + (3 * CELL) + '" fill="none" stroke="#cfc5b0" stroke-width="0.9"/>');

    s.push('<g id="ludo-tokens"></g>');
    s.push('</svg>');
    return s.join("");
  }


  var el = null;
  var tokenNodes = {};
  var lastState = null;
  var mySeat = null;
  var onToken = null;
  var legal = [];

  function tokenEl(seat, idx) {
    var key = seat + "-" + idx;
    if (tokenNodes[key]) return tokenNodes[key];

    var NS = "http://www.w3.org/2000/svg";
    var g = document.createElementNS(NS, "g");
    g.setAttribute("class", "tk");
    g.setAttribute("data-seat", seat);
    g.setAttribute("data-idx", idx);


    // جسم البيدق
    var body = document.createElementNS(NS, "g");
    body.setAttribute("class", "body");

    var fill = "url(#pc" + seat + ")";

    var base = document.createElementNS(NS, "ellipse");
    base.setAttribute("cx", "0"); base.setAttribute("cy", "6.9");
    base.setAttribute("rx", "6.7"); base.setAttribute("ry", "2.7");
    base.setAttribute("fill", fill);
    body.appendChild(base);

    var trunk = document.createElementNS(NS, "path");
    trunk.setAttribute("d", "M-3.7 6.7 C-3.7 3.6 -2.4 2.8 -2.4 0.6 L2.4 0.6 C2.4 2.8 3.7 3.6 3.7 6.7 Z");
    trunk.setAttribute("fill", fill);
    body.appendChild(trunk);

    var head = document.createElementNS(NS, "circle");
    head.setAttribute("cx", "0"); head.setAttribute("cy", "-3.7");
    head.setAttribute("r", "4.65");
    head.setAttribute("fill", fill);
    body.appendChild(head);

    var gloss = document.createElementNS(NS, "ellipse");
    gloss.setAttribute("cx", "-1.6"); gloss.setAttribute("cy", "-5");
    gloss.setAttribute("rx", "1.6"); gloss.setAttribute("ry", "2.2");
    gloss.setAttribute("fill", "#ffffff");
    gloss.setAttribute("opacity", "0.5");
    body.appendChild(gloss);

    var rim = document.createElementNS(NS, "circle");
    rim.setAttribute("cx", "0"); rim.setAttribute("cy", "-3.7");
    rim.setAttribute("r", "4.65");
    rim.setAttribute("fill", "none");
    rim.setAttribute("stroke", "#0b1224");
    rim.setAttribute("stroke-width", "0.9");
    rim.setAttribute("stroke-opacity", "0.7");
    body.appendChild(rim);

    g.appendChild(body);
    tokenNodes[key] = g;
    return g;
  }

  function place(g, x, y) {
    g.setAttribute("transform", "translate(" + x + "," + y + ")");
  }

  function mount(container, state, seatOfMe, tokenHandler) {
    el = container;
    mySeat = seatOfMe;
    onToken = tokenHandler;
    tokenNodes = {};
    lastState = null;
    el.innerHTML = buildSvg();

    var layer = el.querySelector("#ludo-tokens");
    var seats = state.seats || [];
    for (var s = 0; s < seats.length; s++) {
      for (var i = 0; i < 4; i++) {
        layer.appendChild(tokenEl(seats[s], i));
      }
    }

    layer.addEventListener("click", function (e) {
      var g = e.target.closest ? e.target.closest("g.tk") : null;
      if (!g) return;
      var seat = Number(g.getAttribute("data-seat"));
      var idx = Number(g.getAttribute("data-idx"));
      if (seat !== mySeat) return;
      if (legal.indexOf(idx) < 0) return;
      if (onToken) onToken(idx);
    });

    sync(state, true);
  }

  function sync(state, instant) {
    if (!el) return;
    var seats = state.seats || [];

    for (var s = 0; s < seats.length; s++) {
      var seat = seats[s];
      var tokens = state.tokens[String(seat)] || [];
      for (var i = 0; i < 4; i++) {
        var g = tokenEl(seat, i);
        var steps = tokens[i];
        var pos = steps < 0 ? baseXY(seat, i) : cellXY(seat, steps);
        if (!pos) pos = baseXY(seat, i);

        var prev = lastState && lastState.tokens[String(seat)] ? lastState.tokens[String(seat)][i] : null;
        var prevPos = null;
        if (prev !== null && prev !== undefined) {
          prevPos = prev < 0 ? baseXY(seat, i) : cellXY(seat, prev);
        }

        if (!instant && prevPos && (prevPos[0] !== pos[0] || prevPos[1] !== pos[1])) {
          move(g, prevPos, pos, seat, steps, prev);
        } else {
          place(g, pos[0], pos[1]);
        }

      }
    }
    lastState = state;
  }

  // حركة: قفزة خلية خلية، أو رجوع بالعكس لو اتأكل
  function move(g, from, to, seat, steps, prevSteps) {
    if (prevSteps < 0) {
      // خروج من البيت: قوس
      arc(g, from, to, 220);
      return;
    }

    if (steps < prevSteps) {
      var back = [];
      for (var b = prevSteps - 1; b >= 0; b--) {
        var pb = cellXY(seat, b);
        if (pb) back.push(pb);
      }
      back.push(to);
      var bi = 0;
      (function bstep() {
        if (bi >= back.length) return;
        place(g, back[bi][0], back[bi][1]);
        bi++;
        if (bi < back.length) setTimeout(bstep, 55);
      })();
      return;
    }

    var path = [];
    for (var st = prevSteps + 1; st <= steps; st++) {
      var p = cellXY(seat, st);
      if (p) path.push(p);
    }
    if (!path.length) { place(g, to[0], to[1]); return; }

    var i = 0;
    (function hopStep() {
      if (i >= path.length) {
        if (steps === 56) flash(g);
        return;
      }
      place(g, path[i][0], path[i][1]);
      i++;
      if (i < path.length) setTimeout(hopStep, 105);
      else if (steps === 56) setTimeout(function () { flash(g); }, 120);
    })();
  }

  // قوس (خروج من البيت / طيران)
  function arc(g, from, to, ms) {
    var t0 = Date.now();
    function frame() {
      var t = Math.min(1, (Date.now() - t0) / ms);
      var x = from[0] + (to[0] - from[0]) * t;
      var y = from[1] + (to[1] - from[1]) * t - Math.sin(Math.PI * t) * 26;
      place(g, x, y);
      if (t < 1) requestAnimationFrame(frame);
      else place(g, to[0], to[1]);
    }
    requestAnimationFrame(frame);
  }

  function flash(g) {
    var body = g.querySelector(".body");
    if (!body) return;
    body.classList.add("is-finish");
    setTimeout(function () { body.classList.remove("is-finish"); }, 600);
  }

  function setLegal(list, seat) {
    legal = list || [];
    mySeat = seat;
    if (!el) return;
    var nodes = el.querySelectorAll("g.tk");
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var s = Number(n.getAttribute("data-seat"));
      var idx = Number(n.getAttribute("data-idx"));
      var on = (s === seat && legal.indexOf(idx) >= 0);
      n.classList.toggle("is-legal", on);
      var body = n.querySelector(".body");
      if (body) body.classList.toggle("is-bob", on);
    }
  }

  // شرارات عند الأكل
  function sparks(container, x, y, color) {
    if (!container) return;
    var layer = container.querySelector("#ludo-tokens");
    if (!layer) return;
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

  function cellOf(seat, steps) {
    return cellXY(seat, steps);
  }

  window.LudoBoard = {
    mount: mount,
    sync: sync,
    setLegal: setLegal,
    sparks: sparks,
    cellOf: cellOf,
    colors: COLORS,
    light: LIGHTS
  };
})();
