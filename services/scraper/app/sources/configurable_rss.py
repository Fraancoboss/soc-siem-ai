from app.sources.rss_generic import RSSGenericScraper


class ConfigurableRSSScraper(RSSGenericScraper):
    def __init__(self, name: str, url: str):
        self._name = name
        self._url = url
