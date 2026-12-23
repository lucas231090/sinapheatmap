import {
  ActionButton,
  CardPanel,
  RowCard,
  SectionTitle,
} from "@/components/general/NWizardElements";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import FormatListNumberedIcon from "@mui/icons-material/FormatListNumbered";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import LoopIcon from "@mui/icons-material/Loop";
import MovieOutlinedIcon from "@mui/icons-material/MovieOutlined";
import ShuffleIcon from "@mui/icons-material/Shuffle";

function OrderModeToggle({
  isRandomized,
  onSelectMode,
  fixedLabel,
  randomLabel,
  groupLabel,
}) {
  return (
    <div
      className="inline-flex rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-sm"
      role="group"
      aria-label={groupLabel}
    >
      <button
        type="button"
        onClick={() => onSelectMode(false)}
        aria-pressed={!isRandomized}
        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
          !isRandomized
            ? "bg-sinapgreen-500 text-black shadow-sm"
            : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        }`}
      >
        <FormatListNumberedIcon fontSize="small" />
        {fixedLabel}
      </button>
      <button
        type="button"
        onClick={() => onSelectMode(true)}
        aria-pressed={isRandomized}
        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
          isRandomized
            ? "bg-sinapgreen-500 text-black shadow-sm"
            : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        }`}
      >
        <ShuffleIcon fontSize="small" />
        {randomLabel}
      </button>
    </div>
  );
}

