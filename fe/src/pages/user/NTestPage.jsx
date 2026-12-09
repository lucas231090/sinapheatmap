import { useEffect, useState, useRef, useCallback, useReducer } from "react";
import { useParams } from "react-router-dom";
import { getPublicExperimentById } from "@/services/eyetrackingService";
import { useEyeTracking } from "@/hooks/useEyeTracking";
import { useAuthStore } from "@/store/useAuthStore";

// Importação das Etapas
import NTestStepWelcome from "./steps/NTestStepWelcome";
import NTestStepTutorial from "./steps/NTestStepTutorial";
import NTestStepAlignment from "./steps/NTestStepAlignment";
import NTestStepCalibration from "./steps/NTestStepCalibration";
import NTestStepRunner from "./steps/NTestStepRunner";
import NTestStepResult from "./steps/NTestStepResult";

const experimentLoadReducer = (state, action) => {
  switch (action.type) {
    case "FETCH_START":
      return { loading: true, error: "", experiment: null };
    case "FETCH_SUCCESS":
      return { loading: false, error: "", experiment: action.payload };
    case "FETCH_FAILURE":
      return { loading: false, error: action.payload, experiment: null };
    default:
      return state;
  }
};

export default function NTestPage() {
  const { id } = useParams();
  const [loadState, dispatchLoad] = useReducer(experimentLoadReducer, {
    loading: true,
    error: "",
    experiment: null,
  });

  const { experiment, loading, error } = loadState;

  // Estado do Fluxo
  const [currentStep, setCurrentStep] = useState("WELCOME");

  // Dados Coletados
  const [sessionData, setSessionData] = useState([]);
  const [participantData, setParticipantData] = useState({
    idade: null,
    genero: null,
  });

  // Ref de Câmera (Este será atrelado ao vídeo invisível)
  const videoRef = useRef(null);

  // Hook de Eye Tracking
  const {
    mediaStream, // Pegando o stream novo que adicionamos no hook
    cameraActive,
    faceValid,
    mpLoaded,
    startCamera,
    stopCamera,
    addCalibrationPoint,
    finalizeCalibration,
    resetCalibration,
    getCurrentGaze,
    clearFrameBuffer,
  } = useEyeTracking(videoRef);

  const allowMultipleSessions = Boolean(
    experiment?.experiment?.basic?.allowMultipleSessions,
  );
  // Pesquisador autenticado testando o próprio link não deve ficar bloqueado
  // pela trava de participação única (gravada no localStorage do navegador).
  const isResearcher = useAuthStore((state) => state.isAuthenticated);
  const completedStorageKey = `sinapheatmap_completed_${id}`;
  const hasAlreadyCompleted =
    Boolean(experiment) &&
    !allowMultipleSessions &&
    !isResearcher &&
    currentStep === "WELCOME" &&
    typeof window !== "undefined" &&
    Boolean(window.localStorage?.getItem(completedStorageKey));

  const handleRestartTest = useCallback(() => {
    stopCamera();
    resetCalibration?.();
    setSessionData([]);
    setParticipantData({ idade: null, genero: null });
    setCurrentStep("WELCOME");
  }, [stopCamera, resetCalibration]);

  // Busca os dados do experimento
  useEffect(() => {
    let active = true;
    async function fetchTest() {
      dispatchLoad({ type: "FETCH_START" });
      try {
        const data = await getPublicExperimentById(id);
        if (active) {
          dispatchLoad({ type: "FETCH_SUCCESS", payload: data });
        }
      } catch (err) {
        console.error("Erro ao buscar experimento:", err);
        if (active) {
          dispatchLoad({
            type: "FETCH_FAILURE",
            payload: "Não foi possível carregar este teste ou ele está inativo.",
          });
        }
      }
    }
    fetchTest();
    return () => {
      active = false;
    };
  }, [id]);

  const handleFinalizeCalibration = () => {
    finalizeCalibration();
    setCurrentStep("RUNNER");
  };

  const handleRunnerFinish = useCallback(
    (finalData) => {
      setSessionData(finalData);
      stopCamera();
      setCurrentStep("RESULT");
    },
    [stopCamera],
  );

  if (loading)
    return (
      <div className="p-10 text-center text-white">
        Carregando teste&hellip;
      </div>
    );
  if (error)
    return (
      <div className="p-10 text-center text-red-500 font-bold">{error}</div>
    );

  return (
    <div className="relative z-10 flex h-full w-full flex-col overflow-hidden">
      {/* VÍDEO FANTASMA: Alimenta o MediaPipe e nunca é desmontado */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        aria-hidden="true"
        tabIndex={-1}
        style={{
          position: "absolute",
          width: "1px",
          height: "1px",
          opacity: 0,
          pointerEvents: "none",
          zIndex: -10,
        }}
      >
        <track kind="captions" />
      </video>

      <div className="relative flex-1 overflow-hidden">
        {/* Roteador de Etapas */}
        {currentStep === "WELCOME" && hasAlreadyCompleted && (
          <div className="flex h-screen w-full items-center justify-center p-8 text-center text-white">
            <div className="flex w-full max-w-xl flex-col items-center gap-4 rounded-[2rem] border border-white/15 bg-slate-950/45 p-8 shadow-[0_24px_80px_rgba(0,0,0,0.32)] backdrop-blur-md">
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Participação já registrada
              </h1>
              <p className="text-base text-slate-200">
                Você já concluiu este experimento anteriormente. Este teste
                permite apenas uma participação por sessão.
              </p>
            </div>
          </div>
        )}

        {currentStep === "WELCOME" && !hasAlreadyCompleted && (
          <NTestStepWelcome
            experiment={experiment.experiment}
            onNext={(info) => {
              if (info) {
                setParticipantData(info);
              }
              setCurrentStep("TUTORIAL");
            }}
          />
        )}

        {currentStep === "TUTORIAL" && (
          <NTestStepTutorial onNext={() => setCurrentStep("ALIGNMENT")} />
        )}

        {currentStep === "ALIGNMENT" && (
          <NTestStepAlignment
            stream={mediaStream} // Passando stream em vez do ref do vídeo
            mpLoaded={mpLoaded}
            startCamera={startCamera}
            cameraActive={cameraActive}
            faceValid={faceValid}
            onNext={() => setCurrentStep("CALIBRATION")}
          />
        )}

        {currentStep === "CALIBRATION" && (
          <NTestStepCalibration
            faceValid={faceValid}
            addCalibrationPoint={addCalibrationPoint}
            clearFrameBuffer={clearFrameBuffer}
            onFinishCalibration={handleFinalizeCalibration} // AGORA SIM!
          />
        )}

        {currentStep === "RUNNER" && (
          <NTestStepRunner
            experiment={experiment.experiment}
            getCurrentGaze={getCurrentGaze}
            faceValid={faceValid}
            onFinish={handleRunnerFinish}
          />
        )}

        {currentStep === "RESULT" && (
          <NTestStepResult
            experimentId={experiment.id}
            sessionData={sessionData}
            participantData={participantData}
            allowMultipleSessions={allowMultipleSessions || isResearcher}
            onRestartTest={handleRestartTest}
          />
        )}
      </div>
    </div>
  );
}
