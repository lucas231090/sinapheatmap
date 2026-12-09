import { renderHook, act } from "@testing-library/react";
import { useCreateExperimentWizard } from "@/hooks/useCreateExperimentWizard";
import { uploadExperimentMedia } from "@/services/eyetrackingService";
import { isVideoSource } from "@/utils/eyetrackingExperimentWizard";

const notifyError = vi.fn();
const notifyInfo = vi.fn();
const notifySuccess = vi.fn();

vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ notifyError, notifyInfo, notifySuccess }),
}));
vi.mock("@/services/eyetrackingService", () => ({
  createExperiment: vi.fn(),
  uploadExperimentMedia: vi.fn(),
}));

const deferred = () => {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

const createSampleAndPiece = (result, url = "https://cdn.test/a.jpg") => {
  act(() => result.current.updateSampleDraft("name", "Amostra A"));
  act(() => {
    result.current.saveSampleDraft();
  });
  act(() => {
    result.current.updatePieceDraft("sourceType", "url");
    result.current.updatePieceDraft("sourceUrl", url);
  });
  let pieceId;
  act(() => {
    pieceId = result.current.savePieceDraft();
  });
  return pieceId;
};

describe("useCreateExperimentWizard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.URL.createObjectURL = vi.fn(() => "blob:preview-1");
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  it("does not apply a finished upload to a different piece draft", async () => {
    const { result } = renderHook(() => useCreateExperimentWizard());
    const pieceB = createSampleAndPiece(result, "https://cdn.test/b.jpg");

    const upload = deferred();
    uploadExperimentMedia.mockReturnValue(upload.promise);

    act(() => {
      result.current.handlePieceFileSelected({
        target: {
          files: [new File(["x"], "foto.png", { type: "image/png" })],
          value: "foto.png",
        },
      });
    });

    // Durante o envio, o pesquisador abre a peça B para editar
    act(() => result.current.selectPieceForEdit(pieceB));

    await act(async () => {
      upload.resolve({ mediaUrl: "/uploads/media/foto.png" });
      await upload.promise;
    });

    expect(result.current.pieceDraft.sourceUrl).toBe("https://cdn.test/b.jpg");
    expect(result.current.pieceDraft.fileName).toBe("");
    // O preview local abandonado é liberado
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview-1");
  });

  it("revokes the local preview URL when the media is removed", () => {
    const { result } = renderHook(() => useCreateExperimentWizard());
    uploadExperimentMedia.mockReturnValue(new Promise(() => {}));

    act(() => {
      result.current.handlePieceFileSelected({
        target: {
          files: [new File(["x"], "foto.png", { type: "image/png" })],
          value: "",
        },
      });
    });
    act(() => result.current.clearPieceMedia());

    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview-1");
    expect(result.current.isUploadingMedia).toBe(false);
  });

  it("rejects an exposure time below 1 second", () => {
    const { result } = renderHook(() => useCreateExperimentWizard());
    act(() => result.current.updateSampleDraft("name", "Amostra A"));
    act(() => {
      result.current.saveSampleDraft();
    });
    act(() => {
      result.current.updatePieceDraft("sourceType", "url");
      result.current.updatePieceDraft("sourceUrl", "https://cdn.test/a.jpg");
      result.current.updatePieceDraft("exposureSeconds", "0");
    });

    let saved;
    act(() => {
      saved = result.current.savePieceDraft();
    });

    expect(saved).toBeNull();
    expect(notifyError).toHaveBeenCalledWith(
      "O tempo de exposição deve ser de pelo menos 1 segundo.",
    );
    expect(result.current.experiment.pieces).toHaveLength(0);
  });

  it("does not move a piece being edited when a new sample is created", () => {
    const { result } = renderHook(() => useCreateExperimentWizard());
    const pieceId = createSampleAndPiece(result);
    const originalSampleId = result.current.experiment.samples[0].id;

    act(() => result.current.selectPieceForEdit(pieceId));
    act(() => result.current.updateSampleDraft("name", "Amostra B"));
    act(() => {
      result.current.saveSampleDraft();
    });

    expect(result.current.pieceDraft.sampleId).toBe(originalSampleId);
  });
});

describe("isVideoSource", () => {
  it("detects video URLs without a file name", () => {
    expect(isVideoSource({ sourceUrl: "https://cdn.test/clip.mp4" })).toBe(true);
    expect(isVideoSource({ sourceUrl: "https://cdn.test/clip.mp4?x=1" })).toBe(
      true,
    );
  });

  it("trusts the MIME type over words in the file name", () => {
    expect(
      isVideoSource({ fileName: "video-thumb.png", mimeType: "image/png" }),
    ).toBe(false);
    expect(isVideoSource({ mimeType: "video/webm" })).toBe(true);
    expect(isVideoSource({ sourceUrl: "https://cdn.test/a.jpg" })).toBe(false);
  });
});
