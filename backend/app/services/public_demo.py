"""One fixed, public exercise, independent of signed-in users and their labs."""
from time import time
from types import SimpleNamespace

from sqlalchemy import update
from sqlalchemy.exc import IntegrityError

from .. import memory
from ..models import PublicDemo, utcnow
from . import planner

SCENARIO = "pc07-usb-v1"
CACHE_SECONDS = 6 * 3600


def run(db):
    now = int(time())
    row = db.get(PublicDemo, SCENARIO)
    if not row:
        try:
            db.add(PublicDemo(scenario=SCENARIO))
            db.commit()
        except IntegrityError:
            db.rollback()  # Another instance created the singleton first.
        row = db.get(PublicDemo, SCENARIO)

    if row.next_run > now:
        if row.result:
            return {**row.result, "cached": True}
        return {"retry": min(10, row.next_run - now)}

    # Claim one refresh across Vercel instances. Never hold a connection during inference.
    claimed = db.execute(update(PublicDemo).where(
        PublicDemo.scenario == SCENARIO, PublicDemo.next_run <= now
    ).values(next_run=now + 120))
    db.commit()
    if not claimed.rowcount:
        return {"retry": 5}

    asset = SimpleNamespace(asset_code="PC-07", equipment_type="Desktop workstation",
                            operating_system="Windows 11", specifications={"ports": "Front and rear USB-A"})
    issue = SimpleNamespace(category="usb", symptoms="Arduino disconnects during upload on PC-07.")
    scope = ("public_demo", row.space)
    if not row.published:
        outcome = SimpleNamespace(action_id="usb_rear", action=planner.ACTIONS["usb_rear"].title,
                                  result="worked", verification="user_confirmed")
        memory.remember("equipment", scope, planner.observation_text(issue, asset, outcome, "equipment"),
                        event_id=row.space)
        row.published = True
        row.next_run = now + 10
        db.commit()
        return {"retry": 10}

    briefing = memory.recall("equipment", scope, planner.cue_for(issue, asset))[:6000]
    history = [("equipment", briefing)]
    evidence = planner.evidence_for(issue.category, planner.baseline(issue), history)
    if not evidence.get("usb_rear") or evidence["usb_rear"][1] != "worked":
        row.next_run = now + 20
        db.commit()
        return {"retry": 20}

    # Cool down failed generations as well as successful ones.
    row.next_run = now + 900
    db.commit()
    off = planner.build_workflow(issue, asset, ("off", []))
    on = planner.build_workflow(issue, asset, ("retrieved", history))
    if off.engine != "gemini" or on.engine != "gemini":
        raise memory.MemoryUnavailable("Demo ranking unavailable")
    row.result = {"off": off.model_dump(), "on": on.model_dump(), "generated": utcnow().isoformat()}
    row.next_run = now + CACHE_SECONDS
    db.commit()
    return {**row.result, "cached": False}
