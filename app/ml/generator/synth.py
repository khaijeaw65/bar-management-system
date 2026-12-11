"""Synthetic bar sales shaped like docs/schema.sql (R18: ready to become seed SQL later).

Tables come back FK-parent-first with the exact column names of the schema. Columns whose parent
table is not generated (created_by, updated_by, cancelled_by, approved_by, default_supplier_id,
bottle_keep_id, customer_id, guest_session_id, issue_reported_by) are left out.

Demand and order lines come from the main random stream exactly as in BRIEF-088; the order parent
chain (seat, visit, order, ticket) uses a second stream, so adding it never changes the demand.
"""

import uuid
from dataclasses import dataclass
from datetime import date, datetime, time

import numpy as np
import pandas as pd

TZ = "Asia/Bangkok"
BUSINESS_DAY_CUTOFF = pd.Timedelta(hours=6)
DEMO_START = date(2026, 6, 4)
DEMO_END = date(2026, 11, 30)
OPEN_HOUR = 18
OPEN_MINUTES = 9 * 60  # 18:00 .. 02:59 next day

# (name, category A/B/C, unit, container name, container size in base units)
INVENTORY = [
    ("Vodka", "A", "ml", "bottle", 700),
    ("Gin", "A", "ml", "bottle", 700),
    ("Whisky", "A", "ml", "bottle", 700),
    ("White Rum", "A", "ml", "bottle", 700),
    ("Tonic Water", "B", "ml", "bottle", 1000),
    ("Cola", "B", "ml", "bottle", 1000),
    ("Lime Juice", "B", "ml", "bottle", 1000),
    ("Simple Syrup", "C", "ml", None, None),
    ("Beer Bottle", "A", "piece", "crate", 12),
    ("Lime Wedge", "C", "piece", None, None),
    ("French Fries Portion", "B", "portion", None, None),
    ("Chicken Wings Portion", "B", "portion", None, None),
    ("Nachos Portion", "B", "portion", None, None),
]

# (label, kind) in label order; sort_order follows this list
SEATS = [(f"C{i}", "counter") for i in range(1, 7)] + [(f"T{i}", "table") for i in range(1, 5)]
MAX_LINES_PER_ORDER = 4
MAX_ORDERS_PER_VISIT = 3

# category -> menu items: (name, kitchen_tag, is_alcohol, [(variant, price, [(ingredient, qty)])])
MENU = {
    "Cocktails": [
        (
            "Gin Tonic",
            "bar",
            True,
            [
                ("Single", 180, [("Gin", 45), ("Tonic Water", 120), ("Lime Wedge", 1)]),
                ("Double", 260, [("Gin", 90), ("Tonic Water", 120), ("Lime Wedge", 1)]),
            ],
        ),
        (
            "Vodka Lime",
            "bar",
            True,
            [
                ("Single", 160, [("Vodka", 45), ("Lime Juice", 20), ("Simple Syrup", 15)]),
            ],
        ),
        (
            "Whisky Cola",
            "bar",
            True,
            [
                ("Single", 170, [("Whisky", 45), ("Cola", 120)]),
                ("Double", 250, [("Whisky", 90), ("Cola", 120)]),
            ],
        ),
        ("Rum Cola", "bar", True, [("Single", 160, [("White Rum", 45), ("Cola", 120)])]),
        (
            "Mojito",
            "bar",
            True,
            [
                (
                    "Single",
                    190,
                    [
                        ("White Rum", 45),
                        ("Lime Juice", 20),
                        ("Lime Wedge", 1),
                    ],
                ),
            ],
        ),
    ],
    "Shots": [
        (
            "Whisky Shot",
            "bar",
            True,
            [
                ("Single", 120, [("Whisky", 30)]),
                ("Double", 200, [("Whisky", 60)]),
            ],
        ),
        ("Vodka Shot", "bar", True, [("Single", 110, [("Vodka", 30)])]),
        ("Rum Shot", "bar", True, [("Single", 110, [("White Rum", 30)])]),
    ],
    "Beer": [
        ("Lager Bottle", "bar", True, [("Bottle", 110, [("Beer Bottle", 1)])]),
    ],
    "Soft Drinks": [
        ("Cola Glass", "bar", False, [("Glass", 50, [("Cola", 200)])]),
        (
            "Fresh Lime Soda",
            "bar",
            False,
            [
                ("Glass", 70, [("Lime Juice", 30), ("Simple Syrup", 20), ("Tonic Water", 150)]),
            ],
        ),
    ],
    "Food": [
        ("French Fries", "food", False, [("Portion", 120, [("French Fries Portion", 1)])]),
        ("Chicken Wings", "food", False, [("Portion", 160, [("Chicken Wings Portion", 1)])]),
        ("Nachos", "food", False, [("Portion", 150, [("Nachos Portion", 1)])]),
    ],
}


