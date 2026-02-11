from pathlib import Path

from jinja2 import Template

from app.providers.llm import call_llm
from soc_shared.schemas import IntelItem

_TEMPLATE_PATH = Path(__file__).parent.parent / "prompts" / "summarize.j2"


async def summarize(item: IntelItem) -> str:
    """Generate a concise summary of the intelligence item."""
    template = Template(_TEMPLATE_PATH.read_text())
    prompt = template.render(
        title=item.title,
        content=item.raw_content[:3000],  # Truncate to avoid token limits
    )

    return await call_llm(
        prompt=prompt,
        system_prompt="You are a concise cybersecurity intelligence analyst.",
    )
