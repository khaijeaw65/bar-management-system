"""Synthetic bar sales shaped like docs/schema.sql (R18: ready to become seed SQL later).

Tables come back FK-parent-first with the exact column names of the schema. Columns whose parent
table is not generated (created_by, updated_by, cancelled_by, approved_by, default_supplier_id,
bottle_keep_id) and order_item.ticket_id / line_no (parents come with slice 1) are left out.
"""

import uuid
from dataclasses import dataclass
from datetime import date, datetime, time

import numpy as np
import pandas as pd

TZ = "Asia/Bangkok"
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
    return {**tables, "order_item": order_item}
