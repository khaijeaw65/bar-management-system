import calendar


def test_calendar_import_is_the_standard_library():
    assert hasattr(calendar, "monthrange")
