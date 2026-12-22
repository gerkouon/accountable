"""The dashboard: DSH-1 to DSH-8, RUL-10 and RUL-11. Every expected number is worked out here from the values put in,
not read back from the code under test."""

from __future__ import annotations

from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from unittest.mock import ANY

from fastapi.testclient import TestClient

from test_activities import logged
from test_deals import make_contact, make_deal, make_org, setup


def dashboard(client: TestClient, months: int | None = None) -> dict:
    response = client.get("/api/dashboard" if months is None else f"/api/dashboard?months={months}")
    assert response.status_code == 200, response.text
    return response.json()


def half_up(total_hundredths: int) -> int:
    """Round hundredths of a dollar to whole dollars, half up, a different way from the code under test."""
    return int((Decimal(total_hundredths) / 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def months_by_key(figures: dict) -> dict[str, tuple[int, int]]:
    return {m["month"]: (m["revenue"], m["deals"]) for m in figures["by_month"]}


# --- DSH-1: the selector ---------------------------------------------------------------------


def test_dsh1_the_window_starts_at_6_months_and_the_selector_gives_3_6_or_12(client: TestClient):
    assert dashboard(client)["months"] == 6
    for months in (3, 6, 12):
        figures = dashboard(client, months)
        assert figures["months"] == months and len(figures["by_month"]) == months
        assert figures["by_month"][-1]["month"] == "2026-06"


def test_dsh1_any_other_window_is_refused(client: TestClient):
    for value in ("5", "0", "24", "x"):
        assert client.get(f"/api/dashboard?months={value}").status_code == 422


# --- DSH-2: the four figures, RUL-10 ---------------------------------------------------------


def build_mixed(client: TestClient) -> None:
    org, contact = setup(client)
    other_org = make_org(client, "Beta Co")
    other = make_contact(client, other_org["id"], "Ben Ode")
    # Open: 1010 at 5% twice, in two stages, so rounding each stage differs from rounding the whole.
    make_deal(
        client,
        org["id"],
        contact["id"],
        name="O1",
        stage="new",
        value=1010,
        probability=5,
        close_date="2026-06-01",
    )  # late
    make_deal(
        client, org["id"], contact["id"], name="O2", stage="qualified", value=1010, probability=5
    )  # no date, not late
    make_deal(
        client,
        other_org["id"],
        other["id"],
        name="O3",
        stage="proposal",
        value=20000,
        probability=40,
        close_date="2026-07-01",
    )
    make_deal(
        client,
        other_org["id"],
        other["id"],
        name="O4",
        stage="negotiation",
        value=30000,
        probability=70,
        close_date="2026-06-15",
    )  # today
    # Won: the last day of this month counts, and so does the first day of the sixth month back. A day before it doesn't.
    make_deal(
        client,
        org["id"],
        contact["id"],
        name="W1",
        stage="won",
        value=10000,
        close_date="2026-06-30",
    )
    make_deal(
        client,
        org["id"],
        contact["id"],
        name="W2",
        stage="won",
        value=5000,
        close_date="2026-01-01",
    )
    make_deal(
        client,
        org["id"],
        contact["id"],
        name="W3",
        stage="won",
        value=7000,
        close_date="2025-12-31",
    )
    make_deal(
        client,
        org["id"],
        contact["id"],
        name="L1",
        stage="lost",
        value=4000,
        close_date="2026-06-01",
    )


def test_dsh2_open_pipeline_expected_revenue_and_attention_counts(client: TestClient):
    build_mixed(client)
    tiles = dashboard(client)["tiles"]
    assert tiles["open_value"] == 1010 + 1010 + 20000 + 30000
    assert tiles["open_count"] == 4
    # RUL-10: value times probability, summed, then rounded once. The sum is 2,910,100 hundredths.
    assert (
        tiles["expected_revenue"] == half_up(1010 * 5 + 1010 * 5 + 20000 * 40 + 30000 * 70) == 29101
    )
    assert tiles["late_deals"] == 1  # a deal due today isn't late, and neither is one with no date


def test_dsh2_the_tile_rounds_once_while_each_stage_row_rounds_by_itself(client: TestClient):
    build_mixed(client)
    figures = dashboard(client)
    rows = {row["stage"]: row for row in figures["pipeline"]}
    assert (rows["new"]["expected"], rows["qualified"]["expected"]) == (
        51,
        51,
    )  # 50.5 each, rounded half up
    # The tile is rounded from the whole sum, so it can differ by a dollar from the rows added up. That is the rule.
    assert figures["tiles"]["expected_revenue"] == 29101
    assert (
        sum(row["expected"] for row in figures["pipeline"]) == 51 + 51 + 8000 + 21000
    )  # 29,102, a dollar more than the tile


def test_dsh2_won_revenue_and_the_deal_count_cover_the_selected_months(client: TestClient):
    build_mixed(client)
    six = dashboard(client, 6)["tiles"]
    assert (six["won_value"], six["won_count"]) == (
        10000 + 5000,
        2,
    )  # W3 closed on 31 Dec, a day outside
    three = dashboard(client, 3)["tiles"]
    assert (three["won_value"], three["won_count"]) == (10000, 1)
    twelve = dashboard(client, 12)["tiles"]
    assert (twelve["won_value"], twelve["won_count"]) == (10000 + 5000 + 7000, 3)


def test_dsh2_overdue_follow_ups_are_counted_beside_the_late_deals(client: TestClient):
    _, contact = setup(client)
    logged(client, "contacts", contact["id"], description="Old", follow_up_date="2026-05-01")
    logged(client, "contacts", contact["id"], description="Yesterday", follow_up_date="2026-06-14")
    logged(client, "contacts", contact["id"], description="Today", follow_up_date="2026-06-15")
    logged(client, "contacts", contact["id"], description="Later", follow_up_date="2026-06-16")
    done = logged(
        client, "contacts", contact["id"], description="Done", follow_up_date="2026-06-01"
    )
    client.patch(f"/api/activities/{done['id']}", json={"follow_up_done": True})
    assert dashboard(client)["tiles"]["overdue_follow_ups"] == 2


def test_dsh2_an_empty_database_gives_zeros(client: TestClient):
    figures = dashboard(client)
    assert figures["tiles"] == {
        "open_value": 0,
        "open_count": 0,
        "expected_revenue": 0,
        "won_value": 0,
        "won_count": 0,
        "overdue_follow_ups": 0,
        "late_deals": 0,
    }
    assert (
        figures["followups"] == []
        and figures["recent"] == []
        and figures["lost"] == {"deals": 0, "value": 0}
    )


# --- DSH-3, RUL-11: months -------------------------------------------------------------------


def test_rul11_deals_count_in_the_month_of_their_close_date_edges_included(client: TestClient):
    org, contact = setup(client)
    for name, value, close in [
        ("A", 1000, "2026-04-30"),  # last day of April
        ("B", 2000, "2026-05-01"),  # first day of May
        ("C", 4000, "2026-05-31"),  # last day of May
        ("D", 8000, "2026-06-01"),  # first day of June
        ("E", 16000, "2026-06-30"),  # last day of this month, after today
        ("F", 32000, "2025-12-31"),  # a day before the six month window
        ("G", 64000, "2026-01-01"),  # the first day of it
    ]:
        make_deal(
            client, org["id"], contact["id"], name=name, stage="won", value=value, close_date=close
        )
    six = months_by_key(dashboard(client, 6))
    assert six == {
        "2026-01": (64000, 1),
        "2026-02": (0, 0),
        "2026-03": (0, 0),
        "2026-04": (1000, 1),
        "2026-05": (2000 + 4000, 2),
        "2026-06": (8000 + 16000, 2),
    }
    three = months_by_key(dashboard(client, 3))
    assert three == {"2026-04": (1000, 1), "2026-05": (6000, 2), "2026-06": (24000, 2)}


def test_dsh3_twelve_months_show_every_month_with_nothing_as_zero(client: TestClient):
    org, contact = setup(client)
    make_deal(client, org["id"], contact["id"], stage="won", value=5000, close_date="2025-12-31")
    figures = dashboard(client, 12)
    assert [m["month"] for m in figures["by_month"]] == [
        "2025-07",
        "2025-08",
        "2025-09",
        "2025-10",
        "2025-11",
        "2025-12",
        "2026-01",
        "2026-02",
        "2026-03",
        "2026-04",
        "2026-05",
        "2026-06",
    ]
    assert [m["revenue"] for m in figures["by_month"]] == [0, 0, 0, 0, 0, 5000, 0, 0, 0, 0, 0, 0]


def test_dsh3_open_and_lost_deals_are_not_revenue(client: TestClient):
    org, contact = setup(client)
    make_deal(
        client, org["id"], contact["id"], stage="negotiation", value=9000, close_date="2026-06-10"
    )
    make_deal(client, org["id"], contact["id"], stage="lost", value=9000, close_date="2026-06-10")
    assert dashboard(client)["tiles"]["won_value"] == 0


# --- DSH-4: open pipeline by stage -----------------------------------------------------------


def test_dsh4_the_pipeline_has_the_four_open_stages_with_deals_value_and_expected(
    client: TestClient,
):
    build_mixed(client)
    rows = {row["stage"]: row for row in dashboard(client)["pipeline"]}
    assert list(rows) == ["new", "qualified", "proposal", "negotiation"]
    assert rows["proposal"] == {
        "stage": "proposal",
        "name": "Proposal",
        "deals": 1,
        "value": 20000,
        "expected": 8000,
    }
    assert rows["negotiation"] == {
        "stage": "negotiation",
        "name": "Negotiation",
        "deals": 1,
        "value": 30000,
        "expected": 21000,
    }
    assert (rows["new"]["deals"], rows["new"]["value"]) == (1, 1010)


def test_dsh4_a_stage_with_no_deals_is_still_listed(client: TestClient):
    org, contact = setup(client)
    make_deal(client, org["id"], contact["id"], stage="qualified", value=500, probability=20)
    rows = {row["stage"]: row for row in dashboard(client)["pipeline"]}
    assert rows["new"] == {"stage": "new", "name": "New", "deals": 0, "value": 0, "expected": 0}
    assert rows["qualified"]["expected"] == 100


# --- DSH-5: the funnel -----------------------------------------------------------------------


def build_funnel(client: TestClient) -> None:
    org, contact = setup(client)

    def deal(name: str, value: int, stage: str = "new") -> dict:
        return make_deal(client, org["id"], contact["id"], name=name, value=value, stage=stage)

    deal("No history", 1000)  # created at New, never moved
    deal("Created at Qualified", 2000, "qualified")  # no moves, so its current stage counts
    lost_late = deal("Lost at Proposal", 4000)
    for stage in ("qualified", "proposal", "lost"):
        assert (
            client.patch(f"/api/deals/{lost_late['id']}", json={"stage": stage}).status_code == 200
        )
    deal("Created into Lost", 8000, "lost")  # one move, New to Lost
    deal("Created at Won", 16000, "won")
    deal("Negotiating", 3000, "negotiation")


def test_dsh5_each_row_counts_the_deals_that_reached_it_with_the_carried_on_percentage(
    client: TestClient,
):
    build_funnel(client)
    rows = dashboard(client)["funnel"]
    assert [(r["stage"], r["deals"], r["value"], r["carried_on"]) for r in rows] == [
        ("new", 6, 1000 + 2000 + 4000 + 8000 + 16000 + 3000, None),
        ("qualified", 4, 2000 + 4000 + 16000 + 3000, 74),  # 25000 / 34000 = 73.5
        ("proposal", 3, 4000 + 16000 + 3000, 92),  # 23000 / 25000
        ("negotiation", 2, 16000 + 3000, 83),  # 19000 / 23000 = 82.6
        ("won", 1, 16000, 84),  # 16000 / 19000 = 84.2
    ]
    assert [r["name"] for r in rows] == ["New", "Qualified", "Proposal", "Negotiation", "Won"]


def test_dsh5_lost_is_a_total_under_the_funnel(client: TestClient):
    build_funnel(client)
    assert dashboard(client)["lost"] == {"deals": 2, "value": 4000 + 8000}


def test_dsh5_the_funnel_is_not_cut_by_the_selector(client: TestClient):
    build_funnel(client)
    assert dashboard(client, 3)["funnel"] == dashboard(client, 12)["funnel"]


def test_dsh5_an_empty_funnel_has_no_percentages(client: TestClient):
    rows = dashboard(client)["funnel"]
    assert [(r["deals"], r["value"], r["carried_on"]) for r in rows] == [(0, 0, None)] * 5


# --- DSH-6: follow-ups -----------------------------------------------------------------------


def test_dsh6_overdue_first_oldest_first_then_the_next_14_days_soonest_first(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"])
    # Logged out of order on purpose.
    for when, text in [
        ("2026-06-20", "In five days"),
        ("2026-06-10", "Overdue by five"),
        ("2026-06-29", "Day 14, in"),
        ("2026-06-15", "Today"),
        ("2026-06-30", "Day 15, out"),
        ("2026-06-01", "Overdue by fourteen"),
        ("2026-09-01", "Far away"),
    ]:
        logged(client, "deals", deal["id"], description=text, follow_up_date=when)
    texts = [item["description"] for item in dashboard(client)["followups"]]
    assert texts == [
        "Overdue by fourteen",
        "Overdue by five",
        "Today",
        "In five days",
        "Day 14, in",
    ]


def test_dsh6_a_follow_up_that_is_done_is_not_listed(client: TestClient):
    _, contact = setup(client)
    kept = logged(
        client, "contacts", contact["id"], description="Kept", follow_up_date="2026-06-10"
    )
    gone = logged(
        client, "contacts", contact["id"], description="Done", follow_up_date="2026-06-12"
    )
    client.patch(f"/api/activities/{gone['id']}", json={"follow_up_done": True})
    assert [item["id"] for item in dashboard(client)["followups"]] == [kept["id"]]


def test_dsh6_a_follow_up_says_what_it_is_about_and_who_and_which_organization(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], name="Office fit-out")
    on_deal = logged(
        client,
        "deals",
        deal["id"],
        kind="email",
        description="Send the quote",
        follow_up_date="2026-06-10",
    )
    on_contact = logged(
        client,
        "contacts",
        contact["id"],
        kind="call",
        description="Call back",
        follow_up_date="2026-06-12",
    )
    first, second = dashboard(client)["followups"]
    assert first == {
        "id": on_deal["id"],
        "kind": "email",
        "description": "Send the quote",
        "follow_up_date": "2026-06-10",
        "contact_id": None,
        "deal_id": deal["id"],
        "subject": "Office fit-out",
        "organization": "Acme Ltd",
        "created_at": ANY,  # the server's clock
        "added_by": "Sam Lee",
    }
    assert (
        second["id"],
        second["kind"],
        second["subject"],
        second["organization"],
        second["contact_id"],
        second["deal_id"],
    ) == (
        on_contact["id"],
        "call",
        "Ana Silva",
        "Acme Ltd",
        contact["id"],
        None,
    )


def test_dsh6_the_same_date_keeps_the_order_it_was_logged_in(client: TestClient):
    _, contact = setup(client)
    first = logged(
        client, "contacts", contact["id"], description="First", follow_up_date="2026-06-20"
    )
    second = logged(
        client, "contacts", contact["id"], description="Second", follow_up_date="2026-06-20"
    )
    assert [item["id"] for item in dashboard(client)["followups"]] == [first["id"], second["id"]]


def test_dsh6_every_overdue_follow_up_is_listed_however_old(client: TestClient):
    _, contact = setup(client)
    for day in range(1, 8):
        logged(
            client,
            "contacts",
            contact["id"],
            description=f"Old {day}",
            follow_up_date=f"2025-0{day}-01",
        )
    figures = dashboard(client)
    assert len(figures["followups"]) == 7 and figures["tiles"]["overdue_follow_ups"] == 7


# --- DSH-7: recent activity ------------------------------------------------------------------


def test_dsh7_the_latest_10_entries_of_any_kind_newest_first(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], name="Fleet tracking")
    for day in range(1, 13):
        logged(
            client,
            "deals",
            deal["id"],
            description=f"Entry {day:02d}",
            occurred_at=f"2026-05-{day:02d}T09:00:00Z",
        )
    recent = dashboard(client)["recent"]
    assert [item["description"] for item in recent] == [
        f"Entry {day:02d}" for day in range(12, 2, -1)
    ]
    assert all(
        item["deal_id"] == deal["id"]
        and item["subject"] == "Fleet tracking"
        and item["organization"] == "Acme Ltd"
        for item in recent
    )


def test_dsh7_entries_the_app_wrote_are_included_and_name_what_they_are_about(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(client, org["id"], contact["id"], name="Fleet tracking", stage="proposal")
    logged(
        client,
        "contacts",
        contact["id"],
        kind="note",
        description="Old note",
        occurred_at="2026-05-01T09:00:00Z",
    )
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"})
    recent = dashboard(client)["recent"]
    kinds = [item["kind"] for item in recent]
    assert sorted(kinds[:2]) == ["became_customer", "stage_move"] and kinds[2] == "note"
    move = next(item for item in recent if item["kind"] == "stage_move")
    assert (move["description"], move["subject"], move["deal_id"], move["contact_id"]) == (
        "Moved from Proposal to Won",
        "Fleet tracking",
        deal["id"],
        None,
    )
    customer = next(item for item in recent if item["kind"] == "became_customer")
    assert (customer["subject"], customer["organization"], customer["contact_id"]) == (
        "Ana Silva",
        "Acme Ltd",
        contact["id"],
    )
    assert move["occurred_at"].endswith("Z")


def test_dsh7_fewer_than_10_entries_shows_them_all(client: TestClient):
    _, contact = setup(client)
    logged(client, "contacts", contact["id"], description="Only one")
    assert len(dashboard(client)["recent"]) == 1


# --- DSH-8: always right ---------------------------------------------------------------------


def test_dsh8_winning_a_deal_shows_in_the_next_request(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(
        client,
        org["id"],
        contact["id"],
        stage="negotiation",
        value=12000,
        probability=70,
        close_date="2026-06-20",
    )
    before = dashboard(client)
    assert (before["tiles"]["open_value"], before["tiles"]["won_value"]) == (12000, 0)

    client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"})
    after = dashboard(client)
    assert (
        after["tiles"]["open_value"],
        after["tiles"]["open_count"],
        after["tiles"]["expected_revenue"],
    ) == (0, 0, 0)
    assert (after["tiles"]["won_value"], after["tiles"]["won_count"]) == (12000, 1)
    assert months_by_key(after)["2026-06"] == (12000, 1)
    assert after["funnel"][-1]["value"] == 12000
    assert {r["stage"]: r["value"] for r in after["pipeline"]}["negotiation"] == 0


def test_dsh8_a_new_overdue_follow_up_and_a_tick_show_in_the_next_request(client: TestClient):
    _, contact = setup(client)
    assert dashboard(client)["tiles"]["overdue_follow_ups"] == 0
    entry = logged(
        client, "contacts", contact["id"], description="Chase", follow_up_date="2026-06-10"
    )
    figures = dashboard(client)
    assert figures["tiles"]["overdue_follow_ups"] == 1 and [
        f["id"] for f in figures["followups"]
    ] == [entry["id"]]
    assert figures["recent"][0]["id"] == entry["id"]

    client.patch(f"/api/activities/{entry['id']}", json={"follow_up_done": True})
    figures = dashboard(client)
    assert figures["tiles"]["overdue_follow_ups"] == 0 and figures["followups"] == []


def test_dsh8_deleting_a_deal_takes_it_off_the_dashboard(client: TestClient):
    org, contact = setup(client)
    deal = make_deal(
        client, org["id"], contact["id"], stage="won", value=7000, close_date="2026-06-10"
    )
    assert dashboard(client)["tiles"]["won_count"] == 1
    client.delete(f"/api/deals/{deal['id']}")
    figures = dashboard(client)
    assert (
        figures["tiles"]["won_count"] == 0
        and figures["funnel"][0]["deals"] == 0
        and figures["recent"] != []
    )  # the customer entry stays


# --- The sample data: figures against the list endpoints -------------------------------------


def test_dsh8_the_sample_datas_figures_match_the_deals_endpoint(seeded_client: TestClient):
    today = date(2026, 6, 15)
    listed = seeded_client.get("/api/deals").json()
    open_deals = [
        d for d in listed if d["stage"] in ("new", "qualified", "proposal", "negotiation")
    ]
    won = [d for d in listed if d["stage"] == "won"]
    figures = dashboard(seeded_client, 6)

    assert figures["tiles"]["open_count"] == len(open_deals)
    assert figures["tiles"]["open_value"] == sum(d["value"] for d in open_deals)
    assert figures["tiles"]["expected_revenue"] == half_up(
        sum(d["value"] * d["probability"] for d in open_deals)
    )
    assert figures["tiles"]["late_deals"] == sum(
        1 for d in open_deals if d["close_date"] and date.fromisoformat(d["close_date"]) < today
    )

    in_window = [d for d in won if "2026-01-01" <= d["close_date"] <= "2026-06-30"]
    assert figures["tiles"]["won_count"] == len(in_window)
    assert figures["tiles"]["won_value"] == sum(d["value"] for d in in_window)
    for month, (revenue, count) in months_by_key(figures).items():
        deals_in_month = [d for d in won if d["close_date"].startswith(month)]
        assert (revenue, count) == (sum(d["value"] for d in deals_in_month), len(deals_in_month))
    assert figures["lost"] == {
        "deals": sum(1 for d in listed if d["stage"] == "lost"),
        "value": sum(d["value"] for d in listed if d["stage"] == "lost"),
    }
    # The funnel narrows from New to Won, and Won holds at least every deal that is Won now.
    values = [row["value"] for row in figures["funnel"]]
    assert values == sorted(values, reverse=True)
    assert figures["funnel"][-1]["deals"] == len(won)


def test_dsh6_and_7_the_sample_data_fills_the_lists(seeded_client: TestClient):
    figures = dashboard(seeded_client)
    assert len(figures["recent"]) == 10
    assert len(figures["followups"]) >= 8
    dates = [item["follow_up_date"] for item in figures["followups"]]
    assert dates == sorted(dates)
    assert dates[0] < "2026-06-15" <= dates[-1] <= "2026-06-29"
    assert figures["tiles"]["overdue_follow_ups"] == sum(1 for d in dates if d < "2026-06-15")
