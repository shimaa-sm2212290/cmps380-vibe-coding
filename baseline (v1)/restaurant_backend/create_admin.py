"""Create an admin account, or promote an existing user to admin.

Usage (from the project folder, with the virtual environment active):

    python create_admin.py --email admin@example.com --name "Restaurant Admin"

You will be asked for the password. If a user with that email already
exists, that user is simply promoted to admin.
"""
import argparse
import getpass
import sys

from sqlalchemy import select

from app import models  # noqa: F401  (registers the tables)
from app.database import Base, SessionLocal, engine
from app.models import User, UserRole
from app.security import hash_password


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or promote an admin user")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", default="Admin")
    args = parser.parse_args()

    email = args.email.strip().lower()
    Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is not None:
            user.role = UserRole.admin
            db.commit()
            print(f"Existing user {email} is now an admin.")
            return

        password = getpass.getpass("Password (min 8 characters): ")
        if len(password) < 8:
            sys.exit("Password must be at least 8 characters.")
        if password != getpass.getpass("Repeat password: "):
            sys.exit("Passwords do not match.")

        db.add(
            User(
                name=args.name.strip(),
                email=email,
                password_hash=hash_password(password),
                role=UserRole.admin,
            )
        )
        db.commit()
        print(f"Admin {email} created.")


if __name__ == "__main__":
    main()
