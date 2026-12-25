/* Dantatsu Party Tunnel — real-time, music reactive neon tunnel (WebGL2 + Web Audio).
 * No build step, no dependencies. Open index.html over https (GitHub Pages) or localhost. */
'use strict';

// ---------------------------------------------------------------- settings
const CFG = window.DPT_CONFIG || { channel: '', defaultStyle: 'renkli' };
const STYLES = ['renkli', 'iced', 'klasik'];
const STYLE_NAMES = { renkli: '1', iced: '2', klasik: '0' };     // shown as numbers only
const DEFAULTS = { source: 'mic', style: CFG.defaultStyle, logo: '1', sens: 1.0 };
const settings = Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('dpt-settings') || '{}'));
if (!STYLES.includes(settings.style)) settings.style = CFG.defaultStyle;
const qs = new URLSearchParams(location.search);
const urlMap = { ses: 'source', stil: 'style', logo: 'logo' };
const valMap = { oto: 'auto', otomatik: 'auto', mikrofon: 'mic', sistem: 'system' };
for (const [k, key] of Object.entries(urlMap)) if (qs.has(k)) settings[key] = valMap[qs.get(k)] || qs.get(k);
const save = () => localStorage.setItem('dpt-settings', JSON.stringify(settings));

// ---------------------------------------------------------------- shaders
const COMMON = `
#define PI 3.14159265359
#define TAU 6.28318530718
const float SPACING = 4.0;
const float LEN = 256.0;
const float RAD = 3.0;
const float TWIST = 2.0 * TAU / 256.0;
const float RI = RAD - 0.30;
const float FW = 0.10;
const float TUBE_R = 0.035;
const float FOG = 0.038;
const vec3 YEL = vec3(1.00, 0.62, 0.015);
const vec3 PNK = vec3(1.00, 0.07, 0.36);
const vec3 PUR = vec3(0.40, 0.07, 1.00);
const vec3 WHT = vec3(1.00, 0.93, 0.85);
const vec3 ORG = vec3(1.00, 0.22, 0.00);
const vec3 BLU = vec3(0.12, 0.25, 1.00);
const vec3 CYN = vec3(0.00, 0.75, 1.00);
const vec3 GRN = vec3(0.35, 1.00, 0.10);
const vec3 ICE = vec3(0.62, 0.80, 1.00);
const vec3 GOLD = vec3(1.00, 0.66, 0.22);
uniform float uMode, uHue;

float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec2 path(float z) {
  float k = TAU / LEN;
  return vec2(2.2 * sin(z * k * 3.0) + 0.7 * sin(z * k * 7.0 + 1.3),
              1.2 * sin(z * k * 2.0 + 0.7) + 0.45 * cos(z * k * 5.0 + 0.4));
}
vec3 zoneColor(float z) {
  float u = fract(z / LEN);
  vec3 c = YEL;
  c = mix(c, PNK, smoothstep(0.20, 0.34, u));
  c = mix(c, PUR, smoothstep(0.38, 0.50, u));
  c = mix(c, PNK, smoothstep(0.54, 0.66, u));
  c = mix(c, YEL, smoothstep(0.70, 0.84, u));
  return c;
}
vec3 altZone(float z) {
  float u = fract(z / LEN);
  vec3 c = PNK;
  c = mix(c, YEL, smoothstep(0.25, 0.40, u));
  c = mix(c, PNK, smoothstep(0.62, 0.78, u));
  return c;
}
vec3 pal(float i) {
  return i < 0.5 ? YEL : i < 1.5 ? ORG : i < 2.5 ? PNK : i < 3.5 ? PUR : i < 4.5 ? BLU : i < 5.5 ? CYN : GRN;
}
vec3 rainbow(float x) {
  x = fract(x) * 7.0;
  float i = floor(x);
  return mix(pal(i), pal(mod(i + 1.0, 7.0)), smoothstep(0.0, 1.0, fract(x)));
}
vec3 baseCol(float z) {
  if (uMode > 1.5) return mix(ICE, rainbow(z / 64.0 + uHue), 0.12);
  return uMode > 0.5 ? rainbow(z / 64.0 + uHue) : zoneColor(z);
}
vec3 altCol(float z) {
  if (uMode > 1.5) return GOLD;
  return uMode > 0.5 ? rainbow(z / 64.0 + uHue + 0.5) : altZone(z);
}

// ---- cybersigil glyphs: tapered thorn strokes, mirrored on x
float sdClaw(vec2 p, vec2 c, float r, float a0, float a1, float w) {
  vec2 q = p - c;
  float t = (atan(q.y, q.x) - a0) / (a1 - a0);
  float tc = clamp(t, 0.0, 1.0);
  float wt = w * (1.0 - tc) * (0.35 + 0.65 * (1.0 - tc));
  if (t == tc) return abs(length(q) - r) - wt;
  float ac = mix(a0, a1, tc);
  return length(p - (c + r * vec2(cos(ac), sin(ac)))) - wt;
}
float sigil(vec2 p, float s) {          // p.x >= 0 (mirrored), roughly p in [0,1.7] x [-2,2]
  float h1 = hash11(s * 3.1), h2 = hash11(s * 7.7), h3 = hash11(s * 1.9), h4 = hash11(s * 5.3);
  float L = 1.25 + 0.45 * h1;
  float d = max(p.x - 0.05 * (1.0 - (p.y / L) * (p.y / L)), abs(p.y) - L);                         // pointed spine
  d = min(d, sdClaw(p, vec2(0.0, -0.25 - 0.45 * h2), 0.85 + 0.35 * h3, -1.25, 0.95 + 0.45 * h1, 0.085));
  d = min(d, sdClaw(p, vec2(0.18 + 0.2 * h4, 0.75 + 0.3 * h2), 0.5 + 0.2 * h1, -2.75, -0.15 + 0.35 * h3, 0.065));
  d = min(d, sdClaw(p, vec2(0.0, -1.05 - 0.2 * h3), 0.45 + 0.15 * h4, -0.4, 1.45, 0.05));
  vec2 q = p - vec2(0.0, 0.15 * (h4 - 0.5));
  float th = atan(q.y, q.x);
  float star = 0.30 + 0.24 * pow(abs(cos(th * (2.0 + floor(h2 * 2.0)))), 10.0);
  d = min(d, abs(length(q) - star) - 0.022);
  float ty = fract(p.y * 1.4 + h3) - 0.5;                                                         // thorns on the spine
  d = min(d, max(abs(ty) - 0.06 * (1.0 - p.x / 0.32), p.x - 0.32 + abs(ty) * 0.5));
  return d;
}
`;

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

