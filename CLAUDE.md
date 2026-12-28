# Agent.D — Claude Code 작업 안내

Agent.D (Agent Duck) 는 **장비 없이 쓰는 Orca 용 스트림덱**이다. Orca(stablyai/orca)의 모든 에이전트 세션
(이 PC + SSH 원격 + 짝 맺은 다른 Orca)을 iPad·PC 앱 모드 창에 타일로 띄우고, 누르면 PC 의 Orca 를 그 세션으로 전환한다.
사용자: 한국어로 소통. 화면·CLI 는 영어·한국어(기본은 브라우저·셸 언어, 그 외는 영어), 코드 주석·이 문서는 한국어. README 는 영어가 기본(`README.md`), 한국어는 `README.ko.md` (둘을 같이 고친다). GitHub 에 공개 (star 목표). npm 에도 공개(`npx agentduck`).

## 이름 규칙
- 화면/문서 표시 이름: `Agent.D` (부제 Agent Duck). 아이콘: 선글라스·턱시도 비밀요원 오리 (`public/icon.svg`). "007"·총구 무늬는 상표라 쓰지 않음
- npm 패키지·CLI: `agentduck` (짧은 별칭 `agentd`). npm 의 `agentd` 는 남의 패키지라 쓰지 않음
- Orca 플러그인 id: `agentduck`
- 데이터 폴더: `~/.agentduck` (Windows `%APPDATA%\agentduck`), 환경변수 `AGENTDUCK_HOME`, 포트 `AGENTDUCK_PORT`
- 버전: 1.0.1 (GitHub Release)

## 범위 (결정된 것)
- 하지 않는 것: todo·진행도 저장 (Orca, Claude Code, 사용자의 비공개 도구가 이미 함), 세션 내용 보기·글 입력 (Orca 모바일 앱의 몫). 권한 요청의 허용·거부(2026-12-22)와 정해 둔 문구 보내기(2026-12-23)만 예외 (사용자 결정, 둘 다 기본 꺼짐)
- 진행도는 Orca worktree 메모(`comment`)를 타일에 보여주는 것으로 대신. 보드에서 메모·작업 상태(`workspaceStatus`)를 고칠 수 있음
- 구조: 세션 모으기는 Orca 짝 맺기가 맡고, Agent.D 는 Orca 가 도는 PC 에서 실행. 타일을 누르면 **그 PC 의 Orca** 가 바뀐다.
  앉는 PC 가 여럿이면 PC 마다 Agent.D 를 켜고, 외부 보드(iPad)에서 열 PC 를 고른다 (사용자 결정 2026-12-19, 아이콘 하나로)
- 로컬 화면은 네이티브 앱 대신 Edge/Chrome `--app` 창. 필요해지면 나중에 Tauri 래퍼를 별도 선택 사항으로
- 사용자의 비공개 도구 이름·경로를 코드나 문서에 넣지 않는다

