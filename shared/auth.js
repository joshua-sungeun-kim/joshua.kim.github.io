// 공통 계정·세션(SSO)과 게임별 클라우드 저장(Supabase).
// david/js/account.js와 같은 프로젝트 및 storageKey('david.auth')를 써서
// 다윗·솔로몬·노아 등 사이트 안의 모든 게임이 로그인 세션을 자동으로 공유한다.
// 로그인은 선택이며, 오프라인이거나 서버에 닿지 못하면 브라우저 저장만으로 그대로 동작한다.

export const SUPABASE_URL = 'https://vxnyaglfneqjitlbuyei.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_8n1GrnqQLSTfCMORlJUjrA_TjJ04hpE'; // 공개용 키. 보호는 DB의 행 단위 권한(RLS)이 맡는다
export const STORAGE_KEY = 'david.auth';
export const WEBVIEW = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(navigator.userAgent);

const ALLOWED_HOST = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/;
const PROVIDERS = ['kakao', 'google'];

export const PROVIDER_ICON = {
  kakao: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#000" d="M12 3.5C6.8 3.5 2.6 6.8 2.6 10.9c0 2.6 1.7 4.9 4.4 6.2l-.9 3.3c-.1.4.3.6.6.4l3.9-2.6 1.4.1c5.2 0 9.4-3.3 9.4-7.4S17.2 3.5 12 3.5z"/></svg>',
  google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.3-4.8 3.3-8.1z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.2a11 11 0 0 0 0 9.8l3.6-2.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>',
};

export function nicknameOf(user) {
  return String(
    user?.user_metadata?.name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.preferred_username ||
    '플레이어'
  ).slice(0, 20);
}

let bootPromise = null;

function takeAuthBack() {
  if (window.authBack) {
    const back = window.authBack;
    delete window.authBack;
    return back;
  }
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return null;
  const back = { code: q.get('code'), error: q.get('error') };
  for (const k of ['code', 'error', 'error_code', 'error_description']) q.delete(k);
  history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '') + location.hash);
  return back;
}

/**
 * Supabase AuthClient를 한 번만 초기화하고, OAuth PKCE 복귀 코드를 처리한다.
 * 허용된 호스트(github.io, localhost)가 아니거나 오프라인이면 ready: false를 돌려준다.
 */
export function initAuth() {
  if (bootPromise) return bootPromise;
  bootPromise = (async () => {
    if (!ALLOWED_HOST.test(location.hostname)) {
      return { ready: false, auth: null, user: null, providers: [], back: null, backError: null };
    }
    const back = takeAuthBack();
    try {
      const [{ AuthClient }, settings] = await Promise.all([
        import('../david/vendor/auth.min.js'),
        fetch(`${SUPABASE_URL}/auth/v1/settings`, {
          headers: { apikey: SUPABASE_KEY },
          signal: AbortSignal.timeout(10000),
        }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
      ]);
      const providers = PROVIDERS.filter(p => settings.external?.[p]);
      const auth = new AuthClient({
        url: `${SUPABASE_URL}/auth/v1`,
        headers: { apikey: SUPABASE_KEY },
        storageKey: STORAGE_KEY,
        flowType: 'pkce',
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true,
      });
      let backError = null;
      if (back?.code) {
        const { error } = await auth.exchangeCodeForSession(back.code);
        if (error) backError = 'exchange';
      } else if (back?.error) {
        backError = 'cancel';
      }
      const { data } = await auth.getSession();
      return { ready: true, auth, user: data.session?.user || null, providers, back, backError };
    } catch {
      return { ready: false, auth: null, user: null, providers: [], back, backError: null };
    }
  })();
  return bootPromise;
}

/**
 * 로그인된 사용자의 토큰으로 Supabase REST API를 호출한다.
 */
export async function restApi(auth, path, opts = {}) {
  const { data } = await auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('signed out');
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...opts,
    signal: AbortSignal.timeout(10000),
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...opts.headers,
    },
  });
  if (!r.ok) {
    const err = new Error(`HTTP ${r.status}`);
    err.status = r.status;
    throw err;
  }
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

