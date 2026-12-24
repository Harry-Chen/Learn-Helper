import { storeCredential } from '../src/utils/auth';
import { type FingerInfo, sendMessage } from '../src/utils/finger';

const LOCALFORAGE_DB_NAME = 'localforage';
const LOCALFORAGE_STORE_NAME = 'keyvaluepairs';
const BROWSER_FP_KEY = 'browser_fp';
const LEGACY_FINGER_KEY_SUFFIX = 'fingerKey';

function isValidBrowserFp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value !== 'undefined' &&
    // Mirrors id.tsinghua.edu.cn's localstorageUtil.getFinger3FromLocal(), which treats
    // legacy "[202..." values in browser_fp as invalid and falls back to `*fingerKey`.
    !value.startsWith('[202')
  );
}

function readBrowserFpFromIndexedDB(): Promise<string | undefined> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(LOCALFORAGE_DB_NAME);
      req.onupgradeneeded = () => {
        // Avoid creating or altering the database if localforage has not initialized it yet.
        req.transaction?.abort();
      };
      req.onerror = () => resolve(undefined);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LOCALFORAGE_STORE_NAME)) {
          db.close();
          resolve(undefined);
          return;
        }
        try {
          const tx = db.transaction(LOCALFORAGE_STORE_NAME, 'readonly');
          const store = tx.objectStore(LOCALFORAGE_STORE_NAME);
          const getReq = store.get(BROWSER_FP_KEY);
          getReq.onerror = () => {
            db.close();
            resolve(undefined);
          };
          getReq.onsuccess = () => {
            if (isValidBrowserFp(getReq.result)) {
              db.close();
              resolve(getReq.result);
              return;
            }
            // Fallback to legacy `*fingerKey` entry used by older localstorageUtil versions.
            const keysReq = store.getAllKeys();
            keysReq.onerror = () => {
              db.close();
              resolve(undefined);
            };
            keysReq.onsuccess = () => {
              const legacyKey = keysReq.result.find(
                (k): k is string => typeof k === 'string' && k.endsWith(LEGACY_FINGER_KEY_SUFFIX),
              );
              if (!legacyKey) {
                db.close();
                resolve(undefined);
                return;
              }
              const legacyReq = store.get(legacyKey);
              legacyReq.onerror = () => {
                db.close();
                resolve(undefined);
              };
              legacyReq.onsuccess = () => {
                db.close();
                resolve(isValidBrowserFp(legacyReq.result) ? legacyReq.result : undefined);
              };
            };
          };
        } catch (_e) {
          db.close();
          resolve(undefined);
        }
      };
    } catch (_e) {
      resolve(undefined);
    }
  });
}

function readBrowserFpFromLocalStorage(): string | undefined {
  try {
    const raw = localStorage.getItem(`${LOCALFORAGE_DB_NAME}/${BROWSER_FP_KEY}`);
    if (!raw) return undefined;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isValidBrowserFp(parsed) ? parsed : undefined;
    } catch (_e) {
      return isValidBrowserFp(raw) ? raw : undefined;
    }
  } catch (_e) {
    return undefined;
  }
}

function waitForInputValue(input: HTMLInputElement, timeoutMs = 1000): Promise<string | undefined> {
  if (isValidBrowserFp(input.value)) return Promise.resolve(input.value);
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const timer = setInterval(() => {
      if (isValidBrowserFp(input.value)) {
        clearInterval(timer);
        resolve(input.value);
      } else if (Date.now() >= deadline) {
        clearInterval(timer);
        resolve(undefined);
      }
    }, 50);
  });
}

async function collectFingerInfo(root: ParentNode): Promise<FingerInfo | undefined> {
  const fingerPrint = root.querySelector<HTMLInputElement>('#fingerPrint')?.value;
  if (!fingerPrint) return undefined;

  const genInput = root.querySelector<HTMLInputElement>('#fingerGenPrint');
  const gen3Input = root.querySelector<HTMLInputElement>('#fingerGenPrint3');

  let fingerGenPrint = isValidBrowserFp(genInput?.value) ? genInput.value : undefined;
  let fingerGenPrint3 = isValidBrowserFp(gen3Input?.value) ? gen3Input.value : undefined;

  if (!fingerGenPrint || !fingerGenPrint3) {
    const fromStorage = (await readBrowserFpFromIndexedDB()) ?? readBrowserFpFromLocalStorage();
    if (fromStorage) {
      fingerGenPrint ??= fromStorage;
      fingerGenPrint3 ??= fromStorage;
    }
  }

  // finger3.js populates #fingerGenPrint3 asynchronously; wait briefly if storage had no value.
  if (!fingerGenPrint3 && gen3Input) {
    const waited = await waitForInputValue(gen3Input);
    if (waited) {
      fingerGenPrint3 = waited;
      fingerGenPrint ??= waited;
    }
  }

  const resolvedGen = fingerGenPrint ?? fingerGenPrint3;
  const resolvedGen3 = fingerGenPrint3 ?? fingerGenPrint;

  return {
    fingerPrint,
    ...(resolvedGen ? { fingerGenPrint: resolvedGen } : {}),
    ...(resolvedGen3 ? { fingerGenPrint3: resolvedGen3 } : {}),
  };
}

export default defineContentScript({
  matches: ['https://id.tsinghua.edu.cn/do/off/ui/auth/login/*'],
  async main(_ctx) {
    try {
      const finger = await collectFingerInfo(document);
      if (finger) {
        await sendMessage('sendFinger', finger);
        close();
        return;
      }
    } catch (_e) {}

    const form = document.querySelector<HTMLFormElement>('#theform');
    if (!form) return;
    const btn = form.querySelector<HTMLAnchorElement>('a.btn');
    if (!btn) return;

    let label: string;
    let hint: string;
    if (btn.innerText.includes('登录')) {
      label = '启用 Learn Helper 自动登录（此复选框由插件添加，悬浮可查看详情）';
      hint = '在 Learn Helper 中保存本次登录信息，打开 Learn Helper 时即可自动登录';
    } else {
      label = 'Enable Learn Helper auto login (added by extension, hover to see details)';
      hint = 'Save current credentials in Learn Helper for auto login';
    }

    const tmp = document.createElement('div');
    tmp.innerHTML = `<div style="display: flex; align-items: flex-start; color: #2e2e3f; text-align: left;">
        <input type="checkbox" id="helperSave" style="margin-top: 5px;">
        <span style="margin-left: 8px; line-height: 1.6;" title="${hint}">${label}</span>
      </div>`;
    form.insertBefore(tmp.firstElementChild!, form.children[3]);

    btn.addEventListener('click', async (_e) => {
      const username = form.querySelector<HTMLInputElement>('#i_user')!.value;
      const password = form.querySelector<HTMLInputElement>('#i_pass')!.value;
      const save = form.querySelector<HTMLInputElement>('#helperSave')!.checked;

      if (save) {
        await storeCredential(username, password);
        console.log('Learn Helper: Credential saved');
      }
    });
  },
});
