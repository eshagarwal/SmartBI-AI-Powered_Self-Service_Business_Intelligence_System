"""Start the SmartBI web server on http://localhost:7860. README.md lists what has to run first."""

import uvicorn

if __name__ == "__main__":
    uvicorn.run("app.main:app", host="127.0.0.1", port=7860)
