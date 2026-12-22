"""AUTH-7: a person's name and initials come from their email."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.auth.names import added_by, display_name, initials


@pytest.mark.parametrize(
    ("email", "name", "letters"),
    [
        ("sam.lee@example.com", "Sam Lee", "SL"),
        ("sam@example.com", "Sam", "S"),
        ("ana.de.silva@example.com", "Ana De Silva", "AS"),
        ("sam..lee@example.com", "Sam Lee", "SL"),
        ("o'neil.mcKay@example.com", "O'neil McKay", "OM"),
        ("émile.zola@example.com", "Émile Zola", "ÉZ"),
    ],
)
def test_auth7_the_name_and_initials_come_from_the_part_before_the_at(email, name, letters):
    assert display_name(email) == name
    assert initials(email) == letters


def test_auth7_nobody_against_a_record_reads_sample_data():
    assert added_by(None) == "Sample data"
    assert added_by("") == "Sample data"
    assert added_by("sam.lee@example.com") == "Sam Lee"


def test_auth7_me_gives_the_email_name_and_initials_of_the_person_signed_in(client: TestClient):
    assert client.get("/api/me").json() == {
        "email": "sam.lee@example.com",
        "name": "Sam Lee",
        "initials": "SL",
    }
