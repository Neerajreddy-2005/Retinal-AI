import { FRAGMENT, VERTEX } from "./shader";

export interface EyePhoto {
  photo: string;
  heatmap: string | null;
  spot: [number, number]; // the optic disc, from -1 to 1 across the photo and up it
}

/** The parts of the page that decide where the eye is drawn. */
export interface Places {
  film: HTMLElement;
  hero: HTMLElement;
  title: HTMLElement;
  heatStep: HTMLElement;
  answer: HTMLElement;
  answerEye: HTMLElement;
}

interface Loaded {
  photo: WebGLTexture;
  map: WebGLTexture;
  hasMap: boolean;
  light: number[];
  spot: number[];
}

const UNIFORMS = ["size", "centre", "turn", "spot", "radius", "change", "oldHeat", "newHeat", "dim", "fade", "oldLight", "newLight"] as const;
const SAMPLERS = ["oldPhoto", "newPhoto", "oldMap", "newMap"];
const SHARPEST = 1.5; // more pixels per CSS pixel cost time and can't be seen in these photos
const WIDE = 1024; // the same width as .hero-eye in index.css

const mix = (a: number, b: number, share: number) => a + (b - a) * share;
const smooth = (value: number, from: number, to: number) => {
  const x = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return x * x * (3 - 2 * x);
};
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);

const picture = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};

/** The colour of the light an eye throws into the room: the average of the middle of its photo, a little stronger. */
const lightOf = (image: HTMLImageElement) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d")!;
  const { width, height } = image;
  context.drawImage(image, width * 0.2, height * 0.2, width * 0.6, height * 0.6, 0, 0, 1, 1);
  const colour = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  const average = (colour[0] + colour[1] + colour[2]) / 3;
  const strongest = Math.max(...colour, 1);
  return colour.map((part) => (Math.max(0, average + (part - average) * 1.25) / strongest) * 0.62);
};

const build = (gl: WebGLRenderingContext) => {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  SAMPLERS.forEach((name, unit) => gl.uniform1i(gl.getUniformLocation(program, name), unit));
  return Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<
    (typeof UNIFORMS)[number],
    WebGLUniformLocation
  >;
};

