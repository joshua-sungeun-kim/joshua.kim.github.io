// 공통 Google 로그인(SSO)과 게임별 클라우드 저장(Firebase Auth + Cloud Firestore).
// 같은 오리진(joshua-sungeun-kim.github.io)의 솔로몬 메이커와 노아의 방주가
// 동일한 Firebase 프로젝트 세션을 자동으로 공유한다.
// 로그인은 선택이며, 오프라인이거나 서버에 닿지 못하면 브라우저 저장만으로 그대로 동작한다.

const FB_VER = '11.6.0';
const FB_BASE = `https://www.gstatic.com/firebasejs/${FB_VER}`;
const ALLOWED_HOST = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/;
const GAME_IDS = ['solomon', 'noah'];
const MAX_PAYLOAD_LEN = 131072;

export const WEBVIEW = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(navigator.userAgent);
export const IN_IFRAME = (() => { try { return window.self !== window.top; } catch { return true; } })();

export const GOOGLE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.3-4.8 3.3-8.1z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.2a11 11 0 0 0 0 9.8l3.6-2.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>';

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

export function nicknameOf(user) {
  return String(
    user?.displayName ||
    user?.email?.split('@')[0] ||
    '플레이어'
  ).slice(0, 20);
}

export function standaloneHref() {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') url.hostname = 'localhost';
  return url.toString();
}

let bootPromise = null;

