// Draws the hero perch girl (the angel/devil who peeks over the landing's demo window) as one SVG with all her
// poses, matching the closing card's illustration (src/assets/hero/ascend@2x.webp). Her hair, face, horn,
// collar and both wings are traced from that picture (dev/hero/traced.json, made by dev/hero/trace/); what the
// picture doesn't show is drawn here in its style: the halo and ahoge, open eyes, the mouths, and her hands on
// the window edge.
//
//   bun dev/hero/gen.ts    writes src/assets/hero/perch.svg
//
// The page inlines the file and sets data-pose on the root (peek, duck or pop); the stylesheet inside moves
// her between poses and animates her. Every class, keyframe and id is prefixed, since inlined CSS is global.
// Coordinates are the 2x illustration's pixels, shifted down by TOP so the floating halo has room. The window
// edge is TOP + EDGE: everything above it is clipped to the edge, the hands are drawn over it. Landing.tsx
// (PERCH) positions the picture by that edge.
import traced from "./traced.json";

type Layer = { c: string; d: string };
type Pose = "peek" | "duck" | "pop";
const T = traced as unknown as {
  groups: Record<"wingA" | "wingB" | "figure", Layer[]>;
  faceClip: string;
  features: Record<"eyeClosedL" | "eyeClosedR" | "mouthOpen", Layer[]>;
};

const INK = "#1e1d61";
const C = {
  skin: "#fbeee7", skinShade: "#f1d6cd", blush: "#f4b3c0",
  teal: "#67c8d9",
  irisLDeep: "#1f8aa0", irisRDeep: "#6a3fb0",
  mouth: "#d2525f", tongue: "#f28e9c",
};
const W = 818;
const TOP = 10;
const EDGE = 358;
const H = 394;
const DUCK = 58;           // how far she sinks to read along
const POP = -5;            // and rises over Deploy
const f1 = (v: number) => +v.toFixed(1);

const layers = (ls: Layer[]) => ls.map((l) => `<path d="${l.d}" fill="${l.c === "ink" ? INK : l.c}"/>`).join("");

function star(x: number, y: number, r: number, fill: string) {
  const k = r * 0.26;
  return `<path d="M${x} ${y - r} Q${f1(x + k)} ${f1(y - k)} ${x + r} ${y} Q${f1(x + k)} ${f1(y + k)} ${x} ${y + r} Q${f1(x - k)} ${f1(y + k)} ${x - r} ${y} Q${f1(x - k)} ${f1(y - k)} ${x} ${y - r} Z" fill="${fill}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>`;
}

// The halo: a tilted teal ring floating over her crown, with a soft glow behind it.
function halo() {
  const ring = (rx: number, ry: number) => `M${438 - rx} 45 a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
  const t = `transform="rotate(-8 438 45)"`;
  return `<ellipse class="glow" cx="438" cy="45" rx="81" ry="17" fill="none" stroke="${C.teal}" stroke-width="20" opacity="0.4" filter="url(#perch-glow)" ${t}/>
    <path d="${ring(90, 26)} ${ring(71.5, 7.5)}" fill="${C.teal}" fill-rule="evenodd" stroke="${INK}" stroke-width="3.8" ${t}/>`;
}

// The ahoge: one thin strand standing up from the crown and curling over toward the angel side.
function ahoge() {
  return `<path d="M449.5 98 C449 84 444 70 431.5 58.5 C427.5 55 423.5 52.5 419 50.5 C424.5 50.8 432.5 54.5 439.5 60.5 C450 70 455.5 83 458.5 98 Z"
    fill="${C.teal}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>`;
}

