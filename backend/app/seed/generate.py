"""Builds the sample data and loads it in one transaction (spec 1.8 and 2.4).

`build_dataset(today)` is pure: it returns rows and touches no database, so tests can read it
directly. `reset(conn, today)` deletes every row and inserts the data in one transaction, so it
also works while the app is running.

Same seed, same records (SEED-8). Every random choice takes exactly one draw whatever the date,
so a different `today` changes dates and nothing else.
"""

from __future__ import annotations

import calendar
import random
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from sqlalchemy import Connection, delete, func, insert, select

from app import tables
from app.deals.stages import OPEN_STAGE_KEYS, stage_name, usual_probability
from app.seed import data
from app.seed.data import DealSeed, OrgSeed

SEED = 20260615

STAGE_LETTERS = {"n": "new", "q": "qualified", "p": "proposal", "g": "negotiation"}
HUMAN_ACTIVITIES = 120  # about 120 notes, calls and emails (SEED-4)
OVERDUE_DAYS = (9, 2, 4, 6, 12, 17)  # the first is the fixed example on "Office fit-out"
SOON_DAYS = (0, 1, 1, 2, 3, 5, 6, 8, 10, 13)  # due within the next 14 days
DONE_DAYS = (-40, -31, -24, -17, -11, -6, -3, 0)
FAR_DAYS = (18, 25, 33, 48)


class Draws:
    """A seeded random source where every call takes exactly one draw."""

    def __init__(self, seed: int) -> None:
        self._random = random.Random(seed)

    def unit(self) -> float:
        return self._random.random()

    def int(self, low: int, high: int) -> int:
        draw = self.unit()
        return low + int(draw * (high - low + 1)) if high >= low else low

    def pick(self, options):
        return options[int(self.unit() * len(options))]


@dataclass
class Dataset:
    organizations: list[dict] = field(default_factory=list)
    contacts: list[dict] = field(default_factory=list)
    deals: list[dict] = field(default_factory=list)
    activities: list[dict] = field(default_factory=list)


@dataclass
class _Deal:
    id: int
    seed: DealSeed
    org: OrgSeed
    contact_id: int
    contact_name: str
    end_ago: int  # days since the deal closed, or 1 while it is open


