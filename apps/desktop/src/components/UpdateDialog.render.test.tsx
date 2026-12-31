// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { UpdaterApi, UpdaterState } from "../hooks/useUpdater";
import { setLcalcDocumentDirty } from "../lib/lcalc-dirty-state";
import { useFormShortcuts } from "../hooks/use-form-shortcuts";
import { UpdateDialog } from "./UpdateDialog";

/**
 * Windows 설치기는 설치 단계에서 앱을 바로 종료한다. 미저장 변경이 있으면 설치를 시작하는
 * 버튼("지금 업데이트", 다운로드 오류 뒤 "다시 시도", 받은 뒤 "지금 설치")을 막는지 확인한다.
 * macOS 는 설치가 앱을 끄지 않으므로 막지 않고 재시작 단계에서만 막는다.
 */
afterEach(() => {
  act(() => setLcalcDocumentDirty("interest", false));
  cleanup();
});

function api(state: UpdaterState, installExitsApp = true): UpdaterApi {
  const noop = vi.fn(async () => {});
  return {
    state,
    installExitsApp,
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

const disabled = (name: RegExp) => screen.getByRole("button", { name }).hasAttribute("disabled");

describe("UpdateDialog 미저장 변경 가드", () => {
  it("저장할 것이 없으면 지금 업데이트를 누를 수 있다", () => {
    render(<UpdateDialog api={api(available)} />);
    expect(disabled(/지금 업데이트/)).toBe(false);
  });

  it("Windows 에서 미저장 변경이 있으면 지금 업데이트를 막는다", () => {
    act(() => setLcalcDocumentDirty("interest", true));
    render(<UpdateDialog api={api(available)} />);
    expect(disabled(/지금 업데이트/)).toBe(true);
    expect(screen.getByText(/먼저 저장해 주세요/)).toBeTruthy();
  });

  it("macOS 에서는 미저장 변경이 있어도 받기·설치는 막지 않는다", () => {
    act(() => setLcalcDocumentDirty("interest", true));
    render(<UpdateDialog api={api(available, false)} />);
    expect(disabled(/지금 업데이트/)).toBe(false);
  });

  it("Windows 에서 다운로드 오류의 다시 시도도 막는다", () => {
    act(() => setLcalcDocumentDirty("interest", true));
    render(<UpdateDialog api={api(downloadError)} />);
    expect(disabled(/다시 시도/)).toBe(true);
  });

  it("받은 뒤 설치 대기 상태에서는 저장 전까지 지금 설치를 막는다", () => {
    act(() => setLcalcDocumentDirty("interest", true));
    render(<UpdateDialog api={api({ status: "downloaded" })} />);
    expect(disabled(/지금 설치/)).toBe(true);
    act(() => setLcalcDocumentDirty("interest", false));
    expect(disabled(/지금 설치/)).toBe(false);
  });

  it("사건명만 바꿔도 미저장으로 보고 막는다", () => {
    act(() => setLcalcDocumentDirty("case-title", true));
    render(<UpdateDialog api={api(available)} />);
    expect(disabled(/지금 업데이트/)).toBe(true);
    act(() => setLcalcDocumentDirty("case-title", false));
  });
});

describe("업데이트 창 키보드", () => {
  it("창 안에서 포커스를 순환하고 닫을 때 원래 칸으로 복귀한다", () => {
    const control = api(available);
    const save = vi.fn();
    const calculate = vi.fn();
    function Probe({ open }: { open: boolean }) {
      useFormShortcuts({ onSave: save, onCalculate: calculate });
      return (
        <>
          <input aria-label="테스트 원금" />
          {open && <UpdateDialog api={control} />}
        </>
      );
    }
    const view = render(<Probe open={false} />);
    const field = screen.getByRole("textbox");
    field.focus();
    view.rerender(<Probe open />);
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    const install = screen.getByRole("button", { name: "지금 업데이트" });
    expect(document.activeElement).toBe(install);
    fireEvent.keyDown(install, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getAllByRole("button")[0]);
    const buttons = screen.getAllByRole("button");
    expect(fireEvent.keyDown(buttons[0]!, { key: "Tab" })).toBe(false);
    expect(document.activeElement).toBe(buttons[1]);
    fireEvent.keyDown(buttons[1]!, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(dialog, { key: "s", ctrlKey: true });
    fireEvent.keyDown(dialog, { key: "Enter", metaKey: true });
    expect(save).not.toHaveBeenCalled();
    expect(calculate).not.toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(control.dismiss).toHaveBeenCalledOnce();
    view.rerender(<Probe open={false} />);
    expect(document.activeElement).toBe(field);
    fireEvent.keyDown(field, { key: "s", ctrlKey: true });
    expect(save).toHaveBeenCalledOnce();
  });
  it("릴리스 노트와 버튼 사이를 양방향으로 이동한다", () => {
    render(<UpdateDialog api={api({ status: "available", version: "1.0", notes: "내용" })} />);
    const first = screen.getAllByRole("button")[0]!;
    first.focus();
    fireEvent.keyDown(first, { key: "Tab" });
    const notes = screen.getByLabelText("릴리스 노트");
    expect(document.activeElement).toBe(notes);
    fireEvent.keyDown(notes, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(first);
  });

  it("확인 중에는 Esc로 닫거나 Tab으로 배경에 갈 수 없다", () => {
    const control = api({ status: "checking" });
    render(<UpdateDialog api={control} />);
    const dialog = screen.getByRole("dialog");
    expect(fireEvent.keyDown(dialog, { key: "Tab" })).toBe(false);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(control.dismiss).not.toHaveBeenCalled();
  });
});
