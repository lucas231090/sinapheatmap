import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { computeFixations } from "@/utils/heatmapUtils";
import {
  assignDwellWeights,
  getHeatmapRadius,
  renderDensityHeatmap,
} from "./densityHeatmap";

const orderByTime = (coords = []) =>
  [...coords].sort(
    (a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0),
  );

/**
 * Pontos do heatmap estático.
 * - Padrão: amostras ponderadas pelo tempo de permanência (sem interpolar sacadas).
 * - onlyFixations: centróides das fixações por sessão, pesando a duração.
 */
const buildStaticHeatPoints = (coords, coordsBySession, selectedSessionId, onlyFixations) => {
  const groups =
    selectedSessionId === "all" && Array.isArray(coordsBySession) && coordsBySession.length > 0
      ? coordsBySession.map((group) => group.coords || [])
      : [coords || []];

  return groups.flatMap((groupCoords) => {
    const ordered = orderByTime(groupCoords);
    if (onlyFixations) {
      return computeFixations(ordered).map((f) => ({
        x: f.x,
        y: f.y,
        weight: Math.max(1, f.durationMs),
      }));
    }
    return ordered.every((c) => Number.isFinite(Number(c.weight)))
      ? ordered
      : assignDwellWeights(ordered);
  });
};

const HeatmapRenderer = ({
  heatmapCanvasRef,
  canvasSize,
  coords,
  coordsBySession,
  selectedSessionId,
  radiusScale,
  disableInterpolation = false,
}) => {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const node = containerRef.current;
    if (heatmapCanvasRef) {
      if (typeof heatmapCanvasRef === "function") {
        heatmapCanvasRef(node);
      } else {
        heatmapCanvasRef.current = node;
      }
    }
    return () => {
      if (heatmapCanvasRef) {
        if (typeof heatmapCanvasRef === "function") {
          heatmapCanvasRef(null);
        } else {
          heatmapCanvasRef.current = null;
        }
      }
    };
  }, [heatmapCanvasRef]);

  const width = Math.round(Number(canvasSize?.width) || 0);
  const height = Math.round(Number(canvasSize?.height) || 0);

  const sessionCount =
    selectedSessionId === "all" && Array.isArray(coordsBySession) && coordsBySession.length > 0
      ? coordsBySession.length
      : 1;

  const heatPoints = useMemo(
    () =>
      buildStaticHeatPoints(
        coords,
        coordsBySession,
        selectedSessionId,
        disableInterpolation,
      ),
    [coords, coordsBySession, selectedSessionId, disableInterpolation],
  );

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;
    renderDensityHeatmap(canvas, heatPoints, {
      width,
      height,
      radius: getHeatmapRadius(radiusScale),
      sessionCount,
    });
  }, [heatPoints, width, height, radiusScale, sessionCount]);

  return (
    <div
      className="heatmapContainer"
      ref={containerRef}
      style={{
        width: `${canvasSize.width}px`,
        height: `${canvasSize.height}px`,
        position: "relative",
      }}
    >
      {width > 0 && height > 0 && heatPoints.length > 0 && (
        <canvas
          ref={canvasRef}
          className="heatmap-canvas"
          width={width}
          height={height}
          style={{ position: "absolute", top: 0, left: 0 }}
        />
      )}
    </div>
  );
};

export default HeatmapRenderer;
