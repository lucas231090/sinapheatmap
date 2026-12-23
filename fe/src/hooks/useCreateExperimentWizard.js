import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useNotifications } from "@/hooks/useNotifications";
import { getApiErrorMessage } from "@/services/api";
import {
  createExperiment,
  uploadExperimentMedia,
} from "@/services/eyetrackingService";
import {
  buildExperimentPayload,
  canAdvanceFromAssets,
  createEmptyExperimentState,
  createEmptyPieceDraft,
  createEmptySampleDraft,
  extractVideoDurationSeconds,
  isVideoSource,
  moveItem,
  reorderPiecesWithinSample,
} from "@/utils/eyetrackingExperimentWizard";

export function useCreateExperimentWizard() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const { notifyError, notifyInfo, notifySuccess } = useNotifications();

  const [activeStep, setActiveStep] = useState(1);
  const [experiment, setExperiment] = useState(() =>
    createEmptyExperimentState(),
  );
  const [sampleDraft, setSampleDraft] = useState(() =>
    createEmptySampleDraft(),
  );
  const [pieceDraft, setPieceDraft] = useState(() => createEmptyPieceDraft());
  const [selectedSampleId, setSelectedSampleId] = useState(null);
  const [selectedPieceId, setSelectedPieceId] = useState(null);
  const [organizationSampleId, setOrganizationSampleId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [submissionError, setSubmissionError] = useState("");

  // Identifica o rascunho de peça atual. Uploads e detecções assíncronas guardam
  // o token do início e descartam o resultado se o rascunho mudou nesse meio
  // tempo (ex.: o pesquisador abriu outra peça durante o envio).
  const draftTokenRef = useRef(0);
  // Object URL (blob:) do preview local do rascunho atual, para ser liberado.
  const previewBlobUrlRef = useRef(null);
  // Última URL cuja duração já foi detectada: evita sobrescrever a exposição
  // ajustada pelo pesquisador a cada vez que o campo perde o foco.
  const lastDetectedUrlRef = useRef("");

  const releasePreviewBlob = useCallback(() => {
    if (previewBlobUrlRef.current) {
      URL.revokeObjectURL(previewBlobUrlRef.current);
      previewBlobUrlRef.current = null;
    }
  }, []);

  // Chamado sempre que o rascunho de peça é trocado por outro.
  const invalidatePieceDraft = useCallback(
    (nextSourceUrl = "") => {
      draftTokenRef.current += 1;
      releasePreviewBlob();
      lastDetectedUrlRef.current = (nextSourceUrl || "").trim();
      setIsUploadingMedia(false);
    },
    [releasePreviewBlob],
  );

  useEffect(
    () => () => {
      draftTokenRef.current += 1;
      releasePreviewBlob();
    },
    [releasePreviewBlob],
  );

  const selectedOrganizationPieces = useMemo(() => {
    if (!organizationSampleId) {
      return [];
    }

    return experiment.pieces.filter(
      (piece) => piece.sampleId === organizationSampleId,
    );
  }, [experiment.pieces, organizationSampleId]);

  const selectedSample = useMemo(
    () =>
      experiment.samples.find((sample) => sample.id === selectedSampleId) ||
      null,
    [experiment.samples, selectedSampleId],
  );

  const selectedPiece = useMemo(
    () =>
      experiment.pieces.find((piece) => piece.id === selectedPieceId) || null,
    [experiment.pieces, selectedPieceId],
  );

  const resetWizard = useCallback(() => {
    const initialState = createEmptyExperimentState();
    setExperiment(initialState);
    setSampleDraft(createEmptySampleDraft());
    setPieceDraft(createEmptyPieceDraft());
    setSelectedSampleId(null);
    setSelectedPieceId(null);
    setOrganizationSampleId(null);
    setActiveStep(1);
    setSubmissionError("");
    setIsSubmitting(false);
    notifyInfo("Formulário reiniciado.");
  }, [notifyInfo]);

  const updateBasicField = useCallback((field, value) => {
    setExperiment((current) => ({
      ...current,
      basic: {
        ...current.basic,
        [field]: value,
      },
    }));
  }, []);

  const updateOrganizationField = useCallback((field, value) => {
    setExperiment((current) => ({
      ...current,
      organization: {
        ...current.organization,
        [field]: value,
      },
    }));
  }, []);

  const updateSamplePieceRandomization = useCallback(
    (sampleId, shouldRandomize) => {
      if (!sampleId) return;
      setExperiment((current) => ({
        ...current,
        organization: {
          ...current.organization,
          randomizePiecesBySample: {
            ...(current.organization.randomizePiecesBySample || {}),
            [sampleId]: Boolean(shouldRandomize),
          },
        },
      }));
    },
    [],
  );

  const updateSampleDraft = useCallback((field, value) => {
    setSampleDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }, []);

  const clearSampleDraft = useCallback(() => {
    setSampleDraft(createEmptySampleDraft());
    setSelectedSampleId(null);
  }, []);

  const selectSampleForEdit = useCallback(
    (sampleId) => {
      const sample = experiment.samples.find((item) => item.id === sampleId);

      if (!sample) {
        return;
      }

      setSelectedSampleId(sampleId);
      setSampleDraft({ ...sample });
    },
    [experiment.samples],
  );

  const saveSampleDraft = useCallback(() => {
      if (!sampleDraft.name.trim()) {
        notifyError("Informe o nome da amostra.");
        return null;
      }

      const isEditing = Boolean(selectedSampleId);
      const sampleId =
        selectedSampleId || sampleDraft.id || crypto.randomUUID();
      const normalizedSample = {
        id: sampleId,
        name: sampleDraft.name.trim(),
        description: sampleDraft.description.trim(),
      };

      setExperiment((current) => {
        const exists = current.samples.some((sample) => sample.id === sampleId);

        return {
          ...current,
          samples: exists
            ? current.samples.map((sample) =>
                sample.id === sampleId ? normalizedSample : sample,
              )
            : [...current.samples, normalizedSample],
        };
      });

      if (!organizationSampleId) {
        setOrganizationSampleId(sampleId);
      }

      // Ao criar uma nova amostra, vincula automaticamente o formulário de peças a ela
      // (exceto se uma peça existente estiver em edição: ela não deve mudar de amostra)
      if (!isEditing && !selectedPieceId) {
        setPieceDraft((current) => ({
          ...current,
          sampleId,
        }));
      }

      setSelectedSampleId(null);
      setSampleDraft(createEmptySampleDraft());
      notifySuccess(
        isEditing
          ? "Amostra atualizada com sucesso."
          : "Amostra adicionada! Agora vincule peças a ela.",
      );

      return sampleId;
    }, [
      notifyError,
      notifySuccess,
      organizationSampleId,
      sampleDraft,
      selectedPieceId,
      selectedSampleId,
    ]);

  const deleteSample = useCallback(
    (sampleId) => {
      setExperiment((current) => {
        const nextSamples = current.samples.filter(
          (sample) => sample.id !== sampleId,
        );
        const nextPieces = current.pieces.filter(
          (piece) => piece.sampleId !== sampleId,
        );
        return {
          ...current,
          samples: nextSamples,
          pieces: nextPieces,
        };
      });

      setSelectedSampleId((currentSelected) =>
        currentSelected === sampleId ? null : currentSelected,
      );
      setOrganizationSampleId((currentOrganization) =>
        currentOrganization === sampleId ? null : currentOrganization,
      );
      if (pieceDraft.sampleId === sampleId) {
        invalidatePieceDraft();
        setPieceDraft(createEmptyPieceDraft(""));
      }

      if (selectedSampleId === sampleId) {
        setSampleDraft(createEmptySampleDraft());
      }

      if (selectedPiece && selectedPiece.sampleId === sampleId) {
        invalidatePieceDraft();
        setPieceDraft(createEmptyPieceDraft());
        setSelectedPieceId(null);
      }
    },
    [invalidatePieceDraft, pieceDraft.sampleId, selectedPiece, selectedSampleId],
  );

  const updatePieceDraft = useCallback((field, value) => {
    setPieceDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }, []);

  const handlePieceFileSelected = useCallback(
    (event) => {
      const selectedFile = event.target.files?.[0];

      if (!selectedFile) {
        return;
      }

      const isVideo =
        selectedFile.type.startsWith("video/") ||
        isVideoSource({
          mimeType: selectedFile.type,
          fileName: selectedFile.name,
        });

      // O arquivo anterior do mesmo rascunho é substituído: libera seu preview e
      // invalida um upload anterior ainda em andamento.
      draftTokenRef.current += 1;
      const token = draftTokenRef.current;
      releasePreviewBlob();
      // Liberado em releasePreviewBlob (troca, remoção, salvar, desmontar)
      const localPreviewUrl = URL.createObjectURL(selectedFile);
      previewBlobUrlRef.current = localPreviewUrl;
      setIsUploadingMedia(true);

      (async () => {
        try {
          const [uploadedMedia, detectedDuration] = await Promise.all([
            uploadExperimentMedia(selectedFile),
            isVideo
              ? extractVideoDurationSeconds(localPreviewUrl)
              : Promise.resolve(null),
          ]);
          const uploadedUrl =
            uploadedMedia?.data?.mediaUrl || uploadedMedia?.mediaUrl || "";
          const uploadedPath =
            uploadedMedia?.data?.mediaPath || uploadedMedia?.mediaPath || "";

          // O rascunho mudou durante o envio: não aplica a mídia em outra peça.
          if (draftTokenRef.current !== token) {
            notifyInfo(
              "O envio terminou, mas a peça em edição mudou. A mídia não foi aplicada.",
            );
            return;
          }

          lastDetectedUrlRef.current = "";
          setPieceDraft((current) => ({
            ...current,
            sourceType: "file",
            sourceLabel: selectedFile.name,
            fileName: selectedFile.name,
            mimeType: selectedFile.type,
            previewUrl: localPreviewUrl,
            sourceUrl: uploadedUrl,
            mediaPath: uploadedPath,
            previewKind: isVideo ? "video" : "image",
            exposureSeconds: detectedDuration
              ? String(detectedDuration)
              : current.exposureSeconds,
          }));

          if (detectedDuration) {
            notifyInfo(
              `Duração do vídeo detectada automaticamente: ${detectedDuration}s.`,
            );
          }
        } catch (error) {
          if (previewBlobUrlRef.current === localPreviewUrl) {
            releasePreviewBlob();
          }
          if (draftTokenRef.current !== token) return;
          notifyError(
            getApiErrorMessage(
              error,
              "Não foi possível enviar a mídia selecionada.",
            ),
          );
        } finally {
          if (draftTokenRef.current === token) {
            setIsUploadingMedia(false);
          }
        }
      })();

      event.target.value = "";
    },
    [notifyError, notifyInfo, releasePreviewBlob],
  );

  // Remove a mídia do rascunho atual (botão "Remover"), cancelando um envio em
  // andamento e liberando o preview local.
  const clearPieceMedia = useCallback(() => {
    invalidatePieceDraft();
    setPieceDraft((current) => ({
      ...current,
      sourceType: "file",
      sourceLabel: "",
      fileName: "",
      mimeType: "",
      previewUrl: "",
      sourceUrl: "",
      mediaPath: "",
      previewKind: "image",
    }));
  }, [invalidatePieceDraft]);

  const detectVideoDurationFromUrl = useCallback(
    async (url) => {
      const trimmed = (url || "").trim();
      if (!trimmed || !isVideoSource({ sourceUrl: trimmed })) {
        return;
      }
      // Só detecta quando a URL mudou desde a última detecção.
      if (trimmed === lastDetectedUrlRef.current) {
        return;
      }
      lastDetectedUrlRef.current = trimmed;
      const token = draftTokenRef.current;
      const detectedDuration = await extractVideoDurationSeconds(trimmed);
      if (detectedDuration && draftTokenRef.current === token) {
        setPieceDraft((current) => {
          if ((current.sourceUrl || "").trim() !== trimmed) {
            return current;
          }
          return {
            ...current,
            previewKind: "video",
            exposureSeconds: String(detectedDuration),
          };
        });
        notifyInfo(
          `Duração do vídeo detectada automaticamente: ${detectedDuration}s.`,
        );
      }
    },
    [notifyInfo],
  );

  const clearPieceDraft = useCallback(() => {
    invalidatePieceDraft();
    setPieceDraft((current) =>
      createEmptyPieceDraft(current.sampleId || selectedSampleId || ""),
    );
    setSelectedPieceId(null);
  }, [invalidatePieceDraft, selectedSampleId]);

  const selectPieceForEdit = useCallback(
    (pieceId) => {
      const piece = experiment.pieces.find((item) => item.id === pieceId);

      if (!piece) {
        return;
      }

      // A URL já salva da peça conta como detectada: focar e sair do campo não
      // deve redefinir a exposição ajustada.
      invalidatePieceDraft(piece.sourceUrl);
      setSelectedPieceId(pieceId);
      setPieceDraft({ ...piece });
      if (piece.sampleId) {
        setOrganizationSampleId(piece.sampleId);
      }
    },
    [experiment.pieces, invalidatePieceDraft],
  );

  const savePieceDraft = useCallback(() => {
      const resolvedSampleId =
        pieceDraft.sampleId &&
        experiment.samples.some((s) => s.id === pieceDraft.sampleId)
          ? pieceDraft.sampleId
          : experiment.samples[0]?.id || "";

      if (!resolvedSampleId) {
        notifyError("Selecione uma amostra para vincular a peça.");
        return null;
      }

      const sourceLabel =
        pieceDraft.sourceType === "url"
          ? pieceDraft.sourceUrl.trim()
          : pieceDraft.sourceLabel.trim();

      if (!sourceLabel) {
        notifyError("Selecione uma imagem/vídeo ou informe uma URL.");
        return null;
      }

      if (pieceDraft.sourceType === "file" && !pieceDraft.sourceUrl.trim()) {
        notifyError("A mídia do arquivo ainda não foi enviada.");
        return null;
      }

      const rawExposure = String(pieceDraft.exposureSeconds ?? "").trim();
      const exposureNumber = rawExposure === "" ? 10 : Number(rawExposure);
      if (!Number.isFinite(exposureNumber) || exposureNumber < 1) {
        notifyError("O tempo de exposição deve ser de pelo menos 1 segundo.");
        return null;
      }

      const isEditing = Boolean(selectedPieceId);
      const pieceId = selectedPieceId || pieceDraft.id || crypto.randomUUID();
      const normalizedPiece = {
        id: pieceId,
        sampleId: resolvedSampleId,
        sourceType: pieceDraft.sourceType,
        sourceLabel,
        sourceUrl: pieceDraft.sourceUrl.trim(),
        fileName: pieceDraft.fileName || "",
        mimeType: pieceDraft.mimeType || "",
        previewUrl:
          pieceDraft.previewUrl &&
          !pieceDraft.previewUrl.startsWith("data:") &&
          !pieceDraft.previewUrl.startsWith("blob:")
            ? pieceDraft.previewUrl
            : "",
        mediaPath: pieceDraft.mediaPath || "",
        exposureSeconds: String(exposureNumber),
        previewKind: isVideoSource(pieceDraft) ? "video" : "image",
        imageDisplayMode: pieceDraft.imageDisplayMode || "original",
      };

      setExperiment((current) => {
        const exists = current.pieces.some((piece) => piece.id === pieceId);

        return {
          ...current,
          pieces: exists
            ? current.pieces.map((piece) =>
                piece.id === pieceId ? normalizedPiece : piece,
              )
            : [...current.pieces, normalizedPiece],
        };
      });

      invalidatePieceDraft();
      setSelectedPieceId(null);
      setPieceDraft(createEmptyPieceDraft(resolvedSampleId));
      notifySuccess(
        isEditing
          ? "Peça atualizada com sucesso."
          : "Peça adicionada à amostra.",
      );

      return pieceId;
    }, [
      experiment.samples,
      invalidatePieceDraft,
      notifyError,
      notifySuccess,
      pieceDraft,
      selectedPieceId,
    ]);

  const deletePiece = useCallback(
    (pieceId) => {
      setExperiment((current) => {
        const nextPieces = current.pieces.filter(
          (piece) => piece.id !== pieceId,
        );
        return {
          ...current,
          pieces: nextPieces,
        };
      });

      setSelectedPieceId((currentSelected) =>
        currentSelected === pieceId ? null : currentSelected,
      );

      if (selectedPieceId === pieceId) {
        invalidatePieceDraft();
        setPieceDraft(createEmptyPieceDraft(pieceDraft.sampleId));
      }
    },
    [invalidatePieceDraft, pieceDraft.sampleId, selectedPieceId],
  );

  const moveSample = useCallback((sampleId, direction) => {
    setExperiment((current) => {
      const currentIndex = current.samples.findIndex(
        (sample) => sample.id === sampleId,
      );
      const nextIndex = currentIndex + direction;

      if (
        currentIndex < 0 ||
        nextIndex < 0 ||
        nextIndex >= current.samples.length
      ) {
        return current;
      }

      return {
        ...current,
        samples: moveItem(current.samples, currentIndex, nextIndex),
      };
    });
  }, []);

  const movePiece = useCallback((pieceId, direction) => {
    setExperiment((current) => {
      const targetPiece = current.pieces.find((piece) => piece.id === pieceId);
      if (!targetPiece) {
        return current;
      }

      const sampleId = targetPiece.sampleId;
      const currentPieces = current.pieces.filter(
        (piece) => piece.sampleId === sampleId,
      );
      const currentIndex = currentPieces.findIndex(
        (piece) => piece.id === pieceId,
      );
      const nextIndex = currentIndex + direction;

      if (
        currentIndex < 0 ||
        nextIndex < 0 ||
        nextIndex >= currentPieces.length
      ) {
        return current;
      }

      return {
        ...current,
        pieces: reorderPiecesWithinSample(
          current.pieces,
          sampleId,
          currentIndex,
          nextIndex,
        ),
      };
    });
  }, []);

  const canContinueToOrganization = useMemo(
    () => canAdvanceFromAssets(experiment.samples, experiment.pieces),
    [experiment.pieces, experiment.samples],
  );

  const validateBeforeSubmit = useCallback(() => {
    if (!experiment.basic.name.trim()) {
      notifyError("O nome do experimento é obrigatório.");
      setSubmissionError("O nome do experimento é obrigatório.");
      setActiveStep(1);
      return false;
    }

    if (!canContinueToOrganization) {
      notifyError("Cada amostra precisa ter pelo menos uma peça.");
      setSubmissionError("Cada amostra precisa ter pelo menos uma peça.");
      setActiveStep(2);
      return false;
    }

    setSubmissionError("");
    return true;
  }, [
    canContinueToOrganization,
    experiment.basic.name,
    notifyError,
    setActiveStep,
    setSubmissionError,
  ]);

  const goToNextStep = useCallback(() => {
    if (activeStep === 1 && !experiment.basic.name.trim()) {
      notifyError("O nome do experimento é obrigatório.");
      setSubmissionError("O nome do experimento é obrigatório.");
      return false;
    }

    if (activeStep === 2 && !canContinueToOrganization) {
      setSubmissionError("Cada amostra precisa ter pelo menos uma peça.");
      notifyError("Cada amostra precisa ter pelo menos uma peça.");
      return false;
    }

    if (activeStep === 2) {
      const hasValidOrgSample = experiment.samples.some(
        (sample) => sample.id === organizationSampleId,
      );
      if (!hasValidOrgSample && experiment.samples[0]?.id) {
        setOrganizationSampleId(experiment.samples[0].id);
      }
    }

    setSubmissionError("");
    setActiveStep((current) => Math.min(current + 1, 3));
    return true;
  }, [
    activeStep,
    canContinueToOrganization,
    experiment.basic.name,
    experiment.samples,
    notifyError,
    organizationSampleId,
  ]);

  const goToPreviousStep = useCallback(() => {
    setSubmissionError("");
    setActiveStep((current) => Math.max(current - 1, 1));
  }, []);

  const createExperimentRequest = useCallback(async () => {
    if (!validateBeforeSubmit()) {
      return false;
    }

    setIsSubmitting(true);
    setSubmissionError("");

    try {
      console.debug("useCreateExperimentWizard: creating experiment payload");
      const payload = buildExperimentPayload(experiment);
      const response = await createExperiment(payload);
      console.debug("useCreateExperimentWizard: create response:", response);

      // Support both shapes: axios response where data may contain { message, data }
      // or service previously returning response.data directly.
      const createdExperiment = response?.data?.data || response?.data;
      const status = response?.status || (response?.status === 0 ? 0 : null);

      const isCreated = Boolean(
        status === 201 || (createdExperiment && createdExperiment._id),
      );

      if (!isCreated) {
        const err = new Error("Criação não confirmada pelo backend");
        err.response = response;
        throw err;
      }

      notifySuccess("Experimento criado com sucesso.");
      navigate("/home");
      return true;
    } catch (error) {
      console.error("createExperimentRequest error:", error);
      const message =
        error?.response?.status === 401
          ? "Não foi possível criar o experimento. Verifique os dados ou tente novamente."
          : getApiErrorMessage(error, "Não foi possível criar o experimento.");
      setSubmissionError(message);
      notifyError(message);
      // Do NOT navigate away on error; keep user on the wizard so they can fix.
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, [experiment, navigate, notifyError, notifySuccess, validateBeforeSubmit]);

  const hydrateWizard = useCallback(
    (nextExperiment, options = {}) => {
      if (!nextExperiment) {
        return;
      }

      setExperiment(nextExperiment);

      const defaultSampleId = nextExperiment.samples[0]?.id || null;
      const organizationSampleId =
        options.organizationSampleId ??
        nextExperiment.organization?.sampleOrder?.[0] ??
        defaultSampleId;

      setSelectedSampleId(options.selectedSampleId ?? null);
      setSelectedPieceId(options.selectedPieceId ?? null);
      setOrganizationSampleId(organizationSampleId || null);
      setSampleDraft(createEmptySampleDraft());
      setPieceDraft(createEmptyPieceDraft(defaultSampleId || ""));
      setActiveStep(options.activeStep ?? 1);
      setSubmissionError("");
      setIsSubmitting(false);
    },
    [
      setActiveStep,
      setExperiment,
      setIsSubmitting,
      setOrganizationSampleId,
      setPieceDraft,
      setSampleDraft,
      setSelectedPieceId,
      setSelectedSampleId,
      setSubmissionError,
    ],
  );

  return {
    activeStep,
    experiment,
    fileInputRef,
    selectedSample,
    selectedPiece,
    selectedSampleId,
    selectedPieceId,
    organizationSampleId,
    selectedOrganizationPieces,
    sampleDraft,
    pieceDraft,
    isSubmitting,
    isUploadingMedia,
    submissionError,
    canContinueToOrganization,
    setActiveStep,
    setSampleDraft,
    setPieceDraft,
    setSelectedSampleId,
    setSelectedPieceId,
    setOrganizationSampleId,
    setIsSubmitting,
    updateBasicField,

    updateOrganizationField,
    updateSamplePieceRandomization,
    updateSampleDraft,
    clearSampleDraft,
    selectSampleForEdit,
    saveSampleDraft,
    deleteSample,
    updatePieceDraft,
    handlePieceFileSelected,
    clearPieceMedia,
    detectVideoDurationFromUrl,
    clearPieceDraft,
    selectPieceForEdit,
    savePieceDraft,
    deletePiece,
    moveSample,
    movePiece,
    resetWizard,
    goToNextStep,
    goToPreviousStep,
    validateBeforeSubmit,
    createExperimentRequest,
    hydrateWizard,
  };
}
