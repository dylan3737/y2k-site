// Vectors, soft shapes and light for the egg, which gives a shape (map) and what
// it is made of (mat); render() lights it and
// writes float RGBA, depth and a mark for what glows.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static inline V v(float x, float y, float z) { V r = {x, y, z}; return r; }
static inline V add(V a, V b) { return v(a.x+b.x, a.y+b.y, a.z+b.z); }
static inline V sub(V a, V b) { return v(a.x-b.x, a.y-b.y, a.z-b.z); }
static inline V mul(V a, float s) { return v(a.x*s, a.y*s, a.z*s); }
static inline V had(V a, V b) { return v(a.x*b.x, a.y*b.y, a.z*b.z); }
static inline float dot(V a, V b) { return a.x*b.x + a.y*b.y + a.z*b.z; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V nrm(V a) { return mul(a, 1.f / (len(a) + 1e-9f)); }
static inline V cross(V a, V b) { return v(a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x); }
static inline V lerp(V a, V b, float t) { return add(a, mul(sub(b, a), t)); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float ss(float a, float b, float x) { float t = cl((x-a)/(b-a), 0, 1); return t*t*(3-2*t); }
static inline float smin(float a, float b, float k) { float h = fmaxf(k - fabsf(a-b), 0) / k; return fminf(a, b) - h*h*k*0.25f; }
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }

typedef struct { V a, b; float ra, rb; } Cone;
static inline float cone(V p, const Cone *c, float *t) {
  V ab = sub(c->b, c->a), ap = sub(p, c->a);
  float h = cl(dot(ap, ab) / dot(ab, ab), 0, 1); if (t) *t = h;
  return len(sub(ap, mul(ab, h))) - mixf(c->ra, c->rb, h);
}
// A smooth line through points, cut into short pieces.
typedef struct { Cone c[260]; float at[261]; int n; V mid; float R; } Chain;
static void build(Chain *ch, const float (*k)[4], int n, int per) {
  ch->n = 0; float s = 0; V prev = v(0,0,0); float pr = 0;
  for (int i = 0; i < n - 1; i++) for (int j = 0; j <= per; j++) {
    if (j == per && i < n - 2) continue;
    float t = (float)j / per, q[4];
    for (int d = 0; d < 4; d++) {
      float p1 = k[i][d], p2 = k[i+1][d], p0 = i ? k[i-1][d] : 2*p1 - p2, p3 = i < n-2 ? k[i+2][d] : 2*p2 - p1;
      q[d] = 0.5f * (2*p1 + (p2-p0)*t + (2*p0-5*p1+4*p2-p3)*t*t + (3*p1-p0-3*p2+p3)*t*t*t);
    }
    V p = v(q[0], q[1], q[2]);
    if (i || j) { Cone c = {prev, p, pr, q[3]}; ch->at[ch->n] = s; s += len(sub(p, prev)); ch->c[ch->n++] = c; ch->at[ch->n] = s; }
    prev = p; pr = q[3];
  }
  V lo = v(1e9,1e9,1e9), hi = v(-1e9,-1e9,-1e9);
  for (int i = 0; i < ch->n; i++) for (int e = 0; e < 2; e++) { V p = e ? ch->c[i].b : ch->c[i].a; float r = e ? ch->c[i].rb : ch->c[i].ra;
    lo = v(fminf(lo.x,p.x-r), fminf(lo.y,p.y-r), fminf(lo.z,p.z-r)); hi = v(fmaxf(hi.x,p.x+r), fmaxf(hi.y,p.y+r), fmaxf(hi.z,p.z+r)); }
  ch->mid = mul(add(lo, hi), 0.5f); ch->R = len(sub(hi, lo)) * 0.5f;
}
static float chain(V p, const Chain *ch, float *at, int *seg) {
  float d = 1e9;
  for (int i = 0; i < ch->n; i++) { float t, q = cone(p, &ch->c[i], &t); if (q < d) { d = q; if (at) { *at = mixf(ch->at[i], ch->at[i+1], t); *seg = i; } } }
  return d;
}
static inline float far_(V p, const Chain *ch) { return len(sub(p, ch->mid)) - ch->R; }

static float ell(V p, V c, V r) { V q = sub(p, c); V a = v(q.x/r.x, q.y/r.y, q.z/r.z); float k0 = len(a), k1 = len(v(a.x/r.x, a.y/r.y, a.z/r.z)); return k0 * (k0 - 1) / (k1 + 1e-6f); }
static inline float hsh(int x, int y, int z) { unsigned n = (unsigned)x*73856093u ^ (unsigned)y*19349663u ^ (unsigned)z*83492791u; n = (n ^ (n >> 13)) * 1274126177u; return ((n ^ (n >> 16)) & 0xffff) / 65535.f; }

static float noise(V p) { int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float x = p.x-X, y = p.y-Y, z = p.z-Z; x = x*x*(3-2*x); y = y*y*(3-2*y); z = z*z*(3-2*z);
  #define N(i,j,k) hsh(X+i,Y+j,Z+k)
  return mixf(mixf(mixf(N(0,0,0),N(1,0,0),x), mixf(N(0,1,0),N(1,1,0),x), y), mixf(mixf(N(0,0,1),N(1,0,1),x), mixf(N(0,1,1),N(1,1,1),x), y), z); }
static float fbm(V p) { return .55f*noise(p) + .3f*noise(mul(p, 2.1f)) + .15f*noise(mul(p, 4.3f)); }


typedef struct { float d; int m; } H;
#define PUT(D, M) do { float d_ = (D); if (d_ < h.d) { h.d = d_; h.m = (M); } } while (0)
typedef struct { V c, e; float g, s, tr, soft; } Mat; // colour, light it gives, gloss, shine, light through it, how far its bumps are smoothed
static V hex(int c) { V r = v(((c>>16)&255)/255.f, ((c>>8)&255)/255.f, (c&255)/255.f); return v(powf(r.x,2.2f), powf(r.y,2.2f), powf(r.z,2.2f)); }
static H map(V p);
static Mat mat(V p, V n, int m);
static V flip(V q) { return v(q.x, q.y, fabsf(q.z)); }
static V flipx(V q) { return v(fabsf(q.x), q.y, q.z); }
static V rotz(V p, float a) { float c = cosf(a), s = sinf(a); return v(c*p.x - s*p.y, s*p.x + c*p.y, p.z); }
static V rotx(V p, float a) { float c = cosf(a), s = sinf(a); return v(p.x, c*p.y - s*p.z, s*p.y + c*p.z); }
static V roty(V p, float a) { float c = cosf(a), s = sinf(a); return v(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
static float seg(V p, V a, V b, float ra, float rb) { Cone c = {a, b, ra, rb}; return cone(p, &c, 0); }
static float ball(V p, V c, float r) { return len(sub(p, c)) - r; }
static V KEY = {.92f,.87f,.8f}, RIM = {1.1f,.74f,.36f};
static float shadow(V p, V l) { float r = 1, j = hsh(p.x*4001, p.y*3001, p.z*5003), t = .1f + .06f*j;
  for (int i = 0; i < 120 && t < 3.6f; i++) { float d = map(add(p, mul(l, t))).d; if (d < .001f) return 0; r = fminf(r, 4*d/t); t += cl(d*.45f, .015f, .22f) * (.8f + .4f*j); }
  return ss(0, 1, r); }
static float ao(V p, V n) { float o = 0, w = 1; for (int i = 1; i < 6; i++) { float h = .06f * i * (1 + i*.2f); o += (h - map(add(p, mul(n, h))).d) * w; w *= .72f; } return cl(1 - 1.15f*o, 0, 1); }
static V grad(V p, float e) { return nrm(v(map(v(p.x+e,p.y,p.z)).d - map(v(p.x-e,p.y,p.z)).d, map(v(p.x,p.y+e,p.z)).d - map(v(p.x,p.y-e,p.z)).d, map(v(p.x,p.y,p.z+e)).d - map(v(p.x,p.y,p.z-e)).d)); }
static V shade(V p, V rd, int m, V side) { // `side` turns the light with the creature, so it always falls from the front left
  V n = grad(p, .006f); Mat a = mat(p, n, m); if (a.soft > 0) { n = grad(p, a.soft); a = mat(p, n, m); }
  if (dot(n, rd) > 0) n = mul(n, -1);
  V fr3 = mul(rd, -1), up = v(0,1,0); V kd = nrm(add(add(mul(side, -.5f), mul(up, .95f)), mul(fr3, .75f))), rl = nrm(add(add(mul(side, .85f), mul(up, .5f)), mul(fr3, -.55f)));
  float occ = .25f + .75f*ao(p, n), sh = shadow(add(p, mul(n, .05f)), kd), w = cl((dot(n, kd) + .25f) / 1.25f, 0, 1), df = w * mixf(.3f, 1, sh), fr = powf(1 - cl(-dot(n, rd), 0, 1), 3);
  V L = mul(KEY, 1.75f*df); L = add(L, mul(v(.44f,.46f,.56f), (.55f + .45f*n.y) * occ * .62f)); L = add(L, mul(v(.5f,.28f,.3f), (.5f - .5f*n.y) * occ * .3f)); L = add(L, mul(RIM, cl(dot(n, rl), 0, 1) * .75f * occ));
  V col = had(a.c, L); if (a.tr > 0) col = add(col, mul(had(a.c, RIM), (cl(-dot(n, rl), 0, 1)*.8f + cl(-dot(n, kd), 0, 1)*.8f + .15f) * a.tr));
  V hv = nrm(sub(kd, rd)); col = add(col, mul(KEY, powf(cl(dot(n, hv), 0, 1), a.g) * a.s * sh)); if (a.s < .9f) col = add(col, mul(RIM, fr * .32f * occ * (a.g < 150)));
  return add(col, a.e);
}
static void render(const char *out, int W, int Hh, float yaw, float pit, V mid, float tall, int glowMat) {
  float *o = calloc(W * Hh * 6, 4), cy = cosf(yaw), sy = sinf(yaw), cp = cosf(pit), sp = sinf(pit), D = tall * 2.6f; V side = v(cy, 0, -sy);
  #pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < Hh; y++) for (int x = 0; x < W; x++) {
    float X = (x + .5f - W*.5f) / Hh * tall, Y = -(y + .5f - Hh*.5f) / Hh * tall; V ro = v(0,0,D), rd = nrm(v(X, Y, -D));
    #define TW(q) ({ V r = v((q).x, (q).y*cp + (q).z*sp, -(q).y*sp + (q).z*cp); v(r.x*cy + r.z*sy, r.y, -r.x*sy + r.z*cy); })
    ro = add(TW(ro), mid); rd = TW(rd); float t = D - tall * .95f; H h; int hit = 0;
    for (int i = 0; i < 360 && t < D + tall*1.2f; i++) { h = map(add(ro, mul(rd, t))); if (h.d < tall * .00022f) { hit = 1; break; } t += h.d * .85f; }
    float *q = o + (y*W + x) * 6; q[4] = 99; if (hit) { V k = shade(add(ro, mul(rd, t)), rd, h.m, side); q[0] = k.x; q[1] = k.y; q[2] = k.z; q[3] = 1; q[4] = t * 6.f / tall; q[5] = h.m == glowMat ? 3 : h.m == 0 ? 0 : 1; }
  }
  FILE *f = fopen(out, "wb"); fwrite(o, 4, W * Hh * 6, f); fclose(f); free(o);
}