// Analytic tunnel: wall hit by a few prism-exit steps, rings / frames / particles by plane crossings.
const SCENE = `#version 300 es
precision highp float;
out vec4 fragColor;
${COMMON}
uniform vec2 uRes;
uniform float uCamZ, uBeatPh, uDown, uSurge, uKickAmt, uEnergy, uHigh, uTime;
uniform float uPackA, uPackB, uDrift, uRoll, uFocal, uChase, uWaveSpeed, uBeatIdx, uHdrScale, uThr;
uniform int uParticles;
uniform float uK0, uJ0;
uniform vec4 uRingC[28];      // per ring plane: path centre xy, cos/sin of -twist  (same for every pixel → CPU)
uniform vec4 uPartC[20];      // per particle plane

vec2 toPlane(vec3 p, vec4 C) { return mat2(C.z, C.w, -C.w, C.z) * (p.xy - C.xy); }
vec2 toL(vec3 p) { return rot(-p.z * TWIST) * (p.xy - path(p.z)); }
float hexR(vec2 v) { vec2 a = abs(v); return max(a.x * 0.8660254 + a.y * 0.5, a.y); }

float hexExit(vec2 o, vec2 d) {
  float t = 1e9, dn;
  dn = d.y;                          if (abs(dn) > 1e-7) t = min(t, (sign(dn) * RAD - o.y) / dn);
  dn = d.x * 0.8660254 + d.y * 0.5;  if (abs(dn) > 1e-7) t = min(t, (sign(dn) * RAD - (o.x * 0.8660254 + o.y * 0.5)) / dn);
  dn = d.x * 0.8660254 - d.y * 0.5;  if (abs(dn) > 1e-7) t = min(t, (sign(dn) * RAD - (o.x * 0.8660254 - o.y * 0.5)) / dn);
  return t;
}
float wallHit(vec3 ro, vec3 rd, float tmax) {
  float t = 0.0, tp = 0.0;
  for (int i = 0; i < 40; i++) {
    vec3 p = ro + rd * t;
    mat2 R = rot(-p.z * TWIST);
    vec2 o = R * (p.xy - path(p.z));
    if (hexR(o) > RAD) {
      float a = tp, b = t;
      for (int j = 0; j < 10; j++) { float m = 0.5 * (a + b); if (hexR(toL(ro + rd * m)) > RAD) b = m; else a = m; }
      return 0.5 * (a + b);
    }
    float e = hexExit(o, R * rd.xy);
    if (e < 0.003) return t;
    tp = t;
    t += min(e + 0.002, 6.0);
    if (t > tmax) return tmax;
  }
  return t;
}

float ringIntensity(float ringZc, float rid) {
  float base = (0.75 + 0.85 * step(mod(rid, 4.0), 0.5)) * (0.65 + 0.6 * uEnergy);
  float ph = uBeatPh;
  float zw = uCamZ + 1.0 + ph * uWaveSpeed;
  float wave = exp(-abs(ringZc - zw) * 0.33) * pow(max(1.0 - ph, 0.0), 1.6);
  float chase = uSurge * step(0.5, fract(uChase - rid * 0.5)) * 0.9;
  return base + chase + wave * 2.6 * mix(1.0, 1.9, uDown) * uKickAmt;
}
vec3 ringColor(float ringZc, float rid) { return mix(baseCol(ringZc), WHT, 0.30 * step(mod(rid, 4.0), 0.5)); }
vec3 ringLight(float z) {
  float ri = floor(z / SPACING);
  float zc = (ri + 0.5) * SPACING;
  float dz = z - zc;
  vec3 L = ringColor(zc, mod(ri, 64.0)) * ringIntensity(zc, mod(ri, 64.0)) * exp(-abs(dz) * 1.1);
  float ri2 = ri + (dz > 0.0 ? 1.0 : -1.0);
  float zc2 = (ri2 + 0.5) * SPACING;
  return L + ringColor(zc2, mod(ri2, 64.0)) * ringIntensity(zc2, mod(ri2, 64.0)) * exp(-abs(z - zc2) * 1.1);
}

// puma / leopard rosette mask, periodic in z (cells of 0.5, 512 per LEN). 1 = spot
float pumaMask(vec2 p) {
  vec2 g = floor(p / 0.5), f = fract(p / 0.5);
  float best = 9.0, bh = 0.0; vec2 bv = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    vec2 cell = g + o; cell.y = mod(cell.y, 512.0);
    float h1 = hash31(vec3(cell, 4.1)), h2 = hash31(vec3(cell, 8.3));
    vec2 r = o + vec2(h1, h2) * 0.8 + 0.1 - f;
    float d = dot(r, r);
    if (d < best) { best = d; bv = r; bh = h1; }
  }
  float d = sqrt(best);
  float ang = atan(bv.y, bv.x);
  float wob = 0.05 * sin(ang * 5.0 + bh * 20.0) + 0.04 * sin(ang * 3.0 - bh * 9.0);
  float outer = smoothstep(0.40, 0.31, d + wob);
  float inner = smoothstep(0.21, 0.15, d - wob * 0.5);
  float gaps = smoothstep(0.12, 0.35, abs(sin(ang * 2.5 + bh * 7.0)));
  float solid = step(0.72, bh);
  return outer * (1.0 - inner) * gaps * (1.0 - solid) + smoothstep(0.24, 0.17, d + wob) * solid;
}

vec3 wallShade(vec3 p, vec3 rd, float dist, float fp) {
  vec2 q = toL(p);
  float z = p.z;
  float ang = atan(q.y, q.x);
  float k = floor((ang - PI / 6.0) / (PI / 3.0) + 0.5);
  float th = PI / 6.0 + k * PI / 3.0;
  float u = dot(q, vec2(-sin(th), cos(th)));
  float halfW = RAD * 0.57735;
  float side = mod(k, 6.0);
  float edge = halfW - abs(u);
  float aaw = max(1.0, fp / 0.006);
  vec3 L = ringLight(z);
  vec3 nOut = vec3(rot(z * TWIST) * vec2(cos(th), sin(th)), 0.0);
  float fres = pow(1.0 - clamp(dot(-rd, -nOut), 0.0, 1.0), 4.0);
  vec3 zc = baseCol(z);
  vec3 em = vec3(0.0);

  // corner light strips with data packets (all styles)
  float strip = smoothstep(0.045 * aaw, 0.0, edge);
  float cid = (u > 0.0) ? side : mod(side - 1.0, 6.0);
  float off = hash11(cid * 7.13 + 1.7);
  float pa = pow(fract(z / 16.0 - uPackA + off), 14.0);
  float pb = pow(1.0 - fract(z / 16.0 + uPackB + off * 3.7), 10.0);
  float hb = 0.7 + 0.9 * uHigh;
  em += strip * (zc * 0.35 + WHT * pa * 4.5 * hb + altCol(z) * pb * 3.5 * hb) / sqrt(aaw);

  float ph = uBeatPh;
  if (uMode > 1.5) {
    // ICED OUT: puma print, chrome cybersigils, diamond glints
    // black-on-black puma: glossy black skin, matte black rosettes that show where the light catches
    float spot = pumaMask(vec2(u, z));
    float gloss = mix(1.0, 0.08, spot);
    em += mix(vec3(0.010, 0.010, 0.013), vec3(0.0006), spot) * (1.0 + 0.4 * L);
    em += L * vec3(0.80, 0.90, 1.0) * (0.006 + 0.07 * fres * fres) * gloss;
    float cellZ = mod(floor((z + 2.0) / 4.0), 64.0);
    vec2 sp = vec2(abs(u), mod(z + 2.0, 4.0) - 2.0);
    float seed = hash31(vec3(side + 0.5, cellZ + 0.25, 3.7)) * 100.0;
    float has = step(0.66, hash31(vec3(side + 2.5, cellZ + 7.25, 1.9)));      // only ~1 in 3 panels carries a sigil
    float d = sigil(sp * vec2(1.35, 1.4), seed) / 1.35 + (1.0 - has) * 9.0;  // smaller glyphs
    float stroke = smoothstep(max(0.010, fp * 1.2), 0.0, d);
    float halo = exp(-max(d, 0.0) * 18.0);
    float sh = 0.5 + 0.5 * sin(sp.y * 5.0 - sp.x * 7.0 + uTime * 1.7 + seed);
    vec3 chrome = mix(vec3(0.35, 0.45, 0.65), vec3(1.05, 1.05, 1.1), sh * sh);
    float lit = step(uThr, hash31(vec3(cellZ + 0.37, side + 0.31, uBeatIdx + 0.73)));
    float inten = (0.75 + 0.5 * uEnergy + 1.8 * lit * exp(-ph * 3.0)) / sqrt(aaw);
    em = em * (1.0 - stroke * 0.9) + (chrome * stroke * 0.95 + ICE * halo * 0.10) * inten;
    vec2 gc = floor(vec2(u, z) / 0.25);
    gc.y = mod(gc.y, 1024.0);
    float gh = hash31(vec3(gc, side + 7.0));
    if (gh > 0.92 - 0.1 * stroke) {
      vec2 gp = (gc + 0.2 + 0.6 * vec2(hash31(vec3(gc, 1.1)), hash31(vec3(gc, 2.2)))) * 0.25;
      vec2 dv = vec2(u, mod(z, 256.0)) - vec2(gp.x, gp.y);
      float tw = pow(0.5 + 0.5 * sin(uTime * (2.5 + 5.0 * gh) + gh * 60.0), 10.0);
      em += mix(WHT, rainbow(gh * 5.0 + uTime * 0.2), 0.25) * exp(-length(dv) / max(0.014, fp)) * tw * (3.0 + 5.0 * uHigh) / aaw;
    }
  } else {
    float gz = abs(mod(z + 1.0, 2.0) - 1.0);
    float lw = 0.012 * aaw;
    em += zc * (smoothstep(lw, 0.0, gz) + smoothstep(lw, 0.0, abs(u))) * (0.08 / aaw);
    float halfId = (u > 0.0) ? 1.0 : 0.0;
    float pid = mod(floor(z / 2.0), 128.0);
    float lit = step(uThr, hash31(vec3(pid + 0.37, side * 2.0 + halfId + 0.11, uBeatIdx + 0.73)));
    float lzp = abs(mod(z, 2.0) - 1.0);
    float lup = abs(abs(u) - halfW * 0.5) / (halfW * 0.5);
    float pm = max(lzp, lup);
    float fill = smoothstep(0.98, 0.90, pm);
    float pick = hash31(vec3(pid + 5.13, side * 2.0 + halfId + 3.31, uBeatIdx + 9.71));
    em += lit * (fill * smoothstep(0.70, 0.92, pm) * 2.2 + fill * (0.12 + 0.35 * pm * pm)) * ((pick > 0.7) ? altCol(z) : zc) * exp(-ph * 3.2);
    em += L * (0.0045 + 0.06 * fres);                                     // glossy sheen near the rings
  }
  float zw = uCamZ + 3.0 + ph * uWaveSpeed;
  em += zc * exp(-abs(z - zw) * 3.0) * pow(max(1.0 - ph, 0.0), 2.0) * smoothstep(0.0, 0.10, ph) * 1.5 * mix(1.0, 1.8, uDown) * uKickAmt;
  return em;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float cz = uCamZ;
  vec3 ro = vec3(path(cz), cz);
  vec3 ta = vec3(path(cz + 5.0), cz + 5.0);
  vec3 fw = normalize(ta - ro);
  vec3 upv = vec3(sin(uRoll), cos(uRoll), 0.0);
  vec3 rt = normalize(cross(upv, fw));
  vec3 up = cross(fw, rt);
  vec3 rd = normalize(uv.x * rt + uv.y * up + uFocal * fw);
  float pixA = 1.0 / (uRes.y * uFocal);                 // world size of a pixel per unit distance
  bool iced = uMode > 1.5;

  float tHit = wallHit(ro, rd, 110.0);
  int mat = 0;
  vec3 glow = vec3(0.0), tubeCol = vec3(0.0);
  float iz = 1.0 / max(rd.z, 1e-4);

  // rings: neon tubes + dark frames
  for (int i = 0; i < 28; i++) {
    float kk = uK0 + float(i);
    float zk = (kk + 0.5) * SPACING;
    float tk = (zk - ro.z) * iz;
    float tf = tk - FW * iz;
    if (tf > tHit) break;
    vec4 C = uRingC[i];
    float rid = mod(kk, 64.0);
    float hf = hexR(toPlane(ro + rd * tf, C));
    if (hf > RI && tf > 0.0) { tHit = tf; mat = 1; break; }
    vec2 ql = toPlane(ro + rd * tk, C);
    float h = hexR(ql);
    if (abs(h - RI) > 1.3) continue;                                     // far from this ring: no visible glow
    vec2 dl = mat2(C.z, C.w, -C.w, C.z) * rd.xy;
    float b = abs(h - (RI - 0.02)) * rd.z / max(length(vec2(rd.z, dot(dl, ql / max(length(ql), 1e-4)))), 1e-4);
    float fogk = exp(-tk * FOG);
    float I = ringIntensity(zk, rid);
    vec3 rc = ringColor(zk, rid);
    float bead = 1.0;
    if (iced) {                                                          // diamond tennis chain
      float a = atan(ql.y, ql.x) * 36.0 / TAU;
      float bi = floor(a);
      float tw = pow(0.5 + 0.5 * sin(uTime * 4.0 + hash11(bi + rid * 37.0) * 40.0), 8.0);
      bead = (0.25 + 0.75 * pow(1.0 - abs(fract(a) - 0.5) * 2.0, 3.0)) * (0.8 + 1.6 * tw);
    }
    float rT = max(TUBE_R, pixA * tk * 0.75);
    if (tk < tHit && b < rT) {
      tHit = tk; mat = 2;
      tubeCol = mix(rc, WHT, iced ? 0.55 : 0.2) * I * 2.2 * bead * (TUBE_R / rT);
      break;
    }
    if (tk < tHit) glow += rc * I * bead * (0.035 * exp(-17.0 * b) + 0.0045 * exp(-4.0 * b)) * fogk;
    float tb = tk + FW * iz;
    if (tb < tHit && hexR(toPlane(ro + rd * tb, C)) > RI) { tHit = tk; mat = 1; break; }
  }

  // light streak particles (plane crossings, linearised locally)
  if (uParticles == 1) {
    float pBoost = (1.0 + uSurge) * (0.6 + 1.2 * uHigh);
    float tLim = min(tHit, 40.0);
    for (int i = 0; i < 20; i++) {
      float jj = uJ0 + float(i);
      float zc = (jj + 0.5) * 2.0 - uDrift;
      float tc = (zc - ro.z) * iz;
      if (tc > tLim + 1.0) break;
      vec4 C = uPartC[i];
      mat2 R = mat2(C.z, C.w, -C.w, C.z);
      vec2 ol = R * (ro.xy + rd.xy * tc - C.xy);
      vec2 dl = R * rd.xy;
      vec2 cid = floor(ol / 1.5);
      vec3 hid = vec3(cid, mod(jj, 128.0));
      float h = hash31(hid + 0.123);
      if (h > 0.42) continue;
      vec3 o = (vec3(hash31(hid + 1.7), hash31(hid + 5.3), hash31(hid + 9.1)) - 0.5) * 1.2;
      vec2 P = (cid + 0.5) * 1.5 + o.xy;
      float hr = hexR(P);
      if (hr > RI - 0.25 || hr < 0.85) continue;
      float s0 = (o.z - 0.22) * iz, s1 = (o.z + 0.22) * iz;
      float dd = dot(dl, dl);
      float s = clamp(dd > 1e-8 ? dot(P - ol, dl) / dd : 0.0, s0, s1);
      float tp = tc + s;
      if (tp > tHit || tp < 0.05) continue;
      float b = length(ol + dl * s - P);
      float r0 = max(0.012, pixA * tp * 0.6);
      float lenEff = min(0.44 * iz, 0.04 / max(sqrt(dd), 1e-3));
      vec3 pc = iced ? mix(WHT, ICE, h * 2.0) : ((h < 0.12) ? altCol(zc) : mix(WHT, baseCol(zc), 0.35));
      glow += pc * (6.0 * exp(-b / r0) * lenEff * (0.012 / r0) + 0.017 * exp(-12.0 * b)) * exp(-tp * FOG) * pBoost;
    }
  }

  vec3 col = glow;
  vec3 p = ro + rd * tHit;
  vec3 surf;
  if (mat == 2) surf = tubeCol;
  else if (mat == 1) surf = ringLight(p.z) * (iced ? 0.025 : 0.014);
  else surf = wallShade(p, rd, tHit, pixA * tHit);
  col += surf * exp(-tHit * FOG);

  float fz = cz + 90.0;
  vec3 toFar = normalize(vec3(path(fz), fz) - ro);
  float cd = max(dot(rd, toFar), 0.0);
  float core = pow(cd, 900.0) + pow(cd, 60.0) * 0.10;
  col += mix(baseCol(fz), WHT, 0.4) * core * smoothstep(20.0, 70.0, tHit) * (1.0 + 0.8 * exp(-uBeatPh * 4.0));
  fragColor = vec4(min(col, vec3(500.0)) * uHdrScale, 1.0);
}`;