## 구조
```
bin/agentduck.mjs   CLI: (인자 없음)=백그라운드 서버+앱 창 / start(백그라운드만) / serve(앞에서, autostart 가 씀) / open / stop / restart / url / autostart / doctor (stop 은 POST /api/quit, 이 PC 에서만)
                    Windows 백그라운드는 WMI(Win32_Process.Create)로 띄움: Orca 탭에서 띄운 프로세스는 detached 여도 탭을 닫으면 같이 꺼짐(실측 2026-12-20). WMI 로 바꾼 뒤 탭을 닫아도 유지됨(실측 2026-12-20).
                    자동 실행(Startup\agentduck.vbs, 죽으면 5초 뒤 다시, 포트 사용 중이면 종료 코드 3 으로 멈춤)이 있으면 그것을, 없으면 run-server.vbs(환경 변수 전달).
                    serve --log 는 출력을 server.log 로. 시작·종료·신호·예외를 시각과 함께 기록(기록 없이 사라지면 밖에서 끝낸 것)
lib/config.mjs      config.json (port, token, remoteSec=원격 간격, approve=허용·거부, order, board). 원격 간격은 보드 설정에서 `POST /api/settings`
lib/orca.mjs        orca CLI 실행 (OS별 경로, Windows .cmd 처리, ORCA_BIN, env → --environment)
lib/hosts.mjs       호스트 발견(environment list) + 폴링(이 PC 1초, 원격은 config `remoteSec` 2·3·5·10초 기본 3, 진행 중이면 합침) + 타일 변환
lib/focus.mjs       세션 전환(terminal switch / 원격은 이 PC 앱에 reveal / worktree activate), 메모·상태 변경(worktree set)
lib/orca-desktop.cjs 상시 작업자 프로세스: Orca 번들 CLI 모듈(RuntimeClient)로 이 PC Orca 앱에 RPC (수 ms, CLI 는 0.5초 남짓)
lib/approve.mjs     보드에서 허용·거부: 터미널 화면의 확인 창 읽기(`readPrompt`)와 답하기
lib/windows.mjs     Orca 창이 여럿일 때 세션이 든 창을 찾아(`ownerWindow`) 앞으로(`raiseWindow`)
lib/say.mjs         정해 둔 문구 보내기: 입력창이 비었는지 화면으로 확인(`inputState`)하고 보내기, 목록 검사(`cleanPhrases`)
lib/push.mjs        기기 알림(웹 푸시). VAPID 서명·aes128gcm 암호화를 Node crypto 로 직접. 언제 보낼지도 여기(`check`). 키·기기 목록은 데이터 폴더 `push.json`
lib/server.mjs      HTTP·SSE·인증·보안·CORS (다른 PC 의 보드가 토큰으로 붙음)
lib/usage.mjs       사용량 한도: Orca `accounts.list` → 퍼센트·기간·초기화 시각만 추림(`toUsage`)
public/index.html   보드 (빌드 없음). 고정 칸(가로×세로, 기본 4×3)+페이지 / 자동, 타일 크기 소·중·대(고정 px, 창이 작을 때만 축소)·화면 맞춤(기본 중), 칸 자리(빈칸 허용)·폴더, 꾹 눌러 흔들기·끌어 옮기기,
                    연필 버튼 세션·폴더 설정, 설정 모달(기기별 localStorage, 탭 일곱: 보드·타일·테마·하단 바·알림·일반·정보. 넓으면 탭이 왼쪽, 마지막 탭은 `setTab`), 하단 바(`S.bar`)와 그 바로 위 가운데의 페이지 점, 알림음, wake lock,
                    PC 고르기(외부에서 열 때만. 목록은 기기 localStorage)
public/themes.js    테마 12종(기본 `agentd` 색은 index.html `:root`, 나머지는 실제 에디터 테마 색)·상태 모양 표시. `<head>` 에서 읽음. localStorage `theme`·`shapes`
public/alerts.js    설정 → 알림(기기별 localStorage `alerts`)과 푸시 등록. public/sw.js 는 알림 표시만(화면 저장 안 함)
public/icon.png     192px 아이콘(iOS 홈 화면·알림용)
public/qr.js        QR 만들기(바이트 모드, ECC M, 버전 1~10). 의존성 없이 직접 구현
public/usage.js     사용량 한도 화면(하단 바·상세 창·설정)과 하단 바 자리 맞추기(`fit`). 서비스는 이름으로만 적는다(로고는 OpenAI·Anthropic 등이 사용 허락을 요구해 쓰지 않음, 사용자 결정 2026-12-22). 설정은 localStorage `use_win|shape|val|time`
lib/away.mjs        비운 사이 요약의 재료: 세션이 끝난 때·막힌 때(메모리에만, 24시간). 켤 때 이미 있던 일은 빼고 4초 이어진 상태만
public/away.js      비운 사이 요약 줄(`#aw`)·목록(`#awDlg`)·설정. 비웠는지는 기기마다 정함(localStorage `awayMin` 0·10·30·60 분, `away` {last, from, to})
lib/perf.mjs        PC 성능: 이 PC 의 CPU·메모리·디스크·프로세스(OS 별), 짝 맺은 원격의 메모리(Orca `diagnostics.memory`). 물을 때만 잰다
public/perf.js      PC 성능 칸(`#perf`)·프로세스 창(`#perfDlg`)·설정. 기기별 localStorage `perfPos` off(기본)·top·bottom·left·right
lib/about.mjs       설정 → 정보: 버전·PC 이름·Orca 버전(`GET /api/about`), 새 버전 확인(`POST /api/update`, 버튼을 눌렀을 때만 npm 에 묻는다. 자동으로 묻지 않음)
public/about.js     정보 탭(`#pane-about`). 고른 PC 의 버전을 보여 주고, 그 PC 가 이 탭이 없던 버전(404)이면 업데이트 명령을 보여 준다
lib/connect.mjs     다른 기기에서 열 주소(https·tailnet·내부망) 찾기. `tailscale serve` 의 443 을 이미 쓰면 `--https=8443` 명령을 안내 (`TAILSCALE_BIN` 으로 지정 가능)
public/lang.js      화면 문구표(en·ko). 화면 문구는 여기에만 넣고 `T('키')`·`data-t`·`data-ta`·`data-th` 로 쓴다 (npm test 가 키 짝과 index.html 의 한국어를 검사)
lib/lang.mjs        터미널 문구 `L(영어, 한국어)`. `AGENTDUCK_LANG=en|ko` 로 지정. 서버 로그·오류 응답은 영어만
site/               라이브 데모(GitHub Pages): index.html(책상 장면) + demo.js(가짜 서버) + og.png(링크 미리보기 그림, 1200×630). 보드는 public/index.html 을 그대로 씀
scripts/site.mjs    데모 만들기(build → site-dist/)·이 PC 에서 보기(serve, 7979)
public/icon.svg     아이콘
                    디자인: 흑연 무채색 바탕 + 상태 색 테두리·배경(사용자 요구, 스트림덱 느낌). 입력 대기=배경 깜빡, 작업 중=오로라 테두리(@property --a), 완료+안 읽음=테두리 깜빡. 아이콘은 lucide 선 아이콘(인라인 SVG, `ICON`/`ic()`), 이모지·글리프 금지. 간격 4px 격자, 곡선 하나(--ease)
