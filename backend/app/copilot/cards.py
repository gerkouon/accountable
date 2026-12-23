"""A change card: what a change will do, worded from the saved records and never by the model (CPL-9, CPL-10).

Building the card also works out the API call that Confirm makes, so the two can't disagree.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

from app.copilot.tools import (
    ActivityChanges,
    Api,
    Args,
    ContactChanges,
    DealChanges,
    NewActivity,
    NewContact,
    NewDeal,
    NewOrganization,
    OrganizationChanges,
    ToolFailed,
)
from app.deals.stages import is_open, stage_name, usual_probability
from app.timestamps import to_utc_naive

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
BLANK = "blank"


@dataclass(frozen=True)
class Change:
    title: str
    lines: list[str]
    method: str
    path: str
    body: dict[str, Any]


@dataclass(frozen=True)
class Context:
    api: Api
    today: date
    time_zone: ZoneInfo


# --- Words for values ------------------------------------------------------------------------------


def _day(value: str | date) -> str:
    day = date.fromisoformat(value) if isinstance(value, str) else value
    return f"{day.day} {MONTHS[day.month - 1]} {day.year}"


def _moment(value: str, zone: ZoneInfo) -> str:
    """A time as the screens show it, in the team's time zone (RUN-8)."""
    try:
        moment = datetime.fromisoformat(value)
    except ValueError:
        raise ToolFailed("Give occurred_at as an ISO 8601 date and time.") from None
    local = to_utc_naive(moment).replace(tzinfo=ZoneInfo("UTC")).astimezone(zone)
    return f"{_day(local.date())}, {local:%H:%M}"


def _words(field: str, value: Any) -> str:
    if value is None or value == "":
        return BLANK
    if field == "stage":
        return stage_name(value)
    if field == "value":
        return f"USD {value:,}"
    if field == "probability":
        return f"{value}%"
    if field in ("close_date", "follow_up_date"):
        return _day(value)
    if field in ("status", "kind"):
        return str(value).capitalize()
    if field == "follow_up_done":
        return "yes" if value else "no"
    return str(value)


LABELS = {
    "name": "Name",
    "website": "Website",
    "industry": "Industry",
    "notes": "Notes",
    "organization_id": "Organization",
    "contact_id": "Main contact",
    "job_title": "Job title",
    "email": "Email",
    "phone": "Phone",
    "status": "Status",
    "stage": "Stage",
    "value": "Value",
    "probability": "Probability",
    "close_date": "Close date",
    "kind": "Type",
    "description": "Description",
    "occurred_at": "When",
    "follow_up_date": "Follow-up date",
    "follow_up_done": "Done",
}


def _set(field: str, value: Any) -> str:
    return f"{LABELS[field]}: {_words(field, value)}"


def _changed(field: str, old: Any, new: Any) -> str:
    return f"{LABELS[field]}: {_words(field, old)} to {_words(field, new)}"


def _differences(current: dict[str, Any], values: dict[str, Any]) -> list[str]:
    """A line for each value that isn't what is saved. Blank text is saved as nothing."""
    return [
        _changed(field, current[field], new)
        for field, new in values.items()
        if (new if new != "" else None) != current[field]
    ]


def _lines(lines: list[str]) -> list[str]:
    return lines or ["Nothing changes"]


async def _name(api: Api, table: str, record_id: int) -> str:
    return (await api.get(f"/{table}/{record_id}"))["name"]


# --- Organizations and contacts --------------------------------------------------------------------


async def _create_organization(_context: Context, args: NewOrganization) -> Change:
    values = args.values()
    lines = [_set(field, value) for field, value in values.items() if value]
    return Change(f"Add organization {args.name}", lines, "POST", "/organizations", values)


async def _update_organization(context: Context, args: OrganizationChanges) -> Change:
    path = f"/organizations/{args.organization_id}"
    current = await context.api.get(path)
    values = args.values(without=("organization_id",))
    lines = _lines(_differences(current, values))
    return Change(f"Edit organization {current['name']}", lines, "PATCH", path, values)


async def _create_contact(context: Context, args: NewContact) -> Change:
    values = args.values()
    organization = await _name(context.api, "organizations", args.organization_id)
    shown = {**values, "organization_id": organization, "status": args.status}
    lines = [_set(field, value) for field, value in shown.items() if value]
    return Change(f"Add contact {args.name}", lines, "POST", "/contacts", values)


async def _update_contact(context: Context, args: ContactChanges) -> Change:
    path = f"/contacts/{args.contact_id}"
    current = await context.api.get(path)
    values = args.values(without=("contact_id",))
    plain = {field: value for field, value in values.items() if field != "organization_id"}
    lines = _differences(current, plain)
    organization_id = values.get("organization_id", current["organization_id"])
    if organization_id != current["organization_id"]:
        new = await _name(context.api, "organizations", organization_id)
        lines.append(_changed("organization_id", current["organization_name"], new))
    return Change(f"Edit contact {current['name']}", _lines(lines), "PATCH", path, values)


# --- Deals -----------------------------------------------------------------------------------------


@dataclass(frozen=True)
class _DealEnd:
    """What the app will set on its own, worked out as `change_stage` does (RUL-6)."""

    probability: int
    close_date: str | None


def _after_stage(
    values: dict[str, Any], stage: str, close_date: str | None, today: date
) -> _DealEnd:
    probability = values.get("probability", usual_probability(stage))
    if values.get("close_date"):
        close_date = values["close_date"]
    elif not is_open(stage):
        close_date = today.isoformat()
    elif "close_date" in values:
        close_date = None
    return _DealEnd(probability, close_date)


