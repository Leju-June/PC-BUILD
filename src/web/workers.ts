declare const __WORKER_SRC__: string;

let url: string | null = null;
/** 묶어 둔 워커 코드로 새 Web Worker를 만든다 */
export function makeWorker(): Worker {
  url ??= URL.createObjectURL(new Blob([__WORKER_SRC__], { type: 'text/javascript' }));
  return new Worker(url);
}
