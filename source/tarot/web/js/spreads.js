// 스프레드 정의
// x, y: 배치도 좌표(카드 한 장 너비 = 1). rot: 90이면 가로로 눕힌 카드.
// 타곰이 모드: 원본 앱의 모드 이름과 자리 이름을 그대로 유지했다.
// 기본 스프레드: 널리 쓰이는 표준 배열 (켈틱 크로스는 A. E. 웨이트 1910년 배열 기준).

const row = (n, y = 0, gap = 1.25) => Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * gap, y }));

function withPos(names, coords) {
  return names.map((n, i) => ({ ...(typeof n === "string" ? { name: n } : n), ...coords[i] }));
}

export const SPREADS = [
  // ---------------------------------------------------------------- 타곰이 모드
  {
    key: "simple", group: "tagomi", name: "심플", desc: "핵심을 꿰뚫는 원포인트 리딩",
    positions: withPos(["핵심 메시지"], [{ x: 0, y: 0 }]),
  },
  {
    key: "basic", group: "tagomi", name: "베이직", desc: "흐름의 맥락을 짚는 기본 리딩",
    positions: withPos(["지나온 흐름", "현재의 핵심", "다가올 방향"], row(3)),
  },
  {
    key: "kind", group: "tagomi", name: "카인드", desc: "다정하고 입체적인 5단계 케어 리딩",
    positions: withPos(["현재의 마음", "주변의 상황", "숨겨진 강점", "따뜻한 조언", "긍정적 변화"],
      [{ x: -1.25, y: 0 }, { x: 0, y: 0 }, { x: 1.25, y: 0 }, { x: -0.625, y: 1.75 }, { x: 0.625, y: 1.75 }]),
  },
  {
    key: "bonecrusher", group: "tagomi", name: "본크러셔", desc: "뼈를 때리는 정밀 팩폭 심층 리딩",
    positions: withPos(["표면적 문제", "외면하던 본질", "스스로의 함정", "주변의 냉정한 시선", "깨부숴야 할 틀", "현실적 돌파구", "최종 결말"],
      [{ x: -3.75, y: 0 }, { x: -2.5, y: 0.9 }, { x: -1.25, y: 1.6 }, { x: 0, y: 1.9 }, { x: 1.25, y: 1.6 }, { x: 2.5, y: 0.9 }, { x: 3.75, y: 0 }]),
  },
  {
    key: "seesaw", group: "tagomi", name: "시소", desc: "두 가지 선택지(A·B)의 흐름과 결과를 비교하는 양자택일 리딩",
    positions: withPos(["현재 기점", "A 선택 시 흐름", "A 선택 시 결과", "B 선택 시 흐름", "B 선택 시 결과"],
      [{ x: 0, y: 2.5 }, { x: -1.3, y: 1.15 }, { x: -2.3, y: -0.55 }, { x: 1.3, y: 1.15 }, { x: 2.3, y: -0.55 }]),
  },
  {
    key: "yearly", group: "tagomi", name: "1년운", desc: "열두 달의 흐름과 올해의 총운을 보는 연간 리딩",
    positions: withPos([...Array.from({ length: 12 }, (_, i) => `${i + 1}월의 흐름`), "1년 총운 핵심"],
      [...Array.from({ length: 12 }, (_, i) => {
        const a = ((i + 1) / 12) * Math.PI * 2; // 1월이 1시 방향, 시계 방향
        return { x: Math.sin(a) * 3.3, y: -Math.cos(a) * 3.2 };
      }), { x: 0, y: 0 }]),
  },
  {
    key: "monthly", group: "tagomi", name: "월운", desc: "한 달의 시기별 흐름과 핵심 조언",
    positions: withPos(["월초 흐름", "중순 에너지", "하순 포인트", "주의할 변수", "이달의 핵심 조언"],
      [...row(3), { x: -0.625, y: 1.75 }, { x: 0.625, y: 1.75 }]),
  },
  {
    key: "relationship", group: "tagomi", name: "관계운", desc: "나와 상대의 속마음·감정선·앞으로의 흐름",
    positions: withPos(["나의 현재 마음", "상대의 현재 마음", "내가 보는 상대", "상대가 보는 나", "두 사람 사이의 분위기", "관계의 장애물", "관계의 숨은 조력", "가까운 흐름", "관계의 최종 방향"],
      [{ x: -1.25, y: 0 }, { x: 1.25, y: 0 }, { x: -1.25, y: 1.7 }, { x: 1.25, y: 1.7 }, { x: 0, y: 0.85 },
        { x: -1.25, y: 3.4 }, { x: 1.25, y: 3.4 }, { x: 0, y: 2.55 }, { x: 0, y: 4.25 }]),
  },

  // ---------------------------------------------------------------- 기본 스프레드
  {
    key: "one", group: "basic", name: "원카드", desc: "오늘의 메시지나 간단한 질문에 한 장으로 답합니다",
    positions: withPos([{ name: "오늘의 메시지", hint: "지금 가장 필요한 메시지" }], [{ x: 0, y: 0 }]),
  },
  {
    key: "three-time", group: "basic", name: "쓰리카드 (과거·현재·미래)", desc: "가장 기본적인 시간 흐름 배열",
    positions: withPos([
      { name: "과거", hint: "지금 상황을 만든 지난 흐름" },
      { name: "현재", hint: "지금의 상태와 핵심" },
      { name: "미래", hint: "이대로 갈 때의 흐름" }], row(3)),
  },
  {
    key: "three-advice", group: "basic", name: "쓰리카드 (상황·장애물·조언)", desc: "문제 해결에 초점을 둔 쓰리카드 변형",
    positions: withPos([
      { name: "현재 상황", hint: "질문을 둘러싼 지금의 상황" },
      { name: "장애물", hint: "막고 있는 것, 걸림돌" },
      { name: "조언", hint: "풀어가기 위해 할 일" }], row(3)),
  },
  {
    key: "yesno", group: "basic", name: "예/아니오 쓰리카드", desc: "첫 카드의 방향으로 예·아니오를 봅니다 (정방향=예, 역방향=아니오)",
    needsReversal: true,
    positions: withPos([
      { name: "답", hint: "정방향이면 예, 역방향이면 아니오" },
      { name: "질문의 동기", hint: "이 질문을 하게 된 속마음" },
      { name: "앞으로의 흐름", hint: "답 이후 이어질 흐름" }], row(3)),
  },
  {
    key: "celtic", group: "basic", name: "켈틱 크로스", desc: "가장 오래되고 대표적인 10장 심층 배열",
    positions: withPos([
      { name: "현재 상황", hint: "질문의 중심, 지금의 나와 상황" },
      { name: "도전·장애", hint: "현재를 가로막거나 엇갈리는 힘 (1번 위에 가로로)" },
      { name: "근본 원인", hint: "상황의 바탕, 무의식적인 뿌리" },
      { name: "가까운 과거", hint: "막 지나가고 있는 일" },
      { name: "의식·목표", hint: "바라고 의식하는 것, 가능한 최선" },
      { name: "가까운 미래", hint: "곧 다가올 일" },
      { name: "나의 태도", hint: "이 상황에서 질문자의 자세" },
      { name: "주변 환경", hint: "주변 사람과 외부의 영향" },
      { name: "희망과 두려움", hint: "바라면서도 두려워하는 것" },
      { name: "최종 결과", hint: "지금 흐름대로 갈 때의 결과" }],
    [{ x: 0, y: 1.6 }, { x: 0, y: 1.6, rot: 90 }, { x: 0, y: 3.3 }, { x: -1.6, y: 1.6 }, { x: 0, y: -0.1 }, { x: 1.6, y: 1.6 },
      { x: 3.2, y: 4.1 }, { x: 3.2, y: 2.45 }, { x: 3.2, y: 0.8 }, { x: 3.2, y: -0.85 }]),
  },
  {
    key: "horseshoe", group: "basic", name: "호스슈 (말굽)", desc: "켈틱 크로스보다 가벼운 7장 말굽 배열",
    positions: withPos([
      { name: "과거", hint: "상황의 뿌리, 지나온 일" },
      { name: "현재", hint: "지금의 상황" },
      { name: "숨은 영향", hint: "보이지 않게 작용하는 것" },
      { name: "장애물", hint: "가장 큰 걸림돌" },
      { name: "주변의 영향", hint: "다른 사람들과 환경" },
      { name: "조언", hint: "취해야 할 행동" },
      { name: "결과", hint: "가능성이 큰 결과" }],
    [{ x: -3.75, y: 0 }, { x: -2.5, y: 0.9 }, { x: -1.25, y: 1.6 }, { x: 0, y: 1.9 }, { x: 1.25, y: 1.6 }, { x: 2.5, y: 0.9 }, { x: 3.75, y: 0 }]),
  },
  {
    key: "love7", group: "basic", name: "관계 스프레드", desc: "두 사람과 관계 자체를 함께 읽는 7장 배열",
    positions: withPos([
      { name: "나", hint: "관계 속 나의 마음과 모습" },
      { name: "상대", hint: "관계 속 상대의 마음과 모습" },
      { name: "관계의 현재", hint: "두 사람 사이의 지금" },
      { name: "잘 되고 있는 점", hint: "관계의 강점" },
      { name: "어려운 점", hint: "관계의 약점, 갈등" },
      { name: "조언", hint: "관계를 위해 할 일" },
      { name: "관계의 앞날", hint: "앞으로의 방향" }],
    [{ x: -1.3, y: 0 }, { x: 1.3, y: 0 }, { x: 0, y: 0.9 }, { x: -1.3, y: 1.9 }, { x: 1.3, y: 1.9 }, { x: 0, y: 2.8 }, { x: 0, y: 4.5 }]),
  },
];

export function getSpread(key) {
  return SPREADS.find((s) => s.key === key) || SPREADS[1];
}
