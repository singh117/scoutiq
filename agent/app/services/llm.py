"""Configurable LLM provider factory supporting Gemini and OpenAI."""

from typing import Optional
from langchain_core.language_models.chat_models import BaseChatModel

from app.config import get_settings


def get_chat_model(
    temperature: float = 0.0,
    provider_override: Optional[str] = None,
) -> BaseChatModel:
    """
    Return a configured LangChain chat model supporting tool calling and structured output.
    """
    settings = get_settings()
    provider = (provider_override or settings.llm_provider).lower()

    if provider == "openai":
        if not settings.openai_api_key:
            raise ValueError("OPENAI_API_KEY is not configured.")
        from langchain_openai import ChatOpenAI

        return ChatOpenAI(
            model=settings.openai_model,
            api_key=settings.openai_api_key,
            temperature=temperature,
        )

    if provider == "gemini":
        if not settings.gemini_api_key:
            raise ValueError("GEMINI_API_KEY is not configured.")
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ChatGoogleGenerativeAI(
            model=settings.gemini_model,
            google_api_key=settings.gemini_api_key,
            temperature=temperature,
        )

    raise ValueError(f"Unsupported LLM_PROVIDER: {provider}. Expected 'gemini' or 'openai'.")
