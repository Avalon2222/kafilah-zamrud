import { ENGINE, MAIN_GEAR, NOSE, NOSE_GEAR, buildAircraft, flexLift } from "./aircraft.ts";
import type { Aircraft, Mesh } from "./aircraft.ts";
import { compose, rotation, sunMatrix, transformPoint, translation, viewProjection } from "./space.ts";
import type { Camera, Mat4, Vec3 } from "./space.ts";
import { loadPicture, straightAlpha } from "../picture.ts";

/** Keadaan cahaya satu saat: matahari, langit, dan pantulan dari bawah. Warna dalam ruang linear. */
export type Light = {
  /** Arah menuju matahari. */
  sun: Vec3;
  sunColor: Vec3;
  skyTop: Vec3;
  skyHorizon: Vec3;
  /** Cahaya yang memantul dari bawah: landasan, hamparan awan, atau tanah saat senja. */
  ground: Vec3;
  exposure: number;
  /** Kabut udara di antara kamera dan pesawat: warna dan kadarnya (0..1). */
  haze: Vec3;
  hazeAmount: number;
};

/**
 * Foto langit sebagai latar. Foto dipetakan menurut sudut, bukan menurut layar: garis cakrawalanya
 * (`horizon`, 0 = tepi atas foto) selalu jatuh di cakrawala kamera, jadi saat kamera mendongak atau
 * menyapu, latar ikut bergerak seperti pemandangan jauh yang sebenarnya.
 */
export type Plate = {
  key: string;
  /** 0..1, dipakai saat dua foto melebur. Foto pertama selalu digambar penuh. */
  alpha: number;
  horizon: number;
  /** Sudut tegak yang dicakup seluruh tinggi foto, radian. */
  span: number;
  /** Arah mata angin (radian, 0 = searah hidung pesawat) yang jatuh di tengah foto. */
  turn: number;
  /** Lebar dibagi tinggi foto. */
  aspect: number;
  /** Kabur mendatar saat kamera menyapu, dalam bagian lebar foto. */
  blur?: number;
};

export type Sprite = {
  kind: "glow" | "smoke" | "trail";
  at: Vec3;
  /** Untuk jejak: ujung satunya. Pita membentang dari `at` ke `to`. */
  to?: Vec3;
  /** Lebar dan tinggi dalam meter. Untuk jejak: lebar di pangkal dan di ujung. */
  size: [number, number];
  /** Warna seperti yang tampil di layar. */
  color: Vec3;
  alpha: number;
  /** 0 = cahaya yang menambah terang, 1 = menutupi yang di belakangnya (asap, jejak). */
  solid?: number;
  seed?: number;
  /** Digeser sekian meter ke arah kamera, supaya lampu tidak tenggelam di permukaan tempatnya menempel. */
  pull?: number;
  /** Kilau mendatar pada lampu yang sangat terang. */
  streak?: number;
};

export type Ground = {
  /** Tinggi tanah di dunia. Landasan membentang sepanjang sumbu x dengan garis tengah di z = 0. */
  level: number;
  /** 0 = siang, 1 = senja: tanah gelap, tinggal pantulan langit dan lampu. */
  dusk: number;
  /** 0 = diam, 1 = kamera melaju kencang mengikuti pesawat: tanah tampak tertarik memanjang. */
  streak: number;
  /** Jarak dalam meter sampai tanah ini melebur ke foto latar. */
  reach: number;
  /** Kekuatan bayangan pesawat di tanah, 0..1. */
  shadow: number;
  /** Teduh lembut tepat di bawah pesawat: x, z, dan kekuatannya. */
  shade: Vec3;
  /** Sorot lampu pendarat di landasan. */
  lamp?: { at: Vec3; power: number };
};

export type SkyFrame = {
  camera: Camera;
  plane: { matrix: Mat4; gear: number; flex: number; fan: number; night: number; visible: boolean };
  light: Light;
  plates: Plate[];
  /** Layar memutih saat pesawat menembus awan. */
  mist: number;
  mistColor: Vec3;
  dim: number;
  sprites: Sprite[];
  ground?: Ground;
  time: number;
};

const shared = `
uniform vec2 uResolution;
uniform float uMist;
uniform vec3 uMistColor;
uniform float uDim;
uniform float uTime;
const vec3 INK = vec3(0.024, 0.067, 0.051);

float grain(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 0.37) * 43758.5453);
}

/** Olahan akhir yang sama untuk langit dan pesawat: kabut awan, vinyet, dan gelap malam. */
vec3 finish(vec3 color) {
  vec2 v = gl_FragCoord.xy / uResolution - 0.5;
  color = mix(color, uMistColor, uMist);
  color *= 1.0 - dot(v, v) * 0.3;
  color = mix(INK, color, uDim);
  color += (grain(gl_FragCoord.xy) - 0.5) * 0.012;
  return color;
}

/** Olahan akhir untuk lapisan yang menumpang di atas gambar (warna sudah dikalikan alfanya). */
vec4 finishOver(vec4 color) {
  vec2 v = gl_FragCoord.xy / uResolution - 0.5;
  float keep = (1.0 - uMist) * uDim * (1.0 - dot(v, v) * 0.3);
  return vec4(color.rgb * keep, color.a * (1.0 - uMist));
}
`;

/** Arah pandang tiap piksel, dihitung dari sumbu kamera dan geseran lensanya. */
const lens = `
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec4 uLens;
vec3 ray(vec2 uv) {
  vec2 ndc = uv * 2.0 - 1.0;
  return normalize(uForward + uRight * ((ndc.x - uLens.z) * uLens.x) + uUp * ((ndc.y - uLens.w) * uLens.y));
}
`;

const noise = `
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0;
  float gain = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += gain * noise(p);
    p = p * 2.03 + 17.0;
    gain *= 0.5;
  }
  return sum;
}
`;

