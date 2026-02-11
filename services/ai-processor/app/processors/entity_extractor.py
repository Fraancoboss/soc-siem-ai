import json
from pathlib import Path

from jinja2 import Template

from app.providers.llm import call_llm
from soc_shared.schemas import ExtractedEntities

_TEMPLATE_PATH = Path(__file__).parent.parent / "prompts" / "extract_entities.j2"


async def extract_entities(
    title: str, summary: str, content: str
) -> ExtractedEntities:
    """Extract key entities from the article."""
    template = Template(_TEMPLATE_PATH.read_text())
    prompt = template.render(
        title=title,
        summary=summary,
        content=content[:2000],
    )

    response = await call_llm(
        prompt=prompt,
        system_prompt="You are an entity extractor. Respond only with valid JSON.",
    )

    try:
        data = json.loads(response.strip())
        return ExtractedEntities(**data)
    except (json.JSONDecodeError, ValueError):
        return ExtractedEntities()
