from datetime import datetime, timezone
import logging
import os
from pathlib import Path
from typing import Annotated, List, Optional
from urllib.parse import quote, urlsplit
import uuid

from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, Header, HTTPException, Path as ApiPath, Request
from fastapi.responses import JSONResponse, Response
import httpx
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from starlette.middleware.cors import CORSMiddleware


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

mongo_url = os.environ.get("MONGO_URL")
db_name = os.environ.get("DB_NAME")
if mongo_url and db_name:
    client = AsyncIOMotorClient(mongo_url)
    db = client[db_name]
else:
    client = None
    db = None

app = FastAPI(title="Ride N' Nice API")
api_router = APIRouter(prefix="/api")


# ---------- Models ----------
class StatusCheck(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class StatusCheckCreate(BaseModel):
    client_name: str


class JoinRequestCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    car: str = Field(min_length=1, max_length=120)
    instagram: Optional[str] = Field(default=None, max_length=60)
    message: Optional[str] = Field(default=None, max_length=600)


class JoinRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    email: EmailStr
    car: str
    instagram: Optional[str] = None
    message: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class StoreOrderItem(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    variantId: str = Field(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9][A-Za-z0-9._~-]*$")
    quantity: int = Field(ge=1, le=100)


class StoreOrderCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    firstName: str = Field(min_length=1, max_length=80)
    lastName: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=5, max_length=32)
    instagram: str = Field(min_length=1, max_length=80)
    note: Optional[str] = Field(default=None, max_length=600)
    items: List[StoreOrderItem] = Field(min_length=1, max_length=100)


StoreProductId = Annotated[
    str,
    ApiPath(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9][A-Za-z0-9._~-]*$"),
]
IdempotencyKey = Annotated[
    str,
    Header(
        alias="Idempotency-Key",
        min_length=8,
        max_length=128,
        pattern=r"^[\x21-\x7E]+$",
    ),
]


def _store_base_url() -> str:
    base_url = os.environ.get("MERCHAN_RIDE_BASE_URL", "").strip().rstrip("/")
    parsed = urlsplit(base_url)
    if not base_url or parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(status_code=503, detail="La tienda no está disponible.")
    return base_url


def _store_timeout() -> float:
    try:
        timeout = float(os.environ.get("MERCHAN_RIDE_TIMEOUT_SECONDS", "10"))
    except ValueError:
        return 10.0
    return timeout if 0 < timeout <= 60 else 10.0


def _conflict_detail(response: httpx.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        body = None

    candidates = []
    if isinstance(body, dict):
        candidates = [body.get("code"), body.get("detail"), body.get("message"), body.get("error")]
    text = " ".join(value for value in candidates if isinstance(value, str)).lower()
    if any(word in text for word in ("stock", "inventory", "agotad", "disponib")):
        return "Stock insuficiente para uno o más artículos."
    if any(word in text for word in ("duplicate", "idempoten", "duplicad")):
        return "Ya existe un pedido para esta clave de idempotencia."
    return "La solicitud entra en conflicto con el estado actual."


def _store_response(
    response: httpx.Response,
    *,
    product_request: bool = False,
    order_request: bool = False,
) -> Response:
    if 200 <= response.status_code < 300:
        if not response.content:
            return Response(status_code=response.status_code)
        try:
            return JSONResponse(content=response.json(), status_code=response.status_code)
        except ValueError as exc:
            raise HTTPException(status_code=502, detail="Respuesta no válida de la tienda.") from exc
    if product_request and response.status_code == 404:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")
    if response.status_code == 409:
        raise HTTPException(status_code=409, detail=_conflict_detail(response))
    if order_request and response.status_code in {400, 422}:
        detail = _conflict_detail(response)
        if detail.startswith("Stock insuficiente"):
            raise HTTPException(status_code=409, detail=detail)
        raise HTTPException(status_code=422, detail="La tienda rechazó los datos del pedido.")
    if response.status_code in {401, 403} or response.status_code >= 500:
        raise HTTPException(status_code=503, detail="La tienda no está disponible.")
    raise HTTPException(status_code=502, detail="La tienda no pudo procesar la solicitud.")


async def _store_request(
    method: str,
    path: str,
    *,
    json: Optional[dict] = None,
    headers: Optional[dict] = None,
    product_request: bool = False,
    order_request: bool = False,
) -> Response:
    url = f"{_store_base_url()}{path}"
    try:
        async with httpx.AsyncClient(timeout=_store_timeout()) as store_client:
            response = await store_client.request(method, url, json=json, headers=headers)
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="La tienda tardó demasiado en responder.") from exc
    except httpx.RequestError as exc:
        raise HTTPException(status_code=503, detail="La tienda no está disponible.") from exc
    return _store_response(
        response,
        product_request=product_request,
        order_request=order_request,
    )


def _require_mongo():
    if db is None:
        raise HTTPException(status_code=503, detail="La base de datos no está disponible.")
    return db


# ---------- Routes ----------
@api_router.get("/")
async def root():
    return {"message": "Ride N' Nice API — ride together, stay family."}


@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(payload: StatusCheckCreate):
    database = _require_mongo()
    status_obj = StatusCheck(**payload.model_dump())
    doc = status_obj.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    await database.status_checks.insert_one(doc)
    return status_obj


@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    database = _require_mongo()
    rows = await database.status_checks.find({}, {"_id": 0}).to_list(1000)
    for r in rows:
        if isinstance(r.get('timestamp'), str):
            r['timestamp'] = datetime.fromisoformat(r['timestamp'])
    return rows


@api_router.post("/join", response_model=JoinRequest, status_code=201)
async def create_join_request(payload: JoinRequestCreate):
    database = _require_mongo()
    obj = JoinRequest(**payload.model_dump())
    doc = obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    try:
        await database.join_requests.insert_one(doc)
    except Exception as e:
        logger.exception("join insert failed")
        raise HTTPException(status_code=500, detail="No se pudo guardar tu solicitud. Inténtalo de nuevo.") from e
    return obj


@api_router.get("/join", response_model=List[JoinRequest])
async def list_join_requests():
    database = _require_mongo()
    rows = await database.join_requests.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    for r in rows:
        if isinstance(r.get('created_at'), str):
            r['created_at'] = datetime.fromisoformat(r['created_at'])
    return rows


@api_router.get("/store/products")
async def list_store_products():
    return await _store_request("GET", "/api/public/products")


@api_router.get("/store/products/{product_id}")
async def get_store_product(product_id: StoreProductId):
    safe_product_id = quote(product_id, safe="")
    return await _store_request(
        "GET",
        f"/api/public/products/{safe_product_id}",
        product_request=True,
    )


@api_router.post("/store/orders")
async def create_store_order(
    payload: StoreOrderCreate,
    request: Request,
    idempotency_key: IdempotencyKey,
):
    content_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if content_type != "application/json" and not content_type.endswith("+json"):
        raise HTTPException(status_code=422, detail="Content-Type debe ser application/json.")
    return await _store_request(
        "POST",
        "/api/public/orders",
        json=payload.model_dump(exclude_none=True),
        headers={"Content-Type": "application/json", "Idempotency-Key": idempotency_key},
        order_request=True,
    )


@api_router.get("/events")
async def list_events():
    # Static curated upcoming events for the crew
    return {
        "events": [
            {
                "id": "evt-001",
                "date": "2026-01-17",
                "day": "17",
                "month": "ENE",
                "title": "Quedada Nocturna — Puerto",
                "location": "Paseo Marítimo, Vigo",
                "time": "22:00",
                "type": "Meet",
            },
            {
                "id": "evt-002",
                "date": "2026-02-08",
                "day": "08",
                "month": "FEB",
                "title": "Ruta Invernal — Sierra",
                "location": "Ancares · Galicia",
                "time": "09:30",
                "type": "Route",
            },
            {
                "id": "evt-003",
                "date": "2026-03-15",
                "day": "15",
                "month": "MAR",
                "title": "Track Day · Cabañeros",
                "location": "Circuito de Cabañeros",
                "time": "08:00",
                "type": "Track",
            },
            {
                "id": "evt-004",
                "date": "2026-04-26",
                "day": "26",
                "month": "ABR",
                "title": "Spring Meet — Rías Baixas",
                "location": "Playa de Samil, Vigo",
                "time": "17:00",
                "type": "Meet",
            },
        ]
    }


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    if client is not None:
        client.close()
