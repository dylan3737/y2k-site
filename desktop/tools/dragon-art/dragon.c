// The dragon at every age, smooth and rounded: one smooth 3D form (a signed distance field), lit and
// ray marched. build.py runs it. It writes float RGBA + depth + part.
// The dragon faces -x, y is up, z is its left side.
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

enum { SKIN, HORN, WINGM, EYE, BLADE, GOLD, TOOTH };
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

// --- The skeleton ---------------------------------------------------------------
static Chain SPINE, LEG[4], HORNS[2][2], SPK[20], ARMW[2], FING[2][4], CLAW[4][3]; static int NSPK; static V FOOT[4];
static V TRI[2][5][3], HO, TAILP, wingMid[2]; static float wingR[2], FLAP, HA, HY, EYEO = 1, SWAY;
// Its ages: hatchling, drake, wyvern, elder. hs head, wi wings, ho horns, sp spikes, lg legs, hx how far back the hind legs are, tm the moon.
static int AGE = 1, FLY = 0; static float HS = 1.06f, TM = 1; static V NK; static Chain BEARD, HORN3[2];
static const struct { float hs, wi, ho, sp, lg, hx, tm, chest[6], head[2]; int n; float sp_[13][4]; } AGES[4] = {
  {1.2f, .5f, .55f, .75f, .84f, -.02f, .72f, {-.5f,1.22f,.5f,.54f,.5f,0}, {-1.12f,2.5f}, 10, {{-1.0f,2.2f,0,.36f},{-.86f,1.86f,0,.42f},{-.66f,1.46f,0,.54f},{-.12f,1.14f,0,.64f},{.42f,1.0f,0,.58f},{.88f,.8f,0,.4f},{1.28f,.56f,.05f,.27f},{1.66f,.44f,.14f,.2f},{1.94f,.62f,.22f,.145f},{1.98f,.94f,.24f,.09f}}},
  {1.06f, 1, 1, 1, 1, 0, 1, {-.5f,1.5f,.62f,.66f,.6f,0}, {-1.42f,3.34f}, 12, {{-1.25f,3.0f,0,.36f},{-1.08f,2.62f,0,.4f},{-.92f,2.18f,0,.5f},{-.6f,1.66f,0,.7f},{-.05f,1.36f,0,.8f},{.5f,1.2f,0,.74f},{1.02f,.98f,0,.52f},{1.5f,.68f,.04f,.35f},{2.0f,.46f,.18f,.26f},{2.48f,.52f,.4f,.19f},{2.74f,.9f,.52f,.14f},{2.72f,1.3f,.55f,.095f}}},
  {1.0f, 1.42f, 1.25f, 1.15f, 1.06f, .22f, 1.12f, {-.52f,1.62f,.68f,.76f,.64f,0}, {-1.78f,4.02f}, 13, {{-1.6f,3.7f,0,.34f},{-1.36f,3.3f,0,.38f},{-1.1f,2.78f,0,.44f},{-.94f,2.28f,0,.55f},{-.6f,1.76f,0,.76f},{.05f,1.46f,0,.86f},{.7f,1.3f,0,.8f},{1.3f,1.04f,0,.56f},{1.84f,.7f,.05f,.39f},{2.44f,.48f,.2f,.29f},{2.98f,.56f,.45f,.21f},{3.26f,1.0f,.58f,.15f},{3.2f,1.48f,.6f,.1f}}},
  {1.06f, 1.75f, 1.6f, 1.35f, 1.16f, .32f, 1.35f, {-.55f,1.74f,.78f,.84f,.72f,0}, {-2.02f,4.5f}, 13, {{-1.8f,4.16f,0,.37f},{-1.5f,3.7f,0,.42f},{-1.2f,3.1f,0,.5f},{-1.02f,2.5f,0,.62f},{-.66f,1.92f,0,.85f},{.05f,1.58f,0,.96f},{.8f,1.42f,0,.9f},{1.5f,1.12f,0,.64f},{2.1f,.76f,.05f,.45f},{2.8f,.5f,.2f,.33f},{3.42f,.56f,.45f,.24f},{3.76f,1.06f,.6f,.175f},{3.7f,1.66f,.62f,.115f}}} };
