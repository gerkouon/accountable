"""POST /api/deals/{id}/move: order within and across columns (PIP-3), RUL-6, and the toast flags (PIP-8)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from test_deals import TODAY, entries, make_deal, problems, setup, status_of
from tests.conftest import fastapi_app


def move(client: TestClient, deal: dict, stage: str, index: int):
    return client.post(f"/api/deals/{deal['id']}/move", json={"stage": stage, "index": index})


def column(client: TestClient, stage: str) -> list[str]:
    deals = [d for d in client.get("/api/deals").json() if d["stage"] == stage]
    return [d["name"] for d in sorted(deals, key=lambda d: d["position"])]


def positions(client: TestClient, stage: str) -> list[int]:
    return sorted(d["position"] for d in client.get("/api/deals").json() if d["stage"] == stage)


def board(client: TestClient):
    """Four deals in New, from the top: D, C, B, A (each new deal lands on top)."""
    org, contact = setup(client)
    deals = {
        name: make_deal(client, org["id"], contact["id"], name=name)
        for name in ("A", "B", "C", "D")
    }
    assert column(client, "new") == ["D", "C", "B", "A"]
    return org, contact, deals


# --- Within a column -----------------------------------------------------------------------------


def test_pip3_a_card_moves_down_within_its_column(client: TestClient):
    _, _, deals = board(client)
    assert move(client, deals["D"], "new", 2).status_code == 200
    assert column(client, "new") == ["C", "B", "D", "A"]


def test_pip3_a_card_moves_up_within_its_column(client: TestClient):
    _, _, deals = board(client)
    move(client, deals["A"], "new", 1)
    assert column(client, "new") == ["D", "A", "C", "B"]


def test_pip3_a_card_goes_to_the_top_and_to_the_bottom(client: TestClient):
    _, _, deals = board(client)
    move(client, deals["A"], "new", 0)
    assert column(client, "new") == ["A", "D", "C", "B"]
    move(client, deals["A"], "new", 3)
    assert column(client, "new") == ["D", "C", "B", "A"]


def test_pip3_an_index_past_the_end_is_clamped(client: TestClient):
    _, _, deals = board(client)
    move(client, deals["D"], "new", 99)
    assert column(client, "new") == ["C", "B", "A", "D"]
    assert positions(client, "new") == [0, 1, 2, 3]


def test_pip3_the_order_is_kept(client: TestClient):
    _, _, deals = board(client)
    move(client, deals["B"], "new", 0)
    assert column(client, "new") == ["B", "D", "C", "A"]
    assert column(client, "new") == ["B", "D", "C", "A"]


def test_pip3_a_move_within_a_column_adds_no_entry_and_leaves_a_hand_set_probability_alone(
    client: TestClient,
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="proposal", probability=33)
    make_deal(client, org["id"], contact["id"], name="Other", stage="proposal")
    result = move(client, deal, "proposal", 0).json()
    assert result["deal"]["probability"] == 33
    assert (result["stage_changed"], result["close_date_set"], result["became_customer"]) == (
        False,
        False,
        False,
    )
    assert entries(fastapi_app(client).state.engine, deal_id=deal["id"]) == []


# --- Across columns ------------------------------------------------------------------------------


def test_pip3_a_card_moves_into_an_empty_column(client: TestClient):
    _, _, deals = board(client)
    result = move(client, deals["C"], "qualified", 0).json()
    assert column(client, "qualified") == ["C"] and result["deal"]["stage"] == "qualified"
    assert result["deal"]["position"] == 0 and result["deal"]["probability"] == 20
    assert column(client, "new") == ["D", "B", "A"]


def test_pip3_across_columns_both_are_numbered_from_zero_with_no_gaps(client: TestClient):
    org, contact, deals = board(client)
    for name in ("X", "Y"):
        make_deal(client, org["id"], contact["id"], name=name, stage="qualified")
    assert column(client, "qualified") == ["Y", "X"]

    move(client, deals["C"], "qualified", 1)
    assert column(client, "qualified") == ["Y", "C", "X"]
    assert column(client, "new") == ["D", "B", "A"]
    assert positions(client, "qualified") == [0, 1, 2] and positions(client, "new") == [0, 1, 2]

    move(client, deals["D"], "qualified", 99)
    assert column(client, "qualified") == ["Y", "C", "X", "D"]
    assert positions(client, "new") == [0, 1]


def test_rul6_dragging_to_another_stage_applies_the_usual_probability_and_records_the_move(
    client: TestClient,
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="proposal", probability=55)
    result = move(client, deal, "negotiation", 0).json()
    assert result["deal"]["probability"] == 70 and result["stage_changed"] is True
    assert (result["close_date_set"], result["became_customer"]) == (False, False)
    moves = entries(fastapi_app(client).state.engine, deal_id=deal["id"])
    assert [e.description for e in moves] == ["Moved from Proposal to Negotiation"]


# --- The flags for the toast (PIP-8) -------------------------------------------------------------


def test_pip8_a_move_to_won_sets_the_date_and_makes_the_customer_and_says_so(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="negotiation", close_date="2026-09-30")
    result = move(client, deal, "won", 0).json()
    assert result["deal"]["close_date"] == TODAY  # the expected date becomes the actual one
    assert result["deal"]["probability"] == 100
    assert (
        result["close_date_set"] is True
        and result["became_customer"] is True
        and result["contact_name"] == "Ana Silva"
    )
    assert status_of(client, contact["id"]) == "customer"
    assert [
        e.kind for e in entries(fastapi_app(client).state.engine, contact_id=contact["id"])
    ] == ["became_customer"]


def test_pip8_a_second_won_deal_for_the_same_contact_sets_no_customer_flag(client: TestClient):
    org, contact = setup(client)
    first = make_deal(client, org["id"], contact["id"], name="First", stage="proposal")
    second = make_deal(client, org["id"], contact["id"], name="Second", stage="proposal")
    assert move(client, first, "won", 0).json()["became_customer"] is True
    again = move(client, second, "won", 0).json()
    assert again["became_customer"] is False and again["close_date_set"] is True
    assert (
        len(
            entries(
                fastapi_app(client).state.engine, contact_id=contact["id"], kind="became_customer"
            )
        )
        == 1
    )


def test_pip8_a_move_to_lost_sets_the_date_and_no_customer(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="proposal")
    result = move(client, deal, "lost", 0).json()
    assert result["deal"]["close_date"] == TODAY and result["deal"]["probability"] == 0
    assert (result["close_date_set"], result["became_customer"]) == (True, False)
    assert status_of(client, contact["id"]) == "lead"


def test_rul7_a_move_out_of_won_undoes_nothing(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], stage="won")
    result = move(client, deal, "negotiation", 0).json()
    assert result["deal"]["close_date"] == TODAY and result["deal"]["probability"] == 70
    assert (result["close_date_set"], result["became_customer"]) == (False, False)
    assert status_of(client, contact["id"]) == "customer"


# --- Refusals ------------------------------------------------------------------------------------


def test_pip3_a_move_to_an_unknown_stage_or_a_negative_index_is_refused_and_a_missing_deal_is_404(
    client: TestClient,
):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    assert problems(move(client, deal, "hot", 0)) == {"stage": "Choose a stage."}
    assert move(client, deal, "new", -1).status_code == 422
    assert client.post("/api/deals/9999/move", json={"stage": "won", "index": 0}).status_code == 404
    assert client.get(f"/api/deals/{deal['id']}").json()["stage"] == "new"


def test_pip7_a_failed_move_changes_nothing(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    before = client.get("/api/deals").json()
    move(client, deal, "hot", 0)
    assert client.get("/api/deals").json() == before


def test_pip1_the_sample_data_columns_stay_numbered_without_gaps_after_moves(
    seeded_client: TestClient,
):
    deals = seeded_client.get("/api/deals").json()
    proposal = next(d for d in deals if d["stage"] == "proposal")
    move(seeded_client, proposal, "negotiation", 2)
    move(seeded_client, proposal, "won", 0)
    for stage in ("new", "qualified", "proposal", "negotiation", "won", "lost"):
        assert positions(seeded_client, stage) == list(
            range(len(positions(seeded_client, stage)))
        ), stage
