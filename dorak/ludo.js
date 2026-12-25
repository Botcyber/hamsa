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

    // تعريفات: تدرّجات القطع + عمق البورد
    s.push('<defs>');
    s.push('<radialGradient id="bgGrad" cx="50%" cy="42%" r="72%">' +
           '<stop offset="0" stop-color="#1a2440"/><stop offset="1" stop-color="#080e1a"/></radialGradient>');
    s.push('<linearGradient id="cellGrad" x1="0" y1="0" x2="0" y2="1">' +
           '<stop offset="0" stop-color="#243252"/><stop offset="1" stop-color="#16203a"/></linearGradient>');
    for (var d = 0; d < 4; d++) {
      s.push('<linearGradient id="pc' + d + '" x1="0.25" y1="0" x2="0.75" y2="1">' +
             '<stop offset="0" stop-color="' + LIGHTS[d] + '"/>' +
             '<stop offset="0.45" stop-color="' + COLORS[d] + '"/>' +
             '<stop offset="1" stop-color="' + DARKS[d] + '"/></linearGradient>');
    }
    s.push('</defs>');

    s.push('<rect x="0" y="0" width="' + SIZE + '" height="' + SIZE + '" rx="18" fill="url(#bgGrad)"/>');

    // منصات البيوت
    for (var b = 0; b < 4; b++) {
      var ox = BASE_ORIGIN[b][0] * CELL, oy = BASE_ORIGIN[b][1] * CELL;
      var w = 6 * CELL - 6, h = 6 * CELL - 6;
      s.push('<rect x="' + (ox + 3) + '" y="' + (oy + 3) + '" width="' + w + '" height="' + h +
             '" rx="16" fill="' + COLORS[b] + '" opacity="0.10"/>');
      s.push('<rect x="' + (ox + 4) + '" y="' + (oy + 4) + '" width="' + (w - 2) + '" height="' + (h - 2) +
             '" rx="15" fill="#0b1224" opacity="0.55" stroke="' + COLORS[b] + '" stroke-opacity="0.45" stroke-width="1.4"/>');
      s.push('<rect x="' + (ox + 7) + '" y="' + (oy + 7) + '" width="' + (w - 8) + '" height="' + (h - 8) +
             '" rx="12" fill="none" stroke="#000" stroke-opacity="0.45" stroke-width="2"/>');

      // فتحات القطع
      for (var k = 0; k < 4; k++) {
        var p = px(BASE[b][k][0], BASE[b][k][1]);
        s.push('<ellipse cx="' + p[0] + '" cy="' + (p[1] + 6.9) + '" rx="7.3" ry="2.8" fill="#040810" opacity="0.62"/>');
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
               '" rx="5" fill="' + COLORS[seat] + '" opacity="0.22"/>');
        s.push('<rect x="' + (x + 2.6) + '" y="' + (y + 2.6) + '" width="' + (CELL - 5.2) + '" height="' + (CELL - 5.2) +
               '" rx="4" fill="none" stroke="' + COLORS[seat] + '" stroke-width="1.7" opacity="0.9"/>');
      } else {
        s.push('<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (CELL - 2) + '" height="' + (CELL - 2) +
               '" rx="5" fill="url(#cellGrad)"/>');
        s.push('<rect x="' + (x + 1.6) + '" y="' + (y + 1.6) + '" width="' + (CELL - 3.2) + '" height="1"' +
               ' rx="0.5" fill="#ffffff" opacity="0.07"/>');
        s.push('<rect x="' + (x + 1.6) + '" y="' + (y + CELL - 2.6) + '" width="' + (CELL - 3.2) + '" height="1"' +
               ' rx="0.5" fill="#000000" opacity="0.35"/>');
      }

      if (SAFE.indexOf(i) >= 0 && !isStart) {
        s.push('<path d="' + starPath(x + CELL / 2, y + CELL / 2, 6.6) + '" fill="#e9eefb" opacity="0.42"/>');
      }
    }

    // مدرج البيت
    for (var hm = 0; hm < 4; hm++) {
      for (var j = 0; j < 5; j++) {
        var c = HOME[hm][j];
        s.push('<rect x="' + (c[0] * CELL + 1) + '" y="' + (c[1] * CELL + 1) + '" width="' + (CELL - 2) +
               '" height="' + (CELL - 2) + '" rx="5" fill="' + COLORS[hm] + '" opacity="0.55"/>');
        s.push('<rect x="' + (c[0] * CELL + 1) + '" y="' + (c[1] * CELL + 1) + '" width="' + (CELL - 2) +
               '" height="1.4" rx="0.7" fill="#ffffff" opacity="0.16"/>');
      }
    }

    // المركز
    var cx = 7.5 * CELL, cy = 7.5 * CELL;
    s.push('<rect x="' + (6 * CELL) + '" y="' + (6 * CELL) + '" width="' + (3 * CELL) + '" height="' + (3 * CELL) + '" fill="#080e1a"/>');
    s.push('<path d="M' + (6 * CELL) + ' ' + (6 * CELL) + ' L' + (9 * CELL) + ' ' + (6 * CELL) + ' L' + cx + ' ' + cy + ' Z" fill="' + COLORS[1] + '" opacity="0.8"/>');
    s.push('<path d="M' + (9 * CELL) + ' ' + (6 * CELL) + ' L' + (9 * CELL) + ' ' + (9 * CELL) + ' L' + cx + ' ' + cy + ' Z" fill="' + COLORS[2] + '" opacity="0.8"/>');
    s.push('<path d="M' + (9 * CELL) + ' ' + (9 * CELL) + ' L' + (6 * CELL) + ' ' + (9 * CELL) + ' L' + cx + ' ' + cy + ' Z" fill="' + COLORS[3] + '" opacity="0.8"/>');
    s.push('<path d="M' + (6 * CELL) + ' ' + (9 * CELL) + ' L' + (6 * CELL) + ' ' + (6 * CELL) + ' L' + cx + ' ' + cy + ' Z" fill="' + COLORS[0] + '" opacity="0.8"/>');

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
