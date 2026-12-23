const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { bundle } = require("@remotion/bundler");
const {
  renderMedia,
  selectComposition,
  makeCancelSignal,
} = require("@remotion/renderer");
const webpackOverride = require("../../remotion/webpackOverride");
const { uploadsVideosDir } = require("../configs/uploadsPaths");

// Singleton do bundler invalidado automaticamente quando os arquivos da
// composição ou do heatmap em fe/src mudam (resetado em caso de falha).
let bundledPromise = null;
let bundledFingerprint = null;

// Registro em memória de jobs assíncronos de exportação (evita timeouts de Nginx/Cloudflare)
const exportJobs = new Map();
const JOB_TTL_MS = 15 * 60 * 1000;

// FPS do vídeo exportado. 30 fps basta: o olhar é amostrado pela webcam a ~30 Hz.
const EXPORT_FPS = (() => {
  const value = Number.parseInt(process.env.VIDEO_EXPORT_FPS, 10);
  return Number.isFinite(value) && value >= 10 && value <= 60 ? value : 30;
})();

// Renderizações usam todos os núcleos disponíveis; rodar duas ao mesmo tempo só
// deixa ambas mais lentas. A fila garante uma renderização por vez.
let renderQueue = Promise.resolve();
const enqueueRender = (task) => {
  const run = renderQueue.then(task, task);
  renderQueue = run.catch(() => {});
  return run;
};

/**
 * Mantém apenas os campos usados pela composição. Reduz o payload (e as
 * inputProps serializadas para cada aba do Chromium) a uma fração do original.
 */
const slimCoords = (coords) =>
  (Array.isArray(coords) ? coords : []).reduce((acc, c) => {
    const x = Number(c?.x);
    const y = Number(c?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return acc;
    const point = { x, y };
    const timestamp = Number(c.timestamp);
    if (Number.isFinite(timestamp)) point.timestamp = timestamp;
    if (c.weight !== null && c.weight !== undefined && c.weight !== "") {
      const weight = Number(c.weight);
      if (Number.isFinite(weight)) point.weight = weight;
    }
    acc.push(point);
    return acc;
  }, []);

const slimSessions = (coordsBySession) =>
  (Array.isArray(coordsBySession) ? coordsBySession : []).map((group) => ({
    sessionId: group?.sessionId,
    participantName: group?.participantName,
    color: group?.color,
    coords: slimCoords(group?.coords),
  }));

const toEvenDimension = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  const safe = Number.isFinite(parsed) && parsed >= 2 ? parsed : fallback;
  return Math.max(2, Math.floor(safe / 2) * 2);
};

/**
 * Usa um Chromium do sistema apenas se configurado explicitamente. Por padrão o
 * Remotion usa o próprio chrome-headless-shell, ~5x mais rápido por frame que o
 * Chromium completo (pacote "chromium" do Debian / Google Chrome).
 */
const resolveBrowserExecutable = () => {
  const candidate = process.env.REMOTION_CHROMIUM_EXECUTABLE_PATH;
  return candidate && fs.existsSync(candidate) ? candidate : undefined;
};

/**
 * Converte URLs de mídia locais (/uploads/media/...) — sejam relativas ou apontando
 * para o domínio público atrás do Nginx — para loopback interno do próprio backend,
 * evitando erros de 404, TLS ou NAT hairpinning dentro do container Docker.
 */