function handleFirestoreError(auth, error, operationType, path) {
  const u = auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo: u?.providerData?.map(p => ({ providerId: p.providerId, email: p.email })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Firebase App / Auth / Firestore를 한 번만 초기화한다.
 * 허용된 호스트가 아니거나 오프라인이면 ready: false를 돌려준다.
 */
export function initFirebase() {
  if (bootPromise) return bootPromise;
  bootPromise = (async () => {
    if (!ALLOWED_HOST.test(location.hostname)) {
      return { ready: false };
    }
    try {
      const cfgUrl = new URL('../firebase-applet-config.json', import.meta.url);
      const [cfgRes, appMod, authMod, fsMod] = await Promise.all([
        fetch(cfgUrl, { signal: AbortSignal.timeout(10000) }),
        import(`${FB_BASE}/firebase-app.js`),
        import(`${FB_BASE}/firebase-auth.js`),
        import(`${FB_BASE}/firebase-firestore.js`),
      ]);
      if (!cfgRes.ok) throw new Error(`config HTTP ${cfgRes.status}`);
      const config = await cfgRes.json();
      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(config);
      const auth = authMod.getAuth(app);
      const db = fsMod.getFirestore(app, config.firestoreDatabaseId);
      return { ready: true, app, auth, db, authMod, fsMod };
    } catch (e) {
      console.warn('[shared/auth] Firebase 초기화 실패(로컬 저장 모드로 진행):', e);
      return { ready: false };
    }
  })();
  return bootPromise;
}

/**
 * 게임별 클라우드 저장 컨트롤러를 만든다.
 * - Firestore `/game_saves/{uid}_{gameId}` 문서를 사용한다.
 * - owner / at 메타데이터를 별도 localStorage 키에 보관해 기존 게임 저장 형식을 깨지 않는다.
 */
export function createCloudSync({
  gameId,
  metaKey,
  readLocal,
  writeLocal,
  resetLocal,
  clean,
  merge,
  isIdle = () => true,
  onChange = () => {},
  onToast = () => {},
}) {
  let fb = null;
  let user = null;
  let stateText = '';
  let lastSnapshot = '';
  let seenAt = 0;
  let timer = 0;
  let busy = false;
  let ready = false;
  let needStandalone = WEBVIEW || IN_IFRAME;
  let unsubAuth = null;

  const getMeta = () => {
    try {
      const m = JSON.parse(localStorage.getItem(metaKey));
      return m && typeof m === 'object' ? { owner: m.owner || '', at: Number(m.at) || 0 } : { owner: '', at: 0 };
    } catch {
      return { owner: '', at: 0 };
    }
  };
  const setMeta = (owner, at) => {
    try {
      if (!owner && !at) localStorage.removeItem(metaKey);
      else localStorage.setItem(metaKey, JSON.stringify({ owner: owner || '', at: Number(at) || 0 }));
    } catch {}
  };

  const emit = () => {
    onChange({
      ready,
      user,
      nick: user ? nicknameOf(user) : '',
      webview: WEBVIEW,
      needStandalone,
      standaloneUrl: standaloneHref(),
      state: stateText,
      busy,
    });
  };

  const mark = s => {
    stateText = s;
    emit();
  };

  const snapshot = () => {
    try { return JSON.stringify(readLocal()); } catch { return ''; }
  };

  const docPath = (uid, gid = gameId) => `game_saves/${uid}_${gid}`;

  const pull = async uid => {
    const path = docPath(uid);
    const ref = fb.fsMod.doc(fb.db, 'game_saves', `${uid}_${gameId}`);
    try {
      const snap = await fb.fsMod.getDoc(ref);
      if (!snap.exists()) return null;
      const d = snap.data();
      const parsed = typeof d?.payload === 'string' ? JSON.parse(d.payload) : null;
      if (!parsed || typeof parsed !== 'object') return null;
      const cleaned = clean(parsed);
      cleaned.at = Math.max(cleaned.at || 0, Number(d?.updatedAt) || 0);
      return cleaned;
    } catch (err) {
      if (String(err?.code || err?.message || '').includes('permission')) {
        handleFirestoreError(fb.auth, err, OperationType.GET, path);
      }
      throw err;
    }
  };

  const push = async (uid, data) => {
    const path = docPath(uid);
    const payload = JSON.stringify(data);
    if (payload.length > MAX_PAYLOAD_LEN) {
      throw new Error('save payload exceeds 128KB limit');
    }
    const ref = fb.fsMod.doc(fb.db, 'game_saves', `${uid}_${gameId}`);
    try {
      await fb.fsMod.setDoc(ref, {
        ownerId: uid,
        gameId,
        payload,
        updatedAt: Number(data.at) || Date.now(),
      });
    } catch (err) {
      if (String(err?.code || err?.message || '').includes('permission')) {
        handleFirestoreError(fb.auth, err, OperationType.WRITE, path);
      }
      throw err;
    }
  };

  async function sync() {
    if (!fb?.ready || !user || busy) return false;
    busy = true;
    clearTimeout(timer);
    mark('저장하고 있습니다');
    const id = user.uid;
    try {
      const cloud = await pull(id);
      const meta = getMeta();
      const first = meta.owner !== id;
      const idle = isIdle();
      const localData = clean(readLocal());
      let mine = { ...localData, at: meta.at || 0 };
      const otherOwner = first && !!meta.owner;
      if (otherOwner) mine = { ...clean(null), at: 0 };

      let out = mine;
      if (cloud && (first || cloud.at > seenAt)) {
        out = merge(mine, cloud, { first, idle });
      } else if (otherOwner) {
        out = { ...clean(null), at: 0 };
      }

      if (user?.uid !== id) return false;
      out.at = out.at || Date.now();
      writeLocal(out, { idle, fromCloud: !!cloud });
      seenAt = out.at;
      setMeta(id, out.at);
      lastSnapshot = snapshot();
      await push(id, out);
      mark('저장됨');
      return true;
    } catch (e) {
      if (String(e?.message || '').includes('the client is offline')) {
        console.warn('[shared/auth] Firestore offline — check firebase-applet-config.json / network');
      }
      mark(navigator.onLine ? '저장하지 못했습니다. 잠시 뒤 다시 시도합니다' : '인터넷이 끊겨 이 기기에만 저장했습니다');
      clearTimeout(timer);
      timer = setTimeout(sync, 30000);
      return false;
    } finally {
      busy = false;
      emit();
    }
  }

  function notifyDirty() {
    const now = snapshot();
    if (now === lastSnapshot) return;
    lastSnapshot = now;
    const meta = getMeta();
    setMeta(meta.owner, Date.now());
    if (user) {
      clearTimeout(timer);
      timer = setTimeout(sync, 1500);
    }
  }

  async function flush() {
    if (!user) return true;
    const meta = getMeta();
    setMeta(meta.owner, Date.now());
    lastSnapshot = snapshot();
    for (let i = 0; busy && i < 50; i++) await new Promise(r => setTimeout(r, 100));
    return sync();
  }

  async function signIn() {
    if (!fb?.ready) return { ok: false, code: 'not-ready' };
    if (window.location.hostname === '127.0.0.1') {
      window.location.replace(standaloneHref());
      return { ok: false, code: 'redirecting' };
    }
    try {
      const provider = new fb.authMod.GoogleAuthProvider();
      const cred = await fb.authMod.signInWithPopup(fb.auth, provider);
      user = cred.user;
      needStandalone = false;
      emit();
      if (await sync()) {
        onToast(`${nicknameOf(user)} 님, 환영합니다. 진행 상황을 계정에 저장합니다`, 5);
      }
      return { ok: true };
    } catch (err) {
      const code = String(err?.code || '');
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        needStandalone = true;
        emit();
      }
      return { ok: false, code };
    }
  }

  function forgetLocal() {
    clearTimeout(timer);
    user = null;
    stateText = '';
    seenAt = 0;
    setMeta('', 0);
    resetLocal();
    lastSnapshot = snapshot();
    emit();
  }

  async function signOut() {
    if (!fb?.ready || !user) return { ok: true };
    for (let i = 0; busy && i < 50; i++) await new Promise(r => setTimeout(r, 100));
    if (!await sync()) {
      return { ok: false, reason: 'sync' };
    }
    user = null;
    await fb.authMod.signOut(fb.auth).catch(() => {});
    forgetLocal();
    onToast('로그아웃했습니다. 기록은 계정에 남아 있습니다', 4);
    return { ok: true };
  }

  async function deleteAccount() {
    if (!fb?.ready || !user) return { ok: false };
    const current = fb.auth.currentUser;
    if (!current) return { ok: false };
    const uid = current.uid;
    try {
      for (const gid of GAME_IDS) {
        const ref = fb.fsMod.doc(fb.db, 'game_saves', `${uid}_${gid}`);
        await fb.fsMod.deleteDoc(ref).catch(err => {
          if (String(err?.code || err?.message || '').includes('permission')) {
            handleFirestoreError(fb.auth, err, OperationType.DELETE, docPath(uid, gid));
          }
        });
      }
      try {
        await fb.authMod.deleteUser(current);
      } catch (err) {
        if (err?.code === 'auth/requires-recent-login') {
          const provider = new fb.authMod.GoogleAuthProvider();
          await fb.authMod.reauthenticateWithPopup(current, provider);
          await fb.authMod.deleteUser(current);
        } else {
          throw err;
        }
      }
    } catch {
      emit();
      return { ok: false };
    }
    user = null;
    forgetLocal();
    return { ok: true };
  }

  async function init() {
    lastSnapshot = snapshot();
    const res = await initFirebase();
    if (!res.ready) {
      emit();
      return;
    }
    fb = res;
    ready = true;
    emit();

    unsubAuth = fb.authMod.onAuthStateChanged(fb.auth, async nextUser => {
      const prevId = user?.uid || '';
      const nextId = nextUser?.uid || '';
      user = nextUser || null;
      if (!user) {
        stateText = '';
        seenAt = 0;
        emit();
        return;
      }
      emit();
      if (nextId !== prevId) {
        await sync();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && user && isIdle()) setTimeout(sync, 0);
    });
  }

  return {
    init,
    notifyDirty,
    flush,
    sync,
    signIn,
    signOut,
    deleteAccount,
    destroy: () => { unsubAuth?.(); clearTimeout(timer); },
    get user() { return user; },
  };
}