const tone = `
vec3 film(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
`;

const plateVertex = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}`;

const plateFragment = `#version 300 es
precision highp float;
uniform sampler2D uImage;
uniform vec4 uPlate;
uniform float uAlpha;
uniform float uBlur;
uniform float uHasImage;
uniform vec3 uTop;
uniform vec3 uBottom;
in vec2 vUv;
out vec4 outColor;
${shared}
${lens}
void main() {
  vec3 d = ray(vUv);
  vec3 color;
  if (uHasImage > 0.5) {
    float elevation = asin(clamp(d.y, -1.0, 1.0));
    float around = atan(d.z, d.x) - uPlate.z;
    around = mod(around + 3.14159265, 6.2831853) - 3.14159265;
    vec2 uv = vec2(0.5 + around / (uPlate.y * uPlate.w), uPlate.x - elevation / uPlate.y);
    if (uBlur > 0.0) {
      // Saat kamera menyapu mengikuti pesawat, latar mengabur mendatar seperti di kamera sungguhan.
      color = vec3(0.0);
      float total = 0.0;
      for (int i = -5; i <= 5; i++) {
        float w = 1.0 - abs(float(i)) / 6.0;
        color += texture(uImage, uv + vec2(float(i) * uBlur * 0.2, 0.0)).rgb * w;
        total += w;
      }
      color /= total;
    } else {
      color = texture(uImage, uv).rgb;
    }
    // Di luar tepi atas dan bawah foto, warnanya diteruskan sebagai warna rata dari tepi itu.
    float beyond = max(uv.y - 1.0, -uv.y);
    if (beyond > -0.03) {
      // Diratakan lebar ke samping supaya tidak muncul garis-garis tegak dari piksel tepi foto.
      float row = clamp(uv.y, 0.012, 0.988);
      vec3 edge = vec3(0.0);
      for (int i = -3; i <= 3; i++) edge += textureLod(uImage, vec2(uv.x + float(i) * 0.035, row), 5.0).rgb;
      edge /= 7.0;
      color = mix(color, edge, smoothstep(-0.03, 0.0, beyond));
    }
  } else {
    color = mix(uBottom, uTop, pow(clamp(d.y * 2.2 + 0.2, 0.0, 1.0), 0.8));
  }
  outColor = vec4(finish(color), uAlpha);
}`;

const groundFragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2DShadow uShadow;
uniform mat4 uSunMatrix;
uniform vec3 uEye;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uHaze;
uniform float uExposure;
uniform vec4 uGround;
uniform vec4 uShade;
uniform vec4 uLamp;
uniform float uShadowTexel;
in vec2 vUv;
out vec4 outColor;
${shared}
${lens}
${noise}
${tone}

float stripe(float away, float reach, float width) {
  return clamp((reach - abs(away)) / width + 0.5, 0.0, 1.0) * min(1.0, (2.0 * reach) / width);
}

float shadowAt(vec3 world) {
  vec4 lit = uSunMatrix * vec4(world, 1.0);
  vec3 s = lit.xyz * 0.5 + 0.5;
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  float sum = 0.0;
  for (int x = -2; x <= 2; x++) {
    for (int y = -2; y <= 2; y++) {
      sum += texture(uShadow, vec3(s.xy + vec2(float(x), float(y)) * uShadowTexel * 2.2, s.z - 0.0012));
    }
  }
  vec2 rim = smoothstep(vec2(0.0), vec2(0.06), s.xy) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - s.xy);
  return mix(1.0, sum / 25.0, rim.x * rim.y);
}

void main() {
  vec3 d = ray(vUv);
  if (d.y > -0.0004) discard;
  float level = uGround.x;
  float dusk = uGround.y;
  float streak = uGround.z;
  float reach = uGround.w;
  float t = (uEye.y - level) / -d.y;
  float fade = 1.0 - smoothstep(reach * 0.4, reach, t);
  if (fade <= 0.001) discard;
  vec3 world = uEye + d * t;
  float across = abs(world.z);
  float width = max(fwidth(world.z), 0.0005);
  // Makin jauh, butiran makin halus sampai tinggal warna rata, supaya tidak berkedip di dekat cakrawala.
  float detail = 1.0 / (1.0 + t * 0.0035);
  vec2 q = vec2(world.x * mix(0.45, 0.01, streak), world.z);
  float broad = fbm(q * vec2(1.0, 0.3));
  float fine = fbm(q * vec2(3.1, 2.3) + 31.0);

  vec3 asphalt = vec3(0.118, 0.12, 0.126) * (0.84 + 0.3 * broad * detail + 0.14 * (fine - 0.5) * detail);
  float rubber = (1.0 - smoothstep(3.0, 10.0, across)) * (0.3 + 0.7 * fbm(vec2(world.x * 0.0035, world.z * 0.55)));
  asphalt *= 1.0 - 0.4 * rubber;
  float dash = mix(step(fract(world.x / 50.0), 0.6), 0.6, streak);
  float paint = stripe(across - 28.6, 0.45, width) + stripe(across, 0.45, width) * dash;
  asphalt = mix(asphalt, vec3(0.58, 0.58, 0.56), clamp(paint, 0.0, 1.0) * 0.8);
  vec3 shoulder = vec3(0.16, 0.16, 0.158) * (0.86 + 0.28 * broad * detail);

  float onRunway = 1.0 - smoothstep(30.0 - width, 30.0 + width, across);
  float onShoulder = 1.0 - smoothstep(37.5 - width, 37.5 + width, across);
  float onTaxiway = 1.0 - smoothstep(11.5 - width, 11.5 + width, abs(world.z + 190.0));
  float paved = max(onShoulder, onTaxiway);
  vec3 albedo = mix(shoulder, asphalt, onRunway);

  float shadow = mix(1.0, shadowAt(world), uShade.w);
  vec2 under = (world.xz - uShade.xy) / vec2(30.0, 21.0);
  float shade = 1.0 - uShade.z * exp(-dot(under, under));
  vec3 skyLight = (uSkyTop * 0.62 + uSkyHorizon * 0.38) * shade;
  vec3 color = albedo * (uSunColor * max(uSunDir.y, 0.0) * shadow + skyLight);
  // Sorot lampu pendarat: lonjong memanjang ke depan pesawat.
  vec2 pool = (world.xz - uLamp.xy) / vec2(70.0, 16.0);
  color += albedo * vec3(1.0, 0.95, 0.86) * uLamp.w * exp(-dot(pool, pool));
  // Aspal memantulkan langit di sudut pandang yang landai.
  float graze = pow(1.0 - clamp(-d.y, 0.0, 1.0), 7.0);
  color = mix(color, uSkyHorizon * shade, graze * mix(0.45, 0.3, dusk));

  color = film(color * uExposure);
  color = pow(color, vec3(1.0 / 2.2));
  color = mix(color, uHaze, clamp(1.0 - exp(-t / mix(4200.0, 2600.0, dusk)), 0.0, 0.92));
  // Di luar aspal, tanahnya adalah rumput pada foto: yang digambar di sana hanya bayangan pesawat.
  float dark = 1.0 - (0.42 + 0.58 * shadow) * (0.55 + 0.45 * shade);
  vec3 tint = vec3(0.03, 0.045, 0.03);
  // Saat magrib foto latarnya hampir tidak punya tanah, jadi rumput gelap di depan kamera diberi
  // sedikit belang lembut supaya tidak tampak sebagai bidang hitam rata.
  float tuft = dusk * (0.3 + 0.5 * broad) * (0.35 + 0.65 * detail);
  tint = mix(tint, vec3(0.07, 0.066, 0.048) * (0.35 + 1.3 * broad), dusk);
  dark = max(dark, tuft * 0.55);
  outColor = vec4(finish(mix(tint, color, paved)), mix(dark, 1.0, paved) * fade);
}`;

