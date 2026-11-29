// Builds the hero perch girl (the angel/devil who peeks over the landing's demo window) as one SVG with all her
// poses, from the layers dev/hero/layers.py cuts out of Grok's pictures (dev/hero/grok/): both wings, the
// halo, the ahoge, her body, each fist, and face overlays for the blink, reading and wink, plus the V-sign arm.
//
//   bun dev/hero/gen.ts    writes src/assets/hero/perch.svg (the layers are embedded as WebP)
//
// The page inlines the file and sets data-pose on the root (peek, duck or pop); the stylesheet inside moves
// her between poses and animates her. Every class, keyframe and id is prefixed, since inlined CSS is global.
// Units are layers.json's output pixels. The window's top edge is meta.edge: everything above it is clipped
// to the edge and the fists are drawn over it. Landing.tsx (PERCH) positions the picture by that edge.
import meta from "./layers.json";

type Layer = { x: number; y: number; w: number; h: number; pivot?: [number, number] };
const L = meta.layers as unknown as Record<string, Layer>;
const { w: W, h: H, edge: EDGE } = meta;
const HEAD = meta.head.w;  // her head's width, the unit for how far she moves
const DUCK = Math.round(HEAD * 0.24);  // she sinks to read along
const INK = "#1e1d61";
const f1 = (v: number) => +v.toFixed(1);

const data = async (name: string) => Buffer.from(await Bun.file(`${import.meta.dir}/layers/${name}.webp`).arrayBuffer()).toString("base64");
const img = async (name: string, cls = "") => {
  const l = L[name];
  return `<image class="${cls}" x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" href="data:image/webp;base64,${await data(name)}"/>`;
};
const px = (p: [number, number] | undefined) => (p ? `${p[0]}px ${p[1]}px` : "50% 50%");

function star(x: number, y: number, r: number, fill: string) {
  const k = r * 0.26;
  return `<path d="M${x} ${y - r} Q${f1(x + k)} ${f1(y - k)} ${x + r} ${y} Q${f1(x + k)} ${f1(y + k)} ${x} ${y + r} Q${f1(x - k)} ${f1(y + k)} ${x - r} ${y} Q${f1(x - k)} ${f1(y - k)} ${x} ${y - r} Z" fill="${fill}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`;
}

