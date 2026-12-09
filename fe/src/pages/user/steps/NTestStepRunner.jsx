import { useState, useEffect, useRef, useReducer } from "react";
import { shuffleArray } from "@/utils/eyeTrackingMath";
import { getFileMedia } from "@/services/fileService";
import { getPublicMediaUrl } from "@/services/api";

const estimateCaptureFps = (points) => {
  if (!Array.isArray(points) || points.length < 2) return 0;

  const deltas = [];
  for (let index = 1; index < points.length; index += 1) {
    const previousTimestamp = Number(points[index - 1]?.timestamp);
    const currentTimestamp = Number(points[index]?.timestamp);
    const delta = currentTimestamp - previousTimestamp;
    if (Number.isFinite(delta) && delta > 0) deltas.push(delta);
  }

  if (deltas.length === 0) return 0;

  deltas.sort((a, b) => a - b);
  const middle = Math.floor(deltas.length / 2);
  const medianDelta =
    deltas.length % 2 === 0
      ? (deltas[middle - 1] + deltas[middle]) / 2
      : deltas[middle];

  return medianDelta > 0 ? Math.round(1000 / medianDelta) : 0;
};

const playerReducer = (state, action) => {
  switch (action.type) {
    case "DECREMENT_COUNT":
      return { ...state, count: state.count - 1 };
    case "START_EXPOSURE":
      return { ...state, phase: "EXPOSURE" };
    case "NEXT_PIECE":
      return {
        ...state,
        phase: "COUNTDOWN",
        count: 3,
        currentPieceIdx: state.currentPieceIdx + 1,
        mediaUrl: "",
      };
    case "START_PAUSE":
      return { ...state, phase: "PAUSE", mediaUrl: "" };
    case "NEXT_SAMPLE":
      return {
        ...state,
        phase: "COUNTDOWN",
        count: 3,
        currentSampleIdx: state.currentSampleIdx + 1,
        currentPieceIdx: 0,
        mediaUrl: "",
      };
    case "SET_MEDIA_URL":
      return { ...state, mediaUrl: action.payload };
    default:
      return state;
  }
};

/**
 * Ordena itens segundo uma lista explícita de IDs, preservando itens extras no final.
 */
const sortByExplicitOrder = (items, orderIds) => {
  if (!Array.isArray(orderIds) || orderIds.length === 0) {
    return [...items];
  }
  const indexMap = new Map(orderIds.map((id, idx) => [String(id), idx]));
  return [...items].sort((a, b) => {
    const idxA = indexMap.has(String(a.id))
      ? indexMap.get(String(a.id))
      : Number.MAX_SAFE_INTEGER;
    const idxB = indexMap.has(String(b.id))
      ? indexMap.get(String(b.id))
      : Number.MAX_SAFE_INTEGER;
    return idxA - idxB;
  });
};

/**
 * Calcula o retângulo real (em coordenadas de viewport) onde o conteúdo da mídia
 * (imagem ou vídeo) está efetivamente renderizado na tela, descontando bordas
 * pretas (object-contain) ou considerando o corte (object-cover).
 */
const getRenderedMediaRect = (mediaElement, displayMode) => {
  if (!mediaElement || typeof mediaElement.getBoundingClientRect !== "function") {
    return null;
  }

  const elemRect = mediaElement.getBoundingClientRect();
  if (!elemRect || elemRect.width <= 0 || elemRect.height <= 0) {
    return null;
  }

  const naturalWidth = mediaElement.naturalWidth || mediaElement.videoWidth || 0;
  const naturalHeight =
    mediaElement.naturalHeight || mediaElement.videoHeight || 0;

  // Mídia ainda carregando: o elemento tem o tamanho da tela (modo preencher)
  // ou o 300×150 padrão do <video>, e não o da mídia. Sem media_x/media_y, o
  // heatmap reconstrói a posição a partir das coordenadas de tela.
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return null;
  }

  const scale =
    displayMode === "cover"
      ? Math.max(elemRect.width / naturalWidth, elemRect.height / naturalHeight)
      : Math.min(elemRect.width / naturalWidth, elemRect.height / naturalHeight);

  const renderedWidth = naturalWidth * scale;
  const renderedHeight = naturalHeight * scale;
  const renderedLeft = elemRect.left + (elemRect.width - renderedWidth) / 2;
  const renderedTop = elemRect.top + (elemRect.height - renderedHeight) / 2;

  return {
    left: renderedLeft,
    top: renderedTop,
    width: renderedWidth,
    height: renderedHeight,
    naturalWidth,
    naturalHeight,
  };
};

