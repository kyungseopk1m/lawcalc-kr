import { useState, type InputHTMLAttributes } from "react";

import { formatWonInput, wonInputError } from "../../lib/format-won";
import { cn } from "../../lib/utils";

export function Input({ className, type, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

// 소수점을 치는 즉시 없애면 다음 키가 정수부에 붙는다(1.50 → 150).
// 계산에는 기존 원 단위 절사값을 보내고, 편집을 마칠 때까지 소수부를 보여 준다.
export function WonInput({
  value,
  onChange,
  onBlur,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const [draft, setDraft] = useState<{ raw: string; formatted: string } | null>(null);
  const error = typeof value === "string" && !props.disabled ? wonInputError(value) : undefined;
  const hint = props["aria-describedby"] ? undefined : error;
  return (
    <Input
      {...props}
      aria-invalid={error ? true : props["aria-invalid"]}
      aria-description={hint ?? props["aria-description"]}
      title={hint ?? props.title}
      className={cn(props.className, error && "border-red-600 focus-visible:ring-red-600")}
      value={draft && draft.formatted === value ? draft.raw : value}
      onChange={(event) => {
        const raw = event.currentTarget.value;
        setDraft(
          raw.includes(".") && !wonInputError(raw) ? { raw, formatted: formatWonInput(raw) } : null,
        );
        onChange?.(event);
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
