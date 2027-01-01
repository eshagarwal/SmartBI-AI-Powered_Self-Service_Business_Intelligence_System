# The React page. Its files are the same for every processor, so it builds on the native one.
FROM --platform=$BUILDPLATFORM docker.io/library/node:24-slim AS pages
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY frontend/ ./
RUN npm test && npm run build

# The web server. The MCP service uses the same image with another command.
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim
WORKDIR /my_app
# Python goes outside /root, which the user below cannot read
ENV PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 UV_PYTHON_INSTALL_DIR=/opt/python PATH=/my_app/.venv/bin:$PATH
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev
COPY server ./server
COPY business_analyst_agent ./business_analyst_agent
COPY app ./app
COPY --from=pages /frontend/dist ./frontend/dist
RUN useradd --uid 1000 smartbi
USER 1000
EXPOSE 7860
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
