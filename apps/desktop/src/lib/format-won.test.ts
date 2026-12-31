import { describe, expect, it } from "vitest";

import { formatWonInput, parseWonAmount, parseWonText } from "./format-won";

describe("formatWonInput", () => {
  it("빈 입력은 빈 문자열 반환", () => {
    expect(formatWonInput("")).toBe("");
  });

  it("0 은 콤마 없이 0 으로 표시", () => {
    expect(formatWonInput("0")).toBe("0");
  });

  it("천 단위 미만은 콤마 없이 표시", () => {
    expect(formatWonInput("1000")).toBe("1,000");
  });

  it("백만 단위는 콤마 표기", () => {
    expect(formatWonInput("1000000")).toBe("1,000,000");
  });

  it("이미 콤마가 포함된 입력은 재포맷", () => {
    expect(formatWonInput("1,000,000")).toBe("1,000,000");
  });

  it("잘못된 콤마 위치도 digit 만 추출해 재포맷", () => {
    expect(formatWonInput("1,00,00,00")).toBe("1,000,000");
  });

  it.each([
    "-1000",
    "천만원",
    "10만",
    "1.5억",
    "100won",
    "1e5",
    "1 2",
    "1.2.3",
    "9007199254740993",
  ])("잘못된 원문 %s 유지, 계산 시 거부", (raw) => {
    expect(formatWonInput(raw)).toBe(raw);
    expect(parseWonText(raw)).toBe(raw);
    expect(() => parseWonAmount(raw, 999)).toThrow(/금액/);
  });

  it("소수점 이하는 버린다 (정수부만 사용)", () => {
    // 이전에는 소수점만 지워 "1000.5" 가 10,005 로 읽혔다 (자릿수가 붙어 10배).
    expect(formatWonInput("1000.5")).toBe("1,000");
  });

  it("1조 이상 매우 큰 수도 콤마 표기", () => {
    expect(formatWonInput("1000000000000")).toBe("1,000,000,000,000");
  });

  it("앞에 0 이 붙은 입력은 Number 변환 후 leading-zero 제거", () => {
    expect(formatWonInput("00012345")).toBe("12,345");
  });

  it("양 끝 공백은 strip", () => {
    expect(formatWonInput("  1000  ")).toBe("1,000");
  });
});

describe("parseWonText", () => {
  it("빈 입력은 빈 문자열", () => {
    expect(parseWonText("")).toBe("");
  });

  it("콤마 strip", () => {
    expect(parseWonText("1,000,000")).toBe("1000000");
  });

  it("비 digit 은 제거", () => {
    expect(parseWonText("1,000원")).toBe("1000");
  });

  it("leading-zero 는 string 단계에서 유지 (Number 변환은 caller 책임)", () => {
    expect(parseWonText("00012")).toBe("00012");
  });
});

describe("parseWonAmount", () => {
  it("빈 입력은 fallback (기본 0) 반환", () => {
    expect(parseWonAmount("")).toBe(0);
    expect(parseWonAmount("", 999)).toBe(999);
  });

  it("정상 입력은 Number 변환", () => {
    expect(parseWonAmount("1,000,000")).toBe(1_000_000);
  });

  it("정확하게 표현할 수 있는 정수 최댓값까지 허용", () => {
    expect(parseWonAmount("9,007,199,254,740,991원")).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("leading-zero 는 Number 변환 시 제거", () => {
    expect(parseWonAmount("00012345")).toBe(12345);
  });

  it("소수점 이하를 붙여 읽지 않는다", () => {
    // 소수점만 지우면 "30,000,000.00" 이 3,000,000,000 이 되어 100배로 부풀었다.
    expect(parseWonText("30,000,000.00")).toBe("30000000");
    expect(parseWonAmount("30,000,000.00")).toBe(30_000_000);
    expect(parseWonAmount("1.5")).toBe(1);
    expect(parseWonAmount("0.99")).toBe(0);
    expect(formatWonInput("30,000,000.00")).toBe("30,000,000");
  });
});
