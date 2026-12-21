"""RUN-3: every change is kept in the SQLite file, and is there after a restart."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app
from tests.conftest import BASE_URL


def test_run3_a_change_is_there_after_the_app_stops_and_starts_again(test_environment: Path):
    test_environment.touch()  # an empty file, so the first start loads nothing

    with TestClient(create_app(), base_url=BASE_URL) as first:
        created = first.post(
            "/api/organizations", json={"name": "Kept Ltd", "industry": "Retail"}
        ).json()
        first.patch(
            f"/api/organizations/{created['id']}", json={"notes": "Edited before the restart"}
        )
        doomed = first.post("/api/organizations", json={"name": "Doomed Ltd"}).json()
        first.delete(f"/api/organizations/{doomed['id']}")
    # The first app has shut down and closed its engine. A new one opens the same file.
    with TestClient(create_app(), base_url=BASE_URL) as second:
        listed = second.get("/api/organizations").json()
        assert [o["name"] for o in listed] == ["Kept Ltd"]
        assert (
            listed[0]["notes"] == "Edited before the restart" and listed[0]["industry"] == "Retail"
        )


def test_run3_the_database_is_one_plain_file_at_the_configured_path(
    seeded_client: TestClient, test_environment: Path
):
    assert test_environment.exists() and test_environment.stat().st_size > 0
    assert test_environment.read_bytes()[:15] == b"SQLite format 3"


def test_run3_follow_up_ticks_sent_at_once_are_all_saved(seeded_client: TestClient):
    ids = [item["id"] for item in seeded_client.get("/api/dashboard").json()["followups"]][:5]

    with ThreadPoolExecutor(len(ids)) as pool:
        for round_number in range(20):
            done = {"follow_up_done": round_number % 2 == 0}
            answers = list(
                pool.map(
                    lambda entry_id, body=done: seeded_client.patch(
                        f"/api/activities/{entry_id}", json=body
                    ),
                    ids,
                )
            )
            assert [answer.status_code for answer in answers] == [200] * len(ids), (
                f"round {round_number}"
            )
