import structlog
from litellm import acompletion

from app.config import settings

logger = structlog.get_logger()


def _extract_content_text(content: object) -> str:
    if isinstance(content, str):
        return content.strip()

    if isinstance(content, list):
        text_parts: list[str] = []
        for part in content:
            if isinstance(part, dict):
                maybe_text = part.get("text")
                if isinstance(maybe_text, str):
                    text_parts.append(maybe_text)
        return "\n".join(text_parts).strip()

    return ""


def _extract_usage_tokens(response: object) -> int:
    usage = getattr(response, "usage", None)
    if usage is None:
        return 0

    if isinstance(usage, dict):
        total = usage.get("total_tokens")
        if isinstance(total, (int, float)):
            return int(total)
        prompt_tokens = usage.get("prompt_tokens")
        completion_tokens = usage.get("completion_tokens")
        if isinstance(prompt_tokens, (int, float)) and isinstance(completion_tokens, (int, float)):
            return int(prompt_tokens + completion_tokens)
        return 0

    total = getattr(usage, "total_tokens", None)
    if isinstance(total, (int, float)):
        return int(total)

    prompt_tokens = getattr(usage, "prompt_tokens", None)
    completion_tokens = getattr(usage, "completion_tokens", None)
    if isinstance(prompt_tokens, (int, float)) and isinstance(completion_tokens, (int, float)):
        return int(prompt_tokens + completion_tokens)
    return 0


async def call_llm_with_metadata(prompt: str, system_prompt: str = "") -> tuple[str, str, int]:
    messages: list[dict[str, str]] = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    completion_kwargs = {
        "model": settings.llm_model,
        "messages": messages,
        "temperature": 0.3,
        "max_tokens": 800,
    }

    if settings.llm_provider == "anthropic":
        completion_kwargs["model"] = f"anthropic/{settings.llm_model}"
    elif settings.llm_provider == "ollama":
        completion_kwargs["model"] = f"ollama/{settings.llm_model}"
        completion_kwargs["api_base"] = settings.ollama_base_url

    logger.debug(
        "chat_llm_call",
        provider=settings.llm_provider,
        model=completion_kwargs["model"],
        prompt_length=len(prompt),
    )
    response = await acompletion(**completion_kwargs)

    content = _extract_content_text(response.choices[0].message.content)
    if not content:
        raise RuntimeError("Empty LLM response")

    model_name = str(getattr(response, "model", completion_kwargs["model"]))
    tokens_used = _extract_usage_tokens(response)
    return content, model_name, tokens_used


async def call_llm(prompt: str, system_prompt: str = "") -> str:
    answer, _, _ = await call_llm_with_metadata(prompt=prompt, system_prompt=system_prompt)
    return answer
