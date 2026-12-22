"""Contacts: 1.2 (the record), RUL-3 (delete), RUL-9 (organization change), RUL-6 (make_customer)."""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select, text

from app import tables
from app.contacts import service as contacts_service
from tests.conftest import SAM, fastapi_app

NOW = datetime(2026, 6, 15, 9, 30, tzinfo=UTC)


def make_org(client: TestClient, name: str = "Acme Ltd") -> dict:
    response = client.post("/api/organizations", json={"name": name})
    assert response.status_code == 201, response.text
    return response.json()


def make(client: TestClient, organization_id: int, **fields) -> dict:
    response = client.post(
        "/api/contacts", json={"name": "Ana Silva", "organization_id": organization_id, **fields}
    )
    assert response.status_code == 201, response.text
    return response.json()


def problems(response) -> dict[str, str]:
    """The 422 body as {field: message}."""
    assert response.status_code == 422, response.text
    return {item["loc"][-1]: item["msg"] for item in response.json()["detail"]}


def find(client: TestClient, name: str) -> dict:
    return next(c for c in client.get("/api/contacts").json() if c["name"] == name)


def counts(engine: Engine) -> dict[str, int]:
    with engine.connect() as conn:
        return {
            name: conn.execute(select(func.count()).select_from(table)).scalar_one()
            for name, table in (
                ("organizations", tables.organizations),
                ("contacts", tables.contacts),
                ("deals", tables.deals),
                ("activities", tables.activities),
            )
        }


# --- 1.2: create, read, edit, delete -------------------------------------------------------------


def test_tbl9_create_read_edit_and_delete(client: TestClient):
    org = make_org(client)
    created = make(
        client, org["id"], job_title="Buyer", email="ana@acme.example", phone="+44 20 7946 0000"
    )
    assert created["organization_name"] == "Acme Ltd" and created["job_title"] == "Buyer"
    assert created["created_at"].endswith("Z")

    assert client.get("/api/contacts").json() == [created]
    detail = client.get(f"/api/contacts/{created['id']}").json()
    assert detail["deals"] == [] and detail["email"] == "ana@acme.example"

    edited = client.patch(
        f"/api/contacts/{created['id']}", json={"name": "Ana Silva-Jones", "job_title": None}
    )
    assert edited.status_code == 200
    assert edited.json()["name"] == "Ana Silva-Jones" and edited.json()["job_title"] is None
    assert edited.json()["email"] == "ana@acme.example"  # not sent, so not touched

    assert client.delete(f"/api/contacts/{created['id']}").status_code == 204
    assert client.get(f"/api/contacts/{created['id']}").status_code == 404
    assert client.get("/api/contacts").json() == []


def test_tbl9_a_new_contact_starts_as_a_lead_and_the_status_can_be_chosen(client: TestClient):
    org = make_org(client)
    assert make(client, org["id"])["status"] == "lead"
    assert make(client, org["id"], name="Bo", status="customer")["status"] == "customer"
    edited = client.patch(f"/api/contacts/{find(client, 'Bo')['id']}", json={"status": "qualified"})
    assert edited.json()["status"] == "qualified"


def test_tbl3_the_list_names_the_organization_and_is_ordered_by_name_without_regard_to_case(
    client: TestClient,
):
    first, second = make_org(client, "First Co"), make_org(client, "Second Co")
    make(client, second["id"], name="beta")
    make(client, first["id"], name="Alpha")
    listed = client.get("/api/contacts").json()
    assert [(c["name"], c["organization_name"]) for c in listed] == [
        ("Alpha", "First Co"),
        ("beta", "Second Co"),
    ]


def test_tbl9_text_is_trimmed_and_empty_optional_text_is_saved_as_nothing(client: TestClient):
    org = make_org(client)
    contact = make(
        client,
        org["id"],
        name="  Ana Silva  ",
        job_title="  Buyer ",
        email="  ana@acme.example ",
        phone="   ",
    )
    assert (contact["name"], contact["job_title"], contact["email"], contact["phone"]) == (
        "Ana Silva",
        "Buyer",
        "ana@acme.example",
        None,
    )


