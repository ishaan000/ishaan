export const VERTEX = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

/**
 * The page is a grid of cells. Each cell shows one letter from a stream of words.
 * A scene gives each cell a light level (x) and a warmth (y). Light picks the color.
 * Scenes: 0 conversation, 1 speaking ring, 2 lens, 3 Earth, 4 quiet, 5 signal.
 */
export const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float ratio;
uniform vec2 cell;
uniform float time;
uniform float intro;
uniform vec3 pointer;
uniform vec4 calm;
uniform vec3 stage;
uniform float narrow;
uniform float sceneA;
uniform float sceneB;
uniform float blend;
uniform float travel;
uniform float roll;
uniform float wordCount;
uniform sampler2D glyphs;
uniform sampler2D words;
uniform sampler2D land;

const float PI = 3.14159265;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float bell(float x) { return exp(-x * x); }

vec2 conversation(vec2 c) {
  float u = c.x / size.x;
  float y = c.y / size.y - 0.48;
  float waves = mix(1.0, 0.5, narrow);
  // The two voices take turns.
  float turn = 0.5 + 0.5 * sin(time * 0.55 + u * 2.2);
  float person = smoothstep(0.3, 0.7, turn);
  float light = 0.0, warm = 0.0;
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float isPerson = i < 4 ? 1.0 : 0.0;
    float loud = mix(1.0 - person, person, isPerson);
    float speech = 0.62 + 0.38 * sin(time * 2.1 + k * 1.7 + u * 9.0) * sin(time * 1.3 + u * 5.0);
    float reach = (0.50 - 0.032 * k) * (0.35 + 0.65 * loud * speech) * (0.55 + 0.45 * sin(u * PI));
    float path = reach * sin(u * PI * waves * (2.6 + 0.37 * k) + k * 0.7 + time * (0.35 + 0.05 * k));
    float glow = bell((y - path) / (0.012 + reach * 0.075)) * (0.4 + 0.75 * loud);
    light += glow;
    warm += glow * isPerson;
  }
  float haze = 0.16 * noise(vec2(u * 7.0 - time * 0.12, y * 9.0 + time * 0.05)) * bell(y / 0.42);
  float away = length((c - calm.xy) / max(calm.zw, 1.0));
  return vec2((light * 0.85 + haze) * smoothstep(0.8, 1.35, away), warm / max(light, 0.001));
}

vec2 ring(vec2 c) {
  vec2 p = (c - stage.xy) / stage.z * 1.15;
  float r = length(p), a = atan(p.y, p.x) + roll * 1.1, light = 0.0, warm = 0.0;
  float loud = 0.6 + 0.4 * sin(time * 1.9) * sin(time * 0.8 + 1.0);
  float voice = 0.17 * sin(a * 5.0 + time * 1.5) + 0.12 * sin(a * 8.0 - time * 2.1) + 0.08 * sin(a * 13.0 + time * 2.9);
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    float path = 0.5 + 0.085 * k + voice * loud * (0.25 + 0.2 * k);
    float glow = bell((r - path) / 0.04) * (1.0 - 0.1 * k);
    light += glow;
    if (i < 2) warm += glow;
  }
  light += 0.12 * bell((r - 0.7) / 0.6);
  return vec2(light, warm / max(light, 0.001));
}

vec2 lensCenter() {
  vec2 drift = stage.xy + stage.z * vec2(0.55 * sin(time * 0.5 + roll * 2.2), 0.45 * sin(time * 0.83 + 1.0 + roll * 3.1));
  float near = pointer.z * smoothstep(1.5, 1.2, length((pointer.xy - stage.xy) / stage.z));
  return mix(drift, pointer.xy, near);
}
vec2 pageOfText(vec2 c, float inLens) {
  vec2 p = abs(c - stage.xy) / stage.z;
  float sheet = smoothstep(1.15, 0.95, max(p.x * 0.92, p.y));
  float lines = 0.17 + 0.16 * noise(c / vec2(70.0, 15.0));
  float match = step(abs(c.y - lensCenter().y), cell.y * 1.15);
  return mix(vec2(sheet * lines, 0.0), vec2(0.8 + 0.2 * match, match), inLens);
}

vec2 earth(vec2 c) {
  vec2 p = (c - stage.xy) / stage.z;
  float r = length(p);
  if (r > 1.0) return vec2(0.3 * bell((r - 1.0) / 0.035), 0.0);
  vec3 n = vec3(p.x, -p.y, sqrt(1.0 - r * r));
  float tilt = 0.35;
  vec3 q = vec3(n.x, n.y * cos(tilt) + n.z * sin(tilt), n.z * cos(tilt) - n.y * sin(tilt));
  float lon = atan(q.x, q.z) + time * 0.22 + roll * 1.3 - 1.9;
  float lat = asin(clamp(q.y, -1.0, 1.0));
  float ground = texture2D(land, vec2(fract(lon / (2.0 * PI) + 0.5), 0.5 - lat / PI)).r;
  float sun = clamp(dot(n, normalize(vec3(-0.5, 0.45, 0.75))), 0.0, 1.0);
  float dusk = bell((sun - 0.22) / 0.16);
  return vec2(mix(0.1 + 0.08 * sun, 0.34 + 0.75 * sun, step(0.5, ground)), step(0.5, ground) * dusk);
}

