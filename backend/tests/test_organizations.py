"""Organizations: 1.2 (the record), RUL-1 (delete takes contacts, deals and activities with it)."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select, text

from app import tables


def make(client: TestClient, **fields) -> dict:
    response = client.post("/api/organizations", json={"name": "Acme Ltd", **fields})
    assert response.status_code == 201, response.text
    return response.json()


def totals(engine: Engine) -> dict[str, int]:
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
    created = make(client, website="acme.example", industry="Retail", notes="Met at the fair.")
    assert (
        created["name"] == "Acme Ltd"
        and created["contact_count"] == 0
        and created["open_deal_count"] == 0
    )
    assert created["created_at"].endswith("Z") and created["updated_at"].endswith("Z")

    assert client.get("/api/organizations").json() == [created]
    detail = client.get(f"/api/organizations/{created['id']}").json()
    assert (
        detail["contacts"] == [] and detail["deals"] == [] and detail["notes"] == "Met at the fair."
    )

    edited = client.patch(
        f"/api/organizations/{created['id']}", json={"name": "Acme Holdings", "industry": None}
    )
    assert edited.status_code == 200
    assert edited.json()["name"] == "Acme Holdings" and edited.json()["industry"] is None
    assert edited.json()["website"] == "acme.example"  # not sent, so not touched

    assert client.delete(f"/api/organizations/{created['id']}").status_code == 204
    assert client.get(f"/api/organizations/{created['id']}").status_code == 404
    assert client.get("/api/organizations").json() == []


def test_tbl3_the_list_is_ordered_by_name_without_regard_to_case(client: TestClient):
    for name in ("beta", "Alpha", "Gamma"):
        make(client, name=name)
    assert [o["name"] for o in client.get("/api/organizations").json()] == [
        "Alpha",
        "beta",
        "Gamma",
    ]


def test_tbl9_text_is_trimmed_before_it_is_saved(client: TestClient):
    org = make(
        client,
        name="  Acme Ltd  ",
        industry="  Retail ",
        notes="  hello  ",
        website="  acme.example ",
    )
    assert (org["name"], org["industry"], org["notes"], org["website"]) == (
        "Acme Ltd",
        "Retail",
        "hello",
        "acme.example",
    )


def test_tbl9_empty_optional_text_is_saved_as_nothing(client: TestClient):
    org = make(client, industry="   ", notes="", website="")
    assert org["industry"] is None and org["notes"] is None and org["website"] is None


def test_tbl9_field_lengths(client: TestClient):
    def error(field: str, value: str) -> dict:
        response = client.post("/api/organizations", json={"name": "Acme", field: value})
        assert response.status_code == 422
        return response.json()["detail"][0]

    assert client.post("/api/organizations", json={"name": "x" * 120}).status_code == 201
    too_long_name = client.post("/api/organizations", json={"name": "x" * 121})
    assert too_long_name.status_code == 422
    assert too_long_name.json()["detail"][0]["msg"] == "Name can be up to 120 characters."

    assert (
        client.post("/api/organizations", json={"name": "A", "industry": "y" * 60}).status_code
        == 201
    )
    assert error("industry", "y" * 61)["msg"] == "Industry can be up to 60 characters."
    assert (
        client.post("/api/organizations", json={"name": "B", "notes": "n" * 5000}).status_code
        == 201
    )
    assert error("notes", "n" * 5001)["msg"] == "Notes can be up to 5,000 characters."


def test_tbl9_a_name_is_required(client: TestClient):
    for body in ({}, {"name": ""}, {"name": "    "}, {"name": None}):
        response = client.post("/api/organizations", json=body)
        assert response.status_code == 422, body
    blank = client.post("/api/organizations", json={"name": "   "}).json()["detail"][0]
    assert blank["loc"] == ["body", "name"] and blank["msg"] == "Enter a name."


def test_tbl9_website_is_checked_and_a_bare_domain_is_accepted(client: TestClient):
    for good in (
        "example.com",
        "www.example.co.uk",
        "https://example.com/about",
        "http://example.com",
        "shop.example",
    ):
        assert make(client, website=good)["website"] == good
    for bad in (
        "not a site",
        "example",
        "http://",
        "ftp://example.com",
        "exa mple.com",
        "@example.com",
    ):
        response = client.post("/api/organizations", json={"name": "Acme", "website": bad})
        assert response.status_code == 422, bad
        assert response.json()["detail"][0]["msg"] == "Enter a valid web address."


def test_tbl9_patch_saves_what_is_sent_and_leaves_the_rest(client: TestClient):
    org = make(client, website="acme.example", industry="Retail", notes="Keep me")
    url = f"/api/organizations/{org['id']}"
    assert client.patch(url, json={}).json()["notes"] == "Keep me"
    cleared = client.patch(url, json={"website": None, "notes": ""}).json()
    assert (
        cleared["website"] is None and cleared["notes"] is None and cleared["industry"] == "Retail"
    )
    assert (
        client.patch(url, json={"name": None}).status_code == 422
    )  # an explicit null is not a name
    assert client.patch(url, json={"name": "  "}).status_code == 422
    assert client.get(url).json()["name"] == "Acme Ltd"


def test_tbl9_editing_moves_updated_at_and_keeps_created_at(client: TestClient):
    org = make(client)
    edited = client.patch(f"/api/organizations/{org['id']}", json={"name": "Renamed"}).json()
    assert edited["created_at"] == org["created_at"]
    assert edited["updated_at"] >= org["updated_at"]


def test_qua6_missing_records_answer_404_with_a_plain_detail(client: TestClient):
    for call in (
        client.get("/api/organizations/9999"),
        client.patch("/api/organizations/9999", json={"name": "x"}),
        client.delete("/api/organizations/9999"),
        client.get("/api/organizations/9999/delete-impact"),
    ):
        assert call.status_code == 404
        assert call.json() == {"detail": "Organization not found"}


def test_tbl9_validation_errors_use_fastapis_422_shape(client: TestClient):
    response = client.post("/api/organizations", json={"name": 5})
    assert response.status_code == 422
    body = response.json()
    assert isinstance(body["detail"], list)
    assert {"type", "loc", "msg"} <= set(body["detail"][0])
    assert client.get("/api/organizations/abc").status_code == 422


def test_tbl5_the_list_counts_contacts_and_open_deals(seeded_client: TestClient):
    harbour = next(
        o
        for o in seeded_client.get("/api/organizations").json()
        if o["name"] == "Harbour Logistics"
    )
    # Three contacts. Fleet tracking is Won, so only Office fit-out is an open deal.
    assert harbour["contact_count"] == 3 and harbour["open_deal_count"] == 1
    everyone = seeded_client.get("/api/organizations").json()
    assert len(everyone) == 24
    assert sum(o["contact_count"] for o in everyone) == 48
    assert sum(o["open_deal_count"] for o in everyone) == 22


def test_det1_the_detail_lists_the_contacts_and_deals(seeded_client: TestClient):
    org = next(
        o
        for o in seeded_client.get("/api/organizations").json()
        if o["name"] == "Harbour Logistics"
    )
    detail = seeded_client.get(f"/api/organizations/{org['id']}").json()
    assert [c["name"] for c in detail["contacts"]] == ["Priya Nair", "Sam Lee", "Tomas Wright"]
    assert sorted(d["name"] for d in detail["deals"]) == ["Fleet tracking", "Office fit-out"]
    fleet = next(d for d in detail["deals"] if d["name"] == "Fleet tracking")
    assert (
        fleet["stage"] == "won" and fleet["value"] == 48000 and fleet["contact_name"] == "Sam Lee"
    )


# --- RUL-1 -----------------------------------------------------------------------------------------


def test_rul1_an_organization_with_nothing_under_it_has_no_impact(client: TestClient):
    org = make(client)
    assert client.get(f"/api/organizations/{org['id']}/delete-impact").json() == {
        "contacts": 0,
        "deals": 0,
        "activities": 0,
    }


def test_rul1_the_impact_equals_what_is_removed_and_nothing_else_goes(
    seeded_client: TestClient, engine: Engine
):
    organizations = seeded_client.get("/api/organizations").json()
    harbour = next(o for o in organizations if o["name"] == "Harbour Logistics")
    impact = seeded_client.get(f"/api/organizations/{harbour['id']}/delete-impact").json()
    assert impact["contacts"] == 3 and impact["deals"] == 2 and impact["activities"] >= 15

    before = totals(engine)
    assert seeded_client.delete(f"/api/organizations/{harbour['id']}").status_code == 204
    after = totals(engine)

    assert before["organizations"] - after["organizations"] == 1
    assert before["contacts"] - after["contacts"] == impact["contacts"]
    assert before["deals"] - after["deals"] == impact["deals"]
    assert before["activities"] - after["activities"] == impact["activities"]


def test_rul1_it_holds_for_every_sample_organization(seeded_client: TestClient, engine: Engine):
    for org in seeded_client.get("/api/organizations").json():
        impact = seeded_client.get(f"/api/organizations/{org['id']}/delete-impact").json()
        before = totals(engine)
        assert seeded_client.delete(f"/api/organizations/{org['id']}").status_code == 204, org[
            "name"
        ]
        after = totals(engine)
        assert (
            before["contacts"] - after["contacts"],
            before["deals"] - after["deals"],
            before["activities"] - after["activities"],
        ) == (
            impact["contacts"],
            impact["deals"],
            impact["activities"],
        ), org["name"]
    assert totals(engine) == {"organizations": 0, "contacts": 0, "deals": 0, "activities": 0}


def test_rul1_deleting_leaves_no_orphans_and_the_other_organizations_alone(
    seeded_client: TestClient, engine: Engine
):
    harbour = next(
        o
        for o in seeded_client.get("/api/organizations").json()
        if o["name"] == "Harbour Logistics"
    )
    with engine.connect() as conn:
        others_before = conn.execute(
            select(func.count())
            .select_from(tables.deals)
            .where(tables.deals.c.organization_id != harbour["id"])
        ).scalar_one()
    seeded_client.delete(f"/api/organizations/{harbour['id']}")
    with engine.connect() as conn:
        assert conn.execute(text("PRAGMA foreign_key_check")).fetchall() == []
        assert (
            conn.execute(
                select(func.count())
                .select_from(tables.deals)
                .where(tables.deals.c.organization_id != harbour["id"])
            ).scalar_one()
            == others_before
        )
        # System entries went with their deals and contacts.
        assert (
            conn.execute(
                select(func.count())
                .select_from(tables.activities)
                .where(tables.activities.c.kind.in_(("stage_move", "became_customer")))
            ).scalar_one()
            > 0
        )
        assert (
            conn.execute(
                select(func.count())
                .select_from(tables.organizations)
                .where(tables.organizations.c.id == harbour["id"])
            ).scalar_one()
            == 0
        )


def test_rul1_a_failed_delete_changes_nothing(seeded_client: TestClient, engine: Engine):
    before = totals(engine)
    assert seeded_client.delete("/api/organizations/9999").status_code == 404
    assert totals(engine) == before


def test_rul1_deleting_an_organization_leaves_no_gaps_in_the_pipeline_columns(
    seeded_client: TestClient,
):
    def columns() -> dict[str, list[tuple[int, int, int]]]:
        found: dict[str, list[tuple[int, int, int]]] = {}
        for deal in sorted(
            seeded_client.get("/api/deals").json(), key=lambda deal: (deal["position"], deal["id"])
        ):
            found.setdefault(deal["stage"], []).append(
                (deal["id"], deal["organization_id"], deal["position"])
            )
        return found

    for organization in seeded_client.get("/api/organizations").json()[:6]:
        before = columns()
        assert seeded_client.delete(f"/api/organizations/{organization['id']}").status_code == 204
        after = columns()
        for stage, cards in before.items():
            kept = [deal_id for deal_id, owner, _ in cards if owner != organization["id"]]
            assert [deal_id for deal_id, _, _ in after.get(stage, [])] == kept, stage
            assert [position for _, _, position in after.get(stage, [])] == list(
                range(len(kept))
            ), stage


def test_tbl9_web_addresses_with_a_query_a_fragment_or_other_letters_are_accepted(
    client: TestClient,
):
    for address in (
        "example.com?ref=1",
        "example.com#team",
        "münchen.de",
        "https://bücher.example/katalog?seite=2",
    ):
        assert make(client, name=address, website=address)["website"] == address
    for address in ("not a website", "example", "http://", "exa_mple.com", "example.com ?ref=1"):
        response = client.post("/api/organizations", json={"name": "Acme", "website": address})
        assert response.status_code == 422, address
