import { useEffect, useState, type ChangeEvent } from "react";

import { formatWonInput, parseWonAmount } from "../../lib/format-won";
import { Input } from "../ui/input";

interface PrincipalInputProps {
  value: number;
  error?: string;
  onChange: (value: number) => void;
}

// 숫자·쉼표·공백·소수부와 끝의 "원"만 받는다. "1억"·"5천만" 의 한글 단위를 지우고
// 남은 숫자(1원·5원)로 계산하던 것을 막는다. 단위를 해석하지 않는 이유: 한 글자씩
// 칠 때 "1.5억" 이 중간에 "15억" 으로 읽히는 등 더 그럴듯한 오답이 생긴다.
const WON_TEXT_PATTERN = /^\s*[\d,]*(\.\d*)?\s*원?\s*$/;
const UNIT_ERROR = "숫자로만 입력해 주세요. 억·만 같은 단위는 쓸 수 없습니다 (예: 100,000,000).";

function display(value: number): string {
  return value > 0 ? formatWonInput(String(value)) : "";
}

export function PrincipalInput({ value, error, onChange }: PrincipalInputProps) {
  // 잘못 친 글자를 지우지 않고 그대로 보여야 사용자가 무엇이 거절됐는지 안다.
  const [text, setText] = useState(() => display(value));
  const invalid = !WON_TEXT_PATTERN.test(text);

  // 파일 불러오기·초기화처럼 밖에서 값이 바뀌면 칸을 그 값으로 맞춘다.
  useEffect(() => {
    setText((current) => {
      // 잘못된 글자는 0 으로 알렸으므로 그 경우도 "같은 값"으로 본다.
      const own = WON_TEXT_PATTERN.test(current) ? parseWonAmount(current, 0) : 0;
      return own === value ? current : display(value);
    });
  }, [value]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    if (!WON_TEXT_PATTERN.test(raw)) {
      setText(raw);
      onChange(0);
      return;
    }
    const amount = parseWonAmount(raw, 0);
    setText(amount > 0 ? formatWonInput(raw) : raw.trim() === "" ? "" : raw);
    onChange(amount);
  };
  const errorId = "principal-error";
  const shownError = invalid ? UNIT_ERROR : error;

  return (
    <label className="grid gap-2 text-sm font-medium">
      원금
      <Input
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
