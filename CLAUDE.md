# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a personal portfolio website hosted on GitHub Pages (joshua.kim.github.io). It's a single-page application built with vanilla HTML, CSS, and minimal JavaScript, showcasing professional experience in full-stack development.

## Repository Structure

```
joshua.kim.github.io/
├── index.html                    # Main portfolio page (single HTML file with embedded CSS)
├── KakaoTalk_Photo_2025-07-23-15-39-48.png  # Profile image asset
└── CLAUDE.md                      # This file
```

## Common Development Tasks

### Deployment
The site automatically deploys to GitHub Pages when changes are pushed to the main branch:
```bash
git add .
git commit -m "Your commit message"
git push origin main
```

### Local Development
Since this is a static HTML site, you can open it directly in a browser:
```bash
open index.html  # macOS
```

Or use a simple HTTP server for local development:
```bash
python3 -m http.server 8000
# Then visit http://localhost:8000
```

## Architecture & Design Patterns

### CSS Architecture
- **CSS Variables**: Custom properties defined in `:root` for consistent theming (colors, spacing)
- **Mobile-First Responsive Design**: Media queries at 768px breakpoint
- **BEM-like Naming**: Component-based class naming (e.g., `.hero-title`, `.project-card`)
- **Dark Theme**: Primary dark color scheme with gold and teal accents

### Key Components
1. **Navigation**: Fixed header with smooth scroll links
2. **Hero Section**: Landing area with stats and animations
3. **Project Cards**: Grid layout showcasing portfolio items
4. **Skills Grid**: Categorized technical expertise
5. **Contact Section**: Links to external profiles

### Animation System
- CSS keyframe animations (`fadeInUp`)
- Hover effects with transitions
- Backdrop filters for glassmorphism effects

## Important Notes

