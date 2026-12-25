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
  function diceSvg(v) {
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

  window.DorakArt = {
    palette: PALETTE,
    seats: SEATS,
    diceSvg: diceSvg,
    sparks: sparks,
    confetti: confetti,
    pieceGradient: pieceGradient
  };
})();
