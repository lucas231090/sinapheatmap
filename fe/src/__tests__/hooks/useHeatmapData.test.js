import { renderHook, waitFor } from "@testing-library/react";
import { useHeatmapData } from "@/hooks/useHeatmapData";
import {
  getExperimentById,
  getExperimentSessions,
} from "@/services/eyetrackingService";

vi.mock("@/services/eyetrackingService", () => ({
  getExperimentById: vi.fn(),
  getExperimentSessions: vi.fn(),
}));

vi.mock("@/services/api", () => ({
  getPublicMediaUrl: (url) => url,
}));

// Tela do participante 2000×1000; mídia natural 500×400.
const SCREEN = { screen_width: 2000, screen_height: 1000 };
const MEDIA = { media_width: 500, media_height: 400 };

const sample = (timestamp, media_x, media_y) => ({
  timestamp,
  media_x,
  media_y,
  normalized_x: 0.5,
  normalized_y: 0.5,
  ...SCREEN,
  ...MEDIA,
});

const buildExperiment = (imageDisplayMode) => ({
  jsonData: {
    samples: [{ id: "s1" }],
    pieces: [
      {
        id: "p1",
        sampleId: "s1",
        previewKind: "image",
        imageDisplayMode,
      },
    ],
  },
});

const buildSessions = (coords) => [
  {
    sessao_id: "sess-1",
    amostras: [{ id: "s1", pecas: [{ id: "p1", dados_eyetracking: coords }] }],
  },
];

const renderWith = async (imageDisplayMode, coords) => {
  getExperimentById.mockResolvedValue(buildExperiment(imageDisplayMode));
  getExperimentSessions.mockResolvedValue(buildSessions(coords));
  const { result } = renderHook(() => useHeatmapData("exp-1"));
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  return result.current;
};

describe("useHeatmapData: layout da exposição", () => {
  beforeEach(() => {
    // Janela grande o bastante para não reduzir o quadro (escala 1).
    window.innerWidth = 1600;
    window.innerHeight = 1200;
  });

  it("reproduz a tela do participante no modo tamanho original", async () => {
    const data = await renderWith("original", [
      sample(0, 0.5, 0.5),
      sample(16, 0.5, 0.5),
      // Olhar no fundo da tela, fora da mídia: continua no heatmap.
      sample(32, -1, 0.5),
    ]);

    // Quadro de 1280 px com a proporção da tela (2000×1000).
    expect(data.canvasSize).toEqual({ width: 1280, height: 640 });
    // Mídia 500×400 centralizada na tela 2000×1000.
    expect(data.mediaLayout).toEqual({
      left: 0.375,
      top: 0.3,
      width: 0.25,
      height: 0.4,
    });
    // Centro da mídia = centro do quadro.
    expect(data.coords[0]).toMatchObject({ x: 640, y: 320 });
    // 1 largura de mídia à esquerda: 1280 × (0,375 − 0,25) = 160.
    expect(data.coords[2]).toMatchObject({ x: 160, y: 320 });
  });

  it("ignora as dimensões gravadas antes de a mídia carregar", async () => {
    // Primeira amostra: <img> ainda sem tamanho natural, com o tamanho da tela.
    const beforeLoad = {
      ...sample(0, 0.1, 0.1),
      media_width: 2000,
      media_height: 1000,
      normalized_x: 0.5,
      normalized_y: 0.5,
    };
    const data = await renderWith("original", [
      beforeLoad,
      sample(16, 0.5, 0.5),
      sample(32, 0.5, 0.5),
    ]);

    // Vale o tamanho da maioria das amostras (500×400), e não o da primeira.
    expect(data.mediaLayout).toEqual({
      left: 0.375,
      top: 0.3,
      width: 0.25,
      height: 0.4,
    });
    // A amostra antiga é reconstruída pela posição na tela (centro).
    expect(data.coords[0]).toMatchObject({ x: 640, y: 320 });
  });

  it("descarta olhares na parte cortada no modo preencher", async () => {
    const data = await renderWith("cover", [
      sample(0, 0.5, 0.5),
      sample(16, 0.5, 0.5),
      // Topo da mídia: no modo preencher a mídia (2000×1600) passa da tela.
      sample(32, 0.5, 0.05),
    ]);

    expect(data.mediaLayout).toEqual({
      left: 0,
      top: -0.3,
      width: 1,
      height: 1.6,
    });
    expect(data.coords).toHaveLength(2);
    expect(data.coords[0]).toMatchObject({ x: 640, y: 320 });
  });
});
