import { relaunch as relaunchProcess } from "@tauri-apps/plugin-process";
import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";
import { useCallback, useEffect, useRef, useState } from "react";

import { hasUnsavedLcalcChangesNow } from "../lib/lcalc-dirty-state";

/**
 * Windows 설치기(passive)는 설치 단계에서 앱을 바로 종료한다(창 닫기 확인을 거치지 않음).
 * macOS 는 번들만 교체하고 앱은 살아 있어 재시작 단계에서 저장을 확인할 수 있다.
 */
const INSTALL_EXITS_APP = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);

/**
 * 인앱 업데이터 state machine — hop 패턴 차용 (5 단계).
 *
 * 흐름:
 *   Idle ──check()──▶ Available ──confirm──▶ Downloading ──install 완료──▶ Ready ──relaunch──▶ (앱 재시작)
 *                                              └─ Windows·미저장 ─▶ Downloaded ──저장 후 confirm──▶ install
 *                          │                       │                   │
 *                          └──── later ──────▶ Idle│                   │
 *                                                  └──── error ───▶ Error ──retry──▶ 직전 단계
 *
 * 체크 실패는 자동/수동에 따라 다르게 다룬다.
 *
 * - 자동(앱 시작 시): 조용히 `Idle`. 이 앱은 오프라인 사용이 정상 시나리오라
 *   인터넷이 없는 사용자에게 매 실행마다 오류창을 띄우면 안 된다.
 * - 수동(정보 다이얼로그의 "업데이트 확인"): 사용자가 결과를 기다리고 있으므로
 *   "최신 버전"과 "확인 실패"를 반드시 구분해 보여준다. 이 구분이 없으면
 *   방화벽/프록시로 check() 가 죽어도 사용자·개발자 모두 알 방법이 없다.
 */
export type UpdaterState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "uptodate" }
  | { status: "available"; version: string; notes?: string | undefined }
  | { status: "downloading"; downloaded: number; contentLength?: number | undefined }
  // 다운로드는 끝났지만 미저장 변경이 있어 설치(= Windows 에서 앱 종료)를 멈춘 상태.
  | { status: "downloaded" }
  | { status: "installing" }
  | { status: "ready" }
  | { status: "error"; message: string; previous: "checking" | "downloading" | "relaunch" };

export interface UpdaterApi {
  state: UpdaterState;
  /** 설치가 앱을 종료하는 플랫폼(Windows)인지. 참이면 설치 시작 전에 미저장 변경을 막는다. */
  installExitsApp: boolean;
  /** 사용자가 직접 요청한 확인. 결과(최신/신버전/실패)를 반드시 화면에 보여준다. */
  checkNow: () => Promise<void>;
  /** Available·Downloaded state 에서 사용자 confirm. download(이미 받았으면 생략) + install. */
  confirmInstall: () => Promise<void>;
  /** Available state 에서 "나중에" 선택. Idle 로 dismiss. */
  dismiss: () => void;
  /** Ready state 에서 사용자 "재시작" 클릭. 앱 종료 + 재실행. */
  relaunch: () => Promise<void>;
  /** Error state 에서 "다시 시도" 클릭. previous 단계 재실행. */
  retry: () => Promise<void>;
}

