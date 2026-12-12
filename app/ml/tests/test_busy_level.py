import pytest

from models.forecast import busy_levels


def test_busy_levels_maps_90_day_history_quintiles():
    levels = busy_levels(range(1, 91), [10, 30, 50, 70, 90])
    assert levels == [1, 2, 3, 4, 5]
    assert all(type(level) is int for level in levels)


def test_busy_levels_uses_strictly_below_threshold_boundary():
    # History 1..101 has exact linear quintiles 21, 41, 61, 81
    levels = busy_levels(range(1, 102), [21, 41, 61, 81, 82])
    assert levels == [1, 2, 3, 4, 5]
    assert all(type(level) is int for level in levels)


def test_busy_levels_empty_history_raises():
    with pytest.raises(ValueError):
        busy_levels([], [10.0])
