/**
 * Renderizador de heatmap por densidade (KDE em grade).
 *
 * Substitui o heatmap.js na composição e no heatmap estático por dois motivos:
 *
 * 1. Precisão: o heatmap.js acumula cada ponto por composição alfa
 *    ("source-over"), que satura depois de poucas sobreposições. Com milhares
 *    de amostras a tela inteira fica vermelha e a cor deixa de representar o
 *    tempo de permanência. Aqui somamos o tempo de permanência de cada amostra
 *    numa grade, suavizamos com um kernel gaussiano e normalizamos pelo pico
 *    real: a cor passa a ser proporcional à densidade de atenção.
 * 2. Desempenho: o custo por frame depende do tamanho da grade (poucas dezenas
 *    de milhares de células), e não de redesenhar cada ponto em resolução
 *    cheia. Isso torna a exportação de vídeos longos viável.
 */

// Gradiente térmico clássico (azul → verde → amarelo → vermelho), com a faixa
// quente mais ampla para destacar claramente as áreas de maior atenção.
const DEFAULT_GRADIENT = [
  [0.18, [0, 0, 255]],
  [0.42, [0, 255, 0]],
  [0.68, [255, 255, 0]],
  [1.0, [255, 0, 0]],
];

// Intensidade (após a curva) abaixo da qual a célula fica transparente.
const VISIBILITY_THRESHOLD = 0.02;
// Faixa estreita em que a opacidade sobe de 0 até minOpacity, para suavizar
// as bordas das manchas.
const EDGE_FADE = 0.1;

/**
 * Fração do pico de densidade que já aparece em vermelho. Com 0,3, áreas que
 * receberam pelo menos 30% da atenção máxima já alcançam o vermelho, evitando
 * que um único pico concentrado deixe o restante do mapa frio.
 */
export const HEAT_SATURATION = 0.3;

/**
 * Expoente da curva de intensidade (< 1). Realça a atenção baixa e média, que
 * numa escala linear ficaria apagada perto do pico.
 */
const INTENSITY_GAMMA = 0.45;

/**
 * Tempo de permanência (ms, por participante) que já basta para o vermelho.
 * Limita a escala em vídeos e sessões longas: sem isso, o pico final é tão alto
 * que tudo fica azul, sobretudo no começo do vídeo.
 */
export const DWELL_FOR_RED_MS = 350;

/**
 * Escala de cor (densidade que vira vermelho): 30% do pico, limitada a
 * DWELL_FOR_RED_MS por participante.
 */
export const resolveHeatScale = (peak, sessionCount = 1) => {
  const relative = Number(peak) * HEAT_SATURATION;
  if (!(relative > 0)) return 0;
  return Math.min(relative, DWELL_FOR_RED_MS * Math.max(1, sessionCount));
};

const buildPalette = (stops) => {
  const palette = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i += 1) {
    const t = i / 255;
    let lower = stops[0];
    let upper = stops[stops.length - 1];
    for (let s = 0; s < stops.length; s += 1) {
      if (stops[s][0] >= t) {
        upper = stops[s];
        lower = stops[Math.max(0, s - 1)];
        break;
      }
    }
    const span = upper[0] - lower[0];
    const f = span > 0 ? Math.min(1, Math.max(0, (t - lower[0]) / span)) : 0;
    for (let c = 0; c < 3; c += 1) {
      palette[i * 3 + c] = lower[1][c] + (upper[1][c] - lower[1][c]) * f;
    }
  }
  return palette;
};

const PALETTE = buildPalette(DEFAULT_GRADIENT);

const kernelCache = new Map();
const getGaussianKernel = (sigma) => {
  const key = sigma.toFixed(3);
  if (kernelCache.has(key)) return kernelCache.get(key);
  const half = Math.max(1, Math.ceil(sigma * 3));
  const kernel = new Float32Array(half * 2 + 1);
  for (let i = -half; i <= half; i += 1) {
    kernel[i + half] = Math.exp(-(i * i) / (2 * sigma * sigma));
  }
  kernelCache.set(key, kernel);
  return kernel;
};

const blurHorizontal = (src, dst, gw, gh, kernel) => {
  const half = (kernel.length - 1) / 2;
  for (let y = 0; y < gh; y += 1) {
    const row = y * gw;
    for (let x = 0; x < gw; x += 1) {
      let acc = 0;
      const from = Math.max(0, x - half);
      const to = Math.min(gw - 1, x + half);
      for (let k = from; k <= to; k += 1) {
        acc += src[row + k] * kernel[k - x + half];
      }
      dst[row + x] = acc;
    }
  }
};

const blurVertical = (src, dst, gw, gh, kernel) => {
  const half = (kernel.length - 1) / 2;
  for (let y = 0; y < gh; y += 1) {
    const from = Math.max(0, y - half);
    const to = Math.min(gh - 1, y + half);
    for (let x = 0; x < gw; x += 1) {
      let acc = 0;
      for (let k = from; k <= to; k += 1) {
        acc += src[k * gw + x] * kernel[k - y + half];
      }
      dst[y * gw + x] = acc;
    }
  }
};

/**
 * Raio do kernel em pixels do canvas. Com σ = R/3 (~21,7 px em escala 1),
 * amostras próximas na mesma região se fundem em áreas de calor coesas.
 */
export const getHeatmapRadius = (radiusScale = 1) =>
  Math.max(10, 65 * (Number(radiusScale) || 1));

