import {
  useCallback,
  useLayoutEffect,
  useState,
  useReducer,
  useRef,
  useSyncExternalStore,
} from "react";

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
export function hasUnsavedLcalcChangesNow(...keys: LcalcDocumentKey[]): boolean {
  if (keys.length) return keys.some((key) => dirtyByDocument.get(key));
  return getSnapshot();
}

export function useHasUnsavedLcalcChanges(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useLcalcDirtyTracker(key: LcalcDocumentKey, snapshot: string) {
  // 저장 응답이 오는 동안 편집할 수 있다. 파일에 쓴 값만 새 기준으로 잡고
  // 현재 화면과의 차이는 로드·초기화와 동일하게 렌더 후 비교한다.
  const [saved, setSaved] = useState(snapshot);
  useLayoutEffect(() => {
    setLcalcDocumentDirty(key, snapshot !== saved);
  }, [key, snapshot, saved]);

  useLayoutEffect(() => () => setLcalcDocumentDirty(key, false), [key]);

  return useCallback((cleanSnapshot = snapshot) => setSaved(cleanSnapshot), [snapshot]);
}

// 사건에 없는 탭은 초기화 후의 실제 입력을 기준으로 삼는다. 자정을 넘기면
// 오늘 날짜 기본값이 달라지므로 앱 시작 시점의 입력과 같다고 가정할 수 없다.
export function useCaseBaseline(snapshot: string, markClean: (value: string) => void) {
  const initial = useRef(snapshot);
  const [revision, advance] = useReducer((n: number) => n + 1, 0);
  const applied = useRef(0);
  const fromFile = useRef(false);
  useLayoutEffect(() => {
    if (revision === applied.current) return;
    applied.current = revision;
    initial.current = snapshot;
    if (fromFile.current) markClean(snapshot);
  }, [revision, snapshot, markClean]);
  return {
    pristine: () => snapshot === initial.current,
    // 수동 초기화도 자정을 넘기면 기본 날짜가 바뀐다. 빈 탭의 기준만 바꾸고
    // 사용자가 저장하기 전에는 파일의 저장 기준을 유지한다.
    resetManually: (reset: () => void) => {
      fromFile.current = false;
      reset();
      advance();
    },
    resetForCase: (reset: () => void) => {
      fromFile.current = true;
      reset();
      advance();
    },
  };
}
