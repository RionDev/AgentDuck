<div align="center">

<img src="public/icon.svg" width="112" alt="Agent.D 아이콘: 선글라스를 쓴 비밀요원 오리">

# Agent.D

**장비 없이 쓰는 Orca 용 스트림덱**

[Orca](https://github.com/stablyai/orca) 의 에이전트 세션을 휴대폰·태블릿·작은 창에 타일로 띄우고,<br>
누가 나를 기다리는지 한눈에 보고, 누르면 PC 의 Orca 가 그 세션으로 넘어갑니다.

[![CI](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/RionDev/AgentDuck?color=4c8dff)](https://github.com/RionDev/AgentDuck/releases)
![Node](https://img.shields.io/badge/node-%E2%89%A522-3fb950)
[![License](https://img.shields.io/badge/license-MIT-a1a1a6)](LICENSE)

**[라이브 데모 눌러 보기](https://riondev.github.io/AgentDuck/)** · [빠른 시작](#빠른-시작)

[English](README.md) · **한국어**

<img src="docs/images/board.gif" width="860" alt="Agent.D 보드: 입력 대기는 배경이 깜빡이고, 작업 중은 테두리에 빛이 흐르는 타일들">

<br><br>

<img src="docs/images/features-ko.png" width="860" alt="한눈에: 입력을 기다리는 에이전트는 주황색으로 깜빡입니다. 한 번에: 타일을 누르면 PC 의 Orca 가 그 터미널로 넘어갑니다. 어디서나: 이 PC, SSH 원격, 짝 맺은 Orca 를 휴대폰·태블릿 한 화면에.">

</div>

## 빠른 시작

> 준비물: Orca 1.4.248 이상 (Settings → Experimental → CLI 에서 `orca` 명령 등록), Node.js 22 이상

**1. Orca 가 도는 PC 의 터미널에서 실행**

```bash
npx github:RionDev/AgentDuck
```

이 PC 에 주소창 없는 작은 보드 창이 열리고, 터미널에 접속 주소가 나옵니다. 서버는 백그라운드에서 돌아서 터미널을 닫아도 꺼지지 않습니다 (끄기: `agentduck stop`).

```
Agent.D 실행 중 (포트 7878, 백그라운드. 끄기: agentduck stop)
이 PC:   http://127.0.0.1:7878/
모바일:  http://192.168.0.10:7878/?k=<토큰>
```

**2. 원하는 곳에서 열기**

- **이 PC 의 브라우저:** `http://127.0.0.1:7878/`
- **휴대폰·태블릿:** 이 PC 의 보드 하단 바에서 **태블릿·휴대폰 연결** 버튼을 누르고 QR 코드를 찍기
- **다른 PC:** 터미널의 `모바일:` 주소 (토큰 포함, 처음 한 번만)

모바일은 PC 와 같은 공유기(Wi-Fi)에 연결돼 있으면 됩니다. 밖에서 쓰려면 [Tailscale](https://tailscale.com) 같은 VPN 으로 PC 와 이어 주세요.
브라우저의 **홈 화면에 추가** 를 쓰면 앱처럼 전체 화면으로 열립니다.

**3. 계속 쓸 거라면 설치**

```bash
npm i -g github:RionDev/AgentDuck
agentduck autostart      # 로그인할 때 자동으로 켜기
```

## 타일 읽는 법

<img src="docs/images/states.gif" width="100%" alt="상태별 타일: 입력 대기, 작업 중, 완료(안 봄), 완료, 오류, 유휴, 보는 중">

| 모양 | 뜻 |
|---|---|
| 주황 테두리, **배경이 깜빡임** | 입력 대기. 사람이 답해야 합니다 |
| 파란 테두리에 **빛이 흐름** | 작업 중 |
| 초록 테두리가 **깜빡임** + 보라색 `!` | 완료, 아직 확인 안 함 |
| 초록 테두리 | 완료 |
| 빨간 테두리 | 오류 |
| 회색 | 유휴 (설정에서 숨길 수 있음) |
| 굵은 흰 테두리 + "보는 중" | 지금 PC 의 Orca 창에 떠 있는 세션 |

에이전트 하나당 타일 하나입니다. 기본으로 제목은 `세션 이름 · 브랜치`, 그 아래 줄은 Orca 탭에 보이는 에이전트 이름(과 메모)이고, **설정 → 타일** 에서 줄마다 바꿀 수 있습니다.
한 세션에 에이전트가 둘이면 타일도 둘이고 탭 이름으로 구분됩니다. 탭 이름이 없거나 겹치면 `claude 1/2`, `claude 2/2` 가 붙습니다.

## 손에 익히기

### 꾹 눌러 옮기고, 겹쳐서 폴더로

<img src="docs/images/drag.gif" width="100%" alt="타일을 꾹 눌러 흔들기 모드로 들어가 폴더 위로 끌어 넣고, 폴더를 여는 모습">

타일을 꾹 누르면 흔들리면서 끌어 옮길 수 있습니다. 빈칸을 남겨 둬도 되고, 화면 끝에 대면 옆 페이지로 넘어갑니다.
다른 타일 위에 잠깐 대고 놓으면 폴더가 되고, 폴더 타일은 안에서 가장 급한 상태 색을 띱니다.
자리와 폴더는 PC 에 저장돼 모든 기기가 같이 씁니다.

### 메모와 작업 상태, 타일에 보일 내용

<p align="center">
<img src="docs/images/edit.png" height="400" alt="세션 메모와 작업 상태를 고치는 창">
&nbsp;&nbsp;
<img src="docs/images/content.png" height="400" alt="설정의 타일 탭: 미리보기와 줄마다 들어갈 항목">
</p>

- **연필 버튼** 으로 Orca 메모와 작업 상태(할 일·진행 중·검토 중·완료)를 고칩니다. 메모는 타일에 한 줄로 보여서 진행 상황을 적어 두기 좋습니다.
  에이전트에게 직접 적게 할 수도 있습니다: `orca worktree set --worktree active --comment "3/5 · 테스트 작성 중"`
- **설정 → 타일**: 제목 줄·둘째 줄·아래 줄에 세션 이름·브랜치·탭 이름·폴더·저장소·메모·작업 상태·호스트 중 무엇을 넣을지 정합니다. 항목을 눌러 옮기거나 끌어 옮기면 미리보기가 바로 바뀝니다.
- **설정 → 테마**: One Dark Pro, Dracula, Tokyo Night, Catppuccin, Nord, Gruvbox, Monokai, GitHub, Solarized 등 12가지입니다. 색을 구분하기 어렵다면 **상태를 모양으로도 구분** 을 켜서 상태마다 다른 표시를 붙일 수 있습니다.
- **설정 → 하단 바**: 타일 내용처럼 항목을 왼쪽·가운데·오른쪽에 넣거나 뺍니다. 사용량 표시도 여기서 정합니다. Orca에 로그인한 Claude, Codex 등의 사용량 한도를 하단 바에 보여 줍니다. 5h·7d·전부, 원형·막대·숫자, 쓴 만큼·남은 만큼, 초기화까지 남은 시간을 고를 수 있고, 누르면 자세히 나옵니다. 보드에는 퍼센트와 초기화 시각만 보내고 계정 정보는 보내지 않습니다.
- **설정 → 일반 → 보드에서 허용·거부** (기본 꺼짐): Claude나 Codex가 허락을 기다리면 타일에 **요청 확인** 버튼이 나옵니다. 누르면 Orca 화면에 뜬 요청을 그대로 보여 주고 **허용** 과 **거부** 를 고릅니다. 답하기 직전에 화면을 다시 읽어서 요청이 바뀌었으면 보내지 않습니다. 거부하면 그 세션은 하던 일을 멈춥니다. Claude의 명령 실행·파일 만들기와 고치기(경로만 보이고 바뀌는 내용은 안 보임)·웹 페이지 읽기, Codex의 명령 실행에 됩니다. 질문, 계획 승인 등 나머지는 Orca에서 답합니다.
- 화면은 브라우저 언어(한국어·영어)를 따릅니다. **설정 → 일반** 에서 바꿀 수 있습니다.
- **설정 → 보드** 에서 칸 수(4×3, 2×5 …), 타일 크기(소·중·대·화면 맞춤, 화면 맞춤도 비율 유지), 순서(자리 고정·급한 순), 유휴 숨기기를 기기별로 맞춥니다.
- 페이지는 좌우로 밀기, 아래 점, 방향키, 마우스 휠로 넘깁니다. 다른 페이지에 급한 세션이 있으면 그 점이 주황·빨강으로 바뀝니다.
- 원격 PC 세션은 기본 3초마다 갱신합니다. **설정 → 일반** 에서 2·3·5·10초로 바꿀 수 있습니다(짧을수록 Agent.D 를 켠 PC 의 부담이 커짐).
- **설정 → 보드 → PC별 세션 표시** 에서 PC마다 세션을 숨기거나 다시 보입니다. 보드에서 바로 바꾸려면 하단 바에 **PC별 세션 표시** 를 넣습니다.

## 태블릿을 보드로

<p align="center">
<img src="docs/images/tablet.png" width="720" alt="태블릿에 띄운 Agent.D 보드">
</p>

남는 태블릿이나 휴대폰을 책상에 세워 두면 진짜 스트림덱처럼 쓸 수 있습니다.

- 태블릿은 **4×3** 에 **화면 맞춤**, 휴대폰은 **2×5** 처럼 세로로 길게 잡으면 잘 맞습니다.
- 화면이 꺼지지 않게 하려면 기기 설정의 **자동 잠금** 을 "안 함" 으로 두는 게 가장 쉽습니다.
- 보드가 직접 화면 꺼짐을 막게 하려면 `https://` 주소가 필요합니다. Tailscale 을 쓴다면 PC 에서
  **태블릿·휴대폰 연결** 을 열고 거기 나오는 명령을 한 번 실행하세요. 창을 다시 열면 QR 코드가 `https://` 주소로 바뀝니다.
  Tailscale 의 https 포트를 이미 다른 프로그램이 쓰고 있으면, 덮어쓰지 않도록 다른 포트를 쓰는 명령이 나옵니다.
- 새 입력 대기·오류 알림음은 **설정 → 일반** 에서 켭니다.

### Orca PC 가 여럿일 때 (아이콘 하나로)

타일을 누르면 **Agent.D 가 도는 PC 의 Orca** 화면이 바뀝니다. 윈도우와 맥북처럼 앉는 자리가 여럿이면 PC 마다 Agent.D 를 켜고, 태블릿에서 열 PC 를 고릅니다.

1. 각 PC 에서 `agentduck` 실행 (https 로 쓰려면 각 PC 의 **태블릿·휴대폰 연결** 에 나오는 명령도 실행)
2. 태블릿으로 한 PC 의 주소(`?k=<토큰>` 포함)를 열고 홈 화면에 추가
3. 다른 PC 에서 **태블릿·휴대폰 연결** 을 열고 주소 복사
4. 태블릿 하단 바의 **PC 버튼**(오리와 PC 이름) → **PC 추가** → 주소 붙여넣기 → 추가된 PC 를 눌러서 전환

목록과 마지막에 고른 PC 는 그 기기에 저장되어, 다음에는 고른 PC 가 바로 열립니다. 배치(자리·폴더)는 PC 마다 따로입니다.
아이콘을 만든 PC 가 꺼져 있으면 페이지를 받을 수 없으니, 가장 오래 켜 두는 PC 주소로 아이콘을 만드세요.
아직 연결하지 않은 기기로 열면 QR 코드를 찍거나 주소를 붙여넣는 방법이 나옵니다.

## Orca 플러그인 (선택)

Orca 상태 표시줄에 기다리는 세션 수를 보여 주고, 에이전트 상태가 바뀌는 순간 보드를 새로 고칩니다. 없어도 보드는 그대로 동작합니다.

```bash
orca plugin install riondev.agentduck
```

Orca 가 플러그인이 하는 일을 보여 주고, 승인하는 명령을 알려 줍니다.

## 명령

설치(`npm i -g`)하면 `agentduck` (짧게 `agentd`) 명령을 쓸 수 있습니다.

| 명령 | 하는 일 |
|---|---|
| `agentduck` | 보드 서버를 백그라운드로 켜고 이 PC 에 보드 창 열기 |
| `agentduck start` | 보드 서버만 백그라운드로 켜기 (터미널을 닫아도 계속 돎) |
| `agentduck serve` | 보드 서버를 이 터미널에서 실행 (터미널을 닫으면 꺼짐) |
| `agentduck open` | 보드 창만 열기 (서버가 꺼져 있으면 켬) |
| `agentduck stop` | 서버 끄기 |
| `agentduck restart` | 서버 다시 켜기 (업데이트 설치 뒤) |
| `agentduck url` | 다른 기기에서 열 주소 보기 (https, Tailscale, Wi-Fi) |
| `agentduck autostart` | 로그인할 때 자동 실행 (macOS / Windows / Linux) |
| `agentduck doctor` | Orca 연결, 원격 Orca, 포트 점검 |

## 데이터와 보안

- 에이전트 대화 내용(메시지, 지시, 도구 입력, 터미널 미리보기)은 **읽어서 버리고 보드로 보내지 않습니다.** 보드는 다른 사람 눈에 띌 수 있으니까요. 타일에 쓰는 탭 이름(Orca 탭에 보이는 에이전트 이름)만 보냅니다. **보드에서 허용·거부** 를 켜면 허락을 기다리는 명령·파일 경로·주소도 보내며, 보드 주소를 아는 사람은 누구나 답할 수 있습니다.
- 같은 PC 에서는 토큰 없이, 다른 기기는 토큰이 있어야 열립니다. 다른 주소의 웹페이지가 보내는 요청은 같은 PC 에서 와도 토큰이 있어야 합니다(다른 PC 의 보드가 이렇게 붙음). 공용 Wi-Fi 에서는 쓰지 마세요.
- 설정은 `~/.agentduck/config.json` (Windows `%APPDATA%\agentduck\`) 에 있습니다. 토큰을 바꾸려면 token 을 지우고 다시 실행하세요.

<details>
<summary><b>문제가 생기면</b></summary>

<br>

- `orca` 를 못 찾으면 환경변수 `ORCA_BIN` 에 경로를 지정하세요. 포트는 `AGENTDUCK_PORT` (기본 7878).
- `agentduck doctor` 로 Orca 연결과 원격 Orca 상태를 확인할 수 있습니다.
- Orca "Chat" 모드 세션은 터미널이 없어서 탭까지 못 가고 워크스페이스만 열릴 수 있습니다.
- Windows/Wayland 에서는 전환할 때 Orca 창이 앞으로 안 올라올 수 있습니다 (탭은 바뀜).
- 빠른 갱신과 원격 세션 띄우기는 Orca 앱 안의 모듈을 씁니다. Orca 업데이트로 안 맞으면 자동으로 `orca` CLI 로 돌아갑니다(조금 느림).
  `AGENTDUCK_NO_DESKTOP=1` 이면 처음부터 CLI 만 씁니다.

</details>

## 라이선스

[MIT](LICENSE)
