import { defineExtensionMessaging } from '@webext-core/messaging';

import { LEARN_TSINGHUA_LOGIN_URL } from '../constants';
import { hasPermission } from './permission';

const STORAGE_KEY_FINGER = 'finger';

export interface FingerInfo {
  fingerPrint: string;
  fingerGenPrint?: string;
  fingerGenPrint3?: string;
}

function isFingerInfo(value: unknown): value is FingerInfo {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.fingerPrint === 'string' &&
    v.fingerPrint.length > 0 &&
    (v.fingerGenPrint === undefined || typeof v.fingerGenPrint === 'string') &&
    (v.fingerGenPrint3 === undefined || typeof v.fingerGenPrint3 === 'string')
  );
}

async function storeFinger(finger: FingerInfo): Promise<void> {
  await browser.storage.session.set({ [STORAGE_KEY_FINGER]: finger });
}

export async function clearStoredFinger(): Promise<void> {
  await browser.storage.session.remove([STORAGE_KEY_FINGER]);
}

async function getStoredFinger(): Promise<FingerInfo | undefined> {
  const { [STORAGE_KEY_FINGER]: finger } = await browser.storage.session.get([STORAGE_KEY_FINGER]);
  if (isFingerInfo(finger)) {
    return finger;
  }
}

interface ProtocolMap {
  sendFinger(finger: FingerInfo): void;
}

const { onMessage, sendMessage } = defineExtensionMessaging<ProtocolMap>();

export { sendMessage };

export async function getFinger(): Promise<FingerInfo> {
  const finger = await getStoredFinger();
  if (finger) return finger;

  if (!(await hasPermission())) {
    throw new Error('No permission to access learn.tsinghua.edu.cn');
  }
  await browser.tabs.create({ url: LEARN_TSINGHUA_LOGIN_URL, active: false });

  return new Promise((resolve) => {
    const listener = onMessage('sendFinger', async (msg) => {
      const finger = msg.data;
      listener();
      await storeFinger(finger);
      resolve(finger);
    });
  });
}
