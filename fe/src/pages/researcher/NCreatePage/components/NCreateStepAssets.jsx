import { useState } from "react";
import {
  ActionButton,
  CardPanel,
  InputField,
  RowCard,
  SectionTitle,
  TextAreaField,
} from "@/components/general/NWizardElements";
import { getPublicMediaUrl } from "@/services/api";
import { isVideoSource } from "@/utils/eyetrackingExperimentWizard";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import LoopIcon from "@mui/icons-material/Loop";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import MovieOutlinedIcon from "@mui/icons-material/MovieOutlined";

function PreviewIcon({ kind }) {
  return kind === "video" ? <MovieOutlinedIcon /> : <ImageOutlinedIcon />;
}

function PieceThumbnail({ piece }) {
  const mediaSrc =
    piece.previewUrl ||
    (piece.sourceUrl ? getPublicMediaUrl(piece.sourceUrl) : "") ||
    (piece.mediaPath ? getPublicMediaUrl(piece.mediaPath) : "");

  if (mediaSrc && piece.previewKind !== "video") {
    return (
      <img
        src={mediaSrc}
        alt={piece.sourceLabel || "Prévia"}
        className="size-full rounded-2xl object-cover"
      />
    );
  }

  return <PreviewIcon kind={piece.previewKind} />;
}

export default function NCreateStepAssets({
  samples,
  pieces,
  sampleDraft,
  pieceDraft,
  selectedSampleId,
  selectedPieceId,
  fileInputRef,
  isUploadingMedia = false,
  onSampleDraftChange,
  onPieceDraftChange,
  onSampleSelect,
  onPieceSelect,
  onSampleSave,
  onSampleCreateNew,
  onPieceSave,
  onPieceCreateNew,
  onSampleDelete,
  onPieceDelete,
  onSampleMove,
  onPieceMove,
  onFileUploadClick,
  onFileSelected,
  onVideoUrlBlur,
  onPieceMediaClear,
  onPrevious,
  onNext,
  onReset,
  canAdvance,
}) {
  const [filterSampleId, setFilterSampleId] = useState("all");

  const hasUrl =
    pieceDraft.sourceType === "url" && Boolean(pieceDraft.sourceUrl?.trim());
  const hasFile =
    pieceDraft.sourceType === "file" && Boolean(pieceDraft.sourceLabel);
  const fileLabel = pieceDraft.fileName || pieceDraft.sourceLabel;

  const activeSampleId =
    pieceDraft.sampleId && samples.some((s) => s.id === pieceDraft.sampleId)
      ? pieceDraft.sampleId
      : samples[0]?.id || "";

  const samplesMissingPieces = samples.filter(
    (sample) => !pieces.some((piece) => piece.sampleId === sample.id),
  );

  return (
    <div className="space-y-8">
      <SectionTitle
        kicker="Etapa 2"
        title="Amostras e peças"
        description="Primeiro adicione uma ou mais amostras (grupos de estímulos) à esquerda e, em seguida, vincule as imagens ou vídeos à direita. Clique em qualquer item da lista ou no ícone de lápis para editar."
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <SamplesPanel
          samples={samples}
          pieces={pieces}
          sampleDraft={sampleDraft}
          selectedSampleId={selectedSampleId}
          onSampleDraftChange={onSampleDraftChange}
          onSampleSave={onSampleSave}
          onSampleCancelEdit={onSampleCreateNew}
          onSampleSelect={(sampleId) => {
            onSampleSelect(sampleId);
            // Só vincula o formulário de peças à amostra se nenhuma peça
            // existente estiver em edição (senão ela mudaria de amostra sem aviso)
            if (!selectedPieceId) {
              onPieceDraftChange("sampleId", sampleId);
            }
          }}
          onSampleDelete={onSampleDelete}
          onSampleMove={onSampleMove}
        />

        <PiecesPanel
          samples={samples}
          pieces={pieces}
          pieceDraft={pieceDraft}
          selectedPieceId={selectedPieceId}
          activeSampleId={activeSampleId}
          filterSampleId={filterSampleId}
          onFilterSampleChange={setFilterSampleId}
          hasUrl={hasUrl}
          hasFile={hasFile}
          fileLabel={fileLabel}
          fileInputRef={fileInputRef}
          isUploadingMedia={isUploadingMedia}
          onPieceDraftChange={onPieceDraftChange}
          onPieceSave={onPieceSave}
          onPieceCancelEdit={onPieceCreateNew}
          onPieceSelect={onPieceSelect}
          onPieceDelete={onPieceDelete}
          onPieceMove={onPieceMove}
          onFileUploadClick={onFileUploadClick}
          onFileSelected={onFileSelected}
          onVideoUrlBlur={onVideoUrlBlur}
          onPieceMediaClear={onPieceMediaClear}
        />
      </div>

      {samples.length > 0 && samplesMissingPieces.length > 0 && (
        <div className="rounded-2xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          Para avançar, adicione pelo menos 1 peça{" "}
          {samplesMissingPieces.length === 1 ? "na amostra" : "nas amostras"}:{" "}
          <strong>
            {samplesMissingPieces.map((s) => s.name || "Sem nome").join(", ")}
          </strong>
          .
        </div>
      )}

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
            icon={<ArrowForwardIcon />}
            onClick={onNext}
            disabled={!canAdvance || isUploadingMedia}
          >
            Próximo
          </ActionButton>
        </div>
      </div>
    </div>
  );
}

