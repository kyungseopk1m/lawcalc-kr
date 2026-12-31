import { useEffect, useState, type ChangeEvent } from "react";

import { formatWonInput, parseWonAmount, wonInputError } from "../../lib/format-won";
import { WonInput } from "../ui/input";

interface PrincipalInputProps {
  value: number;
  error?: string;
  onChange: (value: number) => void;
}

function display(value: number): string {
  return value > 0 ? formatWonInput(String(value)) : "";
}

export function PrincipalInput({ value, error, onChange }: PrincipalInputProps) {
  // 잘못 친 글자를 지우지 않고 그대로 보여야 사용자가 무엇이 거절됐는지 안다.
  const [text, setText] = useState(() => display(value));
  const inputError = wonInputError(text);

  // 파일 불러오기·초기화처럼 밖에서 값이 바뀌면 칸을 그 값으로 맞춘다.
  useEffect(() => {
    setText((current) => {
      // 잘못된 글자는 0 으로 알렸으므로 그 경우도 "같은 값"으로 본다.
      const own = wonInputError(current) ? 0 : parseWonAmount(current, 0);
      return own === value ? current : display(value);
    });
  }, [value]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    if (wonInputError(raw)) {
      setText(raw);
      onChange(0);
      return;
    }
    const amount = parseWonAmount(raw, 0);
    setText(formatWonInput(raw));
    onChange(amount);
  };
  const errorId = "principal-error";
  const shownError = inputError ?? error;

  return (
    <label className="grid gap-2 text-sm font-medium">
      원금
      <WonInput
        aria-describedby={shownError ? errorId : undefined}
        aria-invalid={Boolean(shownError)}
        inputMode="numeric"
        placeholder="예: 10,000,000"
        value={text}
        onChange={handleChange}
      />
      {shownError ? (
        <span id={errorId} className="text-xs font-normal text-red-600">
          {shownError}
        </span>
      ) : null}
    </label>
  );
}