const BLOOM = `#version 300 es
precision highp float;
out vec4 fragColor;
${COMMON}
uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uHdrInv, uMaxLod;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 res = vec2(textureSize(uScene, 0));
  vec3 bloom = vec3(0.0);
  float wsum = 0.0;
  for (int l = 1; l <= 6; l++) {
    float lf = min(float(l), uMaxLod);
    vec2 tx = exp2(lf) / res;
    vec3 b = textureLod(uScene, uv, lf).rgb * 4.0;
    b += textureLod(uScene, uv + vec2(tx.x, 0.0), lf).rgb + textureLod(uScene, uv - vec2(tx.x, 0.0), lf).rgb;
    b += textureLod(uScene, uv + vec2(0.0, tx.y), lf).rgb + textureLod(uScene, uv - vec2(0.0, tx.y), lf).rgb;
    float wl = 1.0 / (1.0 + 0.25 * float(l));
    bloom += b / 8.0 * wl;
    wsum += wl;
  }
  bloom = bloom / wsum * uHdrInv;
  vec3 st = vec3(0.0);
  if (uMode > 1.5) {                                   // 4-point diamond star glints
    vec2 px = 2.0 / res;
    for (int k = 1; k <= 6; k++) {
      float fk = float(k);
      vec2 o1 = vec2(px.x * fk * 2.5, 0.0), o2 = vec2(0.0, px.y * fk * 2.5);
      vec3 s = max(textureLod(uScene, uv + o1, 1.0).rgb * uHdrInv - 1.2, 0.0) + max(textureLod(uScene, uv - o1, 1.0).rgb * uHdrInv - 1.2, 0.0)
             + max(textureLod(uScene, uv + o2, 1.0).rgb * uHdrInv - 1.2, 0.0) + max(textureLod(uScene, uv - o2, 1.0).rgb * uHdrInv - 1.2, 0.0);
      st += s * exp(-fk * 0.5) * mix(vec3(1.0), rainbow(fk / 7.0 + uHue), 0.4);
    }
  }
  // rgb = bloom, packed with star glints (star scaled into the same buffer; post splits by mode)
  fragColor = vec4(bloom + st * 0.25, 1.0);
}`;