const resolveMediaUrlForRenderer = (mediaUrl) => {
  if (!mediaUrl || typeof mediaUrl !== "string") {
    return "";
  }

  const trimmed = mediaUrl.trim();
  const port = process.env.PORT || 3333;
  const mediaMatch = trimmed.match(/\/uploads\/media\/([^?#]+)/i);

  if (mediaMatch && mediaMatch[1]) {
    return `http://127.0.0.1:${port}/uploads/media/${mediaMatch[1]}`;
  }

  return trimmed;
};

const collectFilesFingerprint = (targets) => {
  const entries = [];
  const walk = (targetPath) => {
    if (!targetPath || !fs.existsSync(targetPath)) return;
    let stat;
    try {
      stat = fs.statSync(targetPath);
    } catch {
      return;
    }
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(targetPath).sort()) {
        walk(path.join(targetPath, name));
      }
    } else if (stat.isFile()) {
      entries.push(`${targetPath}:${stat.size}:${Math.trunc(stat.mtimeMs)}`);
    }
  };
  for (const target of targets) walk(target);
  return entries.join("|");
};

const getRemotionSourceFingerprint = () => {
  const remotionDir = path.resolve(__dirname, "../../remotion");
  const feSrc = webpackOverride.resolveFrontendSrc?.();
  const targets = [remotionDir];
  if (feSrc) {
    targets.push(
      path.join(feSrc, "components/heatmap"),
      path.join(feSrc, "utils/heatmapUtils.js"),
    );
  }
  return collectFilesFingerprint(targets);
};

const getRemotionBundle = async () => {
  const fingerprint = getRemotionSourceFingerprint();
  if (!bundledPromise || (fingerprint && fingerprint !== bundledFingerprint)) {
    const isRebuild = Boolean(bundledPromise);
    console.log(
      isRebuild
        ? "[Remotion] Fontes do heatmap alteradas — recompilando Webpack bundle..."
        : "[Remotion] Iniciando Webpack bundle...",
    );
    bundledFingerprint = fingerprint;
    bundledPromise = bundle({
      entryPoint: path.resolve(__dirname, "../../remotion/index.jsx"),
      webpackOverride,
      // Evita cache obsoleto em node_modules/.cache/webpack (volume persistente
      // no Docker) quando densityHeatmap.js ou a composição são atualizados.
      enableCaching: false,
    }).catch((err) => {
      // Limpa o cache se falhar para permitir novas tentativas sem reiniciar o servidor
      bundledPromise = null;
      bundledFingerprint = null;
      throw err;
    });
  }

  return bundledPromise;
};

// Posição da mídia na tela do participante, em frações do quadro.
const sanitizeMediaLayout = (layout) => {
  if (!layout || typeof layout !== "object") return null;
  const values = ["left", "top", "width", "height"].map((key) =>
    Number(layout[key]),
  );
  if (!values.every(Number.isFinite)) return null;
  const [left, top, width, height] = values;
  if (width <= 0 || height <= 0) return null;
  return { left, top, width, height };
};

const buildExportSpec = (body) => {
  const {
    coords,
    coordsBySession,
    canvasSize,
    mediaLayout,
    radiusScale,
    mediaUrl,
    exposureSeconds,
    captureFps,
    durationMs,
    selectedSessionId,
    heatmapVisible,
    bubblesVisible,
    gazePlotVisible,
    heatmapOnlyBubbles,
    fadeModeVisible,
    imageDisplayMode,
  } = body;

  const FPS = EXPORT_FPS;
  const parsedExposureSeconds =
    Number.parseFloat(exposureSeconds) > 0
      ? Number.parseFloat(exposureSeconds)
      : 10;
  const parsedDurationMs = Number(durationMs);
  const effectiveDurationMs =
    Number.isFinite(parsedDurationMs) && parsedDurationMs > 0
      ? parsedDurationMs
      : parsedExposureSeconds * 1000;

  const totalFrames = Math.max(
    Math.ceil((effectiveDurationMs / 1000) * FPS) + FPS,
    150,
  );

  // H.264 (yuv420p) exige dimensões pares
  const width = toEvenDimension(canvasSize?.width, 1280);
  const height = toEvenDimension(canvasSize?.height, 720);

  const resolvedMediaUrl = resolveMediaUrlForRenderer(mediaUrl || "");
  const isVideoFile = /\.(mp4|webm|ogg|mov|m4v)(\?|$|#)/i.test(
    resolvedMediaUrl || mediaUrl || "",
  );
  const mediaType = isVideoFile ? 1 : 0;

  const heatmapData = {
    coords: slimCoords(coords),
    radiusScale: radiusScale || 1,
    canvasSize: { width, height },
    mediaLayout: sanitizeMediaLayout(mediaLayout),
    exposureSeconds: parsedExposureSeconds,
    durationMs: effectiveDurationMs,
    captureFps: captureFps || 30,
  };

  const inputProps = {
    heatmapData,
    img: resolvedMediaUrl,
    type: mediaType,
    modes: {
      heatmap: heatmapVisible ?? true,
      bubbles: bubblesVisible ?? false,
      gazePlot: gazePlotVisible ?? false,
      heatmapOnlyBubbles: heatmapOnlyBubbles ?? false,
      fadeModeVisible: fadeModeVisible ?? false,
    },
    coordsBySession: slimSessions(coordsBySession),
    selectedSessionId: selectedSessionId || "all",
    imageDisplayMode: imageDisplayMode || "original",
    isExport: true,
    exportFps: FPS,
  };

  return { inputProps, totalFrames };
};

const renderVideoToFile = async (body, onStageProgress, cancelSignal) => {
  const { inputProps, totalFrames } = buildExportSpec(body);

  onStageProgress?.("bundling", 0.05);
  const bundleLocation = await getRemotionBundle();

  const browserExecutable = resolveBrowserExecutable();
  const browserConfig = {
    ...(browserExecutable ? { browserExecutable } : {}),
    chromiumOptions: {
      disableWebSecurity: true,
      ignoreCertificateErrors: true,
    },
  };

  console.log("[Remotion] Bundle concluído. Selecionando composição...");
  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: "HeatmapExport",
    inputProps,
    ...browserConfig,
  });

  if (!fs.existsSync(uploadsVideosDir)) {
    fs.mkdirSync(uploadsVideosDir, { recursive: true });
  }

  const fileName = `export-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.mp4`;
  const outputLocation = path.join(uploadsVideosDir, fileName);

  console.log(
    `[Remotion] Renderizando mídia: ${outputLocation} (Frames: ${totalFrames})`,
  );
  onStageProgress?.("rendering", 0.1);

  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: "h264",
    // Codificação mais rápida; a diferença de qualidade é imperceptível aqui.
    x264Preset: "veryfast",
    concurrency: process.env.VIDEO_EXPORT_CONCURRENCY || null,
    outputLocation,
    inputProps,
    cancelSignal,
    onProgress: ({ progress }) => {
      onStageProgress?.("rendering", 0.1 + progress * 0.9);
    },
    ...browserConfig,
  });

  console.log("[Remotion] Renderização concluída com sucesso.");
  return { outputLocation, fileName };
};

