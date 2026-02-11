FROM python:3.12-slim

WORKDIR /app

# Install shared package
COPY shared/ /app/shared/
RUN pip install --no-cache-dir /app/shared/

# Copy scraper service files
COPY services/scraper/ /app/

# Install scraper dependencies
RUN pip install --no-cache-dir .

CMD ["python", "-m", "app.main"]
