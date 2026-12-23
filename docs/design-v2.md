# Agent.D 설계안 (검토용)

> **처음 설계 기록입니다.** 0.0.1 을 만들 때의 내용이라 갱신 간격, 화면, API, 하지 않기로 한 것 등이 지금과 다릅니다. 지금 동작은 [README](../README.ko.md) 와 [CLAUDE.md](../CLAUDE.md) 를 보세요.

상태: 3판 · 2026-12-16 · 구현됨(0.0.1) · 패키지·CLI 이름 `agentduck` (별칭 `agentd`), 데이터 폴더 `~/.agentduck`

## 1. 한 줄 정의

**장비 없이 쓰는 Orca 용 스트림덱.** iPad(또는 PC 의 작은 창)에 모든 에이전트 세션을 타일로 띄우고,
입력 대기를 색과 소리로 알리고, 타일을 누르면 PC 의 Orca 가 그 세션으로 넘어간다.

차별점 (README 첫 줄 후보):
- Stream Deck 장비·Elgato 앱 필요 없음, 무료, 타일 개수 제한 없음
- Orca 에 연결된 모든 세션 (이 PC + SSH 원격 + 짝 맺은 다른 Orca) 을 설정 없이 한 화면에
- 설치 하나, 의존성 없음 (Node 22+)

하지 않는 것: todo·진행도 저장 (Orca, Claude Code, 다른 도구가 이미 한다), 세션 내용 보기·입력 (Orca 모바일 앱의 몫).

## 2. 구조

```
iPad / PC 앱 모드 창 ──HTTP·SSE──> agentduck serve (Orca 가 도는 PC 한 대)
                                     └─ orca CLI
                                          ├─ 이 PC 의 worktree · 에이전트
                                          ├─ SSH 원격 (worktree ps 에 기본 포함)
                                          └─ --environment <이름> : 짝 맺은 다른 Orca (자동 발견)
```

- Orca 한 곳(사용자가 조작하는 PC)에 붙어서 거기 보이는 모든 세션을 관제한다.
- 다른 PC 에는 아무것도 설치하지 않는다. PC 사이 연결은 Orca 짝 맺기가 맡는다.
- 저장하는 데이터는 화면 설정(타일 위치 등)뿐.

### 파일

```
bin/agentduck.mjs     serve / open / url / autostart / doctor
lib/orca.mjs          orca CLI 실행 (OS별 경로, ORCA_BIN)
lib/hosts.mjs         호스트 발견, 폴링, 세션 목록 합치기
lib/focus.mjs         세션으로 화면 전환
lib/server.mjs        HTTP·SSE·인증
lib/config.mjs        config.json (port, token, layout)
public/index.html     보드 (iPad·앱 모드 창 공용)
orca-plugin/          상태 변경 즉시 알림 + 상태 표시줄 (선택)
```

## 3. 데이터 수집

### 호스트 발견

- 이 PC: `orca worktree ps --json` (SSH 대상 포함)
- 원격 Orca: `orca environment list --json` → 각 환경마다 `orca worktree ps --environment <id> --json`
- 1분마다 환경 목록 다시 읽기 (짝 추가·삭제 반영)

### 폴링

- 이 PC 2초, 원격 5초. 같은 호스트의 이전 폴링이 진행 중이면 건너뛴다.
- 원격이 응답 없으면 그 호스트 타일만 "연결 끊김" (마지막 상태를 흐리게).
- 플러그인 이벤트(`POST /api/ping`)가 오면 이 PC 를 즉시 재폴링하고 끝난 뒤 응답.

### 세션 (타일 하나)

1.4.310 실제 출력 기준 (`worktree ps`):