@dataclass(frozen=True)
class _Shape:
    weekend: float
    payday: float
    holiday: float
    ban: float
    void_share: float
    comp_share: float


def _uuid(rng: np.random.Generator) -> str:
    return str(uuid.UUID(bytes=rng.bytes(16), version=4))


def _catalogue(rng: np.random.Generator, created: pd.Timestamp) -> dict[str, pd.DataFrame]:
    stamps = {"created_at": created, "updated_at": created}

    categories = [
        {"id": _uuid(rng), "name": name, "sort_order": i, "is_active": True, **stamps}
        for i, name in enumerate(MENU)
    ]
    category_id = {row["name"]: row["id"] for row in categories}

    inventory = [
        {
            "id": _uuid(rng),
            "name": name,
            "category": cat,
            "unit": unit,
            "container_name": container,
            "container_size": size,
            "auto_86_enabled": False,
            "is_active": True,
            **stamps,
        }
        for name, cat, unit, container, size in INVENTORY
    ]
    inventory_id = {row["name"]: row["id"] for row in inventory}

    items, variants, ingredients = [], [], []
    for category, entries in MENU.items():
        for sort_order, (name, tag, is_alcohol, item_variants) in enumerate(entries):
            item_id = _uuid(rng)
            items.append(
                {
                    "id": item_id,
                    "category_id": category_id[category],
                    "name": name,
                    "base_price": float(item_variants[0][1]),
                    "item_type": "recipe",
                    "kitchen_tag": tag,
                    "is_available": True,
                    "is_promo": False,
                    "is_alcohol": is_alcohol,
                    "sort_order": sort_order,
                    **stamps,
                }
            )
            for variant_name, price, recipe in item_variants:
                variant_id = _uuid(rng)
                variants.append(
                    {
                        "id": variant_id,
                        "menu_item_id": item_id,
                        "name": variant_name,
                        "price": float(price),
                        "is_available": True,
                        **stamps,
                    }
                )
                for ingredient, qty in recipe:
                    ingredients.append(
                        {
                            "id": _uuid(rng),
                            "menu_item_variant_id": variant_id,
                            "inventory_item_id": inventory_id[ingredient],
                            "quantity_used": float(qty),
                        }
                    )
    return {
        "menu_category": pd.DataFrame(categories),
        "inventory_item": pd.DataFrame(inventory),
        "menu_item": pd.DataFrame(items),
        "menu_item_variant": pd.DataFrame(variants),
        "menu_variant_ingredient": pd.DataFrame(ingredients),
    }


def _demand(
    rng: np.random.Generator,
    days: list[date],
    calendar: pd.DataFrame,
    variants: pd.DataFrame,
    items: pd.DataFrame,
) -> tuple[np.ndarray, _Shape]:
    """Orders per business day x variant: Poisson around a per-variant base level."""
    flags = calendar.set_index("date")
    missing = [d for d in days if d not in flags.index]
    if missing:
        raise ValueError(f"calendar does not cover {missing[0]}")
    shape = _Shape(
        weekend=rng.uniform(1.6, 2.0),
        payday=rng.uniform(1.2, 1.4),
        holiday=rng.uniform(1.2, 1.5),
        ban=rng.uniform(0.1, 0.4),
        void_share=rng.uniform(0.0, 0.03),
        comp_share=rng.uniform(0.0, 0.02),
    )
    alcohol = variants["menu_item_id"].map(items.set_index("id")["is_alcohol"]).to_numpy()
    base = rng.integers(2, 13, size=len(variants)).astype(float)

    lam = np.empty((len(days), len(variants)))
    for row, day in enumerate(days):
        flag = flags.loc[day]
        factor = shape.weekend if day.weekday() in (4, 5) else 1.0
        if flag["is_payday_window"]:
            factor *= shape.payday
        if flag["is_holiday"]:
            factor *= shape.holiday
        lam[row] = base * factor
        if flag["alcohol_ban"]:
            lam[row, alcohol] *= shape.ban
    return rng.poisson(lam), shape


