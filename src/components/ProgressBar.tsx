import { cn } from "@/lib/ui";

type ProgressBarProps = {
  value: number;
  className?: string;
  barClassName?: string;
};

export function ProgressBar({ value, className, barClassName }: ProgressBarProps) {
  const percentage = Math.min(100, Math.max(0, Math.round(value * 100)));

  return (
    <div
      className={cn(
        "h-4 w-full overflow-hidden rounded-full border-2 border-ink/15 bg-white/70 shadow-inner",
        className
      )}
      aria-label={`進捗 ${percentage}%`}
    >
      <div
        className={cn(
          "h-full rounded-full bg-gradient-to-r from-mint via-honey to-berry transition-all duration-500",
          barClassName
        )}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
}
