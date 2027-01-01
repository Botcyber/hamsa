/* دورك — محرك فيزياء البلياردو (حتمي، بدون أي مكتبة) — الإصدار ٢
 * كل الوحدات بالمليمتر. خطوة ثابتة 1/240 ثانية. مفيش Math.random بعد الكسر
 * الأول: نفس الضربة = نفس النتيجة بالظبط في الويب وفي الكوتلن.
 *
 * جديد في الإصدار ده:
 *  - فصل إجباري للكور بعد ما تقف (settle) + فحص تداخل آلي.
 *  - سبين جانبي (english) وسبين أمامي/خلفي (follow/draw).
 *  - ارتفاع (z) للكورة: قفزة خفيفة على الحاجز، ولما تعدّي الحاجز وهي طايرة = foul.
 *  - الجيوب بقت على خط الحاجز نفسه (نص دايرة جوه الملعب) مش برّه.
 */
'use strict';

const MM = {
  W: 2540, H: 1270,
  R: 28.575,
  POCKET: 46,
  EDGE: 22,          // سمك الكوشن — الكورة مبتوصلش خط الحاجز البصري
  RAIL_H: 42,        // ارتفاع الحاجز — فوق كده الكورة بتعدّي
  REST: 0.94,
  FRICTION: 180,     // مم/ث² تباطؤ الفيلت
  STOP: 12,
  DT: 1 / 240,
  GRAV: 9800,
  ZREST: 0.35,
  ITER: 4,           // تكرارات حل التصادم في الخطوة
  SETTLE: 400,       // تكرارات الفصل بعد التوقف
};

// الجيوب على خط الحاجز نفسه (مراكزها على الحدود) — الرسم بيقصّ نصها
const POCKETS = [
  { x: MM.EDGE, y: MM.EDGE }, { x: MM.W / 2, y: MM.EDGE }, { x: MM.W - MM.EDGE, y: MM.EDGE },
  { x: MM.EDGE, y: MM.H - MM.EDGE }, { x: MM.W / 2, y: MM.H - MM.EDGE }, { x: MM.W - MM.EDGE, y: MM.H - MM.EDGE },
];
// حدود مركز الكورة: نصف القطر + سمك الكوشن (مفيش كورة تركب الحاجز)
const LO = MM.R + MM.EDGE;
const HIX = MM.W - MM.R - MM.EDGE;
const HIY = MM.H - MM.R - MM.EDGE;

const COLORS = ['#ffd400', '#2b6cb0', '#c53030', '#6b46c1', '#dd6b20',
                '#2f855a', '#b83280', '#1a202c', '#4a5568', '#ecc94b',
                '#3182ce', '#e53e3e', '#805ad5', '#ed8936', '#38a169', '#d53f8c'];

function newTable() {
  const r = MM.R;
  const balls = [{ n: 0, x: MM.W * 0.25, y: MM.H / 2, z: 0, vx: 0, vy: 0, vz: 0,
                   spin: 0, top: 0, on: true, color: '#f7fafc', hit: false }];
  const apexX = MM.W * 0.72, gap = r * 2.02;
  let k = 1;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      balls.push({ n: k, x: apexX + row * gap * 0.866,
                   y: MM.H / 2 + (i - row / 2) * gap,
                   z: 0, vx: 0, vy: 0, vz: 0, spin: 0, top: 0, on: true,
                   color: COLORS[(k - 1) % COLORS.length], hit: false });
      k++;
    }
  }
  return { balls, t: 0, shots: 0, potted: [], foul: false };
}

const speed = (b) => Math.hypot(b.vx, b.vy);
function setSpeed(b, s) {
  const m = speed(b);
  if (m < 1e-9) { b.vx = 0; b.vy = 0; return; }
  b.vx = (b.vx / m) * s; b.vy = (b.vy / m) * s;
}

/* shot: {angle, power 0..1, spin -1..1 (جانبي), top -1..1 (أمامي/خلفي), elevation 0..1} */
function shoot(table, shot) {
  const cue = table.balls[0];
  if (!cue.on) return false;
  const p = Math.max(0, Math.min(1, shot.power || 0));
  const v = 9000 * p;
  cue.vx = Math.cos(shot.angle) * v;
  cue.vy = Math.sin(shot.angle) * v;
  cue.spin = Math.max(-1, Math.min(1, shot.spin || 0));
  cue.top = Math.max(-1, Math.min(1, shot.top || 0));
  cue.hit = false;
  if (shot.elevation) cue.vz = 1100 * Math.max(0, Math.min(1, shot.elevation));
  table.shots++;
  return true;
}

function separatePair(a, b, d) {
  let dx = b.x - a.x, dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  if (dist >= d) return false;
  if (dist < 1e-6) { dx = 1; dy = 0; dist = 1; }
  const nx = dx / dist, ny = dy / dist;
  const push = (d - dist) / 2 + 0.01;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  return true;
}

function clampToTable(b) {
  if (b.x < LO) b.x = LO;
  if (b.x > HIX) b.x = HIX;
  if (b.y < LO) b.y = LO;
  if (b.y > HIY) b.y = HIY;
}

