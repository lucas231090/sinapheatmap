import { useCallback, useMemo } from "react";
import { simplifyPath } from "@/utils/heatmapUtils";
import { hitTestCircles, useHoverLayer } from "./hover/hoverStore";
import HoverTooltip from "./hover/HoverTooltip";

const formatTime = (timestamp) => {
  const milliseconds = Number(timestamp);
  if (!Number.isFinite(milliseconds)) return "Tempo indisponível";
  const wholeMilliseconds = Math.max(0, Math.round(milliseconds));
  const minutes = Math.floor(wholeMilliseconds / 60000);
  const seconds = Math.floor((wholeMilliseconds % 60000) / 1000);
  const remainder = wholeMilliseconds % 1000;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(remainder).padStart(3, "0")} (${wholeMilliseconds} ms)`;
};

const LAYER_ID = "video-bubbles";

const NOOP_STORE = {
  registerLayer: () => () => {},
  subscribe: () => () => {},
  getState: () => ({ layerId: null, index: null, clientX: 0, clientY: 0 }),
};

/**
 * Animated Bubble overlay for Remotion video context.
 * Shows bubbles appearing progressively as time advances, with hover tooltips
 * matching the static BubbleCanvas when interactive.
 */
const AnimatedBubbleOverlay = ({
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

  const allBubbles = useMemo(() => {
    if (isMultiSession && coordsBySession) {
      const result = [];
      coordsBySession.forEach((sessionGroup) => {
        const simplified = simplifyPath(sessionGroup.coords, 6);
        simplified.forEach((coord, localIndex) => {
          result.push({
            x: coord.x,
            y: coord.y,
            timestamp: coord.timestamp ?? localIndex * (1000 / 60),
            sessionId: sessionGroup.sessionId,
            participantName: sessionGroup.participantName,
            color: sessionGroup.color,
            localIndex,
            globalIndex: result.length,
          });
        });
      });
      return result;
    }

    const singleSessionGroup = coordsBySession?.[0];
    const defaultColor = singleSessionGroup?.color || {
      fill: "rgba(255, 0, 0, 0.4)",
      stroke: "#FF6384",
      label: "#FF6384",
    };
    const simplified = simplifyPath(coords || [], 6);
    return simplified.map((coord, index) => ({
      x: coord.x,
      y: coord.y,
      timestamp: coord.timestamp ?? index * (1000 / 60),
      sessionId: singleSessionGroup?.sessionId || "single",
      participantName: singleSessionGroup?.participantName || "",
      color: defaultColor,
      localIndex: index,
      globalIndex: index,
    }));
  }, [coords, coordsBySession, isMultiSession]);

  const visibleBubbles = useMemo(() => {
    let bubbles = allBubbles.filter((b) => b.timestamp <= currentTimeMs);

    if (fadeModeVisible) {
      const windowStart = currentTimeMs - 3000;
      bubbles = bubbles.filter((b) => b.timestamp >= windowStart);
      bubbles = bubbles.map((b) => {
        const age = currentTimeMs - b.timestamp;
        const factor = Math.max(0, 1 - age / 3000);
        return { ...b, opacityFactor: factor };
      });
    } else {
      bubbles = bubbles.map((b) => ({ ...b, opacityFactor: 1 }));
    }
    return bubbles;
  }, [allBubbles, currentTimeMs, fadeModeVisible]);

  const sessionGroups = useMemo(() => {
    const groups = {};
    visibleBubbles.forEach((bubble) => {
      if (!groups[bubble.sessionId]) {
        groups[bubble.sessionId] = [];
      }
      groups[bubble.sessionId].push(bubble);
    });
    return groups;
  }, [visibleBubbles]);

  const reversedVisible = useMemo(
    () => [...visibleBubbles].reverse(),
    [visibleBubbles],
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

  const radius = 12;
  const lineWidth = 1.5;
  const fontSize = 11;

  const hitTest = useCallback(
    (x, y, unitsPerPixel) =>
      hitTestCircles(
        visibleBubbles,
        (bubble) =>
          latestPerSession.has(bubble.globalIndex) ? radius * 1.3 : radius,
        x,
        y,
        unitsPerPixel,
      ),
    [visibleBubbles, latestPerSession],
  );

  const activeStore = hoverStore || NOOP_STORE;
  const hoveredIdx = useHoverLayer(activeStore, LAYER_ID, {
    priority: 1,
    hitTest,
    enabled: Boolean(hoverStore && interactive && visibleBubbles.length > 0),
  });
  const hovered = hoveredIdx !== null ? visibleBubbles[hoveredIdx] : null;

  const highlightedSet = useMemo(() => {
    if (!hovered) return null;
    const sessionBubbles = sessionGroups[hovered.sessionId] || [];
    const posInSession = sessionBubbles.findIndex(
      (b) => b.globalIndex === hovered.globalIndex,
    );
    const highlighted = new Set([hovered.globalIndex]);
    if (posInSession > 0) {
      highlighted.add(sessionBubbles[posInSession - 1].globalIndex);
    }
    if (posInSession < sessionBubbles.length - 1) {
      highlighted.add(sessionBubbles[posInSession + 1].globalIndex);
    }
    return highlighted;
  }, [hovered, sessionGroups]);

  const legend = useMemo(() => {
    if (!isMultiSession || !coordsBySession) return [];
    return coordsBySession.map((group) => ({
      sessionId: group.sessionId,
      participantName: group.participantName,
      color: group.color,
      count: group.coords.filter((c) => (c.timestamp ?? 0) <= currentTimeMs)
        .length,
    }));
  }, [isMultiSession, coordsBySession, currentTimeMs]);

  if (visibleBubbles.length === 0) return null;

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: `${canvasSize.width}px`,
        height: `${canvasSize.height}px`,
        pointerEvents: "none",
        zIndex: 12,
      }}
    >
      <svg
        width={canvasSize.width}
        height={canvasSize.height}
        viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
        style={{ display: "block", opacity: 0.75 }}
      >
        {/* Saccade lines per session */}
        {Object.entries(sessionGroups).map(([sessionId, sessionBubbles]) =>
          sessionBubbles.slice(1).map((bubble, i) => {
            const prev = sessionBubbles[i];
            const highlightFactor =
              highlightedSet === null
                ? 0.35
                : highlightedSet.has(prev.globalIndex) &&
                    highlightedSet.has(bubble.globalIndex)
                  ? 0.9
                  : 0.06;
            return (
              <line
                key={`vline-${sessionId}-${i}`}
                x1={prev.x}
                y1={prev.y}
                x2={bubble.x}
                y2={bubble.y}
                stroke={bubble.color.stroke}
                strokeWidth={lineWidth}
                opacity={highlightFactor * bubble.opacityFactor}
              />
            );
          }),
        )}

        {/* Bubbles in reverse order */}
        {reversedVisible.map((bubble) => {
          const isLatest = latestPerSession.has(bubble.globalIndex);
          const r = isLatest ? radius * 1.3 : radius;
          const baseOpacity = isLatest ? 1 : 0.85;
          const hoverOpacity =
            highlightedSet === null
              ? baseOpacity
              : highlightedSet.has(bubble.globalIndex)
                ? 1
                : 0.12;

          return (
            <g
              key={`vbub-${bubble.globalIndex}`}
              opacity={hoverOpacity * bubble.opacityFactor}
            >
              {isLatest && (
                <circle
                  cx={bubble.x}
                  cy={bubble.y}
                  r={r + 5}
                  fill="none"
                  stroke={bubble.color.stroke}
                  strokeWidth={1.5}
                  opacity={0.5}
                />
              )}
              <circle
                cx={bubble.x}
                cy={bubble.y + 1}
                r={r}
                fill="rgba(0,0,0,0.25)"
              />
              <circle
                cx={bubble.x}
                cy={bubble.y}
                r={r}
                fill={bubble.color.fill}
                stroke="rgba(255,255,255,0.85)"
                strokeWidth={1.5}
              />
              <text
                x={bubble.x}
                y={bubble.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="white"
                fontSize={fontSize}
                fontFamily="Arial, sans-serif"
                fontWeight="600"
                style={{ pointerEvents: "none" }}
              >
                {bubble.localIndex + 1}
              </text>
            </g>
          );
        })}

        {/* Destaque do item sob o cursor */}
        {hovered && (
          <g pointerEvents="none">
            <circle
              cx={hovered.x}
              cy={hovered.y}
              r={
                latestPerSession.has(hovered.globalIndex)
                  ? radius * 1.3
                  : radius
              }
              fill={hovered.color.fill}
              stroke="white"
              strokeWidth={2.5}
            />
            <text
              x={hovered.x}
              y={hovered.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill="white"
              fontSize={fontSize}
              fontFamily="Arial, sans-serif"
              fontWeight="700"
              style={{ userSelect: "none" }}
            >
              {hovered.localIndex + 1}
            </text>
          </g>
        )}
      </svg>

      {hovered && hoverStore && (
        <HoverTooltip
          store={hoverStore}
          accentColor={hovered.color.stroke}
          title={`Item ${hovered.localIndex + 1}`}
          rows={[
            { label: "Tempo", value: formatTime(hovered.timestamp) },
            {
              label: "Posição",
              value: `${Math.round(hovered.x)}, ${Math.round(hovered.y)}`,
            },
            ...(hovered.participantName
              ? [{ label: "Participante", value: hovered.participantName }]
              : []),
          ]}
        />
      )}

      {/* Legend */}
      {isMultiSession && legend.length > 0 && (
        <div
          data-hover-ignore
          style={{
            position: "absolute",
            top: 6,
            right: 6,
            background: "rgba(15, 23, 42, 0.8)",
            borderRadius: 8,
            padding: "6px 10px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            zIndex: 20,
            maxHeight: "35%",
            overflowY: "auto",
          }}
        >
          <span
            style={{
              color: "rgba(255,255,255,0.5)",
              fontSize: 9,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            Participantes
          </span>
          {legend.map((item) => (
            <div
              key={item.sessionId}
              style={{ display: "flex", alignItems: "center", gap: 6 }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: item.color.stroke,
                  flexShrink: 0,
                }}
              />
              <span style={{ color: "white", fontSize: 9, whiteSpace: "nowrap" }}>
                {item.participantName}{" "}
                <span style={{ color: "rgba(255,255,255,0.4)" }}>
                  ({item.count})
                </span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AnimatedBubbleOverlay;
