export const VERTEX = "attribute vec2 corner; void main() { gl_Position = vec4(corner, 0., 1.); }";

// One full-screen pass: the dark room, the light the eye throws into it, and the eye itself.
export const FRAGMENT = `
precision highp float;
uniform vec2 size, centre, turn, spot;
uniform float radius, change, oldHeat, newHeat, dim, fade;
uniform vec3 oldLight, newLight;
uniform sampler2D oldPhoto, newPhoto, oldMap, newMap;

const vec3 NIGHT = vec3(.016, .09, .106);

// The photo, with its heatmap wiped over it from the left behind a bright edge.
vec3 picture(sampler2D photo, sampler2D map, vec2 at, float heat) {
  vec2 uv = vec2(.5) + at * .39; // keeps the rim of the globe inside the round part of the photo
  float edge = heat * 1.3 - .15;
  vec3 colour = mix(texture2D(photo, uv).rgb, texture2D(map, uv).rgb, 1. - smoothstep(edge - .03, edge, uv.x));
  return colour + vec3(1., .8, .6) * exp(-abs(uv.x - edge) * 60.) * step(.001, heat) * step(heat, .999) * .7;
}

void main() {
  vec2 from = (gl_FragCoord.xy - centre) / radius;
  float away = length(from);
  vec3 light = mix(oldLight, newLight, change);
  float above = fade > 0. ? smoothstep(fade, fade + .1 * size.y, gl_FragCoord.y) : 1.; // on a phone, the words are below the eye
  float glow = exp(-max(away - 1., 0.) * 1.55);
  vec3 colour = NIGHT + light * glow * glow * .62 * mix(.25, 1., above);
  colour += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.; // hides banding

  if (away < 1.) {
    float depth = sqrt(1. - away * away);
    vec3 n = vec3(from, depth);
    vec2 c = cos(turn), s = sin(turn);
    n = vec3(c.x * n.x - s.x * n.z, n.y, s.x * n.x + c.x * n.z);
    n = vec3(n.x, c.y * n.y - s.y * n.z, s.y * n.y + c.y * n.z);
    vec2 at = n.xy * .86 / (.72 + .28 * max(n.z, 0.));

    // The next photo spreads from the bright optic disc of the eye, behind a ripple.
    float reach = distance(at, spot), front = change * 3. - .2;
    float wave = exp(-abs(reach - front) * 5.) * step(.001, change) * step(change, .999);
    vec2 shift = normalize(at - spot + 1e-4) * sin((reach - front) * 16.) * wave * .09;
    float old = smoothstep(front - .12, front + .12, reach);
    vec3 eye = vec3(0.);
    if (old > .001) eye += old * picture(oldPhoto, oldMap, at + shift, oldHeat);
    if (old < .999) eye += (1. - old) * picture(newPhoto, newMap, at + shift, newHeat);

    eye = eye * 1.18 + light * wave * .55;
    eye *= mix(.28, 1., pow(depth, .55));
    eye += vec3(1., .92, .85) * pow(max(dot(normalize(vec3(-.45, .6, .66)), vec3(from, depth)), 0.), 38.) * .06;
    eye *= 1. - dim * smoothstep(.8, .12, gl_FragCoord.x / max(size.x, size.y));
    float seen = smoothstep(1., 1. - 2.5 / radius, away) * above;
    colour = mix(colour, eye, seen);
  }
  gl_FragColor = vec4(colour, 1.);
}`;
