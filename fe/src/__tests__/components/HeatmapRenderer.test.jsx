import React from "react";
import { render, waitFor } from "@testing-library/react";
import HeatmapRenderer from "@/components/heatmap/HeatmapRenderer";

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

describe("HeatmapRenderer", () => {
  beforeEach(() => mockRender.mockClear());

  it("renders the density heatmap when data is available", async () => {
    const { container } = render(
      <HeatmapRenderer
        heatmapCanvasRef={{ current: null }}
        canvasSize={{ width: 200, height: 100 }}
        coords={[{ x: 10, y: 20, timestamp: 0 }]}
        radiusScale={1}
      />,
    );

    await waitFor(() => expect(mockRender).toHaveBeenCalled());
    expect(container.querySelector("canvas.heatmap-canvas")).not.toBeNull();
    expect(mockRender.mock.calls.at(-1)[1]).toMatchObject({
      width: 200,
      height: 100,
      radius: 50,
    });
  });

  it("uses fixation centroids weighted by duration in fixation mode", async () => {
    const coords = Array.from({ length: 20 }, (_, i) => ({
      x: 100 + (i % 2),
      y: 50,
      timestamp: i * 20,
    }));
    render(
      <HeatmapRenderer
        heatmapCanvasRef={{ current: null }}
        canvasSize={{ width: 200, height: 100 }}
        coords={coords}
        radiusScale={1}
        disableInterpolation
      />,
    );

    await waitFor(() => expect(mockRender).toHaveBeenCalled());
    const points = mockRender.mock.calls.at(-1)[0];
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ x: 101, y: 50, weight: 380 });
  });
});
