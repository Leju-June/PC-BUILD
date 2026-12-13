# 퍼펙트 클리어(PC) 이론 정리

## 기본 개념

- **퍼펙트 클리어**: 줄을 지운 뒤 판에 블록이 하나도 남지 않는 것.
- **7-bag**: 7종(I, J, L, O, S, T, Z)이 한 번씩 섞여 나오는 묶음. 같은 가방 안에서는 피스가 겹치지 않는다.
- **4줄 PC = 10피스**: 10칸 × 4줄 = 40칸 = 미노 10개.

## PC 루프

PC 한 번에 10피스를 쓰므로, PC를 할 때마다 가방 안 위치가 3칸씩 밀린다 (10 mod 7 = 3).
7번의 PC는 70피스 = 정확히 10가방이라, 8번째 PC는 다시 1st PC와 같은 조건이 된다.

| PC | 시작 전 놓은 피스 | 가방 안 위치 (홀드 없음) | 가방 안 위치 (홀드 있음) |
|---|---|---|---|
| 1st | 0 | 0 | 1 |
| 2nd | 10 | 3 | 4 |
| 3rd | 20 | 6 | 0 |
| 4th | 30 | 2 | 3 |
| 5th | 40 | 5 | 6 |
| 6th | 50 | 1 | 2 |
| 7th | 60 | 4 | 5 |

"가방 안 위치"는 그 PC를 시작할 때 현재 가방에서 이미 꺼낸 피스 수다.
예를 들어 2nd PC는 두 번째 가방에서 3개를 이미 썼으므로 남은 4개 + 세 번째 가방 6개로 PC한다.
`npm run pc -- loop`으로 같은 표를 볼 수 있다.

## 1st PC: PCO (Perfect Clear Opener)

첫 가방의 L·J·O로 왼쪽 3×4 직사각형, T·S·Z로 사다리꼴을 쌓고 I는 홀드한다.

- I를 계속 홀드: 84.64% (711/840)
- I를 오른쪽 끝에 세로로 놓음: 61.19% (514/840)
- 두 번째 가방 첫 피스가 무엇인지에 따라 성공률이 크게 달라진다 (T가 먼저면 높고 O가 먼저면 낮다).
- I를 홀드한 채로는 나머지를 들어온 순서대로 놓아야 하므로, 첫 가방 순서에 따라 쌓을 수 없는 경우가 있다 (예: T 다음 O가 바로 오는 경우). `search` 명령이 이를 확인해 준다.

## 2nd PC

새 가방 7개 중 6개를 쓰고 남은 1개가 3rd PC로 넘어간다. 셋업은 쓰는 6개 조합으로 나눈다.
J와 L의 개수가 홀수(한쪽만 있음)인 조합이 가장 어렵다.

## 3rd ~ 7th PC

자료가 흩어져 있어 `patterns/pc3` ~ `pc7` 데이터는 차례로 채울 예정이다.
데이터가 없는 경우에도 `search`는 솔버로 실제 순서에 대한 PC 해를 직접 찾는다.

## 참고 자료

- Hard Drop: [PCO](https://www.harddrop.com/wiki/PCO), [Second Perfect Clear](https://harddrop.com/wiki/Second_Perfect_Clear), [Perfect Clear Setups](https://harddrop.com/wiki/Perfect_Clear_Setups)
- TetrisWiki: [Perfect clear](https://tetris.wiki/All_Clear), [Fumen](https://tetris.wiki/Fumen)
- [solution-finder (sfinder)](https://github.com/knewjade/solution-finder), [사용법 정리](https://hsterts.github.io/h-docs/sfinder/percent)

이 문서는 위 자료의 사실 정보를 우리말로 다시 정리한 것이며, 원문이나 이미지를 옮기지 않았다.