/**
 * Acumula os pontos numa grade e aplica o kernel gaussiano.
 *
 * Cada ponto contribui com `weight` (tempo de permanência em ms, quando
 * disponível) ou 1. Pontos fora do canvas são ignorados, e não grudados na
 * borda.
 *
 * @returns {{grid: Float32Array, gw: number, gh: number, cell: number, max: number}}
 */
export const computeDensityGrid = (points, { width, height, radius }) => {
  const safeWidth = Math.max(1, Math.round(Number(width) || 0));
  const safeHeight = Math.max(1, Math.round(Number(height) || 0));
  const safeRadius = Math.max(2, Number(radius) || 50);
  const cell = Math.max(2, Math.round(safeRadius / 8));
  const gw = Math.max(1, Math.ceil(safeWidth / cell));
  const gh = Math.max(1, Math.ceil(safeHeight / cell));
  const raw = new Float32Array(gw * gh);

  if (Array.isArray(points)) {
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      const x = Number(p?.x);
      const y = Number(p?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (x < 0 || y < 0 || x > safeWidth || y > safeHeight) continue;
      const weight = Number(p.weight);
      const w = Number.isFinite(weight) ? weight : 1;
      if (w <= 0) continue;
      const gx = Math.min(gw - 1, Math.floor(x / cell));
      const gy = Math.min(gh - 1, Math.floor(y / cell));
      raw[gy * gw + gx] += w;
    }
  }

  // O kernel chega a ~1% no raio, como o gradiente radial do heatmap.js.
  const kernel = getGaussianKernel(safeRadius / 3 / cell);
  const tmp = new Float32Array(gw * gh);
  const grid = new Float32Array(gw * gh);
  blurHorizontal(raw, tmp, gw, gh, kernel);
  blurVertical(tmp, grid, gw, gh, kernel);

  let max = 0;
  for (let i = 0; i < grid.length; i += 1) {
    if (grid[i] > max) max = grid[i];
  }

  return { grid, gw, gh, cell, max };
};

/**
 * Desenha o heatmap de densidade no canvas informado (tamanho width × height).
 * Retorna a densidade calculada (útil para testes) ou null sem contexto 2D.
 */
export const renderDensityHeatmap = (
  canvas,
  points,
  {
    width,
    height,
    radius,
    minOpacity = 0.35,
    maxOpacity = 0.85,
    normalizeMax,
    sessionCount = 1,
  } = {},
) => {
  if (!canvas) return null;
  const ctx = canvas.getContext?.("2d");
  if (!ctx) return null;

  const density = computeDensityGrid(points, { width, height, radius });
  const { grid, gw, gh, max } = density;
  // normalizeMax fixo (ex.: escala do vídeo inteiro) mantém a cor estável no
  // tempo: o calor de uma área só cresce. Sem ele, usa o pico atual.
  const peak =
    Number(normalizeMax) > 0
      ? Number(normalizeMax)
      : resolveHeatScale(max, sessionCount);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (peak <= 0) return density;

  const image = ctx.createImageData(gw, gh);
  const pixels = image.data;
  for (let i = 0; i < grid.length; i += 1) {
    const n = Math.pow(Math.min(1, grid[i] / peak), INTENSITY_GAMMA);
    if (n < VISIBILITY_THRESHOLD) continue;
    const idx = Math.round(n * 255) * 3;
    const o = i * 4;
    pixels[o] = PALETTE[idx];
    pixels[o + 1] = PALETTE[idx + 1];
    pixels[o + 2] = PALETTE[idx + 2];
    const fade = Math.min(1, n / EDGE_FADE);
    pixels[o + 3] = Math.round(
      255 * fade * (minOpacity + (maxOpacity - minOpacity) * n),
    );
  }

  // Desenha a grade em baixa resolução e amplia com suavização bilinear.
  const doc = canvas.ownerDocument || globalThis.document;
  const small = doc?.createElement?.("canvas");
  const smallCtx = small?.getContext?.("2d");
  if (!smallCtx) return density;
  small.width = gw;
  small.height = gh;
  smallCtx.putImageData(image, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, gw * density.cell, gh * density.cell);
  ctx.restore();

  return density;
};

/**
 * Atribui a cada amostra o tempo (ms) até a próxima, limitado a `maxGapMs`.
 *
 * Isso faz o heatmap representar tempo de permanência, e não número de
 * amostras: participantes gravados a 60 Hz e a 30 Hz passam a pesar o mesmo,
 * e lacunas (piscadas, rosto perdido) não inflam o último ponto antes delas.
 * Espera coordenadas já ordenadas por timestamp.
 */
export const assignDwellWeights = (orderedCoords, { maxGapMs = 100 } = {}) => {
  if (!Array.isArray(orderedCoords) || orderedCoords.length === 0) return [];

  const deltas = [];
  for (let i = 1; i < orderedCoords.length; i += 1) {
    const d =
      Number(orderedCoords[i].timestamp) -
      Number(orderedCoords[i - 1].timestamp);
    if (Number.isFinite(d) && d > 0) deltas.push(d);
  }
  if (deltas.length === 0) {
    return orderedCoords.map((c) => ({ ...c, weight: 1 }));
  }
  deltas.sort((a, b) => a - b);
  const medianDelta = Math.min(maxGapMs, deltas[Math.floor(deltas.length / 2)]);

  return orderedCoords.map((c, i) => {
    const next = orderedCoords[i + 1];
    let dt = next ? Number(next.timestamp) - Number(c.timestamp) : medianDelta;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    return { ...c, weight: Math.min(maxGapMs, dt) };
  });
};
