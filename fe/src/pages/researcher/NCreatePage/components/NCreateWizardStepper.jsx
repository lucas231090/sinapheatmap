import CheckIcon from "@mui/icons-material/Check";

export default function NCreateWizardStepper({ activeStep, labels }) {
  const gridColsClass =
    labels.length === 1
      ? "grid-cols-1"
      : labels.length === 2
        ? "sm:grid-cols-2"
        : labels.length === 3
          ? "sm:grid-cols-3"
          : "sm:grid-cols-2 xl:grid-cols-4";

  return (
    <ol className={`grid gap-3 ${gridColsClass}`} aria-label="Etapas">
      {labels.map((label, index) => {
        const stepNumber = index + 1;
        const isActive = stepNumber === activeStep;
        const isDone = stepNumber < activeStep;

        return (
          <li
            key={label}
            aria-current={isActive ? "step" : undefined}
            className={`flex items-center rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
              isActive
                ? "border-sinapgreen-500 bg-cyan-50 dark:bg-slate-900 text-black dark:text-white shadow-sm"
                : isDone
                  ? "border-cyan-200 bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                  : "border-slate-200 bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500"
            }`}
          >
            <span
              aria-hidden="true"
              className={`mr-3 inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                isActive || isDone
                  ? "bg-sinapgreen-500 text-black"
                  : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
              }`}
            >
              {isDone ? <CheckIcon sx={{ fontSize: 16 }} /> : stepNumber}
            </span>
            <span className="truncate">
              <span className="sr-only">
                {`Etapa ${stepNumber}${isDone ? " (concluída)" : ""}: `}
              </span>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
