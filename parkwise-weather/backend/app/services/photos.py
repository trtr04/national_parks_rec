"""Photo rights rule shared by the loaders and the API."""

import re

NPS_CREDIT = re.compile(r"^\s*(NPS\b|National Park Service)", re.IGNORECASE)


def is_nps_credit(credit: str | None) -> bool:
    """Only NPS-credited photos are shown; others would need a rights check first."""
    return bool(credit and NPS_CREDIT.match(credit))
