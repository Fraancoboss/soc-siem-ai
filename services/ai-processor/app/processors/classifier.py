import json
from pathlib import Path

from jinja2 import Template

from app.providers.llm import call_llm
from soc_shared.constants import Category

_TEMPLATE_PATH = Path(__file__).parent.parent / "prompts" / "classify.j2"


async def classify(title: str, summary: str) -> tuple[Category, int]:
    """Classify the article into a category and severity score."""
    template = Template(_TEMPLATE_PATH.read_text())
    prompt = template.render(title=title, summary=summary)

    response = await call_llm(
        prompt=prompt,
        system_prompt="You are a cybersecurity classifier. Respond only with valid JSON.",
    )

    try:
        data = json.loads(response.strip())
        category = Category(data.get("category", "general"))
        score = max(1, min(10, int(data.get("severity_score", 1))))
        return category, score
    except (json.JSONDecodeError, ValueError):
        return Category.GENERAL, 1
