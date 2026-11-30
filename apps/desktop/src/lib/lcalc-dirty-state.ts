import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

export type LcalcDocumentKey =
  | "interest"
  | "inheritance"
  | "litigation-cost"
  | "appropriation"
  | "compensation"
  // 손해배상 사망 view. 부상 view 와 함께 마운트돼 있으므로 미저장 추적을 따로 둔다.
  | "compensation-death"
  | "period"
  | "deadline"
  // 사건 파일에 들어가는 사건명. 계산을 안 바꾸고 이름만 바꿔도 저장할 내용이 달라진다.
  | "case-title";

type Listener = () => void;

const dirtyByDocument = new Map<LcalcDocumentKey, boolean>();
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return [...dirtyByDocument.values()].some(Boolean);
}

export function createLcalcDirtySnapshot(value: unknown): string {
  return JSON.stringify(value);
}

export function setLcalcDocumentDirty(key: LcalcDocumentKey, dirty: boolean): void {
  if (dirtyByDocument.get(key) === dirty) {
    return;
  }
  dirtyByDocument.set(key, dirty);
  emit();
}

/** 렌더 밖(비동기 흐름)에서 지금 시점의 미저장 여부를 읽는다. */
export function hasUnsavedLcalcChangesNow(): boolean {
  return getSnapshot();
}

export function useHasUnsavedLcalcChanges(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useLcalcDirtyTracker(key: LcalcDocumentKey, snapshot: string) {
  const cleanSnapshotRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      setLcalcDocumentDirty(key, false);
    },
    [key],
  );

  useEffect(() => {
    if (cleanSnapshotRef.current === null) {
      cleanSnapshotRef.current = snapshot;
      setLcalcDocumentDirty(key, false);
      return;
    }

    setLcalcDocumentDirty(key, snapshot !== cleanSnapshotRef.current);
  }, [key, snapshot]);

  return useCallback(
    (cleanSnapshot = snapshot) => {
      cleanSnapshotRef.current = cleanSnapshot;
      setLcalcDocumentDirty(key, false);
    },
    [key, snapshot],
  );
}
