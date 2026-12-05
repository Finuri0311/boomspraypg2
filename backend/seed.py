"""Seed runner: `cd /app/backend && python seed.py`. Idempotent — aman dijalankan berulang."""

import asyncio

from lib.db import ensure_indexes
from lib.seed_data import ensure_seed


async def main() -> None:
    await ensure_indexes()
    await ensure_seed()
    print("Seed selesai: akun admin (admin/admin123), supervisor (supervisor/supervisor123), 3 jenis oli, 7 unit.")


if __name__ == "__main__":
    asyncio.run(main())
