"""CPL-5 to CPL-10: what each tool finds, what each change saves, and what its card says."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.copilot.tools import TOOLS
from tests.conftest import SAM, api_client, fastapi_app
from tests.copilot_support import Chat, add, asks, call, everything, of, records, says


def read(client: TestClient, tool: str, /, **arguments):
    """Run one read tool, and give back its tool line and what the model was told."""
    chat = Chat(client, asks(call(tool, **arguments)), says("Here."))
    events = chat.say("Look")
    done = [event for event in events if event["type"] == "tool"]
    assert [event["state"] for event in done] == ["running", "done"], chat.results()
    return done[-1]["label"], chat.results()[0]


def names(rows) -> list[str]:
    return [row["name"] for row in rows]


def test_cpl5_every_read_tool_answers_and_names_what_it_read(client: TestClient):
    organization, contact, deal = records(client)
    add(client, f"/deals/{deal['id']}/activities", kind="note", description="Rang them")

    label, found = read(client, "search", query="fleet")
    assert label == 'Searched for "fleet"' and names(found["deals"]["items"]) == ["Fleet tracking"]
    label, found = read(client, "list_organizations")
    assert label == "Looked up organizations" and names(found) == ["Acme"]
    label, found = read(client, "get_organization", organization_id=organization["id"])
    assert label == "Looked up Acme" and names(found["contacts"]) == ["Sam Ray"]
    label, found = read(client, "get_contact", contact_id=contact["id"])
    assert label == "Looked up Sam Ray" and names(found["deals"]) == ["Fleet tracking"]
    label, found = read(client, "get_deal", deal_id=deal["id"])
    assert label == "Looked up Fleet tracking" and found["value"] == 12000
    label, found = read(client, "get_timeline", contact_id=contact["id"])
    assert label == "Read the timeline of Sam Ray"
    assert "Rang them" in [entry["description"] for entry in found]
    label, found = read(client, "get_timeline", deal_id=deal["id"])
    assert label == "Read the timeline of Fleet tracking"
    label, found = read(client, "get_dashboard", months=3)
    assert label == "Looked up the dashboard" and found["months"] == 3


@pytest.mark.parametrize(
    ("filters", "expected"),
    [
        ({"open": True, "closing_from": "2026-06-01", "closing_to": "2026-06-30"}, ["June"]),
        ({"closing_from": "2026-07-01"}, ["July"]),
        ({"closing_to": "2026-06-30"}, ["June", "Won"]),
        ({"open": False}, ["Won"]),
        ({"stage": "new"}, ["July", "Undated"]),
        ({"organization_id": 999}, []),
    ],
)
def test_cpl5_deals_can_be_narrowed_to_those_closing_this_month(
    client: TestClient, filters, expected
):
    organization, contact, _ = records(client)
    client.delete("/api/deals/1")
    ids = {"organization_id": organization["id"], "contact_id": contact["id"], "value": 1}
    add(client, "/deals", name="June", close_date="2026-06-30", stage="proposal", **ids)
    add(client, "/deals", name="July", close_date="2026-07-01", **ids)
    add(client, "/deals", name="Undated", **ids)
    add(client, "/deals", name="Won", stage="won", close_date="2026-06-02", **ids)

    _, found = read(client, "list_deals", **filters)

    assert sorted(names(found)) == sorted(expected)


def test_cpl5_contacts_can_be_narrowed_by_organization_and_status(client: TestClient):
    records(client)
    other = add(client, "/organizations", name="Beta")
    add(client, "/contacts", name="Kim", organization_id=other["id"], status="customer")

    assert names(read(client, "list_contacts", status="customer")[1]) == ["Kim"]
    assert names(read(client, "list_contacts", organization_id=1)[1]) == ["Sam Ray"]


def change(client: TestClient, tool: str, /, **arguments):
    """Ask for one change, and give back its chat and card."""
    chat = Chat(client, asks(call(tool, **arguments)), says("Done."))
    events = chat.say("Change it")
    return chat, of(events, "proposal")


def confirmed(chat: Chat, card) -> None:
    assert of(chat.decide(card), "outcome")["state"] == "done", chat.results()


def test_cpl9_cpl10_a_move_to_won_shows_all_that_follows_and_saves_nothing_first(
    client: TestClient,
):
    _, _, deal = records(client)
    before = everything(client)

    chat, card = change(client, "update_deal", deal_id=deal["id"], stage="won")

    assert card["title"] == "Move Fleet tracking to Won"
    assert card["lines"] == [
        "Stage: Proposal to Won",
        "Probability: 40% to 100%",
        "Close date: 20 Jun 2026 to 15 Jun 2026",
        "Sam Ray becomes a customer",
    ]
    assert everything(client) == before

    confirmed(chat, card)

    saved = client.get(f"/api/deals/{deal['id']}").json()
    assert (saved["stage"], saved["probability"], saved["close_date"]) == ("won", 100, "2026-06-15")
    assert client.get("/api/contacts/1").json()["status"] == "customer"


def test_cpl6_cpl8_each_create_tool_saves_under_the_persons_name(client: TestClient):
    kim = api_client(fastapi_app(client), "kim.ode@example.com")

    chat, card = change(kim, "create_organization", name=" Harbour ", industry="Shipping")
    assert card["title"] == "Add organization Harbour"
    assert card["lines"] == ["Name: Harbour", "Industry: Shipping"]
    confirmed(chat, card)

    chat, card = change(kim, "create_contact", name="Lee", organization_id=1)
    assert card["title"] == "Add contact Lee"
    assert card["lines"] == ["Name: Lee", "Organization: Harbour", "Status: Lead"]
    confirmed(chat, card)

    chat, card = change(
        kim, "create_deal", name="Berths", organization_id=1, contact_id=1, value=5000, stage="won"
    )
    assert card["lines"] == [
        "Name: Berths",
        "Organization: Harbour",
        "Main contact: Lee",
        "Stage: Won",
        "Value: USD 5,000",
        "Probability: 100%",
        "Close date: 15 Jun 2026",
        "Lee becomes a customer",
    ]
    confirmed(chat, card)

    for path in ("/organizations/1", "/contacts/1", "/deals/1"):
        assert client.get(f"/api{path}").json()["added_by"] == "Kim Ode"


def test_cpl6_cpl10_each_edit_tool_saves_and_shows_old_and_new(client: TestClient):
    organization, contact, deal = records(client)
    other = add(client, "/organizations", name="Beta")
    kim = add(client, "/contacts", name="Kim", organization_id=other["id"])

    chat, card = change(
        client, "update_organization", organization_id=organization["id"], industry="Freight"
    )
    assert card == {**card, "title": "Edit organization Acme"}
    assert card["lines"] == ["Industry: blank to Freight"]
    confirmed(chat, card)

    chat, card = change(client, "update_contact", contact_id=contact["id"], phone="123")
    assert (card["title"], card["lines"]) == ("Edit contact Sam Ray", ["Phone: blank to 123"])
    confirmed(chat, card)

    chat, card = change(client, "update_contact", contact_id=kim["id"], organization_id=1)
    assert card["lines"] == ["Organization: Beta to Acme"]
    confirmed(chat, card)

    chat, card = change(
        client, "update_deal", deal_id=deal["id"], contact_id=kim["id"], value=20000
    )
    assert card["title"] == "Edit deal Fleet tracking"
    assert card["lines"] == ["Main contact: Sam Ray to Kim", "Value: USD 12,000 to USD 20,000"]
    confirmed(chat, card)
    assert client.get("/api/deals/1").json()["contact_name"] == "Kim"


def test_cpl10_a_stage_change_keeps_what_was_sent_with_it(client: TestClient):
    _, _, deal = records(client)

    _, card = change(
        client,
        "update_deal",
        deal_id=deal["id"],
        stage="negotiation",
        probability=40,
        close_date=None,
    )

    assert card["lines"] == [
        "Stage: Proposal to Negotiation",
        "Probability: 40% to 40%",
        "Close date: 20 Jun 2026 to blank",
    ]


def test_cpl6_activities_are_logged_edited_and_ticked_off(client: TestClient):
    _, contact, deal = records(client)

    chat, card = change(
        client,
        "log_activity",
        contact_id=contact["id"],
        kind="email",
        description="Sent the quote",
        occurred_at="2026-06-10T08:00:00Z",
        follow_up_date="2026-06-18",
    )
    assert card["title"] == "Log an email on Sam Ray"
    assert card["lines"] == [
        "Type: Email",
        "Description: Sent the quote",
        "When: 10 Jun 2026, 10:00",
        "Follow-up date: 18 Jun 2026",
    ]
    confirmed(chat, card)
    entry = client.get(f"/api/contacts/{contact['id']}/timeline").json()[-1]
    on = {"contact_id": contact["id"], "activity_id": entry["id"]}

    chat, card = change(client, "update_activity", follow_up_done=True, **on)
    assert card["title"] == "Tick off the follow-up on Sam Ray"
    assert card["lines"] == ["Email: Sent the quote", "Done: no to yes"]
    confirmed(chat, card)

    chat, card = change(
        client,
        "update_activity",
        description="Sent it",
        occurred_at="2026-06-11T08:00:00Z",
        follow_up_date=None,
        **on,
    )
    assert card["title"] == "Edit an email on Sam Ray"
    assert card["lines"] == [
        "Email: Sent the quote",
        "Description: Sent the quote to Sent it",
        "Follow-up date: 18 Jun 2026 to blank",
        "When: 10 Jun 2026, 10:00 to 11 Jun 2026, 10:00",
        "Done: yes to no",
    ]
    confirmed(chat, card)

    chat, card = change(
        client, "log_activity", deal_id=deal["id"], kind="note", description="Fine", occurred_at=""
    )
    assert card["title"] == "Log a note on Fleet tracking"
    confirmed(chat, card)
    saved = client.get(f"/api/deals/{deal['id']}/timeline").json()[0]
    assert saved["description"] == "Fine" and saved["added_by"] == SAM.split("@")[
        0
    ].title().replace(".", " ")


def test_cpl7_there_is_no_tool_to_delete_or_to_change_settings_or_people(client: TestClient):
    offered = [tool.name for tool in TOOLS]
    assert len(offered) == 17
    assert all(
        tool.name.split("_")[0] in {"search", "list", "get", "create", "update", "log"}
        for tool in TOOLS
    )
    assert not any(word in name for name in offered for word in ("delete", "setting", "user"))
    records(client)
    before = everything(client)

    chat = Chat(client, asks(call("delete_deal", deal_id=1)), says("I can't do that."))
    events = chat.say("Delete the Fleet tracking deal")

    assert of(events, "tool")["state"] == "failed"
    assert chat.results() == [{"error": "There is no tool called delete_deal."}]
    assert of(events, "answer")["text"] == "I can't do that."
    assert [tool["function"]["name"] for tool in chat.model.tools] == offered
    assert everything(client) == before


@pytest.mark.parametrize(
    ("name", "arguments", "problem"),
    [
        ("update_deal", {"deal_id": 1, "stage": "Won"}, "stage"),
        ("update_deal", {"deal_id": 1, "name": None}, "name"),
        ("update_deal", {"deal_id": 99, "stage": "won"}, "Deal not found"),
        ("create_deal", {"name": "No value", "organization_id": 1, "contact_id": 1}, "value"),
        ("log_activity", {"kind": "note", "description": "x"}, "only one of them"),
        ("log_activity", {"deal_id": 1, "kind": "note", "description": "x", "occurred_at": "noon"},
         "ISO 8601"),
        ("update_activity", {"deal_id": 1, "activity_id": 99}, "Activity not found"),
        ("update_activity", {"deal_id": 1, "activity_id": 1}, "the app wrote"),
    ],
)  # fmt: skip
def test_cpl6_a_bad_call_goes_back_to_the_model_without_a_card(
    client: TestClient, name, arguments, problem
):
    _, _, deal = records(client)
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "negotiation"})  # writes entry 1
    chat = Chat(client, asks(call(name, **arguments)), says("Sorry."))

    events = chat.say("Do it")

    assert [event["type"] for event in events] == ["tool", "answer"]
    assert problem in chat.results()[0]["error"]