def test_tbl9_the_organization_must_exist(client: TestClient):
    org = make_org(client)
    assert problems(
        client.post("/api/contacts", json={"name": "Ana", "organization_id": 9999})
    ) == {"organization_id": "Choose an organization."}
    assert problems(client.post("/api/contacts", json={"name": "Ana"})) == {
        "organization_id": "Choose an organization."
    }
    assert problems(
        client.post("/api/contacts", json={"name": "Ana", "organization_id": None})
    ) == {"organization_id": "Choose an organization."}
    contact = make(client, org["id"])
    assert problems(
        client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": 9999})
    ) == {"organization_id": "Choose an organization."}


def test_tbl9_each_field_gives_the_spec_message(client: TestClient):
    org = make_org(client)
    body = {"name": "Ana", "organization_id": org["id"]}
    assert problems(client.post("/api/contacts", json={**body, "name": "   "})) == {
        "name": "Enter a name."
    }
    assert problems(client.post("/api/contacts", json={**body, "name": "a" * 121})) == {
        "name": "Name can be up to 120 characters."
    }
    assert client.post("/api/contacts", json={**body, "name": "a" * 120}).status_code == 201
    assert problems(client.post("/api/contacts", json={**body, "job_title": "a" * 81})) == {
        "job_title": "Job title can be up to 80 characters."
    }
    assert problems(client.post("/api/contacts", json={**body, "email": "not an email"})) == {
        "email": "Enter a valid email address."
    }
    assert problems(client.post("/api/contacts", json={**body, "email": "ana@nowhere"})) == {
        "email": "Enter a valid email address."
    }
    assert problems(client.post("/api/contacts", json={**body, "phone": "1" * 41})) == {
        "phone": "Phone can be up to 40 characters."
    }
    assert (
        client.post("/api/contacts", json={**body, "phone": "(0) 20 7946 0000 ext. 5"}).status_code
        == 201
    )
    assert problems(client.post("/api/contacts", json={**body, "status": "hot"})) == {
        "status": "Choose a status."
    }


def test_qua6_missing_contacts_answer_404_with_a_plain_detail(client: TestClient):
    for response in (
        client.get("/api/contacts/9999"),
        client.patch("/api/contacts/9999", json={"name": "x"}),
        client.delete("/api/contacts/9999"),
        client.get("/api/contacts/9999/delete-impact"),
    ):
        assert response.status_code == 404 and response.json() == {"detail": "Contact not found"}


def test_det2_the_detail_lists_the_deals_where_the_contact_is_the_main_contact(
    seeded_client: TestClient,
):
    sam = find(seeded_client, "Sam Lee")
    detail = seeded_client.get(f"/api/contacts/{sam['id']}").json()
    assert sam["organization_name"] == "Harbour Logistics"
    assert sorted(d["name"] for d in detail["deals"]) == ["Fleet tracking", "Office fit-out"]
    fleet = next(d for d in detail["deals"] if d["name"] == "Fleet tracking")
    assert fleet["stage"] == "won" and fleet["value"] == 48000


# --- RUL-9: a main contact can't change organization ---------------------------------------------


def test_rul9_a_contact_without_deals_can_change_organization(client: TestClient):
    first, second = make_org(client, "First Co"), make_org(client, "Second Co")
    contact = make(client, first["id"])
    moved = client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": second["id"]})
    assert moved.status_code == 200
    assert (
        moved.json()["organization_id"] == second["id"]
        and moved.json()["organization_name"] == "Second Co"
    )


def test_rul9_a_main_contact_cannot_change_organization_and_the_answer_names_the_deals(
    seeded_client: TestClient,
):
    sam = find(seeded_client, "Sam Lee")
    other = next(
        o
        for o in seeded_client.get("/api/organizations").json()
        if o["id"] != sam["organization_id"]
    )

    refused = seeded_client.patch(
        f"/api/contacts/{sam['id']}", json={"organization_id": other["id"], "job_title": "Changed"}
    )
    assert refused.status_code == 409
    body = refused.json()
    assert (
        body["detail"]
        == "Sam Lee is the main contact on 2 deals. Change the main contact on those deals first."
    )
    assert [d["name"] for d in body["deals"]] == ["Fleet tracking", "Office fit-out"]

    # Nothing was saved, not even the other field that came with it.
    again = find(seeded_client, "Sam Lee")
    assert (
        again["organization_id"] == sam["organization_id"]
        and again["job_title"] == sam["job_title"]
    )


