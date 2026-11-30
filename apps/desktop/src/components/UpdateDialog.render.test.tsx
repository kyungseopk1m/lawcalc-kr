// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

import type { UpdaterApi, UpdaterState } from "../hooks/useUpdater";
import { setLcalcDocumentDirty } from "../lib/lcalc-dirty-state";
import { UpdateDialog } from "./UpdateDialog";

/**
 * Windows 설치기는 설치 단계에서 앱을 바로 종료한다. 미저장 변경이 있으면 설치를 시작하는
 * 버튼("지금 업데이트", 다운로드 오류 뒤 "다시 시도")을 막는지 확인한다.
 */
afterEach(() => {
  act(() => setLcalcDocumentDirty("interest", false));
  cleanup();
});

function api(state: UpdaterState): UpdaterApi {
  const noop = vi.fn(async () => {});
  return {
    state,
    checkNow: noop,
    confirmInstall: noop,
    dismiss: vi.fn(),
    relaunch: noop,
    retry: noop,
  };
}

const available: UpdaterState = {
  status: "available",
  version: "9.9.9",
  notes: "",
};
const downloadError: UpdaterState = {
  status: "error",
  message: "x",
  previous: "downloading",
};

describe("UpdateDialog 미저장 변경 가드", () => {
  it("저장할 것이 없으면 지금 업데이트를 누를 수 있다", () => {
    render(<UpdateDialog api={api(available)} />);
    expect(screen.getByRole("button", { name: /지금 업데이트/ }).hasAttribute("disabled")).toBe(
      false,
    );
  });

  it("미저장 변경이 있으면 지금 업데이트를 막는다", () => {
    act(() => setLcalcDocumentDirty("interest", true));
    render(<UpdateDialog api={api(available)} />);
    expect(screen.getByRole("button", { name: /지금 업데이트/ }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.getByText(/먼저 저장해 주세요/)).toBeTruthy();
  });

  it("다운로드 오류의 다시 시도도 막는다", () => {
    act(() => setLcalcDocumentDirty("interest", true));
    render(<UpdateDialog api={api(downloadError)} />);
    expect(screen.getByRole("button", { name: /다시 시도/ }).hasAttribute("disabled")).toBe(true);
  });
});
