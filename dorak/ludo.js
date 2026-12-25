/* دورك — بورد الليدّو (رسم + حركة). الحالة بتيجي من السيرفر، إحنا بنعرضها بس. */
(function () {
  "use strict";

  var CELL = 20;
  var SIZE = 15 * CELL; // 300

  // مسار الـ52 خلية زي ما السيرفر بيحسبه بالظبط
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
    [[1.5,1.5],[4,1.5],[1.5,4],[4,4]],
    [[10.5,1.5],[13,1.5],[10.5,4],[13,4]],
    [[10.5,10.5],[13,10.5],[10.5,13],[13,13]],
    [[1.5,10.5],[4,10.5],[1.5,13],[4,13]]
  ];

  var COLORS = ["#ff5a5f", "#3ddc97", "#ffc53d", "#4d8dff"];
  var LIGHT = ["#ffb3b6", "#a8f0d4", "#ffe6a1", "#b6ccff"];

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
    return px(7, 7); // البيت
  }

  function baseXY(seat, i) {
    var b = BASE[seat][i];
    return px(b[0], b[1]);
  }

  function starPath(cx, cy, r) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var rad = (i % 2 === 0) ? r : r * 0.45;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      pts.push((cx + rad * Math.cos(a)).toFixed(1) + "," + (cy + rad * Math.sin(a)).toFixed(1));
    }
    return "M" + pts.join(" L") + " Z";
  }

  function buildSvg() {
    var s = [];
    s.push('<svg viewBox="0 0 ' + SIZE + ' ' + SIZE + '" class="ludo-svg" xmlns="http://www.w3.org/2000/svg">');
    s.push('<rect x="0" y="0" width="' + SIZE + '" height="' + SIZE + '" rx="18" fill="#0d1526"/>');

    // بيوت اللاعبين
    var bases = [[0,0],[9,0],[9,9],[0,9]];
    for (var b = 0; b < 4; b++) {
      s.push('<rect x="' + (bases[b][0] * CELL + 2) + '" y="' + (bases[b][1] * CELL + 2) +
             '" width="' + (6 * CELL - 4) + '" height="' + (6 * CELL - 4) +
             '" rx="12" fill="' + COLORS[b] + '" opacity="0.16"/>');
      for (var k = 0; k < 4; k++) {
        var p = px(BASE[b][k][0], BASE[b][k][1]);
        s.push('<circle cx="' + p[0] + '" cy="' + p[1] + '" r="9" fill="#0d1526" opacity="0.5"/>');
        s.push('<circle cx="' + p[0] + '" cy="' + p[1] + '" r="9" fill="none" stroke="' + COLORS[b] + '" stroke-opacity="0.5" stroke-width="1.5"/>');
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
               '" rx="4" fill="' + COLORS[seat] + '" opacity="0.30"/>');
        s.push('<rect x="' + (x + 2.5) + '" y="' + (y + 2.5) + '" width="' + (CELL - 5) + '" height="' + (CELL - 5) +
               '" rx="3.5" fill="none" stroke="' + COLORS[seat] + '" stroke-width="1.6" opacity="0.95"/>');
      } else {
        s.push('<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (CELL - 2) + '" height="' + (CELL - 2) +
               '" rx="4" fill="#182136" stroke="#253150" stroke-width="0.7"/>');
      }

      if (SAFE.indexOf(i) >= 0 && !isStart) {
        s.push('<path d="' + starPath(x + CELL / 2, y + CELL / 2, 7) + '" fill="#e9eefb" opacity="0.5"/>');
      }
    }

    // مدرج البيت
    for (var h = 0; h < 4; h++) {
      for (var j = 0; j < 5; j++) {
        var c = HOME[h][j];
        s.push('<rect x="' + (c[0] * CELL + 1) + '" y="' + (c[1] * CELL + 1) + '" width="' + (CELL - 2) +
               '" height="' + (CELL - 2) + '" rx="4" fill="' + COLORS[h] + '" opacity="0.72"/>');
      }
    }

    // المركز
    s.push('<rect x="' + (6 * CELL) + '" y="' + (6 * CELL) + '" width="' + (3 * CELL) + '" height="' + (3 * CELL) + '" fill="#0b1224"/>');
    s.push('<path d="M' + (6 * CELL) + ' ' + (6 * CELL) + ' L' + (9 * CELL) + ' ' + (6 * CELL) + ' L' + (7.5 * CELL) + ' ' + (7.5 * CELL) + ' Z" fill="' + COLORS[1] + '" opacity="0.75"/>');
    s.push('<path d="M' + (9 * CELL) + ' ' + (6 * CELL) + ' L' + (9 * CELL) + ' ' + (9 * CELL) + ' L' + (7.5 * CELL) + ' ' + (7.5 * CELL) + ' Z" fill="' + COLORS[2] + '" opacity="0.75"/>');
    s.push('<path d="M' + (9 * CELL) + ' ' + (9 * CELL) + ' L' + (6 * CELL) + ' ' + (9 * CELL) + ' L' + (7.5 * CELL) + ' ' + (7.5 * CELL) + ' Z" fill="' + COLORS[3] + '" opacity="0.75"/>');
    s.push('<path d="M' + (6 * CELL) + ' ' + (9 * CELL) + ' L' + (6 * CELL) + ' ' + (6 * CELL) + ' L' + (7.5 * CELL) + ' ' + (7.5 * CELL) + ' Z" fill="' + COLORS[0] + '" opacity="0.75"/>');

    s.push('<g id="ludo-tokens"></g>');
    s.push('</svg>');
    return s.join("");
  }

  var el = null;      // حاوية البورد
  var tokenNodes = {}; // "seat-idx" -> <g>
  var lastState = null;
  var mySeat = null;
  var onToken = null;
  var legal = [];

  function tokenEl(seat, idx) {
    var key = seat + "-" + idx;
    if (tokenNodes[key]) return tokenNodes[key];

    var g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("class", "tk");
    var c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    c.setAttribute("r", "8.6");
    c.setAttribute("fill", COLORS[seat]);
    c.setAttribute("stroke", "#0b1224");
    c.setAttribute("stroke-width", "1.4");
    var hi = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    hi.setAttribute("r", "2.9");
    hi.setAttribute("cy", "-2.6");
    hi.setAttribute("cx", "-2.2");
    hi.setAttribute("fill", "#ffffff");
    hi.setAttribute("opacity", "0.55");
    g.appendChild(c);
    g.appendChild(hi);
    g.setAttribute("data-seat", seat);
    g.setAttribute("data-idx", idx);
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
        var g = tokenEl(seats[s], i);
        layer.appendChild(g);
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
          hop(g, prevPos, pos, seat, steps, prev);
        } else {
          place(g, pos[0], pos[1]);
        }
      }
    }
    lastState = state;
  }

  // حركة خطوة خطوة على المسار
  function hop(g, from, to, seat, steps, prevSteps) {
    if (prevSteps < 0) { place(g, to[0], to[1]); return; } // طلوع من البيت

    // رجوع للبيت (توكن اتأكل): نمشي بالعكس على المسار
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
        if (bi < back.length) setTimeout(bstep, 80);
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
    function step() {
      if (i >= path.length) return;
      place(g, path[i][0], path[i][1]);
      i++;
      if (i < path.length) setTimeout(step, 105);
    }
    step();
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
      n.classList.toggle("is-legal", s === seat && legal.indexOf(idx) >= 0);
    }
  }

  window.LudoBoard = {
    mount: mount,
    sync: sync,
    setLegal: setLegal,
    colors: COLORS,
    light: LIGHT
  };
})();
