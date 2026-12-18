from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .routers import catalog, memories, workflows, workspace

app = FastAPI(title="LabTrace", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=[settings().frontend_origin], allow_credentials=True,
                   allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Content-Type"])


@app.middleware("http")
async def protect_mutations(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.method in {"POST", "PATCH", "DELETE"} and origin and origin != settings().frontend_origin:
        return JSONResponse({"detail": "Origin not allowed."}, status_code=403)
    return await call_next(request)


@app.get("/api/health")
def health():
    return {"status": "ok"}


for router in (catalog.router, workflows.router, memories.router, workspace.router):
    app.include_router(router, prefix="/api")
