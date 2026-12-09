import { useState, useEffect, useCallback, useMemo, useReducer } from "react";
import {
  getExperimentById,
  getExperimentSessions,
} from "@/services/eyetrackingService";
import { getPublicMediaUrl } from "@/services/api";
import {
  transformToCoordinates,
  validateCoordinates,
  scaleCoordinates,
  calculateResponsiveScale,
  calculateCanvasSize,
  calculateContainLayout,
  SESSION_COLORS,
  formatSessionParticipantLabel,
} from "@/utils/heatmapUtils";
import { assignDwellWeights } from "@/components/heatmap/densityHeatmap";

// Tolerância (fração da mídia) para olhares logo além da borda, que ainda são
// atribuídos à borda. Além disso, o olhar estava fora da mídia e é descartado.
const OFF_MEDIA_TOLERANCE = 0.03;

const isWithinMedia = (mx, my) =>
  mx >= -OFF_MEDIA_TOLERANCE &&
  mx <= 1 + OFF_MEDIA_TOLERANCE &&
  my >= -OFF_MEDIA_TOLERANCE &&
  my <= 1 + OFF_MEDIA_TOLERANCE;

const clamp01 = (value) => Math.max(0, Math.min(1, value));

// O modelo de olhar limita a predição a [0, 1] da tela: valores exatamente na
// borda são estimativas fora da tela "grudadas" no limite, não olhares reais.
const isScreenEdgeClamped = (coord) =>
  (typeof coord.normalized_x === "number" &&
    (coord.normalized_x <= 0 || coord.normalized_x >= 1)) ||
  (typeof coord.normalized_y === "number" &&
    (coord.normalized_y <= 0 || coord.normalized_y >= 1));

