// 보드 테마. 바탕·글자·상태 색은 각 편집기 테마의 원본 색에서 가져왔고, 작은 글자가 안 읽히는 색만 조금 밝거나 어둡게 했다 (대비 4.5 이상).
// 기본 테마(Agent.D) 색은 index.html 의 :root 에 있다. 화면이 그려지기 전에 적용되도록 <head> 에서 읽는다.
(() => {
  // [id, 이름, 밝기, 바탕·키·올림·올림2·선·선2, 글자·흐림·더 흐림·유휴, 대기·오류·작업·완료·안 읽음·작업 중 빛, 그래프(CPU·메모리·디스크)]
  // 그래프 색은 각 테마의 원본 색에서 서로(색각 이상 포함)와 경고색에서 가장 잘 갈리는 셋을 계산해 골랐다
  const ROWS = [
    ['one-dark-pro', 'One Dark Pro', 'dark', '21252b 282c34 32363f 3c4149 3b3f48 4b5058', 'bac0cb a6abb6 9197a1 717680', 'd19a66 e98890 51a9f1 8cc265 c162de 42b3c2', '56b6c2 c162de e5c07b'],
    ['dracula', 'Dracula', 'dark', '21222c 282a36 373843 454750 43454e 5a5b63', 'f8f8f2 a9aaab 949598 909194', 'ffb86c ff7474 8be9fd 50fa7b bd93f9 8be9fd', '8be9fd bd93f9 f1fa8c'],
    ['tokyo-night', 'Tokyo Night', 'dark', '16161e 1a1b26 242632 2e303f 2d2f3d 3c3f50', 'a9b1d6 9299ba 7e84a1 62667e', 'ff9e64 f7768e 7aa2f7 73daca bb9af7 7dcfff', '7dcfff 9d7cd8 1abc9c'],
    ['catppuccin-mocha', 'Catppuccin Mocha', 'dark', '181825 1e1e2e 2a2b3c 37384a 353648 484a5e', 'cdd6f4 999fb9 8489a1 767a91', 'fab387 f38ba8 89b4fa a6e3a1 cba6f7 94e2d5', '89dceb cba6f7 f9e2af'],
    ['nord', 'Nord', 'dark', '242932 2e3440 3a404c 464c58 444a56 575d69', 'd8dee9 afb5c0 9ba1ac 838995', 'ebcb8b d9a0a6 98b2cc a3be8c b48ead 88c0d0', '5e81ac b48ead 8fbcbb'],
    ['gruvbox', 'Gruvbox', 'dark', '1f1f1f 282828 363532 43413b 413f3a 575349', 'ebdbb2 b1a589 999078 8a826d', 'fe8019 fc7161 85a79a b8bb26 d3869b 8ec07c', '83a598 b16286 fabd2f'],
    ['monokai', 'Monokai', 'dark', '1e1f1c 272822 363731 44453f 42433d 595a54', 'f8f8f2 a9a9a3 90908a 90908a', 'fd971f fb6b9f 66d9ef a6e22e ae81ff 56adbc', '66d9ef ae81ff e6db74'],
    ['github-dark', 'GitHub Dark', 'dark', '010409 0d1117 1d2127 2d3137 2b2f35 43484e', 'f0f6fc 91969c 7a7f85 7f848a', 'ffa657 ff7b72 58a6ff 3fb950 be8fff 39c5cf', '4b9bff db61a2 56d4dd'],
    ['github-light', 'GitHub Light', 'light', 'f6f8fa ffffff eff0f0 e0e0e1 dbdcdd bcbdbf', '1f2328 595c60 6b6e71 8f9194', '953800 cb212d 0967d6 116329 8250df 1b7c83', '0969da bf3989 0f766e'],
    ['catppuccin-latte', 'Catppuccin Latte', 'light', 'e6e9ef eff1f5 e3e5eb d7dae1 d4d6de bdbfc9', '474a63 51546c 62657a 9b9eac', 'a84207 bd0e33 1a58d3 2d701e 8839ef 179299', '1e66f5 d0509f 0f8288'],
    ['solarized-light', 'Solarized Light', 'light', 'eee8d5 fdf6e3 f0ead9 e3dfcf dfdccc c5c5b9', '435156 4a585c 5d686a a0a49d', 'af4113 bd2b28 1d6aa0 5d6b00 d33682 2aa198', '2478b4 d33682 957200'],
  ];
  const VARS = [['bg', 'key', 'raised', 'raised2', 'line', 'line2'], ['text', 'dim', 'mute', 'idle'], ['need', 'err', 'work', 'done', 'unread', 'a2'], ['g1', 'g2', 'g3']];
  const LIST = [{ id: 'agentd', name: '', mode: 'dark', c: { bg: '#141415', key: '#19191b', need: '#f0883e', err: '#e5484d', work: '#6b9cf5', done: '#4cc38a', g1: '#4c7dff', g2: '#c08cff', g3: '#2fb8a8' } },
    ...ROWS.map(([id, name, mode, ...g]) => ({ id, name, mode, c: Object.fromEntries(g.flatMap((s, i) => s.split(' ').map((v, j) => [VARS[i][j], '#' + v]))) }))];
  const css = LIST.slice(1).map((t) => `html[data-theme="${t.id}"]{color-scheme:${t.mode};--deep:${t.c.bg};--a1:${t.c.work};--a3:${t.c.unread};${Object.entries(t.c).map(([k, v]) => `--${k}:${v}`).join(';')}}`).join('\n');
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  const root = document.documentElement;
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const api = {
    LIST, id: 'agentd', shapes: false,
    set(id) {
      const t = LIST.find((x) => x.id === id) || LIST[0];
      api.id = t.id; root.dataset.theme = t.id; root.dataset.mode = t.mode;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.c.bg);
    },
    pick(id) { api.set(id); put('theme', api.id); },
    /** 상태를 색뿐 아니라 모양으로도 (색각 이상용 색도 함께) */
    setShapes(on) { api.shapes = !!on; root.classList.toggle('shapes', api.shapes); },
    pickShapes(on) { api.setShapes(on); put('shapes', on ? '1' : '0'); },
  };
  api.set(get('theme')); api.setShapes(get('shapes') === '1');
  window.THEMES = api;
})();
