import {
  assignDwellWeights,
  computeDensityGrid,
  getHeatmapRadius,
  resolveHeatScale,
} from "@/components/heatmap/densityHeatmap";

const peakCell = ({ grid, gw, cell }) => {
  let best = 0;
  for (let i = 1; i < grid.length; i += 1) if (grid[i] > grid[best]) best = i;
  return { x: (best % gw) * cell + cell / 2, y: Math.floor(best / gw) * cell + cell / 2 };
};

describe("computeDensityGrid", () => {
  it("places the peak where the gaze dwelled longest", () => {
    const points = [
      ...Array.from({ length: 50 }, () => ({ x: 300, y: 200, weight: 33 })),
      ...Array.from({ length: 5 }, () => ({ x: 100, y: 100, weight: 33 })),
    ];
    const density = computeDensityGrid(points, { width: 640, height: 360, radius: 50 });
    const peak = peakCell(density);
    expect(Math.abs(peak.x - 300)).toBeLessThanOrEqual(density.cell);
    expect(Math.abs(peak.y - 200)).toBeLessThanOrEqual(density.cell);
  });

  it("is proportional to dwell weight instead of saturating", () => {
    const at = (weight) =>
      computeDensityGrid([{ x: 100, y: 100, weight }], { width: 200, height: 200, radius: 40 }).max;
    expect(at(200) / at(100)).toBeCloseTo(2, 5);
  });

  it("ignores points outside the canvas instead of piling them on the edge", () => {
    const density = computeDensityGrid(
      [{ x: -20, y: 50 }, { x: 50, y: 500 }],
      { width: 200, height: 200, radius: 40 },
    );
    expect(density.max).toBe(0);
  });
});

describe("assignDwellWeights", () => {
  it("weights each sample by the time until the next one, capped at 100ms", () => {
    const weighted = assignDwellWeights([
      { timestamp: 0 },
      { timestamp: 33 },
      { timestamp: 66 },
      { timestamp: 1000 }, // lacuna (piscada / rosto perdido)
    ]);
    expect(weighted.map((p) => p.weight)).toEqual([33, 33, 100, 33]);
  });

  it("makes 60 Hz and 30 Hz recordings of the same dwell weigh the same", () => {
    const sum = (hz) =>
      assignDwellWeights(
        Array.from({ length: hz }, (_, i) => ({ timestamp: (i * 1000) / hz })),
      ).reduce((acc, p) => acc + p.weight, 0);
    expect(Math.abs(sum(60) - sum(30))).toBeLessThan(40);
  });
});

describe("getHeatmapRadius", () => {
  it("scales kernel radius proportionally with a minimum floor", () => {
    expect(getHeatmapRadius(1)).toBe(65);
    expect(getHeatmapRadius(0.1)).toBe(10);
  });
});

describe("resolveHeatScale", () => {
  it("uses 30% of the peak for short recordings", () => {
    expect(resolveHeatScale(500, 1)).toBeCloseTo(150);
  });

  it("caps the scale at 350ms of dwell per participant so long videos stay visible", () => {
    expect(resolveHeatScale(20000, 1)).toBe(350);
    expect(resolveHeatScale(20000, 3)).toBe(1050);
  });

  it("returns 0 without any density", () => {
    expect(resolveHeatScale(0, 2)).toBe(0);
  });
});
