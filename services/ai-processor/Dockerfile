FROM python:3.12-slim

WORKDIR /app

# Install shared package
COPY shared/ /app/shared/
RUN pip install --no-cache-dir /app/shared/

# Copy AI processor service files
COPY services/ai-processor/ /app/

# Install AI processor dependencies
RUN pip install --no-cache-dir .

CMD ["python", "-m", "app.main"]