const POST = `#version 300 es
precision highp float;
out vec4 fragColor;
${COMMON}
uniform sampler2D uScene, uLogo, uBloomTex;
uniform vec2 uRes;
uniform float uHdrInv, uCA, uBloom, uLogoOn, uLogoAspect, uLogoFrac, uPulse, uTime, uCamZ, uMaxLod, uSpin;

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 cc = uv - 0.5;
  vec2 ca2 = cc * vec2(uRes.x / uRes.y, 1.0);
  float r2 = dot(ca2, ca2);
  vec2 ca = cc * (uCA + 0.007 * r2);
  vec3 col;
  col.r = textureLod(uScene, uv - ca, 0.0).r;
  col.g = textureLod(uScene, uv, 0.0).g;
  col.b = textureLod(uScene, uv + ca, 0.0).b;
  col *= uHdrInv;
  bool iced = uMode > 1.5;

  vec3 bl = textureLod(uBloomTex, uv, 0.0).rgb;
  col += bl * uBloom;

  // logo masks first, so the emblem can stay out of the lettering
  float aS = 0.0, aG = 0.0, aB = 0.0;
  vec2 luv = vec2(-1.0);
  if (uLogoOn > 0.5) {
    float lw = min(uRes.y * 16.0 / 9.0, uRes.x) * uLogoFrac * (1.0 + 0.018 * uPulse);
    luv = (gl_FragCoord.xy - uRes * 0.5) / vec2(lw, lw / uLogoAspect) + 0.5;
    luv.y = 1.0 - luv.y;
    if (all(greaterThan(luv, vec2(0.0))) && all(lessThan(luv, vec2(1.0)))) {
      aS = texture(uLogo, luv).a;
      aG = textureLod(uLogo, luv, 5.0).a * 0.6 + textureLod(uLogo, luv, 6.0).a * 0.4;
      aB = textureLod(uLogo, luv, 3.5).a;
    }
  }

  if (iced) {
    // big chrome cybersigil emblem behind the logo
    float sc = min(uRes.y, uRes.x * 9.0 / 16.0) * 0.23 * (1.0 + 0.04 * uPulse);
    vec2 e = rot(uSpin) * ((gl_FragCoord.xy - uRes * 0.5) / sc);
    float d1 = sigil(vec2(abs(e.x), e.y) * 1.15, 17.0) / 1.15;
    vec2 e2 = rot(PI * 0.5) * e;
    float d2 = sigil(vec2(abs(e2.x), e2.y) * 1.6, 41.0) / 1.6;
    float d = min(d1, d2);
    float stroke = smoothstep(1.5 / sc, 0.0, d);
    float sh = 0.5 + 0.5 * sin(e.y * 3.0 - e.x * 4.0 + uTime * 1.3);
    vec3 chrome = mix(vec3(0.30, 0.40, 0.62), vec3(1.2), sh * sh);
    float a = (0.16 + 0.30 * uPulse) * smoothstep(3.2, 1.0, length(e)) * (1.0 - min(aG * 2.2, 1.0));
    col = col * (1.0 - 0.6 * stroke * a) + (chrome * stroke * 1.3 + ICE * exp(-max(d, 0.0) * 10.0) * 0.18) * a;
  }

  vec3 logoFill = vec3(1.0);
  if (aG > 0.0 || aS > 0.0) {
    vec3 gc = mix(baseCol(uCamZ + 20.0), WHT, 0.15);
    col *= (1.0 - (iced ? 0.9 : 0.75) * min(aB * 1.6, 1.0));
    col += gc * (aG * (1.1 + 1.6 * uPulse) + aB * 0.6 * uPulse) * (iced ? 0.7 : 1.0);
    if (iced) {                                                          // iced logo: bright chrome bands + sparkles
      float band = 0.5 + 0.5 * sin(luv.y * 22.0 - luv.x * 5.0 + uTime * 2.2);
      logoFill = mix(vec3(0.78, 0.86, 1.0), vec3(1.0), pow(band, 0.5));
      vec2 g = floor(luv * vec2(140.0, 74.0));
      float gh = hash31(vec3(g, 3.3));
      float tw = pow(0.5 + 0.5 * sin(uTime * (3.0 + 4.0 * gh) + gh * 50.0), 16.0);
      logoFill = mix(logoFill, vec3(0.55, 0.75, 1.0), step(0.93, gh) * tw);
    }
  }

  col *= 0.85;
  vec3 m = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
  m = pow(m, vec3(1.0 / 2.2));
  m = max(m - 0.012, 0.0) * 1.012;
  m = mix(m, min(logoFill, vec3(1.0)), aS);
  m *= 1.0 - 0.42 * smoothstep(0.15, 0.95, r2);
  m += (hash31(vec3(gl_FragCoord.xy, fract(uTime * 7.31) * 100.0)) - 0.5) * (1.6 / 255.0);
  fragColor = vec4(clamp(m, 0.0, 1.0), 1.0);
}`;

