import structlog
from litellm import acompletion

from app.config import settings

logger = structlog.get_logger()


async def call_llm(prompt: str, system_prompt: str = "") -> str:
    """Call the configured LLM provider via LiteLLM.

    Supports OpenAI, Anthropic, Ollama, and any LiteLLM-compatible provider.
    Switch providers by changing LLM_PROVIDER and LLM_MODEL env vars.
    """
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    model = settings.llm_model

    completion_kwargs = {
        "model": model,
        "messages": messages,
        "temperature": 0.3,
        "max_tokens": 1024,
    }

    # Prefix model name for non-OpenAI providers
    if settings.llm_provider == "anthropic":
        completion_kwargs["model"] = f"anthropic/{model}"
    elif settings.llm_provider == "ollama":
        completion_kwargs["model"] = f"ollama/{model}"
        completion_kwargs["api_base"] = settings.ollama_base_url

    logger.debug(
        "llm_call",
        model=completion_kwargs["model"],
        prompt_length=len(prompt),
        provider=settings.llm_provider,
    )

    response = await acompletion(**completion_kwargs)

    content = response.choices[0].message.content
    logger.debug("llm_response", model=completion_kwargs["model"], response_length=len(content))

    return content
