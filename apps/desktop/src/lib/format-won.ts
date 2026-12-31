const wonFormatter = new Intl.NumberFormat("ko-KR");

const wonDisplayFormatter = new Intl.NumberFormat("ko-KR", {
  maximumFractionDigits: 0,
});

/**
 * 금액을 "1,234원" 표기로 변환한다. 화면·결과 카드·클립보드 공통 단일 출처.
 * (이전엔 6개 파일에 동일 정의가 흩어져 있어 표기 변경 시 drift 위험이 있었다.)
 */
export function formatWon(value: number): string {
  return `${wonDisplayFormatter.format(value)}원`;
}

// 입력 중 천 단위 구분자가 움직일 수 있으므로 쉼표는 다시 배치한다.
// 글자·부호를 지우면 다른 금액이 되므로, 해석할 수 없는 입력은 원문을 남긴다.
function wonDigits(text: string): string | undefined {
  if (!text.trim()) return "";
  const match = /^([\d,]+)(?:\.\d*)?\s*원?$/.exec(text.trim());
  const digits = match?.[1]?.replaceAll(",", "");
  return digits && Number.isSafeInteger(Number(digits)) ? digits : undefined;
}

export function wonInputError(text: string): string | undefined {
  if (wonDigits(text) !== undefined) return undefined;
  return "금액을 숫자로만 입력해 주세요. 음수와 억·만 같은 단위는 쓸 수 없습니다. 최대 9,007,199,254,740,991원입니다.";
}

export function formatWonInput(text: string): string {
  const digits = wonDigits(text);
  if (digits === undefined) return text;
  return digits ? wonFormatter.format(Number(digits)) : "";
}

/** 입력란에 보관할 문자열. 계산에는 parseWonAmount를 사용한다. */
export function parseWonText(text: string): string {
  return wonDigits(text) ?? text;
}

export function parseWonAmount(text: string, fallback = 0): number {
  const digits = wonDigits(text);
  if (digits === undefined) throw new Error(wonInputError(text));
  return digits === "" ? fallback : Number(digits);
}
