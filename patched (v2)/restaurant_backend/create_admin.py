"""Create an admin or staff account, or change an existing user's role.

Usage (from the project folder, with the virtual environment active):

    python create_admin.py --email admin@example.com --name "Restaurant Admin"
    python create_admin.py --email cook@example.com --name "Sam" --role staff

You will be asked for the password. If a user with that email already
exists, that user's role is simply changed (no password is asked).
"""
import argparse
import getpass
import sys

from sqlalchemy import select

from app import models  # noqa: F401  (registers the tables)
from app.database import Base, SessionLocal, engine
from app.legacy import add_user_profile_columns, add_user_token_version_column
from app.models import User, UserRole
from app.security import hash_password


def main() -> None:
    parser = argparse.ArgumentParser(description="Create an admin/staff user or change a role")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", default=None)
    parser.add_argument("--role", choices=["admin", "staff"], default="admin")
    args = parser.parse_args()

    email = args.email.strip().lower()
    role = UserRole(args.role)
    name = (args.name or role.value.capitalize()).strip()
    Base.metadata.create_all(bind=engine)
    # an older restaurant.db may be missing newer users columns
    add_user_profile_columns(engine)
    add_user_token_version_column(engine)

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is not None:
            user.role = role
            db.commit()
            print(f"Existing user {email} now has the role '{role.value}'.")
            return

        password = getpass.getpass("Password (min 8 characters): ")
        if len(password) < 8:
            sys.exit("Password must be at least 8 characters.")
        if password != getpass.getpass("Repeat password: "):
            sys.exit("Passwords do not match.")

        db.add(
            User(
                name=name,
                email=email,
                password_hash=hash_password(password),
                role=role,
            )
        )
        db.commit()
        print(f"{role.value.capitalize()} account {email} created.")


if __name__ == "__main__":
    main()
