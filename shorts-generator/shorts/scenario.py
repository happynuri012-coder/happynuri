"""Claude로 쇼츠 시나리오를 생성한다."""

from __future__ import annotations

import json
from pathlib import Path

import anthropic
from pydantic import BaseModel, Field

MODEL = "claude-opus-5-5"


class Scene(BaseModel):
    heading: str = Field(description="화면 상단에 크게 띄울 핵심 문구 (공백 포함 12자 이내)")
    lines: list[str] = Field(description="내레이션 문장을 자막용으로 나눈 줄들. 각 줄 18자 이내, 읽으면 그대로 내레이션이 됨")
    visual: str = Field(description="이 장면에 어울리는 화면/이미지 연출 설명 (나중에 실제 영상 소스로 교체할 때 참고)")
    colors: list[str] = Field(description="배경 그라데이션 색 2개, '#RRGGBB' 형식")


class Scenario(BaseModel):
    title: str = Field(description="영상 제목 (화면 상단 고정 표시, 20자 이내)")
    scenes: list[Scene]
    description: str = Field(description="업로드용 영상 설명 1~2문장")
    hashtags: list[str] = Field(description="'#'으로 시작하는 해시태그 3~6개")

    @property
    def narration(self) -> str:
        return " ".join(" ".join(s.lines) for s in self.scenes)

    def save(self, path: Path) -> None:
        path.write_text(json.dumps(self.model_dump(), ensure_ascii=False, indent=2), encoding="utf-8")

    @classmethod
    def load(cls, path: Path) -> "Scenario":
        return cls.model_validate_json(path.read_text(encoding="utf-8"))


SYSTEM_PROMPT = """당신은 유튜브 쇼츠/릴스/틱톡용 세로 영상의 전문 작가입니다.
주어진 주제와 컨셉으로 시청자가 끝까지 보게 만드는 짧은 영상 시나리오를 씁니다.

원칙:
- 첫 장면은 1~2초 안에 시선을 잡는 강한 훅(질문, 반전, 놀라운 사실)으로 시작합니다.
- 장면마다 하나의 메시지만 담고, 구어체로 리듬감 있게 씁니다. TTS가 읽기 때문에 이모지, 특수기호, 괄호, 영어 약어 남발은 피하고 숫자는 읽기 쉽게 씁니다.
- lines는 내레이션을 자막 한 화면 분량(18자 이내)으로 자연스러운 호흡 단위로 나눈 것입니다. lines를 이어 읽으면 그 장면의 내레이션 전체가 됩니다.
- 마지막 장면은 여운이나 행동 유도(구독, 댓글 질문 등)로 마무리합니다.
- colors는 컨셉 분위기에 맞춘 진한 색 위주로, 흰 자막이 잘 보이도록 고릅니다.
- 사실 정보는 정확해야 하며 확실하지 않은 수치는 쓰지 않습니다."""


def generate_scenario(
    topic: str,
    concept: str,
    *,
    seconds: int = 45,
    language: str = "한국어",
    extra: str = "",
) -> Scenario:
    """주제와 컨셉으로 시나리오를 생성한다. 인증은 ANTHROPIC_API_KEY 또는 `ant auth login`."""
    # 한국어 TTS는 대략 초당 6~7자 정도를 읽는다.
    target_chars = int(seconds * 6.5)
    n_scenes = max(3, min(10, round(seconds / 7)))

    user = f"""주제: {topic}
컨셉/톤: {concept}
언어: {language}
목표 길이: 약 {seconds}초 (내레이션 전체 약 {target_chars}자 내외)
장면 수: {n_scenes}개 안팎
{f"추가 요청: {extra}" if extra else ""}

위 조건으로 쇼츠 시나리오를 작성해 주세요."""

    client = anthropic.Anthropic()
    response = client.beta.messages.parse(
        model=MODEL,
        max_tokens=16000,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": user}],
        output_config={"effort": "medium"},
        output_format=Scenario,
        # 안전 분류기가 요청을 거절하면 서버가 다른 모델로 자동 재시도한다.
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )

    if response.stop_reason == "refusal":
        reason = response.stop_details.explanation if response.stop_details else ""
        raise RuntimeError(f"시나리오 생성이 거절되었습니다. 주제를 바꿔 보세요. {reason}")
    if response.stop_reason == "max_tokens" or response.parsed_output is None:
        raise RuntimeError("시나리오 응답이 완전하지 않습니다. 다시 시도해 주세요.")

    return response.parsed_output
