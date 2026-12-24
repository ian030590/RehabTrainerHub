export const CanShare = (data: ShareData) => typeof navigator.share === 'function'
  && typeof navigator.canShare === 'function' && navigator.canShare(data);

/**
 * Resolves to false only when sharing failed. Closing the share window is not a failure.
 * Call it straight from the press: the browser refuses it after anything is awaited.
 */
export const Share = (data: ShareData) => navigator.share(data).then(
  () => true,
  (error: { name?: string } | null) => error?.name === 'AbortError' || error?.name === 'InvalidStateError',
);
