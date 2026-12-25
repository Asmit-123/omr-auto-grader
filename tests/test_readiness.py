import pytest
from benchmarks.readiness import accuracy, device, synthetic


def test_rejections_count_and_misreads_block_release():
    assert accuracy(["exact"] * 995 + ["rejected"] * 5, 1000)["passed"]
    assert not accuracy(["exact"] * 999 + ["misread"], 1000)["passed"]
    assert not accuracy(["exact"] * 994 + ["rejected"] * 6, 1000)["passed"]
    assert not accuracy(["exact"] * 499, 500)["passed"]


def test_duplicate_seed_cannot_inflate_sample(tmp_path):
    path = tmp_path / "results.csv"
    path.write_text("seed,level,status\n0,normal,exact\n0,normal,exact\n")
    with pytest.raises(ValueError, match="seeds"):
        synthetic(path)


def test_device_threshold(tmp_path):
    path = tmp_path / "phone.csv"
    header = "device,seconds,status\n"
    path.write_text(header + "Test,1.25,exact\n" * 20)
    assert device(path)["passed"]
    path.write_text(header + "Test,3.0,exact\n" * 20)
    assert not device(path)["passed"]
    path.write_text(header + "Test,nan,exact\n")
    with pytest.raises(ValueError):
        device(path)
