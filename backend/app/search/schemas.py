from __future__ import annotations

from pydantic import BaseModel


class Found(BaseModel):
    id: int
    name: str


class FoundOfOrganization(Found):
    organization_name: str


class Group[Item: Found](BaseModel):
    total: int
    """How many match, which can be more than are listed."""
    items: list[Item]


class SearchResults(BaseModel):
    organizations: Group[Found]
    contacts: Group[FoundOfOrganization]
    deals: Group[FoundOfOrganization]
