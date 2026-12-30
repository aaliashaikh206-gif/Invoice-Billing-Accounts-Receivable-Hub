from __future__ import annotations

import logging
from typing import Callable, TypeVar

import httpx
from fastapi import HTTPException
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from app.core.config import get_settings

logger = logging.getLogger(__name__)

T = TypeVar('T', bound=BaseModel)


def resolve_llm_config(settings_getter: Callable = get_settings) -> tuple[str, str, float]:
    cfg = settings_getter()
    api_key = (cfg.llm_api_key or '').strip()
    model = (cfg.llm_model or '').strip()
    if not api_key or api_key == 'REPLACE_ME' or not model:
        raise HTTPException(503, 'AI feature is not configured')
    return api_key, model, cfg.llm_timeout_seconds


def generate_json_text(
    *,
    api_key: str,
    model: str,
    timeout_seconds: float,
    system_instruction: str,
    prompt: str,
    response_schema: type[BaseModel],
    temperature: float = 0.3,
) -> str | None:
    timeout_ms = max(1, int(timeout_seconds * 1000))
    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=timeout_ms,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )
    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type='application/json',
            response_schema=response_schema,
            temperature=temperature,
        ),
    )
    return response.text


def call_gemini_json(
    *,
    system_instruction: str,
    prompt: str,
    response_schema: type[T],
    temperature: float = 0.3,
    feature_name: str = 'AI request',
    settings_getter: Callable = get_settings,
    generate_fn: Callable[..., str | None] | None = None,
) -> T:
    api_key, model, timeout_seconds = resolve_llm_config(settings_getter)
    sender = generate_fn or generate_json_text

    try:
        raw_text = sender(
            api_key=api_key,
            model=model,
            timeout_seconds=timeout_seconds,
            system_instruction=system_instruction,
            prompt=prompt,
            response_schema=response_schema,
            temperature=temperature,
        )
    except (httpx.TimeoutException, TimeoutError):
        logger.warning('Gemini %s timed out (model=%s)', feature_name, model)
        raise HTTPException(504, 'AI provider timed out')
    except errors.APIError as exc:
        code = getattr(exc, 'code', None)
        logger.warning('Gemini API error during %s (code=%s, model=%s)', feature_name, code, model)
        if code == 429:
            raise HTTPException(429, 'AI rate limit reached. Please try again shortly.')
        if code in (408, 504):
            raise HTTPException(504, 'AI provider timed out')
        raise HTTPException(502, 'AI provider returned an error')
    except Exception:
        logger.exception('Unexpected error calling Gemini for %s', feature_name)
        raise HTTPException(502, 'Unable to reach AI provider')

    if not raw_text:
        raise HTTPException(502, 'AI returned an empty response')

    try:
        return response_schema.model_validate_json(raw_text)
    except ValidationError:
        logger.warning('Gemini returned invalid JSON schema for %s', feature_name)
        raise HTTPException(502, 'AI returned an invalid response')
