"""Copy the CareWise database into data/accounts.json and data/transactions.json.

  python scripts/sync_postgres_to_json.py --dsn postgresql://user@localhost/carewise

The database must already hold sql/schema.sql and sql/account.sql.
"""
import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from carewise.data.database import PsycopgConnection  # noqa: E402
from carewise.data.json_export import export_accounts, export_transactions  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dsn", required=True, help="PostgreSQL connection string")
    parser.add_argument("--out", type=Path, default=ROOT / "data")
    args = parser.parse_args()

    connection = PsycopgConnection(args.dsn)
    args.out.mkdir(parents=True, exist_ok=True)
    export_accounts(connection, args.out / "accounts.json")
    export_transactions(connection, args.out / "transactions.json")
    print(f"wrote {args.out / 'accounts.json'} and {args.out / 'transactions.json'}")


if __name__ == "__main__":
    main()