def _month_start(today: date, months_ago: int) -> date:
    index = today.year * 12 + (today.month - 1) - months_ago
    return date(index // 12, index % 12 + 1, 1)


def _stamp(day: date, hour: int, minute: int) -> datetime:
    return datetime(day.year, day.month, day.day, hour, minute)


def _slug(text: str) -> str:
    return "".join(ch for ch in text.lower() if ch.isalnum())


def _close_date(seed: DealSeed, today: date) -> date:
    kind = seed.when[0]
    if kind == "won":
        _, months_ago, day = seed.when
        start = _month_start(today, months_ago)
        limit = calendar.monthrange(start.year, start.month)[1]
        if months_ago == 0:
            limit = min(limit, today.day)  # this month is only part done
        return start.replace(day=min(day, limit))
    if kind == "lost":
        return today - timedelta(days=seed.when[1])
    return today + timedelta(days=seed.when[1])


def build_dataset(today: date, now: datetime | None = None) -> Dataset:
    draws = Draws(SEED)
    out = Dataset()
    deals: list[_Deal] = []
    won_by_contact: dict[int, list[tuple[date, str]]] = {}

    # --- Organizations, contacts and deals -----------------------------------------------------
    for org_index, org in enumerate(data.ORGANIZATIONS, start=1):
        org_created = _stamp(today - timedelta(days=draws.int(380, 520)), 9, 0)
        out.organizations.append(
            {
                "id": org_index,
                "name": org.name,
                "website": org.website,
                "industry": org.industry,
                "notes": org.notes,
                "created_at": org_created,
                "updated_at": org_created,
            }
        )
        contact_ids: list[int] = []
        for contact in org.contacts:
            contact_id = len(out.contacts) + 1
            contact_ids.append(contact_id)
            first, last = contact.name.split()[0], contact.name.split()[-1]
            domain = org.website or f"{_slug(org.name)}.example"
            phone_number = (contact_id * 2 + draws.int(0, 1)) % 100
            created = org_created + timedelta(days=draws.int(0, 20))
            out.contacts.append(
                {
                    "id": contact_id,
                    "organization_id": org_index,
                    "name": contact.name,
                    "job_title": contact.title,
                    "email": f"{_slug(first)}.{_slug(last)}@{domain}" if contact.email else None,
                    "phone": f"+1 555 01{phone_number:02d}" if contact.phone else None,
                    "status": contact.status,
                    "created_at": created,
                    "updated_at": created,
                }
            )

        for deal in org.deals:
            deal_id = len(out.deals) + 1
            contact_id = contact_ids[deal.contact]
            close = _close_date(deal, today)
            is_open = deal.stage in OPEN_STAGE_KEYS
            end_ago = 1 if is_open else max(1, (today - close).days)
            deals.append(_Deal(deal_id, deal, org, contact_id, org.contacts[deal.contact].name, end_ago))

            # The history is built backwards from the final stage, so it always agrees with it.
            path = deal.path if deal.path is not None else ("nqpg" if deal.stage == "won" else "")
            visited = [STAGE_LETTERS[letter] for letter in path] + [deal.stage]
            last_date = close if not is_open else today - timedelta(days=draws.int(2, 24))
            moves: list[tuple[str, str, datetime]] = []
            move_date = last_date
            for index in range(len(visited) - 1, 0, -1):
                moved_at = _stamp(move_date, draws.int(8, 16), draws.int(0, 11) * 5)
                moves.append((visited[index - 1], visited[index], moved_at))
                move_date = move_date - timedelta(days=draws.int(4, 26))
            moves.reverse()

            if moves:
                created = _stamp(moves[0][2].date() - timedelta(days=draws.int(2, 14)), 9, 30)
            else:
                created = _stamp(today - timedelta(days=draws.int(3, 60)), 9, 30)
            updated = moves[-1][2] if moves else created
            probability = deal.probability if deal.probability is not None else usual_probability(deal.stage)
            out.deals.append(
                {
                    "id": deal_id,
                    "organization_id": org_index,
                    "contact_id": contact_id,
                    "name": deal.name,
                    "stage": deal.stage,
                    "value": deal.value,
                    "probability": probability,
                    "close_date": close,
                    "position": 0,
                    "created_at": created,
                    "updated_at": updated,
                }
            )
            for from_stage, to_stage, moved_at in moves:
                out.activities.append(
                    _activity(
                        "stage_move",
                        deal_id=deal_id,
                        description=f"Moved from {stage_name(from_stage)} to {stage_name(to_stage)}",
                        occurred_at=moved_at,
                        from_stage=from_stage,
                        to_stage=to_stage,
                    )
                )
            if deal.stage == "won":
                won_by_contact.setdefault(contact_id, []).append((close, deal.name))

    # The main contact of a Won deal is a customer, and the app records when that happened (call 12).
    for contact in out.contacts:
        if contact["id"] in won_by_contact:
            contact["status"] = "customer"
    for contact_id, wins in sorted(won_by_contact.items()):
        close, deal_name = min(wins)
        out.activities.append(
            _activity(
                "became_customer",
                contact_id=contact_id,
                description=f"Became a customer when {deal_name} was won",
                occurred_at=_stamp(close, 17, 30),
            )
        )

    _order_columns(out)
    _add_human_activities(out, deals, today, draws)
    if now is not None:
        _keep_out_of_the_future(out, now)
    return out


def _keep_out_of_the_future(out: Dataset, now: datetime) -> None:
    """Seeding at 08:00 must not leave entries stamped later that day."""
    limit = now.replace(tzinfo=None, microsecond=0) - timedelta(minutes=1)
    for activity in out.activities:
        if activity["occurred_at"] > limit:
            activity["occurred_at"] = activity["created_at"] = limit
    for deal in out.deals:
        deal["updated_at"] = min(deal["updated_at"], limit)
        deal["created_at"] = min(deal["created_at"], limit)


def _activity(kind: str, **values) -> dict:
    row = {
        "kind": kind,
        "contact_id": None,
        "deal_id": None,
        "description": "",
        "occurred_at": None,
        "follow_up_date": None,
        "follow_up_done": False,
        "from_stage": None,
        "to_stage": None,
    }
    row.update(values)
    row["created_at"] = row["occurred_at"]
    return row


def _order_columns(out: Dataset) -> None:
    """Open columns by close date, soonest first, so late deals sit on top. Won and Lost newest first."""
    by_stage: dict[str, list[dict]] = {}
    for deal in out.deals:
        by_stage.setdefault(deal["stage"], []).append(deal)
    for stage, group in by_stage.items():
        if stage in OPEN_STAGE_KEYS:
            group.sort(key=lambda d: (d["close_date"] is None, d["close_date"] or date.max, d["id"]))
        else:
            group.sort(key=lambda d: (-(d["close_date"] or date.min).toordinal(), d["id"]))
        for position, deal in enumerate(group):
            deal["position"] = position


def _add_human_activities(out: Dataset, deals: list[_Deal], today: date, draws: Draws) -> None:
    contacts_by_id = {c["id"]: c for c in out.contacts}
    org_name_by_contact = {c["id"]: data.ORGANIZATIONS[c["organization_id"] - 1].name for c in out.contacts}
    open_deals = [d for d in deals if d.seed.stage in OPEN_STAGE_KEYS]
    active_deals = [
        d
        for d in deals
        if d.seed.stage in OPEN_STAGE_KEYS
        or (d.seed.stage == "won" and d.seed.when[1] <= 4)
        or (d.seed.stage == "lost" and d.seed.when[1] <= 150)
    ]
    harbour = [d for d in deals if d.org.name == "Harbour Logistics"]
    harbour_contacts = [c for c in out.contacts if c["organization_id"] == 1]

    def words(contact_id: int, deal: _Deal | None) -> dict[str, str]:
        contact = contacts_by_id[contact_id]
        return {
            "first": contact["name"].split()[0],
            "org": org_name_by_contact[contact_id],
            "deal": deal.seed.name if deal else "the next step",
        }

    used: dict[tuple[str, int], set[str]] = {}

    def fresh(options: list[str], who: dict[str, str], parent: tuple[str, int]) -> str:
        """One draw, like every other choice. A text already on this deal or contact is skipped for the next one in the list,
        so a timeline doesn't say the same thing twice. The draws, and so every other record, are unchanged."""
        taken = used.setdefault(parent, set())
        start = int(draws.unit() * len(options))
        text = ""
        for step in range(len(options)):
            text = options[(start + step) % len(options)].format(**who)
            if text not in taken:
                break
        taken.add(text)
        return text

    def phase_for(deal: _Deal) -> str:
        roll = draws.unit()
        stage = deal.seed.stage
        if stage in ("new", "qualified"):
            return "early"
        if stage == "proposal":
            return "mid" if roll < 0.7 else "early"
        if stage == "negotiation":
            return "late" if roll < 0.6 else "mid"
        if stage == "won":
            return "late" if roll < 0.4 else ("won" if roll < 0.8 else "mid")
        return "mid" if roll < 0.5 else "lost"

    def kind_for() -> str:
        roll = draws.unit()
        return "call" if roll < 0.4 else ("email" if roll < 0.75 else "note")

    def add(kind: str, text: str, ago: int, *, deal: _Deal | None = None, contact_id: int | None = None,
            follow_up: int | None = None, done: bool = False) -> None:
        when = _stamp(today - timedelta(days=ago), draws.int(8, 17), draws.int(0, 11) * 5)
        out.activities.append(
            _activity(
                kind,
                contact_id=None if deal else contact_id,
                deal_id=deal.id if deal else None,
                description=text,
                occurred_at=when,
                follow_up_date=today + timedelta(days=follow_up) if follow_up is not None else None,
                follow_up_done=done,
            )
        )

    def deal_activity(deal: _Deal, follow_up: int | None = None, done: bool = False, harbour_boost: bool = False) -> None:
        phase = phase_for(deal)
        kind = kind_for()
        roll = draws.unit()
        who = words(deal.contact_id, deal)
        if follow_up is not None:
            kind = "call" if roll < 0.5 else "email"
            text = fresh(data.FOLLOW_UP_TEXTS, who, ("deal", deal.id))
            if follow_up < 0:
                ago = -follow_up + (draws.int(2, 15) if done else draws.int(1, 12))
            else:
                ago = draws.int(2, 15) if done else draws.int(1, 12)
        else:
            text = fresh(data.DEAL_TEXTS[phase][kind], who, ("deal", deal.id))
            after_close = phase in ("won", "lost") and deal.end_ago > 1
            if after_close:
                ago = max(1, min(deal.end_ago - 1, int(roll * deal.end_ago)))
            else:
                ago = min(175, deal.end_ago + int(roll**1.4 * 70))
        add(kind, text, ago, deal=deal, follow_up=follow_up, done=done)

    def contact_activity(contact_id: int, follow_up: int | None = None, done: bool = False) -> None:
        kind = kind_for()
        roll = draws.unit()
        who = words(contact_id, None)
        if follow_up is not None:
            text = fresh(data.FOLLOW_UP_TEXTS, who, ("contact", contact_id))
            ago = (-follow_up if follow_up < 0 else 0) + draws.int(2, 14)
            kind = "call" if kind == "note" else kind
        else:
            pool = data.CONTACT_TEXTS["customer" if contacts_by_id[contact_id]["status"] == "customer" else "prospect"]
            text = fresh(pool[kind], who, ("contact", contact_id))
            ago = 1 + int(roll**1.5 * 174)
        add(kind, text, ago, contact_id=contact_id, follow_up=follow_up, done=done)

    def any_entity(pool: list[_Deal], *, deal_share: float, follow_up: int | None = None, done: bool = False) -> None:
        use_deal = draws.unit() < deal_share
        chosen_deal = draws.pick(pool)
        chosen_contact = draws.pick(out.contacts)
        if use_deal:
            deal_activity(chosen_deal, follow_up, done)
        else:
            contact_activity(chosen_contact["id"], follow_up, done)

    # The fixed example: an overdue follow-up on Sam Lee's deal Office fit-out (SEED-7).
    fixed_name, fixed_text, fixed_days = data.FIXED_OVERDUE_FOLLOW_UP
    fixed_deal = next(d for d in deals if d.seed.name == fixed_name)
    add("email", fixed_text, fixed_days + 3, deal=fixed_deal, follow_up=-fixed_days)
    used.setdefault(("deal", fixed_deal.id), set()).add(fixed_text)

    # Follow-ups: overdue, due soon, done, and further out (SEED-5).
    for days in OVERDUE_DAYS[1:]:
        any_entity(open_deals, deal_share=0.7, follow_up=-days)
    for days in SOON_DAYS:
        any_entity(open_deals, deal_share=0.6, follow_up=days)
    for days in DONE_DAYS:
        any_entity(open_deals, deal_share=0.6, follow_up=days, done=True)
    for days in FAR_DAYS:
        any_entity(open_deals, deal_share=0.6, follow_up=days)

    # Harbour Logistics gets a long history, for the delete dialog and the timelines (SEED-7).
    for index in range(9):
        if index % 3 == 0:
            contact_activity(harbour_contacts[index // 3 % len(harbour_contacts)]["id"])
        else:
            deal_activity(harbour[index % len(harbour)])

    # The rest, spread over the last six months.
    while sum(1 for a in out.activities if a["kind"] in ("note", "call", "email")) < HUMAN_ACTIVITIES:
        any_entity(active_deals, deal_share=0.65)


def reset(conn: Connection, today: date, now: datetime | None = None) -> dict[str, int]:
    """Delete every row, then insert the sample data, all inside the caller's transaction."""
    dataset = build_dataset(today, now)
    for table in (tables.activities, tables.deals, tables.contacts, tables.organizations):
        conn.execute(delete(table))
    conn.execute(insert(tables.organizations), dataset.organizations)
    conn.execute(insert(tables.contacts), dataset.contacts)
    conn.execute(insert(tables.deals), dataset.deals)
    conn.execute(insert(tables.activities), dataset.activities)
    return summarize(conn)


def summarize(conn: Connection) -> dict[str, int]:
    """Counts of what is in the database, for the command's printout and for tests."""
    counts: dict[str, int] = {}
    for name, table in (
        ("organizations", tables.organizations),
        ("contacts", tables.contacts),
        ("deals", tables.deals),
        ("activities", tables.activities),
    ):
        counts[name] = conn.execute(select(func.count()).select_from(table)).scalar_one()
    for stage, count in conn.execute(select(tables.deals.c.stage, func.count()).group_by(tables.deals.c.stage)):
        counts[f"deals_{stage}"] = count
    for status, count in conn.execute(select(tables.contacts.c.status, func.count()).group_by(tables.contacts.c.status)):
        counts[f"contacts_{status}"] = count
    return counts
