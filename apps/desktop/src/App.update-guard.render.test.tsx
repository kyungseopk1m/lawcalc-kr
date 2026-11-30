// @vitest-environment jsdom
/**
 * 앱 전체를 띄워 업데이트 미저장 가드와 이자 날짜 검사를 확인하는 회귀 테스트.
 * 2026-11-30 독립 검토에서 재현된 세 결함(사건명 미추적, 다운로드 중 변경, 렌더 중 날짜 예외).
 */
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ download: vi.fn(), install: vi.fn() }));
vi.mock("@tauri-apps/plugin-updater", () => ({
  check: () =>
    Promise.resolve({ version: "99.0.0", download: mocks.download, install: mocks.install }),
}));
// 앱 전체 마운트라 단독 2초대, 병렬 실행 부하에서 기본 5초를 넘길 수 있다.
vi.setConfig({ testTimeout: 30_000 });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
window.matchMedia = vi
  .fn()
  .mockImplementation(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
Object.defineProperty(navigator, "userAgent", {
  value: "Mozilla/5.0 (Windows NT 10.0)",
  configurable: true,
});

async function mount() {
  const { App } = await import("./App");
  const { ThemeProvider } = await import("./contexts/ThemeContext");
  const { ErrorBoundary } = await import("./components/ErrorBoundary");
  return render(
    <StrictMode>
      <ThemeProvider>
        <ErrorBoundary label="앱">
          <App />
        </ErrorBoundary>
      </ThemeProvider>
    </StrictMode>,
  );
}

it("Windows: 사건명만 바꿔도 지금 업데이트를 막는다", async () => {
  await mount();
  fireEvent.change(screen.getByLabelText("사건번호·사건명"), {
    target: { value: "미저장 사건명" },
  });
  const update = await screen.findByRole<HTMLButtonElement>("button", { name: "지금 업데이트" });
  expect(update.disabled).toBe(true);
});

it("Windows: 다운로드 중에 고친 내용이 있으면 설치 전에 멈춘다", async () => {
  let finish: () => void = () => {};
  mocks.download.mockImplementation(
    () =>
      new Promise<void>((r) => {
        finish = r;
      }),
  );
  await mount();
  const update = await screen.findByRole("button", { name: "지금 업데이트" });
  fireEvent.click(update);
  await screen.findByText("업데이트 다운로드 중…");
  fireEvent.change(screen.getByLabelText("사건번호·사건명"), {
    target: { value: "다운로드 중 입력" },
  });
  finish();
  await screen.findByText("업데이트를 받았습니다");
  expect(mocks.install).not.toHaveBeenCalled();
});

it("0099년 같은 날짜로 이율 구간을 채워도 앱이 멈추지 않는다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { container } = await mount();
  const tab = () => container.querySelector("#tabpanel-interest")!;
  const date = (i: number) => tab().querySelectorAll("input[type=date]")[i]!;
  const set = (i: number, value: string) => fireEvent.change(date(i), { target: { value } });
  const add = () =>
    fireEvent.click(
      [...tab().querySelectorAll("button")].find((x) => x.textContent?.trim() === "추가")!,
    );
  fireEvent.change(screen.getByLabelText("사건번호·사건명"), { target: { value: "다른 입력" } });
  set(0, "0099-01-01");
  set(1, "0100-01-01");
  add();
  add();
  set(3, "0099-01-01");
  set(4, "0099-01-02");
  set(5, "0099-01-03");
  set(6, "0100-01-01");
  expect(screen.queryByText(/화면을 그리다 오류가 났습니다/)).toBeNull();
  expect(screen.getByLabelText<HTMLInputElement>("사건번호·사건명").value).toBe("다른 입력");
});