def generate(seed: int, start: date, end: date, calendar: pd.DataFrame) -> dict[str, pd.DataFrame]:
    """Synthetic tables for business dates [start, end] (inclusive), keyed by table name."""
    rng = np.random.default_rng(seed)
    created = pd.Timestamp(datetime.combine(start, time(0, 0)), tz=TZ)
    tables = _catalogue(rng, created)
    variants = tables["menu_item_variant"]
    items = tables["menu_item"]

    days = [d.date() for d in pd.date_range(start, end, freq="D")]
    counts, shape = _demand(rng, days, calendar, variants, items)

    day_idx, variant_idx = np.nonzero(counts)
    repeats = counts[day_idx, variant_idx]
    day_idx = np.repeat(day_idx, repeats)
    variant_idx = np.repeat(variant_idx, repeats)
    n = len(day_idx)

    minutes = rng.integers(0, OPEN_MINUTES, size=n)
    quantity = rng.choice([1, 2, 3], size=n, p=[0.75, 0.2, 0.05])
    draw = rng.random(n)
    kind = np.where(
        draw < shape.void_share,
        "void",
        np.where(draw < shape.void_share + shape.comp_share, "comp", ""),
    )
    delay = rng.integers(1, 15, size=n)

    midnight = pd.to_datetime([days[i] for i in day_idx])
    created_at = (
        midnight + pd.Timedelta(hours=OPEN_HOUR) + pd.to_timedelta(minutes, unit="min")
    ).tz_localize(TZ)
    adjusted = kind != ""
    cancelled_at = pd.Series(created_at + pd.to_timedelta(delay, unit="min")).where(
        adjusted, pd.NaT
    )

    picked = variants.iloc[variant_idx].reset_index(drop=True)
    item_name = picked["menu_item_id"].map(items.set_index("id")["name"])
    order_item = pd.DataFrame(
        {
            "id": [_uuid(rng) for _ in range(n)],
            "menu_item_variant_id": picked["id"],
            "item_name_snapshot": item_name,
            "variant_name_snapshot": picked["name"],
            "quantity": quantity,
            "unit_price_snapshot": picked["price"],
            "cancelled_at": cancelled_at,
            "cancel_reason": pd.Series(np.where(kind == "void", "wrong order", "staff comp")).where(
                adjusted, None
            ),
            "cancel_kind": pd.Series(kind).where(adjusted, None),
            "created_at": pd.Series(created_at),
            "updated_at": pd.Series(created_at),
        }
    )
    order_item = order_item.sort_values("created_at", kind="stable").reset_index(drop=True)
    chain = _parent_chain(np.random.default_rng([seed, 1]), order_item, tables, created)
    return {**tables, **chain}


def _cut(rng: np.random.Generator, count: int, largest: int) -> np.ndarray:
    """Run number per element when `count` consecutive elements are cut into runs of 1..largest."""
    sizes = []
    covered = 0
    while covered < count:
        size = int(rng.integers(1, largest + 1))
        sizes.append(min(size, count - covered))
        covered += size
    return np.repeat(np.arange(len(sizes)), sizes)


def _seats(rng: np.random.Generator, created: pd.Timestamp) -> pd.DataFrame:
    return pd.DataFrame(
        [
            {
                "id": _uuid(rng),
                "label": label,
                "kind": kind,
                "sort_order": i,
                "is_active": True,
                "qr_token": None,
                "created_at": created,
                "updated_at": created,
            }
            for i, (label, kind) in enumerate(SEATS)
        ]
    )


def _group_lines(
    rng: np.random.Generator, business_date: np.ndarray
) -> tuple[np.ndarray, list[tuple[date, int, int]]]:
    """Order index per line, and (business_date, order_number, visit index) per order.

    Lines are sorted by created_at, so each business date is one consecutive block.
    """
    starts = np.flatnonzero(np.r_[True, business_date[1:] != business_date[:-1]])
    stops = np.r_[starts[1:], len(business_date)]
    order_of_line = np.empty(len(business_date), dtype=int)
    orders: list[tuple[date, int, int]] = []
    visit_count = 0
    for start, stop in zip(starts, stops, strict=True):
        local = _cut(rng, int(stop - start), MAX_LINES_PER_ORDER)
        order_of_line[start:stop] = len(orders) + local
        visits = visit_count + _cut(rng, int(local[-1]) + 1, MAX_ORDERS_PER_VISIT)
        day = business_date[start]
        orders.extend((day, number, int(v)) for number, v in enumerate(visits, start=1))
        visit_count = int(visits[-1]) + 1
    return order_of_line, orders


