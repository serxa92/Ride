"""Unit tests for the store proxy; no network or Mongo calls are made."""
import os
from pathlib import Path
import sys

import httpx
import pytest

os.environ.pop("MONGO_URL", None)
os.environ.pop("DB_NAME", None)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import server  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


class FakeAsyncClient:
    def __init__(self, response=None, error=None, calls=None, **kwargs):
        self.response = response
        self.error = error
        self.calls = calls if calls is not None else []
        self.timeout = kwargs.get("timeout")

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, traceback):
        return False

    async def request(self, method, url, **kwargs):
        self.calls.append({"method": method, "url": url, **kwargs, "timeout": self.timeout})
        if self.error:
            raise self.error
        return self.response


@pytest.fixture
def client():
    with TestClient(server.app) as test_client:
        yield test_client


@pytest.fixture
def mock_store(monkeypatch):
    calls = []

    def install(*, status=200, body=None, error=None):
        response = None if error else httpx.Response(status, json=body if body is not None else {})
        monkeypatch.setattr(
            server.httpx,
            "AsyncClient",
            lambda **kwargs: FakeAsyncClient(response=response, error=error, calls=calls, **kwargs),
        )
        return calls

    monkeypatch.setenv("MERCHAN_RIDE_BASE_URL", "https://store.example/")
    return install


def valid_order():
    return {
        "firstName": "Ana",
        "lastName": "García",
        "phone": "+34 600 123 123",
        "instagram": "@ana",
        "note": "Entregar por la tarde",
        "items": [{"variantId": "variant_01", "quantity": 2}],
    }


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("get", "/api/status", None),
        ("post", "/api/status", {"client_name": "test"}),
        ("get", "/api/join", None),
        (
            "post",
            "/api/join",
            {"name": "Test", "email": "test@example.com", "car": "Test car"},
        ),
    ],
)
def test_mongo_endpoints_return_503_when_unconfigured(client, method, path, payload):
    response = getattr(client, method)(path, json=payload) if payload is not None else getattr(client, method)(path)

    assert response.status_code == 503
    assert response.json() == {"detail": "La base de datos no está disponible."}


def test_list_products_proxies_public_endpoint(client, mock_store):
    calls = mock_store(body={"products": [{"id": "product-1"}]})

    response = client.get("/api/store/products")

    assert response.status_code == 200
    assert response.json() == {"products": [{"id": "product-1"}]}
    assert calls == [{
        "method": "GET",
        "url": "https://store.example/api/public/products",
        "json": None,
        "headers": None,
        "timeout": 10.0,
    }]


def test_product_detail_uses_validated_path(client, mock_store):
    calls = mock_store(body={"id": "product_1.v2"})

    response = client.get("/api/store/products/product_1.v2")

    assert response.status_code == 200
    assert calls[0]["url"] == "https://store.example/api/public/products/product_1.v2"


@pytest.mark.parametrize("product_id", ["bad$id", "-starts-with-dash", "contains space"])
def test_product_detail_rejects_unsafe_ids(client, mock_store, product_id):
    calls = mock_store()

    response = client.get(f"/api/store/products/{product_id}")

    assert response.status_code == 422
    assert calls == []


def test_order_forwards_canonical_body_and_idempotency_key(client, mock_store, monkeypatch):
    monkeypatch.setenv("MERCHAN_RIDE_TIMEOUT_SECONDS", "4.5")
    calls = mock_store(status=201, body={"id": "order-1"})
    payload = valid_order()

    response = client.post(
        "/api/store/orders",
        json=payload,
        headers={"Idempotency-Key": "order-key-123"},
    )

    assert response.status_code == 201
    assert response.json() == {"id": "order-1"}
    assert calls[0]["method"] == "POST"
    assert calls[0]["url"] == "https://store.example/api/public/orders"
    assert calls[0]["json"] == payload
    assert calls[0]["headers"] == {
        "Content-Type": "application/json",
        "Idempotency-Key": "order-key-123",
    }
    assert calls[0]["timeout"] == 4.5


@pytest.mark.parametrize(
    "change",
    [
        {"firstName": ""},
        {"items": []},
        {"items": [{"variantId": "variant_01", "quantity": 0}]},
        {"items": [{"variantId": "variant_01", "quantity": 1, "price": 1}]},
        {"price": 99},
    ],
)
def test_order_validation_rejects_invalid_or_priced_payloads(client, mock_store, change):
    calls = mock_store()
    payload = valid_order()
    payload.update(change)

    response = client.post(
        "/api/store/orders",
        json=payload,
        headers={"Idempotency-Key": "order-key-123"},
    )

    assert response.status_code == 422
    assert calls == []


