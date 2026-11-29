import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { createUser, database, type User } from "./harness";

const streak = async (db: PGlite, who: User) =>
  (await db.query("select streak_current, streak_best, last_activity_date::text as day from public.profiles where id = $1", [who.id])).rows[0];

describe("XP", () => {
  it("o valor vem da tabela de configuração e a mesma ação rende uma vez só", async () => {
    const db = await database();
    const ana = await createUser(db);
    const ref = randomUUID();

    await db.transaction(async (tx) => {
      await tx.query("update public.xp_config set amount = 7 where kind = 'review'");
      const award = async (kind: string) =>
        (await tx.query<{ amount: number }>("select private.award_xp($1, $2, $3) as amount", [ana.id, kind, ref])).rows[0]?.amount;

      expect([await award("review"), await award("review"), await award("quiz")]).toEqual([7, 0, 5]);
      expect((await tx.query("select xp from public.profiles where id = $1", [ana.id])).rows).toEqual([{ xp: 12 }]);
      // Os outros arquivos usam o mesmo banco: o valor ajustado não pode sobrar para eles.
      await tx.rollback();
    });
  });
});

describe("streak", () => {
  it("vira o dia pelo relógio de São Paulo, não pelo UTC", async () => {
    const db = await database();
    const ana = await createUser(db);
    const touch = (at: string) => db.query("select private.touch_streak($1, $2)", [ana.id, at]);

    await touch("2026-11-28T02:30:00Z"); // 23h30 de 27/11 em São Paulo
    await touch("2026-11-28T03:30:00Z"); // 0h30 de 28/11 em São Paulo; em UTC, ainda é o mesmo dia
    await touch("2026-11-29T02:59:00Z"); // 23h59 de 28/11 em São Paulo: mesmo dia, não soma

    expect(await streak(db, ana)).toEqual({ streak_current: 2, streak_best: 2, day: "2026-11-28" });
  });

  it("um dia sem atividade recomeça a sequência e mantém o recorde", async () => {
    const db = await database();
    const ana = await createUser(db);
    const touch = (at: string) => db.query("select private.touch_streak($1, $2)", [ana.id, at]);

    await touch("2026-11-10T15:00:00Z");
    await touch("2026-11-11T15:00:00Z");
    await touch("2026-11-13T15:00:00Z"); // pulou o dia 12

    expect(await streak(db, ana)).toEqual({ streak_current: 1, streak_best: 2, day: "2026-11-13" });
  });
});
