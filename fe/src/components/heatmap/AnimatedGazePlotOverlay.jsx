import { useCallback, useMemo } from "react";
import { computeFixations } from "@/utils/heatmapUtils";
import AnimatedGazePlotSaccades from "./AnimatedGazePlotSaccades";
import AnimatedGazePlotFixations from "./AnimatedGazePlotFixations";
import AnimatedGazePlotLegend from "./AnimatedGazePlotLegend";
import { hitTestCircles, useHoverLayer } from "./hover/hoverStore";
import HoverTooltip from "./hover/HoverTooltip";

const formatTime = (milliseconds) => {
  const value = Math.max(0, Math.round(Number(milliseconds) || 0));
  const minutes = Math.floor(value / 60000);
  const seconds = Math.floor((value % 60000) / 1000);
  const remainder = value % 1000;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(remainder).padStart(3, "0")}`;
};

const LAYER_ID = "video-gazeplot";
const MAX_TOOLTIP_INTERVALS = 6;

const NOOP_STORE = {
  registerLayer: () => () => {},
  subscribe: () => () => {},
  getState: () => ({ layerId: null, index: null, clientX: 0, clientY: 0 }),
};

/**
 * Animated Gaze Plot overlay for Remotion video context.
 * Shows fixation circles growing progressively as time advances, with hover
 * calculation tooltips matching the static GazePlot when interactive.
 */
const AnimatedGazePlotOverlay = ({
  canvasSize,
  coords,
  coordsBySession,
  selectedSessionId,
  currentTimeMs,
  fadeModeVisible,
  hoverStore,
  interactive = false,
}) => {
  const isMultiSession =
    selectedSessionId === "all" && coordsBySession && coordsBySession.length > 1;

  const fixationGroups = useMemo(() => {
    if (isMultiSession && coordsBySession) {
      return coordsBySession.map((sessionGroup) => {
        const fixations = computeFixations(sessionGroup.coords);
        return {
          sessionId: sessionGroup.sessionId,
          participantName: sessionGroup.participantName,
          color: sessionGroup.color,
          fixations,
        };
      });
    }

    const singleSessionGroup = coordsBySession?.[0];
    const defaultColor = singleSessionGroup?.color || {
      fill: "rgba(255, 0, 0, 0.4)",
      stroke: "#FF6384",
      label: "#FF6384",
    };
    const fixations = computeFixations(coords || []);
    return [
      {
        sessionId: singleSessionGroup?.sessionId || "single",
        participantName: singleSessionGroup?.participantName || "",
        color: defaultColor,
        fixations,
      },
    ];
  }, [coords, coordsBySession, isMultiSession]);

  const allFixations = useMemo(() => {
    const result = [];
    fixationGroups.forEach((group) => {
      group.fixations.forEach((fix, localIndex) => {
        result.push({
          ...fix,
          sessionId: group.sessionId,
          participantName: group.participantName,
          color: group.color,
          localIndex,
          globalIndex: result.length,
        });
      });
    });
    return result;
  }, [fixationGroups]);

  const { minDuration, maxDuration } = useMemo(() => {
    if (allFixations.length === 0) return { minDuration: 0, maxDuration: 1000 };
    const durations = allFixations.map((f) => f.durationMs);
    return {
      minDuration: Math.min(...durations),
      maxDuration: Math.max(...durations),
    };
  }, [allFixations]);

  const getFixationRadius = useCallback(
    (durationMs) => {
      const minRadius = 14;
      const maxRadius = 38;
      if (maxDuration <= minDuration) return (minRadius + maxRadius) / 2;
      const t = (durationMs - minDuration) / (maxDuration - minDuration);
      return minRadius + t * (maxRadius - minRadius);
    },
    [minDuration, maxDuration],
  );

  const visibleFixations = useMemo(() => {
    return allFixations.reduce((acc, fix) => {
      if (fix.startTime <= currentTimeMs) {
        if (fadeModeVisible && fix.endTime < currentTimeMs - 3000) {
          return acc;
        }

        const isComplete = fix.endTime <= currentTimeMs;
        let growthFactor = 1;
        if (!isComplete && fix.durationMs > 0) {
          const elapsed = currentTimeMs - fix.startTime;
          growthFactor = Math.max(0.25, Math.min(1, elapsed / fix.durationMs));
        }

        let opacityFactor = 1;
        if (fadeModeVisible && isComplete) {
          const age = currentTimeMs - fix.endTime;
          opacityFactor = Math.max(0, 1 - age / 3000);
        }

        acc.push({ ...fix, isComplete, growthFactor, opacityFactor });
      }
      return acc;
    }, []);
  }, [allFixations, currentTimeMs, fadeModeVisible]);

  const sessionGroups = useMemo(() => {
    const groups = {};
    visibleFixations.forEach((fix) => {
      if (!groups[fix.sessionId]) {
        groups[fix.sessionId] = [];
      }
      groups[fix.sessionId].push(fix);
    });
    return groups;
  }, [visibleFixations]);

  const reversedVisible = useMemo(
    () => [...visibleFixations].reverse(),
    [visibleFixations],
  );

  const latestPerSession = useMemo(() => {
    const latest = new Set();
    Object.values(sessionGroups).forEach((group) => {
      if (group.length > 0) {
        latest.add(group[group.length - 1].globalIndex);
      }
    });
    return latest;
  }, [sessionGroups]);

  // Cálculos de região (50px de raio na mesma sessão), idênticos ao GazePlot estático
  const regionInfoByGlobalIndex = useMemo(() => {
    const regions = {};
    visibleFixations.forEach((fix) => {
      const relatedFixations = visibleFixations.filter(
        (candidate) =>
          candidate.sessionId === fix.sessionId &&
          Math.hypot(candidate.x - fix.x, candidate.y - fix.y) <= 50,
      );
      regions[fix.globalIndex] = {
        totalDurationMs: relatedFixations.reduce(
          (total, candidate) => total + candidate.durationMs,
          0,
        ),
        visitCount: relatedFixations.length,
        intervals: relatedFixations.map(
          (candidate) =>
            `${formatTime(candidate.startTime)}-${formatTime(candidate.endTime)}`,
        ),
      };
    });
    return regions;
  }, [visibleFixations]);

  const hitTest = useCallback(
    (x, y, unitsPerPixel) =>
      hitTestCircles(
        visibleFixations,
        (fix) => getFixationRadius(fix.durationMs) * (fix.growthFactor ?? 1),
        x,
        y,
        unitsPerPixel,
      ),
    [visibleFixations, getFixationRadius],
  );

  const activeStore = hoverStore || NOOP_STORE;
  const hoveredIdx = useHoverLayer(activeStore, LAYER_ID, {
    priority: 2,
    hitTest,
    enabled: Boolean(hoverStore && interactive && visibleFixations.length > 0),
  });
  const hovered = hoveredIdx !== null ? visibleFixations[hoveredIdx] : null;

  const highlightedSet = useMemo(() => {
    if (!hovered) return null;
    const sessionFixes = sessionGroups[hovered.sessionId] || [];
    const posInSession = sessionFixes.findIndex(
      (f) => f.globalIndex === hovered.globalIndex,
    );
    const highlighted = new Set([hovered.globalIndex]);
    if (posInSession > 0) {
      highlighted.add(sessionFixes[posInSession - 1].globalIndex);
    }
    if (posInSession < sessionFixes.length - 1) {
      highlighted.add(sessionFixes[posInSession + 1].globalIndex);
    }
    return highlighted;
  }, [hovered, sessionGroups]);

  const tooltip = useMemo(() => {
    if (!hovered) return null;
    const region = regionInfoByGlobalIndex[hovered.globalIndex] || {
      totalDurationMs: hovered.durationMs,
      visitCount: 1,
      intervals: [],
    };
    const visibleIntervals = region.intervals.slice(0, MAX_TOOLTIP_INTERVALS);
    const hiddenCount = region.intervals.length - visibleIntervals.length;
    return {
      title: `Fixação ${hovered.localIndex + 1}`,
      rows: [
        { label: "Duração", value: `${Math.round(hovered.durationMs)} ms` },
        {
          label: "Intervalo",
          value: `${formatTime(hovered.startTime)}-${formatTime(hovered.endTime)}`,
        },
        { label: "Pontos", value: String(hovered.pointCount) },
        {
          label: "Região",
          value: `Total: ${Math.round(region.totalDurationMs)} ms (${region.visitCount} passage${region.visitCount === 1 ? "m" : "ns"})`,
        },
        {
          label: "Participante",
          value: hovered.participantName || "Participante atual",
        },
      ],
      footer:
        region.visitCount > 1 ? (
          <>
            <span className="mb-1 block font-semibold text-white/80">
              Intervalos na região
            </span>
            <ul className="space-y-0.5 font-mono">
              {visibleIntervals.map((interval, index) => (
                <li key={`${interval}-${index}`}>{interval}</li>
              ))}
              {hiddenCount > 0 && (
                <li className="text-white/50">+{hiddenCount} intervalo(s)</li>
              )}
            </ul>
          </>
        ) : null,
    };
  }, [hovered, regionInfoByGlobalIndex]);

  const lineWidth = 1.2;
  const arrowSize = 5;
  const fontSize = 12;

  const legend = useMemo(() => {
    if (!isMultiSession) return [];
    return fixationGroups.map((group) => ({
      sessionId: group.sessionId,
      participantName: group.participantName,
      color: group.color,
      count: group.fixations.filter((f) => f.startTime <= currentTimeMs).length,
    }));
  }, [isMultiSession, fixationGroups, currentTimeMs]);

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: `${canvasSize.width}px`,
        height: `${canvasSize.height}px`,
        pointerEvents: "none",
        zIndex: 13,
      }}
    >
      <svg
        width={canvasSize.width}
        height={canvasSize.height}
        viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
        style={{ display: "block", opacity: 0.75 }}
      >
        <AnimatedGazePlotSaccades
          sessionGroups={sessionGroups}
          arrowSize={arrowSize}
          getFixationRadius={getFixationRadius}
          lineWidth={lineWidth}
          highlightedSet={highlightedSet}
        />
        <AnimatedGazePlotFixations
          reversedVisible={reversedVisible}
          getFixationRadius={getFixationRadius}
          latestPerSession={latestPerSession}
          fontSize={fontSize}
          highlightedSet={highlightedSet}
        />

        {/* Destaque da fixação sob o cursor */}
        {hovered && (
          <g pointerEvents="none">
            {(() => {
              const r =
                getFixationRadius(hovered.durationMs) *
                (hovered.growthFactor ?? 1);
              return (
                <>
                  <circle
                    cx={hovered.x}
                    cy={hovered.y}
                    r={r + 3}
                    fill="none"
                    stroke="white"
                    strokeWidth={2.5}
                    opacity={0.9}
                  />
                  <circle
                    cx={hovered.x}
                    cy={hovered.y}
                    r={r}
                    fill={hovered.color.fill}
                    stroke="white"
                    strokeWidth={2.5}
                  />
                  {r > 6 && (
                    <text
                      x={hovered.x}
                      y={hovered.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="white"
                      fontSize={Math.min(fontSize, r * 1.1)}
                      fontFamily="Arial, sans-serif"
                      fontWeight="700"
                      style={{ userSelect: "none" }}
                    >
                      {(hovered.localIndex ?? hovered.globalIndex ?? 0) + 1}
                    </text>
                  )}
                </>
              );
            })()}
          </g>
        )}
      </svg>

      {hovered && tooltip && hoverStore && (
        <HoverTooltip
          store={hoverStore}
          accentColor={hovered.color.stroke}
          title={tooltip.title}
          rows={tooltip.rows}
          footer={tooltip.footer}
        />
      )}

      <AnimatedGazePlotLegend isMultiSession={isMultiSession} legend={legend} />
    </div>
  );
};

export default AnimatedGazePlotOverlay;
