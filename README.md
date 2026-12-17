# Agent.D

[![CI](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml)

<img src="public/icon.svg" width="96" align="right" alt="Agent.D 아이콘: 선글라스를 쓴 비밀요원 오리">

**장비 없이 쓰는 Orca 용 스트림덱.**
휴대폰·태블릿(또는 PC 의 작은 창)에 [Orca](https://github.com/stablyai/orca) 의 모든 에이전트 세션을 타일로 띄우고,
입력을 기다리는 세션은 색과 소리로 알리고, 타일을 누르면 PC 의 Orca 가 그 세션으로 넘어갑니다.

- Stream Deck 장비·Elgato 앱 필요 없음, 무료, 타일 개수 제한 없음
- 이 PC + SSH 원격 + 짝 맺은 다른 Orca(예: Mac mini) 세션을 **설정 없이** 한 화면에
- 의존성 없음 (Node.js 20+ 만 있으면 됨)

![Agent.D 보드: 입력 대기·작업 중·완료·오류 세션 타일](docs/board.png)

```
모바일 / PC 앱 창 ──> agentduck (Orca 가 도는 PC 한 대)
                        └─ orca CLI ─┬─ 이 PC 의 세션
                                     ├─ SSH 원격 세션
                                     └─ 짝 맺은 다른 Orca 의 세션
```

## 준비물

- Orca 1.4.248 이상, Settings → Experimental → CLI 에서 `orca` 명령 등록
- Node.js 20 이상 (macOS / Windows / Linux)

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
모바일:  http://192.168.0.10:7878/?k=<토큰>
```

서버는 터미널을 닫으면 꺼집니다. 로그인할 때 자동으로 켜지게 하려면 `agentduck autostart`.

### 2. 브라우저로 열기

| 어디서 | 주소 | 토큰 |
|---|---|---|
| 이 PC 의 브라우저 | `http://127.0.0.1:7878/` | 필요 없음 |
| 모바일·다른 PC | 터미널의 `모바일:` 주소 (`http://<PC 주소>:7878/?k=<토큰>`) | 처음 한 번 주소에 붙여서 (이후 기억됨) |

- 모바일에서 열려면 그 기기가 PC 에 닿을 수 있어야 합니다. 집·사무실에서는 PC 와 같은 공유기(Wi-Fi)에 연결하면 되고,
  밖에서 쓰려면 [Tailscale](https://tailscale.com) 같은 VPN 으로 PC 와 연결하세요.
- 모바일 브라우저의 **홈 화면에 추가** 를 쓰면 전체 화면 앱처럼 쓸 수 있습니다.
- Windows 에서 방화벽 창이 뜨면 **개인 네트워크** 를 허용하세요.
- 모바일 주소를 다시 보려면 `agentduck url`. 포트를 바꾸려면 환경변수 `AGENTDUCK_PORT` (기본 7878).

### 3. 명령 모음

설치(`npm i -g`)한 뒤 쓸 수 있습니다. `agentd` 로 짧게 쳐도 됩니다.

| 명령 | 하는 일 |
|---|---|
| `agentduck` | 보드 서버 실행 + 이 PC 에 앱 창 열기 |
| `agentduck serve` | 보드 서버만 실행 (창 없음) |
| `agentduck open` | 앱 창만 열기 (서버가 꺼져 있으면 백그라운드로 켬) |
| `agentduck url` | 모바일·다른 기기 접속 주소 출력 |
| `agentduck autostart` | 로그인 시 서버 자동 실행 등록 (macOS LaunchAgent / Windows 시작프로그램 / systemd --user) |
| `agentduck doctor` | orca CLI, Orca 연결, 원격 Orca, 포트 점검 |

## 보드 사용법

에이전트 하나당 타일 하나입니다. 한 세션(worktree)에 에이전트가 둘이면 타일도 둘 (`claude 1/2`, `claude 2/2`).

### 타일 보는 법

| 모양 | 뜻 |
|---|---|
| 주황 테두리, 배경이 깜빡임 | **입력 대기**: 사람이 답해야 함 |
| 파란 테두리에 빛이 흐름 | 작업 중 |
| 초록 테두리가 깜빡임 + 보라색 `!` | 완료, 아직 확인 안 함 |
| 초록 테두리 | 완료 |
| 빨간 테두리 | 오류 |
| 회색 | 유휴 (설정에서 숨길 수 있음) |
| 굵은 흰 테두리 + "보는 중" | 지금 PC 의 Orca 창에 떠 있는 세션 |

기기의 "동작 줄이기" 설정을 켜면 깜빡임·흐르는 빛은 꺼집니다.

### 조작

| 동작 | 하는 일 |
|---|---|
| 타일 누르기 | PC 의 Orca 가 그 세션(에이전트 터미널)으로 전환 |
| 연필 버튼 (타일 오른쪽 위) | 세션 메모·작업 상태 보기와 고치기 (아래 참고) |
| 꾹 누르기 | 타일이 흔들리고 끌어서 옮길 수 있음. 빈칸에 놓으면 그 칸으로, 다른 타일에 놓으면 자리 바꾸기. `완료` 를 누르면 끝 |
| 흔들기 중 다른 타일 위에 잠깐 대고 놓기 | 폴더 만들기 (폴더 위면 그 폴더에 넣기). 폴더의 연필 버튼으로 이름 바꾸기·풀기 |
| 좌우로 밀기 · 아래 점 · 방향키 · 휠 | 페이지 넘기기 (다른 페이지에 입력 대기·오류가 있으면 그 점이 주황·빨강) |
| 아래 줄 호스트 버튼 | 그 PC 의 세션 숨기기·보이기 |
| 아래 줄 설정 버튼 | 칸 수(가로×세로), 타일 크기(소·중·대·화면 맞춤), 순서(자리 고정·급한 순), 유휴 숨기기, 알림음 |

- 타일 자리와 폴더는 PC 의 서버에 저장돼 모든 기기가 같이 씁니다. 설정 화면의 값(칸 수, 크기 등)은 기기마다 따로.
- 유휴라서 숨겨진 세션의 칸은 비워 두고, 다시 작업을 시작하면 같은 자리에 나타납니다.

### 메모와 작업 상태 (연필 버튼)

연필 버튼을 누르면 그 세션의 Orca 메모와 작업 상태(할 일 / 진행 중 / 검토 중 / 완료)를 보고 고칠 수 있습니다.
저장하면 Orca 에 바로 반영되고, 메모는 타일 이름 아래 한 줄로 보여서 진행 상황(예: `3/5 · 테스트 작성 중`)을 적어 두기 좋습니다.
같은 세션의 에이전트 타일들은 메모와 작업 상태를 함께 씁니다.

에이전트나 스크립트가 메모를 직접 적게 할 수도 있습니다:

```
orca worktree set --worktree active --comment "3/5 · 테스트 작성 중"
```

## 모바일을 보드로 세워 두기

휴대폰·태블릿을 책상에 세워 두고 쓸 때 화면이 꺼지지 않게 하려면:

- **가장 쉬운 방법**: 기기 설정에서 자동 잠금(화면 꺼짐 시간)을 "안 함" 으로.
- **보드가 직접 막게 하려면**: 브라우저 제한 때문에 `https://` 주소로 열었을 때만 됩니다.
  Tailscale 을 쓰면 PC 에서 `tailscale serve --bg 7878` 로 `https://<PC 이름>.<tailnet>.ts.net` 주소가 생깁니다
  (명령 형식은 `tailscale serve --help` 로 확인). 그 주소에 `?k=<토큰>` 을 붙여 여세요.

## 데이터와 보안

- 설정: `~/.agentduck/config.json` (Windows `%APPDATA%\agentduck\config.json`): 포트, 접속 토큰, 타일 자리·폴더. `AGENTDUCK_HOME` 으로 폴더 변경.
- 에이전트 대화 내용(마지막 메시지, 지시, 도구 입력, 터미널 미리보기)은 **읽어서 버리고 보드로 보내지 않습니다.** 보드가 다른 사람 눈에 띌 수 있기 때문입니다.
- 같은 PC 에서 오는 요청은 토큰 없이 허용, 다른 기기는 토큰 필요. 다른 웹페이지가 보내는 요청은 거부합니다. 프록시(`tailscale serve` 등)를 거친 요청은 같은 PC 에서 와도 토큰을 요구합니다.
- 공용 Wi-Fi 에서는 쓰지 마세요. 토큰을 바꾸려면 config.json 의 token 을 지우고 다시 실행.

## 알아둘 점

- `orca` 를 못 찾으면 환경변수 `ORCA_BIN` 에 경로를 지정하세요.
- Orca "Chat" 모드 세션은 터미널이 없어서 탭까지 못 가고 워크스페이스만 열릴 수 있습니다.
- Windows/Wayland 에서는 전환 시 Orca 창이 앞으로 안 올라올 수 있습니다 (탭 전환은 됨).
- 빠른 갱신·전환과 원격 세션을 이 PC 의 Orca 창에 띄우는 기능은 Orca 앱에 들어 있는 내부 모듈을 씁니다.
  Orca 업데이트로 안 맞게 되면 자동으로 `orca` CLI 로 돌아갑니다(조금 느림). `AGENTDUCK_NO_DESKTOP=1` 이면 처음부터 CLI 만 씁니다.
- 보드는 이 PC 세션을 1초, 원격 세션을 5초마다 갱신합니다.

## 개발

```
npm test                  # 가짜 orca CLI 로 서버·API·포커스·보안 검사
ORCA_BIN=test/fake-orca.cjs AGENTDUCK_HOME=/tmp/agentduck node bin/agentduck.mjs serve
```

- 브랜치: `develop` 에서 개발, `main` 은 릴리즈용. 기여는 `develop` 으로 PR 을 보내 주세요.
- `main` 에 병합되면 CI(Linux·Windows·macOS × Node 20·22)가 돌고, `main` 에 `v<버전>` 태그를 올리면 GitHub Release 가 만들어집니다.
- `orca-plugin/` 은 실험 중인 Orca 플러그인입니다 (상태가 바뀌는 즉시 보드에 알리기). 아직 정식 기능이 아니고 설치 동작도 확인 전입니다.

## 라이선스

[MIT](LICENSE)