const spriteVertex = `#version 300 es
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 iA;
layout(location = 2) in vec4 iB;
layout(location = 3) in vec4 iC;
layout(location = 4) in vec4 iD;
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
out vec2 vLocal;
out vec4 vColor;
out vec4 vKind;
out float vStretch;
void main() {
  vec3 world;
  vStretch = 1.0;
  if (iD.x > 1.5) {
    float along = aCorner.x * 0.5 + 0.5;
    vec3 p = mix(iA.xyz, iB.xyz, along);
    vec3 axis = iB.xyz - iA.xyz;
    vec3 side = normalize(cross(axis, uEye - p));
    float wide = mix(iA.w, iB.w, along);
    world = p + side * aCorner.y * wide;
    vStretch = length(axis) / max(iB.w, 0.01);
  } else {
    float c = cos(iB.y);
    float s = sin(iB.y);
    vec2 corner = vec2(aCorner.x * c - aCorner.y * s, aCorner.x * s + aCorner.y * c);
    vec3 centre = iA.xyz + normalize(uEye - iA.xyz) * iD.z;
    world = centre + uRight * corner.x * iA.w * 0.5 + uUp * corner.y * iB.w * 0.5;
  }
  vLocal = aCorner;
  vColor = iC;
  vKind = vec4(iD.x, iD.y, iD.w, iB.x);
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

const spriteFragment = `#version 300 es
precision highp float;
in vec2 vLocal;
in vec4 vColor;
in vec4 vKind;
in float vStretch;
out vec4 outColor;
${shared}
${noise}
void main() {
  float kind = vKind.x;
  float seed = vKind.y;
  float solid = vKind.z;
  float a;
  if (kind < 0.5) {
    // Lampu: inti yang tajam, pendar lembut, dan kilau mendatar pada lampu yang sangat terang.
    float r2 = dot(vLocal, vLocal);
    a = exp(-r2 * 11.0) * 0.5 + exp(-r2 * 90.0) * 1.5;
    a += vKind.w * exp(-abs(vLocal.y) * 30.0) * exp(-vLocal.x * vLocal.x * 2.6) * 0.8;
    a *= 1.0 - smoothstep(0.7, 1.0, sqrt(r2));
  } else if (kind < 1.5) {
    float r = length(vLocal);
    float puff = fbm(vLocal * 1.6 + seed * 13.0);
    a = 1.0 - smoothstep(0.2, 1.0, r + (puff - 0.5) * 0.7);
  } else {
    float along = vLocal.x * 0.5 + 0.5;
    float across = vLocal.y;
    float wisp = fbm(vec2(along * vStretch * 0.35 + seed * 7.0, across * 1.5 + seed));
    a = exp(-across * across * 3.2) * (0.5 + 0.75 * wisp);
    a *= smoothstep(0.0, 0.012, along) * (1.0 - smoothstep(0.4, 1.0, along)) * (1.0 - smoothstep(0.8, 1.0, abs(across)));
  }
  a *= vColor.a;
  outColor = finishOver(vec4(vColor.rgb * a, a * solid));
}`;

const planeVertex = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec3 aExtra;
uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat4 uSunMatrix;
uniform float uFlex;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
out vec3 vExtra;
out vec3 vSun;
void main() {
  vec3 p = aPosition;
  vec3 n = aNormal;
  // Sayap melentur ke atas saat menanggung berat pesawat di udara.
  float bend = max(abs(p.z) - 3.0, 0.0) / 27.0;
  float lift = aExtra.y * uFlex * 3.4;
  p.y += lift * bend * bend;
  n.z -= sign(p.z) * lift * 2.0 * bend / 27.0 * n.y;
  vec4 world = uModel * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormal = mat3(uModel) * normalize(n);
  vUv = aUv;
  vExtra = aExtra;
  vec4 lit = uSunMatrix * vec4(world.xyz + normalize(vNormal) * 0.09, 1.0);
  vSun = lit.xyz * 0.5 + 0.5;
  gl_Position = uViewProj * world;
}`;

const planeFragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2D uSkin;
uniform sampler2D uAtlas;
uniform sampler2DShadow uShadow;
uniform vec3 uEye;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uGround;
uniform vec3 uHaze;
uniform float uHazeAmount;
uniform float uExposure;
uniform float uNight;
uniform float uShadowTexel;
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
in vec3 vExtra;
in vec3 vSun;
out vec4 outColor;
${shared}
${tone}

/** Langit yang terpantul di badan pesawat: gradasi dari cakrawala ke atas, pantulan dari bawah, dan matahari. */
vec3 skyAt(vec3 d, float blur) {
  vec3 above = mix(uSkyHorizon, uSkyTop, pow(clamp(d.y, 0.0, 1.0), 0.45));
  vec3 below = mix(uSkyHorizon * 0.82, uGround, pow(clamp(-d.y, 0.0, 1.0), 0.4));
  float edge = smoothstep(-0.03 - blur * 0.6, 0.03 + blur * 0.6, d.y);
  vec3 color = mix(below, above, edge);
  float toSun = max(dot(d, uSunDir), 0.0);
  color += uSunColor * (pow(toSun, mix(1400.0, 14.0, blur)) * mix(9.0, 0.3, blur) + pow(toSun, 5.0) * 0.05);
  return color;
}

float shadowAt() {
  if (vSun.x < 0.0 || vSun.x > 1.0 || vSun.y < 0.0 || vSun.y > 1.0) return 1.0;
  float sum = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      sum += texture(uShadow, vec3(vSun.xy + vec2(float(x), float(y)) * uShadowTexel * 1.4, vSun.z - 0.0011));
    }
  }
  return sum / 9.0;
}

vec3 toLinear(vec3 c) {
  return pow(c, vec3(2.2));
}

void main() {
  float mat = vExtra.x;
  vec3 albedo = vec3(0.8);
  float rough = 0.3;
  float metal = 0.0;
  float glass = 0.0;
  float coat = 0.0;
  if (mat < 0.5) {
    vec4 t = texture(uSkin, vUv);
    albedo = toLinear(t.rgb);
    glass = 1.0 - t.a;
    rough = 0.42;
    coat = 1.0;
  } else if (mat < 1.5) {
    vec4 t = texture(uAtlas, vUv);
    albedo = toLinear(t.rgb);
    rough = 0.45;
    coat = t.a;
  } else if (mat < 2.5) {
    albedo = vec3(0.9, 0.91, 0.93);
    metal = 1.0;
    rough = 0.2;
  } else if (mat < 3.5) {
    albedo = vec3(0.045, 0.047, 0.05);
    rough = 0.7;
  } else if (mat < 4.5) {
    albedo = vec3(0.022);
    rough = 0.85;
  } else if (mat < 5.5) {
    albedo = vec3(0.56, 0.57, 0.59);
    metal = 0.7;
    rough = 0.42;
  } else if (mat < 6.5) {
    albedo = vec3(0.4, 0.34, 0.29);
    metal = 1.0;
    rough = 0.4;
  } else {
    albedo = toLinear(texture(uAtlas, vUv).rgb);
    metal = 0.6;
    rough = 0.42;
  }

  vec3 n = normalize(vNormal);
  vec3 v = normalize(uEye - vWorld);
  float ao = vExtra.z;
  float nv = max(dot(n, v), 0.0);
  float nl = max(dot(n, uSunDir), 0.0);
  float lit = nl > 0.0 ? shadowAt() : 0.0;

  // Cahaya langit dari atas dan pantulan dari bawah, diredam di lekukan yang terlindung.
  vec3 skyLight = uSkyTop * 0.62 + uSkyHorizon * 0.38;
  vec3 ambient = mix(uGround, skyLight, n.y * 0.5 + 0.5) * ao;
  vec3 direct = uSunColor * nl * lit;
  vec3 diffuse = albedo * (ambient + direct) * (1.0 - metal);

  vec3 r = reflect(-v, n);
  vec3 f0 = mix(vec3(0.04), albedo, metal);
  float fres = pow(1.0 - nv, 5.0);
  vec3 h = normalize(v + uSunDir);
  float nh = max(dot(n, h), 0.0);
  float a = rough * rough;
  float d = a * a / (3.14159 * pow(nh * nh * (a * a - 1.0) + 1.0, 2.0));
  float occ = mix(ao * ao, 1.0, 0.25);
  vec3 spec = (f0 + (1.0 - f0) * fres) * (skyAt(r, rough) * occ + uSunColor * d * nl * lit * 0.25);

  // Lapisan bening di atas cat: pantulan langit yang tajam, makin kuat di sudut landai.
  float clear = max(coat, glass) * (0.04 + 0.96 * fres) * mix(0.55, 1.0, glass);
  float ca = 0.0064;
  float cd = ca * ca / (3.14159 * pow(nh * nh * (ca * ca - 1.0) + 1.0, 2.0));
  vec3 sheen = clear * (skyAt(r, 0.06) * occ + uSunColor * min(cd, 60.0) * nl * lit * 0.2);

  vec3 color = diffuse * (1.0 - clear) + spec * (1.0 - clear * 0.5) + sheen;
  // Jendela kabin menyala hangat saat langit mulai gelap.
  color += glass * uNight * vec3(1.0, 0.78, 0.5) * 1.6 * smoothstep(0.02, 0.2, vUv.x);

  color = film(color * uExposure);
  color = pow(color, vec3(1.0 / 2.2));
  float distance = length(uEye - vWorld);
  color = mix(color, uHaze, clamp(uHazeAmount * (0.6 + distance / 1500.0), 0.0, 0.9));
  outColor = vec4(finish(color), 1.0);
}`;

const depthVertex = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 3) in vec3 aExtra;
uniform mat4 uModel;
uniform mat4 uSunMatrix;
uniform float uFlex;
void main() {
  vec3 p = aPosition;
  float bend = max(abs(p.z) - 3.0, 0.0) / 27.0;
  p.y += aExtra.y * uFlex * 3.4 * bend * bend;
  gl_Position = uSunMatrix * uModel * vec4(p, 1.0);
}`;