export default function NTestStepRunner({
  experiment,
  getCurrentGaze,
  faceValid,
  onFinish,
}) {
  const [samplesList] = useState(() => {
    const org = experiment.organization || {};
    let sList = sortByExplicitOrder(experiment.samples || [], org.sampleOrder);
    if (org.randomizeSamples) sList = shuffleArray(sList);

    const result = [];
    for (const sample of sList) {
      let pList = (experiment.pieces || []).filter(
        (piece) => piece.sampleId === sample.id,
      );
      if (pList.length > 0) {
        const pieceOrder = org.pieceOrderBySample?.[sample.id];
        pList = sortByExplicitOrder(pList, pieceOrder);

        const shouldRandomizePieces =
          org.randomizePiecesBySample &&
          Object.prototype.hasOwnProperty.call(
            org.randomizePiecesBySample,
            sample.id,
          )
            ? Boolean(org.randomizePiecesBySample[sample.id])
            : Boolean(org.randomizePieces);

        if (shouldRandomizePieces) {
          pList = shuffleArray(pList);
        }
        result.push({ ...sample, pieces: pList });
      }
    }
    return result;
  });

  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const [playerState, dispatchPlayer] = useReducer(playerReducer, {
    phase: "COUNTDOWN",
    count: 3,
    currentSampleIdx: 0,
    currentPieceIdx: 0,
    mediaUrl: "",
  });

  const { phase, count, currentSampleIdx, currentPieceIdx, mediaUrl } = playerState;
  const [debugGaze, setDebugGaze] = useState(null);
  const displayDebugGaze = phase === "EXPOSURE" ? debugGaze : null;

  const showDebugGaze =
    typeof import.meta !== "undefined" && import.meta.env
      ? import.meta.env.DEV
      : false;

  // Armazena todos os resultados finais do teste
  const sessionOutput = useRef([]);
  // Armazena os rastros da peça ATUAL
  const currentEyeData = useRef([]);
  const faceValidRef = useRef(faceValid);
  const mediaRef = useRef(null);

  useEffect(() => {
    faceValidRef.current = faceValid;
  }, [faceValid]);

  // 2. Loop de Coleta de Dados
  useEffect(() => {
    let frameId;

    if (phase === "EXPOSURE") {
      const startTime = performance.now();
      let frame = 0;
      let lastVideoTimestamp = 0;
      let lastFrameSeq = null;
      // Relógio do vídeo: currentTime só avança a cada frame do vídeo (ex.: 25 fps),
      // então interpolamos com performance.now() entre as mudanças.
      let videoClockMs = -1;
      let videoClockPerf = 0;
      const activePiece =
        samplesList[currentSampleIdx]?.pieces?.[currentPieceIdx] || null;
      const isVideoPiece = activePiece?.previewKind === "video";
      const displayMode = activePiece?.imageDisplayMode || "original";

      const loop = () => {
        if (faceValidRef.current) {
          const gaze = getCurrentGaze();
          // Uma amostra por frame da webcam, descartando piscadas (olhar congelado).
          const isNewSample =
            gaze &&
            !gaze.blinking &&
            (gaze.frameSeq === undefined || gaze.frameSeq !== lastFrameSeq);
          if (gaze && showDebugGaze) {
            setDebugGaze({
              x: gaze.x * window.innerWidth,
              y: gaze.y * window.innerHeight,
            });
          }
          if (isNewSample) {
            lastFrameSeq = gaze.frameSeq;
            const screenX = gaze.x * window.innerWidth;
            const screenY = gaze.y * window.innerHeight;

            const now = performance.now();
            let preciseTimestamp = now - startTime;

            // Se for vídeo, sincroniza monotonicamente com o tempo real do vídeo
            if (isVideoPiece) {
              const video = mediaRef.current;
              const videoCurrentMs =
                video &&
                typeof video.currentTime === "number" &&
                Number.isFinite(video.currentTime)
                  ? video.currentTime * 1000
                  : null;
              if (videoCurrentMs !== null && videoCurrentMs !== videoClockMs) {
                videoClockMs = videoCurrentMs;
                videoClockPerf = now;
              }
              const isPlaying = video && !video.paused && !video.ended;
              const estimatedMs =
                videoClockMs < 0
                  ? lastVideoTimestamp
                  : videoClockMs +
                    (isPlaying ? Math.min(100, now - videoClockPerf) : 0);
              preciseTimestamp = Math.max(lastVideoTimestamp, estimatedMs);
              lastVideoTimestamp = preciseTimestamp;
            }

            // Calcula a posição exata do olhar relativa ao retângulo visível da mídia
            const mediaRect = getRenderedMediaRect(
              mediaRef.current,
              displayMode,
            );
            const mediaPoint = mediaRect
              ? {
                  media_x: (screenX - mediaRect.left) / mediaRect.width,
                  media_y: (screenY - mediaRect.top) / mediaRect.height,
                  media_width: mediaRect.naturalWidth,
                  media_height: mediaRect.naturalHeight,
                }
              : {};

            currentEyeData.current.push({
              timestamp: preciseTimestamp,
              x: screenX,
              y: screenY,
              normalized_x: gaze.x,
              normalized_y: gaze.y,
              screen_width: window.innerWidth,
              screen_height: window.innerHeight,
              ...mediaPoint,
              frame: frame++,
            });
          }
        }

        frameId = requestAnimationFrame(loop);
      };

      frameId = requestAnimationFrame(loop);
    }

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [
    phase,
    getCurrentGaze,
    showDebugGaze,
    samplesList,
    currentSampleIdx,
    currentPieceIdx,
  ]);

  useEffect(() => {
    const activeSample = samplesList[currentSampleIdx];
    const activePiece = activeSample?.pieces?.[currentPieceIdx];

    if (!activePiece) {
      return undefined;
    }

    if (activePiece.sourceType === "url" && activePiece.sourceUrl) {
      dispatchPlayer({ type: "SET_MEDIA_URL", payload: getPublicMediaUrl(activePiece.sourceUrl) });
      return undefined;
    }

    if (activePiece.sourceUrl) {
      dispatchPlayer({ type: "SET_MEDIA_URL", payload: getPublicMediaUrl(activePiece.sourceUrl) });
      return undefined;
    }

    if (activePiece.mediaPath) {
      dispatchPlayer({ type: "SET_MEDIA_URL", payload: getPublicMediaUrl(activePiece.mediaPath) });
      return undefined;
    }

    if (activePiece.previewUrl) {
      dispatchPlayer({ type: "SET_MEDIA_URL", payload: activePiece.previewUrl });
      return undefined;
    }

    let cancelled = false;
    let resolvedUrl = "";

    const mediaSource =
      activePiece.mediaPath ||
      experiment.mediaPath ||
      activePiece.fileName ||
      activePiece.sourceLabel;

    getFileMedia(mediaSource)
      .then((url) => {
        if (!cancelled) {
          resolvedUrl = url;
          dispatchPlayer({ type: "SET_MEDIA_URL", payload: url });
        }
      })
      .catch(() => {
        if (!cancelled) {
          dispatchPlayer({ type: "SET_MEDIA_URL", payload: "" });
        }
      });

    return () => {
      cancelled = true;
      if (resolvedUrl.startsWith("blob:")) {
        URL.revokeObjectURL(resolvedUrl);
      }
    };
  }, [samplesList, currentSampleIdx, currentPieceIdx, experiment.mediaPath]);

  // 3. Countdown timer
  useEffect(() => {
    if (phase !== "COUNTDOWN") return;
    if (count > 0) {
      const t = setTimeout(() => {
        dispatchPlayer({ type: "DECREMENT_COUNT" });
      }, 1000);
      return () => clearTimeout(t);
    } else {
      dispatchPlayer({ type: "START_EXPOSURE" });
    }
  }, [phase, count]);

  // 4. Exposure timer
  useEffect(() => {
    if (phase !== "EXPOSURE") return;
    if (samplesList.length === 0) return;

    const activeSample = samplesList[currentSampleIdx];
    const activePiece = activeSample.pieces[currentPieceIdx];

    const ms = Number(activePiece.exposureSeconds) * 1000;
    const t = setTimeout(() => {
      const captureFps = estimateCaptureFps(currentEyeData.current);

      // Salva os dados desta peça
      const savedPiece = {
        peca_id: activePiece.id,
        ordem_apresentacao: currentPieceIdx + 1,
        exposure_seconds: Number(activePiece.exposureSeconds) || 0,
        capture_fps: captureFps,
        sample_count: currentEyeData.current.length,
        dados_eyetracking: [...currentEyeData.current],
      };
      currentEyeData.current = []; // Reseta pro próximo

      // Salva localmente
      if (!sessionOutput.current[currentSampleIdx]) {
        sessionOutput.current[currentSampleIdx] = {
          amostra_id: activeSample.id,
          ordem_apresentacao: currentSampleIdx + 1,
          pecas: [],
        };
      }
      sessionOutput.current[currentSampleIdx].pecas.push(savedPiece);

      // Verifica se tem mais peça ou amostra
      if (currentPieceIdx + 1 < activeSample.pieces.length) {
        dispatchPlayer({ type: "NEXT_PIECE" });
      } else if (currentSampleIdx + 1 < samplesList.length) {
        dispatchPlayer({ type: "START_PAUSE" });
      } else {
        // ACABOU TUDO
        onFinishRef.current(sessionOutput.current);
      }
    }, ms);
    return () => clearTimeout(t);
  }, [phase, samplesList, currentSampleIdx, currentPieceIdx]);

  // RENDERIZAÇÃO
  if (phase === "COUNTDOWN") {
    return <CountdownPhase count={count} />;
  }

  if (phase === "PAUSE") {
    return <PausePhase onNext={() => dispatchPlayer({ type: "NEXT_SAMPLE" })} />;
  }

  if (phase === "EXPOSURE" && samplesList.length > 0) {
    const activePiece = samplesList[currentSampleIdx].pieces[currentPieceIdx];
    return (
      <ExposurePhase
        activePiece={activePiece}
        faceValid={faceValid}
        mediaUrl={mediaUrl}
        showDebugGaze={showDebugGaze}
        displayDebugGaze={displayDebugGaze}
        mediaRef={mediaRef}
      />
    );
  }

  return null;
}

function CountdownPhase({ count }) {
  return (
    <div className="flex h-screen bg-slate-950 w-full items-center justify-center bg-transparent">
      <div className="flex size-32 items-center justify-center rounded-full border-4 border-white bg-slate-950/30 animate-pulse backdrop-blur-md">
        <span className="text-6xl font-bold">
          {count === 0 ? "!" : count}
        </span>
      </div>
    </div>
  );
}

function PausePhase({ onNext }) {
  return (
    <div className="flex h-screen w-full items-center justify-center bg-transparent p-8">
      <div className="max-w-md rounded-[2rem] border border-white/15 bg-slate-950/35 p-8 text-center text-white shadow-2xl backdrop-blur-md">
        <h2 className="text-2xl font-bold mb-4">Etapa Concluída</h2>
        <p className="mb-6 text-slate-200">
          Você finalizou uma etapa do teste. Descanse os olhos e clique abaixo
          quando estiver pronto.
        </p>
        <button
          type="button"
          onClick={onNext}
          className="w-full rounded-full bg-sinapgreen-500 px-6 py-3 font-bold text-black"
        >
          Ir para próxima amostra
        </button>
      </div>
    </div>
  );
}

function ExposurePhase({
  activePiece,
  faceValid,
  mediaUrl,
  showDebugGaze,
  displayDebugGaze,
  mediaRef,
}) {
  const isVideo = activePiece?.previewKind === "video";
  const shouldCover = activePiece?.imageDisplayMode === "cover";

  // Garante reprodução do vídeo com áudio ativado (com fallback apenas se o navegador bloquear autoplay com som)
  useEffect(() => {
    if (!isVideo || !mediaUrl || !mediaRef.current) return;
    const video = mediaRef.current;
    video.muted = false;
    video.volume = 1;

    const playPromise = video.play?.();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        video.muted = true;
        video.play?.().catch(() => {});
      });
    }
  }, [isVideo, mediaUrl, mediaRef]);

  return (
    <div className="relative h-screen w-full overflow-hidden bg-slate-950">
      {!faceValid && (
        <div className="absolute top-5 left-1/2 transform -translate-x-1/2 bg-red-500 text-white px-4 py-1 rounded-full z-50 animate-pulse font-bold shadow-lg">
          Atenção: Seu rosto saiu da área de rastreio!
        </div>
      )}

      {!mediaUrl && (
        <div className="absolute inset-0 flex items-center justify-center text-white/70 text-sm">
          Carregando mídia&hellip;
        </div>
      )}

      <div
        className={
          shouldCover
            ? "absolute inset-0"
            : "flex h-full w-full items-center justify-center"
        }
      >
        {isVideo ? (
          <video
            ref={mediaRef}
            src={mediaUrl}
            autoPlay
            playsInline
            aria-label="Vídeo do experimento"
            className={
              shouldCover
                ? "h-full w-full object-cover"
                : "max-h-full max-w-full object-contain"
            }
          >
            <track kind="captions" />
          </video>
        ) : (
          <img
            ref={mediaRef}
            src={mediaUrl}
            alt="peça"
            className={
              shouldCover
                ? "h-full w-full object-cover"
                : "max-h-full max-w-full object-contain"
            }
          />
        )}
      </div>

      {showDebugGaze && displayDebugGaze && (
        <div
          className="pointer-events-none absolute z-[60] size-4 rounded-full border-2 border-white bg-sinapgreen-500 shadow-[0_0_18px_rgba(34,197,94,0.9)]"
          style={{
            left: `${displayDebugGaze.x}px`,
            top: `${displayDebugGaze.y}px`,
            transform: "translate(-50%, -50%)",
          }}
        />
      )}
    </div>
  );
}
