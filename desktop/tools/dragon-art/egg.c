// The dragon's egg: bone white, a gold moon on it, its breed's colour in the speckles.
// usage: egg phase W H breed out.raw   (phase over 0.4: cracked)
#include "lib.h"
#define GOLD_ 0xd9a03a
static float T, S1; static V ACC;
static H map(V p) {
  H h = {1e9f, 0}; float d; V q = v(p.x, p.y - .84f, p.z); float k = q.y > 0 ? 1.0f : .84f; d = ell(q, v(0,0,0), v(.68f,k,.68f)); PUT(d * .9f, 1);
  return h;
}
static Mat mat(V p, V n, int m) {
  Mat a = {v(.5f,.5f,.5f), v(0,0,0), 22, .3f, 0, 0}; a.c = lerp(hex(0x9b8f7c), hex(0xd3c8b4), ss(-.6f, .8f, n.y)); float mx = p.x + .02f, my = p.y - .84f; float moon = fmaxf(len(v(mx,my,0)) - .24f, .215f - len(v(mx-.11f,my-.05f,0))); if (p.z > 0) a.c = lerp(a.c, hex(GOLD_), ss(.012f,-.012f,moon));
      float sp = 9; static const float Q[9][3] = {{-.42f,1.2f,.07f},{.36f,1.36f,.055f},{.46f,.98f,.07f},{-.5f,.72f,.06f},{.4f,.5f,.08f},{-.3f,.34f,.07f},{.08f,.24f,.05f},{-.08f,1.5f,.06f},{.12f,1.22f,.04f}}; for (int i = 0; i < 9; i++) sp = fminf(sp, len(v(p.x-Q[i][0], p.y-Q[i][1], 0)) - Q[i][2]); if (p.z > 0) a.c = lerp(a.c, ACC, .85f*ss(.012f,-.012f,sp));
      if (T > .4f && p.z > 0) { static const float X[8][2] = {{-.5f,1.3f},{-.3f,1.42f},{-.16f,1.28f},{.02f,1.46f},{.16f,1.3f},{.3f,1.44f},{.44f,1.26f},{.02f,1.1f}}; float cr = 9; for (int i = 0; i < 6; i++) cr = fminf(cr, seg(v(p.x,p.y,0), v(X[i][0],X[i][1],0), v(X[i+1][0],X[i+1][1],0), 0, 0)); cr = fminf(cr, seg(v(p.x,p.y,0), v(X[4][0],X[4][1],0), v(X[7][0],X[7][1],0), 0, 0)); a.c = lerp(a.c, hex(0x1a1014), ss(.035f,.02f,cr)); a.e = mul(hex(0xffb03a), ss(.018f,.006f,cr) * (.8f + .3f*S1)); } a.g = 26; a.s = .35f;
  return a;
}
int main(int c, char **a) {
  static const int AC[4] = {0xb5782a, 0x4f8fbc, 0x7a56a0, 0x3f8f8a}; T = atof(a[1]); S1 = sinf(6.28318f * T); ACC = hex(AC[atoi(a[4])]);
  render(a[5], atoi(a[2]), atoi(a[3]), -.1f, .1f, v(0,.83f,0), 2.12f, 9); return 0;
}
