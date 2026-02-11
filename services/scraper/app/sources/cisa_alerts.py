from app.sources.rss_generic import RSSGenericScraper


class CISAAlertsScraper(RSSGenericScraper):
    _name = "cisa_alerts"
    _url = "https://www.cisa.gov/cybersecurity-advisories/all.xml"