orca-plugin/        agent.status.changed → POST /api/ping, 상태 표시줄 "N 대기"
                    Orca 커뮤니티 목록(orca.dev/plugins/RionDev/AgentDuck)은 저장소 토픽 `orca-plugin` + 새 v* 태그를 보고 자동으로 올린다. 올라간 버전은 못 바꾸므로
                    고치면 버전을 올린다(package.json 과 같게, npm test 가 검사). `orca plugin install RionDev/AgentDuck` 은 하위 폴더라 안 됨 → 목록 id `riondev.agentduck`
                    images/ 는 목록용 아이콘·표지·화면(가짜 데이터), npm 패키지에서는 뺌
test/fake-orca.cjs  가짜 orca CLI (1.4.310 형식, 원격 env-mac 정상 / env-dead 실패, 내용 필드에 SECRET)
test/fake-tailscale.cjs 가짜 tailscale CLI
test/smoke.mjs      전체 흐름 테스트 (`npm test`)
test/away.mjs       비운 사이 요약: 적는 때·안 적는 때 (`npm test` 에 포함)
test/push.mjs       알림 테스트: RFC 8291 예시와 대조, 보내는 때 (`npm test` 에 포함, 바깥으로 안 보냄)
docs/design-v2.md   처음 설계 문서 (3판, 0.0.1 때 기록. 지금 동작은 이 문서와 README 가 기준)
docs/images/        README 그림 (가짜 데모 데이터로 만든 캡처·GIF. 실제 세션 화면은 저장소 이름이 보이므로 쓰지 않는다)
```
의존성 없음(Node 22+ 내장 모듈만). 이 원칙 유지.

## 데이터 흐름
- 속도: `orca` CLI 실행은 한 번에 0.5~0.7초. 그래서 이 PC 쪽(worktree.ps 1초 폴링, terminal.list/focus, 원격 reveal)은 상시 작업자(`desktopCall`)로 보내고,
  실패하면 CLI 로 돌아간다(30초 동안 CLI). 원격 폴링·메모 변경·activate 는 CLI. `AGENTDUCK_NO_DESKTOP=1` 이면 CLI 만
- 이 PC: `orca worktree ps --json` (SSH 대상 포함). 원격: `orca environment list --json` → 각 id 로 `worktree ps --environment <id> --json`
- 상태 매핑(`agentState`): `mainAgent.state ?? state`. `waiting`/`blocked` → needs_input, `working`(+interactivePrompt 에 questions/approval) → needs_input,
  서브 에이전트가 허락을 기다리면 `mainAgent` 는 working·done 이고 전체 `state` 만 waiting 이므로 둘 중 하나라도 waiting 이면 needs_input (실측 1.4.318),
  메인이 끝났어도 `state` 나 `programStatus.state` 가 `working` 이면 working (서브 에이전트·터미널이 아직 일함),
  작업 중은 둘로 더 나눈다(`workKind`, 타일 `work`·`subs`, 사용자 결정 2026-12-28): 메인이 끝났고 서브 에이전트가 일하면 `sub`(보랏빛, 흐름), `workingMode: monitoring`(셸·예약만 남음, 둘은 구분 안 됨)이면 `bg`(청록, 멈춤). `state` 는 working 그대로라 알림은 안 바뀌고, 작업 중 개수에서는 `bg` 만 뺀다. 화면은 `look(t)`,
  `done`+`outcome: failure` → error, `done` → done, 그 외 idle. 타일 상태는 worktree 안 에이전트 중 가장 급한 것
- 타일은 **에이전트 하나당 하나** (사용자 요구). 키 `<hostId>|<worktreeId>|<paneKey>`, 에이전트 없는 worktree 는 `<hostId>|<worktreeId>` 하나.
  `nth/siblings` 로 같은 세션의 몇 번째인지 표시. 메모·작업 상태는 worktree 단위라 형제 타일이 함께 바뀜.
  안 읽음(`unread`) = worktree `unread` 이고 그 에이전트의 `activity.unread` 가 false 가 아닐 때. worktree 값만 쓰면 한쪽만 새 결과여도 형제 모두 표시되고,
  activity.unread 만 쓰면 이미 본 세션도 Orca 활동 목록에서 안 지운 항목 때문에 계속 안 읽음(실측 2026-12-17)
- "보는 중"(tile.active, 굵은 흰 테두리): 작업자로 `window.list` → main 창 `view.activeWorkspace {hostId: local|runtime:<envId>, workspaceKey}`.
  `terminal.list {worktree, includeVisualLayouts}` (원격은 `executionHostId: runtime:<envId>` 를 붙이면 이 PC 창 배치가 옴)에서
  보이는 칸 모두(`visiblePanes`: 탭 그룹마다 활성 탭, 탭 안 분할이면 그 칸들). 배치를 못 받으면 보드에서 마지막으로 누른 타일, 그것도 모르면 그 세션 타일 모두. (worktree ps 의 `isActive` 는 실측에서 항상 false 라 안 씀)
- 타일 이름(`name`): displayName → 브랜치 → 폴더 중 main/master/develop 같은 기본 이름이 아닌 첫 값
- 탭 이름(`tab`): 에이전트 `displayName` → `conversationName` (이 PC 실측에서 Orca 탭 이름과 같음. 원격도 worktree ps 에 늘 옴).
  타일 내용은 보드 설정 "타일 내용"(기기별 localStorage `tileLines`): 항목을 누르면 메뉴(넣을 줄·앞으로·뒤로·빼기), 끌어서 옮겨도 됨(터치도 바로 끌림. 누른 칩은 DOM 에서 옮기지 않고 복사본이 자리를 보여 줌). 빈 값·앞에서 나온 값은 건너뜀.
  기본: 제목 `세션 이름 · 브랜치`, 둘째 `탭 이름 · 메모`, 아래 `에이전트 번호 · 작업 상태 · 호스트`. 에이전트 번호는 탭 이름이 없거나 같은 세션에서 겹칠 때만, 호스트는 PC 가 둘 이상일 때만 (사용자 결정)
- 타일 순서: config.json `order` = 처음 본 순서 (자리 없는 타일을 빈칸에 채우는 순서)
- 사용량 한도: 보드가 열려 있을 때만 1분마다 작업자로 `accounts.list {refreshUsage:false}`(Orca 가 가진 값, 0.2초. 안 되면 CLI `account list`). 값이 10분보다 오래됐을 때만 `{}` 로 새로 읽게 함(2초, 서비스에 요청이 나감).
  응답에 이메일·조직·계정 id 가 있으므로 `toUsage` 가 고른 값만 보드로 보낸다. `unavailable`(로그인 안 함)은 빼고 `error` 는 빈 목록. 아래 줄은 한 번에 두 서비스, 나머지는 `<` `>`·밀기로 넘김.
- 하단 바 (사용자 결정 2026-12-23): 왼쪽·가운데·오른쪽 구분 없이 **한 줄, 순서만** 고른다(`chipEditor` 를 같이 씀). 기기별 localStorage `barItems` {row}, 0.0.19 까지의 {left, mid, right} 는 이어 붙여 읽는다. `placeBar` 가 DOM 순서를 맞춘다.
  **빈 곳을 두지 않는다**: PC 고르기·상태 개수·원격 호스트·설정은 폭 고정(긴 이름은 `...`), 사용량이 남는 폭을 모두 채운다. 남은 시간은 값 위(사용자 결정 2026-12-23). 높이 62px(`row1`).
  원격 호스트는 늘 세로로 쌓는다(둘이면 `h2`, 셋부터 `h3`). 자리가 모자라면 `fit` 이 서비스를 하나씩(`<` `>`) → 그래도 안 되는 아주 좁은 창만 예전 방식(간격 줄이기·윗줄). 휴대폰은 늘 윗줄. 값은 숨기지 않는다.
  PC 고르기(앱 창에서는 오리만)와 설정은 뺄 수 없음. 상태 개수는 2×2 로 네 개 늘 표시(0 은 흐리게). 페이지 점은 바의 항목이 아니라 바 바로 위에 고정.
  `fit` 은 화면을 바꾼 직후 폭을 재므로 동작 줄이기 규칙에서 전환을 완전히 끈다(0.01ms 라도 있으면 이전 값이 읽힘). 흔들기 애니메이션만은 그 설정에서도 남긴다.
  iPad 는 사파리 엔진이라 크롬이 아니라 WebKit(WKWebView)으로 1024×748·768×1004 를 잰다
- 정해 둔 문구 보내기(`/api/say`, config `say`·`phrases`, 기본 꺼짐, 사용자 결정 2026-12-23): 끝난(done) Claude·Codex 세션에만, 목록의 문구만. 자유 입력은 없음.
  Orca 는 입력창에 쓰다 만 글이 있으면 그 뒤에 붙여 보낸다(실측 1.4.318). 그래서 보내기 직전에 `terminal.read {screen:true}` 를 읽어 `draft` 가 없고 입력창이 빈 모양일 때만
  `terminal.send {text, enter, agentPrompt}` 로 보낸다. `draft` 는 1.4.318 에서 확인. 그보다 옛 Orca 는 입력창에 글이 보이면 보내지 않는다
- 화면 새로 읽기: 홈 화면 앱은 며칠씩 떠 있어 업데이트해도 옛 화면이 남는다. 보드가 30초마다·다시 보일 때 이 페이지를 준 PC 에 `GET /api/ver`(public 파일 지문)를 묻고, 처음 값과 다르면 창이 닫혀 있고 5초 넘게 안 만졌을 때 새로 읽는다
- 보드 배치: config.json `board` = `{ folders: {id: {name, keys}}, grids: {"4x3"|"auto": {top: {키|"f:<id>": 칸}, inner: {폴더id: {키: 칸}}}} }`.
  보드 화면이 계산해 `POST /api/board` 로 통째로 보내고 서버는 `sanitizeBoard` 로 검사만. 폴더 소속은 하나, 칸은 배열 크기마다.
  숨겨진(유휴·호스트 숨김) 세션의 칸은 비워 둠(사용자 결정). 자리 없는 항목은 앞쪽 빈칸부터. 사라진 세션 칸은 다음 저장 때 정리
- 포커스: `terminal list --worktree id:<worktreeId>` 에서 paneKey(`tabId:leafId`) 맞는 터미널
  - 이 PC: 작업자로 `terminal.list {worktree}` → `terminal.focus {terminal, navigation:'host'}` (안 되면 CLI `terminal switch`)
  - 원격: `lib/orca-desktop.cjs` 가 Orca 번들의 CLI 모듈(`app.asar.unpacked/out/cli/runtime/client.js`, `ORCA_CLIENT_JS` 로 지정 가능)로
    paneKey 로 바로(터미널 목록 조회 없이) 이 PC 앱에 내부 RPC `terminal.reveal {worktreeId, tabId, leafId, executionHostId: "runtime:<envId>"}` 를 보낸다 (Orca CLI 의
    paired-terminal-desktop-reveal 과 같은 방식). 실패하면 `terminal switch --environment` (원격 서버 창이 바뀜)
  - 창이 여럿이면(새 창에서 프로젝트 열기·탭 떼어 내기) 위 호출은 맞는 창 안의 세션만 바꾸고 창을 앞으로 가져오지 않는다(실측 1.4.318). 그래서 `window.list` 의
    `ownerByWorkspace["local|<worktreeId>" 또는 "runtime:<envId>|<worktreeId>"]`(탭만 떼어 낸 창은 `session.tabs.listAll` 의 탭 그룹 id 와 claims 의 groupId)로 창을 찾아 `window.focus` 를 부른다.
    "보는 중"도 앞에 있는 창 → 마지막으로 앞에 있던 창 → main 순서로 본다
  - 터미널 없으면 `worktree activate --worktree id:<worktreeId>`. macOS `open -b com.stablyai.orca`, Linux `wmctrl -a Orca`
- 허용·거부(`/api/ask`, `/api/answer`, config `approve` 가 켜졌을 때만): 원격도 작업자로 바로 보낸다(`desktopCall` 의 env). CLI 로는 안 함.
  상태의 `toolInput` 은 160자에서 잘리고, 요청이 동시에 뜨면 화면과 다른 요청일 때도 있다(실측 1.4.318). 그래서 타일 한 줄에만 쓰고,
  확인 창에는 `terminal.read {screen:true}` 로 읽은 요청을 보여 준다. 답할 때 다시 읽어 해시가 같을 때만 `terminal.send` 로 `1`(허용)·Esc(거부, 하던 일이 멈춤).
  1번이 그냥 Yes 인 아는 창만: Claude 는 Bash·Write·Edit·WebFetch, Codex 는 Bash. 계획 승인(1번이 자동 모드일 수 있음)·폴더 신뢰·질문·MCP 도구는 버튼 없음. 새 종류는 실제 화면으로 확인하고 넣는다
- 알림(`/api/push`, `/off`, `/seen`, `/test`): 상태가 4초 이어지면 한 번, 입력 대기는 정한 간격으로 다시. 켤 때 이미 있던 일은 안 보냄. 보드를 보는 기기는 20초마다 `/seen` 을 보내고 45초 끊기면 안 보는 것으로 친다.
  고른 PC 하나만 보낸다(PC 끼리 서로의 세션을 보여 주므로 겹침). PC 를 바꾸면 보드가 새로 등록한다. 푸시 주소는 알려진 푸시 서버만 받는다(`HOSTS`). 서명의 연락처는 저장소 주소(사용자 이메일 금지).
  알림에는 세션 이름·탭 이름·상태만. 명령·대화 내용은 넣지 않는다. 실제 Chrome(FCM)으로 도착 확인 2026-12-22, 아이폰·iPad 는 아직
- 비운 사이 요약 (사용자 결정 2026-12-23): 보드를 만지지 않은 시간으로 잰다(PC 에서 일하느라 안 만져도 뜸). 줄은 타일 영역 위에 겹쳐 띄우고 타일을 움직이지 않는다.
  목록은 연 때의 것으로 고정하고 상태 글자만 새로 고친다. 누르는 동안(`down`)에는 다시 그리지 않는다(그리면 click 이 사라짐, 실측). 닫으면 줄도 사라진다
- PC 성능 (사용자 결정 2026-12-23): CPU·메모리·디스크만(GPU·네트워크·타일 메모리는 뺌). PC 마다 한 줄, 왼쪽·오른쪽은 묶음. 폭 600px 이하는 옆 대신 위. 누르면 top.
  추가한 PC 는 보드가 그 PC 의 `GET /api/perf`(`?top=1` 이면 프로세스)를 직접 부르고(2초), Orca 로만 이어진 원격은 고른 PC 가 메모리만 준다(15초, 원격 윈도우는 1.7초 걸림).
  그래프 색은 테마마다 셋(`--g1` CPU·`--g2` 메모리·`--g3` 디스크, themes.js 의 마지막 묶음, 각 테마의 원본 색에서 서로·경고색과 잘 갈리는 것을 계산해 고름). 주황·빨강은 꽉 찼을 때만
  같은 PC 는 Orca `runtimeId`(`status` 와 `environment list`)로 한 줄로 합친다. 프로세스는 이름만, 인자·경로·사용자는 보내지 않는다
- 버튼 타일(앱 열기·키 조합·명령 실행)은 만들지 않는다 (사용자 결정 2026-12-23)
- 호스트 이름은 Orca 것이라 보드에서 바꾸지 않는다(사용자 결정 2026-12-22). 화면 이름도 Orca 한국어 화면과 같은 "원격 호스트"
- 타일 묶음 밖의 남는 자리는 비워 둔다. 케이스처럼 배경·테두리를 넣어 봤으나 붕 떠 보여 뺐다(사용자 결정 2026-12-22)
- 사용자의 iPad 는 1024×768
- 메모·상태: `worktree set --worktree id:<worktreeId> --comment=<값> --workspace-status <id>`
- 여러 PC(아이콘 하나): 보드는 이 페이지를 준 PC(`agentdKey`) + 추가한 PC 목록(`agentdPcs` [{url: origin, key, name}])을 localStorage 에 두고,
  고른 PC(`agentdCur`)의 주소로 SSE·POST 를 보낸다(다른 출처, CORS). 바꾸면 페이지를 다시 읽는다. 루프백(앱 창)은 늘 자기 서버, PC 버튼 없음.
  PC 창(`#pcdlg`)은 `pcView()` 로 화면을 바꾼다: list(고르기)·add(추가)·edit(이름·주소·빼기)·link(이 기기에 토큰이 없을 때 QR 안내).
  처음 열 때 401 이면 link(추가한 PC 면 edit), PC 가 여럿인데 아직 안 골랐으면 list. 연결 안 되는 PC 를 누르면 넘어가지 않고 이유를 보여 줌.
  PC 가 여럿이면 보드에서 `이 PC` 를 고른 PC 이름으로 바꿔 보여 줌. 호스트 숨김은 PC 마다(`hiddenHosts@<origin>`). 서버는 기본 이름용 `pc`(hostname)를 보냄.
  https 페이지에서는 https PC 만 붙을 수 있음(각 PC 에 tailscale serve)
