const VideoExportController = require("../../app/controllers/VideoExportController");
const { bundle } = require("@remotion/bundler");
const {
  renderMedia,
  selectComposition,
  makeCancelSignal,
} = require("@remotion/renderer");

jest.mock("@remotion/bundler");
jest.mock("@remotion/renderer");
jest.mock("fs", () => ({
  ...jest.requireActual("fs"),
  existsSync: jest.fn(() => true),
  mkdirSync: jest.fn(),
  unlink: jest.fn((path, cb) => cb(null)),
}));

describe("VideoExportController", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    makeCancelSignal.mockImplementation(() => ({
      cancelSignal: jest.fn(),
      cancel: jest.fn(),
    }));
  });

  // Espera a fila de renderização e as promessas em background assentarem
  const flush = async () => {
    for (let i = 0; i < 6; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  };

  it("should return 400 if coords or canvasSize are missing", async () => {
    const req = { body: {} };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await VideoExportController.export(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: "Parâmetros de rastreamento inválidos." });
  });

  it("should process valid payload and download file", async () => {
    const req = {
      body: {
        coords: [{ x: 10, y: 10, ts: 100 }],
        canvasSize: { width: 1920, height: 1080 },
        exposureSeconds: 5,
        mediaUrl: "video.mp4"
      },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      download: jest.fn((path, name, cb) => cb(null)),
    };

    bundle.mockResolvedValue("mocked-bundle-url");
    selectComposition.mockResolvedValue("mocked-composition");
    renderMedia.mockResolvedValue();

    await VideoExportController.export(req, res);

    expect(bundle).toHaveBeenCalledWith(
      expect.objectContaining({ enableCaching: false }),
    );
    expect(selectComposition).toHaveBeenCalled();
    expect(renderMedia).toHaveBeenCalled();
    expect(res.download).toHaveBeenCalled();
  });

  it("re-bundles when heatmap or remotion source files change", async () => {
    const fs = require("fs");
    const realStatSync = jest.requireActual("fs").statSync;
    const statSpy = jest.spyOn(fs, "statSync").mockImplementation((targetPath) => {
      const stat = realStatSync(targetPath);
      if (String(targetPath).endsWith("Root.jsx")) {
        return { ...stat, isDirectory: () => false, isFile: () => true, mtimeMs: stat.mtimeMs + 5000 };
      }
      return stat;
    });

    bundle.mockResolvedValue("mocked-rebuilt-bundle-url");
    selectComposition.mockResolvedValue("mocked-composition");
    renderMedia.mockResolvedValue();

    const req = {
      body: {
        coords: [{ x: 10, y: 10, timestamp: 100 }],
        canvasSize: { width: 1280, height: 720 },
        exposureSeconds: 5,
        mediaUrl: "image.png",
      },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      download: jest.fn((p, name, cb) => cb(null)),
    };

    try {
      await VideoExportController.export(req, res);
      expect(bundle).toHaveBeenCalledTimes(1);
      expect(selectComposition).toHaveBeenCalledWith(
        expect.objectContaining({ serveUrl: "mocked-rebuilt-bundle-url" }),
      );
    } finally {
      statSpy.mockRestore();
    }
  });

  it("should return 500 if remotion fails", async () => {
    const req = {
      body: {
        coords: [{ x: 10, y: 10, ts: 100 }],
        canvasSize: { width: 1920, height: 1080 },
      },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    selectComposition.mockRejectedValue(new Error("Remotion failed"));

    await VideoExportController.export(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: "Falha na renderização do vídeo.",
      details: "Remotion failed",
    });
  });

  it("supports async export jobs and rewrites internal media URLs to loopback with even dimensions", async () => {
    bundle.mockResolvedValue("mocked-bundle-url");
    selectComposition.mockResolvedValue({ id: "HeatmapExport" });
    renderMedia.mockImplementation(async ({ onProgress }) => {
      onProgress?.({ progress: 1 });
    });

    const startReq = {
      body: {
        coords: [{ x: 10, y: 10, timestamp: 100 }],
        canvasSize: { width: 959, height: 539 },
        exposureSeconds: 5,
        mediaUrl: "https://meu-site.com.br/api/uploads/media/teste.mp4",
        heatmapOnlyBubbles: true,
        fadeModeVisible: true,
        imageDisplayMode: "cover",
      },
    };
    const startRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await VideoExportController.startJob(startReq, startRes);

    expect(startRes.status).toHaveBeenCalledWith(202);
    const { jobId } = startRes.json.mock.calls[0][0];
    expect(jobId).toBeTruthy();

    // Aguarda a conclusão da renderização assíncrona em background
    await flush();

    const selectCall = selectComposition.mock.calls[0][0];
    expect(selectCall.inputProps.img).toMatch(
      /^http:\/\/127\.0\.0\.1:\d+\/uploads\/media\/teste\.mp4$/,
    );
    expect(selectCall.inputProps.heatmapData.canvasSize).toEqual({
      width: 958,
      height: 538,
    });
    expect(selectCall.inputProps.modes).toEqual({
      heatmap: true,
      bubbles: false,
      gazePlot: false,
      heatmapOnlyBubbles: true,
      fadeModeVisible: true,
    });
    expect(selectCall.inputProps.isExport).toBe(true);
    expect(selectCall.inputProps.exportFps).toBe(30);
    // Payload enxuto: só os campos usados pela composição
    expect(selectCall.inputProps.heatmapData.coords).toEqual([
      { x: 10, y: 10, timestamp: 100 },
    ]);
    expect(renderMedia.mock.calls[0][0]).toEqual(
      expect.objectContaining({ x264Preset: "veryfast" }),
    );

    const statusRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    await VideoExportController.getJobStatus({ params: { jobId } }, statusRes);
    expect(statusRes.status).toHaveBeenCalledWith(200);
    expect(statusRes.json).toHaveBeenCalledWith(
      expect.objectContaining({ jobId, status: "done", progress: 1 }),
    );

    const downloadRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      download: jest.fn((outputPath, name, cb) => cb(null)),
    };
    await VideoExportController.downloadJob(
      { params: { jobId } },
      downloadRes,
    );
    expect(downloadRes.download).toHaveBeenCalled();
  });

  it("cancels a running export job", async () => {
    const cancel = jest.fn();
    makeCancelSignal.mockImplementation(() => ({
      cancelSignal: jest.fn(),
      cancel,
    }));
    bundle.mockResolvedValue("mocked-bundle-url");
    selectComposition.mockResolvedValue({ id: "HeatmapExport" });
    let rejectRender;
    renderMedia.mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectRender = reject;
        }),
    );

    const startRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await VideoExportController.startJob(
      { body: { coords: [{ x: 1, y: 1 }], canvasSize: { width: 100, height: 100 } } },
      startRes,
    );
    const { jobId } = startRes.json.mock.calls[0][0];
    await flush();

    const cancelRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await VideoExportController.cancelJob({ params: { jobId } }, cancelRes);
    expect(cancel).toHaveBeenCalled();
    expect(cancelRes.json).toHaveBeenCalledWith({ jobId, status: "cancelled" });

    rejectRender(new Error("renderMedia() got cancelled"));
    await flush();

    const statusRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await VideoExportController.getJobStatus({ params: { jobId } }, statusRes);
    expect(statusRes.status).toHaveBeenCalledWith(404);
  });
});
