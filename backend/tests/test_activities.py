"""Activities: logging (1.2), RUL-4 (delete), the follow-up and done rules, the future-time check (call 4) and DET-8."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select

from app import tables
from app.activities import service
from test_deals import TODAY, entries, make_deal, problems, setup
from tests.conftest import SAM


def now_of(client: TestClient) -> str:
    return client.get("/api/meta").json()["now"]


def seconds(stamp: str) -> datetime:
    return datetime.fromisoformat(stamp)


def assert_between(stamp: str, before: str, after: str) -> None:
    """The server's clock keeps running, so a saved time is checked against one read before and one after."""
    assert seconds(before) <= seconds(stamp) <= seconds(after), (
        f"{stamp} is not between {before} and {after}"
    )


def log(client: TestClient, about: str, record_id: int, **fields):
    body = {"kind": "call", "description": "Talked through the quote", **fields}
    return client.post(f"/api/{about}/{record_id}/activities", json=body)


def logged(client: TestClient, about: str, record_id: int, **fields) -> dict:
    response = log(client, about, record_id, **fields)
    assert response.status_code == 201, response.text
    return response.json()


# --- Logging -------------------------------------------------------------------------------------


def test_det5_a_note_a_call_and_an_email_can_be_logged_on_a_contact(client: TestClient):
    _, contact = setup(client)
    for kind in ("note", "call", "email"):
        entry = logged(client, "contacts", contact["id"], kind=kind, description=f"A {kind}")
        assert (entry["kind"], entry["description"]) == (kind, f"A {kind}")
        assert (
            entry["contact_id"] == contact["id"]
            and entry["deal_id"] is None
            and entry["deal_name"] is None
        )
        assert (
            entry["editable"] is True
            and entry["follow_up_date"] is None
            and entry["follow_up_done"] is False
        )
        assert entry["from_stage"] is None and entry["to_stage"] is None


