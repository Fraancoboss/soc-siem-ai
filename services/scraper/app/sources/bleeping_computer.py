from app.sources.rss_generic import RSSGenericScraper


class BleepingComputerScraper(RSSGenericScraper):
    _name = "bleeping_computer"
    _url = "https://www.bleepingcomputer.com/feed/"
