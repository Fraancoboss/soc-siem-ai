import time

import structlog

from app.config import settings
from app.processors.classifier import classify
from app.processors.entity_extractor import extract_entities
from app.processors.summarizer import summarize
from app.processors.threat_scorer import severity_from_score
from soc_shared.schemas import AIAnalysisResult, IntelItem

logger = structlog.get_logger()


async def run_pipeline(item: IntelItem) -> AIAnalysisResult:
    """Run the full AI analysis pipeline on an intelligence item.

    Steps: summarize → classify → extract entities
    correlation_id is already bound in context by the worker.
    """
    logger.info("pipeline_starting", title=item.title[:80], stage="ai_pipeline")

    # Step 1: Summarize
    t0 = time.monotonic()
    summary = await summarize(item)
    logger.info("pipeline_step_done", step="summarize", latency_ms=round((time.monotonic() - t0) * 1000))

    # Step 2: Classify + severity score
    t0 = time.monotonic()
    category, severity_score = await classify(item.title, summary)
    logger.info(
        "pipeline_step_done",
        step="classify",
        category=str(category),
        severity_score=severity_score,
        latency_ms=round((time.monotonic() - t0) * 1000),
    )

    # Step 3: Extract entities
    t0 = time.monotonic()
    entities = await extract_entities(item.title, summary, item.raw_content)
    logger.info(
        "pipeline_step_done",
        step="extract_entities",
        entity_count=len(entities.companies) + len(entities.cves) + len(entities.threat_actors),
        latency_ms=round((time.monotonic() - t0) * 1000),
    )

    result = AIAnalysisResult(
        summary=summary,
        category=category,
        severity=severity_from_score(severity_score),
        severity_score=severity_score,
        entities=entities,
        model_used=settings.llm_model,
    )

    logger.info("pipeline_completed", category=str(category), severity_score=severity_score, stage="ai_pipeline")
    return result
