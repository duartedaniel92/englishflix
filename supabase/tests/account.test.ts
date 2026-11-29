import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { giveEverything, STUDENT_TABLES } from "./fixtures";
import { as, createUser, database, type User } from "./harness";

const exportData = async (db: PGlite, who: User): Promise<Record<string, unknown>> =>
  (await as(db, who, (tx) => tx.query<{ data: Record<string, unknown> }>("select public.export_my_data() as data"))).rows[0]?.data ?? {};

describe("exportar meus dados", () => {
  it("traz o e-mail, o perfil e cada tabela do aluno, sem nada de outro aluno", async () => {
    const db = await database();
    const ana = await createUser(db, { userMetadata: { display_name: "Ana" } });
    const bia = await createUser(db);
    await giveEverything(db, ana);
    await giveEverything(db, bia);

    const data = await exportData(db, ana);

    expect(data).toMatchObject({ email: `${ana.id}@teste.invalid`, profile: { id: ana.id, display_name: "Ana" } });
    for (const table of STUDENT_TABLES) {
      expect(data[table], table).toEqual([expect.objectContaining({ user_id: ana.id })]);
    }
  });

  it("o admin, que lê todas as denúncias, exporta só as dele", async () => {
    const db = await database();
    const admin = await createUser(db, { admin: true });
    await giveEverything(db, await createUser(db));

    expect((await exportData(db, admin)).video_reports).toEqual([]);
  });
});

describe("excluir minha conta", () => {
  it("apaga só a conta de quem pede, com o perfil junto", async () => {
    const db = await database();
    const ana = await createUser(db);
    const bia = await createUser(db);
    await giveEverything(db, ana);

    await as(db, ana, (tx) => tx.query("select public.delete_my_account()"));

    const users = await db.query("select id from auth.users where id in ($1, $2)", [ana.id, bia.id]);
    const profiles = await db.query("select id from public.profiles where id in ($1, $2)", [ana.id, bia.id]);
    expect(users.rows).toEqual([{ id: bia.id }]);
    expect(profiles.rows).toEqual([{ id: bia.id }]);
  });
});
