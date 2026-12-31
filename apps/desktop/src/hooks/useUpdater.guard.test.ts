// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

/**
 * 업데이트 흐름: 다운로드와 설치를 나눠, Windows 에서는 설치 직전(다운로드 중 생긴 변경 포함)에
 * 미저장 여부를 다시 보고, 재시작은 설치가 끝난 뒤에만 연다.
 */
const fake = {
  download: vi.fn<(cb: (e: unknown) => void) => Promise<void>>(),
  install: vi.fn<() => Promise<void>>(),
};

vi.mock("@tauri-apps/plugin-updater", () => ({
  check: vi.fn(() => Promise.resolve({ version: "9.9.9", body: "", ...fake })),
}));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn() }));

const originalUa = navigator.userAgent;
function setUa(ua: string) {
  Object.defineProperty(navigator, "userAgent", { value: ua, configurable: true });
}

async function setup(ua: string) {
  setUa(ua);
  vi.resetModules();
  const dirty = await import("../lib/lcalc-dirty-state");
  const { useUpdater } = await import("./useUpdater");
  const hook = renderHook(() => useUpdater());
  await waitFor(() => expect(hook.result.current.state.status).toBe("available"));
  return { hook, dirty };
}

beforeEach(() => {
  fake.download.mockReset();
  fake.install.mockReset();
});
afterEach(() => setUa(originalUa));

describe("useUpdater", () => {
  it("Windows: 다운로드 중 생긴 변경이 있으면 설치하지 않고 대기한다", async () => {
    const { hook, dirty } = await setup("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
    fake.download.mockImplementation(() => {
      dirty.setLcalcDocumentDirty("interest", true);
      return Promise.resolve();
    });
    await act(() => hook.result.current.confirmInstall());
    expect(fake.install).not.toHaveBeenCalled();
    expect(hook.result.current.state.status).toBe("downloaded");

    act(() => hook.result.current.dismiss());
    expect(hook.result.current.state.status).toBe("idle");
    act(() => dirty.setLcalcDocumentDirty("interest", false));
    await act(() => hook.result.current.checkNow());
    expect(hook.result.current.state.status).toBe("downloaded");
    fake.install.mockResolvedValue();
    await act(() => hook.result.current.confirmInstall());
    expect(fake.download).toHaveBeenCalledTimes(1);
    expect(fake.download).toHaveBeenCalledWith(expect.any(Function), { timeout: 120_000 });
    expect(fake.install).toHaveBeenCalledTimes(1);
  });

  it("설치 후 저장하러 창을 닫으면 재설치 없이 재시작 단계로 돌아온다", async () => {
    const { hook, dirty } = await setup("Macintosh");
    const { relaunch } = await import("@tauri-apps/plugin-process");
    vi.mocked(relaunch)
      .mockReset()
      .mockRejectedValueOnce(new Error("중단"))
      .mockResolvedValue(undefined);
    await act(() => hook.result.current.confirmInstall());
    act(() => hook.result.current.dismiss());
    await act(() => hook.result.current.checkNow());
    expect(hook.result.current.state.status).toBe("ready");
    dirty.setLcalcDocumentDirty("case-title", true);
    await act(() => hook.result.current.relaunch());
    expect(relaunch).not.toHaveBeenCalled();
    dirty.setLcalcDocumentDirty("case-title", false);
    await act(() => hook.result.current.relaunch());
    expect(hook.result.current.state).toMatchObject({ status: "error", previous: "relaunch" });
    await act(() => hook.result.current.retry());
    expect(relaunch).toHaveBeenCalledTimes(2);
    expect(fake.install).toHaveBeenCalledOnce();
    expect(fake.download).toHaveBeenCalledOnce();
  });

  it("재시작은 Finished 이벤트가 아니라 설치가 끝난 뒤에 열린다", async () => {
    const { hook } = await setup("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)");
    fake.download.mockImplementation((cb) => {
      cb({ event: "Finished" });
      return Promise.resolve();
    });
    let finishInstall: () => void = () => {};
    fake.install.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishInstall = resolve;
        }),
    );
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = hook.result.current.confirmInstall();
    });
    await waitFor(() => expect(fake.install).toHaveBeenCalled());
    expect(hook.result.current.state.status).toBe("installing");
    await act(async () => {
      finishInstall();
      await pending;
    });
    expect(hook.result.current.state.status).toBe("ready");
  });
});