- **대화 내용 필드(lastAssistantMessage, prompt, toolInput, preview, programStatus.message, 칸 제목 등)는 타일로 복사하지 않는다** (탭 이름은 사용자 결정으로 보냄. 허용·거부를 켰을 때는 기다리는 명령 `ask` 도) (`toTile` 의 허용 목록). paneKey 도 보드로 보내지 않음

## 보안
- 루프백은 토큰 없이. 단 프록시 헤더(x-forwarded-for, forwarded, x-real-ip, tailscale-user-login)가 있으면 원격 취급 (tailscale serve 대비)
- 그 외 `?k=<token>` 또는 `x-agentd-key`, `timingSafeEqual`
- 다른 출처(Origin 호스트 ≠ Host): 루프백이어도 토큰 필수. 응답에 `access-control-allow-origin: <그 출처>` (401 도 읽게 해서 보드가 토큰 오류를 알림, 내용은 토큰이 맞아야),
  OPTIONS 사전 확인은 다른 출처에만 204 (`content-type, x-agentd-key`, private-network 허용). `/api/quit` 은 루프백 + 같은 출처만
- `GET /api/connect` (토큰이 든 주소를 줌): 루프백 + 같은 출처 + Host 가 127.0.0.1/localhost/[::1] 일 때만, 아니면 403
- POST: content-type JSON 만(415), 본문 1 MB 초과 413