static void setup(void) {
  #define A AGES[AGE]
  float w1 = SWAY, sp[13][4]; HS = A.hs; TM = A.tm; int n = A.n;
  for (int i = 0; i < n; i++) { memcpy(sp[i], A.sp_[i], 16); float k = i < n-4 ? 0 : i == n-4 ? .3f : i == n-3 ? .7f : i == n-2 ? 1 : 1.1f; sp[i][2] += w1*k; if (FLY && i > n-6) { sp[i][1] += .16f*(i-n+6); } }
  build(&SPINE, sp, n, 20); TAILP = v(sp[n-1][0], sp[n-1][1], sp[n-1][2]);
  for (int s = 0; s < 2; s++) { float z = s ? -1 : 1, f = s ? -.3f : 0, b = s ? .28f : 0, L = A.lg, hx = A.hx, rd = AGE == 0 ? .86f : AGE == 3 ? 1.12f : 1;
    if (!FLY) {
      float fl[][4] = {{-.5f,1.45f*L,.42f*z,.4f*rd}, {-.46f+f*.5f,.95f*L,.6f*z*rd,.33f*rd}, {-.52f+f,.5f*L,.62f*z*rd,.24f*rd}, {-.56f+f,.24f,.62f*z*rd,.24f*rd}}; build(&LEG[s], fl, 4, 12); FOOT[s] = v(-.68f+f, .17f, .63f*z*rd);
      float hl[][4] = {{.72f+hx,1.12f*L,.4f*z,.58f*rd}, {.62f+b+hx,.8f*L,.62f*z*rd,.46f*rd}, {.74f+b+hx,.45f*L,.68f*z*rd,.27f*rd}, {.64f+b+hx,.24f,.68f*z*rd,.25f*rd}}; build(&LEG[2+s], hl, 4, 12); FOOT[2+s] = v(.5f+b+hx, .17f, .69f*z*rd);
    } else { // in the air its legs fold: forepaws under its chest, hind legs trailing
      float fl[][4] = {{-.5f,1.42f*L,.42f*z,.4f*rd}, {-.3f,.92f*L,.58f*z*rd,.31f*rd}, {-.62f+f*.4f,.68f*L,.6f*z*rd,.23f*rd}, {-.8f+f*.4f,.66f*L,.6f*z*rd,.21f*rd}}; build(&LEG[s], fl, 4, 12); FOOT[s] = v(-.92f+f*.4f, .62f*L, .6f*z*rd);
      float hl[][4] = {{.72f+hx,1.1f*L,.4f*z,.56f*rd}, {.82f+hx,.7f*L,.6f*z*rd,.42f*rd}, {1.2f+hx+b*.4f,.5f*L,.64f*z*rd,.25f*rd}, {1.36f+hx+b*.4f,.42f*L,.64f*z*rd,.23f*rd}}; build(&LEG[2+s], hl, 4, 12); FOOT[2+s] = v(1.3f+hx+b*.4f, .32f*L, .64f*z*rd);
    }
    float o = A.ho, u = .5f + .5f*o; float a[][4] = {{.1f,.42f,.3f*z,.17f*u}, {.1f+.32f*o,.42f+.28f*o,(.3f+.12f*o)*z,.15f*u}, {.1f+.74f*o,.42f+.44f*o,(.3f+.2f*o)*z,.1f*u}, {.1f+1.16f*o,.42f+.68f*o,(.3f+.22f*o)*z,.028f}}; build(&HORNS[s][0], a, 4, 14);
    float o2 = fminf(o, 1.25f); float c[][4] = {{.3f,-.08f,.52f*z,.12f*u}, {.3f+.3f*o2,-.02f,(.52f+.18f*o2)*z,.09f*u}, {.3f+.58f*o2,-.08f+.2f*o2,(.52f+.26f*o2)*z,.025f}}; build(&HORNS[s][1], c, 3, 12);
    float e[][4] = {{-.2f,.56f,.2f*z,.1f}, {-.02f,.78f,.26f*z,.08f}, {.22f,.96f,.3f*z,.022f}}; build(&HORN3[s], e, 3, 8);
    for (int l = 0; l < 2; l++) for (int i = 0; i < 3; i++) { V F = FOOT[l*2+s]; float o = (i-1)*.17f; float cw[][4] = {{F.x-.27f,F.y-.04f,F.z+o*1.1f,.07f}, {F.x-.37f,F.y-.06f,F.z+o*1.2f,.055f}, {F.x-.46f,F.y-.11f,F.z+o*1.25f,.02f}}; build(&CLAW[l*2+s][i], cw, 3, 3); }
  }
  HO = v(A.head[0], A.head[1], 0); NSPK = 0; float bd[][4] = {{-.55f,-.42f,0,.1f}, {-.5f,-.62f,0,.075f}, {-.36f,-.82f,0,.02f}}; build(&BEARD, bd, 3, 8);
  float end = SPINE.at[SPINE.n] - 1.0f;
  for (float s = .55f; s < end && NSPK < 20; ) { int i = 0; while (i < SPINE.n - 1 && SPINE.at[i+1] < s) i++;
    Cone *c = &SPINE.c[i]; float t = (s - SPINE.at[i]) / (SPINE.at[i+1] - SPINE.at[i]); V p = lerp(c->a, c->b, t), dir = nrm(sub(c->b, c->a)); float r = mixf(c->ra, c->rb, t);
    V up = nrm(cross(dir, v(0,0,-1))); float h = .26f * A.sp * (s < 1 ? .85f : 1) * mixf(1, .4f, cl((s-end*.6f)/(end*.4f), 0, 1));
    V a = add(p, mul(up, r - .05f)), e = add(add(p, mul(up, r + h*.72f)), mul(dir, h*.45f)); float q[][4] = {{a.x,a.y,a.z,h*.62f}, {e.x,e.y,e.z,h*.2f}}; build(&SPK[NSPK++], q, 2, 2); s += h * 1.75f; }
  { int i = 0; while (i < SPINE.n - 1 && SPINE.at[i+1] < SPINE.at[SPINE.n]*.2f) i++; NK = v(i, 0, 0); }
  float by = AGE == 0 ? -.36f : AGE == 2 ? .12f : AGE == 3 ? .24f : 0; // how high its shoulders are
  for (int s = 0; s < 2; s++) { float z = s ? -1 : 1, w = FLAP, K_ = A.wi;
    #define WP(X,Y,Z) ({ float y_ = 1.8f + ((Y)-1.8f)*K_, z_ = .36f + ((Z)-.36f)*K_; v(-.1f + ((X)+.1f)*K_, by + 2.0f + (y_-2.0f)*cosf(w) - (z_-.3f)*sinf(w), z*(.3f + (z_-.3f)*cosf(w) + (y_-2.0f)*sinf(w))); })
    float lag = w * .35f; (void)lag; V R = WP(-.1f,1.8f,.36f), E = WP(.5f,2.55f,.75f), W = WP(.2f,3.75f,1.1f);
    V Q[4] = {WP(1.35f,4.75f,1.95f), WP(2.45f,4.1f,2.25f), WP(2.6f,3.0f,1.95f), WP(1.9f,2.1f,1.2f)}, B = v(-.1f + .9f*fminf(K_,1.2f), by + 1.45f, .3f*z); if (AGE == 0) B = v(.4f, 1.2f, .3f*z);
    float u = .55f + .45f*K_; float ar[][4] = {{R.x,R.y,R.z,.27f*u}, {E.x,E.y,E.z,.15f*u}, {W.x,W.y,W.z,.12f*u}}; build(&ARMW[s], ar, 3, 16);
    for (int i = 0; i < 4; i++) { V m = add(lerp(W, Q[i], .5f), v(-.08f, (.14f - i*.04f)*K_, z*.08f)); float fi[][4] = {{W.x,W.y,W.z,.105f*u}, {m.x,m.y,m.z,.062f*u}, {Q[i].x,Q[i].y,Q[i].z,.03f}}; build(&FING[s][i], fi, 3, 12); }
    V P[6] = {Q[0], Q[1], Q[2], Q[3], B, E}; for (int i = 0; i < 5; i++) { TRI[s][i][0] = W; TRI[s][i][1] = P[i]; TRI[s][i][2] = P[i+1]; }
    wingMid[s] = mul(add(add(Q[0], B), add(W, Q[2])), .25f); wingR[s] = 0; V all[8] = {R,E,W,Q[0],Q[1],Q[2],Q[3],B}; for (int i = 0; i < 8; i++) wingR[s] = fmaxf(wingR[s], len(sub(all[i], wingMid[s])) + .35f);
  }
}
// One panel of a wing: between two fingers, its free edge cut in a curve, billowing.
static float panel(V p, const V *t, int i, int s) {
  V a = t[0], e1 = sub(t[1], a), e2 = sub(t[2], a), n = cross(e1, e2); float A2 = dot(n, n); V q = sub(p, a);
  float u = dot(cross(q, e2), n) / A2, w = dot(cross(e1, q), n) / A2, S = u + w, a_ = cl(w / (S + 1e-5f), 0, 1);
  V N = mul(n, 1.f / sqrtf(A2)); float h = dot(q, N);
  float sag = 4*a_*(1-a_) * cl(S, 0, 1) * (i < 3 ? .26f : .08f) * (s ? -1 : 1);
  float cu = cl(u, 0, 1), cw = cl(w, 0, 1); if (cu + cw > 1) { float k = 1 / (cu + cw); cu *= k; cw *= k; }
  V on = add(add(mul(e1, cu), mul(e2, cw)), mul(N, sag));
  float d;
  if (u >= 0 && w >= 0 && S <= 1) d = fabsf(h - sag) * .82f; else d = len(sub(q, on)) * .8f;
  float lim = 1 - (i < 4 ? .34f : 0) * powf(4*a_*(1-a_), .8f);
  float L = sqrtf(A2) / len(sub(e2, e1));
  return smax(d - .012f, (S - lim) * L * .7f, .01f);
}

