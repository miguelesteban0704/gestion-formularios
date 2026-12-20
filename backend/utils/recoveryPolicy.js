export function recoveryCodeLogMessage() {
  return null;
}

export function recoveryResponseData({ nodeEnv, code, queued }) {
  if (nodeEnv === "production") return {};
  return queued ? { code, queued: true } : { queued: false };
}
