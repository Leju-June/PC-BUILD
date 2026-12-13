# 셋업 데이터 형식

셋업 하나를 `patterns/pcN/<id>.yaml` 파일 하나로 저장한다. 판은 **위에서 아래 순서**로 한 줄에 10칸씩 적는다.

| 칸 문자 | 뜻 |
|---|---|
| `_` 또는 `.` | 빈칸 |
| `X` | 채워야 할 칸 (어떤 피스든 가능) |
| `I J L O S T Z` | 그 피스로만 채울 수 있는 칸 |

```yaml
id: pco-i-hold              # 고유 이름 (영문 소문자, 하이픈)
name: PCO (I 홀드)          # 표시 이름
pc_number: 1                # 1~7, PC 루프 위치
description: 설명 (선택)
start: |                    # 시작 판 (선택, 없으면 빈 판)
  ...
build: |                    # 셋업 완성 모양
  XXXXX_____
  XXXXXX____
  XXXXXXX___
  XXXXXX____
example: |                  # 피스 글자로 칠한 쌓기 예시 (선택, 표시용)
  JJJZZ_____
  ...
keep_in_hold: I             # 셋업을 쌓는 동안 놓지 않고 홀드에 둘 피스 (선택)
solve:                      # 성공률 계산 조건 (선택)
  pattern: "*p4"            # 셋업 완성 뒤 받을 순서 패턴
  hold: I                   # 그때 홀드에 든 피스
  lines: 4
success_rate: { success: 711, total: 840 }
next_pc: [2]                # 이어지는 PC 번호
mirror: true                # 좌우 반전본 자동 생성 (기본 true)
sources: [https://...]
tags: [opener]
```

`npm run verify`는 `solve` 조건으로 성공률을 다시 계산해 `success_rate`와 비교한다.
