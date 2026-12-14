export type SurfaceVector = { x: number; y: number; z: number };

type SurfaceGeometry = {
  // The unnormalized center can include an offset on a collection's shared chart.
  normal: SurfaceVector;
  across: SurfaceVector;
  down: SurfaceVector;
  halfWidth: number;
  halfHeight: number;
  radius: number;
  hover?: number;
};

export type PhotoPatch = SurfaceGeometry & {
  image: HTMLImageElement;
  textureSize?: number;
  opacity: number;
  brightness: number;
  aspect: number;
};

// Bound the framebuffer on very large or high-density screens.
export function photoSurfaceDensity(width: number, height: number) {
  return Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(width, height));
}

// The hit polygon and GPU mesh use the same pose, from a curved print on the
// globe to an almost face-on photograph lifted just above its original center.
const cameraTurn = .82;
const enlargement = .38;
const radialLift = .013;
const upwardLift = .017;
const maxLiftPixels = 8;

export function samplePhotoPatch(patch: SurfaceGeometry, u: number, v: number, cx: number, cy: number) {
  const a = (2 * u - 1) * patch.halfWidth;
  const b = (2 * v - 1) * patch.halfHeight;
  const x = patch.normal.x + a * patch.across.x + b * patch.down.x;
  const y = patch.normal.y + a * patch.across.y + b * patch.down.y;
  const z = patch.normal.z + a * patch.across.z + b * patch.down.z;
  const length = Math.hypot(x, y, z);
  const radius = patch.radius;
  const hover = patch.hover ?? 0;
  if (!hover) return { x: cx + radius * x / length, y: cy + radius * y / length, z: z / length };
  const centerLength = Math.hypot(patch.normal.x, patch.normal.y, patch.normal.z);
  const mx = patch.normal.x / centerLength, my = patch.normal.y / centerLength;
  const turn = cameraTurn * hover;
  const size = radius * (1 + enlargement * hover);
  const raisedRadius = radius * (1 + radialLift * hover);
  return {
    x: cx + mx * raisedRadius + size * ((x / length - mx) * (1 - turn) + a / centerLength * turn),
    y: cy + my * raisedRadius + size * ((y / length - my) * (1 - turn) + b / centerLength * turn)
      - Math.min(maxLiftPixels, radius * upwardLift) * hover,
    z: z / length,
  };
}

const vertexSource = `
  attribute vec2 uv;
  uniform vec3 center, across, down;
  uniform vec2 sphereCenter, viewport;
  uniform float radius, hover;
  uniform vec2 faceHalfSize;
  varying mediump vec2 photoUV;
  varying mediump float facing;
  void main() {
    vec3 n = normalize(center + across * (2.0 * uv.x - 1.0) + down * (2.0 * uv.y - 1.0));
    vec2 pixel = sphereCenter + n.xy * radius;
    if (hover > 0.0) {
      vec2 anchor = normalize(center).xy;
      vec2 frontal = (2.0 * uv - 1.0) * faceHalfSize;
      vec2 offset = mix(n.xy - anchor, frontal, ${cameraTurn} * hover);
      pixel = sphereCenter + radius * (anchor * (1.0 + ${radialLift} * hover)
        + offset * (1.0 + ${enlargement} * hover));
      pixel.y -= min(${maxLiftPixels.toFixed(1)}, radius * ${upwardLift}) * hover;
    }
    gl_Position = vec4(pixel / viewport * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
    photoUV = uv;
    facing = n.z;
  }`;

const fragmentSource = `
  precision mediump float;
  varying mediump vec2 photoUV;
  varying mediump float facing;
  uniform sampler2D photo;
  uniform vec2 crop;
  uniform float opacity, brightness;
  void main() {
    if (facing <= 0.0) discard;
    vec4 texel = texture2D(photo, (photoUV - 0.5) * crop + 0.5);
    float light = brightness * mix(0.86, 1.0, smoothstep(0.0, 0.9, facing));
    float alpha = texel.a * opacity;
    gl_FragColor = vec4(texel.rgb * light * alpha, alpha);
  }`;

