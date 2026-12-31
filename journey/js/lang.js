// 한국어와 영어. 주소의 ?lang, 지난번에 고른 언어, 브라우저 언어 순서로 정하고 화면을 다시 열지 않고 바꾼다
const KEY = 'journey.lang', pick = v => v === 'ko' || v === 'en' ? v : null, turn = [];
const kept = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export let lang = pick(new URLSearchParams(location.search).get('lang')) || pick(kept()) || (/^ko/i.test(navigator.language || 'ko') ? 'ko' : 'en');
export const tr = (ko, en) => lang === 'en' ? en : ko;
export const of = s => lang === 'en' ? { ...s, ...s.en } : s;
export const onLang = f => { turn.push(f); };
export function setLang(v) { lang = v; try { localStorage.setItem(KEY, v); } catch {} for (const f of turn) f(); }
