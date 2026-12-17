# Agent.D

[![CI](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml)

<img src="public/icon.svg" width="96" align="right" alt="Agent.D 아이콘: 선글라스를 쓴 비밀요원 오리">

**장비 없이 쓰는 Orca 용 스트림덱.**
iPad(또는 PC 의 작은 창)에 [Orca](https://github.com/stablyai/orca) 의 모든 에이전트 세션을 타일로 띄우고,
입력을 기다리는 세션은 색과 소리로 알리고, 타일을 누르면 PC 의 Orca 가 그 세션으로 넘어갑니다.

- Stream Deck 장비·Elgato 앱 필요 없음, 무료, 타일 개수 제한 없음
- 이 PC + SSH 원격 + 짝 맺은 다른 Orca(예: Mac mini) 세션을 **설정 없이** 한 화면에
- 의존성 없음 (Node.js 20+ 만 있으면 됨)

![Agent.D 보드: 입력 대기·작업 중·완료·오류 세션 타일](docs/board.png)

```
iPad / PC 앱 창 ──> agentduck (Orca 가 도는 PC 한 대)
                      └─ orca CLI ─┬─ 이 PC 의 세션
                                   ├─ SSH 원격 세션
                                   └─ 짝 맺은 다른 Orca 의 세션
```

## 준비물

- Orca 1.4.248 이상, Settings → Experimental → CLI 에서 `orca` 명령 등록
- Node.js 20 이상 (macOS / Windows / Linux)
- iPad 로 볼 때: iPad 와 PC 가 같은 네트워크 (같은 Wi-Fi 또는 Tailscale)

## 시작

### 1. 터미널에서 실행 (Orca 가 도는 PC)

한 번 써 보기 (설치 없이):

```
npx github:RionDev/AgentDuck
```

계속 쓸 때는 설치하면 `agentduck` 명령이 생깁니다:

```
npm i -g github:RionDev/AgentDuck     # npm 배포 후에는 npm i -g agentduck
agentduck
```

실행하면 보드 서버가 켜지고 터미널에 접속 주소가 나옵니다. 이 PC 에는 주소창 없는 작은 창(Edge·Chrome 앱 모드)이 자동으로 열립니다.

```
Agent.D 실행 중 (포트 7878)
이 PC:   http://127.0.0.1:7878/
iPad:    http://192.168.0.10:7878/?k=<토큰>
```

서버는 터미널을 닫으면 꺼집니다. 로그인할 때 자동으로 켜지게 하려면 `agentduck autostart`.

### 2. 브라우저로 열기

| 어디서 | 주소 | 토큰 |
|---|---|---|
| 이 PC 의 브라우저 | `http://127.0.0.1:7878/` | 필요 없음 |
| iPad·다른 PC·휴대폰 | 터미널의 `iPad:` 주소 (`http://<PC 주소>:7878/?k=<토큰>`) | 처음 한 번 주소에 붙여서 (이후 기억됨) |

- iPad 와 PC 가 같은 네트워크(같은 Wi-Fi 또는 Tailscale)에 있어야 합니다.
- iPad Safari 에서 공유 → **홈 화면에 추가** 하면 전체 화면 앱처럼 쓸 수 있습니다.
- Windows 에서 방화벽 창이 뜨면 **개인 네트워크** 를 허용하세요.
- iPad 주소를 다시 보려면 `agentduck url`.
- 포트를 바꾸려면 환경변수 `AGENTDUCK_PORT` (기본 7878).

### 3. 명령 모음

설치(`npm i -g`)한 뒤 쓸 수 있습니다. `agentd` 로 짧게 쳐도 됩니다.

| 명령 | 하는 일 |
|---|---|
| `agentduck` | 보드 서버 실행 + 이 PC 에 앱 창 열기 |
| `agentduck serve` | 보드 서버만 실행 (창 없음) |
| `agentduck open` | 앱 창만 열기 (서버가 꺼져 있으면 백그라운드로 켬) |
| `agentduck url` | iPad·다른 기기 접속 주소 출력 |
| `agentduck autostart` | 로그인 시 서버 자동 실행 등록 (macOS LaunchAgent / Windows 시작프로그램 / systemd --user) |
| `agentduck doctor` | orca CLI, Orca 연결, 원격 Orca, 포트 점검 |

## 보드 사용법

- **누르기**: PC 의 Orca 가 그 세션(에이전트 터미널)으로 전환. 성공하면 테두리가 초록, 실패하면 빨강.
  에이전트 하나당 타일 하나. 지금 Orca 창에 떠 있는 세션은 굵은 흰 테두리와 "보는 중"(눈 아이콘).
  타일은 스트림덱처럼 상태 색 테두리와 옅은 상태 색 배경(유휴는 무채색). 입력 대기는 배경이 깜빡이고, 작업 중은 파란 테두리에 오로라가 흐르며,
  완료됐는데 아직 안 본 세션(보라색 !)은 테두리가 깜빡입니다. 오류는 빨간 테두리(움직임 없음). 기기의 "동작 줄이기" 설정을 켜면 움직임은 꺼집니다.
- **연필 버튼 (타일 오른쪽 위)**: 세션 설정. 에이전트 상태, Orca 메모와 작업 상태(할 일 / 진행 중 / 검토 중 / 완료)를 보고 고칠 수 있습니다. Orca 에 바로 반영됩니다.
- **꾹 누르기**: 아이폰 홈 화면처럼 타일이 흔들리고, 끌어서 옮깁니다. 빈칸에 놓으면 그 칸으로(빈칸을 남겨 둘 수 있음), 다른 타일에 바로 놓으면 자리 맞바꾸기.
  화면 끝에 대고 있으면 옆 페이지로. `완료` 또는 빈 곳을 누르면 끝.
- **폴더**: 흔들기 중에 타일을 다른 타일 위에 잠깐(0.5초) 대고 놓으면 폴더가 됩니다. 폴더 위에 놓으면 그 폴더에 넣기.
  폴더 타일은 안에서 가장 급한 상태 색과 개수를 보여 줍니다. 누르면 열리고, 흔들기 중 위쪽 `뒤로` 줄로 끌어 놓으면 폴더 밖으로. 폴더의 연필 버튼으로 이름 바꾸기·폴더 풀기.
- **자리**: 타일 자리와 폴더는 서버(config.json `board`)에 저장돼 iPad·PC 가 같이 씁니다. 자리는 배열 크기(4×3, 2×4 …)마다 따로 기억.
  유휴라서 숨겨진 세션의 칸은 비워 두고, 다시 작업하면 같은 자리에 나타납니다.
- **페이지**: 고정 칸(예: 4×3)보다 세션이 많으면 다음 페이지로. 좌우로 밀기, 아래 점, 방향키, 마우스 휠로 넘김. 다른 페이지에 입력 대기·오류가 있으면 그 페이지 점이 주황·빨강.
- **아래 줄**: 아이콘(모서리 점 = 보드 서버 연결), 상태별 개수(좁은 창에선 점과 숫자만), 페이지 점, 호스트, 설정 버튼.
- **설정** (기기별 저장): 타일 배열(고정 칸 가로×세로 / 자동 한 화면), 타일 크기(소·중·대는 창 크기와 상관없이 고정, 화면 맞춤), 순서(자리 고정 / 급한 순), 유휴 세션 숨기기(기본 켬), 알림음.
- **호스트**: 원격 Orca 가 있으면 아래 줄에 호스트 버튼이 생깁니다. 눌러서 숨기기/보이기(숨긴 호스트는 점선). 연결이 끊긴 호스트는 빨간 점과 흐린 타일로 표시.
- **보라색 !**: 안 읽음 (Orca 에서 아직 열어보지 않은 새 결과).

### 타일에 진행도 띄우기

Agent.D 는 할 일·진행도를 저장하지 않습니다. 대신 Orca worktree 메모를 타일 한 줄에 보여줍니다.
어떤 도구든(에이전트, 스크립트, 훅) 메모를 적으면 됩니다:

```
orca worktree set --worktree active --comment "3/5 · 테스트 작성 중"
```

## Orca 플러그인 (선택)

상태가 바뀌는 즉시 보드를 갱신하고, Orca 상태 표시줄에 `N 대기` 를 보여줍니다. 없어도 보드는 이 PC 세션 1초, 원격 세션 5초마다 갱신됩니다.

```
orca plugin install <이 패키지 폴더>/orca-plugin
```

Orca 가 지문을 보여주면 `--approve <지문>` 을 붙여 다시 실행합니다.

## iPad 에서 화면 꺼짐 방지

화면 꺼짐 방지(Wake Lock)는 HTTPS 에서만 동작합니다. Tailscale 을 쓰면 PC 에서

```
tailscale serve --bg 7878
```

로 `https://<PC 이름>.<tailnet>.ts.net` 주소가 생깁니다 (명령 형식은 Tailscale 버전에 따라 다를 수 있으니 `tailscale serve --help` 확인).
그 주소에 `?k=<토큰>` 을 붙여 iPad 에서 여세요. 프록시를 거친 요청은 같은 PC 에서 와도 토큰을 요구합니다.

## 데이터와 보안

- 설정: `~/.agentduck/config.json` (Windows `%APPDATA%\agentduck\config.json`): 포트, 접속 토큰, 타일 자리·폴더. `AGENTDUCK_HOME` 으로 폴더 변경.
- 에이전트 대화 내용(마지막 메시지, 지시, 도구 입력, 터미널 미리보기)은 **읽어서 버리고 보드로 보내지 않습니다.** 보드가 다른 사람 눈에 띌 수 있기 때문입니다.
- 같은 PC 에서 오는 요청은 토큰 없이 허용, 다른 기기는 토큰 필요. 다른 웹페이지가 보내는 요청은 거부합니다. 공용 Wi-Fi 에서는 쓰지 마세요.
- 토큰을 바꾸려면 config.json 의 token 을 지우고 다시 실행.

## 알아둘 점

- `orca` 를 못 찾으면 환경변수 `ORCA_BIN` 에 경로를 지정하세요.
- Orca "Chat" 모드 세션은 터미널이 없어서 탭까지 못 가고 워크스페이스만 열릴 수 있습니다.
- Windows/Wayland 에서는 전환 시 Orca 창이 앞으로 안 올라올 수 있습니다 (탭 전환은 됨).
- 빠른 갱신·전환과 원격 세션을 이 PC 의 Orca 창에 띄우는 기능은 Orca 앱에 들어 있는 내부 모듈을 씁니다.
  Orca 업데이트로 안 맞게 되면 자동으로 `orca` CLI 로 돌아갑니다(조금 느림). `AGENTDUCK_NO_DESKTOP=1` 이면 처음부터 CLI 만 씁니다.

## 개발

```
npm test                  # 가짜 orca CLI 로 서버·API·포커스·보안 검사
ORCA_BIN=test/fake-orca.cjs AGENTDUCK_HOME=/tmp/agentduck node bin/agentduck.mjs serve
```

- 브랜치: `develop` 에서 개발, `main` 은 릴리즈용. 기여는 `develop` 으로 PR 을 보내 주세요.
- `main` 에 병합되면 CI(Linux·Windows·macOS × Node 20·22)가 돌고, `main` 에 `v<버전>` 태그를 올리면 GitHub Release 가 만들어집니다.

## 라이선스

[MIT](LICENSE)