const estimateCaptureFps = (coords = []) => {
  if (!Array.isArray(coords) || coords.length < 2) return 0;

  const deltas = [];
  for (let index = 1; index < coords.length; index += 1) {
    const previousTimestamp = Number(coords[index - 1]?.timestamp);
    const currentTimestamp = Number(coords[index]?.timestamp);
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

const getEntityId = (entity) =>
  entity?.id ||
  entity?.sampleId ||
  entity?.amostra_id ||
  entity?.pieceId ||
  entity?.peca_id;

const matchesSelectedId = (entity, selectedId) => {
  if (!selectedId) return false;
  return String(getEntityId(entity)) === String(selectedId);
};

const medianNumber = (values, fallback = 0) => {
  const filtered = values.filter(
    (value) => Number.isFinite(value) && value > 0,
  );
  if (filtered.length === 0) return fallback;

  filtered.sort((a, b) => a - b);
  const middle = Math.floor(filtered.length / 2);
  return filtered.length % 2 === 0
    ? Math.round((filtered[middle - 1] + filtered[middle]) / 2)
    : filtered[middle];
};

const clampCoord = (value, min, max) => Math.max(min, Math.min(max, value));

const getSessionId = (session) =>
  String(session?.sessao_id || session?.sessionId || session?._id || session?.id || "");

const resolvePieceMediaUrl = (piece, experiment) => {
  const raw =
    piece?.previewUrl ||
    piece?.mediaUrl ||
    piece?.sourceUrl ||
    piece?.mediaPath ||
    experiment?.mediaPath ||
    "";
  return raw ? getPublicMediaUrl(raw) : "";
};

/**
 * Calcula o retângulo em que a mídia apareceu na tela do participante no modo legado
 * (quando ainda não salvávamos media_x / media_y diretamente).
 */
const getLegacySourceMediaRect = (
  screenWidth,
  screenHeight,
  mediaWidth,
  mediaHeight,
  imageDisplayMode,
) => {
  if (imageDisplayMode === "cover") {
    // object-cover: a mídia cobre a tela inteira e é cortada nas bordas
    const coverScale = Math.max(
      screenWidth / mediaWidth,
      screenHeight / mediaHeight,
    );
    const width = mediaWidth * coverScale;
    const height = mediaHeight * coverScale;
    return {
      width,
      height,
      left: (screenWidth - width) / 2,
      top: (screenHeight - height) / 2,
    };
  }
  const scale = Math.min(
    1,
    screenWidth / mediaWidth,
    screenHeight / mediaHeight,
  );
  const width = mediaWidth * scale;
  const height = mediaHeight * scale;
  return {
    width,
    height,
    left: (screenWidth - width) / 2,
    top: (screenHeight - height) / 2,
  };
};

export const useHeatmapData = (experimentId) => {
  const [loadState, dispatchLoad] = useReducer(
    (state, action) => {
      switch (action.type) {
        case "START_LOAD":
          return { isLoading: true, error: null, experiment: null, sessions: [] };
        case "LOAD_SUCCESS":
          return {
            isLoading: false,
            error: null,
            experiment: action.payload.experiment,
            sessions: action.payload.sessions,
          };
        case "LOAD_FAILURE":
          return { isLoading: false, error: action.payload, experiment: null, sessions: [] };
        default:
          return state;
      }
    },
    { isLoading: true, error: null, experiment: null, sessions: [] }
  );

  const { isLoading, error, experiment, sessions } = loadState;

  const [selectedSampleId, setSelectedSampleId] = useState("");
  const [selectedPieceId, setSelectedPieceId] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState("all");

  const activeSampleId = selectedSampleId || (experiment?.jsonData?.samples?.[0]?.id || "");

  const activePieceId = useMemo(() => {
    if (!experiment) return "";
    const isOldImported = Array.isArray(experiment.jsonData);
    if (isOldImported) {
      return "old-media";
    }
    const allPieces = experiment.jsonData?.pieces || [];
    if (selectedPieceId) {
      const piece = allPieces.find((p) => p.id === selectedPieceId);
      if (piece && piece.sampleId === activeSampleId) {
        return selectedPieceId;
      }
    }
    const piecesForSample = allPieces.filter((p) => p.sampleId === activeSampleId);
    return piecesForSample[0]?.id || allPieces[0]?.id || "";
  }, [selectedPieceId, experiment, activeSampleId]);

  const [windowSize, setWindowSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const [mediaDimensions, setMediaDimensions] = useState(null);

  const activePieceForProbe = useMemo(() => {
    if (!experiment || !activePieceId) return null;
    const isOldImported = Array.isArray(experiment.jsonData);
    if (isOldImported && activePieceId === "old-media") {
      return {
        id: "old-media",
        mediaUrl: experiment.mediaPath?.replace("/app/uploads/media/", ""),
        previewKind: experiment.mediaType === 1 ? "video" : "image",
      };
    }
    return (
      (experiment.jsonData?.pieces || []).find(
        (candidate) => candidate.id === activePieceId,
      ) || null
    );
  }, [experiment, activePieceId]);

  const activeMediaUrlForProbe = useMemo(
    () => resolvePieceMediaUrl(activePieceForProbe, experiment),
    [activePieceForProbe, experiment],
  );

  // Descobre as dimensões naturais da mídia ativa para alinhar exatamente a posição do olhar
  useEffect(() => {
    if (!activeMediaUrlForProbe) {
      setMediaDimensions(null);
      return undefined;
    }

    let cancelled = false;
    const isVideo =
      activePieceForProbe?.previewKind === "video" ||
      /\.(mp4|webm|ogg|mov|m4v)(\?|$|#)/i.test(activeMediaUrlForProbe);

    if (isVideo && typeof document !== "undefined") {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.onloadedmetadata = () => {
        if (!cancelled && video.videoWidth > 0 && video.videoHeight > 0) {
          setMediaDimensions({
            url: activeMediaUrlForProbe,
            width: video.videoWidth,
            height: video.videoHeight,
          });
        }
      };
      video.onerror = () => {
        if (!cancelled) setMediaDimensions(null);
      };
      video.src = activeMediaUrlForProbe;
      return () => {
        cancelled = true;
        video.onloadedmetadata = null;
        video.onerror = null;
        video.removeAttribute("src");
      };
    }

    if (typeof Image !== "undefined") {
      const img = new Image();
      img.onload = () => {
        if (!cancelled && img.naturalWidth > 0 && img.naturalHeight > 0) {
          setMediaDimensions({
            url: activeMediaUrlForProbe,
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
        }
      };
      img.onerror = () => {
        if (!cancelled) setMediaDimensions(null);
      };
      img.src = activeMediaUrlForProbe;
      return () => {
        cancelled = true;
        img.onload = null;
        img.onerror = null;
      };
    }

    return undefined;
  }, [activeMediaUrlForProbe, activePieceForProbe?.previewKind]);

  useEffect(() => {
    const handleResize = () => {
      setWindowSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  const fetchData = useCallback(async () => {
    if (!experimentId) return;
    dispatchLoad({ type: "START_LOAD" });
    try {
      const expData = await getExperimentById(experimentId);

      const isOldImported = Array.isArray(expData.jsonData);
      let sessionsData = [];

      if (isOldImported) {
        sessionsData = expData.jsonData.map((item, idx) => ({
          sessao_id: `imported-${idx}`,
          participante: {
            nome: item.Nome || item.nome || `Importado ${idx + 1}`,
          },
          ...item,
        }));
      } else {
        const sessData = await getExperimentSessions(experimentId);
        sessionsData = sessData || [];
      }

      dispatchLoad({
        type: "LOAD_SUCCESS",
        payload: { experiment: expData, sessions: sessionsData },
      });

    } catch (err) {
      console.error(err);
      dispatchLoad({ type: "LOAD_FAILURE", payload: "Erro ao buscar dados do heatmap" });
    }
  }, [experimentId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSetSelectedSampleId = useCallback((sampleId) => {
    setSelectedSampleId(sampleId);
    setSelectedPieceId("");
  }, []);

  const derivedHeatmapData = useMemo(() => {
    if (!experiment || !activePieceId) {
      return {
        activePiece: null,
        coords: [],
        radiusScale: 1,
        canvasSize: { width: 1280, height: 720 },
        captureFps: 60,
        timelineDurationMs: 0,
      };
    }

    let piece = (experiment.jsonData?.pieces || []).find(
      (candidate) => candidate.id === activePieceId,
    );

    const isOldImported = Array.isArray(experiment.jsonData);
    if (isOldImported && activePieceId === "old-media") {
      piece = {
        id: "old-media",
        name: experiment.filename,
        mediaUrl: experiment.mediaPath?.replace("/app/uploads/media/", ""),
        previewKind: experiment.mediaType === 1 ? "video" : "image",
      };
    }

    if (!piece) {
      return {
        activePiece: null,
        coords: [],
        radiusScale: 1,
        canvasSize: { width: 1280, height: 720 },
        captureFps: 60,
        timelineDurationMs: 0,
      };
    }

    let combinedCoords = [];
    const perSessionCoords = [];
    const captureFpsCandidates = [];
    let maxTimelineDurationMs = 0;
    let sessionColorIndex = 0;

    if (isOldImported) {
      const sessionsToUse =
        selectedSessionId === "all"
          ? sessions
          : sessions.filter(
              (session) => session.sessao_id === selectedSessionId,
            );

      sessionsToUse.forEach((session) => {
        let sessionCoords = [];
        if (session.coordinates && Array.isArray(session.coordinates)) {
          sessionCoords = session.coordinates;
        } else if (session.x && session.y) {
          sessionCoords = transformToCoordinates(session.x, session.y);
        }
        combinedCoords = combinedCoords.concat(sessionCoords);

        const sessionId = session.sessao_id || session.sessionId || session._id || session.id;
        const originalIndex = sessions.findIndex(
          (s) =>
            String(s.sessao_id || s.sessionId || s._id || s.id) ===
            String(sessionId),
        );
        const participantName = formatSessionParticipantLabel(
          session,
          originalIndex >= 0 ? originalIndex : undefined,
        );
        const color = SESSION_COLORS[sessionColorIndex % SESSION_COLORS.length];
        sessionColorIndex++;

        if (sessionCoords.length > 0) {
          perSessionCoords.push({
            sessionId: String(sessionId),
            participantName,
            color,
            coords: sessionCoords,
          });
        }
      });
    } else {
      const sessionsToUse =
        selectedSessionId === "all"
          ? sessions
          : sessions.filter(
              (session) => getSessionId(session) === String(selectedSessionId),
            );

      const originalWidth =
        experiment.experiment?.basic?.screenWidth ||
        experiment.basic?.screenWidth ||
        1280;
      const originalHeight =
        experiment.experiment?.basic?.screenHeight ||
        experiment.basic?.screenHeight ||
        720;

      const probedDims =
        mediaDimensions && mediaDimensions.url === activeMediaUrlForProbe
          ? mediaDimensions
          : null;

      sessionsToUse.forEach((session) => {
        let timelineOffset = 0;
        const sessionId = getSessionId(session);
        const originalIndex = sessions.findIndex(
          (s) => getSessionId(s) === sessionId,
        );
        const participantName = formatSessionParticipantLabel(
          session,
          originalIndex >= 0 ? originalIndex : undefined,
        );
        const color = SESSION_COLORS[sessionColorIndex % SESSION_COLORS.length];
        sessionColorIndex++;

        let sessionMappedCoords = [];

        const matchingSamples = (session.amostras || []).filter((amostra) => {
          if (!activeSampleId) return true;
          return matchesSelectedId(amostra, activeSampleId);
        });

        matchingSamples.forEach((amostra) => {
          const pieceData = (amostra.pecas || []).find((candidate) =>
            matchesSelectedId(candidate, activePieceId),
          );

          if (!pieceData || !pieceData.dados_eyetracking) return;

          const mapped = pieceData.dados_eyetracking.map((coord, index) => {
            const fallbackTimestamp = index * (1000 / 60);
            if (isScreenEdgeClamped(coord)) return null;
            const timestamp = Number(coord.timestamp);

            const natW = Number(coord.media_width) || probedDims?.width || 0;
            const natH = Number(coord.media_height) || probedDims?.height || 0;

            let finalX = coord.x;
            let finalY = coord.y;

            if (
              typeof coord.media_x === "number" &&
              Number.isFinite(coord.media_x) &&
              typeof coord.media_y === "number" &&
              Number.isFinite(coord.media_y)
            ) {
              // Alinhamento exato com o retângulo da mídia renderizada no heatmap
              const targetRect =
                natW > 0 && natH > 0
                  ? calculateContainLayout(
                      originalWidth,
                      originalHeight,
                      natW,
                      natH,
                    )
                  : {
                      left: 0,
                      top: 0,
                      width: originalWidth,
                      height: originalHeight,
                    };
              if (!isWithinMedia(coord.media_x, coord.media_y)) return null;
              finalX = targetRect.left + clamp01(coord.media_x) * targetRect.width;
              finalY = targetRect.top + clamp01(coord.media_y) * targetRect.height;
            } else if (
              natW > 0 &&
              natH > 0 &&
              Number(coord.screen_width) > 0 &&
              Number(coord.screen_height) > 0
            ) {
              // Reconstrução geométrica para sessões legadas sem media_x/media_y
              const sw = Number(coord.screen_width);
              const sh = Number(coord.screen_height);
              const px =
                typeof coord.normalized_x === "number"
                  ? coord.normalized_x * sw
                  : Number(coord.x);
              const py =
                typeof coord.normalized_y === "number"
                  ? coord.normalized_y * sh
                  : Number(coord.y);

              const srcRect = getLegacySourceMediaRect(
                sw,
                sh,
                natW,
                natH,
                piece.imageDisplayMode,
              );
              const targetRect = calculateContainLayout(
                originalWidth,
                originalHeight,
                natW,
                natH,
              );

              if (srcRect.width > 0 && srcRect.height > 0) {
                const mediaX = (px - srcRect.left) / srcRect.width;
                const mediaY = (py - srcRect.top) / srcRect.height;
                if (!isWithinMedia(mediaX, mediaY)) return null;
                finalX = targetRect.left + clamp01(mediaX) * targetRect.width;
                finalY = targetRect.top + clamp01(mediaY) * targetRect.height;
              }
            } else if (
              typeof coord.normalized_x === "number" &&
              typeof coord.normalized_y === "number"
            ) {
              finalX = coord.normalized_x * originalWidth;
              finalY = coord.normalized_y * originalHeight;
            } else if (
              coord.x <= 1 &&
              coord.y <= 1 &&
              coord.x >= 0 &&
              coord.y >= 0
            ) {
              finalX = coord.x * originalWidth;
              finalY = coord.y * originalHeight;
            } else if (coord.screen_width && coord.screen_height) {
              finalX = (coord.x / coord.screen_width) * originalWidth;
              finalY = (coord.y / coord.screen_height) * originalHeight;
            }

            const scaledPoint = {
              ...coord,
              x: clampCoord(finalX, 0, originalWidth),
              y: clampCoord(finalY, 0, originalHeight),
            };

            return {
              ...scaledPoint,
              timestamp: Number.isFinite(timestamp)
                ? timestamp
                : fallbackTimestamp,
            };
          });

          // Ordena por tempo e pondera cada amostra pelo tempo de permanência,
          // calculado antes de descartar os olhares fora da mídia (assim um
          // ponto fora não transfere seu tempo para o ponto anterior).
          const weighted = assignDwellWeights(
            mapped
              .map((point, index) =>
                point
                  ? point
                  : {
                      __offMedia: true,
                      timestamp: Number.isFinite(
                        Number(pieceData.dados_eyetracking[index]?.timestamp),
                      )
                        ? Number(pieceData.dados_eyetracking[index].timestamp)
                        : index * (1000 / 60),
                    },
              )
              .sort((a, b) => a.timestamp - b.timestamp),
          );
          const onMedia = weighted.filter((point) => !point.__offMedia);

          const segmentDurationMs =
            Number(pieceData.exposure_seconds || pieceData.exposureSeconds) > 0
              ? Number(
                  pieceData.exposure_seconds || pieceData.exposureSeconds,
                ) * 1000
              : weighted[weighted.length - 1]?.timestamp || 0;

          const pieceCaptureFps =
            Number(pieceData.capture_fps || pieceData.captureFps) ||
            estimateCaptureFps(weighted);
          if (pieceCaptureFps > 0) captureFpsCandidates.push(pieceCaptureFps);

          const offsetMapped = onMedia.map((point) => ({
            ...point,
            timestamp: point.timestamp + timelineOffset,
          }));

          combinedCoords = combinedCoords.concat(offsetMapped);
          sessionMappedCoords = sessionMappedCoords.concat(offsetMapped);
          timelineOffset += segmentDurationMs;
          if (timelineOffset > maxTimelineDurationMs) {
            maxTimelineDurationMs = timelineOffset;
          }
        });

        if (sessionMappedCoords.length > 0) {
          perSessionCoords.push({
            sessionId: String(sessionId),
            participantName,
            color,
            coords: sessionMappedCoords,
          });
        }
      });
    }

    const validCoords = validateCoordinates(combinedCoords);

    const estimatedCaptureFps =
      medianNumber(captureFpsCandidates) ||
      estimateCaptureFps(validCoords) ||
      60;

    const originalWidth =
      experiment.experiment?.basic?.screenWidth ||
      experiment.basic?.screenWidth ||
      1280;
    const originalHeight =
      experiment.experiment?.basic?.screenHeight ||
      experiment.basic?.screenHeight ||
      720;

    const scale = calculateResponsiveScale(
      originalWidth,
      originalHeight,
      windowSize,
    );
    const newCanvasSize = calculateCanvasSize(
      originalWidth,
      originalHeight,
      scale,
    );
    const scaledCoords = scaleCoordinates(validCoords, scale);

    // Scale per-session coords too
    const scaledCoordsPerSession = perSessionCoords.map((sessionGroup) => ({
      ...sessionGroup,
      coords: scaleCoordinates(
        validateCoordinates(sessionGroup.coords),
        scale,
      ),
    }));

    return {
      activePiece: piece,
      coords: scaledCoords,
      coordsBySession: scaledCoordsPerSession,
      radiusScale: scale,
      canvasSize: newCanvasSize,
      captureFps: estimatedCaptureFps,
      timelineDurationMs:
        maxTimelineDurationMs || validCoords[validCoords.length - 1]?.timestamp || 0,
    };
  }, [
    experiment,
    sessions,
    activePieceId,
    activeSampleId,
    selectedSessionId,
    windowSize,
    mediaDimensions,
    activeMediaUrlForProbe,
  ]);

  const {
    activePiece,
    coords,
    coordsBySession,
    radiusScale,
    canvasSize,
    captureFps,
    timelineDurationMs,
  } = derivedHeatmapData;

  return {
    experiment,
    sessions,
    isLoading,
    error,
    activePiece,
    selectedSampleId: activeSampleId,
    setSelectedSampleId: handleSetSelectedSampleId,
    selectedPieceId: activePieceId,
    setSelectedPieceId,
    selectedSessionId,
    setSelectedSessionId,
    coords,
    coordsBySession,
    radiusScale,
    canvasSize,
    captureFps,
    timelineDurationMs,
    windowSize,
  };
};