| 타일 항목 | 출처 |
| --- | --- |
| 키 | 호스트 id + `worktreeId` |
| 이름 | `displayName` → `branch` → 폴더 이름 |
| 저장소 | `repo` |
| 호스트 | 환경 이름 (이 PC 면 생략) |
| 상태 | 에이전트들의 `mainAgent.state ?? state` 중 가장 급한 것 (`waiting`/`blocked` → 입력 대기, `done`+`outcome: failure` → 오류, `working`, `done`, 에이전트 없음 → 유휴) |
| 경과 시간 | 그 에이전트의 `stateStartedAt` |
| 한 줄 설명 | `comment`(사용자·도구가 Orca 메모에 적은 것) → 에이전트 `taskTitle` |
| 안 읽음 | `unread` |

- `lastAssistantMessage`, `prompt`, `toolInput`, `preview` 같은 내용 필드는 **읽지도 보내지도 않는다** (화면이 다른 사람에게 보일 수 있음).
- 진행도를 보여주고 싶은 사용자는 아무 도구로나 `orca worktree set --comment "3/5 · 테스트 작성 중"` 을 적으면 타일 한 줄에 나온다. Agent.D 는 그 도구를 모른다.

## 4. 화면 (스트림덱 방식)

- **타일 자리 고정.** 상태가 바뀌어도 자리는 그대로, 색·깜빡임으로 알린다. 새 세션은 빈 자리 끝에 추가.
  자리는 끌어서 바꿀 수 있고 `config.json` 의 `layout` 에 저장. "급한 순 정렬" 모드도 둔다.
- **한 화면에 전부.** 세션 수와 화면 크기에 맞춰 타일 크기 자동 조절, 스크롤 없음. 호스트별로 영역을 나눈다.
- **멀리서 읽히게.** 타일에는 상태 색, 이름, 경과 시간, 한 줄 설명만. 타일의 연필 버튼으로 상세(저장소, 호스트, 에이전트, 메모·작업 상태). 꾹 누르면 흔들려서 끌어 옮김.
- **누르면 즉시 전환.** 결과를 타일 테두리로 표시 (성공 / 실패).
- **알림.** 새 입력 대기 → 해당 타일 깜빡임 + 소리. 오류도 같음.
- **숨기기.** 유휴 세션 숨기기, 특정 저장소·호스트 숨기기.

## 5. 세션 전환 (포커스)

1. 에이전트 `paneKey`(`tabId:leafId`)에 맞는 터미널을 `orca terminal list --json` 에서 찾는다 (원격이면 `--environment`).
2. `orca terminal switch --terminal <handle>` (원격이면 `--environment`).
3. 터미널이 없으면(Chat 세션) `orca worktree activate --worktree <id>` 시도.
4. macOS `open -b com.stablyai.orca`, Linux `wmctrl -a Orca` 로 창 올리기.

`terminal reveal` 은 1.4.310 에 없어 제거.

확인 필요: 원격 세션을 전환할 때 `terminal switch --environment` 는 "그 서버의 창에 먼저 요청하고, 안 되면 이 PC 의 앱" 으로 동작한다고 도움말에 있다.
원격 PC 에 Orca 창이 열려 있으면 이 PC 가 아니라 원격 화면이 바뀔 수 있다. 실측 후 결정.

## 6. 화면 띄우기

### iPad (원격)

- `agentduck serve` 가 `http://<PC 주소>:7878/?k=<토큰>` 과 **QR 코드**(터미널에 출력)를 보여준다. 찍으면 끝.
- 홈 화면에 추가하면 전체 화면 앱처럼 쓴다.
- 화면 꺼짐 방지·웹 푸시는 HTTPS 에서만 된다. README 에 `tailscale serve` 로 HTTPS 주소를 만드는 방법을 안내 (선택).

### PC (로컬): 브라우저처럼 안 보이는 창

- `agentduck open`: 서버가 꺼져 있으면 켜고, **앱 모드 창**을 띄운다 (주소창·탭 없는 단독 창).
  - Windows: `msedge --app=http://127.0.0.1:7878 --window-size=...` (Edge 는 항상 설치되어 있음)
  - macOS: Chrome 또는 Edge 가 있으면 `--app`, 없으면 기본 브라우저
  - Linux: chromium / google-chrome / microsoft-edge 순으로 `--app`, 없으면 `xdg-open`
