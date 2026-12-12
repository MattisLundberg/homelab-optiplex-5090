FROM python:3.13-slim
WORKDIR /app
COPY server.py fetcher.py index.html style.css app.js ./
COPY catalog ./catalog
ENV PORT=8080 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 8080
USER 1000:1000
CMD ["python3", "server.py"]
