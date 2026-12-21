"""Hand-written, fictional sample data. Data only: no logic and no database (spec 1.8).

Every organization, person and deal here is made up. Dates are not stored here. A deal says
"won 3 months ago, on day 12", or "due in 34 days", and the generator turns that into a date
counted from the day of seeding (SEED-6).
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ContactSeed:
    name: str
    title: str
    status: str  # lead, qualified or customer. The main contact of a Won deal is always a customer.
    email: bool = True
    phone: bool = True


@dataclass(frozen=True)
class DealSeed:
    name: str
    value: int
    stage: str
    contact: int  # index into the organization's contacts
    # How the deal is dated, counted from the day of seeding:
    #   ("won", months_ago, day_of_month)   the close date of a Won deal
    #   ("lost", days_ago)                  the close date of a Lost deal
    #   ("due", days_from_today)            the expected close date of an open deal (negative is late)
    when: tuple
    probability: int | None = None  # a hand-set probability. None means the stage's usual one
    # The stages the deal passed through before its final one, as letters: n new, q qualified,
    # p proposal, g negotiation. "nqp" then Won gives New to Qualified to Proposal to Won.
    path: str | None = None


@dataclass(frozen=True)
class OrgSeed:
    name: str
    website: str | None
    industry: str
    notes: str | None
    contacts: tuple[ContactSeed, ...]
    deals: tuple[DealSeed, ...]


def won(months_ago: int, day: int) -> tuple:
    return ("won", months_ago, day)


def lost(days_ago: int) -> tuple:
    return ("lost", days_ago)


def due(days: int) -> tuple:
    return ("due", days)


C, Q, L = "customer", "qualified", "lead"

ORGANIZATIONS: tuple[OrgSeed, ...] = (
    OrgSeed(
        "Harbour Logistics",
        "harbourlogistics.example",
        "Logistics",
        "Regional freight forwarder running 40 trucks out of the eastern docks. Contracts come up for renewal each spring.",
        (
            ContactSeed("Sam Lee", "Operations Director", C),
            ContactSeed("Priya Nair", "Finance Manager", Q),
            ContactSeed("Tomas Wright", "Fleet Supervisor", L, phone=False),
        ),
        (
            DealSeed("Fleet tracking", 48000, "won", 0, won(1, 9), path="nqpg"),
            DealSeed("Office fit-out", 36500, "proposal", 0, due(34), path="nq"),
        ),
    ),
    OrgSeed(
        "Redline Freight",
        "redlinefreight.example",
        "Logistics",
        "Overnight parcels between the northern cities. Growing fast and short of IT staff.",
        (
            ContactSeed("Dana Okafor", "Head of Dispatch", L),
            ContactSeed("Lukas Brandt", "IT Manager", Q),
        ),
        (
            DealSeed("Route planning software", 38000, "lost", 0, lost(25), path="nqp"),
            DealSeed("Driver app rollout", 42000, "new", 1, due(120), path=""),
        ),
    ),
    OrgSeed(
        "Northfield Dairy",
        "northfielddairy.example",
        "Food and beverage",
        "Family dairy supplying supermarkets across three counties. Audits happen every autumn.",
        (
            ContactSeed("Elena Rossi", "Plant Manager", C),
            ContactSeed("Marcus Boyd", "Purchasing Lead", L),
        ),
        (
            DealSeed("Cold-chain monitoring", 27000, "negotiation", 0, due(-6), path="nqp"),
            DealSeed("Packaging line audit", 14000, "won", 0, won(11, 12), path="nqp"),
        ),
    ),
    OrgSeed(
        "Copper Kettle Brewing",
        "copperkettle.example",
        "Food and beverage",
        "Independent brewery with a busy taproom. Thinking about canning for the supermarkets.",
        (
            ContactSeed("Jo Whitfield", "Owner", C),
            ContactSeed("Aisha Rahman", "Taproom Manager", Q),
        ),
        (
            DealSeed("Taproom point of sale", 12500, "won", 0, won(8, 26), path="nq"),
            DealSeed("Canning line upgrade", 58000, "qualified", 1, due(62), path="n"),
        ),
    ),
    OrgSeed(
        "Bluegate Construction",
        "bluegate.example",
        "Construction",
        "Commercial builder with six active sites. Safety record is a selling point for them.",
        (
            ContactSeed("Hannah Doyle", "Project Director", C),
            ContactSeed("Ravi Menon", "Site Manager", L),
        ),
        (
            DealSeed("Site safety training", 18500, "qualified", 1, due(25), path="n"),
            DealSeed("Crane inspection contract", 41000, "won", 0, won(4, 9), path="nqpg"),
        ),
    ),
    OrgSeed(
        "Ironwood Builders",
        "ironwoodbuilders.example",
        "Construction",
        "Timber-frame housing. Two directors make every buying decision together.",
        (
            ContactSeed("Callum Reid", "Managing Director", C),
            ContactSeed("Fiona Marsh", "Office Manager", Q),
        ),
        (
            DealSeed("Timber supply agreement", 52000, "lost", 1, lost(70), path="nqpg"),
            DealSeed("Project management licences", 21000, "won", 0, won(0, 2), path="nqp"),
        ),
    ),
    OrgSeed(
        "Willow Park Clinic",
        "willowparkclinic.example",
        "Healthcare",
        "Private GP practice with four doctors. Missed appointments cost them money every week.",
        (
            ContactSeed("Naomi Adler", "Practice Manager", C),
            ContactSeed("Ben Carter", "Nurse Lead", L, email=False),
        ),
        (
            DealSeed("Patient reminder system", 34000, "won", 0, won(2, 11), path="nqpg"),
            DealSeed("Waiting room refit", 46000, "negotiation", 0, due(21), path="nqp"),
        ),
    ),
    OrgSeed(
        "Meridian Dental Group",
        "meridiandental.example",
        "Healthcare",
        "Five dental practices under one owner. Centralised buying is new for them.",
        (
            ContactSeed("Isabel Moreno", "Operations Manager", Q),
            ContactSeed("Kwame Mensah", "Clinical Director", L),
        ),
        (
            DealSeed("Sterilisation equipment", 39000, "proposal", 0, due(45), path="nq"),
            DealSeed("Staff scheduling tool", 15000, "lost", 1, lost(110), path="n"),
        ),
    ),
    OrgSeed(
        "Brightpath Academy",
        "brightpathacademy.example",
        "Education",
        "Independent secondary school with 600 pupils. Budgets are agreed in March.",
        (
            ContactSeed("Grace Holloway", "Head Teacher", C),
            ContactSeed("Oliver Pryce", "IT Coordinator", Q),
        ),
        (
            DealSeed("Classroom tablets", 28000, "won", 0, won(6, 3), path="nqpg"),
            DealSeed("Parent portal", 24000, "qualified", 1, due(75), path="n"),
        ),
    ),
    OrgSeed(
        "Lakeside Language School",
        "lakesidelanguages.example",
        "Education",
        "Language courses for adults and companies. About a third of students now learn online.",
        (
            ContactSeed("Yuki Tanaka", "Director of Studies", C),
            ContactSeed("Sofia Lindqvist", "Academic Manager", L),
        ),
        (
            DealSeed(
                "Online course platform", 33000, "proposal", 0, due(30), probability=55, path="nq"
            ),
            DealSeed("Teacher training days", 23000, "won", 0, won(3, 27), path="nqp"),
        ),
    ),
    OrgSeed(
        "Fernhill Outfitters",
        "fernhilloutfitters.example",
        "Retail",
        "Outdoor clothing shop with two stores and a small web shop.",
        (
            ContactSeed("Nathan Cole", "Store Owner", C),
            ContactSeed("Chloe Hendricks", "Buyer", Q),
        ),
        (
            DealSeed("Stock management system", 18000, "won", 0, won(9, 21), path="nqpg"),
            DealSeed("Seasonal pop-up shop", 12500, "new", 1, due(-9), path=""),
        ),
    ),
    OrgSeed(
        "Marlow & Finch Home Store",
        "marlowfinch.example",
        "Retail",
        "Home furnishings, one big store on the ring road. Deliveries are their main complaint.",
        (
            ContactSeed("Rosa Delgado", "General Manager", C),
            ContactSeed("Peter Vance", "Marketing Lead", L),
        ),
        (
            DealSeed("Delivery van lease", 19500, "won", 0, won(6, 24), path="nqp"),
            DealSeed("Loyalty programme", 21000, "qualified", 1, due(90), path="n"),
        ),
    ),
    OrgSeed(
        "Atlas Precision Parts",
        "atlasprecision.example",
        "Manufacturing",
        "Machined parts for the rail and aerospace industries. Very strict on quality paperwork.",
        (
            ContactSeed("Greg Novak", "Production Manager", C),
            ContactSeed("Mei Lin Zhao", "Quality Lead", Q),
        ),
        (
            DealSeed("CNC maintenance contract", 64000, "won", 0, won(1, 16), path="nqpg"),
            DealSeed("Quality inspection cameras", 85000, "negotiation", 1, due(-12), path="nqp"),
        ),
    ),
    OrgSeed(
        "Kestrel Packaging",
        "kestrelpackaging.example",
        "Manufacturing",
        "Corrugated boxes for food producers. Interested in anything that cuts waste.",
        (
            ContactSeed("Alan Fraser", "Plant Director", C),
            ContactSeed("Beth Kowalski", "Procurement Manager", L),
        ),
        (
            DealSeed("Recycled box range", 52000, "won", 0, won(3, 6), path="nqpg"),
            DealSeed("Warehouse racking", 44000, "lost", 1, lost(160), path="nq"),
        ),
    ),
    OrgSeed(
        "Quill & Anchor Legal",
        "quillanchor.example",
        "Professional services",
        "Eight-lawyer firm focused on commercial property. Partners prefer a short email to a long call.",
        (
            ContactSeed("Rebecca Shaw", "Managing Partner", C),
            ContactSeed("Daniel Osei", "Practice Manager", Q),
        ),
        (
            DealSeed("Document management", 26000, "won", 0, won(5, 14), path="nqp"),
            DealSeed("Office relocation", 15000, "new", 1, due(150), path=""),
        ),
    ),
    OrgSeed(
        "Summit Accounting Partners",
        "summitaccounting.example",
        "Professional services",
        "Accountancy for small businesses. Their busy season runs from January to April.",
        (
            ContactSeed("Helen Park", "Partner", C),
            ContactSeed("Jamal Reeves", "Operations Lead", L),
        ),
        (
            DealSeed("Client portal", 29500, "proposal", 1, due(52), path="nq"),
            DealSeed("Tax season support", 33500, "won", 0, won(0, 9), path="nqpg"),
        ),
    ),
    OrgSeed(
        "The Alder House Hotel",
        "alderhouse.example",
        "Hospitality",
        "Forty-room country hotel with a restaurant and a small spa. Weddings fill the summer.",
        (
            ContactSeed("Camille Dubois", "General Manager", C),
            ContactSeed("Tom Hargreaves", "Facilities Manager", Q),
        ),
        (
            DealSeed("Booking engine upgrade", 24000, "won", 0, won(8, 8), path="nqpg"),
            DealSeed("Spa renovation", 92000, "negotiation", 0, due(16), path="nqp"),
        ),
    ),
    OrgSeed(
        "Saffron Table Restaurants",
        "saffrontable.example",
        "Hospitality",
        "Three restaurants and a catering arm. The kitchens run late and the margins are thin.",
        (
            ContactSeed("Arjun Mehta", "Operations Director", C),
            ContactSeed("Lena Fischer", "Head Chef", L),
        ),
        (
            DealSeed("Kitchen display screens", 17500, "won", 0, won(4, 22), path="nq"),
            DealSeed("Catering van", 26500, "lost", 1, lost(205), path="nqp"),
        ),
    ),
    OrgSeed(
        "Solstice Solar Co-op",
        "solsticesolar.example",
        "Energy",
        "Community-owned installer of rooftop solar. Members vote on large purchases.",
        (
            ContactSeed("Maya Thornton", "Programme Director", C),
            ContactSeed("Hugo Bennett", "Installation Lead", Q),
        ),
        (
            DealSeed("Rooftop installation, phase 2", 52500, "won", 0, won(1, 28), path="nqpg"),
            DealSeed("Battery storage pilot", 61000, "qualified", 1, due(-3), path="n"),
        ),
    ),
    OrgSeed(
        "Greywater Utilities",
        "greywater.example",
        "Energy",
        "Small water and heating utility serving two towns. Public tenders, so timelines are slow.",
        (
            ContactSeed("Ingrid Sorensen", "Asset Manager", C),
            ContactSeed("Patrick Quinn", "Field Operations Lead", L),
        ),
        (
            DealSeed("Meter reading app", 31000, "won", 0, won(7, 15), path="nqpg"),
            DealSeed(
                "Leak detection sensors",
                54000,
                "negotiation",
                0,
                due(11),
                probability=80,
                path="nqp",
            ),
        ),
    ),
    OrgSeed(
        "Corner Stone Properties",
        "cornerstoneproperties.example",
        "Real estate",
        "Manages around 300 flats and a few shop units. Tenants are the main source of complaints.",
        (
            ContactSeed("Victor Alvarez", "Property Manager", Q),
            ContactSeed("Nadia Hussain", "Leasing Lead", L, email=False),
        ),
        (
            DealSeed("Tenant portal", 37000, "new", 0, due(110), path=""),
            DealSeed("Security cameras", 19000, "qualified", 0, due(70), path="n"),
        ),
    ),
    OrgSeed(
        "Oakridge Estates",
        None,
        "Real estate",
        "Estate agency for new-build homes. Currently reviewing every supplier.",
        (
            ContactSeed("Simon Gray", "Sales Director", Q),
            ContactSeed("Tessa Morgan", "Marketing Manager", L),
        ),
        (
            DealSeed("Showroom refurbishment", 71000, "lost", 0, lost(45), path="nqpg"),
            DealSeed("Virtual tours", 14500, "new", 1, due(95), path=""),
        ),
    ),
    OrgSeed(
        "Green Valley Growers",
        "greenvalleygrowers.example",
        "Agriculture",
        "Cooperative of 30 vegetable farms. Cold storage is their biggest bottleneck at harvest.",
        (
            ContactSeed("Marta Kowal", "Farm Manager", C),
            ContactSeed("Liam O'Connell", "Logistics Lead", Q),
        ),
        (
            DealSeed("Irrigation controllers", 63000, "won", 0, won(2, 25), path="nqpg"),
            DealSeed("Cold storage extension", 68000, "proposal", 1, due(-18), path="nq"),
        ),
    ),
    OrgSeed(
        "Hillcrest Orchards",
        None,
        "Agriculture",
        None,
        (ContactSeed("Joanna Wells", "Owner", C),),
        (
            DealSeed("Harvest tracking", 22500, "won", 0, won(10, 5), path="nqp"),
            DealSeed("Farm shop launch", 11000, "new", 0, due(135), path=""),
        ),
    ),
)

# ---------------------------------------------------------------------------------------------
# Activity texts. {first} is the contact's first name, {deal} the deal, {org} the organization.
# ---------------------------------------------------------------------------------------------

# For a deal, by how far along it is. The kind is call, email or note.
DEAL_TEXTS: dict[str, dict[str, tuple[str, ...]]] = {
    "early": {
        "call": (
            "Intro call with {first}. Walked through how {org} handles this today and where it slows them down.",
            "Discovery call with {first}. Budget is agreed in principle, with a decision due by the end of the quarter.",
            "Spoke to {first} about {deal}. They want to see a short demo before going further.",
            "Left a voicemail for {first}. Will try again tomorrow morning.",
            "{first} called back. Two more people at {org} need to be involved before anything is decided.",
        ),
        "email": (
            "Sent {first} an overview of {deal} with two customer examples.",
            "Emailed {first} to book a demo for the wider team.",
            "{first} replied with answers to our discovery questions. Timeline looks like next quarter.",
            "Sent {first} a one-page summary of what we discussed.",
        ),
        "note": (
            "{first} is the day-to-day contact. Sign-off sits with the owner.",
            "A competitor has already quoted. They liked our support terms better.",
            "Needs to check the budget with finance before the next step.",
            "Their current process is a shared spreadsheet. That is the main pain.",
        ),
    },
    "mid": {
        "call": (
            "Walked {first} through the proposal for {deal}. Main question was the rollout timeline.",
            "{first} called to ask about payment terms. Offered 30 days.",
            "Call with {first} and a colleague from {org}. They asked good questions about support hours.",
        ),
        "email": (
            "Sent the proposal for {deal}. Asked for feedback by the end of next week.",
            "Sent a revised quote for {deal} after the scope change.",
            "{first} asked for references. Sent two, one from the same industry.",
        ),
        "note": (
            "Proposal is with the finance team. {first} expects an answer soon.",
            "Scope trimmed to phase one to fit the budget.",
            "{first} likes the plan but wants a second quote to compare.",
        ),
    },
    "late": {
        "call": (
            "Pricing call with {first}. They want 5% off for a two-year term. Checking with the team.",
            "Agreed the final scope for {deal} with {first}. Contract goes out tomorrow.",
            "Short call with {first} to go through the last open points.",
        ),
        "email": (
            "Sent the contract for {deal}. {first} will pass it to legal.",
            "Sent {first} a short summary of what we agreed on the call.",
            "{first} confirmed the start date by email.",
        ),
        "note": (
            "Legal asked for a change to the termination clause. Reviewing it.",
            "Close to done. The last open point is the start date.",
            "{first} says the board meets next week and signs off then.",
        ),
    },
    "won": {
        "call": (
            "Kick-off call with {first}. Agreed the first three milestones for {deal}.",
            "Check-in with {first} two weeks in. Everything is on track.",
        ),
        "email": (
            "Sent {first} the onboarding checklist for {deal}.",
            "Thank-you note to {first} after signing.",
        ),
        "note": (
            "Signed. Delivery starts next month.",
            "Invoice sent. Payment terms are 30 days.",
        ),
    },
    "lost": {
        "call": (
            "Called {first} to hear why {org} went another way. No hard feelings, open to talking later.",
        ),
        "email": ("Thanked {first} for the time and asked to stay in touch.",),
        "note": (
            "Lost on price. They went with a cheaper local supplier.",
            "Budget was frozen. They asked us to come back next year.",
            "They decided to keep the current process for now.",
        ),
    },
}

# For a contact, with no deal in mind. Customers and prospects read differently.
CONTACT_TEXTS: dict[str, dict[str, tuple[str, ...]]] = {
    "customer": {
        "call": (
            "Quarterly catch-up with {first}. Happy with the service and asked about extra seats.",
            "Called {first} to ask how the next few months look at {org}.",
            "Short call with {first}. {org} is planning to open a second site.",
            "{first} rang with a question about an invoice. Sorted it on the call.",
        ),
        "email": (
            "Sent {first} our updated price list.",
            "Forwarded {first} an invitation to our customer evening.",
            "{first} introduced us to a colleague in purchasing.",
            "Sent {first} the article we talked about last time.",
        ),
        "note": (
            "{first} prefers phone calls in the morning.",
            "Changed role recently and now owns purchasing at {org}.",
            "Likes a short summary by email before any call.",
            "Good reference for new customers in the same industry.",
        ),
    },
    "prospect": {
        "call": (
            "Intro call with {first}. {org} is looking at options for the autumn.",
            "Called {first} after the trade fair. Interested, but not before the budget is agreed.",
            "Short call with {first}. Asked us to send something in writing first.",
            "Rang {first} to check the best time for a longer conversation.",
        ),
        "email": (
            "Sent {first} an introduction and a link to two customer stories.",
            "Followed up with {first} after our first call.",
            "{first} introduced us to a colleague who looks after purchasing.",
            "Sent {first} our updated price list.",
        ),
        "note": (
            "{first} prefers phone calls in the morning.",
            "Met {first} at the trade fair. Friendly, and interested in what we do.",
            "Likes a short summary by email before any call.",
            "Not the final decision maker, but a strong supporter inside {org}.",
        ),
    },
}

# Activities that carry a follow-up. They read as "what happened, and what comes next".
FOLLOW_UP_TEXTS: tuple[str, ...] = (
    "Called {first}. Needs two more days to talk to the owner. Follow up on the decision.",
    "Sent the revised quote for {deal}. Check whether {first} has read it.",
    "{first} asked for a reference customer. Send details and check back.",
    "Demo went well. Agree a start date for {deal} with {first}.",
    "Left a voicemail for {first}. Try again and book the review meeting.",
    "Proposal sent to {first}. Chase for feedback.",
    "{first} is away until the end of the month. Reconnect when they are back.",
    "Contract is with legal at {org}. Ask {first} for an update.",
    "Agreed to send case studies to {first}. Follow up once they have read them.",
    "Review the renewal terms with {first} before the contract ends.",
    "{first} wants a call with their finance lead about {deal}. Set it up.",
    "Quote for {deal} sent. Ask {first} if the numbers work.",
)

# Written out in full because the spec's examples use them: an overdue follow-up on Sam Lee's deal.
FIXED_OVERDUE_FOLLOW_UP = (
    "Office fit-out",
    "Sent the revised quote for Office fit-out. Check whether Sam has read it.",
    9,
)
