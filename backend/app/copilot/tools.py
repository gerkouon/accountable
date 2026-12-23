"""The Copilot's tools: what the model is told about each, how its arguments are checked, and the API call it makes.

Every call goes to the app's own API with the person's sign-in. Nothing here opens the database (CPL-8).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Any, Literal

import httpx2
from pydantic import BaseModel, ConfigDict, ValidationError, model_validator

from app.deals.stages import STAGE_KEYS, is_open

Stage = Literal[STAGE_KEYS]  # ty: ignore[invalid-type-form]
Status = Literal["lead", "qualified", "customer"]
Kind = Literal["note", "call", "email"]


class ToolFailed(Exception):
    """The model asked for something that can't be done, or the app refused it. The text says why."""


class Api:
    """The app's API, called inside this process as the person."""

    def __init__(self, app: Any, authorization: str) -> None:
        self._client = httpx2.AsyncClient(
            transport=httpx2.ASGITransport(app=app, raise_app_exceptions=False),
            base_url="http://127.0.0.1",
            headers={"Authorization": authorization},
        )

    async def close(self) -> None:
        await self._client.aclose()

    async def call(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        body: dict[str, Any] | None = None,
    ) -> Any:
        response = await self._client.request(method, f"/api{path}", params=params, json=body)
        if response.is_error:
            raise ToolFailed(_refusal(response))
        return response.json()

    async def get(self, path: str, **params: Any) -> Any:
        return await self.call("GET", path, params=params or None)


def _refusal(response: httpx2.Response) -> str:
    """The app's own message, as the screens would show it (CPL-12)."""
    try:
        detail = response.json()["detail"]
    except (ValueError, KeyError, TypeError):
        return f"The request failed ({response.status_code})."
    if isinstance(detail, str):
        return detail
    return " ".join(str(problem.get("msg", "")) for problem in detail)


# --- Arguments -------------------------------------------------------------------------------------
# A default on a change's field is never sent: only what the model set is (`exclude_unset`). A field
# typed without None can't be blanked.


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    def values(self, *, without: tuple[str, ...] = ()) -> dict[str, Any]:
        return self.model_dump(mode="json", exclude_unset=True, exclude=set(without))


class NoArgs(Args):
    pass


class SearchArgs(Args):
    query: str


class ContactFilters(Args):
    organization_id: int | None = None
    status: Status | None = None


class DealFilters(Args):
    organization_id: int | None = None
    stage: Stage | None = None
    open: bool | None = None
    closing_from: date | None = None
    closing_to: date | None = None


class OrganizationId(Args):
    organization_id: int


class ContactId(Args):
    contact_id: int


class DealId(Args):
    deal_id: int


class Parent(Args):
    """The contact or the deal that an activity is on."""

    contact_id: int | None = None
    deal_id: int | None = None

    @model_validator(mode="after")
    def _exactly_one(self) -> Parent:
        if (self.contact_id is None) == (self.deal_id is None):
            raise ValueError("Give contact_id or deal_id, and only one of them.")
        return self

    @property
    def path(self) -> str:
        if self.deal_id is None:
            return f"/contacts/{self.contact_id}"
        return f"/deals/{self.deal_id}"


class DashboardArgs(Args):
    months: Literal[3, 6, 12] = 6


class NewOrganization(Args):
    name: str
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class OrganizationChanges(Args):
    organization_id: int
    name: str = ""
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class NewContact(Args):
    name: str
    organization_id: int
    job_title: str | None = None
    email: str | None = None
    phone: str | None = None
    status: Status = "lead"


class ContactChanges(Args):
    contact_id: int
    name: str = ""
    organization_id: int = 0
    job_title: str | None = None
    email: str | None = None
    phone: str | None = None
    status: Status = "lead"


class NewDeal(Args):
    name: str
    organization_id: int
    contact_id: int
    value: int
    stage: Stage = "new"
    probability: int = 0
    close_date: date | None = None


class DealChanges(Args):
    deal_id: int
    name: str = ""
    organization_id: int = 0
    contact_id: int = 0
    stage: Stage = "new"
    value: int = 0
    probability: int = 0
    close_date: date | None = None


class NewActivity(Parent):
    kind: Kind
    description: str
    occurred_at: str = ""
    follow_up_date: date | None = None


class ActivityChanges(Parent):
    activity_id: int
    kind: Kind = "note"
    description: str = ""
    occurred_at: str = ""
    follow_up_date: date | None = None
    follow_up_done: bool = False


# --- Reading ---------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Read:
    """What a read found, and the words for its tool line."""

    result: Any
    label: str


def _only(rows: list[dict[str, Any]], *fields: str) -> list[dict[str, Any]]:
    """Lists carry only what is needed to pick a record, so they fit a small model."""
    return [{field: row[field] for field in fields} for row in rows]


async def _search(api: Api, args: SearchArgs) -> Read:
    return Read(await api.get("/search", q=args.query), f'Searched for "{args.query}"')


async def _list_organizations(api: Api, _args: NoArgs) -> Read:
    rows = await api.get("/organizations")
    fields = ("id", "name", "industry", "contact_count", "open_deal_count")
    return Read(_only(rows, *fields), "Looked up organizations")


async def _list_contacts(api: Api, args: ContactFilters) -> Read:
    wanted = args.model_dump(exclude_none=True)
    rows = [
        row
        for row in await api.get("/contacts")
        if all(row[field] == value for field, value in wanted.items())
    ]
    fields = ("id", "name", "organization_id", "organization_name", "job_title", "status")
    return Read(_only(rows, *fields), "Looked up contacts")