const depthFragment = `#version 300 es
precision highp float;
void main() {}`;

type Program = { program: WebGLProgram; uniform: (name: string) => WebGLUniformLocation | null };
type Model = { vao: WebGLVertexArrayObject; count: number; buffers: WebGLBuffer[] };
type Picture = { texture: WebGLTexture; aspect: number };

export type SkySources = { skin: string; atlas: string; occlusion: string; plates: Record<string, string> };

const MAX_SPRITES = 720;
const KINDS = { glow: 0, smoke: 1, trail: 2 } as const;

/**
 * Lapisan penerbangan: pesawat tiga dimensi di atas foto langit asli. Cahaya, bayangan, dan pantulan
 * langit di badan pesawat dihitung tiap frame mengikuti posisi matahari pada foto latarnya.
 */
export class SkyShot {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private programs!: { plate: Program; ground: Program; plane: Program; depth: Program; sprite: Program };
  private quad!: WebGLVertexArrayObject;
  private craft: Aircraft;
  private models!: { body: Model; fan: Model; noseGear: Model; mainGear: Model };
  private shadow!: { frame: WebGLFramebuffer; texture: WebGLTexture };
  private sprites!: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; data: Float32Array; corners: WebGLBuffer };
  private skin: WebGLTexture | null = null;
  private atlas: WebGLTexture | null = null;
  private plates = new Map<string, Picture>();
  private loading = new Map<string, Promise<void>>();
  private building: { program: WebGLProgram; shaders: WebGLShader[] }[] = [];
  private width = 1;
  private height = 1;
  private disposed = false;
  private sources: SkySources;
  /** Sisi peta bayangan dalam piksel. Layar kecil cukup separuhnya. */
  private shadowSize: number;
  private anisotropy: { ext: EXT_texture_filter_anisotropic; level: number } | null = null;
  /** Dipanggil saat satu gambar selesai dimuat, supaya layar digambar ulang. */
  loaded?: () => void;
  /** Di perangkat yang lega, keempat foto latar disimpan terus supaya pergantian adegan tidak menunggu. */
  resident = false;
  /** Pengali ketajaman kanvas, 1 = penuh. Diturunkan kalau perangkatnya tidak sanggup menggambar dengan lancar. */
  quality = 1;

  /** `craft` diisi kalau rangka pesawat sudah disusun di utas lain; kalau tidak, disusun di sini. */
  constructor(canvas: HTMLCanvasElement, sources: SkySources, compact = false, craft?: Aircraft | null) {
    this.canvas = canvas;
    this.sources = sources;
    this.shadowSize = compact ? 1024 : 2048;
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 tidak tersedia");
    this.gl = gl;
    this.craft = craft ?? buildAircraft();
    this.setup();
    this.resize();
  }

  /** Tempat lampu pada pesawat, dalam sumbu pesawat. */
  get lights(): Aircraft["lights"] {
    return this.craft.lights;
  }

  get lost(): boolean {
    return this.disposed || this.gl.isContextLost();
  }

  private link(vertex: string, fragment: string): Program {
    const { gl } = this;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    const shaders = [compile(gl.VERTEX_SHADER, vertex), compile(gl.FRAGMENT_SHADER, fragment)];
    for (const shader of shaders) gl.attachShader(program, shader);
    gl.linkProgram(program);
    // Hasilnya baru diperiksa di settle(), supaya peramban bisa menyusun shader tanpa menahan halaman.
    this.building.push({ program, shaders });
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      uniform: (name) => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
        return cache.get(name) ?? null;
      },
    };
  }

  /** Menunggu semua shader selesai disusun, lalu memastikan tidak ada yang gagal. */
  private async settle(): Promise<void> {
    const { gl } = this;
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    if (parallel) {
      const done = () => this.building.every(({ program }) => gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR));
      while (!this.lost && !done()) await new Promise((resolve) => setTimeout(resolve, 24));
    }
    if (this.lost) return;
    for (const { program, shaders } of this.building) {
      if (gl.getProgramParameter(program, gl.LINK_STATUS)) continue;
      const reason = shaders.map((shader) => gl.getShaderInfoLog(shader)).find(Boolean) ?? gl.getProgramInfoLog(program);
      throw new Error(reason || "shader gagal disusun");
    }
    this.building = [];
  }

  private model(mesh: Mesh): Model {
    const { gl } = this;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const buffers: WebGLBuffer[] = [];
    const attribute = (location: number, data: Float32Array, size: number) => {
      const buffer = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
      buffers.push(buffer);
    };
    attribute(0, mesh.position, 3);
    attribute(1, mesh.normal, 3);
    attribute(2, mesh.uv, 2);
    attribute(3, mesh.extra, 3);
    const index = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
    buffers.push(index);
    gl.bindVertexArray(null);
    return { vao, count: mesh.index.length, buffers };
  }

  private setup() {
    const { gl } = this;
    this.programs = {
      plate: this.link(plateVertex, plateFragment),
      ground: this.link(plateVertex, groundFragment),
      plane: this.link(planeVertex, planeFragment),
      depth: this.link(depthVertex, depthFragment),
      sprite: this.link(spriteVertex, spriteFragment),
    };
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    const corners = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Lampu, asap, dan jejak: satu persegi yang digandakan, datanya dikirim ulang tiap frame.
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const data = new Float32Array(MAX_SPRITES * 16);
    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 4; k++) {
      gl.enableVertexAttribArray(1 + k);
      gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, 64, k * 16);
      gl.vertexAttribDivisor(1 + k, 1);
    }
    gl.bindVertexArray(null);
    this.sprites = { vao, buffer, data, corners };

    this.models = {
      body: this.model(this.craft.body),
      fan: this.model(this.craft.fan),
      noseGear: this.model(this.craft.noseGear),
      mainGear: this.model(this.craft.mainGear),
    };
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.shadow = { frame, texture };
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    this.anisotropy = ext ? { ext, level: Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) } : null;
  }

  private picture(image: TexImageSource, alpha: boolean, around = false): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    const format = alpha ? gl.RGBA : gl.RGB;
    gl.texImage2D(gl.TEXTURE_2D, 0, format, format, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    // Foto latar disambung dengan cerminannya ke kiri dan kanan, jadi sapuan kamera tidak pernah kehabisan langit.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, around ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (this.anisotropy && !around) gl.texParameterf(gl.TEXTURE_2D, this.anisotropy.ext.TEXTURE_MAX_ANISOTROPY_EXT, this.anisotropy.level);
    return texture;
  }

  /** Memuat tekstur pesawat dan hasil panggang oklusi. Selesai saat pesawat siap digambar. */
  async prepare(): Promise<void> {
    // Saluran alfa tekstur pesawat berisi data, jadi warnanya tidak boleh ikut dikalikan alfa saat dibuka.
    const how = (await straightAlpha(this.gl)) ? "straight" : "element";
    const [skin, atlas, occlusion] = await Promise.all([
      loadPicture(this.sources.skin, how),
      loadPicture(this.sources.atlas, how),
      fetch(this.sources.occlusion).then((response) => (response.ok ? response.arrayBuffer() : null)).catch(() => null),
      this.settle(),
    ]);
    if (this.lost) {
      skin.release();
      atlas.release();
      return;
    }
    // Dua tekstur dikirim di giliran yang berbeda, supaya tidak ada satu frame yang menanggung keduanya.
    const skinTexture = this.picture(skin.source, true);
    skin.release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (this.lost) {
      atlas.release();
      this.gl.deleteTexture(skinTexture);
      return;
    }
    const atlasTexture = this.picture(atlas.source, true);
    atlas.release();
    if (occlusion) this.bake(new Uint8Array(occlusion));
    this.skin = skinTexture;
    this.atlas = atlasTexture;
  }

  /** Mengisi terang ambien tiap titik dari berkas hasil panggang: badan, kipas, roda depan, roda utama. */
  private bake(values: Uint8Array) {
    const { gl } = this;
    let at = 0;
    const parts: [Mesh, Model][] = [
      [this.craft.body, this.models.body],
      [this.craft.fan, this.models.fan],
      [this.craft.noseGear, this.models.noseGear],
      [this.craft.mainGear, this.models.mainGear],
    ];
    const total = parts.reduce((sum, [mesh]) => sum + mesh.position.length / 3, 0);
    if (values.length !== total) return;
    for (const [mesh, model] of parts) {
      const count = mesh.position.length / 3;
      for (let k = 0; k < count; k++) mesh.extra[k * 3 + 2] = values[at + k]! / 255;
      at += count;
      gl.bindBuffer(gl.ARRAY_BUFFER, model.buffers[3]!);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.extra, gl.STATIC_DRAW);
    }
  }

  /** Mengganti daftar foto latar, misalnya saat layar diputar dari tegak ke lebar. */
  retarget(plates: Record<string, string>) {
    const changed = Object.keys(plates).some((key) => plates[key] !== this.sources.plates[key]);
    this.sources = { ...this.sources, plates };
    if (!changed) return;
    for (const picture of this.plates.values()) this.gl.deleteTexture(picture.texture);
    this.plates.clear();
    this.loading.clear();
  }

  private load(key: string): Promise<void> {
    const running = this.loading.get(key);
    if (running) return running;
    const src = this.sources.plates[key];
    if (!src) return Promise.resolve();
    const mine: Promise<void> = loadPicture(src).then((image) => {
      if (this.disposed || this.loading.get(key) !== mine) {
        image.release();
        return;
      }
      // Foto yang sudah dibuka paling cepat dikirim apa adanya, tanpa membuang saluran keempatnya.
      this.plates.set(key, { texture: this.picture(image.source, image.decoded, true), aspect: image.width / image.height });
      image.release();
      this.loaded?.();
    });
    this.loading.set(key, mine);
    mine.catch(() => {
      if (this.loading.get(key) === mine) this.loading.delete(key);
    });
    return mine;
  }

  /** Memuat foto latar yang diperlukan. Kalau memorinya terbatas, foto latar yang lain dilepas. */
  want(keys: string[]): Promise<void> {
    if (!this.resident) {
      const keep = new Set(keys);
      for (const [key, picture] of this.plates) {
        if (keep.has(key)) continue;
        this.gl.deleteTexture(picture.texture);
        this.plates.delete(key);
        this.loading.delete(key);
      }
    }
    return Promise.all(keys.map((key) => this.load(key))).then(() => undefined);
  }

  /**
   * Menyiapkan semua foto latar satu per satu selagi pengunjung masih di adegan awal, jadi selama
   * penerbangan tidak ada lagi foto yang perlu dikirim ke kartu grafis.
   */
  async warm(): Promise<void> {
    for (const key of Object.keys(this.sources.plates)) {
      if (this.disposed || !this.resident) return;
      await this.load(key).catch(() => undefined);
    }
  }

  get ready(): boolean {
    return Boolean(this.skin && this.atlas);
  }

  has(keys: string[]): boolean {
    return keys.every((key) => this.plates.has(key));
  }

  resize() {
    const box = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(box.width));
    this.height = Math.max(1, Math.round(box.height));
    const pixels = Math.min(window.devicePixelRatio || 1, this.width < 760 ? 2 : 1.75) * this.quality;
    const w = Math.round(this.width * pixels);
    const h = Math.round(this.height * pixels);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  get view(): number {
    return this.width / this.height;
  }

  /** Matriks tiap bagian pesawat: badan, dua kipas, roda depan, dan dua set roda utama. */
  private placements(frame: SkyFrame): { model: Model; matrix: Mat4; mirrored?: boolean }[] {
    const { plane } = frame;
    const list: { model: Model; matrix: Mat4; mirrored?: boolean }[] = [{ model: this.models.body, matrix: plane.matrix }];
    const lift = flexLift(ENGINE.z, plane.flex);
    this.craft.fans.forEach((centre, k) => {
      list.push({ model: this.models.fan, matrix: compose(plane.matrix, translation([centre[0], centre[1] + lift, centre[2]]), rotation("x", plane.fan * (k === 0 ? 1 : -1))) });
    });
    if (plane.gear > 0.002) {
      const fold = 1 - plane.gear;
      list.push({ model: this.models.noseGear, matrix: compose(plane.matrix, translation([NOSE - NOSE_GEAR.s, NOSE_GEAR.pivotY, 0]), rotation("z", fold * 1.75)) });
      const pivot: Vec3 = [NOSE - MAIN_GEAR.s, MAIN_GEAR.pivotY, MAIN_GEAR.pivotZ];
      list.push({ model: this.models.mainGear, matrix: compose(plane.matrix, translation(pivot), rotation("x", fold * 1.45)) });
      const flip = new Float32Array(16);
      flip[0] = flip[5] = flip[15] = 1;
      flip[10] = -1;
      list.push({ model: this.models.mainGear, matrix: compose(plane.matrix, translation([pivot[0], pivot[1], -pivot[2]]), flip, rotation("x", fold * 1.45)), mirrored: true });
    }
    return list;
  }

  private fill(list: Sprite[]): number {
    const { data } = this.sprites;
    const count = Math.min(list.length, MAX_SPRITES);
    for (let k = 0; k < count; k++) {
      const sprite = list[k]!;
      const at = k * 16;
      const trail = sprite.kind === "trail" && sprite.to;
      data[at] = sprite.at[0];
      data[at + 1] = sprite.at[1];
      data[at + 2] = sprite.at[2];
      data[at + 3] = sprite.size[0];
      data[at + 4] = trail ? sprite.to![0] : (sprite.streak ?? 0);
      data[at + 5] = trail ? sprite.to![1] : 0;
      data[at + 6] = trail ? sprite.to![2] : 0;
      data[at + 7] = sprite.size[1];
      data[at + 8] = sprite.color[0];
      data[at + 9] = sprite.color[1];
      data[at + 10] = sprite.color[2];
      data[at + 11] = sprite.alpha;
      data[at + 12] = KINDS[sprite.kind];
      data[at + 13] = sprite.seed ?? 0;
      data[at + 14] = sprite.pull ?? 0;
      data[at + 15] = sprite.solid ?? 0;
    }
    return count;
  }

  /** Menggambar satu frame. Mengembalikan false kalau gambar yang diperlukan belum siap. */
  render(frame: SkyFrame): boolean {
    if (this.disposed || this.gl.isContextLost() || !this.ready) return false;
    const { gl, programs } = this;
    const { light, camera } = frame;
    const parts = frame.plane.visible ? this.placements(frame) : [];
    const centre = transformPoint(frame.plane.matrix, [-3, 1, 0]);
    const sun = sunMatrix(centre, light.sun, 40);
    const projection = viewProjection(camera);

    // 1. Peta bayangan dari arah matahari.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.frame);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(programs.depth.program);
    gl.uniformMatrix4fv(programs.depth.uniform("uSunMatrix"), false, sun);
    gl.uniform1f(programs.depth.uniform("uFlex"), frame.plane.flex);
    for (const part of parts) {
      gl.uniformMatrix4fv(programs.depth.uniform("uModel"), false, part.matrix);
      gl.bindVertexArray(part.model.vao);
      gl.drawElements(gl.TRIANGLES, part.model.count, gl.UNSIGNED_INT, 0);
    }

    // 2. Foto langit sebagai latar.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.024, 0.067, 0.051, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const finish = (program: Program) => {
      gl.uniform2f(program.uniform("uResolution"), this.canvas.width, this.canvas.height);
      gl.uniform1f(program.uniform("uMist"), frame.mist);
      gl.uniform3fv(program.uniform("uMistColor"), frame.mistColor);
      gl.uniform1f(program.uniform("uDim"), frame.dim);
      gl.uniform1f(program.uniform("uTime"), frame.time % 100);
    };
    const lens = (program: Program) => {
      gl.uniform3fv(program.uniform("uForward"), camera.forward);
      gl.uniform3fv(program.uniform("uRight"), camera.right);
      gl.uniform3fv(program.uniform("uUp"), camera.up);
      gl.uniform4f(program.uniform("uLens"), camera.tan * camera.aspect, camera.tan, camera.shiftX, camera.shiftY);
    };
    const tone = (c: Vec3) => c.map((value) => Math.pow(Math.min(1, value * light.exposure * 0.6), 1 / 2.2));
    gl.useProgram(programs.plate.program);
    finish(programs.plate);
    lens(programs.plate);
    gl.bindVertexArray(this.quad);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(programs.plate.uniform("uImage"), 0);
    gl.uniform3fv(programs.plate.uniform("uTop"), tone(light.skyTop));
    gl.uniform3fv(programs.plate.uniform("uBottom"), tone(light.skyHorizon));
    const plates: Plate[] = frame.plates.length ? frame.plates : [{ key: "", alpha: 1, horizon: 0.5, span: 1, turn: 0, aspect: 1.5 }];
    plates.forEach((plate, index) => {
      const picture = this.plates.get(plate.key);
      if (picture) gl.bindTexture(gl.TEXTURE_2D, picture.texture);
      gl.uniform4f(programs.plate.uniform("uPlate"), plate.horizon, plate.span, plate.turn, plate.aspect);
      gl.uniform1f(programs.plate.uniform("uHasImage"), picture ? 1 : 0);
      gl.uniform1f(programs.plate.uniform("uBlur"), plate.blur ?? 0);
      gl.uniform1f(programs.plate.uniform("uAlpha"), index === 0 ? 1 : plate.alpha);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });

    // 3. Tanah: landasan dan rumput di dekat kamera, melebur ke foto di kejauhan.
    if (frame.ground) {
      const ground = frame.ground;
      const g = programs.ground;
      gl.useProgram(g.program);
      finish(g);
      lens(g);
      gl.uniformMatrix4fv(g.uniform("uSunMatrix"), false, sun);
      gl.uniform3fv(g.uniform("uEye"), camera.eye);
      gl.uniform3fv(g.uniform("uSunDir"), light.sun);
      gl.uniform3fv(g.uniform("uSunColor"), light.sunColor);
      gl.uniform3fv(g.uniform("uSkyTop"), light.skyTop);
      gl.uniform3fv(g.uniform("uSkyHorizon"), light.skyHorizon);
      gl.uniform3fv(g.uniform("uHaze"), light.haze);
      gl.uniform1f(g.uniform("uExposure"), light.exposure);
      gl.uniform4f(g.uniform("uGround"), ground.level, ground.dusk, ground.streak, ground.reach);
      gl.uniform4f(g.uniform("uShade"), ground.shade[0], ground.shade[1], ground.shade[2], ground.shadow);
      const lamp = ground.lamp;
      gl.uniform4f(g.uniform("uLamp"), lamp ? lamp.at[0] : 0, lamp ? lamp.at[2] : 0, 0, lamp ? lamp.power : 0);
      gl.uniform1f(g.uniform("uShadowTexel"), 1 / this.shadowSize);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.shadow.texture);
      gl.uniform1i(g.uniform("uShadow"), 2);
      gl.bindVertexArray(this.quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.activeTexture(gl.TEXTURE0);
    }

    // 4. Pesawat.
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    const p = programs.plane;
    gl.useProgram(p.program);
    finish(p);
    gl.uniformMatrix4fv(p.uniform("uViewProj"), false, projection);
    gl.uniformMatrix4fv(p.uniform("uSunMatrix"), false, sun);
    gl.uniform3fv(p.uniform("uEye"), camera.eye);
    gl.uniform3fv(p.uniform("uSunDir"), light.sun);
    gl.uniform3fv(p.uniform("uSunColor"), light.sunColor);
    gl.uniform3fv(p.uniform("uSkyTop"), light.skyTop);
    gl.uniform3fv(p.uniform("uSkyHorizon"), light.skyHorizon);
    gl.uniform3fv(p.uniform("uGround"), light.ground);
    gl.uniform3fv(p.uniform("uHaze"), light.haze);
    gl.uniform1f(p.uniform("uHazeAmount"), light.hazeAmount);
    gl.uniform1f(p.uniform("uExposure"), light.exposure);
    gl.uniform1f(p.uniform("uNight"), frame.plane.night);
    gl.uniform1f(p.uniform("uFlex"), frame.plane.flex);
    gl.uniform1f(p.uniform("uShadowTexel"), 1 / this.shadowSize);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.skin);
    gl.uniform1i(p.uniform("uSkin"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(p.uniform("uAtlas"), 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.shadow.texture);
    gl.uniform1i(p.uniform("uShadow"), 2);
    for (const part of parts) {
      gl.frontFace(part.mirrored ? gl.CW : gl.CCW);
      gl.uniformMatrix4fv(p.uniform("uModel"), false, part.matrix);
      gl.bindVertexArray(part.model.vao);
      gl.drawElements(gl.TRIANGLES, part.model.count, gl.UNSIGNED_INT, 0);
    }
    gl.frontFace(gl.CCW);

    // 5. Lampu, asap roda, dan jejak mesin: tertutup pesawat kalau berada di belakangnya.
    const count = this.fill(frame.sprites);
    if (count > 0) {
      const sp = programs.sprite;
      gl.useProgram(sp.program);
      finish(sp);
      gl.uniformMatrix4fv(sp.uniform("uViewProj"), false, projection);
      gl.uniform3fv(sp.uniform("uEye"), camera.eye);
      gl.uniform3fv(sp.uniform("uRight"), camera.right);
      gl.uniform3fv(sp.uniform("uUp"), camera.up);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(this.sprites.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sprites.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sprites.data, 0, count * 16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    return true;
  }

  dispose() {
    this.disposed = true;
    const { gl } = this;
    for (const picture of this.plates.values()) gl.deleteTexture(picture.texture);
    this.plates.clear();
    if (this.skin) gl.deleteTexture(this.skin);
    if (this.atlas) gl.deleteTexture(this.atlas);
    gl.deleteTexture(this.shadow.texture);
    gl.deleteFramebuffer(this.shadow.frame);
    gl.deleteBuffer(this.sprites.buffer);
    gl.deleteBuffer(this.sprites.corners);
    gl.deleteVertexArray(this.sprites.vao);
    gl.deleteVertexArray(this.quad);
    for (const model of Object.values(this.models)) {
      for (const buffer of model.buffers) gl.deleteBuffer(buffer);
      gl.deleteVertexArray(model.vao);
    }
    for (const entry of Object.values(this.programs)) gl.deleteProgram(entry.program);
  }
}