// Motion. Between poses: she sinks to read along (duck), the face overlays
// cross-fade, and in pop her right hand lets go of the edge and comes back up as a V sign. Always: the angel
// wing beats slowly, the bat wing gives a quick double flick now and then, the halo floats, the ahoge sways
// and the sparkles twinkle; she blinks (not while winking). In pop the wings and ahoge go fast and the V sign
// wiggles. Reduced motion holds her still.
const S = ".perch";
const varmDrop = Math.ceil(EDGE - L.varm.y + 4);
const MOTION = `
${S} .head { transition: transform .34s cubic-bezier(.3, 1.3, .5, 1); }
${S}[data-pose="duck"] .head { transform: translateY(${DUCK}px); transition-timing-function: cubic-bezier(.5, 0, .4, 1); }
${S} .reading, ${S} .wink, ${S} .sp { opacity: 0; transition: opacity .12s; }
${S}[data-pose="duck"] .reading, ${S}[data-pose="pop"] .wink, ${S}[data-pose="peek"] .sp-peek, ${S}[data-pose="pop"] .sp-pop { opacity: 1; }
${S} .blink { opacity: 0; animation: perch-blink 5.6s infinite; }
${S}[data-pose="duck"] .blink { animation-duration: 7.3s; }
${S}[data-pose="pop"] .blink { animation: none; }
${S} .fist-r { transition: transform .22s ease-in, opacity .12s .1s; }
${S}[data-pose="pop"] .fist-r { transform: translateY(${Math.round(HEAD * 0.11)}px); opacity: 0; transition: transform .2s ease-in, opacity .1s; }
${S} .varm-up { transform: translateY(${varmDrop}px); transition: transform .22s ease-in; }
${S}[data-pose="pop"] .varm-up { transform: none; transition: transform .38s .12s cubic-bezier(.25, 1.5, .45, 1); }
${S} .varm { transform-origin: ${f1(L.varm.x + L.varm.w / 2)}px ${EDGE}px; animation: perch-vsign .9s ease-in-out infinite; }
${S} .wing-a { transform-origin: ${px(L.wingA.pivot)}; animation: perch-wing-a 3.4s ease-in-out infinite; }
${S} .wing-b { transform-origin: ${px(L.wingB.pivot)}; animation: perch-wing-b 5.2s ease-in-out infinite; }
${S} .halo { transform-origin: ${px(L.halo.pivot)}; animation: perch-halo 4s ease-in-out infinite; }
${S} .ahoge { transform-origin: ${px(L.ahoge.pivot)}; animation: perch-ahoge 2.6s ease-in-out infinite; }
${S} .tw { transform-box: fill-box; transform-origin: center; animation: perch-tw 2.1s ease-in-out infinite; }
${S}[data-pose="pop"] .wing-a { animation-duration: .9s; }
${S}[data-pose="pop"] .wing-b { animation: perch-wing-b-fast .7s ease-in-out infinite; }
${S}[data-pose="pop"] .ahoge { animation-duration: .8s; }
@keyframes perch-wing-a { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(3deg); } }
@keyframes perch-wing-b { 0%, 62%, 100% { transform: rotate(0deg); } 68% { transform: rotate(-6deg); } 74% { transform: rotate(1deg); } 80% { transform: rotate(-4deg); } 87% { transform: rotate(0deg); } }
@keyframes perch-wing-b-fast { 0%, 100% { transform: rotate(1deg); } 50% { transform: rotate(-5deg); } }
@keyframes perch-halo { 0%, 100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(${-Math.round(HEAD * 0.03)}px) rotate(-2deg); } }
@keyframes perch-ahoge { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(8deg); } }
@keyframes perch-tw { 0%, 100% { transform: scale(1) rotate(0deg); opacity: 1; } 50% { transform: scale(.45) rotate(45deg); opacity: .6; } }
@keyframes perch-blink { 0%, 90%, 94.5%, 100% { opacity: 0; } 90.5%, 94% { opacity: 1; } }
@keyframes perch-vsign { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(5deg); } }
@media (prefers-reduced-motion: reduce) { ${S}, ${S} * { animation: none !important; transition: none !important; } }`;

async function svg() {
  const tw = (cls: string, i: number, x: number, y: number, r: number, c: string) =>
    `<g class="sp ${cls}"><g class="tw" style="animation-delay:${-i * 0.7}s">${star(x, y, r, c)}</g></g>`;
  const hx = meta.head.cx;
  const sparkles = tw("sp-peek", 0, f1(hx - 170), 120, 10, "#ffffff") + tw("sp-peek", 2, f1(hx + 175), 112, 9, "#ffe9a8") +
    tw("sp-pop", 0, f1(hx - 180), 110, 12, "#ffffff") + tw("sp-pop", 1, f1(hx + 180), 100, 13, "#ffe9a8") + tw("sp-pop", 2, f1(hx + 330), 300, 8, "#ffffff");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="perch" data-pose="peek">
  <style>${MOTION}</style>
  <defs><clipPath id="perch-above"><rect x="0" y="0" width="${W}" height="${EDGE}"/></clipPath></defs>
  <g clip-path="url(#perch-above)">
    <g class="head">
      <g class="halo">${await img("halo")}</g>
      <g class="wing-a">${await img("wingA")}</g>
      <g class="wing-b">${await img("wingB")}</g>
      ${await img("body")}
      ${await img("reading", "reading")}${await img("wink", "wink")}${await img("blink", "blink")}
      <g class="ahoge">${await img("ahoge")}</g>
      ${sparkles}
    </g>
    <g class="varm-up"><g class="varm">${await img("varm")}</g></g>
  </g>
  <g class="fist-l">${await img("fistL")}</g>
  <g class="fist-r">${await img("fistR")}</g>
</svg>`;
}

await Bun.write(`${import.meta.dir}/../../src/assets/hero/perch.svg`, await svg());