export default function NCreateStepOrganization({
  samples,
  pieces,
  organization,
  selectedOrganizationSampleId,
  onOrganizationFieldChange,
  onToggleSamplePiecesRandomize,
  onSelectOrganizationSample,
  onSampleMove,
  onPieceMove,
  onPrevious,
  onNext,
  onReset,
  submitLabel = "Criar",
  submitIcon,
  isSubmitting = false,
}) {
  const finalIcon = submitIcon || <ArrowForwardIcon />;
  const activeSampleId =
    selectedOrganizationSampleId &&
    samples.some((sample) => sample.id === selectedOrganizationSampleId)
      ? selectedOrganizationSampleId
      : samples[0]?.id || "";

  const selectedPieces = pieces.filter(
    (piece) => piece.sampleId === activeSampleId,
  );

  const isSelectedSamplePiecesRandomized =
    organization?.randomizePiecesBySample &&
    Object.prototype.hasOwnProperty.call(
      organization.randomizePiecesBySample,
      activeSampleId,
    )
      ? Boolean(organization.randomizePiecesBySample[activeSampleId])
      : Boolean(organization?.randomizePieces);

  const handleTogglePiecesMode = (shouldRandomize) => {
    if (onToggleSamplePiecesRandomize && activeSampleId) {
      onToggleSamplePiecesRandomize(activeSampleId, shouldRandomize);
    } else {
      onOrganizationFieldChange("randomizePieces", shouldRandomize);
    }
  };

  return (
    <div className="space-y-8">
      <SectionTitle
        kicker="Etapa 3"
        title="Organização final"
        description="Defina se as amostras e peças serão apresentadas em uma ordem fixa escolhida por você ou em ordem aleatória (randomizada) a cada participante."
      />

      <CardPanel className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <SectionTitle
            kicker="Sequência das amostras"
            title="ORGANIZAR AMOSTRAS"
            description="Escolha ordem definida para reordenar manualmente ou aleatória para embaralhar para cada participante."
          />
          <OrderModeToggle
            isRandomized={Boolean(organization?.randomizeSamples)}
            onSelectMode={(shouldRandomize) =>
              onOrganizationFieldChange("randomizeSamples", shouldRandomize)
            }
            groupLabel="Ordem das amostras"
            fixedLabel="Ordem definida"
            randomLabel="Aleatória"
          />
        </div>

        {organization?.randomizeSamples ? (
          <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 p-6 text-sm text-slate-600 dark:text-slate-300">
            Modo <strong>Aleatório</strong> ativo: a ordem das {samples.length}{" "}
            amostra(s) será embaralhada automaticamente ao iniciar cada teste.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              <span>1º (Primeiro)</span>
              <span>Último</span>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {samples.map((sample, index) => (
                <div key={sample.id} className="min-w-[240px] flex-shrink-0">
                  <RowCard
                    title={sample.name || "Amostra sem nome"}
                    subtitle={sample.description || "Sem descrição"}
                    badge={`${
                      pieces.filter((piece) => piece.sampleId === sample.id)
                        .length
                    } peça(s)`}
                    thumbnail={
                      <span className="text-sm font-black text-slate-800">
                        {index + 1}º
                      </span>
                    }
                    selected={sample.id === activeSampleId}
                    onClick={() => onSelectOrganizationSample(sample.id)}
                    onMoveLeft={() => onSampleMove(sample.id, -1)}
                    onMoveRight={() => onSampleMove(sample.id, 1)}
                    moveLeftDisabled={index === 0}
                    moveRightDisabled={index === samples.length - 1}
                    controlsDisabled={Boolean(organization?.randomizeSamples)}
                  />
                </div>
              ))}
            </div>
          </>
        )}
      </CardPanel>

      <CardPanel className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <SectionTitle
            kicker="Sequência das peças"
            title="ORGANIZAR PEÇAS"
            description="Selecione uma amostra abaixo e escolha se as peças dela terão ordem fixa ou aleatória."
          />
          <OrderModeToggle
            isRandomized={isSelectedSamplePiecesRandomized}
            onSelectMode={handleTogglePiecesMode}
            groupLabel="Ordem das peças da amostra selecionada"
            fixedLabel="Ordem definida"
            randomLabel="Aleatória"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          {samples.map((sample) => {
            const sampleRandomized =
              organization?.randomizePiecesBySample &&
              Object.prototype.hasOwnProperty.call(
                organization.randomizePiecesBySample,
                sample.id,
              )
                ? Boolean(organization.randomizePiecesBySample[sample.id])
                : Boolean(organization?.randomizePieces);

            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSelectOrganizationSample(sample.id)}
                aria-pressed={activeSampleId === sample.id}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  activeSampleId === sample.id
                    ? "bg-sinapgreen-500 text-black shadow-sm"
                    : "bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-100 dark:hover:bg-slate-600"
                }`}
              >
                <span>{sample.name || "Amostra sem nome"}</span>
                <span className="rounded-full bg-black/10 px-2 py-0.5 text-[10px] uppercase">
                  {sampleRandomized ? "Aleatória" : "Definida"}
                </span>
              </button>
            );
          })}
        </div>

        {isSelectedSamplePiecesRandomized ? (
          <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 p-6 text-sm text-slate-600 dark:text-slate-300">
            Modo <strong>Aleatório</strong> ativo para esta amostra: as{" "}
            {selectedPieces.length} peça(s) serão embaralhadas automaticamente
            para cada participante.
          </div>
        ) : selectedPieces.length ? (
          <>
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              <span>1º (Primeiro)</span>
              <span>Último</span>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {selectedPieces.map((piece, index) => (
                <div key={piece.id} className="min-w-[260px] flex-shrink-0">
                  <RowCard
                    title={piece.sourceLabel || piece.fileName || "Peça sem nome"}
                    subtitle={`${piece.exposureSeconds}s • ${
                      piece.sourceType === "url" ? "URL" : "Arquivo"
                    }`}
                    badge={`${index + 1}º • ${
                      piece.previewKind === "video" ? "vídeo" : "imagem"
                    }`}
                    thumbnail={
                      piece.previewKind === "video" ? (
                        <MovieOutlinedIcon />
                      ) : (
                        <ImageOutlinedIcon />
                      )
                    }
                    onMoveLeft={() => onPieceMove(piece.id, -1)}
                    onMoveRight={() => onPieceMove(piece.id, 1)}
                    moveLeftDisabled={index === 0}
                    moveRightDisabled={index === selectedPieces.length - 1}
                    controlsDisabled={isSelectedSamplePiecesRandomized}
                  />
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 p-6 text-sm text-slate-500 dark:text-slate-400">
            Selecione uma amostra com peças para organizá-las.
          </div>
        )}
      </CardPanel>

      <div className="flex flex-wrap justify-between gap-3 border-t border-slate-200 pt-6">
        <ActionButton icon={<LoopIcon />} variant="ghost" onClick={onReset}>
          Reset
        </ActionButton>
        <div className="flex gap-3">
          <ActionButton
            icon={<ArrowBackIcon />}
            variant="ghost"
            onClick={onPrevious}
          >
            Voltar
          </ActionButton>
          <ActionButton
            icon={finalIcon}
            onClick={onNext}
            disabled={isSubmitting}
          >
            {submitLabel}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
