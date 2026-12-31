import { afterEach, expect, it, vi } from "vitest";
import { ask } from "@tauri-apps/plugin-dialog";
import { createCloseGuard } from "./close-guard";
import { setLcalcDocumentDirty } from "./lcalc-dirty-state";

vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: vi.fn() }));

afterEach(() => {
  vi.resetAllMocks();
  setLcalcDocumentDirty("case-title", false);
  setLcalcDocumentDirty("interest", false);
});

it("저장한 뒤에는 묻지 않고 닫는다", async () => {
  const close = createCloseGuard(vi.fn());
  setLcalcDocumentDirty("interest", true);
  setLcalcDocumentDirty("interest", false);
  const event = { preventDefault: vi.fn() };
  await close(event);
  expect(ask).not.toHaveBeenCalled();
  expect(event.preventDefault).not.toHaveBeenCalled();
});

it.each([true, false])("사건명만 고쳐도 사용자의 닫기 선택(%s)을 따른다", async (answer) => {
  const close = createCloseGuard(vi.fn());
  setLcalcDocumentDirty("case-title", true);
  vi.mocked(ask).mockResolvedValueOnce(answer);
  const event = { preventDefault: vi.fn() };
  await close(event);
  expect(ask).toHaveBeenCalledOnce();
  expect(event.preventDefault).toHaveBeenCalledTimes(answer ? 0 : 1);
});

it("연속 요청과 확인 창 오류에서 입력을 지키고 재시도를 허용한다", async () => {
  setLcalcDocumentDirty("interest", true);
  const onError = vi.fn();
  const close = createCloseGuard(onError);
  vi.mocked(ask).mockRejectedValueOnce(new Error("dialog")).mockResolvedValueOnce(true);
  const event = { preventDefault: vi.fn() };
  await Promise.all([close(event), close(event)]);
  expect(ask).toHaveBeenCalledOnce();
  expect(onError).toHaveBeenCalledOnce();
  expect(event.preventDefault).toHaveBeenCalledTimes(2);
  await close(event);
  expect(ask).toHaveBeenCalledTimes(2);
  expect(event.preventDefault).toHaveBeenCalledTimes(2);
});