## Orca 실측 결과 (1.4.310, 2026-12-16, Windows)
- `worktree ps`: `worktreeId`(`<repoId>::<path>`), `path`, `displayName`, `branch`(`refs/heads/` 붙어 올 수 있음), `comment`, `workspaceStatus`, `unread`,
  `environment{id,name}`, `agents[]{paneKey(uuid:uuid), state, agentType, stateStartedAt, mainAgent{state,stateStartedAt}, taskTitle, ...}`. 잘림 없음(`truncated`)
- `interactivePrompt` 는 worktree ps 에 안 옴(1.4.318). 대신 `programStatus.kind` 가 permission·question (늦거나 빠질 때가 있고 Codex 는 없음)
- `terminal list`: `handle, worktreeId, worktreePath, tabId, leafId, connected` 등. 터미널 있는 worktree 는 일부뿐
- `worktree current`: `result.worktree.id`. worktree 밖이면 `selector_not_found`
- **`terminal reveal` 은 없음** (Unknown command). `terminal switch --terminal <handle>` 사용
- `worktree set --comment` 쓰기/읽기 동작 확인. `--environment "Mac mini"` 로 원격 조회 동작 확인
- 플러그인 타입(`orca plugin types`): 상태 `working|blocked|waiting|done`, outcome `success|failure|cancellation|superseded|interruption|unconfirmed`,
  statusBar 아이콘에 `bell`, `link` 있음. 매니페스트 `orca plugin validate` 통과. 설치는 `--approve <지문>` 필요
