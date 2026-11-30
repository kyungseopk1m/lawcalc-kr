// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { ErrorBoundary } from "./ErrorBoundary";

afterEach(cleanup);

let shouldThrow = true;
function Bomb() {
  if (shouldThrow) throw new Error("깨진 결과");
  return <p>정상 화면</p>;
}

describe("ErrorBoundary", () => {
  it("한 화면의 렌더 오류를 안내로 바꾸고 형제 화면은 남긴다", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    shouldThrow = true;
    render(
      <>
        <ErrorBoundary label="손해배상">
          <Bomb />
        </ErrorBoundary>
        <p>다른 탭</p>
      </>,
    );
    expect(screen.getByText(/손해배상 화면을 그리다 오류가 났습니다/)).toBeTruthy();
    expect(screen.getByText("다른 탭")).toBeTruthy();

    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: "이 화면 다시 열기" }));
    expect(screen.getByText("정상 화면")).toBeTruthy();
  });
});