// The open eye from the first hand-drawn version: a heavy lash arc with a flick at the outer corner, a tall
// white, a gradient iris with a darker pupil, a square shine and a round one. It is drawn at its old size
// around (428, 252) / (512, 252) and placed on the traced face (centres 428.5 / 506.5, y 247) by a scale.
// The eye blinks as one piece (class blink); the iris slides inside the white (class look). side -1 is her
// angel (teal) eye, 1 her devil (purple) eye.
const EYE_SCALE = 78 / 84;
function openEye(key: string, side: -1 | 1, look = 0) {
  const cx = side < 0 ? 428 : 512;
  const at = side < 0 ? 428.5 : 506.5;
  const lash = side < 0
    ? `M${cx - 28} 232 C${cx - 16} 216 ${cx + 16} 214 ${cx + 28} 228`
    : `M${cx - 28} 228 C${cx - 16} 214 ${cx + 16} 216 ${cx + 28} 232`;
  const flick = side < 0 ? `M${cx - 28} 232 L${cx - 35} 226` : `M${cx + 28} 232 L${cx + 35} 226`;
  const id = `perch-white-${key}`;
  const g = side < 0 ? "L" : "R";
  const ix = cx - side;
  return `<g transform="translate(${at} 247) scale(${f1(EYE_SCALE * 1000) / 1000}) translate(${-cx} -252)" stroke-linecap="round"><g class="blink">
    <clipPath id="${id}"><ellipse cx="${cx}" cy="252" rx="22" ry="28"/></clipPath>
    <ellipse cx="${cx}" cy="252" rx="22" ry="28" fill="#ffffff"/>
    <g clip-path="url(#${id})"><g class="look">
      <ellipse cx="${ix}" cy="${256 + look}" rx="18" ry="24" fill="url(#perch-iris${g})" stroke="${INK}" stroke-width="3"/>
      <ellipse cx="${ix}" cy="${262 + look}" rx="10.5" ry="14" fill="${side < 0 ? C.irisLDeep : C.irisRDeep}"/>
      <path d="M${cx - 13} ${268 + look} Q${cx} ${278 + look} ${cx + 13} ${268 + look}" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.6"/>
      <rect x="${cx + 3}" y="${238 + look}" width="11" height="11" fill="#ffffff"/>
      <circle cx="${cx - 8}" cy="${270 + look}" r="3.5" fill="#ffffff"/>
    </g></g>
    <path d="${lash}" fill="none" stroke="${INK}" stroke-width="7"/>
    <path d="${flick}" stroke="${INK}" stroke-width="5"/>
  </g></g>`;
}

function mouth(kind: "smile" | "o" | "open") {
  if (kind === "open") return layers(T.features.mouthOpen);
  if (kind === "o") {
    return `<ellipse cx="467" cy="284.5" rx="5.4" ry="6.6" fill="${C.mouth}" stroke="${INK}" stroke-width="3.2"/>
      <ellipse cx="467" cy="288.6" rx="3.2" ry="1.9" fill="${C.tongue}"/>`;
  }
  return `<path d="M456.5 279 Q461.8 284.8 467 280.6 Q472.2 284.8 477.5 279" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M469.6 281.7 L474.8 281.3 L472.7 286.8 Z" fill="#ffffff" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
}

// Each pose's face, drawn on the traced skin and clipped to it, so the bangs fall in front of the eyes.
// Peek watches the code with a little fanged smile, duck reads along with her eyes lowered and an "o", pop
// winks with the illustration's own closed eye and open mouth.
function face(pose: Pose) {
  const eyes = pose === "pop"
    ? layers(T.features.eyeClosedL) + openEye("pop", 1)
    : openEye(`${pose}-l`, -1, pose === "duck" ? 4 : 0) + openEye(`${pose}-r`, 1, pose === "duck" ? 4 : 0);
  return `<g class="face face-${pose}" clip-path="url(#perch-face)">${eyes}${mouth(pose === "pop" ? "open" : pose === "duck" ? "o" : "smile")}</g>`;
}

// A hand gripping the window edge, drawn the way the illustration draws hands: one soft rounded shape with the
// knuckles over the top and four fingertips curled down over the front of the edge, the fingers parted by
// short lines. dir 1 for her right hand (on the left), -1 for her left (on the right).
function fist(cx: number, dir: 1 | -1) {
  const e = EDGE;
  const p = (u: number, v: number) => `${f1(cx + u * dir * 1.1)} ${f1(e + v * 1.06)}`;
  const outline = `M${p(-20.5, -5)} C${p(-20.5, -13.5)} ${p(-14.5, -19)} ${p(-6, -19.6)} C${p(2.5, -20.2)} ${p(12.5, -19)} ${p(17.5, -14.5)}
    C${p(21.5, -11)} ${p(23, -5)} ${p(22.4, 1)} C${p(22, 6.5)} ${p(21, 10.5)} ${p(18.6, 13)}
    C${p(17, 15.8)} ${p(11, 16.2)} ${p(9.2, 14.4)} C${p(7.6, 16.6)} ${p(1.6, 16.9)} ${p(0, 14.8)}
    C${p(-1.6, 16.8)} ${p(-7.6, 16.5)} ${p(-9.2, 14.4)} C${p(-11.2, 16.2)} ${p(-17.2, 15.6)} ${p(-18.8, 12.6)}
    C${p(-21.4, 9.5)} ${p(-21.8, 2)} ${p(-20.5, -5)} Z`;
  const lines = [9.2, 0, -9.2].map((u) => `M${p(u, 13.6)} C${p(u + 0.5, 9.5)} ${p(u + 0.6, 5.5)} ${p(u + 0.3, 1.5)}`).join(" ");
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <path d="${outline}" fill="${C.skin}" stroke="${INK}" stroke-width="4.2"/>
    <path d="M${p(-15.5, -13.6)} C${p(-8, -16.4)} ${p(6, -16.8)} ${p(14, -12.6)}" fill="none" stroke="#ffffff" stroke-width="2.6" opacity="0.7"/>
    <path d="${lines}" fill="none" stroke="${INK}" stroke-width="3"/>
  </g>`;
}

