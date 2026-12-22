import pytest


def test_one() -> None:
    assert True


@pytest.mark.skip(reason="fixture")
def test_two() -> None:
    assert True
