import { Composition } from "remotion";
import { HeatmapComposition } from "@/components/heatmap/HeatmapComposition";

const toEvenDimension = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  const safe = Number.isFinite(parsed) && parsed >= 2 ? parsed : fallback;
  return Math.max(2, Math.floor(safe / 2) * 2);
};

export const RemotionRoot = () => {
  return (
    <>
      <Composition
        id="HeatmapExport"
        component={HeatmapComposition}
        durationInFrames={150}
        fps={60}
        width={1280}
        height={720}
        defaultProps={{
          heatmapData: {
            coords: [],
            canvasSize: { width: 1280, height: 720 },
            captureFps: 60,
            durationMs: 2500,
            exposureSeconds: 10,
            radiusScale: 1,
          },
          img: "",
          type: 0,
          modes: {
            heatmap: true,
            bubbles: false,
            gazePlot: false,
            heatmapOnlyBubbles: false,
            fadeModeVisible: false,
          },
          coordsBySession: [],
          selectedSessionId: "all",
          imageDisplayMode: "original",
          isExport: true,
          exportFps: 30,
        }}
        calculateMetadata={({ props }) => {
          // 30 fps por padrão na exportação: metade dos frames de 60 fps, e o
          // olhar é amostrado pela webcam a ~30 Hz, então não se perde informação.
          const requestedFps = Number(props.exportFps);
          const fps =
            Number.isFinite(requestedFps) && requestedFps >= 10 && requestedFps <= 60
              ? Math.round(requestedFps)
              : 30;
          const heatmapData = props.heatmapData || {};
          const parsedExposureSeconds =
            Number.parseFloat(heatmapData.exposureSeconds) > 0
              ? Number.parseFloat(heatmapData.exposureSeconds)
              : 10;
          const parsedDurationMs = Number(heatmapData.durationMs);
          const effectiveDurationMs =
            Number.isFinite(parsedDurationMs) && parsedDurationMs > 0
              ? parsedDurationMs
              : parsedExposureSeconds * 1000;

          const totalFrames = Math.max(
            Math.ceil((effectiveDurationMs / 1000) * fps) + fps,
            150,
          );

          const width = toEvenDimension(heatmapData.canvasSize?.width, 1280);
          const height = toEvenDimension(heatmapData.canvasSize?.height, 720);

          return {
            durationInFrames: totalFrames,
            fps,
            width,
            height,
            props: {
              ...props,
              isExport: true,
              heatmapData: {
                ...heatmapData,
                canvasSize: { width, height },
              },
            },
          };
        }}
      />
    </>
  );
};
