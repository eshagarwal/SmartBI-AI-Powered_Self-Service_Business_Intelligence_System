"""SmartBI web server: the React page, and ADK's API server behind the gateway.

Run from the repository root: uv run uvicorn app.main:app --port 7860
"""

from pathlib import Path

from google.adk.cli.fast_api import get_fast_api_app
from google.adk.cli.utils.base_agent_loader import BaseAgentLoader
from starlette.applications import Starlette
from starlette.routing import Mount
from starlette.staticfiles import StaticFiles

from business_analyst_agent.agent import APP_NAME
from business_analyst_agent.agent import app as agent_app

from .database import chat_database_url
from .gateway import Gateway

ROOT = Path(__file__).resolve().parent.parent
PAGES = ROOT / "frontend" / "dist"


class SmartBILoader(BaseAgentLoader):
    """Offers only the SmartBI agent, not every folder in the repository."""

    def load_agent(self, agent_name: str):
        if agent_name != APP_NAME:
            raise ValueError(f"No agent named {agent_name}")
        return agent_app

    def list_agents(self) -> list[str]:
        return [APP_NAME]


adk_server = get_fast_api_app(
    agents_dir=str(ROOT),
    agent_loader=SmartBILoader(),
    session_service_uri=chat_database_url(),
    use_local_storage=False,
    web=False,
    max_llm_calls=25,
)
pages = Starlette(routes=[Mount("/", StaticFiles(directory=PAGES, html=True, check_dir=False))])
app = Gateway(adk_server, pages, APP_NAME)