async def _becomes_customer(api: Api, contact_id: int, stage: str) -> list[str]:
    if stage != "won":
        return []
    contact = await api.get(f"/contacts/{contact_id}")
    return [] if contact["status"] == "customer" else [f"{contact['name']} becomes a customer"]


async def _create_deal(context: Context, args: NewDeal) -> Change:
    values = args.values()
    end = _after_stage(values, args.stage, None, context.today)
    shown = {
        **values,
        "organization_id": await _name(context.api, "organizations", args.organization_id),
        "contact_id": await _name(context.api, "contacts", args.contact_id),
        "stage": args.stage,
        "probability": end.probability,
        "close_date": end.close_date,
    }
    order = [field for field in LABELS if field in shown]
    lines = [_set(field, shown[field]) for field in order if shown[field] is not None]
    lines += await _becomes_customer(context.api, args.contact_id, args.stage)
    return Change(f"Add deal {args.name}", lines, "POST", "/deals", values)


async def _people_lines(api: Api, current: dict[str, Any], values: dict[str, Any]) -> list[str]:
    lines = []
    for field, table, name in (
        ("organization_id", "organizations", "organization_name"),
        ("contact_id", "contacts", "contact_name"),
    ):
        if values.get(field, current[field]) != current[field]:
            new = await _name(api, table, values[field])
            lines.append(_changed(field, current[name], new))
    return lines


async def _update_deal(context: Context, args: DealChanges) -> Change:
    path = f"/deals/{args.deal_id}"
    current = await context.api.get(path)
    values = args.values(without=("deal_id",))
    stage = values.get("stage", current["stage"])
    lines = await _people_lines(context.api, current, values)
    plain = {field: values[field] for field in ("name", "value") if field in values}
    lines += _differences(current, plain)

    if stage == current["stage"]:
        title = f"Edit deal {current['name']}"
        rest = {field: values[field] for field in ("probability", "close_date") if field in values}
        if "close_date" in rest and not rest["close_date"] and not is_open(stage):
            rest["close_date"] = context.today.isoformat()
        lines += _differences(current, rest)
    else:
        title = f"Move {current['name']} to {stage_name(stage)}"
        end = _after_stage(values, stage, current["close_date"], context.today)
        lines.insert(0, _changed("stage", current["stage"], stage))
        lines.append(_changed("probability", current["probability"], end.probability))
        if end.close_date != current["close_date"]:
            lines.append(_changed("close_date", current["close_date"], end.close_date))
        contact_id = values.get("contact_id", current["contact_id"])
        lines += await _becomes_customer(context.api, contact_id, stage)
    return Change(title, _lines(lines), "PATCH", path, values)


# --- Activities ------------------------------------------------------------------------------------


def _a(kind: str) -> str:
    return f"an {kind}" if kind == "email" else f"a {kind}"


async def _log_activity(context: Context, args: NewActivity) -> Change:
    name = (await context.api.get(args.path))["name"]
    values = args.values(without=("contact_id", "deal_id"))
    if not values.get("occurred_at"):
        values.pop("occurred_at", None)
    shown = dict(values)
    if "occurred_at" in shown:
        shown["occurred_at"] = _moment(shown["occurred_at"], context.time_zone)
    lines = [_set(field, value) for field, value in shown.items() if value]
    title = f"Log {_a(args.kind)} on {name}"
    return Change(title, lines, "POST", f"{args.path}/activities", values)


async def _entry(api: Api, args: ActivityChanges) -> dict[str, Any]:
    for entry in await api.get(f"{args.path}/timeline"):
        if entry["id"] == args.activity_id:
            if not entry["editable"]:
                raise ToolFailed("Entries the app wrote can't be edited or deleted.")
            return entry
    raise ToolFailed("Activity not found")


async def _update_activity(context: Context, args: ActivityChanges) -> Change:
    entry = await _entry(context.api, args)
    name = (await context.api.get(args.path))["name"]
    values = args.values(without=("activity_id", "contact_id", "deal_id"))
    shown = {field: value for field, value in values.items() if field != "occurred_at"}
    lines = _differences(entry, shown)
    if "occurred_at" in values:
        old = _moment(entry["occurred_at"], context.time_zone)
        new = _moment(values["occurred_at"], context.time_zone)
        lines.append(_changed("occurred_at", old, new))
    if "follow_up_date" in values and not values["follow_up_date"] and entry["follow_up_done"]:
        lines.append(_changed("follow_up_done", True, False))

    if values.keys() == {"follow_up_done"} and args.follow_up_done:
        title = f"Tick off the follow-up on {name}"
    else:
        title = f"Edit {_a(entry['kind'])} on {name}"
    lines.insert(0, f"{entry['kind'].capitalize()}: {entry['description']}")
    return Change(title, lines, "PATCH", f"/activities/{args.activity_id}", values)


_BUILDERS: dict[str, Callable[[Context, Any], Awaitable[Change]]] = {
    "create_organization": _create_organization,
    "update_organization": _update_organization,
    "create_contact": _create_contact,
    "update_contact": _update_contact,
    "create_deal": _create_deal,
    "update_deal": _update_deal,
    "log_activity": _log_activity,
    "update_activity": _update_activity,
}


async def build(context: Context, name: str, args: Args) -> Change:
    return await _BUILDERS[name](context, args)
