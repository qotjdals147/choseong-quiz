# 무한 콤보 초성 퀴즈 (choseong-quiz)

앱팩(AppPack) 스낵 시리즈 — 초성만 보고 정답을 맞히는 퀴즈 웹앱입니다.
음식·브랜드·속담·영화·드라마·직장용어·일상 상식 여섯 주제에 문제 216개.

- 배포: https://snack-choseong-quiz.pages.dev (Cloudflare Pages, 앱팩 공용 계정)
- 저장소: `qotjdals147/choseong-quiz` (public)
- 포탈: https://apppack.pages.dev
- 비고: `choseong-quiz.pages.dev`는 다른 사람의 사이트가 이미 쓰고 있어 배포 프로젝트 이름을
  `snack-choseong-quiz`로 정했습니다(저장소는 `choseong-quiz`).

## 기능
- 주제 6종 × 36문제 = 216문제, 초성·글자수 자동 생성
- 한 라운드 10문제, 문제당 15·20·30초 제한 시간
- 혼자 모드(정답 입력) / 모임 모드(정답·패스 버튼) 모두 지원
- 연속 콤보 보너스(문제당 100~200점), 최고 점수·최고 콤보 기록
- 힌트: 뜻 보기, 첫 글자 보기
- 결과 PNG 카드 + Web Share API(모바일 공유 시트), PC는 다운로드 + 결과 문구 복사
- Fisher-Yates 셔플 큐, 한 바퀴 전 중복 없음, 저장 키 `ap_choseong_quiz_v1`

## 구조
```
index.html          화면 + SEO 메타 + JSON-LD + 애드센스 슬롯
styles.css          스타일(주제 색상 변수, 라이트/다크 자동)
app.js              게임 엔진(타이머·채점·콤보·기록·결과 카드)
data.js             생성 파일 — tools/content.py 원본에서 build.py가 생성
privacy/ terms/     개인정보처리방침 / 이용약관
tools/content.py    문제 원본(주제별 36문제)
tools/build.py      초성·글자수 생성, data.js와 index.html 문제 목록 갱신
robots.txt sitemap.xml ads.txt
```

## 문제 추가·수정
`tools/content.py`의 THEMES에서 해당 주제 `questions`에 `{"a": 정답, "h": 힌트}`를 넣고
```bash
python3 tools/build.py
```
정답은 띄어쓰기 없이 2~26자로 씁니다. 초성과 글자수는 자동으로 만들어집니다.

## 수익화·검색
- Google AdSense 게시자 ID `ca-pub-1889583966867923` (배성민 님 본인 계정, 2026-12-10부터 적용)
- `ads.txt`, `robots.txt`, `sitemap.xml`, Open Graph, canonical, JSON-LD(WebApplication·BreadcrumbList·FAQPage)

## 채점 규칙
정답 비교는 띄어쓰기와 일부 문장부호를 무시합니다. 점수는 100점 + 콤보 보너스(콤보 1당 20점, 최대 100점).
