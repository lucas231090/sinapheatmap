import React from "react";
import { render, screen } from "@testing-library/react";
import { HeatmapComposition } from "@/components/heatmap/HeatmapComposition";
import { useCurrentFrame, useVideoConfig } from "remotion";

const mockRender = vi.fn();

vi.mock("@/components/heatmap/densityHeatmap", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    renderDensityHeatmap: (canvas, points, options) => {
      mockRender(points, options);
      return null;
    },
  };
});

vi.mock("remotion", async () => ({
  AbsoluteFill: ({ children }) => <div>{children}</div>,
  Video: () => <div data-testid="video" />,
  OffthreadVideo: () => <div data-testid="offthread-video" />,
  Img: () => <div data-testid="img" />,
  useCurrentFrame: vi.fn(),
  useVideoConfig: vi.fn(),
}));

describe("HeatmapComposition", () => {
  beforeEach(() => {
    mockRender.mockClear();
  });

  it("shows completion message when finished", () => {
    useCurrentFrame.mockReturnValue(200);
    useVideoConfig.mockReturnValue({ durationInFrames: 300, fps: 60 });

    const heatmapData = {
      coords: [
        { x: 10, y: 20, timestamp: 0 },
        { x: 30, y: 40, timestamp: 100 },
      ],
      canvasSize: { width: 200, height: 100 },
      radiusScale: 1,
      exposureSeconds: 1,
      durationMs: 1000,
    };

    render(<HeatmapComposition heatmapData={heatmapData} img="" type={0} />);

    expect(screen.getByText(/v.deo completo/i)).toBeInTheDocument();
  });

  it("synchronizes single-person heatmap points progressively as frames advance", () => {
    useVideoConfig.mockReturnValue({ durationInFrames: 300, fps: 60 });

    const heatmapData = {
      coords: [
        { x: 150, y: 80, timestamp: 1000 },
        { x: 20, y: 20, timestamp: 0 },
        { x: 80, y: 40, timestamp: 500 },
      ],
      canvasSize: { width: 200, height: 100 },
      radiusScale: 1,
      exposureSeconds: 3,
      durationMs: 3000,
    };

    // Frame 0 => 0ms (apenas ponto em t=0)
    useCurrentFrame.mockReturnValue(0);
    const { rerender } = render(
      <HeatmapComposition
        heatmapData={heatmapData}
        img=""
        type={0}
        selectedSessionId="single-session"
      />,
    );

    const firstCall = mockRender.mock.calls.at(-1)?.[0];
    expect(firstCall.length).toBe(1);
    expect(firstCall[0]).toMatchObject({ x: 20, y: 20 });

    // Frame 60 => 1000ms (todos os pontos até 1000ms)
    useCurrentFrame.mockReturnValue(60);
    rerender(
      <HeatmapComposition
        heatmapData={heatmapData}
        img=""
        type={0}
        selectedSessionId="single-session"
      />,
    );

    // Sem pontos sintéticos de interpolação: apenas as 3 amostras reais
    const secondCall = mockRender.mock.calls.at(-1)?.[0];
    expect(secondCall).toHaveLength(3);
    expect(secondCall.at(-1)).toMatchObject({ x: 150, y: 80 });
    // Cada amostra pesa o tempo de permanência (ms até a próxima, máx. 100 ms)
    expect(secondCall.every((p) => p.weight > 0 && p.weight <= 100)).toBe(true);
  });

  it("keeps a fixed heat scale over time so earlier areas never cool down", () => {
    useVideoConfig.mockReturnValue({ durationInFrames: 300, fps: 60 });
    const heatmapData = {
      coords: [
        { x: 40, y: 40, timestamp: 0 },
        { x: 40, y: 40, timestamp: 50 },
        { x: 160, y: 60, timestamp: 1000 },
        { x: 160, y: 60, timestamp: 1050 },
        { x: 160, y: 60, timestamp: 1100 },
      ],
      canvasSize: { width: 200, height: 100 },
      radiusScale: 1,
      durationMs: 3000,
    };

    useCurrentFrame.mockReturnValue(10);
    const { rerender } = render(
      <HeatmapComposition heatmapData={heatmapData} img="" type={0} />,
    );
    const early = mockRender.mock.calls.at(-1)[1].normalizeMax;

    useCurrentFrame.mockReturnValue(120);
    rerender(<HeatmapComposition heatmapData={heatmapData} img="" type={0} />);
    const late = mockRender.mock.calls.at(-1)[1].normalizeMax;

    expect(early).toBeGreaterThan(0);
    expect(late).toBe(early);
  });

  it("follows the 3s window scale only in fade mode", () => {
    useVideoConfig.mockReturnValue({ durationInFrames: 300, fps: 60 });
    useCurrentFrame.mockReturnValue(30);
    render(
      <HeatmapComposition
        heatmapData={{
          coords: [{ x: 40, y: 40, timestamp: 0 }],
          canvasSize: { width: 200, height: 100 },
          durationMs: 3000,
        }}
        img=""
        type={0}
        modes={{ heatmap: true, fadeModeVisible: true }}
      />,
    );
    expect(mockRender.mock.calls.at(-1)[1].normalizeMax).toBeUndefined();
  });

  it("uses OffthreadVideo only when exporting", () => {
    useCurrentFrame.mockReturnValue(0);
    useVideoConfig.mockReturnValue({ durationInFrames: 300, fps: 30 });
    const heatmapData = {
      coords: [{ x: 10, y: 10, timestamp: 0 }],
      canvasSize: { width: 200, height: 100 },
      durationMs: 3000,
    };

    const { rerender } = render(
      <HeatmapComposition heatmapData={heatmapData} img="/v.mp4" type={1} />,
    );
    expect(screen.getByTestId("video")).toBeInTheDocument();

    rerender(
      <HeatmapComposition
        heatmapData={heatmapData}
        img="/v.mp4"
        type={1}
        isExport
      />,
    );
    expect(screen.getByTestId("offthread-video")).toBeInTheDocument();
  });
});