function step(table) {
  const dt = MM.DT, r = MM.R, d = r * 2;
  const balls = table.balls;
  let moving = false;

  // ١) حركة + احتكاك + ارتفاع
  for (const b of balls) {
    if (!b.on) continue;
    if (b.z > 0 || b.vz !== 0) {
      b.vz -= MM.GRAV * dt;
      b.z += b.vz * dt;
      if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) > 120 ? -b.vz * MM.ZREST : 0; }
    }
    const s = speed(b);
    if (s < MM.STOP) { b.vx = 0; b.vy = 0; if (b.z === 0) continue; }
    if (s >= MM.STOP) {
      moving = true;
      const ns = Math.max(0, s - MM.FRICTION * dt);
      setSpeed(b, ns);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    if (b.z > 0) moving = true;
  }
  if (!moving) return false;

  // ٢) الحواجز — بس لو الكورة تحت ارتفاع الحاجز
  for (const b of balls) {
    if (!b.on || b.z > MM.RAIL_H) continue;
    let hitWall = false;
    if (b.x < LO)  { b.x = LO;  b.vx = Math.abs(b.vx) * MM.REST; hitWall = true; }
    else if (b.x > HIX) { b.x = HIX; b.vx = -Math.abs(b.vx) * MM.REST; hitWall = true; }
    if (b.y < LO)  { b.y = LO;  b.vy = Math.abs(b.vy) * MM.REST; hitWall = true; }
    else if (b.y > HIY) { b.y = HIY; b.vy = -Math.abs(b.vy) * MM.REST; hitWall = true; }
    if (hitWall) {
      // سبين جانبي: انحراف على الحاجز
      if (b.spin !== 0) {
        const s = speed(b);
        const tx = -b.vy / (s || 1), ty = b.vx / (s || 1);
        b.vx += tx * b.spin * s * 0.18;
        b.vy += ty * b.spin * s * 0.18;
        b.spin *= 0.55;
      }
      // قفزة خفيفة على الحاجز لو الضربة قوية
      const s = speed(b);
      if (s > 3000 && b.z === 0) b.vz = s * 0.055;
    }
  }

  // ٣) برّه الترابيزة (طايرة فوق الحاجز) = foul
  for (const b of balls) {
    if (!b.on) continue;
    if (b.x < -r * 2 || b.x > MM.W + r * 2 || b.y < -r * 2 || b.y > MM.H + r * 2) {
      b.on = false; b.vx = b.vy = b.vz = 0; b.z = 0;
      table.foul = true;
    }
  }

  // ٤) الجيوب
  for (const b of balls) {
    if (!b.on || b.z > r) continue;
    for (const p of POCKETS) {
      if (Math.hypot(b.x - p.x, b.y - p.y) < MM.POCKET) {
        b.on = false; b.vx = b.vy = b.vz = 0; b.z = 0;
        table.potted.push(b.n);
        break;
      }
    }
  }

  // ٥) تصادم الكور — ترتيب ثابت + تكرارات
  for (let it = 0; it < MM.ITER; it++) {
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (!a.on) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (!b.on) continue;
        if (a.z > r * 0.6 || b.z > r * 0.6) continue; // طايرة فوق التانية
        let dx = b.x - a.x, dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        if (dist >= d) continue;
        if (dist < 1e-6) { dx = 1; dy = 0; dist = 1; }
        const nx = dx / dist, ny = dy / dist;
        separatePair(a, b, d);
        const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const imp = -(1 + MM.REST) * vn / 2;
          a.vx -= imp * nx; a.vy -= imp * ny;
          b.vx += imp * nx; b.vy += imp * ny;
          // follow / draw على كورة اللاعب بعد أول لمسة
          if (a.n === 0 && !a.hit) {
            const s = speed(a);
            a.vx += nx * a.top * s * 0.35;
            a.vy += ny * a.top * s * 0.35;
            a.hit = true;
          } else if (b.n === 0 && !b.hit) {
            const s = speed(b);
            b.vx -= nx * b.top * s * 0.35;
            b.vy -= ny * b.top * s * 0.35;
            b.hit = true;
          }
        }
      }
    }
    for (const b of balls) if (b.on) clampToTable(b);
  }
  return true;
}

/* فصل إجباري بعد ما الكور تقف: مفيش كورتين أقل من قطرين */
function settle(table) {
  const d = MM.R * 2;
  const live = table.balls.filter(b => b.on);
  for (let k = 0; k < MM.SETTLE; k++) {
    let moved = false;
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        if (separatePair(live[i], live[j], d)) moved = true;
      }
    }
    for (const b of live) clampToTable(b);
    if (!moved) break;
  }
  return table;
}

function simulate(table, maxSeconds) {
  const steps = Math.round((maxSeconds || 25) / MM.DT);
  for (let i = 0; i < steps; i++) {
    table.t += MM.DT;
    if (!step(table)) break;
  }
  settle(table);
  return table;
}

/* أقل مسافة بين أي كورتين على الترابيزة */
function minPairDistance(table) {
  const live = table.balls.filter(b => b.on);
  let m = Infinity, pair = null;
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const dd = Math.hypot(live[i].x - live[j].x, live[i].y - live[j].y);
      if (dd < m) { m = dd; pair = [live[i].n, live[j].n]; }
    }
  }
  return { min: m, pair, need: MM.R * 2, ok: m >= MM.R * 2 - 0.01 };
}

function fingerprint(table) {
  let s = '';
  for (const b of table.balls) {
    s += b.n + (b.on ? '1' : '0') + Math.round(b.x * 100) + ',' + Math.round(b.y * 100) + ';';
  }
  return s;
}

function hash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return ('0000000' + h.toString(16)).slice(-8);
}

var API = { MM, POCKETS, LO, HIX, HIY, newTable, shoot, step, simulate, settle,
            minPairDistance, fingerprint, hash };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (typeof window !== 'undefined') window.DorakPhysics = API;
