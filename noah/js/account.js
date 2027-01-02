// 노아의 방주 계정·클라우드 저장 연동 (Firebase Auth + Firestore via shared/auth.js)
import { createCloudSync, GOOGLE_ICON } from '../../shared/auth.js';
import { migrate, fresh } from './core.js';

const PHASES = new Set(['intro', 'prep', 'build', 'result', 'after', 'end']);
const PHASE_RANK = { intro: 0, prep: 1, build: 2, result: 3, after: 4, end: 5 };

function rankOf(s) {
  if (!s) return 0;
  return (s.year || 1) * 100 + (PHASE_RANK[s.phase] ?? 0) * 10 + (s.cur?.bay || 0) + (s.seen?.length || 0) * 0.01;
}

function stripLocalAudio(s) {
  const copy = structuredClone(s);
  delete copy.mute;
  delete copy.music;
  return copy;
}

export function initAccount({ lastYear, readState, applyState, resetState, isIdle, onUpdate = () => {} }) {
  const $ = id => document.getElementById(id);
  let lastInfo = { ready: false, user: null, nick: '', webview: false, needStandalone: false, standaloneUrl: '', state: '', busy: false };
  let opener = null;
  let toastTimer = 0;

  function toast(msg, sec = 4) {
    clearTimeout(toastTimer);
    const el = $('acctToast');
    el.textContent = msg;
    el.hidden = false;
    toastTimer = setTimeout(() => { el.hidden = true; }, sec * 1000);
  }

  function clean(raw) {
    const src = raw?.save ? migrate(raw.save) : fresh();
    if (src.year > lastYear) { src.year = lastYear; src.phase = 'end'; }
    if (!PHASES.has(src.phase)) { src.phase = 'prep'; src.cur = null; }
    if (src.phase === 'build' && (!src.cur || !['near', 'far'].includes(src.cur.forest))) { src.phase = 'prep'; src.cur = null; }
    return { save: stripLocalAudio(src), at: Number(raw?.at) || 0 };
  }

  function merge(mine, cloud, { first, idle }) {
    if (!idle) return { save: mine.save, at: Math.max(mine.at || 0, cloud.at || 0) };
    const useMine = first ? rankOf(mine.save) >= rankOf(cloud.save) : (mine.at || 0) >= (cloud.at || 0);
    return { save: useMine ? mine.save : cloud.save, at: Math.max(mine.at || 0, cloud.at || 0) };
  }

  $('with-google').innerHTML = `${GOOGLE_ICON}Google로 로그인`;

  function draw(info) {
    lastInfo = info;
    const on = !!info.user;
    const btn = $('acctOpen');
    btn.hidden = !info.ready;
    btn.textContent = on ? `${info.nick} 님` : '로그인하고 저장하기';
    $('acctIn').hidden = on;
    $('acctOn').hidden = !on;
    $('acctWho').textContent = on ? `${info.nick} 님으로 로그인했습니다` : '';
    $('acctState').textContent = info.state;
    $('with-google').hidden = info.webview;
    $('acctWeb').hidden = !info.webview;
    $('acctPop').hidden = !info.needStandalone || info.webview;
    $('acctPopLink').href = info.standaloneUrl;
    $('acctDel').textContent = '계정과 저장 기록 삭제';
    $('acctDel').dataset.sure = '';
    onUpdate(info);
  }

  const sync = createCloudSync({
    gameId: 'noah',
    metaKey: 'noah.acct',
    readLocal: () => ({ save: stripLocalAudio(readState()) }),
    writeLocal: (data, ctx) => {
      if (ctx.idle) applyState(data.save);
    },
    resetLocal: () => resetState(),
    clean,
    merge,
    isIdle,
    onChange: draw,
    onToast: toast,
  });

  function open(fromEl) {
    opener = fromEl || document.activeElement;
    $('acctMsg').textContent = '';
    $('acctDel').textContent = '계정과 저장 기록 삭제';
    $('acctDel').dataset.sure = '';
    $('acct').hidden = false;
    $('acct').scrollTop = 0;
    $('acctClose').focus();
  }

  function close() {
    $('acct').hidden = true;
    opener?.focus?.({ preventScroll: true });
    opener = null;
  }

  $('acctOpen').onclick = () => open($('acctOpen'));
  $('acctClose').onclick = close;

  $('acct').addEventListener('click', async e => {
    const b = e.target.closest('[data-acct]');
    if (!b || b.disabled) return;
    const act = b.dataset.acct;
    b.disabled = true;
    try {
      if (act === 'out') {
        $('acctMsg').textContent = '';
        const res = await sync.signOut();
        if (!res.ok) $('acctMsg').textContent = '마지막 기록을 저장하지 못해 로그아웃하지 않았습니다. 인터넷 연결을 확인해 주세요';
        else close();
      } else if (act === 'del') {
        if (!b.dataset.sure) {
          b.dataset.sure = '1';
          b.textContent = '정말 삭제하려면 한 번 더 누르세요';
          $('acctMsg').textContent = '계정을 삭제하면 〈노아의 방주〉와 〈솔로몬 메이커〉 저장 기록이 함께 삭제되며 되돌릴 수 없습니다';
          return;
        }
        const res = await sync.deleteAccount();
        if (!res.ok) $('acctMsg').textContent = '삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요';
        else $('acctMsg').textContent = '계정과 저장 기록을 모두 삭제했습니다';
      } else if (act === 'google') {
        $('acctMsg').textContent = 'Google 로그인 창을 여는 중입니다';
        const res = await sync.signIn();
        if (res.ok) {
          $('acctMsg').textContent = '';
          close();
        } else if (res.code === 'auth/popup-closed-by-user' || res.code === 'auth/cancelled-popup-request') {
          $('acctMsg').textContent = '로그인이 취소되었습니다';
        } else if (res.code === 'auth/popup-blocked') {
          $('acctMsg').textContent = '팝업이 차단되었습니다. 팝업 허용 후 다시 누르거나 아래 링크로 새 창에서 열어 주세요';
        } else {
          $('acctMsg').textContent = '로그인 화면을 열지 못했습니다. 잠시 뒤 다시 시도해 주세요';
        }
      }
    } catch {
      $('acctMsg').textContent = '연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요';
    } finally {
      b.disabled = false;
    }
  });

  sync.init();

  return {
    notifyDirty: () => sync.notifyDirty(),
    flush: () => sync.flush(),
    open,
    close,
    isAvailable: () => lastInfo.ready,
    label: () => lastInfo.user ? `계정 (${lastInfo.nick} 님)` : '로그인하고 저장하기',
  };
}
