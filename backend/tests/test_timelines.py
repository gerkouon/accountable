"""The two timelines: RUL-5 and DET-6, and which entries can be changed (DET-7)."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from test_activities import logged
from test_deals import make_contact, make_deal, setup


def contact_timeline(client: TestClient, contact_id: int) -> list[dict]:
    response = client.get(f"/api/contacts/{contact_id}/timeline")
    assert response.status_code == 200, response.text
    return response.json()


def deal_timeline(client: TestClient, deal_id: int) -> list[dict]:
    response = client.get(f"/api/deals/{deal_id}/timeline")
    assert response.status_code == 200, response.text
    return response.json()


def texts(entries: list[dict]) -> list[str]:
    return [entry["description"] for entry in entries]


def test_rul5_a_contacts_timeline_holds_their_entries_and_those_of_their_deals_newest_first(
    client: TestClient,
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    logged(
        client,
        "contacts",
        contact["id"],
        description="Contact, oldest",
        occurred_at="2026-05-01T09:00:00Z",
    )
    logged(
        client, "deals", deal["id"], description="Deal, middle", occurred_at="2026-05-10T09:00:00Z"
    )
    logged(
        client,
        "contacts",
        contact["id"],
        description="Contact, newest",
        occurred_at="2026-05-20T09:00:00Z",
    )

    entries = contact_timeline(client, contact["id"])
    assert texts(entries) == ["Contact, newest", "Deal, middle", "Contact, oldest"]
    # Entries from a deal name it, so the page can link to it (DET-6).
    assert [(e["deal_id"], e["deal_name"]) for e in entries] == [
        (None, None),
        (deal["id"], "Fleet tracking"),
        (None, None),
    ]


def test_rul5_the_stage_moves_of_their_deals_show_on_the_contact_and_the_deals_own_timeline(
    client: TestClient,
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="proposal")
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"})

    on_deal = deal_timeline(client, deal["id"])
    assert texts(on_deal) == ["Moved from Proposal to Won"]
    on_contact = contact_timeline(client, contact["id"])
    # The move is on the deal and so on its main contact. The customer entry is on the contact only.
    assert sorted(texts(on_contact)) == sorted(
        ["Moved from Proposal to Won", "Became a customer when Fleet tracking was won"]
    )
    assert {e["kind"]: e["deal_name"] for e in on_contact} == {
        "stage_move": "Fleet tracking",
        "became_customer": None,
    }


def test_rul5_only_the_current_main_contact_sees_a_deals_entries(client: TestClient):
    org, first = setup(client)
    second = make_contact(client, org["id"], "Bo Chen")
    deal = make_deal(client, org["id"], first["id"])
    logged(client, "deals", deal["id"], description="About the deal")
    assert (
        texts(contact_timeline(client, first["id"])) == ["About the deal"]
        and contact_timeline(client, second["id"]) == []
    )

    client.patch(f"/api/deals/{deal['id']}", json={"contact_id": second["id"]})
    assert contact_timeline(client, first["id"]) == []
    assert texts(contact_timeline(client, second["id"])) == ["About the deal"]


def test_rul5_another_contacts_deals_are_not_included(client: TestClient):
    org, mine = setup(client)
    other = make_contact(client, org["id"], "Bo Chen")
    make_deal(client, org["id"], mine["id"], name="Mine")
    theirs = make_deal(client, org["id"], other["id"], name="Theirs")
    logged(client, "deals", theirs["id"], description="Theirs only")
    logged(client, "contacts", other["id"], description="Their own")
    assert contact_timeline(client, mine["id"]) == []


def test_det6_entries_with_the_same_time_come_in_the_order_they_were_logged_newest_first(
    client: TestClient,
):
    _, contact = setup(client)
    same = "2026-06-01T09:00:00Z"
    ids = [
        logged(client, "contacts", contact["id"], description=name, occurred_at=same)["id"]
        for name in ("first", "second", "third")
    ]
    entries = contact_timeline(client, contact["id"])
    assert [e["id"] for e in entries] == sorted(ids, reverse=True)
    assert texts(entries) == ["third", "second", "first"]


def test_det6_an_empty_timeline_is_an_empty_list(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    assert contact_timeline(client, contact["id"]) == [] and deal_timeline(client, deal["id"]) == []


def test_det6_a_deals_timeline_holds_only_its_own_entries(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="won")
    other = make_deal(client, org["id"], contact["id"], name="Other deal")
    logged(client, "deals", deal["id"], description="On the first")
    logged(client, "deals", other["id"], description="On the other")
    logged(client, "contacts", contact["id"], description="On the contact")
    entries = deal_timeline(client, deal["id"])
    assert sorted(texts(entries)) == ["Moved from New to Won", "On the first"]
    assert all(e["deal_id"] == deal["id"] and e["contact_id"] is None for e in entries)


def test_det7_only_notes_calls_and_emails_can_be_edited_and_deleted(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="won")
    for kind in ("note", "call", "email"):
        logged(client, "contacts", contact["id"], kind=kind)
    flags = {e["kind"]: e["editable"] for e in contact_timeline(client, contact["id"])}
    assert flags == {
        "note": True,
        "call": True,
        "email": True,
        "stage_move": False,
        "became_customer": False,
    }
    assert all(
        e["editable"] is False
        for e in deal_timeline(client, deal["id"])
        if e["kind"] == "stage_move"
    )


def test_det6_an_entry_carries_its_follow_up_and_stage_names(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="negotiation")
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "lost"})
    logged(client, "contacts", contact["id"], description="Call back", follow_up_date="2026-06-20")
    by_kind = {e["kind"]: e for e in contact_timeline(client, contact["id"])}
    assert (by_kind["call"]["follow_up_date"], by_kind["call"]["follow_up_done"]) == (
        "2026-06-20",
        False,
    )
    assert (by_kind["stage_move"]["from_stage"], by_kind["stage_move"]["to_stage"]) == (
        "negotiation",
        "lost",
    )


def test_qua6_a_missing_contact_or_deal_answers_404(client: TestClient):
    assert client.get("/api/contacts/9999/timeline").json() == {"detail": "Contact not found"}
    assert client.get("/api/deals/9999/timeline").json() == {"detail": "Deal not found"}


def test_rul5_the_sample_timelines_match_the_rule_for_every_contact(
    seeded_client: TestClient, engine: Engine
):
    """Worked out from the rows with SQL of the test's own, not from the code under test."""
    sql = text(
        """select count(*) from activities
           where contact_id = :id or deal_id in (select id from deals where contact_id = :id)"""
    )
    with engine.connect() as conn:
        for contact in seeded_client.get("/api/contacts").json():
            expected = conn.execute(sql, {"id": contact["id"]}).scalar_one()
            entries = contact_timeline(seeded_client, contact["id"])
            assert len(entries) == expected, contact["name"]
            moments = [(e["occurred_at"], e["id"]) for e in entries]
            assert moments == sorted(moments, reverse=True), contact["name"]


def test_rul5_the_sample_organization_with_three_contacts_has_a_timeline_with_deal_entries(
    seeded_client: TestClient,
):
    sam = next(c for c in seeded_client.get("/api/contacts").json() if c["name"] == "Sam Lee")
    entries = contact_timeline(seeded_client, sam["id"])
    names = {e["deal_name"] for e in entries if e["deal_name"]}
    assert {"Fleet tracking", "Office fit-out"} <= names
    assert any(e["kind"] == "became_customer" for e in entries)
