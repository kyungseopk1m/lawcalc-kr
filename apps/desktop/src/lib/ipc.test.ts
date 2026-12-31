import { afterEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { ask } from "@tauri-apps/plugin-dialog";
import { calculateInterest, STANDARD_DISCLAIMER } from "@lawcalc-kr/core-engine";
import { confirmLoad, ipc } from "./ipc";
import { setLcalcDocumentDirty } from "./lcalc-dirty-state";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: vi.fn() }));

describe("파일 열기", () => {
  afterEach(() => {
    for (const key of ["interest", "case-title", "compensation-death"] as const)
      setLcalcDocumentDirty(key, false);
    vi.resetAllMocks();
  });

  it("선택 중 바뀐 입력도 확인하고 취소하면 파일을 넘기지 않는다", async () => {
    const options = {
      mode: "period",
      leapYear: "fixed365",
      includeFirstDay: false,
      rounding: "floor",
    } as const;
    const input = {
      principal: 10000,
      startDate: "2026-01-01",
      endDate: "2026-02-01",
      legalRatePreset: "civil",
      options,
    } as const;
    vi.mocked(invoke).mockResolvedValue({
      schemaVersion: "1",
      appVersion: "test",
      dataVersion: "legal-rates/v1.0.1",
      createdAt: "2026-02-02T00:00:00Z",
      input,
      options,
      result: calculateInterest(input),
      disclaimer: STANDARD_DISCLAIMER,
    });
    vi.mocked(ask).mockResolvedValue(false);
    const pending = ipc.loadLcalc("interest");
    setLcalcDocumentDirty("interest", true);
    expect(await pending).toBeNull();
    expect(ask).toHaveBeenCalledOnce();
    setLcalcDocumentDirty("compensation-death", true);
    await expect(ipc.loadLcalc("compensation-death")).rejects.toThrow(/사건 열기/);
    expect(ask).toHaveBeenCalledOnce();
  });
  it("손상된 파일은 확인 창을 띄우기 전에 거부한다", async () => {
    setLcalcDocumentDirty("interest", true);
    vi.mocked(invoke).mockResolvedValue({ kind: "interest", schemaVersion: "3" });
    await expect(ipc.loadLcalc("interest")).rejects.toThrow();
    expect(ask).not.toHaveBeenCalled();
  });
  it("확인 창이 실패하면 파일을 열지 않았다고 알린다", async () => {
    setLcalcDocumentDirty("interest", true);
    vi.mocked(ask).mockRejectedValue("확인 창 오류");
    await expect(confirmLoad("interest")).rejects.toThrow("확인 창을 열지 못해");
  });
  it("다른 탭의 변경은 유지되므로 묻지 않는다", async () => {
    setLcalcDocumentDirty("interest", true);
    vi.mocked(invoke).mockResolvedValue({ kind: "period" });
    expect(await ipc.loadLcalc("period")).toEqual({ kind: "period" });
    expect(ask).not.toHaveBeenCalled();
  });
  it("사건 열기로 단일 파일을 열 때 바뀌는 탭 이름을 알려 준다", async () => {
    setLcalcDocumentDirty("interest", true);
    vi.mocked(ask).mockResolvedValue(false);
    await confirmLoad("interest", true);
    expect(ask).toHaveBeenCalledWith(expect.stringContaining("이자 계산 탭"), expect.anything());
  });
  it("사건명만 바꿔도 사건 교체 전에 묻는다", async () => {
    setLcalcDocumentDirty("case-title", true);
    vi.mocked(ask).mockResolvedValue(false);
    expect(await confirmLoad("case", true)).toBe(false);
  });
  it("사건 열기로 부상 파일을 열면 초기화되는 사망 탭도 확인한다", async () => {
    setLcalcDocumentDirty("compensation-death", true);
    vi.mocked(ask).mockResolvedValue(true);
    expect(await confirmLoad("compensation")).toBe(true);
    expect(ask).not.toHaveBeenCalled();
    expect(await confirmLoad("compensation", true)).toBe(true);
    expect(ask).toHaveBeenCalledOnce();
  });
  it("파일 선택 취소 시에는 묻지 않는다", async () => {
    setLcalcDocumentDirty("interest", true);
    vi.mocked(invoke).mockResolvedValue(null);
    expect(await ipc.loadLcalc("interest")).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
  it("Rust가 전달한 문자열을 오류 메시지로 보존한다", async () => {
    vi.mocked(invoke).mockRejectedValue("데이터 형식 오류");
    await expect(ipc.loadLcalc("auto")).rejects.toThrow("데이터 형식 오류");
  });
});
