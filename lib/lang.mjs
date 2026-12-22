// 터미널 문구 언어: AGENTDUCK_LANG(en|ko) → 셸 언어(LC_ALL, LC_MESSAGES, LANG) → 시스템 언어. 한국어가 아니면 영어
const e = process.env;
const loc = e.AGENTDUCK_LANG || e.LC_ALL || e.LC_MESSAGES || e.LANG || Intl.DateTimeFormat().resolvedOptions().locale || '';
const KO = /^ko/i.test(loc);
export const L = (en, ko) => (KO ? ko : en);
