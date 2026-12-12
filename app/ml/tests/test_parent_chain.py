"""AC 8: the order parent chain (seat → visit → order → ticket → line) is consistent."""

from datetime import date

import pandas as pd
import pytest

from generator import generate
from sources.calendar import load_calendar

START, END = date(2026, 6, 4), date(2026, 6, 20)
CUTOFF = pd.Timedelta(hours=6)


@pytest.fixture(scope="module")
def tables():
    return generate(42, START, END, load_calendar(START, END))


@pytest.fixture(scope="module")
def lines(tables):
    """order_item joined to its ticket, order and menu item station."""
    station = (
        tables["menu_item_variant"]
        .merge(tables["menu_item"][["id", "kitchen_tag"]], left_on="menu_item_id", right_on="id")
        .set_index("id_x")["kitchen_tag"]
    )
    tickets = tables["order_ticket"].rename(
        columns={"id": "ticket_id", "created_at": "ticket_created_at"}
    )
    joined = tables["order_item"].merge(tickets, on="ticket_id", how="left", validate="m:1")
    return joined.assign(kitchen_tag=joined["menu_item_variant_id"].map(station))


def test_every_line_sits_on_one_ticket_of_its_station(lines):
    assert lines["order_id"].notna().all()
    assert (lines["station"] == lines["kitchen_tag"]).all()


def test_one_ticket_per_order_and_station(tables):
    assert not tables["order_ticket"].duplicated(["order_id", "station"]).any()


def test_line_no_runs_1_to_n_per_order_in_created_at_order(lines):
    for _, group in lines.groupby("order_id"):
        ordered = group.sort_values("line_no")
        assert ordered["line_no"].tolist() == list(range(1, len(group) + 1))
        assert ordered["created_at"].is_monotonic_increasing


def test_order_business_date_and_created_at_match_its_lines(tables, lines):
    orders = tables["order_record"].set_index("id")
    line_date = (lines["created_at"] - CUTOFF).dt.date
    assert (line_date == lines["order_id"].map(orders["business_date"])).all()
    first_line = lines.groupby("order_id")["created_at"].min()
    assert (orders.loc[first_line.index, "created_at"] == first_line).all()
    assert set(orders.index) == set(first_line.index)


def test_order_number_runs_1_to_n_per_business_date_in_created_at_order(tables):
    orders = tables["order_record"]
    for _, group in orders.groupby("business_date"):
        ordered = group.sort_values("order_number")
        assert ordered["order_number"].tolist() == list(range(1, len(group) + 1))
        assert ordered["created_at"].is_monotonic_increasing


def test_visits_are_closed_and_span_their_orders_and_lines(tables, lines):
    visits = tables["visit"].set_index("id")
    assert set(visits["state"]) == {"closed"}
    assert visits["table_seat_id"].isin(tables["table_seat"]["id"]).all()
    orders = tables["order_record"].set_index("id")
    visit_of_line = lines["order_id"].map(orders["visit_id"])
    first_order = orders.groupby("visit_id")["created_at"].min()
    last_line = lines.groupby(visit_of_line)["created_at"].max()
    assert (visits.loc[first_order.index, "opened_at"] <= first_order).all()
    assert (visits.loc[last_line.index, "closed_at"] >= last_line).all()
    assert set(visits.index) == set(first_order.index)


def test_tickets_are_sent_after_their_last_line(tables, lines):
    tickets = tables["order_ticket"].set_index("id")
    assert set(tickets["status"]) == {"sent"}
    last_line = lines.groupby("ticket_id")["created_at"].max()
    assert (tickets.loc[last_line.index, "sent_at"] >= last_line).all()


def test_seats_are_six_counter_and_four_table_seats(tables):
    seats = tables["table_seat"]
    assert seats["label"].tolist() == ["C1", "C2", "C3", "C4", "C5", "C6", "T1", "T2", "T3", "T4"]
    assert seats["kind"].tolist() == ["counter"] * 6 + ["table"] * 4
    assert seats["sort_order"].tolist() == list(range(10))