- **GitHub Pages**: The repository name must match `[username].github.io` format for user site hosting
- **Assets**: Images should be optimized for web performance
- **Single File**: All styles are embedded in index.html for simplicity and faster loading
- **No Build Process**: Pure HTML/CSS, no bundlers or preprocessors needed
## 게임: `david/`
〈목자, 다윗〉은 `david/index.html`에서 실행되는 독립된 3D 게임입니다(배포 주소는 사이트의 `/david/`). 빌드 과정 없이 ES 모듈로 동작하며, 로컬에서는 반드시 HTTP 서버로 열어야 합니다.
- `js/pasture.js` 1장 진행(물매 연습, 양 여섯 마리, 수금, 밤 파수. 단계는 `G.save.stage`), `js/harp.js` 수금 연주, `js/lore.js` 은사와 시편 23편, `js/paint.js` 유화 후처리
- `js/story.js` 장 시작과 2·3장 진행, `js/actors.js` 전투와 AI, `js/world.js` 지형과 소품, `js/models.js` 캐릭터 조립과 재질, `js/motion.js` 움직임(사람은 모션캡처 클립 혼합과 발 IK, 짐승은 보행 IK), `js/assets.js` 파일 로딩(장별 목록은 `SETS`), `js/engine.js` 렌더링, `js/audio.js` 음악과 효과음
- `assets/mdl` 모델은 meshopt로 압축한 glTF JSON과 webp 텍스처입니다. `.glb`는 아티팩트에서 막히므로 쓰지 마세요. 군중 병사(`c_*`) 노멀맵의 파란 채널은 금속도입니다
- 다윗(`david.json`) 망토 자락의 단은 `capeTrim` 머티리얼이고 `cape`와 같은 바람 셰이더를 받습니다. 둘 중 하나만 고치면 단이 망토에서 떨어집니다
- 골리앗(`goliath.json`)의 `hairTop` 메시는 투구에 가려지는 머리카락입니다. 투구가 벗겨질 때만 보입니다. 투구 크기는 이 머리에 맞춰져 있으니 `gear.json`과 함께 바꾸세요
- 화면 UI는 Subframe 프로젝트(https://app.subframe.com/32c7b89f0eab)의 시안을 `index.html`과 `style.css`로 옮긴 것입니다. 아이콘은 `index.html`의 `#i-*` 심볼을 함께 쓰고, 골리앗의 방패·창·투구 표시(`#gear`)는 `phase`를 따릅니다. 터치 화면의 행동 단추는 `G.prompt`가 있을 때만 나타납니다
- 줌은 `js/input.js`가 휠, `+`/`-`, 두 손가락, 십자키 입력을 `I.zoom`에 모으고 `js/camera.js`가 배율(.42~2.2)로 바꿔 `G.save.zoom`에 저장합니다
- 조작: 이동은 방향키와 WASD, 점프는 `Space`, 구르기는 `Q`입니다. 방향키는 `K`로 조준하는 동안에만 겨냥에 쓰입니다(`js/input.js`). 점프는 `Player.jump`/`fly`가 처리하고, 땅에서 뜬 높이 `lift`가 .25를 넘으면 충격파(`wave`)를 피합니다. 조작을 바꾸면 조작법 화면과 게임 안 안내도 함께 고치세요
- 방문 통계는 두 `index.html`의 Google 태그 관리자(`GTM-M22JRPRB`, 안에 GA4 ID가 들어 있음)로 모으며 실제 사이트 주소에서만 켜집니다. GA4 태그를 따로 더 붙이면 두 번 집계됩니다. 게임 진행은 `state.js`의 `track()`으로 남깁니다
- 계정은 `js/account.js`(Supabase 프로젝트 `david-game`, 서울)가 맡습니다. 로그인은 선택이고 카카오·구글 단추는 Supabase에서 켠 것만 나타납니다. 저장하는 항목은 `KEYS`, 테이블은 `public.saves`(본인만 접근하는 RLS)이고 계정 삭제는 `delete_account()` 함수입니다. 코드에 든 키는 공개용입니다. 비밀 키는 저장소에 넣지 마세요
- 수집하는 정보를 바꾸면 `privacy.html`도 함께 고치세요. `vendor/auth.min.js`는 `@supabase/auth-js` 2.121.0의 `AuthClient`를 묶은 파일입니다
- 효과음은 `assets/snd`의 파일(CC0 녹음과 ElevenLabs로 만든 소리, 구분은 `CREDITS.md`)을 `js/audio.js`의 `REC` 표에 연결해 씁니다. 파일을 못 불러오면 코드로 만든 소리(`S`)가 대신 나고, 안내음(은사, 정확한 던지기, 공격 예고 등)은 원래 코드로 만듭니다. 짐승 울음은 `cry(무엇, 짐승)`으로 내며 종류별 소리는 `CRY` 표에 있습니다. 한 마리가 새로 울면 먼저 내던 울음은 끊깁니다. 새소리, 풀벌레, 바람, 물, 불, 군중 소리는 `ambience()`가 장과 시간, 거리에 맞춰 크기를 바꿉니다
- 음악은 `assets/mus`의 곡을 `audio.js`의 `cue()`가 재생기 두 개로 번갈아 틀어 겹쳐 잇습니다. 파일을 못 불러오면 `MOODS`의 코드 음악이 대신 납니다
- 대사 목소리는 `assets/snd/voice`에 있고 `audio.js`의 `VOICE` 표가 자막 글을 그대로 열쇠로 씁니다. 대사를 고치거나 더하면 목소리도 다시 만들고 표를 맞추세요(안 맞으면 자막만 나옵니다). 컷과 자막은 말이 끝날 때까지 늘어나고, 말하는 동안 음악은 작아집니다
- 싸우는 중에 자막 없이 내는 외침은 `audio.js`의 `BARK` 표와 `bark(종류, 위치, 확률)`이 맡습니다. 자막 대사가 나오는 동안에는 쉬고, `gap`초 안에는 같은 종류를 되풀이하지 않습니다. 골리앗 소리(`goliath`, `g_*`, `shout`, `grunt`, `gfall`)는 음높이와 공명을 낮추고 거칠게 가공한 파일이니 새로 만들 때도 같은 처리를 하세요. 승리의 함성은 `victory`이고 다윗이 말하는 동안 작아집니다
- `js/sling.js`는 물매(줄, 가죽 주머니, 잔상, 놓을 때 풀리는 줄)와 날아가는 돌입니다. 모양은 코드로 만들고 `gear.json`의 `sling`에서는 가죽 재질만 가져옵니다
- 다윗의 지팡이 방향이나 왼팔 자세(`Player.animate`)를 바꾸면 달리기, 방향 전환, 조준에서 지팡이가 옷과 망토를 뚫지 않는지 확인하세요
- `assets/anim/human.json`은 뼈 15개의 회전(int16 쿼터니언, base64)과 골반 위치를 담은 클립 모음입니다. 걷기 계열은 왼발이 가장 앞에 있을 때 시작하므로 서로 위상을 맞춰 섞을 수 있습니다
- 동물 모델은 CC BY 4.0이라 출처 표기가 필요합니다. 에셋을 바꾸면 `CREDITS.md`와 게임의 출처 화면을 함께 고치세요
- `vendor/three.min.js`는 three.js 0.187.0과 후처리 패스를 묶은 파일입니다
- 성경 본문은 개역한글(1961)을 사용합니다. 본문을 추가할 때는 원문과 대조하세요

## 경력 여정: `journey/`
이력서를 3D 길로 만든 독립된 페이지입니다(배포 주소는 사이트의 `/journey/`). `david/`의 three.js(`vendor/three.min.js`), 땅과 풀 텍스처, 나무·바위 모델, 걷는 동작(`assets/anim/human.json`)을 함께 쓰므로 그 파일을 옮기거나 지우면 여기도 깨집니다. 로컬에서는 HTTP 서버로 여세요.
- 글은 모두 `js/data.js`의 `STOPS`에 있습니다. 카드, 표지판, 지도, ‘글로 읽기’가 이 표를 함께 씁니다. 이력서에 적힌 사실만 쓰고 연봉, 연락처, 비공개 고객사 이름은 넣지 마세요. 저장소가 공개되어 있습니다. KT 음악 시스템은 특허가 아니라 소프트웨어 저작 등록입니다
- `js/main.js` 진행·카메라·조작·화면, `js/land.js` 지형 높이와 길, `js/world.js` 땅·풀·나무·바다·비, `js/engine.js` 렌더링과 시대별 조명, `js/places.js` 장소 10곳, `js/kit.js` 건물 재질과 조립 도구, `js/rider.js` 주인공 장비와 탈것, `js/rig.js` 사람 움직임, `js/sound.js` 소리, `js/assets.js` 파일 로딩(소품은 `tent`, `mid`, `late` 순서로 나눠 받음)
- `PLACES[id]`는 `nodes`(고칠 지점), `solids`(부딪히는 곳), `lamp`, `update(k, u)`를 돌려줍니다. `nodes` 개수는 `STOPS`의 `fix` 개수와 같아야 합니다
- 주인공(`hero.json`)은 한 모델 안에 장비 조각이 이름별로 들어 있고, `js/data.js`의 `GEAR` 위치를 지날 때마다 `js/rider.js`의 `PIECE` 표에 따라 켜고 끕니다(0 맨손과 천 배낭, 1 장갑·부츠·공구 벨트, 2 조끼·고글, 3 하네스·무릎 보호대·등불, 4 동력 배낭). 장비의 색, 거칠기, 금속, 빛, 결은 텍스처가 아니라 정점 속성(`COLOR_0`, `_MR`)에 있습니다
- 흑백에서 색이 돌아오는 효과는 안개 셰이더에 끼워 넣은 것입니다. 안개를 받는 새 재질은 `mat()`으로 감싸야 합니다. `transmission`을 쓰면 장면을 한 번 더 그리므로 유리는 투명도로만 표현하세요
- 한국어와 영어를 함께 씁니다(`js/lang.js`, 주소에 `?lang=en`을 붙이면 영어로 열림). 코드 안의 글은 `tr('한국어', 'English')`, HTML은 `data-en`, 장소 글은 `STOPS`의 `en`에 있습니다. 글을 고치면 두 언어를 같이 고치세요. 3D 간판은 `panel()`이 언어가 바뀔 때 다시 그립니다. 영어 회사 이름과 직함은 영문 이력서를 따릅니다
- 내레이션은 `js/sound.js`의 `SAY`·`SAY_EN`(자막과 길이)과 `assets/voice`·`assets/voice/en`이 짝입니다. 문장을 고치면 목소리도 다시 만들고 길이를 맞추세요
- 에셋을 바꾸면 `journey/CREDITS.md`와 ‘글로 읽기’ 아래의 출처를 함께 고치세요. 전기차 모델은 CC BY 4.0입니다. `.glb`는 아티팩트에서 막히므로 glTF JSON으로 넣습니다
- `?test`를 붙이면 화면이 저절로 돌지 않고 `window.J.step(초)`와 `J.snap()`으로 한 프레임씩 확인할 수 있습니다
- 글꼴은 KS X 1001 한글만 남긴 도현체와 Pretendard(둘 다 OFL)입니다. 라이선스는 `fonts/LICENSE.txt`에 있습니다
- 화면 UI 시안은 Subframe 프로젝트(https://app.subframe.com/32c7b89f0eab)의 "여정 화면" 캔버스에 있습니다

## 솔로몬 메이커: `solomon/`
솔로몬을 지혜의 왕으로 키우는 육성 이야기 게임입니다(배포 주소는 사이트의 `/solomon/`). 빌드 과정과 라이브러리가 없고, `ui.js`, `story.js`, `life.js`, `theater.js`, `minigames.js`, `raise.js`, `game.js`를 일반 스크립트로 순서대로 불러옵니다.
- 이야기, 점수, 엔딩, 장면극 대본은 모두 `story.js`에 있습니다. `STORY`의 `choices`는 첫 번째가 가장 좋은 답이고 화면에서는 섞여 나옵니다. 항목은 `[글, 지혜 점수, {j 공의, m 사랑, r 경외}, 결과, "vain"]`입니다
- 일곱 날의 순서는 `CHAPTERS`의 `steps`입니다. 글자는 `STORY`의 `id`, 배열은 `[미니게임, 난이도 1~3]`입니다. 이야기를 더하거나 빼면 게이지 기준(`MAXW`)은 저절로 맞춰집니다
- 저장은 `localStorage`의 `solomon-maker-v2`이고 진행 위치를 번호가 아니라 이름(`at`)으로 남깁니다. `id`를 바꾸면 이어서 하던 사람의 진행이 사라집니다. `V1_ORDER`는 첫 버전의 저장을 옮기는 데 쓰니 지우지 마세요
- 장면극(`theater.js`)은 그림 `img/b*.jpg` 위에 인형 `img/p-*.webp`를 움직입니다. `x`는 화면 너비, `h`는 화면 높이의 퍼센트입니다. 인형이 그림 속 인물을 가리지 않는지 확인하세요. 움직임 줄이기 설정에서는 저절로 넘어가지 않습니다
- 미니게임(`minigames.js`)은 `start(box, lv, finish)` 하나로 움직이고 `finish(별 0~3, 한마디)`로 끝냅니다. 백향목의 첫 숫자는 계산해 둔 최소 횟수라 판을 바꾸면 다시 계산하세요
- 성경 본문은 개역한글(1961)을 원문과 대조해 쓰고, 민담과 창작은 `kind`에 밝힙니다. 에셋을 바꾸면 `solomon/CREDITS.md`도 고치세요
- 육성: 이야기와 미니게임 앞마다 한 철 일정(`p:`)이 하나씩 들어가고, 장은 초막절 겨루기(`z`)로 끝납니다. 글과 수치(능력치 8개, 활동, 사람, 시장, 기술, 길 떠나기, 잔치, 늘어난 엔딩)는 `life.js`, 화면과 규칙은 `raise.js`에 있습니다
- 능력치는 반드시 `gain()`으로 올리세요. 높을수록 천천히 오르게 하는 계산이 그 안에 있습니다. 지혜는 고른 답의 점수(`S.W`)와 능력치 합의 4분의 1을 더한 값(`wisdom()`)입니다. 수치를 바꾸면 처음부터 엔딩까지 자동으로 돌려 점수가 너무 쉽게 차지 않는지 확인하세요
- 일정 결과는 계산을 마치고 저장한 뒤에 보여 줍니다(`phase:"ran"`). 새로고침으로 결과를 다시 뽑을 수 없게 하려는 것입니다
- 그림 이름: `r0~r3` 나이별 방, `a-*` 활동 장면, `f-*` 인물, `p-나이+번호` 옷 입은 솔로몬(1 목자, 2 학자, 3 예복), `items.webp` 물건 28개를 모은 한 장(순서는 `raise.js`의 `ICON`)
- 계정·클라우드 저장은 `solomon/account.js`(ES 모듈, `shared/auth.js` 사용)가 맡습니다. `game.js`의 `window.SolomonAccount` 브리지로 진행(`solomon-maker-v2`), 엔딩(`solomon-maker-endings`), 놀이마당(`solomon-maker-mini`)을 Firestore `game_saves/{uid}_solomon` 문서에 동기화합니다

## 노아의 방주: `noah/`
설계도에 나무를 맞춰 쌓아 방주를 짓는 게임입니다(배포 주소는 사이트의 `/noah/`). 지금은 2장(1~20년 바닥, 21~40년 1층)까지 있고 전체 설계는 `docs/superpowers/specs/2027-01-01-noah-ark-design.md`에 있습니다. 빌드 과정 없이 ES 모듈로 동작하며 `david/vendor/three.min.js`를 함께 씁니다. 로컬에서는 HTTP 서버로 여세요.
- `js/core.js` 쌓기 규칙과 저장(화면과 무관), `js/ch1.js`·`js/ch2.js` 장마다 판 20개, `js/story1.js`·`js/story2.js` 이야기 25편·28편, `js/view.js` 3D 화면, `js/folk.js` 3D 인물, `js/ink.js` 함께 쓰는 셰이더, `js/main.js` 진행·입력·화면, `js/sound.js` 소리, `js/account.js` 계정·클라우드 저장
- `js/ch1.js`와 `js/ch2.js`는 `node noah/tools/gen.mjs`가 만듭니다(뒤에 `1`이나 `2`를 붙이면 그 장만). 직접 고치지 말고 생성기의 `Y`, `Y2` 표를 고쳐 다시 만드세요. 1장에서 바닥 위로 올린 나무에 2장의 판이 맞물리므로 1장을 바꾸면 2장도 다시 만듭니다. 판을 바꾸면 쌓던 사람의 저장과 어긋날 수 있습니다
- 규칙, 판, 이야기를 고치면 `node noah/tools/test.mjs`를 돌리세요. 모든 판에 답이 있는지, 톱질이나 잘못 놓은 뒤에도 끝낼 수 있는지 확인합니다
- 한 해는 6×20칸 구간이고 `bays`의 칸으로 나뉩니다. `need`는 0 빈 곳, 1 잣나무, 2 단단한 나무, 3·4 이미 놓인 나무, 5 들보, 6 이미 놓인 들보이고, `near`/`far`는 가까운 숲/먼 숲 조각, `nearX`/`farX`는 섞인 나무입니다
- 들보(5)는 맨 위층 붉은 자리에만 놓습니다. 그 아래 빈자리가 다 차 있고, 서로 떨어진 받침 두 곳 이상에 걸쳐야 하며, 자를 수 없습니다(`Bay.beam`, `held`)
- 공사장의 사람은 `mdl/이름.json`(뼈 15개와 비중, 모양)과 `mdl/move.json`(모션캡처)을 `js/folk.js`가 움직입니다. 노아는 목판화 그림을 TRELLIS.2로 입체로 만든 모델(`noah.webp` 텍스처)이고 나머지 여덟 명은 같은 방식으로 바꾸는 중입니다. 만드는 법과 원본 그림은 `noah/tools/folk/`에 있습니다. 손에 드는 연장은 `LOOK` 표로 정합니다. 생김새를 바꾸면 `img/face-*.webp`와 맞추세요. 나할과 함은 `main.js`의 `JOIN`에 적힌 이야기를 본 뒤에 합류하고, 아이들의 키는 `BORN`(태어난 해)으로 정합니다. 사람이 서는 자리는 `clear()`로 기둥 밑동을 피합니다
- 이야기의 `{ on: 고른 것, l: [...] }`은 앞에서 그것을 고른 사람에게만 나오고, 사람 이야기의 `from`은 그해부터 열린다는 뜻입니다
- 저장은 `localStorage`의 `noah.v1`입니다. 진행은 해(`year`)와 단계(`phase`), 본 이야기는 `id`로 남기므로 이야기 `id`를 바꾸지 마세요. 로그인 시 Firestore `game_saves/{uid}_noah` 문서에 자동 동기화됩니다
- 성경 본문은 `{ v, t }`로만 적고 개역한글(1961)과 대조하세요. 하나님의 말씀은 본문에 있는 것만 씁니다
- 나무의 먹선, 나뭇결, 톤은 텍스처가 아니라 `view.js`의 셰이더가 그립니다. `?test`를 붙이면 `window.N.auto()`로 조각을 하나씩 자동으로 놓을 수 있습니다
- 에셋을 바꾸면 `noah/CREDITS.md`와 메뉴의 출처를 함께 고치세요

## 아브라함: `abraham/`
2025 중등부 수련회 사이트에 있던 달리기 게임 〈약속의 땅을 향한 여정〉만 떼어 낸 독립된 게임입니다(배포 주소는 사이트의 `/abraham/`). 빌드 과정과 라이브러리가 없고 ES 모듈로 동작하므로 로컬에서는 HTTP 서버로 여세요.
- `core.js`는 규칙과 이야기(`STORIES`)이고 화면을 모릅니다. `step()`은 1/60초에 한 번 부릅니다. 속도, 점프, 장애물 간격과 크기는 원래 게임의 값을 그대로 옮긴 것입니다
- `game.js`는 그림, 소리, 입력, 화면 전환입니다. 세계 좌표는 땅이 `y=240`이고, 창 크기에 따라 보이는 너비(가로 800 이상, 세로 560)와 하늘 높이만 달라집니다
- 까마귀는 점프로 못 피하고 슬라이드(`↓` 키, SLIDE 단추)로만 피합니다. 원래 게임의 규칙입니다
- 저장은 `localStorage`의 `abraham.v1`(기록 10개, 소리 설정)입니다. 수련회 사이트의 순위 API는 쓰지 않습니다. 참가자 이름이 들어 있으니 연결하지 마세요
- `?test`를 붙이면 저절로 돌지 않고 `window.A.step(프레임 수)`로 진행합니다
- 에셋을 바꾸면 `abraham/CREDITS.md`도 고치세요

## 공통 계정: `shared/`
- `shared/auth.js`: Firebase Auth(Google 로그인 팝업)와 Cloud Firestore(`bible-games-db`, `asia-southeast1`) 기반 공통 SSO·클라우드 저장 모듈. `firebase-applet-config.json`을 불러 `solomon/`과 `noah/`가 Google 로그인 세션을 공유하고 `/game_saves/{uid}_{gameId}`에 진행을 동기화합니다
- `firebase-blueprint.json`·`firestore.rules`: `/game_saves/{saveId}` 데이터 모델 및 본인 전용 보안 규칙
- `shared/privacy.html`: 솔로몬·노아 공통 게임 계정 개인정보 처리방침

