const SensorMetricCard = ({
  icon: Icon,
  label,
  value,
  unit,
  description,
}) => {
  const hasValue =
    value !== null && value !== undefined && value !== "";

  return (
    <div className="flex h-full min-h-[68px] min-w-0 flex-col justify-between rounded-pill border border-rule bg-paper p-2.5 transition-colors hover:border-rule-strong hover:bg-paper-2">
      <div className="flex min-w-0 items-center gap-1.5">
        {Icon && <Icon className="size-3.5 shrink-0 text-green" />}

        <span
          className="truncate text-xs leading-none text-ink-muted"
          title={label}
        >
          {label}
        </span>
      </div>

      <div className="mt-2 min-w-0">
        <div className="flex items-baseline gap-1">
          <span className="num truncate text-base font-semibold leading-none text-ink">
            {hasValue ? value : "--"}
          </span>

          {hasValue && unit && (
            <span className="num shrink-0 text-xs text-ink-muted">{unit}</span>
          )}
        </div>

        {description && (
          <p
            className="mt-1 truncate text-xs leading-none text-ink-muted"
            title={description}
          >
            {description}
          </p>
        )}
      </div>
    </div>
  );
};

export default SensorMetricCard;