// ---------------------------------------------------------------- WebGL
const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

let progScene, progPost, progBloom, sceneTex = null, sceneFbo = null, bloomTex = null, bloomFbo = null, bloomW = 0, bloomH = 0;
let logoTex = null, logoAspect = 2100 / 1113;
let floatOK = false, sceneW = 0, sceneH = 0, maxLod = 6;
const R = { scale: 0.75, particles: 1 };   // adaptive quality

function initGL() {
  if (!gl) throw new Error('Bu tarayıcı WebGL2 desteklemiyor. Chrome veya Edge ile açın.');
  floatOK = !!gl.getExtension('EXT_color_buffer_float');
  progScene = program(SCENE);
  progPost = program(POST);
  progBloom = program(BLOOM);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  // logo
  logoTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, logoTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  const img = new Image();
  img.onload = () => {
    logoAspect = img.width / img.height;
    gl.bindTexture(gl.TEXTURE_2D, logoTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  img.src = 'logo.png';
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
  const cap = 2560 / Math.max(w, h * 16 / 9);          // keep the post pass sane on 4K / 5K screens
  if (cap < 1) { w = Math.round(w * cap); h = Math.round(h * cap); }
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const bw = Math.max(16, Math.round(w / 4)), bh = Math.max(9, Math.round(h / 4));
  if (bw !== bloomW || bh !== bloomH || !bloomTex) {
    bloomW = bw; bloomH = bh;
    if (bloomTex) gl.deleteTexture(bloomTex);
    if (bloomFbo) gl.deleteFramebuffer(bloomFbo);
    bloomTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, bloomTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, floatOK ? gl.RGBA16F : gl.RGBA8, bw, bh);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bloomFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const sw = Math.max(64, Math.round(w * R.scale)), sh = Math.max(36, Math.round(h * R.scale));
  if (sw === sceneW && sh === sceneH && sceneTex) return;
  sceneW = sw; sceneH = sh;
  if (sceneTex) gl.deleteTexture(sceneTex);
  if (sceneFbo) gl.deleteFramebuffer(sceneFbo);
  sceneTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, sceneTex);
  maxLod = Math.floor(Math.log2(Math.max(sw, sh)));
  const levels = maxLod + 1;
  gl.texStorage2D(gl.TEXTURE_2D, levels, floatOK ? gl.RGBA16F : gl.RGBA8, sw, sh);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  sceneFbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && floatOK) {
    floatOK = false; sceneW = 0; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return resize();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

// ---------------------------------------------------------------- audio analysis
class AudioIn {
  constructor() { this.ctx = null; this.an = null; this.stream = null; this.ok = false; this.label = 'otomatik'; }
  async start(source) {
    this.stop();
    if (source === 'auto') { this.label = 'otomatik'; return; }
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => {});
    let node;
    if (source === 'test') {                         // synthetic 124 BPM kick + hats for testing
      node = this.ctx.createGain();
      const t0 = this.ctx.currentTime + 0.1, spb = 60 / 124;
      for (let i = 0; i < 2000; i++) {
        const t = t0 + i * spb;
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.connect(g).connect(node); o.start(t); o.stop(t + 0.32);
      }
      this.label = 'test sinyali';
    } else {
      if (source === 'system') {
        this.stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        if (!this.stream.getAudioTracks().length) { this.stop(); throw new Error('Paylaşımda ses yok. Paylaşırken "Ses paylaş" kutusunu işaretleyin.'); }
        this.label = 'bilgisayar sesi';
      } else {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
        this.label = 'mikrofon';
      }
      node = this.ctx.createMediaStreamSource(this.stream);
    }
    this.an = this.ctx.createAnalyser();
    this.an.fftSize = 2048;
    this.an.smoothingTimeConstant = 0.0;
    this.an.minDecibels = -95;
    this.an.maxDecibels = -15;
    node.connect(this.an);
    this.freq = new Uint8Array(this.an.frequencyBinCount);
    this.time = new Float32Array(this.an.fftSize);
    this.ok = true;
  }
  stop() {
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ctx = this.an = this.stream = null; this.ok = false;
  }
  band(lo, hi) {
    const hz = this.ctx.sampleRate / this.an.fftSize;
    const a = Math.max(1, Math.floor(lo / hz)), b = Math.max(a + 1, Math.ceil(hi / hz));
    let s = 0;
    for (let i = a; i < b; i++) s += this.freq[i];
    return s / ((b - a) * 255);
  }
  read() {
    this.an.getByteFrequencyData(this.freq);
    this.an.getFloatTimeDomainData(this.time);
    let s = 0;
    for (let i = 0; i < this.time.length; i++) s += this.time[i] * this.time[i];
    const rms = Math.sqrt(s / this.time.length);
    return { bass: this.band(35, 150), mid: this.band(250, 2000), high: this.band(3000, 12000), db: 20 * Math.log10(rms + 1e-7) };
  }
}

// Turns raw band levels into beats, energy and "drop" intensity.
class Music {
  constructor() {
    this.period = 60 / 128; this.lastBeat = -10; this.lastReal = -100; this.beatCount = 0;
    this.prevBass = 0; this.flux = []; this.peak = { bass: 0.2, mid: 0.2, high: 0.2 };
    this.noiseDb = -60; this.maxDb = -30; this.present = false; this.silentFor = 99;
    this.energy = 0; this.surge = 0; this.bass = 0; this.mid = 0; this.high = 0;
    this.beatStrength = 1; this.taps = [];
  }
  fire(now, strength) {
    this.lastBeat = now; this.beatCount++; this.beatStrength = strength;
    return true;
  }
  update(now, dt, a, sens) {
    let beat = false;
    // presence: compare loudness with an adaptive noise floor
    this.noiseDb = Math.min(a.db, this.noiseDb + dt * 0.6);
    this.maxDb = Math.max(a.db, this.maxDb - dt * 0.35);
    const present = a.db > this.noiseDb + 9 / sens && a.db > -72;
    this.silentFor = present ? 0 : this.silentFor + dt;
    this.present = this.silentFor < 2.5;
    // automatic gain per band
    const norm = {};
    for (const k of ['bass', 'mid', 'high']) {
      this.peak[k] = Math.max(a[k], this.peak[k] * Math.exp(-dt / 10), 0.04);
      norm[k] = Math.min(1, a[k] / this.peak[k]);
    }
    const lerp = (x, y, r) => x + (y - x) * (1 - Math.exp(-dt * r));
    this.bass = lerp(this.bass, norm.bass, 18);
    this.mid = lerp(this.mid, norm.mid, 10);
    this.high = lerp(this.high, norm.high, 14);
    const loud = Math.max(0, Math.min(1, 1 + (a.db - this.maxDb) / 14));      // 1 = loudest part of the last minute
    const e = this.present ? 0.55 * loud + 0.45 * (0.6 * norm.bass + 0.4 * norm.mid) : 0;
    this.energy = lerp(this.energy, e, e > this.energy ? 4 : 1.2);
    const drop = this.present ? Math.max(0, Math.min(1, (loud * 0.6 + norm.bass * 0.4 - 0.72) / 0.22)) : 0;
    this.surge = lerp(this.surge, drop, drop > this.surge ? 1.5 : 0.5);

    // onset detection on bass flux with an adaptive threshold
    const flux = Math.max(0, a.bass - this.prevBass);
    this.prevBass = a.bass;
    this.flux.push([now, flux]);
    while (this.flux.length && now - this.flux[0][0] > 1.2) this.flux.shift();
    let m = 0; for (const f of this.flux) m += f[1]; m /= this.flux.length;
    let v = 0; for (const f of this.flux) v += (f[1] - m) ** 2; v = Math.sqrt(v / this.flux.length);
    const since = now - this.lastBeat;
    const onset = this.present && flux > m + v * (1.5 / sens) + 0.012 && a.bass > 0.12;
    if (onset && since > 0.26) {
      if (now - this.lastReal < 2.5) this.learn(now - this.lastReal);
      this.lastReal = now;
      beat = this.fire(now, 0.6 + 0.6 * norm.bass);
    } else if (onset && since < this.period * 0.25) {
      this.lastBeat = now; this.lastReal = now;                   // phase correction after a predicted beat
    } else if (this.present && now - this.lastReal < 5 && since >= this.period * 1.02) {
      beat = this.fire(this.lastBeat + this.period, 0.75);         // keep the groove through quiet bars
    }
    return beat;
  }
  learn(ioi) {
    let p = ioi;
    while (p > 0.85) p /= 2;
    while (p < 0.32) p *= 2;
    const r = p / this.period;
    this.period += (p - this.period) * (r > 0.8 && r < 1.25 ? 0.18 : 0.05);
  }
  tap(now) {
    this.taps = this.taps.filter(t => now - t < 3).concat(now);
    if (this.taps.length >= 3) {
      const d = []; for (let i = 1; i < this.taps.length; i++) d.push(this.taps[i] - this.taps[i - 1]);
      this.period = d.reduce((x, y) => x + y) / d.length;
    }
    this.lastReal = now;
    return this.fire(now, 1.0);
  }
}

// ---------------------------------------------------------------- state
const audio = new AudioIn();
const music = new Music();
const S = {
  camZ: 0, speed: 6, hue: 0, packA: 0, packB: 0, drift: 0, chase: 0, auto: 1, t: 0,
  lastAutoBeat: 0, autoCount: 0, beatTime: -10, beatIdx: 0, down: 0, kick: 1, period: 60 / 128,
};
let running = false, last = 0, fpsAvg = 16.7, frames = 0, qualityTimer = 0;

function step(now, dt) {
  S.t += dt;
  let a = null;
  if (audio.ok) a = audio.read();
  let beat = false, strength = 1;
  if (a) { beat = music.update(now, dt, a, settings.sens); strength = music.beatStrength; }

  // auto pilot: used for "Otomatik" and whenever the room goes quiet
  const wantAuto = !audio.ok || !music.present ? 1 : 0;
  S.auto += (wantAuto - S.auto) * (1 - Math.exp(-dt * (wantAuto ? 0.8 : 3)));
  const autoPeriod = 60 / 128;
  let autoBeat = false;
  if (now - S.lastAutoBeat >= autoPeriod) { S.lastAutoBeat = now - ((now - S.lastAutoBeat) % autoPeriod); autoBeat = true; }
  const cyc = (S.t % 30) / 30;
  const autoEnergy = 0.55 + 0.25 * Math.sin(cyc * Math.PI * 2 - Math.PI / 2);
  const autoSurge = Math.pow(0.5 - 0.5 * Math.cos(cyc * Math.PI * 2), 2);

  const useAuto = S.auto > 0.5;
  if (useAuto ? autoBeat : beat) {
    S.beatTime = now; S.beatIdx = (S.beatIdx + 1) % 64;
    S.down = S.beatIdx % 4 === 0 ? 1 : 0;
    S.kick = useAuto ? 1 : strength;
    S.period = useAuto ? autoPeriod : music.period;
    S.speed += (settings.style === 'renkli' ? 5 : 3) * S.kick;           // camera lurch on the kick
    if (settings.style === 'renkli') S.hue += 0.035;
  }
  const energy = S.auto * autoEnergy + (1 - S.auto) * music.energy;
  const surge = S.auto * autoSurge + (1 - S.auto) * music.surge;
  const high = S.auto * 0.5 + (1 - S.auto) * music.high;

  const fast = settings.style === 'renkli' ? 1.8 : settings.style === 'iced' ? 1.15 : 1.0;
  const target = 8.53 * fast * (0.45 + 0.75 * energy + 0.9 * surge);
  S.speed += (target - S.speed) * (1 - Math.exp(-dt * 2.2));
  S.camZ = (S.camZ + S.speed * dt) % 256;
  S.hue = (S.hue + dt * (0.03 + 0.12 * energy) * (settings.style === 'renkli' ? 1 : 0)) % 1;
  S.packA = (S.packA + dt * (64 / 3) / 16 * (0.7 + energy)) % 1;
  S.packB = (S.packB + dt * (32 / 3) / 16 * (0.7 + energy)) % 1;
  S.drift = (S.drift + dt * (256 / 15) * (0.8 + 0.6 * energy) * fast) % 256;
  const beatPh = Math.min((now - S.beatTime) / S.period, 1.5);
  S.chase = (S.beatIdx * 2 + Math.min(beatPh, 1) * 2) % 128;
  return { energy, surge, high, beatPh };
}

const TWIST = 2 * 2 * Math.PI / 256, ringC = new Float32Array(28 * 4), partC = new Float32Array(20 * 4);
function pathJS(z) {
  const k = 2 * Math.PI / 256;
  return [2.2 * Math.sin(z * k * 3) + 0.7 * Math.sin(z * k * 7 + 1.3), 1.2 * Math.sin(z * k * 2 + 0.7) + 0.45 * Math.cos(z * k * 5 + 0.4)];
}
function planeC(arr, i, z) {
  const c = pathJS(z), a = -z * TWIST;
  arr[i * 4] = c[0]; arr[i * 4 + 1] = c[1]; arr[i * 4 + 2] = Math.cos(a); arr[i * 4 + 3] = Math.sin(a);
}

function render(st) {
  resize();
  const pulseBase = Math.exp(-st.beatPh * 4.5);
  // scene
  gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
  gl.viewport(0, 0, sceneW, sceneH);
  gl.useProgram(progScene.p);
  const u = progScene.u;
  const fast = settings.style === 'renkli';
  const modeNum = { klasik: 0, renkli: 1, iced: 2 }[settings.style] || 0;
  gl.uniform2f(u.uRes, sceneW, sceneH);
  gl.uniform1f(u.uCamZ, S.camZ);
  gl.uniform1f(u.uBeatPh, st.beatPh);
  gl.uniform1f(u.uDown, S.down);
  gl.uniform1f(u.uSurge, st.surge);
  gl.uniform1f(u.uKickAmt, 0.6 + 0.6 * S.kick);
  gl.uniform1f(u.uEnergy, st.energy);
  gl.uniform1f(u.uHigh, st.high);
  gl.uniform1f(u.uPackA, S.packA);
  gl.uniform1f(u.uPackB, S.packB);
  gl.uniform1f(u.uDrift, S.drift);
  gl.uniform1f(u.uRoll, 0.22 * Math.sin(S.t * Math.PI * 2 / 30) + 0.12 * Math.sin(S.t * Math.PI * 2 / 10 + 1));
  gl.uniform1f(u.uFocal, 0.95 - 0.22 * st.surge - 0.05 * pulseBase * S.kick);
  gl.uniform1f(u.uChase, S.chase);
  gl.uniform1f(u.uWaveSpeed, fast ? 110 : modeNum === 2 ? 90 : 75);
  gl.uniform1f(u.uBeatIdx, S.beatIdx);
  gl.uniform1f(u.uThr, (fast ? 0.93 : modeNum === 2 ? 0.80 : 0.955) - 0.06 * st.surge);
  gl.uniform1f(u.uHdrScale, floatOK ? 1 : 0.25);
  gl.uniform1f(u.uMode, modeNum);
  gl.uniform1f(u.uHue, S.hue);
  gl.uniform1f(u.uTime, S.t % 1000);
  const k0 = Math.floor(S.camZ / 4 - 0.5) + 1, j0 = Math.floor((S.camZ + S.drift) / 2);
  for (let i = 0; i < 28; i++) planeC(ringC, i, (k0 + i + 0.5) * 4);
  for (let i = 0; i < 20; i++) planeC(partC, i, (j0 + i + 0.5) * 2 - S.drift);
  gl.uniform1f(u.uK0, k0);
  gl.uniform1f(u.uJ0, j0);
  gl.uniform4fv(u['uRingC[0]'], ringC);
  gl.uniform4fv(u['uPartC[0]'], partC);
  gl.uniform1i(u.uParticles, R.particles);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindTexture(gl.TEXTURE_2D, sceneTex);
  gl.generateMipmap(gl.TEXTURE_2D);
  // bloom (+ star glints) at quarter resolution
  gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFbo);
  gl.viewport(0, 0, bloomW, bloomH);
  gl.useProgram(progBloom.p);
  const w = progBloom.u;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex); gl.uniform1i(w.uScene, 0);
  gl.uniform2f(w.uRes, bloomW, bloomH);
  gl.uniform1f(w.uHdrInv, floatOK ? 1 : 4);
  gl.uniform1f(w.uMaxLod, maxLod);
  gl.uniform1f(w.uMode, modeNum);
  gl.uniform1f(w.uHue, S.hue);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // post
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(progPost.p);
  const v = progPost.u;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex); gl.uniform1i(v.uScene, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, logoTex); gl.uniform1i(v.uLogo, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, bloomTex); gl.uniform1i(v.uBloomTex, 2);
  gl.uniform2f(v.uRes, canvas.width, canvas.height);
  gl.uniform1f(v.uHdrInv, floatOK ? 1 : 4);
  gl.uniform1f(v.uCA, 0.003 + 0.006 * pulseBase * S.kick);
  gl.uniform1f(v.uBloom, 0.30 + 0.15 * st.energy + 0.12 * pulseBase);
  gl.uniform1f(v.uLogoOn, settings.logo === '1' ? 1 : 0);
  gl.uniform1f(v.uLogoAspect, logoAspect);
  gl.uniform1f(v.uLogoFrac, 0.40);
  gl.uniform1f(v.uPulse, pulseBase * (S.down ? 1 : 0.55));
  gl.uniform1f(v.uTime, S.t % 1000);
  gl.uniform1f(v.uCamZ, S.camZ);
  gl.uniform1f(v.uMaxLod, maxLod);
  gl.uniform1f(v.uMode, modeNum);
  gl.uniform1f(v.uSpin, S.t * 0.08);
  gl.uniform1f(v.uHue, S.hue);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.activeTexture(gl.TEXTURE0);
}

