import pandas as pd
import pytest

from models.metrics import wape


def test_wape_fixture():
    assert wape(pd.Series([10, 0, 5]), pd.Series([8, 1, 5])) == pytest.approx(0.2)


def test_wape_compares_by_position_not_index():
    actual = pd.Series([10, 0, 5], index=[5, 6, 7])
    forecast = pd.Series([8, 1, 5], index=[0, 1, 2])
    assert wape(actual, forecast) == pytest.approx(0.2)


def test_wape_zero_total_raises():
    with pytest.raises(ValueError):
        wape(pd.Series([0, 0]), pd.Series([1, 2]))


def test_wape_length_mismatch_raises():
    with pytest.raises(ValueError):
        wape(pd.Series([1, 2]), pd.Series([1]))
