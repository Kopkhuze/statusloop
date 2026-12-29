import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { client, db } from "./index";

describe("database client", () => {
  afterAll(async () => {
    await client.end();
  });

  it("connects and runs select 1", async () => {
    const rows = await db.execute<{ value: number }>(sql`select 1 as value`);
    expect(rows[0].value).toBe(1);
  });
});
