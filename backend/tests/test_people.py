"""AUTH-8, AUTH-9 and SEED-9: who added and last changed each record."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select

from app import tables
from test_deals import make_contact, make_deal, make_org, setup
from tests.conftest import SAM, api_client, fastapi_app

PRIYA = "priya.shah@example.com"
BOTH = (SAM, SAM)
CHANGED_BY_PRIYA = (SAM, PRIYA)


@pytest.fixture
def priya(client: TestClient) -> TestClient:
    """A second person, on the same app and data as `client`, who is Sam."""
    return api_client(fastapi_app(client), PRIYA)


@pytest.fixture
def engine(client: TestClient) -> Engine:
    return fastapi_app(client).state.engine


def who(engine: Engine, table, row_id: int) -> tuple[str, str]:
    """`(created_by, updated_by)` as stored."""
    with engine.connect() as conn:
        row = conn.execute(select(table).where(table.c.id == row_id)).one()
    return row.created_by, row.updated_by


def system_entries(engine: Engine, kind: str) -> list[tuple[str, str]]:
    table = tables.activities
    with engine.connect() as conn:
        rows = conn.execute(select(table).where(table.c.kind == kind).order_by(table.c.id))
        return [(row.created_by, row.updated_by) for row in rows]


def log(client: TestClient, contact_id: int, **fields) -> dict:
    body = {"kind": "call", "description": "Rang", **fields}
    response = client.post(f"/api/contacts/{contact_id}/activities", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def test_auth8_a_new_record_is_added_and_changed_by_the_person(client: TestClient, engine: Engine):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    entry = log(client, contact["id"])
    for table, record in (
        (tables.organizations, org),
        (tables.contacts, contact),
        (tables.deals, deal),
        (tables.activities, entry),
    ):
        assert who(engine, table, record["id"]) == BOTH
        assert record["added_by"] == "Sam Lee"


def test_auth8_an_edit_by_someone_else_keeps_who_added_it(
    client: TestClient, priya: TestClient, engine: Engine
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    entry = log(client, contact["id"])
    for path, table, record, change in (
        ("organizations", tables.organizations, org, {"notes": "Met them"}),
        ("contacts", tables.contacts, contact, {"phone": "123"}),
        ("deals", tables.deals, deal, {"value": 5}),
        ("activities", tables.activities, entry, {"description": "Rang twice"}),
    ):
        changed = priya.patch(f"/api/{path}/{record['id']}", json=change)
        assert changed.status_code == 200, changed.text
        assert changed.json()["added_by"] == "Sam Lee"
        assert who(engine, table, record["id"]) == CHANGED_BY_PRIYA


def test_auth8_a_stage_change_in_the_form_belongs_to_the_person_who_made_it(
    client: TestClient, priya: TestClient, engine: Engine
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    assert priya.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal"}).status_code == 200
    assert who(engine, tables.deals, deal["id"]) == CHANGED_BY_PRIYA
    assert system_entries(engine, "stage_move") == [(PRIYA, PRIYA)]


def test_auth8_a_move_to_won_and_the_new_customer_belong_to_the_person_who_dragged(
    client: TestClient, priya: TestClient, engine: Engine
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    moved = priya.post(f"/api/deals/{deal['id']}/move", json={"stage": "won", "index": 0}).json()
    assert moved["became_customer"] is True and moved["deal"]["added_by"] == "Sam Lee"
    assert who(engine, tables.deals, deal["id"]) == CHANGED_BY_PRIYA
    assert who(engine, tables.contacts, contact["id"]) == CHANGED_BY_PRIYA
    assert system_entries(engine, "stage_move") == [(PRIYA, PRIYA)]
    assert system_entries(engine, "became_customer") == [(PRIYA, PRIYA)]


def test_auth8_a_deal_created_at_won_gives_its_entries_to_its_creator(
    client: TestClient, engine: Engine
):
    org, contact = setup(client)
    make_deal(client, org["id"], contact["id"], stage="won")
    assert system_entries(engine, "stage_move") == [(SAM, SAM)]
    assert system_entries(engine, "became_customer") == [(SAM, SAM)]


def test_auth8_a_new_place_in_the_same_column_is_not_a_change(
    client: TestClient, priya: TestClient, engine: Engine
):
    org, contact = setup(client)
    first = make_deal(client, org["id"], contact["id"], name="First")
    second = make_deal(client, org["id"], contact["id"], name="Second")
    response = priya.post(f"/api/deals/{first['id']}/move", json={"stage": "new", "index": 0})
    assert response.json()["deal"]["position"] == 0
    assert who(engine, tables.deals, first["id"]) == BOTH
    assert who(engine, tables.deals, second["id"]) == BOTH


def test_auth8_deleting_another_organization_changes_nobody_elses_records(
    client: TestClient, priya: TestClient, engine: Engine
):
    org, contact = setup(client)
    kept = make_deal(client, org["id"], contact["id"], name="Kept")
    other = make_org(client, "Other Ltd")
    ben = make_contact(client, other["id"], "Ben")
    make_deal(client, other["id"], ben["id"], name="Gone")
    assert priya.delete(f"/api/organizations/{other['id']}").status_code == 204
    assert who(engine, tables.deals, kept["id"]) == BOTH


def test_auth8_ticking_done_is_a_change(client: TestClient, priya: TestClient, engine: Engine):
    _, contact = setup(client)
    entry = log(client, contact["id"], follow_up_date="2026-06-20")
    assert priya.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": True}).is_success
    assert who(engine, tables.activities, entry["id"]) == CHANGED_BY_PRIYA


def test_auth8_a_name_sent_in_the_body_is_ignored(client: TestClient, engine: Engine):
    claim = {"created_by": PRIYA, "updated_by": PRIYA, "added_by": "Priya Shah"}
    org = client.post("/api/organizations", json={"name": "Acme", **claim}).json()
    contact = client.post(
        "/api/contacts", json={"name": "Ana", "organization_id": org["id"], **claim}
    ).json()
    deal = make_deal(client, org["id"], contact["id"], **claim)
    for path, table, record in (
        ("organizations", tables.organizations, org),
        ("contacts", tables.contacts, contact),
        ("deals", tables.deals, deal),
    ):
        assert client.patch(f"/api/{path}/{record['id']}", json=claim).is_success
        assert who(engine, table, record["id"]) == BOTH
    # An activity takes no field it doesn't know, so the claim is refused outright.
    body = {"kind": "note", "description": "x", **claim}
    assert client.post(f"/api/contacts/{contact['id']}/activities", json=body).status_code == 422


def test_auth9_lists_record_pages_timelines_and_the_dashboard_say_who_added_it(
    client: TestClient, priya: TestClient
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    log(priya, contact["id"], follow_up_date="2026-06-16")

    for path in ("organizations", "contacts", "deals"):
        assert [row["added_by"] for row in client.get(f"/api/{path}").json()] == ["Sam Lee"]
    for path, record in (("organizations", org), ("contacts", contact), ("deals", deal)):
        assert client.get(f"/api/{path}/{record['id']}").json()["added_by"] == "Sam Lee"
    [entry] = client.get(f"/api/contacts/{contact['id']}/timeline").json()
    assert entry["added_by"] == "Priya Shah" and entry["created_at"].endswith("Z")
    dashboard = client.get("/api/dashboard").json()
    for rows in (dashboard["followups"], dashboard["recent"]):
        assert [(row["added_by"], row["created_at"]) for row in rows] == [
            ("Priya Shah", entry["created_at"])
        ]


def test_seed9_the_sample_records_and_entries_say_sample_data(seeded_client: TestClient):
    get = seeded_client.get
    for path in ("organizations", "contacts", "deals"):
        assert {row["added_by"] for row in get(f"/api/{path}").json()} == {"Sample data"}
    assert {entry["added_by"] for entry in get("/api/deals/1/timeline").json()} == {"Sample data"}
    dashboard = get("/api/dashboard").json()
    assert {row["added_by"] for row in dashboard["recent"]} == {"Sample data"}
    assert {row["added_by"] for row in dashboard["followups"]} == {"Sample data"}