// Each patch reuses the same UV grid. A curved outline stays smooth at gallery zoom.
const divisions = 16;
function buildMesh() {
  const uv = new Float32Array((divisions + 1) ** 2 * 2);
  const indices = new Uint16Array(divisions * divisions * 6);
  let vertex = 0, index = 0;
  for (let y = 0; y <= divisions; y++) {
    for (let x = 0; x <= divisions; x++) {
      uv[vertex++] = x / divisions;
      uv[vertex++] = y / divisions;
      if (x === divisions || y === divisions) continue;
      const top = y * (divisions + 1) + x;
      const bottom = top + divisions + 1;
      indices.set([top, top + 1, bottom, top + 1, bottom + 1, bottom], index);
      index += 6;
    }
  }
  return { uv, indices };
}
const mesh = buildMesh();

function createPipeline(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]] as const) {
    const shader = gl.createShader(type);
    if (!shader) { gl.deleteProgram(program); return null; }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }

  const vertices = gl.createBuffer(), triangles = gl.createBuffer();
  if (!vertices || !triangles) {
    gl.deleteBuffer(vertices); gl.deleteBuffer(triangles); gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW);
  const uv = gl.getAttribLocation(program, 'uv');
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  return {
    center: uniform('center'), across: uniform('across'), down: uniform('down'),
    sphereCenter: uniform('sphereCenter'), viewport: uniform('viewport'), radius: uniform('radius'),
    hover: uniform('hover'), faceHalfSize: uniform('faceHalfSize'),
    crop: uniform('crop'), opacity: uniform('opacity'), brightness: uniform('brightness'),
    dispose() {
      gl.useProgram(null);
      gl.deleteBuffer(vertices); gl.deleteBuffer(triangles); gl.deleteProgram(program);
    },
  };
}