def test_rul9_the_message_is_singular_for_one_deal(seeded_client: TestClient, engine: Engine):
    with engine.connect() as conn:
        rows = (
            conn.execute(
                select(tables.deals.c.contact_id)
                .group_by(tables.deals.c.contact_id)
                .having(func.count() == 1)
            )
            .scalars()
            .all()
        )
    contact = seeded_client.get(f"/api/contacts/{rows[0]}").json()
    other = next(
        o
        for o in seeded_client.get("/api/organizations").json()
        if o["id"] != contact["organization_id"]
    )
    body = seeded_client.patch(
        f"/api/contacts/{contact['id']}", json={"organization_id": other["id"]}
    ).json()
    assert (
        body["detail"]
        == f"{contact['name']} is the main contact on 1 deal. Change the main contact on that deal first."
    )


def test_rul9_other_edits_and_the_same_organization_are_allowed_for_a_main_contact(
    seeded_client: TestClient,
):
    sam = find(seeded_client, "Sam Lee")
    saved = seeded_client.patch(
        f"/api/contacts/{sam['id']}",
        json={
            "organization_id": sam["organization_id"],
            "job_title": "Head of Operations",
            "status": "customer",
        },
    )
    assert saved.status_code == 200 and saved.json()["job_title"] == "Head of Operations"


def test_rul9_a_contact_who_is_not_a_main_contact_can_change_organization_in_the_sample_data(
    seeded_client: TestClient, engine: Engine
):
    with engine.connect() as conn:
        free = (
            conn.execute(
                select(tables.contacts.c.id).where(
                    tables.contacts.c.id.not_in(select(tables.deals.c.contact_id))
                )
            )
            .scalars()
            .all()
        )
    assert free, "The sample data has contacts who are not a main contact"
    contact = seeded_client.get(f"/api/contacts/{free[0]}").json()
    other = next(
        o
        for o in seeded_client.get("/api/organizations").json()
        if o["id"] != contact["organization_id"]
    )
    assert (
        seeded_client.patch(
            f"/api/contacts/{contact['id']}", json={"organization_id": other["id"]}
        ).status_code
        == 200
    )


# --- RUL-3: delete -------------------------------------------------------------------------------


def test_rul3_a_main_contact_cannot_be_deleted_and_the_answer_names_the_deals(
    seeded_client: TestClient, engine: Engine
):
    sam = find(seeded_client, "Sam Lee")
    before = counts(engine)

    refused = seeded_client.delete(f"/api/contacts/{sam['id']}")
    assert refused.status_code == 409
    body = refused.json()
    assert (
        body["detail"]
        == "Sam Lee is the main contact on 2 deals: Fleet tracking, Office fit-out. Change the main contact on those deals first."
    )
    assert [d["name"] for d in body["deals"]] == ["Fleet tracking", "Office fit-out"]
    assert counts(engine) == before  # nothing went, not even the activities


def test_rul3_the_impact_names_the_blocking_deals(seeded_client: TestClient):
    sam = find(seeded_client, "Sam Lee")
    impact = seeded_client.get(f"/api/contacts/{sam['id']}/delete-impact").json()
    assert [d["name"] for d in impact["blocking_deals"]] == ["Fleet tracking", "Office fit-out"]
    assert all(set(d) == {"id", "name"} for d in impact["blocking_deals"])
    assert impact["activities"] >= 1