- host API 에 `terminal.focus`, `workspace.open`, `notifications.show`, `agent.tool.before/after` 이벤트도 있음 (나중 검토)

## 아직 확인 안 된 것
1. (확인됨 2026-12-17) `terminal switch --environment` 는 원격 서버 창(Mac mini)을 바꾸고 `navigated:true` 면 이 PC 앱은 안 바꾼다.
   그래서 원격은 `terminal.reveal` 을 직접 쓴다. 이 PC 앱 전환은 실측 성공(Windows). Orca 내부 모듈이라 Orca 업데이트 때 다시 확인
2. Chat 세션에서 `worktree activate` 가 그 세션까지 여는지
3. Windows 에서 전환 시 Orca 창이 앞으로 오는지
4. iPad Safari 홈 화면 앱: (토큰 유지 확인됨 2026-12-18) 소리, wake lock(HTTPS 필요), 알림 도착, 홈 화면 아이콘(PNG 로 바꿈)
5. (확인됨 2026-12-23) 플러그인: Windows Orca 에 공식 목록으로 설치(`orca plugin install riondev.agentduck`), 상태 표시줄 `Agent.D` → 세션이 허락을 기다리면 `1 대기` 로 바뀜
   awesome-orca-plugins 는 Orca 공식 목록에서 매주 월요일 자동으로 만들어지므로 PR 을 보내지 않는다
