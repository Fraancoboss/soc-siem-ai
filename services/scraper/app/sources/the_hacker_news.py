from app.sources.rss_generic import RSSGenericScraper


class TheHackerNewsScraper(RSSGenericScraper):
    _name = "the_hacker_news"
    _url = "https://feeds.feedburner.com/TheHackersNews"