def test_rul3_deleting_a_contact_deletes_their_activities_and_system_entries_only(
    seeded_client: TestClient, engine: Engine
):
    with engine.connect() as conn:
        free = conn.execute(
            select(tables.contacts.c.id, tables.contacts.c.name)
            .where(tables.contacts.c.id.not_in(select(tables.deals.c.contact_id)))
            .where(tables.contacts.c.id.in_(select(tables.activities.c.contact_id)))
        ).first()
    assert free is not None, "The sample data has a contact with activities and no deals"
    impact = seeded_client.get(f"/api/contacts/{free.id}/delete-impact").json()
    assert impact["blocking_deals"] == [] and impact["activities"] > 0

    before = counts(engine)
    assert seeded_client.delete(f"/api/contacts/{free.id}").status_code == 204
    after = counts(engine)

    assert before["contacts"] - after["contacts"] == 1
    assert before["activities"] - after["activities"] == impact["activities"]
    assert before["deals"] == after["deals"] and before["organizations"] == after["organizations"]
    with engine.connect() as conn:
        assert conn.execute(text("PRAGMA foreign_key_check")).fetchall() == []


def test_rul3_a_customer_contact_loses_their_became_customer_entry_too(
    seeded_client: TestClient, engine: Engine
):
    with engine.connect() as conn:
        # A customer with no deals of their own, so the delete is allowed.
        row = conn.execute(
            select(tables.activities.c.contact_id)
            .where(tables.activities.c.kind == "became_customer")
            .where(tables.activities.c.contact_id.not_in(select(tables.deals.c.contact_id)))
        ).first()
    if row is None:
        # Every customer in the sample data is still a main contact, so build the case.
        org = make_org(seeded_client, "Case Co")
        contact = make(seeded_client, org["id"], name="Case Contact")
        with engine.begin() as conn:
            assert contacts_service.make_customer(conn, contact["id"], "A deal", NOW, SAM)
        contact_id = contact["id"]
    else:
        contact_id = row.contact_id
    assert seeded_client.delete(f"/api/contacts/{contact_id}").status_code == 204
    with engine.connect() as conn:
        left = conn.execute(
            select(func.count())
            .select_from(tables.activities)
            .where(tables.activities.c.contact_id == contact_id)
        ).scalar_one()
    assert left == 0


def test_rul3_a_contact_is_deletable_once_the_deals_have_another_main_contact(
    seeded_client: TestClient, engine: Engine
):
    sam = find(seeded_client, "Sam Lee")
    priya = find(seeded_client, "Priya Nair")  # works at the same organization
    assert priya["organization_id"] == sam["organization_id"]
    with engine.begin() as conn:  # the deals API comes in a later phase, so move them directly
        conn.execute(
            tables.deals.update()
            .where(tables.deals.c.contact_id == sam["id"])
            .values(contact_id=priya["id"])
        )
    assert (
        seeded_client.get(f"/api/contacts/{sam['id']}/delete-impact").json()["blocking_deals"] == []
    )
    assert seeded_client.delete(f"/api/contacts/{sam['id']}").status_code == 204


# --- RUL-6: make_customer ------------------------------------------------------------------------


def test_rul6_make_customer_changes_the_status_once_and_adds_one_entry(client: TestClient):
    org = make_org(client)
    contact = make(client, org["id"], name="Sam")
    engine = fastapi_app(client).state.engine

    with engine.begin() as conn:
        assert (
            contacts_service.make_customer(conn, contact["id"], "Fleet tracking", NOW, SAM) is True
        )
    assert client.get(f"/api/contacts/{contact['id']}").json()["status"] == "customer"

    with engine.begin() as conn:
        assert contacts_service.make_customer(conn, contact["id"], "Second deal", NOW, SAM) is False

    with engine.connect() as conn:
        entries = conn.execute(
            select(tables.activities).where(tables.activities.c.contact_id == contact["id"])
        ).all()
    assert len(entries) == 1
    assert (
        entries[0].kind == "became_customer"
        and entries[0].description == "Became a customer when Fleet tracking was won"
    )
    assert entries[0].occurred_at == datetime(2026, 6, 15, 9, 30)


def test_rul6_make_customer_leaves_an_existing_customer_without_an_entry(client: TestClient):
    org = make_org(client)
    contact = make(client, org["id"], status="customer")
    with fastapi_app(client).state.engine.begin() as conn:
        assert (
            contacts_service.make_customer(conn, contact["id"], "Fleet tracking", NOW, SAM) is False
        )
        assert conn.execute(select(func.count()).select_from(tables.activities)).scalar_one() == 0
