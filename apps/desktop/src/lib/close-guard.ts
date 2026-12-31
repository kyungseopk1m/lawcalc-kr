import { ask } from "@tauri-apps/plugin-dialog";
import { hasUnsavedLcalcChangesNow } from "./lcalc-dirty-state";

// Tauri는 콜백이 끝난 뒤 preventDefault 여부를 보고 창을 닫는다.
// macOS WKWebView의 window.confirm 대신 네이티브 확인 창을 쓴다.
export function createCloseGuard(onError: () => void) {
  let asking = false;
  return async (event: { preventDefault(): void }) => {
    if (asking) {
      event.preventDefault();
      return;
    }
    if (!hasUnsavedLcalcChangesNow()) return;
    asking = true;
    try {
      const close = await ask("저장하지 않은 내용이 있습니다. 저장하지 않고 창을 닫을까요?", {
        title: "LawCalc Korea",
        kind: "warning",
        okLabel: "저장하지 않고 닫기",
        cancelLabel: "취소",
      });
      if (!close) event.preventDefault();
    } catch {
      event.preventDefault();
      onError();
    } finally {
      asking = false;
    }
  };
}
