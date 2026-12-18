"""One check per reaction-table row + gating + voting. Run: pytest, or python test_engine.py"""
from engine import decide, Voter

oh = lambda c, conf=0.9: [conf if i == c else (1 - conf) / 4 for i in range(5)]
prm = lambda duty=0.3, bw=0.2: {"est_duty": duty, "est_occupied_bw_frac": bw}


def test_reactions():
    assert decide(oh(0), prm())["action"] == "NO_ACTION"
    assert decide(oh(1), prm())["action"] == "RETIRE_CHANNEL"
    assert decide(oh(2), prm())["action"] == "HOP_ADAPT_TO_SWEEP"
    assert decide(oh(4), prm())["action"] == "RELAY_VIA_DRONE"
    assert decide(oh(4), {**prm(), "drone_available": False})["action"] == "SPREAD_LOW_RATE"


def test_pulse_fork():
    assert decide(oh(3), prm(duty=0.3))["action"] == "TX_IN_GAPS"
    assert decide(oh(3), prm(duty=0.8, bw=0.1))["action"] == "TREAT_AS_SPOT"
    assert decide(oh(3), prm(duty=0.8, bw=0.9))["action"] == "RELAY_VIA_DRONE"
    assert decide(oh(3), {**prm(duty=0.8, bw=0.9), "drone_available": False})["action"] == "TREAT_AS_BARRAGE"


def test_gating():
    assert decide(oh(1, conf=0.5), prm())["action"] == "SAFE_ROBUST_MODE"
    a = decide(oh(1), prm(), p2=oh(4))
    assert a["action"] == "SAFE_ROBUST_MODE" and not a["agree"]
    assert decide(oh(1), prm(), p2=oh(1))["action"] == "RETIRE_CHANNEL"


def test_voter():
    v = Voter(k=3, n=5)
    assert [v(a) for a in ["X", "X", "Y", "X"]] == ["NO_ACTION", "NO_ACTION", "NO_ACTION", "X"]
    assert v("Y") == "X"  # one stray frame does not switch


if __name__ == "__main__":
    for t in (test_reactions, test_pulse_fork, test_gating, test_voter):
        t()
    print("all tests pass")
