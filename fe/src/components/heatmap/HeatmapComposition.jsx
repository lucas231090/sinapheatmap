import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useCurrentFrame, useVideoConfig, AbsoluteFill } from "remotion";
import AnimatedBubbleOverlay from "./AnimatedBubbleOverlay";
import AnimatedGazePlotOverlay from "./AnimatedGazePlotOverlay";
import { BackgroundMedia } from "./BackgroundMedia";
import { useHeatmapSessionData } from "./useHeatmapSessionData";
import { createHoverStore, getSurfaceHandlers } from "./hover/hoverStore";
import {
  computeDensityGrid,
  getHeatmapRadius,
  renderDensityHeatmap,
  resolveHeatScale,
} from "./densityHeatmap";

export const HeatmapComposition = ({
  heatmapData,
  img,
  type,
  modes,
  coordsBySession,
  selectedSessionId,
  imageDisplayMode,
  isExport = false,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();

  const heatmapCanvasRef = useRef(null);
  const gazeCanvasRef = useRef(null);

  const canvasSize = heatmapData.canvasSize || { width: 1280, height: 720 };
  const canvasWidth = Math.round(Number(canvasSize.width) || 1280);
  const canvasHeight = Math.round(Number(canvasSize.height) || 720);

  // Hover compartilhado no modo vídeo (desativado na exportação headless no backend)
  const [hoverStore] = useState(createHoverStore);
  const hoverSurfaceHandlers = useMemo(
    () => (isExport ? {} : getSurfaceHandlers(hoverStore)),
    [hoverStore, isExport],
  );
  const hoverSurfaceRef = useCallback(
    (element) => {
      if (element && !isExport) {
        hoverStore.setSurface(element, {
          width: canvasWidth,
          height: canvasHeight,
        });
      }
    },
    [hoverStore, canvasWidth, canvasHeight, isExport],
  );

  const activeModes = useMemo(
    () => ({
      heatmap: modes?.heatmap ?? true,
      bubbles: modes?.bubbles ?? false,
      gazePlot: modes?.gazePlot ?? false,
      heatmapOnlyBubbles: modes?.heatmapOnlyBubbles ?? false,
      fadeModeVisible: modes?.fadeModeVisible ?? false,
    }),
    [
      modes?.heatmap,
      modes?.bubbles,
      modes?.gazePlot,
      modes?.heatmapOnlyBubbles,
      modes?.fadeModeVisible,
    ],
  );

  // Tempo atual do vídeo em milissegundos
  const currentTimeMs = (frame / fps) * 1000;

  const {
    sessionData,
    totalPointsAllSessions,
    expectedDurationMs,
    sessionCurrentCoords,
  } = useHeatmapSessionData({
    heatmapData,
    coordsBySession,
    selectedSessionId,
    activeModes,
    currentTimeMs,
  });

  // Visualização concluída após último ponto + 1s de folga
  const isComplete =
    expectedDurationMs > 0 && currentTimeMs > expectedDurationMs + 1000;

  const heatmapVisibleNow = activeModes.heatmap && !isComplete;
  const heatmapRadius = getHeatmapRadius(heatmapData.radiusScale);

  // Escala fixa durante todo o vídeo, calculada sobre a densidade final (todas
  // as amostras). Assim o calor de uma área só cresce com o tempo e nunca
  // "esfria" porque outra área ficou mais quente. No modo Fade, a escala
  // acompanha a janela de 3 s (é o próprio objetivo desse modo).
  const timelineScale = useMemo(() => {
    if (!activeModes.heatmap || activeModes.fadeModeVisible) return 0;
    const allPoints = [];
    sessionData.forEach((group) => {
      for (const pt of group.heatPoints) allPoints.push(pt);
    });
    const { max } = computeDensityGrid(allPoints, {
      width: canvasWidth,
      height: canvasHeight,
      radius: heatmapRadius,
    });
    return resolveHeatScale(max, sessionData.length);
  }, [
    sessionData,
    activeModes.heatmap,
    activeModes.fadeModeVisible,
    canvasWidth,
    canvasHeight,
    heatmapRadius,
  ]);

  // Desenha a densidade de atenção acumulada até o frame atual. useLayoutEffect
  // garante que o canvas esteja pronto antes da captura do frame na exportação.
  useLayoutEffect(() => {
    const canvas = heatmapCanvasRef.current;
    if (!canvas || !heatmapVisibleNow) return;

    const points = [];
    sessionCurrentCoords.forEach((group) => {
      for (const pt of group.currentCoords) points.push(pt);
    });

    renderDensityHeatmap(canvas, points, {
      width: canvasWidth,
      height: canvasHeight,
      radius: heatmapRadius,
      normalizeMax: timelineScale > 0 ? timelineScale : undefined,
      sessionCount: sessionCurrentCoords.length,
    });
  }, [
    sessionCurrentCoords,
    heatmapVisibleNow,
    canvasWidth,
    canvasHeight,
    heatmapRadius,
    timelineScale,
  ]);

  // Desenha o indicador do olhar atual sincronizado com o tempo do vídeo
  useLayoutEffect(() => {
    if (!activeModes.heatmap) return;
    const canvas = gazeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!isComplete) {
      sessionCurrentCoords.forEach((group) => {
        if (group.totalPoints === 0 || group.latestIdx < 0) return;
        const prev = group.interpolated[group.latestIdx];
        if (!prev) return;
        const nextIdx = Math.min(group.latestIdx + 1, group.totalPoints - 1);
        const next = group.interpolated[nextIdx];

        let x = prev.x;
        let y = prev.y;

        if (next && next !== prev && next.timestamp > prev.timestamp) {
          const timeDiff = next.timestamp - prev.timestamp;
          const timePassed = currentTimeMs - prev.timestamp;
          const frac = Math.max(0, Math.min(1, timePassed / timeDiff));

          x = prev.x + (next.x - prev.x) * frac;
          y = prev.y + (next.y - prev.y) * frac;
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, 2 * Math.PI);
        ctx.fillStyle = group.color ? group.color.fill : "rgba(255, 0, 0, 0.5)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = group.color ? group.color.stroke : "#fff";
        ctx.stroke();
        ctx.shadowColor = group.color
          ? group.color.stroke
          : "rgba(255, 0, 0, 0.8)";
        ctx.shadowBlur = 10;
        ctx.restore();
      });
    }
  }, [
    currentTimeMs,
    isComplete,
    sessionCurrentCoords,
    activeModes.heatmap,
  ]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#020617" }}>
      <div
        ref={hoverSurfaceRef}
        {...hoverSurfaceHandlers}
        style={{
          width: `${canvasWidth}px`,
          height: `${canvasHeight}px`,
          position: "relative",
          margin: "0 auto",
        }}
      >
        <BackgroundMedia
          img={img}
          type={type}
          durationInFrames={durationInFrames}
          mediaLayout={heatmapData.mediaLayout}
          imageDisplayMode={imageDisplayMode}
          isExport={isExport}
        />

        {/* Canvas da densidade de atenção */}
        {heatmapVisibleNow && totalPointsAllSessions > 0 && (
          <canvas
            ref={heatmapCanvasRef}
            className="heatmap-canvas"
            width={canvasWidth}
            height={canvasHeight}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              pointerEvents: "none",
              zIndex: 5,
            }}
          />
        )}

        {/* Indicador do olhar em tempo real */}
        {activeModes.heatmap && !isComplete && (
          <canvas
            ref={gazeCanvasRef}
            className="gaze-canvas"
            width={canvasWidth}
            height={canvasHeight}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              pointerEvents: "none",
              zIndex: 10,
            }}
          />
        )}

        {/* Overlays vetoriais (Bolhas e Gaze Plot com suporte a hover no modo vídeo) */}
        {!isComplete && (
          <div
            className="custom-svg-overlays-container"
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              zIndex: 15,
            }}
          >
            {activeModes.bubbles && (
              <AnimatedBubbleOverlay
                canvasSize={{ width: canvasWidth, height: canvasHeight }}
                coords={heatmapData.coords}
                coordsBySession={coordsBySession}
                selectedSessionId={selectedSessionId}
                currentTimeMs={currentTimeMs}
                fadeModeVisible={activeModes.fadeModeVisible}
                hoverStore={isExport ? null : hoverStore}
                interactive={!isExport && activeModes.bubbles}
              />
            )}

            {activeModes.gazePlot && (
              <AnimatedGazePlotOverlay
                canvasSize={{ width: canvasWidth, height: canvasHeight }}
                coords={heatmapData.coords}
                coordsBySession={coordsBySession}
                selectedSessionId={selectedSessionId}
                currentTimeMs={currentTimeMs}
                fadeModeVisible={activeModes.fadeModeVisible}
                hoverStore={isExport ? null : hoverStore}
                interactive={!isExport && activeModes.gazePlot}
              />
            )}
          </div>
        )}

        {isComplete ? (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 p-5 bg-black/70 text-white rounded-lg text-2xl text-center z-30">
            <strong>Vídeo completo!</strong>
            <br />
            {`Visualização de ${totalPointsAllSessions} pontos concluída.`}
          </div>
        ) : (
          <div className="absolute bottom-5 right-5 px-2.5 py-1 text-sm font-mono bg-black/50 text-white rounded z-20 pointer-events-none">
            <span>
              Tempo: {(currentTimeMs / 1000).toFixed(1)}s | Frame: {frame} |
              Pontos:{" "}
              {sessionCurrentCoords.reduce(
                (acc, g) => acc + g.currentCoords.length,
                0,
              )}{" "}
              / {totalPointsAllSessions}
            </span>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
