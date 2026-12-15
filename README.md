# PC Library — 테트리스 퍼펙트 클리어 연습 저장소

내가 받은 블록 순서를 넣으면, 그 순서로 쌓을 수 있는 퍼펙트 클리어(PC) 셋업과 마무리 방법을 찾아 주는 연습용 저장소입니다.

- `patterns/` : PC 셋업 데이터 (YAML, 1st~7th PC별 폴더)
- `src/` : 판·피스·7-bag 계산, SRS 회전, PC 솔버, 순서 검색, 명령줄 도구, 웹 화면
- `docs/` : PC 이론 정리와 데이터 형식 설명

## 설치

```bash
npm install
```

## 사용법

```bash
# 1번째 PC, 두 가방 순서로 셋업과 PC 마무리 찾기
npm run pc -- search --pc 1 --queue ILJOTSZTSZO

# 홀드에 I를 든 채로 2번째 PC 찾기 (데이터에 없으면 솔버가 직접 찾음)
npm run pc -- search --pc 2 --hold I --queue TSZLJOIJLO

# 판과 순서 패턴으로 성공률 계산 (판은 위→아래, 줄 사이는 /)
npm run pc -- percent --field "XXXXX____X/XXXXXX___X/XXXXXXX__X/XXXXXX___X" --pattern "*p4"
#  → 성공률 61.19% (514/840)

# fumen 코드로 판 입력
npm run pc -- percent --fumen "v115@9gE8DeG8CeH8BeG8CeA8JeAgH" --pattern "*p4"

npm run pc -- loop     # PC 번호별 가방 위치 표
npm run pc -- list     # 저장된 셋업 보기
npm run pc -- verify   # 데이터의 성공률을 솔버로 다시 계산해 확인
npm test
```

결과에 나오는 링크를 열면 fumen 뷰어에서 판을 볼 수 있습니다.

## 웹 연습 화면

```bash
npm run build:web   # dist/index.html 한 파일로 묶음 (브라우저에서 바로 열기)
```

두 화면이 있습니다.

- **연습**: 피스를 직접 놓아 PC를 연습합니다. "1st PC 기초"는 기초 셋업(왼쪽 T·S·Z, 오른쪽 I·L·O·J)이 쌓인 판에서 시작하고, PC에 성공하면 2nd PC로 이어집니다. "2nd PC 바로"는 1st PC를 끝낸 상태에서 시작합니다. 놓을 때마다 PC 가능 여부를 알려 주고, 정답 보기로 솔버의 해를 볼 수 있습니다.
- **테스트**: 빈 판에서 기초 셋업을 쌓고 1st PC까지 시간을 잽니다. 셋업이 완성되면 실제로 나올 피스로 PC가 가능한지 몰래 계산해 두고, PC 성공 / 불가능 선언(N) / 4줄 초과로 끝나면 결과를 판정해 (불가능 선언도 셋업을 완성한 순간의 판 기준이라, 그때 가능했던 판이면 오판) 페이지 DB(`trials/<사용자>/runs/<판>`)에 저장합니다. 필드 설명은 `src/web/test.ts`의 `TrialRecord`에 있습니다.
- **순서 검색**: 몇 번째 PC, 홀드, 받은 순서를 고르면 셋업 완성 판과 퍼펙트 클리어 판, 쌓는 순서를 그림으로 보여 줍니다.
계산은 Web Worker에서 돌아서 화면이 멈추지 않습니다. 코드는 `src/web/`, 화면 틀은 `web/index.html`에 있습니다.

## 순서 패턴 표기

sfinder와 같은 표기의 일부를 지원합니다.

| 표기 | 뜻 |
|---|---|
| `T` | 정해진 피스 |
| `*` | 7종 중 아무거나 하나 |
| `*p4` | 한 가방에서 서로 다른 4개 (840가지) |
| `[SZT]`, `[SZT]p2` | 괄호 안 중 하나 / 두 개 |
| `T,*p4` | 쉼표로 이어 붙이기 |

## 솔버 검증

솔버는 이 저장소에서 새로 작성했습니다. 커뮤니티 자료와 같은 값을 내는지 테스트로 확인합니다.

- PCO(I 세로로 놓기) 다음 가방 4개(`*p4`): **514/840 = 61.19%** (sfinder 문서 예시 값)
- PCO(I 홀드): **711/840 = 84.64%** (Hard Drop 위키 값)

명령줄 솔버는 sfinder 기본값처럼 180도 회전 없이 계산합니다 (`allow180` 옵션으로 켤 수 있음). 웹 연습·테스트 화면은 A키 180도 회전(SRS+ 킥)을 쓰므로 판정도 180도 회전을 포함해 계산합니다. 4줄 PC를 기준으로 합니다.

## 데이터 기여

`docs/data-format.md`의 형식으로 `patterns/pcN/` 아래에 YAML을 추가하고 `npm run verify`로 성공률을 확인하세요. 좌우 반전본은 자동으로 만들어집니다.