#define HS 1.42f
static float ell(V p, V c, V r) { V q = sub(p, c); V a = v(q.x/r.x, q.y/r.y, q.z/r.z); float k0 = len(a), k1 = len(v(a.x/r.x, a.y/r.y, a.z/r.z)); return k0 * (k0 - 1) / (k1 + 1e-6f); }
static V toHead(V p) { V q = mul(sub(p, HO), 1/HS); float c = cosf(HA), s = sinf(HA); q = v(c*q.x + s*q.y, -s*q.x + c*q.y, q.z); c = cosf(HY); s = sinf(HY); return v(c*q.x - s*q.z, q.y, s*q.x + c*q.z); }
// Eyes like the Reaper's: tall ovals of light, which close to a slit.
static const V EC = {-.46f,.1f,.36f}; static V ER = {.115f,.17f,.112f}; static int EYES = 1; static float LIDY;
static V flip(V q) { return v(q.x, q.y, fabsf(q.z)); }
static float lipY(V f) { return -.32f + .17f * ss(-.72f, -.3f, f.x) * ss(.15f, .4f, f.z) + .03f*cosf(f.z*9) * ss(-.7f,-1.f,f.x); }
static float headSkin(V q) {
  V f = flip(q); float d = ell(f, v(0,.08f,0), v(.68f,.57f,.58f));
  d = smin(d, ell(f, v(-.62f,-.2f,0), v(.44f,.27f,.36f)), .3f);
  d = smin(d, ell(f, v(-.18f,-.2f,.26f), v(.36f,.26f,.27f)), .2f);          // cheeks
  d = smin(d, ell(f, v(-.93f,-.08f,.13f), v(.12f,.1f,.11f)), .13f);        // nose
  d = smax(d, -ell(f, v(-1.03f,-.05f,.14f), v(.045f,.032f,.036f)), .04f);
  float m = f.y - lipY(f); if (f.x < -.2f) d += .022f * expf(-m*m*2200) * ss(-.25f, -.4f, f.x);  // the line of its mouth
d = smax(d, -ell(f, add(EC, v(-.05f,0,.05f)), v(.16f,.24f,.16f)), .06f);
  if (EYES != 1 && EYEO < .99f) d = smin(d, smax(ell(f, EC, mul(ER, 1.13f)), LIDY - (f.y - EC.y), .015f), .03f);  // the lid, only as it blinks
  return d;
}
typedef struct { float d; int m; } H;
#define PUT(D, M) do { float d_ = (D); if (d_ < h.d) { h.d = d_; h.m = M; } } while (0)
static H map(V p) {
  H h = {1e9f, SKIN}; float d, b;
  d = (b = far_(p, &SPINE)) < .4f ? smin(chain(p, &SPINE, 0, 0), ell(p, v(AGES[AGE].chest[0],AGES[AGE].chest[1],0), v(AGES[AGE].chest[2],AGES[AGE].chest[3],AGES[AGE].chest[4])), .3f) : b;
  for (int i = 0; i < 4; i++) if ((b = far_(p, &LEG[i])) < fminf(d, 9) + .45f) {
    d = smin(d, b > .45f ? b : chain(p, &LEG[i], 0, 0), .22f);
    V F = FOOT[i]; float ft = ell(p, F, v(.3f,.18f,.27f)); for (int k = -1; k < 2; k++) ft = smin(ft, len(sub(p, v(F.x-.2f, F.y-.045f, F.z + k*.17f))) - .12f, .06f); d = smin(d, ft, .12f); }
  for (int s = 0; s < 2; s++) if ((b = far_(p, &ARMW[s])) < d + .3f) d = smin(d, chain(p, &ARMW[s], 0, 0), .24f);
  V q = toHead(p); float hb = len(sub(q, v(.1f,.15f,0))) - (AGE == 3 ? 2.2f : 1.75f);
  if (hb < .3f) { V f = flip(q); d = smin(d, headSkin(q) * HS, .22f); PUT(ell(f, EC, ER) * HS, EYE);
    Cone fa = {v(-.8f,-.24f,.27f), v(-.815f,-.4f,.29f), .042f, .012f}; PUT(cone(f, &fa, 0) * HS, TOOTH);
    for (int i = 0; i < 2; i++) PUT(chain(v(q.x,q.y,f.z), &HORNS[0][i], 0, 0) * HS, HORN);
    if (AGE == 3) { PUT(chain(v(q.x,q.y,f.z), &HORN3[0], 0, 0) * HS, HORN); PUT(chain(q, &BEARD, 0, 0) * HS, HORN); }
  } else d = fminf(d, hb * HS);
  PUT(d, SKIN);
  for (int i = 0; i < 4; i++) for (int j = 0; j < 3; j++) if ((b = far_(p, &CLAW[i][j])) < h.d) PUT(b > .1f ? b : chain(p, &CLAW[i][j], 0, 0), HORN);
  for (int i = 0; i < NSPK; i++) if ((b = far_(p, &SPK[i])) < h.d) { V m = p; m.z = SPK[i].mid.z + (p.z - SPK[i].mid.z) * 1.7f; PUT(b > .1f ? b : chain(m, &SPK[i], 0, 0) * .6f, HORN); }
  for (int s = 0; s < 2; s++) if ((b = len(sub(p, wingMid[s])) - wingR[s]) < h.d) {
    if (b > .3f) { PUT(b, WINGM); continue; }
    for (int i = 0; i < 4; i++) if ((b = far_(p, &FING[s][i])) < h.d) PUT(chain(p, &FING[s][i], 0, 0), SKIN);
    for (int i = 0; i < 5; i++) PUT(panel(p, TRI[s][i], i, s) - .012f, WINGM);
  }
  if (AGE == 3) { // the elder wears a gold collar
    Cone *c = &SPINE.c[(int)NK.x]; V dir = nrm(sub(c->b, c->a)), o = sub(p, c->a); float al = dot(o, dir), rr = len(sub(o, mul(dir, al))); PUT(len(v(fmaxf(fabsf(al) - .05f, 0), rr - c->ra - .03f, 0)) - .055f, GOLD);
    V fr = cross(dir, v(0,0,1)); V m = sub(o, mul(fr, c->ra + .1f)); PUT(ell(v(dot(m, fr), dot(m, dir), m.z), v(0,.02f,0), v(.07f,.2f,.2f)), GOLD); }
  V t = mul(sub(p, TAILP), 1/TM); if ((b = (len(sub(t, v(-.05f,.42f,0))) - .75f)*TM) < h.d) {
    if (b > .1f) PUT(b, BLADE); else {  // a crescent moon, points up
      float r = len(v(t.x+.0f, t.y-.46f, 0)), r2 = len(v(t.x+.09f, t.y-.6f, 0)); float cres = smax(r - .42f, .36f - r2, .03f);
      PUT(smax(cres, fabsf(t.z) - .075f, .07f) * .8f*TM, BLADE); PUT(ell(t, v(0,0,0), v(.135f,.075f,.135f))*TM, GOLD); }
  }
  return h;
}
static inline float hsh(int x, int y, int z) { unsigned n = (unsigned)x*73856093u ^ (unsigned)y*19349663u ^ (unsigned)z*83492791u; n = (n ^ (n >> 13)) * 1274126177u; return ((n ^ (n >> 16)) & 0xffff) / 65535.f; }