def _minutes(rng: np.random.Generator, low: int, high: int, size: int) -> pd.TimedeltaIndex:
    return pd.to_timedelta(rng.integers(low, high + 1, size=size), unit="min")


def _parent_chain(
    rng: np.random.Generator,
    order_item: pd.DataFrame,
    catalogue: dict[str, pd.DataFrame],
    created: pd.Timestamp,
) -> dict[str, pd.DataFrame]:
    """table_seat, visit, order_record, order_ticket, and order_item with ticket_id + line_no."""
    seats = _seats(rng, created)
    created_at = order_item["created_at"]
    business_date = (created_at - BUSINESS_DAY_CUTOFF).dt.date.to_numpy()
    order_of_line, order_rows = _group_lines(rng, business_date)
    station_of_item = catalogue["menu_item"].set_index("id")["kitchen_tag"]
    item_of_variant = catalogue["menu_item_variant"].set_index("id")["menu_item_id"]
    lines = pd.DataFrame(
        {
            "order": order_of_line,
            "station": order_item["menu_item_variant_id"].map(item_of_variant).map(station_of_item),
            "created_at": created_at,
        }
    )

    orders = pd.DataFrame(order_rows, columns=["business_date", "order_number", "visit"])
    orders["created_at"] = lines.groupby("order")["created_at"].first().array
    orders["last_line_at"] = lines.groupby("order")["created_at"].last().array
    tickets = lines.groupby(["order", "station"], as_index=False)["created_at"].max()
    tickets = tickets.rename(columns={"created_at": "last_line_at"})
    visits = orders.groupby("visit").agg(
        first_order_at=("created_at", "min"), last_line_at=("last_line_at", "max")
    )

    visit_ids = [_uuid(rng) for _ in range(len(visits))]
    order_ids = [_uuid(rng) for _ in range(len(orders))]
    ticket_ids = [_uuid(rng) for _ in range(len(tickets))]
    seat_pick = rng.integers(0, len(seats), size=len(visits))
    opened_at = visits["first_order_at"] - _minutes(rng, 0, 10, len(visits))
    closed_at = visits["last_line_at"] + _minutes(rng, 30, 90, len(visits))
    sent_at = tickets["last_line_at"] + _minutes(rng, 5, 15, len(tickets))

    visit = pd.DataFrame(
        {
            "id": visit_ids,
            "table_seat_id": seats["id"].to_numpy()[seat_pick],
            "state": "closed",
            "opened_via": "pos",
            "opened_at": opened_at.array,
            "closed_at": closed_at.array,
            "created_at": opened_at.array,
            "updated_at": closed_at.array,
        }
    )
    order_record = pd.DataFrame(
        {
            "id": order_ids,
            "visit_id": [visit_ids[v] for v in orders["visit"]],
            "order_number": orders["order_number"],
            "business_date": orders["business_date"],
            "created_at": orders["created_at"],
            "updated_at": orders["created_at"],
        }
    )
    order_ticket = pd.DataFrame(
        {
            "id": ticket_ids,
            "order_id": [order_ids[o] for o in tickets["order"]],
            "station": tickets["station"],
            "status": "sent",
            "sent_at": sent_at,
            "created_at": orders["created_at"].take(tickets["order"]).array,
            "updated_at": sent_at,
        }
    )

    ticket_index = pd.MultiIndex.from_frame(tickets[["order", "station"]])
    ticket_of_line = ticket_index.get_indexer(pd.MultiIndex.from_frame(lines[["order", "station"]]))
    with_parent = order_item.copy()
    with_parent.insert(1, "ticket_id", [ticket_ids[t] for t in ticket_of_line])
    with_parent.insert(5, "line_no", lines.groupby("order").cumcount().to_numpy() + 1)
    return {
        "table_seat": seats,
        "visit": visit,
        "order_record": order_record,
        "order_ticket": order_ticket,
        "order_item": with_parent,
    }
