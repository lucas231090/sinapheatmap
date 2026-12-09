import { Img, OffthreadVideo, Video } from "remotion";
import { memo } from "react";
import { getPresentedMediaStyle } from "@/utils/heatmapUtils";

const FRAME_STYLE = {
  position: "absolute",
  inset: 0,
  overflow: "hidden",
  backgroundColor: "#020617",
};

/**
 * Mídia de fundo da composição, no mesmo lugar e tamanho em que apareceu na
 * tela do participante (`mediaLayout`, em frações do quadro).
 */
export const BackgroundMedia = memo(function BackgroundMedia({
  img,
  type,
  durationInFrames,
  mediaLayout,
  imageDisplayMode,
  isExport = false,
}) {
  if (!img) return null;
  const mediaStyle = getPresentedMediaStyle(mediaLayout, imageDisplayMode);

  if (type === 1) {
    return (
      <div style={FRAME_STYLE}>
        {isExport ? (
          // Na renderização, OffthreadVideo extrai o frame exato via FFmpeg em vez
          // de fazer seek num <video> do Chromium a cada frame (lento e instável).
          <OffthreadVideo
            src={img}
            startFrom={0}
            endAt={durationInFrames}
            style={mediaStyle}
          />
        ) : (
          <Video
            src={img}
            startFrom={0}
            endAt={durationInFrames}
            crossOrigin="anonymous"
            style={mediaStyle}
          />
        )}
      </div>
    );
  }

  return (
    <div style={FRAME_STYLE}>
      {isExport ? (
        // Img segura a captura do frame até a imagem carregar (delayRender).
        <Img src={img} style={mediaStyle} alt="bg" />
      ) : (
        <img src={img} crossOrigin="anonymous" style={mediaStyle} alt="bg" />
      )}
    </div>
  );
});
