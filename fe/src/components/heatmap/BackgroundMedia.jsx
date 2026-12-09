import { Img, OffthreadVideo, Video } from "remotion";
import { memo } from "react";

export const BackgroundMedia = memo(function BackgroundMedia({
  img,
  type,
  durationInFrames,
  isExport = false,
}) {
  if (img && type === 1) {
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: "#020617",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {isExport ? (
          // Na renderização, OffthreadVideo extrai o frame exato via FFmpeg em vez
          // de fazer seek num <video> do Chromium a cada frame (lento e instável).
          <OffthreadVideo
            src={img}
            startFrom={0}
            endAt={durationInFrames}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        ) : (
          <Video
            src={img}
            startFrom={0}
            endAt={durationInFrames}
            crossOrigin="anonymous"
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        )}
      </div>
    );
  }
  if (img) {
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: "#020617",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {isExport ? (
          // Img segura a captura do frame até a imagem carregar (delayRender).
          <Img
            src={img}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
            alt="bg"
          />
        ) : (
          <img
            src={img}
            crossOrigin="anonymous"
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
            alt="bg"
          />
        )}
      </div>
    );
  }
  return null;
});
