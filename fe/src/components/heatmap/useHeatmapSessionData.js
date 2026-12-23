import { useMemo } from "react";
import { computeFixations } from "@/utils/heatmapUtils";
import { assignDwellWeights } from "./densityHeatmap";

const FADE_WINDOW_MS = 3000;

const prepareOrderedCoords = (rawCoords = []) => {
  if (!Array.isArray(rawCoords) || rawCoords.length === 0) return [];
  const ordered = rawCoords
    .map((c, idx) => ({
      ...c,
      timestamp: Number.isFinite(Number(c?.timestamp))
        ? Number(c.timestamp)
        : idx * (1000 / 60),
    }))
    .sort((a, b) => a.timestamp - b.timestamp);

  // Mantém pesos já calculados (ex.: payload da exportação); senão, calcula.
  return ordered.every((c) => Number.isFinite(Number(c.weight)))
    ? ordered
    : assignDwellWeights(ordered);
};

/**
 * Pontos que alimentam o heatmap.
 *
 * - Modo padrão: amostras reais ponderadas pelo tempo de permanência. Não
 *   interpolamos as sacadas: durante uma sacada o olho não fixa nada
 *   (supressão sacádica), e preencher o caminho com pontos sintéticos criava
 *   "rastros" de calor onde o participante não olhou.
 * - Modo "apenas fixações": centróides das fixações (I-DT), cada um pesando a
 *   duração da fixação, revelada progressivamente durante a fixação.
 */
const buildHeatPoints = (ordered, onlyFixations) => {
  if (!onlyFixations) return ordered;
  return computeFixations(ordered).map((f) => ({
    x: f.x,
    y: f.y,
    timestamp: f.startTime,
    durationMs: Math.max(1, f.durationMs),
    weight: Math.max(1, f.durationMs),
  }));
};

// Primeiro índice com timestamp > t (lista ordenada por timestamp).
export const upperBoundByTime = (list, t) => {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((list[mid].timestamp ?? 0) <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

// Primeiro índice com timestamp >= t.
const lowerBoundByTime = (list, t) => {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((list[mid].timestamp ?? 0) < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

export function useHeatmapSessionData({
  heatmapData,
  coordsBySession,
  selectedSessionId,
  activeModes,
  currentTimeMs,
}) {
  const isMultiSession =
    selectedSessionId === "all" &&
    coordsBySession &&
    coordsBySession.length > 1;

  const onlyFixations = Boolean(activeModes.heatmapOnlyBubbles);

  const sessionData = useMemo(() => {
    if (isMultiSession) {
      return coordsBySession.map((group) => {
        const ordered = prepareOrderedCoords(group.coords || []);
        return {
          ...group,
          ordered,
          heatPoints: buildHeatPoints(ordered, onlyFixations),
        };
      });
    }

    // Única sessão: preserva metadados (cor / nome) se disponíveis
    const singleGroup = coordsBySession?.[0];
    const ordered = prepareOrderedCoords(heatmapData.coords || []);
    return [
      {
        sessionId: singleGroup?.sessionId || "single",
        participantName: singleGroup?.participantName || "",
        color: singleGroup?.color || null,
        ordered,
        heatPoints: buildHeatPoints(ordered, onlyFixations),
      },
    ];
  }, [heatmapData.coords, coordsBySession, isMultiSession, onlyFixations]);

  const totalPointsAllSessions = useMemo(
    () => sessionData.reduce((acc, group) => acc + group.ordered.length, 0),
    [sessionData],
  );

  const expectedDurationMs = useMemo(() => {
    if (Number(heatmapData.durationMs) > 0) return Number(heatmapData.durationMs);
    if (Number(heatmapData.exposureSeconds) > 0) {
      return Number(heatmapData.exposureSeconds) * 1000;
    }
    return sessionData.reduce(
      (acc, group) => Math.max(acc, group.ordered.at(-1)?.timestamp || 0),
      0,
    );
  }, [heatmapData.durationMs, heatmapData.exposureSeconds, sessionData]);

  const sessionCurrentCoords = useMemo(() => {
    return sessionData.map((group) => {
      const { ordered, heatPoints } = group;

      // Mesma condição de tempo (timestamp <= currentTimeMs) das bolhas.
      const latestIdx = upperBoundByTime(ordered, currentTimeMs) - 1;

      const endIdx = upperBoundByTime(heatPoints, currentTimeMs);
      const startIdx = activeModes.fadeModeVisible
        ? lowerBoundByTime(heatPoints, currentTimeMs - FADE_WINDOW_MS)
        : 0;

      let current = heatPoints.slice(startIdx, endIdx);

      // Fixação em andamento: pesa apenas o tempo já decorrido dela.
      if (onlyFixations) {
        current = current.map((c) => ({
          ...c,
          weight: Math.max(
            1,
            Math.min(c.durationMs, currentTimeMs - c.timestamp),
          ),
        }));
      }

      if (activeModes.fadeModeVisible) {
        current = current.map((c) => {
          const age = currentTimeMs - (c.timestamp ?? 0);
          const factor = Math.max(0, 1 - age / FADE_WINDOW_MS);
          const baseWeight = Number.isFinite(Number(c.weight))
            ? Number(c.weight)
            : 1;
          return { ...c, weight: baseWeight * factor };
        });
      }

      return {
        ...group,
        // Mantido por compatibilidade com o indicador do olhar atual
        interpolated: ordered,
        currentCoords: current,
        latestIdx,
        totalPoints: ordered.length,
      };
    });
  }, [sessionData, currentTimeMs, activeModes.fadeModeVisible, onlyFixations]);

  return {
    sessionData,
    totalPointsAllSessions,
    expectedDurationMs,
    sessionCurrentCoords,
  };
}
