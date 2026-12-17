# AGENTS.md

## 아트 담당 에이전트(Codex)에게

이 저장소의 게임 그래픽 이미지를 만드는 일을 맡았다면:

1. `docs/ART_BRIEF.md`를 끝까지 읽고 그대로 따른다. 파일 이름, 캔버스 크기, 기준점, 스타일이 모두 거기 있다.
2. 이미지는 `src/renderer/public/art/` 아래에만 넣는다. 게임 코드(`src/`의 `.ts`/`.tsx`)는 수정하지 않는다. 엔진 쪽에 문제가 있어 보이면 고치지 말고 보고한다.
3. 이미지를 추가하거나 바꾼 뒤에는 `npm run art:scan`을 실행한다.
   - `manifest.json`이 갱신된다.
   - "확인 필요" 항목이 남지 않게 고친다.
4. 기존 게임의 캐릭터·아이템·그림을 베끼지 말고 오리지널로 디자인한다. 회사 로고나 상표는 넣지 않는다.
5. 작업이 끝나면 만든 파일 목록과 남은 항목을 정리해서 보고한다.

## 프로젝트 개요

- Electron + React + PixiJS로 만든 AI 직원 타이쿤 게임이다. 자세한 내용은 `README.md`를 본다.
- 실행: `npm install && npm run dev`
- API 키 없이 실행: `AIOT_DEMO=1 npm run dev`
- 타입 검사: `npm run typecheck`