const scheduleJobCleanup = (jobId) => {
  const timer = setTimeout(() => {
    const job = exportJobs.get(jobId);
    if (job?.outputLocation) {
      fs.unlink(job.outputLocation, () => {});
    }
    exportJobs.delete(jobId);
  }, JOB_TTL_MS);

  if (typeof timer.unref === "function") {
    timer.unref();
  }
};

class VideoExportController {
  /**
   * Endpoint síncrono (compatibilidade retroativa).
   */
  async export(req, res) {
    try {
      const { coords, canvasSize } = req.body || {};

      if (!coords || !canvasSize) {
        return res
          .status(400)
          .json({ error: "Parâmetros de rastreamento inválidos." });
      }

      const { outputLocation, fileName } = await renderVideoToFile(req.body);

      res.download(outputLocation, fileName, (err) => {
        if (err) {
          console.error("Erro ao fazer o download do arquivo:", err);
        }
        fs.unlink(outputLocation, () => {});
      });
    } catch (error) {
      console.error("[Remotion] Erro durante a exportação:", error);
      res.status(500).json({
        error: "Falha na renderização do vídeo.",
        details: error.message,
      });
    }
  }

  /**
   * Inicia um job assíncrono de renderização para evitar timeouts de proxy (Nginx/Cloudflare).
   */
  async startJob(req, res) {
    const { coords, canvasSize } = req.body || {};

    if (!coords || !canvasSize) {
      return res
        .status(400)
        .json({ error: "Parâmetros de rastreamento inválidos." });
    }

    const jobId = crypto.randomUUID
      ? crypto.randomUUID()
      : `job-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;

    const job = {
      jobId,
      status: "queued",
      progress: 0,
      error: null,
      outputLocation: null,
      fileName: null,
      createdAt: Date.now(),
      cancelled: false,
      cancel: null,
    };
    exportJobs.set(jobId, job);

    const { cancelSignal, cancel } = makeCancelSignal();
    job.cancel = cancel;

    // Executa em background (um render por vez) e responde imediatamente com 202
    enqueueRender(() => {
      if (job.cancelled) {
        throw new Error("Exportação cancelada.");
      }
      return renderVideoToFile(
        req.body,
        (status, progress) => {
          const current = exportJobs.get(jobId);
          if (current && !current.cancelled) {
            current.status = status;
            current.progress = Math.max(0, Math.min(1, Number(progress) || 0));
          }
        },
        cancelSignal,
      );
    })
      .then(({ outputLocation, fileName }) => {
        const current = exportJobs.get(jobId);
        if (!current || current.cancelled) {
          fs.unlink(outputLocation, () => {});
          return;
        }
        current.status = "done";
        current.progress = 1;
        current.outputLocation = outputLocation;
        current.fileName = fileName;
        scheduleJobCleanup(jobId);
      })
      .catch((error) => {
        const current = exportJobs.get(jobId);
        if (current?.cancelled) {
          console.log(`[Remotion] Job ${jobId} cancelado.`);
          exportJobs.delete(jobId);
          return;
        }
        console.error(`[Remotion] Job ${jobId} falhou:`, error);
        if (current) {
          current.status = "error";
          current.error =
            error?.message || "Falha inesperada na renderização do vídeo.";
        }
        scheduleJobCleanup(jobId);
      });

    return res.status(202).json({
      jobId,
      status: job.status,
      progress: job.progress,
    });
  }

  /**
   * Consulta o progresso de um job de renderização.
   */
  async getJobStatus(req, res) {
    const { jobId } = req.params;
    const job = exportJobs.get(jobId);

    if (!job) {
      return res
        .status(404)
        .json({ error: "Job de exportação não encontrado ou expirado." });
    }

    return res.status(200).json({
      jobId: job.jobId,
      status: job.status,
      progress: job.progress,
      error: job.error,
    });
  }

  /**
   * Cancela um job em andamento (ex.: o usuário saiu da página ou desistiu).
   */
  async cancelJob(req, res) {
    const { jobId } = req.params;
    const job = exportJobs.get(jobId);

    if (!job) {
      return res
        .status(404)
        .json({ error: "Job de exportação não encontrado ou expirado." });
    }

    if (job.status === "done" || job.status === "error") {
      if (job.outputLocation) fs.unlink(job.outputLocation, () => {});
      exportJobs.delete(jobId);
      return res.status(200).json({ jobId, status: "cancelled" });
    }

    job.cancelled = true;
    job.status = "cancelled";
    try {
      job.cancel?.();
    } catch (err) {
      console.error(`[Remotion] Falha ao cancelar job ${jobId}:`, err);
    }

    return res.status(200).json({ jobId, status: "cancelled" });
  }

  /**
   * Faz download do MP4 finalizado e limpa o arquivo temporário.
   */
  async downloadJob(req, res) {
    const { jobId } = req.params;
    const job = exportJobs.get(jobId);

    if (!job) {
      return res
        .status(404)
        .json({ error: "Job de exportação não encontrado ou expirado." });
    }

    if (job.status !== "done" || !job.outputLocation) {
      return res.status(409).json({
        error: "O vídeo ainda não terminou de ser renderizado.",
        status: job.status,
      });
    }

    if (!fs.existsSync(job.outputLocation)) {
      exportJobs.delete(jobId);
      return res
        .status(404)
        .json({ error: "Arquivo renderizado não encontrado." });
    }

    const { outputLocation, fileName } = job;
    exportJobs.delete(jobId);

    return res.download(outputLocation, fileName, (err) => {
      if (err) {
        console.error("Erro ao enviar vídeo renderizado:", err);
      }
      fs.unlink(outputLocation, () => {});
    });
  }
}

module.exports = new VideoExportController();
