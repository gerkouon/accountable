"""Deals: 1.2 (the record), RUL-2 (delete), RUL-6 and RUL-7 (the stage rule), RUL-9, and calls 5 to 7."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select, text

from app import tables
from tests.conftest import fastapi_app

TODAY = "2026-06-15"


def make_org(client: TestClient, name: str = "Acme Ltd") -> dict:
    response = client.post("/api/organizations", json={"name": name})
    assert response.status_code == 201, response.text
    return response.json()


def make_contact(
    client: TestClient, organization_id: int, name: str = "Ana Silva", **fields
) -> dict:
    response = client.post(
        "/api/contacts", json={"name": name, "organization_id": organization_id, **fields}
    )
    assert response.status_code == 201, response.text
    return response.json()


def make_deal(client: TestClient, organization_id: int, contact_id: int, **fields) -> dict:
    body = {
        "name": "Fleet tracking",
        "organization_id": organization_id,
        "contact_id": contact_id,
        "value": 48000,
        **fields,
    }
    response = client.post("/api/deals", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def setup(client: TestClient) -> tuple[dict, dict]:
    org = make_org(client)
    return org, make_contact(client, org["id"])


def problems(response) -> dict[str, str]:
    assert response.status_code == 422, response.text
    return {item["loc"][-1]: item["msg"] for item in response.json()["detail"]}


def entries(engine: Engine, **where) -> list:
    query = select(tables.activities).order_by(tables.activities.c.id)
    for key, value in where.items():
        query = query.where(tables.activities.c[key] == value)
    with engine.connect() as conn:
        return list(conn.execute(query))


def status_of(client: TestClient, contact_id: int) -> str:
    return client.get(f"/api/contacts/{contact_id}").json()["status"]


# --- 1.2: create, read, edit, delete -------------------------------------------------------------


def test_tbl9_create_read_edit_and_delete(client: TestClient):
    org, contact = setup(client)
    created = make_deal(client, org["id"], contact["id"], close_date="2026-09-30")
    assert (
        created["name"] == "Fleet tracking"
        and created["stage"] == "new"
        and created["value"] == 48000
    )
    assert created["organization_name"] == "Acme Ltd" and created["contact_name"] == "Ana Silva"
    assert (
        created["probability"] == 5
        and created["close_date"] == "2026-09-30"
        and created["position"] == 0
    )
    assert created["created_at"].endswith("Z")

    assert client.get("/api/deals").json() == [created]
    assert client.get(f"/api/deals/{created['id']}").json() == created

    edited = client.patch(
        f"/api/deals/{created['id']}", json={"name": "Fleet tracking, phase 2", "value": 52000}
    )
    assert edited.status_code == 200
    assert edited.json()["name"] == "Fleet tracking, phase 2" and edited.json()["value"] == 52000
    assert edited.json()["close_date"] == "2026-09-30"  # not sent, so not touched

    assert client.delete(f"/api/deals/{created['id']}").status_code == 204
    assert client.get(f"/api/deals/{created['id']}").status_code == 404
    assert client.get("/api/deals").json() == []


def test_tbl3_the_list_is_ordered_by_close_date_with_no_date_last(client: TestClient):
    org, contact = setup(client)
    make_deal(client, org["id"], contact["id"], name="Later", close_date="2026-12-01")
    make_deal(client, org["id"], contact["id"], name="Undated")
    make_deal(client, org["id"], contact["id"], name="Sooner", close_date="2026-07-01")
    assert [d["name"] for d in client.get("/api/deals").json()] == ["Sooner", "Later", "Undated"]


def test_tbl9_each_field_gives_its_message(client: TestClient):
    org, contact = setup(client)
    body = {"name": "Deal", "organization_id": org["id"], "contact_id": contact["id"], "value": 100}
    assert problems(client.post("/api/deals", json={**body, "name": "  "})) == {
        "name": "Enter a name."
    }
    assert problems(client.post("/api/deals", json={**body, "name": "a" * 141})) == {
        "name": "Name can be up to 140 characters."
    }
    assert client.post("/api/deals", json={**body, "name": "a" * 140}).status_code == 201
    assert problems(client.post("/api/deals", json={**body, "stage": "hot"})) == {
        "stage": "Choose a stage."
    }
    assert problems(client.post("/api/deals", json={**body, "value": -1})) == {
        "value": "Enter a value of 0 or more."
    }
    assert problems(client.post("/api/deals", json={**body, "value": 1_000_000_001})) == {
        "value": "Value can be up to USD 1,000,000,000."
    }
    assert client.post("/api/deals", json={**body, "value": 1_000_000_000}).status_code == 201
    assert client.post("/api/deals", json={**body, "value": 0}).status_code == 201
    assert problems(client.post("/api/deals", json={**body, "value": 12.5})) == {
        "value": "Enter a whole number of dollars."
    }
    assert problems(client.post("/api/deals", json={**body, "probability": 101})) == {
        "probability": "Enter a probability from 0 to 100."
    }
    assert problems(client.post("/api/deals", json={**body, "probability": -1})) == {
        "probability": "Enter a probability from 0 to 100."
    }
    assert client.post("/api/deals", json={**body, "probability": 0}).status_code == 201
    assert client.post("/api/deals", json={**body, "probability": 100}).status_code == 201


def test_tbl9_the_required_links_and_value_must_be_given(client: TestClient):
    _, contact = setup(client)
    assert problems(client.post("/api/deals", json={"name": "Deal"})) == {
        "organization_id": "Choose an organization.",
        "contact_id": "Choose a main contact.",
        "value": "Enter a value of 0 or more.",
    }
    body = {"name": "Deal", "organization_id": 9999, "contact_id": contact["id"], "value": 1}
    assert problems(client.post("/api/deals", json=body)) == {
        "organization_id": "Choose an organization."
    }


def test_rul9_the_main_contact_must_work_at_the_deals_organization(client: TestClient):
    org, _ = setup(client)
    other = make_org(client, "Other Co")
    stranger = make_contact(client, other["id"], "Stranger")
    body = {"name": "Deal", "organization_id": org["id"], "value": 1}
    expected = {"contact_id": "Choose a contact who works at this organization."}
    assert (
        problems(client.post("/api/deals", json={**body, "contact_id": stranger["id"]})) == expected
    )
    assert problems(client.post("/api/deals", json={**body, "contact_id": 9999})) == expected


def test_qua6_missing_deals_answer_404_with_a_plain_detail(client: TestClient):
    for response in (
        client.get("/api/deals/9999"),
        client.patch("/api/deals/9999", json={"name": "x"}),
        client.delete("/api/deals/9999"),
        client.get("/api/deals/9999/delete-impact"),
    ):
        assert response.status_code == 404 and response.json() == {"detail": "Deal not found"}


def test_rul6_a_probability_set_by_hand_is_kept_and_cannot_be_cleared(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="proposal", probability=55)
    assert deal["probability"] == 55
    assert (
        client.patch(f"/api/deals/{deal['id']}", json={"probability": 61}).json()["probability"]
        == 61
    )
    cleared = client.patch(f"/api/deals/{deal['id']}", json={"probability": None})
    assert problems(cleared) == {"probability": "Enter a probability from 0 to 100."}


# --- RUL-6 on create -----------------------------------------------------------------------------


def test_rul6_a_deal_created_at_an_open_stage_starts_there_with_the_usual_probability_and_no_entry(
    client: TestClient,
):
    org, contact = setup(client)
    for stage, usual in (("new", 5), ("qualified", 20), ("proposal", 40), ("negotiation", 70)):
        deal = make_deal(client, org["id"], contact["id"], name=stage, stage=stage)
        assert (
            deal["stage"] == stage and deal["probability"] == usual and deal["close_date"] is None
        )
        assert entries(fastapi_app(client).state.engine, deal_id=deal["id"]) == []
    assert status_of(client, contact["id"]) == "lead"


def test_rul6_a_deal_created_at_won_follows_the_rules_of_a_move(client: TestClient):
    org, contact = setup(client)
    engine = fastapi_app(client).state.engine
    deal = make_deal(client, org["id"], contact["id"], stage="won")

    assert (
        deal["stage"] == "won" and deal["probability"] == 100 and deal["close_date"] == TODAY
    )  # call 5
    assert status_of(client, contact["id"]) == "customer"

    moves = entries(engine, deal_id=deal["id"])
    assert [(e.kind, e.description, e.from_stage, e.to_stage) for e in moves] == [
        ("stage_move", "Moved from New to Won", "new", "won")
    ]
    became = entries(engine, contact_id=contact["id"])
    assert [(e.kind, e.description) for e in became] == [
        ("became_customer", "Became a customer when Fleet tracking was won")
    ]


def test_rul6_a_deal_created_at_lost_gets_zero_and_a_date_and_makes_no_customer(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="lost")
    assert deal["probability"] == 0 and deal["close_date"] == TODAY
    assert status_of(client, contact["id"]) == "lead"
    assert [
        e.description for e in entries(fastapi_app(client).state.engine, deal_id=deal["id"])
    ] == ["Moved from New to Lost"]
    assert entries(fastapi_app(client).state.engine, contact_id=contact["id"]) == []


def test_rul6_values_sent_with_a_create_are_kept(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(
        client, org["id"], contact["id"], stage="won", probability=90, close_date="2026-05-20"
    )
    assert deal["probability"] == 90 and deal["close_date"] == "2026-05-20"


def test_rul6_a_blank_close_date_at_won_becomes_today(client: TestClient):
    org, contact = setup(client)
    for blank in (None, ""):
        deal = make_deal(client, org["id"], contact["id"], stage="won", close_date=blank)
        assert deal["close_date"] == TODAY


def test_rul6_the_contact_becomes_a_customer_once_and_a_second_won_deal_adds_no_second_entry(
    client: TestClient,
):
    org, contact = setup(client)
    make_deal(client, org["id"], contact["id"], name="First", stage="won")
    make_deal(client, org["id"], contact["id"], name="Second", stage="won")
    became = entries(
        fastapi_app(client).state.engine, contact_id=contact["id"], kind="became_customer"
    )
    assert [e.description for e in became] == ["Became a customer when First was won"]
    assert status_of(client, contact["id"]) == "customer"


# --- RUL-6 on edit -------------------------------------------------------------------------------


def test_rul6_changing_the_stage_in_an_edit_fills_the_usual_probability(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], close_date="2026-09-30")
    edited = client.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal"}).json()
    assert edited["stage"] == "proposal" and edited["probability"] == 40
    assert edited["close_date"] == "2026-09-30"  # an open stage leaves the date alone
    moves = entries(fastapi_app(client).state.engine, deal_id=deal["id"])
    assert [e.description for e in moves] == ["Moved from New to Proposal"]


def test_rul6_values_sent_with_the_stage_change_are_saved_as_sent(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    body = {"stage": "negotiation", "probability": 66, "close_date": "2026-08-01"}
    edited = client.patch(f"/api/deals/{deal['id']}", json=body).json()
    assert (edited["stage"], edited["probability"], edited["close_date"]) == (
        "negotiation",
        66,
        "2026-08-01",
    )


def test_rul6_an_explicit_blank_close_date_clears_it_at_an_open_stage(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], close_date="2026-09-30")
    edited = client.patch(
        f"/api/deals/{deal['id']}", json={"stage": "qualified", "close_date": None}
    ).json()
    assert edited["stage"] == "qualified" and edited["close_date"] is None
    assert (
        client.patch(f"/api/deals/{deal['id']}", json={"close_date": "2026-10-01"}).json()[
            "close_date"
        ]
        == "2026-10-01"
    )
    assert (
        client.patch(f"/api/deals/{deal['id']}", json={"close_date": None}).json()["close_date"]
        is None
    )


def test_rul6_an_edit_to_won_sets_the_date_and_makes_the_customer(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="proposal", close_date="2026-09-30")
    edited = client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"}).json()
    assert edited["probability"] == 100 and edited["close_date"] == TODAY
    assert status_of(client, contact["id"]) == "customer"

    sent = make_deal(client, org["id"], contact["id"], name="Other", stage="proposal")
    kept = client.patch(
        f"/api/deals/{sent['id']}",
        json={"stage": "won", "close_date": "2026-06-01", "probability": 95},
    ).json()
    assert (kept["close_date"], kept["probability"]) == ("2026-06-01", 95)
    # Both deals were won by the same contact, and there is one entry on them.
    assert (
        len(
            entries(
                fastapi_app(client).state.engine, contact_id=contact["id"], kind="became_customer"
            )
        )
        == 1
    )


def test_rul6_a_blank_close_date_at_won_or_lost_becomes_today_on_edit_too(client: TestClient):
    org, contact = setup(client)
    won = make_deal(client, org["id"], contact["id"], stage="won", close_date="2026-05-20")
    # Same stage, date cleared: it can't be left blank.
    assert (
        client.patch(f"/api/deals/{won['id']}", json={"close_date": None}).json()["close_date"]
        == TODAY
    )
    # Stage change with the date sent blank.
    open_deal = make_deal(
        client, org["id"], contact["id"], name="Open", stage="qualified", close_date="2026-09-01"
    )
    lost = client.patch(
        f"/api/deals/{open_deal['id']}", json={"stage": "lost", "close_date": None}
    ).json()
    assert lost["close_date"] == TODAY and lost["probability"] == 0


def test_rul6_an_edit_without_a_stage_change_adds_no_entry_and_keeps_a_probability_set_by_hand(
    client: TestClient,
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="proposal")
    client.patch(f"/api/deals/{deal['id']}", json={"probability": 33})
    same = client.patch(
        f"/api/deals/{deal['id']}", json={"stage": "proposal", "name": "Renamed"}
    ).json()
    assert same["probability"] == 33 and same["name"] == "Renamed"
    assert entries(fastapi_app(client).state.engine, deal_id=deal["id"]) == []


def test_rul7_nothing_is_undone_when_a_deal_leaves_won(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="won")
    back = client.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal"}).json()
    assert back["stage"] == "proposal" and back["probability"] == 40
    assert back["close_date"] == TODAY  # the date stays
    assert status_of(client, contact["id"]) == "customer"
    assert (
        len(
            entries(
                fastapi_app(client).state.engine, contact_id=contact["id"], kind="became_customer"
            )
        )
        == 1
    )
    descriptions = [
        e.description for e in entries(fastapi_app(client).state.engine, deal_id=deal["id"])
    ]
    assert descriptions == ["Moved from New to Won", "Moved from Won to Proposal"]
    # Winning it again doesn't add a second customer entry.
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"})
    assert (
        len(
            entries(
                fastapi_app(client).state.engine, contact_id=contact["id"], kind="became_customer"
            )
        )
        == 1
    )


def test_rul6_the_new_main_contact_is_the_one_who_becomes_a_customer(client: TestClient):
    org, first = setup(client)
    second = make_contact(client, org["id"], "Bo Chen")
    deal = make_deal(client, org["id"], first["id"], stage="proposal")
    client.patch(f"/api/deals/{deal['id']}", json={"contact_id": second["id"], "stage": "won"})
    assert (
        status_of(client, second["id"]) == "customer" and status_of(client, first["id"]) == "lead"
    )


# --- RUL-9 on a deal's organization --------------------------------------------------------------


def test_rul9_changing_the_organization_needs_a_contact_from_the_new_one(client: TestClient):
    org, contact = setup(client)
    other = make_org(client, "Other Co")
    newcomer = make_contact(client, other["id"], "Newcomer")
    deal = make_deal(client, org["id"], contact["id"])
    expected = {"contact_id": "Choose a main contact from the new organization."}

    assert (
        problems(client.patch(f"/api/deals/{deal['id']}", json={"organization_id": other["id"]}))
        == expected
    )
    both = {"organization_id": other["id"], "contact_id": contact["id"]}
    assert problems(client.patch(f"/api/deals/{deal['id']}", json=both)) == expected
    moved = client.patch(
        f"/api/deals/{deal['id']}",
        json={"organization_id": other["id"], "contact_id": newcomer["id"]},
    ).json()
    assert (moved["organization_name"], moved["contact_name"]) == ("Other Co", "Newcomer")


def test_rul9_a_new_main_contact_must_work_at_the_organization(client: TestClient):
    org, contact = setup(client)
    other = make_org(client, "Other Co")
    stranger = make_contact(client, other["id"], "Stranger")
    deal = make_deal(client, org["id"], contact["id"])
    refused = client.patch(f"/api/deals/{deal['id']}", json={"contact_id": stranger["id"]})
    assert problems(refused) == {"contact_id": "Choose a contact who works at this organization."}
    colleague = make_contact(client, org["id"], "Colleague")
    assert (
        client.patch(f"/api/deals/{deal['id']}", json={"contact_id": colleague["id"]}).json()[
            "contact_name"
        ]
        == "Colleague"
    )


def test_rul9_the_main_contact_can_move_once_the_deal_has_another_one(client: TestClient):
    org, contact = setup(client)
    other = make_org(client, "Other Co")
    colleague = make_contact(client, org["id"], "Colleague")
    deal = make_deal(client, org["id"], contact["id"])
    assert (
        client.patch(
            f"/api/contacts/{contact['id']}", json={"organization_id": other["id"]}
        ).status_code
        == 409
    )
    client.patch(f"/api/deals/{deal['id']}", json={"contact_id": colleague["id"]})
    assert (
        client.patch(
            f"/api/contacts/{contact['id']}", json={"organization_id": other["id"]}
        ).status_code
        == 200
    )


# --- RUL-2: delete -------------------------------------------------------------------------------


def test_rul2_deleting_a_deal_deletes_its_activities_and_stage_moves_and_nothing_else(
    client: TestClient,
):
    org, contact = setup(client)
    engine = fastapi_app(client).state.engine
    won = make_deal(client, org["id"], contact["id"], name="Won deal", stage="won")
    kept = make_deal(client, org["id"], contact["id"], name="Kept deal", stage="proposal")
    client.patch(f"/api/deals/{kept['id']}", json={"stage": "negotiation"})

    impact = client.get(f"/api/deals/{won['id']}/delete-impact").json()
    assert impact == {"activities": 1}  # the stage move

    before = len(entries(engine))
    assert client.delete(f"/api/deals/{won['id']}").status_code == 204
    assert before - len(entries(engine)) == impact["activities"]
    assert entries(engine, deal_id=won["id"]) == []
    assert len(entries(engine, deal_id=kept["id"])) == 1
    # The "became a customer" entry is on the contact and stays: it is still true (spec concern 6).
    assert len(entries(engine, contact_id=contact["id"], kind="became_customer")) == 1
    assert status_of(client, contact["id"]) == "customer"
    with engine.connect() as conn:
        assert conn.execute(text("PRAGMA foreign_key_check")).fetchall() == []


def test_rul2_the_impact_equals_what_goes_for_every_sample_deal(
    seeded_client: TestClient, engine: Engine
):
    def total() -> int:
        with engine.connect() as conn:
            return conn.execute(select(func.count()).select_from(tables.activities)).scalar_one()

    for deal in seeded_client.get("/api/deals").json():
        impact = seeded_client.get(f"/api/deals/{deal['id']}/delete-impact").json()
        before = total()
        assert seeded_client.delete(f"/api/deals/{deal['id']}").status_code == 204
        assert before - total() == impact["activities"], deal["name"]


def test_rul2_deleting_a_deal_leaves_its_column_numbered_without_gaps(client: TestClient):
    org, contact = setup(client)
    deals = [
        make_deal(client, org["id"], contact["id"], name=name) for name in ("A", "B", "C")
    ]  # C, B, A from the top
    client.delete(f"/api/deals/{deals[1]['id']}")
    listed = sorted(client.get("/api/deals").json(), key=lambda d: d["position"])
    assert [(d["name"], d["position"]) for d in listed] == [("C", 0), ("A", 1)]


# --- Where the new deal lands (call 6) -----------------------------------------------------------


def test_pip1_a_new_deal_lands_at_the_top_of_its_column_and_an_edit_to_the_stage_does_too(
    client: TestClient,
):
    org, contact = setup(client)
    first = make_deal(client, org["id"], contact["id"], name="First")
    make_deal(client, org["id"], contact["id"], name="Second")
    make_deal(client, org["id"], contact["id"], name="Third", stage="qualified")

    def column(stage: str) -> list[str]:
        deals = [d for d in client.get("/api/deals").json() if d["stage"] == stage]
        return [d["name"] for d in sorted(deals, key=lambda d: d["position"])]

    assert column("new") == ["Second", "First"] and column("qualified") == ["Third"]
    client.patch(f"/api/deals/{first['id']}", json={"stage": "qualified"})
    assert column("qualified") == ["First", "Third"] and column("new") == ["Second"]
    positions = {d["name"]: d["position"] for d in client.get("/api/deals").json()}
    assert positions == {"First": 0, "Third": 1, "Second": 0}


# --- The stage has one writer --------------------------------------------------------------------


def test_rul6_an_edit_to_won_on_a_sample_deal_ends_the_same_way_a_move_does(
    seeded_client: TestClient,
):
    deal = next(d for d in seeded_client.get("/api/deals").json() if d["stage"] == "proposal")
    edited = seeded_client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"}).json()
    assert edited["probability"] == 100 and edited["close_date"] == TODAY
    assert status_of(seeded_client, deal["contact_id"]) == "customer"