- Edge·Chrome 의 "앱으로 설치"(PWA)도 지원 (매니페스트·아이콘 제공).
- 네이티브 앱(React Native, Electron, Tauri)은 쓰지 않는다: 화면이 두 벌이 되거나 무의존성·`npx` 설치가 깨진다.
  항상 위·트레이·전역 단축키가 필요해지면 그때 Tauri 로 감싼 별도 패키지를 선택 사항으로 검토.

## 7. 설치·실행

```
npx agentduck            # = serve + QR 출력 + (로컬이면) 앱 창 열기
npm i -g agentduck       # 계속 쓸 때
agentduck autostart      # 로그인 시 자동 실행 (macOS LaunchAgent / Windows 시작프로그램 / systemd --user)
agentduck doctor         # orca CLI 경로, Orca 연결, 원격 환경, 포트, 방화벽 점검
```

- 첫 실행에 설정 없이 동작해야 한다. 원격 Orca 는 자동 발견.
- 플러그인은 선택 (없으면 2초 폴링으로 충분). `orca plugin install <폴더> --approve <지문>` 안내.

## 8. 서버·보안

| 경로 | 설명 |
| --- | --- |
| `GET /` | 보드 |
| `GET /api/state`, `GET /api/stream` | 타일 목록 (SSE) |
| `POST /api/ping` | 재폴링, 끝난 뒤 응답 |
| `POST /api/focus` | `{ key }` |
| `POST /api/layout` | 타일 자리 저장 |

- 루프백은 토큰 없이, 그 외는 `?k=` 또는 `x-agentd-key`. 비교는 `timingSafeEqual`.
- POST 는 `content-type: application/json` 만, `Origin` 이 있으면 자기 호스트만 (PC 브라우저발 요청 위조 차단).
- 요청 본문 1 MB 초과 시 413.
- 내용 필드(3절)는 서버 메모리에도 두지 않는다.

## 9. 지우는 것 (현재 코드 대비)

- 목표·체크리스트·진행도 저장 (`sessions.json`, `applyUpdate`, `/api/update`, `/api/resolve`)
- 진행도 보고 CLI (`show/goal/plan/check/uncheck/step/progress/complete/reset`)
- `AGENTS-snippet.md`
- 보드의 목표 편집 다이얼로그
- `terminal reveal` 사용

## 10. 테스트

- `test/fake-orca.cjs`: 1.4.310 형식 (`path`, `displayName`, `comment`, `unread`, `environment list`, `--environment`, `terminal switch`, `worktree activate`, `reveal` 없음). 원격 하나는 응답 지연·실패를 흉내.
- `test/smoke.mjs`: 서버 기동 → 이 PC + 원격 타일 → 상태 매핑 → 원격 끊김 표시 → 포커스(로컬·원격·Chat) → 레이아웃 저장 → 보안(text/plain POST 거부, 다른 Origin 거부, 토큰).
- 내용 필드가 API 응답에 없는지 검사.
- UI: iPad 가로(1194×834)·세로, 앱 모드 창(400×600 정도의 작은 창)에서 타일 5·15·40개.

## 11. 실측이 필요한 것

1. 원격 세션 `terminal switch --environment` 가 어느 화면을 바꾸는지 (5절).
2. Chat 세션에서 `worktree activate` 가 그 세션을 여는지.
3. `interactivePrompt` 가 질문·승인 대기 때 `worktree ps` 에 나오는지 (현재 출력엔 없음). 없으면 `waiting`/`blocked` 만으로 판단.
4. Windows 에서 전환 시 Orca 창이 앞으로 오는지.
5. iPad Safari 홈 화면 앱에서 소리·화면 꺼짐 방지.

## 12. 나중

- ~~Claude Code 단독(hook)·tmux 세션도 타일로~~ (하지 않음: Orca 전용)
- ~~웹 푸시~~ (0.0.15 에 넣음)
- Tauri 데스크톱 래퍼 (항상 위, 트레이, 단축키)
