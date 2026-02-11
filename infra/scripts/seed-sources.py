"""Seed the database with initial source definitions.

Run: docker compose exec api python -c "exec(open('/app/shared/seed.py').read())"
Or via: make seed
"""

SOURCES = [
    {
        "name": "the_hacker_news",
        "url": "https://feeds.feedburner.com/TheHackersNews",
        "source_type": "rss",
    },
    {
        "name": "bleeping_computer",
        "url": "https://www.bleepingcomputer.com/feed/",
        "source_type": "rss",
    },
    {
        "name": "cisa_alerts",
        "url": "https://www.cisa.gov/cybersecurity-advisories/all.xml",
        "source_type": "rss",
    },
    {
        "name": "msrc_security_response",
        "url": "https://msrc.microsoft.com/blog/feed",
        "source_type": "rss",
    },
    {
        "name": "cisco_security_advisories",
        "url": "https://tools.cisco.com/security/center/psirtrss20/CiscoSecurityAdvisory.xml",
        "source_type": "rss",
    },
    {
        "name": "paloalto_unit42",
        "url": "https://unit42.paloaltonetworks.com/feed/",
        "source_type": "rss",
    },
    {
        "name": "fortinet_psirt",
        "url": "https://www.fortinet.com/rss-feeds",
        "source_type": "rss",
    },
    {
        "name": "google_security_blog",
        "url": "https://security.googleblog.com/feeds/posts/default",
        "source_type": "rss",
    },
    {
        "name": "us_cert_alerts",
        "url": "https://www.cisa.gov/uscert/ncas/alerts.xml",
        "source_type": "rss",
    },
    {
        "name": "cert_eu_advisories",
        "url": "https://cert.europa.eu/publications/rss.xml",
        "source_type": "rss",
    },
    {
        "name": "exploit_db_rss",
        "url": "https://www.exploit-db.com/rss.xml",
        "source_type": "rss",
    },
    {
        "name": "papers_with_code_trending_rss",
        "url": "https://paperswithcode.com/rss/latest",
        "source_type": "rss",
    },
    {
        "name": "artificial_analysis_model_benchmarks",
        "url": "https://artificialanalysis.ai/leaderboards/models",
        "source_type": "rss",
    },
    {
        "name": "techpowerup_news_rss",
        "url": "https://www.techpowerup.com/rss/news",
        "source_type": "rss",
    },
    {
        "name": "videocardz_rss",
        "url": "https://videocardz.com/feed",
        "source_type": "rss",
    },
    {
        "name": "cisa_kev_json",
        "url": "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json",
        "source_type": "json",
    },
    {
        "name": "nvd_cve_json",
        "url": "https://services.nvd.nist.gov/rest/json/cves/2.0",
        "source_type": "json",
    },
    {
        "name": "nvd_recent_cve_json",
        "url": "https://services.nvd.nist.gov/rest/json/cves/2.0?resultsPerPage=2000",
        "source_type": "json",
    },
    {
        "name": "huggingface_open_llm_leaderboard_json",
        "url": "https://huggingface.co/api/spaces/open-llm-leaderboard/open_llm_leaderboard",
        "source_type": "json",
    },
    {
        "name": "first_epss_csv",
        "url": "https://epss.cyentia.com/epss_scores-current.csv",
        "source_type": "csv",
    },
    {
        "name": "fred_semiconductor_price_csv",
        "url": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=WPU117",
        "source_type": "csv",
    },
]

if __name__ == "__main__":
    print("Source definitions for seeding:")
    for s in SOURCES:
        print(f"  - {s['name']}: {s['url']} ({s['source_type']})")
    print("\nThese sources are auto-created by the AI processor when first encountered.")