vec2 quiet(vec2 c) {
  float n = noise(vec2(c.x / 260.0 - time * 0.1, c.y / 110.0 + time * 0.04));
  return vec2(0.055 * smoothstep(0.4, 0.9, n), 0.0);
}

vec2 signal(vec2 c) {
  float r = length((c - size * vec2(0.5, 0.5)) / min(size.y, size.x * 1.2));
  float rings = pow(0.5 + 0.5 * sin(r * 26.0 - time * 1.7), 5.0);
  return vec2(0.075 * rings * smoothstep(1.1, 0.15, r), 0.0);
}

vec2 scene(float id, vec2 c, float inLens) {
  if (id < 0.5) return conversation(c);
  if (id < 1.5) return ring(c);
  if (id < 2.5) return pageOfText(c, inLens);
  if (id < 3.5) return earth(c);
  if (id < 4.5) return quiet(c);
  return signal(c);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x / ratio, size.y - gl_FragCoord.y / ratio);

  // Letters inside the lens are larger.
  float lensOn = max(sceneA == 2.0 ? 1.0 - blend : 0.0, sceneB == 2.0 ? blend : 0.0);
  // The old scene moves up and the new scene follows it from below, with the scroll.
  vec2 leave = vec2(0.0, blend * travel);
  vec2 enter = vec2(0.0, (blend - 1.0) * travel);
  vec2 lens = lensCenter() - (sceneA == 2.0 ? leave : enter);
  float inLens = step(length(p - lens), stage.z * 0.42 * smoothstep(0.4, 1.0, lensOn));
  vec2 grid = mix(cell, cell * 2.25, inLens);
  vec2 origin = mix(vec2(0.0), lens - grid * 0.5, inLens);
  vec2 id = floor((p - origin) / grid);
  vec2 local = (p - origin) / grid - id;
  vec2 c = origin + (id + 0.5) * grid;

  // The pointer pushes the light away.
  vec2 gap = c - pointer.xy;
  float touch = pointer.z * bell(length(gap) / 130.0);
  vec2 bent = c - normalize(gap + 0.001) * 55.0 * touch * (1.0 - inLens);

  // The change starts on the side of the text, in soft patches.
  float order = 0.6 * mix(c.x / size.x, 1.0 - c.y / size.y, narrow) + 0.4 * noise(c / 95.0);
  float part = smoothstep(order * 0.6, order * 0.6 + 0.4, blend);
  vec2 from = part < 1.0 ? scene(sceneA, bent + leave, inLens) : vec2(0.0);
  vec2 to = part > 0.0 ? scene(sceneB, bent + enter, inLens) : vec2(0.0);
  vec2 lit = vec2(mix(from.x, to.x, part), mix(from.y * from.x, to.y * to.x, part) / max(mix(from.x, to.x, part), 0.001));
  lit.x += 0.12 * touch * (1.0 - inLens);
  lit.x *= smoothstep(0.0, 0.25, intro * 1.4 - abs(c.x / size.x - 0.5) * 2.0 - hash(id + 7.0) * 0.15);

  // Each row of words flows at its own speed.
  float speed = 1.2 + 2.6 * hash(vec2(id.y, 3.0));
  vec2 word = id + inLens * floor(lens / grid);
  float column = word.x + floor((time + roll * 7.0) * speed * (1.0 - inLens));
  float code = floor(texture2D(words, vec2(fract((column + 0.5) / wordCount), fract((word.y + 0.5) / 64.0))).r * 255.0 + 0.5);
  vec2 slot = vec2(mod(code, 16.0), floor(code / 16.0));
  float ink = texture2D(glyphs, (slot + clamp(local, 0.02, 0.98)) / vec2(16.0, 6.0)).r;

  vec3 night = vec3(0.027, 0.043, 0.141);
  vec3 deep = vec3(0.13, 0.18, 0.44);
  vec3 blue = vec3(0.37, 0.49, 1.0);
  vec3 white = vec3(0.93, 0.95, 1.0);
  vec3 amber = vec3(1.0, 0.71, 0.28);
  float i = clamp(lit.x, 0.0, 1.0);
  vec3 cool = mix(mix(deep, blue, smoothstep(0.1, 0.45, i)), white, smoothstep(0.5, 0.95, i));
  vec3 warm = mix(deep, amber, smoothstep(0.1, 0.5, i));
  vec3 color = mix(cool, warm, smoothstep(0.35, 0.65, lit.y));
  gl_FragColor = vec4(mix(night, color, ink * smoothstep(0.02, 0.14, i)), 1.0);
}
`;
