FROM python:3.13-slim
WORKDIR /app
COPY server.py auth.py manage_users.py index.html style.css app.js sw.js manifest.webmanifest icon.svg icon-192.png icon-512.png apple-touch-icon.png ./
COPY splash/*.png ./splash/
ENV HOST=0.0.0.0 PORT=8080 PYTHONUNBUFFERED=1
EXPOSE 8080
USER 1000:1000
CMD ["python3", "server.py"]
