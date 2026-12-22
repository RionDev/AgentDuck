// 화면 문구. 언어를 더하려면 en 을 복사해 옮기고 LANGS 에 넣는다 (키가 빠지면 영어로 나오고, npm test 가 알려 준다).
// 값은 문자열({이름} 자리에 값이 들어감) 또는 값을 받아 문자열을 만드는 함수.
(() => {
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const en = {
    langName: 'English',
    needs_input: 'Waiting', error: 'Error', working: 'Working', done: 'Done', idle: 'Idle',
    stTodo: 'To do', stProgress: 'In progress', stReview: 'In review', stDone: 'Completed',
    sec: '{n}s', min: '{n}m', hour: '{n}h', day: '{n}d',
    thisPc: 'This PC', viewing: 'Viewing', offline: 'Disconnected',
    fSession: 'Session name', fBranch: 'Branch', fTab: 'Tab name', fFolder: 'Folder', fRepo: 'Repo', fMemo: 'Note', fTask: 'Task title', fHost: 'Host', fStatus: 'Task status', fAgent: 'Agent number',
    lnTitle: 'Title line', lnSub: 'Second line', lnFoot: 'Bottom line', lnPool: 'Not used (drag into a line above)',
    back: 'Back', dropOut: 'Drop here to take it out of the folder', conn: 'Board server connection', pickPc: 'Choose a PC', pickPcNow: 'Choose a PC (now: {name})', finish: 'Done',
    settings: 'Settings', close: 'Close', save: 'Save', add: 'Add', folder: 'Folder',
    editSession: 'Edit this session', editFolder: 'Edit folder', unreadTip: 'Unread: a new result you have not opened in Orca yet', unreadIn: 'Has unread results',
    resting: 'All idle',
    folderCount: ({ n, shown }) => plural(n, 'session') + (shown !== n ? ` (${shown} shown)` : ''),
    hostShow: 'Hidden. Tap to show', hostHide: 'Tap to hide', hostDown: 'Disconnected: {err}',
    orcaDown: 'Can’t reach Orca. Check that Orca is running on the PC and its CLI is registered. {err}',
    emptyFolder: 'No visible sessions in this folder.', emptyHidden: 'All sessions are hidden.', emptyNone: 'No sessions yet. Start an agent in Orca and it shows up here.',
    pageN: 'Page {n}', pagePrev: 'Previous page', pageNext: 'Next page',
    boardFail: 'Couldn’t save the layout', focusFail: 'Couldn’t open it: {err}', noServer: 'Can’t reach the server',
    urgentNoMove: 'Tiles can’t be moved in “Most urgent first”. Switch to “Fixed slots” in settings',
    jiggleHelp: 'Drag to move. Hold over a tile to make a folder. Touch the edge for the next page',
    folderGone: 'Removed the empty folder', folderAdded: 'Added to “{name}”', folderMade: 'Made the folder “{name}”. Rename it with the pencil button',
    noAgent: 'No open agents', siblingNote: 'Agent {nth} of {n} in this session. The note and task status belong to the session, so they change together.',
    keep: '(unchanged)', saved: 'Saved', saveFail: 'Couldn’t save',
    memoLabel: 'Note (Orca worktree note)', memoPh: 'e.g. 3/5 · writing tests', statusLabel: 'Task status (Orca board)', metaHint: 'Changes here show up in Orca right away.', openOnPc: 'Open on PC',
    fdName: 'Name', fdSub: ({ n }) => `${plural(n, 'session')}. Ungrouping puts them back into free slots on the main board.`, fdEmpty: 'No open sessions inside. You can delete this folder.', unfold: 'Ungroup', fdDelete: 'Delete folder', unfolded: 'Ungrouped the folder', fdDeleted: 'Deleted the folder',
    setSub: 'Saved on this device only, so your phone and PC can differ.',
    sLang: 'Language', langAuto: 'Automatic',
    sGrid: 'Tile grid', gridFixed: 'Fixed grid', gridAuto: 'Automatic (all on one screen)', cols: 'Columns', rows: 'Rows',
    gridHint: ({ n, pages }) => `${n} slots per page${pages ? `, ${plural(pages, 'page')} now` : ''}. Swipe or tap the dots to turn pages. Each grid size remembers its own layout.`,
    gridHintAuto: 'Shrinks tiles so all of them fit on one screen. Scrolls when there are too many.',
    sSize: 'Tile size', sizeS: 'S', sizeM: 'M', sizeL: 'L', sizeFill: 'Fit screen',
    sizeHint: 'S, M and L stay the same when the window changes and shrink only if the grid doesn’t fit. Fit screen grows tiles to fill the window at the same proportions.',
    sContent: 'Tile content', contentHint: 'Drag chips into a line and drag to reorder. Tap a chip in a line to remove it. Empty and repeated values are skipped. The host shows only with two or more PCs, and the agent number only when tab names are missing or the same.', reset: 'Reset to default',
    sOrder: 'Order', orderFixed: 'Fixed slots', orderUrgent: 'Most urgent first', orderHint: 'Fixed slots: long-press a tile until it jiggles, then drag it to a free slot or another tile’s place. Hold it over another tile for a moment and drop it to make a folder.',
    sRemote: 'Remote PC refresh', sRemoteNote: '(saved on this PC, shared by all devices)', remoteHint: 'Each refresh runs the orca command and takes about a second. Shorter is faster but puts more load on this PC. Sessions on this PC refresh every second.',
    sIdle: 'Hide idle sessions', sIdleSub: 'Sessions with no agent or a resting one', sSound: 'Alert sound', sSoundSub: 'When a session needs input or fails',
    pcTitle: 'Which PC do you want to open?', pcSub: 'Tapping a tile switches Orca on the PC you choose. The list is saved on this device only.', pcAddLabel: 'Add a PC or change its token', pcUrlPh: 'https://pc-name.tailnet.ts.net/?k=token', pcNamePh: 'Name (blank uses the PC’s own name)',
    pcHint: 'Paste an address with <code>?k=token</code>, as printed by <code>agentduck url</code> on that PC. If the PC is already listed, only its token and name change. If this page is <code>https://</code>, the other PC must be https too (run <code>tailscale serve --bg 7878</code> on it).',
    pcHere: 'this address', pcNow: 'Current', pcRemove: 'Remove from list', pcRemoveName: 'Remove {name} from the list',
    pcBadUrl: 'That isn’t a valid address.', pcNoKey: 'The address has no ?k=token. Paste the address printed by agentduck url on that PC.', pcNeedHttps: 'This page is https, so it can’t connect to an http PC. Run tailscale serve --bg 7878 on that PC and use its https address.',
    pcBadKey: 'The token is wrong.', pcNotServer: 'That doesn’t look like an Agent.D server ({status}).', pcNoConn: 'Can’t connect. Check the address, and that Agent.D is running and up to date on that PC.',
    pcChanged: 'Updated “{name}”', pcAdded: 'Added “{name}”', pcAuth: '{name}: the token is missing or wrong. Paste the address with its token below.', pcOff: 'Can’t reach {name}. Check that Agent.D is running there, or choose another PC.',
    pvTab: 'Fix login bug', pvMemo: '3/5 · writing tests',
  };
  const ko = {
    langName: '한국어',
    needs_input: '입력 대기', error: '오류', working: '작업 중', done: '완료', idle: '유휴',
    stTodo: '할 일', stProgress: '진행 중', stReview: '검토 중', stDone: '완료',
    sec: '{n}초', min: '{n}분', hour: '{n}시간', day: '{n}일',
    thisPc: '이 PC', viewing: '보는 중', offline: '연결 끊김',
    fSession: '세션 이름', fBranch: '브랜치', fTab: '탭 이름', fFolder: '폴더', fRepo: '저장소', fMemo: '메모', fTask: '작업 제목', fHost: '호스트', fStatus: '작업 상태', fAgent: '에이전트 번호',
    lnTitle: '제목 줄', lnSub: '둘째 줄', lnFoot: '아래 줄', lnPool: '안 씀 (여기서 끌어 위 줄에 넣기)',
    back: '뒤로', dropOut: '여기에 놓으면 폴더에서 꺼냅니다', conn: '보드 서버 연결', pickPc: '열 PC 고르기', pickPcNow: '열 PC 고르기 (지금: {name})', finish: '완료',
    settings: '설정', close: '닫기', save: '저장', add: '추가', folder: '폴더',
    editSession: '이 세션 설정', editFolder: '폴더 설정', unreadTip: '안 읽음: Orca에서 아직 열어보지 않은 새 결과', unreadIn: '안 읽음이 있음',
    resting: '쉬는 중',
    folderCount: ({ n, shown }) => `세션 ${n}` + (shown !== n ? ` (보이는 것 ${shown})` : ''),
    hostShow: '숨김. 눌러서 보이기', hostHide: '눌러서 숨기기', hostDown: '연결 끊김: {err}',
    orcaDown: 'Orca에 연결하지 못했습니다. PC에서 Orca가 켜져 있는지, CLI가 등록돼 있는지 확인하세요. {err}',
    emptyFolder: '이 폴더에 보이는 세션이 없습니다.', emptyHidden: '숨긴 세션만 있습니다.', emptyNone: '표시할 세션이 없습니다. Orca 에서 에이전트를 시작하면 여기에 나타납니다.',
    pageN: '{n} 페이지', pagePrev: '이전 페이지', pageNext: '다음 페이지',
    boardFail: '배치 저장 실패', focusFail: '열지 못했습니다: {err}', noServer: '서버에 연결하지 못했습니다',
    urgentNoMove: '"급한 순"에서는 자리를 바꿀 수 없습니다. 설정에서 "자리 고정"으로 바꾸세요',
    jiggleHelp: '끌어서 옮기세요. 다른 타일 위에 잠깐 대면 폴더. 화면 끝에 대면 옆 페이지',
    folderGone: '폴더가 비어서 없앴습니다', folderAdded: '"{name}" 폴더에 넣었습니다', folderMade: '"{name}" 폴더를 만들었습니다. 연필 버튼으로 이름을 바꿀 수 있습니다',
    noAgent: '열린 에이전트 없음', siblingNote: '같은 세션의 에이전트 {n}개 중 {nth}번. 메모와 작업 상태는 세션 단위라 함께 바뀝니다.',
    keep: '(그대로)', saved: '저장했습니다', saveFail: '저장 실패',
    memoLabel: '메모 (Orca worktree 메모)', memoPh: '예: 3/5 · 테스트 작성 중', statusLabel: '작업 상태 (Orca 보드)', metaHint: '여기서 바꾸면 Orca 에도 바로 반영됩니다.', openOnPc: 'PC에서 열기',
    fdName: '이름', fdSub: '세션 {n}개. 폴더를 풀면 안의 세션은 맨 위 화면의 빈칸으로 돌아갑니다.', fdEmpty: '안에 열린 세션이 없습니다. 폴더를 지워도 됩니다.', unfold: '폴더 풀기', fdDelete: '폴더 지우기', unfolded: '폴더를 풀었습니다', fdDeleted: '폴더를 지웠습니다',
    setSub: '이 기기에만 저장됩니다 (모바일과 PC 를 따로 맞출 수 있음).',
    sLang: '언어', langAuto: '자동',
    sGrid: '타일 배열', gridFixed: '고정 칸', gridAuto: '자동 (한 화면에 모두)', cols: '가로 칸', rows: '세로 칸',
    gridHint: ({ n, pages }) => `한 페이지 ${n}칸${pages ? ` · 지금 ${pages}페이지` : ''} (좌우로 밀거나 아래 점을 눌러 넘김). 배열 크기마다 자리를 따로 기억합니다.`,
    gridHintAuto: '타일 수에 맞춰 크기를 줄여 한 화면에 모두 보여 줍니다. 너무 많으면 스크롤.',
    sSize: '타일 크기', sizeS: '소', sizeM: '중', sizeL: '대', sizeFill: '화면 맞춤',
    sizeHint: '소·중·대는 창 크기가 바뀌어도 그대로입니다 (창이 작아 다 안 들어갈 때만 줄어듦). 화면 맞춤은 비율을 유지한 채 창에 맞게 키웁니다.',
    sContent: '타일 내용', contentHint: '칩을 끌어 줄에 넣고, 끌어서 순서를 바꿉니다. 줄 안의 칩을 누르면 빠집니다. 빈 값과 앞에서 이미 나온 값은 건너뜁니다. 호스트는 PC 가 둘 이상일 때, 에이전트 번호는 탭 이름이 없거나 같은 세션에서 겹칠 때만 나옵니다.', reset: '기본값으로',
    sOrder: '순서', orderFixed: '자리 고정', orderUrgent: '급한 순', orderHint: '자리 고정: 타일을 꾹 누르면 흔들리고, 끌어서 빈칸이나 다른 타일 자리로 옮깁니다. 다른 타일 위에 잠깐 대고 있다가 놓으면 폴더가 됩니다.',
    sRemote: '원격 PC 갱신 간격', sRemoteNote: '(이 PC 에 저장, 모든 기기 공통)', remoteHint: '원격 Orca 는 물을 때마다 orca 명령을 실행해서 한 번에 1초 남짓 걸립니다. 짧을수록 빨리 바뀌지만 이 PC 부담이 커집니다. 이 PC 세션은 1초마다.',
    sIdle: '유휴 세션 숨기기', sIdleSub: '에이전트가 없거나 쉬고 있는 세션', sSound: '알림음', sSoundSub: '새 입력 대기·오류가 생기면',
    pcTitle: '어느 PC 를 열까요?', pcSub: '타일을 누르면 고른 PC 의 Orca 화면이 바뀝니다. 목록은 이 기기에만 저장됩니다.', pcAddLabel: 'PC 추가 · 토큰 바꾸기', pcUrlPh: 'https://PC이름.tailnet.ts.net/?k=토큰', pcNamePh: '이름 (비우면 그 PC 이름)',
    pcHint: '그 PC 의 <code>agentduck url</code> 이 알려 주는 주소처럼 <code>?k=토큰</code> 이 붙은 주소를 붙여넣습니다. 이미 있는 PC 면 토큰과 이름만 바꿉니다. 이 화면이 <code>https://</code> 면 추가할 PC 도 https 여야 합니다 (그 PC 에서 <code>tailscale serve --bg 7878</code>).',
    pcHere: '이 주소', pcNow: '지금', pcRemove: '목록에서 빼기', pcRemoveName: '{name} 목록에서 빼기',
    pcBadUrl: '주소 모양이 아닙니다.', pcNoKey: '주소에 ?k=토큰 이 없습니다. 그 PC 에서 agentduck url 로 나온 주소를 붙여넣어 주세요.', pcNeedHttps: '이 화면이 https 라서 http 주소의 PC 에는 붙을 수 없습니다. 그 PC 에서 tailscale serve --bg 7878 을 켜고 https 주소를 넣어 주세요.',
    pcBadKey: '토큰이 맞지 않습니다.', pcNotServer: 'Agent.D 서버가 아닌 것 같습니다 ({status}).', pcNoConn: '연결하지 못했습니다. 주소, 그 PC 의 Agent.D 가 켜져 있는지, 그 PC 의 Agent.D 가 최신인지 확인해 주세요.',
    pcChanged: '"{name}" 을 바꿨습니다', pcAdded: '"{name}" 을 추가했습니다', pcAuth: '{name}: 토큰이 없거나 맞지 않습니다. 토큰이 붙은 주소를 아래에 넣어 주세요.', pcOff: '{name} 에 연결하지 못했습니다. 그 PC 의 Agent.D 가 켜져 있는지 확인하거나 다른 PC 를 고르세요.',
    pvTab: '로그인 버그 수정', pvMemo: '3/5 · 테스트 작성',
  };
  const LANGS = { en, ko };

  // 고른 언어(기기별) → 브라우저 언어 → 영어
  let pref = null;
  try { pref = localStorage.getItem('lang'); } catch {}
  if (!LANGS[pref]) pref = null;
  const auto = (navigator.languages || [navigator.language || '']).map((l) => l.toLowerCase().split('-')[0]).find((l) => LANGS[l]) || 'en';
  const lang = pref || auto;
  const t = (k, v = {}) => {
    const s = LANGS[lang][k] ?? en[k] ?? k;
    return typeof s === 'function' ? s(v) : s.replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
  };
  /** data-t=글자, data-th=HTML(문구표의 고정 문구만), data-ta="속성:키,속성:키" */
  const paint = (root = document) => {
    root.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
    root.querySelectorAll('[data-th]').forEach((e) => { e.innerHTML = t(e.dataset.th); });
    root.querySelectorAll('[data-ta]').forEach((e) => e.dataset.ta.split(',').forEach((p) => { const [a, k] = p.split(':'); e.setAttribute(a, t(k)); }));
  };
  document.documentElement.lang = lang;
  window.I18N = { LANGS, lang, pref, t, paint, set(l) { try { l ? localStorage.setItem('lang', l) : localStorage.removeItem('lang'); } catch {} location.reload(); } };
})();
