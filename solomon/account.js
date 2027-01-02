// 솔로몬 메이커 계정·클라우드 저장 연동 (Firebase Auth + Firestore via shared/auth.js)
import { createCloudSync, GOOGLE_ICON } from '../shared/auth.js';

const bridge = window.SolomonAccount;
if (bridge) {
  const $ = id => document.getElementById(id);
  const VALID_ENDS = new Set(typeof ENDINGS === 'object' && ENDINGS ? Object.keys(ENDINGS) : []);
  const VALID_MINI = new Set(typeof MINI === 'object' && MINI ? Object.keys(MINI) : []);

  let toastTimer = 0;
  function toast(msg, sec = 4) {
    clearTimeout(toastTimer);
    const el = $('acctToast');
    el.textContent = msg;
    el.hidden = false;
    toastTimer = setTimeout(() => { el.hidden = true; }, sec * 1000);
  }

  function clean(raw) {
    const run = raw?.run && bridge.valid(raw.run) ? bridge.upgrade(structuredClone(raw.run)) : null;
    const endings = Array.isArray(raw?.endings)
      ? [...new Set(raw.endings.filter(k => typeof k === 'string' && VALID_ENDS.has(k)))]
      : [];
    const mini = {};
    if (raw?.mini && typeof raw.mini === 'object') {
      for (const [k, v] of Object.entries(raw.mini)) {
        if (VALID_MINI.has(k)) {
          if (v) mini[k] = 1;
        } else {
          const m = /^([a-z]+)([1-3])$/.exec(k);
          if (m && VALID_MINI.has(m[1]) && Number.isInteger(v) && v >= 0 && v <= 3) {
            mini[k] = v;
            mini[m[1]] = 1;
          }
        }
      }
    }
    return { run, endings, mini, at: Number(raw?.at) || 0 };
  }

  function merge(mine, cloud, { first, idle }) {
    const endings = [...new Set([...(mine.endings || []), ...(cloud.endings || [])])];
    const mini = { ...(cloud.mini || {}) };
    for (const [k, v] of Object.entries(mine.mini || {})) {
      mini[k] = Math.max(mini[k] || 0, v || 0);
    }

    let run = mine.run;
    if (idle) {
      if (first) {
        const mr = bridge.rankOf(mine.run);
        const cr = bridge.rankOf(cloud.run);
        run = mr > cr ? mine.run : cr > mr ? cloud.run : ((mine.at || 0) >= (cloud.at || 0) ? (mine.run || cloud.run) : (cloud.run || mine.run));
      } else {
        run = (mine.at || 0) >= (cloud.at || 0) ? mine.run : cloud.run;
      }
    }
    return { run, endings, mini, at: Math.max(mine.at || 0, cloud.at || 0) };
  }

  $('with-google').innerHTML = `${GOOGLE_ICON}Google로 로그인`;

  function draw({ ready, user, nick, webview, needStandalone, standaloneUrl, state }) {
    const on = !!user;
    const btn = $('acctOpen');
    btn.hidden = !ready;
    btn.textContent = on ? `${nick} 님` : '로그인하고 저장하기';
    $('acctIn').hidden = on;
    $('acctOn').hidden = !on;
    $('acctWho').textContent = on ? `${nick} 님으로 로그인했습니다` : '';
    $('acctState').textContent = state;
    $('with-google').hidden = webview;
    $('acctWeb').hidden = !webview;
    const popWrap = $('acctPop');
    const popLink = $('acctPopLink');
    popWrap.hidden = !needStandalone || webview;
    popLink.href = standaloneUrl;
    $('acctDel').textContent = '계정과 저장 기록 삭제';
    $('acctDel').dataset.sure = '';
  }

  const sync = createCloudSync({
    gameId: 'solomon',
    metaKey: 'solomon-maker-acct',
    readLocal: () => bridge.read(),
    writeLocal: (data, ctx) => bridge.apply(data, ctx),
    resetLocal: () => bridge.reset(),
    clean,
    merge,
    isIdle: () => bridge.isIdle(),
    onChange: draw,
    onToast: toast,
  });

  bridge.onDirty(() => sync.notifyDirty());

  const modal = $('acctModal');
  function openModal() {
    $('acctMsg').textContent = '';
    $('acctDel').textContent = '계정과 저장 기록 삭제';
    $('acctDel').dataset.sure = '';
    modal.hidden = false;
    $('acctClose').focus();
  }
  function closeModal() {
    modal.hidden = true;
    $('acctOpen').focus();
  }

  $('acctOpen').addEventListener('click', openModal);
  $('acctClose').addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  addEventListener('keydown', e => { if (e.code === 'Escape' && !modal.hidden) closeModal(); });

  modal.addEventListener('click', async e => {
    const b = e.target.closest('[data-acct]');
    if (!b || b.disabled) return;
    const act = b.dataset.acct;
    b.disabled = true;
    try {
      if (act === 'out') {
        $('acctMsg').textContent = '';
        const res = await sync.signOut();
        if (!res.ok) $('acctMsg').textContent = '마지막 기록을 저장하지 못해 로그아웃하지 않았습니다. 인터넷 연결을 확인해 주세요';
        else closeModal();
      } else if (act === 'del') {
        if (!b.dataset.sure) {
          b.dataset.sure = '1';
          b.textContent = '정말 삭제하려면 한 번 더 누르세요';
          $('acctMsg').textContent = '계정을 삭제하면 〈솔로몬 메이커〉와 〈노아의 방주〉 저장 기록이 함께 삭제되며 되돌릴 수 없습니다';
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
          closeModal();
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
}