def test_det5_an_activity_can_be_logged_on_a_deal_and_names_it(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    entry = logged(client, "deals", deal["id"], kind="email", description="Sent the revised quote")
    assert (
        entry["deal_id"] == deal["id"]
        and entry["contact_id"] is None
        and entry["deal_name"] == "Fleet tracking"
    )
    assert entry["editable"] is True


def test_det5_when_starts_as_now_and_a_time_in_the_past_is_kept(client: TestClient):
    _, contact = setup(client)
    before = now_of(client)
    saved = logged(client, "contacts", contact["id"])["occurred_at"]
    assert_between(saved, before, now_of(client))
    past = logged(client, "contacts", contact["id"], occurred_at="2026-06-01T10:15:00Z")
    assert past["occurred_at"] == "2026-06-01T10:15:00Z"
    # A time with an offset is stored as UTC.
    offset = logged(client, "contacts", contact["id"], occurred_at="2026-06-02T12:00:00+02:00")
    assert offset["occurred_at"] == "2026-06-02T10:00:00Z"


def test_det5_a_time_in_the_future_is_refused_and_the_present_is_allowed(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    started = now_of(client)
    now = seconds(started)
    expected = {"occurred_at": "Choose a time that isn't in the future."}

    def at(moment: datetime, zone_hours: int = 0) -> str:
        return moment.astimezone(timezone(timedelta(hours=zone_hours))).isoformat()

    # Now itself is allowed, in any zone, and is stored as that same moment in UTC. (The server's clock has
    # moved on since `started`, so this does not ask it for the time again.)
    assert logged(client, "contacts", contact["id"], occurred_at=at(now))["occurred_at"] == started
    assert (
        logged(client, "contacts", contact["id"], occurred_at=at(now, 5))["occurred_at"] == started
    )
    # A minute later is refused, on a contact and on a deal, whatever zone it is written in.
    soon = now + timedelta(minutes=1)
    for zone in (0, 5, -7):
        assert (
            problems(log(client, "contacts", contact["id"], occurred_at=at(soon, zone))) == expected
        )
    assert problems(log(client, "deals", deal["id"], occurred_at=at(soon))) == expected
    # A minute earlier is allowed.
    earlier = logged(client, "contacts", contact["id"], occurred_at=at(now - timedelta(minutes=1)))
    assert earlier["occurred_at"] < now_of(client)
    # Nothing refused was saved: two allowed entries and the earlier one.
    assert len(client.get(f"/api/contacts/{contact['id']}/timeline").json()) == 3
    assert client.get(f"/api/deals/{deal['id']}/timeline").json() == []


def test_det5_a_time_that_is_not_a_time_is_refused(client: TestClient):
    _, contact = setup(client)
    assert problems(log(client, "contacts", contact["id"], occurred_at="yesterday")) == {
        "occurred_at": "Choose a valid time."
    }


def test_det5_each_field_gives_its_message(client: TestClient):
    _, contact = setup(client)
    assert problems(log(client, "contacts", contact["id"], description="   ")) == {
        "description": "Enter a description."
    }
    assert problems(log(client, "contacts", contact["id"], description="a" * 2001)) == {
        "description": "Description can be up to 2,000 characters."
    }
    assert log(client, "contacts", contact["id"], description="a" * 2000).status_code == 201
    for kind in ("meeting", "stage_move", "became_customer", ""):
        assert problems(log(client, "contacts", contact["id"], kind=kind)) == {
            "kind": "Choose a type."
        }
    assert problems(log(client, "contacts", contact["id"], follow_up_date="soon")) == {
        "follow_up_date": "Enter a valid date."
    }
    assert problems(client.post(f"/api/contacts/{contact['id']}/activities", json={})) == {
        "kind": "Field required",
        "description": "Field required",
    }


def test_det5_the_description_is_trimmed(client: TestClient):
    _, contact = setup(client)
    assert (
        logged(client, "contacts", contact["id"], description="  Called back  ")["description"]
        == "Called back"
    )


def test_det5_an_activity_is_about_one_record_and_the_body_cannot_name_another(
    client: TestClient, engine: Engine
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    # Through the API the address names the one record, and a body that names another is refused.
    for extra in ({"deal_id": deal["id"]}, {"contact_id": contact["id"]}):
        refused = client.post(
            f"/api/contacts/{contact['id']}/activities",
            json={"kind": "note", "description": "x", **extra},
        )
        assert refused.status_code == 422
    # In the code, neither and both are refused before the database is asked.
    values = {"kind": "note", "description": "x"}
    now = datetime(2026, 6, 15, 9, 30)
    with engine.begin() as conn:
        for parents in ({}, {"contact_id": contact["id"], "deal_id": deal["id"]}):
            with pytest.raises(ValueError):
                service.log_activity(conn, values=values, now=now, person=SAM, **parents)
    assert entries(engine, kind="note") == []


def test_qua6_a_missing_contact_or_deal_answers_404(client: TestClient):
    assert log(client, "contacts", 9999).status_code == 404
    assert log(client, "deals", 9999).status_code == 404
    assert log(client, "deals", 9999).json() == {"detail": "Deal not found"}


# --- Follow-ups and done (DET-8) -------------------------------------------------------------------


def test_dsh6_a_follow_up_date_can_be_in_the_past_which_makes_it_overdue(client: TestClient):
    _, contact = setup(client)
    entry = logged(client, "contacts", contact["id"], follow_up_date="2026-06-01")
    assert entry["follow_up_date"] == "2026-06-01" and entry["follow_up_done"] is False
    assert logged(client, "contacts", contact["id"], follow_up_date="")["follow_up_date"] is None


def test_det8_done_is_set_and_unset_on_an_activity_with_a_follow_up(client: TestClient):
    _, contact = setup(client)
    entry = logged(client, "contacts", contact["id"], follow_up_date="2026-06-20")
    done = client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": True})
    assert (
        done.status_code == 200
        and done.json()["follow_up_done"] is True
        and done.json()["follow_up_date"] == "2026-06-20"
    )
    undone = client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": False}).json()
    assert undone["follow_up_done"] is False


def test_det8_done_needs_a_follow_up_date(client: TestClient):
    _, contact = setup(client)
    entry = logged(client, "contacts", contact["id"])
    refused = client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": True})
    assert problems(refused) == {"follow_up_done": "Add a follow-up date before marking it done."}
    assert (
        client.get(f"/api/contacts/{contact['id']}/timeline").json()[0]["follow_up_done"] is False
    )

    # Clearing the date and marking done in one request is the same refusal.
    dated = logged(client, "contacts", contact["id"], follow_up_date="2026-06-20")
    both = client.patch(
        f"/api/activities/{dated['id']}", json={"follow_up_date": None, "follow_up_done": True}
    )
    assert problems(both) == {"follow_up_done": "Add a follow-up date before marking it done."}
    assert (
        client.get(f"/api/contacts/{contact['id']}/timeline").json()[0]["follow_up_date"]
        == "2026-06-20"
    )


def test_det8_clearing_the_follow_up_date_clears_done(client: TestClient):
    _, contact = setup(client)
    entry = logged(client, "contacts", contact["id"], follow_up_date="2026-06-20")
    client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": True})
    cleared = client.patch(f"/api/activities/{entry['id']}", json={"follow_up_date": None}).json()
    assert cleared["follow_up_date"] is None and cleared["follow_up_done"] is False
    # A new date starts as not done.
    again = client.patch(
        f"/api/activities/{entry['id']}", json={"follow_up_date": "2026-07-01"}
    ).json()
    assert again["follow_up_date"] == "2026-07-01" and again["follow_up_done"] is False


def test_det8_changing_the_follow_up_date_keeps_done(client: TestClient):
    _, contact = setup(client)
    entry = logged(client, "contacts", contact["id"], follow_up_date="2026-06-20")
    client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": True})
    moved = client.patch(
        f"/api/activities/{entry['id']}", json={"follow_up_date": "2026-06-25"}
    ).json()
    assert moved["follow_up_date"] == "2026-06-25" and moved["follow_up_done"] is True


# --- Edit and delete (DET-7, RUL-4) ---------------------------------------------------------------


def test_det7_an_activity_can_be_edited_and_only_what_is_sent_changes(client: TestClient):
    _, contact = setup(client)
    entry = logged(
        client,
        "contacts",
        contact["id"],
        kind="call",
        description="First",
        follow_up_date="2026-06-20",
    )
    edited = client.patch(
        f"/api/activities/{entry['id']}", json={"kind": "email", "description": "  Second  "}
    ).json()
    assert (edited["kind"], edited["description"]) == ("email", "Second")
    assert (
        edited["occurred_at"] == entry["occurred_at"] and edited["follow_up_date"] == "2026-06-20"
    )
    assert edited["contact_id"] == contact["id"]

    moved = client.patch(
        f"/api/activities/{entry['id']}", json={"occurred_at": "2026-06-10T08:00:00Z"}
    ).json()
    assert moved["occurred_at"] == "2026-06-10T08:00:00Z" and moved["description"] == "Second"


def test_det7_an_edit_follows_the_same_rules_as_logging(client: TestClient):
    _, contact = setup(client)
    entry = logged(client, "contacts", contact["id"])
    url = f"/api/activities/{entry['id']}"
    assert problems(client.patch(url, json={"description": " "})) == {
        "description": "Enter a description."
    }
    assert problems(client.patch(url, json={"description": None})) == {
        "description": "Enter a description."
    }
    assert problems(client.patch(url, json={"kind": "stage_move"})) == {"kind": "Choose a type."}
    assert problems(client.patch(url, json={"occurred_at": "2027-01-01T00:00:00Z"})) == {
        "occurred_at": "Choose a time that isn't in the future."
    }
    assert problems(client.patch(url, json={"occurred_at": None})) == {
        "occurred_at": "Choose when it happened."
    }
    # The activity can't be moved to another record.
    assert client.patch(url, json={"deal_id": 1}).status_code == 422
    assert (
        client.get(f"/api/contacts/{contact['id']}/timeline").json()[0]["description"]
        == "Talked through the quote"
    )


def test_rul4_deleting_an_activity_removes_only_that_activity(client: TestClient, engine: Engine):
    org, contact = setup(client)
    deal = make_deal(
        client, org["id"], contact["id"], stage="won"
    )  # a stage move and a became_customer entry exist
    mine = logged(client, "contacts", contact["id"], description="Mine")
    other = logged(client, "contacts", contact["id"], description="Other")
    on_deal = logged(client, "deals", deal["id"], description="On the deal")
    before = len(entries(engine))

    assert client.delete(f"/api/activities/{mine['id']}").status_code == 204
    assert len(entries(engine)) == before - 1
    remaining = {e.id for e in entries(engine)}
    assert mine["id"] not in remaining and other["id"] in remaining and on_deal["id"] in remaining
    assert client.delete(f"/api/activities/{mine['id']}").status_code == 404
    assert (
        len(entries(engine, kind="stage_move")) == 1
        and len(entries(engine, kind="became_customer")) == 1
    )


def test_rul4_the_entries_the_app_wrote_cannot_be_edited_or_deleted(
    client: TestClient, engine: Engine
):
    org, contact = setup(client)
    make_deal(client, org["id"], contact["id"], stage="won")
    system = entries(engine, kind="stage_move") + entries(engine, kind="became_customer")
    assert len(system) == 2
    before = entries(engine)
    for entry in system:
        edited = client.patch(f"/api/activities/{entry.id}", json={"description": "Changed"})
        assert edited.status_code == 409 and edited.json() == {
            "detail": "Entries the app wrote can't be edited or deleted."
        }
        assert (
            client.patch(
                f"/api/activities/{entry.id}", json={"follow_up_date": "2026-07-01"}
            ).status_code
            == 409
        )
        assert client.delete(f"/api/activities/{entry.id}").status_code == 409
    assert entries(engine) == before


def test_qua6_a_missing_activity_answers_404(client: TestClient):
    for response in (
        client.patch("/api/activities/9999", json={"description": "x"}),
        client.delete("/api/activities/9999"),
    ):
        assert response.status_code == 404 and response.json() == {"detail": "Activity not found"}


def test_rul2_and_rul3_a_deleted_deal_or_contact_takes_its_logged_activities_with_it(
    client: TestClient, engine: Engine
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    logged(client, "deals", deal["id"])
    logged(client, "contacts", contact["id"])
    assert client.get(f"/api/deals/{deal['id']}/delete-impact").json() == {"activities": 1}
    client.delete(f"/api/deals/{deal['id']}")
    assert entries(engine, deal_id=deal["id"]) == []
    assert client.get(f"/api/contacts/{contact['id']}/delete-impact").json()["activities"] == 1
    client.delete(f"/api/contacts/{contact['id']}")
    with engine.connect() as conn:
        assert conn.execute(select(tables.activities.c.id)).all() == []


def test_seed5_the_seeded_follow_ups_include_dated_ones_in_the_past_and_the_future(
    seeded_client: TestClient, engine: Engine
):
    with engine.connect() as conn:
        dates = [
            row.follow_up_date
            for row in conn.execute(
                select(tables.activities.c.follow_up_date).where(
                    tables.activities.c.follow_up_date.is_not(None)
                )
            )
        ]
    assert any(str(day) < TODAY for day in dates) and any(str(day) > TODAY for day in dates)