// A V sign on her devil side: the forearm rises from behind the window, index and middle finger up and apart,
// the ring and little finger curled into the palm under the thumb.
function peace() {
  // one outline from the forearm (below the edge) up the index finger, into the V, up the middle finger and
  // down over the curled fingers' knuckles back to the forearm
  const hand = `M568.6 ${EDGE + 4} C567.6 348 567.8 337 568.6 328 C566.2 320 564.6 309 565.8 300.4 C566.4 296.2 567.4 293.6 569.2 292.2
    L564.6 265 C563.4 257.6 573.2 255 575 261.6 L580.6 287.6 L588.8 261.4 C590.8 254.4 601 256.8 599.6 264
    L593.8 291.4 C599.4 292.4 602.6 297.6 602.2 304.6 C601.9 311.4 600.2 317.6 597.2 322.6 C597.4 334 597.8 347 596.8 ${EDGE + 4} Z`;
  return `<g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">
    <path d="${hand}" fill="${C.skin}" stroke-width="4.2"/>
    <path d="M587.4 296 C593.4 294.8 599 297.4 600.6 302.4 M589.4 306.4 C594.4 305.6 598.8 307.6 600 311.6" fill="none" stroke-width="2.7"/>
    <path d="M566.4 309.6 C569.4 303.6 576.6 300.6 584 300.8 C588.6 300.9 591.2 303 590.4 306 C589.4 309.6 582.8 311.2 576.6 312 C572 312.6 568.6 312.2 566.4 309.6 Z" fill="${C.skin}" stroke-width="3.2"/>
    <path d="M570 324 C576 326.4 586 326.6 594 323.6" fill="none" stroke="${C.skinShade}" stroke-width="2.4"/>
    <path d="M566.8 262.2 C567.8 258.6 572 258.2 573 261.4 M591.4 258.6 C592.8 255.4 597.2 255.8 597.6 259.2" fill="none" stroke="${C.blush}" stroke-width="2.2"/>
  </g>`;
}