export function createPhotoSurface(canvas: HTMLCanvasElement, invalidate: () => void) {
  const gl = canvas.getContext('webgl', {
    alpha: true, antialias: true, premultipliedAlpha: true, depth: false, stencil: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  let pipeline = createPipeline(gl);
  if (!pipeline) return null;
  let maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const textures = new Map<HTMLImageElement, { source: string; size: number; texture: WebGLTexture | null }>();
  const pending = new Set<HTMLImageElement>();

  function imageSettled(event: Event) {
    const image = event.currentTarget as HTMLImageElement;
    image.removeEventListener('load', imageSettled);
    image.removeEventListener('error', imageSettled);
    pending.delete(image);
    invalidate();
  }

  function getTexture(device: WebGLRenderingContext, image: HTMLImageElement, pixelSize?: number) {
    if (!image.complete || !image.naturalWidth) {
      if (!pending.has(image) && !image.complete) {
        pending.add(image);
        image.addEventListener('load', imageSettled);
        image.addEventListener('error', imageSettled);
      }
      return null;
    }
    const source = image.currentSrc || image.src;
    const longEdge = Math.max(image.naturalWidth, image.naturalHeight);
    // Grow detailed textures in steps so smooth zooming doesn't upload on every frame.
    const size = Math.min(maxTextureSize, longEdge, pixelSize ? 2 ** Math.ceil(Math.log2(pixelSize)) : longEdge);
    const cached = textures.get(image);
    if (cached?.source === source && cached.size >= size) return cached.texture;
    if (cached?.texture) device.deleteTexture(cached.texture);
    let texture = device.createTexture();
    if (texture) {
      device.bindTexture(device.TEXTURE_2D, texture);
      try {
        let pixels: HTMLCanvasElement | HTMLImageElement = image;
        if (size < longEdge) {
          const resized = document.createElement('canvas');
          resized.width = Math.max(1, Math.round(image.naturalWidth * size / longEdge));
          resized.height = Math.max(1, Math.round(image.naturalHeight * size / longEdge));
          const ctx = resized.getContext('2d');
          if (!ctx) throw new Error('Photo resize unavailable');
          ctx.drawImage(image, 0, 0, resized.width, resized.height);
          pixels = resized;
        }
        device.texImage2D(device.TEXTURE_2D, 0, device.RGBA, device.RGBA, device.UNSIGNED_BYTE, pixels);
        device.texParameteri(device.TEXTURE_2D, device.TEXTURE_WRAP_S, device.CLAMP_TO_EDGE);
        device.texParameteri(device.TEXTURE_2D, device.TEXTURE_WRAP_T, device.CLAMP_TO_EDGE);
        device.texParameteri(device.TEXTURE_2D, device.TEXTURE_MIN_FILTER, device.LINEAR);
        device.texParameteri(device.TEXTURE_2D, device.TEXTURE_MAG_FILTER, device.LINEAR);
        if (device.getError() !== device.NO_ERROR) { device.deleteTexture(texture); texture = null; }
      } catch {
        // A cross-origin image can still be displayed by the accessible HTML fallback.
        device.deleteTexture(texture);
        texture = null;
      }
    }
    textures.set(image, { source, size, texture });
    return texture;
  }

  function lose(event: Event) {
    event.preventDefault();
    pipeline = null;
    textures.clear();
    invalidate();
  }
  function restore() {
    if (!gl) return;
    pipeline = createPipeline(gl);
    maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    invalidate();
  }
  canvas.addEventListener('webglcontextlost', lose);
  canvas.addEventListener('webglcontextrestored', restore);

  return {
    draw(width: number, height: number, cx: number, cy: number, patches: readonly PhotoPatch[]) {
      if (!pipeline || gl.isContextLost() || width <= 0 || height <= 0) return false;
      const density = photoSurfaceDensity(width, height);
      const w = Math.max(1, Math.round(width * density)), h = Math.max(1, Math.round(height * density));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(pipeline.viewport, width, height);
      gl.uniform2f(pipeline.sphereCenter, cx, cy);
      // Stacks supply explicit back-to-front ordering so their translucent edges blend once.
      for (const patch of patches) {
        if (patch.opacity <= 0) continue;
        const texture = getTexture(gl, patch.image, patch.textureSize);
        if (!texture) continue;
        const { normal, across, down, halfWidth, halfHeight } = patch;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform3f(pipeline.center, normal.x, normal.y, normal.z);
        gl.uniform3f(pipeline.across, across.x * halfWidth, across.y * halfWidth, across.z * halfWidth);
        gl.uniform3f(pipeline.down, down.x * halfHeight, down.y * halfHeight, down.z * halfHeight);
        const sourceAspect = patch.image.naturalWidth / patch.image.naturalHeight;
        gl.uniform2f(pipeline.crop, Math.min(1, patch.aspect / sourceAspect), Math.min(1, sourceAspect / patch.aspect));
        gl.uniform1f(pipeline.radius, patch.radius);
        gl.uniform1f(pipeline.hover, patch.hover ?? 0);
        if (patch.hover) {
          const centerLength = Math.hypot(normal.x, normal.y, normal.z);
          gl.uniform2f(pipeline.faceHalfSize, halfWidth / centerLength, halfHeight / centerLength);
        }
        gl.uniform1f(pipeline.brightness, patch.brightness);
        gl.uniform1f(pipeline.opacity, patch.opacity);
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
      }
      return true;
    },
    hasTexture(image: HTMLImageElement) { return !!textures.get(image)?.texture; },
    releaseTexture(image: HTMLImageElement) {
      const cached = textures.get(image);
      if (cached) gl.deleteTexture(cached.texture);
      textures.delete(image);
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lose);
      canvas.removeEventListener('webglcontextrestored', restore);
      for (const image of pending) {
        image.removeEventListener('load', imageSettled);
        image.removeEventListener('error', imageSettled);
      }
      pending.clear();
      for (const { texture } of textures.values()) gl.deleteTexture(texture);
      textures.clear();
      pipeline?.dispose();
      pipeline = null;
    },
  };
}