function adaptQuality(dt) {
  fpsAvg += (dt * 1000 - fpsAvg) * 0.05;
  qualityTimer += dt;
  if (qualityTimer < 1.0) return;
  qualityTimer = 0;
  if (fpsAvg > 21) {                                   // too slow (< ~48 fps)
    if (R.scale > 0.52) R.scale = Math.max(0.5, R.scale * 0.88);
    else if (R.particles) R.particles = 0;
    else R.scale = Math.max(0.35, R.scale * 0.9);
  } else if (fpsAvg < 17.6) {                          // holding the refresh rate: add detail back
    if (!R.particles && R.scale >= 0.5) R.particles = 1;
    else if (R.scale < 1) R.scale = Math.min(1, R.scale * 1.05);
  }
}

function hud(st) {
  if (!document.body.classList.contains('hud')) return;
  const bar = x => '█'.repeat(Math.round(Math.max(0, Math.min(1, x)) * 12)).padEnd(12, '·');
  document.getElementById('hud').textContent =
    `stil     ${STYLE_NAMES[settings.style]}  (kumanda ${remoteOK ? 'bağlı' : 'yok'})\n` +
    `kaynak   ${audio.ok ? audio.label : 'otomatik'}${S.auto > 0.5 && audio.ok ? ' (sessiz → otomatik)' : ''}\n` +
    `BPM      ${(60 / S.period).toFixed(1)}\n` +
    `bas      ${bar(music.bass)}\norta     ${bar(music.mid)}\ntiz      ${bar(music.high)}\n` +
    `enerji   ${bar(st.energy)}\ndrop     ${bar(st.surge)}\n` +
    `hassas   ${settings.sens.toFixed(2)}\n` +
    `fps      ${(1000 / fpsAvg).toFixed(0)}  çöz ${(R.scale * 100).toFixed(0)}%  ${floatOK ? 'HDR' : 'LDR'}${R.particles ? '' : ' -parçacık'}`;
}