/** Draws the eye as a globe behind the first page. Null when the browser can't: the page then keeps its plain photos. */
export const createGlobe = (canvas: HTMLCanvasElement, places: Places, onLost: () => void) => {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  const uniforms = gl && build(gl);
  if (!gl || !uniforms) return null;

  const values = { change: 1, oldHeat: 0, newHeat: 0, chosenHeat: 1 };
  type Value = keyof typeof values;
  const moves = new Map<Value, { from: number; to: number; start: number; length: number }>();
  const cache = new Map<string, Promise<Loaded>>();
  const scrolled = { inside: 0, back: 0, heat: 0, out: 0 }; // how far each part of the journey has come
  const mouse = { x: 0, y: 0, toX: 0, toY: 0 };
  let older: Loaded | null = null;
  let newer: Loaded | null = null;
  let latest = "";
  let isPlaying = false;
  let isSeen = true;
  let frame = 0;

  const move = (value: Value, to: number, length: number, wait = 0) => {
    moves.set(value, { from: values[value], to, start: performance.now() + wait, length });
    wake();
  };

  const texture = (image: HTMLImageElement) => {
    const made = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return made;
  };

  const load = (eye: EyePhoto) => {
    let loaded = cache.get(eye.photo);
    if (!loaded) {
      loaded = Promise.all([picture(eye.photo), eye.heatmap ? picture(eye.heatmap) : null]).then(([image, map]) => {
        const photo = texture(image);
        return {
          photo,
          map: map ? texture(map) : photo,
          hasMap: Boolean(map),
          light: lightOf(image),
          spot: eye.spot.map((part) => part * 1.28), // from the photo's scale to the globe's (.5 / .39)
        };
      });
      cache.set(eye.photo, loaded);
      loaded.catch(() => cache.delete(eye.photo)); // so that the next visit to this photo tries again
    }
    return loaded;
  };

  const draw = (now: number) => {
    frame = 0;
    let isMoving = false;
    for (const [value, { from, to, start, length }] of moves) {
      const share = (now - start) / length;
      if (share >= 0) values[value] = mix(from, to, ease(Math.min(1, share)));
      if (share >= 1) moves.delete(value);
      else isMoving = true;
    }
    mouse.x = mix(mouse.x, mouse.toX, 0.06);
    mouse.y = mix(mouse.y, mouse.toY, 0.06);
    if (Math.abs(mouse.toX - mouse.x) + Math.abs(mouse.toY - mouse.y) > 0.002) isMoving = true;
    if (!older || !newer || !canvas.clientWidth) return;

    const sharpness = Math.min(devicePixelRatio || 1, SHARPEST);
    const wide = canvas.clientWidth;
    const high = canvas.clientHeight;
    const width = Math.round(wide * sharpness);
    const height = Math.round(high * sharpness);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }

    // The eye goes from its place on the first screen, to a close look at its optic disc, to all of its heatmap,
    // to its place beside the answer.
    const { top } = canvas.getBoundingClientRect();
    const circle = (element: HTMLElement) => {
      const box = element.getBoundingClientRect();
      return [box.left + box.width / 2, box.top - top + box.height / 2, box.width / 2];
    };
    const heatStep = (high - places.heatStep.getBoundingClientRect().top) / high; // 1 when its words stop, 1.9 when they go
    const goals = {
      inside: smooth(-places.film.getBoundingClientRect().top / high, 0.05, 0.95),
      back: smooth(heatStep, 0.1, 0.95),
      heat: smooth(heatStep, 1, 1.5),
      out: smooth((high - places.answer.getBoundingClientRect().top) / high, 0.1, 0.9),
    };
    // A mouse wheel moves the page in jumps: the eye follows them smoothly.
    for (const part of Object.keys(goals) as (keyof typeof goals)[]) {
      const rest = goals[part] - scrolled[part];
      scrolled[part] = Math.abs(rest) < 0.001 ? goals[part] : scrolled[part] + rest * 0.12;
      if (scrolled[part] !== goals[part]) isMoving = true;
    }
    const { inside, back, out } = scrolled;
    const first = circle(places.hero);
    const isWide = wide >= WIDE;
    const size = isWide ? high * 1.1 : wide * 1.15;
    const discAt = isWide ? [wide * 0.72, high * 0.45] : [wide * 0.55, high * 0.3];
    const close = [discAt[0] - newer.spot[0] * 0.7 * size, discAt[1] + newer.spot[1] * 0.7 * size, size];
    const whole = isWide ? [wide * 0.74, high / 2, Math.min(high * 0.42, wide * 0.24)] : [wide / 2, high * 0.32, Math.min(wide * 0.44, high * 0.26)];
    const last = circle(places.answerEye);
    const [x, y, radius] = first.map((part, i) => mix(mix(mix(part, close[i], inside), whole[i], back), last[i], out));

    const time = isPlaying ? now / 2600 : 0;
    const swing = 1 - inside * 0.75;
    const heat = newer.hasMap ? mix(mix(values.newHeat, scrolled.heat, inside), values.chosenHeat, out) : 0;
    // On a phone the eye fades out above the words: the first heading, then those of the steps in the lower part.
    const titleTop = places.title.getBoundingClientRect().top - top;
    const fadeAt = mix(Math.max(0, high - titleTop), high * 0.46, inside) * (1 - back);
    gl.uniform2f(uniforms.size, width, height);
    gl.uniform2f(uniforms.centre, x * sharpness, (high - y) * sharpness);
    gl.uniform1f(uniforms.radius, radius * sharpness);
    gl.uniform2f(uniforms.turn, (mouse.x * 0.3 + Math.sin(time) * 0.035) * swing, (-mouse.y * 0.2 + Math.cos(time * 0.8) * 0.03) * swing);
    gl.uniform2f(uniforms.spot, newer.spot[0], newer.spot[1]);
    gl.uniform1f(uniforms.change, values.change);
    gl.uniform1f(uniforms.oldHeat, older.hasMap ? values.oldHeat : 0);
    gl.uniform1f(uniforms.newHeat, heat);
    gl.uniform1f(uniforms.dim, isWide ? inside * (1 - back) * 0.8 : 0);
    gl.uniform1f(uniforms.fade, isWide ? 0 : fadeAt * sharpness);
    gl.uniform3fv(uniforms.oldLight, older.light);
    gl.uniform3fv(uniforms.newLight, newer.light);
    [older.photo, newer.photo, older.map, newer.map].forEach((image, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, image);
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (isMoving || (isPlaying && inside < 1)) wake();
  };

  const wake = () => {
    if (!frame && isSeen) frame = requestAnimationFrame(draw);
  };

  const listeners = new AbortController();
  const { signal } = listeners;
  addEventListener("scroll", wake, { passive: true, signal });
  addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    mouse.toX = (event.clientX / innerWidth) * 2 - 1;
    mouse.toY = (event.clientY / innerHeight) * 2 - 1;
    wake();
  }, { passive: true, signal });
  canvas.addEventListener("webglcontextlost", onLost, { signal });
  const sizes = new ResizeObserver(wake);
  sizes.observe(places.film);
  sizes.observe(canvas);
  const sight = new IntersectionObserver(([entry]) => {
    isSeen = entry.isIntersecting;
    wake();
  });
  sight.observe(places.film);

  return {
    /** Changes to another photo, and gets the one after it ready. */
    async show(eye: EyePhoto, next: EyePhoto) {
      latest = eye.photo;
      const loaded = await load(eye);
      if (latest !== eye.photo) return; // an even newer photo was chosen meanwhile
      load(next).catch(() => {});
      if (loaded === newer) return;
      const isFirst = !newer;
      older = newer ?? loaded;
      newer = loaded;
      moves.clear();
      Object.assign(values, { oldHeat: values.newHeat, newHeat: 0, change: isFirst ? 1 : 0, chosenHeat: 1 });
      if (!isFirst) move("change", 1, 1700);
      move("newHeat", 1, 1300, isFirst ? 1500 : 1900);
    },
    showHeatmap(isOn: boolean) {
      move("chosenHeat", isOn ? 1 : 0, 900);
    },
    setPlaying(on: boolean) {
      isPlaying = on;
      wake();
    },
    destroy() {
      listeners.abort();
      sizes.disconnect();
      sight.disconnect();
      cancelAnimationFrame(frame);
      isSeen = false;
    },
  };
};

export type Globe = NonNullable<ReturnType<typeof createGlobe>>;