/**
 * 게임별 클라우드 저장 컨트롤러를 만든다.
 * - public.game_saves (user_id, game_id, data) 테이블을 사용한다.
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
  let auth = null;
  let user = null;
  let providers = [];
  let stateText = '';
  let lastSnapshot = '';
  let seenAt = 0;
  let timer = 0;
  let busy = false;
  let ready = false;
  let tableWarned = false;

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
      providers,
      webview: WEBVIEW,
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

  const pull = async () => {
    const q = `game_saves?game_id=eq.${encodeURIComponent(gameId)}&select=data`;
    const rows = await restApi(auth, q);
    return rows?.[0]?.data ? clean(rows[0].data) : null;
  };

  const push = payload => restApi(auth, 'game_saves', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: user.id, game_id: gameId, data: payload }),
  });

  async function sync() {
    if (!auth || !user || busy) return false;
    busy = true;
    clearTimeout(timer);
    mark('저장하고 있습니다');
    const id = user.id;
    try {
      const cloud = await pull();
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

      if (user?.id !== id) return false;
      out.at = out.at || Date.now();
      writeLocal(out, { idle, fromCloud: !!cloud });
      seenAt = out.at;
      setMeta(id, out.at);
      lastSnapshot = snapshot();
      await push(out);
      mark('저장됨');
      return true;
    } catch (e) {
      if (e?.status === 404 && !tableWarned) {
        tableWarned = true;
        console.warn(`[shared/auth] Supabase public.game_saves 테이블이 아직 없습니다. shared/supabase-game-saves.sql을 실행해 주세요.`);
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

  async function signIn(provider) {
    if (!auth) return { error: new Error('not ready') };
    return auth.signInWithOAuth({
      provider,
      options: { redirectTo: location.origin + location.pathname },
    });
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
    if (!auth || !user) return { ok: true };
    for (let i = 0; busy && i < 50; i++) await new Promise(r => setTimeout(r, 100));
    if (!await sync()) {
      return { ok: false, reason: 'sync' };
    }
    user = null;
    await auth.signOut({ scope: 'local' }).catch(() => {});
    forgetLocal();
    onToast('로그아웃했습니다. 기록은 계정에 남아 있습니다', 4);
    return { ok: true };
  }

  async function deleteAccount() {
    if (!auth || !user) return { ok: false };
    try {
      await restApi(auth, 'rpc/delete_account', { method: 'POST', body: '{}' });
    } catch {
      emit();
      return { ok: false };
    }
    user = null;
    await auth.signOut({ scope: 'local' }).catch(() => {});
    forgetLocal();
    return { ok: true };
  }

  async function init() {
    lastSnapshot = snapshot();
    const res = await initAuth();
    if (!res.ready) {
      emit();
      return;
    }
    ready = true;
    auth = res.auth;
    user = res.user;
    providers = res.providers;
    if (res.backError === 'exchange') onToast('로그인하지 못했습니다. 다시 시도해 주세요', 5);
    else if (res.backError === 'cancel') onToast('로그인이 취소되었습니다', 4);
    emit();

    if (user && await sync() && res.back?.code) {
      onToast(`${nicknameOf(user)} 님, 환영합니다. 진행 상황을 계정에 저장합니다`, 5);
    }

    auth.onAuthStateChange((ev, s) => {
      if (ev === 'SIGNED_OUT' && user) {
        user = null;
        stateText = '';
        emit();
      } else if (s?.user && user?.id === s.user.id) {
        user = s.user;
        emit();
      }
    });

    // 다른 탭(예: 다윗/솔로몬/노아)에서 로그인·로그아웃했을 때 세션 동기화
    window.addEventListener('storage', async e => {
      if (e.key !== STORAGE_KEY || !auth) return;
      const { data } = await auth.getSession().catch(() => ({ data: { session: null } }));
      const nextUser = data.session?.user || null;
      if (nextUser?.id === user?.id) return;
      user = nextUser;
      stateText = '';
      seenAt = 0;
      emit();
      if (user && isIdle()) setTimeout(sync, 0);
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
    get user() { return user; },
    get providers() { return providers; },
  };
}
