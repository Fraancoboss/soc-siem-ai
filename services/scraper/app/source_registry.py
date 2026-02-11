from dataclasses import dataclass
from typing import Literal

SourceType = Literal["rss", "json", "csv"]


@dataclass(frozen=True)
class SourceConfig:
    name: str
    url: str
    source_type: SourceType
    is_active: bool = True


RSS_SOURCES: list[SourceConfig] = [
    SourceConfig(
        name="the_hacker_news",
        url="https://feeds.feedburner.com/TheHackersNews",
        source_type="rss",
    ),
    SourceConfig(
        name="bleeping_computer",
        url="https://www.bleepingcomputer.com/feed/",
        source_type="rss",
    ),
    SourceConfig(
        name="cisa_alerts",
        url="https://www.cisa.gov/cybersecurity-advisories/all.xml",
        source_type="rss",
    ),
    SourceConfig(
        name="msrc_security_response",
        url="https://msrc.microsoft.com/blog/feed",
        source_type="rss",
    ),
    SourceConfig(
        name="cisco_security_advisories",
        url="https://tools.cisco.com/security/center/psirtrss20/CiscoSecurityAdvisory.xml",
        source_type="rss",
    ),
    SourceConfig(
        name="paloalto_unit42",
        url="https://unit42.paloaltonetworks.com/feed/",
        source_type="rss",
    ),
    SourceConfig(
        name="fortinet_psirt",
        url="https://www.fortinet.com/rss-feeds",
        source_type="rss",
    ),
    SourceConfig(
        name="google_security_blog",
        url="https://security.googleblog.com/feeds/posts/default",
        source_type="rss",
    ),
    SourceConfig(
        name="us_cert_alerts",
        url="https://www.cisa.gov/uscert/ncas/alerts.xml",
        source_type="rss",
    ),
    SourceConfig(
        name="cert_eu_advisories",
        url="https://cert.europa.eu/publications/rss.xml",
        source_type="rss",
    ),
    SourceConfig(
        name="exploit_db_rss",
        url="https://www.exploit-db.com/rss.xml",
        source_type="rss",
    ),
    SourceConfig(
        name="papers_with_code_trending_rss",
        url="https://paperswithcode.com/rss/latest",
        source_type="rss",
    ),
    SourceConfig(
        name="artificial_analysis_model_benchmarks",
        url="https://artificialanalysis.ai/leaderboards/models",
        source_type="rss",
    ),
    SourceConfig(
        name="techpowerup_news_rss",
        url="https://www.techpowerup.com/rss/news",
        source_type="rss",
    ),
    SourceConfig(
        name="videocardz_rss",
        url="https://videocardz.com/feed",
        source_type="rss",
    ),
]

JSON_SOURCES: list[SourceConfig] = [
    SourceConfig(
        name="cisa_kev_json",
        url="https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json",
        source_type="json",
    ),
    SourceConfig(
        name="nvd_cve_json",
        url="https://services.nvd.nist.gov/rest/json/cves/2.0",
        source_type="json",
    ),
    SourceConfig(
        name="nvd_recent_cve_json",
        url="https://services.nvd.nist.gov/rest/json/cves/2.0?resultsPerPage=2000",
        source_type="json",
    ),
    SourceConfig(
        name="huggingface_open_llm_leaderboard_json",
        url="https://huggingface.co/api/spaces/open-llm-leaderboard/open_llm_leaderboard",
        source_type="json",
    ),
]

CSV_SOURCES: list[SourceConfig] = [
    SourceConfig(
        name="first_epss_csv",
        url="https://epss.cyentia.com/epss_scores-current.csv",
        source_type="csv",
    ),
    SourceConfig(
        name="fred_semiconductor_price_csv",
        url="https://fred.stlouisfed.org/graph/fredgraph.csv?id=WPU117",
        source_type="csv",
    ),
]

ALL_SOURCES: list[SourceConfig] = [*RSS_SOURCES, *JSON_SOURCES, *CSV_SOURCES]
