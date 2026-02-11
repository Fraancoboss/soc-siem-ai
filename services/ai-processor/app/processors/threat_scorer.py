from soc_shared.constants import SEVERITY_SCORE_MAP, Severity


def severity_from_score(score: int) -> Severity:
    """Map a numeric severity score (1-10) to a Severity enum."""
    for severity, (low, high) in SEVERITY_SCORE_MAP.items():
        if low <= score <= high:
            return severity
    return Severity.INFO
