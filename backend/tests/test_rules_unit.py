"""Rules that need no database: the stages, RUL-8 (late), RUL-10 (expected revenue), DSH-5 (the funnel's math) and DSH-1 (month windows). The browser runs the same cases (`lib/dates.test.ts`)."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest

from app.dashboard.periods import month_window
from app.deals import stages

CASES = json.loads((Path(__file__).parent / "late_cases.json").read_text(encoding="utf-8"))


def _day(value: str | None) -> date | None:
    return date.fromisoformat(value) if value else None


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_rul8_is_late(case: dict):
    assert (
        stages.is_late(case["stage"], _day(case["close_date"]), date.fromisoformat(case["today"]))
        is case["late"]
    )


def test_rul6_the_usual_probabilities():
    assert {s.key: s.usual_probability for s in stages.STAGES} == {
        "new": 5,
        "qualified": 20,
        "proposal": 40,
        "negotiation": 70,
        "won": 100,
        "lost": 0,
    }


def test_pip1_the_stages_run_in_pipeline_order_and_only_won_and_lost_are_closed():
    assert stages.STAGE_KEYS == ("new", "qualified", "proposal", "negotiation", "won", "lost")
    assert stages.OPEN_STAGE_KEYS == ("new", "qualified", "proposal", "negotiation")
    assert stages.CLOSED_STAGE_KEYS == ("won", "lost")
    assert [stages.stage_name(key) for key in stages.STAGE_KEYS] == [
        "New",
        "Qualified",
        "Proposal",
        "Negotiation",
        "Won",
        "Lost",
    ]


# --- DSH-5: furthest stage reached ---------------------------------------------------------------


def test_dsh5_a_deal_with_no_history_counts_at_its_current_stage():
    assert stages.furthest_stage("new") == "new"
    assert stages.furthest_stage("qualified") == "qualified"
    assert stages.furthest_stage("negotiation", []) == "negotiation"


def test_dsh5_the_furthest_stage_is_the_highest_of_the_current_one_and_every_move():
    moves = [("new", "qualified"), ("qualified", "proposal"), ("proposal", "negotiation")]
    assert stages.furthest_stage("negotiation", moves) == "negotiation"
    assert stages.furthest_stage("won", [*moves, ("negotiation", "won")]) == "won"
    # A deal that went back a stage still reached the furthest one.
    assert (
        stages.furthest_stage("qualified", [*moves, ("negotiation", "qualified")]) == "negotiation"
    )
    # Moves in any order give the same answer.
    assert stages.furthest_stage("won", list(reversed([*moves, ("negotiation", "won")]))) == "won"


def test_dsh5_lost_is_left_out_so_a_deal_lost_at_proposal_reached_proposal():
    moves = [("new", "qualified"), ("qualified", "proposal"), ("proposal", "lost")]
    assert stages.furthest_stage("lost", moves) == "proposal"


def test_dsh5_a_deal_created_straight_into_lost_or_lost_with_no_history_counts_at_new():
    assert stages.furthest_stage("lost", [("new", "lost")]) == "new"
    assert stages.furthest_stage("lost") == "new"


# --- RUL-10: expected revenue is rounded once, after summing -------------------------------------


def test_rul10_expected_revenue_rounds_once_after_summing():
    # Each deal is worth 50.5. Rounding each one to 51 would make 102. Summed first it is 101.
    deals = [(1010, 5), (1010, 5)]
    assert stages.expected_revenue(deals) == 101
    assert sum(stages.expected_revenue([deal]) for deal in deals) == 102


def test_rul10_expected_revenue_rounds_half_up_and_handles_nothing():
    assert stages.expected_revenue([(10, 5)]) == 1  # 0.5
    assert stages.expected_revenue([(1, 49)]) == 0  # 0.49
    assert stages.expected_revenue([(48000, 70), (20000, 40)]) == 41600
    assert stages.expected_revenue([]) == 0
    assert stages.expected_revenue([(0, 100)]) == 0


# --- DSH-5: the carried-on percentage ------------------------------------------------------------


def test_dsh5_carried_on_is_this_stages_value_over_the_one_before_in_whole_percent():
    assert stages.carried_on(91, 100) == 91
    assert stages.carried_on(1, 3) == 33
    assert stages.carried_on(2, 3) == 67
    assert stages.carried_on(1, 8) == 13  # 12.5 rounds up
    assert stages.carried_on(0, 100) == 0
    assert stages.carried_on(100, 100) == 100


def test_dsh5_carried_on_is_nothing_when_the_stage_before_was_empty():
    assert stages.carried_on(0, 0) is None
    assert stages.carried_on(500, 0) is None


# --- DSH-1: month windows ------------------------------------------------------------------------


def test_dsh1_a_window_is_the_last_n_calendar_months_including_this_one():
    for months in (3, 6, 12):
        window = month_window(date(2026, 6, 15), months)
        assert len(window) == months
        assert window[-1].key == "2026-06"
    assert [m.key for m in month_window(date(2026, 6, 15), 3)] == ["2026-04", "2026-05", "2026-06"]


def test_dsh1_each_month_has_its_first_and_last_day():
    april, may, june = month_window(date(2026, 6, 15), 3)
    assert (april.start, april.end) == (date(2026, 4, 1), date(2026, 4, 30))
    assert (may.start, may.end) == (date(2026, 5, 1), date(2026, 5, 31))
    assert (june.start, june.end) == (date(2026, 6, 1), date(2026, 6, 30))


def test_dsh1_a_window_runs_across_a_year_boundary_and_a_leap_february():
    assert [m.key for m in month_window(date(2026, 2, 10), 6)] == [
        "2025-09",
        "2025-10",
        "2025-11",
        "2025-12",
        "2026-01",
        "2026-02",
    ]
    assert month_window(date(2026, 2, 10), 12)[0].key == "2025-03"
    feb = month_window(date(2024, 3, 1), 3)[1]
    assert (feb.key, feb.end) == ("2024-02", date(2024, 2, 29))
    assert month_window(date(2026, 2, 10), 1)[0].end == date(2026, 2, 28)


def test_dsh1_the_windows_of_two_days_in_one_month_are_the_same():
    assert month_window(date(2026, 6, 1), 6) == month_window(date(2026, 6, 30), 6)


def test_dsh1_a_window_needs_at_least_one_month():
    with pytest.raises(ValueError):
        month_window(date(2026, 6, 15), 0)