def _deal_matches(deal: dict[str, Any], args: DealFilters) -> bool:
    if args.organization_id not in (None, deal["organization_id"]):
        return False
    if args.stage not in (None, deal["stage"]):
        return False
    if args.open is not None and is_open(deal["stage"]) != args.open:
        return False
    if args.closing_from is None and args.closing_to is None:
        return True
    if deal["close_date"] is None:
        return False
    closes = date.fromisoformat(deal["close_date"])
    return (args.closing_from or closes) <= closes <= (args.closing_to or closes)


async def _list_deals(api: Api, args: DealFilters) -> Read:
    rows = [deal for deal in await api.get("/deals") if _deal_matches(deal, args)]
    fields = (
        "id",
        "name",
        "organization_id",
        "organization_name",
        "contact_id",
        "contact_name",
        "stage",
        "value",
        "probability",
        "close_date",
    )
    return Read(_only(rows, *fields), "Looked up deals")


async def _record(api: Api, path: str) -> Read:
    record = await api.get(path)
    return Read(record, f"Looked up {record['name']}")


async def _get_organization(api: Api, args: OrganizationId) -> Read:
    return await _record(api, f"/organizations/{args.organization_id}")


async def _get_contact(api: Api, args: ContactId) -> Read:
    return await _record(api, f"/contacts/{args.contact_id}")


async def _get_deal(api: Api, args: DealId) -> Read:
    return await _record(api, f"/deals/{args.deal_id}")


async def _get_timeline(api: Api, args: Parent) -> Read:
    name = (await api.get(args.path))["name"]
    return Read(await api.get(f"{args.path}/timeline"), f"Read the timeline of {name}")


async def _get_dashboard(api: Api, args: DashboardArgs) -> Read:
    return Read(await api.get("/dashboard", months=args.months), "Looked up the dashboard")


# --- The list --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    args: type[Args]
    # A tool without `read` changes something, so it is only run after a yes (CPL-9).
    read: Callable[[Api, Any], Any] | None = None

    @property
    def is_change(self) -> bool:
        return self.read is None

    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": _plain(self.args.model_json_schema()),
            },
        }

    def parse(self, arguments: str) -> Args:
        try:
            return self.args.model_validate_json(arguments or "{}")
        except ValidationError as error:
            problems = "; ".join(
                f"{'.'.join(str(part) for part in item['loc'])}: {item['msg']}"
                for item in error.errors()
            )
            raise ToolFailed(f"Wrong arguments. {problems}") from error


def _plain(schema: Any) -> Any:
    """Pydantic's JSON schema without titles and defaults, which would suggest values to the model."""
    if isinstance(schema, list):
        return [_plain(item) for item in schema]
    if not isinstance(schema, dict):
        return schema
    plain = {key: _plain(value) for key, value in schema.items() if key != "default"}
    # A field can itself be called "title", so only a title that is text goes.
    if isinstance(plain.get("title"), str):
        del plain["title"]
    return plain


_STAGES = ", ".join(STAGE_KEYS)

TOOLS: tuple[Tool, ...] = (
    Tool(
        "search",
        "Find organizations, contacts and deals by words in their name.",
        SearchArgs,
        _search,
    ),
    Tool("list_organizations", "All organizations.", NoArgs, _list_organizations),
    Tool(
        "list_contacts",
        "Contacts, narrowed by organization or status.",
        ContactFilters,
        _list_contacts,
    ),
    Tool(
        "list_deals",
        f"Deals, narrowed by organization, stage ({_STAGES}), open or closed, or a range of close dates.",
        DealFilters,
        _list_deals,
    ),
    Tool(
        "get_organization",
        "One organization, with its contacts and deals.",
        OrganizationId,
        _get_organization,
    ),
    Tool("get_contact", "One contact, with their deals.", ContactId, _get_contact),
    Tool("get_deal", "One deal.", DealId, _get_deal),
    Tool(
        "get_timeline",
        "Notes, calls, emails and follow-ups of one contact or one deal, with their ids.",
        Parent,
        _get_timeline,
    ),
    Tool(
        "get_dashboard",
        "Sales figures, the pipeline, follow-ups that are due and recent activity.",
        DashboardArgs,
        _get_dashboard,
    ),
    Tool("create_organization", "Add an organization.", NewOrganization),
    Tool("create_contact", "Add a contact.", NewContact),
    Tool("create_deal", "Add a deal. The value is in whole US dollars.", NewDeal),
    Tool(
        "update_organization",
        "Change an organization. Send only what changes.",
        OrganizationChanges,
    ),
    Tool("update_contact", "Change a contact. Send only what changes.", ContactChanges),
    Tool(
        "update_deal",
        "Change a deal, or move it to another stage. Send only what changes.",
        DealChanges,
    ),
    Tool(
        "log_activity",
        "Record a note, or a call or email that has already happened, on a contact or a deal, "
        "with a follow-up date if wanted. It sends nothing. "
        "Leave occurred_at out for now.",
        NewActivity,
    ),
    Tool(
        "update_activity",
        "Change a note, call or email, or tick off its follow-up with follow_up_done.",
        ActivityChanges,
    ),
)

_BY_NAME = {tool.name: tool for tool in TOOLS}


def find(name: str) -> Tool:
    try:
        return _BY_NAME[name]
    except KeyError:
        raise ToolFailed(f"There is no tool called {name}.") from None