// Motion. Between poses: she sinks to read along (duck) and rises over Deploy (pop), the faces cross-fade,
// and in pop her left hand lets go of the edge and comes back up as a V sign. Always: the angel wing beats
// slowly, the bat wing gives a quick double flick now and then, the halo floats and glows, the ahoge sways and
// the sparkles twinkle. Peek blinks and glances over at the code; duck's eyes run along the lines, snapping
// back at each line end; pop's wings and ahoge go fast and the V sign wiggles. Reduced motion holds her still.
const S = ".perch";
const MOTION = `
${S} .head { transition: transform .34s cubic-bezier(.3, 1.3, .5, 1); }
${S}[data-pose="duck"] .head { transform: translateY(${DUCK}px); transition-timing-function: cubic-bezier(.5, 0, .4, 1); }
${S}[data-pose="pop"] .head { transform: translateY(${POP}px); }
${S} .face, ${S} .sp { opacity: 0; transition: opacity .12s; }
${S}[data-pose="peek"] .face-peek, ${S}[data-pose="duck"] .face-duck, ${S}[data-pose="pop"] .face-pop,
${S}[data-pose="peek"] .sp-peek, ${S}[data-pose="pop"] .sp-pop { opacity: 1; }
${S} .fist-r { transition: transform .22s ease-in, opacity .12s .1s; }
${S}[data-pose="pop"] .fist-r { transform: translateY(26px); opacity: 0; transition: transform .2s ease-in, opacity .1s; }
${S} .vsign-up { transform: translateY(116px); transition: transform .22s ease-in; }
${S}[data-pose="pop"] .vsign-up { transform: none; transition: transform .38s .12s cubic-bezier(.25, 1.5, .45, 1); }
${S} .wing-a { transform-origin: 360px 300px; animation: perch-wing-a 3.4s ease-in-out infinite; }
${S} .wing-b { transform-origin: 592px 300px; animation: perch-wing-b 5.2s ease-in-out infinite; }
${S} .halo { transform-origin: 438px 45px; animation: perch-halo 4s ease-in-out infinite; }
${S} .glow { animation: perch-glow 4s ease-in-out infinite; }
${S} .ahoge { transform-origin: 454px 97px; animation: perch-ahoge 2.6s ease-in-out infinite; }
${S} .tw { transform-box: fill-box; transform-origin: center; animation: perch-tw 2.1s ease-in-out infinite; }
${S} .blink { transform-box: fill-box; transform-origin: 50% 62%; animation: perch-blink 5.6s infinite; }
${S} .face-peek .look { animation: perch-glance 9s ease-in-out infinite; }
${S} .face-duck .look { animation: perch-read 2.4s ease-in-out infinite; }
${S} .face-duck .blink { animation-duration: 7.3s; }
${S}[data-pose="pop"] .wing-a { animation-duration: .9s; }
${S}[data-pose="pop"] .wing-b { animation: perch-wing-b-fast .7s ease-in-out infinite; }
${S}[data-pose="pop"] .ahoge { animation-duration: .8s; }
${S} .vsign { transform-origin: 582px ${EDGE}px; animation: perch-vsign .9s ease-in-out infinite; }
@keyframes perch-wing-a { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(4deg); } }
@keyframes perch-wing-b { 0%, 62%, 100% { transform: rotate(0deg); } 68% { transform: rotate(-7deg); } 74% { transform: rotate(1deg); } 80% { transform: rotate(-5deg); } 87% { transform: rotate(0deg); } }
@keyframes perch-wing-b-fast { 0%, 100% { transform: rotate(1deg); } 50% { transform: rotate(-6deg); } }
@keyframes perch-halo { 0%, 100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(-4px) rotate(-2deg); } }
@keyframes perch-glow { 0%, 100% { opacity: .3; } 50% { opacity: .7; } }
@keyframes perch-ahoge { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(8deg); } }
@keyframes perch-tw { 0%, 100% { transform: scale(1) rotate(0deg); opacity: 1; } 50% { transform: scale(.45) rotate(45deg); opacity: .6; } }
@keyframes perch-blink { 0%, 90%, 94%, 100% { transform: scaleY(1); } 92% { transform: scaleY(.08); } }
@keyframes perch-glance { 0%, 38%, 82%, 100% { transform: translate(0, 0); } 44%, 76% { transform: translate(-4px, 1px); } }
@keyframes perch-read { 0% { transform: translateX(-4px); } 80% { transform: translateX(4px); } 88% { transform: translateX(4px); } 96%, 100% { transform: translateX(-4px); } }
@keyframes perch-vsign { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(5deg); } }
@media (prefers-reduced-motion: reduce) { ${S}, ${S} * { animation: none !important; transition: none !important; } }`;

function svg() {
  const tw = (cls: string, i: number, x: number, y: number, r: number, c: string) =>
    `<g class="sp ${cls}"><g class="tw" style="animation-delay:${-i * 0.7}s">${star(x, y, r, c)}</g></g>`;
  const sparkles = tw("sp-peek", 0, 306, 118, 10, "#ffffff") + tw("sp-peek", 2, 698, 118, 9, "#ffe9a8") +
    tw("sp-pop", 0, 300, 112, 12, "#ffffff") + tw("sp-pop", 1, 700, 104, 13, "#ffe9a8") + tw("sp-pop", 2, 742, 300, 8, "#ffffff");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="perch" data-pose="peek">
  <style>${MOTION}</style>
  <defs>
    <linearGradient id="perch-irisL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f8aa0"/><stop offset="0.55" stop-color="#3fbfd0"/><stop offset="1" stop-color="#8fe3ea"/></linearGradient>
    <linearGradient id="perch-irisR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a32a0"/><stop offset="0.55" stop-color="#9a6ad6"/><stop offset="1" stop-color="#d0b4f4"/></linearGradient>
    <filter id="perch-glow" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="6"/></filter>
    <clipPath id="perch-above"><rect x="0" y="${-TOP}" width="${W}" height="${EDGE + TOP}"/></clipPath>
    <clipPath id="perch-face"><path d="${T.faceClip}"/></clipPath>
  </defs>
  <g transform="translate(0 ${TOP})">
    <g clip-path="url(#perch-above)">
      <g class="head">
        <g class="halo">${halo()}</g>
        <g class="wing-a">${layers(T.groups.wingA)}</g>
        <g class="wing-b">${layers(T.groups.wingB)}</g>
        ${layers(T.groups.figure)}
        ${face("peek")}${face("duck")}${face("pop")}
        <g class="ahoge">${ahoge()}</g>
        ${sparkles}
      </g>
      <g class="vsign-up"><g class="vsign">${peace()}</g></g>
    </g>
    <g class="fist-l">${fist(382, 1)}</g>
    <g class="fist-r">${fist(552, -1)}</g>
  </g>
</svg>`;
}

await Bun.write(`${import.meta.dir}/../../src/assets/hero/perch.svg`, svg());
