import { Slider as S } from "radix-ui";

/** One thumb on a track, in the accent colour. */
export function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <S.Root
      className="relative flex h-5 w-full touch-none items-center select-none"
      value={[value]}
      min={min}
      max={max}
      step={step}
      onValueChange={([v]) => onChange(v!)}
    >
      <S.Track className="relative h-1 grow rounded-control bg-border">
        <S.Range className="absolute h-full rounded-control bg-accent" />
      </S.Track>
      <S.Thumb aria-label={label} className="focus-ring block size-4 rounded-full border-2 border-accent bg-bg" />
    </S.Root>
  );
}
