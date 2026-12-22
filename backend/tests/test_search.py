"""SRCH-1 to SRCH-3: finding organizations, contacts and deals by name."""

from __future__ import annotations

import unicodedata

import pytest
from fastapi.testclient import TestClient

from test_deals import make_contact, make_deal, make_org


def search(client: TestClient, query: str) -> dict:
    response = client.get("/api/search", params={"q": query})
    assert response.status_code == 200, response.text
    return response.json()


def names(client: TestClient, query: str, group: str = "organizations") -> list[str]:
    return [item["name"] for item in search(client, query)[group]["items"]]


def test_srch1_organizations_contacts_and_deals_are_found_by_name(client: TestClient):
    org = make_org(client, "Harbour Logistics")
    contact = make_contact(client, org["id"], "Harriet Barr")
    deal = make_deal(client, org["id"], contact["id"], name="Harbour depot sensors")

    assert search(client, "har") == {
        "organizations": {"total": 1, "items": [{"id": org["id"], "name": "Harbour Logistics"}]},
        "contacts": {
            "total": 1,
            "items": [
                {
                    "id": contact["id"],
                    "name": "Harriet Barr",
                    "organization_name": "Harbour Logistics",
                }
            ],
        },
        "deals": {
            "total": 1,
            "items": [
                {
                    "id": deal["id"],
                    "name": "Harbour depot sensors",
                    "organization_name": "Harbour Logistics",
                }
            ],
        },
    }


def test_srch2_every_word_has_to_be_somewhere_in_the_name(client: TestClient):
    make_org(client, "Harbour Logistics")
    make_org(client, "Harbour Foods")
    assert names(client, "harb log") == ["Harbour Logistics"]
    assert names(client, "  LOG   HARB ") == ["Harbour Logistics"]
    assert names(client, "stics") == ["Harbour Logistics"]
    assert names(client, "harbour sensors") == []


def test_srch2_only_the_records_own_name_is_searched(client: TestClient):
    org = make_org(client, "Harbour Logistics")
    make_contact(client, org["id"], "Ana Silva")
    assert names(client, "harbour", "contacts") == []


@pytest.mark.parametrize(
    ("name", "typed"),
    [
        ("Straße Nord", "STRASSE"),
        ("STRASSE Süd", "straße"),
        ("Αθηνα Σοφος", "ΣΟΦΟΣ"),
        ("ΟΔΟΣ", "οδος"),
        ("Émile Zoë", "éMILE ZOË"),
        ("Zoë", unicodedata.normalize("NFD", "zoë")),
        (unicodedata.normalize("NFD", "Zoë"), "zoë"),
    ],
)
def test_srch2_case_is_ignored_in_any_alphabet(client: TestClient, name: str, typed: str):
    saved = make_org(client, name)["name"]
    assert names(client, typed) == [saved]


def test_srch3_a_group_is_in_name_order_with_five_shown_and_all_counted(client: TestClient):
    for name in ["delta", "Bravo", "écho", "alpha", "Golf", "charlie", "Foxtrot", "Hotel"]:
        make_org(client, f"{name} group")
    group = search(client, "group")["organizations"]
    assert group["total"] == 8
    assert [item["name"].split()[0] for item in group["items"]] == [
        "alpha",
        "Bravo",
        "charlie",
        "delta",
        "Foxtrot",
    ]


@pytest.mark.parametrize("query", ["", "   "])
def test_srch3_a_blank_query_finds_nothing(seeded_client: TestClient, query: str):
    nothing = {"total": 0, "items": []}
    expected = {"organizations": nothing, "contacts": nothing, "deals": nothing}
    assert search(seeded_client, query) == expected
    assert seeded_client.get("/api/search").json() == expected


def test_srch2_the_sample_data_is_found_by_part_of_a_name(seeded_client: TestClient):
    assert names(seeded_client, "harb log") == ["Harbour Logistics"]