static float noise(V p) { int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float x = p.x-X, y = p.y-Y, z = p.z-Z; x = x*x*(3-2*x); y = y*y*(3-2*y); z = z*z*(3-2*z);
  #define N(i,j,k) hsh(X+i,Y+j,Z+k)
  return mixf(mixf(mixf(N(0,0,0),N(1,0,0),x), mixf(N(0,1,0),N(1,1,0),x), y), mixf(mixf(N(0,0,1),N(1,0,1),x), mixf(N(0,1,1),N(1,1,1),x), y), z); }
static float fbm(V p) { return .55f*noise(p) + .3f*noise(mul(p, 2.1f)) + .15f*noise(mul(p, 4.3f)); }

static float bellyAt(V p, float *plate) {
  float at; int sg; float d = chain(p, &SPINE, &at, &sg); *plate = at; float en = SPINE.at[SPINE.n] - 1.9f; if (d > .5f || at > en) return 0;
  Cone *c = &SPINE.c[sg]; V ab = sub(c->b, c->a), dir = nrm(ab); float t = cl(dot(sub(p, c->a), ab) / dot(ab, ab), 0, 1);
  return ss(.47f, .6f, dot(nrm(sub(p, lerp(c->a, c->b, t))), cross(dir, v(0,0,1)))) * ss(en, en - .5f, at) * ss(.2f, .08f, d);
}
static _Thread_local V PAL[3], BELLY, WNG[2], HRN[2], MOON[2], SOCK; static V RIM, KEY; static _Thread_local int AGAIN; static _Thread_local V N_; static _Thread_local float SH_, OCC_;
static V hex(int c) { V r = v(((c>>16)&255)/255.f, ((c>>8)&255)/255.f, (c&255)/255.f); return v(powf(r.x,2.2f), powf(r.y,2.2f), powf(r.z,2.2f)); }
static inline float hsh(int x, int y, int z);
static float shadow(V p, V l) { float r = 1, j = hsh(p.x*4001, p.y*3001, p.z*5003), t = .14f + .06f*j, ph = 1e9f;
  for (int i = 0; i < 160 && t < 4.2f; i++) { float d = map(add(p, mul(l, t))).d; if (d < .001f) return 0; (void)ph; r = fminf(r, 4*d/t); t += cl(d*.4f, .015f, .2f) * (.8f + .4f*j); }
  return ss(0, 1, r); }
