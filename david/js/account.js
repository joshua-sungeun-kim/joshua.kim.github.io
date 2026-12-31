// 계정: 카카오·구글 로그인과 진행 상황 저장(Supabase). 로그인은 선택이고, 연결이 안 되면 게임은 브라우저 저장만으로 그대로 돌아간다
import { G, persist, onPersist } from './state.js';
import { ui, $ } from './ui.js';

const URL_ = 'https://vxnyaglfneqjitlbuyei.supabase.co', KEY = 'sb_publishable_8n1GrnqQLSTfCMORlJUjrA_TjJ04hpE'; // 공개해도 되는 키. 실제 보호는 DB의 행 단위 권한(RLS)이 한다
const KEYS = ['unlocked', 'chapter', 'stage', 'skills', 'verses', 'gifts', 'done'], FRESH = { unlocked: 1, chapter: undefined, stage: 0, skills: [], verses: [], gifts: [], done: undefined };
const LABEL = { kakao: '카카오 로그인', google: 'Google로 로그인' }, webview = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(navigator.userAgent); // 앱 안의 브라우저에서는 구글이 로그인을 막는다
let auth = null, user = null, providers = [], changed = () => {}, last = '', timer = 0, seen = 0, state = '', busy = false;

const progress = () => Object.fromEntries(KEYS.filter(k => G.save[k] !== undefined).map(k => [k, G.save[k]]));
const apply = d => { for (const k of KEYS) { const v = d[k] ?? FRESH[k]; if (v === undefined) delete G.save[k]; else G.save[k] = structuredClone(v); } };
const union = (a = [], b = []) => [...new Set([...a, ...b])];
const rank = d => (d.done ? 100 : 0) + (d.chapter || 0) * 10 + (d.stage || 0);
/* 서버에서 온 값은 모양을 확인하고 쓴다 */
const clean = d => { const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, strs = v => Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 30) : [], o = { unlocked: int(d?.unlocked, 1, 3) ? d.unlocked : 1, stage: int(d?.stage, 0, 3) ? d.stage : 0, skills: strs(d?.skills), gifts: strs(d?.gifts), verses: Array.isArray(d?.verses) ? d.verses.filter(v => int(v, 0, 5)) : [], at: Number(d?.at) || 0 }; if (int(d?.chapter, 1, 3)) o.chapter = d.chapter; if (d?.done === true) o.done = true; return o; };
/* 이 기기에서 처음 로그인하면 더 멀리 간 쪽을, 그 뒤로는 나중에 저장한 쪽을 이어 간다. 열린 장과 찾은 시편은 합친다 */
function merge(mine, cloud, first) { const m = (first ? rank(mine) > rank(cloud) : (mine.at || 0) >= cloud.at) ? mine : cloud, o = { ...m, unlocked: Math.max(mine.unlocked || 1, cloud.unlocked), verses: union(mine.verses, cloud.verses) }; if (mine.done || cloud.done) o.done = true; return o; }

async function api(path, o = {}) { // 저장이 몰리거나 연결이 끊겨도 게임은 멈추지 않는다
  const { data } = await auth.getSession(), t = data.session?.access_token; if (!t) throw new Error('signed out');
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...o, signal: AbortSignal.timeout(10000), headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', ...o.headers } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); const s = await r.text(); return s ? JSON.parse(s) : null;
}
const pull = async () => { const r = await api('saves?select=data'); return r?.[0] ? clean(r[0].data) : null; };
const push = d => api('saves', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: user.id, data: d }) });
const mark = s => { state = s; draw(); };

async function sync() { // 다른 기기가 더 나중에 저장했으면 합치고, 이 기기의 상태를 올린다
  if (!user || busy) return false; busy = true; clearTimeout(timer); mark('저장하고 있습니다'); const id = user.id;
  try {
    const cloud = await pull(), first = G.save.owner !== id, idle = G.mode === 'title' || G.mode === 'loading'; let mine = { ...progress(), at: G.save.at || 0 };
    if (first && G.save.owner) mine = { ...FRESH, at: 0 }; // 다른 사람이 쓰던 기기의 기록은 가져오지 않는다
    let out = mine;
    if (cloud && (first || cloud.at > seen)) { out = merge(mine, cloud, first); if (!idle) out = { ...mine, unlocked: out.unlocked, verses: out.verses, ...(out.done ? { done: true } : {}) }; } else if (first && G.save.owner) out = { ...FRESH, at: 0 };
    if (user?.id !== id) return false;
    out.at ||= Date.now(); apply(out); G.save.at = seen = out.at; G.save.owner = id; last = JSON.stringify(progress()); persist(); await push({ ...progress(), at: out.at }); mark('저장됨'); changed(); return true;
  } catch (e) { mark(navigator.onLine ? '저장하지 못했습니다. 잠시 뒤 다시 시도합니다' : '인터넷이 끊겨 이 기기에만 저장했습니다'); clearTimeout(timer); timer = setTimeout(sync, 30000); return false; } finally { busy = false; }
}
onPersist(() => { const now = JSON.stringify(progress()); if (now === last) return; last = now; G.save.at = Date.now(); if (user) { clearTimeout(timer); timer = setTimeout(sync, 1500); } });

