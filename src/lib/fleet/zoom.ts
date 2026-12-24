export type ZoomDir = -1 | 1 | 0;

type ZoomHandler = (dir: ZoomDir) => void;
type ResetHandler = () => void;

let zoomHandler: ZoomHandler | null = null;
let resetHandler: ResetHandler | null = null;

export function bindStudioZoom(next: ZoomHandler | null) {
  zoomHandler = next;
}

export function zoomStudio(dir: ZoomDir) {
  zoomHandler?.(dir);
}

export function bindStudioReset(next: ResetHandler | null) {
  resetHandler = next;
}

export function resetStudioCamera() {
  resetHandler?.();
}