function frame(ts) {
  if (!running) return;
  const now = ts / 1000;
  const dt = Math.min(0.1, Math.max(0.001, now - (last || now)));
  last = now;
  const st = step(now, dt);
  render(st);
  adaptQuality(dt);
  if ((frames++ & 7) === 0) hud(st);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- UI
const $ = s => document.querySelector(s);
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 1800);
}
function syncButtons() {
  document.querySelectorAll('.seg').forEach(seg => {
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(settings[seg.dataset.key]) === b.dataset.v));
  });
}
document.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  settings[seg.dataset.key] = b.dataset.v; save(); syncButtons();
}));
syncButtons();

// ---------------------------------------------------------------- remote (kumanda.html → every screen)
let remoteOK = false;
function updateRemoteBadge() {
  const el = $('#remote');
  if (el) el.textContent = !CFG.channel ? '' : qs.has('stil') ? 'Görünüm linkten sabitlendi' :
    remoteOK ? `Kumanda bağlı ✓ · ${STYLE_NAMES[settings.style]}` : 'Kumanda bağlanıyor… (internet gerekli)';
}
function applyRemote(cmd) {
  let changed = false;
  if (STYLES.includes(cmd.stil) && cmd.stil !== settings.style) {
    settings.style = cmd.stil; changed = true;
    if (running) toast(STYLE_NAMES[cmd.stil]);
  }
  if ((cmd.logo === '0' || cmd.logo === '1') && cmd.logo !== settings.logo) { settings.logo = cmd.logo; changed = true; }
  if (changed) { save(); syncButtons(); }
  updateRemoteBadge();
}
function startRemote() {                 // called after the shaders are compiled (that can freeze the page for seconds)
  if (!CFG.channel || !window.DPTRemote || qs.has('stil') || startRemote.done) return;
  startRemote.done = true;
  new DPTRemote.Link({
    topic: DPTRemote.topicFor(CFG.channel),
    onState: applyRemote,
    onStatus: ok => { remoteOK = ok; updateRemoteBadge(); },
  });
}
updateRemoteBadge();