const nick = () => String(user?.user_metadata?.name || user?.user_metadata?.full_name || user?.user_metadata?.preferred_username || '플레이어').slice(0, 20);
function draw() {
  const on = !!user, b = $('acctOpen'); b.hidden = !on && !providers.length; b.textContent = on ? `${nick()} 님` : '로그인하고 저장하기';
  $('acctIn').hidden = on; $('acctOn').hidden = !on; $('acctWho').textContent = on ? `${nick()} 님으로 로그인했습니다` : ''; $('acctState').textContent = state;
  for (const p of ['kakao', 'google']) $('with-' + p).hidden = !providers.includes(p) || (p === 'google' && webview); $('acctWeb').hidden = !(webview && providers.includes('google')); $('acctDel').textContent = '계정과 저장 기록 삭제'; $('acctDel').dataset.sure = '';
}
async function signIn(provider) {
  $('acctMsg').textContent = '로그인 화면으로 이동합니다'; const { error } = await auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } }); if (error) $('acctMsg').textContent = '로그인 화면을 열지 못했습니다. 잠시 뒤 다시 시도해 주세요';
}
const forget = () => { clearTimeout(timer); user = null; state = ''; apply(FRESH); delete G.save.owner; delete G.save.at; seen = 0; last = JSON.stringify(progress()); persist(); draw(); changed(); };
async function signOut() { // 올리지 못한 기록이 있으면 지우지 않고 알려 준다
  $('acctMsg').textContent = ''; for (let i = 0; busy && i < 50; i++) await new Promise(r => setTimeout(r, 100)); if (!await sync()) { $('acctMsg').textContent = '마지막 기록을 저장하지 못해 로그아웃하지 않았습니다. 인터넷 연결을 확인해 주세요'; return; }
  user = null; await auth.signOut({ scope: 'local' }).catch(() => {}); forget(); ui.toast('로그아웃했습니다. 기록은 계정에 남아 있습니다', 4);
}
async function remove() {
  const b = $('acctDel'); if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '정말 삭제하려면 한 번 더 누르세요'; $('acctMsg').textContent = '삭제한 기록은 되돌릴 수 없습니다'; return; }
  try { await api('rpc/delete_account', { method: 'POST', body: '{}' }); } catch { $('acctMsg').textContent = '삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요'; draw(); return; }
  user = null; await auth.signOut({ scope: 'local' }).catch(() => {}); forget(); $('acctMsg').textContent = '계정과 저장 기록을 모두 삭제했습니다';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-acct]'); if (!b || !auth || b.disabled) return; const a = b.dataset.acct; b.disabled = true; Promise.resolve(a === 'out' ? signOut() : a === 'del' ? remove() : signIn(a)).catch(() => { $('acctMsg').textContent = '연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요'; }).finally(() => { b.disabled = false; }); });

/* 첫 화면이 뜬 뒤에 불러 게임 시작을 늦추지 않는다 */
export async function initAccount(onChange) {
  if (!/(^|\.)github\.io$|^localhost$/.test(location.hostname)) return; changed = onChange; last = JSON.stringify(progress());
  const back = window.authBack; delete window.authBack;
  try {
    const [{ AuthClient }, set] = await Promise.all([import('../vendor/auth.min.js'), fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY }, signal: AbortSignal.timeout(10000) }).then(r => r.json())]);
    providers = ['kakao', 'google'].filter(p => set.external?.[p]); auth = new AuthClient({ url: `${URL_}/auth/v1`, headers: { apikey: KEY }, storageKey: 'david.auth', flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true });
    if (back?.code) { const { error } = await auth.exchangeCodeForSession(back.code); if (error) ui.toast('로그인하지 못했습니다. 다시 시도해 주세요', 5); } else if (back?.error) ui.toast('로그인이 취소되었습니다', 4);
    const { data } = await auth.getSession(); user = data.session?.user || null; draw(); if (user && await sync() && back?.code) ui.toast(`${nick()} 님, 환영합니다. 진행 상황을 계정에 저장합니다`, 5);
    auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_OUT' && user) { user = null; state = ''; draw(); } else if (s?.user && user?.id === s.user.id) user = s.user; });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && user && G.mode === 'title') setTimeout(sync, 0); });
  } catch { /* 오프라인이거나 서버가 멈춘 경우: 로그인 단추 없이 그대로 진행 */ }
}
