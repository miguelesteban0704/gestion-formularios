import { createPasswordResetMailWorker } from "./passwordResetMailWorker.service.js";
import {
  decodeRecoveryOutboxKey,
  isRecoveryOutboxKeyValid,
} from "../utils/recoveryOutboxCrypto.js";

export function createConfiguredPasswordResetMailWorker({
  encryptionKey,
  logger = console,
  ...workerOptions
}) {
  if (!isRecoveryOutboxKeyValid(encryptionKey)) {
    logger.error(
      "[recovery-worker] disabled; configure a valid RECOVERY_OUTBOX_ENCRYPTION_KEY to enable password recovery mail",
    );
    return null;
  }

  return createPasswordResetMailWorker({
    ...workerOptions,
    key: decodeRecoveryOutboxKey(encryptionKey),
    logger,
  });
}
