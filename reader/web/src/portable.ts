// Resolved at build time. The Android app keeps its WebView paths and native bridge.
export const portable = import.meta.env.MODE === 'portable';

declare global {
  interface Window {
    __okurAsset: (path: string) => string;
  }
}
export const asset = (path: string) => portable ? window.__okurAsset(path) : path;
export const fragment = () => portable
  ? window.location.hash.split('#').slice(2).join('#')
  : window.location.hash.slice(1);