function SamplesPanel({
  samples,
  pieces,
  sampleDraft,
  selectedSampleId,
  onSampleDraftChange,
  onSampleSave,
  onSampleCancelEdit,
  onSampleSelect,
  onSampleDelete,
  onSampleMove,
}) {
  const isEditing = Boolean(selectedSampleId);
  const editingSample = isEditing
    ? samples.find((s) => s.id === selectedSampleId)
    : null;

  return (
    <CardPanel className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <SectionTitle
          kicker={isEditing ? "Modo de edição" : "Passo 1 • Crie uma amostra"}
          title="Amostras"
        />
        <span className="rounded-full bg-white dark:bg-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm">
          {samples.length} cadastrada(s)
        </span>
      </div>

      {isEditing && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sinapgreen-500/50 bg-cyan-50 dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
          <span className="flex items-center gap-2 truncate">
            <EditOutlinedIcon fontSize="small" />
            Editando amostra: {editingSample?.name || sampleDraft.name || "Sem nome"}
          </span>
          <button
            type="button"
            onClick={onSampleCancelEdit}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white dark:bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <CloseIcon sx={{ fontSize: 14 }} />
            Cancelar
          </button>
        </div>
      )}

      <div className="space-y-4 rounded-3xl border border-slate-200/80 dark:border-slate-700 bg-white/80 dark:bg-slate-900/40 p-4">
        <InputField
          label="Nome da amostra *"
          value={sampleDraft.name}
          onChange={(event) => onSampleDraftChange("name", event.target.value)}
          placeholder="Ex: Grupo A, Embalagem Azul..."
        />
        <TextAreaField
          label="Descrição (opcional)"
          value={sampleDraft.description}
          onChange={(event) =>
            onSampleDraftChange("description", event.target.value)
          }
          placeholder="Descreva o propósito desta amostra."
          className="min-h-[90px]"
        />

        <div className="flex flex-wrap gap-3">
          <ActionButton
            icon={isEditing ? <SaveOutlinedIcon /> : <AddIcon />}
            onClick={onSampleSave}
          >
            {isEditing ? "Salvar amostra" : "Adicionar amostra"}
          </ActionButton>
          {isEditing && (
            <ActionButton
              icon={<CloseIcon />}
              variant="ghost"
              onClick={onSampleCancelEdit}
            >
              Nova amostra
            </ActionButton>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
          Amostras cadastradas (clique para editar)
        </p>
        <div className="max-h-[330px] space-y-3 overflow-auto pr-1">
          {samples.length ? (
            samples.map((sample, index) => {
              const pieceCount = pieces.filter(
                (piece) => piece.sampleId === sample.id,
              ).length;

              return (
                <RowCard
                  key={sample.id}
                  title={sample.name || "Amostra sem nome"}
                  subtitle={sample.description || "Sem descrição"}
                  badge={
                    pieceCount > 0
                      ? `${pieceCount} peça(s)`
                      : "Sem peças ainda"
                  }
                  thumbnail={
                    <span className="text-sm font-black text-slate-700">
                      #{index + 1}
                    </span>
                  }
                  selected={sample.id === selectedSampleId}
                  orientation="vertical"
                  onClick={() => onSampleSelect(sample.id)}
                  onEdit={() => onSampleSelect(sample.id)}
                  onDelete={() => onSampleDelete(sample.id)}
                  onMoveLeft={() => onSampleMove(sample.id, -1)}
                  onMoveRight={() => onSampleMove(sample.id, 1)}
                  moveLeftDisabled={index === 0}
                  moveRightDisabled={index === samples.length - 1}
                />
              );
            })
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Nenhuma amostra criada ainda. Preencha o nome acima e clique em{" "}
              <strong>Adicionar amostra</strong>.
            </div>
          )}
        </div>
      </div>
    </CardPanel>
  );
}

function PiecesPanel({
  samples,
  pieces,
  pieceDraft,
  selectedPieceId,
  activeSampleId,
  filterSampleId,
  onFilterSampleChange,
  hasUrl,
  hasFile,
  fileLabel,
  fileInputRef,
  isUploadingMedia,
  onPieceDraftChange,
  onPieceSave,
  onPieceCancelEdit,
  onPieceSelect,
  onPieceDelete,
  onPieceMove,
  onFileUploadClick,
  onFileSelected,
  onVideoUrlBlur,
  onPieceMediaClear,
}) {
  const isEditing = Boolean(selectedPieceId);
  const effectiveFilterId =
    filterSampleId !== "all" && samples.some((s) => s.id === filterSampleId)
      ? filterSampleId
      : "all";
  const visiblePieces =
    effectiveFilterId === "all"
      ? pieces
      : pieces.filter((piece) => piece.sampleId === effectiveFilterId);

  const isVideoPiece =
    pieceDraft.previewKind === "video" || isVideoSource(pieceDraft);
  const draftPreviewSrc =
    pieceDraft.previewUrl ||
    (pieceDraft.sourceUrl ? getPublicMediaUrl(pieceDraft.sourceUrl) : "");

  return (
    <CardPanel className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <SectionTitle
          kicker={isEditing ? "Modo de edição" : "Passo 2 • Vincule peças"}
          title="Peças (Mídias)"
        />
        <span className="rounded-full bg-white dark:bg-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm">
          {pieces.length} cadastrada(s)
        </span>
      </div>

      {!samples.length ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Crie ao menos uma amostra no painel ao lado para começar a adicionar
          imagens ou vídeos.
        </div>
      ) : (
        <>
          {isEditing && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-sinapgreen-500/50 bg-cyan-50 dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span className="flex items-center gap-2 truncate">
                <EditOutlinedIcon fontSize="small" />
                Editando peça: {fileLabel || pieceDraft.sourceUrl || "Sem nome"}
              </span>
              <button
                type="button"
                onClick={onPieceCancelEdit}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white dark:bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <CloseIcon sx={{ fontSize: 14 }} />
                Cancelar
              </button>
            </div>
          )}

          <div className="space-y-4 rounded-3xl border border-slate-200/80 dark:border-slate-700 bg-white/80 dark:bg-slate-900/40 p-4">
            <label className="block space-y-2">
              <span className="text-sm font-semibold uppercase tracking-[0.2em] text-black dark:text-white">
                Amostra vinculada *
              </span>
              <select
                value={activeSampleId}
                onChange={(event) =>
                  onPieceDraftChange("sampleId", event.target.value)
                }
                className="w-full rounded-2xl border border-black/15 bg-slate-100 dark:bg-slate-800 px-4 py-3 text-sm text-black dark:text-white shadow-sm transition focus:border-sinapgreen-500 focus:bg-white dark:focus:bg-slate-700 focus:outline-none"
              >
                {samples.map((sample) => (
                  <option key={sample.id} value={sample.id}>
                    {sample.name || "Amostra sem nome"}
                  </option>
                ))}
              </select>
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={onFileSelected}
              disabled={hasUrl || isUploadingMedia}
              aria-label="Selecionar arquivo de mídia"
            />

            {hasFile ? (
              <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 shadow-sm">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-700 text-black dark:text-white">
                      {draftPreviewSrc && !isVideoPiece ? (
                        <img
                          src={draftPreviewSrc}
                          alt={fileLabel || "Prévia"}
                          className="size-full object-cover"
                        />
                      ) : (
                        <PreviewIcon kind={pieceDraft.previewKind} />
                      )}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-black dark:text-white">
                        {isVideoPiece ? "Vídeo carregado" : "Imagem carregada"}
                      </p>
                      <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                        {fileLabel || "Arquivo selecionado"}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={onFileUploadClick}
                      disabled={isUploadingMedia}
                      className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-slate-700 px-3 py-2 text-xs font-semibold text-black dark:text-white shadow-sm transition hover:bg-slate-100"
                    >
                      Trocar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onPieceMediaClear) {
                          onPieceMediaClear();
                          return;
                        }
                        onPieceDraftChange("sourceLabel", "");
                        onPieceDraftChange("fileName", "");
                        onPieceDraftChange("mimeType", "");
                        onPieceDraftChange("previewUrl", "");
                        onPieceDraftChange("sourceUrl", "");
                        onPieceDraftChange("mediaPath", "");
                        onPieceDraftChange("previewKind", "image");
                        onPieceDraftChange("sourceType", "file");
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-slate-700 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300 shadow-sm transition hover:bg-red-50"
                    >
                      <DeleteOutlineIcon fontSize="small" />
                      Remover
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <ActionButton
                icon={<CloudUploadIcon />}
                onClick={onFileUploadClick}
                disabled={hasUrl || isUploadingMedia}
                className="w-full"
              >
                {isUploadingMedia
                  ? "Enviando mídia..."
                  : "Enviar imagem ou vídeo do computador"}
              </ActionButton>
            )}

            <InputField
              label="OU URL da imagem/vídeo"
              value={pieceDraft.sourceType === "url" ? pieceDraft.sourceUrl : ""}
              onChange={(event) => {
                const value = event.target.value;
                onPieceDraftChange("sourceUrl", value);
                onPieceDraftChange("sourceType", value.trim() ? "url" : "file");
                if (value.trim()) {
                  onPieceDraftChange("sourceLabel", "");
                  onPieceDraftChange("fileName", "");
                  onPieceDraftChange("mimeType", "");
                  onPieceDraftChange("previewUrl", "");
                  onPieceDraftChange(
                    "previewKind",
                    isVideoSource({ sourceUrl: value }) ? "video" : "image",
                  );
                }
              }}
              onBlur={(event) => onVideoUrlBlur?.(event.target.value)}
              placeholder="https://..."
              disabled={hasFile || isUploadingMedia}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <InputField
                  label="Tempo de exposição (s) *"
                  type="number"
                  min="1"
                  step="1"
                  value={pieceDraft.exposureSeconds}
                  onChange={(event) =>
                    onPieceDraftChange("exposureSeconds", event.target.value)
                  }
                  placeholder="10"
                />
                {isVideoPiece && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Preenchido automaticamente com a duração do vídeo (ajustável).
                  </p>
                )}
              </div>

              <label className="block space-y-2">
                <span className="text-sm font-semibold uppercase tracking-[0.2em] text-black dark:text-white">
                  Exibição da Mídia
                </span>
                <select
                  value={pieceDraft.imageDisplayMode || "original"}
                  onChange={(event) =>
                    onPieceDraftChange("imageDisplayMode", event.target.value)
                  }
                  className="w-full rounded-2xl border border-black/15 bg-slate-100 dark:bg-slate-800 px-4 py-3 text-sm text-black dark:text-white shadow-sm transition focus:border-sinapgreen-500 focus:bg-white dark:focus:bg-slate-700 focus:outline-none"
                >
                  <option value="original">
                    Tamanho Original (mantém proporção)
                  </option>
                  <option value="cover">
                    Preencher Tela (pode cortar bordas)
                  </option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap gap-3">
              <ActionButton
                icon={isEditing ? <SaveOutlinedIcon /> : <AddIcon />}
                onClick={onPieceSave}
                disabled={isUploadingMedia}
              >
                {isEditing ? "Salvar peça" : "Adicionar peça"}
              </ActionButton>
              {isEditing && (
                <ActionButton
                  icon={<CloseIcon />}
                  variant="ghost"
                  onClick={onPieceCancelEdit}
                >
                  Nova peça
                </ActionButton>
              )}
            </div>
          </div>

          {/* Filtro por amostra para facilitar edição quando há muitas peças */}
          {samples.length > 1 && pieces.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onFilterSampleChange("all")}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  effectiveFilterId === "all"
                    ? "bg-sinapgreen-500 text-black"
                    : "bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                }`}
              >
                Todas ({pieces.length})
              </button>
              {samples.map((sample) => {
                const count = pieces.filter((p) => p.sampleId === sample.id).length;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => onFilterSampleChange(sample.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      effectiveFilterId === sample.id
                        ? "bg-sinapgreen-500 text-black"
                        : "bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    {sample.name || "Sem nome"} ({count})
                  </button>
                );
              })}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              Peças cadastradas (clique para editar)
            </p>
            <div className="max-h-[330px] space-y-3 overflow-auto pr-1">
              {visiblePieces.length ? (
                visiblePieces.map((piece) => {
                  const sampleName =
                    samples.find((sample) => sample.id === piece.sampleId)
                      ?.name || "Amostra vinculada";
                  const samplePieces = pieces.filter(
                    (candidate) => candidate.sampleId === piece.sampleId,
                  );
                  const indexInSample = samplePieces.findIndex(
                    (candidate) => candidate.id === piece.id,
                  );

                  return (
                    <RowCard
                      key={piece.id}
                      title={
                        piece.sourceLabel || piece.fileName || "Peça sem nome"
                      }
                      subtitle={`${sampleName} • ${piece.exposureSeconds}s • ${piece.previewKind === "video" ? "Vídeo" : "Imagem"}`}
                      badge={piece.sourceType === "url" ? "URL" : "arquivo"}
                      thumbnail={<PieceThumbnail piece={piece} />}
                      selected={piece.id === selectedPieceId}
                      orientation="vertical"
                      onClick={() => onPieceSelect(piece.id)}
                      onEdit={() => onPieceSelect(piece.id)}
                      onDelete={() => onPieceDelete(piece.id)}
                      onMoveLeft={() => onPieceMove(piece.id, -1)}
                      onMoveRight={() => onPieceMove(piece.id, 1)}
                      moveLeftDisabled={indexInSample <= 0}
                      moveRightDisabled={
                        indexInSample >= samplePieces.length - 1
                      }
                    />
                  );
                })
              ) : (
                <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  {pieces.length === 0
                    ? "Nenhuma peça criada ainda. Envie uma imagem ou vídeo acima e clique em Adicionar peça."
                    : "Nenhuma peça cadastrada para esta amostra."}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </CardPanel>
  );
}
