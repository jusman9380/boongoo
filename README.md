# AI Office Tycoon

AI들을 직원으로 고용해 사무실에 앉히고, 프로젝트를 맡기면 서로 협업해서 실제 결과물(문서·코드·SNS 글 등)을 만들어 오는 타이쿤 게임입니다.

## 할 수 있는 것 (1차 버전)

- **직원 고용**: Claude·GPT·Gemini·Grok(API), Claude Code·Codex(내 PC의 CLI)를 이름·역할(PM/기획/개발/디자인/작가/마케터/검수)·모델을 정해서 고용
- **사무실 꾸미기**: 상점에서 가구를 사서 배치, 드래그로 이동, 팔기. 직원을 클릭한 뒤 책상을 클릭하면 자리 배정
- **가구가 곧 권한**
  - 🖥️ 책상: 파일 쓰기
  - 🗄️ 서류함: 동료가 만든 파일 읽기
  - ☎️ 사내 전화: 일하다가 동료에게 질문
  - 🌐 인터넷 단말기: 웹 검색 (Claude API 직원)
  - 📋 화이트보드: 검수 후 수정 기회 1회 추가
- **협업 파이프라인**: 프로젝트를 지시하면
  1. PM이 작업을 쪼개 직원에게 배정하고 검수자를 정함
  2. 담당자가 작업하고 결과를 파일로 저장
  3. 검수자가 확인하고, 필요하면 수정을 요청
  4. 담당자가 PM에게 걸어가 보고
  5. PM이 보고 메일을 보내고 `REPORT.md`를 저장
- **보는 재미**: 직원이 자리에서 일하고, 검수하러 동료 자리로 가고, 쉴 때는 커피머신으로 감. 말풍선에 실시간 작업 내용 표시
- **보고함·사내 채팅·칸반 보드·결과물 뷰어**
- **안전장치**: 프로젝트당 비용 한도(기본 $2), 작업당 도구 사용 턴 제한, 수정 횟수 제한, 언제든 중단 버튼

결과물은 `문서/AI Office Tycoon/<날짜-프로젝트명>/` 폴더에 저장됩니다 (설정에서 변경 가능).

## 실행

```bash
npm install
npm run dev
```

1. ⚙️ 설정에서 쓸 AI의 API 키를 넣고 "연결 테스트"를 누릅니다.
   - 키는 OS 키체인(Electron safeStorage)으로 암호화해서 저장됩니다.
2. Claude Code / Codex 직원은 그 CLI가 이 PC에 설치되고 로그인되어 있어야 합니다.
   - 앱은 설치된 CLI를 그 폴더에서 실행만 하고, 로그인을 대신하지 않습니다.
3. 🤝 고용 → 📋 새 프로젝트.

API 키 없이 화면과 흐름만 보고 싶다면 데모 모드로 실행하세요. 모든 직원이 대본대로 움직이고, 비용은 들지 않습니다.

```bash
AIOT_DEMO=1 npm run dev
```

## 설치 파일 만들기

```bash
npm run dist:win    # Windows .exe (NSIS)
npm run dist:mac    # macOS .dmg (Mac에서 실행)
npm run dist:linux  # Linux AppImage
```

## 구조

```
src/main/              Electron 메인 (Node)
  providers/           AI 어댑터 — anthropic, openaiCompat(GPT·Grok), gemini, cli(Claude Code·Codex), demo
  orchestrator/        작업 계획·배정·검수·보고 파이프라인, 직원용 파일 도구(프로젝트 폴더 밖 접근 차단)
  store.ts             게임 상태 (userData/state.json)
  secrets.ts           API 키 암호화 저장
src/preload/           화면 ↔ 메인 IPC 브리지
src/renderer/src/
  game/Office.tsx      PixiJS 아이소메트릭 사무실 (가구, 직원 이동·앉기·애니메이션)
  game/iso.ts          아이소메트릭 좌표 변환
  game/art.ts          아트 이미지 로딩 (없으면 placeholders.ts의 임시 도형)
  ui/                  고용·설정·프로젝트·보고함·채팅 화면
src/renderer/public/art/  게임 그래픽 이미지 + manifest.json
docs/ART_BRIEF.md      아트 의뢰서 (Codex용)
src/shared/types.ts    공용 타입, 가구·AI·역할 목록
```

새 AI를 붙이려면 `src/main/providers/`에 `Provider` 인터페이스(`run`, `test`)를 구현하고 `providers/index.ts`와 `shared/types.ts`의 `PROVIDERS`에 추가하면 됩니다.

## 그래픽

- 사무실은 아이소메트릭 시점입니다.
- 그래픽 이미지는 Codex가 `docs/ART_BRIEF.md` 기준으로 만듭니다. 저장소 루트의 `AGENTS.md`에 Codex용 지시가 있습니다.
- 이미지를 `src/renderer/public/art/`에 넣고 `npm run art:scan`을 실행하면 바로 반영됩니다.
- 아직 없는 이미지는 임시 도형으로 그려집니다.

## 다음 단계 (2차)

- 보고 메일을 실제 Gmail로 발송
- 이미지·영상 도구 연결
  - OpenAI·Gemini 이미지 API
  - Seedance(BytePlus API)
  - 미드저니는 공식 API가 없어 수동 업로드 방식으로 대체
- SNS 예약 게시, 게임 프로젝트 템플릿, 직원 레벨업
