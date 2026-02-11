import re

from bs4 import BeautifulSoup

from soc_shared.schemas import IntelItem


def clean_html(html: str) -> str:
    """Strip HTML tags and normalize whitespace."""
    soup = BeautifulSoup(html, "html.parser")
    text = soup.get_text(separator=" ", strip=True)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def normalize_item(item: IntelItem) -> IntelItem:
    """Clean and normalize an IntelItem for processing."""
    if item.raw_content:
        item.raw_content = clean_html(item.raw_content)

    item.title = item.title.strip()
    item.url = item.url.strip()

    return item