static float ao(V p, V n) { float o = 0, w = 1; for (int i = 1; i < 6; i++) { float h = .07f * i * (1 + i*.2f); o += (h - map(add(p, mul(n, h))).d) * w; w *= .72f; } return cl(1 - 1.15f*o, 0, 1); }
static V shade(V p, V rd, H h) {
  float e = h.m == SKIN && len(sub(p, HO)) > .95f*HS ? .045f : h.m == WINGM ? .03f : h.m == SKIN ? .008f : .004f; V n = AGAIN ? N_ : nrm(v(map(v(p.x+e,p.y,p.z)).d - map(v(p.x-e,p.y,p.z)).d, map(v(p.x,p.y+e,p.z)).d - map(v(p.x,p.y-e,p.z)).d, map(v(p.x,p.y,p.z+e)).d - map(v(p.x,p.y,p.z-e)).d)); N_ = n;
  V col = v(0,0,0), emit = v(0,0,0), q = toHead(p), f = flip(q), kd = nrm(v(-.5f,.95f,.75f)); float gloss = 22, spec = .3f, trans = 0;
  if (h.m == SKIN) {
    float plate, be = bellyAt(p, &plate), hd = ss(1.02f, .8f, len(sub(q, v(-.2f,0,0)))); be *= 1 - hd;
    col = lerp(PAL[0], PAL[1], ss(-.3f, .6f, -n.y)); col = lerp(col, PAL[2], ss(.55f, 1.f, n.y) * .5f);
    float jw = hd * ss(.012f, -.012f, f.y - lipY(f)) * ss(-.12f, -.34f, f.x + f.y*.3f);
    float bp = plate * 3.6f; bp -= floorf(bp); V bc = mul(BELLY, mixf(.5f, 1, ss(0, .1f, bp) * ss(1.02f, .9f, bp)));
    col = lerp(col, bc, be); col = lerp(col, BELLY, jw);
    if (hd > .5f && f.x < -.28f) { float m = f.y - lipY(f); col = mul(col, 1 - .88f * expf(-m*m*5200) * ss(-.3f, -.4f, f.x)); if (len(sub(f, v(-1.03f,-.05f,.14f))) < .05f) col = mul(col, .2f); }
    V o = sub(f, EC); float el = ell(f, EC, v(.13f,.185f,.125f)); if (hd > .5f && !(EYES != 1 && EYEO < .99f && o.y > LIDY - .012f)) { col = lerp(SOCK, col, EYES == 1 ? ss(.06f, .1f, el) : ss(.025f, .06f, el));
}
  } else if (h.m == HORN) { float g = .75f; if (len(q) < 2.4f && q.y > -.3f && q.y > q.x - .9f && fabsf(q.z) > .15f && p.y > HO.y - .4f) g = ss(.5f, .55f + .85f*AGES[AGE].ho, len(q)); col = lerp(HRN[0], HRN[1], g); gloss = 40; spec = .4f; }
  else if (h.m == WINGM) { int s = p.z < 0; float g = cl(len(sub(p, TRI[s][0][0])) / (2.6f*AGES[AGE].wi), 0, 1); col = lerp(WNG[0], WNG[1], ss(.35f, 1.15f, g)); trans = .3f; gloss = 14; spec = .14f; }
  else if (h.m == EYE) { V o = v((f.x-EC.x)/ER.x, (f.y-EC.y)/ER.y, (f.z-EC.z)/ER.z); V fr = nrm(v(-.8f,0,.6f)), sd = nrm(cross(v(0,1,0), fr)); float a = dot(o, sd), b = o.y, side = q.z < 0 ? -1 : 1;
float R = len(v(a, b, 0)), C = len(v(a, b + .12f, 0));
    if (EYES == 1) { emit = lerp(hex(0xfff6d0), hex(0xffd560), ss(.0f, .45f, C)); emit = lerp(emit, hex(0xf59a16), ss(.4f, 1.f, C)); emit = mul(emit, 1.02f); gloss = 100; spec = 0; }
    else { col = hex(0x070506); emit = lerp(hex(0x8a4a0c), hex(0xffc24a), ss(.5f, -.8f, b)); float pu = len(v((a+.02f)/.66f, (b-.08f)/.72f, 0)); emit = mul(emit, ss(.94f, 1.1f, pu) * ss(1.02f, .86f, R) * 1.05f);
      emit = lerp(emit, v(1.3f,1.28f,1.2f), ss(1.12f, .85f, len(v((a + .22f)/.27f, (b - .38f)/.25f, 0)))); emit = lerp(emit, v(.8f,.78f,.7f), ss(1.15f, .8f, len(v((a - .28f)/.12f, (b + .18f)/.11f, 0)))); gloss = 160; spec = .4f; } }
  else if (h.m == TOOTH) { col = hex(0xfff4dc); spec = .4f; } else if (h.m == GOLD) { col = hex(0xc98a24); gloss = 40; spec = 1.f; }
  else { V t = sub(p, TAILP); t = mul(t, 1/TM); float r2 = len(v(t.x+.09f, t.y-.6f, 0)); col = lerp(MOON[0], MOON[1], ss(.5f, .38f, r2)); gloss = 50; spec = .9f; }
  if (dot(n, rd) > 0 && h.m == WINGM) n = mul(n, -1);
  V rl = nrm(v(.85f,.5f,-.55f)); float occ = AGAIN ? OCC_ : ao(p, n), sh = AGAIN ? SH_ : shadow(add(p, mul(n, .05f)), kd); OCC_ = occ; SH_ = sh; occ = .25f + .75f*occ;
  sh = ss(0, 1, sh); float w = cl((dot(n, kd) + .25f) / 1.25f, 0, 1), df = w * mixf(.3f, 1, sh), fr = powf(1 - cl(-dot(n, rd), 0, 1), 3);
  V L = mul(KEY, 1.75f*df); L = add(L, mul(v(.44f,.46f,.56f), (.55f + .45f*n.y) * occ * .62f)); L = add(L, mul(v(.5f,.28f,.3f), (.5f - .5f*n.y) * occ * .3f));
  L = add(L, mul(RIM, cl(dot(n, rl), 0, 1) * .75f * occ)); col = had(col, L);
  if (trans > 0) col = add(col, mul(had(lerp(WNG[0], WNG[1], .7f), RIM), (cl(-dot(n, rl), 0, 1)*.8f + cl(-dot(n, kd), 0, 1)*.8f + .15f) * trans));
  V hv = nrm(sub(kd, rd)); col = add(col, mul(KEY, powf(cl(dot(n, hv), 0, 1), gloss) * spec * sh)); if (h.m != EYE) col = add(col, mul(RIM, fr * .32f * occ));
  return add(col, emit);
}
static const struct { const char *n; int c[11]; } SC[] = { // body, its shade, its light, belly, wing near and far, horn base and tip, moon, moon light, eye surround
    {"ember",  {0xa39886, 0x5c5348, 0xcabfac, 0x7a6c58, 0x141216, 0xb5883c, 0x5e3c14, 0xc8943a, 0xd99a2b, 0xffe08a, 0x070607}},
    {"frost",  {0xa39886, 0x5c5348, 0xcabfac, 0x6c7682, 0x0f1622, 0x4f8fbc, 0x5e3c14, 0xc8943a, 0xd99a2b, 0xffe08a, 0x070607}},
    {"shadow", {0xa39886, 0x5c5348, 0xcabfac, 0x74687c, 0x140e1c, 0x7a56a0, 0x5e3c14, 0xc8943a, 0xd99a2b, 0xffe08a, 0x070607}},
    {"storm",  {0xa39886, 0x5c5348, 0xcabfac, 0x667872, 0x0d1a1a, 0x3f8f8a, 0x5e3c14, 0xc8943a, 0xd99a2b, 0xffe08a, 0x070607}} };