export function useUpdater(): UpdaterApi {
  const [state, setState] = useState<UpdaterState>({ status: "idle" });
  const pendingRef = useRef<Update | null>(null);
  const downloadedRef = useRef(false);
  // 저장하러 창을 닫아도 받은 파일과 설치 완료 상태는 앱을 종료할 때까지 보존한다.
  const installedRef = useRef(false);

  // 시작 시 자동 확인이 늦게 끝나도 사용자가 다시 확인한 결과를 덮지 않는다.
  const checkId = useRef(0);
  const runCheck = useCallback(async (manual: boolean) => {
    const id = ++checkId.current;
    if (manual) {
      setState({ status: "checking" });
    }
    try {
      // 모달이 열린 동안 저장할 수 없으므로 네트워크 대기를 제한한다.
      const update = await check({ timeout: 15_000 });
      if (id !== checkId.current) {
        await update?.close();
        return;
      }
      if (!update) {
        setState(manual ? { status: "uptodate" } : { status: "idle" });
        return;
      }
      pendingRef.current = update;
      downloadedRef.current = false;
      setState({
        status: "available",
        version: update.version,
        notes: update.body,
      });
    } catch (err) {
      if (id !== checkId.current) return;
      // signing key 미설정 / 네트워크 실패 / endpoint 미설정 모두 여기로.
      if (import.meta.env.DEV) {
        console.debug("[useUpdater] check failed:", err);
      }
      if (!manual) {
        // 자동 체크의 의도된 noop. 오프라인 사용자를 방해하지 않는다.
        setState({ status: "idle" });
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      setState({ status: "error", message, previous: "checking" });
    }
  }, []);

  const runInstall = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) {
      setState({ status: "idle" });
      return;
    }
    // 다운로드 중에 생긴 변경까지 막으려고 설치 직전에 다시 확인한다.
    if (INSTALL_EXITS_APP && hasUnsavedLcalcChangesNow()) {
      setState({ status: "downloaded" });
      return;
    }
    try {
      setState({ status: "installing" });
      await pending.install();
      installedRef.current = true;
      // Finished 이벤트는 서명 검증·설치 전에 오므로 재시작은 설치가 끝난 뒤에 연다.
      setState({ status: "ready" });
    } catch (err) {
      downloadedRef.current = false;
      const message = err instanceof Error ? err.message : String(err);
      setState({ status: "error", message, previous: "downloading" });
    }
  }, []);

  const runDownloadAndInstall = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) {
      setState({ status: "idle" });
      return;
    }
    if (!downloadedRef.current) {
      try {
        let downloaded = 0;
        let contentLength: number | undefined;
        setState({ status: "downloading", downloaded: 0, contentLength });
        await pending.download(
          (event: DownloadEvent) => {
            if (event.event === "Started") {
              contentLength = event.data.contentLength;
              setState({ status: "downloading", downloaded: 0, contentLength });
            } else if (event.event === "Progress") {
              downloaded += event.data.chunkLength;
              setState({ status: "downloading", downloaded, contentLength });
            }
          },
          { timeout: 120_000 },
        );
        downloadedRef.current = true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setState({ status: "error", message, previous: "downloading" });
        return;
      }
    }
    await runInstall();
  }, [runInstall]);

  const checkNow = useCallback(async () => {
    if (installedRef.current) return setState({ status: "ready" });
    if (downloadedRef.current) return setState({ status: "downloaded" });
    await runCheck(true);
  }, [runCheck]);

  const confirmInstall = useCallback(async () => {
    await runDownloadAndInstall();
  }, [runDownloadAndInstall]);

  const dismiss = useCallback(() => {
    if (!downloadedRef.current || installedRef.current) pendingRef.current = null;
    setState({ status: "idle" });
  }, []);

  const relaunch = useCallback(async () => {
    if (hasUnsavedLcalcChangesNow()) return setState({ status: "ready" });
    try {
      await relaunchProcess();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setState({ status: "error", message, previous: "relaunch" });
    }
  }, []);

  const retry = useCallback(async () => {
    if (state.status !== "error") return;
    if (state.previous === "checking") {
      await runCheck(true);
    } else if (state.previous === "relaunch") {
      await relaunch();
    } else {
      await runDownloadAndInstall();
    }
  }, [state, runCheck, runDownloadAndInstall, relaunch]);

  // 앱 시작 시 1 회 백그라운드 체크 (hop 패턴: 시작 시만, 주기적 체크 없음).
  useEffect(() => {
    void runCheck(false);
  }, [runCheck]);

  return {
    state,
    installExitsApp: INSTALL_EXITS_APP,
    checkNow,
    confirmInstall,
    dismiss,
    relaunch,
    retry,
  };
}