6. (확인됨 2026-12-18) `tailscale serve --bg 7878` → `https://<PC 이름>.<tailnet>.ts.net/?k=<토큰>` 으로 iPad 접속 동작 (방화벽 규칙 불필요). 443 을 다른 프로그램이 쓰는 PC 에서는 덮어쓰므로 태블릿 연결 창이 알려 주는 명령을 쓴다.
7. (확인됨 2026-12-19) 여러 PC: 헤드리스 Chrome + 서버 둘로 확인, 사용자 실제 환경(윈도우·맥북 0.0.6)에서 동작 확인

## 저장소·브랜치
- GitHub: RionDev/AgentDuck. `main` = 릴리즈, `develop` = 개발. 작업은 develop 에서, 릴리즈 때 develop → main 병합 후 main 에 `v<버전>` 태그
- Actions: `ci.yml` (main 에 병합(push)될 때만 + 수동 실행, 3 OS × Node 22·24, 작업당 10분 제한, npm test), `pages.yml` (main 병합 때 라이브 데모 배포: https://riondev.github.io/AgentDuck/). 기본 브랜치는 main 유지(릴리즈용), `release.yml` (v* 태그 → 버전 확인·테스트·GitHub Release, npm 배포. 토큰 없이 npm 의 trusted publisher(RionDev/AgentDuck, release.yml)로 하고, 이미 npm 에 있는 버전이면 건너뜀)
- 커밋 작성자는 이 저장소 로컬 설정(GitHub noreply 주소). 전역 git 이메일을 쓰지 않는다

## 개발/테스트
- `npm test` — 가짜 orca 로 서버 띄우고 상태·원격·비노출·포커스·메모·자리·보안 검사. 변경 후 항상 실행.
- 수동: `ORCA_BIN=test/fake-orca.cjs AGENTDUCK_HOME=/tmp/agentduck node bin/agentduck.mjs serve` 후 http://127.0.0.1:7878
- 실제 Orca 확인: `node bin/agentduck.mjs doctor`
- 헤드리스 Edge 캡처는 SSE 때문에 로딩이 안 끝난다. 데이터를 넣은 정적 복사본으로 캡처할 것
- UI 변경은 iPad 가로(1194x834)·세로, 앱 창(560x820)에서 확인
- 여러 PC 흐름 수동 확인: 서버 둘을 포트만 달리 띄우고(`AGENTDUCK_HOME`·`AGENTDUCK_PORT` 따로) `http://<내부 IP>:<포트>/` 로 연다 (127.0.0.1 은 PC 고르기가 없음)

## 다음 아이디어 (사용자와 상의 후)
- (하지 않음: Claude Code 단독·tmux 세션. Agent.D 는 Orca 전용, 사용자 결정 2026-12-22)
- Tauri 데스크톱 래퍼 (항상 위·트레이·단축키)
