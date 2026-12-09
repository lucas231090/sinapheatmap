import {
  calculatePresentationLayout,
  getPresentedMediaStyle,
} from "@/utils/heatmapUtils";

describe("calculatePresentationLayout", () => {
  it("mantém o tamanho natural, centralizado, no modo original", () => {
    expect(calculatePresentationLayout(1920, 1080, 640, 480, "original")).toEqual(
      { width: 640, height: 480, left: 640, top: 300 },
    );
  });

  it("reduz a mídia que não cabe na tela no modo original", () => {
    const layout = calculatePresentationLayout(1000, 500, 2000, 2000, "original");
    expect(layout).toEqual({ width: 500, height: 500, left: 250, top: 0 });
  });

  it("cobre a tela inteira e corta o excesso no modo preencher", () => {
    const layout = calculatePresentationLayout(1000, 500, 400, 400, "cover");
    expect(layout).toEqual({ width: 1000, height: 1000, left: 0, top: -250 });
  });

  it("usa a tela inteira sem dimensões da mídia", () => {
    expect(calculatePresentationLayout(800, 600, 0, 0)).toEqual({
      width: 800,
      height: 600,
      left: 0,
      top: 0,
    });
  });
});

describe("getPresentedMediaStyle", () => {
  it("posiciona a mídia em porcentagem do quadro", () => {
    expect(
      getPresentedMediaStyle({ left: 0.25, top: 0.1, width: 0.5, height: 0.8 }),
    ).toMatchObject({
      position: "absolute",
      left: "25%",
      top: "10%",
      width: "50%",
      height: "80%",
    });
  });

  it("cai no object-fit do modo quando não há layout", () => {
    expect(getPresentedMediaStyle(null, "cover").objectFit).toBe("cover");
    expect(getPresentedMediaStyle(null, "original").objectFit).toBe("contain");
  });
});
