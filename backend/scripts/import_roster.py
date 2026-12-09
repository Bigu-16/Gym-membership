"""Load a taekwondo club's kids from a class roster (CSV), e.g. one typed up from the paper attendance sheets.

The CSV has the columns ``class`` (the Ethiopian-time class on the sheet, such as ``3-4`` or ``8-9``) and
``name`` (the kid's name as it should appear in the app); any other column, such as ``name_am``, is ignored. Paper sheets carry no parent details, so parents are created as placeholders:

* kids in the same class whose second name matches share one parent, named after that second name
  (in Ethiopian naming it is the father's name);
* any other kid gets a parent of their own (named after their second name, or "Parent of <kid>");
* each parent's phone is a placeholder ``TBA-###``. The real number is added later on the Family page
  (the app asks for a valid phone whenever that parent is edited).

No payments are recorded, so every kid shows "Not paid" until their monthly fee is taken.

Usage (local SQLite copy):

    DATABASE_URL=sqlite+aiosqlite:///./dev.db uv run python -m scripts.import_roster local/tkd_roster.csv --replace

``--replace`` first removes the club's existing kids and parents, with their fees and attendance.
Refuses to run against a non-SQLite database unless ``--production`` is given.
"""

import argparse
import asyncio
import csv
import os
import sys
from collections import Counter
from datetime import date, time
from pathlib import Path

from sqlalchemy import delete, select, update

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.database import SessionLocal  # noqa: E402
from app.core.tenancy import bind_tenant  # noqa: E402
from app.models import Attendance, ClassSlot, Club, FeePayment, Guardian, Student  # noqa: E402
from app.models.enums import ClubKind  # noqa: E402
from app.models.uniform import UniformSale  # noqa: E402


def slot_start(label: str) -> time:
    """'3-4' on the sheet is Ethiopian time: hour 3 of the day is 9 AM, so add six hours."""
    eth = int(label.strip().split("-")[0])
    return time((eth + 6) % 24, 0)


def read_roster(path: Path) -> list[tuple[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as fh:
        rows = [(r["class"].strip(), " ".join(r["name"].split())) for r in csv.DictReader(fh)]
    return [(c, n) for c, n in rows if c and n]


async def run(args: argparse.Namespace) -> None:
    roster = read_roster(Path(args.csv))
    async with SessionLocal() as db:
        clubs = (await db.scalars(select(Club).where(Club.kind == ClubKind.taekwondo))).all()
        if args.club_id:
            clubs = [c for c in clubs if c.id == args.club_id]
        if len(clubs) != 1:
            raise SystemExit(f"Expected exactly one taekwondo club, found {len(clubs)}. Pass --club-id.")
        club = clubs[0]
        bind_tenant(db, club.id)

        slots = (await db.scalars(select(ClassSlot).where(ClassSlot.club_id == club.id))).all()
        slot_by_start = {s.start_time.replace(second=0, microsecond=0): s for s in slots}
        missing = sorted({c for c, _ in roster if slot_start(c) not in slot_by_start})
        if missing:
            raise SystemExit(f"No class time in the app for: {', '.join(missing)}")

        if args.replace:
            kid_ids = select(Student.id).where(Student.club_id == club.id)
            await db.execute(delete(Attendance).where(Attendance.student_id.in_(kid_ids)))
            await db.execute(delete(FeePayment).where(FeePayment.club_id == club.id))
            await db.execute(update(UniformSale).where(UniformSale.club_id == club.id).values(student_id=None, guardian_id=None))
            await db.execute(delete(Student).where(Student.club_id == club.id))
            await db.execute(delete(Guardian).where(Guardian.club_id == club.id))

        taken = set((await db.scalars(select(Guardian.phone).where(Guardian.club_id == club.id))).all())
        counter = 0

        def next_phone() -> str:
            nonlocal counter
            while True:
                counter += 1
                phone = f"TBA-{counter:03d}"
                if phone not in taken:
                    taken.add(phone)
                    return phone

        surname_count = Counter((c, n.split()[-1]) for c, n in roster if len(n.split()) > 1)
        families: dict[tuple[str, str], Guardian] = {}
        joined = date.fromisoformat(args.joined)
        made_kids = 0
        for cls, name in roster:
            parts = name.split()
            key = (cls, parts[-1]) if len(parts) > 1 and surname_count[(cls, parts[-1])] > 1 else (cls, f"#{name}")
            guardian = families.get(key)
            if guardian is None:
                parent_name = parts[-1] if len(parts) > 1 else f"Parent of {name}"
                guardian = Guardian(name=parent_name, phone=next_phone(), notes="Added from the paper attendance sheet; phone still needed.")
                db.add(guardian)
                await db.flush()
                families[key] = guardian
            db.add(Student(guardian_id=guardian.id, slot_id=slot_by_start[slot_start(cls)].id, name=name,
                           joined_on=joined, expiry_date=None, is_active=True))
            made_kids += 1
        await db.commit()
        print(f"{club.name}: added {made_kids} kids in {len(families)} families"
              f"{' (replaced the previous kids)' if args.replace else ''}.")
        for cls, n in sorted(Counter(c for c, _ in roster).items(), key=lambda kv: slot_start(kv[0])):
            print(f"  class {cls}: {n} kids")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("csv", help="roster CSV with columns: class,name")
    parser.add_argument("--club-id", type=int, help="the taekwondo club's id, if there is more than one")
    parser.add_argument("--joined", default="2026-11-07", help="date the kids started (default: first date on the sheet)")
    parser.add_argument("--replace", action="store_true", help="remove the club's existing kids and parents first")
    parser.add_argument("--production", action="store_true", help="allow a non-SQLite (live) database")
    args = parser.parse_args()
    url = os.environ.get("DATABASE_URL", "")
    if not url.startswith("sqlite") and not args.production:
        raise SystemExit("Refusing: DATABASE_URL is not a local SQLite file. Pass --production to load the live database.")
    asyncio.run(run(args))


if __name__ == "__main__":
    main()