def test_order_retry_forwards_the_same_idempotency_key(client, mock_store):
    calls = mock_store(status=201, body={"id": "order-1"})
    payload = valid_order()

    for _ in range(2):
        response = client.post(
            "/api/store/orders",
            json=payload,
            headers={"Idempotency-Key": "same-logical-order-key"},
        )
        assert response.status_code == 201

    assert [call["headers"]["Idempotency-Key"] for call in calls] == [
        "same-logical-order-key",
        "same-logical-order-key",
    ]


def test_order_requires_valid_idempotency_key(client, mock_store):
    calls = mock_store()

    missing = client.post("/api/store/orders", json=valid_order())
    invalid = client.post(
        "/api/store/orders",
        json=valid_order(),
        headers={"Idempotency-Key": "short"},
    )

    assert missing.status_code == 422
    assert invalid.status_code == 422
    assert calls == []


def test_order_requires_json_content_type(client, mock_store):
    calls = mock_store()

    response = client.post(
        "/api/store/orders",
        content="{}",
        headers={"Content-Type": "text/plain", "Idempotency-Key": "order-key-123"},
    )

    assert response.status_code == 422
    assert calls == []


def test_missing_store_url_does_not_break_other_endpoints(client, monkeypatch):
    monkeypatch.delenv("MERCHAN_RIDE_BASE_URL", raising=False)

    root_response = client.get("/api/")
    store_response = client.get("/api/store/products")

    assert root_response.status_code == 200
    assert store_response.status_code == 503
    assert store_response.json() == {"detail": "La tienda no está disponible."}


def test_timeout_is_sanitized_as_504(client, mock_store):
    mock_store(error=httpx.TimeoutException("upstream timeout"))

    response = client.get("/api/store/products")

    assert response.status_code == 504
    assert response.json() == {"detail": "La tienda tardó demasiado en responder."}


@pytest.mark.parametrize("status", [401, 403, 500, 503])
def test_unavailable_or_auth_upstream_is_503(client, mock_store, status):
    mock_store(status=status, body={"detail": "sensitive upstream detail"})

    response = client.get("/api/store/products")

    assert response.status_code == 503
    assert response.json() == {"detail": "La tienda no está disponible."}


def test_missing_product_is_preserved_as_sanitized_404(client, mock_store):
    mock_store(status=404, body={"detail": "internal product lookup detail"})

    response = client.get("/api/store/products/not-found")

    assert response.status_code == 404
    assert response.json() == {"detail": "Producto no encontrado."}


@pytest.mark.parametrize(
    ("upstream_body", "expected_detail"),
    [
        ({"code": "OUT_OF_STOCK"}, "Stock insuficiente para uno o más artículos."),
        ({"message": "duplicate idempotency key"}, "Ya existe un pedido para esta clave de idempotencia."),
        ({"detail": "customer@example.com conflict"}, "La solicitud entra en conflicto con el estado actual."),
    ],
)
def test_conflicts_preserve_only_safe_useful_detail(client, mock_store, upstream_body, expected_detail):
    mock_store(status=409, body=upstream_body)

    response = client.post(
        "/api/store/orders",
        json=valid_order(),
        headers={"Idempotency-Key": "order-key-123"},
    )

    assert response.status_code == 409
    assert response.json() == {"detail": expected_detail}


@pytest.mark.parametrize("status", [400, 422])
def test_order_stock_validation_is_exposed_as_safe_conflict(client, mock_store, status):
    mock_store(status=status, body={"code": "OUT_OF_STOCK"})

    response = client.post(
        "/api/store/orders",
        json=valid_order(),
        headers={"Idempotency-Key": "order-key-123"},
    )

    assert response.status_code == 409
    assert response.json() == {"detail": "Stock insuficiente para uno o más artículos."}


def test_other_upstream_errors_are_controlled_502(client, mock_store):
    mock_store(status=422, body={"detail": "upstream internals"})

    response = client.get("/api/store/products")

    assert response.status_code == 502
    assert response.json() == {"detail": "La tienda no pudo procesar la solicitud."}
