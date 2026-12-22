"""SEED-1 to SEED-8, RUN-2 and RUN-4, and concern 1 (the reset command is safe)."""

from __future__ import annotations

import sqlite3
from collections import Counter, defaultdict
from datetime import UTC, date, datetime, timedelta
from itertools import pairwise
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select, update

from app import tables
from app.config import load_settings
from app.db import make_engine
from app.main import create_app
from app.seed import __main__ as seed_command
from app.seed.generate import build_dataset, reset
from tests.conftest import TODAY, api_client, fastapi_app

OPEN = ("new", "qualified", "proposal", "negotiation")


def rows(engine: Engine, table):
    with engine.connect() as conn:
        return [row._asdict() for row in conn.execute(select(table).order_by(table.c.id))]


def last_twelve_months(today: date) -> list[tuple[int, int]]:
    index = today.year * 12 + today.month - 1
    return [((index - back) // 12, (index - back) % 12 + 1) for back in range(11, -1, -1)]


def monthly_revenue(deals: list[dict], today: date) -> dict[tuple[int, int], tuple[int, int]]:
    """(count, revenue) of Won deals for each of the last 12 months, worked out here and not by the seed."""
    result = {month: (0, 0) for month in last_twelve_months(today)}
    for deal in deals:
        if deal["stage"] == "won":
            key = (deal["close_date"].year, deal["close_date"].month)
            if key in result:
                count, revenue = result[key]
                result[key] = (count + 1, revenue + deal["value"])
    return result


@pytest.fixture
def data():
    return build_dataset(TODAY)


# --- SEED-1 to SEED-5 -------------------------------------------------------------------------


def test_seed1_about_24_organizations_48_contacts_and_48_deals_in_many_industries(data):
    assert len(data.organizations) == 24
    assert len(data.contacts) == 48
    assert len(data.deals) == 48
    assert len({org["industry"] for org in data.organizations}) >= 10
    # No two organizations or contacts share a name.
    assert len({org["name"] for org in data.organizations}) == 24
    assert len({contact["name"] for contact in data.contacts}) == 48
    assert len({deal["name"] for deal in data.deals}) == 48


def test_seed1_every_deal_has_a_contact_who_works_at_the_deals_organization(data):
    org_of_contact = {c["id"]: c["organization_id"] for c in data.contacts}
    assert all(org_of_contact[d["contact_id"]] == d["organization_id"] for d in data.deals)


def test_seed2_contacts_at_every_status_and_won_main_contacts_are_customers(data):
    assert Counter(c["status"] for c in data.contacts) == {
        "lead": 14,
        "qualified": 14,
        "customer": 20,
    }
    status = {c["id"]: c["status"] for c in data.contacts}
    won_contacts = {d["contact_id"] for d in data.deals if d["stage"] == "won"}
    assert won_contacts and all(status[cid] == "customer" for cid in won_contacts)


def test_seed3_deals_at_every_stage(data):
    assert Counter(d["stage"] for d in data.deals) == {
        "new": 6,
        "qualified": 6,
        "proposal": 5,
        "negotiation": 5,
        "won": 20,
        "lost": 6,
    }


def test_seed3_every_one_of_the_last_12_months_has_a_won_deal_and_revenue_varies_and_trends_up(
    data,
):
    by_month = monthly_revenue(data.deals, TODAY)
    counts = [count for count, _ in by_month.values()]
    revenue = [amount for _, amount in by_month.values()]
    assert min(counts) >= 1
    assert max(counts) >= 3 and counts.count(2) >= 2  # some months have two or three
    assert len(set(revenue)) >= 10  # it varies
    assert sum(revenue[6:]) > 2 * sum(revenue[:6])  # and it trends up
    # Every Won deal closed inside those 12 months, and none in the future.
    assert all(d["close_date"] <= TODAY for d in data.deals if d["stage"] == "won")


def test_seed3_at_least_four_open_deals_are_late_and_the_rest_close_in_the_coming_months(data):
    open_deals = [d for d in data.deals if d["stage"] in OPEN]
    late = [d for d in open_deals if d["close_date"] < TODAY]
    assert len(late) >= 4
    assert all(d["close_date"] >= TODAY for d in open_deals if d not in late)
    assert max(d["close_date"] for d in open_deals) > TODAY + timedelta(days=90)


def test_seed3_probabilities_follow_the_stage_unless_set_by_hand(data):
    usual = {"new": 5, "qualified": 20, "proposal": 40, "negotiation": 70, "won": 100, "lost": 0}
    off = [d for d in data.deals if d["probability"] != usual[d["stage"]]]
    assert 1 <= len(off) <= 4  # a few hand-set probabilities show that they are kept
    assert all(d["stage"] in OPEN for d in off)


def test_seed4_about_120_activities_over_six_months(data):
    human = [a for a in data.activities if a["kind"] in ("note", "call", "email")]
    assert 110 <= len(human) <= 130
    assert Counter(a["kind"] for a in human).keys() == {"note", "call", "email"}
    earliest = datetime.combine(TODAY - timedelta(days=180), datetime.min.time())
    assert all(
        earliest <= a["occurred_at"] <= datetime.combine(TODAY, datetime.max.time()) for a in human
    )
    # Each one is about exactly one contact or one deal (the table enforces it too).
    assert all((a["contact_id"] is None) != (a["deal_id"] is None) for a in data.activities)
    assert all(a["description"].strip() for a in data.activities)


def test_seed4_no_deal_or_contact_has_the_same_text_logged_twice(data):
    """The texts come from short lists, so the generator skips one already on that record."""
    seen = Counter(
        (a["contact_id"], a["deal_id"], a["description"])
        for a in data.activities
        if a["kind"] in ("note", "call", "email")
    )
    assert [key for key, times in seen.items() if times > 1] == []


def test_seed4_each_deals_history_is_in_order_and_ends_at_its_stage(data):
    moves_by_deal = defaultdict(list)
    for activity in data.activities:
        if activity["kind"] == "stage_move":
            moves_by_deal[activity["deal_id"]].append(activity)
    for deal in data.deals:
        moves = sorted(moves_by_deal[deal["id"]], key=lambda a: a["occurred_at"])
        if not moves:
            assert deal["stage"] == "new", f"{deal['name']} has no history but is not New"
            continue
        assert moves[0]["from_stage"] == "new"
        assert moves[-1]["to_stage"] == deal["stage"]
        for before, after in pairwise(moves):
            assert before["to_stage"] == after["from_stage"]
            assert before["occurred_at"] <= after["occurred_at"]
        assert all(
            m["description"] == f"Moved from {m['from_stage'].title()} to {m['to_stage'].title()}"
            for m in moves
        )
        # The deal closed on the day of its last move.
        if deal["stage"] in ("won", "lost"):
            assert moves[-1]["occurred_at"].date() == deal["close_date"]


def test_seed4_a_stage_move_never_comes_before_the_deal_existed(data):
    created = {d["id"]: d["created_at"] for d in data.deals}
    assert all(
        a["occurred_at"] >= created[a["deal_id"]]
        for a in data.activities
        if a["kind"] == "stage_move"
    )


def test_seed5_follow_ups_due_soon_overdue_and_done(data):
    follow_ups = [a for a in data.activities if a["follow_up_date"] is not None]
    pending = [a for a in follow_ups if not a["follow_up_done"]]
    overdue = [a for a in pending if a["follow_up_date"] < TODAY]
    soon = [a for a in pending if TODAY <= a["follow_up_date"] <= TODAY + timedelta(days=14)]
    assert len(soon) >= 8
    assert len(overdue) >= 5
    assert any(a["follow_up_done"] for a in follow_ups)
    assert all(
        a["follow_up_date"] is not None for a in follow_ups if a["follow_up_done"]
    )  # done needs a follow-up
    # A follow-up never comes before the activity it belongs to.
    assert all(
        a["follow_up_date"] >= a["occurred_at"].date()
        for a in follow_ups
        if not a["follow_up_done"]
    )


def test_seed2_made_by_the_app_a_customer_entry_for_every_won_main_contact(data):
    # Call 12: each customer who is the main contact of a Won deal has a became_customer entry on the close date.
    entries = {a["contact_id"]: a for a in data.activities if a["kind"] == "became_customer"}
    won = [d for d in data.deals if d["stage"] == "won"]
    assert set(entries) == {d["contact_id"] for d in won}
    for contact_id, entry in entries.items():
        first_win = min((d["close_date"], d["name"]) for d in won if d["contact_id"] == contact_id)
        assert entry["occurred_at"].date() == first_win[0]
        assert entry["description"] == f"Became a customer when {first_win[1]} was won"


# --- SEED-6, SEED-7, SEED-8 -------------------------------------------------------------------


def test_seed6_all_dates_are_counted_from_the_day_of_seeding():
    first, second = date(2026, 6, 15), date(2027, 2, 3)
    a, b = build_dataset(first), build_dataset(second)
    shift = (second - first).days
    # An open deal's date moves with the day.
    for old, new in zip(a.deals, b.deals):
        if old["stage"] in OPEN:
            assert new["close_date"] - old["close_date"] == timedelta(days=shift)
    # And everything that depends on the calendar still holds on the new day.
    for day, dataset in ((first, a), (second, b)):
        by_month = monthly_revenue(dataset.deals, day)
        assert min(count for count, _ in by_month.values()) >= 1
        assert len([d for d in dataset.deals if d["stage"] in OPEN and d["close_date"] < day]) >= 4
        pending = [x for x in dataset.activities if x["follow_up_date"] and not x["follow_up_done"]]
        assert len([x for x in pending if x["follow_up_date"] < day]) >= 5
        assert (
            len([x for x in pending if day <= x["follow_up_date"] <= day + timedelta(days=14)]) >= 8
        )
        assert all(d["close_date"] <= day for d in dataset.deals if d["stage"] == "won")


def test_seed6_a_month_with_few_days_gone_still_has_won_deals_for_every_month():
    # The first of a month: this month's Won deals all close on the 1st, not in the future.
    day = date(2026, 3, 1)
    dataset = build_dataset(day)
    assert all(d["close_date"] <= day for d in dataset.deals if d["stage"] == "won")
    assert min(count for count, _ in monthly_revenue(dataset.deals, day).values()) >= 1


def test_seed6_seeding_early_in_the_day_leaves_nothing_in_the_future():
    now = datetime(2026, 6, 15, 8, 0, tzinfo=UTC)
    dataset = build_dataset(TODAY, now)
    assert max(a["occurred_at"] for a in dataset.activities) < now.replace(tzinfo=None)


def test_seed7_the_fixed_examples_exist(data):
    orgs = {o["name"]: o for o in data.organizations}
    harbour = orgs["Harbour Logistics"]
    contacts = [c for c in data.contacts if c["organization_id"] == harbour["id"]]
    deals = [d for d in data.deals if d["organization_id"] == harbour["id"]]
    assert len(contacts) == 3 and len(deals) == 2
    on_org = [
        a
        for a in data.activities
        if a["contact_id"] in {c["id"] for c in contacts}
        or a["deal_id"] in {d["id"] for d in deals}
    ]
    assert len(on_org) >= 15  # many activities, counting the entries the app made

    sam = next(c for c in contacts if c["name"] == "Sam Lee")
    assert sorted(d["name"] for d in deals if d["contact_id"] == sam["id"]) == [
        "Fleet tracking",
        "Office fit-out",
    ]
    assert sam["status"] == "customer"

    late = [d for d in data.deals if d["stage"] in OPEN and d["close_date"] < TODAY]
    assert late  # a late deal
    overdue = [
        a
        for a in data.activities
        if a["follow_up_date"] and a["follow_up_date"] < TODAY and not a["follow_up_done"]
    ]
    assert any(
        (TODAY - a["follow_up_date"]).days == 9 for a in overdue
    )  # the "9 days overdue" example


def test_seed8_the_same_inputs_give_the_same_records():
    assert build_dataset(TODAY) == build_dataset(TODAY)


def test_seed8_a_different_day_changes_dates_and_nothing_else():
    a, b = build_dataset(date(2026, 6, 15)), build_dataset(date(2027, 2, 3))
    date_fields = {"created_at", "updated_at", "occurred_at", "close_date", "follow_up_date"}

    def strip(rows_: list[dict]) -> list[dict]:
        return [{k: v for k, v in row.items() if k not in date_fields} for row in rows_]

    assert strip(a.organizations) == strip(b.organizations)
    assert strip(a.contacts) == strip(b.contacts)
    assert strip(a.activities) == strip(b.activities)
    # Deal positions depend on date order, so compare the rest.
    assert [{k: v for k, v in r.items() if k != "position"} for r in strip(a.deals)] == [
        {k: v for k, v in r.items() if k != "position"} for r in strip(b.deals)
    ]


def test_seed8_loading_twice_leaves_identical_rows(seeded_client: TestClient, engine: Engine):
    before = {
        t.name: rows(engine, t)
        for t in (tables.organizations, tables.contacts, tables.deals, tables.activities)
    }
    with engine.begin() as conn:
        reset(conn, TODAY)
        reset(conn, TODAY)
    after = {
        t.name: rows(engine, t)
        for t in (tables.organizations, tables.contacts, tables.deals, tables.activities)
    }
    assert before == after


def test_pip1_the_deals_in_each_column_are_ordered_by_position(data):
    for stage in ("new", "qualified", "proposal", "negotiation", "won", "lost"):
        column = sorted((d for d in data.deals if d["stage"] == stage), key=lambda d: d["position"])
        assert [d["position"] for d in column] == list(range(len(column)))
        dates = [d["close_date"] for d in column]
        # Open columns: soonest first, so late deals sit on top. Won and Lost: newest first.
        assert dates == sorted(dates, reverse=stage in ("won", "lost"))


# --- RUN-2: first start ------------------------------------------------------------------------


def test_run2_a_missing_database_is_created_and_filled(seeded_client: TestClient, engine: Engine):
    with engine.connect() as conn:
        assert (
            conn.execute(select(func.count()).select_from(tables.organizations)).scalar_one() == 24
        )
        assert conn.execute(select(func.count()).select_from(tables.deals)).scalar_one() == 48


def test_run2_a_database_that_exists_but_is_empty_stays_empty(empty_client: TestClient):
    engine = fastapi_app(empty_client).state.engine
    with engine.connect() as conn:
        for table in (tables.organizations, tables.contacts, tables.deals, tables.activities):
            assert conn.execute(select(func.count()).select_from(table)).scalar_one() == 0


def test_run2_data_added_after_the_first_start_is_not_overwritten_on_the_next(
    test_environment: Path,
):
    with TestClient(create_app()) as first, fastapi_app(first).state.engine.begin() as conn:
        conn.execute(
            update(tables.organizations)
            .where(tables.organizations.c.id == 1)
            .values(name="Renamed")
        )
    with TestClient(create_app()) as second, fastapi_app(second).state.engine.connect() as conn:
        assert (
            conn.execute(
                select(tables.organizations.c.name).where(tables.organizations.c.id == 1)
            ).scalar_one()
            == "Renamed"
        )


# --- RUN-4 and concern 1: the reset command -----------------------------------------------------


def test_run4_reset_works_while_another_connection_is_open(
    seeded_client: TestClient, test_environment: Path
):
    app_engine = fastapi_app(seeded_client).state.engine
    # The running app holds a connection with a read in progress.
    reader = app_engine.connect()
    reader.execute(select(tables.organizations))
    other = make_engine(test_environment)
    try:
        with other.begin() as conn:
            conn.execute(update(tables.organizations).values(name="Changed"))
        with other.begin() as conn:
            counts = reset(conn, TODAY)
    finally:
        other.dispose()
        reader.close()
    assert counts["organizations"] == 24
    with app_engine.connect() as conn:
        assert "Changed" not in conn.execute(select(tables.organizations.c.name)).scalars().all()


def test_run4_the_command_backs_up_the_old_rows_then_restores_the_sample_data(
    seeded_client: TestClient, engine: Engine, test_environment: Path
):
    with engine.begin() as conn:
        conn.execute(
            update(tables.organizations)
            .where(tables.organizations.c.id == 1)
            .values(name="My own edit")
        )
    said: list[str] = []
    assert seed_command.main(["--yes"], say=said.append) == 0

    backup = seed_command.backup_path(test_environment)
    assert backup.name == "test.backup.db" and backup.exists()
    old = sqlite3.connect(backup)
    try:
        assert old.execute("select name from organizations where id = 1").fetchone() == (
            "My own edit",
        )
    finally:
        old.close()
    assert rows(engine, tables.organizations)[0]["name"] == "Harbour Logistics"
    assert any("Backed up" in line for line in said) and any(
        "24 organizations" in line for line in said
    )


def test_run4_a_newer_backup_replaces_the_older_one(
    seeded_client: TestClient, engine: Engine, test_environment: Path
):
    assert seed_command.main(["--yes"], say=lambda _: None) == 0
    with engine.begin() as conn:
        conn.execute(
            update(tables.organizations)
            .where(tables.organizations.c.id == 1)
            .values(name="Second edit")
        )
    assert seed_command.main(["--yes"], say=lambda _: None) == 0
    old = sqlite3.connect(seed_command.backup_path(test_environment))
    try:
        assert old.execute("select name from organizations where id = 1").fetchone() == (
            "Second edit",
        )
    finally:
        old.close()


def test_run4_the_command_asks_in_a_terminal_and_does_nothing_on_no(
    seeded_client: TestClient, engine: Engine, test_environment: Path
):
    with engine.begin() as conn:
        conn.execute(
            update(tables.organizations)
            .where(tables.organizations.c.id == 1)
            .values(name="Keep me")
        )
    questions: list[str] = []

    def no(question: str) -> str:
        questions.append(question)
        return "n"

    assert seed_command.main([], is_terminal=lambda: True, ask=no, say=lambda _: None) == 1
    assert len(questions) == 1 and "replaces all data" in questions[0]
    assert rows(engine, tables.organizations)[0]["name"] == "Keep me"
    assert not seed_command.backup_path(test_environment).exists()


def test_run4_a_yes_at_the_prompt_goes_ahead(seeded_client: TestClient, engine: Engine):
    with engine.begin() as conn:
        conn.execute(
            update(tables.organizations)
            .where(tables.organizations.c.id == 1)
            .values(name="Gone soon")
        )
    assert (
        seed_command.main([], is_terminal=lambda: True, ask=lambda _: "y", say=lambda _: None) == 0
    )
    assert rows(engine, tables.organizations)[0]["name"] == "Harbour Logistics"


def test_run4_the_command_makes_no_prompt_without_a_terminal_or_with_yes(seeded_client: TestClient):
    def refuse(_: str) -> str:
        raise AssertionError("it must not ask")

    assert seed_command.main([], is_terminal=lambda: False, ask=refuse, say=lambda _: None) == 0
    assert (
        seed_command.main(["--yes"], is_terminal=lambda: True, ask=refuse, say=lambda _: None) == 0
    )


def test_run4_with_no_database_the_command_just_creates_one(test_environment: Path):
    assert not test_environment.exists()
    assert (
        seed_command.main(
            [],
            is_terminal=lambda: True,
            ask=lambda _: pytest.fail("no question needed"),
            say=lambda _: None,
        )
        == 0
    )
    assert test_environment.exists() and not seed_command.backup_path(test_environment).exists()
    engine = make_engine(test_environment)
    try:
        assert len(rows(engine, tables.deals)) == 48
    finally:
        engine.dispose()


def test_run5_the_command_uses_the_fixed_date_in_test_mode(
    seeded_client: TestClient, engine: Engine
):
    assert load_settings().today() == TODAY
    seed_command.main(["--yes"], say=lambda _: None)
    won = [r for r in rows(engine, tables.deals) if r["stage"] == "won"]
    assert max(r["close_date"] for r in won) <= TODAY


def test_run2_a_first_start_that_was_interrupted_loads_the_sample_data_next_time(
    monkeypatch: pytest.MonkeyPatch,
):
    def interrupted(*_args):
        raise RuntimeError("stopped half way")

    with monkeypatch.context() as patched:
        patched.setattr("app.main.reset", interrupted)
        with pytest.raises(RuntimeError, match="stopped half way"):
            create_app()

    with api_client(create_app()) as next_start:
        assert len(next_start.get("/api/organizations").json()) == 24


def test_run2_log_files_left_by_a_deleted_database_do_not_get_into_the_new_one(
    test_environment: Path,
):
    log = Path(f"{test_environment}-wal")
    with TestClient(create_app()) as first:
        with fastapi_app(first).state.engine.begin() as conn:
            conn.execute(
                update(tables.organizations)
                .where(tables.organizations.c.id == 1)
                .values(name="From the old database")
            )
        left_over = log.read_bytes()  # the log still holds the changes while the app is open
    test_environment.unlink()
    log.write_bytes(left_over)

    with TestClient(create_app()) as second, fastapi_app(second).state.engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA integrity_check").scalar_one() == "ok"
        names = conn.execute(select(tables.organizations.c.name)).scalars().all()
    assert len(names) == 24 and "From the old database" not in names


def test_run4_the_command_refuses_to_run_against_supabase(
    test_environment: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.delenv("ACCOUNTABLE_TEST_MODE")
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:password@db.invalid:5432/postgres")
    said: list[str] = []
    assert seed_command.main(["--yes"], say=said.append) == 1
    assert "DATABASE_URL" in said[0] and "Nothing was changed" in said[0]
    assert not test_environment.exists()