let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ }
}
document.addEventListener('visibilitychange', () => { if (running && document.visibilityState === 'visible') keepAwake(); });

const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function fullscreen(on) {
  const d = document, el = d.documentElement;
  try {
    let r;
    if (on && !isFull()) r = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI: 'hide' });
    if (!on && isFull()) r = (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
    if (r && r.catch) r.catch(() => {});
  } catch (e) { /* not allowed right now */ }
}
// The browser only allows fullscreen right after a click. The mic permission prompt throws the page out of
// fullscreen, so whenever we are running but not fullscreen, show a hint and enter fullscreen on the next click.
function updateFsHint() { document.body.classList.toggle('needfs', running && !isFull()); }

async function start() {
  const err = $('#err'); err.style.display = 'none';
  fullscreen(true);
  try {
    await audio.start(qs.get('ses') === 'test' ? 'test' : settings.source);
  } catch (e) {
    console.warn(e);
    audio.stop();
    toast(e.message && e.message.startsWith('Paylaşım') ? e.message : 'Mikrofon izni yok → otomatik modda devam');
  }
  music.present = false; S.auto = audio.ok ? 0.6 : 1;
  running = true; last = 0;
  document.body.classList.add('running');
  keepAwake();
  fullscreen(true);                       // still works if no permission prompt was shown
  setTimeout(updateFsHint, 400);
  requestAnimationFrame(frame);
}
function stop() {
  running = false;
  audio.stop();
  document.body.classList.remove('running');
  fullscreen(false);
  updateFsHint();
}

$('#go').addEventListener('click', start);
window.addEventListener('keydown', e => {
  if (!running) { if (e.key === 'Enter') start(); return; }
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (!document.fullscreenElement) stop(); }
  else if (k === 'f') fullscreen(!isFull());
  else if (k === 'l') { settings.logo = settings.logo === '1' ? '0' : '1'; save(); syncButtons(); toast(settings.logo === '1' ? 'Logo açık' : 'Logo kapalı'); }
  else if (k === 'm') {                                                // local fallback when the remote is unreachable
    settings.style = settings.style === 'iced' ? 'renkli' : 'iced'; save();
    toast(`${STYLE_NAMES[settings.style]} · sadece bu ekran`); updateRemoteBadge();
  }
  else if (k === 'h') document.body.classList.toggle('hud');
  else if (k === 'arrowup') { settings.sens = Math.min(3, +(settings.sens + 0.1).toFixed(2)); save(); toast(`Hassasiyet ${settings.sens.toFixed(1)}`); }
  else if (k === 'arrowdown') { settings.sens = Math.max(0.4, +(settings.sens - 0.1).toFixed(2)); save(); toast(`Hassasiyet ${settings.sens.toFixed(1)}`); }
  else if (k === 'b' || k === ' ') { music.tap(performance.now() / 1000); }
});
document.addEventListener('fullscreenchange', updateFsHint);
document.addEventListener('webkitfullscreenchange', updateFsHint);
canvas.addEventListener('click', () => { if (running && !isFull()) fullscreen(true); });
document.getElementById('fsHint').addEventListener('click', () => fullscreen(true));
canvas.addEventListener('dblclick', () => { if (isFull()) fullscreen(false); });
let idleT = 0;
window.addEventListener('mousemove', () => {
  document.body.classList.remove('idle'); clearTimeout(idleT);
  idleT = setTimeout(() => document.body.classList.add('idle'), 2000);
});

try {
  initGL();
  resize();
  setTimeout(startRemote, 300);
  window.addEventListener('resize', resize);
  // gentle preview behind the start menu
  running = true; S.auto = 1;
  const preview = ts => {
    if (document.body.classList.contains('running')) return;
    const now = ts / 1000, dt = Math.min(0.1, Math.max(0.001, now - (last || now))); last = now;
    render(step(now, dt)); adaptQuality(dt);
    requestAnimationFrame(preview);
  };
  running = false;
  requestAnimationFrame(preview);
  if (qs.get('baslat') === '1') start();
} catch (e) {
  console.error(e);
  const err = $('#err'); err.textContent = e.message; err.style.display = 'block';
  startRemote();
}