static void breed(int k) { const int *C = SC[k].c; PAL[0] = hex(C[0]); PAL[1] = hex(C[1]); PAL[2] = hex(C[2]); BELLY = hex(C[3]); WNG[0] = hex(C[4]); WNG[1] = hex(C[5]); HRN[0] = hex(C[6]); HRN[1] = hex(C[7]); MOON[0] = hex(C[8]); MOON[1] = hex(C[9]); SOCK = hex(C[10]); }
int main(int c, char **a) {
  int W = atoi(a[1]), Hh = atoi(a[2]); int night = !strcmp(a[3], "night"); float yaw = atof(a[4]); FLAP = atof(a[5]); EYEO = atof(a[6]); float sx = c > 8 ? atof(a[8]) : .42f; HA = c > 9 ? atof(a[9]) : .06f; HY = c > 10 ? atof(a[10]) : .12f; SWAY = c > 11 ? atof(a[11]) : 0; EYES = c > 12 ? atoi(a[12]) : 2; AGE = c > 13 ? atoi(a[13]) : 1; FLY = c > 14 ? atoi(a[14]) : 0; setup();
  KEY = v(1.f,.95f,.88f); 
  RIM = v(1.1f,.74f,.36f); KEY = mul(KEY, .86f); ER.y = EYES == 1 ? .17f * cl(EYEO, .1f, 1) : .215f; LIDY = mixf(-1.2f, 1.05f, EYEO) * .215f; if (EYES != 1) { ER.x = .155f; ER.z = .15f; }
  float *o4[4]; for (int k = 0; k < 4; k++) o4[k] = calloc(W * Hh * 6, 4); float cy = cosf(yaw), sy = sinf(yaw), pit = .07f, cp = cosf(pit), sp = sinf(pit); static const float VW[4][3] = {{0,1.75f,5.0f}, {.1f,2.3f,6.8f}, {.35f,2.95f,9.0f}, {.6f,3.6f,11.2f}}; V mid = v(VW[AGE][0], VW[AGE][1], 0); float TALL = VW[AGE][2]; sx = (float[]){.1f,.42f,.75f,1.1f}[AGE];
  #pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < Hh; y++) for (int x = 0; x < W; x++) {
    float X = (x + .5f - W*.5f) / Hh * TALL + sx, Y = -(y + .5f - Hh*.5f) / Hh * TALL; float D = 15 + (TALL - 6.1f)*2; V ro = v(0,0,D), rd = nrm(v(X, Y, -D));
    #define TW(q) ({ V r = v((q).x, (q).y*cp + (q).z*sp, -(q).y*sp + (q).z*cp); v(r.x*cy + r.z*sy, r.y, -r.x*sy + r.z*cy); })
    ro = add(TW(ro), mid); rd = TW(rd); float t = D - 4.5f*TALL/6.1f; H h; int hit = 0;
    for (int i = 0; i < 420 && t < D + 5*TALL/6.1f; i++) { h = map(add(ro, mul(rd, t))); if (h.d < .0011f) { hit = 1; break; } t += h.d * .85f; }
    for (int k = 0; k < 4; k++) { float *q = o4[k] + (y*W + x) * 6; q[4] = 99; if (hit) { breed(k); AGAIN = k > 0; V c = shade(add(ro, mul(rd, t)), rd, h); q[0] = c.x; q[1] = c.y; q[2] = c.z; q[3] = 1; q[4] = t * 6.1f / TALL; q[5] = h.m == EYE ? 3 : h.m == SKIN ? 0 : 1; } }
  }
  for (int k = 0; k < 4; k++) { char nm[512]; snprintf(nm, 512, "%s.%s", a[7], SC[k].n); FILE *f = fopen(nm, "wb"); fwrite(o4[k], 4, W * Hh * 6, f); fclose(f); }  // one file a breed
  return 0;
}
